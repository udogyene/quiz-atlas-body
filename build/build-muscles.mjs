// Builds public/muscles.json from BodyParts3D (committed; build/build-site.mjs copies it into dist/).
// Reading, simplifying and packing are in mesh-pack.mjs, which also describes the file format.
// The muscles share the skeleton's coordinates; src/body/load.js places both in the same frame.
//
// Here: which meshes are muscles, which part of the body each belongs to, and how deep each lies.
//   kind:  "muscle" (quiz item) or "tendon" (tendons, ligaments, aponeuroses: shown, not quizzed)
//   group: skull (face and scalp), neck, back, thorax, abdomen, pelvis (pelvic floor), arm, hand,
//          leg, foot. The shoulder muscles of the arm (deltoid, rotator cuff, teres major,
//          coracobrachialis) are "arm"; trapezius, latissimus and rhomboids are "back"; the
//          pectorals and serratus anterior are "thorax".
//   layer: 1, 2 or 3, for the page's Peel button. Layer 1 is what shows on the outside; layer 2
//          what shows once layer 1 is peeled off; layer 3 is the rest. Worked out from the meshes,
//          like cameras around the body: from 40 directions, a grid of parallel rays (6 mm apart)
//          is shot at the muscles still in place. A muscle's share is how many of the rays that
//          pass through it meet it first; with a share of at least SHARE, from at least VIEWS
//          directions, it is in the current layer. Bones do not count, only muscles and tendons. Small gaps between muscles in the
//          model let a few rays through to deep muscles, which the threshold absorbs.
//
// Sources of the list: the BodyParts3D composites "muscle of upper limb", "muscle of lower limb"
// and "musculature of" back, head, neck, thorax, abdomen and perineum, plus parts those leave out
// (diaphragm, rectus abdominis, extensor carpi ulnaris, linea alba, intermediate tendons).
//
// ERROR=0.6 (mm, the default) sets the simplification error; SHOW=1 prints a per-part table,
// LAYERS=1 each part's share and views per round, and WATCH='left rectus abdominis' which parts
// cover that one in the first round. (In this model the external oblique's aponeurosis covers
// the rectus abdominis, as the rectus sheath does, so the rectus is in layer 2. The long tendons
// at the wrist and ankle are not in the model, so the ends of some deep muscles show there.)
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { BufferGeometry, BufferAttribute, Ray, Vector3, FrontSide } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { OUT, partNames, composites, split, loadPart, pack, report } from './mesh-pack.mjs';

const ERROR = Number(process.env.ERROR || 0.6);
const SHARE = 0.15; // share of the rays through a muscle that must meet it first, for the current layer
const VIEWS = 6; // and the number of directions (of 40) from which it must be plainly in view
mkdirSync(OUT, { recursive: true });

// ---------- 1. pick the meshes ----------
const names = partNames();
const comp = composites();
const REGIONS = {
  'musculature of head': 'head', 'musculature of neck': 'neck', 'musculature of back': 'back',
  'musculature of thorax': 'thorax', 'musculature of abdomen': 'abdomen', 'musculature of perineum': 'abdomen',
  'muscle of upper limb': 'upper', 'muscle of lower limb': 'lower',
};
const region = new Map(); // id -> the first region that lists it, trunk regions before limbs
for (const [c, r] of Object.entries(REGIONS)) for (const id of comp.get(c) || []) if (names.has(id) && !region.has(id)) region.set(id, r);
const EXTRA = { diaphragm: 'thorax', 'rectus abdominis': 'abdomen', 'extensor carpi ulnaris': 'upper', 'linea alba': 'abdomen', 'intermediate tendon': 'neck' };
for (const [id, n] of names) {
  const b = split(n).base;
  for (const [k, r] of Object.entries(EXTRA)) if (b === k || b.endsWith(' of ' + k) || b.endsWith('head of ' + k)) region.set(id, r);
}

const TENDON = /tendon|ligament|tract$|aponeurosis|retinaculum|linea alba|tendinous arch/;
const HAND = /of hand$|pollicis brevis|opponens pollicis|adductor pollicis|flexor retinaculum/;
const FOOT = /of foot$|abductor hallucis|adductor hallucis|hallucis brevis|digitorum brevis|flexor accessorius/;
const ARM_SHOULDER = /deltoid|supraspinatus|infraspinatus|teres (major|minor)|subscapularis|coracobrachialis/;
const PELVIC_FLOOR = /coccygeus|pubococcygeus|puborectalis|levator ani|anal sphincter/;
function groupOf(r, base) {
  if (r === 'head') return 'skull';
  if (r === 'neck' || r === 'back' || r === 'thorax') return r;
  if (r === 'abdomen') return PELVIC_FLOOR.test(base) ? 'pelvis' : 'abdomen';
  if (r === 'upper') return HAND.test(base) ? 'hand' : 'arm';
  if (r === 'lower') return FOOT.test(base) ? 'foot' : 'leg';
  throw new Error('no group for ' + base);
}
// Muscles of the upper limb that sit on the trunk keep the trunk's region.
for (const [id, r] of region) {
  const b = split(names.get(id)).base;
  if (r === 'upper' && !ARM_SHOULDER.test(b) && /trapezius|latissimus|rhomboid|levator scapulae/.test(b)) region.set(id, 'back');
  if (r === 'upper' && /pectoralis|serratus anterior|subclavius/.test(b)) region.set(id, 'thorax');
}

