// Builds the body's rig, for the poses (src/body/poses.js): where each joint is, and which joints
// each vertex of every mesh follows. It reads the four body files as they are in public/ (so it
// needs none of the sources the other body builds need) and writes:
//
//   skeleton.json   records[0].rig: the joints (see `findJoints`): name, parent, centre, axes; and
//                   the probes. Each of its parts gets `j`, the one joint a bone follows, or
//                   `sj` + `sw` (below) for a rib, a costal cartilage or a disk.
//   rig.json        for muscles.json, nerves.json and organs.json, which stay as they are: for each
//                   part in the file's order { n: its vertex count, j } or { n, sj, sw }.
//                   The page fetches it the first time the body is posed.
//   `sj` + `sw`     the joints a soft part follows and each vertex's weights, packed like the
//                   meshes (meshopt, base64): 8 bytes a vertex, four places in `sj` and four
//                   weights that add up to 255.
//
// Run it after any of build-skeleton, build-muscles, build-nerves or build-organs: `npm run rig`
// (about three minutes). ONLY=muscles works one file's weights out again and keeps the others'.
// Everything here is in the page's frame (src/body/load.js): metres, y up, the body facing +z,
// its left at +x, the floor at y = 0.
//
// The joints come from the bones' shapes: the hip and shoulder from a sphere fitted to the head of
// the femur and the humerus, the knee and elbow from the condyles, the ankle from the two malleoli,
// each vertebra's from the disk under it (see `findJoints`). DEBUG=file.json also writes the
// joints and a sample of the bones' points, to look them over.
//
// The soft parts (muscles, nerves, organs, the skin) take their joints from the bones near them
// (see `softWeights`): each vertex follows the bones it is close to, the nearest most; bones it
// cannot see inside the body (the hand hanging beside the thigh) do not count; and the weights
// are smoothed over each part, so a muscle that crosses a joint bends over a stretch of it.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(root, 'public');
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;

// ---------------------------------------------------------------- reading the files
const FILES = ['skeleton', 'muscles', 'nerves', 'organs'];
const read = (f) => JSON.parse(readFileSync(path.join(PUB, f + '.json'), 'utf8'));
const records = Object.fromEntries(FILES.map((f) => [f, read(f)]));
const sk = records.skeleton[0].bbox;
const frame = { cx: (sk[0] + sk[3]) / 2, cy: (sk[1] + sk[4]) / 2, fz: sk[2] };

// A file's parts with their points (Float32Array, page frame) and triangles.
function decode(recs) {
  const [x0, y0, z0, x1, y1, z1] = recs[0].bbox;
  const sx = (x1 - x0) / 65535, sy = (y1 - y0) / 65535, sz = (z1 - z0) / 65535;
  return recs.slice(1).map((p) => {
    const q = new Uint16Array(p.vn * 4);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(q.buffer), p.vn, 8, Buffer.from(p.v, 'base64'));
    const pos = new Float32Array(p.vn * 3);
    for (let i = 0; i < p.vn; i++) {
      pos[i * 3] = (x0 + q[i * 4] * sx - frame.cx) / 1000;
      pos[i * 3 + 1] = (z0 + q[i * 4 + 2] * sz - frame.fz) / 1000;
      pos[i * 3 + 2] = (frame.cy - (y0 + q[i * 4 + 1] * sy)) / 1000;
    }
    const idx = p.iw === 4 ? new Uint32Array(p.in) : new Uint16Array(p.in);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), p.in, p.iw, Buffer.from(p.i, 'base64'));
    return { rec: p, name: p.name, base: p.base, side: p.side, group: p.group, kind: p.kind, pos, idx, n: p.vn };
  });
}
const parts = Object.fromEntries(FILES.map((f) => [f, decode(records[f])]));

// ---------------------------------------------------------------- small vector helpers
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  unit: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mid: (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
};
// `a` made square to `b` (both then unit).
const square = (a, b) => V.unit(V.sub(a, V.mul(b, V.dot(a, b))));
const pointsOf = (p) => { const out = []; for (let i = 0; i < p.n; i++) out.push([p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]]); return out; };
const centroid = (pts) => V.mul(pts.reduce((s, p) => V.add(s, p), [0, 0, 0]), 1 / pts.length);
// The point furthest along a direction.
const extreme = (pts, dir) => pts.reduce((a, b) => (V.dot(b, dir) > V.dot(a, dir) ? b : a));
const near = (pts, c, r) => pts.filter((p) => V.dist(p, c) <= r);

