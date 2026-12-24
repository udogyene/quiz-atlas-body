// The opened heart's great vessels, made whole. In the drawing they are separate tubes: end to end with a
// hairline between them, a branch pushed through its trunk's wall, veins that stop inside the atrium's
// openings or short of them. Used by build-beat.mjs, on the heart at rest:
//
//   stitched      open ends that lie on each other get the same corners, so that nothing can part there
//   oneSolid      a trunk and its branch as one surface, rounded where they meet
//   rimOf, onRim  a vein (or the two or three that share an opening) carried down onto the opening's own rim
//   apart         vessels that lie inside each other moved, or pressed, until they only touch
//
// A mesh here is { pos: [x, y, z, ...], idx: [...] }, mm.
import { BufferGeometry, BufferAttribute, Vector3, Ray, DoubleSide } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { MeshoptSimplifier } from 'meshoptimizer';
import Module from 'manifold-3d';

await MeshoptSimplifier.ready;
const wasm = await Module();
wasm.setup();
const { Manifold, Mesh } = wasm;
const V = (x, y, z) => new Vector3(x, y, z);
const P = (m, i) => V(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]);
const put = (m, i, v) => { m.pos[i * 3] = v.x; m.pos[i * 3 + 1] = v.y; m.pos[i * 3 + 2] = v.z; };
const add = (m, v) => m.pos.push(v.x, v.y, v.z) / 3 - 1;
const clamp01 = (t) => Math.min(1, Math.max(0, t));
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const count = (m) => m.pos.length / 3;

