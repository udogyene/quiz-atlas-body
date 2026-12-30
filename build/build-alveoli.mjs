// The alveoli, modelled: `npm run alveoli` writes public/inside-alveoli.json, what the bronchiole of
// build-bronchiole.mjs leads to (src/body/closeup.js draws the two as one). It needs no source files.
//
// MODELLED, not scanned, after the textbooks' diagrams (OpenStax, The Respiratory Zone; P. J. Lynch's bronchial
// anatomy): the bronchiole's daughter carries on as a terminal bronchiole, which forks into three respiratory
// bronchioles with the first alveoli on their walls; each ends in an alveolar duct and sac, a bunch of alveoli
// round a common space. One bunch is left whole; one is cut open, so that the space inside and the cups of the
// alveoli show; one wears its net of capillaries, with the arteriole that feeds it and the venule that drains it.
// In the lung every bunch has that net, and the way from a terminal bronchiole to the last sacs forks some eight
// times more, to ten thousand alveoli: this is one last twig of it, at its true size. The walls and the
// capillaries are drawn thicker than they are (see the numbers below), or they could not be seen.
//
// How: as the bronchiole (model-skin.mjs). The outside is the tubes with their ribbons of muscle, run together
// with the alveoli, which are balls; the cut bunch is hollow (its air is the balls, the space they open into and
// the tube that leads there) and a plane takes its near half away. The vessels are tubes laid on the skin.
// Millimetres, in the bronchiole's own frame. For the breath (src/body/breathing.js) the file tells besides where the
// tubes' middles run, where each bunch hangs, the ways the air takes and the routes of the blood.
//
//   STEP=0.016 (mm) the grid, FINE=0.008 that of the bunch that is cut open; THIN=0.0035 how far the skin may move
//   when its faces are made fewer; SHOW=1 prints the parts.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import { V, line, by, nets, slopeOf, partsOn, shadeOf, pack, mulberry } from './model-skin.mjs';
import { main, side, PHASE, PITCH, HIGH, ribbons, rise, pleat } from './bronchiole-shape.mjs';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'inside-alveoli.json');
const STEP = Number(process.env.STEP || 0.016), FINE = Number(process.env.FINE || 0.008), THIN = Number(process.env.THIN || 0.0035);
const MELT = 0.1; // mm: how far round a fork the tubes run into each other
const ALVEOLUS = 0.1; // mm: an alveolus' radius, of its air (0.2 mm across: Ochs and others, 2004)
const WALL = 0.04; // mm: the wall round an alveolus, on the outside, where it is not cut
const THINWALL = 0.02; // mm: the same in the bunch that is cut open, and the wall between two alveoli (in the lung some 0.001 to 0.01)
const SEPTUM = THINWALL;
const SPACE = 0.2; // mm: the radius of the space that a bunch's alveoli open into (the duct, the sacs)
const CAPILLARY = 0.0095; // mm: a capillary's radius (in the lung some 0.004)
const smin = (a, b, k) => { const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k)); return b + (a - b) * h - k * h * (1 - h); };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const toSeg = (p, a, b) => { const ab = b.clone().sub(a), t = clamp01(p.clone().sub(a).dot(ab) / ab.lengthSq()); return p.distanceTo(a.clone().addScaledVector(ab, t)); };

// ---------------------------------------------------------------- the tubes
// The terminal bronchiole carries on from the end of the bronchiole's daughter, frame, count and all, so that
// the ribbons run on; it and one respiratory bronchiole are one line, the two others leave it.
const last = main.n - 1, E = main.pts[last], f = main.tan[last].clone(), rt = V(0, 1, 0).cross(f).normalize(), up = f.clone().cross(rt);
const at = (a, b, c, o = G) => o.clone().addScaledVector(f, a).addScaledVector(rt, b).addScaledVector(up, c); // forward, to the right, toward the eye
const G = E.clone().addScaledVector(f, 1.2).addScaledVector(rt, 0.04);
const through = line([[E, at(0.42, 0, 0, E), at(-0.45, -0.02, 0), G], [G, at(0.32, 0.02, 0), at(0.62, 0.02, 0.05), at(0.95, 0.1, 0.1)]], [0.33, 0.31, 0.29, 0.27, 0.25, 0.22, 0.2, 0.19], 40, { u: main.u[last], s: main.s[last] });
const left = line([[at(-0.32, 0, 0), at(0.05, -0.02, 0), at(0.36, -0.46, -0.05), at(0.6, -1.0, -0.13)]], [0.215, 0.2, 0.19, 0.185, 0.185]);
const right = line([[at(-0.25, 0.01, 0), at(0.1, 0.03, 0.02), at(0.28, 0.45, 0.1), at(0.42, 0.9, 0.18)]], [0.215, 0.2, 0.19, 0.185]);
// How far along the ribbons' winding each place of a line is (`far`): the windings tighten as a tube narrows.
const wound = (l, far0, pitch0) => { l.far = [far0]; for (let i = 1; i < l.n; i++) l.far.push(l.far[i - 1] + (l.s[i] - l.s[i - 1]) / (pitch0 * Math.min(1, (0.5 * (l.r[i] + l.r[i - 1])) / l.r[0]))); return l; };
const farAt = (l, q) => l.far[q.i] + (l.far[q.i + 1] - l.far[q.i]) * q.t;
wound(through, main.s[last] / PITCH, PITCH);
// (a side tube's ribbons begin as those of the tube it leaves, where it leaves it)
const leaving = (l, parent, phase) => {
  const A = by(parent, l.pts[0]), u = parent.u[A.i].clone().lerp(parent.u[A.i + 1], A.t), v = parent.v[A.i].clone().lerp(parent.v[A.i + 1], A.t), round = Math.atan2(l.u[0].dot(v), l.u[0].dot(u)) / Math.PI, far = farAt(parent, A);
  wound(l, 0, (parent.s[A.i + 1] - parent.s[A.i]) / (parent.far[A.i + 1] - parent.far[A.i]));
  return [phase[0] + round + far * 0.34, phase[1] + round - far * 0.34];
};
const TUBES = [
  { l: through, phase: PHASE, k: 0 },
  { l: left, phase: leaving(left, through, PHASE), k: 1.7 },
  { l: right, phase: leaving(right, through, PHASE), k: 3.1 },
];
// Where the terminal bronchiole ends and the respiratory ones begin, along the line that is both.
const FORK = by(through, G).s;

