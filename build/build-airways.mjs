// The airways beyond the ones that were drawn: `npm run airways` reads public/inside-lungs.json and writes
// public/airways.json, which the page fetches once the lungs are open (src/body/airways.js).
//
// The source model stops at the branches of each segment, tubes of 2 to 3 mm. A lung goes on dividing for
// another ten generations or so, down to some 30,000 terminal bronchioles of about half a millimetre, each
// of which leads into one acinus. Those branches are GENERATED here, not scanned: grown into each lobe by
// the volume-filling rule of Tawhai and others (2000), which splits the room a branch has to supply in two
// and sends a daughter 40% of the way to the middle of each half, over and over. The lobes' shapes and the
// tubes the branches start from are the body's own; nothing crosses a fissure.
//
//   SEEDS=30000   how many acini (and so terminal bronchioles) the two lungs get
//   SHOW=1        prints the tree's measures by generation, to set against published ones
//   SVG=file.svg  a front view of the tree, for a look
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Vector3 } from 'three';
import { MeshoptEncoder } from 'meshoptimizer';
import { readLayer, windingFast, tree } from './overlaps.mjs';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const SEEDS = Number(process.env.SEEDS || 30000);
const REACH = 0.4; // of the way to the middle of the room it supplies (Tawhai and others, 2000)
const BEND = (60 * Math.PI) / 180; // a daughter turns no further than this from its parent (the same)
const SHORT = 1.0, LAST = [1.0, 2.2]; // mm: no branch shorter; a terminal bronchiole's length
const D_END = 0.5; // mm: the width of a terminal bronchiole
const UNIT = 0.02; // mm: the file's step

// A random number from a seed, the same on every run.
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rnd = mulberry(20261225);
const V = (a) => new Vector3(a[0], a[1], a[2]);

const parts = await readLayer('inside-lungs');
const lobes = parts.filter((p) => /^(left|right) (upper|middle|lower) lobe$/.test(p.base));
const spot = new Vector3();
// How deep a point lies in a lobe, in mm: below nothing, outside it.
const depth = (lobe, p) => { const d = tree(lobe).closestPointToPoint(spot.copy(p), {}).distance; return Math.abs(windingFast(lobe, p.x, p.y, p.z)) > 0.5 ? d : -d; };

