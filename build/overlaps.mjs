// Finds where the body's meshes pass through one another, in the layers as the page has them
// (public/skeleton.json, muscles.json, nerves.json, organs.json): `npm run overlaps`.
//
// For every two meshes whose boxes meet, the vertices of each that lie inside the other, and how
// deep: how far it is to the other's surface. Whether a point is inside is told by the winding
// number (how much of the view round the point the surface takes up), which works for the meshes
// that are open tubes too.
//
//   LAYERS=organs,skeleton npm run overlaps    only those (default all four)
//   MIN=1 (mm, the default) what counts: a mesh simplified by half a millimetre touches its neighbour
//   OUT=file.json                              writes every pair found, for other tools
import { readFileSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BufferGeometry, BufferAttribute, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { MeshoptDecoder } from 'meshoptimizer';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
export async function readLayer(name, dir = PUBLIC) {
  await MeshoptDecoder.ready;
  return decodeLayer(JSON.parse(readFileSync(path.join(dir, name + '.json'), 'utf8')), name);
}
export function decodeLayer([head, ...parts], name) {
  const b = head.bbox;
  return parts.map((p, i) => {
    const q = new Uint16Array(p.vn * 4), idx = p.iw === 4 ? new Uint32Array(p.in) : new Uint16Array(p.in);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(q.buffer), p.vn, 8, Buffer.from(p.v, 'base64'));
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), p.in, p.iw, Buffer.from(p.i, 'base64'));
    const pos = new Float32Array(p.vn * 3), box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let v = 0; v < p.vn; v++) for (let k = 0; k < 3; k++) { const x = b[k] + (q[v * 4 + k] * (b[k + 3] - b[k])) / 65535; pos[v * 3 + k] = x; box[k] = Math.min(box[k], x); box[k + 3] = Math.max(box[k + 3], x); }
    return { layer: name, i, name: p.name, base: p.base, side: p.side, kind: p.kind, group: p.group, pos, idx: new Uint32Array(idx), box };
  });
}
// The winding number of a mesh round a point: 1 inside, 0 outside, between the two near an open end.
export function winding(m, x, y, z) {
  const P = m.pos, I = m.idx;
  let sum = 0;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ax = P[a] - x, ay = P[a + 1] - y, az = P[a + 2] - z, bx = P[b] - x, by = P[b + 1] - y, bz = P[b + 2] - z, cx = P[c] - x, cy = P[c + 1] - y, cz = P[c + 2] - z;
    const la = Math.sqrt(ax * ax + ay * ay + az * az), lb = Math.sqrt(bx * bx + by * by + bz * bz), lc = Math.sqrt(cx * cx + cy * cy + cz * cz);
    sum += Math.atan2(ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx), la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb);
  }
  return sum / (2 * Math.PI);
}
export function tree(m) {
  if (!m.tree) { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(m.pos, 3)); g.setIndex(new BufferAttribute(m.idx.slice(), 1)); m.tree = new MeshBVH(g); }
  return m.tree;
}
// Which way a mesh's faces look: 1 outward, -1 inward, 0 when it is too torn to say (then every point
// is counted round the whole surface).
export function facing(m) {
  if (m.facing === undefined) {
    const at = new Map(), id = new Uint32Array(m.pos.length / 3), E = new Map(), P = m.pos, I = m.idx;
    for (let v = 0; v < id.length; v++) { const k = P[v * 3] + ',' + P[v * 3 + 1] + ',' + P[v * 3 + 2]; if (!at.has(k)) at.set(k, v); id[v] = at.get(k); }
    let vol = 0;
    const [ox, oy, oz] = [P[0], P[1], P[2]];
    for (let t = 0; t < I.length; t += 3) {
      for (let k = 0; k < 3; k++) { const a = id[I[t + k]], b = id[I[t + ((k + 1) % 3)]], e = a < b ? a * 1e6 + b : b * 1e6 + a; E.set(e, (E.get(e) || 0) + (a < b ? 1 : 1000)); }
      const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], ax = P[a] - ox, ay = P[a + 1] - oy, az = P[a + 2] - oz, bx = P[b] - ox, by = P[b + 1] - oy, bz = P[b + 2] - oz, cx = P[c] - ox, cy = P[c + 1] - oy, cz = P[c + 2] - oz;
      vol += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
    }
    let good = 0;
    for (const n of E.values()) if (n === 1001) good++;
    m.facing = good / E.size > 0.93 ? Math.sign(vol) : 0;
  }
  return m.facing;
}
// The same number, quickly: the faces are gathered in lumps of lumps, and a lump far enough off counts
// as one small patch with its faces' summed area (Barill and others, 2018, the simplest form).
function lumps(m) {
  if (m.lump) return m.lump;
  const P = m.pos, I = m.idx, n = I.length / 3, mid = new Float64Array(n * 3), area = new Float64Array(n * 3);
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3], u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), w = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
    for (let k = 0; k < 3; k++) { mid[t * 3 + k] = (P[a + k] + P[b + k] + P[c + k]) / 3; area[t * 3 + k] = (u[(k + 1) % 3] * w[(k + 2) % 3] - u[(k + 2) % 3] * w[(k + 1) % 3]) / 2; }
  }
  const make = (list) => {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], c = [0, 0, 0], s = [0, 0, 0];
    let W = 0;
    for (const t of list) { const w = Math.hypot(area[t * 3], area[t * 3 + 1], area[t * 3 + 2]) + 1e-12; W += w; for (let k = 0; k < 3; k++) { const x = mid[t * 3 + k]; lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); c[k] += w * x; s[k] += area[t * 3 + k]; } }
    for (let k = 0; k < 3; k++) c[k] /= W;
    let r = 0;
    for (const t of list) for (let k = 0; k < 3; k++) { const v = I[t * 3 + k] * 3; r = Math.max(r, (P[v] - c[0]) ** 2 + (P[v + 1] - c[1]) ** 2 + (P[v + 2] - c[2]) ** 2); }
    const node = { x: c[0], y: c[1], z: c[2], sx: s[0], sy: s[1], sz: s[2], far: r * 9, list: null, a: null, b: null }; // (three times its size away)
    if (list.length <= 10) { node.list = list; return node; }
    const k = [0, 1, 2].reduce((p, q) => (hi[q] - lo[q] > hi[p] - lo[p] ? q : p));
    list.sort((p, q) => mid[p * 3 + k] - mid[q * 3 + k]);
    node.a = make(list.slice(0, list.length >> 1)); node.b = make(list.slice(list.length >> 1));
    return node;
  };
  return (m.lump = make(Array.from({ length: n }, (_, t) => t)));
}
export function windingFast(m, x, y, z) {
  const P = m.pos, I = m.idx, stack = [lumps(m)];
  let sum = 0;
  while (stack.length) {
    const n = stack.pop(), dx = n.x - x, dy = n.y - y, dz = n.z - z, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > n.far) { sum += (dx * n.sx + dy * n.sy + dz * n.sz) / (d2 * Math.sqrt(d2)) / 2; continue; } // (halved: the faces below give half their angle)
    if (!n.list) { stack.push(n.a, n.b); continue; }
    for (const t of n.list) {
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      const ax = P[a] - x, ay = P[a + 1] - y, az = P[a + 2] - z, bx = P[b] - x, by = P[b + 1] - y, bz = P[b + 2] - z, cx = P[c] - x, cy = P[c + 1] - y, cz = P[c + 2] - z;
      const la = Math.sqrt(ax * ax + ay * ay + az * az), lb = Math.sqrt(bx * bx + by * by + bz * bz), lc = Math.sqrt(cx * cx + cy * cy + cz * cz);
      sum += Math.atan2(ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx), la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb);
    }
  }
  return sum / (2 * Math.PI);
}
// The vertices of a inside b: [vertex, depth, x, y, z of the nearest place on b's surface], deeper than `min`.
const spot = new Vector3();
export function sunk(a, b, min = 0) {
  const out = [], hit = {}, B = b.box;
  for (let v = 0; v < a.pos.length; v += 3) {
    const x = a.pos[v], y = a.pos[v + 1], z = a.pos[v + 2];
    if (x < B[0] || y < B[1] || z < B[2] || x > B[3] || y > B[4] || z > B[5]) continue;
    const h = tree(b).closestPointToPoint(spot.set(x, y, z), hit);
    if (h.distance <= min) continue;
    if (facing(b)) { // in front of the nearest face, clearly: outside, without counting further
      const I = b.tree.geometry.index.array, P = b.pos, [i, j, k] = [I[h.faceIndex * 3] * 3, I[h.faceIndex * 3 + 1] * 3, I[h.faceIndex * 3 + 2] * 3];
      const ux = P[j] - P[i], uy = P[j + 1] - P[i + 1], uz = P[j + 2] - P[i + 2], wx = P[k] - P[i], wy = P[k + 1] - P[i + 1], wz = P[k + 2] - P[i + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      const front = (((x - h.point.x) * nx + (y - h.point.y) * ny + (z - h.point.z) * nz) / (l * h.distance)) * b.facing;
      if (front > 0.7) continue;
    }
    const near = [h.point.x, h.point.y, h.point.z, h.distance];
    if (Math.abs(windingFast(b, x, y, z)) < 0.5) continue;
    out.push([v / 3, near[3], near[0], near[1], near[2]]);
  }
  return out;
}

const names = (process.env.LAYERS || 'skeleton,muscles,nerves,organs').split(',');
const MIN = Number(process.env.MIN || 1);
if (!isMainThread && workerData && workerData.overlaps) {
  const all = (await Promise.all(names.map((n) => readLayer(n)))).flat().filter((m) => m.kind !== 'skin');
  const found = [];
  for (let n = workerData.k; n < workerData.pairs.length; n += workerData.of) {
    const [i, j] = workerData.pairs[n], a = all[i], b = all[j];
    const s = sunk(a, b, MIN), t = sunk(b, a, MIN);
    if (!s.length && !t.length) continue;
    found.push({ a: i, b: j, deep: Math.max(0, ...s.map((x) => x[1]), ...t.map((x) => x[1])), n: s.length + t.length, share: Math.max(s.length / (a.pos.length / 3), t.length / (b.pos.length / 3)) });
  }
  parentPort.postMessage(found);
} else if (isMainThread && process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const t0 = Date.now();
  const all = (await Promise.all(names.map((n) => readLayer(n)))).flat().filter((m) => m.kind !== 'skin');
  const pairs = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i].box, b = all[j].box; if (a[0] < b[3] && b[0] < a[3] && a[1] < b[4] && b[1] < a[4] && a[2] < b[5] && b[2] < a[5]) pairs.push([i, j]); }
  const of = Math.max(1, availableParallelism());
  const found = (await Promise.all(Array.from({ length: of }, (_, k) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { overlaps: true, pairs, k, of } }); w.on('message', ok); w.on('error', no); })))).flat().sort((x, y) => y.deep - x.deep);
  const label = (m) => `${m.name} (${m.layer})`;
  const by = {};
  for (const f of found) { const k = [all[f.a].layer, all[f.b].layer].sort().join(' + '); (by[k] ||= []).push(f); }
  console.log(`${all.length} meshes, ${pairs.length} pairs whose boxes meet, ${found.length} pass through each other by more than ${MIN} mm (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  for (const [k, l] of Object.entries(by)) console.log(`  ${k}: ${l.length} pairs; deeper than 3 mm ${l.filter((f) => f.deep > 3).length}, than 5 mm ${l.filter((f) => f.deep > 5).length}; deepest ${l[0].deep.toFixed(1)} mm`);
  if (process.env.LIST) for (const f of found.slice(0, Number(process.env.LIST))) console.log(`${f.deep.toFixed(1)} mm  ${label(all[f.a])} / ${label(all[f.b])}  ${f.n} points, ${(f.share * 100).toFixed(0)}%`);
  if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(found.map((f) => ({ ...f, a: label(all[f.a]), b: label(all[f.b]) }))));
}
