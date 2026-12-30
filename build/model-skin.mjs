// Shared by build-bronchiole.mjs and build-alveoli.mjs: what it takes to make a model's skin from a rule that
// says, for any point, how far outside the model it is (below zero: inside). The skin is found on a grid
// (surface nets), its corners are then moved onto the surface itself, the creases are shaded once, and the
// meshes are packed as the other insides' files are (mesh-pack.mjs). Millimetres throughout.
import { BufferGeometry, BufferAttribute, Vector3, Ray, DoubleSide } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { MeshoptEncoder } from 'meshoptimizer';

export function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const V = (x, y, z) => new Vector3(x, y, z);

// ---------------------------------------------------------------- the middle lines
// A line of points along curves joined end to end, each with the way it runs, a frame across it that does not
// twist, how far along it is, and the tube's radius there. With `from` ({ u, s }) it carries on from another
// line's end: its frame starts as that one's (`u`) and it counts on from there (`s`).
// A line of points along curves joined end to end, each with the way it runs, a frame across it that does not
// twist, how far along it is, and the tube's radius there.
export function line(beziers, radii, per = 40, from = null) {
  const pts = [];
  beziers.forEach(([a, b, c, d], k) => { for (let i = k ? 1 : 0; i <= per; i++) { const t = i / per, u = 1 - t; pts.push(a.clone().multiplyScalar(u * u * u).addScaledVector(b, 3 * u * u * t).addScaledVector(c, 3 * u * t * t).addScaledVector(d, t * t * t)); } });
  const n = pts.length, tan = pts.map((p, i) => pts[Math.min(i + 1, n - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize()), s = [from ? from.s : 0];
  for (let i = 1; i < n; i++) s.push(s[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const up = from ? from.u : V(0, 1, 0), u = [up.clone().addScaledVector(tan[0], -up.dot(tan[0])).normalize()];
  for (let i = 1; i < n; i++) u.push(u[i - 1].clone().addScaledVector(tan[i], -u[i - 1].dot(tan[i])).normalize());
  const v = u.map((x, i) => tan[i].clone().cross(x)), long = s[n - 1] - s[0];
  const r = s.map((x) => { const f = (x - s[0]) / long, k = Math.min(radii.length - 2, Math.floor(f * (radii.length - 1))), g = f * (radii.length - 1) - k; return radii[k] + (radii[k + 1] - radii[k]) * g; });
  return { pts, tan, u, v, s, r, long, n };
}

// Where a point is by a line: the nearest place on it, how far that is along, how far off, and the angle round.
// Where a point is by a line: the nearest place on it, how far that is along, how far off, and the angle round.
const tmp = V(0, 0, 0), tmp2 = V(0, 0, 0);
export function by(l, p) {
  let best = 1e9, bi = 0, bt = 0;
  for (let i = 0; i + 1 < l.n; i++) {
    const a = l.pts[i], b = l.pts[i + 1], ab = tmp.subVectors(b, a), t = Math.max(0, Math.min(1, tmp2.subVectors(p, a).dot(ab) / ab.lengthSq())), d = tmp2.copy(a).addScaledVector(ab, t).distanceToSquared(p);
    if (d < best) { best = d; bi = i; bt = t; }
  }
  const at = l.pts[bi].clone().lerp(l.pts[bi + 1], bt), off = p.clone().sub(at), u = l.u[bi].clone().lerp(l.u[bi + 1], bt), v = l.v[bi].clone().lerp(l.v[bi + 1], bt);
  return { dist: Math.sqrt(best), s: l.s[bi] + (l.s[bi + 1] - l.s[bi]) * bt, r: l.r[bi] + (l.r[bi + 1] - l.r[bi]) * bt, turn: Math.atan2(off.dot(v), off.dot(u)), i: bi, t: bt };
}

// ---------------------------------------------------------------- the skin, on a grid
// `field(p)`: below zero inside. `lo`, `hi`: the box to look in; `STEP`: the grid; `reach`: how far the field may
// be off the true distance (blocks further than that from the skin are passed over); `beyond(p)`: places where
// no corner is wanted (past a cut). Gives the corners and the faces of four.
export function nets(field, lo, hi, STEP, reach, beyond = () => false) {
  const N = [0, 1, 2].map((k) => Math.ceil((hi.getComponent(k) - lo.getComponent(k)) / STEP) + 1), at = (x, y, z) => x + N[0] * (y + N[1] * z);
  const grid = new Float32Array(N[0] * N[1] * N[2]).fill(NaN), BLOCK = 4;
  const P = (x, y, z) => V(lo.x + x * STEP, lo.y + y * STEP, lo.z + z * STEP);
  for (let bz = 0; bz < N[2]; bz += BLOCK) for (let by2 = 0; by2 < N[1]; by2 += BLOCK) for (let bx = 0; bx < N[0]; bx += BLOCK) {
    // (only near the skin: a block whose middle is far from it is passed over)
    if (Math.abs(field(P(bx + BLOCK / 2, by2 + BLOCK / 2, bz + BLOCK / 2))) > STEP * BLOCK * 1.2 + reach) continue;
    for (let z = bz; z < Math.min(N[2], bz + BLOCK + 1); z++) for (let y = by2; y < Math.min(N[1], by2 + BLOCK + 1); y++) for (let x = bx; x < Math.min(N[0], bx + BLOCK + 1); x++) if (Number.isNaN(grid[at(x, y, z)])) grid[at(x, y, z)] = field(P(x, y, z));
  }
  // Surface nets: a corner in every cell the skin passes through, at the middle of where it crosses the cell's edges;
  // a face of four across every edge of the grid that it crosses.
  const cellAt = new Map(), pos = [], quads = [];
  const CORNERS = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let z = 0; z + 1 < N[2]; z++) for (let y = 0; y + 1 < N[1]; y++) for (let x = 0; x + 1 < N[0]; x++) {
    const f = CORNERS.map(([a, b, c]) => grid[at(x + a, y + b, z + c)]);
    if (f.some(Number.isNaN) || f.every((q) => q < 0) || f.every((q) => q >= 0)) continue;
    const c = V(0, 0, 0); let k = 0;
    for (const [a, b] of EDGES) if ((f[a] < 0) !== (f[b] < 0)) { const t = f[a] / (f[a] - f[b]); c.add(V(CORNERS[a][0] + (CORNERS[b][0] - CORNERS[a][0]) * t, CORNERS[a][1] + (CORNERS[b][1] - CORNERS[a][1]) * t, CORNERS[a][2] + (CORNERS[b][2] - CORNERS[a][2]) * t)); k++; }
    c.divideScalar(k).add(V(x, y, z)).multiplyScalar(STEP).add(lo);
    if (beyond(c)) continue;
    cellAt.set(at(x, y, z), pos.length); pos.push(c);
  }
  for (let z = 1; z + 1 < N[2]; z++) for (let y = 1; y + 1 < N[1]; y++) for (let x = 1; x + 1 < N[0]; x++) {
    const f0 = grid[at(x, y, z)];
    if (Number.isNaN(f0)) continue;
    for (const [axis, d, e] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]]]) {
      const f1 = grid[at(x + axis[0], y + axis[1], z + axis[2])];
      if (Number.isNaN(f1) || (f0 < 0) === (f1 < 0)) continue;
      const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => cellAt.get(at(x - d[0] * i - e[0] * j, y - d[1] * i - e[1] * j, z - d[2] * i - e[2] * j)));
      if (q.some((v) => v === undefined)) continue;
      quads.push(f0 < 0 ? q : q.reverse());
    }
  }
  return { pos, quads, N };
}
// The way the field rises at a point.
export const slopeOf = (field, STEP) => (p, h = STEP * 0.4) => V(field(V(p.x + h, p.y, p.z)) - field(V(p.x - h, p.y, p.z)), field(V(p.x, p.y + h, p.z)) - field(V(p.x, p.y - h, p.z)), field(V(p.x, p.y, p.z + h)) - field(V(p.x, p.y, p.z - h))).divideScalar(2 * h);

