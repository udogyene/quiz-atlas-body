// Measures the opened heart (public/inside-heart.json) for what a look at pictures misses: `npm run heart-check`.
//
//   overlaps   every pair of parts, at several moments of the beat: how deep any corner of one lies inside the other.
//              Whether a point is inside is told by the winding number, as in overlaps.mjs, so open tubes count too.
//   seams      every open end of a great vessel: its corners, and how far it is from the surface it should meet
//
// It fails if a great vessel lies more than MOST mm inside another or in an atrium, or has a hole; in the closed heart of the
// body (public/organs.json) too, at rest, if that file has been through closed-heart.mjs. Where the drawing itself puts one thing in another (a valve in its artery, an artery's root in the
// ventricle's wall, a vein's foot in the rim it stands on) the depth is shown and not counted.
//
//   PH=0,0.2 npm run heart-check    only those moments (shares of a beat); each runs on a thread of its own
//   ALL=1                           lists the other pairs too, by a sample of their corners: coronary vessels, valves, papillary muscles
import { existsSync, readFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BufferGeometry, BufferAttribute, Matrix4, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { MeshoptDecoder } from 'meshoptimizer';
import { heartbeat } from '../src/body/heartbeat.js';
import { decodeLayer, tree } from './overlaps.mjs';
import { ends, middle, pieces, tidy } from './heart-vessels.mjs';

const FILE = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'inside-heart.json'), MOST = 1;
const VESSEL = /^(aorta|pulmonary trunk|superior vena cava|inferior vena cava|pulmonary veins)$/, ATRIUM = /atrium$/;
// (one body: a chamber's front and back)
const EXPECTED = [/^left atrium \/ pulmonary veins$/, /^right atrium \/ (superior|inferior) vena cava$/];