// Least-squares sphere through points: { c, r }.
function fitSphere(pts) {
  // |p|^2 = 2 c.p + (r^2 - |c|^2): linear in (c, k)
  const A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  const b = [0, 0, 0, 0];
  const o = centroid(pts); // about the centroid, for the arithmetic's sake
  for (const q of pts) {
    const p = V.sub(q, o);
    const row = [2 * p[0], 2 * p[1], 2 * p[2], 1];
    const f = V.dot(p, p);
    for (let i = 0; i < 4; i++) { b[i] += row[i] * f; for (let j = 0; j < 4; j++) A[i][j] += row[i] * row[j]; }
  }
  const x = solve(A, b);
  const c = [x[0], x[1], x[2]];
  return { c: V.add(c, o), r: Math.sqrt(x[3] + V.dot(c, c)) };
}
function solve(A, b) {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
    [M[i], M[p]] = [M[p], M[i]];
    for (let k = i + 1; k < n; k++) { const f = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
  return x;
}
// The ball at the end of a long bone (the head of the femur or humerus): start from the points
// around `seed`, fit a sphere, keep the points on it, fit again.
function fitHead(pts, seed, r0) {
  let s = fitSphere(near(pts, seed, r0));
  for (let k = 0; k < 6; k++) {
    const on = pts.filter((p) => { const d = V.dist(p, s.c); return d > s.r * 0.88 && d < s.r * 1.1 && V.dist(p, seed) < r0 * 1.6; });
    if (on.length < 30) break;
    s = fitSphere(on);
  }
  return s;
}

// ---------------------------------------------------------------- the joints
const bones = parts.skeleton;
const bone = (name) => { const p = bones.find((b) => b.name === name); if (!p) throw new Error('no bone ' + name); return pointsOf(p); };
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const VERT = [ // from the pelvis up: [joint, the vertebra's name]
  ...[5, 4, 3, 2, 1].map((n) => ['L' + n, ORD[n - 1] + ' lumbar vertebra']),
  ...[12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => ['T' + n, ORD[n - 1] + ' thoracic vertebra']),
  ...[7, 6, 5, 4, 3].map((n) => ['C' + n, ORD[n - 1] + ' cervical vertebra']),
  ['C2', 'axis'], ['C1', 'atlas'],
];
const STERNUM = 'T5'; // the joint the sternum and the collarbones ride on

// (In the file a joint also has `tw: 1` if it turns about its bone's length, as the radius does:
// what follows it is placed so as to keep its girth, see src/body/scene.js.)
// Every joint: { name, parent, c (centre), x, y, z (its axes: a turn about x is flexion, about z
// abduction or a bend to the left, about y a turn about the bone's length, each positive the
// anatomical way, see src/body/rig.js), dir (which way its bone runs, for a limb) }.
function findJoints() {
  const J = [];
  const add = (name, parent, c, axes = {}, more = {}) => { J.push({ name, parent, c, x: X, y: Y, z: Z, ...axes, ...more }); };
  const sacrum = bone('sacrum');
  add('pelvis', null, centroid(sacrum));
  // The spine: each vertebra turns on the disk under it; the atlas on the axis's peg, which is
  // inside its ring; the head on the atlas.
  let below = 'pelvis';
  for (const [j, name] of VERT) {
    const disk = bones.find((b) => b.name === 'intervertebral disk of ' + name);
    const c = disk ? centroid(pointsOf(disk)) : centroid(bone('atlas'));
    add(j, below, c);
    below = j;
  }
  const atlas = bone('atlas');
  add('head', 'C1', V.add(centroid(atlas), [0, (extreme(atlas, Y)[1] - centroid(atlas)[1]) * 0.8, 0]));

  for (const side of ['left', 'right']) {
    const S = side === 'left' ? 'L' : 'R';
    const out = side === 'left' ? X : [-1, 0, 0]; // away from the midline
    const flip = side === 'left' ? 1 : -1;
    // ---- the arm
    const clav = bone(side + ' clavicle'), scap = bone(side + ' scapula'), hum = bone(side + ' humerus');
    const rad = bone(side + ' radius'), ulna = bone(side + ' ulna');
    const sc = centroid(near(clav, extreme(clav, V.mul(out, -1)), 0.014));
    const ac = centroid(near(clav, extreme(clav, out), 0.014));
    // The humerus's head faces the midline, up and a little back.
    const top = extreme(hum, Y);
    const headSeed = extreme(near(hum, top, 0.06), V.unit(V.add(V.mul(out, -1), [0, 0.5, -0.2])));
    const gh = fitHead(hum, headSeed, 0.024);
    const humLow = hum.filter((p) => p[1] < extreme(hum, [0, -1, 0])[1] + 0.022);
    const epiOut = extreme(humLow, out), epiIn = extreme(humLow, V.mul(out, -1));
    const elbow = centroid(humLow);
    const radTop = centroid(near(rad, extreme(rad, Y), 0.014)); // the radius's head
    const ulnaLow = centroid(near(ulna, extreme(ulna, [0, -1, 0]), 0.014)); // the ulna's head, at the wrist
    const carp = (n) => centroid(bone(side + ' ' + n));
    const wrist = V.mid(carp('lunate'), carp('capitate'));
    const mc3 = bone(side + ' third metacarpal bone');
    const knuckle = centroid(near(mc3, extreme(mc3, [0, -1, 0]), 0.01));
    const armDir = V.unit(V.sub(elbow, gh.c));
    const foreDir = V.unit(V.sub(wrist, elbow));
    const handDir = V.unit(V.sub(knuckle, wrist));
    const elbowAxis = square(V.mul(V.sub(epiOut, epiIn), flip), foreDir); // points to the body's left on both sides
    const wristAxis = square(V.mul(V.sub(carp('scaphoid'), carp('triquetral')), flip), handDir);
    add('clavicle' + S, STERNUM, sc, {}, { side, dir: V.unit(V.sub(ac, sc)) });
    add('scapula' + S, 'clavicle' + S, ac, {}, { side });
    add('humerus' + S, 'scapula' + S, gh.c, { y: armDir, x: square(X, armDir), z: V.cross(square(X, armDir), armDir) }, { side, dir: armDir, r: gh.r });
    // The elbow bends about the line through the humerus's epicondyles; flexion brings the forearm forward.
    add('ulna' + S, 'humerus' + S, elbow, { x: elbowAxis, y: foreDir, z: V.cross(elbowAxis, foreDir) }, { side, dir: foreDir });
    // The radius turns about the line from its head to the ulna's head, carrying the hand.
    const turnAxis = V.unit(V.sub(ulnaLow, radTop));
    add('radius' + S, 'ulna' + S, radTop, { y: turnAxis, x: square(elbowAxis, turnAxis), z: V.cross(square(elbowAxis, turnAxis), turnAxis) }, { side, dir: turnAxis });
    add('hand' + S, 'radius' + S, wrist, { x: wristAxis, y: handDir, z: V.cross(wristAxis, handDir) }, { side, dir: handDir });

    // ---- the leg
    const fem = bone(side + ' femur'), tib = bone(side + ' tibia'), fib = bone(side + ' fibula');
    const fTop = extreme(fem, Y);
    const fSeed = extreme(near(fem, fTop, 0.09), V.unit(V.add(V.mul(out, -1), [0, 0.6, 0])));
    const hip = fitHead(fem, fSeed, 0.026);
    const femLow = fem.filter((p) => p[1] < extreme(fem, [0, -1, 0])[1] + 0.045);
    const kOut = extreme(femLow, out), kIn = extreme(femLow, V.mul(out, -1));
    const knee = centroid(femLow);
    const malIn = extreme(tib, [0, -1, 0]), malOut = extreme(fib, [0, -1, 0]);
    const ankle = V.mid(malIn, malOut);
    const heads = ['first', 'second', 'third', 'fourth', 'fifth'].map((n) => { const m = bone(`${side} ${n} metatarsal bone`); return centroid(near(m, extreme(m, Z), 0.012)); });
    const ball = centroid(heads);
    const heel = extreme(bone(side + ' calcaneus'), [0, 0, -1]);
    const toeTip = extreme(bone(`distal phalanx of ${side} second toe`), Z);
    const thighDir = V.unit(V.sub(knee, hip.c));
    const shinDir = V.unit(V.sub(ankle, knee));
    const footDir = V.unit(V.sub(ball, [heel[0], ball[1], heel[2]])); // along the sole, heel to toes
    const kneeAxis = square(V.mul(V.sub(kOut, kIn), flip), shinDir);
    const ankleAxis = square(V.mul(V.sub(malOut, malIn), flip), shinDir);
    const toeAxis = square(V.mul(V.sub(heads[4], heads[0]), flip), footDir);
    add('femur' + S, 'pelvis', hip.c, { y: thighDir, x: square(X, thighDir), z: V.cross(square(X, thighDir), thighDir) }, { side, dir: thighDir, r: hip.r });
    add('tibia' + S, 'femur' + S, knee, { x: kneeAxis, y: shinDir, z: V.cross(kneeAxis, shinDir) }, { side, dir: shinDir });
    // The kneecap slides round the end of the femur as the knee bends (src/body/rig.js turns it).
    add('patella' + S, 'femur' + S, knee, { x: kneeAxis, y: shinDir, z: V.cross(kneeAxis, shinDir) }, { side });
    add('foot' + S, 'tibia' + S, ankle, { x: ankleAxis, y: V.cross(footDir, square(ankleAxis, footDir)), z: footDir }, { side, dir: footDir });
    add('toes' + S, 'foot' + S, ball, { x: toeAxis, y: V.cross(footDir, toeAxis), z: footDir }, { side, dir: V.unit(V.sub(toeTip, ball)) });
  }
  return J;
}
const joints = findJoints();
const jointIndex = Object.fromEntries(joints.map((j, i) => [j.name, i]));
for (const j of joints) j.p = j.parent === null ? -1 : jointIndex[j.parent];


// ---------------------------------------------------------------- which joint each bone follows
const SIDE = { left: 'L', right: 'R' };
function jointOfBone(b) {
  const n = b.name, S = SIDE[b.side] || '';
  const v = VERT.find(([, name]) => name === n);
  if (v) return v[0];
  if (b.group === 'skull' || b.group === 'teeth') return n === 'hyoid bone' ? 'C3' : 'head';
  if (n === 'sacrum' || b.base === 'hip bone') return 'pelvis';
  if (/manubrium|sternum|xiphoid/.test(n)) return STERNUM;
  if (b.base === 'clavicle') return 'clavicle' + S;
  if (b.base === 'scapula') return 'scapula' + S;
  if (b.base === 'humerus' || b.base === 'ulna' || b.base === 'radius' || b.base === 'femur' || b.base === 'patella') return b.base + S;
  if (b.base === 'tibia' || b.base === 'fibula') return 'tibia' + S;
  if (b.group === 'hand') return 'hand' + S;
  if (b.group === 'foot') return (/phalanx/.test(n) ? 'toes' : 'foot') + S;
  return null; // a rib, a costal cartilage, a disk: see softBones
}

// ---------------------------------------------------------------- weights
// A soft part's weights while they are worked out: for each vertex a Map joint -> weight.
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// The nearest of some points to p: its distance.
const nearestDist = (pts, p) => { let best = Infinity; for (const q of pts) { const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; if (d < best) best = d; } return Math.sqrt(best); };

// The rib cage bends a little with the spine, as ribs and their cartilage do: the back end of a
// rib is fixed to its vertebra, its front end goes partly with the sternum, and the cartilage
// takes up the rest. The two lowest ribs float, and go with their vertebrae alone. A disk is
// shared between the vertebra above it and the one below.
function softBones() {
  const out = new Map(); // part -> weights
  const sternum = bones.filter((b) => /manubrium|sternum|xiphoid/.test(b.name)).flatMap(pointsOf);
  const ribs = {};
  for (const b of bones) {
    const m = b.name.match(/^(left|right) (\w+) rib$/);
    if (!m) continue;
    const n = ORD.indexOf(m[2]) + 1, pts = pointsOf(b), j = jointIndex['T' + n];
    const k = n <= 7 ? 0.5 : n <= 10 ? 0.35 : 0; // how far the front end goes with the sternum
    const head = extreme(pts, m[1] === 'left' ? [-1, 0, -0.6] : [1, 0, -0.6]); // by the spine
    const tip = n <= 10 ? extreme(pts, [m[1] === 'left' ? -0.4 : 0.4, -0.3, 1]) : null;
    ribs[m[1] + n] = { pts, j, k, tip };
    if (!k || j === jointIndex[STERNUM]) { b.joint = j; continue; }
    const reach = V.dist(head, tip);
    out.set(b, pts.map((p) => { const w = k * smoothstep(0.3, 1, V.dist(p, head) / reach); return new Map([[j, 1 - w], [jointIndex[STERNUM], w]]); }));
  }
  for (const b of bones) {
    if (b.kind !== 'cartilage') continue;
    const pts = pointsOf(b);
    const m = b.name.match(/^(left|right) (\w+ )?costal cartilage$/);
    if (m) {
      // (The one piece without a number is the shared cartilage of the eighth to tenth ribs.)
      const mine = m[2] ? [ribs[m[1] + (ORD.indexOf(m[2].trim()) + 1)]] : [8, 9, 10].map((n) => ribs[m[1] + n]);
      out.set(b, pts.map((p) => {
        const rib = mine.reduce((a, r) => (nearestDist(r.pts, p) < nearestDist(a.pts, p) ? r : a));
        const dr = V.dist(p, rib.tip), ds = nearestDist(sternum, p);
        const w = rib.k + (1 - rib.k) * (dr / (dr + ds + 1e-9));
        const map = new Map([[rib.j, 1 - w]]);
        map.set(jointIndex[STERNUM], (map.get(jointIndex[STERNUM]) || 0) + w);
        return map;
      }));
      continue;
    }
    const d = b.name.match(/^intervertebral disk of (.+)$/);
    const at = VERT.findIndex(([, name]) => name === d[1]);
    const up = jointIndex[VERT[at][0]], down = joints[up].p;
    const above = bone(VERT[at][1]), under = at ? bone(VERT[at - 1][1]) : bone('sacrum');
    out.set(b, pts.map((p) => { const da = nearestDist(above, p), du = nearestDist(under, p); const w = du / (da + du + 1e-9); return new Map([[up, w], [down, 1 - w]]); }));
  }
  return out;
}

// A vertex follows four joints at most. Where more have a say, the smallest gives its share to
// the joint nearest it along the skeleton that stays, vertebrae first: next to each other they
// move nearly alike, so little changes, where simply dropping the fifth joint would let a
// shoulder muscle's hold on the arm come and go from one vertex to the next.
const spineJoint = (j) => /^[LTC]\d+$/.test(joints[j].name);
const hops = (a, b) => { // steps between two joints along the skeleton
  const up = (j) => { const path = []; for (let x = j; x >= 0; x = joints[x].p) path.push(x); return path; };
  const pa = up(a), pb = up(b);
  for (let i = 0; i < pa.length; i++) { const k = pb.indexOf(pa[i]); if (k >= 0) return i + k; }
  return 99;
};
function fewest(list) {
  list = list.map(([j, w]) => [j, w]);
  while (list.length > 4) {
    const spine = list.filter(([j]) => spineJoint(j));
    const pool = spine.length >= 2 ? spine : list;
    const least = pool.reduce((a, b) => (b[1] < a[1] ? b : a));
    const rest = (spine.length >= 2 ? spine : list).filter((e) => e !== least);
    const to = rest.reduce((a, b) => (hops(b[0], least[0]) < hops(a[0], least[0]) ? b : a));
    to[1] += least[1];
    list = list.filter((e) => e !== least);
  }
  return list;
}

// Packs a part's weights into its record: the joints it uses (`sj`) and, for each vertex, four
// places in that list and four weights out of 255 (`sw`). A part whose every vertex follows one
// joint only says which (`j`).
function setWeights(part, weights, rec = part.rec) {
  delete rec.j; delete rec.sj; delete rec.sw;
  if (typeof weights === 'number') { rec.j = weights; return; }
  // (A joint with less than a fiftieth of a vertex is let go: it moves the vertex by less than
  // can be seen, and a vertex with fewer joints packs smaller.)
  const rows = weights.map((map) => {
    const all = [...map].filter(([, w]) => w > 0);
    const total = all.reduce((t, [, w]) => t + w, 0);
    const list = fewest(all.filter(([, w]) => w >= total * 0.02)).sort((a, b) => b[1] - a[1]);
    const sum = list.reduce((t, [, w]) => t + w, 0);
    const bytes = list.map(([, w]) => Math.round((w / sum) * 255));
    bytes[0] += 255 - bytes.reduce((t, x) => t + x, 0);
    return list.map(([j], i) => [j, bytes[i]]).filter(([, x]) => x > 0);
  });
  const used = [...new Set(rows.flatMap((r) => r.map(([j]) => j)))].sort((a, b) => a - b);
  if (used.length === 1) { rec.j = used[0]; return; }
  if (used.length > 255) throw new Error(part.name + ': too many joints');
  // Each vertex's joints in the order of the part's list, the unused places repeating the first:
  // neighbouring vertices then differ by little, which the packing likes.
  const buf = new Uint8Array(rows.length * 8);
  rows.forEach((r, i) => {
    r.sort((a, b) => a[0] - b[0]);
    for (let k = 0; k < 4; k++) { buf[i * 8 + k] = used.indexOf((r[k] || r[0])[0]); buf[i * 8 + 4 + k] = r[k] ? r[k][1] : 0; }
  });
  rec.sj = used;
  rec.sw = Buffer.from(MeshoptEncoder.encodeVertexBuffer(buf, rows.length, 8)).toString('base64');
}

// ---------------------------------------------------------------- the skeleton
const soft = softBones();
const rigidPoints = joints.map(() => []); // each joint's own bones, for the probes below
for (const b of bones) {
  if (soft.has(b)) { setWeights(b, soft.get(b)); continue; }
  const j = b.joint !== undefined ? b.joint : jointIndex[jointOfBone(b)];
  if (j === undefined) throw new Error('no joint for ' + b.name);
  setWeights(b, j);
  for (const p of pointsOf(b)) rigidPoints[j].push(p);
}
// Probes: for each joint, the points of its bones that stick out furthest in each of 42
// directions. The page finds the posed body's lowest point (to stand it on the floor) and its
// size (to frame it) from these alone. Millimetres.
const DIRS = (() => {
  const t = (1 + Math.sqrt(5)) / 2;
  const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(V.unit);
  const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const out = [...v];
  const seen = new Set();
  for (const [a, b, c] of f) for (const [p, q] of [[a, b], [b, c], [c, a]]) { const key = Math.min(p, q) + '_' + Math.max(p, q); if (!seen.has(key)) { seen.add(key); out.push(V.unit(V.mid(v[p], v[q]))); } }
  return out;
})();
const probes = [];
joints.forEach((j, i) => {
  const pts = rigidPoints[i];
  if (!pts.length) return;
  const mine = new Set(DIRS.map((d) => extreme(pts, d)));
  for (const p of mine) probes.push(i, Math.round(p[0] * 1000), Math.round(p[1] * 1000), Math.round(p[2] * 1000));
});
const r4 = (v) => v.map((x) => +x.toFixed(4));
records.skeleton[0] = {
  bbox: records.skeleton[0].bbox,
  rig: {
    joints: joints.map((j) => ({ name: j.name, p: j.p, c: r4(j.c), x: r4(j.x), y: r4(j.y), z: r4(j.z), ...(j.dir ? { dir: r4(j.dir) } : {}), ...(j.side ? { side: j.side } : {}), ...(/^radius/.test(j.name) ? { tw: 1 } : {}) })),
    chest: jointIndex[STERNUM],
    probes,
  },
};

// ---------------------------------------------------------------- the soft parts
// Anchors: every point of the skeleton with the joints it follows; a bone's points all the same
// one, a rib's or a disk's each its own blend. Wide triangles get points inside them too, so that
// no place on a bone is far from an anchor.
const anchors = { x: [], y: [], z: [], src: [], w: [] }; // src: which bone piece; w: Map joint -> weight
const sources = []; // { name, joints: the joints its points can follow }
for (const b of bones) {
  const maps = soft.get(b);
  const one = maps ? null : new Map([[b.rec.j, 1]]);
  const id = sources.length;
  sources.push({ name: b.name, joints: maps ? [...new Set(maps.flatMap((m) => [...m.keys()]))] : [b.rec.j] });
  const put = (p, w) => { anchors.x.push(p[0]); anchors.y.push(p[1]); anchors.z.push(p[2]); anchors.src.push(id); anchors.w.push(w); };
  const pts = pointsOf(b);
  pts.forEach((p, i) => put(p, one || maps[i]));
  const mix = (a, c) => { const m = new Map(); for (const [j, w] of a) m.set(j, w / 2); for (const [j, w] of c) m.set(j, (m.get(j) || 0) + w / 2); return m; };
  const fill = (pa, pb, pc, wa, wb, wc, depth) => {
    const ab = V.dist(pa, pb), bc = V.dist(pb, pc), ca = V.dist(pc, pa);
    if (Math.max(ab, bc, ca) < 0.004 || depth > 6) return;
    // split the longest side
    const [p0, p1, p2, w0, w1, w2] = ab >= bc && ab >= ca ? [pa, pb, pc, wa, wb, wc] : bc >= ca ? [pb, pc, pa, wb, wc, wa] : [pc, pa, pb, wc, wa, wb];
    const m = V.mid(p0, p1), wm = one || mix(w0, w1);
    put(m, wm);
    fill(p0, m, p2, w0, wm, w2, depth + 1);
    fill(m, p1, p2, wm, w1, w2, depth + 1);
  };
  for (let t = 0; t < b.idx.length; t += 3) {
    const [i, j, k] = [b.idx[t], b.idx[t + 1], b.idx[t + 2]];
    fill(pts[i], pts[j], pts[k], one || maps[i], one || maps[j], one || maps[k], 0);
  }
}
const AX = Float32Array.from(anchors.x), AY = Float32Array.from(anchors.y), AZ = Float32Array.from(anchors.z), ASRC = Uint16Array.from(anchors.src);
// A grid over the anchors, to find the ones near a point.
const CELL = 0.02;
const cellKey = (ix, iy, iz) => (ix + 64) + (iy + 64) * 256 + (iz + 64) * 65536;
const grid = new Map();
for (let i = 0; i < AX.length; i++) {
  const k = cellKey(Math.floor(AX[i] / CELL), Math.floor(AY[i] / CELL), Math.floor(AZ[i] / CELL));
  let c = grid.get(k);
  if (!c) grid.set(k, c = []);
  c.push(i);
}
// For a point: the nearest anchor of each bone piece within r, as [squared distance, anchor] by piece.
function nearby(p, r, ok, out) {
  out.clear();
  const x0 = Math.floor((p[0] - r) / CELL), x1 = Math.floor((p[0] + r) / CELL);
  const y0 = Math.floor((p[1] - r) / CELL), y1 = Math.floor((p[1] + r) / CELL);
  const z0 = Math.floor((p[2] - r) / CELL), z1 = Math.floor((p[2] + r) / CELL);
  const r2 = r * r;
  for (let ix = x0; ix <= x1; ix++) for (let iy = y0; iy <= y1; iy++) for (let iz = z0; iz <= z1; iz++) {
    const c = grid.get(cellKey(ix, iy, iz));
    if (!c) continue;
    for (const i of c) {
      const s = ASRC[i];
      if (!ok[s]) continue;
      const d = (AX[i] - p[0]) ** 2 + (AY[i] - p[1]) ** 2 + (AZ[i] - p[2]) ** 2;
      if (d > r2) continue;
      const e = out.get(s);
      if (!e) out.set(s, [d, i]); else if (d < e[0]) { e[0] = d; e[1] = i; }
    }
  }
  return out;
}

// The skin, to tell what can be seen from where inside the body: a straight line from a point of
// the left hand's muscles to the thigh bone passes through the air between hand and thigh, so the
// thigh bone does not count for it, however near.
// (BodyParts3D's skin is a thick layer with an inner face as well as an outer one, so counting how
// often a line crosses it tells nothing. Instead the room around the body is cut into 4 mm cells:
// those the skin passes through are wall, and the air is every cell that can be reached from a
// corner of the room without passing a wall.)
const skinPart = parts.organs.find((p) => p.kind === 'skin');
const VOX = 0.004;
const room = (() => {
  const pts = pointsOf(skinPart);
  const min = [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k])) - 3 * VOX);
  const n = [0, 1, 2].map((k) => Math.ceil((Math.max(...pts.map((p) => p[k])) - min[k]) / VOX) + 4);
  const cells = new Uint8Array(n[0] * n[1] * n[2]); // 0: inside the body, 1: skin, 2: air
  const at = (x, y, z) => x + n[0] * (y + n[1] * z);
  const cellOf = (p) => { const c = [0, 1, 2].map((k) => Math.floor((p[k] - min[k]) / VOX)); return c.some((v, k) => v < 0 || v >= n[k]) ? -1 : at(c[0], c[1], c[2]); };
  for (let t = 0; t < skinPart.idx.length; t += 3) {
    const [a, b, c] = [pts[skinPart.idx[t]], pts[skinPart.idx[t + 1]], pts[skinPart.idx[t + 2]]];
    const steps = Math.ceil(Math.max(V.dist(a, b), V.dist(b, c), V.dist(c, a)) / (VOX / 3)) + 1;
    for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps - i; j++) {
      const u = i / steps, v = j / steps, w = 1 - u - v;
      cells[cellOf([a[0] * u + b[0] * v + c[0] * w, a[1] * u + b[1] * v + c[1] * w, a[2] * u + b[2] * v + c[2] * w])] = 1;
    }
  }
  const stack = [0];
  cells[0] = 2;
  while (stack.length) {
    const i = stack.pop();
    const x = i % n[0], y = Math.floor(i / n[0]) % n[1], z = Math.floor(i / (n[0] * n[1]));
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const X2 = x + dx, Y2 = y + dy, Z2 = z + dz;
      if (X2 < 0 || Y2 < 0 || Z2 < 0 || X2 >= n[0] || Y2 >= n[1] || Z2 >= n[2]) continue;
      const k = at(X2, Y2, Z2);
      if (!cells[k]) { cells[k] = 2; stack.push(k); }
    }
  }
  let inside = 0;
  for (let i = 0; i < cells.length; i++) if (!cells[i]) inside++;
  const litres = inside * VOX ** 3 * 1000;
  // (If the air had leaked in through a hole in the skin, nothing would be left inside.)
  if (litres < 20) throw new Error(`the skin does not hold: ${litres.toFixed(1)} litres inside it`);
  console.log(`skin: ${litres.toFixed(1)} litres inside it`);
  return { inAir: (p) => { const k = cellOf(p); return k < 0 || cells[k] === 2; } };
})();
// Whether the line from a to b passes through the air, its first 8 mm and its last stretch (the
// smaller of 12 mm and a third of it) not counted: a nerve just under the skin can lie a hair
// outside this coarse copy of it, and so can the bones just under it (the shin, the hip's outer
// knob, the knuckles).
function throughAir(a, b) {
  const len = V.dist(a, b);
  const end = len - Math.min(0.012, len / 3);
  for (let t = 0.008; t < end; t += 0.002) {
    const k = t / len;
    if (room.inAir([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k])) return true;
  }
  return false;
}

