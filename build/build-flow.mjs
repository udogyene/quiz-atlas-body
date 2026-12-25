// The ways the blood takes through the opened heart, for src/body/flow.js: `npm run flow`, after `npm run beat`.
// Reads public/inside-heart.json and writes `flow` into its first record: lanes, each a line of points
// (x, y, z in mm in the source's axes) from where a share of the blood comes in to where it leaves, cut into
// stretches: [the last point of the stretch, what it holds]. A vessel holds a set amount, mL; a chamber
// what it holds at that moment of the beat (heartbeat.js, `volumes`), by its name, of which the lane has its share.
//
// The lanes are drawn, not measured: real blood swirls, and no two drops go the same way. What is from
// the shapes: the middle lines of the great vessels (rings of each tube's corners, as far from the
// heart's end of it one as the other) and their widths, which with the flow give the speed;
// also the middle of each inlet valve's opening between its open flaps, which every lane goes through
// (`openingOf`). Chosen: a few points inside the chambers (HAND), that a ventricle is run
// through from its way in round a half circle near the tip to its way out (`turnOf`), that a lane bends as
// little as the walls let it (`relaxed`), and the shares (SHARE). The right side has four lanes, from each vena cava to each lung; the left one has
// one from each pulmonary vein to the aorta.
//
// It checks what it has drawn, at rest and at full squeeze: a lane may nowhere run through the muscle of
// a wall (told by the winding number, as in heart-check.mjs), but where the source has no opening (SHUT),
// nor out through the side of its vessel, nor turn more sharply than TIGHT, nor pass an open inlet valve
// further than MIDDLE from its middle.
// SHOW=1 lists where each lane runs.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptDecoder } from 'meshoptimizer';
import { Vector3 } from 'three';
import { ends, tree } from './heart-vessels.mjs';
import { heartbeat } from '../src/body/heartbeat.js';
import { lineThrough } from '../src/body/flow.js';

const FILE = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'inside-heart.json');
const SHOW = !!process.env.SHOW;
// Inside the chambers, mm: an atrium's middle; a ventricle's body, its turn near the tip and its way out.
const HAND = {
  ra: [-14.7, -129.8, 1243.8], la: [19.3, -93.8, 1253.8],
  rv: [[13.3, -142.8, 1216.8], [22.3, -147.8, 1200.8], [26.3, -151.8, 1241.8]],
  lv: [[46.3, -113.8, 1217.8], [57.3, -125.8, 1198.8], [33.3, -117.8, 1236.8]],
  ...JSON.parse(process.env.HAND || '{}'),
};
// The inlet valves: the middle of each ring and its axis into the ventricle, as in build-beat.mjs (INLETS).
const INLETS = {
  mitral: { C: [25.5, -94.5, 1232], N: [0.55, -0.71, -0.45] },
  tricuspid: { C: [-8, -129, 1231], N: [0.845, -0.395, -0.36] },
};
const DOWN = [0, 7, 14]; // mm below the ring at which the lanes are held to the middle of the opening: the ring, half way, the flaps' ends
const MIDDLE = 3.5; // mm: no lane may be further from it there
// Of the blood coming back from the body, how much the upper vena cava brings; of all of it, how much goes to the right lung.
const SHARE = { upper: 0.35, rightLung: 0.55 };
const STEP = 6; // mm between the points of a vessel's middle line
const SIDE = 2.6; // mm: how far the lanes lie from each other in a vessel
// How the lanes are smoothed (`relaxed`): mm between the points while it is done and in the file; how stiff
// a lane is; how far it keeps from a chamber's walls, if it can, and from another lane; how many rounds.
const WIRE = { step: 2.5, out: 6, stiff: 60, off: 5, apart: 4, rounds: 250 };
// The half circle in which a ventricle is rounded: the radii tried, mm, the room it needs from the walls, and how much of its
// width should show from the front (more counts for nothing).
const TURN = { radius: [9, 10, 11, 12, 13], room: 3, wide: 0.9 };

