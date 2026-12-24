// Builds public/inside-<organ>.json: the inside of an organ, opened from its panel in the Organs
// layer (src/body/inside.js). One file an organ, loaded when it is first opened. The format is
// mesh-pack.mjs's, in the skeleton's frame, so an opened organ lies where it lies in the body.
//
//   npm run inside            every organ
//   ONLY=heart npm run inside just that one
//   ERROR=0.3 (mm, the default) sets the simplification error; SHOW=1 prints a per-part table.
//
// Each mesh: `base`, the part's name in src/body/inside-parts.js; `kind` "inside", or "cut" for a cut
// face; `front` 1 for what is taken away when the organ is opened, else 0.
//
// The heart. BodyParts3D has its wall as one closed solid, the muscle with its true thickness, and
// the valves (but the aortic one), papillary muscles, coronary arteries and cardiac veins that
// belong in it. Z-Anatomy's heart is the same one (its parts match to a millimetre) divided into
// chambers: it says here which chamber a piece of the wall belongs to, and gives the aortic valve
// and the great vessels, which are the Organs layer's own. The wall is cut by one plane and the cut
// filled in, so that it shows how thick the muscle is; the septum is the muscle that has the left
// ventricle on one side and the right one on the other. So the shapes are all measured anatomy;
// where one chamber's wall ends and the next begins, and the plane of the cut, are chosen here.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import earcut from 'earcut';
import { BufferGeometry, BufferAttribute, Matrix3, Triangle, Vector3, Ray, DoubleSide } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { MeshoptSimplifier } from 'meshoptimizer';
import { root, OUT, partNames, loadPart, simplifyMesh, pack, report } from './mesh-pack.mjs';
import { ZA, readGlb, toBp, weld } from './z-anatomy.mjs';

const ERROR = Number(process.env.ERROR || 0.3);
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
mkdirSync(OUT, { recursive: true });
const ids = new Map([...partNames()].map(([id, n]) => [n, id]));
const bp = (name) => { if (!ids.has(name)) throw new Error('no BodyParts3D mesh ' + name); const p = loadPart(ids.get(name), 0); return { pos: p.pos, idx: p.idx }; };
const glb = {};
const za = async (file, name) => {
  if (!glb[file]) glb[file] = new Map((await readGlb(path.join(ZA, file + '.glb'))).map((m) => [m.name, m]));
  const m = glb[file].get(name);
  if (!m) throw new Error('no Z-Anatomy mesh ' + name);
  return weld(toBp(m.pos), m.idx);
};