// ---------------------------------------------------------------- the alveoli
// A bunch: an alveolar duct that ends in two sacs, with alveoli all round the three: `ways` are the spaces'
// middle lines, each a rounded stretch. The alveoli are set on them at random and pushed apart until they lie
// evenly; each is as big as its neighbours leave it, and opens into the space by the best part of its width.
const rnd = mulberry(11), balls = [], BUNCHES = [];
function bunch(tube, name) {
  const l = tube.l, H = l.pts[l.n - 1], d = l.tan[l.n - 1].clone(), across = up.clone().cross(d).normalize(), rho = SPACE + 0.012;
  const a0 = H.clone().addScaledVector(d, 0.16), a1 = a0.clone().addScaledVector(d, 0.4);
  const ways = [[a0, a1], ...[-1, 1].map((side) => [a1, a1.clone().addScaledVector(d, 0.34 * Math.cos(0.62)).addScaledVector(across, side * 0.34 * Math.sin(0.62)).addScaledVector(up, side * 0.04)])];
  const from = (p, [a, b]) => { const ab = b.clone().sub(a); return a.clone().addScaledVector(ab, clamp01(p.clone().sub(a).dot(ab) / ab.lengthSq())); };
  const onto = (p) => { // onto the surface they sit on, and away from where the tube comes in
    for (let it = 0; it < 4; it++) {
      let c = null; for (const w of ways) { const q = from(p, w); if (!c || q.distanceTo(p) < c.distanceTo(p)) c = q; }
      const o = p.clone().sub(c); if (o.lengthSq() < 1e-12) o.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5);
      p.copy(c).addScaledVector(o.normalize(), rho);
      const inside = ways.map((w) => from(p, w)).find((q) => q.distanceTo(p) < rho - 1e-4);
      if (!inside) break;
      p.sub(inside).normalize().multiplyScalar(rho + 1e-3).add(inside);
    }
    const back = p.clone().sub(a0), along = back.dot(d), off = back.clone().addScaledVector(d, -along);
    if (along < 0 && off.length() < 0.21) {
      if (off.lengthSq() < 1e-12) off.copy(up);
      p.copy(a0).addScaledVector(d, along).addScaledVector(off.normalize(), 0.21);
      p.sub(a0).normalize().multiplyScalar(rho).add(a0);
    }
    return p;
  };
  const gap = 2 * ALVEOLUS + SEPTUM + 0.02, count = Math.round(1.86 / (1.02 * gap * gap));
  const pts = Array.from({ length: count }, () => { const w = ways[Math.floor(rnd() * 3)]; return onto(w[0].clone().lerp(w[1], rnd()).add(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5))); });
  for (let it = 0; it < 1500; it++) {
    const push = pts.map(() => V(0, 0, 0));
    for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) { const o = pts[i].clone().sub(pts[j]), q = o.length(); if (q < gap * 1.6) { o.multiplyScalar((0.06 * (gap * 1.6 - q)) / q); push[i].add(o); push[j].sub(o); } }
    pts.forEach((p, i) => onto(p.add(push[i])));
  }
  const first = balls.length, mid = V(0, 0, 0);
  pts.forEach((c, i) => {
    const near = pts.map((o, j) => (j === i ? 1e9 : c.distanceTo(o))).sort((a, b) => a - b), r = Math.max(0.082, Math.min(ALVEOLUS + 0.012, (near[0] - SEPTUM) / 2));
    // (outside, each swells until it presses against its neighbours)
    balls.push({ c, r, out: name === 'open' ? r + THINWALL : Math.max(r + WALL, Math.min(r + WALL + 0.03, 0.57 * ((near[0] + near[1] + near[2]) / 3))), bunch: BUNCHES.length }); mid.add(c);
  });
  mid.divideScalar(count);
  const b = { name, tube, ways, a0, d, across, first, count, mid, reach: Math.max(...pts.map((c) => c.distanceTo(mid))) + ALVEOLUS + WALL + 0.06 };
  BUNCHES.push(b);
  return b;
}
const whole = bunch(TUBES[0], 'whole'), open = bunch(TUBES[1], 'open'), netted = bunch(TUBES[2], 'netted');
// The first alveoli, on the walls of the respiratory bronchioles: two on each.
function bud(tube, share, round) {
  const l = tube.l, i = Math.round(share * (l.n - 1)), c = l.pts[i].clone().addScaledVector(l.u[i], Math.cos(round) * (l.r[i] + 0.035)).addScaledVector(l.v[i], Math.sin(round) * (l.r[i] + 0.035));
  balls.push({ c, r: 0.092, out: 0.092 + WALL, bunch: -1, tube });
}
bud(TUBES[0], 0.72, 0.4); bud(TUBES[0], 0.88, 3.3); bud(TUBES[1], 0.5, 1.9); bud(TUBES[1], 0.66, 4.6); bud(TUBES[2], 0.5, 5.2); bud(TUBES[2], 0.78, 2.2);
balls.forEach((b, i) => { b.id = i + 1; b.wob = [rnd() * 6.3, rnd() * 6.3, rnd() * 6.3]; });
// (an alveolus is not quite a ball)
const ball = (b, p, outer) => { const o = p.clone().sub(b.c), q = o.length() || 1e-9; return q - (outer ? b.out : b.r) * (1 + 0.045 * Math.sin(3.1 * o.x / q + b.wob[0]) * Math.sin(2.7 * o.y / q + b.wob[1]) + 0.03 * Math.sin(4.3 * o.z / q + b.wob[2])); };
const loose = balls.filter((b) => b.bunch < 0);

