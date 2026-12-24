// How the opened heart moves in a beat: adds the motion to public/inside-heart.json, which build-inside.mjs
// makes (run it again after that one). Read there by src/body/motion.js; the course of the beat in
// time is in src/body/heartbeat.js.
//
//   npm run beat          SHOW=1 prints more
//
// It needs data/hra (the Human Reference Atlas; see Inside data in the README) for the mitral valve's front flap.
//
// The motion is modelled, not scanned: the shape is one real heart's, at rest; how it moves is
// worked out here from how much healthy hearts move (the figures under SIZES, with their sources in
// the README). The data's own shape, with all four valves shut, is taken as the moment the
// ventricles begin to contract, full of blood.
//
// Three deformations of the space the heart lies in, each on a lattice of points STEP mm apart, say where every point goes:
//   contract  from full to empty: the ventricles at the end of their beat, the atria full
//   twist     the wringing that goes with it, apart, since it comes undone sooner
//   fill      from full back to just before the atria's own beat: the ventricles not quite full yet, the atria larger
// Since every part is moved by where it lies, what touches stays touching: the cut faces and the
// glass front, the arteries on the muscle, the vessels at their roots. What moves of itself has its
// own shapes besides: the valves' flaps with their cords (`own`: open), the papillary muscles.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BufferGeometry, BufferAttribute, Vector3, Ray, DoubleSide } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { OUT, root } from './mesh-pack.mjs';
import { readGlb, weld } from './glb.mjs';
import * as vessels from './heart-vessels.mjs';

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const FILE = path.join(OUT, 'inside-heart.json');
const STEP = 5;

const SIZES = {
  // How far the base comes down toward the tip, mm: the inner side of the mitral ring, its outer
  // side, the outer side of the tricuspid ring (13, 16 and 26 by MRI of 209 adults; 23 in another set).
  down: { septum: 13.5, left: 16, right: 23 },
  inner: +(process.env.INNER || 0.48), // the left ventricle's inner radius at the end of the beat, of what it was
  right: +(process.env.RIGHT || 0.5), // the right one's width, the same way
  ring: 0.94, // the width of the inlet valves' rings (their area falls by 11 +/- 8%)
  turn: [-4, 7.5], // degrees, at the base and the tip, seen from the tip: with the clock, against it
  atria: +(process.env.ATRIA || 1.075), // the atria's width once they are full
  fill: 0.2, // before the atria's beat: how much of `contract` the ventricles still lack
  atriaFill: 1.05, // and the atria's width then
};