// ---------------------------------------------------------------- geometry
const V = (p, i) => new Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
function merge(list) {
  const pos = new Float32Array(list.reduce((n, m) => n + m.pos.length, 0)), idx = new Uint32Array(list.reduce((n, m) => n + m.idx.length, 0));
  let vo = 0, io = 0;
  for (const m of list) { pos.set(m.pos, vo * 3); for (let i = 0; i < m.idx.length; i++) idx[io + i] = m.idx[i] + vo; vo += m.pos.length / 3; io += m.idx.length; }
  return { pos, idx };
}
function bvh(m) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.pos, 3));
  g.setIndex(new BufferAttribute(m.idx.slice(), 1));
  return new MeshBVH(g);
}
// The connected pieces of a mesh, the largest first.
function pieces(m) {
  const p = new Int32Array(m.pos.length / 3).map((_, i) => i);
  const root = (x) => { while (p[x] !== x) x = p[x] = p[p[x]]; return x; };
  for (let i = 0; i < m.idx.length; i += 3) { p[root(m.idx[i])] = root(m.idx[i + 1]); p[root(m.idx[i + 1])] = root(m.idx[i + 2]); }
  const by = new Map();
  for (let i = 0; i < m.idx.length; i += 3) { const r = root(m.idx[i]); if (!by.has(r)) by.set(r, []); by.get(r).push(m.idx[i], m.idx[i + 1], m.idx[i + 2]); }
  return [...by.values()].sort((a, b) => b.length - a.length).map((idx) => compact(m.pos, idx));
}
// Cuts a closed mesh by a plane (n·p = d) into the side behind it and the side in front (n points to the front), and
// the cut face: { back, front, cap } with cap facing the front. All three share `pos`.
function cut(m, n, d) {
  const pos = [...m.pos], back = [], front = [], cross = new Map(), next = new Map();
  const h = new Float64Array(pos.length / 3);
  for (let i = 0; i < h.length; i++) { h[i] = pos[i * 3] * n.x + pos[i * 3 + 1] * n.y + pos[i * 3 + 2] * n.z - d; if (Math.abs(h[i]) < 1e-5) h[i] = 1e-5; }
  const mid = (a, b) => {
    const key = a < b ? a + '_' + b : b + '_' + a;
    if (!cross.has(key)) { const t = h[a] / (h[a] - h[b]); cross.set(key, pos.length / 3); for (let k = 0; k < 3; k++) pos.push(pos[a * 3 + k] + t * (pos[b * 3 + k] - pos[a * 3 + k])); }
    return cross.get(key);
  };
  for (let i = 0; i < m.idx.length; i += 3) {
    let t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]];
    const up = t.filter((v) => h[v] > 0).length;
    if (up === 0) back.push(...t);
    else if (up === 3) front.push(...t);
    else {
      const lone = t.findIndex((v) => (h[v] > 0) === (up === 1));
      t = [t[lone], t[(lone + 1) % 3], t[(lone + 2) % 3]];
      const p = mid(t[0], t[1]), q = mid(t[0], t[2]);
      (up === 1 ? front : back).push(t[0], p, q);
      (up === 1 ? back : front).push(p, t[1], t[2], p, t[2], q);
      const [from, to] = up === 1 ? [p, q] : [q, p]; // along the cut, the muscle always on the same side
      if (!next.has(from)) next.set(from, []);
      next.get(from).push(to);
    }
  }
  // the outlines of the cut, in the plane's own axes
  const u = new Vector3(0, 0, 1).cross(n).normalize(), v = n.clone().cross(u);
  const loops = [];
  for (const start of next.keys()) {
    while (next.get(start).length) {
      const loop = [start];
      let at = next.get(start).pop();
      while (at !== start && next.get(at) && next.get(at).length) { loop.push(at); at = next.get(at).pop(); }
      if (at === start && loop.length > 2) loops.push(loop);
    }
  }
  const flat = (i) => { const p = V(pos, i); return [p.dot(u), p.dot(v)]; };
  const area = (l) => l.reduce((s, a, i) => { const [p, q] = [flat(a), flat(l[(i + 1) % l.length])]; return s + (p[0] * q[1] - p[1] * q[0]) / 2; }, 0);
  const inside = ([x, y], l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const p = flat(l[i]), q = flat(l[j]); if ((p[1] > y) !== (q[1] > y) && x < ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]) + p[0]) c = !c; } return c; };
  const S = loops.map((l) => ({ l, a: area(l) })).filter((s) => Math.abs(s.a) > 0.05);
  if (!S.length) return { pos, back, front, cap: [] };
  const sign = Math.sign(S.reduce((a, b) => (Math.abs(b.a) > Math.abs(a.a) ? b : a)).a); // the largest is an outer edge
  const outer = S.filter((s) => Math.sign(s.a) === sign), holes = S.filter((s) => Math.sign(s.a) !== sign);
  for (const o of outer) o.holes = [];
  for (const o of holes) { const home = outer.filter((s) => inside(flat(o.l[0]), s.l)).sort((a, b) => Math.abs(a.a) - Math.abs(b.a))[0]; if (home) home.holes.push(o.l); }
  const cap = [];
  for (const o of outer) {
    const ring = [...o.l, ...o.holes.flat()], at = [];
    let c = o.l.length;
    for (const x of o.holes) { at.push(c); c += x.length; }
    const tri = earcut(ring.flatMap(flat), at);
    for (let i = 0; i < tri.length; i += 3) {
      const t = [ring[tri[i]], ring[tri[i + 1]], ring[tri[i + 2]]];
      const [a, b, e] = t.map((x) => flat(x));
      if ((b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]) < 0) t.reverse();
      cap.push(...t);
    }
  }
  return { pos, back, front, cap };
}
// Splits every edge longer than `max` mm, again and again, so that a flat face has corners inside it.
function refine(pos, idx, max) {
  let tri = idx;
  for (let round = 0; round < 12; round++) {
    const mids = new Map(), out = [];
    const len = (a, b) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
    const mid = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (!mids.has(k)) { mids.set(k, pos.length / 3); for (let c = 0; c < 3; c++) pos.push((pos[a * 3 + c] + pos[b * 3 + c]) / 2); } return mids.get(k); };
    for (let i = 0; i < tri.length; i += 3) {
      const t = [tri[i], tri[i + 1], tri[i + 2]], L = [len(t[0], t[1]), len(t[1], t[2]), len(t[2], t[0])], k = L.indexOf(Math.max(...L));
      if (L[k] <= max) { out.push(...t); continue; }
      const [a, b, c] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]], x = mid(a, b);
      out.push(a, x, c, x, b, c);
    }
    tri = out;
    if (!mids.size) break;
  }
  return tri;
}
// The triangles of `idx` by the label of each: label -> a mesh of its own (unsimplified).
function byLabel(pos, idx, label) {
  const out = new Map();
  for (let i = 0; i < idx.length; i += 3) { const l = label[i / 3]; if (!out.has(l)) out.set(l, []); out.get(l).push(idx[i], idx[i + 1], idx[i + 2]); }
  return out;
}
// Lets every triangle take the label most of its neighbours have, a few times over, so that the
// borders between labels run smoothly.
function smooth(idx, label, rounds) {
  const edges = new Map(), n = idx.length / 3, near = Array.from({ length: n }, () => []);
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) {
    const a = idx[t * 3 + k], b = idx[t * 3 + ((k + 1) % 3)], key = a < b ? a * 4e6 + b : b * 4e6 + a;
    if (edges.has(key)) { const o = edges.get(key); near[t].push(o); near[o].push(t); } else edges.set(key, t);
  }
  for (let r = 0; r < rounds; r++) {
    const now = label.slice();
    for (let t = 0; t < n; t++) {
      const c = new Map([[now[t], 1]]);
      for (const o of near[t]) { c.set(now[o], (c.get(now[o]) || 0) + 1); for (const q of near[o]) if (q !== t) c.set(now[q], (c.get(now[q]) || 0) + 0.7); }
      label[t] = [...c].sort((a, b) => b[1] - a[1])[0][0];
    }
  }
  return label;
}
// Only the vertices in use: spare ones at the same place would read as seams to the simplifier.
function compact(pos, tri) {
  const idx = new Uint32Array(tri);
  const [remap, n] = MeshoptSimplifier.compactMesh(idx);
  const out = new Float32Array(n * 3);
  for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) for (let k = 0; k < 3; k++) out[remap[i] * 3 + k] = pos[i * 3 + k];
  return { pos: out, idx };
}
// Simplified, its open edges left as they are, so that neighbours still meet.
function simple(from, tri, error) {
  const m = compact(from, tri);
  const [idx] = MeshoptSimplifier.simplify(m.idx, m.pos, 3, 0, error, ['ErrorAbsolute', 'LockBorder', 'Prune']);
  const s = compact(m.pos, idx);
  return { ...s, tris: tri.length / 3, out: idx.length / 3, vcount: s.pos.length / 3 };
}