// ---------------------------------------------------------------- the tubes that were drawn
// Each is a pipe open at both ends. Its middle line: its corners sorted by how far along the surface they
// are from the wider end, a few millimetres at a time.
function tubesOf(m) {
  const P = m.pos, n = P.length / 3, p = Array.from({ length: n }, (_, i) => i), root = (x) => { while (p[x] !== x) x = p[x] = p[p[x]]; return x; };
  for (let t = 0; t < m.idx.length; t += 3) { p[root(m.idx[t])] = root(m.idx[t + 1]); p[root(m.idx[t + 1])] = root(m.idx[t + 2]); }
  const own = new Map();
  for (let t = 0; t < m.idx.length; t += 3) { const r = root(m.idx[t]); if (!own.has(r)) own.set(r, []); own.get(r).push(m.idx[t], m.idx[t + 1], m.idx[t + 2]); }
  const out = [];
  for (const idx of own.values()) {
    const edges = new Map(), near = new Map(), put = (a, b) => { if (!near.has(a)) near.set(a, new Set()); near.get(a).add(b); };
    for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = idx[t + k], b = idx[t + ((k + 1) % 3)], e = Math.min(a, b) * 1e6 + Math.max(a, b); edges.set(e, (edges.get(e) || 0) + 1); put(a, b); put(b, a); }
    const rim = new Map(), link = (a, b) => { if (!rim.has(a)) rim.set(a, []); rim.get(a).push(b); }, seen = new Set(), ends = [];
    for (const [e, c] of edges) if (c === 1) { const a = Math.floor(e / 1e6), b = e % 1e6; link(a, b); link(b, a); }
    for (const s of rim.keys()) {
      if (seen.has(s)) continue;
      const ring = [], todo = [s];
      while (todo.length) { const x = todo.pop(); if (seen.has(x)) continue; seen.add(x); ring.push(x); todo.push(...rim.get(x)); }
      const c = new Vector3(); for (const v of ring) c.add(V(P.subarray(v * 3, v * 3 + 3))); c.divideScalar(ring.length);
      ends.push({ ring, c, r: ring.reduce((q, v) => q + c.distanceTo(V(P.subarray(v * 3, v * 3 + 3))), 0) / ring.length });
    }
    if (ends.length !== 2) continue;
    out.push({ m, idx: Uint32Array.from(idx), pos: P, ends, near });
  }
  return out;
}
const airways = parts.filter((p) => /bronch|^segments of|^trachea$/.test(p.base));
const tubes = airways.flatMap(tubesOf);
// Which end a tube starts from: the one that sits on another tube.
for (const t of tubes) {
  for (const e of t.ends) { e.gap = Infinity; for (const u of tubes) if (u !== t) e.gap = Math.min(e.gap, tree(u).closestPointToPoint(e.c, {}).distance); }
  const [a, b] = t.ends;
  if (Math.abs(a.gap - b.gap) > 2 ? b.gap < a.gap : b.r > a.r) t.ends.reverse();
  const P = t.pos, far = new Map(t.ends[0].ring.map((v) => [v, 0])), todo = [...far.keys()];
  const at = (v) => V(P.subarray(v * 3, v * 3 + 3));
  while (todo.length) { // (the shortest way along the edges, near enough: the tubes are small)
    const v = todo.shift(), d = far.get(v);
    for (const w of t.near.get(v)) { const e = d + at(v).distanceTo(at(w)); if (!far.has(w) || far.get(w) > e + 1e-6) { far.set(w, e); todo.push(w); } }
  }
  const long = Math.max(...far.values()), steps = Math.max(1, Math.round(long / 3)), line = [];
  for (let k = 0; k <= steps; k++) {
    const lo = ((k - 0.5) * long) / steps, hi = ((k + 0.5) * long) / steps, vs = [...far].filter(([, d]) => d >= lo && d < hi + 1e-6).map(([v]) => v);
    if (vs.length < 3) continue;
    const c = new Vector3(); for (const v of vs) c.add(at(v)); c.divideScalar(vs.length);
    line.push({ p: c, r: vs.reduce((q, v) => q + c.distanceTo(at(v)), 0) / vs.length });
  }
  line[0] = { p: t.ends[0].c, r: t.ends[0].r }; line[line.length - 1] = { p: t.ends[1].c, r: t.ends[1].r };
  // (A slice that the tube crosses at a slant reads too wide: no wider than what comes before it.)
  for (let k = 1; k < line.length; k++) line[k].r = Math.min(line[k].r, line[k - 1].r * 1.05);
  t.line = line;
  t.s = [0]; for (let k = 1; k < line.length; k++) t.s.push(t.s[k - 1] + line[k].p.distanceTo(line[k - 1].p));
  t.lobe = lobes.find((l) => t.m.base === 'segments of the ' + l.base) || null;
}
const along = (t, s) => { // the place, the way and the girth at `s` mm from its start
  let k = 1; while (k < t.s.length - 1 && t.s[k] < s) k++;
  const f = Math.max(0, Math.min(1, (s - t.s[k - 1]) / (t.s[k] - t.s[k - 1] || 1))), a = t.line[k - 1], b = t.line[k];
  return { p: a.p.clone().lerp(b.p, f), dir: b.p.clone().sub(a.p).normalize(), r: a.r + (b.r - a.r) * f };
};
// The generation of a tube at its start: the windpipe is 0, each fork adds one.
const GEN = { trachea: 0, 'right main bronchus': 1, 'left main bronchus': 1, 'lobar bronchi': 2 };
const drawn = tubes.filter((t) => t.lobe);
for (const t of drawn) { // where each starts: on which tube, how far along it
  let best = null;
  // (not on another's own start: two that leave one place both start on the tube that ends there)
  for (const u of tubes) if (u !== t) for (let k = u.lobe ? 1 : 0; k < u.line.length; k++) { const d = u.line[k].p.distanceTo(t.ends[0].c) - u.line[k].r; if (!best || d < best.d) best = { d, u, s: u.s[k] }; }
  t.from = best;
}

// ---------------------------------------------------------------- where branches start
// At the open end of every drawn tube, and along its sides: a bronchus is drawn here as one long pipe with
// few branches, where a real one gives off a smaller daughter every three widths or so and narrows as it does.
const starts = [];
for (const t of drawn) {
  const long = t.s[t.s.length - 1], taken = drawn.filter((u) => u.from.u === t).map((u) => u.from.s);
  t.forks = [...taken];
  for (let s = Math.max(5, 2.5 * t.line[0].r * 2); ;) {
    const here = along(t, s), step = Math.max(5, 3 * 2 * here.r);
    if (s > long - Math.max(4, 2 * 2 * here.r)) break;
    if (!taken.some((x) => Math.abs(x - s) < Math.max(3, 2 * here.r)) && depth(t.lobe, here.p) > here.r) { starts.push({ t, s, at: here.p, dir: here.dir, r: here.r, side: true }); t.forks.push(s); }
    s += step;
  }
  const end = along(t, long);
  starts.push({ t, s: long, at: end.p, dir: end.dir, r: end.r, side: false });
}
const genOf = (t) => { if (t.gen === undefined) { t.gen = 3; t.gen = t.lobe ? genAt(t.from.u, t.from.s) + 1 : GEN[t.m.base] ?? 2; } return t.gen; };
function genAt(t, s) { return genOf(t) + (t.forks || []).filter((x) => x < s - 0.01).length; }
for (const st of starts) st.gen = genAt(st.t, st.s);