// ---------------------------------------------------------------- the file
const records = JSON.parse(readFileSync(FILE, 'utf8'));
let [bx0, by0, bz0, bx1, by1, bz1] = records[0].bbox;
const parts = records.slice(1).filter((p) => !p.from).map((p, k) => { // (`from`: added here by an earlier run)
  const q = new Uint16Array(p.vn * 4), pos = new Float32Array(p.vn * 3);
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(q.buffer), p.vn, 8, Buffer.from(p.v, 'base64'));
  for (let i = 0; i < p.vn; i++) { pos[i * 3] = bx0 + (q[i * 4] * (bx1 - bx0)) / 65535; pos[i * 3 + 1] = by0 + (q[i * 4 + 1] * (by1 - by0)) / 65535; pos[i * 3 + 2] = bz0 + (q[i * 4 + 2] * (bz1 - bz0)) / 65535; }
  const idx = p.iw === 4 ? new Uint32Array(p.in) : new Uint16Array(p.in);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), p.in, p.iw, Buffer.from(p.i, 'base64'));
  return { k, base: p.base, cut: p.kind === 'cut', front: !!p.front, pos, idx, n: p.vn, rec: p };
});
// Puts a mesh into its record (mesh-pack.mjs, `pack`), in an order that packs well.
function store(p) {
  const q = new Uint16Array(p.n * 4), box = [bx0, by0, bz0, bx1, by1, bz1];
  for (let i = 0; i < p.n; i++) for (let k = 0; k < 3; k++) q[i * 4 + k] = Math.round(((p.pos[i * 3 + k] - box[k]) / (box[k + 3] - box[k])) * 65535);
  for (let i = 0; i < p.n; i++) for (let k = 0; k < 3; k++) p.pos[i * 3 + k] = box[k] + (q[i * 4 + k] * (box[k + 3] - box[k])) / 65535; // (as it will be read: a second run then gives the same file)
  Object.assign(p.rec, { vn: p.n, v: Buffer.from(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(q.buffer), p.n, 8)).toString('base64'), in: p.idx.length, iw: 2, i: Buffer.from(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(p.idx.buffer, p.idx.byteOffset, p.idx.byteLength), p.idx.length, 2)).toString('base64') });
}
// The flaps bend, so they need corners to bend at: the source's flat ones have few. Every edge longer
// than `max` mm is halved, over and over; the shape stays as it is. (Done once: `fine` in the record.)
function finer(p, max) {
  const pos = [...p.pos], was = p.n;
  let tri = [...p.idx];
  const len = (a, b) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
  for (let round = 0; round < 12; round++) {
    const mids = new Map(), out = [];
    const mid = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (len(a, b) <= max) return -1; if (!mids.has(k)) { mids.set(k, pos.length / 3); for (let c = 0; c < 3; c++) pos.push((pos[a * 3 + c] + pos[b * 3 + c]) / 2); } return mids.get(k); };
    for (let i = 0; i < tri.length; i += 3) { // each edge the same way from both its sides, so that no gap opens
      const t = [tri[i], tri[i + 1], tri[i + 2]], m = [mid(t[0], t[1]), mid(t[1], t[2]), mid(t[2], t[0])], n = m.filter((x) => x >= 0).length;
      if (n === 0) out.push(...t);
      else if (n === 3) out.push(t[0], m[0], m[2], m[0], t[1], m[1], m[2], m[1], t[2], m[0], m[1], m[2]);
      else {
        const k = n === 1 ? m.findIndex((x) => x >= 0) : m.findIndex((x) => x < 0), [a, b, c] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]];
        if (n === 1) out.push(a, m[k], c, m[k], b, c);
        else { const x = m[(k + 1) % 3], z = m[(k + 2) % 3]; out.push(x, c, z); if (len(a, x) < len(b, z)) out.push(a, b, x, a, x, z); else out.push(a, b, z, b, x, z); }
      }
    }
    tri = out;
    if (!mids.size) break;
  }
  p.pos = new Float32Array(pos); p.idx = new Uint16Array(tri); p.n = pos.length / 3;
  if (p.n === was) return;
  store(p);
}
for (const p of parts) if (/aortic|pulmonary valve/.test(p.base) && !p.rec.fine) { finer(p, 2.4); p.rec.fine = 1; }
const V = (x, y, z) => new Vector3(x, y, z);
const at = (P, i) => V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const named = (base) => parts.filter((p) => p.base === base && !p.cut);
const meanOf = (list) => { const c = V(0, 0, 0); let n = 0; for (const p of list) for (let i = 0; i < p.n; i++) { c.add(at(p.pos, i)); n++; } return c.divideScalar(n); };
const treeOf = (list) => {
  const pos = [], idx = [], of = [];
  for (const p of list) { const o = pos.length / 3; for (const x of p.pos) pos.push(x); for (const i of p.idx) idx.push(i + o); for (let t = 0; t < p.idx.length / 3; t++) of.push(p.base); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(new BufferAttribute(new Uint32Array(idx), 1));
  return { tree: new MeshBVH(g, { indirect: true }), of };
};

// ---------------------------------------------------------------- the great vessels, each one surface
// (heart-vessels.mjs.) In the drawing they are tubes that end on each other, or in the atria's openings, with gaps
// between. Done once: `whole` in the record.
const remake = (p, m) => { p.pos = new Float32Array(m.pos); p.idx = new Uint16Array(m.idx); p.n = m.pos.length / 3; store(p); p.rec.whole = 1; };
if (!named('aorta')[0].rec.whole) {
  // (some room round the heart, for what is moved outward below: the file keeps every place as a share of this box)
  [bx0, by0, bz0, bx1, by1, bz1] = records[0].bbox = [bx0, by0, bz0, bx1, by1, bz1].map((x, k) => +(x + (k < 3 ? -4 : 4)).toFixed(2));
  for (const p of parts) store(p);
  const chamber = (base) => vessels.tidy(vessels.joined(named(base))), RA_ = chamber('right atrium'), LA_ = chamber('left atrium');
  let trunk = named('pulmonary trunk')[0];
  for (const by of [0.5, 1, 2.4]) trunk = vessels.stitched(trunk, by); // (the closest first)
  remake(named('aorta')[0], vessels.rounder(vessels.stitched(named('aorta')[0], 0.5), 5));
  remake(named('pulmonary trunk')[0], vessels.oneSolid(vessels.pieces(trunk).map((m) => vessels.rounder(m, 5))));
  const [[svc], [ivc], [veins]] = ['superior vena cava', 'inferior vena cava', 'pulmonary veins'].map(named);
  remake(svc, vessels.onRim(vessels.rimOf(RA_, V(-15.4, -115, 1289.4), V(0, 0.01, 1), 0), [vessels.rounder(svc)]));
  remake(ivc, vessels.onRim(vessels.rimOf(RA_, V(-15.3, -114.8, 1193.9), V(0, 0, -1), 0), [vessels.rounder(ivc)]));
  // The veins from the lungs: two to an opening but for the right upper one. (The third of the left upper ones, a stub that lies inside its neighbour, is left out.)
  const pv = vessels.pieces(vessels.tidy(veins)), out = [];
  for (const [near, way, list] of [[V(44.9, -75.7, 1240), V(1, -0.1, -0.1), [0, 1]], [V(45, -88, 1265), V(1, 0, 0), [3, 4]], [V(-22, -73, 1241), V(-1, 0, 0), [5, 6]], [V(-22.4, -87.6, 1257.5), V(-1, -0.2, 0), [7]]]) {
    out.push(vessels.onRim(vessels.rimOf(LA_, near, way.normalize(), 9), list.map((k) => pv[k]), { show: list.length > 1 ? 9 : 0 }));
    if (process.env.SHOW) console.log('veins', list.join('+'), 'moved out by', out.at(-1).slide.toFixed(1), 'mm');
  }
  remake(veins, vessels.joined(out));
}

// ---------------------------------------------------------------- the great arteries' ends, on their valves
// The arteries and the valves come from different drawings: the pulmonary trunk stops a little short of its
// valve's pockets, and the aorta ends in a plain ring some 6 mm off its valve, with one pocket out through its wall. So the last SEAT mm of each are bent to where they belong: the end round the pockets, a
// little below their rims. In life the pockets' outer walls are the artery's own.
const SEAT = 24, SLEEVE = 3;
const piecesOf = (p) => {
  const up = Int32Array.from({ length: p.n }, (_, i) => i), root = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let i = 0; i < p.idx.length; i += 3) { up[root(p.idx[i])] = root(p.idx[i + 1]); up[root(p.idx[i + 1])] = root(p.idx[i + 2]); }
  const by = new Map();
  for (let i = 0; i < p.n; i++) { const r = root(i); if (!by.has(r)) by.set(r, []); by.get(r).push(i); }
  return [...by.values()].filter((l) => l.length > 20);
};
// An outlet valve's three pockets, the way the blood goes (`up`), and the point where the three rims meet.
function outletOf(p, toward) {
  const list = piecesOf(p), mids = list.map((l) => l.reduce((s, i) => s.add(at(p.pos, i)), V(0, 0, 0)).divideScalar(l.length));
  const up = mids[1].clone().sub(mids[0]).cross(mids[2].clone().sub(mids[0])).normalize();
  if (up.dot(toward.clone().sub(mids[0])) < 0) up.negate();
  const rim = list.map((l) => { const h = l.map((i) => at(p.pos, i).dot(up)), top = Math.max(...h); return l.filter((_, k) => h[k] > top - 5); });
  let mid = null, best = Infinity;
  for (const i of rim.flat()) { const v = at(p.pos, i), d = Math.max(...rim.map((l) => Math.min(...l.map((j) => at(p.pos, j).distanceTo(v))))); if (d < best) { best = d; mid = v; } }
  const e1 = up.clone().cross(V(1, 0, 0)).normalize(), e2 = up.clone().cross(e1);
  const pol = (v) => { const d = v.clone().sub(mid), x = d.dot(e1), z = d.dot(e2); return { r: Math.hypot(x, z), a: Math.atan2(z, x), h: d.dot(up) }; };
  const place = (a, r, h) => mid.clone().addScaledVector(e1, r * Math.cos(a)).addScaledVector(e2, r * Math.sin(a)).addScaledVector(up, h);
  return { list, mids, up, mid, best, e1, e2, pol, place };
}
const outlets = {};
for (const [vessel, base] of [['aorta', 'aortic valve'], ['pulmonary trunk', 'pulmonary valve']]) {
  const T = named(vessel)[0], valve = named(base)[0], F = outlets[base] = outletOf(valve, meanOf([T])), { pol, place } = F;
  if (T.rec.seated) continue; // (by an earlier run)
  T.rec.seated = 1;
  finer(T, 5);
  // its open end: the one nearest the valve
  const count = new Map(), next = new Map();
  for (let i = 0; i < T.idx.length; i += 3) for (let k = 0; k < 3; k++) { const a = T.idx[i + k], b = T.idx[i + ((k + 1) % 3)], e = a < b ? a + '_' + b : b + '_' + a; count.set(e, [(count.get(e) || [0])[0] + 1, a, b]); }
  for (const [n, a, b] of count.values()) if (n === 1) for (const [x, y] of [[a, b], [b, a]]) { if (!next.has(x)) next.set(x, []); next.get(x).push(y); }
  const seen = new Set(), ends = [];
  for (const s of next.keys()) { if (seen.has(s)) continue; const l = [], q = [s]; seen.add(s); while (q.length) { const v = q.pop(); l.push(v); for (const n of next.get(v)) if (!seen.has(n)) { seen.add(n); q.push(n); } } ends.push(l); }
  const gap = (l) => l.reduce((s, v) => s + at(T.pos, v).distanceTo(F.mid), 0) / l.length, end = ends.sort((a, b) => gap(a) - gap(b))[0];
  // round the valve, by angle: how high its rims stand on the outside, and how far out it reaches there
  const NB = 48, co = Array.from({ length: valve.n }, (_, i) => pol(at(valve.pos, i)));
  let seat = Array.from({ length: NB }, (_, b) => { const a = (b / NB) * 2 * Math.PI, l = co.filter((c) => Math.abs(((c.a - a + 5 * Math.PI) % (2 * Math.PI)) - Math.PI) < 0.16), most = Math.max(...l.map((c) => c.r)), out = l.filter((c) => c.r > most - 2.4), top = Math.max(...out.map((c) => c.h)); return [Math.max(...l.filter((c) => c.h > top - SLEEVE - 1.5).map((c) => c.r)), top - SLEEVE]; });
  seat = seat.map((_, b) => [Math.max(...[-2, -1, 0, 1, 2].map((k) => seat[(b + k + NB) % NB][0])) + 0.3, seat[b][1]]);
  for (let r = 0; r < 3; r++) { const o = seat; seat = o.map((_, b) => [0, 1].map((k) => (o[(b + NB - 1) % NB][k] + 2 * o[b][k] + o[(b + 1) % NB][k]) / 4)); }
  const seatAt = (a) => { const t = (((a / (2 * Math.PI)) * NB) % NB + NB) % NB, b = Math.floor(t); return [0, 1].map((k) => mix(seat[b][k], seat[(b + 1) % NB][k], t - b)); };
  const from = end.map((v) => at(T.pos, v)), go = from.map((v) => { const { a } = pol(v), [r, h] = seatAt(a); return place(a, r, h).sub(v); });
  if (process.env.SHOW) console.log(vessel, 'end of', end.length, 'corners bent by', Math.min(...go.map((d) => d.length())).toFixed(1), 'to', Math.max(...go.map((d) => d.length())).toFixed(1), 'mm');
  for (let i = 0; i < T.n; i++) {
    const v = at(T.pos, i), d = V(0, 0, 0);
    let sum = 0, near = Infinity;
    from.forEach((e, k) => { const x = v.distanceTo(e), w = 1 / (x ** 3 + 1e-6); near = Math.min(near, x); d.addScaledVector(go[k], w); sum += w; });
    if (near < SEAT) v.addScaledVector(d, (1 - smooth(0, SEAT, near)) / sum).toArray(T.pos, i * 3);
  }
  // Where a pocket still presses through the wall, the wall gives way.
  for (let round = 0; round < 8; round++) {
    const { tree } = treeOf([T]), push = new Float64Array(T.n), P = Array.from({ length: T.n }, (_, i) => at(T.pos, i));
    let most = 0;
    for (let i = 0; i < valve.n; i++) {
      const { r, a, h } = co[i];
      if (h < seatAt(a)[1] - 0.5 || r < 5) continue;
      const o = place(a, 0, h), dir = place(a, 1, h).sub(o), hits = tree.raycastFirst(new Ray(o, dir), DoubleSide), short = hits ? r + 0.45 - hits.distance : 0;
      if (short <= 0.02) continue;
      most = Math.max(most, short);
      P.forEach((v, k) => { const x = v.distanceTo(hits.point); if (x < 6) push[k] = Math.max(push[k], short * (1 - (x / 6) ** 2)); });
    }
    if (process.env.SHOW && (round === 0 || round === 7)) console.log(vessel, 'pockets through its wall by', most.toFixed(2), 'mm, round', round);
    if (!most) break;
    P.forEach((v, k) => { if (!push[k]) return; const { a, h } = pol(v); v.add(place(a, push[k], h).sub(place(a, 0, h))).toArray(T.pos, k * 3); });
  }
  store(T);
}

