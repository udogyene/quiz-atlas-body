// One bronchiole, modelled: `npm run bronchiole` writes public/inside-bronchiole.json, the close-up that the
// opened lungs lead to (src/body/closeup.js). It needs no source files.
//
// MODELLED, not scanned, after the textbooks' diagrams (OpenStax, The Respiratory Zone; Blausen 0620; the NHLBI's
// airway in asthma): a stretch of bronchiole a little under a millimetre wide that forks in two, cut across at
// its three ends so that the wall and the folded lining show. Its ribbons of smooth muscle are shape, not paint:
// the surface is made as one skin over the tube and the ribbons together, and the creases are shaded once, here.
//
// How: the tube is the set of points nearer than a radius to its middle lines (two curves, joined smoothly at
// the fork); the ribbons raise that surface where they wind; the skin is found on a grid of 25 micrometres
// (surface nets), each corner then moved onto the surface itself. Millimetres; the stem runs along +z.
//
//   STEP=0.025 (mm) the grid; SHOW=1 prints the parts.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { V, nets, slopeOf, partsOn, shadeOf, pack } from './model-skin.mjs';
import { WALL, HIGH, F, main, side, lines, PHASE, PITCH, EDGE, skin } from './bronchiole-shape.mjs';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'inside-bronchiole.json');
const STEP = Number(process.env.STEP || 0.025);
const tmp = V(0, 0, 0);

// ---------------------------------------------------------------- the skin, on a grid
const ends = [{ l: main, i: 0, way: -1 }, { l: main, i: main.n - 1, way: 1 }, { l: side, i: side.n - 1, way: 1 }].map((e) => ({ ...e, at: e.l.pts[e.i], out: e.l.tan[e.i].clone().multiplyScalar(e.way), r: e.l.r[e.i] }));
const beyond = (p) => ends.some((e) => tmp.subVectors(p, e.at).dot(e.out) > 0 && tmp.lengthSq() < (e.r + 0.4) ** 2 * 4); // (past a cut)
const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9);
for (const l of lines) l.pts.forEach((p, i) => { lo.min(p.clone().subScalar(l.r[i] + 0.2)); hi.max(p.clone().addScalar(l.r[i] + 0.2)); });
const t0 = Date.now(), { pos, quads, N } = nets(skin, lo, hi, STEP, HIGH, beyond);
// Each corner onto the skin itself, and its normal the way the skin faces there.
const slope = slopeOf(skin, STEP);
const nor = [], muscle = [], info = {};
// (The corners on the rim of a cut go onto its plane first, and stay there.)
const edgeCount = new Map(), key = (a, b) => (a < b ? a * 1e7 + b : b * 1e7 + a);
for (const q of quads) for (let k = 0; k < 4; k++) { const e = key(q[k], q[(k + 1) % 4]); edgeCount.set(e, (edgeCount.get(e) || 0) + 1); }
const rimOf = new Map();
for (const [e, c] of edgeCount) if (c === 1) for (const v of [Math.floor(e / 1e7), e % 1e7]) { const end = ends.reduce((m, x) => (x.at.distanceTo(pos[v]) < m.at.distanceTo(pos[v]) ? x : m)); rimOf.set(v, end); }
pos.forEach((p, i) => {
  const end = rimOf.get(i);
  for (let it = 0; it < 3; it++) {
    if (end) p.addScaledVector(end.out, -tmp.subVectors(p, end.at).dot(end.out));
    const g = slope(p); if (end) g.addScaledVector(end.out, -g.dot(end.out));
    p.addScaledVector(g, -skin(p) / Math.max(g.lengthSq(), 1e-9));
  }
  nor.push(slope(p).normalize());
  skin(p, info); muscle.push(info.across);
});
console.log(`the skin: ${pos.length} corners, ${quads.length} faces of four, on a grid of ${N.join(' x ')} at ${STEP} mm (${((Date.now() - t0) / 1000).toFixed(0)} s); ${rimOf.size} on the rims of the cuts`);