await MeshoptDecoder.ready;
function read() {
  const [head, ...records] = JSON.parse(readFileSync(FILE, 'utf8')), b = head.bbox, M = head.motion, bytes = (t) => Buffer.from(t, 'base64');
  const shifts = (t, n) => { const q = new Int16Array(n * 4), o = new Float32Array(n * 3); MeshoptDecoder.decodeVertexBuffer(new Uint8Array(q.buffer), n, 8, bytes(t)); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] = q[i * 4 + k] * M.unit; return o; };
  const field = Object.fromEntries(Object.entries(M.fields).map(([k, t]) => [k, shifts(t, M.dim[0] * M.dim[1] * M.dim[2])]));
  const at = (U, p, i) => {
    const g = [0, 1, 2].map((k) => (p[i * 3 + k] - M.lo[k]) / M.step), c = g.map(Math.floor), f = g.map((x, k) => x - c[k]), o = [0, 0, 0];
    for (let q = 0; q < 8; q++) { const w = (q & 1 ? f[0] : 1 - f[0]) * (q & 2 ? f[1] : 1 - f[1]) * (q & 4 ? f[2] : 1 - f[2]), n = (((c[2] + (q >> 2)) * M.dim[1] + c[1] + ((q >> 1) & 1)) * M.dim[0] + c[0] + (q & 1)) * 3; for (let k = 0; k < 3; k++) o[k] += w * U[n + k]; }
    return o;
  };
  return records.filter((p) => p.kind !== 'cut').map((p) => {
    const q = new Uint16Array(p.vn * 4), idx = p.iw === 4 ? new Uint32Array(p.in) : new Uint16Array(p.in), pos = new Float32Array(p.vn * 3), go = {};
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(q.buffer), p.vn, 8, bytes(p.v)); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), p.in, p.iw, bytes(p.i));
    for (let i = 0; i < p.vn; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = b[k] + (q[i * 4 + k] * (b[k + 3] - b[k])) / 65535;
    for (const f of Object.keys(field)) { if (p.own && p.own[f]) go[f] = shifts(p.own[f], p.vn); else { go[f] = new Float32Array(p.vn * 3); for (let i = 0; i < p.vn; i++) go[f].set(at(field[f], pos, i), i * 3); } }
    if (p.own && p.own.open) go[p.by] = shifts(p.own.open, p.vn);
    return { base: p.base + (p.from ? ' (front flap)' : ''), pos, idx, go };
  });
}
const winding = (P, I, x, y, z) => {
  let t = 0;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ax = P[a] - x, ay = P[a + 1] - y, az = P[a + 2] - z, bx = P[b] - x, by = P[b + 1] - y, bz = P[b + 2] - z, cx = P[c] - x, cy = P[c + 1] - y, cz = P[c + 2] - z;
    const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz), lc = Math.hypot(cx, cy, cz);
    t += Math.atan2(ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx), la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb);
  }
  return Math.abs(t / (2 * Math.PI));
};
function overlaps(parts, phase, all) {
  const s = heartbeat.shares(phase, 70), bodies = new Map(), hit = {}, v = new Vector3(), out = [];
  for (const p of parts) { if (!bodies.has(p.base)) bodies.set(p.base, { pos: [], idx: [] }); const m = bodies.get(p.base), o = m.pos.length / 3; for (let i = 0; i < p.pos.length; i++) { let x = p.pos[i]; for (const f in p.go) x += (s[f] || 0) * p.go[f][i]; m.pos.push(x); } for (const i of p.idx) m.idx.push(i + o); }
  for (const m of bodies.values()) { m.g = new BufferGeometry(); m.g.setAttribute('position', new BufferAttribute(new Float32Array(m.pos), 3)); m.g.setIndex(new BufferAttribute(new Uint32Array(m.idx), 1)); m.g.computeBoundingBox(); m.g.boundsTree = m.tree = new MeshBVH(m.g, { indirect: true }); }
  const list = [...bodies];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const [[a, A], [b, B]] = [list[i], list[j]];
    if (!all && !VESSEL.test(a) && !VESSEL.test(b)) continue;
    if (!A.g.boundingBox.intersectsBox(B.g.boundingBox) || !A.tree.intersectsGeometry(B.g, new Matrix4())) continue;
    let deep = 0, where = null;
    const step = VESSEL.test(a) || VESSEL.test(b) ? 3 : 3 * Math.ceil((A.pos.length * B.idx.length + B.pos.length * A.idx.length) / 5e6);
    for (const [X, Y] of [[A, B], [B, A]]) for (let q = 0; q < X.pos.length; q += step) {
      v.set(X.pos[q], X.pos[q + 1], X.pos[q + 2]);
      if (!Y.g.boundingBox.containsPoint(v)) continue;
      const d = Y.tree.closestPointToPoint(v, hit).distance;
      if (d > deep && winding(Y.pos, Y.idx, v.x, v.y, v.z) > 0.5) { deep = d; where = v.toArray().map(Math.round); }
    }
    if (deep > 0.3) out.push({ pair: `${a} / ${b}`, deep, where, phase });
  }
  return out;
}