// Moves a mesh by an affine map: rows of [a, b, c, shift].
const mapped = (m, A) => { const pos = new Float32Array(m.pos.length); for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) pos[i + k] = A[k][0] * m.pos[i] + A[k][1] * m.pos[i + 1] + A[k][2] * m.pos[i + 2] + A[k][3]; return { pos, idx: m.idx }; };
// The affine map that lays one closed surface on another like it: from their middles and sizes,
// then, over and over, the best map from points of the first to the nearest points of the second.
function fitOnto(from, onto, rounds = 60) {
  const box = (m) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of m.idx) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], m.pos[i * 3 + k]); hi[k] = Math.max(hi[k], m.pos[i * 3 + k]); } return { lo, hi }; };
  const a = box(from), b = box(onto), size = Math.hypot(...b.hi.map((x, k) => x - b.lo[k])) / Math.hypot(...a.hi.map((x, k) => x - a.lo[k]));
  let A = [0, 1, 2].map((k) => [0, 1, 2].map((c) => (c === k ? size : 0)).concat((b.lo[k] + b.hi[k]) / 2 - (size * (a.lo[k] + a.hi[k])) / 2));
  const target = bvh(onto), back = [...new Set(onto.idx)], used = [...new Set(from.idx)], pts = used.filter((_, i) => i % Math.max(1, Math.floor(used.length / 2500)) === 0);
  let rms = 0;
  for (let r = 0; r < rounds; r++) {
    const pairs = [];
    const moved = mapped(from, A), hit = {};
    for (const i of pts) pairs.push([V(from.pos, i), target.closestPointToPoint(V(moved.pos, i), hit).point.clone()]);
    const mine = bvh(moved); // and from the other surface's points back to this one, so that no corner is left out
    for (let i = 0; i < back.length; i += Math.max(1, Math.floor(back.length / 2500))) {
      const q = V(onto.pos, back[i]), h = mine.closestPointToPoint(q, hit), t = h.faceIndex * 3, I = mine.geometry.index.array;
      const w = [0, 1, 2].map((k) => V(moved.pos, I[t + k])), e = [0, 1, 2].map((k) => V(from.pos, I[t + k]));
      const n = w[1].clone().sub(w[0]).cross(w[2].clone().sub(w[0])), d = n.lengthSq() || 1;
      const u = [0, 1, 2].map((k) => w[(k + 1) % 3].clone().sub(h.point).cross(w[(k + 2) % 3].clone().sub(h.point)).dot(n) / d);
      pairs.push([e[0].multiplyScalar(u[0]).add(e[1].multiplyScalar(u[1])).add(e[2].multiplyScalar(u[2])), q]);
    }
    const N = Array.from({ length: 4 }, () => new Float64Array(7));
    rms = 0;
    for (const [p, q] of pairs) { const x = [p.x, p.y, p.z, 1], y = [q.x, q.y, q.z]; for (let i = 0; i < 4; i++) { for (let k = 0; k < 4; k++) N[i][k] += x[i] * x[k]; for (let k = 0; k < 3; k++) N[i][4 + k] += x[i] * y[k]; } y.forEach((v, k) => { rms += (v - (A[k][0] * p.x + A[k][1] * p.y + A[k][2] * p.z + A[k][3])) ** 2; }); }
    rms = Math.sqrt(rms / pairs.length);
    for (let i = 0; i < 4; i++) { const f = N[i][i]; for (let k = i; k < 7; k++) N[i][k] /= f; for (let o = 0; o < 4; o++) if (o !== i) { const g = N[o][i]; for (let k = i; k < 7; k++) N[o][k] -= g * N[i][k]; } }
    A = [0, 1, 2].map((k) => [0, 1, 2, 3].map((i) => N[i][4 + k]));
  }
  console.log(`  fitted: ${rms.toFixed(2)} mm off on average (rms); scales ${[0, 1, 2].map((c) => Math.hypot(A[0][c], A[1][c], A[2][c]).toFixed(2)).join(' ')}`);
  return A;
}
// The directions a mesh is longest, middling and shortest in.
function axesOf(m) {
  const I = [...new Set(m.idx)], c = new Vector3();
  for (const i of I) c.add(V(m.pos, i));
  c.divideScalar(I.length);
  const C = new Matrix3().set(0, 0, 0, 0, 0, 0, 0, 0, 0).elements;
  for (const i of I) { const d = V(m.pos, i).sub(c).toArray(); for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) C[r * 3 + k] += d[r] * d[k]; }
  const by = (v) => new Vector3(C[0] * v.x + C[1] * v.y + C[2] * v.z, C[3] * v.x + C[4] * v.y + C[5] * v.z, C[6] * v.x + C[7] * v.y + C[8] * v.z);
  const long = new Vector3(0.3, 0.2, 1).normalize(), mid = new Vector3(1, 0.3, 0.1);
  for (let k = 0; k < 300; k++) long.copy(by(long).normalize());
  for (let k = 0; k < 600; k++) { mid.copy(by(mid)); mid.addScaledVector(long, -mid.dot(long)).normalize(); }
  return { middle: c, long, mid, short: long.clone().cross(mid) };
}
// The normals of a surface before it is cut or simplified, to give to the pieces made of it: shaded by
// these, pieces that meet look like one surface, whatever their triangles. A function of a list of
// points on (or near) the surface. The surface's own normals are evened out a little, `rounds` times
// with their neighbours', since a scan's surface is finely stepped.
function normalsOf(m, rounds = 3) {
  const n = m.pos.length / 3;
  let N = new Float32Array(m.pos.length);
  const u = new Vector3(), w = new Vector3();
  for (let i = 0; i < m.idx.length; i += 3) {
    const [a, b, c] = [V(m.pos, m.idx[i]), V(m.pos, m.idx[i + 1]), V(m.pos, m.idx[i + 2])];
    u.subVectors(b, a).cross(w.subVectors(c, a));
    for (let k = 0; k < 3; k++) { const v = m.idx[i + k] * 3; N[v] += u.x; N[v + 1] += u.y; N[v + 2] += u.z; }
  }
  const unit = (A) => { for (let i = 0; i < n; i++) { const l = Math.hypot(A[i * 3], A[i * 3 + 1], A[i * 3 + 2]) || 1; A[i * 3] /= l; A[i * 3 + 1] /= l; A[i * 3 + 2] /= l; } return A; };
  unit(N);
  for (let r = 0; r < rounds; r++) {
    const M = N.slice();
    for (let i = 0; i < m.idx.length; i += 3) for (let k = 0; k < 3; k++) { const v = m.idx[i + k] * 3, o = m.idx[i + ((k + 1) % 3)] * 3; for (let c = 0; c < 3; c++) { M[v + c] += N[o + c]; M[o + c] += N[v + c]; } }
    N = unit(M);
  }
  const tree = bvh(m), I = tree.geometry.index.array, hit = {};
  return (pos) => {
    const out = new Float32Array(pos.length), bary = new Vector3();
    for (let i = 0; i < pos.length; i += 3) {
      const h = tree.closestPointToPoint(new Vector3(pos[i], pos[i + 1], pos[i + 2]), hit), t = [0, 1, 2].map((k) => I[h.faceIndex * 3 + k]);
      Triangle.getBarycoord(h.point, V(m.pos, t[0]), V(m.pos, t[1]), V(m.pos, t[2]), bary);
      const f = [bary.x, bary.y, bary.z].map((x) => (Number.isFinite(x) ? x : 1 / 3));
      for (let c = 0; c < 3; c++) out[i + c] = f[0] * N[t[0] * 3 + c] + f[1] * N[t[1] * 3 + c] + f[2] * N[t[2] * 3 + c];
    }
    return out;
  };
}
// What every organ is gathered with: its list of meshes, and ways to add to it.
function gather(group) {
  const out = [];
  let lift = 0;
  const add = (base, m, more = {}) => { if (m.idx.length) out.push({ id: base, name: base, base, side: '', group, kind: more.kind || 'inside', extra: { front: more.front ? 1 : 0, ...(more.at ? { at: more.at } : {}) }, tris: m.idx.length / 3, out: m.idx.length / 3, vcount: m.pos.length / 3, ...m }); };
  const whole = (base, list, error = ERROR, more) => { const m = merge(list); add(base, simplifyMesh(m.pos, m.idx, m.idx.length / 3, error), more); };
  // Cut by the plane (n, d), the cut face filled in: what is behind it, and the front.
  const halved = (base, m, n, d, error, more = {}) => {
    const c = cut(m, n, d), shade = error !== null && c.back.length && c.front.length ? normalsOf(m) : null;
    const one = (idx, e) => (error === null ? compact(c.pos, idx) : simple(c.pos, idx, e));
    const side = (idx) => { const p = one(idx, error); return shade ? { ...p, nor: shade(p.pos) } : p; };
    if (c.back.length) add(base, side(c.back), more);
    if (c.front.length) add(base, side(c.front), { ...more, front: true });
    if (c.cap.length && !more.bare) {
      const face = one(c.cap, 0.02);
      lift += 0.012; // (where two solids overlap a little, one cut face lies over the other)
      for (let i = 0; i < face.pos.length; i++) face.pos[i] += [n.x, n.y, n.z][i % 3] * lift;
      add(base, face, { ...more, kind: 'cut' });
    }
  };
  return { out, add, whole, halved };
}