// Which joints a part may follow at all, from where it is in the body: nothing on one arm
// follows the other arm or a leg, the muscles of the arm take nothing from the ribs they hang
// beside, the organs nothing from the limbs. null: any.
const isSpine = (name) => /^[LTC]\d+$/.test(name) || name === 'pelvis' || name === 'head';
const sideOf = (name) => (/[LR]$/.test(name) && !isSpine(name) ? name.slice(-1) : '');
const limbOf = (name) => (/^(clavicle|scapula|humerus|ulna|radius|hand)/.test(name) ? 'arm' : /^(femur|tibia|patella|foot|toes)/.test(name) ? 'leg' : '');
function allowed(part, file) {
  const S = SIDE[part.side] || '';
  const g = part.group, k = part.kind;
  const pick = (test) => new Set(joints.map((j, i) => (test(j.name) ? i : -1)).filter((i) => i >= 0));
  const mine = (name) => !sideOf(name) || !S || sideOf(name) === S;
  if (k === 'skin') return null;
  if (g === 'skull' || g === 'teeth') return pick((n) => n === 'head');
  // (What hangs between the thighs goes with them too, as the skin round it does.)
  if (file === 'organs') return pick((n) => isSpine(n) || (/penis|testis|epididymis|ductus deferens/.test(part.name) && /^femur/.test(n) && mine(n)));
  if (file === 'muscles') {
    if (g === 'pelvis') return pick((n) => n === 'pelvis');
    if (g === 'arm') return pick((n) => limbOf(n) === 'arm' && mine(n));
    if (g === 'hand') return pick((n) => /^(ulna|radius|hand)/.test(n) && mine(n));
    if (g === 'foot') return pick((n) => /^(tibia|foot|toes)/.test(n) && mine(n));
    if (g === 'leg') return pick((n) => (limbOf(n) === 'leg' && mine(n)) || /^L\d|^T12|^pelvis/.test(n));
    if (g === 'abdomen') return pick(isSpine);
    return pick((n) => (isSpine(n) || /^(clavicle|scapula|humerus)/.test(n)) && mine(n)); // neck, back, thorax
  }
  // nerves
  if (g === 'arm' || g === 'hand' || g === 'shoulder') return pick((n) => (isSpine(n) || limbOf(n) === 'arm') && mine(n));
  if (g === 'leg' || g === 'foot' || g === 'pelvis') return pick((n) => (isSpine(n) || limbOf(n) === 'leg') && mine(n));
  return pick((n) => isSpine(n) || /^(clavicle|scapula)/.test(n));
}