// ---------------------------------------------------------------- the outside
// Below zero inside. With `want`: how far across a ribbon the place is (`across`), how much it is an alveolus'
// (`alveolus`, 0 to 1), which alveolus is nearest (`id`) and which tube (`tube`).
const reach = (x) => { const y = clamp01((x - 0.12) / 0.38); return y * y * (3 - 2 * y); };
function outside(p, want) {
  const q = TUBES.map((t) => by(t.l, p)), a = q.map((x, k) => x.dist - x.r * pleat(x, TUBES[k].k));
  let wall = a[0]; for (let k = 1; k < a.length; k++) wall = smin(wall, a[k], MELT);
  let high = 0, across = -1, nearest = 0;
  for (let k = 0; k < a.length; k++) {
    if (a[k] < a[nearest]) nearest = k;
    let others = 1e9; for (let j = 0; j < a.length; j++) if (j !== k) others = Math.min(others, a[j]);
    const there = reach(clamp01(0.5 + (0.5 * (others - a[k])) / MELT));
    if (there <= 0) continue;
    const w = ribbons(q[k].turn, farAt(TUBES[k].l, q[k]), TUBES[k].phase), thin = Math.min(1, q[k].r / 0.33); // (lower on a thinner tube)
    // (a respiratory bronchiole has one winding left of the two: bands, no lattice)
    const x1 = w[0], x2 = w[1] - 2.5 * clamp01(k ? (q[k].s - 0.25) / 0.3 : (q[k].s - FORK - 0.1) / 0.3);
    high = Math.max(high, (Math.max(rise(x1), rise(x2)) + 0.25 * Math.min(rise(x1), rise(x2))) * there * thin);
    across = Math.max(across, -1 + (Math.max(x1, x2) + 1) * there);
  }
  const tube = wall - HIGH * high;
  let bump = 1e9, raw = 1e9, id = 0;
  for (const b of BUNCHES) {
    const off = p.distanceTo(b.mid) - b.reach;
    if (off > 0.12) { bump = Math.min(bump, off); continue; }
    for (const [a, c] of b.ways) bump = smin(bump, toSeg(p, a, c) - (SPACE + (b === open ? THINWALL : WALL)), 0.02);
    for (let i = b.first; i < b.first + b.count; i++) { const g = ball(balls[i], p, true); if (g < raw) { raw = g; id = balls[i].id; } if (g < 0.1) bump = smin(bump, g, 0.02); }
  }
  for (const b of loose) { const g = ball(b, p, true); if (g < raw) { raw = g; id = b.id; } if (g < 0.1) bump = smin(bump, g, 0.02); }
  if (want) {
    const alveolus = clamp01(0.5 + (0.5 * (tube - bump)) / 0.03);
    Object.assign(want, { across: Math.max(-1, Math.min(1, -1 + (across + 1) * (1 - alveolus))), alveolus, id, tube: nearest, s: q[nearest].s });
  }
  return smin(tube, bump, 0.03);
}
// The bunch that is cut open has a skin of its own, on a finer grid, for its walls are thin: the two skins meet on a
// plane across the tube that leads to it (MEET), where both end on the same line.
const MEET = { i: left.n - 12 }; Object.assign(MEET, { at: left.pts[MEET.i], n: left.tan[MEET.i].clone(), s: left.s[MEET.i] });
const apart = (p) => p.clone().sub(MEET.at).dot(MEET.n) > 0 && toSeg(p, MEET.at, open.mid) < open.reach + 0.25; // (the open bunch's side of it)
// The air in the bunch that is cut open: its alveoli, the space they open into, and the tube that leads there.
const openBalls = balls.slice(open.first, open.first + open.count);
function air(p, want) {
  let m = 1e9, raw = 1e9, id = 0;
  for (const [a, c] of open.ways) m = Math.min(m, toSeg(p, a, c) - SPACE);
  for (const b of openBalls) { const g = ball(b, p, false); if (g < raw) { raw = g; id = b.id; } if (g < 0.1) m = smin(m, g, 0.006); }
  const q = by(left, p);
  m = smin(m, Math.max(q.dist - (q.r - 0.045), MEET.s + 0.07 - q.s), 0.006);
  if (want) { want.id = raw < 0.008 ? id : 0; }
  return m;
}
// What the cut takes away (above zero): the near side of the open bunch, more of it the further from its tube.
const CUT = up.clone().multiplyScalar(0.9).addScaledVector(open.d, 0.44).normalize();
const taken = (p) => Math.min(p.clone().sub(open.ways[0][1]).dot(CUT) + 0.03, open.reach + 0.1 - p.distanceTo(open.mid));
const opened = (p) => { const o = outside(p); return o > 0.12 ? o : Math.max(o, -air(p), taken(p)); };