// ---------------------------------------------------------------- the heart
async function heart() {
  const { out, add, whole } = gather('heart');

  // the wall: cut, then divided
  const wall0 = merge(pieces(bp('wall of heart')).filter((p) => p.idx.length > 3000));
  const wall = simplifyMesh(wall0.pos, wall0.idx, wall0.idx.length / 3, 0.05); // (the borders of the cut keep every corner they start with)
  const n = new Vector3(...(process.env.CUT || '0.30,-0.94,0.17').split(',').map(Number)).normalize(); // toward the front, a little left and up
  const through = new Vector3(...(process.env.THROUGH || '30,-128,1225').split(',').map(Number));
  const c = cut(wall, n, n.dot(through)), shade = normalsOf(wall0, 5);
  c.cap = refine(c.pos, c.cap, 1.6);
  const P = new Float32Array(c.pos);
  const lv = pieces(await za('cardiovascular', 'Left ventricle'));
  const span = (m) => { let a = Infinity, b = -Infinity; for (const i of m.idx) { a = Math.min(a, m.pos[i * 3 + 2]); b = Math.max(b, m.pos[i * 3 + 2]); } return b - a; };
  lv.sort((a, b) => span(b) - span(a)); // the outside of the left ventricle, then its cavity's lining
  const K = { RA: bvh(await za('cardiovascular', 'Right atrium')), LA: bvh(await za('cardiovascular', 'Left atrium')), RV: bvh(await za('cardiovascular', 'Right ventricle')), LV: bvh(lv[0]), LVin: bvh(lv[1]) };
  const hit = {};
  const nearest = (p) => { let best = null, d = Infinity; for (const k in K) { const r = K[k].closestPointToPoint(p, hit, 0, d); if (r && r.distance < d) { d = r.distance; best = k; } } return best; };
  const solid = bvh(wall);
  const exit = (p, dir) => { const r = solid.raycastFirst(new Ray(p.clone().addScaledVector(dir, 0.05), dir), DoubleSide); return r && r.distance < 22 ? r.point : null; };
  const lining = {};
  const labels = (idx, face) => {
    const L = [];
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, e] = [V(P, idx[i]), V(P, idx[i + 1]), V(P, idx[i + 2])];
      const p = a.clone().add(b).add(e).divideScalar(3);
      let l = nearest(p);
      // (Above the ventricles, at the roots of the great vessels and beside the right atrium, a wall between the two sides is not the septum.)
      if (p.z > 1244 || K.RA.closestPointToPoint(p, lining).distance < 4) { L.push(l === 'LVin' ? 'LV' : l); continue; }
      if (face) { // inside the muscle: away from the left ventricle's lining, does it end at the right ventricle?
        const from = K.LVin.closestPointToPoint(p, lining).point.clone();
        const q = p.distanceTo(from) > 0.3 && from.distanceTo(p) < 22 && exit(p, p.clone().sub(from).normalize());
        if (q && nearest(q) === 'RV') l = 'S';
      } else if (l === 'LVin' || l === 'RV') {
        const into = b.clone().sub(a).cross(e.clone().sub(a)).normalize().negate();
        const q = exit(p, into);
        if (q && nearest(q) === (l === 'LVin' ? 'RV' : 'LVin')) l = 'S';
      }
      L.push(l === 'LVin' ? 'LV' : l);
    }
    return smooth(idx, L, face ? 6 : 14);
  };
  const NAME = { RA: 'right atrium', LA: 'left atrium', RV: 'right ventricle', LV: 'left ventricle', S: 'septum' };
  for (const [idx, more] of [[c.back, {}], [c.front, { front: true }], [c.cap, { kind: 'cut' }]])
    for (const [l, tri] of byLabel(P, idx, labels(idx, more.kind === 'cut'))) if (tri.length > 60) { const p = simple(P, tri, more.kind ? 0.05 : ERROR); add(NAME[l], more.kind ? p : { ...p, nor: shade(p.pos) }, more); }

  // The vessels on the wall go with the side they lie on. (Tubes, open at their ends: no face where they are cut.)
  const on = (base, list, error) => {
    const m = merge(list), k = cut(m, n, n.dot(through)), shade = normalsOf(m, 1);
    for (const [idx, front] of [[k.back, false], [k.front, true]]) if (idx.length > 60) { const p = simple(k.pos, idx, error); add(base, { ...p, nor: shade(p.pos) }, { front }); }
  };
  // A vessel that goes on, up to a plane: what lies on the side the arrow (x, y, z) points away from.
  const until = (m, arrow, at) => { const d = new Vector3(...arrow).normalize(), k = cut(m, d, d.dot(new Vector3(...at))); return compact(k.pos, k.back); };

  // what lies in it and on it
  whole('tricuspid valve', [bp('tricuspid valve')], 0.12);
  whole('mitral valve', [bp('mitral valve')], 0.12);
  whole('pulmonary valve', [bp('pulmonary valve')], 0.15);
  whole('aortic valve', [await za('cardiovascular', 'Left coronary leaflet'), await za('cardiovascular', 'Right coronary leaflet'), await za('cardiovascular', 'Non-coronary leaflet')], 0.05);
  for (const m of ['anterior papillary muscle of right ventricle', 'posterior papillary muscle of right ventricle', 'septal papillary muscle of right ventricle', 'posterior papillary muscle of left ventricle', 'papillary muscle of left ventricle, nsn']) whole('papillary muscles', [bp(m)], 0.15);
  on('anterior interventricular artery', [bp('anterior interventricular branch of left coronary artery, nsn'), bp('set of interventricular septal branches of left coronary artery')], 0.1);
  on('circumflex artery', [bp('stem of left coronary artery'), bp('circumflex branch of left coronary artery')], 0.1);
  on('right coronary artery', [bp('trunk of right coronary artery'), bp('marginal branch of right coronary artery'), bp('right posterolateral branch of right coronary artery')], 0.1);
  on('posterior interventricular artery', [bp('posterior interventricular branch of right coronary artery, nsn'), bp('set of interventricular septal branches of right coronary artery')], 0.1);
  on('cardiac veins', [bp('great cardiac vein'), bp('middle cardiac vein'), bp('set of posterior veins of left ventricle'), bp('set of anterior cardiac veins')], 0.1);
  on('coronary sinus', [bp('coronary sinus')], 0.1);
  const V_ = (list) => Promise.all(list.map((x) => za('cardiovascular', x)));
  whole('aorta', await V_(['Ascending aorta', 'Aortic arch']), 0.1);
  whole('pulmonary trunk', (await V_(['Pulmonary trunk', 'Bifurcation of pulmonary trunk', 'Left pulmonary artery', 'Right pulmonary artery'])).map((m, i) => (i === 2 ? until(m, [0.8, 0, -0.6], [74, 0, 1268]) : m)), 0.1);
  whole('superior vena cava', await V_(['Superior vena cava']), 0.1);
  whole('inferior vena cava', (await V_(['Inferior vena cava (thoracic part)'])).map((m) => until(m, [0, 0, -1], [0, 0, 1166])), 0.1);
  whole('pulmonary veins', await V_(['Left inferior pulmonary vein', 'Left superior pulmonary vein', 'Right inferior pulmonary vein', 'Right superior pulmonary vein']), 0.1);
  return out;
}

