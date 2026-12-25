// What lies inside an organ goes with it: the airways and the vessels of the lungs, when `npm run
// untangle` has moved the lungs (which calls this last, before follow.mjs). They go as the lung round
// them went, the less the nearer the heart and the windpipe, which stay. Then what was inside and
// is not any more is drawn back in, with what is round it, until nothing new comes through the surface.
import { Vector3, Ray, DoubleSide } from 'three';
import { windingFast, tree } from './overlaps.mjs';
import { field } from './follow.mjs';

const KEPT = [ // (the second: the names in the opened lungs' own file)
  { of: /lobe of lung/, inside: /^(bronchi|pulmonary arteries|pulmonary veins)$/, root: /atrium|ventricle|^(trachea|ascending aorta|aortic arch)$/, all: /./ },
  { of: /^(left|right) (upper|middle|lower) lobe$/, inside: /bronch|^segments of|^pulmonary/, root: /^trachea$/, all: /^segments/ },
];
const DEPTH = 1; // mm under the surface, or as deep as it was
const spot = new Vector3();

// How deep a point is in the organ (its lobes together): below nothing, outside. And the way in.
export function depth(shell, x, y, z) {
  let inside = null, near = null;
  for (const c of shell) {
    const h = tree(c).closestPointToPoint(spot.set(x, y, z), {});
    if (Math.abs(windingFast(c, x, y, z)) > 0.5) { if (!inside || h.distance > inside.distance) inside = h; } else if (!near || h.distance < near.distance) near = h;
  }
  const h = inside || near;
  return { d: inside ? h.distance : -h.distance, to: h.point };
}

// The lobes of the lungs and the liver are made of pieces that only touch: along a seam the points of
// one piece lie on the edges of the next, without being joined to them. Moved apart by a third of a
// millimetre, a seam is a crack, and what is inside shows through it. So where a point lay on
// an edge, it is put back on that edge, the two meeting halfway, and what is near goes some of the way.
export function mendSeams(all, log = () => {}) {
  for (const m of all.filter((x) => /lobe of lung|^liver$/.test(x.base))) {
    const P = m.rest, n = P.length / 3, at = new Map(), id = new Int32Array(n), open = new Map();
    for (let v = 0; v < n; v++) { const k = P[v * 3] + ',' + P[v * 3 + 1] + ',' + P[v * 3 + 2]; if (!at.has(k)) at.set(k, v); id[v] = at.get(k); }
    const near = new Map(), join = (a, b) => { if (!near.has(a)) near.set(a, new Set()); near.get(a).add(b); };
    for (let t = 0; t < m.idx.length; t++) { const a = id[m.idx[t]], b = id[m.idx[t % 3 === 2 ? t - 2 : t + 1]], k = Math.min(a, b) * 1e6 + Math.max(a, b); open.set(k, (open.get(k) || 0) + 1); join(a, b); join(b, a); }
    const rim = [...open].filter(([, c]) => c === 1).map(([k]) => [Math.floor(k / 1e6), k % 1e6]), ties = [];
    for (const v of new Set(rim.flat())) {
      let best = null;
      for (const [a, b] of rim) {
        if (a === v || b === v) continue;
        let l = 0, f = 0;
        for (let k = 0; k < 3; k++) { const u = P[b * 3 + k] - P[a * 3 + k]; l += u * u; f += u * (P[v * 3 + k] - P[a * 3 + k]); }
        f = Math.max(0, Math.min(1, f / (l || 1)));
        let d = 0;
        for (let k = 0; k < 3; k++) d += (P[a * 3 + k] + f * (P[b * 3 + k] - P[a * 3 + k]) - P[v * 3 + k]) ** 2;
        if (!best || d < best[3]) best = [v, a, b, d, f];
      }
      if (best && best[3] < 0.35 ** 2) ties.push(best);
    }
    if (!ties.length) continue;
    const pos = Float64Array.from(m.pos), was = pos.slice(), gap = ([v, a, b, , f]) => [0, 1, 2].map((k) => pos[a * 3 + k] * (1 - f) + pos[b * 3 + k] * f - pos[v * 3 + k]);
    const widest = () => Math.max(...ties.map((t) => Math.hypot(...gap(t)))), first = widest();
    if (first < 0.05) continue;
    for (let it = 0; it < 60; it++) for (const t of ties) { const [v, a, b, , f] = t, g = gap(t); for (let k = 0; k < 3; k++) { pos[v * 3 + k] += g[k] * 0.5; pos[a * 3 + k] -= g[k] * 0.5 * (1 - f); pos[b * 3 + k] -= g[k] * 0.5 * f; } }
    const go = pos.map((x, i) => x - was[i]), held = new Set(ties.flatMap(([v, a, b]) => [v, a, b])), D = go.slice();
    for (let it = 0; it < 12; it++) for (const [v, l] of near) if (!held.has(v)) for (let k = 0; k < 3; k++) { let x = 0; for (const j of l) x += D[j * 3 + k]; D[v * 3 + k] = (x / l.size) * 0.85; }
    m.pos = Float32Array.from(m.pos, (x, i) => was[id[Math.floor(i / 3)] * 3 + (i % 3)] + D[id[Math.floor(i / 3)] * 3 + (i % 3)]);
    m.tree = m.lump = null;
    log(`  ${m.name}: ${ties.length} points on seams, ${first.toFixed(2)} mm apart at most, now ${widest().toFixed(2)}`);
  }
}