// Joints that meet: the same one, two of the spine, one hanging from the other (or from what
// hangs from it), the kneecap and the shin. What lies between two such bones is theirs to share
// whether or not each can be seen from it (a fold of the skin at the groin hides the pelvis from
// a point of the thigh a millimetre from one that sees it); other bones have to be in sight.
const meets = joints.map((a, i) => joints.map((b, j) => {
  if (i === j || (isSpine(a.name) && isSpine(b.name))) return true;
  const up = (x) => [joints[x].p, joints[x].p >= 0 ? joints[joints[x].p].p : -1];
  if (up(i).includes(j) || up(j).includes(i)) return true;
  return /^(patella|tibia)/.test(a.name) && /^(patella|tibia)/.test(b.name) && sideOf(a.name) === sideOf(b.name);
}));
const sourcesMeet = (s, t) => sources[s].joints.some((a) => sources[t].joints.some((b) => meets[a][b]));

const POWER = 4; // how fast a bone's pull falls with distance: twice as far, a sixteenth
const REACH = 2.7; // a bone more than this many times as far as the nearest has no say
const elbowOf = {}, wristOf = {};
for (const S of ['L', 'R']) { elbowOf[S] = joints[jointIndex['ulna' + S]].c; wristOf[S] = joints[jointIndex['hand' + S]].c; }

