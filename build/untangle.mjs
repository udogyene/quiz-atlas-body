// Moves the parts of a layer out of one another: `npm run untangle`. It finds where they intersect and
// shifts and bends them, so that nothing passes through anything else or fills the same space.
//
// The meshes come from two atlases and from scans whose parts were outlined one by one, so
// neighbours overlap by some millimetres. Where two do that should not (RULES below says which may: a
// bronchus is inside its lung), every vertex that lies inside the other is pushed toward the
// nearest way out, the two sharing the way by how easily each gives (GIVE: bone not at all, a
// great artery hardly, the gut easily). The push is spread over the mesh round it, so that a dent
// is smooth and a tube shifts as a whole instead of being pinched; parts that are joined move
// together where they touch. This is done over and over, until nothing is more than GAP inside.
// In three steps: the organs and the muscles, with the bones where they are; then the nerves, which go
// round all of that, the flesh making way for them; then all of it more finely, for what is left.
// The opened organs follow at the end (follow.mjs). Run it once on what `npm run organs` and `npm run
// inside` write; without OUT (a folder) it only reports, and writes nothing.
// Only positions change: the triangles, and the number of vertices the poses are matched by, stay.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { readLayer, sunk, tree, facing } from './overlaps.mjs';
import { Vector3, Ray, DoubleSide } from 'three';

const GIVE = [ // the first that fits; 0 stays where it is, the more the easier it gives way (the gut hangs loose)
  [/colon|jejunum|duodenum|appendix|^stomach|^ureter/, 3],
  [/^(brain|eyeball|pituitary gland)$/, 0],
  [/atrium|ventricle|^ascending aorta$|^aortic arch$|^pulmonary arteries$|^pulmonary veins$|^superior vena cava$|^esophagus$|^thymus$/, 0], // the heart and what springs from it, as it is, also opened; and the gullet and the thymus, which lie on them
  [/aorta/, 0.12], [/^(trachea|larynx|bronchi)$/, 0.15], [/^kidney$/, 0.15],
  [/^(soft palate|pharynx|epiglottis)$|tonsil/, 0], [/^(prostate|testis|penis)$/, 0.3], [/vena cava|pulmonary veins/, 0.5], [/^(urinary bladder|rectum|spleen|adrenal gland)$/, 0.5], [/^(liver|pancreas|gallbladder|thyroid gland|tongue)$/, 0.6],
  [/lobe of lung/, 0.9], [/./, 1],
];
// What belongs to the brain, the cord and the eyes in the Nerves layer stays; the nerves go round.
const CENTRE = /gyrus|cerebr|cerebell|geniculate|cinereum|amygdala|pallidus|collicul|commissure|capsule|septum|pons|optic|ventric|aqueduct|hippocampus|thalam|fornix|insula|putamen|caudate|occipital lobe|medulla|midbrain|terminalis|interpeduncular|habenula|pineal|lobule|foramen|corpus callosum|mammillary|pituitary|spinal cord|eyeball|root of spinal nerve|spinal ganglion|cauda equina/;
const MUSCLE_GIVE = [[/^diaphragm$/, 0.5], [/ligament|linea alba|iliotibial|retinaculum|aponeurosis|arch of/, 0.7], [/./, 1]];
const first = (list, m) => list.find(([re]) => re.test(m.base))[1];
const flesh = (m) => (m.group === 'skull' ? 0 : first(MUSCLE_GIVE, m)); // (the face's and the jaw's stay: thin, right on the skull, and hardly in each other)
// How easily each gives in a step (0: it stays).
const STEPS = [
  { name: 'organs and muscles', of: ['skeleton', 'organs', 'muscles'], give: (m) => (m.layer === 'organs' ? first(GIVE, m) * 0.5 : m.layer === 'muscles' ? flesh(m) : 0) },
  { name: 'nerves', rounds: 0.8, of: ['skeleton', 'organs', 'muscles', 'nerves'], give: (m) => (m.layer === 'nerves' ? (CENTRE.test(m.base) ? 0 : 0.5) : m.layer === 'organs' ? first(GIVE, m) * 0.5 : m.layer === 'muscles' ? flesh(m) : 0) },
  { name: 'last touches', rounds: 0.4, soft: 3.5, of: ['skeleton', 'organs', 'muscles', 'nerves'], give: (m) => (m.layer === 'nerves' ? (CENTRE.test(m.base) ? 0 : 0.5) : m.layer === 'organs' ? first(GIVE, m) * 0.5 : m.layer === 'muscles' ? flesh(m) : 0) },
  { name: 'nerves once more', calm: true, rounds: 0.4, of: ['skeleton', 'organs', 'muscles', 'nerves'], give: (m) => (m.layer === 'nerves' && !CENTRE.test(m.base) ? 0.5 : 0) }, // (out of the flesh as it is once settled, see calm.mjs)
];
// What may be inside, or grown together with, what. `true`: and they are joined, so that one follows the other.
const RULES = [
  [/atrium|ventricle|aorta|aortic|vena cava|^pulmonary/, /atrium|ventricle|aorta|aortic|vena cava|^pulmonary/, true], [/^thymus$/, /atrium|ventricle|aort|vena cava|^pulmonary/, false],
  [/lobe of lung/, /^(bronchi|pulmonary arteries|pulmonary veins)$/, false], [/lobe of lung/, /lobe of lung/, true],
  [/atrium|ventricle/, /atrium|ventricle/, true], [/^right atrium$/, /vena cava/, true], [/^left atrium$/, /^pulmonary veins$/, true], [/^left ventricle$/, /^ascending aorta$/, true], [/^right ventricle$/, /^pulmonary arteries$/, true],
  [/aorta|aortic/, /aorta|aortic/, true], [/^trachea$/, /^(bronchi|larynx)$/, true], [/^pharynx$/, /^(larynx|esophagus|soft palate|epiglottis|tongue|palatine tonsil)$/, true], [/^larynx$/, /^epiglottis$/, true], [/^soft palate$/, /^(tongue|palatine tonsil)$/, true],
  [/colon$|^rectum$/, /colon$|^rectum$/, true],
  [/^esophagus$/, /^stomach$/, true], [/^stomach$/, /^duodenum$/, true], [/^duodenum$/, /^jejunum and ileum$/, true], [/^jejunum and ileum$/, /^ascending colon$/, true], [/^ascending colon$/, /^(transverse colon|appendix)$/, true],
  [/^transverse colon$/, /^descending colon$/, true], [/^descending colon$/, /^sigmoid colon$/, true], [/^sigmoid colon$/, /^rectum$/, true],
  [/^bile duct$/, /^(gallbladder|duodenum|liver|pancreas)$/, true], [/^kidney$/, /^ureter$/, true], [/^urinary bladder$/, /^(ureter|urethra|prostate)$/, true], [/^urethra$/, /^(prostate|penis)$/, true],
  [/^ductus deferens$/, /^(testis|epididymis|prostate|seminal vesicle)$/, true], [/^epididymis$/, /^testis$/, true], [/^seminal vesicle$/, /^prostate$/, true],
  [/^parathyroid glands$/, /^thyroid gland$/, true], [/^pituitary gland$/, /^brain$/, true], [/^sublingual gland$/, /^submandibular gland$/, true],
];
// And between the layers. Nerves leave the skull and the sacrum by holes the bone meshes do not have,
// some go through a muscle or between its heads, and the ones named after a muscle end in it.
const BETWEEN = [
  ['nerves', /cauda equina|posterior femoral cutaneous|pudendal|gluteal nerve|nerve to|sciatic|root of spinal/, 'skeleton', /^sacrum$/], ['nerves', /chorda tympani|facial|vestibulocochlear|glossopharyngeal|vagus|accessory|hypoglossal|trigeminal|mandibular/, 'skeleton', /^(temporal|occipital|sphenoid) bone$/],
  ['nerves', /alveolar|mental/, 'skeleton', /mandible|tooth/], ['nerves', /olfactory/, 'skeleton', /ethmoid/], ['nerves', /maxillary|ophthalmic|optic|oculomotor|trochlear|abducens/, 'skeleton', /maxilla|sphenoid|zygomatic|palatine|ethmoid|frontal/],
  ['nerves', /./, 'organs', /^(brain|eyeball|pituitary gland)$/], ['nerves', /facial/, 'organs', /^parotid gland$/],
  ['nerves', /branch(es)? of|nerve to|anterior division of mandibular/, 'muscles', /./], ['nerves', /intercostal/, 'muscles', /intercostal|costarum/], ['nerves', /^musculocutaneous/, 'muscles', /^coracobrachialis$/], ['nerves', /genitofemoral/, 'muscles', /^psoas major$/],
  ['nerves', /accessory/, 'muscles', /sternocleidomastoid|trapezius/], ['nerves', /^median nerve$|anterior interosseous/, 'muscles', /pronator teres|flexor digitorum superficialis/], ['nerves', /^ulnar nerve$/, 'muscles', /flexor carpi ulnaris/], ['nerves', /iliohypogastric|ilio-inguinal|lateral femoral/, 'muscles', /transversus abdominis|oblique|inguinal/],
  ['nerves', /fibular nerve/, 'muscles', /^(fibularis longus|extensor digitorum longus)$/], ['nerves', /antebrachial cutaneous|lateral brachial cutaneous/, 'muscles', /triceps brachii/], ['nerves', /brachial plexus/, 'muscles', /^scalenus/], ['nerves', /vagus/, 'muscles', /^diaphragm$/],
  ['organs', /^tongue$/, 'muscles', /^(geniohyoid|mylohyoid)$/], ['organs', /^(rectum|sigmoid colon)$/, 'muscles', /puborectalis|pubococcygeus|sphincter/], ['organs', /^penis$/, 'muscles', /puborectalis/],
];
// Muscles that end in one tendon, or in the band that is drawn as a part of its own.
const TENDONS = [
  [/^calcaneal tendon$/, /gastrocnemius|^soleus$/], [/^latissimus dorsi$/, /^teres major$/], [/^linea alba$/, /oblique|transversus abdominis|rectus abdominis|pyramidalis/],
  [/^inguinal ligament$/, /oblique|transversus abdominis/], [/^iliotibial tract$/, /tensor fasciae latae|gluteus maximus/], [/^flexor retinaculum of wrist$/, /palmaris longus|opponens|abductor pollicis brevis|flexor pollicis brevis|flexor digiti minimi/],
  [/^tendinous arch of levator ani$/, /coccygeus|obturator internus/], [/^intermediate tendon$/, /digastric|omohyoid/], [/^aponeurosis of epicranius$/, /frontalis|occipitalis|temporoparietalis/],
];
// Heads and parts of one muscle, or the same muscle of the two sides, are one piece of flesh.
const whole = (base) => base.replace(/^(set of )?(.* )?(part|head|belly) of (set of )?/, '');
export function rule(a, b) {
  if (a.layer === 'skeleton' && b.layer === 'skeleton') return { joined: false };
  if (a.layer !== b.layer) return BETWEEN.some(([l, x, k, y]) => (a.layer === l && b.layer === k && x.test(a.base) && y.test(b.base)) || (b.layer === l && a.layer === k && x.test(b.base) && y.test(a.base))) ? { joined: false } : null;
  if (a.layer === 'nerves') return { joined: true };
  if (a.layer === 'muscles' && /supraspinatus/.test(a.base + b.base) && /part of deltoid/.test(a.base + b.base)) return { joined: false }; // (its tendon runs in under the deltoid)
  if (a.layer === 'muscles' && TENDONS.some(([x, y]) => (x.test(a.base) && y.test(b.base)) || (x.test(b.base) && y.test(a.base)))) return { joined: true };
  if (a.layer === 'muscles') return whole(a.base) === whole(b.base) ? { joined: true } : null;
  const r = RULES.find(([x, y]) => (x.test(a.base) && y.test(b.base)) || (x.test(b.base) && y.test(a.base)));
  return r ? { joined: r[2] } : null;
}