// ---------------------------------------------------------------- the left kidney
// From the Human Reference Atlas (HuBMAP, CC BY 4.0), whose kidney was made from another body: laid
// on this body's own (BodyParts3D's, the one the Organs layer has), stretched a little to fit, and
// cut along its length, facing forward, as an anatomist opens one.
const HRA = path.join(root, 'data', 'hra', 'VH_Male', 'v1.2');
const hraMeshes = async (file) => new Map((await readGlb(path.join(HRA, file + '.glb'))).map((m) => { const p = new Float32Array(m.pos.length); for (let i = 0; i < p.length; i += 3) { p[i] = m.pos[i] * 1000; p[i + 1] = -m.pos[i + 2] * 1000; p[i + 2] = m.pos[i + 1] * 1000; } return [m.name.replace(/^VH_M_/, ''), weld(p, m.idx)]; }));
async function kidneys() {
  const { out, whole, halved } = gather('kidney');
  const K = await hraMeshes('VH_M_Kidney_L'), U = await hraMeshes('VH_M_Ureter_L'), B = await hraMeshes('VH_M_Blood_Vasculature_Kidney');
  const own = bp('left kidney');
  const A = fitOnto(K.get('kidney_capsule_L'), own);
  const pick = (from, re) => [...from].filter(([n]) => re.test(n)).map(([, m]) => mapped(m, A));
  const { middle, short } = axesOf(own);
  const n = short.y > 0 ? short.negate() : short; // toward the front
  const d = n.dot(middle);
  const joined = (list) => { const m = merge(list); return weld(m.pos, m.idx); };
  console.log('  cut facing', n.toArray().map((x) => x.toFixed(2)).join(' '), '(x left, y back, z up)');
  halved('cortex', joined(pick(K, /outer_cortex/)), n, d, ERROR);
  halved('columns', joined(pick(K, /renal_column|hilum/)), n, d, ERROR);
  for (const l of 'abcdefghi') {
    halved('pyramids', joined(pick(K, new RegExp(`(pyramid|papilla)_L_${l}$`))), n, d, 0.2);
    whole('minor calyces', pick(U, new RegExp(`minor_calyx_L_${l}$`)), 0.1);
  }
  whole('major calyces', pick(U, /major_calyx/), 0.1);
  whole('renal pelvis', pick(U, /renal_pelvis/), 0.1);
  const ureter = pick(U, /^ureter/)[0], low = middle.z - 62;
  { const k = cut(ureter, new Vector3(0, 0, -1), -low); whole('ureter', [compact(k.pos, k.back)], 0.1); }
  whole('renal vein', pick(B, /renal_vein_L/), 0.1);
  whole('renal artery', pick(B, /^right_renal_artery/), 0.1); // (named for the wrong side in the source: it lies on the left)
  return out;
}