// ---------------------------------------------------------------- the parts
// A part of the model: `p` the corners (vectors), `idx` the faces of three, `normals` (or none: then from the faces),
// `across` (or none) a number for each corner; `more` (or none) four bytes for each corner. Put on `meshes`.
export const partsOn = (meshes) => function part(base, kind, p, idx, normals, across, more) {
  const used = new Map(), P2 = [], N2 = [], A2 = [], M2 = [], I = [];
  for (const v of idx) { if (!used.has(v)) { used.set(v, P2.length / 3); P2.push(p[v].x, p[v].y, p[v].z); if (normals) N2.push(normals[v].x, normals[v].y, normals[v].z); if (across) A2.push(across[v]); if (more) M2.push(...more[v]); } I.push(used.get(v)); }
  const m = { base, kind, pos: new Float32Array(P2), idx: new Uint32Array(I), nor: normals ? new Float32Array(N2) : null, across: across ? Float32Array.from(A2) : null, more: more ? Uint8Array.from(M2) : null };
  if (!m.nor) { // worked out from the faces
    const n = new Float32Array(P2.length);
    for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t], I[t + 1], I[t + 2]].map((v) => V(P2[v * 3], P2[v * 3 + 1], P2[v * 3 + 2])), f = b.sub(a).cross(c.sub(a)); for (const v of [I[t], I[t + 1], I[t + 2]]) { n[v * 3] += f.x; n[v * 3 + 1] += f.y; n[v * 3 + 2] += f.z; } }
    for (let v = 0; v < n.length; v += 3) { const q = Math.hypot(n[v], n[v + 1], n[v + 2]) || 1; n[v] /= q; n[v + 1] /= q; n[v + 2] /= q; }
    m.nor = n;
  }
  meshes.push(m);
  return m;
};