const HOLLOW = /colon|stomach|duodenum|jejunum|esophagus|appendix|rectum|bladder|trachea|aort|vena cava|pulmonary/;
const FIRM = 6; // times: what a bone's push counts against that of a part that gives
const GAP = 0.25; // mm kept between two that were apart by less than nothing
const THIN = 9; // mm: what is thinner than this keeps its two sides together
const REACH = 14; // mm: about how far round it a push is felt
// The mesh's vertices as points of the surface (corners at one place are one), and who is next to whom:
// the neighbours of point p are next[from[p]] up to next[from[p + 1]], `stiff` how much each is felt.
function surface(m) {
  const at = new Map(), id = new Int32Array(m.pos.length / 3), first = [];
  for (let v = 0; v < id.length; v++) { const k = m.pos[v * 3] + ',' + m.pos[v * 3 + 1] + ',' + m.pos[v * 3 + 2]; if (!at.has(k)) { at.set(k, first.length); first.push(v); } id[v] = at.get(k); }
  const near = first.map(() => new Map());
  for (let t = 0; t < m.idx.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = m.idx[t + k], b = m.idx[t + ((k + 1) % 3)], d = Math.hypot(m.pos[a * 3] - m.pos[b * 3], m.pos[a * 3 + 1] - m.pos[b * 3 + 1], m.pos[a * 3 + 2] - m.pos[b * 3 + 2]) || 1e-3;
    if (id[a] !== id[b]) { near[id[a]].set(id[b], d); near[id[b]].set(id[a], d); }
  }
  // Where it is thin, a point is also tied to the one across from it, the firmer the thinner: so a nerve, a
  // sheet or a small muscle moves out of the way whole, instead of being pressed flat.
  const N = normals(m, id, first.length), over = first.map(() => []), look = facing(m) || 1, T = tree(m), I = T.geometry.index.array, ray = new Ray();
  first.forEach((v, p) => {
    const n = [N[p * 3] * look, N[p * 3 + 1] * look, N[p * 3 + 2] * look];
    ray.origin.set(m.pos[v * 3] - n[0] * 0.05, m.pos[v * 3 + 1] - n[1] * 0.05, m.pos[v * 3 + 2] - n[2] * 0.05); ray.direction.set(-n[0], -n[1], -n[2]);
    const h = T.raycastFirst(ray, DoubleSide);
    if (!h || h.distance > THIN) return;
    const q = [0, 1, 2].map((k) => I[h.faceIndex * 3 + k]).reduce((a, b) => (h.point.distanceToSquared(spotAt(m, a)) < h.point.distanceToSquared(spotAt(m, b)) ? a : b)), w = 3 * (1 - h.distance / THIN);
    if (id[q] !== p) { over[p].push([id[q], w]); over[id[q]].push([p, w]); }
  });
  const from = new Int32Array(first.length + 1), next = [], sum = new Float64Array(first.length), afrom = new Int32Array(first.length + 1), across = [], firm = [];
  over.forEach((l, p) => { for (const [q, w] of l) { across.push(q); firm.push(w / l.length); sum[p] += w / l.length; } afrom[p + 1] = across.length; });
  near.forEach((l, p) => { for (const [q, d] of l) { next.push(q); sum[p] += (1 + (d / REACH) ** 2 * 4) / l.size; } from[p + 1] = next.length; });
  return { id, first, from, next: Int32Array.from(next), sum, afrom, across: Int32Array.from(across), firm: Float64Array.from(firm), full: m.facing && !(m.layer === 'organs' && HOLLOW.test(m.base)) ? volume(m) : 0 }; // (an open mesh holds no volume; of a hollow organ it is the wall's, which would only thicken)
}
const spotAt = (m, v) => new Vector3(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]);
// Six times the volume a mesh holds, and which way each of its points looks (outward, as long as the volume is
// positive); `N.area` its surface.
function volume(m) {
  const P = m.pos, I = m.idx, o = [P[0], P[1], P[2]];
  let vol = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], ax = P[a] - o[0], ay = P[a + 1] - o[1], az = P[a + 2] - o[2], bx = P[b] - o[0], by = P[b + 1] - o[1], bz = P[b + 2] - o[2], cx = P[c] - o[0], cy = P[c + 1] - o[1], cz = P[c + 2] - o[2];
    vol += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return vol;
}
function normals(m, id, n) {
  const P = m.pos, I = m.idx, N = new Float64Array(n * 3);
  N.area = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
    const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
    N.area += Math.hypot(x, y, z) / 2;
    for (let k = 0; k < 3; k++) { const i = id[I[t + k]] * 3; N[i] += x; N[i + 1] += y; N[i + 2] += z; }
  }
  for (let i = 0; i < n * 3; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}