// ---------------------------------------------------------------- the lungs, the liver, the pancreas
// Z-Anatomy's, in this body's own frame already. They are not cut: the organ itself turns to glass
// around its tubes.
async function lungs() {
  const { out, whole } = gather('lungs');
  const v = (x) => za('visceral', x), c = (x) => za('cardiovascular', x);
  for (const [side, z, lobes] of [['right', 'right lung', ['Superior', 'Middle', 'Inferior']], ['left', 'left lung', ['Superior', 'Inferior']]])
    for (const l of lobes) whole(`${side} ${{ Superior: 'upper', Middle: 'middle', Inferior: 'lower' }[l]} lobe`, [await v(`${l} lobe of ${z}`)], 0.4, { front: true });
  whole('trachea', [await v('Trachea')], 0.15);
  whole('right main bronchus', [await v('Right main bronchus'), await v('Intermediate bronchus.r')], 0.05);
  whole('left main bronchus', [await v('Left main bronchus')], 0.05);
  whole('lobar bronchi', await Promise.all(['Right superior lobar bronchus', 'Middle lobar bronchus.r', 'Right inferior lobar bronchus', 'Left superior lobar bronchus', 'Left inferior lobar bronchus'].map(v)), 0.05);
  await v('Trachea');
  const names = [...glb.visceral.keys()];
  for (const [base, re] of Object.entries({
    'segments of the right upper lobe': /segmental bronchus of right lung \(B(I|II|III)\)$/, 'segments of the right middle lobe': /segmental bronchus of right lung \(B(IV|V)\)$/,
    'segments of the right lower lobe': /segmental bronchus of right lung \(B(VI|VII|VIII|IX|X)\)$/, 'segments of the left upper lobe': /segmental bronchus of left lung \(B(I\+BII|III|IV|V)\)$/,
    'segments of the left lower lobe': /segmental bronchus of left lung \(B(VI|VII|VIII|IX|X)\)$/ })) whole(base, await Promise.all(names.filter((n) => re.test(n)).map(v)), 0.12);
  whole('pulmonary arteries', await Promise.all(['Pulmonary trunk', 'Bifurcation of pulmonary trunk', 'Left pulmonary artery', 'Right pulmonary artery', 'Superior lobar artery of right lung', 'Middle lobar artery of right lung', 'Inferior lobar artery of right lung'].map(c)), 0.1);
  whole('pulmonary veins', await Promise.all(['Left inferior pulmonary vein', 'Left superior pulmonary vein', 'Right inferior pulmonary vein', 'Right superior pulmonary vein'].map(c)), 0.1);
  return out;
}
async function liver() {
  const { out, whole } = gather('liver');
  const v = (x) => za('visceral', x), c = (x) => za('cardiovascular', x);
  await v('Liver');
  for (const n of ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII']) whole('segment ' + n, [await v([...glb.visceral.keys()].find((k) => k.endsWith(`of liver (${n})`)))], 0.4, { front: true });
  whole('gallbladder', [await v('Gallbladder')], 0.1);
  whole('bile duct', [await v('Bile duct')], 0.08);
  whole('hepatic portal vein', [await c('Hepatic portal vein')], 0.08);
  whole('hepatic artery', [await c('Proper hepatic artery'), await c('Common hepatic artery')], 0.08);
  whole('hepatic veins', [await c('Hepatic veins')], 0.05);
  whole('inferior vena cava', [await c('Inferior vena cava (thoracic part)')], 0.08);
  return out;
}
async function pancreas() {
  const { out, whole } = gather('pancreas');
  const v = (x) => za('visceral', x);
  whole('pancreas', [await v('Pancreas')], 0.2, { front: true });
  whole('duodenum', [await v('Duodenum')], 0.25, { front: true });
  whole('pancreatic duct', [await v('Pancreatic duct')], 0.06);
  whole('accessory pancreatic duct', [await v('Accessory pancreatic duct')], 0.06);
  whole('bile duct', [await v('Bile duct')], 0.08);
  return out;
}

// ---------------------------------------------------------------- the brain
// The Nervous system layer's (BodyParts3D), opened down the middle: the right half turns to glass.
// The parts that come in pairs go with their side; those that lie across the middle are cut. The
// bases are the ids of the items in src/body/nerves.js, whose names and texts the parts take.
async function brain() {
  const { out, add, whole, halved } = gather('brain');
  const { itemsFor } = await import('../src/body/nerves.js');
  const items = itemsFor(true), names = partNames();
  const list = JSON.parse(readFileSync(path.join(OUT, 'nerves.json'), 'utf8')).slice(1).filter((p) => /^(FMA|BP)\d/.test(p.id) && p.kind === 'neural');
  const read = (p) => { const m = loadPart(p.id, 0); return { pos: m.pos, idx: m.idx }; };
  const cc = axesOf(read(list.find((p) => p.base === 'corpus callosum'))).middle.x;
  console.log('  the middle plane: x =', cc.toFixed(1), 'mm');
  const n = new Vector3(-1, 0, 0), WHOLE = /pineal|pituitary|septum pellucidum|anterior commissure|mammillary|lamina terminalis|habenula|posterior commissure|interventricular foramen|cerebral aqueduct/;
  for (const p of list) {
    // (Left out: what lies buried in the half that stays, where neither eye nor tap reaches; Peel in the Nervous system shows it.)
    if (/optic nerve|insula|internal capsule|caudate|putamen|globus pallidus|lateral geniculate/.test(p.base)) continue;
    const it = items.find((i) => i.has(p.base));
    const base = it ? it.id : /white matter/.test(p.base) ? 'white-matter' : 'small-parts';
    const m = read(p), e = 0.55;
    if (p.side) whole(base, [m], e, { front: p.side === 'right' });
    else if (WHOLE.test(p.base)) whole(base, [m], 0.2);
    else halved(base, m, n, n.x * cc, e);
  }
  return out;
}

// ---------------------------------------------------------------- the left eye
// Modelled here, not a scan: solids turned round the eye's axis, to the measures of the eye the
// layers show (src/body/eyes.js; the numbers below that are the same are named the same), each cut
// by one plane. The choroid and the retina are drawn thicker than they are (0.3 mm each; in life
// about 0.2 to 0.3 and 0.1 to 0.5), or they would not be seen. The retina's vessels follow the usual pattern: four
// arcades from the optic disc, curving round the macula. Millimetres; x to the body's left, so the
// nose is at -x; y up; z forward.
async function eyes() {
  const { out, add, halved } = gather('eye');
  const BALL = 11.75, DOME = 7.8, LIMBUS = 5.85, RIM_Z = Math.sqrt(BALL ** 2 - LIMBUS ** 2), DOME_Z = RIM_Z - Math.sqrt(DOME ** 2 - LIMBUS ** 2), APEX = DOME_Z + DOME, IRIS_Z = APEX - 3.5;
  // where the layers' eye sits: worked out as eyesFrom in eyes.js does it
  const ball = loadPart(ids.get('eyeball'), 0.5), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < ball.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], ball.pos[i]); hi[i % 3] = Math.max(hi[i % 3], ball.pos[i]); }
  const at = [hi[0] - (hi[2] - lo[2]) / 2 + 2, lo[1] + APEX, (hi[2] + lo[2]) / 2]; // (the source's axes: y back, z up)
  const place = (m) => { const pos = new Float32Array(m.pos.length); for (let i = 0; i < pos.length; i += 3) { pos[i] = at[0] + m.pos[i]; pos[i + 1] = at[1] - m.pos[i + 2]; pos[i + 2] = at[2] + m.pos[i + 1]; } return { pos, idx: new Uint32Array(m.idx) }; };
  const N = 96;
  // A closed outline of [radius, z], turned round the axis. Corners on the axis are single points.
  const turned = (line) => {
    const pos = [], idx = [], ring = line.map(([r, z]) => { const s = pos.length / 3; if (r < 1e-6) { pos.push(0, 0, z); return [s]; } for (let i = 0; i < N; i++) { const a = (i / N) * 2 * Math.PI; pos.push(r * Math.cos(a), r * Math.sin(a), z); } return Array.from({ length: N }, (_, i) => s + i); });
    for (let k = 0; k < ring.length; k++) { const a = ring[k], b = ring[(k + 1) % ring.length]; if (a.length === 1 && b.length === 1) continue; for (let i = 0; i < N; i++) { const [p, q, r, s] = [a[i % a.length], a[(i + 1) % a.length], b[i % b.length], b[(i + 1) % b.length]]; if (a.length > 1) idx.push(p, r, q); if (b.length > 1) idx.push(q, r, s); } }
    let vol = 0; for (let i = 0; i < idx.length; i += 3) vol += V(pos, idx[i]).dot(V(pos, idx[i + 1]).cross(V(pos, idx[i + 2]))); // faces outward
    if (vol < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
    return { pos, idx };
  };
  const arc = (R, z0, from, to, steps) => Array.from({ length: steps + 1 }, (_, i) => { const a = (from + ((to - from) * i) / steps) * (Math.PI / 180); const r = R * Math.sin(a); return [Math.abs(r) < 1e-6 ? 0 : r, z0 + R * Math.cos(a)]; });
  const shell = (outer, inner) => [...outer, ...inner.reverse()];
  const deg = (r, R) => (Math.asin(r / R) * 180) / Math.PI;
  // The front that comes off: the upper, outer and front part, by a plane through the middle of the iris that leaves
  // the back of the eye whole, with the macula and the optic disc. (In the source's axes: y back, z up.)
  const n = new Vector3(0.55, -0.42, 0.66).normalize();
  const d = n.dot(new Vector3(at[0], at[1] - 8.6, at[2]));
  const solid = (base, line, more) => halved(base, place(turned(line)), n, d, null, { at, ...more });
  solid('sclera', shell(arc(BALL, 0, deg(LIMBUS, BALL), 180, 40), arc(10.95, 0, 31.5, 180, 40)));
  solid('cornea', shell(arc(DOME, DOME_Z, 0, deg(LIMBUS, DOME), 14), arc(7.2, APEX - 0.55 - 7.2, 0, deg(5.6, 7.2), 14)));
  solid('ciliary body', [...arc(10.9, 0, 33, 56, 10), [8.1, 6.25], [6.7, 7.45], [5.75, 8.2], [5.85, 8.95]]);
  solid('choroid', shell(arc(10.95, 0, 55, 180, 36), arc(10.65, 0, 55, 180, 36)));
  solid('retina', shell(arc(10.65, 0, 57, 180, 36), arc(10.32, 0, 57, 180, 36)));
  solid('iris', [[1.8, IRIS_Z], [2.7, IRIS_Z + 0.08], [4.2, IRIS_Z], [5.95, IRIS_Z - 0.3], [5.95, IRIS_Z - 0.6], [4.2, IRIS_Z - 0.4], [1.85, IRIS_Z - 0.28]]);
  solid('pupil', [[0, IRIS_Z - 0.32], [2.0, IRIS_Z - 0.32], [2.0, IRIS_Z - 0.36], [0, IRIS_Z - 0.36]]); // (just behind the iris' edge)
  const LZ = 7.3, LR = 4.6, bulge = (h, s) => Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * (Math.PI / 2); return [LR * Math.sin(a), LZ + s * h * Math.cos(a) ** 1.15]; });
  solid('lens', [...bulge(1.7, 1), ...bulge(2.3, -1).reverse().slice(1)]);
  solid('vitreous', [...arc(10.28, 0, 57.5, 180, 36), [0, LZ - 2.45], ...bulge(2.45, -1).slice(1, 13), [4.7, 5.9], [6.4, 6.3]]);
  // thin fibres from the lens to the ciliary body
  const tube = (pts, rad, sides = 5) => {
    const pos = [], idx = [], P = pts.map((p) => new Vector3(...p));
    let up = new Vector3(0.31, 0.95, 0.07);
    P.forEach((p, i) => { const t = P[Math.min(i + 1, P.length - 1)].clone().sub(P[Math.max(i - 1, 0)]).normalize(), u = t.clone().cross(up).normalize(), w = u.clone().cross(t); up = w; const r = Array.isArray(rad) ? rad[0] + ((rad[1] - rad[0]) * i) / (P.length - 1) : rad; for (let k = 0; k < sides; k++) { const a = (k / sides) * 2 * Math.PI, q = p.clone().addScaledVector(u, r * Math.cos(a)).addScaledVector(w, r * Math.sin(a)); pos.push(q.x, q.y, q.z); } });
    for (let i = 0; i + 1 < P.length; i++) for (let k = 0; k < sides; k++) { const a = i * sides + k, b = i * sides + ((k + 1) % sides); idx.push(a, b, a + sides, b, b + sides, a + sides); }
    for (const [s, flip] of [[0, 1], [(P.length - 1) * sides, 0]]) for (let k = 1; k + 1 < sides; k++) idx.push(...(flip ? [s, s + k + 1, s + k] : [s, s + k, s + k + 1]));
    return { pos, idx };
  };
  const split = (base, list, more) => { const m = place(merge(list.map((t) => ({ pos: new Float32Array(t.pos), idx: new Uint32Array(t.idx) })))); halved(base, m, n, d, null, { at, bare: true, ...more }); };
  split('zonule', Array.from({ length: 90 }, (_, i) => { const a = (i / 90) * 2 * Math.PI, z = [LZ + 0.35, LZ - 0.35][i % 2], c = Math.cos(a), s = Math.sin(a), r = i % 2 ? 6.75 : 5.8; return tube([[4.52 * c, 4.52 * s, z], [r * c, r * s, i % 2 ? 7.4 : 8.15]], 0.035, 3); }));
  // on the retina: directions from the middle of the eye, given as degrees toward the temple and up, from the back pole
  const dir = (out_, up) => { const a = (out_ * Math.PI) / 180, b = (up * Math.PI) / 180; return new Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)); };
  const patch = (c, rad, R, rings = 6, S = 40) => { const u = new Vector3(0, 1, 0).cross(c).normalize(), w = c.clone().cross(u), pos = [], idx = []; const q0 = c.clone().multiplyScalar(R(0)); pos.push(q0.x, q0.y, q0.z); for (let r = 1; r <= rings; r++) for (let i = 0; i < S; i++) { const t = r / rings, a = (i / S) * 2 * Math.PI, g = (rad * t) / 10.3; const q = c.clone().multiplyScalar(Math.cos(g)).addScaledVector(u, Math.sin(g) * Math.cos(a)).addScaledVector(w, Math.sin(g) * Math.sin(a)).multiplyScalar(R(t)); pos.push(q.x, q.y, q.z); } for (let i = 0; i < S; i++) { idx.push(0, 1 + i, 1 + ((i + 1) % S)); for (let r = 0; r + 1 < rings; r++) { const a = 1 + r * S + i, b = 1 + r * S + ((i + 1) % S); idx.push(a, a + S, b, b, a + S, b + S); } } return { pos, idx }; };
  const FOVEA = [0, -4], DISC = [-15.5, -2]; // the macula's middle a little below the disc
  split('macula', [patch(dir(...FOVEA), 2.5, () => 10.29)]);
  split('fovea', [patch(dir(...FOVEA), 0.75, (t) => 10.25 + 0.03 * (1 - t))]);
  split('optic disc', [patch(dir(...DISC), 0.92, (t) => 10.24 + 0.06 * Math.max(0, 1 - t * 1.9))]);
  // the vessels: each a path in (out, up) degrees, branching as it goes
  const paths = { artery: [], vein: [] };
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const grow = (kind, from, heading, bend, len, rad, depth) => {
    const pts = [from]; let [x, y] = from, h = heading;
    const steps = Math.max(4, Math.round(len / 2.2));
    for (let i = 0; i < steps; i++) { h += bend * (len / steps) + (rnd() - 0.5) * 0.16; x += Math.cos(h) * (len / steps); y += Math.sin(h) * (len / steps); pts.push([x, y]); if (depth && i > 2 && i % 5 === (depth === 2 ? 3 : 4)) { const s = rnd() < 0.5 ? 1 : -1; grow(kind, [x, y], h + s * (0.6 + 0.4 * rnd()), -s * 0.012, len * (0.6 - 0.35 * (i / steps)), rad * 0.62, depth - 1); } }
    paths[kind].push(tube(pts.map(([a, b]) => dir(a, b).multiplyScalar(10.27).toArray()), [rad, rad * 0.45]));
  };
  for (const [kind, off, rad] of [['artery', 0.0, 0.085], ['vein', 0.16, 0.115]]) for (const up of [1, -1]) {
    grow(kind, [DISC[0], DISC[1] + up * 0.6], up * (1.62 + off), -up * 0.034, 62, rad, 2); // round the macula toward the temple
    grow(kind, [DISC[0], DISC[1] + up * 0.6], up * (2.35 + off), up * 0.006, 44, rad * 0.85, 2); // toward the nose
  }
  split('retinal arteries', paths.artery);
  split('retinal veins', paths.vein);
  // the optic nerve: from the disc back along the way the scan's own runs
  const p0 = dir(...DISC).multiplyScalar(11.2), nerve = [p0.toArray(), dir(...DISC).multiplyScalar(13.4).toArray(), [-4.9, 2.2, -16.2], [-6.5, 3.9, -19.4]];
  const curve = []; for (let i = 0; i <= 14; i++) { const t = i / 14, b = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]; curve.push([0, 1, 2].map((k) => nerve.reduce((s, q, j) => s + b[j] * q[k], 0))); }
  { const m = tube(curve, 1.75, 28); add('optic nerve', place(m), { at }); }
  return out;
}

const ORGANS = { heart, eyes, lungs, kidneys, liver, pancreas, brain };
for (const [name, make] of Object.entries(ORGANS)) {
  if (ONLY.length && !ONLY.includes(name)) continue;
  const t = Date.now();
  const all = await make();
  const json = pack(all);
  writeFileSync(path.join(OUT, `inside-${name}.json`), json);
  report(`inside-${name}.json`, json, all, ERROR);
  console.log(`${name}: ${new Set(all.map((m) => m.base)).size} parts, ${((Date.now() - t) / 1000).toFixed(0)} s`);
}