// ---------------------------------------------------------------- vessels and walls, off each other
// Several of the great vessels lie partly inside each other in the drawing, and inside the atria's walls. They are moved
// apart until they only touch, the softer giving way as it would in life: the pulmonary trunk to the aorta, the veins and the atria to both.
if (!named('aorta')[0].rec.apart) {
  const normals = (p) => { // (mesh-pack.mjs, `pack`)
    if (!p.rec.n) return null;
    const o = new Int16Array(p.n * 2), out = new Float32Array(p.n * 3);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(o.buffer), p.n, 4, Buffer.from(p.rec.n, 'base64'));
    for (let i = 0; i < p.n; i++) { let x = o[i * 2] / 1023, y = o[i * 2 + 1] / 1023; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]; V(x, y, z).normalize().toArray(out, i * 3); }
    return out;
  };
  const keep = (p, nor) => {
    const o = new Int16Array(p.n * 2);
    for (let i = 0; i < p.n; i++) { let [x, y, z] = nor.subarray(i * 3, i * 3 + 3); const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; z /= l; if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]; o[i * 2] = Math.round(x * 1023); o[i * 2 + 1] = Math.round(y * 1023); }
    p.rec.n = Buffer.from(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(o.buffer), p.n, 4)).toString('base64');
  };
  const [aorta] = named('aorta'), [trunk] = named('pulmonary trunk'), A = outlets['aortic valve'], B = outlets['pulmonary valve'], say = (what, r) => { if (process.env.SHOW) console.log(what, 'inside by', (r.first).toFixed(1), 'mm (with the room to be left), now', r.left.toFixed(2), 'after', r.rounds, 'rounds; moved by up to', r.most.toFixed(1)); };
  // (Not at their roots, where the heart's own walls hold them.)
  const root = (O, v, a, b) => { const d = v.clone().sub(O.mid), h = d.dot(O.up); return Math.max(smooth(a, b, h), smooth(18, 26, d.addScaledVector(O.up, -h).length())); };
  // (Beside the pulmonary valve the trunk cannot give way, so there the aorta does.)
  say('aorta, the trunk at its root', vessels.apart([{ tube: true, pos: aorta.pos, idx: aorta.idx }], [vessels.solidOf(trunk)], { clear: 0.4, reach: 10, hold: (v) => root(A, v, 0, 5) * smooth(26, 16, v.distanceTo(B.mid)) }));
  store(aorta);
  const solidA = vessels.solidOf(aorta);
  say('pulmonary trunk, aorta', vessels.apart([{ tube: true, pos: trunk.pos, idx: trunk.idx }], [solidA], { clear: 0.6, reach: 14, hold: (v) => root(B, v, -2, 8) }));
  store(trunk);
  const soft = parts.filter((p) => p !== aorta && p !== trunk && !/^(aortic|pulmonary) valve$/.test(p.base)).map((p) => ({ p, pos: p.pos, idx: p.idx, tube: /vena cava|pulmonary veins/.test(p.base), nor: normals(p), push: p.cut || !/atrium|vena cava|pulmonary veins/.test(p.base) ? () => 0 : () => 1 }));
  const r = vessels.apart(soft, [solidA, vessels.solidOf(trunk)], { clear: 0.6, reach: 14, hold: (v) => Math.min(root(A, v, -10, -2), root(B, v, -8, 2)) });
  say('atria and veins, both', r);
  soft.forEach((s, i) => { if (process.env.SHOW && r.moved[i] > 0.05) console.log('  ', s.p.base + (s.p.cut ? ' (cut)' : s.p.front ? ' (front)' : ''), r.moved[i].toFixed(1)); if (r.moved[i] < 1e-3) return; store(s.p); if (s.nor) keep(s.p, s.nor); });
  aorta.rec.apart = 1;
}

// ---------------------------------------------------------------- the ventricles, as layers round an axis
const CHAMBERS = ['right atrium', 'left atrium', 'right ventricle', 'left ventricle', 'septum'];
const wall = treeOf(parts.filter((p) => CHAMBERS.includes(p.base) && !p.cut));
const BASE = V(32, -100, 1238); // the middle of the mitral ring
let TIP = BASE;
for (const p of named('left ventricle')) for (let i = 0; i < p.n; i++) { const v = at(p.pos, i); if (v.distanceTo(BASE) > TIP.distanceTo(BASE)) TIP = v; }
const LONG = TIP.distanceTo(BASE), AX = TIP.clone().sub(BASE).normalize(), AU = V(0, 0, 1).cross(AX).normalize(), AW = AX.clone().cross(AU);
// The plane of the valves, and how far across it a point is: from the left ventricle to the right.
const rings = [BASE, meanOf(named('tricuspid valve')).clone().add(V(-9, -4, 8)), meanOf(named('pulmonary valve'))];
const PLANE = rings[1].clone().sub(rings[0]).cross(rings[2].clone().sub(rings[0])).normalize();
if (PLANE.dot(AX) < 0) PLANE.negate();
const ACROSS = rings[1].clone().sub(rings[0]).normalize();
const DEEP = TIP.clone().sub(BASE).dot(PLANE);