// ---------------------------------------------------------------- the plain work on meshes
// Corners at the same place made one, triangles of no size and corners nobody uses left out.
export function tidy(m, by = 1e-3) {
  const at = new Map(), pos = [], idx = [], id = (i) => {
    const k = [0, 1, 2].map((c) => Math.round(m.pos[i * 3 + c] / by)).join();
    if (!at.has(k)) { at.set(k, pos.length / 3); pos.push(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); }
    return at.get(k);
  };
  for (let t = 0; t < m.idx.length; t += 3) { const [a, b, c] = [id(m.idx[t]), id(m.idx[t + 1]), id(m.idx[t + 2])]; if (a !== b && b !== c && c !== a) idx.push(a, b, c); }
  return { pos, idx };
}
export const joined = (list) => { const pos = [], idx = []; for (const m of list) { const o = pos.length / 3; for (const x of m.pos) pos.push(x); for (const i of m.idx) idx.push(i + o); } return { pos, idx }; };
export function pieces(m) {
  const up = Int32Array.from({ length: count(m) }, (_, i) => i), root = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let t = 0; t < m.idx.length; t += 3) { up[root(m.idx[t])] = root(m.idx[t + 1]); up[root(m.idx[t + 1])] = root(m.idx[t + 2]); }
  const by = new Map();
  for (let t = 0; t < m.idx.length; t += 3) { const r = root(m.idx[t]); if (!by.has(r)) by.set(r, []); by.get(r).push(m.idx[t], m.idx[t + 1], m.idx[t + 2]); }
  return [...by.values()].map((idx) => tidy({ pos: m.pos, idx }));
}
// The edges only one triangle has, each the way that triangle runs along it: [a, b, triangle, corner].
export function rims(m) {
  const E = new Map();
  for (let t = 0; t < m.idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = m.idx[t + k], b = m.idx[t + ((k + 1) % 3)], e = a < b ? a + '_' + b : b + '_' + a; if (E.has(e)) E.get(e).push([a, b, t, k]); else E.set(e, [[a, b, t, k]]); }
  return [...E.values()].filter((l) => l.length === 1).map((l) => l[0]);
}
// The open ends, each the ring of its corners in order.
export function ends(m) {
  const next = new Map(rims(m).map(([a, b]) => [a, b])), seen = new Set(), out = [];
  for (const s of next.keys()) { if (seen.has(s)) continue; const l = []; for (let v = s; v !== undefined && !seen.has(v); v = next.get(v)) { seen.add(v); l.push(v); } out.push(l); }
  return out;
}
export const middle = (m, l) => l.reduce((s, i) => s.add(P(m, i)), V(0, 0, 0)).divideScalar(l.length);
export const tree = (m) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(m.pos), 3)); g.setIndex(new BufferAttribute(new Uint32Array(m.idx), 1)); return new MeshBVH(g, { indirect: true }); };
const volume = (m) => { let s = 0; for (let t = 0; t < m.idx.length; t += 3) s += P(m, m.idx[t]).dot(P(m, m.idx[t + 1]).cross(P(m, m.idx[t + 2]))) / 6; return s; };
// Every edge longer than `max(middle of the edge)` halved, over and over, the same from both its sides.
export function finer(m, max) {
  const pos = [...m.pos], at = (i) => V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  let tri = [...m.idx];
  for (let round = 0; round < 12; round++) {
    const mids = new Map(), out = [];
    const mid = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (!mids.has(k)) { const p = at(a), q = at(b), c = p.clone().add(q).multiplyScalar(0.5); mids.set(k, p.distanceTo(q) > max(c) ? pos.push(c.x, c.y, c.z) / 3 - 1 : -1); } return mids.get(k); };
    const was = pos.length;
    for (let i = 0; i < tri.length; i += 3) {
      const t = [tri[i], tri[i + 1], tri[i + 2]], e = [mid(t[0], t[1]), mid(t[1], t[2]), mid(t[2], t[0])], n = e.filter((x) => x >= 0).length;
      if (n === 0) out.push(...t);
      else if (n === 3) out.push(t[0], e[0], e[2], e[0], t[1], e[1], e[2], e[1], t[2], e[0], e[1], e[2]);
      else {
        const k = n === 1 ? e.findIndex((x) => x >= 0) : e.findIndex((x) => x < 0), [a, b, c] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]];
        if (n === 1) out.push(a, e[k], c, e[k], b, c);
        else { const x = e[(k + 1) % 3], z = e[(k + 2) % 3]; out.push(x, c, z); if (at(a).distanceTo(at(x)) < at(b).distanceTo(at(z))) out.push(a, b, x, a, x, z); else out.push(a, b, z, b, x, z); }
      }
    }
    tri = out;
    if (pos.length === was) break;
  }
  return { pos, idx: tri };
}
// Edges shorter than `min(middle of the edge)` drawn together to a point, the shortest first, where that folds nothing over:
// a union leaves slivers along the line where two surfaces cross.
export function coarser(m, min) {
  m = tidy(m);
  for (let round = 0; round < 30; round++) {
    const faces = Array.from({ length: count(m) }, () => []), edges = new Map(), rim = new Set(rims(m).flatMap(([a, b]) => [a, b])), open = new Set(rims(m).map(([a, b]) => (a < b ? a + '_' + b : b + '_' + a)));
    for (let t = 0; t < m.idx.length; t += 3) for (let k = 0; k < 3; k++) { faces[m.idx[t + k]].push(t); const a = m.idx[t + k], b = m.idx[t + ((k + 1) % 3)]; edges.set(a < b ? a + '_' + b : b + '_' + a, [Math.min(a, b), Math.max(a, b)]); }
    const short = [...edges].map(([key, [a, b]]) => ({ key, a, b, l: P(m, a).distanceTo(P(m, b)), mid: P(m, a).add(P(m, b)).multiplyScalar(0.5) })).filter((e) => e.l < min(e.mid)).sort((x, y) => x.l - y.l), touched = new Set();
    let done = 0;
    for (const { key, a, b, mid } of short) {
      if (touched.has(a) || touched.has(b)) continue;
      if (rim.has(a) && rim.has(b) && !open.has(key)) continue;
      const near = (v) => new Set(faces[v].flatMap((t) => [m.idx[t], m.idx[t + 1], m.idx[t + 2]]).filter((x) => x !== v)), A = near(a), B = near(b), both = [...A].filter((x) => B.has(x));
      if (both.length !== (open.has(key) ? 1 : 2)) continue;
      const to = rim.has(a) === rim.has(b) ? mid : P(m, rim.has(a) ? a : b), all = [...new Set([...faces[a], ...faces[b]])].filter((t) => { const v = [m.idx[t], m.idx[t + 1], m.idx[t + 2]]; return !(v.includes(a) && v.includes(b)); });
      const folds = all.some((t) => { const v = [0, 1, 2].map((k) => m.idx[t + k]), p = v.map((x) => P(m, x)), q = v.map((x) => (x === a || x === b ? to : P(m, x))), n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])), w = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])); return n.length() > 0.02 && n.normalize().dot(w.normalize()) < 0.3; });
      if (folds) continue;
      put(m, a, to);
      for (const t of faces[b]) for (let k = 0; k < 3; k++) if (m.idx[t + k] === b) m.idx[t + k] = a;
      for (const x of [a, b, ...A, ...B]) touched.add(x);
      done++;
    }
    m = tidy(m, 1e-6);
    if (!done) break;
  }
  return m;
}
// Fewer faces for the same shape, within `error` mm; open ends keep every corner. `nor`, if the mesh has it, goes along.
export function fewer(m, error) {
  const [idx] = MeshoptSimplifier.simplify(new Uint32Array(m.idx), new Float32Array(m.pos), 3, 3, error, ['LockBorder', 'ErrorAbsolute']), used = [...new Set(idx)], at = new Map(used.map((v, i) => [v, i])), of = (a) => used.flatMap((v) => [...a.slice(v * 3, v * 3 + 3)]);
  return { pos: of(m.pos), idx: [...idx].map((v) => at.get(v)), ...(m.nor ? { nor: of(m.nor) } : {}) };
}
// Evened out: each corner drawn toward the mean of its neighbours by `share(point, index)`, 0 to 1, `rounds` times.
// (Then pushed back a little, so that a tube does not grow thin.) An open end is evened along its ring only.
export function evened(m, share, rounds) {
  const near = Array.from({ length: count(m) }, () => new Set()), rim = new Map();
  for (let t = 0; t < m.idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = m.idx[t + k], b = m.idx[t + ((k + 1) % 3)]; near[a].add(b); near[b].add(a); }
  for (const [a, b] of rims(m)) for (const [x, y] of [[a, b], [b, a]]) { if (!rim.has(x)) rim.set(x, []); rim.get(x).push(y); }
  const w = near.map((_, i) => share(P(m, i), i));
  for (let r = 0; r < rounds; r++) for (const f of [0.5, -0.52]) {
    const now = near.map((l, i) => { if (!w[i]) return null; const n = rim.get(i) || [...l]; return P(m, i).lerp(n.reduce((s, j) => s.add(P(m, j)), V(0, 0, 0)).divideScalar(n.length), f * w[i]); });
    now.forEach((v, i) => v && put(m, i, v));
  }
  return m;
}