// A hollow organ counts as solid: what has come through its wall is not outside. So its inner wall is left
// out of the search (and follows the outer one): the faces from which nearly every way ahead ends at the
// organ itself. Gives whether each vertex is of the inner wall, or null when there is hardly any.
export function innerWall(m) {
  const T = tree(m), look = facing(m) || 1, n = m.idx.length / 3, inside = new Uint8Array(n), ray = new Ray(), P = m.pos, S = [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8], [0.6, 0.6], [-0.6, -0.6]];
  let count = 0;
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => m.idx[t * 3 + k] * 3), u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), w = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
    const N = new Vector3(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]).multiplyScalar(look).normalize();
    const side = new Vector3(...(Math.abs(N.x) < 0.8 ? [1, 0, 0] : [0, 1, 0])).cross(N).normalize(), up = N.clone().cross(side);
    let hits = 0;
    for (const [x, y] of S) {
      ray.direction.copy(N).addScaledVector(side, x).addScaledVector(up, y).normalize();
      ray.origin.set((P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3).addScaledVector(N, 0.05);
      const h = T.raycastFirst(ray, DoubleSide);
      if (h && h.distance < 90) hits++;
    }
    if (hits >= 6) { inside[t] = 1; count++; }
  }
  if (count < n * 0.2) return null;
  const v = new Uint8Array(P.length / 3).fill(1);
  for (let t = 0; t < n; t++) if (!inside[t]) for (let k = 0; k < 3; k++) v[m.idx[t * 3 + k]] = 0;
  return { faces: inside, points: v, share: count / n };
}
// The search is shared out: every worker has the meshes, whose places (`pos`) they all see.
if (!isMainThread && workerData && workerData.untangle) {
  const { all, stamp } = workerData, seen = new Int32Array(all.length).fill(-1), spot = new Vector3(), hit = {};
  const fresh = (i) => {
    const m = all[i];
    if (seen[i] === stamp[i]) return m;
    seen[i] = stamp[i]; m.tree = m.lump = null;
    const b = (m.box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
    for (let j = 0; j < m.pos.length; j++) { const k = j % 3; if (m.pos[j] < b[k]) b[k] = m.pos[j]; if (m.pos[j] > b[k + 3]) b[k + 3] = m.pos[j]; }
    return m;
  };
  parentPort.on('message', (pairs) => {
    parentPort.postMessage(pairs.map(([i, j, n]) => {
      const a = fresh(i), b = fresh(j), out = [];
      const x = a.box, y = b.box;
      if (x[0] < y[3] && y[0] < x[3] && x[1] < y[4] && y[1] < x[4] && x[2] < y[5] && y[2] < x[5]) for (const [p, q, way] of [[a, b, 0], [b, a, 1]]) {
        // (each: which way, the vertex, how deep, the way out, the other's face there)
        for (const [v, depth, u, w, t] of sunk(p, q, 0.02)) { if (p.inner && p.inner[v]) continue; const h = tree(q).closestPointToPoint(spot.set(u, w, t), hit); const I = q.tree.geometry.index.array, f = h.faceIndex * 3; out.push(way, v, depth, u, w, t, I[f], I[f + 1], I[f + 2]); }
      }
      return [n, Float64Array.from(out)];
    }));
  });
}

// What a part has lost by being pressed (or gained by being pulled) it gets back where nothing presses: its
// free points go out, or in, by as much as the volume lacks, a little at a time.
function fill(m, lost) {
  const n = m.held.length, N = normals(m, m.s.id, n), step = Math.max(-0.4, Math.min(0.4, ((lost * m.s.full) / 6 / N.area) * 0.7));
  for (let i = 0; i < n; i++) if (!m.held[i]) { const w = step / (1 + Math.hypot(m.move[i * 3], m.move[i * 3 + 1], m.move[i * 3 + 2])); for (let k = 0; k < 3; k++) m.move[i * 3 + k] += N[i * 3 + k] * w; }
}

// Flesh is stretched, not crumpled: the pushes add up in `want`, and what a part does is that, smoothed over
// some millimetres of it, counted from where they all were at the start. What the smoothing takes
// from a push comes back in the next round.
const SOFT = 7, STIFF = 32; // mm: over how far; STIFF for the tubes of the gut and the vessels, which shift and bend as a whole and take no dents
function soften(m, soft) {
  const { from, next, first } = m.s, n = first.length, tube = m.layer === 'organs' && (HOLLOW.test(m.base) || /ureter/.test(m.base));
  if (!m.want) { if (!m.move.some((x) => Math.abs(x) > 0.002)) return; m.want = new Float64Array(n * 3); for (let i = 0; i < n * 3; i++) { const v = first[Math.floor(i / 3)] * 3 + (i % 3); m.want[i] = m.pos[v] - m.rest[v]; } } // (a second step goes on from the first)
  for (let i = 0; i < n * 3; i++) m.want[i] = (m.want[i] + m.move[i] * (tube ? 2 : 0.8)) * 0.995; // (a stiff tube answers slowly: larger steps)
  let U = m.want;
  if (!m.times) { // (one step of smoothing reaches a neighbour: the finer the mesh, the more steps)
    let edge = 0;
    for (let i = 0; i < n; i++) for (let e = from[i]; e < from[i + 1]; e++) edge += Math.hypot(...[0, 1, 2].map((k) => m.rest[first[i] * 3 + k] - m.rest[first[next[e]] * 3 + k])) / next.length;
    const far = tube ? STIFF : soft;
    m.times = Math.max(2, Math.min(m.layer === 'organs' ? 200 : 60, Math.round(2 * (far / edge) ** 2)));
  }
  for (let it = 0; it < m.times; it++) {
    const V = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) { const c = from[i + 1] - from[i]; for (let k = 0; k < 3; k++) { let x = 0; for (let e = from[i]; e < from[i + 1]; e++) x += U[next[e] * 3 + k]; V[i * 3 + k] = c ? U[i * 3 + k] * 0.5 + (x / c) * 0.5 : U[i * 3 + k]; } }
    U = V;
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = first[i] * 3 + k; m.move[i * 3 + k] = (m.rest[v] + U[i * 3 + k] - m.pos[v]) / 0.8; }
}

