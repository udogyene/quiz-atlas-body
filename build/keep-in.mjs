// What lies inside an organ goes with it: the airways and the vessels of the lungs, when `npm run
// untangle` has moved the lungs (which calls this last, before follow.mjs). They go as the lung round
// them went, the less the nearer the heart and the windpipe, which stay. Then what was inside and
// is not any more is drawn back in, with what is round it, until nothing new comes through the surface.
import { Vector3 } from 'three';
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

export function keepIn(all, log = () => {}) {
  for (const { of, inside, root, all: whole } of KEPT) {
    const shell = all.filter((m) => of.test(m.base));
    if (!shell.length) continue;
    const roots = all.filter((m) => root.test(m.base)), move = field(shell);
    const before = shell.map((m) => ({ ...m, pos: m.rest, tree: null, lump: null }));
    for (const m of all.filter((m) => inside.test(m.base))) {
      const n = m.pos.length / 3, was = new Float64Array(n), go = new Float64Array(n * 3), away = new Uint8Array(n), own = m.pos;
      for (let v = 0; v < n; v++) {
        const [x, y, z] = [m.rest[v * 3], m.rest[v * 3 + 1], m.rest[v * 3 + 2]];
        was[v] = depth(before, x, y, z).d;
        let far = Infinity;
        for (const r of roots) far = Math.min(far, tree(r).closestPointToPoint(spot.set(x, y, z), {}).distance);
        const t = Math.max(0, Math.min(1, (far - 8) / 30)), w = t * t * (3 - 2 * t), D = move(x, y, z);
        away[v] = far > 45 && whole.test(m.base) ? 1 : 0;
        for (let k = 0; k < 3; k++) go[v * 3 + k] = (own[v * 3 + k] - m.rest[v * 3 + k]) * (1 - w) + D[k] * w;
      }
      // What has to be inside: the points that were, and all that is well away from the root; and the edges
      // between two such, looked at every few millimetres (a straight piece cuts across a hollow of the surface).
      const must = was.map((d, v) => (away[v] ? DEPTH : d > 0.05 ? Math.min(d, DEPTH) : 0)), look = [], seen = new Set();
      for (let v = 0; v < n; v++) if (must[v]) look.push([v, v, 0]);
      for (let t = 0; t < m.idx.length; t++) {
        const a = m.idx[t], b = m.idx[t % 3 === 2 ? t - 2 : t + 1], k = Math.min(a, b) * 1e6 + Math.max(a, b);
        if (seen.has(k) || !must[a] || !must[b]) continue;
        seen.add(k);
        const l = Math.hypot(...[0, 1, 2].map((e) => m.rest[a * 3 + e] - m.rest[b * 3 + e])), parts = Math.min(8, Math.floor(l / 2.5));
        for (let e = 1; e < parts; e++) look.push([a, b, e / parts]);
      }
      const pos = new Float32Array(n * 3), place = () => { for (let i = 0; i < n * 3; i++) pos[i] = m.rest[i] + go[i]; };
      const at = ([a, b, f]) => [0, 1, 2].map((k) => pos[a * 3 + k] * (1 - f) + pos[b * 3 + k] * f);
      const count = () => look.filter((l) => depth(shell, ...at(l)).d < 0).length;
      place();
      const first = count();
      for (let round = 0; round < 40; round++) {
        const push = [], core = [];
        // (in the thin rim of a lobe there is no room: what is stuck there draws back to its own branch)
        if (round >= 12) for (let v = 0; v < n; v += 3) if (must[v] && depth(shell, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]).d > 3) core.push(v);
        for (const l of look) {
          const want = Math.min(must[l[0]], must[l[1]]), [x, y, z] = at(l), { d, to } = depth(shell, x, y, z);
          if (d >= want * 0.85) continue;
          const u = [to.x - x, to.y - y, to.z - z], q = Math.hypot(...u) || 1, s = d < 0 ? (q + want) / q : -(want - d) / q; // inward
          if (core.length) {
            let best = Infinity, c = null;
            for (const v of core) { const e = (pos[v * 3] - x) ** 2 + (pos[v * 3 + 1] - y) ** 2 + (pos[v * 3 + 2] - z) ** 2; if (e < best) { best = e; c = v; } }
            const D = [pos[c * 3] - x, pos[c * 3 + 1] - y, pos[c * 3 + 2] - z], e = Math.sqrt(best) || 1;
            for (const v of new Set([l[0], l[1]])) push.push([v, D.map((q0) => (q0 / e) * Math.min(1.2, e * 0.5))]);
            continue;
          }
          for (const v of new Set([l[0], l[1]])) push.push([v, u.map((c) => c * s)]);
        }
        if (!push.length) break;
        // (a push takes along what is within a few millimetres, so that a branch bends and is not pinched)
        const add = new Float64Array(n * 3), felt = new Float64Array(n);
        for (const [v, D] of push) for (let j = 0; j < n; j++) {
          const e = (m.rest[j * 3] - m.rest[v * 3]) ** 2 + (m.rest[j * 3 + 1] - m.rest[v * 3 + 1]) ** 2 + (m.rest[j * 3 + 2] - m.rest[v * 3 + 2]) ** 2;
          if (e > 100) continue;
          const f = Math.exp(-e / 18); felt[j] += f; for (let k = 0; k < 3; k++) add[j * 3 + k] += D[k] * f;
        }
        for (let j = 0; j < n; j++) if (felt[j]) for (let k = 0; k < 3; k++) go[j * 3 + k] += add[j * 3 + k] / Math.max(felt[j], 1);
        place();
      }
      m.pos = pos; m.tree = m.lump = null;
      const b = (m.box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); pos.forEach((x, i) => { const k = i % 3; b[k] = Math.min(b[k], x); b[k + 3] = Math.max(b[k + 3], x); });
      log(`  ${m.name} goes with ${shell.length} lobes: of ${look.length} places looked at ${first} were out, ${count()} still are`);
    }
  }
}