if (!isMainThread) {
  const parts = read();
  for (const phase of workerData.phases) parentPort.postMessage(overlaps(parts, phase, workerData.all));
} else {
  const phases = (process.env.PH || '0,0.12,0.2,0.4,0.57,0.75').split(',').map(Number), n = Math.min(phases.length, Math.max(1, availableParallelism() - 1)), found = [];
  await Promise.all(Array.from({ length: n }, (_, w) => new Promise((done, fail) => {
    const t = new Worker(fileURLToPath(import.meta.url), { argv: process.argv.slice(2), workerData: { phases: phases.filter((_, k) => k % n === w), all: !!process.env.ALL } });
    t.on('message', (l) => found.push(...l)); t.on('error', fail); t.on('exit', done);
  })));
  const by = new Map();
  for (const f of found) if (!by.has(f.pair) || by.get(f.pair).deep < f.deep) by.set(f.pair, f);
  let bad = 0;
  console.log(`Overlaps, the deepest at ${phases.join(', ')} of a beat:`);
  for (const f of [...by.values()].sort((a, b) => b.deep - a.deep)) {
    const [a, b] = f.pair.split(' / '), counts = VESSEL.test(a) + VESSEL.test(b) + ATRIUM.test(a) + ATRIUM.test(b) > 1 && !EXPECTED.some((e) => e.test(f.pair)), wrong = counts && f.deep > MOST;
    bad += wrong;
    console.log(`  ${f.deep.toFixed(1).padStart(5)} mm  ${f.pair}, at ${f.where} (${f.phase} of the beat)${wrong ? '   <-- too deep' : counts ? '' : '   (not counted)'}`);
  }
  console.log('Open ends:');
  for (const p of read().filter((x) => VESSEL.test(x.base))) for (const m of pieces(tidy({ pos: [...p.pos], idx: [...p.idx] }))) {
    const l = ends(m), few = l.filter((e) => e.length < 8);
    bad += few.length;
    console.log(`  ${p.base}: ${l.map((e) => `${e.length} corners at ${middle(m, e).toArray().map(Math.round)}`).join('; ')}${few.length ? '   <-- a hole' : ''}`);
  }
  const closed = path.join(path.dirname(FILE), 'organs.json');
  if (existsSync(closed)) {
    const records = JSON.parse(readFileSync(closed, 'utf8')), TUBE = /^((ascending|thoracic|abdominal) aorta|aortic arch|pulmonary arteries|superior vena cava|inferior vena cava|pulmonary veins)$/;
    if (records[0].vessels) {
      const list = decodeLayer(records, 'organs').filter((p) => TUBE.test(p.base) || /atrium$|ventricle$/.test(p.base)), hit = {}, seen = [];
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const [A, B] = [list[i], list[j]], v = new Vector3();
        if (!TUBE.test(A.base) && !TUBE.test(B.base)) continue;
        if ([0, 1, 2].some((k) => A.box[k] > B.box[k + 3] || B.box[k] > A.box[k + 3])) continue;
        let deep = 0;
        for (const [X, Y] of [[A, B], [B, A]]) for (let q = 0; q < X.pos.length; q += 3) { v.fromArray(X.pos, q); if ([v.x, v.y, v.z].some((x, k) => x < Y.box[k] || x > Y.box[k + 3])) continue; const d = tree(Y).closestPointToPoint(v, hit).distance; if (d > deep && winding(Y.pos, Y.idx, v.x, v.y, v.z) > 0.5) deep = d; }
        if (deep > 0.3) seen.push([deep, `${A.base} / ${B.base}`]);
      }
      console.log('The closed heart:');
      // (An artery's root stands in its ventricle, a vein's foot in its atrium.)
      for (const [deep, pair] of seen.sort((a, b) => b[0] - a[0])) { const fine = /ventricle/.test(pair) || /^left atrium \/ pulmonary veins$|^right atrium \/ .*vena cava$/.test(pair), wrong = !fine && deep > MOST; bad += wrong; console.log(`  ${deep.toFixed(1).padStart(5)} mm  ${pair}${wrong ? '   <-- too deep' : fine ? '   (not counted)' : ''}`); }
      for (const p of list.filter((x) => TUBE.test(x.base))) for (const m of pieces(tidy({ pos: [...p.pos], idx: [...p.idx] }))) { const few = ends(m).filter((e) => e.length < 8).length; bad += few; if (few) console.log(`  ${p.base}   <-- a hole`); }
      const at = (b) => { const p = list.find((x) => x.base === b), l = new Set(); for (let i = 0; i < p.pos.length; i += 3) l.add(p.pos.slice(i, i + 3).join()); return l; }, chain = ['ascending aorta', 'aortic arch', 'thoracic aorta', 'abdominal aorta'].map(at), common = chain.slice(1).map((s, i) => [...s].filter((k) => chain[i].has(k)).length);
      if (common.some((n) => n < 8)) { bad++; console.log('  the parts of the aorta do not meet   <-- a gap'); } else console.log(`  the aorta's four parts share ${common.join(', ')} corners where they meet`);
    }
  }
  console.log(bad ? `${bad} wrong` : 'all right');
  process.exitCode = bad ? 1 : 0;
}