// ---------------------------------------------------------------- open ends that lie on each other
// Every corner of an open end that lies within `by` mm of another open edge is made one with it: with the
// corner there, or with a new one put into that edge.
export function stitched(m, by = 0.5) {
  m = tidy(m);
  for (let round = 0; round < 2000; round++) {
    const E = rims(m), beside = new Map();
    for (const [a, b] of E) for (const [x, y] of [[a, b], [b, a]]) { if (!beside.has(x)) beside.set(x, new Set()); beside.get(x).add(y); }
    let best = null;
    for (const v of beside.keys()) {
      const p = P(m, v);
      for (const [a, b, t, k] of E) {
        if (a === v || b === v) continue;
        const A = P(m, a), B = P(m, b), L = A.distanceTo(B), s = clamp01(p.clone().sub(A).dot(B.clone().sub(A)) / (L * L)), q = A.clone().lerp(B, s), d = q.distanceTo(p);
        if (d > by) continue;
        // (a corner next to that end already, across a last sliver of a gap, goes into the edge)
        const close = s * L < Math.min(0.35 * L, 1.2) ? a : (1 - s) * L < Math.min(0.35 * L, 1.2) ? b : -1, end = beside.get(v).has(close) ? -1 : close;
        if (end < 0 && (s < 0.01 || s > 0.99)) continue;
        const cost = end < 0 ? 10 + d : P(m, end).distanceTo(p);
        if (!best || cost < best.cost) best = { cost, v, end, q, t, k };
      }
    }
    if (!best) break;
    const { v, end, q, t, k } = best, c = P(m, v).add(end < 0 ? q : P(m, end)).multiplyScalar(0.5);
    let other = end;
    if (end < 0) { other = add(m, c); const [a, b, d] = [m.idx[t + k], m.idx[t + ((k + 1) % 3)], m.idx[t + ((k + 2) % 3)]]; m.idx.splice(t, 3, a, other, d, other, b, d); }
    put(m, other, c); put(m, v, c);
    for (let i = 0; i < m.idx.length; i++) if (m.idx[i] === v) m.idx[i] = other;
    m = tidy(m);
  }
  return m;
}

// ---------------------------------------------------------------- a trunk and its branches as one surface
const CAP = 1 << 28, ONE = 1 << 20;
// A tube with its open ends closed, as a solid. The faces that close it are marked, to be taken off again; each face is
// numbered by the tube it came from, too.
function solid(m, k) {
  const inner = m.inner || (() => false); // (an end that lies inside the others: its lid may stay)
  m = tidy(m);
  const idx = [...m.idx], lids = [];
  for (const l of ends(m)) {
    const mid = middle(m, l), c = add(m, mid);
    l.forEach((a, i) => { if (!inner(mid)) lids.push(idx.length / 3); idx.push(l[(i + 1) % l.length], a, c); });
  }
  const lid = new Set(lids);
  const all = { pos: m.pos, idx };
  if (volume(all) < 0) for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
  const mesh = new Mesh({ numProp: 3, vertProperties: new Float32Array(m.pos), triVerts: new Uint32Array(idx), faceID: Uint32Array.from({ length: idx.length / 3 }, (_, t) => k * ONE + (lid.has(t) ? CAP + t : t)) });
  mesh.merge();
  const s = new Manifold(mesh);
  if (s.status() !== 'NoError' && s.status() !== 0) throw new Error('not a closed surface: ' + s.status());
  return s;
}
// `list`: tubes, each { pos, idx }. Their union, without the ends' lids, rounded within `soft` mm of where they meet.
export function oneSolid(list, { soft = 6, edge = 1.6, rounds = 14, keep = () => false } = {}) {
  const u = Manifold.union(list.map(solid)).getMesh(), n = u.numProp, pos = [], idx = [], from = [];
  for (let i = 0; i < u.vertProperties.length; i += n) pos.push(u.vertProperties[i], u.vertProperties[i + 1], u.vertProperties[i + 2]);
  for (let t = 0; t < u.triVerts.length; t += 3) if (u.faceID[t / 3] < CAP) { idx.push(u.triVerts[t], u.triVerts[t + 1], u.triVerts[t + 2]); from.push(Math.floor(u.faceID[t / 3] / ONE)); }
  // where two of them meet
  const at = (i) => V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), of = new Map(), crease = [];
  const key = (i) => [0, 1, 2].map((c) => Math.round(pos[i * 3 + c] * 1e3)).join();
  idx.forEach((v, c) => { const k = key(v); if (!of.has(k)) of.set(k, new Set()); of.get(k).add(from[Math.floor(c / 3)]); });
  for (let c = 0; c < idx.length; c += 3) for (let k = 0; k < 3; k++) { const a = idx[c + k], b = idx[c + ((k + 1) % 3)]; if (of.get(key(a)).size > 1 && of.get(key(b)).size > 1) for (const f of [0, 0.25, 0.5, 0.75]) crease.push(at(a).lerp(at(b), f)); }
  const far = (p) => crease.reduce((s, q) => Math.min(s, q.distanceToSquared(p)), Infinity) ** 0.5;
  let m = coarser({ pos, idx }, (c) => (far(c) < soft + 2 ? edge * 0.6 : 0));
  m = coarser(finer(m, (c) => (far(c) < soft + 2 ? edge : Infinity)), (c) => (far(c) < soft + 2 ? edge * 0.45 : 0));
  m = evened(m, (p, i) => (keep(p, i) ? 0 : 0.9 * smooth(soft, 0, far(p))), rounds);
  return Object.assign(m, { crease });
}