// Radii by height along the axis and by angle: the left ventricle's lining, its outside, and beyond
// the septum the right one's lining and outside (the same as the left's outside where there is none).
const NS = 18, NA = 36, S0 = 0, DS = 5;
const R = [0, 1, 2, 3].map(() => new Float64Array(NS * NA));
for (let i = 0; i < NS; i++) for (let j = 0; j < NA; j++) {
  const s = S0 + i * DS, a = (j / NA) * Math.PI * 2, c = BASE.clone().addScaledVector(AX, Math.min(s, 77));
  const d = AU.clone().multiplyScalar(Math.cos(a)).addScaledVector(AW, Math.sin(a)), hit = [];
  for (const h of wall.tree.raycast(new Ray(c, d), DoubleSide).sort((p, q) => p.distance - q.distance)) if (!hit.length || h.distance - hit[hit.length - 1].r > 0.05) hit.push({ r: h.distance, of: wall.of[h.faceIndex] });
  const own = (h) => h && (h.of === 'left ventricle' || h.of === 'septum'), v = [NaN, NaN, NaN, NaN];
  if (s < 76 && own(hit[0]) && hit[1] && hit[1].r - hit[0].r < 18 && (own(hit[1]) || hit[1].of === 'right ventricle')) {
    v[0] = hit[0].r; v[1] = hit[1].r;
    const rv = hit.slice(2).filter((h) => h.of === 'right ventricle' || (h.of === 'septum' && h.r > v[1] + 3));
    const last = rv[rv.length - 1], before = rv[rv.length - 2];
    if (last && last.r > v[1] + 4) { v[3] = last.r; v[2] = before && last.r - before.r < 9 ? before.r : last.r - 3.5; } else if (!hit.some((h) => /right atrium/.test(h.of))) { v[2] = v[3] = v[1]; } // (where the right atrium is in the way: as next to it, below)
  } else if (own(hit[0]) && hit[1] && hit[1].r - hit[0].r >= 18 && hit[1].of === 'right ventricle') { // the corner where the two meet: all muscle
    v[0] = hit[0].r; v[1] = hit[0].r + 10; v[3] = hit[1].r; v[2] = Math.max(v[1], v[3] - 3.5);
  } else if (s >= 76 && hit[0]) { v[0] = 0; v[1] = v[2] = v[3] = hit[hit.length - 1].r; }
  v.forEach((x, k) => { R[k][i * NA + j] = x; });
}
// Where a ray met something else (the ways out, the atria): from its neighbours, then all evened out a little.
for (const T of R) {
  for (let round = 0; round < 60; round++) {
    const now = T.slice();
    let left = 0;
    for (let i = 0; i < NS; i++) for (let j = 0; j < NA; j++) if (Number.isNaN(T[i * NA + j])) {
      let n = 0, sum = 0;
      for (const [di, dj] of [[1, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, x = a < 0 || a >= NS ? NaN : T[a * NA + ((j + dj + NA) % NA)]; if (!Number.isNaN(x)) { sum += x; n++; } }
      if (n) now[i * NA + j] = sum / n; else left++;
    }
    T.set(now);
    if (!left) break;
  }
  for (let round = 0; round < 2; round++) {
    const now = T.slice();
    for (let i = 0; i < NS; i++) for (let j = 0; j < NA; j++) {
      const g = (a, b) => T[Math.min(NS - 1, Math.max(0, a)) * NA + ((b + NA) % NA)];
      now[i * NA + j] = (4 * g(i, j) + g(i + 1, j) + g(i - 1, j) + g(i, j + 1) + g(i, j - 1)) / 8;
    }
    T.set(now);
  }
}
for (let i = 0; i < NS * NA; i++) { R[1][i] = Math.max(R[1][i], R[0][i] + 2); R[2][i] = Math.max(R[2][i], R[1][i]); R[3][i] = Math.max(R[3][i], R[2][i]); }
const radii = (s, a) => {
  const x = Math.min(NS - 1.001, Math.max(0, (s - S0) / DS)), y = ((a / (Math.PI * 2)) * NA + NA) % NA, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  return R.map((T) => (1 - u) * ((1 - v) * T[i * NA + (j % NA)] + v * T[i * NA + ((j + 1) % NA)]) + u * ((1 - v) * T[(i + 1) * NA + (j % NA)] + v * T[(i + 1) * NA + ((j + 1) % NA)]));
};
const polar = (p) => { const d = p.clone().sub(BASE), s = d.dot(AX), x = d.dot(AU), y = d.dot(AW); return { s, r: Math.hypot(x, y), a: (Math.atan2(y, x) + Math.PI * 2) % (Math.PI * 2) }; };

// Where a point of the ventricles goes. `f`: 1 the whole beat, less for part of the way.
function squeeze(p, f) {
  const { s, r, a } = polar(p), [i, o, vi, vo] = radii(s, a);
  const depth = p.clone().sub(BASE).dot(PLANE), across = p.clone().sub(BASE).dot(ACROSS);
  const D = f * (SIZES.down.septum + (SIZES.down.left - SIZES.down.septum) * smooth(18, -22, across) + (SIZES.down.right - SIZES.down.septum) * smooth(22, 62, across));
  const down = D * Math.min(1, Math.max(0, 1 - depth / (DEEP + 3)));
  const lz = 1 - (D * PLANE.dot(AX)) / (DEEP + 3); // how much shorter it gets
  // The muscle keeps its volume: shorter and narrower inside, it must be thicker.
  // (Not at the valves' rings, which are stiff and hardly narrow.)
  const ringed = smooth(26, 4, depth);
  const inner = 1 - f * (1 - mix(mix(SIZES.inner, SIZES.inner - 0.08, smooth(45, 72, s)), SIZES.ring, ringed));
  const i1 = i * inner, out = (x) => Math.sqrt(i1 * i1 + (x * x - i * i) / lz), o1 = out(o);
  const wide = 1 - f * (1 - mix(SIZES.right, SIZES.ring, smooth(15, 3, depth))), vi1 = o1 + (vi - o) * wide, th = (vo - vi) / (lz * Math.max(0.6, vi1 / Math.max(vi, 1)));
  let r1;
  if (r <= i) r1 = r * inner;
  else if (r <= o) r1 = out(r);
  else if (r <= vi) r1 = o1 + (r - o) * wide;
  else if (r <= vo) r1 = vi1 + ((r - vi) / Math.max(vo - vi, 0.01)) * th;
  else r1 = vi1 + (vo > vi ? th : 0) + (r - vo);
  return p.clone().addScaledVector(AX, down).addScaledVector(AU, Math.cos(a) * (r1 - r)).addScaledVector(AW, Math.sin(a) * (r1 - r));
}

// ---------------------------------------------------------------- the lattice
const lo = [bx0, by0, bz0].map((x) => Math.floor(x - 8)), dim = [bx1, by1, bz1].map((x, k) => Math.ceil((x + 8 - lo[k]) / STEP) + 1);
const N = dim[0] * dim[1] * dim[2], node = (i, j, k) => (k * dim[1] + j) * dim[0] + i;
const placeOf = (q) => V(lo[0] + (q % dim[0]) * STEP, lo[1] + (Math.floor(q / dim[0]) % dim[1]) * STEP, lo[2] + Math.floor(q / (dim[0] * dim[1])) * STEP);
// The points whose way is known: the ventricles by `squeeze`; the roots of the aorta and the
// pulmonary trunk, which come down with the base; and what does not move, the far ends of the vessels.
const VENT = 1, ROOT = 2, FIXED = 3;
const kind = new Uint8Array(N);
{
  const semilunar = treeOf([...named('aortic valve'), ...named('pulmonary valve')]).tree, hit = {}, near = {};
  for (let q = 0; q < N; q++) {
    const p = placeOf(q), { s, r, a } = polar(p), depth = p.clone().sub(BASE).dot(PLANE), [, o, , vo] = radii(s, a);
    if (semilunar.closestPointToPoint(p, near, 0, 5)) { kind[q] = ROOT; continue; }
    if (depth < 3 || s < 2 || s > LONG + 8 || r > Math.max(vo, o) + 9) continue;
    const of = wall.of[wall.tree.closestPointToPoint(p, hit).faceIndex];
    if (/atrium/.test(of)) continue;
    kind[q] = VENT;
  }
  const hold = (base, test) => { for (const m of named(base)) for (let i = 0; i < m.n; i++) { const v = at(m.pos, i); if (test(v)) { const c = [v.x, v.y, v.z].map((x, k) => (x - lo[k]) / STEP); for (let b = 0; b < 8; b++) kind[node(Math.floor(c[0]) + (b & 1), Math.floor(c[1]) + ((b >> 1) & 1), Math.floor(c[2]) + (b >> 2))] = FIXED; } } };
  const atria = treeOf([...named('left atrium'), ...named('right atrium')]).tree;
  hold('aorta', (v) => v.z > 1308);
  hold('pulmonary trunk', (v) => v.y > -112);
  hold('superior vena cava', (v) => v.z > 1303);
  hold('inferior vena cava', (v) => v.z < 1183);
  hold('pulmonary veins', (v) => atria.closestPointToPoint(v, hit).distance > 5);
}
// The rest follows smoothly from those: each point the mean of its neighbours.
function spread(known) { // known(q) -> Vector3 or null
  const U = new Float64Array(N * 3), fix = new Uint8Array(N);
  for (let q = 0; q < N; q++) { const d = known(q); if (d) { fix[q] = 1; U[q * 3] = d.x; U[q * 3 + 1] = d.y; U[q * 3 + 2] = d.z; } }
  const step = [1, dim[0], dim[0] * dim[1]];
  for (let round = 0; round < 400; round++) {
    let most = 0;
    for (let k = 0, q = 0; k < dim[2]; k++) for (let j = 0; j < dim[1]; j++) for (let i = 0; i < dim[0]; i++, q++) {
      if (fix[q]) continue;
      const c = [i, j, k];
      for (let x = 0; x < 3; x++) {
        let sum = 0, n = 0;
        for (let e = 0; e < 3; e++) { if (c[e] > 0) { sum += U[(q - step[e]) * 3 + x]; n++; } if (c[e] < dim[e] - 1) { sum += U[(q + step[e]) * 3 + x]; n++; } }
        const d = (sum / n - U[q * 3 + x]) * 1.75;
        U[q * 3 + x] += d;
        most = Math.max(most, Math.abs(d));
      }
    }
    if (most < 0.002) break;
  }
  return U;
}
// The atria also widen as they fill, each about its middle, but not where the valves and the veins hold them.
const LA = meanOf(named('left atrium')), RA = meanOf(named('right atrium'));
// (`free`: 0 where the way is known, 1 from some 17 mm off.)
const free = (() => {
  const far = new Float64Array(N).fill(99), step = [1, dim[0], dim[0] * dim[1]];
  let edge = [];
  for (let q = 0; q < N; q++) if (kind[q]) { far[q] = 0; edge.push(q); }
  while (edge.length) {
    const next = [];
    for (const q of edge) { const c = [q % dim[0], Math.floor(q / dim[0]) % dim[1], Math.floor(q / (dim[0] * dim[1]))]; for (let e = 0; e < 3; e++) for (const g of [-1, 1]) { const x = q + g * step[e]; if (c[e] + g >= 0 && c[e] + g < dim[e] && far[x] === 99) { far[x] = far[q] + 1; next.push(x); } } }
    edge = next;
  }
  return (q) => smooth(0, 3.5, far[q]);
})();
function widen(U, by) {
  for (let q = 0; q < N; q++) {
    const w = free(q);
    if (w <= 0) continue;
    const p = placeOf(q), dl = p.distanceTo(LA), dr = p.distanceTo(RA), to = V(0, 0, 0);
    for (const [c, d] of [[LA, dl], [RA, dr]]) to.addScaledVector(p.clone().sub(c), (by - 1) * smooth(52, 30, d) * (1 / d ** 2 / (1 / dl ** 2 + 1 / dr ** 2)));
    U[q * 3] += to.x * w; U[q * 3 + 1] += to.y * w; U[q * 3 + 2] += to.z * w;
  }
  return U;
}
function evened(U) { // (once with its neighbours, so that no edge between the known and the rest shows)
  const step = [1, dim[0], dim[0] * dim[1]];
  for (let e = 0; e < 3; e++) { const A = U.slice(); for (let q = 0; q < N; q++) { const c = [q % dim[0], Math.floor(q / dim[0]) % dim[1], Math.floor(q / (dim[0] * dim[1]))]; if (c[e] < 1 || c[e] > dim[e] - 2) continue; for (let x = 0; x < 3; x++) U[q * 3 + x] = 0.7 * A[q * 3 + x] + 0.15 * (A[(q - step[e]) * 3 + x] + A[(q + step[e]) * 3 + x]); } }
  return U;
}
const moved = (f) => spread((q) => {
  if (kind[q] === FIXED) return V(0, 0, 0);
  const p = placeOf(q);
  if (kind[q] === VENT) return squeeze(p, f).sub(p);
  if (kind[q] === ROOT) return AX.clone().multiplyScalar(f * SIZES.down.septum * 0.95);
  return null;
});
const contract = evened(widen(moved(1), SIZES.atria));
const fill = evened(widen(moved(SIZES.fill), SIZES.atriaFill));
// The twist: a turn about the axis, more the nearer the tip, dying away above the base and out over the right ventricle.
const twist = new Float64Array(N * 3);
for (let q = 0; q < N; q++) {
  const p0 = placeOf(q), p = p0.clone().add(V(contract[q * 3], contract[q * 3 + 1], contract[q * 3 + 2])), { s, r, a } = polar(p0), [, o] = radii(s, a);
  const deg = mix(SIZES.turn[0], SIZES.turn[1], clamp01(s / LONG)) * smooth(-38, 0, s) * mix(1, 0.35, smooth(0, 34, r - o));
  const d = p.clone().sub(BASE).applyAxisAngle(AX, (deg * Math.PI) / 180).add(BASE).sub(p);
  if (kind[q] === FIXED) d.set(0, 0, 0);
  twist[q * 3] = d.x; twist[q * 3 + 1] = d.y; twist[q * 3 + 2] = d.z;
}
evened(twist);

const sample = (U, p, out = V(0, 0, 0)) => {
  const g = [p.x, p.y, p.z].map((x, k) => (x - lo[k]) / STEP), i = g.map(Math.floor), f = g.map((x, k) => x - i[k]);
  out.set(0, 0, 0);
  for (let b = 0; b < 8; b++) { const w = (b & 1 ? f[0] : 1 - f[0]) * (b & 2 ? f[1] : 1 - f[1]) * (b & 4 ? f[2] : 1 - f[2]), q = node(i[0] + (b & 1), i[1] + ((b >> 1) & 1), i[2] + (b >> 2)) * 3; out.x += w * U[q]; out.y += w * U[q + 1]; out.z += w * U[q + 2]; }
  return out;
};

// ---------------------------------------------------------------- what moves of itself
// Every vertex's own way, in place of the lattice's: `own[k]` = { contract, fill, open, by } for part k.
const own = {};
const vecs = (n) => Array.from({ length: n }, () => V(0, 0, 0));
const edgesOf = (p) => { const near = Array.from({ length: p.n }, () => new Map()); for (let i = 0; i < p.idx.length; i += 3) for (let k = 0; k < 3; k++) { const a = p.idx[i + k], b = p.idx[i + ((k + 1) % 3)], w = 1 / Math.max(0.05, at(p.pos, a).distanceTo(at(p.pos, b))); near[a].set(b, w); near[b].set(a, w); } return near; };
// Between vertices whose way is known, along the mesh: each the weighted mean of its neighbours.
function along(p, U, fix) {
  const near = edgesOf(p);
  for (let round = 0; round < 4000; round++) {
    let most = 0;
    for (let i = 0; i < p.n; i++) {
      if (fix[i]) continue;
      let w = 0; const m = V(0, 0, 0);
      for (const [j, x] of near[i]) { m.addScaledVector(U[j], x); w += x; }
      if (!w) continue;
      m.divideScalar(w).sub(U[i]);
      most = Math.max(most, m.length());
      U[i].addScaledVector(m, 1.7);
    }
    if (most < 0.001) break;
  }
  return U;
}
// The three directions a set of points spreads in, the least first.
function spreads(list) {
  const m = list.reduce((s, v) => s.add(v), V(0, 0, 0)).divideScalar(list.length), C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const v of list) { const d = v.clone().sub(m).toArray(); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) C[r][c] += d[r] * d[c]; }
  const by = (v) => V(...C.map((r) => r[0] * v.x + r[1] * v.y + r[2] * v.z)), long = V(0.31, 0.22, 0.93), mid = V(0.9, -0.3, 0.1);
  for (let k = 0; k < 300; k++) long.copy(by(long)).normalize();
  for (let k = 0; k < 600; k++) { mid.copy(by(mid)); mid.addScaledVector(long, -mid.dot(long)).normalize(); }
  return { middle: m, long, mid, least: long.clone().cross(mid) };
}
const papillary = named('papillary muscles'), papTree = treeOf(papillary).tree, hit = {};