// ---------------------------------------------------------------- the room to fill
// One point for each acinus, spread evenly through the lobes: a grid, each point moved a little, at least
// 1.5 mm under the pleura and clear of the drawn tubes.
const volume = (m) => { let v = 0; const P = m.pos, I = m.idx; for (let t = 0; t < I.length; t += 3) { const a = V(P.subarray(I[t] * 3, I[t] * 3 + 3)), b = V(P.subarray(I[t + 1] * 3, I[t + 1] * 3 + 3)), c = V(P.subarray(I[t + 2] * 3, I[t + 2] * 3 + 3)); v += a.dot(b.cross(c)) / 6; } return Math.abs(v); };
const total = lobes.reduce((s, l) => s + volume(l), 0);
let pitch = Math.cbrt(total / SEEDS) * 0.985, seeds = [];
for (let tries = 0; tries < 6; tries++) {
  seeds = [];
  const r = mulberry(7);
  for (const lobe of lobes) {
    const b = lobe.box, mine = drawn.filter((t) => t.lobe === lobe);
    for (let x = b[0] + pitch * r(); x < b[3]; x += pitch) for (let y = b[1] + pitch * r(); y < b[4]; y += pitch) for (let z = b[2] + pitch * r(); z < b[5]; z += pitch) {
      const p = new Vector3(x + (r() - 0.5) * pitch * 0.7, y + (r() - 0.5) * pitch * 0.7, z + (r() - 0.5) * pitch * 0.7);
      if (depth(lobe, p) < 1.5) continue;
      if (mine.some((t) => t.line.some((q) => q.p.distanceTo(p) < q.r + 1.5))) continue;
      seeds.push({ p, lobe });
    }
  }
  if (Math.abs(seeds.length / SEEDS - 1) < 0.01) break;
  pitch *= Math.cbrt(seeds.length / SEEDS);
}
console.log(`lobes: ${(total / 1e6).toFixed(2)} L; ${seeds.length} acini, ${pitch.toFixed(2)} mm apart, ${(total / seeds.length).toFixed(0)} mm3 each; ${drawn.length} drawn tubes, ${starts.length} places to start (${starts.filter((s) => s.side).length} on their sides)`);

// Each point goes to the start nearest to it in its own lobe; a wide tube's end reaches further than a narrow side branch.
for (const st of starts) st.seeds = [];
for (const sd of seeds) {
  let best = null, bd = Infinity;
  for (const st of starts) { if (st.t.lobe !== sd.lobe) continue; const d = st.at.distanceTo(sd.p) / (st.side ? 0.8 : 1) / Math.sqrt(st.r); if (d < bd) { bd = d; best = st; } }
  best.seeds.push(sd.p);
}