// ---------------------------------------------------------------- the lining, and the cut faces
// Inside, the lining lies in folds along the tube, as it does when the muscle round it is not stretched.
const AROUND = 72, meshes = [];
const inner = (l, i, k) => { const a = (k / AROUND) * 2 * Math.PI, fold = Math.abs(Math.sin(a * 4 + 0.6 * Math.sin(l.s[i] * 1.1))) ** 0.7, r = (l.r[i] - WALL) * (0.78 + 0.22 * fold); return { p: l.pts[i].clone().addScaledVector(l.u[i], Math.cos(a) * r).addScaledVector(l.v[i], Math.sin(a) * r), a }; };
function lining(l) {
  const p = [], idx = [];
  for (let i = 0; i < l.n; i++) for (let k = 0; k < AROUND; k++) p.push(inner(l, i, k).p);
  for (let i = 0; i + 1 < l.n; i++) for (let k = 0; k < AROUND; k++) { const a = i * AROUND + k, b = i * AROUND + ((k + 1) % AROUND); idx.push(a, a + AROUND, b, b, a + AROUND, b + AROUND); } // (it faces inward)
  return { p, idx };
}
// A cut face: from the rim of the skin in to the rim of the lining, round the cut.
function cutFace(end) {
  const l = end.l, i = end.i, ring = Array.from({ length: AROUND }, (_, k) => inner(l, i, k)), angle = (p) => { const o = p.clone().sub(end.at); return Math.atan2(o.dot(l.v[i]), o.dot(l.u[i])); };
  const rim = [...rimOf].filter(([, e]) => e === end).map(([v]) => ({ p: pos[v], a: (angle(pos[v]) + 2 * Math.PI) % (2 * Math.PI) })).sort((x, y) => x.a - y.a);
  const p = [...rim.map((x) => x.p.clone()), ...ring.map((x) => x.p)], idx = [], R = rim.length;
  let j = 0; // (walking round both at once, by their angles)
  for (let k = 0; k < R; k++) {
    const next = (k + 1) % R, until = k + 1 < R ? rim[next].a : 2 * Math.PI + 1e-6;
    while (j < AROUND && (j / AROUND) * 2 * Math.PI < until) { idx.push(k, R + (j % AROUND), R + ((j + 1) % AROUND)); j++; }
    idx.push(k, R + (j % AROUND), next);
  }
  // (facing out of the cut)
  const face = V(0, 0, 0); for (let t = 0; t < idx.length; t += 3) face.add(p[idx[t + 1]].clone().sub(p[idx[t]]).cross(p[idx[t + 2]].clone().sub(p[idx[t]])));
  if (face.dot(end.out) < 0) for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
  return { p, idx, flat: end.out };
}

// ---------------------------------------------------------------- the parts
const part = partsOn(meshes);
// The skin is one mesh; each corner knows how far across a ribbon of muscle it is (`across`), and the page draws the
// muscle and the wall by that, so that the line between them is smooth.
part('bronchiole wall', 'skin', pos, quads.flatMap((q) => [q[0], q[1], q[2], q[0], q[2], q[3]]), nor, muscle);
for (const l of lines) { const m = lining(l); part('lining', 'inside', m.p, m.idx, null); }
for (const end of ends) { const m = cutFace(end); part('bronchiole wall', 'cut', m.p, m.idx, null).nor.forEach((_, i, n) => { n[i] = end.out.getComponent(i % 3); }); }

shadeOf(meshes, (m) => m.base === 'lining');

const { box, records: packed } = await pack(meshes, 'bronchiole');
const records = [{ bbox: box.map((x) => +x.toFixed(3)), model: 'One bronchiole, modelled after the textbooks\u2019 diagrams; not scanned.', own: 1, wall: WALL, ribbons: { phase: PHASE, pitch: PITCH, turn: 0.34, edge: EDGE, high: HIGH }, up: [main.u[0].x, main.u[0].y, main.u[0].z].map((x) => +x.toFixed(4)), at: [main.pts[0].x, main.pts[0].y, main.pts[0].z].map((x) => +x.toFixed(3)), fork: F.toArray().map((x) => +x.toFixed(3)), ends: ends.map((e) => [...e.at.toArray(), ...e.out.toArray(), e.r].map((x) => +x.toFixed(3))) }];
records.push(...packed);
if (process.env.SHOW) for (const m of meshes) console.log(`  ${m.base} (${m.kind}): ${m.pos.length / 3} corners, ${m.idx.length / 3} faces`);
const json = '[' + records.map((r) => JSON.stringify(r)).join(',\n') + ']\n';
writeFileSync(OUT, json);
console.log(`inside-bronchiole.json: ${(json.length / 1024).toFixed(0)} KB, ${meshes.length} meshes, ${meshes.reduce((s, m) => s + m.idx.length / 3, 0)} faces; ${(hi.z - lo.z).toFixed(1)} mm long`);