// The way each point's tube runs there: its centre, halfway to the wall across. (The airways and vessels are drawn as
// many short tubes, one on the end of the next.) What moves by its centre keeps its girth: moved point by point, by
// moves that differ from one side of a tube to the other, tubes came out pressed flat and twisted.
export function centres(m) {
  const P = m.rest, n = P.length / 3, at = new Map(), id = new Int32Array(n), p = [], root = (x) => { while (p[x] !== x) x = p[x] = p[p[x]]; return x; };
  for (let v = 0; v < n; v++) { const k = P[v * 3].toFixed(2) + ',' + P[v * 3 + 1].toFixed(2) + ',' + P[v * 3 + 2].toFixed(2); if (!at.has(k)) { at.set(k, at.size); p.push(p.length); } id[v] = at.get(k); }
  const N = new Float64Array(p.length * 3), near = p.map(() => new Set()), own = new Map();
  for (let t = 0; t < m.idx.length; t += 3) {
    const [a, b, c] = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], e = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]), f = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k]);
    const x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) N[id[v] * 3 + k] += x[k];
    for (const [q, r] of [[a, b], [b, c], [c, a]]) { near[id[q]].add(id[r]); near[id[r]].add(id[q]); p[root(id[q])] = root(id[r]); }
  }
  for (let t = 0; t < m.idx.length; t += 3) { const r = root(id[m.idx[t]]); if (!own.has(r)) own.set(r, []); own.get(r).push(m.idx[t], m.idx[t + 1], m.idx[t + 2]); }
  // How wide it is: from the point, a small cone of looks inward; the middle one of the distances (a single look may run along the tube).
  const C = new Float64Array(p.length * 3), wide = new Float64Array(p.length), way = new Array(p.length), ray = new Ray(), done = new Uint8Array(p.length);
  for (let v = 0; v < n; v++) {
    const i = id[v]; if (done[i]) continue;
    done[i] = 1; for (let k = 0; k < 3; k++) C[i * 3 + k] = P[v * 3 + k];
    const T = own.get(root(i)); if (!T) continue;
    const bvh = tree((T.mesh ||= { pos: P, idx: Uint32Array.from(T) })), d = new Vector3(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).normalize();
    const e = new Vector3(Math.abs(d.x) < 0.8 ? 1 : 0, Math.abs(d.x) < 0.8 ? 0 : 1, 0).cross(d).normalize(), f = new Vector3().crossVectors(d, e), sides = [];
    for (const s of [1, -1]) {
      const hits = [];
      for (let q = 0; q < 13; q++) {
        const tilt = q ? (q % 2 ? 0.35 : 0.6) : 0, turn = (q * Math.PI) / 6;
        ray.origin.set(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); ray.direction.copy(d).multiplyScalar(s).addScaledVector(e, Math.cos(turn) * tilt).addScaledVector(f, Math.sin(turn) * tilt).normalize();
        let near1 = Infinity; for (const h of bvh.raycast(ray, DoubleSide)) if (h.distance > 0.3) near1 = Math.min(near1, h.distance);
        if (near1 < 24) hits.push(near1 / Math.sqrt(1 + tilt * tilt));
      }
      hits.sort((x, y) => x - y); sides.push({ s, many: hits.length, w: hits[Math.floor(hits.length / 2)] });
    }
    sides.sort((x, y) => y.many - x.many || x.w - y.w);
    if (sides[0].many < 4) continue;
    wide[i] = sides[0].w; way[i] = d.multiplyScalar(sides[0].s);
  }
  for (let it = 0; it < 2; it++) { const was = wide.slice(); near.forEach((l, i) => { const w = [i, ...l].map((j) => was[j]).filter((x) => x).sort((x, y) => x - y); if (w.length) wide[i] = w[Math.floor((w.length - 1) / 2)]; }); }
  for (let i = 0; i < p.length; i++) if (way[i]) for (let k = 0; k < 3; k++) C[i * 3 + k] += way[i].getComponent(k) * wide[i] * 0.5;
  return { id, C, count: p.length };
}