// The great tubes (the colon, the aorta and the lower vena cava) go ring by ring: every point goes
// as the mean of the pushes on the rings near it, on its own mesh and on the tubes that it runs on into. So
// a tube shifts and bends, and cannot be dented.
const TUBE = /^((ascending|transverse|descending|sigmoid) colon|rectum|thoracic aorta|abdominal aorta|inferior vena cava)$/;
const isTube = (m) => m.layer === 'organs' && TUBE.test(m.base);
function rings(tubes, ties) {
  const on = new Map(tubes.map((m) => [m, new Set([m])]));
  for (const { a, b } of ties) if (on.has(a) && on.has(b)) { on.get(a).add(b); on.get(b).add(a); }
  for (const m of tubes) {
    const n = m.s.first.length, at = (o, i) => o.s.first[i] * 3;
    if (!m.want || m.want.length !== n * 3) { m.want = new Float64Array(n * 3); for (let i = 0; i < n * 3; i++) { const v = m.s.first[Math.floor(i / 3)] * 3 + (i % 3); m.want[i] = m.pos[v] - m.rest[v]; } }
    if (m.ring) continue;
    // how wide it is: from side to side through the middle, for half of its points
    const P = m.rest, N = normals({ pos: P, idx: m.idx }, m.s.id, n), look = m.facing || 1, T = tree({ pos: P, idx: m.idx }), ray = new Ray(), W = [];
    const outer = (o, i) => !o.inner || !o.inner.points[o.s.first[i]];
    for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 300))) if (outer(m, i)) { const v = at(m, i), d = [0, 1, 2].map((k) => -N[i * 3 + k] * look); ray.origin.set(P[v] + d[0] * 0.05, P[v + 1] + d[1] * 0.05, P[v + 2] + d[2] * 0.05); ray.direction.set(...d); const h = T.raycast(ray, DoubleSide).map((x) => x.distance).filter((x) => x < 110); if (h.length) W.push(Math.max(...h)); }
    m.wide = W.sort((x, y) => x - y)[W.length >> 1] || 10;
    m.normals0 = N;
  }
  for (const m of tubes) {
    if (m.ring) continue;
    const n = m.s.first.length, A = Math.max(5, m.wide * 0.4), reach = Math.hypot(m.wide * 1.25, 2.2 * A), P = m.rest;
    m.ring = m.s.first.map((v0, i) => {
      const v = v0 * 3, S = new Float64Array(6), near = [];
      for (const o of on.get(m)) for (let j = 0; j < o.s.first.length; j++) {
        if (o.inner && o.inner.points[o.s.first[j]]) continue;
        const w = o.s.first[j] * 3, x = o.rest[w] - P[v], y = o.rest[w + 1] - P[v + 1], z = o.rest[w + 2] - P[v + 2], d = Math.hypot(x, y, z);
        if (d > reach) continue;
        near.push([o, j * 3, x, y, z]);
        if (o !== m) continue;
        const e = Math.exp(-(d * d) / (2 * (m.wide * 0.8) ** 2)), a = o.normals0[j * 3], b = o.normals0[j * 3 + 1], c = o.normals0[j * 3 + 2];
        S[0] += a * a * e; S[1] += b * b * e; S[2] += c * c * e; S[3] += a * b * e; S[4] += a * c * e; S[5] += b * c * e;
      }
      const tr = S[0] + S[1] + S[2] || 1;
      let q = [0.31, 0.62, 0.72];
      for (let it = 0; it < 40; it++) { const w = [(tr - S[0]) * q[0] - S[3] * q[1] - S[4] * q[2], (tr - S[1]) * q[1] - S[3] * q[0] - S[5] * q[2], (tr - S[2]) * q[2] - S[4] * q[0] - S[5] * q[1]], l = Math.hypot(...w) || 1; q = w.map((x) => x / l); }
      return near.map(([o, j, x, y, z]) => { const t = x * q[0] + y * q[1] + z * q[2]; return [o, j, Math.exp(-(t * t) / (2 * A * A))]; }).filter((x) => x[2] > 0.03);
    });
  }
  // a push on one side of a ring moves the whole of it, by the mean of what pushes there
  for (const m of tubes) {
    m.add = new Float64Array(m.want.length);
    m.ring.forEach((l, i) => {
      let w = 0, x = 0, y = 0, z = 0;
      for (const [o, j, f] of l) { const h = o.held[j / 3]; if (h) { const c = Math.min(h, 6) * f, e = c / h; w += c; x += o.push[j] * e; y += o.push[j + 1] * e; z += o.push[j + 2] * e; } }
      w = Math.max(w, 2);
      m.add[i * 3] = x / w; m.add[i * 3 + 1] = y / w; m.add[i * 3 + 2] = z / w;
    });
  }
  for (const m of tubes) for (let i = 0; i < m.want.length; i++) m.want[i] = (m.want[i] + m.add[i] * 0.7) * 0.99; // (and it eases back as far as it can)
  for (const m of tubes) m.ring.forEach((l, i) => {
    let w = 0, x = 0, y = 0, z = 0;
    for (const [o, j, f] of l) { w += f; x += o.want[j] * f; y += o.want[j + 1] * f; z += o.want[j + 2] * f; }
    const v = m.s.first[i] * 3;
    if (w) [x, y, z].forEach((u, k) => { m.move[i * 3 + k] = (m.rest[v + k] + u / w - m.pos[v + k]) / 0.8; });
  });
}

// Where pushing cannot tell which goes where: the colon and the two hip flexors are drawn through each other,
// the muscle right across the inside of the gut. The colon lies in front of them, and is narrower there than
// it is drawn; so before anything is pushed, its rings that meet them are narrowed and laid in front.
const LAID = /^(ascending|descending|sigmoid) colon$/, BEHIND = /^(psoas major|iliacus)$/, NARROW = 0.68;
export function layInFront(all, log = () => {}) {
  const muscles = all.filter((m) => BEHIND.test(m.base)), tubes = all.filter((m) => m.layer === 'organs' && LAID.test(m.base));
  if (!muscles.length || !tubes.length) return;
  for (const m of tubes) { m.rest ||= m.pos.slice(); m.s = surface(m); m.inner ??= innerWall(m); m.give = 1; m.held = new Float32Array(m.s.first.length); m.push = new Float64Array(m.s.first.length * 3); m.move = new Float64Array(m.s.first.length * 3); }
  rings(tubes, []);
  const ray = new Ray(), front = (x, z) => { // how far forward (y is backward) the muscles come there
    let y = Infinity;
    ray.origin.set(x, -400, z); ray.direction.set(0, 1, 0);
    for (const m of muscles) { const h = tree(m).raycastFirst(ray, DoubleSide); if (h) y = Math.min(y, h.point.y); }
    return y;
  };
  for (const m of tubes) {
    const n = m.s.first.length, at = (o, j, k) => o.rest[o.s.first[j] * 3 + k], C = new Float64Array(n * 3), meets = new Float64Array(n), need = new Float64Array(n);
    m.ring.forEach((l, i) => { let w = 0; for (const [o, j, f] of l) { w += f; for (let k = 0; k < 3; k++) C[i * 3 + k] += at(o, j / 3, k) * f; } for (let k = 0; k < 3; k++) C[i * 3 + k] /= w || 1; });
    // a ring meets them when a point of it, or its middle, is behind their front
    for (let i = 0; i < n; i++) for (const [x, y, z] of [[at(m, i, 0), at(m, i, 1), at(m, i, 2)], [C[i * 3], C[i * 3 + 1], C[i * 3 + 2]]]) if (y > front(x, z)) meets[i] = 1;
    const wide = (V, how) => { const W = new Float64Array(n); m.ring.forEach((l, i) => { let w = 0, x = 0; for (const [o, j, f] of l) if (o === m) { if (how === 'most') x = Math.max(x, f > 0.6 ? V[j / 3] : 0); else { w += f; x += V[j / 3] * f; } } W[i] = how === 'most' ? x : x / (w || 1); }); return W; };
    let thin = wide(meets, 'most');
    for (let k = 0; k < 6; k++) thin = wide(thin);
    const slim = (i, k) => C[i * 3 + k] + (at(m, i, k) - C[i * 3 + k]) * (1 - (1 - NARROW) * thin[i]);
    for (let i = 0; i < n; i++) { const y = front(slim(i, 0), slim(i, 2)); if (y < Infinity) need[i] = Math.max(0, slim(i, 1) - y + 1); }
    let ahead = wide(need, 'most');
    for (let k = 0; k < 5; k++) ahead = wide(ahead);
    const P = new Float32Array(m.pos.length);
    m.s.id.forEach((i, v) => { for (let k = 0; k < 3; k++) P[v * 3 + k] = slim(i, k) - (k === 1 ? ahead[i] : 0); });
    m.pos = P; m.tree = m.lump = null;
    log(`  ${m.name}: laid in front of the hip flexors, by ${Math.max(...ahead).toFixed(0)} mm at most`);
  }
  // the appendix goes along with the end of the colon that it hangs on
  for (const a of all.filter((m) => m.base === 'appendix')) {
    const c = tubes.find((m) => m.base === 'ascending colon');
    if (!c) continue;
    let best = Infinity, to = 0;
    for (let v = 0; v < a.pos.length; v += 3) for (let w = 0; w < c.rest.length; w += 3) { const d = (a.pos[v] - c.rest[w]) ** 2 + (a.pos[v + 1] - c.rest[w + 1]) ** 2 + (a.pos[v + 2] - c.rest[w + 2]) ** 2; if (d < best) { best = d; to = w; } }
    a.rest ||= a.pos.slice(); a.pos = Float32Array.from(a.pos, (x, i) => x + c.pos[to + (i % 3)] - c.rest[to + (i % 3)]); a.tree = a.lump = null;
  }
  for (const m of tubes) m.ring = m.want = m.s = undefined;
}