// ---------------------------------------------------------------- the shade in the creases
// For every corner, how much of the half of space it faces is taken up by the model nearby: looks sent out
// from it, the share that meet something within `REACH`. Kept with the corner (`shade`), so that the page has
// only to darken by it. `inwardOf(m)`: whether a mesh faces the other way than its normals say.
export function shadeOf(meshes, inwardOf, LOOKS = 40, REACH = 0.34) {
  const all = { pos: [], idx: [] }; let base = 0;
  for (const m of meshes) { for (const x of m.pos) all.pos.push(x); for (const i of m.idx) all.idx.push(i + base); base += m.pos.length / 3; }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(all.pos), 3)); g.setIndex(new BufferAttribute(new Uint32Array(all.idx), 1));
  const bvh = new MeshBVH(g), rnd = mulberry(5), ray = new Ray();
  for (const m of meshes) {
    m.shade = new Float32Array(m.pos.length / 3);
    const inward = inwardOf(m);
    for (let v = 0; v < m.shade.length; v++) {
      const n = V(m.nor[v * 3], m.nor[v * 3 + 1], m.nor[v * 3 + 2]); if (inward) n.negate();
      const o = V(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]).addScaledVector(n, 0.004), a = Math.abs(n.x) < 0.8 ? V(1, 0, 0) : V(0, 1, 0), u = a.cross(n).normalize(), w = n.clone().cross(u);
      let met = 0;
      for (let k = 0; k < LOOKS; k++) {
        const r1 = rnd(), r2 = rnd() * 2 * Math.PI, sq = Math.sqrt(r1); // (more looks straight out than sideways)
        ray.origin.copy(o); ray.direction.copy(u).multiplyScalar(sq * Math.cos(r2)).addScaledVector(w, sq * Math.sin(r2)).addScaledVector(n, Math.sqrt(1 - r1)).normalize();
        const h = bvh.raycastFirst(ray, DoubleSide);
        if (h && h.distance < REACH) met += 1 - h.distance / REACH;
      }
      m.shade[v] = 1 - Math.min(1, (met / LOOKS) * (inward ? 0.9 : 1.6));
    }
  }
}

// ---------------------------------------------------------------- the file
// As the other insides' files (mesh-pack.mjs): positions of 16 bits in the model's box, with the shade and how far
// across a ribbon in the fourth number of each; normals of 11 bits an axis; `x`, where a mesh has them, four more
// bytes a corner. In the model's own frame, in mm. Gives the box and the meshes' records.
export async function pack(meshes, group) {
  await MeshoptEncoder.ready;
  const box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (const m of meshes) for (let i = 0; i < m.pos.length; i++) { const k = i % 3; box[k] = Math.min(box[k], m.pos[i]); box[k + 3] = Math.max(box[k + 3], m.pos[i]); }
  const b64 = (bytes) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  const records = [];
  for (const m of meshes) {
    { // (the faces and the corners in an order that packs well)
      const [remap] = MeshoptEncoder.reorderMesh(m.idx, true, true), count = m.pos.length / 3, P2 = new Float32Array(count * 3), N2 = new Float32Array(count * 3), S2 = new Float32Array(count), A2 = m.across ? new Float32Array(count) : null, M2 = m.more ? new Uint8Array(count * 4) : null;
      for (let v = 0; v < count; v++) { const to = remap[v]; if (to === 0xffffffff) continue; for (let k = 0; k < 3; k++) { P2[to * 3 + k] = m.pos[v * 3 + k]; N2[to * 3 + k] = m.nor[v * 3 + k]; } S2[to] = m.shade[v]; if (A2) A2[to] = m.across[v]; if (M2) M2.set(m.more.subarray(v * 4, v * 4 + 4), to * 4); }
      Object.assign(m, { pos: P2, nor: N2, shade: S2, across: A2, more: M2 });
    }
    const n = m.pos.length / 3, q = new Uint16Array(n * 4), o = new Int16Array(n * 2);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) q[i * 4 + k] = Math.round(((m.pos[i * 3 + k] - box[k]) / (box[k + 3] - box[k])) * 65535);
      let [x, y, z] = m.nor.subarray(i * 3, i * 3 + 3); const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; z /= l;
      if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
      o[i * 2] = Math.round(x * 1023); o[i * 2 + 1] = Math.round(y * 1023);
    }
    const wide = n > 65535, ib = wide ? new Uint32Array(m.idx) : new Uint16Array(m.idx);
    // (the shade and how far across a ribbon, a byte each, in the fourth number)
    for (let i = 0; i < n; i++) q[i * 4 + 3] = (Math.round(m.shade[i] * 255) << 8) | Math.round(((m.across ? m.across[i] : -1) + 1) * 127.5);
    records.push({ id: m.base, name: m.base, base: m.base, side: '', group, kind: m.kind, shade: 1, vn: n, v: b64(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(q.buffer), n, 8)), n: b64(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(o.buffer), n, 4)), in: ib.length, iw: wide ? 4 : 2, i: b64(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(ib.buffer), ib.length, wide ? 4 : 2)), ...(m.more ? { x: b64(MeshoptEncoder.encodeVertexBuffer(m.more, n, 4)) } : {}) });
  }
  return { box, records };
}