const SMOOTH = 14, BEND = 11; // mm: over how much of a tube its way with the lung, and a push back in, are spread

export function keepIn(all, log = () => {}) {
  for (const { of, inside, root, all: whole } of KEPT) {
    const shell = all.filter((m) => of.test(m.base));
    if (!shell.length) continue;
    const roots = all.filter((m) => root.test(m.base)), move = field(shell), lead = all.filter((m) => m.base === 'trachea'), top = lead.length ? field(lead) : () => [0, 0, 0];
    const before = shell.map((m) => ({ ...m, pos: m.rest, tree: null, lump: null })), list = all.filter((m) => inside.test(m.base));
    // Together, by their centres: tubes that end on each other go on doing so.
    const mids = [], of1 = [], must = [], out = [], girth = [];
    for (const m of list) {
      const { id, C, count } = centres(m), base = mids.length / 3;
      for (let i = 0; i < count * 3; i++) mids.push(C[i]);
      id.forEach((i, v) => { girth[base + i] = Math.hypot(m.rest[v * 3] - C[i * 3], m.rest[v * 3 + 1] - C[i * 3 + 1], m.rest[v * 3 + 2] - C[i * 3 + 2]); });
      of1.push(Array.from(id, (i) => i + base));
    }
    const n = mids.length / 3, C = Float64Array.from(mids), raw = new Float64Array(n * 3), far = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const c = [C[i * 3], C[i * 3 + 1], C[i * 3 + 2]];
      far[i] = Infinity; for (const r of roots) far[i] = Math.min(far[i], tree(r).closestPointToPoint(spot.set(...c), {}).distance);
      const t = Math.max(0, Math.min(1, (far[i] - 8) / 30)), w = t * t * (3 - 2 * t), D = move(...c), T = top(...c), q = lead.length ? Math.max(0, 1 - tree(lead[0]).closestPointToPoint(spot.set(...c), {}).distance / 30) : 0;
      for (let k = 0; k < 3; k++) raw[i * 3 + k] = D[k] * w * (1 - q) + T[k] * q;
    }
    const spread = (from, size) => { const to = new Float64Array(n * 3); for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < n; j++) { const e = (C[i * 3] - C[j * 3]) ** 2 + (C[i * 3 + 1] - C[j * 3 + 1]) ** 2 + (C[i * 3 + 2] - C[j * 3 + 2]) ** 2; if (e > size * size * 9) continue; const f = Math.exp(-e / (2 * size * size)); s += f; for (let k = 0; k < 3; k++) to[i * 3 + k] += from[j * 3 + k] * f; } for (let k = 0; k < 3; k++) to[i * 3 + k] /= s; } return to; };
    const go = spread(raw, SMOOTH);
    const thin = new Float64Array(n); // how much of its girth a tube gives up, where a lobe's rim has no room for it
    // What has to be inside: the points that were, and all that is well away from the root; and the edges
    // between two such, looked at every few millimetres (a straight piece cuts across a hollow of the surface).
    list.forEach((m, a) => {
      const look = [], seen = new Set(), P = m.rest, want = of1[a].map((c, v) => {
        if (/^pulmonary/.test(m.base)) return 0; // (the vessels are short, and go in and out there)
        if (far[c] > 45 && whole.test(m.base)) return DEPTH;
        // (Near the root: the small branches, also one that was drawn half out. The great ones come in there, and only go along.)
        if (girth[c] > 3.5 || (far[c] < 30 && Math.abs(C[c * 3]) < 65)) return 0;
        const d = depth(before, P[v * 3], P[v * 3 + 1], P[v * 3 + 2]).d;
        return d > 0.05 ? Math.min(d, DEPTH) : d > -4 && whole.test(m.base) ? DEPTH : 0;
      });
      want.forEach((w, v) => { if (w) look.push([v, v, 0, w]); });
      for (let t = 0; t < m.idx.length; t++) {
        const p = m.idx[t], q = m.idx[t % 3 === 2 ? t - 2 : t + 1], k = Math.min(p, q) * 1e6 + Math.max(p, q);
        if (seen.has(k) || !want[p] || !want[q]) continue;
        seen.add(k);
        const parts = Math.min(8, Math.floor(Math.hypot(...[0, 1, 2].map((e) => P[p * 3 + e] - P[q * 3 + e])) / 2.5));
        for (let e = 1; e < parts; e++) look.push([p, q, e / parts, Math.min(want[p], want[q])]);
      }
      must.push(look); out.push(new Float32Array(P.length));
    });
    const place = () => list.forEach((m, a) => { for (let i = 0; i < m.rest.length; i++) { const c = of1[a][Math.floor(i / 3)], k = i % 3; out[a][i] = m.rest[i] + go[c * 3 + k] + (C[c * 3 + k] - m.rest[i]) * thin[c]; } });
    const at = (a, [p, q, f]) => [0, 1, 2].map((k) => out[a][p * 3 + k] * (1 - f) + out[a][q * 3 + k] * f);
    const count = (by) => list.map((m, a) => must[a].filter((l) => depth(shell, ...at(a, l)).d < by).length);
    place();
    const first = count(0);
    let stale = null; // the centres that moved in the last round: the rest need not be looked at again
    const ok = must.map((l) => new Uint8Array(l.length));
    for (let round = 0; round < 40; round++) {
      const push = new Map(); // by centre: the furthest that a point round it has to go
      list.forEach((m, a) => must[a].forEach((l, i) => {
        if (ok[a][i] && !(stale[of1[a][l[0]]] || stale[of1[a][l[1]]])) return;
        const [x, y, z] = at(a, l), { d, to } = depth(shell, x, y, z), want = l[3];
        ok[a][i] = d >= want * 0.85 ? 1 : 0;
        if (ok[a][i]) return;
        const u = [to.x - x, to.y - y, to.z - z], q = Math.hypot(...u) || 1, s = d < 0 ? (q + want) / q : -(want - d) / q, by = Math.abs(s) * q;
        for (const v of new Set([l[0], l[1]])) { const c = of1[a][v], had = push.get(c); if (!had || had.by < by) push.set(c, { by, u: u.map((e) => e * s) }); }
      }));
      if (!push.size) break;
      const add = new Float64Array(n * 3), felt = new Float64Array(n), less = new Float64Array(n);
      for (const [c, { u }] of push) for (let j = 0; j < n; j++) {
        const e = (C[j * 3] - C[c * 3]) ** 2 + (C[j * 3 + 1] - C[c * 3 + 1]) ** 2 + (C[j * 3 + 2] - C[c * 3 + 2]) ** 2;
        if (e > BEND * BEND * 9) continue;
        const f = Math.exp(-e / (2 * BEND * BEND)); felt[j] += f; for (let k = 0; k < 3; k++) add[j * 3 + k] += u[k] * f;
        if (round >= 20 && girth[j] < 1.6) less[j] = Math.max(less[j], 0.04 * Math.exp(-e / 32));
      }
      stale = felt;
      for (let j = 0; j < n; j++) thin[j] = Math.min(0.6, thin[j] + less[j]);
      for (let j = 0; j < n; j++) if (felt[j]) for (let k = 0; k < 3; k++) go[j * 3 + k] += (add[j * 3 + k] / Math.max(felt[j], 1)) * 0.6;
      place();
    }
    const last = count(0);
    const airways = list.map((m, a) => ({ name: m.name, base: m.base, pos: out[a], idx: m.idx })).filter((m) => !/^pulmonary/.test(m.base));
    joinEnds(airways, lead, log);
    list.forEach((m, a) => {
      m.pos = out[a]; m.tree = m.lump = null;
      const b = (m.box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); let most = 0;
      m.pos.forEach((x, i) => { const k = i % 3; b[k] = Math.min(b[k], x); b[k + 3] = Math.max(b[k + 3], x); if (!k) most = Math.max(most, Math.hypot(x - m.rest[i], m.pos[i + 1] - m.rest[i + 1], m.pos[i + 2] - m.rest[i + 2])); });
      log(`  ${m.name} goes with ${shell.length} lobes, by up to ${most.toFixed(1)} mm: of ${must[a].length} places looked at ${first[a]} were out, ${last[a]} still are`);
    });
    log(`  thinner by a tenth or more: ${thin.filter((x) => x > 0.1).length} of ${n}, by ${(100 * Math.max(...thin)).toFixed(0)}% at most`);
  }
}