// The small intestine, a bundle of loops: a push moves the loops near it together, by how near they are in
// space, whichever part of the gut they are of.
const isBundle = (m) => m.layer === 'organs' && /^jejunum/.test(m.base);
function bundle(m) {
  const n = m.s.first.length, CELL = 9, NEAR = 20, cells = new Map(), at = (i, k) => m.rest[m.s.first[i] * 3 + k];
  if (!m.want) { m.want = new Float64Array(n * 3); for (let i = 0; i < n * 3; i++) { const v = m.s.first[Math.floor(i / 3)] * 3 + (i % 3); m.want[i] = m.pos[v] - m.rest[v]; } }
  for (let i = 0; i < n; i++) {
    const h = m.held[i];
    if (!h) continue;
    const k = [0, 1, 2].map((e) => Math.round(at(i, e) / CELL)).join(), c = cells.get(k) || [0, 0, 0, 0, 0, 0, 0], w = Math.min(h, 6);
    for (let e = 0; e < 3; e++) { c[e] += at(i, e) * w; c[e + 4] += (m.push[i * 3 + e] / h) * w; }
    c[3] += w; cells.set(k, c);
  }
  const C = [...cells.values()].map((c) => [c[0] / c[3], c[1] / c[3], c[2] / c[3], c[3], c[4], c[5], c[6]]);
  for (let i = 0; i < n; i++) {
    let w = 0, x = 0, y = 0, z = 0;
    for (const c of C) { const d = (at(i, 0) - c[0]) ** 2 + (at(i, 1) - c[1]) ** 2 + (at(i, 2) - c[2]) ** 2, f = Math.exp(-d / (2 * NEAR * NEAR)); if (f < 0.01) continue; w += f * c[3]; x += f * c[4]; y += f * c[5]; z += f * c[6]; }
    w = Math.max(w, 3);
    [x, y, z].forEach((u, k) => { const j = i * 3 + k, v = m.s.first[i] * 3 + k; m.want[j] = (m.want[j] + (u / w) * 0.7) * 0.99; m.move[j] = (m.rest[v] + m.want[j] - m.pos[v]) / 0.8; });
  }
}

// The inner wall of a hollow organ goes as the outer one beside it, so that the wall stays as thick as it was.
function lining(m) {
  const first = m.s.first, at = (i) => first[i] * 3;
  if (!m.beside) {
    const outer = first.map((v, i) => i).filter((i) => !m.inner.points[first[i]]);
    m.beside = first.map((v, i) => {
      if (!m.inner.points[v]) return null;
      const d = outer.map((j) => [j, Math.hypot(m.rest[at(j)] - m.rest[v * 3], m.rest[at(j) + 1] - m.rest[v * 3 + 1], m.rest[at(j) + 2] - m.rest[v * 3 + 2])]).sort((x, y) => x[1] - y[1]).slice(0, 6), far = d[d.length - 1][1] * 1.01;
      return d.map(([j, e]) => [j, ((far - e) / (far * (e + 0.2))) ** 2]);
    });
  }
  const gone = new Float64Array(first.length * 3);
  for (let i = 0; i < first.length; i++) for (let k = 0; k < 3; k++) gone[i * 3 + k] = m.pos[at(i) + k] - m.rest[at(i) + k] + m.move[i * 3 + k] * 0.8;
  m.beside.forEach((l, i) => { if (!l) return; let w = 0; const U = [0, 0, 0]; for (const [j, f] of l) { w += f; for (let k = 0; k < 3; k++) U[k] += gone[j * 3 + k] * f; } for (let k = 0; k < 3; k++) m.move[i * 3 + k] = (m.rest[at(i) + k] + U[k] / w - m.pos[at(i) + k]) / 0.8; });
}

// The near way out is not always the right one: more than halfway into a thin part, it leads out on the far
// side, and one part would be pushed through the other instead of back. So:
// - into a thin part, a surface goes back the way its own flesh lies (a bone's too: it is the muscle that
//   then goes, off the bone and not down through it);
// - of two sheets (the diaphragm and the muscle of the belly's wall) one is the inner and the other
//   the outer all over, as they mostly are at the start, seen from the middle of the two (if they
//   clearly are: the sheets round the straight muscle of the belly go before it and behind it);
// - where a thin part is in another with both its sides (a bone right through a muscle, the wall of the
//   gut), the whole of
//   it goes the one way that is the shorter in all.
// Gives the pushes that this changes, by their place in S.
const orders = new Map(); // of each two sheets, by their names without the side: the votes, then which is the outer
function layers(a, b, S, voting = false) {
  const turned = new Map(), at = [new Map(), new Map()], E = [], deep = [], g = [0, 0, 0];
  const mid = [0, 1, 2].map((k) => (Math.min(a.box[k], b.box[k]) + Math.max(a.box[k + 3], b.box[k + 3])) / 2);
  const trunk = mid[2] > 820 && mid[2] < 1500 && Math.max(Math.abs(mid[0]), Math.abs((a.box[0] + a.box[3]) / 2), Math.abs((b.box[0] + b.box[3]) / 2)) < 130; // (there, from the axis of the body, level)
  if (trunk) { mid[0] = 0; mid[1] = -105; }
  const place = (m, i) => { const v = m.s.first[i] * 3; return [m.pos[v], m.pos[v + 1], m.pos[v + 2]]; };
  const over = (m, i) => (m.s && !m.inner && m.s.afrom[i] < m.s.afrom[i + 1] ? m.s.across[m.s.afrom[i]] : -1); // the point across, where it is thin
  const dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2], less = (x, y) => [x[0] - y[0], x[1] - y[1], x[2] - y[2]];
  for (let s = 0; s < S.length; s += 9) { const p = S[s] ? b : a; at[S[s]].set(p.s.id[S[s + 1]], s); }
  const sheet = (m) => (m.sheet ??= m.layer !== 'skeleton' && !m.inner ? m.s.first.reduce((n, _, i) => n + (m.s.afrom[i] < m.s.afrom[i + 1]), 0) / m.s.first.length > 0.8 : false), sheets = sheet(a) && sheet(b);
  let vote = 0, votes = 0;
  const key = [a.base, b.base].sort().join('|'), way1 = a.base <= b.base ? 1 : -1;
  const order = voting ? 0 : (orders.get(key) || 0) * way1; // 1: a is the outer
  for (let s = 0; s < S.length; s += 9) {
    const way = S[s], p = way ? b : a, q = way ? a : b, depth = S[s + 2];
    if (p.layer === 'nerves' || q.layer === 'nerves') continue;
    const i = p.s.id[S[s + 1]], X = place(p, i), hit = [S[s + 3], S[s + 4], S[s + 5]], u = less(hit, X).map((x) => x / depth);
    const po = over(p, i), qi = q.s ? q.s.id[S[s + 6]] : -1, qo = qi < 0 ? -1 : over(q, qi), r = less(X, mid), l0 = trunk ? (r[2] = 0) : 0, l = Math.hypot(...r) || 1;
    const e = { s, way, i, u, depth, po, X, thick: 0, look: dot(u, r) / l, N: (p.N ||= normals(p, p.s.id, p.s.first.length)) };
    if (qo >= 0 && q.give) { // (never through a bone, however thin)
      const Q = place(q, qo);
      e.thick = Math.max(depth, Math.abs(dot(less(hit, Q), u)));
      if (po >= 0 && sheets) { const P = place(p, po), w = (dot([0, 1, 2].map((k) => X[k] + P[k] - hit[k] - Q[k]), r) / l) * (way ? -1 : 1); vote += w; votes += Math.abs(w); e.both = true; }
    }
    if (po >= 0 && !(e.both && order)) {
      const t = at[way].get(po);
      if (t !== undefined) { const U = less([S[t + 3], S[t + 4], S[t + 5]], place(p, po)); if (dot(u, U) < -0.5 * S[t + 2]) { e.far = Math.hypot(...less(X, place(p, po))); deep.push(e); e.slab = true; for (let k = 0; k < 3; k++) g[k] += u[k] * (S[t + 2] - depth) * (way ? -1 : 1); } }
    }
    E.push(e);
  }
  if (voting) { if (votes) { const v = orders.get(key) || [0, 0]; v[0] += vote * way1; v[1] += votes; orders.set(key, v); } return turned; }
  for (const { s, way, i, u, depth, thick, look, both, slab, N } of E) {
    if (!thick) { if (!slab && u[0] * N[i * 3] + u[1] * N[i * 3 + 1] + u[2] * N[i * 3 + 2] > 0.4) turned.set(s, null); continue; } // (deep in a thick part, the near way out leads on through it: the points behind this one know better)
    if (slab && !(both && order)) continue;
    const wrong = both && order && Math.abs(look) > 0.25 ? Math.sign(look) !== order * (way ? -1 : 1) : u[0] * N[i * 3] + u[1] * N[i * 3 + 1] + u[2] * N[i * 3 + 2] > 0.3;
    if (wrong) turned.set(s, u.map((x) => -x * (thick - depth + GAP)));
  }
  for (const { s, way, u, depth, far } of deep) if (dot(u, g) * (way ? -1 : 1) < 0) turned.set(s, u.map((x) => -x * (S[at[way].get((way ? b : a).s.across[(way ? b : a).s.afrom[(way ? b : a).s.id[S[s + 1]]]]) + 2] + far + GAP)));
  return turned;
}