// The inlet valves. Each is a funnel of flaps hung from a ring, their free edges held by cords that run to the
// papillary muscles. Shut, as in the data, the edges meet in the middle, some way below the ring; open, each flap
// swings down and out about the ring, to hang into the ventricle.
// The data has one of the mitral valve's two flaps and two of the tricuspid's three (the back ones: the front was left
// off by its makers). The mitral's front flap comes from another real heart, the Human Reference Atlas' (below); it
// has no cords there and gets none. So does the tricuspid's third flap, from the same heart.
// `front`: that flap, in the atlas: its valve, the ring's middle, axis and radius, the two corners it hangs between
// (degrees round the ring, mm out), how far behind them the point lies from which it is measured, and where the slit is
// looked for. `here`: the same corners in this heart. `lap`: how far it reaches past the edges of the others, at its ends and more in its middle.
let atlas = null; // the parts of the atlas' heart, by name
const INLETS = {
  // middle of the ring, its axis into the ventricle, and how far from straight down an open flap still leans inward
  // (degrees), so that the open valve is a funnel
  mitral: { base: 'mitral valve', C: V(25.5, -94.5, 1232), N: V(0.55, -0.71, -0.45).normalize(), lean: 14,
    front: { of: 'mitral_valve', C: V(22.4, -11.8, 476.4), N: V(0.48, -0.79, -0.38), corners: [[50, 18], [235, 17]], back: 12, slit: [6.5, 18], radius: 21.5, here: { from: 43, back: 9, ring: [25, 241] }, lap: [1, 0] } },
  tricuspid: { base: 'tricuspid valve', C: V(-8, -129, 1231), N: V(0.845, -0.395, -0.36).normalize(), lean: 23,
    front: { of: 'tricuspid_valve', C: V(-7.3, -44, 459.4), N: V(0.745, -0.653, -0.136), corners: [[50, 22], [172, 17]], back: 12, slit: [0, 30], radius: 24, here: { from: 85, to: 245, back: 18, ring: [67, 263] }, lap: [1.5, 5] } },
};
// Where a cord's end goes, on its papillary muscle: as far down as the part of the ring next to it, so that the cord
// stays about as long; sideways with the wall. (`ringOf`: points round each ring.)
const ringOf = { mitral: [], tricuspid: [] };
const pulled = (U, p, by) => {
  let down = 0, sum = 0;
  for (const r of ringOf[by]) { const w = 1 / p.distanceTo(r) ** 6; down += w * sample(U, r).dot(AX); sum += w; }
  const s = sample(U, p);
  return s.addScaledVector(AX, down / sum - s.dot(AX));
};
const DEG = Math.PI / 180, hitWall = (o, d) => { const h = wall.tree.raycastFirst(new Ray(o, d), DoubleSide); return h ? h.distance : 99; };
for (const [by, I] of Object.entries(INLETS)) {
  const { C, N: NN } = I, u = V(0, 0, 1).cross(NN).normalize(), w = NN.clone().cross(u);
  const place = (deg, r, a) => C.clone().addScaledVector(u, r * Math.cos(deg * DEG)).addScaledVector(w, r * Math.sin(deg * DEG)).addScaledVector(NN, a);
  const about = (p) => { const d = p.clone().sub(C), x = d.dot(u), y = d.dot(w); return { deg: (Math.atan2(y, x) / DEG + 360) % 360, r: Math.hypot(x, y), a: d.dot(NN) }; };
  // the way to the wall at `a` below the ring, by angle
  const room = (deg, a) => hitWall(C.clone().addScaledVector(NN, a), place(deg, 1, 0).sub(C));
  // Where a point goes that lies `d` down a flap hung at `h`, when the flap is open: as near straight down as the wall lets it.
  const lean = new Map();
  const hang = (h, d) => {
    const at_ = about(h), key = Math.round(at_.deg / 5) * 5;
    if (!lean.has(key)) {
      let t = I.lean;
      const clear = (t) => [6, 10, 14, 18].every((x) => at_.r - x * Math.sin(t * DEG) < room(at_.deg, at_.a + x * Math.cos(t * DEG)) - 2.6);
      while (t < 50 && !clear(t)) t += 2;
      lean.set(key, t);
    }
    // (evened out between neighbouring angles)
    let sum = 0, n = 0;
    for (const [k, g] of [[-10, 1], [-5, 2], [0, 3], [5, 2], [10, 1]]) { const v = lean.get((key + k + 360) % 360); if (v !== undefined) { sum += v * g; n += g; } }
    const t = (sum / n) * DEG;
    return place(at_.deg, at_.r - d * Math.sin(t), at_.a + d * Math.cos(t));
  };
  for (let deg = 0; deg < 360; deg += 5) hang(place(deg, Math.min(room(deg, -1), 21), 0), 0); // (every angle first)

  // While the ventricle squeezes, the free edges of all the flaps go one way, the mean of the whole ring's: so they stay shut.
  for (let deg = 0; deg < 360; deg += 15) ringOf[by].push(place(deg, Math.min(room(deg, -1), 21), 0));
  const mean = [contract, fill].map((U) => ringOf[by].reduce((s, r) => s.add(sample(U, r)), V(0, 0, 0)).divideScalar(ringOf[by].length));

  const edges = []; // their free edges

  // ---- the flaps there are
  for (const p of named(I.base)) {
    const me = { contract: vecs(p.n), fill: vecs(p.n), open: vecs(p.n), by };
    own[p.k] = me;
    for (const piece of piecesOf(p)) {
      const pts = piece.map((i) => at(p.pos, i)), deep = pts.map((v) => v.dot(by === 'mitral' ? AX : NN)), cut = [...deep].sort((a, b) => a - b)[Math.floor(deep.length * 0.45)];
      const { middle, long, least } = spreads(pts.filter((_, i) => deep[i] < cut));
      const n = least.dot(NN) < 0 ? least.clone().negate() : least, y = n.clone().cross(long);
      const co = pts.map((v) => { const d = v.clone().sub(middle); return [d.dot(long), d.dot(y), d.dot(n)]; });
      const flap = co.map((c) => c[2] < 4.5);
      // the ring is the side that lies on the wall
      const reach = [0, 1].map((k) => { const f = co.map((c, i) => [k ? c[1] : -c[1], i]).filter(([, i]) => flap[i]).sort((a, b) => b[0] - a[0]).slice(0, 25); return f.reduce((s, [, i]) => s + wall.tree.closestPointToPoint(pts[i], hit).distance, 0) / f.length; });
      if (reach[1] > reach[0]) { y.negate(); for (const c of co) c[1] = -c[1]; }
      const BINS = 14, x0 = Math.min(...co.filter((_, i) => flap[i]).map((c) => c[0])), x1 = Math.max(...co.filter((_, i) => flap[i]).map((c) => c[0]));
      const bin = (x) => Math.max(0, Math.min(BINS, Math.round(((x - x0) / (x1 - x0)) * BINS)));
      const edge = Array(BINS + 1).fill(null), free = Array(BINS + 1).fill(null);
      co.forEach((c, i) => { if (!flap[i]) return; const b = bin(c[0]); if (!edge[b] || c[1] > edge[b][0]) edge[b] = [c[1], c[2]]; if (!free[b] || c[1] < free[b][0]) free[b] = [c[1], c[2]]; });
      for (const e of [edge, free]) { for (let b = 0; b <= BINS; b++) if (!e[b]) e[b] = e[b - 1] || e[b + 1]; for (let r = 0; r < 2; r++) { const o = e.map((v) => [...v]); for (let b = 1; b < BINS; b++) for (let k = 0; k < 2; k++) e[b][k] = (o[b - 1][k] + 2 * o[b][k] + o[b + 1][k]) / 4; } }
      const along_ = (E, x) => { const t = Math.min(BINS - 0.001, Math.max(0, ((x - x0) / (x1 - x0)) * BINS)), b = Math.floor(t); return [0, 1].map((k) => mix(E[b][k], E[b + 1][k], t - b)); };
      const world = (a, b, c) => middle.clone().addScaledVector(long, a).addScaledVector(y, b).addScaledVector(n, c);
      edges.push(free.map((e, b) => about(world(mix(x0, x1, b / BINS), ...e))));
      const fix = new Uint8Array(p.n).fill(1), far = Math.max(...co.map((c) => c[2]));
      piece.forEach((i, j) => {
        const [x, yy, a] = co[j], [ry, ra] = along_(edge, x), [fy, fa] = along_(free, x), h = world(x, ry, ra), whole = Math.max(1, Math.hypot(ry - fy, fa - ra));
        const d = Math.min(whole, Math.hypot(Math.max(0, ry - yy), Math.max(0, ry - yy) * ((fa - ra) / Math.max(1, ry - fy)))), near = papTree.closestPointToPoint(pts[j], hit), on = near.point.clone();
        // A cord's end stays on its muscle; between that and the flap the cord follows both, along its length.
        const g = !flap[j] && (near.distance < 2.6 || a > far - 3) ? 1 : 0;
        if (!flap[j] && !g) fix[i] = 0;
        // the flap's own thickness and unevenness ride along: only the line from the ring to the edge is turned
        const line = world(x, ry, ra).lerp(world(x, fy, fa), d / whole);
        me.open[i].copy(hang(h, d)).sub(line).multiplyScalar(smooth(0, 5, d) * (1 - g));
        const q = smooth(11, 1, d);
        [contract, fill].forEach((U, k) => (k ? me.fill : me.contract)[i].copy(mean[k]).lerp(sample(U, h), q).lerp(pulled(U, on, by), g));
      });
      for (const k of ['open', 'contract', 'fill']) along(p, me[k], fix);
      if (process.env.SHOW) console.log(I.base, 'flap from', free.filter((_, i) => i % 7 === 0).map((e, i) => about(world(mix(x0, x1, i / 2), ...e))).map((e) => `${e.deg.toFixed(0)}° r${e.r.toFixed(0)} a${e.a.toFixed(0)}`).join(', '), '; ring on the wall within', Math.min(...reach).toFixed(1), 'mm, the other edge', Math.max(...reach).toFixed(1));
    }
  }
  const { front } = I;

  // ---- the front flap, from the Human Reference Atlas (HuBMAP, CC BY 4.0; the man's heart), whose
  // valves are whole and half open. Kept of it: the outline (how long it is all the way round), the curve and the
  // thickness. Fitted: to this heart's ring, angle by angle, and shut, as the rest of the data is, by swinging it about the ring
  // until its edge meets the back flap's.
  atlas ||= new Map((await readGlb(path.join(root, 'data', 'hra', 'VH_Male', 'v1.2', 'VH_M_Heart.glb'))).map((m) => { const q = new Float32Array(m.pos.length); for (let i = 0; i < q.length; i += 3) { q[i] = m.pos[i] * 1000; q[i + 1] = -m.pos[i + 2] * 1000; q[i + 2] = m.pos[i + 1] * 1000; } return [m.name.replace(/^VH_M_/, ''), weld(q, m.idx)]; }));
  const src = atlas.get(front.of), hn = src.pos.length / 3, hp = Array.from({ length: hn }, (_, i) => at(src.pos, i));
  const HC = front.C, HN = front.N.clone().normalize(), hu = V(0, 0, 1).cross(HN).normalize(), hw = HN.clone().cross(hu); // its ring's middle and axis
  // Round the flap by angle, seen from a point behind the line between the two corners where the flaps meet: from the
  // ring's middle the angles would be lost near the free edge, which passes over it.
  const fan = (k0, k1, back) => { // the corners, on the ring's plane
    const m = [0, 1].map((k) => (k0[k] + k1[k]) / 2), l = Math.hypot(k1[0] - k0[0], k1[1] - k0[1]), f = [(k1[1] - k0[1]) / l, -(k1[0] - k0[0]) / l], q = [m[0] - f[0] * back, m[1] - f[1] * back];
    const turn = (x, y) => Math.atan2(f[0] * (y - q[1]) - f[1] * (x - q[0]), f[0] * (x - q[0]) + f[1] * (y - q[1])), a0 = turn(...k0), a1 = turn(...k1);
    return (x, y) => ({ t: (turn(x, y) - a0) / (a1 - a0), r: Math.hypot(x - q[0], y - q[1]) });
  };
  const on = (deg, r) => [r * Math.cos(deg * DEG), r * Math.sin(deg * DEG)];
  // the free edges of the flaps there are, from one corner to the other: the one flap's, or the near halves of two
  const line = (E, deg) => { const P = E.map((e) => [...on(e.deg, e.r), e.a]), [x, y] = on(deg, 17), off = (p) => Math.hypot(p[0] - x, p[1] - y); return off(P[0]) > off(P.at(-1)) ? P.reverse() : P; };
  const half = (deg) => { const [x, y] = on(deg, 17), P = edges.map((E) => line(E, deg)).sort((p, q) => Math.hypot(p[0][0] - x, p[0][1] - y) - Math.hypot(q[0][0] - x, q[0][1] - y))[0], r = P.map((p) => Math.hypot(p[0], p[1])); return P.slice(0, r.indexOf(Math.min(...r)) + 1); };
  const flat = edges.length === 1 ? line(edges[0], front.here.from) : [...half(front.here.from), ...half(front.here.to).reverse()];
  const there = fan(on(...front.corners[0]), on(...front.corners[1]), front.back), here = fan(flat[0], flat.at(-1), front.here.back);
  const hco = hp.map((v) => { const d = v.clone().sub(HC); return { ...there(d.dot(hu), d.dot(hw)), a: d.dot(HN) }; });
  const even = (L, rounds) => { for (let r = 0; r < rounds; r++) { const o = L.map((x) => [...x]); for (let b = 1; b < L.length - 1; b++) for (let k = 0; k < L[b].length; k++) L[b][k] = (o[b - 1][k] + 2 * o[b][k] + o[b + 1][k]) / 4; } return L; };
  // the slit between its two flaps, by angle: the widest stretch without a point, going out
  const NB = 37, slit = Array.from({ length: NB }, (_, b) => { const q = hco.filter((c) => Math.abs(c.t - b / (NB - 1)) < 0.02).map((c) => c.r).sort((x, y) => x - y); if (!front.slit[0]) q.unshift(0); let m = 1, most = 0; for (let i = 1; i < q.length; i++) if (q[i] - q[i - 1] > most && (q[i] + q[i - 1]) / 2 > front.slit[0] && (q[i] + q[i - 1]) / 2 < front.slit[1]) { m = i; most = q[i] - q[i - 1]; } return [(q[m] + q[m - 1]) / 2, q[m] - q[m - 1]]; });
  if (process.env.SHOW) console.log('slit', slit.map((x) => x.map((v) => v.toFixed(0)).join('/')).join(' '));
  // (toward the corners, where it narrows to nothing, from the last angle at which it is clear)
  const clear = slit.map((x) => x[1] > 4), c0 = clear.indexOf(true), c1 = clear.lastIndexOf(true);
  for (let b = 0; b < NB; b++) if (b < c0) slit[b] = slit[c0]; else if (b > c1) slit[b] = slit[c1];
  even(slit, 2);
  // its section by angle: the ring's end and the free end of the flap
  const sect = Array.from({ length: NB }, (_, b) => { const l = hco.filter((c) => Math.abs(c.t - b / (NB - 1)) < 0.03 && c.r > slit[b][0]); const best = (k) => l.reduce((m, c) => (k(c) > k(m) ? c : m)); const o = best((c) => c.r - 0.6 * c.a), e = best((c) => 0.35 * c.a - c.r); return [o.r, o.a, e.r, e.a]; });
  even(sect, 3);
  const pick = (L, t) => { const x = clamp01(t) * (L.length - 1.001), i = Math.floor(x); return L[i].map((c, k) => mix(c, L[i + 1][k], x - i)); };
  // here: the ring, and the back flap's edge from corner to corner, by the same angle
  const byFan = (L) => { const P = L.map((p) => [here(p[0], p[1]).t, p]).sort((a, b) => a[0] - b[0]); return Array.from({ length: NB }, (_, b) => { const t = b / (NB - 1); let i = 1; while (i < P.length - 1 && P[i][0] < t) i++; const q = clamp01((t - P[i - 1][0]) / Math.max(1e-6, P[i][0] - P[i - 1][0])); return P[i - 1][1].map((c, k) => mix(c, P[i][1][k], q)); }); };
  const degs = Array.from({ length: Math.round((front.here.ring[1] - front.here.ring[0]) / 3) + 1 }, (_, i) => front.here.ring[0] + i * 3), ringR = even(degs.map((deg) => [Math.min(...[-2, -1, 0].map((a) => room(deg, a)), 21) + 0.6]), 4);
  const ringAt = byFan(degs.map((deg, i) => [...on(deg, ringR[i][0]), -0.5])), edgeAt = even(byFan(flat), 2);
  const size = ringR.reduce((q, x) => q + x[0], 0) / ringR.length / front.radius; // this ring against that one
  const xyz = (p, down = 0) => C.clone().addScaledVector(u, p[0]).addScaledVector(w, p[1]).addScaledVector(NN, p[2] + down);
  const put = [], openAt = [], keep = new Int32Array(hn).fill(-1), info = [];
  hco.forEach((c, i) => {
    const { t } = c;
    if (t < -0.02 || t > 1.02 || c.r < pick(slit, t)[0]) return; // (outside, or the other flap)
    const [or, oa, er, ea] = pick(sect, t), len = Math.hypot(or - er, ea - oa), ex = (or - er) / len, ey = (ea - oa) / len; // along the flap: inward, down
    const down = (or - c.r) * ex + (c.a - oa) * ey, across = -(or - c.r) * ey + (c.a - oa) * ex; // where in the section: down the flap, and off its line
    const h = xyz(pick(ringAt, t)), deg = about(h).deg, lap = front.lap[0] + front.lap[1] * Math.sin(Math.PI * clamp01(t)), target = xyz(pick(edgeAt, t), 0.65 + 0.35 * lap); // (just under the others' edge)
    const need = h.distanceTo(target), long = len * size, L = Math.min(Math.max(long, need + lap), need + lap + 3), k = L / len;
    const way = target.sub(h).normalize(), out = NN.clone().addScaledVector(way, -NN.dot(way)).normalize(), v = Math.max(0, down) * k;
    keep[i] = put.length;
    put.push(h.clone().addScaledVector(way, down * k).addScaledVector(out, across * size));
    const o1 = hang(h, v), wayO = hang(h, 10).sub(hang(h, 0)).normalize(), outO = place(deg, 1, 0).sub(C); outO.addScaledVector(wayO, -outO.dot(wayO)).normalize();
    openAt.push([o1.addScaledVector(wayO, Math.min(0, down) * k).addScaledVector(outO, across * size), h, clamp01(down / len)]);
    info.push([k / size, t]);
  });
  const idx = []; for (let i = 0; i < src.idx.length; i += 3) { const q = [0, 1, 2].map((k) => keep[src.idx[i + k]]); if (q.every((x) => x >= 0)) idx.push(...q); }
  const used_ = [...new Set(idx)], to = new Map(used_.map((v, i) => [v, i]));
  const n = used_.length, k = parts.length, part = { k, base: I.base, cut: false, front: false, pos: new Float32Array(used_.flatMap((v) => put[v].toArray())), idx: new Uint16Array(idx.map((v) => to.get(v))), n, rec: { id: I.base, name: I.base, base: I.base, side: '', group: 'heart', kind: 'inside', front: 0, from: 'hra' } };
  store(part);
  parts.push(part);
  own[k] = { by, contract: vecs(n), fill: vecs(n), open: vecs(n) };
  used_.forEach((v, i) => { const [o, h, d] = openAt[v]; own[k].open[i].copy(o).sub(put[v]); [contract, fill].forEach((U, z) => (z ? own[k].fill : own[k].contract)[i].copy(mean[z]).lerp(sample(U, h), smooth(0.75, 0.05, d))); });
  if (process.env.SHOW) console.log(I.base, 'front flap from the atlas:', n, 'vertices; scaled by', size.toFixed(2), 'and in length besides by', [0, 0.25, 0.5, 0.75, 1].map((t) => info.reduce((m, x) => (Math.abs(x[1] - t) < Math.abs(m[1] - t) ? x : m))[0].toFixed(2)).join(' '), 'from corner to corner');
}