// The lower outer corners of the lungs, thin there, came out of the untangling dented and crumpled, by up to 9.5 mm where
// 5 was asked: a few points far apart, each pushed its own way. Their moves are spread out, so that the corner bends
// as one. Gives how much more each place moves (for the opened lungs' lobes).
export function smoothCorners(all, size = 14) {
  const lobes = all.filter((m) => /lower lobe of lung|middle lobe of lung/.test(m.base)), now = lobes.map((m) => m.pos.slice()), P = [], D = [];
  for (const m of lobes) for (let i = 0; i < m.pos.length; i += 3) { P.push([m.rest[i], m.rest[i + 1], m.rest[i + 2]]); D.push([0, 1, 2].map((k) => m.pos[i + k] - m.rest[i + k])); }
  const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let j = 0;
  for (const m of lobes) {
    const pos = Float32Array.from(m.pos);
    for (let i = 0; i < m.pos.length; i += 3, j++) {
      const w = step(50, 80, Math.abs(P[j][0])) * step(1185, 1160, P[j][2]);
      if (!w) continue;
      let s = 0; const d = [0, 0, 0];
      P.forEach((q, h) => { const e = (q[0] - P[j][0]) ** 2 + (q[1] - P[j][1]) ** 2 + (q[2] - P[j][2]) ** 2; if (e > size * size * 9) return; const f = Math.exp(-e / (2 * size * size)); s += f; for (let k = 0; k < 3; k++) d[k] += D[h][k] * f; });
      for (let k = 0; k < 3; k++) pos[i + k] += (d[k] / s - D[j][k]) * w;
    }
    m.pos = pos; m.tree = m.lump = null;
  }
  return field(lobes.map((m, i) => ({ pos: Float32Array.from(m.pos, (x, k) => m.rest[k] + x - now[i][k]), rest: m.rest })));
}