const meshes = [...region].map(([id, r]) => {
  const name = names.get(id);
  const base = split(name).base;
  return { id, name, kind: TENDON.test(base) ? 'tendon' : 'muscle', group: groupOf(r, base), ...loadPart(id, ERROR) };
});

// ---------- 2. layers ----------
// Directions spread evenly over a sphere (a Fibonacci spiral).
const DIRS = Array.from({ length: 40 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 40;
  const r = Math.sqrt(1 - y * y);
  const a = i * Math.PI * (3 - Math.sqrt(5));
  return new Vector3(r * Math.cos(a), y, r * Math.sin(a));
});
const SPACING = 6; // mm between rays

let left = meshes.slice();
for (let layer = 1; layer <= 2 && left.length; layer++) {
  // One geometry of every mesh still in place, and which mesh each vertex belongs to.
  const pos = new Float32Array(left.reduce((n, m) => n + m.pos.length, 0));
  const idx = new Uint32Array(left.reduce((n, m) => n + m.idx.length, 0));
  const vertOwner = new Int32Array(pos.length / 3);
  let vo = 0, io = 0;
  left.forEach((m, k) => {
    pos.set(m.pos, vo * 3);
    for (let i = 0; i < m.idx.length; i++) idx[io + i] = m.idx[i] + vo;
    vertOwner.fill(k, vo, vo + m.vcount);
    vo += m.vcount;
    io += m.idx.length;
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setIndex(new BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  const { center, radius } = g.boundingSphere;
  const bvh = new MeshBVH(g); // reorders the triangles in g.index, so owners are looked up after
  const tri = g.index.array;
  const owner = new Int32Array(tri.length / 3);
  for (let t = 0; t < owner.length; t++) owner[t] = vertOwner[tri[t * 3]];
  const WATCH = process.env.WATCH && layer === 1 ? { k: left.findIndex((m) => m.name === process.env.WATCH), by: {} } : null;
  const first = new Float64Array(left.length);
  const through = new Float64Array(left.length);
  const firstD = new Float64Array(left.length * DIRS.length); // the same, per direction
  const throughD = new Float64Array(left.length * DIRS.length);
  const ray = new Ray();
  const u = new Vector3(), v = new Vector3();
  DIRS.forEach((d, di) => {
    u.set(Math.abs(d.y) < 0.9 ? 0 : 1, Math.abs(d.y) < 0.9 ? 1 : 0, 0).cross(d).normalize();
    v.copy(d).cross(u).normalize();
    ray.direction.copy(d);
    for (let a = -radius; a <= radius; a += SPACING) {
      for (let b = -radius; b <= radius; b += SPACING) {
        if (a * a + b * b > radius * radius) continue;
        ray.origin.copy(center).addScaledVector(d, -radius * 1.05).addScaledVector(u, a).addScaledVector(v, b);
        const hits = bvh.raycast(ray, FrontSide);
        if (!hits.length) continue;
        hits.sort((h1, h2) => h1.distance - h2.distance);
        const top = owner[hits[0].faceIndex];
        first[top]++;
        firstD[top * DIRS.length + di]++;
        const met = new Set(hits.map((h) => owner[h.faceIndex]));
        for (const k of met) { through[k]++; throughD[k * DIRS.length + di]++; }
        if (WATCH && met.has(WATCH.k) && owner[hits[0].faceIndex] !== WATCH.k) WATCH.by[left[owner[hits[0].faceIndex]].name] = (WATCH.by[left[owner[hits[0].faceIndex]].name] || 0) + 1;
      }
    }
  });
  if (WATCH) console.log('covering ' + process.env.WATCH + ': ' + JSON.stringify(Object.entries(WATCH.by).sort((x, y) => y[1] - x[1]).slice(0, 6)));
  const next = [];
  left.forEach((m, k) => {
    const share = through[k] ? first[k] / through[k] : 0;
    // From how many directions it is plainly in view: a muscle seen only through a slit between
    // others is not on the outside.
    let views = 0;
    for (let di = 0; di < DIRS.length; di++) {
      const t = throughD[k * DIRS.length + di];
      if (t >= 6 && firstD[k * DIRS.length + di] >= 0.3 * t) views++;
    }
    if (process.env.LAYERS) console.log(`round ${layer}\t${share.toFixed(2)}\t${views}\t${m.name}`);
    if (share >= SHARE && views >= VIEWS) m.layer = layer;
    else next.push(m);
  });
  left = next;
}
for (const m of left) m.layer = 3;
for (const m of meshes) m.extra = { layer: m.layer };

// ---------- 3. pack ----------
const json = pack(meshes);
writeFileSync(path.join(OUT, 'muscles.json'), json);
report('muscles.json', json, meshes, ERROR);
const byLayer = Object.groupBy(meshes, (m) => m.layer);
console.log('layers: ' + Object.entries(byLayer).map(([l, ms]) => `${l}: ${ms.length}`).join(', '));