const TIGHT = 6; // mm: no lane may turn more sharply than on a circle of this radius
// Where the source's walls are shut and the blood must pass all the same: the wall and the lane's stretch
// (1 an atrium, 2 a ventricle), and how many mm of it a lane may run through. The left ventricle has no opening
// straight under the aortic valve; the lanes come to it from the side, most of them past the wall's edge.
const SHUT = { 'left ventricle, 2': 4 };

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const len = (a) => Math.hypot(a[0], a[1], a[2]), dist = (a, b) => len(sub(a, b)), unit = (a) => mul(a, 1 / (len(a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, t) => add(mul(a, 1 - t), mul(b, t));

// ---------------------------------------------------------------- the file: the parts at rest, and how far each corner goes in each shape
await MeshoptDecoder.ready;
const records = JSON.parse(readFileSync(FILE, 'utf8'));
const head = records[0], B = head.bbox, MO = head.motion, bytes = (t) => Buffer.from(t, 'base64');
const shifts = (t, n) => { const q = new Int16Array(n * 4), o = new Float32Array(n * 3); MeshoptDecoder.decodeVertexBuffer(new Uint8Array(q.buffer), n, 8, bytes(t)); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] = q[i * 4 + k] * MO.unit; return o; };
const field = Object.fromEntries(Object.entries(MO.fields).map(([k, t]) => [k, shifts(t, MO.dim[0] * MO.dim[1] * MO.dim[2])]));
const latticeAt = (U, p) => {
  const g = [0, 1, 2].map((k) => (p[k] - MO.lo[k]) / MO.step), c = g.map((x, k) => Math.min(MO.dim[k] - 2, Math.max(0, Math.floor(x)))), f = g.map((x, k) => Math.min(1, Math.max(0, x - c[k]))), o = [0, 0, 0];
  for (let q = 0; q < 8; q++) { const w = (q & 1 ? f[0] : 1 - f[0]) * (q & 2 ? f[1] : 1 - f[1]) * (q & 4 ? f[2] : 1 - f[2]), n = (((c[2] + (q >> 2)) * MO.dim[1] + c[1] + ((q >> 1) & 1)) * MO.dim[0] + c[0] + (q & 1)) * 3; for (let k = 0; k < 3; k++) o[k] += w * U[n + k]; }
  return o;
};
const parts = records.slice(1).filter((p) => p.kind !== 'cut' && !p.from).map((p) => {
  const q = new Uint16Array(p.vn * 4), idx = p.iw === 4 ? new Uint32Array(p.in) : new Uint16Array(p.in), pos = new Float32Array(p.vn * 3);
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(q.buffer), p.vn, 8, bytes(p.v)); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), p.in, p.iw, bytes(p.i));
  for (let i = 0; i < p.vn; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = B[k] + (q[i * 4 + k] * (B[k + 3] - B[k])) / 65535;
  return { base: p.base, pos, idx };
});
// One mesh of all the pieces of a part, corners at the same place made one.
function whole(base) {
  const at = new Map(), pos = [], idx = [];
  for (const p of parts.filter((x) => x.base === base)) for (const i of p.idx) { const v = [p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]], k = v.map((x) => x.toFixed(2)).join(); if (!at.has(k)) { at.set(k, pos.length); pos.push(v); } idx.push(at.get(k)); }
  if (!pos.length) throw new Error('no part ' + base);
  return { base, pos, idx };
}
const middleOf = (m) => mul(m.pos.reduce((s, v) => add(s, v), [0, 0, 0]), 1 / m.pos.length);

// ---------------------------------------------------------------- a tube's middle line
// From the end nearest `seed`: every corner's way along the surface from there, the corners gathered in
// rings STEP mm deep, a ring's middle a point of the line and its mean distance from that the tube's
// radius there. Where the tube forks the rings do, and so does the line: one line a far end, the longest first.
function middleLines(m, seed, only, least = 2) { // (`least`: a far end is at least so many rings off)
  const N = m.pos.length, near = Array.from({ length: N }, () => new Set());
  for (let t = 0; t < m.idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = m.idx[t + k], b = m.idx[t + ((k + 1) % 3)]; if (a !== b) { near[a].add(b); near[b].add(a); } }
  const all = only || [...Array(N).keys()], inside = only ? new Set(only) : null;
  const first = Math.min(...all.map((v) => dist(m.pos[v], seed))), D = new Float64Array(N).fill(Infinity), done = new Uint8Array(N);
  for (const v of all) if (dist(m.pos[v], seed) < first + 5) D[v] = 0;
  for (;;) {
    let b = -1;
    for (const v of all) if (!done[v] && D[v] < Infinity && (b < 0 || D[v] < D[b])) b = v;
    if (b < 0) break;
    done[b] = 1;
    for (const w of near[b]) { if (inside && !inside.has(w)) continue; const d = D[b] + dist(m.pos[b], m.pos[w]); if (d < D[w]) D[w] = d; }
  }
  const ring = (v) => Math.floor(D[v] / STEP), of = new Int32Array(N).fill(-1), rings = [];
  for (const v of all) {
    if (of[v] >= 0 || D[v] === Infinity) continue;
    const list = [], todo = [v];
    of[v] = rings.length;
    while (todo.length) { const x = todo.pop(); list.push(x); for (const w of near[x]) if (of[w] < 0 && D[w] < Infinity && ring(w) === ring(v) && (!inside || inside.has(w))) { of[w] = rings.length; todo.push(w); } }
    rings.push({ depth: ring(v), list, next: [], before: -1 });
  }
  for (const v of all) if (of[v] >= 0) for (const w of near[v]) if (of[w] >= 0 && rings[of[w]].depth === rings[of[v]].depth + 1 && rings[of[w]].before < 0) { rings[of[w]].before = of[v]; rings[of[v]].next.push(of[w]); }
  const lines = [];
  rings.forEach((r, i) => {
    if (r.next.length || r.depth < least) return;
    const line = [];
    for (let k = i; k >= 0; k = rings[k].before) if (rings[k].list.length >= 3) { const at = mul(rings[k].list.reduce((s, x) => add(s, m.pos[x]), [0, 0, 0]), 1 / rings[k].list.length); line.push({ at, r: rings[k].list.reduce((s, x) => s + dist(m.pos[x], at), 0) / rings[k].list.length }); }
    lines.push(line.reverse());
  });
  return lines.sort((a, b) => b.length - a.length);
}
function piecesOf(m) {
  const up = Int32Array.from({ length: m.pos.length }, (_, i) => i), root = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let t = 0; t < m.idx.length; t += 3) { up[root(m.idx[t])] = root(m.idx[t + 1]); up[root(m.idx[t + 1])] = root(m.idx[t + 2]); }
  const by = new Map();
  for (let i = 0; i < m.pos.length; i++) { const r = root(i); if (!by.has(r)) by.set(r, []); by.get(r).push(i); }
  return [...by.values()];
}
// What a line holds, mL: the tube as wide as its rings.
const holds = (line) => line.slice(1).reduce((s, p, i) => s + Math.PI * ((p.r + line[i].r) / 2) ** 2 * dist(p.at, line[i].at), 0) / 1000;