// The papillary muscles: the root goes with the wall it grows from, the tips with their cords, and
// what lies between is spread along the muscle; shorter, it is thicker, most of its volume kept.
const valveTree = treeOf([...named('mitral valve'), ...named('tricuspid valve')]).tree;
const volumeOf = (p, P) => { let v = 0; for (let i = 0; i < p.idx.length; i += 3) v += P[p.idx[i]].dot(P[p.idx[i + 1]].clone().cross(P[p.idx[i + 2]])) / 6; return Math.abs(v); };
const normalsOf = (p, P) => { const N_ = vecs(p.n); for (let i = 0; i < p.idx.length; i += 3) { const [a, b, c] = [p.idx[i], p.idx[i + 1], p.idx[i + 2]], n = P[b].clone().sub(P[a]).cross(P[c].clone().sub(P[a])); N_[a].add(n); N_[b].add(n); N_[c].add(n); } return N_.map((n) => n.normalize()); };
for (const p of papillary) {
  const me = { contract: vecs(p.n), fill: vecs(p.n) }, fix = new Uint8Array(p.n), rest = me.contract.map((_, i) => at(p.pos, i));
  own[p.k] = me;
  // The tips, where cords end. (Two of the muscles, the front one in each ventricle, held the flaps that the data
  // lacks: theirs is the end nearest the valves, and it moves as those of the others.)
  const middle = rest.reduce((t, v) => t.add(v), V(0, 0, 0)).divideScalar(p.n), { s: ms, r: mr, a: ma } = polar(middle), side = mr < radii(ms, ma)[0] + 2 ? 'mitral' : 'tricuspid';
  const cord = rest.map((v) => !!valveTree.closestPointToPoint(v, hit, 0, 1.5)), bare = cord.filter(Boolean).length < 12;
  const high = rest.map((v) => v.dot(AX)).sort((x, y) => x - y)[Math.floor(p.n * 0.12)];
  // (The root, in the wall, goes just as the wall does and does not swell: the right ventricle's is thin, and a root that
  // grew came out on the other side of it.)
  const swell = new Float64Array(p.n);
  let roots = 0, ends = 0;
  rest.forEach((v, i) => {
    const near = wall.tree.closestPointToPoint(v, hit);
    swell[i] = smooth(0.8, 6, near.distance);
    if (cord[i] || (bare && v.dot(AX) < high)) { fix[i] = 1; ends++; me.contract[i].copy(pulled(contract, v, side)); me.fill[i].copy(pulled(fill, v, side)); } else if (near.distance < 1.6) { fix[i] = 1; roots++; me.contract[i].copy(sample(contract, v)); me.fill[i].copy(sample(fill, v)); }
  });
  for (const k of ['contract', 'fill']) {
    along(p, me[k], fix);
    const was = volumeOf(p, rest);
    let lo_ = -1, hi = 1.3; // (mm at most: more, and it swells into lumps)
    const P = rest.map((v, i) => v.clone().add(me[k][i])), N_ = normalsOf(p, P), sign = volumeOf(p, P.map((v, i) => v.clone().addScaledVector(N_[i], 0.1))) > volumeOf(p, P) ? 1 : -1;
    for (let r = 0; r < 20; r++) { const m = (lo_ + hi) / 2; if (volumeOf(p, P.map((v, i) => v.clone().addScaledVector(N_[i], sign * m * swell[i]))) < was) lo_ = m; else hi = m; }
    if (process.env.SHOW) console.log('papillary', p.k, k, 'roots', roots, 'ends', ends, 'thicker by', lo_.toFixed(2), 'mm; volume', was.toFixed(0), 'unthickened', volumeOf(p, P).toFixed(0));
    P.forEach((v, i) => me[k][i].addScaledVector(N_[i], sign * lo_ * swell[i]));
  }
}