// ---------------------------------------------------------------- the skins, on their grids
const tmp = V(0, 0, 0), meshes = [], part = partsOn(meshes);
// (four bytes for each corner: how much an alveolus', which alveolus, how far onto the cut's face, and what it
// belongs to; the vessels': nothing, nothing, how far the blood has come, and what)
const WHAT = { terminal: 0, respiratory: 1, alveolus: 2, inside: 3, arteriole: 4, capillary: 5, venule: 6 };
const bunchOf = (id) => (id ? balls[id - 1].bunch : -1);
await MeshoptSimplifier.ready;
// A skin: found on the grid, each corner then moved onto the surface itself (those on a rim onto the rim's plane
// first, where they stay), and told what it is: of the outside, of the inside of the open bunch, or of the cut's
// face, and how far onto the cut's face it is (`cut`, above zero on it: the page draws by that, so that the cut's
// edge is a clean line). Then the faces are made fewer where the skin is smooth: corners are taken away while the
// skin stays within `thin` of where it was and what the corners know stays as it was. The rims stay as they are.
function skinOf(field, lo, hi, step, beyond, planes, hollow, thin, name) {
  const t0 = Date.now(), { pos, quads, N } = nets(field, lo, hi, step, HIGH + 0.03, beyond);
  const slope = slopeOf(field, step), slopeOut = slopeOf(outside, step), slopeAir = slopeOf(air, step), slopeCut = slopeOf(taken, step);
  const edgeCount = new Map(), key = (a, b) => (a < b ? a * 1e7 + b : b * 1e7 + a);
  for (const q of quads) for (let k = 0; k < 4; k++) { const e = key(q[k], q[(k + 1) % 4]); edgeCount.set(e, (edgeCount.get(e) || 0) + 1); }
  const rim = new Map();
  for (const [e, c] of edgeCount) if (c === 1) for (const v of [Math.floor(e / 1e7), e % 1e7]) rim.set(v, planes.reduce((m, x) => (Math.abs(tmp.subVectors(pos[v], x.at).dot(x.n)) < Math.abs(tmp.subVectors(pos[v], m.at).dot(m.n)) ? x : m)));
  const kinds = [], info = pos.map(() => ({})), got = {}, edge = new Set();
  pos.forEach((p, i) => {
    const on = rim.get(i);
    for (let it = 0; it < 3; it++) {
      if (on) p.addScaledVector(on.n, -tmp.subVectors(p, on.at).dot(on.n));
      const g = slope(p); if (on) g.addScaledVector(on.n, -g.dot(on.n));
      p.addScaledVector(g, -field(p) / Math.max(g.lengthSq(), 1e-9));
    }
    // (a corner that lies just short of the cut goes onto the cut's edge: along its own surface, onto the cut's plane)
    if (hollow && taken(p) < -1e-5 && taken(p) > -0.8 * step) {
      const own = -air(p) > outside(p) ? air : outside, lean = slopeOf(own, step);
      for (let it = 0; it < 3; it++) { const n = slopeCut(p).normalize(); p.addScaledVector(n, -taken(p)); const g = lean(p); g.addScaledVector(n, -g.dot(n)); p.addScaledVector(g, -own(p) / Math.max(g.lengthSq(), 1e-9)); }
      edge.add(i);
    }
    const o = outside(p, info[i]), a = hollow ? -air(p, got) : -1e9, c = hollow ? taken(p) : -1e9;
    kinds.push(!edge.has(i) && c >= o - 1e-4 && c >= a - 1e-4 && c > -0.004 ? 'cut' : a > o ? 'inside' : 'skin');
    Object.assign(info[i], { inside: a > o, inner: a > o ? got.id : 0, cut: Math.max(-1, Math.min(1, (c - Math.max(o, a)) / 0.012)) });
  });
  const nor = pos.map((p, i) => (kinds[i] === 'cut' ? slopeCut(p) : kinds[i] === 'inside' ? slopeAir(p).negate() : slopeOut(p)).normalize());
  const more = pos.map((p, i) => { const w = info[i]; return [Math.round((w.inside ? 1 : w.alveolus) * 255), w.inside ? w.inner : w.alveolus > 0.5 ? w.id : 0, Math.round((w.cut + 1) * 127.5), w.inside ? WHAT.inside : w.alveolus > 0.5 ? WHAT.alveolus : w.tube === 0 && w.s < FORK ? WHAT.terminal : WHAT.respiratory]; });
  const across = info.map((w) => (w.inside ? -1 : w.across));
  const idx = Uint32Array.from(quads.flatMap((q) => [q[0], q[1], q[2], q[0], q[2], q[3]])), flat = new Float32Array(pos.length * 3), att = new Float32Array(pos.length * 6), lock = new Uint8Array(pos.length);
  pos.forEach((p, i) => { flat.set([p.x, p.y, p.z], i * 3); att.set([nor[i].x, nor[i].y, nor[i].z, across[i], info[i].inside ? 1 : info[i].alveolus, info[i].cut], i * 6); if (rim.has(i) || edge.has(i)) lock[i] = 1; });
  // (the ribbons keep their corners: the page draws the muscle's fibres by how far across a ribbon each corner is)
  const [fewer, err] = MeshoptSimplifier.simplifyWithAttributes(idx, flat, 3, att, 6, [0.5, 0.5, 0.5, Number(process.env.KEEP || 8), 0.6, 1.5], lock, 0, thin, ['ErrorAbsolute']);
  console.log(`${name}: ${pos.length} corners on a grid of ${N.join(' x ')} at ${step} mm (${((Date.now() - t0) / 1000).toFixed(0)} s), ${rim.size} of them on a rim; ${idx.length / 3} faces, made ${fewer.length / 3} (within ${err.toFixed(4)} mm)`);
  part('air sacs', 'skin', pos, Array.from(fewer), nor, across, more);
  return { pos, kinds, info, slopeOut };
}
const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9), lo2 = V(1e9, 1e9, 1e9), hi2 = V(-1e9, -1e9, -1e9);
for (const t of TUBES) t.l.pts.forEach((p, i) => { lo.min(p.clone().subScalar(t.l.r[i] + 0.15)); hi.max(p.clone().addScalar(t.l.r[i] + 0.15)); });
for (const b of balls) { lo.min(b.c.clone().subScalar(b.out + 0.08)); hi.max(b.c.clone().addScalar(b.out + 0.08)); if (b.bunch === BUNCHES.indexOf(open)) { lo2.min(b.c.clone().subScalar(b.out + 0.05)); hi2.max(b.c.clone().addScalar(b.out + 0.05)); } }
for (let i = MEET.i - 1; i < left.n; i++) { lo2.min(left.pts[i].clone().subScalar(left.r[i] + 0.2)); hi2.max(left.pts[i].clone().addScalar(left.r[i] + 0.2)); }
const START = { at: E, n: f };
// (not before the start: that is the bronchiole's; and not the open bunch's side of where the two skins meet)
const { pos, kinds, info, slopeOut } = skinOf(outside, lo, hi, STEP, (p) => (tmp.subVectors(p, E).dot(f) < 0 && tmp.lengthSq() < 1) || apart(p), [START, MEET], false, THIN, 'the skin');
skinOf(opened, lo2, hi2, FINE, (p) => !apart(p), [MEET], true, THIN * 0.6, 'the open bunch\'s');