// ---------------------------------------------------------------- growing
const nodes = []; // { parent, from, to, kids, n, st }
const perp = (d) => new Vector3(Math.abs(d.x) < 0.8 ? 1 : 0, Math.abs(d.x) < 0.8 ? 0 : 1, 0).cross(d).normalize();
const mean = (S) => { const c = new Vector3(); for (const p of S) c.add(p); return c.divideScalar(S.length); };
let cut = 0, bent = 0;
function branch(st, parent, from, dir, S, least = 0) {
  const c = mean(S), v = c.clone().sub(from), far = v.length() || 1e-6;
  let u = v.clone().divideScalar(far), turn = Math.acos(Math.max(-1, Math.min(1, u.dot(dir))));
  const most = parent < 0 && st.side ? Math.PI * 0.5 : BEND;
  if (turn > most || turn < least) { // turned back toward the parent's way, in the plane of the two
    const side = u.clone().addScaledVector(dir, -u.dot(dir)); if (side.lengthSq() < 1e-9) side.copy(perp(dir)); side.normalize();
    const a = Math.max(least, Math.min(most, turn)); u = dir.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)); bent++;
  }
  let long = S.length === 1 ? Math.max(LAST[0], Math.min(LAST[1], far * 0.55)) : Math.max(SHORT, far * REACH);
  if (parent < 0 && st.side) long += st.r; // (it starts on the tube's middle line)
  const to = from.clone().addScaledVector(u, long);
  for (let k = 0; k < 4 && long > SHORT && depth(st.t.lobe, to) < 0.5; k++) { long = Math.max(SHORT, long * 0.7); to.copy(from).addScaledVector(u, long); cut++; }
  const i = nodes.length;
  nodes.push({ parent, from, to, kids: [], n: S.length, st, dir: u });
  if (parent >= 0) nodes[parent].kids.push(i);
  if (S.length > 1) fork(st, i, to, u, S);
  return i;
}
// Two daughters: the points are parted by the plane through the branch and their middle.
function fork(st, parent, at, dir, S) {
  const c = mean(S), n = dir.clone().cross(c.clone().sub(at));
  if (n.lengthSq() < 1e-9) n.copy(perp(dir)); n.normalize();
  let A = S.filter((p) => p.clone().sub(at).dot(n) >= 0), B = S.filter((p) => p.clone().sub(at).dot(n) < 0);
  if (!A.length || !B.length) { // all on one side: parted across where they spread most
    const axis = [0, 1, 2].map((k) => { const xs = S.map((p) => p.getComponent(k)); return Math.max(...xs) - Math.min(...xs); }), k = axis.indexOf(Math.max(...axis));
    const sorted = [...S].sort((p, q) => p.getComponent(k) - q.getComponent(k)); A = sorted.slice(0, S.length >> 1); B = sorted.slice(S.length >> 1);
  }
  if (A.length < B.length) [A, B] = [B, A];
  branch(st, parent, at, dir, A); branch(st, parent, at, dir, B);
}
for (const st of starts) {
  st.first = nodes.length;
  if (!st.seeds.length) { st.count = 0; continue; }
  if (st.side) branch(st, -1, st.at, st.dir, st.seeds, (35 * Math.PI) / 180);
  else if (st.seeds.length > 1) { const before = nodes.length; fork(st, -1, st.at, st.dir, st.seeds); st.roots = nodes.slice(before).map((n, k) => before + k).filter((k) => nodes[k].parent < 0); } else branch(st, -1, st.at, st.dir, st.seeds);
  st.count = nodes.length - st.first;
}

// ---------------------------------------------------------------- how wide
// By the acini a branch feeds, n: width = D_END x n^(1/x), which is Murray's law for x = 3. Each start has
// the x that brings its first branch to the girth of the tube it leaves (a side branch: no more than 0.7 of
// it), since the tubes were drawn narrower than that law would have them.
for (const st of starts) {
  if (!st.count) continue;
  const n = st.seeds.length, wide = st.side ? Math.min(0.7 * 2 * st.r, D_END * n ** (1 / 3)) : 2 * st.r * 0.95;
  st.x = n > 1 && wide > D_END ? Math.max(2.6, Math.log(n) / Math.log(wide / D_END)) : 3;
}
for (const b of nodes) { b.d = D_END * b.n ** (1 / b.st.x); b.gen = (b.parent < 0 ? b.st.gen : nodes[b.parent].gen) + 1; b.long = b.from.distanceTo(b.to); }

// ---------------------------------------------------------------- measures
const ends = nodes.filter((b) => !b.kids.length);
{
  const by = new Map();
  for (const b of nodes) { if (!by.has(b.gen)) by.set(b.gen, []); by.get(b.gen).push(b); }
  const med = (l) => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1]; }, avg = (l) => l.reduce((a, b) => a + b, 0) / (l.length || 1);
  const angles = nodes.filter((b) => b.parent >= 0).map((b) => (Math.acos(Math.max(-1, Math.min(1, b.dir.dot(nodes[b.parent].dir)))) * 180) / Math.PI);
  const gens = ends.map((b) => b.gen);
  console.log(`${nodes.length} branches, ${ends.length} terminal bronchioles; they are generation ${Math.min(...gens)} to ${Math.max(...gens)}, ${avg(gens).toFixed(1)} on average; a daughter turns ${avg(angles).toFixed(0)} degrees on average; length to width ${avg(nodes.map((b) => b.long / b.d)).toFixed(2)} (median ${med(nodes.map((b) => b.long / b.d)).toFixed(2)}); ${cut} shortened to stay in their lobe, ${bent} held to the widest turn`);
  console.log(`x (width by acini fed): ${[...new Set(starts.filter((s) => s.count).map((s) => s.x.toFixed(1)))].sort().join(' ')}`);
  if (process.env.SHOW) for (const g of [...by.keys()].sort((a, b) => a - b)) { const l = by.get(g); console.log(`  gen ${String(g).padStart(2)}: ${String(l.length).padStart(6)} branches, width ${med(l.map((b) => b.d)).toFixed(2)} mm (${Math.min(...l.map((b) => b.d)).toFixed(2)} to ${Math.max(...l.map((b) => b.d)).toFixed(2)}), length ${med(l.map((b) => b.long)).toFixed(2)} mm, of them ${l.filter((b) => !b.kids.length).length} terminal`); }
}