// Nothing of them may come out of the heart: straight away from the ventricles' axis there must still be wall, over the whole beat.
{
  const solid = parts.filter((p) => CHAMBERS.includes(p.base) && !p.cut);
  for (const [share, turn] of [[0.35, 0.35], [0.7, 0.7], [1, 1], [1, 0.6]]) {
    const at_ = (p, i) => { const v = at(p.pos, i), d = own[p.k] ? own[p.k].contract[i] : sample(contract, v); return v.clone().addScaledVector(d, share).addScaledVector(sample(twist, v), turn); };
    const { tree } = treeOf(solid.map((p) => ({ base: p.base, n: p.n, idx: p.idx, pos: new Float32Array(Array.from({ length: p.n }, (_, i) => at_(p, i).toArray()).flat()) })));
    const top = BASE.clone().addScaledVector(sample(contract, BASE), share), axis = TIP.clone().sub(top).normalize();
    for (const p of papillary) {
      const P = Array.from({ length: p.n }, (_, i) => at_(p, i)), test = [...P];
      for (let i = 0; i < p.idx.length; i += 3) test.push(P[p.idx[i]].clone().add(P[p.idx[i + 1]]).add(P[p.idx[i + 2]]).divideScalar(3)); // (the middles of its faces too)
      let n = 0, far = 0;
      for (const v of test) { const r = v.clone().sub(top), o = r.addScaledVector(axis, -r.dot(axis)).normalize(); if (!tree.raycastFirst(new Ray(v.clone().addScaledVector(o, 0.02), o), DoubleSide)) { n++; far = Math.max(far, tree.closestPointToPoint(v, hit).distance); } }
      if (n && far > 0.05) console.warn(`papillary muscle ${p.k} comes out of the heart: ${n} places, ${far.toFixed(2)} mm, at ${share} of the squeeze`);
    }
  }
}