// ---------------------------------------------------------------- the lanes
const winding = (m, [x, y, z], P = m.pos) => {
  let t = 0;
  for (let i = 0; i < m.idx.length; i += 3) {
    const A = P[m.idx[i]], Bq = P[m.idx[i + 1]], C = P[m.idx[i + 2]], ax = A[0] - x, ay = A[1] - y, az = A[2] - z, bx = Bq[0] - x, by = Bq[1] - y, bz = Bq[2] - z, cx = C[0] - x, cy = C[1] - y, cz = C[2] - z;
    const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz), lc = Math.hypot(cx, cy, cz);
    t += Math.atan2(ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx), la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb);
  }
  return Math.abs(t / (2 * Math.PI));
};
const walls = ['right atrium', 'left atrium', 'right ventricle', 'left ventricle', 'septum', 'papillary muscles'].map(whole);
// How much room a point has: how far the nearest corner of a wall is, mm; none if it is in a wall.
const corners = walls.flatMap((m) => m.pos);
const room = (p) => (walls.some((m) => winding(m, p) > 0.5) ? -1 : corners.reduce((d, c) => Math.min(d, dist(c, p)), Infinity));
// A hand-placed point, moved to where it has most room, no further than `reach` from where it was put.
const AROUND = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 1, 1], [-1, 1, 1], [1, -1, 1], [1, 1, -1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1], [-1, -1, -1]].map(unit);
function settled(p, reach = 6) {
  let at = p, has = room(p);
  for (let step = 2; step >= 0.5; step /= 2) for (let again = true, n = 0; again && n < 12; n++) {
    again = false;
    for (const d of AROUND) { const q = add(at, mul(d, step)); if (dist(q, p) > reach) continue; const r = room(q); if (r > has + 0.05) { at = q; has = r; again = true; } }
  }
  if (SHOW) console.log('  settled', p.map((x) => x.toFixed(1)).join(), '->', at.map((x) => x.toFixed(1)).join(), 'room', has.toFixed(1));
  return Object.assign(at, { room: has });
}

const moved = (p, s) => { let q = p; for (const f of Object.keys(field)) if (s[f]) q = add(q, mul(latticeAt(field[f], p), s[f])); return q; };
// The middle of an inlet valve's opening, at each depth of DOWN: the valve wide open, as the beat has it then, and in a slice
// across its axis the point furthest from all flaps, looked for from the ring's middle down, each from the one before. Given
// for the heart at rest, from where the lattice carries it there.
function openingOf(by) {
  const { C, N } = INLETS[by], along = unit(N), u = unit(cross(along, [0, 0, 1])), w = cross(along, u), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let phase = 0;
  for (let p = 0; p < 1; p += 0.005) if (heartbeat.shares(p, 70)[by] > heartbeat.shares(phase, 70)[by]) phase = p;
  const s = heartbeat.shares(phase, 70), from = moved(C, s), flaps = [];
  for (const p of records.slice(1)) {
    if (p.base !== by + ' valve') continue;
    const q = new Uint16Array(p.vn * 4), go = Object.fromEntries(Object.entries(p.own).map(([k, t]) => [k, shifts(t, p.vn)]));
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(q.buffer), p.vn, 8, bytes(p.v));
    for (let i = 0; i < p.vn; i++) {
      const at = [0, 1, 2].map((k) => B[k] + (q[i * 4 + k] * (B[k + 3] - B[k])) / 65535), turn = latticeAt(field.twist, at);
      const now = at.map((x, k) => x + s.contract * go.contract[i * 3 + k] + s.fill * go.fill[i * 3 + k] + s.twist * turn[k] + s[by] * go.open[i * 3 + k]), d = sub(now, from);
      flaps.push([dot(d, u), dot(d, w), dot(d, along)]);
    }
  }
  let x = 0, y = 0;
  const middles = DOWN.map((down) => {
    const slice = flaps.filter((p) => Math.abs(p[2] - down) < 2), free = (a, b) => slice.reduce((r, p) => Math.min(r, Math.hypot(p[0] - a, p[1] - b)), Infinity);
    for (let again = true, n = 0; again && n < 60; n++) { again = false; for (let k = 0; k < 8; k++) { const a = x + Math.cos((k * Math.PI) / 4) * 0.5, b = y + Math.sin((k * Math.PI) / 4) * 0.5; if (Math.hypot(a, b) < 8 && free(a, b) > free(x, y) + 0.01) { x = a; y = b; again = true; } } }
    const now = add(from, add(mul(along, down), add(mul(u, x), mul(w, y))));
    let rest = now;
    for (let k = 0; k < 12; k++) rest = add(rest, sub(now, moved(rest, s)));
    if (SHOW) console.log(`  ${by} open, ${down} mm below its ring: middle ${x.toFixed(1)}, ${y.toFixed(1)} mm from the axis, ${free(x, y).toFixed(1)} mm free round it`);
    return { now, rest };
  });
  return { middles, along, s };
}
const inlets = { mitral: openingOf('mitral'), tricuspid: openingOf('tricuspid') };
const valves = { mitral: inlets.mitral.middles[1].rest, tricuspid: inlets.tricuspid.middles[1].rest, pulmonary: middleOf(whole('pulmonary valve')), aortic: middleOf(whole('aortic valve')) };
const upper = middleLines(whole('superior vena cava'), HAND.ra)[0].reverse(), lower = middleLines(whole('inferior vena cava'), HAND.ra)[0].reverse();
const aorta = middleLines(whole('aorta'), valves.aortic)[0];
const trunk = middleLines(whole('pulmonary trunk'), valves.pulmonary), endX = (l) => l[l.length - 1].at[0];
const toLeft = trunk.reduce((a, b) => (endX(b) > endX(a) ? b : a)), toRight = trunk.reduce((a, b) => (endX(b) < endX(a) ? b : a));
if (toLeft === toRight) throw new Error('the pulmonary trunk does not fork');
const pv = whole('pulmonary veins'), veins = piecesOf(pv).filter((c) => c.length > 20).map((c) => middleLines(pv, HAND.la, c, 1)[0]).filter(Boolean).map((l) => l.reverse());
// (the trunk before its fork is all four lanes'; a branch is two lanes')
const shared = toLeft.findIndex((p, i) => !toRight[i] || dist(p.at, toRight[i].at) > 0.01);
const atria = { ra: settled(HAND.ra, 8), la: settled(HAND.la, 8) }, ways = { rv: HAND.rv.map((p) => settled(p)), lv: HAND.lv.map((p) => settled(p)) };