// ---------------------------------------------------------------- the vessels
// The capillaries of the netted bunch: knots strewn evenly over its skin, each joined to its neighbours where no
// third lies between the two (so the meshes are many-sided, as a net's). An arteriole comes along the tubes and
// branches over the bunch, a venule gathers from it and leaves; the blood runs from the one's twigs through the
// net to the other's, and every place of the net knows how far along that way it is (`flow`).
const vessels = { p: [], n: [], idx: [], more: [] };
let blood = null;
function hose(points, radii, flows, what, sides = 6, caps = [false, false]) {
  const n = points.length, base = vessels.p.length;
  let u = null;
  for (let i = 0; i < n; i++) {
    const t = points[Math.min(i + 1, n - 1)].clone().sub(points[Math.max(i - 1, 0)]).normalize(), was = u || (Math.abs(t.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0));
    u = was.clone().addScaledVector(t, -was.dot(t)).normalize();
    const v = t.clone().cross(u);
    for (let k = 0; k < sides; k++) { const a = (k / sides) * 2 * Math.PI, o = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)); vessels.p.push(points[i].clone().addScaledVector(o, radii[i])); vessels.n.push(o); vessels.more.push([0, 0, Math.round(flows[i] * 255), what]); }
    if (i) for (let k = 0; k < sides; k++) { const a = base + (i - 1) * sides + k, b = base + (i - 1) * sides + ((k + 1) % sides); vessels.idx.push(a, b, b + sides, a, b + sides, a + sides); }
  }
  caps.forEach((cap, e) => { // (a cut end, closed flat)
    if (!cap) return;
    const i = e ? n - 1 : 0, way = points[i].clone().sub(points[e ? n - 2 : 1]).normalize(), c = vessels.p.length;
    vessels.p.push(points[i].clone()); vessels.n.push(way); vessels.more.push([0, 0, Math.round(flows[i] * 255), what]);
    for (let k = 0; k < sides; k++) { vessels.p.push(vessels.p[base + i * sides + k].clone()); vessels.n.push(way); vessels.more.push([0, 0, Math.round(flows[i] * 255), what]); }
    for (let k = 0; k < sides; k++) { const a = c + 1 + k, b = c + 1 + ((k + 1) % sides); if (e) vessels.idx.push(c, a, b); else vessels.idx.push(c, b, a); }
  });
}
// (a place onto the outside, lifted by `lift`)
const settle = (p, lift) => { for (let it = 0; it < 3; it++) { const g = slopeOut(p); p.addScaledVector(g, -(outside(p) - lift) / Math.max(g.lengthSq(), 1e-9)); } return p; };
// (a smooth way through points, with what goes with each)
const smoothed = (pts, vals, per = 6) => {
  const out = [], w = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, pts.length - 1)];
    for (let k = i ? 1 : 0; k <= per; k++) { const t = k / per, t2 = t * t, t3 = t2 * t; out.push(p1.clone().multiplyScalar(2).addScaledVector(p2.clone().sub(p0), t).addScaledVector(p0.clone().multiplyScalar(2).addScaledVector(p1, -5).addScaledVector(p2, 4).sub(p3), t2).addScaledVector(p1.clone().multiplyScalar(3).sub(p0).addScaledVector(p2, -3).add(p3), t3).multiplyScalar(0.5)); if (vals) w.push(vals[i] + (vals[i + 1] - vals[i]) * t); }
  }
  return vals ? [out, w] : out;
};
{
  // the knots
  const mine = []; pos.forEach((p, i) => { if (kinds[i] === 'skin' && info[i].alveolus > 0.5 && bunchOf(info[i].id) === BUNCHES.indexOf(netted)) mine.push(i); });
  const order = mine.map((v) => [rnd(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]), APART = 0.05, cell = new Map(), ck = (p) => `${Math.floor(p.x / APART)},${Math.floor(p.y / APART)},${Math.floor(p.z / APART)}`;
  const knots = [];
  const nearby = (p, r) => { const out = [], n = Math.ceil(r / APART), cx = Math.floor(p.x / APART), cy = Math.floor(p.y / APART), cz = Math.floor(p.z / APART); for (let x = cx - n; x <= cx + n; x++) for (let y = cy - n; y <= cy + n; y++) for (let z = cz - n; z <= cz + n; z++) for (const k of cell.get(`${x},${y},${z}`) || []) if (knots[k].at.distanceTo(p) < r) out.push(k); return out; };
  for (const v of order) { const p = pos[v]; if (nearby(p, APART).length) continue; const k = ck(p); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(knots.length); knots.push({ at: p.clone(), p: p.clone(), links: [] }); }
  // the links
  const links = [];
  knots.forEach((a, i) => {
    const near = nearby(a.p, APART * 2.3);
    for (const j of near) { if (j <= i) continue; const q = a.p.distanceTo(knots[j].p); if (near.some((k) => k !== i && k !== j && Math.max(a.p.distanceTo(knots[k].p), knots[j].p.distanceTo(knots[k].p)) < q)) continue; a.links.push(j); knots[j].links.push(i); links.push([i, j]); }
  });
  // the two trees: from where each vessel reaches the bunch, the shortest ways along the net to places spread over it
  const N3 = knots.length, ways = (from, shut) => { const far = new Float64Array(N3).fill(1e9), back = new Int32Array(N3).fill(-1), done = new Uint8Array(N3); far[from] = 0; for (;;) { let b = -1; for (let i = 0; i < N3; i++) if (!done[i] && far[i] < 1e9 && (b < 0 || far[i] < far[b])) b = i; if (b < 0) break; done[b] = 1; for (const j of knots[b].links) { if (shut && shut[j]) continue; const q = far[b] + knots[b].p.distanceTo(knots[j].p); if (q < far[j]) { far[j] = q; back[j] = b; } } } return { far, back }; };
  const nearestKnot = (p) => { let b = 0; knots.forEach((k, i) => { if (k.p.distanceTo(p) < knots[b].p.distanceTo(p)) b = i; }); return b; };
  // (where the two vessels reach the bunch: the arteriole at its neck, on the side of the eye; the venule at its far side)
  const beside = (l, list, lean, off) => list.map((i) => { const o = lean.clone().addScaledVector(l.tan[i], -lean.dot(l.tan[i])).normalize(); return l.pts[i].clone().addScaledVector(o, l.r[i] + off); });
  const routeA = [...beside(through, [3, 14, 26], up.clone().multiplyScalar(0.9).addScaledVector(rt, 0.4), 0.09), ...beside(right, [22, 31, right.n - 2], up.clone().multiplyScalar(0.85).addScaledVector(f, -0.5), 0.09)];
  const rootA = nearestKnot(routeA[routeA.length - 1].clone().addScaledVector(netted.d, 0.3)), rootV = nearestKnot(netted.mid.clone().addScaledVector(rt, 0.45).addScaledVector(f, -0.45).addScaledVector(up, 0.35));
  // (places spread over the bunch, each as far as can be from those before it; they go to the two trees in turn)
  const spread = [rootA, rootV], least = new Float64Array(N3).fill(1e9);
  for (let n = 0; n < 14; n++) { let b = 0; for (let i = 0; i < N3; i++) { for (const s of n ? [spread[spread.length - 1]] : spread) least[i] = Math.min(least[i], knots[i].p.distanceTo(knots[s].p)); if (least[i] > least[b]) b = i; } spread.push(b); }
  const tree = (root, ends, shut) => { const w = ways(root, shut), down = new Float64Array(N3), on = new Uint8Array(N3); on[root] = 1; for (const e of ends) { if (w.far[e] >= 1e9) continue; for (let i = e; i >= 0; i = w.back[i]) { down[i]++; on[i] = 1; } } const back = w.back.map((b, i) => (on[i] ? b : -1)); return { on, down, back, root }; };
  const A = tree(rootA, spread.slice(2).filter((_, i) => i % 2 === 0), null), Vn = tree(rootV, spread.slice(2).filter((_, i) => i % 2 === 1), A.on);
  const kids = (t, i) => knots[i].links.filter((j) => t.on[j] && t.back[j] === i);
  // (a tree's branches run smoothly: each of its knots moves toward the middle of its neighbours on the tree)
  for (const t of [A, Vn]) for (let it = 0; it < 6; it++) for (let i = 0; i < N3; i++) { if (!t.on[i] || i === t.root) continue; const nb = [t.back[i], ...kids(t, i)].filter((j) => j >= 0); if (nb.length < 2) continue; const m = V(0, 0, 0); for (const j of nb) m.add(knots[j].p); knots[i].p.lerp(m.divideScalar(nb.length), 0.5); settle(knots[i].p, 0); }
  // how far along the blood's way each knot is
  const reachFrom = (on) => { const far = new Float64Array(N3).fill(1e9), todo = []; for (let i = 0; i < N3; i++) if (on[i]) { far[i] = 0; todo.push(i); } while (todo.length) { let b = 0; for (let k = 1; k < todo.length; k++) if (far[todo[k]] < far[todo[b]]) b = k; const i = todo.splice(b, 1)[0]; for (const j of knots[i].links) { const q = far[i] + knots[i].p.distanceTo(knots[j].p); if (q < far[j] - 1e-12) { far[j] = q; if (!todo.includes(j)) todo.push(j); } } } return far; };
  const fromA = reachFrom(A.on), fromV = reachFrom(Vn.on), flow = knots.map((_, i) => (A.on[i] ? 0 : Vn.on[i] ? 1 : fromA[i] / Math.max(fromA[i] + fromV[i], 1e-9)));
  const wide = (t, i) => CAPILLARY * (1 + 1.1 * Math.sqrt(t.down[i])), LIFT = 0.35;
  // the capillaries: each link that is not a tree's
  let nCap = 0;
  const caps = new Map(); // (each capillary's own line, from its first knot to its second)
  for (const [i, j] of links) {
    if ([A, Vn].some((t) => t.on[i] && t.on[j] && (t.back[i] === j || t.back[j] === i))) continue;
    // (not drawn with a ruler: each bows a little to one side on its way)
    const ends = [settle(knots[i].p.clone(), CAPILLARY * LIFT), settle(knots[j].p.clone(), CAPILLARY * LIFT)], long = ends[0].distanceTo(ends[1]);
    const mid = ends[0].clone().lerp(ends[1], 0.5), side = slopeOut(mid).normalize().cross(ends[1].clone().sub(ends[0])).normalize(), bow = mid.clone().addScaledVector(side, (rnd() - 0.5) * 0.5 * long);
    const pts = (long > 0.045 ? [0, 1 / 3, 2 / 3, 1] : [0, 0.5, 1]).map((t) => (t === 0 ? ends[0] : t === 1 ? ends[1] : settle(ends[0].clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(bow, 2 * t * (1 - t)).addScaledVector(ends[1], t * t), CAPILLARY * LIFT)));
    hose(pts, pts.map(() => CAPILLARY), pts.map((_, k) => flow[i] + (flow[j] - flow[i]) * (k / (pts.length - 1))), WHAT.capillary, 5);
    caps.set(`${i},${j}`, pts);
    nCap++;
  }
  // the trees' branches, each as one hose from where it leaves its parent to its last twig
  let nBranch = 0;
  const grow = (t, what, from) => {
    const chain = [from]; let i = from;
    for (;;) { const k = kids(t, i).sort((a, b) => t.down[b] - t.down[a]); if (!k.length) break; for (const side of k.slice(1)) grow(t, what, side); i = k[0]; chain.push(i); }
    const start = t.back[from] >= 0 ? [t.back[from]] : [], all = [...start, ...chain];
    if (all.length < 2) return;
    const r = all.map((k, n) => (n < start.length ? wide(t, chain[0]) : wide(t, k))), [pts, radii] = smoothed(all.map((k, n) => settle(knots[k].p.clone(), r[n] * LIFT)), r, 3);
    hose(pts, radii, pts.map(() => (t === A ? 0 : 1)), what, 8);
    nBranch++;
  };
  grow(A, WHAT.arteriole, A.root); grow(Vn, WHAT.venule, Vn.root);
  // the vessels themselves, to where the picture ends: the arteriole close along the tubes, on the side of the eye;
  // the venule leaves on a way of its own, as the veins do, which run apart from the airways
  const rA = wide(A, A.root) * 1.1, rV = wide(Vn, Vn.root) * 1.1;
  const wayA = smoothed([...routeA, settle(knots[A.root].p.clone(), rA * LIFT)]);
  hose(wayA, wayA.map((_, i) => rA * (1.5 - 0.5 * (i / (wayA.length - 1)))), wayA.map(() => 0), WHAT.arteriole, 10, [true, false]);
  const startV = settle(knots[Vn.root].p.clone(), rV * LIFT), outV = startV.clone().sub(netted.mid).normalize();
  const wayV = smoothed([startV, startV.clone().addScaledVector(outV, 0.22).addScaledVector(f, -0.1), startV.clone().addScaledVector(outV, 0.42).addScaledVector(f, -0.42).addScaledVector(up, -0.05), startV.clone().addScaledVector(outV, 0.5).addScaledVector(f, -0.95).addScaledVector(up, -0.12), startV.clone().addScaledVector(outV, 0.42).addScaledVector(f, -1.5).addScaledVector(up, -0.15)]);
  hose(wayV, wayV.map((_, i) => rV * (1 + 0.55 * (i / (wayV.length - 1)))), wayV.map(() => 1), WHAT.venule, 10, [false, true]);
  // The blood's routes, for the page to run red cells along (src/body/breathing.js). Which way it goes is worked out
  // as in a net of pipes: every knot has a pressure, the arteriole's all 1, the venule's all 0, each other the middle
  // of its neighbours' (the nearer the more), and the blood goes down it. Each route leads through one capillary that
  // none before it has taken, up from there to the arteriole and down to the venule, at every knot by a way drawn at
  // random, the likelier the more blood takes it: so nearly all of the net has cells in it, the short cuts the most.
  const press = Float64Array.from(knots, (_, i) => (A.on[i] ? 1 : Vn.on[i] ? 0 : 0.5)), eases = (i, j) => 1 / knots[i].p.distanceTo(knots[j].p);
  for (let it = 0; it < 6000; it++) for (let i = 0; i < N3; i++) { if (A.on[i] || Vn.on[i] || !knots[i].links.length) continue; let sum = 0, w = 0; for (const j of knots[i].links) { const c = eases(i, j); sum += c * press[j]; w += c; } press[i] = sum / w; }
  const next = (i, sign) => { const list = knots[i].links.filter((j) => sign * (press[j] - press[i]) > 1e-7).map((j) => [j, Math.abs(press[i] - press[j]) * eases(i, j)]); if (!list.length) return -1; let x = rnd() * list.reduce((t, l) => t + l[1], 0); for (const l of list) { x -= l[1]; if (x <= 0) return l[0]; } return list[list.length - 1][0]; };
  const taken2 = new Set(), id = (i, j) => (i < j ? `${i},${j}` : `${j},${i}`), routes = [];
  const flows = [...caps.keys()].map((k) => k.split(',').map(Number)).filter(([i, j]) => Math.abs(press[i] - press[j]) > 1e-7).map(([i, j]) => (press[i] > press[j] ? [i, j] : [j, i]));
  for (const [i, j] of flows.map((e) => [rnd(), e]).sort((x, y) => x[0] - y[0]).map((x) => x[1])) {
    if (taken2.has(id(i, j))) continue;
    const net = [i, j]; let ok = true;
    while (ok && !A.on[net[0]]) { const k = next(net[0], 1); if (k < 0) ok = false; else net.unshift(k); }
    while (ok && !Vn.on[net[net.length - 1]]) { const k = next(net[net.length - 1], -1); if (k < 0) ok = false; else net.push(k); }
    if (!ok) continue;
    for (let k = 0; k + 1 < net.length; k++) taken2.add(id(net[k], net[k + 1]));
    routes.push(net);
  }
  // The net as the page is to have it: places with their vessel's half-width (first the knots, then those between two
  // knots of each stretch), the stretches (from, to, their first place between and how many), the trees (each knot's
  // parent), the two vessels that come and go, and the routes, knot by knot from the arteriole's tree to the venule's.
  const places = knots.map((k, i) => { const r = A.on[i] ? wide(A, i) : Vn.on[i] ? wide(Vn, i) : CAPILLARY; return [settle(k.p.clone(), r * LIFT), r]; }), stretches = [];
  const stretch = (i, j, pts) => { stretches.push(i, j, places.length, pts.length); places.push(...pts); };
  for (const [k, pts] of caps) { const [i, j] = k.split(',').map(Number); stretch(i, j, pts.slice(1, -1).map((p) => [p, CAPILLARY])); }
  for (const t of [A, Vn]) for (let i = 0; i < N3; i++) if (t.on[i] && t.back[i] >= 0) { const b = t.back[i], c = t.back[b], k = kids(t, i)[0], four = [c >= 0 ? c : b, b, i, k === undefined ? i : k].map((x) => places[x][0]); const mid = (x) => { const [p0, p1, p2, p3] = four, x2 = x * x, x3 = x2 * x; return p1.clone().multiplyScalar(2).addScaledVector(p2.clone().sub(p0), x).addScaledVector(p0.clone().multiplyScalar(2).addScaledVector(p1, -5).addScaledVector(p2, 4).sub(p3), x2).addScaledVector(p1.clone().multiplyScalar(3).sub(p0).addScaledVector(p2, -3).add(p3), x3).multiplyScalar(0.5); }; stretch(b, i, [[mid(1 / 3), places[i][1]], [mid(2 / 3), places[i][1]]]); }
  const ends = [wayA.map((p, i) => [p, rA * (1.5 - 0.5 * (i / (wayA.length - 1)))]), wayV.map((p, i) => [p, rV * (1 + 0.55 * (i / (wayV.length - 1)))])].map((l) => { const from = places.length; places.push(...l); return [from, l.length]; });
  const lo4 = V(1e9, 1e9, 1e9), hi4 = V(-1e9, -1e9, -1e9); for (const [p] of places) { lo4.min(p); hi4.max(p); }
  const packed16 = Uint16Array.from(places.flatMap(([p, r]) => [...p.toArray().map((x, e) => Math.round(((x - lo4.getComponent(e)) / (hi4.getComponent(e) - lo4.getComponent(e))) * 65535)), Math.round(r * 1e5)]));
  await MeshoptEncoder.ready;
  const b64 = (a, stride) => Buffer.from(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(a.buffer), a.byteLength / stride, stride)).toString('base64');
  blood = { knots: N3, places: places.length, box: [...lo4.toArray(), ...hi4.toArray()].map((x) => +x.toFixed(5)), v: b64(packed16, 8), stretches: stretches.length / 4, s: b64(Uint16Array.from(stretches), 8), up: [A, Vn].map((t) => { const o = {}; for (let i = 0; i < N3; i++) if (t.on[i] && t.back[i] >= 0) o[i] = t.back[i]; return o; }), ends, routes, capillary: CAPILLARY };
  const longs = routes.map((net) => net.slice(1).reduce((t, k, i) => t + knots[k].p.distanceTo(knots[net[i]].p), 0)).sort((x, y) => x - y);
  console.log(`the blood: ${routes.length} routes through ${taken2.size} of the ${nCap} capillaries, ${longs[0].toFixed(2)} to ${longs[longs.length - 1].toFixed(2)} mm of them on the way, ${longs[longs.length >> 1].toFixed(2)} in the middle; ${(JSON.stringify(blood).length / 1024).toFixed(0)} KB`);
  console.log(`the net: ${knots.length} knots, ${nCap} capillaries, ${nBranch} branches of the arteriole and the venule`);
}
part('vessels', 'vessel', vessels.p, vessels.idx, vessels.n, null, vessels.more);