// ---------------------------------------------------------------- the file
// The branches in the order a walk down the tree meets them, the larger daughter first, so that all that a
// branch leads to follows it without a gap. For each: how far its end is from its start (three numbers of
// UNIT mm), its width (a step of 2% a unit) and how many daughters it has. A branch starts where its
// parent ends; the first branches start at `from`.
const order = [], roots = [];
const walk = (i) => { order.push(i); for (const k of nodes[i].kids) walk(k); };
for (const st of starts) for (let i = st.first; i < st.first + st.count; i++) if (nodes[i].parent < 0) { roots.push({ at: order.length, st, i }); walk(i); }
const q = new Int16Array(order.length * 4);
order.forEach((i, k) => {
  const b = nodes[i], d = b.to.clone().sub(b.from);
  q[k * 4] = Math.round(d.x / UNIT); q[k * 4 + 1] = Math.round(d.y / UNIT); q[k * 4 + 2] = Math.round(d.z / UNIT);
  q[k * 4 + 3] = (Math.max(0, Math.min(255, Math.round(Math.log(b.d / 0.25) / Math.log(1.02)))) << 2) | b.kids.length;
});
await MeshoptEncoder.ready;
const packed = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(q.buffer), order.length, 8);
const bases = [...new Set(roots.map((r) => r.st.t.m.base))];
const json = JSON.stringify({
  generated: 'Grown by rule into the lobes (Tawhai and others, 2000); not scanned.',
  unit: UNIT, width: [0.25, 1.02], n: order.length, acini: ends.length, mm3: Math.round(total / ends.length),
  parts: bases, // the drawn part each first branch leaves
  // each first branch: where its tree starts in the list, x, y, z of its start (mm, the source's axes), its generation, its part
  roots: roots.flatMap((r) => [r.at, +r.st.at.x.toFixed(2), +r.st.at.y.toFixed(2), +r.st.at.z.toFixed(2), nodes[r.i].gen, bases.indexOf(r.st.t.m.base)]),
  v: Buffer.from(packed).toString('base64'),
});
writeFileSync(path.join(PUBLIC, 'airways.json'), json + '\n');
console.log(`airways.json: ${(json.length / 1024).toFixed(0)} KB (${roots.length} first branches)`);

if (process.env.SVG) { // seen from the front: x across, z up
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const n of nodes) { b[0] = Math.min(b[0], n.to.x); b[1] = Math.min(b[1], n.to.z); b[2] = Math.max(b[2], n.to.x); b[3] = Math.max(b[3], n.to.z); }
  const least = Number(process.env.LEAST || 0), s = 6, X = (x) => ((x - b[0] + 5) * s).toFixed(1), Y = (z) => ((b[3] - z + 5) * s).toFixed(1);
  const lines = [...nodes].filter((n) => n.d >= least).sort((p, q2) => p.to.y - q2.to.y).reverse().map((n) => `<line x1="${X(n.from.x)}" y1="${Y(n.from.z)}" x2="${X(n.to.x)}" y2="${Y(n.to.z)}" stroke-width="${(n.d * s).toFixed(1)}" stroke="hsl(${30 + n.gen * 9},45%,${Math.round(30 + 40 * Math.min(1, Math.max(0, (n.to.y + 190) / 170)))}%)"/>`);
  const pipes = tubes.flatMap((t) => t.line.slice(1).map((p, k) => `<line x1="${X(t.line[k].p.x)}" y1="${Y(t.line[k].p.z)}" x2="${X(p.p.x)}" y2="${Y(p.p.z)}" stroke-width="${(p.r * 2 * s).toFixed(1)}" stroke="#444"/>`));
  writeFileSync(process.env.SVG, `<svg xmlns="http://www.w3.org/2000/svg" width="${X(b[2] + 5)}" height="${Y(b[1] - 5)}" style="background:#fff" stroke-linecap="round">${lines.join('')}${pipes.join('')}</svg>`);
}