// How far a point is from the nearest surface, mm, less than nothing on the wrong side of it (in the muscle of
// `solid` meshes, outside a tube); worked out on a grid as it is wanted, and between its points by proportion.
function depths(meshes, solid) {
  const all = meshes.map((m) => ({ m, tree: tree({ pos: m.pos.flat(), idx: m.idx }) })), G = 1.5, kept = new Map(), hit = {}, v = new Vector3();
  const node = (i, j, k) => {
    const key = i + '_' + j + '_' + k;
    if (kept.has(key)) return kept.get(key);
    const p = [i * G, j * G, k * G], d = all.reduce((least, { tree: t }) => Math.min(least, t.closestPointToPoint(v.set(...p), hit).distance), Infinity);
    // (no wall is so thick that a point 8 mm from its surface could be in it)
    const within = solid ? d < 8 && meshes.some((m) => winding(m, p) > 0.5) : winding(meshes[0], p) > 0.5, out = within === solid ? -d : d;
    kept.set(key, out);
    return out;
  };
  const at = (p) => { const g = p.map((x) => x / G), c = g.map(Math.floor), f = g.map((x, k) => x - c[k]); let o = 0; for (let q = 0; q < 8; q++) o += (q & 1 ? f[0] : 1 - f[0]) * (q & 2 ? f[1] : 1 - f[1]) * (q & 4 ? f[2] : 1 - f[2]) * node(c[0] + (q & 1), c[1] + ((q >> 1) & 1), c[2] + (q >> 2)); return o; };
  const away = (p) => unit([0, 1, 2].map((k) => { const a = [...p], b = [...p]; a[k] += 0.8; b[k] -= 0.8; return at(a) - at(b); }));
  return { at, away };
}
const chambers = depths(walls, true);
const insideOf = new Map(); // a vessel's own depths, by its name
const vesselOf = (base) => { if (!insideOf.has(base)) insideOf.set(base, depths([whole(base)], false)); return insideOf.get(base); };

// The middle of a vessel's open end nearest a point: its line stops there, not in the last ring, which is only part of one.
function mouth(base, near) {
  const m = whole(base), all = ends({ pos: m.pos.flat(), idx: m.idx }).filter((l) => l.length > 5).map((l) => mul(l.reduce((t, i) => add(t, m.pos[i]), [0, 0, 0]), 1 / l.length));
  return all.reduce((a, c) => (dist(c, near) < dist(a, near) ? c : a));
}
// So many points evenly along a line.
function evenly(line, n) {
  const run = [0];
  for (let i = 1; i < line.length; i++) run.push(run[i - 1] + dist(line[i], line[i - 1]));
  const out = [];
  for (let k = 0, i = 0; k <= n; k++) { const want = (run[run.length - 1] * k) / n; while (i < line.length - 2 && run[i + 1] < want) i++; out.push(mix(line[i], line[i + 1], Math.min(1, (want - run[i]) / Math.max(1e-9, run[i + 1] - run[i])))); }
  return out;
}
const lengthOf = (line) => line.slice(1).reduce((t, p, i) => t + dist(p, line[i]), 0);