// Nerves are cords: a push bends the cord there, and what joins it, as a piece of space is bent, so that it
// stays round and its branches stay on it. Every point goes as the pushes within BEND of it say, on its
// own mesh and on those that it is joined to; where a nerve comes out of the brain or the cord it is held.
const BEND = 9; // mm
// The slices of a cord: for every point, which way the cord runs there (across all the ways its faces look),
// and the points near it, each weighed by how far along the cord it is, whatever side of it it is on. So
// all the points of one slice get the same mean, and the slice moves as one. The points of the nerves it is
// joined to count too, so that the two go on meeting.
const ALONG = 10; // mm
function slices(moving, joined) {
  const cell = 2.5 * ALONG, around = [];
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) around.push([a, b, c]);
  for (const m of moving) {
    const n = m.s.first.length, P = m.rest;
    m.want = new Float64Array(n * 3);
    m.look = m.s.first.map(() => new Float64Array(6));
    m.grid = new Map();
    m.s.first.forEach((v, i) => { const k = [0, 1, 2].map((e) => Math.floor(P[v * 3 + e] / cell)).join(); if (!m.grid.has(k)) m.grid.set(k, []); m.grid.get(k).push(i); });
    for (let t = 0; t < m.idx.length; t += 3) {
      const [a, b, c] = [m.idx[t] * 3, m.idx[t + 1] * 3, m.idx[t + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
      const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx, l = Math.sqrt(x * x + y * y + z * z) || 1;
      for (let k = 0; k < 3; k++) { const L = m.look[m.s.id[m.idx[t + k]]]; L[0] += (x * x) / l; L[1] += (y * y) / l; L[2] += (z * z) / l; L[3] += (x * y) / l; L[4] += (x * z) / l; L[5] += (y * z) / l; }
    }
  }
  for (const m of moving) {
    const { first, afrom, across } = m.s, P = m.rest;
    m.slice = first.map((v, i) => {
      const X = P[v * 3], Y = P[v * 3 + 1], Z = P[v * 3 + 2], near = [], C = [X, Y, Z].map((u) => Math.floor(u / cell));
      for (const o of joined.get(m)) for (const d of around) for (const j of o.grid.get([C[0] + d[0], C[1] + d[1], C[2] + d[2]].join()) || []) { const w = o.s.first[j] * 3; near.push([o, j, o.rest[w] - X, o.rest[w + 1] - Y, o.rest[w + 2] - Z]); }
      let wide = 1;
      for (let e = afrom[i]; e < afrom[i + 1]; e++) { const w = first[across[e]] * 3; wide = Math.max(wide, Math.hypot(P[w] - X, P[w + 1] - Y, P[w + 2] - Z)); }
      const S = new Float64Array(6);
      for (const [o, j, x, y, z] of near) { if (o !== m) continue; const w = Math.exp(-(x * x + y * y + z * z) / (2 * (wide * 1.2 + 1) ** 2)); if (w > 0.01) for (let k = 0; k < 6; k++) S[k] += m.look[j][k] * w; }
      // the way least looked: the leading one of what is left when these are taken from their sum
      const tr = S[0] + S[1] + S[2] || 1;
      let q = [0.31, 0.62, 0.72];
      for (let it = 0; it < 40; it++) { const w = [(tr - S[0]) * q[0] - S[3] * q[1] - S[4] * q[2], (tr - S[1]) * q[1] - S[3] * q[0] - S[5] * q[2], (tr - S[2]) * q[2] - S[4] * q[0] - S[5] * q[1]], l = Math.hypot(...w) || 1; q = w.map((x) => x / l); }
      const list = [];
      for (const [o, j, x, y, z] of near) {
        const along = x * q[0] + y * q[1] + z * q[2], off = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along));
        if (off < wide * 1.3 + 0.5 + Math.abs(along) * 0.5 && Math.abs(along) < 2.5 * ALONG) list.push([o, j * 3, Math.exp(-(along * along) / (2 * ALONG * ALONG))]);
      }
      return list;
    });
    m.look = null;
  }
}
const EASE = 0.96; // what is left of a push the round after: the cord eases back as the flesh round it gives way
// The pushes add up in `want`, and a cord goes where the slices' means of that say: so it bends smoothly,
// and what the smoothing takes from a push comes back in the next.
function keepRound(moving, joined) {
  if (!moving[0].slice) slices(moving, joined);
  for (const m of moving) for (let i = 0; i < m.want.length; i++) m.want[i] = (m.want[i] + m.move[i]) * EASE;
  for (const m of moving) m.slice.forEach((l, i) => {
    let w = 0, x = 0, y = 0, z = 0;
    for (const [o, j, f] of l) { w += f; x += o.want[j] * f; y += o.want[j + 1] * f; z += o.want[j + 2] * f; }
    const v = m.s.first[i] * 3;
    m.move[i * 3] = (x / w - m.pos[v] + m.rest[v]) / 0.8; m.move[i * 3 + 1] = (y / w - m.pos[v + 1] + m.rest[v + 1]) / 0.8; m.move[i * 3 + 2] = (z / w - m.pos[v + 2] + m.rest[v + 2]) / 0.8;
  });
}
function bend(moving, ties) {
  const joined = new Map(moving.map((m) => [m, new Set([m])])), cell = 3 * BEND;
  for (const { a, b, list } of ties) {
    if (b.give) { joined.get(a).add(b); joined.get(b).add(a); } else for (const [p] of list) { a.held[p] += 3; } // (and pushed nowhere)
  }
  for (const m of moving) { m.move = new Float64Array(m.held.length * 3); m.felt = new Float64Array(m.held.length); }
  const grid = new Map();
  moving.forEach((m) => m.s.first.forEach((v, i) => { const k = [0, 1, 2].map((c) => Math.floor(m.pos[v * 3 + c] / cell)).join(); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([m, i, v]); }));
  for (const m of moving) m.s.first.forEach((v, i) => {
    if (!m.held[i]) return;
    const x = m.pos[v * 3], y = m.pos[v * 3 + 1], z = m.pos[v * 3 + 2], [a, b, c] = [x, y, z].map((u) => Math.floor(u / cell)), T = [0, 1, 2].map((k) => m.push[i * 3 + k] / m.held[i]), near = joined.get(m);
    for (let da = -1; da < 2; da++) for (let db = -1; db < 2; db++) for (let dc = -1; dc < 2; dc++) for (const [n, j, w] of grid.get([a + da, b + db, c + dc].join()) || []) {
      if (!near.has(n)) continue;
      const d = (n.pos[w * 3] - x) ** 2 + (n.pos[w * 3 + 1] - y) ** 2 + (n.pos[w * 3 + 2] - z) ** 2, k = Math.exp(-d / (2 * BEND * BEND));
      if (k < 0.012) continue;
      n.felt[j] += k; for (let e = 0; e < 3; e++) n.move[j * 3 + e] += T[e] * k;
    }
  });
  for (const m of moving) m.felt.forEach((f, i) => { const w = Math.max(f, 1); for (let e = 0; e < 3; e++) m.move[i * 3 + e] /= w; });
  keepRound(moving, joined);
}