// ---------------------------------------------------------------- the air's ways
// Lines that the page lets small arrowheads drift along, in and out with the breath. They run at a set place across
// each tube (so many half-widths from its middle, to a side). The wide tubes have a few; each bunch has more and
// finer ones of its own, from its respiratory bronchiole through the duct into single alveoli: in the bunch that is
// cut open into those that are left to be seen. Each point: x, y, z and the half-width of the room it is in.
const air2 = [];
{
  const along = (l, from, to, a, off) => { const out = [], n = Math.max(2, Math.round((to - from) * (l.n - 1) / 5)); for (let k = 0; k <= n; k++) { const i = Math.round((from + ((to - from) * k) / n) * (l.n - 1)); out.push([l.pts[i].clone().addScaledVector(l.u[i], Math.cos(a) * off * l.r[i]).addScaledVector(l.v[i], Math.sin(a) * off * l.r[i]), l.r[i]]); } return out; };
  const put = (kind, pts) => { const ps = smoothed(pts.map((x) => x[0]), pts.map((x) => x[1]), 3); air2.push({ kind, p: ps[0].map((p, i) => [...p.toArray(), ps[1][i]].map((x) => +x.toFixed(3))).flat() }); };
  const GOLD = 2.39996, aside = (to, from, d) => { const o = to.clone().sub(from); return o.addScaledVector(d, -o.dot(d)).normalize(); }; // (straight out from a middle line, on the side of a place)
  // the stem's: into the daughter that is cut off, and on through the terminal bronchiole
  const leave = by(main, side.pts[0]).s / main.s[main.n - 1];
  for (let k = 0; k < 7; k++) {
    const a = k * GOLD + 0.4, off = 0.2 + 0.32 * ((k * 0.618) % 1);
    if (k % 3 === 2) put('stem', [...along(main, 0, leave, a, off), ...along(side, 0.35, 1, a, off)]);
    else put('stem', [...along(main, 0, 0.98, a, off), ...along(through, 0.03, 0.55, a, off)]);
  }
  // each bunch's
  for (const b of BUNCHES) {
    const l = b.tube.l, mine = balls.slice(b.first, b.first + b.count), seen = b === open ? mine.filter((x) => taken(x.c) < 0.02) : mine.filter((_, i) => i % 5 === 0);
    seen.forEach((x, k) => {
      const n = l.n - 1, out = aside(x.c, l.pts[n], l.tan[n]), a = Math.atan2(out.dot(l.v[n]), out.dot(l.u[n])), off = 0.25 + 0.4 * ((k * 0.618) % 1); // (each on its own alveolus' side, so that they do not cross; one in four comes all the way down the tube, the others begin at the bunch's mouth, or they would crowd there)
      // (the place on the duct or a sac that the alveolus opens into, and the way there along the spaces' middle lines)
      let best = null; b.ways.forEach(([p, q], w) => { const pq = q.clone().sub(p), t = clamp01(x.c.clone().sub(p).dot(pq) / pq.lengthSq()), c = p.clone().addScaledVector(pq, t); if (!best || c.distanceTo(x.c) < best.d) best = { d: c.distanceTo(x.c), c, w, t }; });
      const pts = along(l, k % 4 === 0 ? (b === whole ? 0.62 : 0.3) : 0.86, 0.97, a, off), hop = b.ways[0], to = best.w ? 1 : best.t;
      for (const t of [0.3, 0.9]) if (t < to) { const c = hop[0].clone().lerp(hop[1], t), o = aside(x.c, c, b.d); pts.push([c.addScaledVector(o, SPACE * (0.25 + 0.4 * t)), SPACE * 0.6]); } // (each on its own alveolus' side)
      if (best.w && best.t > 0.35) { const [p, q] = b.ways[best.w], c = p.clone().lerp(q, best.t * 0.5); pts.push([c.addScaledVector(aside(x.c, c, q.clone().sub(p).normalize()), SPACE * 0.45), SPACE * 0.55]); }
      pts.push([best.c.clone().lerp(x.c, 0.45), SPACE * 0.55], [x.c.clone().addScaledVector(x.c.clone().sub(best.c).normalize(), x.r * 0.45), x.r * 0.6]);
      put(b.name, pts);
    });
  }
  console.log(`the air: ${air2.length} ways (${['stem', ...BUNCHES.map((b) => b.name)].map((k) => `${air2.filter((x) => x.kind === k).length} ${k}`).join(', ')})`);
}
// The tubes' middle lines, for what widens with the breath: every fourth place, with its half-width.
const thin = (l) => l.pts.map((p, i) => [...p.toArray(), l.r[i]].map((x) => +x.toFixed(3))).filter((_, i) => i % 4 === 0 || i === l.n - 1).flat();