// The lanes of one side, smoothed together. Each is a springy wire: held at its two ends and at its gates (the
// openings it passes), drawn to the half circle its ventricle has room for (`turnOf`), pushed off the walls and off the other lanes, and
// otherwise bending as little as it can. So a turn is as wide as the room allows, and lanes bound for different
// branches part from the valve on, not at the fork. A lane: { parts: [{ line, field, off, open }], soft: [[part, share of
// its way, point]] }; `open`: its beginning is an opening. It gets `parts[].line` anew. (Each round solves for the whole wire at once: the bending is far stiffer than the pushes.)
function relaxed(side) {
  for (const l of side) {
    l.count = l.parts.map((p) => Math.max(3, Math.round(lengthOf(p.line) / WIRE.step)));
    l.gate = l.count.reduce((g, c) => [...g, g[g.length - 1] + c], [0]);
    l.held = l.gate.map((_, i) => (i < l.parts.length ? l.parts[i].line[0] : l.parts[i - 1].line[l.parts[i - 1].line.length - 1]));
    l.at = l.parts.flatMap((p, i) => evenly(p.line, l.count[i]).slice(i ? 1 : 0));
    const N = l.at.length, A = Array.from({ length: N }, (_, i) => { const r = new Float64Array(N); r[i] = 1; return r; });
    for (let i = 1; i < N - 1; i++) for (const [a, x] of [[i - 1, 1], [i, -2], [i + 1, 1]]) for (const [b, y] of [[i - 1, 1], [i, -2], [i + 1, 1]]) A[a][b] += WIRE.stiff * x * y;
    l.pull = new Float64Array(N);
    l.gate.forEach((g, i) => { l.pull[g] = i === 0 || i === l.gate.length - 1 ? 1e4 : l.parts[i].open ? l.parts[i].open === true ? 40 : l.parts[i].open : 0; });
    l.soft = l.soft.map(([part, way, to, pull = 3]) => { const i = l.gate[part] + Math.round(l.count[part] * way); l.pull[i] = pull; return [i, to]; });
    l.openings = l.gate.filter((_, i) => i === 0 || i === l.gate.length - 1 || l.parts[i].open);
    for (let i = 0; i < N; i++) A[i][i] += l.pull[i];
    // (the inverse, once: Gauss and Jordan's way)
    const I = Array.from({ length: N }, (_, i) => { const r = new Float64Array(N); r[i] = 1; return r; });
    for (let c = 0; c < N; c++) { const d = A[c][c]; for (let k = 0; k < N; k++) { A[c][k] /= d; I[c][k] /= d; } for (let r = 0; r < N; r++) if (r !== c && A[r][c]) { const f = A[r][c]; for (let k = 0; k < N; k++) { A[r][k] -= f * A[c][k]; I[r][k] -= f * I[c][k]; } } }
    l.solve = I;
  }
  for (let round = 0; round < WIRE.rounds; round++) {
    const next = side.map((l) => {
      const N = l.at.length, want = l.at.map((p, i) => {
        let j = 0;
        while (j < l.parts.length - 1 && i > l.gate[j + 1]) j++;
        const { field, off } = l.parts[j];
        let push = [0, 0, 0];
        const gate = Math.min(...l.openings.map((g) => Math.abs(g - i))) * WIRE.step; // (at an opening the walls are near, and may be shut)
        const near = off * Math.min(1, gate / 14), d = field.at(p);
        if (d < near) push = add(push, mul(field.away(p), Math.min(3, near - d) * 1.2));
        for (const o of side) if (o !== l) for (const q of o.at) { const e = dist(p, q); if (e < WIRE.apart && e > 1e-6) push = add(push, mul(sub(p, q), ((WIRE.apart - e) / e) * 0.12)); }
        let to = add(p, push);
        const g = l.gate.indexOf(i), soft = l.soft.find(([k]) => k === i);
        if (soft) to = add(to, mul(soft[1], l.pull[i])); else if (g >= 0) to = add(to, mul(l.held[g], l.pull[i]));
        return to;
      });
      return l.at.map((_, i) => { const o = [0, 0, 0]; for (let k = 0; k < N; k++) { const w = l.solve[i][k]; o[0] += w * want[k][0]; o[1] += w * want[k][1]; o[2] += w * want[k][2]; } return o; });
    });
    // (the points spread evenly again over each stretch)
    side.forEach((l, n) => { l.at = l.count.flatMap((c, i) => evenly(next[n].slice(l.gate[i], l.gate[i + 1] + 1), c).slice(i ? 1 : 0)); });
  }
  for (const l of side) l.parts.forEach((p, i) => { p.line = l.at.slice(l.gate[i], l.gate[i + 1] + 1); });
}
// Where a lane lies about a vessel's middle: one of four places round it, by the lane's number.
const about = (at, along, r, n, wide = SIDE) => {
  const u = unit(cross(along, Math.abs(along[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), w = cross(along, u), a = (n / 4) * 2 * Math.PI + 0.6, by = Math.min(wide, r * 0.35);
  return add(at, add(mul(u, Math.cos(a) * by), mul(w, Math.sin(a) * by)));
};
const girth = (line) => line.reduce((t, p) => t + p.r, 0) / line.length;

// Where a ventricle is rounded: a half circle that opens toward the valves, near the tip, wide, joined to both valves with
// little bending, and seen well from where the heart is opened (LOOK: inside-parts.js), since a turn seen edge on looks like a sharp one.
// Gives its points from the way in to the way out.
const LOOK = [0.42, -0.88, 0.22], RIGHT = unit(cross([0, 0, 1], LOOK));
function turnOf(tip, { middles, along }, outlet) {
  const inlet = middles[2].rest, middle = mix(inlet, outlet, 0.5), up = unit(sub(middle, tip)), side = sub(outlet, inlet), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const chord = unit(sub(side, mul(up, dot(side, up)))), other = cross(up, chord), angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b))))) / (Math.PI / 2);
  let best = null;
  for (const R of TURN.radius) for (let rise = 0; rise <= 0.4 * dist(tip, middle); rise += 2) for (let turn = -90; turn <= 90; turn += 10) for (let sx = -9; sx <= 9; sx += 3) for (let sy = -9; sy <= 9; sy += 3) {
    const t = (turn * Math.PI) / 180, across = add(mul(chord, Math.cos(t)), mul(other, Math.sin(t))), c = add(tip, add(mul(up, rise + R), add(mul(chord, sx), mul(other, sy))));
    const pts = [-90, -60, -30, 0, 30, 60, 90].map((a) => { const x = (a * Math.PI) / 180; return add(c, add(mul(across, Math.sin(x) * R), mul(up, -Math.cos(x) * R))); });
    // (how wide it looks from the front, in shares of its width, the sides the right way round as the valves have them; and how much
    // a lane has to bend, in right angles, to come into it from the valve and to leave it for the other one)
    const wide = dot(across, RIGHT) * Math.sign(dot(side, RIGHT)), down = sub(pts[0], inlet), on = sub(outlet, pts[6]), bend = angle(along, down) + angle(down, mul(up, -1)) + angle(up, on);
    const good = (Math.min(wide, TURN.wide) * R) / 6 - bend - rise / 20;
    if (best && good <= best.good) continue;
    const has = Math.min(...pts.map(chambers.at));
    if (has >= TURN.room) best = { good, wide, bend, pts, has, rise, turn, R };
  }
  if (!best) throw new Error('no room for a turn');
  if (SHOW) console.log(`  turn: radius ${best.R}, bends ${(best.bend * 90).toFixed(0)} degrees beside it, ${best.rise} mm above the tip, plane ${best.turn} degrees round, room ${best.has.toFixed(1)} mm, seen at ${(best.wide * 100).toFixed(0)}% of its width`);
  return best.pts;
}
const turns = { rv: turnOf(ways.rv[1], inlets.tricuspid, valves.pulmonary), lv: turnOf(ways.lv[1], inlets.mitral, valves.aortic) };