// One part's weights: for each vertex a Map joint -> weight.
function softWeights(part, file) {
  const may = allowed(part, file);
  if (may && may.size === 1) return [...may][0];
  const ok = sources.map((s) => !may || may.has(s.joints[0]));
  const isSkin = part.kind === 'skin';
  const pts = pointsOf(part);
  const found = new Map();
  // A nerve is a thin tube: each point of it is taken at the middle of the tube beside it (the
  // average of its part's points within a centimetre), so that the points round the tube get the
  // same joints, and the nerve bends along its length without flattening to a ribbon.
  const middle = (() => {
    if (file !== 'nerves') return pts;
    const R = 0.01, cellOf = (q) => Math.floor(q[0] / R) + 200 + (Math.floor(q[1] / R) + 200) * 1024 + (Math.floor(q[2] / R) + 200) * 1048576;
    const cells = new Map();
    pts.forEach((q, i) => { const k = cellOf(q); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(i); });
    return pts.map((q) => {
      let sum = [0, 0, 0], n = 0;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const c = cells.get(cellOf([q[0] + dx * R, q[1] + dy * R, q[2] + dz * R]));
        if (c) for (const o of c) if (V.dist(pts[o], q) <= R) { sum = V.add(sum, pts[o]); n++; }
      }
      return V.mul(sum, 1 / n);
    });
  })();
  const away = new Float32Array(pts.length); // each vertex's distance to the nearest bone
  const rows = middle.map((p, vi) => {
    const from = p;
    // The nearest bone piece of all, then every piece that could count beside it.
    let near = [];
    for (const r of [0.03, 0.06, 0.12, 0.25, 0.5, 1]) {
      near = [...nearby(p, r, ok, found)];
      if (near.length) break;
    }
    const list = (r) => [...nearby(p, r, ok, found)].map(([, [d2, a]]) => [Math.sqrt(d2), a]).sort((x, y) => x[0] - y[0]);
    const dNear = Math.sqrt(Math.min(...near.map(([, e]) => e[0])));
    away[vi] = dNear;
    // A bone that cannot be seen does not count; but one much further than the nearest never
    // takes its place (the line to the nearest can leave the body at a fold of the skin).
    const far = Math.max(dNear * 3, dNear + 0.06);
    let all = list(far);
    let seen = [];
    let first = Infinity;
    const look = () => {
      seen = [];
      first = Infinity;
      for (const [d, a] of all) {
        if (d > Math.max(first, 0.004) * REACH) break;
        // (The nearest bone of all is taken on trust, but for the skin, which lies beside
        // everything: the hand's bones are the nearest to the skin of the thigh they hang by.)
        const trusted = seen.length ? seen.some(([, b]) => sourcesMeet(ASRC[a], ASRC[b])) : !isSkin && a === all[0][1];
        if (!trusted && throughAir(from, [AX[a], AY[a], AZ[a]])) continue;
        if (first === Infinity) first = d;
        seen.push([d, a]);
      }
    };
    look();
    if (seen.length && Math.max(first, 0.004) * REACH > far) { all = list(Math.max(first, 0.004) * REACH); look(); }
    if (!seen.length) seen = [all[0]];
    const map = new Map();
    const d0 = Math.max(seen.length ? seen[0][0] : 1, 0.004);
    for (const [d, a] of seen) {
      const k = (d0 / Math.max(d, 0.004)) ** POWER;
      for (const [j, w] of anchors.w[a]) map.set(j, (map.get(j) || 0) + k * w);
    }
    // The forearm: its two bones turn about each other, and what lies along them turns with the
    // radius more the nearer the wrist it is, whichever of the two it lies on.
    for (const S of ['L', 'R']) {
      const u = jointIndex['ulna' + S], rd = jointIndex['radius' + S];
      const both = (map.get(u) || 0) + (map.get(rd) || 0);
      if (!both) continue;
      const axis = V.sub(wristOf[S], elbowOf[S]);
      const t = V.dot(V.sub(p, elbowOf[S]), axis) / V.dot(axis, axis);
      const k = smoothstep(0.1, 0.92, t);
      map.set(u, both * (1 - k));
      map.set(rd, both * k);
    }
    return map;
  });
  // Smoothing, in space: each vertex takes the average of its part's vertices within a few
  // centimetres, the nearer the more, so that what crosses a joint gives over a stretch of
  // itself and not at one place. Muscle and skin far from any bone take it from further (up to
  // 11 cm for what is 5 cm from the nearest bone): the span of a muscle between the ribs and a
  // raised arm then stretches along its length, where it would otherwise be pulled thin just
  // at the arm. What lies on a bone keeps to it.
  const ROUND = 0.035;
  // (Not below the elbow or the knee: a forearm is thin, its joints near, and its muscles are
  // better kept to the bones they lie on.)
  const wide = file === 'muscles' || isSkin;
  const far = (name) => /^(ulna|radius|hand|tibia|patella|foot|toes)/.test(name);
  const reachOf = (i) => (wide && ![...rows[i].keys()].some((j) => far(joints[j].name)) ? Math.min(0.11, ROUND + 2.2 * Math.max(0, away[i] - 0.012)) : ROUND);
  const cells = new Map();
  const cellOf = (q) => Math.floor(q[0] / ROUND) + 100 + (Math.floor(q[1] / ROUND) + 100) * 512 + (Math.floor(q[2] / ROUND) + 100) * 262144;
  pts.forEach((q, i) => { const k = cellOf(q); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(i); });
  const norm = (m) => { const t = [...m.values()].reduce((x, y) => x + y, 0) || 1; return new Map([...m].map(([j, w]) => [j, w / t])); };
  const raw = rows.map(norm);
  const spread = pts.map((q, i) => {
    const out = new Map();
    const R = reachOf(i), span = Math.ceil(R / ROUND);
    for (let dx = -span; dx <= span; dx++) for (let dy = -span; dy <= span; dy++) for (let dz = -span; dz <= span; dz++) {
      const c = cells.get(cellOf([q[0] + dx * ROUND, q[1] + dy * ROUND, q[2] + dz * ROUND]));
      if (!c) continue;
      for (const o of c) {
        const d2 = (pts[o][0] - q[0]) ** 2 + (pts[o][1] - q[1]) ** 2 + (pts[o][2] - q[2]) ** 2;
        if (d2 > R * R) continue;
        const k = (1 - d2 / (R * R)) ** 2;
        for (const [j, w] of raw[o]) out.set(j, (out.get(j) || 0) + w * k);
      }
    }
    return out.size ? out : raw[i];
  });
  // (Not along the mesh's edges as well: a nerve's triangles are long slivers, and a vertex's
  // neighbours by edge are centimetres up the nerve for one and down it for the next.)
  if (process.env.WATCH && part.name === process.env.WATCH) {
    const show = (m) => [...m].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([j, w]) => joints[j].name + ' ' + w.toFixed(2)).join(' ');
    pts.forEach((q, i) => console.log(q.map((x) => (x * 1000).toFixed(1)).join(','), '| raw', show(raw[i]), '| spread', show(norm(spread[i]))));
  }
  const cur = spread.map(norm);
  if (!isSkin) return cur;
  // The arms hang a finger's width from the waist and the hips, and the thighs side by side: there
  // the nearness above gives a little of one to the other, and a raised arm would draw the skin of
  // the waist out into sheets. Well below the armpit, where the two are not joined, skin is the
  // arm's or the body's, not both; below the crotch it is one leg's.
  const armpit = joints[jointIndex.humerusL].c[1] - 0.16, crotch = joints[jointIndex.femurL].c[1] - 0.12;
  const share = (m, test) => { let t = 0, all = 0; for (const [j, w] of m) { all += w; if (test(joints[j].name)) t += w; } return t / all; };
  const less = (m, test, k) => new Map([...m].map(([j, w]) => [j, test(joints[j].name) ? w * k : w]).filter(([, w]) => w > 1e-6));
  return cur.map((m, i) => {
    const y = pts[i][1], arm = (n) => limbOf(n) === 'arm', leg = (S) => (n) => limbOf(n) === 'leg' && sideOf(n) === S;
    const a = smoothstep(armpit - 0.12, armpit, y), c = smoothstep(crotch - 0.05, crotch, y);
    let out = m;
    if (a < 1) out = share(out, arm) > 0.5 ? less(out, (n) => !arm(n), a) : less(out, arm, a);
    if (c < 1) out = share(out, leg('L')) > share(out, leg('R')) ? less(out, leg('R'), c) : less(out, leg('L'), c);
    return norm(out);
  });
}