shadeOf(meshes, () => false, 40, 0.3);

const { box, records: packed } = await pack(meshes, 'alveoli');
const three = (p) => p.toArray().map((x) => +x.toFixed(3));
const records = [{
  bbox: box.map((x) => +x.toFixed(3)), model: 'The alveoli at the end of one bronchiole, modelled after the textbooks\u2019 diagrams; not scanned.', own: 1,
  at: three(E), way: f.toArray().map((x) => +x.toFixed(4)), what: Object.keys(WHAT),
  bunches: BUNCHES.map((b) => ({ name: b.name, at: three(b.mid), reach: +b.reach.toFixed(3), alveoli: b.count, neck: three(b.a0), way: b.d.toArray().map((x) => +x.toFixed(4)), rooms: b.ways.map(([p, q]) => [...three(p), ...three(q)]) })), alveoli: balls.length,
  lines: [main, side, through, left, right].map(thin), air: air2, blood, space: SPACE,
  sizes: { alveolus: ALVEOLUS * 2, wall: WALL, septum: SEPTUM, capillary: CAPILLARY * 2 },
}];
records.push(...packed);
if (process.env.SHOW) for (const m of meshes) console.log(`  ${m.base} (${m.kind}): ${m.pos.length / 3} corners, ${m.idx.length / 3} faces`);
const json = '[' + records.map((r) => JSON.stringify(r)).join(',\n') + ']\n';
writeFileSync(OUT, json);
console.log(`inside-alveoli.json: ${(json.length / 1024).toFixed(0)} KB, ${meshes.length} meshes, ${meshes.reduce((s, m) => s + m.idx.length / 3, 0)} faces; ${balls.length} alveoli; ${(hi.x - lo.x).toFixed(1)} x ${(hi.y - lo.y).toFixed(1)} x ${(hi.z - lo.z).toFixed(1)} mm`);