const lanes = [];
function lane(kind, share, n, vein, veinName, veinShare, atrium, valve, way, outlet, artery, arteryName, arteryHolds, lean) {
  const [, , out] = way, inlet = valve.middles[1].rest, round = turns[kind === 'poor' ? 'rv' : 'lv'], over = unit(cross(sub(round[3], round[0]), sub(round[6], round[0]))), bend = round.map((p, i) => add(p, add(mul(over, ((n % 2) - 0.5) * 3), mul(unit(sub(p, mix(round[0], round[6], 0.5))), (n < 2 ? -1 : 1) * 1.6))));
  const from = about(mouth(veinName, vein[0].at), unit(sub(vein[1].at, vein[0].at)), vein[0].r, n, 1.6), into = about(vein[vein.length - 1].at, unit(sub(vein[vein.length - 1].at, vein[0].at)), vein[vein.length - 1].r, n, 1.6);
  const last = artery.length - 1, end = about(mouth(arteryName, artery[last].at), unit(sub(artery[last].at, artery[last - 2].at)), artery[last - 1].r, n);
  const pass = (at, along) => about(at, unit(along), 8, n), wayOut = lean ? add(outlet, lean) : pass(outlet, sub(artery[1].at, out)), [ring, half, tips] = valve.middles.map((m) => about(m.rest, valve.along, 8, n, 1.8));
  const [ra, rv] = kind === 'poor' ? ['ra', 'rv'] : ['la', 'lv'];
  lanes.push({
    kind, share: +share.toFixed(4), valve, soft: [[4, 0.75, bend[0], 6], [5, 0, bend[3]], [5, 0.2, bend[6]]], holds: [+(holds(vein) * share / veinShare).toFixed(2), ra, rv, +arteryHolds.toFixed(2)],
    parts: [
      { line: [from, ...vein.slice(1, -1).map((p) => p.at), into], field: vesselOf(veinName), off: girth(vein) * 0.5, open: true },
      // (an atrium's stretch ends, and a ventricle's begins, half way down the flaps, about where they meet when shut)
      { line: [into, atrium, ring], field: chambers, off: WIRE.off, open: true },
      { line: [ring, half], field: chambers, off: 0, open: true },
      { line: [half, tips], field: chambers, off: 0, open: true },
      { line: [tips, ...bend.slice(0, 4)], field: chambers, off: WIRE.off, open: 20 },
      { line: [...bend.slice(3), wayOut], field: chambers, off: WIRE.off },
      { line: [wayOut, ...artery.slice(2, last - 1).map((p) => p.at), end], field: vesselOf(arteryName), off: girth(artery) * 0.55, open: true },
    ],
  });
}
// The right side: from each vena cava to each lung. A lane leaves the valve on the side its lung is on.
const fork = unit(sub(toLeft[Math.min(toLeft.length - 1, shared + 2)].at, toRight[Math.min(toRight.length - 1, shared + 2)].at)), beyond = unit(sub(trunk[0][2].at, valves.pulmonary));
const toward = unit(sub(fork, mul(beyond, fork[0] * beyond[0] + fork[1] * beyond[1] + fork[2] * beyond[2]))), aside = cross(beyond, toward);
[[upper, 'superior vena cava', SHARE.upper, toRight, SHARE.rightLung], [upper, 'superior vena cava', SHARE.upper, toLeft, 1 - SHARE.rightLung], [lower, 'inferior vena cava', 1 - SHARE.upper, toRight, SHARE.rightLung], [lower, 'inferior vena cava', 1 - SHARE.upper, toLeft, 1 - SHARE.rightLung]].forEach(([vein, name, vs, artery, as], n) => {
  const share = vs * as;
  lane('poor', share, n, vein, name, vs, atria.ra, inlets.tricuspid, ways.rv, valves.pulmonary, artery, 'pulmonary trunk', holds(artery.slice(0, shared + 1)) * share + (holds(artery.slice(shared)) * share) / as,
    add(mul(toward, n % 2 ? 4 : -4), mul(aside, n < 2 ? 2 : -2)));
});
// The left side: from each pulmonary vein to the aorta. (The veins of the right lung come in on the body's right.)
if (SHOW) console.log('veins', veins.map((l) => l.map((p) => p.at.map((x) => x.toFixed(0)).join(',') + ' r' + p.r.toFixed(1)).join(' > ')));
const rightVeins = veins.filter((l) => l[0].at[0] < HAND.la[0]).length;
if (!rightVeins || rightVeins === veins.length) throw new Error('the pulmonary veins are all on one side');
veins.forEach((vein, n) => {
  const right = vein[0].at[0] < HAND.la[0], share = (right ? SHARE.rightLung : 1 - SHARE.rightLung) / (right ? rightVeins : veins.length - rightVeins);
  lane('rich', share, n, vein, 'pulmonary veins', share, atria.la, inlets.mitral, ways.lv, valves.aortic, aorta, 'aorta', holds(aorta) * share);
});
for (const kind of ['poor', 'rich']) relaxed(lanes.filter((l) => l.kind === kind));
for (const l of lanes) {
  const [vein, a1, a2, v1, v2, v3, artery] = l.parts, joined = (...list) => ({ line: list.flatMap((p, i) => p.line.slice(i ? 1 : 0)) });
  l.parts = [vein, joined(a1, a2), joined(v1, v2, v3), artery];
  const pts = [], stretches = [];
  l.parts.forEach((p, i) => { pts.push(...evenly(p.line, Math.max(2, Math.round(lengthOf(p.line) / WIRE.out))).slice(i ? 1 : 0)); stretches.push([pts.length - 1, l.holds[i]]); });
  Object.assign(l, { pts, parts: stretches, tubes: [l.parts[0].field, null, null, l.parts[3].field] });
}