// The outlet valves: three pockets each. Open, each pocket's inner leaf is pressed against its outer one, on the wall.
for (const [base, by] of [['aortic valve', 'aortic'], ['pulmonary valve', 'pulmonary']]) for (const p of named(base)) {
  const me = { open: vecs(p.n), by };
  own[p.k] = me;
  const { list, mids, mid, up, e1, e2, pol } = outlets[base];
  // Each pocket's own way out is from the middle through its own middle; the points of its inner leaf go straight that
  // way, side by side, until they lie on its outer leaf, which is the artery's wall and stays: so the free edge, two sides of
  // a triangle when shut, comes to lie round the wall.
  list.forEach((l, k) => {
    const c = pol(mids[k]).a, out = e1.clone().multiplyScalar(Math.cos(c)).addScaledVector(e2, Math.sin(c)), mine = new Set(l);
    const { tree } = treeOf([{ base, n: p.n, pos: p.pos, idx: p.idx.filter((_, i) => mine.has(p.idx[i - (i % 3)])) }]);
    // The outer leaf as an even sheet: how far out it lies, on a net of points 1 mm apart, across and up; filled in
    // and evened out where the pocket ends, so that neighbours in the inner leaf always go the same way (a leaf whose points were
    // moved one by one tore).
    const side = up.clone().cross(out), co = l.map((i) => { const d = at(p.pos, i).sub(mid); return [d.dot(side), d.dot(up), d.dot(out)]; });
    const x0 = Math.floor(Math.min(...co.map((c) => c[0]))) - 2, y0 = Math.floor(Math.min(...co.map((c) => c[1]))) - 2, nx = Math.ceil(Math.max(...co.map((c) => c[0]))) + 3 - x0, ny = Math.ceil(Math.max(...co.map((c) => c[1]))) + 3 - y0;
    // (Above the outer leaf's rim a line from outside meets only the inner leaf: two faces, where both leaves have four.)
    const half = (Math.max(...co.map((c) => c[1])) + Math.min(...co.map((c) => c[1]))) / 2;
    let net = Array.from({ length: nx * ny }, (_, q) => {
      const h = [];
      for (const x of tree.raycast(new Ray(mid.clone().addScaledVector(side, x0 + (q % nx)).addScaledVector(up, y0 + Math.floor(q / nx)).addScaledVector(out, 60), out.clone().negate()), DoubleSide).map((x) => x.distance).sort((m, n) => m - n)) if (!h.length || x - h.at(-1) > 1e-3) h.push(x);
      return h.length > 3 || (h.length && y0 + Math.floor(q / nx) < half) ? 60 - h[0] : NaN;
    });
    const near = (q) => { const x = q % nx, y = Math.floor(q / nx), r = []; if (x) r.push(net[q - 1]); if (x < nx - 1) r.push(net[q + 1]); if (y) r.push(net[q - nx]); if (y < ny - 1) r.push(net[q + nx]); return r.filter((v) => !Number.isNaN(v)); };
    while (net.some(Number.isNaN)) net = net.map((v, q) => { if (!Number.isNaN(v)) return v; const n = near(q); return n.length ? n.reduce((t, z) => t + z, 0) / n.length : v; });
    for (let r = 0; r < 4; r++) net = net.map((v, q) => { const n = near(q); return (v + n.reduce((t, z) => t + z, 0) / n.length) / 2; });
    l.forEach((i, j) => {
      const [x, y, z] = co[j], gx = x - x0, gy = y - y0, q = Math.floor(gy) * nx + Math.floor(gx), fx = gx % 1, fy = gy % 1;
      const wallAt = mix(mix(net[q], net[q + 1], fx), mix(net[q + nx], net[q + nx + 1], fx), fy), room = wallAt - z;
      // what lies within a millimetre of the outer leaf stays; the rest closes up on it, in order, so that nothing folds
      if (room > 1) me.open[i].addScaledVector(out, (room - 1) * 0.92);
    });
  });
  if (process.env.SHOW) console.log(base, 'meets within', outlets[base].best.toFixed(1), 'mm; opens by up to', Math.max(...me.open.map((d) => d.length())).toFixed(1), 'mm');
}
// The aorta and the pulmonary trunk swell a little as the blood comes, not at their roots.
for (const [base, by, mm] of [['aorta', 'aorta', 0.9], ['pulmonary trunk', 'trunk', 0.9]]) for (const p of named(base)) {
  const me = { open: vecs(p.n), by }, P = me.open.map((_, i) => at(p.pos, i)), N_ = normalsOf(p, P), valve = meanOf(named(base === 'aorta' ? 'aortic valve' : 'pulmonary valve'));
  own[p.k] = me;
  // (nor where they lie against something: it would be through it)
  const { tree } = treeOf(parts.filter((q) => q !== p && !q.cut && !/^(aortic|pulmonary) valve$/.test(q.base))), near = {};
  P.forEach((v, i) => me.open[i].copy(N_[i]).multiplyScalar(mm * smooth(12, 30, v.distanceTo(valve)) * smooth(0.3, 3, tree.closestPointToPoint(v, near).distance)));
}

// ---------------------------------------------------------------- writing it into the file
const UNIT = 0.02; // mm
const b64 = (bytes) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
const packed = (n, get) => { const q = new Int16Array(n * 4); for (let i = 0; i < n; i++) { const d = get(i); q[i * 4] = Math.round(d[0] / UNIT); q[i * 4 + 1] = Math.round(d[1] / UNIT); q[i * 4 + 2] = Math.round(d[2] / UNIT); } return b64(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(q.buffer), n, 8)); };
// Only the points round which something lies (and, for the slopes, their neighbours).
const used = new Uint8Array(N);
for (const p of parts) for (let i = 0; i < p.n; i++) { const c = [0, 1, 2].map((k) => Math.floor((p.pos[i * 3 + k] - lo[k]) / STEP)); for (let z = -1; z < 3; z++) for (let y = -1; y < 3; y++) for (let x = -1; x < 3; x++) { const g = [c[0] + x, c[1] + y, c[2] + z]; if (g.every((t, k) => t >= 0 && t < dim[k])) used[node(...g)] = 1; } }
const lattice = (U) => packed(N, (q) => (used[q] ? [U[q * 3], U[q * 3 + 1], U[q * 3 + 2]] : [0, 0, 0]));
export function write() {
  const head = { bbox: records[0].bbox, motion: { unit: UNIT, lo, step: STEP, dim, fields: { contract: lattice(contract), twist: lattice(twist), fill: lattice(fill) } } };
  for (const p of parts) {
    delete p.rec.own; delete p.rec.by;
    const me = own[p.k];
    if (!me) continue;
    p.rec.own = {};
    for (const k of ['contract', 'fill', 'open']) if (me[k]) p.rec.own[k] = packed(p.n, (i) => me[k][i].toArray());
    if (me.by) p.rec.by = me.by;
  }
  const json = '[' + [head, ...parts.map((p) => p.rec)].map((r) => JSON.stringify(r)).join(',\n') + ']\n';
  writeFileSync(FILE, json);
  const mine = JSON.stringify(head.motion).length + parts.reduce((s, p) => s + (p.rec.own ? JSON.stringify(p.rec.own).length : 0), 0);
  console.log(`inside-heart.json: ${(json.length / 1024).toFixed(0)} KB, of which the motion ${(mine / 1024).toFixed(0)} KB (lattice ${dim.join(' x ')}, ${used.reduce((s, x) => s + x, 0)} of ${N} points)`);
}

export { outlets, own, parts, records, FILE, SIZES, STEP, lo, dim, N, node, placeOf, kind, contract, twist, fill, sample, radii, polar, squeeze, wall, treeOf, named, meanOf, at, V, mix, smooth, clamp01, BASE, TIP, AX, AU, AW, PLANE, ACROSS, DEEP, LONG, CHAMBERS, R, NS, NA };
if (process.argv[1] && process.argv[1].endsWith('build-beat.mjs')) write();
if (process.env.STAGE === 'lattice') {
  console.log('axis', AX.toArray().map((x) => x.toFixed(3)).join(' '), 'plane', PLANE.toArray().map((x) => x.toFixed(3)).join(' '), 'long', LONG.toFixed(1), 'deep', DEEP.toFixed(1), 'lattice', dim.join('x'), N, 'kinds', [0, 1, 2, 3].map((k) => kind.filter((x) => x === k).length).join(' '));
  for (const [k, n] of [[0, 'lining'], [1, 'outside'], [2, 'right lining'], [3, 'right outside']]) { console.log(n); for (let i = 0; i < NS; i += 2) console.log(String(S0 + i * DS).padStart(4), [...R[k].slice(i * NA, i * NA + NA)].filter((_, j) => j % 3 === 0).map((x) => x.toFixed(0).padStart(3)).join(' ')); }
}