const only = (process.env.ONLY || 'skeleton,muscles,nerves,organs').split(',');
const rigFile = path.join(PUB, 'rig.json');
const soft2 = existsSync(rigFile) ? JSON.parse(readFileSync(rigFile, 'utf8')) : {};
for (const f of ['muscles', 'nerves', 'organs']) {
  if (!only.includes(f)) continue;
  const t0 = Date.now();
  const all = parts[f].map((part) => softWeights(part, f));
  if (f === 'organs') { // the aorta's four parts share the corners of their joints (closed-heart.mjs): these follow the same bones from both sides, or a pose would part them
    const at = new Map();
    parts[f].forEach((part, k) => { if (/aort/.test(part.name) && Array.isArray(all[k])) for (let i = 0; i < part.n; i++) { const key = [0, 1, 2].map((c) => part.pos[i * 3 + c].toFixed(6)).join(); if (!at.has(key)) at.set(key, []); at.get(key).push([k, i]); } });
    for (const l of at.values()) if (l.length > 1) { const sum = new Map(); for (const [k, i] of l) for (const [j, w] of all[k][i]) sum.set(j, (sum.get(j) || 0) + w / l.length); for (const [k, i] of l) all[k][i] = sum; }
  }
  soft2[f] = parts[f].map((part, k) => { const e = { n: part.n }; setWeights(part, all[k], e); return e; });
  console.log(`${f}: weights in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

// ---------------------------------------------------------------- writing the files
const lines = (list) => '[' + list.map((r) => JSON.stringify(r)).join(',\n') + ']';
const tell = (name, list) => {
  const rigid = list.filter((e) => e.j !== undefined).length;
  const bytes = list.reduce((t, e) => t + (e.sw ? e.sw.length : 0), 0);
  return `${name}: ${rigid} parts follow one joint, ${list.length - rigid} several (${(bytes / 1024).toFixed(0)} KB of weights)`;
};
if (only.includes('skeleton')) {
  const json = lines(records.skeleton) + '\n';
  writeFileSync(path.join(PUB, 'skeleton.json'), json);
  console.log(`skeleton.json: ${(json.length / 1048576).toFixed(2)} MB; ` + tell('bones', records.skeleton.slice(1)));
}
for (const f of ['muscles', 'nerves', 'organs']) if (!soft2[f] || soft2[f].length !== parts[f].length) throw new Error(`rig.json has no weights for ${f}.json as it is: run without ONLY`);
// (The strain of the muscles, from build-strain.mjs, stays if neither they nor the joints were worked out again.)
const strain = soft2.strain && !only.includes('muscles') && !only.includes('skeleton') ? ',\n"strain":{' + Object.entries(soft2.strain).map(([k, v]) => `"${k}":` + JSON.stringify(v)).join(',\n') + '}' : '';
const rigJson = '{' + ['muscles', 'nerves', 'organs'].map((f) => `"${f}":` + lines(soft2[f])).join(',\n') + strain + '}\n';
writeFileSync(rigFile, rigJson);
console.log(`rig.json: ${(rigJson.length / 1048576).toFixed(2)} MB; ` + ['muscles', 'nerves', 'organs'].map((f) => tell(f, soft2[f])).join('; '));
console.log(`rig: ${joints.length} joints, ${probes.length / 4} probes`);

if (process.env.DEBUG) {
  const sample = [];
  for (const b of bones) for (let i = 0; i < b.n; i += 6) sample.push(+b.pos[i * 3].toFixed(4), +b.pos[i * 3 + 1].toFixed(4), +b.pos[i * 3 + 2].toFixed(4));
  writeFileSync(process.env.DEBUG, JSON.stringify({ joints, sample }));
}
const mm = (v) => v.map((x) => (x * 1000).toFixed(0)).join(',');
for (const j of joints) console.log(`${j.name.padEnd(10)} <- ${(j.parent || '').padEnd(10)} c ${mm(j.c).padEnd(16)}${j.r ? ' r ' + (j.r * 1000).toFixed(1) : ''}${j.dir ? '  dir ' + j.dir.map((x) => x.toFixed(2)).join(',') : ''}  x ${j.x.map((x) => x.toFixed(2)).join(',')}`);