// The tubes as they were drawn stop on each other, some a millimetre or two short, and where two meet at an angle a wedge
// stays open on the outside of the bend. So the end of a tube that starts on another goes on into it, along its own
// way: until all of the rim is inside, or, where two ends of one girth meet, until the bend is filled. Only the rim's corners move.
export function joinEnds(list, others = [], log = () => {}) {
  const parts = [];
  for (const m of [...list, ...others]) {
    const P = m.pos, at = new Map(), id = [], p = [], same = [], root = (x) => { while (p[x] !== x) x = p[x] = p[p[x]]; return x; };
    for (let v = 0; v < P.length / 3; v++) { const k = [0, 1, 2].map((i) => P[v * 3 + i].toFixed(2)).join(); if (!at.has(k)) { at.set(k, p.length); p.push(p.length); same.push([]); } id[v] = at.get(k); same[id[v]].push(v); }
    for (let t = 0; t < m.idx.length; t += 3) { p[root(id[m.idx[t]])] = root(id[m.idx[t + 1]]); p[root(id[m.idx[t + 1]])] = root(id[m.idx[t + 2]]); }
    const own = new Map();
    for (let t = 0; t < m.idx.length; t += 3) { const r = root(id[m.idx[t]]); if (!own.has(r)) own.set(r, []); own.get(r).push(m.idx[t], m.idx[t + 1], m.idx[t + 2]); }
    for (const idx of own.values()) {
      const part = { m, pos: P, idx: Uint32Array.from(idx), ends: [], fixed: others.includes(m) }, edges = new Map(), near = new Map(), put = (a, b) => { if (!near.has(a)) near.set(a, new Set()); near.get(a).add(b); };
      for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = id[idx[t + k]], b = id[idx[t + ((k + 1) % 3)]]; if (a === b) continue; const e = Math.min(a, b) * 1e6 + Math.max(a, b); edges.set(e, (edges.get(e) || 0) + 1); put(a, b); put(b, a); }
      const rim = new Map(), link = (a, b) => { if (!rim.has(a)) rim.set(a, []); rim.get(a).push(b); }, seen = new Set(), of = (i) => [0, 1, 2].map((k) => P[same[i][0] * 3 + k]);
      for (const [e, c] of edges) if (c === 1) { const a = Math.floor(e / 1e6), b = e % 1e6; link(a, b); link(b, a); }
      for (const s of rim.keys()) {
        if (seen.has(s)) continue;
        const ring = [], todo = [s];
        while (todo.length) { const x = todo.pop(); if (seen.has(x)) continue; seen.add(x); ring.push(x); todo.push(...rim.get(x)); }
        if (ring.length < 5) continue;
        const pts = ring.map(of), c = [0, 1, 2].map((k) => pts.reduce((q, x) => q + x[k], 0) / pts.length), back = [...new Set(ring.flatMap((i) => [...near.get(i)]))].filter((i) => !ring.includes(i)).map(of);
        if (!back.length) continue;
        const n = new Vector3(); // (square to the rim, away from the tube)
        for (let i = 1; i < pts.length; i++) { const u = new Vector3(...pts[i]).sub(new Vector3(...c)); for (let j = 0; j < i; j++) { const w = u.clone().cross(new Vector3(...pts[j]).sub(new Vector3(...c))); if (w.dot(n) < 0) w.negate(); n.add(w); } }
        n.normalize(); if (n.dot(new Vector3(...[0, 1, 2].map((k) => c[k] - back.reduce((q, x) => q + x[k], 0) / back.length))) < 0) n.negate();
        part.ends.push({ c: new Vector3(...c), n, r: pts.reduce((q, x) => q + Math.hypot(x[0] - c[0], x[1] - c[1], x[2] - c[2]), 0) / pts.length, corners: ring.map((i) => same[i].filter((v) => idx.includes(v))) });
      }
      parts.push(part);
    }
  }
  const moves = [], within = (x, me) => parts.some((q) => q !== me && Math.abs(windingFast(q, x.x, x.y, x.z)) > 0.5);
  let bends = 0, short = 0; const loose = [];
  for (const part of parts) {
    if (part.fixed) continue;
    const widest = Math.max(...part.ends.map((e) => e.r));
    for (const end of part.ends) {
      let hit = null;
      for (const q of parts) { if (q === part) continue; for (const v of [end.c, ...end.corners.map((l) => new Vector3(...[0, 1, 2].map((k) => part.pos[l[0] * 3 + k])))]) { const h = tree(q).closestPointToPoint(v, {}); if (!hit || h.distance < hit.d) hit = { d: h.distance, q }; } }
      let mate = null; // another tube's end right here
      for (const q of parts) if (q !== part) for (const e of q.ends) { const d = e.c.distanceTo(end.c); if (d < Math.max(1.5, end.r * 0.8) && (!mate || d < mate.d)) mate = { d, e, q }; }
      if (!mate && (hit.d > 2.5 || end.r < widest * 0.95)) continue; // (a tip, which only passes near)
      const points = end.corners.map((l) => new Vector3(...[0, 1, 2].map((k) => part.pos[l[0] * 3 + k]))), sunk = (t) => points.filter((x) => within(x.clone().sub(end.c).multiplyScalar(0.97).add(end.c).addScaledVector(end.n, t), part)).length;
      // (How far the corner that is furthest from any other tube is: ends that fit are left alone.)
      const open = Math.max(...points.map((x) => (within(x, part) ? 0 : Math.min(...parts.filter((q) => q !== part).map((q) => tree(q).closestPointToPoint(x, {}).distance)))));
      if (open < 0.35 || (others[0] && tree(others[0]).closestPointToPoint(end.c, {}).distance < 9)) continue; // (the windpipe's fork is drawn whole)
      if (mate) {
        const turn = Math.acos(Math.max(-1, Math.min(1, -end.n.dot(mate.e.n))));
        // (One of the two goes on, the thinner one, well inside the other's girth, so that the seam stays a clean ring.)
        if (end.r > mate.e.r + 0.05 || moves.some((x) => x[1] === mate.e)) continue;
        moves.push([part, end, Math.min(end.r * 0.7, end.r * Math.tan(Math.min(turn, 2) / 2) + mate.d + 0.3), 0.8]); bends++;
        if (process.env.SHOW) log(`    ${part.m.name} ${end.c.toArray().map(Math.round)} r ${end.r.toFixed(1)} on ${mate.q.m.name}: turn ${((turn * 180) / Math.PI).toFixed(0)}, apart ${mate.d.toFixed(1)}, open ${open.toFixed(1)}, by ${moves.at(-1)[2].toFixed(1)}`);
        continue;
      }
      let best = { t: 0, in: sunk(0) };
      for (let t = 0.25; t <= end.r * 1.6 + 2 && best.in < points.length; t += 0.25) { const n = sunk(t); if (n > best.in) best = { t, in: n }; }
      if (best.in < points.length) loose.push(`${part.m.name} ${end.c.toArray().map(Math.round)} ${best.in}/${points.length} open ${open.toFixed(1)}`);
      if (best.t) { moves.push([part, end, best.t, 0.97]); short++; }
    }
  }
  for (const [part, end, t, girth] of moves) for (const l of end.corners) for (const v of l) for (let k = 0; k < 3; k++) { const c = end.c.getComponent(k); part.pos[v * 3 + k] = c + (part.pos[v * 3 + k] - c) * girth + end.n.getComponent(k) * t; }
  log(`  ${parts.length} tubes: ${short} ends run on into the tube they start from, ${bends} fill a bend, ${loose.length} with a corner still out${process.env.SHOW ? ' (' + loose.join('; ') + ')' : ''}; by up to ${Math.max(0, ...moves.map((x) => x[2])).toFixed(1)} mm`);
}

// The windpipe, pushed by the arch of the aorta point by point, had folds: it goes ring by ring, each as its points go on
// the whole, and changes slowly along its length.
export function steadyWindpipe(all, size = 7) {
  const m = all.find((x) => x.base === 'trachea'); if (!m) return;
  const n = m.pos.length / 3, D = Float64Array.from(m.pos, (x, i) => x - m.rest[i]), pos = Float32Array.from(m.rest);
  for (let v = 0; v < n; v++) {
    let s = 0; const d = [0, 0, 0];
    for (let j = 0; j < n; j++) { const f = Math.exp(-((m.rest[j * 3 + 2] - m.rest[v * 3 + 2]) ** 2) / (2 * size * size)); s += f; for (let k = 0; k < 3; k++) d[k] += D[j * 3 + k] * f; }
    for (let k = 0; k < 3; k++) pos[v * 3 + k] += d[k] / s;
  }
  m.pos = pos; m.tree = m.lump = null;
}