// ---------------------------------------------------------------- an opening's rim, and the veins on it
// The chambers' openings are cut flat in the drawing: their rims are flat bands of faces that look outward.
// `chamber`: its walls as a mesh; `from`: a point near the opening; `out`: roughly the way out of it. Gives the
// middle, the way out, and by angle the outer edge of the band.
const NR = 48;
export function rimOf(chamber, from, out, reach = 12) {
  const wall = chamber.tree || (chamber.tree = tree(chamber)), band = [];
  const across = (c, e) => { const r = []; for (const x of wall.raycast(new Ray(c, e), DoubleSide).map((h) => h.distance).sort((m, n) => m - n)) if (!r.length || x - r.at(-1) > 0.15) r.push(x); return r; };
  const place = (o, a, r, h) => o.c.clone().addScaledVector(o.e1, r * Math.cos(a)).addScaledVector(o.e2, r * Math.sin(a)).addScaledVector(o.d, h);
  const axes = (d) => { const e1 = d.clone().cross(Math.abs(d.x) < 0.8 ? V(1, 0, 0) : V(0, 1, 0)).normalize(); return { d, e1, e2: d.clone().cross(e1) }; };
  if (reach === 0) { // a thin rim, with no flat band to find: the way out is given, and the edge is where the wall ends
    const o = { c: from.clone(), ...axes(out.clone().normalize()) };
    o.rim = Array.from({ length: NR }, (_, j) => {
      const a = (j / NR) * 2 * Math.PI, e = place(o, a, 1, 0).sub(o.c);
      let top = null;
      for (let h = -5; h < 5; h += 0.1) { const r = across(o.c.clone().addScaledVector(o.d, h), e); if (r.length > 1 && r[0] < 16) top = { a, h, inner: r[0], r: r[1] }; else if (top) break; }
      return top;
    });
    o.place = (a, r, h) => place(o, a, r, h);
    return o;
  }
  for (let t = 0; t < chamber.idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => P(chamber, chamber.idx[t + k])), n = b.clone().sub(a).cross(c.clone().sub(a)), size = n.length() / 2, mid = a.add(b).add(c).divideScalar(3);
    if (size > 1e-4 && mid.distanceTo(from) < reach) band.push({ n: n.normalize(), size, mid });
  }
  // the plane most of those faces share
  let best = null;
  for (const f of band) {
    if (f.n.dot(out) < 0.85) continue;
    const l = band.filter((g) => g.n.dot(f.n) > 0.97 && Math.abs(g.mid.clone().sub(f.mid).dot(f.n)) < 0.35), size = l.reduce((s, g) => s + g.size, 0);
    if (!best || size > best.size) best = { l, size };
  }
  if (!best) return null;
  const mean = (l, of) => l.reduce((s, g) => s.addScaledVector(of(g), g.size), V(0, 0, 0)).divideScalar(l.reduce((s, g) => s + g.size, 0));
  const d = mean(best.l, (g) => g.n).normalize();
  const o = { c: mean(best.l, (g) => g.mid), ...axes(d), size: best.size };
  o.place = (a, r, h) => place(o, a, r, h);
  for (let round = 0; round < 4; round++) {
    o.rim = Array.from({ length: NR }, (_, j) => {
      const a = (j / NR) * 2 * Math.PI, r = across(place(o, a, 0, -0.45), place(o, a, 1, 0).sub(o.c));
      return r.length > 1 ? { a, h: 0, inner: r[0], r: r[1] } : null;
    });
    const l = o.rim.filter(Boolean);
    if (l.length < NR * 0.8) return null;
    if (round < 3) o.c = l.reduce((s, x) => s.add(place(o, x.a, x.r, 0)), V(0, 0, 0)).divideScalar(l.length);
  }
  return o;
}
// What of a tube lies beyond the plane through `c` across `d`.
export function beyond(m, c, d) {
  const h = Array.from({ length: count(m) }, (_, i) => P(m, i).sub(c).dot(d)), out = { pos: [...m.pos], idx: [] }, made = new Map();
  const cut = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (!made.has(k)) made.set(k, add(out, P(m, a).lerp(P(m, b), h[a] / (h[a] - h[b])))); return made.get(k); };
  for (let t = 0; t < m.idx.length; t += 3) {
    const v = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], l = [];
    for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3]; if (h[a] >= 0) l.push(a); if ((h[a] >= 0) !== (h[b] >= 0)) l.push(cut(a, b)); }
    for (let k = 2; k < l.length; k++) out.idx.push(l[0], l[k - 1], l[k]);
  }
  return tidy(out);
}
// A tube cut across at each of `cuts` (a point on its axis, the way along it, how wide it is there): the corners as one list,
// those of a cut shared by both its sides, and the faces by piece.
export function divided(m, cuts) {
  m = tidy(m);
  const seam = new Set();
  for (const { c, n, r } of cuts) {
    const h = Array.from({ length: count(m) }, (_, i) => { const x = P(m, i).sub(c).dot(n); return Math.abs(x) < 0.05 ? 0 : x; }), made = new Map(), idx = [];
    const mid = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (!made.has(k)) { const v = add(m, P(m, a).lerp(P(m, b), h[a] / (h[a] - h[b]))); made.set(k, v); seam.add(v); } return made.get(k); };
    for (let t = 0; t < m.idx.length; t += 3) {
      const v = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], near = v.every((i) => P(m, i).distanceTo(c) < r * 1.7);
      if (near) for (const i of v) if (h[i] === 0) seam.add(i);
      if (!near || v.every((i) => h[i] >= 0) || v.every((i) => h[i] <= 0)) { idx.push(...v); continue; }
      for (const s of [1, -1]) { const l = []; for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3]; if (h[a] * s >= 0) l.push(a); if (h[a] * h[b] < 0) l.push(mid(a, b)); } for (let k = 2; k < l.length; k++) idx.push(l[0], l[k - 1], l[k]); }
    }
    m.idx = idx;
  }
  // faces that meet along an edge which is not on a cut belong together
  const up = Int32Array.from({ length: m.idx.length / 3 }, (_, i) => i), root = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; }, E = new Map(), by = new Map();
  for (let t = 0; t < m.idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = m.idx[t + k], b = m.idx[t + ((k + 1) % 3)], e = a < b ? a + '_' + b : b + '_' + a; if (seam.has(a) && seam.has(b)) continue; if (E.has(e)) up[root(t / 3)] = root(E.get(e)); else E.set(e, t / 3); }
  for (let t = 0; t < m.idx.length; t += 3) { const k = root(t / 3); if (!by.has(k)) by.set(k, []); by.get(k).push(m.idx[t], m.idx[t + 1], m.idx[t + 2]); }
  return { pos: m.pos, idx: m.idx, parts: [...by.values()] };
}
// Two tubes with a stretch missing between them, joined by a new one: from the end of `a` nearest `b` to the end of `b` nearest `a`,
// narrowing from the one's width to the other's.
export function bridged(a, b, steps = 6) {
  [a, b] = [tidy(a), tidy(b)];
  let best = null;
  for (const k of ends(a)) for (const l of ends(b)) { const d = middle(a, k).distanceTo(middle(b, l)); if (!best || d < best.d) best = { d, k, l }; }
  const A = best.k.map((i) => P(a, i)), ca = middle(a, best.k), cb = middle(b, best.l), loop = best.l.map((i) => P(b, i)).reverse(), n = A.length; // (the two ends run opposite ways round)
  const at = [0]; loop.forEach((p, i) => at.push(at[i] + p.distanceTo(loop[(i + 1) % loop.length])));
  const round = (s) => { const x = (((s % 1) + 1) % 1) * at.at(-1); let i = 0; while (at[i + 1] < x) i++; return loop[i].clone().lerp(loop[(i + 1) % loop.length], (x - at[i]) / (at[i + 1] - at[i])); };
  let turn = null;
  for (let q = 0; q < 72; q++) { const l = A.map((_, i) => round(q / 72 + i / n)), d = l.reduce((s, p, i) => s + p.clone().sub(cb).distanceTo(A[i].clone().sub(ca)), 0); if (!turn || d < turn.d) turn = { d, l }; }
  // the middle line leaves each end the way its tube runs there
  const way = (m, c, near) => { const v = V(0, 0, 0); for (let i = 0; i < count(m); i++) { const p = P(m, i); if (p.distanceTo(c) < near) v.add(p.sub(c)); } return v.normalize(); };
  const ta = way(a, ca, 14).multiplyScalar(-best.d), tb = way(b, cb, 12).multiplyScalar(best.d), m = { pos: [], idx: [] };
  for (let s = 0; s <= steps; s++) { const t = s / steps, t2 = t * t, t3 = t2 * t, c = ca.clone().multiplyScalar(2 * t3 - 3 * t2 + 1).addScaledVector(ta, t3 - 2 * t2 + t).addScaledVector(cb, 3 * t2 - 2 * t3).addScaledVector(tb, t3 - t2); A.forEach((p, i) => add(m, s === 0 ? p : s === steps ? turn.l[i] : p.clone().sub(ca).lerp(turn.l[i].clone().sub(cb), t).add(c))); }
  for (let s = 0; s < steps; s++) for (let i = 0; i < n; i++) { const p = s * n + i, q = s * n + ((i + 1) % n); m.idx.push(q, p, p + n, q, p + n, q + n); }
  return joined([a, m, b]);
}
// A round tube from a drawing with few corners: more of them, and the edges between them evened out.
export const rounder = (m, edge = 4, rounds = 6) => evened(finer(tidy(m), () => edge), () => 1, rounds);
// The veins of one opening (`rim`, from rimOf) carried down onto its rim: from the rim's outer edge a funnel, `high` mm
// of it, narrows to the veins, which are cut off there and made one surface with it. Veins the drawing leaves lying in the
// opening are first moved out along it until each shows `show` mm. `foot`: how far below the rim it goes; `lap`: how far outside the wall's
// face (below 0: inside it).
export function onRim(rim, veins, { high = 5, show = 0, foot: deep = 0.35, lap = -0.12 } = {}) {
  const { c, d, e1, e2 } = rim, up = (p) => p.clone().sub(c).dot(d), flat = (p) => { const q = p.clone().sub(c); return [q.dot(e1), q.dot(e2)]; };
  const top = Math.max(...rim.rim.filter(Boolean).map((x) => x.h)), least = Math.min(...veins.map((m) => Math.max(...ends(m).map((l) => up(middle(m, l)))))), slide = Math.max(0, show - least);
  veins = veins.map((m) => { const l = tidy(m); for (let i = 0; i < count(l); i++) put(l, i, P(l, i).addScaledVector(d, slide)); return l; });
  const H = top + high, at = c.clone().addScaledVector(d, H), far = veins.map((m) => beyond(m, at.clone().addScaledVector(d, -0.4), d));
  // the outline round the veins where they come out of the funnel: the hull of their sections there
  const sec = veins.flatMap((m) => { const l = beyond(m, at, d); return rims(l).map(([a]) => P(l, a)).filter((p) => Math.abs(up(p) - H) < 1e-3).map(flat); });
  const mid = [0, 1].map((k) => (Math.min(...sec.map((q) => q[k])) + Math.max(...sec.map((q) => q[k]))) / 2);
  const hull = []; { const s = sec.sort((p, q) => p[0] - q[0] || p[1] - q[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); for (const list of [s, [...s].reverse()]) { const l = []; for (const q of list) { while (l.length > 1 && turn(l.at(-2), l.at(-1), q) <= 0) l.pop(); l.push(q); } l.pop(); hull.push(...l); } }
  const reach = (a) => { let r = 0; const u = [Math.cos(a), Math.sin(a)]; hull.forEach((p, i) => { const q = hull[(i + 1) % hull.length], A = [p[0] - mid[0], p[1] - mid[1]], B = [q[0] - p[0], q[1] - p[1]], den = u[0] * B[1] - u[1] * B[0]; if (Math.abs(den) < 1e-9) return; const t = (A[0] * B[1] - A[1] * B[0]) / den, s = (A[0] * u[1] - A[1] * u[0]) / den; if (t > 0 && s >= -1e-6 && s <= 1 + 1e-6) r = Math.max(r, t); }); return r; };
  // the rim's edge, evened out a little, just inside the wall
  const known = rim.rim.map((x, j) => x || [...Array(NR).keys()].map((k) => rim.rim[(j + (k % 2 ? 1 : -1) * Math.ceil(k / 2) + NR) % NR]).find(Boolean));
  let foot = known.map((x) => [x.r + lap, x.h - deep]);
  for (let r = 0; r < 2; r++) foot = foot.map((x, j) => [0, 1].map((k) => (foot[(j + NR - 1) % NR][k] + 2 * x[k] + foot[(j + 1) % NR][k]) / 4));
  const LAYERS = 5, f = { pos: [], idx: [] };
  for (let l = 0; l <= LAYERS; l++) for (let j = 0; j < NR; j++) {
    const a = (j / NR) * 2 * Math.PI, t = l / LAYERS, w = t * t * (3 - 2 * t), R = reach(a) - 0.05, x0 = [foot[j][0] * Math.cos(a), foot[j][0] * Math.sin(a)], x1 = [mid[0] + R * Math.cos(a), mid[1] + R * Math.sin(a)];
    add(f, c.clone().addScaledVector(e1, x0[0] + (x1[0] - x0[0]) * w).addScaledVector(e2, x0[1] + (x1[1] - x0[1]) * w).addScaledVector(d, foot[j][1] + (H - foot[j][1]) * t));
  }
  for (let l = 0; l < LAYERS; l++) for (let j = 0; j < NR; j++) { const a = l * NR + j, b = l * NR + ((j + 1) % NR); f.idx.push(a, b, b + NR, a, b + NR, a + NR); }
  const lid = add(f, c.clone().addScaledVector(e1, mid[0]).addScaledVector(e2, mid[1]).addScaledVector(d, H));
  for (let j = 0; j < NR; j++) f.idx.push(LAYERS * NR + j, LAYERS * NR + ((j + 1) % NR), lid);
  for (const m of far) m.inner = (p) => up(p) < H + 0.5;
  const all = oneSolid([f, ...far], { soft: 4, edge: 2, rounds: 10, keep: (p) => up(p) < top + 0.4 });
  return Object.assign(all, { slide });
}

// ---------------------------------------------------------------- what lies inside each other, moved apart
// A closed tube, to tell what is inside it: { deep(v) } gives how far a point must go to be out of it (below 0: it is out
// already, and this far off) and which way.
export function solidOf(m) {
  const w = tidy(m), idx = [...w.idx];
  for (const l of ends(w)) { const c = add(w, middle(w, l)); l.forEach((a, i) => idx.push(l[(i + 1) % l.length], a, c)); }
  const t = tree({ pos: w.pos, idx }), rays = [V(0.31, 0.77, 0.55), V(-0.62, 0.21, 0.75), V(0.12, -0.93, -0.35)].map((d) => d.normalize());
  const hit = {};
  return {
    corners: Array.from({ length: count(m) }, (_, i) => P(m, i)),
    deep(v, within = Infinity) {
      if (!t.closestPointToPoint(v, hit, 0, within)) return null;
      const d = hit.distance, q = hit.point.clone();
      let odd = 0;
      for (const r of rays) { const h = []; for (const x of t.raycast(new Ray(v, r), DoubleSide).map((y) => y.distance).sort((a, b) => a - b)) if (!h.length || x - h.at(-1) > 1e-4) h.push(x); odd += h.length % 2; }
      const inside = odd > 1;
      return { by: inside ? d : -d, way: (inside ? q.sub(v) : v.clone().sub(q)).normalize() };
    },
  };
}
// Everything in `soft` ({ pos, nor?, push }: corners, their normals, which of them count) is moved off the solids of
// `hard` until it is `clear` mm out of them. It moves as one piece of soft stuff would: what lies beside the place that is pushed
// goes along, less and less over `reach` mm, so what touched, or was one surface, still does and is. `hold(point)`: 0 where
// nothing may move, up to 1.
export function apart(soft, hard, { clear = 0.6, reach = 12, hold = () => 1, rounds = 30 } = {}) {
  const STEP = 0.05, points = [], push = [], frames = [];
  for (const s of soft) for (let i = 0; i < count(s); i++) {
    const v = P(s, i);
    points.push(v); push.push(s.push ? s.push(v) : 1);
    // (a normal goes along as two short steps across it)
    if (s.nor) { const n = V(s.nor[i * 3], s.nor[i * 3 + 1], s.nor[i * 3 + 2]), a = n.clone().cross(Math.abs(n.x) < 0.8 ? V(1, 0, 0) : V(0, 1, 0)).normalize(), b = n.clone().cross(a); frames.push([v.clone().addScaledVector(a, STEP), v.clone().addScaledVector(b, STEP)]); } else frames.push(null);
  }
  const was = points.map((v) => v.clone()), held = was.map(hold);
  // a large face can be in where none of its corners is: the middles of the long edges, and of the faces, are looked at too
  const between = [];
  soft.reduce((o, s) => {
    for (let t = 0; t < s.idx.length; t += 3) {
      const v = [0, 1, 2].map((k) => s.idx[t + k] + o), long = Math.max(...v.map((a, k) => points[a].distanceTo(points[v[(k + 1) % 3]])));
      if (long < 3 || v.some((a) => push[a] <= 0 || held[a] < 0.05)) continue;
      between.push(v, ...v.map((a, k) => [a, v[(k + 1) % 3]]));
    }
    return o + count(s);
  }, 0);
  let first = 0, left = 0, r = 0;
  for (; r < rounds; r++) {
    // the points still inside, one for each 1.5 mm of space: the deepest there
    const cell = new Map();
    left = 0;
    const look = (v, w) => {
      if (w < 0.05) return;
      for (const h of hard) {
        const d = h.deep(v, reach);
        if (!d || d.by + clear <= 0.03) continue;
        const need = (d.by + clear) * w, k = [v.x, v.y, v.z].map((x) => Math.floor(x / 1.5)).join();
        left = Math.max(left, need);
        if (!cell.has(k) || cell.get(k).need < need) cell.set(k, { v: v.clone(), need, go: d.way.clone().multiplyScalar(need * 0.6) });
      }
    };
    points.forEach((v, i) => push[i] > 0 && look(v, held[i]));
    for (const l of between) look(l.reduce((s, i) => s.add(points[i]), V(0, 0, 0)).divideScalar(l.length), Math.min(...l.map((i) => held[i])));
    // and the other way about: a corner of the solids inside one of the soft tubes
    let from0 = 0;
    for (const s of soft) {
      const n = count(s), o = from0;
      from0 += n;
      if (!s.tube) continue;
      const now = solidOf({ pos: points.slice(o, o + n).flatMap((v) => v.toArray()), idx: s.idx });
      for (const h of hard) for (const u of h.corners) {
        const w = hold(u), d = w < 0.05 ? null : now.deep(u, reach);
        if (!d || d.by <= 0.03) continue;
        const need = (d.by + clear) * w, k = 'in' + [u.x, u.y, u.z].map((x) => Math.floor(x / 1.5)).join();
        left = Math.max(left, need);
        if (!cell.has(k) || cell.get(k).need < need) cell.set(k, { v: u.clone(), need, go: d.way.clone().multiplyScalar(-need * 0.6) });
      }
    }
    if (!r) first = left;
    if (!cell.size || left < 0.1) break;
    const from = [...cell.values()], S = reach / 3;
    const go = (v) => {
      let sum = 0, near = Infinity;
      const d = V(0, 0, 0);
      for (const f of from) { const q = f.v.distanceToSquared(v); near = Math.min(near, q); const w = Math.exp(-q / (S * S)); sum += w; d.addScaledVector(f.go, w); }
      return near > reach * reach ? null : d.multiplyScalar((1 - smooth(0, reach, Math.sqrt(near))) / Math.max(sum, 1e-12));
    };
    points.forEach((v, i) => { if (!held[i]) return; const d = go(v); if (!d) return; v.addScaledVector(d, held[i]); if (frames[i]) for (const f of frames[i]) { const e = go(f); if (e) f.addScaledVector(e, held[i]); } });
  }
  let k = 0, most = 0, moved = [];
  for (const s of soft) {
    let any = 0;
    for (let i = 0; i < count(s); i++, k++) {
      const d = points[k].distanceTo(was[k]);
      any = Math.max(any, d);
      if (d < 1e-3) continue;
      put(s, i, points[k]);
      if (frames[k]) { const n = frames[k][0].clone().sub(points[k]).cross(frames[k][1].clone().sub(points[k])).normalize(); [s.nor[i * 3], s.nor[i * 3 + 1], s.nor[i * 3 + 2]] = n.toArray(); }
    }
    most = Math.max(most, any); moved.push(any);
  }
  return { first, left, rounds: r, most, moved };
}

// An upright tube too stiff to be pressed in: moved aside slice by slice, level by level, until none of `corners` is inside it.
// It does not go into `also`: those count for more. `hold(point)`: 0 where it must stay. `felt`: over how many mm up and down a push is felt.
export function bent(m, corners, { also = [], clear = 0.5, felt = 20, hold = () => 1, rounds = 40 } = {}) {
  const was = [...m.pos], all = [...corners.map((v) => ({ v, much: 1 })), ...also.map((v) => ({ v, much: 25 }))];
  let r = 0, left = 0, rest = 0;
  for (; r < rounds; r++) {
    const s = solidOf(m), go = [];
    left = rest = 0;
    for (const { v: u, much } of all) {
      if (hold(u) < 0.05) continue;
      const d = s.deep(u, 25), by = d ? d.by + clear : 0;
      if (by <= 0.03) continue;
      if (much > 1) rest = Math.max(rest, d.by); else left = Math.max(left, d.by);
      const way = V(-d.way.x, -d.way.y, 0);
      if (way.length() > 0.2) go.push({ z: u.z, w: by * by * much, way: way.normalize().multiplyScalar(by) });
    }
    if (!go.length) break;
    for (let i = 0; i < count(m); i++) {
      const v = P(m, i), d = V(0, 0, 0);
      let w = 0, near = 0;
      for (const g of go) { const f = Math.exp(-(((v.z - g.z) / felt) ** 2)), k = f * g.w; near = Math.max(near, f); w += k; d.addScaledVector(g.way, k); }
      if (w > 1e-9) put(m, i, v.addScaledVector(d, (0.4 * near * hold(v)) / w));
    }
  }
  let most = 0;
  for (let i = 0; i < m.pos.length; i += 3) most = Math.max(most, Math.hypot(m.pos[i] - was[i], m.pos[i + 1] - was[i + 1], m.pos[i + 2] - was[i + 2]));
  return { left, rest, rounds: r, most };
}

// ---------------------------------------------------------------- this heart's own places
// Where the veins come in: a point in each opening, and the way out of it (mm, as in the files).
export const OPENINGS = { upperCava: [V(-15.4, -115, 1289.4), V(0, 0.01, 1)], lowerCava: [V(-15.3, -114.8, 1193.9), V(0, 0, -1)] };
// The veins from the lungs, on the left atrium's four openings: two to an opening but for the right upper one. (The third of
// the left upper ones, a stub that lies inside its neighbour, is left out.)
const LUNG = [[V(44.9, -75.7, 1240), V(1, -0.1, -0.1), [0, 1]], [V(45, -88, 1265), V(1, 0, 0), [3, 4]], [V(-22, -73, 1241), V(-1, 0, 0), [5, 6]], [V(-22.4, -87.6, 1257.5), V(-1, -0.2, 0), [7]]];
export function lungVeins(m, atrium) {
  const pv = pieces(tidy(m));
  return joined(LUNG.map(([near, way, list]) => {
    const l = onRim(rimOf(atrium, near, way.clone().normalize(), 9), list.map((k) => pv[k]), { show: list.length > 1 ? 9 : 0 });
    if (process.env.SHOW) console.log('veins', list.join('+'), 'moved out by', l.slide.toFixed(1), 'mm');
    return l;
  }));
}
// An outlet valve's three pockets, the way the blood goes (`up`), and the point where the three rims meet.
export const piecesOf = (p) => {
  const up = Int32Array.from({ length: count(p) }, (_, i) => i), root = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let i = 0; i < p.idx.length; i += 3) { up[root(p.idx[i])] = root(p.idx[i + 1]); up[root(p.idx[i + 1])] = root(p.idx[i + 2]); }
  const by = new Map();
  for (let i = 0; i < count(p); i++) { const r = root(i); if (!by.has(r)) by.set(r, []); by.get(r).push(i); }
  return [...by.values()].filter((l) => l.length > 20);
};
export function outletOf(p, toward) {
  const list = piecesOf(p), mids = list.map((l) => l.reduce((s, i) => s.add(P(p, i)), V(0, 0, 0)).divideScalar(l.length));
  const up = mids[1].clone().sub(mids[0]).cross(mids[2].clone().sub(mids[0])).normalize();
  if (up.dot(toward.clone().sub(mids[0])) < 0) up.negate();
  const rim = list.map((l) => { const h = l.map((i) => P(p, i).dot(up)), top = Math.max(...h); return l.filter((_, k) => h[k] > top - 5); });
  let mid = null, best = Infinity;
  for (const i of rim.flat()) { const v = P(p, i), d = Math.max(...rim.map((l) => Math.min(...l.map((j) => P(p, j).distanceTo(v))))); if (d < best) { best = d; mid = v; } }
  const e1 = up.clone().cross(V(1, 0, 0)).normalize(), e2 = up.clone().cross(e1);
  const pol = (v) => { const d = v.clone().sub(mid), x = d.dot(e1), z = d.dot(e2); return { r: Math.hypot(x, z), a: Math.atan2(z, x), h: d.dot(up) }; };
  const place = (a, r, h) => mid.clone().addScaledVector(e1, r * Math.cos(a)).addScaledVector(e2, r * Math.sin(a)).addScaledVector(up, h);
  return { list, mids, up, mid, best, e1, e2, pol, place };
}
// How free a point is of an outlet valve (`O`, from outletOf), where the heart's own walls hold the artery: 0 below `a` mm
// along the way out, 1 above `b`, and 1 anywhere far beside it.
export const offRoot = (O, v, a, b) => { const d = v.clone().sub(O.mid), h = d.dot(O.up); return Math.max(smooth(a, b, h), smooth(18, 26, d.addScaledVector(O.up, -h).length())); };