// Moves the meshes of `all` out of each other. Gives how it went; each mesh keeps `rest`, where it was.
export async function untangle(all, { rounds = 30, give, soft = SOFT, log = () => {}, stop = 0.5 } = {}) {
  const shared = (a) => { const s = new Float32Array(new SharedArrayBuffer(a.length * 4)); s.set(a); return s; };
  // (a step takes what it is given as its rest: what it adds is smooth, and nothing done before springs back)
  for (const m of all) { m.home = m.rest || m.pos.slice(); m.rest = m.pos.slice(); m.beside = undefined; m.pos = shared(m.pos); m.sheet = m.want = m.slice = m.ring = m.times = undefined; m.tree = m.lump = null; m.give = give(m); m.s = surface(m); if (m.s.full) m.s.full = volume({ pos: m.home, idx: m.idx }); }
  const stamp = new Int32Array(new SharedArrayBuffer(all.length * 4));
  const meet = (a, b, far = 0) => { const x = a.box, y = b.box; return x[0] < y[3] + far && y[0] < x[3] + far && x[1] < y[4] + far && y[1] < x[4] + far && x[2] < y[5] + far && y[2] < x[5] + far; };
  // joined parts: where they touch at the start, each point there and the nearest of the other
  const ties = [], spot = new Vector3(), hit = {};
  for (const a of all) for (const b of all) {
    if (a === b || !a.give || !meet(a, b, 2)) continue;
    const r = rule(a, b);
    if (!r || !r.joined) continue;
    const list = [], I = tree(b).geometry.index.array;
    a.s.first.forEach((v, p) => { const h = b.tree.closestPointToPoint(spot.set(a.pos[v * 3], a.pos[v * 3 + 1], a.pos[v * 3 + 2]), hit, 0, 2.5); if (h && h.distance < 2) list.push([p, b.give ? b.s.id[I[h.faceIndex * 3]] : -1]); });
    if (list.length) ties.push({ a, b, list, share: b.give ? a.give / (a.give + b.give) : 0 });
  }
  const pairs = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) if (all[i].give + all[j].give > 0 && meet(all[i], all[j], 15) && !rule(all[i], all[j])) pairs.push({ i, j, clear: '' });
  for (const m of all) if (HOLLOW.test(m.base) && m.layer === 'organs' && m.give && m.inner === undefined) m.inner = innerWall(m);
  const plain = all.map(({ layer, name, pos, idx, box, inner }) => ({ layer, name, pos, idx: inner ? idx.filter((_, i) => !inner.faces[Math.floor(i / 3)]) : idx, box, inner: inner ? inner.points : null }));
  const hollow = all.filter((m) => m.inner);
  if (hollow.length) log('  hollow: ' + hollow.map((m) => `${m.name} ${(m.inner.share * 100).toFixed(0)}%`).join(', '));
  const team = Array.from({ length: availableParallelism() }, () => new Worker(fileURLToPath(import.meta.url), { workerData: { untangle: true, all: plain, stamp } }));
  const search = (work) => new Promise((ok, no) => {
    const out = [], lots = [];
    for (let i = 0; i < work.length; i += 24) lots.push(work.slice(i, i + 24));
    let open = lots.length;
    if (!open) return ok(out);
    for (const w of team) {
      w.removeAllListeners();
      w.on('error', no);
      const more = () => { const lot = lots.pop(); if (lot) w.postMessage(lot); };
      w.on('message', (r) => { out.push(...r); if (--open) more(); else ok(out); });
      more();
    }
  });
  const history = [];
  log(`${all.filter((m) => m.give).length} meshes that may move, ${all.filter((m) => !m.give).length} that stay, ${pairs.length} pairs, ${ties.length} ties`);
  for (let round = 0; round <= rounds; round++) {
    for (const m of all) if (m.give) { m.push = new Float64Array(m.s.first.length * 3); m.held = new Float32Array(m.s.first.length); }
    let deepest = 0, count = 0, worst = '';
    const key = (p) => stamp[p.i] + ',' + stamp[p.j];
    const found = await search(pairs.map((p, n) => [p.i, p.j, n]).filter(([, , n]) => pairs[n].clear !== key(pairs[n])));
    history.left = [];
    if (!round) { // (no clear order: 0)
      for (const [n, S] of found) if (S.length) { const k = [all[pairs[n].i].base, all[pairs[n].j].base].sort().join('|'); if (!orders.has(k) || Array.isArray(orders.get(k))) layers(all[pairs[n].i], all[pairs[n].j], S, true); }
      for (const [k, v] of orders) if (Array.isArray(v)) orders.set(k, Math.abs(v[0]) > 0.3 * v[1] ? Math.sign(v[0]) : 0);
    }
    for (const m of all) if (m.give) m.N = null;
    for (const [n, S] of found) {
      const { i: A, j: B } = pairs[n];
      if (!S.length) { pairs[n].clear = key(pairs[n]); continue; }
      let d = 0;
      const turned = layers(all[A], all[B], S);
      for (let s = 0; s < S.length; s += 9) {
        const [way, v, depth, x, y, z, ...to] = S.subarray(s, s + 9), p = all[way ? B : A], q = all[way ? A : B], share = p.give / (p.give + q.give), f = (depth + GAP) / depth;
        d = Math.max(d, depth);
        if (turned.get(s) === null) continue;
        const D = turned.get(s) || [(x - p.pos[v * 3]) * f, (y - p.pos[v * 3 + 1]) * f, (z - p.pos[v * 3 + 2]) * f];
        if (p.give) { const i = p.s.id[v], w = q.give ? 1 : FIRM; p.held[i] += w; for (let k = 0; k < 3; k++) p.push[i * 3 + k] += D[k] * share * w; }
        if (q.give) for (const c of to) { const i = q.s.id[c], w = p.give ? 1 : FIRM; q.held[i] += w; for (let k = 0; k < 3; k++) q.push[i * 3 + k] -= D[k] * (1 - share) * w; } // and the other's surface there goes the other way
      }
      if (d > 0.5) { count++; history.left.push([d, all[A].name, all[B].name]); }
      if (d > deepest) { deepest = d; worst = all[A].name + ' / ' + all[B].name; }
    }
    history.push({ deepest, count });
    if (round % 5 === 0 || deepest < stop || round === rounds) log(`  round ${round}: ${count} pairs deeper than 0.5 mm, deepest ${deepest.toFixed(1)} mm (${worst})`);
    if (deepest < stop || round === rounds) break;
    // spread each mesh's pushes over the surface round them
    const cords = all.filter((m) => m.give && m.layer === 'nerves');
    if (cords.length) bend(cords, ties.filter((t) => t.a.layer === 'nerves'));
    for (const m of all) {
      if (!m.give || m.layer === 'nerves') continue;
      const { from, next, sum, afrom, across, firm, full } = m.s, n = m.held.length, D = new Float64Array(n * 3);
      m.move = D;
      const lost = full ? 1 - volume(m) / full : 0;
      if (!m.held.some((h) => h)) { if (Math.abs(lost) > 0.02) fill(m, lost); continue; }
      const T = m.push.map((x, i) => x / (m.held[Math.floor(i / 3)] || 1));
      D.set(T);
      for (let it = 0; it < 60; it++) for (let i = 0; i < n; i++) {
        const hold = m.held[i] ? 1.5 : 0, c = 1 / (from[i + 1] - from[i] || 1), w = hold + sum[i];
        let x = 0, y = 0, z = 0;
        for (let e = from[i]; e < from[i + 1]; e++) { const j = next[e] * 3; x += D[j]; y += D[j + 1]; z += D[j + 2]; }
        x *= c; y *= c; z *= c;
        for (let e = afrom[i]; e < afrom[i + 1]; e++) { const j = across[e] * 3, f = firm[e]; x += D[j] * f; y += D[j + 1] * f; z += D[j + 2] * f; }
        if (w) { D[i * 3] = (T[i * 3] * hold + x) / w; D[i * 3 + 1] = (T[i * 3 + 1] * hold + y) / w; D[i * 3 + 2] = (T[i * 3 + 2] * hold + z) / w; }
      }
      if (Math.abs(lost) > 0.02) fill(m, lost);
    }
    for (const m of all) if (m.give && m.layer !== 'nerves' && !isTube(m)) { if (isBundle(m)) bundle(m); else soften(m, soft); }
    const tubes = all.filter((m) => m.give && isTube(m));
    if (tubes.length) rings(tubes, ties);
    for (let it = 0; it < 3; it++) for (const { a, b, list, share } of ties) if (a.layer !== 'nerves' && !isTube(a) && !isBundle(a)) for (const [p, q] of list) for (let k = 0; k < 3; k++) {
      const gone = (m, i) => { const v = m.s.first[i] * 3 + k; return m.pos[v] - m.rest[v] + m.move[i * 3 + k] * 0.8; }, x = gone(a, p), y = q < 0 ? 0 : gone(b, q);
      a.move[p * 3 + k] += ((y - x) * share) / 0.8; // (they go equally far; the stiffer one leads)
    }
    for (const m of all) if (m.inner && m.give && !isTube(m) && !isBundle(m)) lining(m);
    all.forEach((m, i) => {
      if (!m.give || !m.move.some((x) => Math.abs(x) > 0.002)) return;
      for (let v = 0; v < m.s.id.length; v++) for (let k = 0; k < 3; k++) m.pos[v * 3 + k] += m.move[m.s.id[v] * 3 + k] * 0.8;
      stamp[i]++;
    });
  }
  await Promise.all(team.map((w) => w.terminate()));
  for (const m of all) m.rest = m.home;
  for (const m of all) { m.tree = m.lump = null; const b = (m.box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); m.pos.forEach((x, i) => { const k = i % 3; b[k] = Math.min(b[k], x); b[k + 3] = Math.max(b[k + 3], x); }); }
  return history;
}