// ---------------------------------------------------------------- the check: no lane through the muscle
let wrong = 0;
for (const [name, phase] of [['at rest', 0], ['at full squeeze', heartbeat.marks(70)[2]]]) {
  const s = heartbeat.shares(phase, 70);
  for (const m of walls) m.now = m.pos.map((p) => moved(p, s));
  for (const m of walls) m.tree = tree({ pos: m.now.flat(), idx: m.idx });
  const v = new Vector3(), hit = {}, far = (m, p) => m.tree.closestPointToPoint(v.set(...p), hit).distance;
  lanes.forEach((l, n) => {
    const { pts, mark } = lineThrough(l.pts, 2), inWall = {};
    let row = '';
    for (let i = 0; i < pts.length / 3; i++) {
      const p = moved([pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]], s), part = l.parts.findIndex(([end]) => i <= mark[end]);
      let ch = '';
      for (const m of walls) if (far(m, p) < 8 && winding(m, p, m.now) > 0.5) { (inWall[m.base] = inWall[m.base] || []).push(part); ch = m.base.split(' ').map((w) => w[0]).join('').toUpperCase(); }
      // (SHOW: a sample every 2 mm, the room round it in mm, or the wall it is in; | where a stretch ends)
      if (SHOW) row += (mark.includes(i) && l.parts.some(([end]) => mark[end] === i) ? '|' : '') + (ch ? `[${ch}]` : Math.min(9, Math.floor(Math.min(...walls.map((m) => far(m, p))))));
    }
    const names = Object.keys(inWall), mm = (b, part) => inWall[b].filter((x) => part === undefined || x === part).length * 2;
    const bad = names.filter((b) => [...new Set(inWall[b])].some((part) => mm(b, part) > (SHUT[`${b}, ${part}`] || 0)));
    if (bad.length) wrong++;
    if (names.length || SHOW) console.log(`${bad.length ? 'WRONG ' : ''}lane ${n} (${l.kind}, ${(l.share * 100).toFixed(0)}%) ${name}: ${names.map((b) => `${mm(b)} mm in the ${b} (stretch ${[...new Set(inWall[b])].join()})`).join('; ') || 'clear of the walls'}${SHOW ? '\n  ' + row : ''}`);
  });
}
// ... none out through the side of its vessel, and no turn sharper than TIGHT: the radius of the circle through each
// sample and the ones 4 mm before and after it.
lanes.forEach((l, n) => {
  const { pts, mark } = lineThrough(l.pts, 1), at = Array.from({ length: pts.length / 3 }, (_, i) => [pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]]), tight = [Infinity, Infinity, Infinity, Infinity];
  let out = 0;
  at.forEach((p, i) => {
    const part = l.parts.findIndex(([end]) => i <= mark[end]);
    if (l.tubes[part] && i > 3 && i < at.length - 4 && l.tubes[part].at(p) < -0.5 && Math.min(...l.parts.map(([end]) => Math.abs(i - mark[end]))) > 9) { out++; if (SHOW) console.log(`  lane ${n}, ${p.map((x) => x.toFixed(0)).join()}: ${l.tubes[part].at(p).toFixed(1)} mm from its vessel's wall, ${i - mark[l.parts[2][0]]} mm past the outlet valve`); }
    if (i < 4 || i > at.length - 5) return;
    const a = at[i - 4], c = at[i + 4], area = len(cross(sub(p, a), sub(c, a))) / 2;
    tight[part] = Math.min(tight[part], (dist(p, a) * dist(c, p) * dist(a, c)) / (4 * Math.max(1e-6, area)));
  });
  const bad = Math.min(...tight) < TIGHT || out > 0;
  if (bad) wrong++;
  console.log(`${bad ? 'WRONG ' : ''}lane ${n}: tightest turns, mm of radius, vein ${tight[0].toFixed(0)}, atrium ${tight[1].toFixed(1)}, ventricle ${tight[2].toFixed(1)}, artery ${tight[3].toFixed(0)}${out ? `; ${out} mm outside its vessel` : ''}`);
});
// ... and each goes through the middle of its inlet valve while that is open.
lanes.forEach((l, n) => {
  const { pts } = lineThrough(l.pts, 0.5), { middles, along, s } = l.valve, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const off = middles.map(() => Infinity), lean = middles.map(() => 0);
  let before = null;
  for (let i = 0; i < pts.length; i += 3) {
    const rough = [pts[i], pts[i + 1], pts[i + 2]];
    if (dist(rough, middles[1].rest) > 30) { before = null; continue; }
    const p = moved(rough, s);
    if (before) middles.forEach((m, k) => { if (dot(sub(before, m.now), along) < 0 && dot(sub(p, m.now), along) >= 0 && dist(p, m.now) < off[k]) { off[k] = dist(p, m.now); lean[k] = (Math.acos(Math.min(1, dot(unit(sub(p, before)), along))) * 180) / Math.PI; } });
    before = p;
  }
  const bad = Math.max(...off) > MIDDLE;
  if (bad) wrong++;
  console.log(`${bad ? 'WRONG ' : ''}lane ${n}: through its open inlet valve ${off.map((x) => x.toFixed(1)).join(', ')} mm from the middle, ${lean.map((x) => x.toFixed(0)).join(', ')} degrees off its axis (${DOWN.join(', ')} mm below the ring)`);
});
// Where the lanes of the two lungs part in the trunk: how far apart they are, by the way from the valve.
if (SHOW) { const [r, t] = [lanes[0], lanes[1]].map((l) => l.pts.slice(l.parts[2][0])); console.log('trunk, mm between the lanes to the two lungs, every', WIRE.out, 'mm:', r.map((p, i) => (t[i] ? dist(p, t[i]).toFixed(0) : '')).join(' ')); }
if (SHOW) for (const l of lanes) console.log(l.kind, l.share, 'points', l.pts.length, 'stretches', JSON.stringify(l.parts));
if (wrong && !process.env.ANYWAY) { console.error(`${wrong} lanes are wrong: nothing written (ANYWAY=1 writes it all the same)`); process.exit(1); }

head.flow = { lanes: lanes.map((l) => ({ kind: l.kind, share: l.share, parts: l.parts, pts: l.pts.flat().map((x) => +x.toFixed(1)) })) };
writeFileSync(FILE, '[' + records.map((r) => JSON.stringify(r)).join(',\n') + ']'); // (a line a part, as build-beat.mjs writes it)
console.log(`${path.basename(FILE)}: ${lanes.length} lanes, ${lanes.reduce((s, l) => s + l.pts.length, 0)} points, ${(JSON.stringify(head.flow).length / 1024).toFixed(1)} KB; the vessels hold ${[['upper vena cava', upper], ['lower vena cava', lower], ['aorta', aorta], ['trunk and left branch', toLeft], ['trunk and right branch', toRight]].map(([n, l]) => `${n} ${holds(l).toFixed(0)} mL`).join(', ')}`);