if (isMainThread && process.argv[1] && process.argv[1].endsWith('untangle.mjs')) {
  const { readFileSync, writeFileSync } = await import('node:fs');
  const { MeshoptEncoder } = await import('meshoptimizer');
  await MeshoptEncoder.ready;
  const t0 = Date.now(), from = process.env.FROM || 'public', to = process.env.OUT, layers = ['skeleton', 'organs', 'muscles', 'nerves'];
  const only = process.env.ONLY ? new RegExp(process.env.ONLY) : /./; // (a quick trial with a few parts; what is written then is only for looking at)
  const all = (await Promise.all(layers.map((l) => readLayer(l, from)))).flat().filter((m) => m.kind !== 'skin' && m.pos.length && only.test(m.name));
  const files = Object.fromEntries(layers.slice(1).map((l) => [l, JSON.parse(readFileSync(`${from}/${l}.json`, 'utf8'))]));
  if (to && !process.env.REST) for (const l in files) if (files[l][0].untangled) throw new Error(`${l}.json has been untangled already: npm run ${l} first`);
  const start = process.env.REST; // (to go on from an earlier result, in FROM: where the layers' own builds are)
  const rest = start && new Map((await Promise.all(layers.map((l) => readLayer(l, start)))).flat().map((m) => [m.layer + m.i, m.pos]));
  for (const m of all) m.rest = rest ? rest.get(m.layer + m.i) : m.pos.slice();
  if (!process.env.REST) layInFront(all, console.log);
  const { calm } = await import('./calm.mjs'), settle = () => calm(all.filter((m) => m.layer === 'organs' || m.layer === 'muscles'), console.log); // (nerves bend slice by slice)
  for (const step of STEPS.filter((s) => !process.env.STEP || s.name === process.env.STEP)) {
    console.log(`${step.name} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    if (step.calm) settle();
    const h = await untangle(all.filter((m) => step.of.includes(m.layer)), { rounds: Math.round(Number(process.env.ROUNDS || 60) * (step.rounds || 1)), give: step.give, soft: step.soft, log: console.log });
    console.log('  left: ' + h.left.sort((a, b) => b[0] - a[0]).slice(0, 25).map(([d, a, b]) => `${a} / ${b} ${d.toFixed(1)}`).join('; '));
  }
  const far = (m) => { let most = 0, sum = 0; for (let i = 0; i < m.pos.length; i += 3) { const d = Math.hypot(m.pos[i] - m.rest[i], m.pos[i + 1] - m.rest[i + 1], m.pos[i + 2] - m.rest[i + 2]); most = Math.max(most, d); sum += d; } return [m.name, most, sum / (m.pos.length / 3)]; };
  for (const l of layers.slice(1)) {
    const F = all.filter((m) => m.layer === l).map(far).sort((x, y) => y[1] - x[1]);
    console.log(`${l}: a part moved ${(F.reduce((s, f) => s + f[2], 0) / F.length).toFixed(2)} mm in the mean; furthest ` + F.slice(0, 12).map(([n, f, a]) => `${n} ${f.toFixed(1)} (mean ${a.toFixed(1)})`).join(', '));
  }
  if (to) {
    if (!process.env.ONLY) { // (a trial has not all that these need)
      const { mendSeams, keepIn, smoothCorners, steadyWindpipe } = await import('./keep-in.mjs'), organs = all.filter((m) => m.layer === 'organs');
      steadyWindpipe(organs); smoothCorners(organs); mendSeams(organs, console.log); keepIn(organs, console.log);
      await (await import('./follow.mjs')).followAll(all.filter((m) => m.layer === 'organs'), start || from, to, console.log);
    }
    for (const [l, rec] of Object.entries(files)) { // the layer's file again, with the new positions, in a box that holds them
      const b = rec[0].bbox.slice(), mine = all.filter((m) => m.layer === l), skins = rec.slice(1).some((p) => p.kind === 'skin');
      if (!skins) for (const m of mine) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], Math.floor(m.box[k] * 100) / 100); b[k + 3] = Math.max(b[k + 3], Math.ceil(m.box[k + 3] * 100) / 100); }
      for (const m of mine) {
        const q = new Uint16Array((m.pos.length / 3) * 4);
        for (let v = 0; v < m.pos.length / 3; v++) for (let k = 0; k < 3; k++) q[v * 4 + k] = Math.max(0, Math.min(65535, Math.round(((m.pos[v * 3 + k] - b[k]) / (b[k + 3] - b[k])) * 65535)));
        rec[m.i + 1].v = Buffer.from(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(q.buffer), m.pos.length / 3, 8)).toString('base64');
      }
      rec[0].bbox = b; rec[0].untangled = true;
      writeFileSync(`${to}/${l}.json`, '[' + rec.map((r) => JSON.stringify(r)).join(',\n') + ']\n');
    }
  }
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
