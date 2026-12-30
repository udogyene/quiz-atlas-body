// The bronchiole's shape, for build-bronchiole.mjs, and for build-alveoli.mjs, which carries it on: its middle
// lines, how its ribbons of muscle wind, and the rule for its outside. Millimetres; the stem runs along +z.
import { V, line, by } from './model-skin.mjs';

export const WALL = 0.1; // mm: how thick the wall is
export const HIGH = 0.06; // mm: how far a ribbon of muscle stands out
export const MELT = 0.16; // mm: how far round the fork the two tubes run into each other

// The stem and the daughter that carries on from it are one line, so that the ribbons run on through the fork;
// the other daughter leaves it there, at first along the stem's own way.
export const F = V(0.12, 0, 1.5);
export const main = line([[V(0, 0.05, -2.3), V(-0.1, 0.02, -1.0), V(0.02, -0.03, 0.6), F], [F, V(0.2, 0.02, 2.2), V(0.75, 0.1, 3.0), V(1.55, 0.25, 3.9)]], [0.47, 0.46, 0.45, 0.43, 0.4, 0.37, 0.35, 0.33]);
export const side = line([[F.clone().add(V(-0.02, 0, -0.5)), V(0.06, -0.02, 1.9), V(-0.55, -0.12, 2.7), V(-1.4, -0.32, 3.45)]], [0.4, 0.38, 0.35, 0.32, 0.3]);
export const lines = [main, side];

// The muscle: two ribbons winding one way round the tube and two the other. How far across a ribbon a place is:
// 0 at its edge, 1 on its crest, below 0 off it (`far`: along the tube, in half-widths).
export const tri = (x) => Math.abs(x - Math.floor(x) - 0.5) * 2, EDGE = 0.7;
export function ribbons(turn, far, [one, two]) {
  const t = turn / (2 * Math.PI);
  return [(tri(t * 2 + far * 0.34 + one) - EDGE) / (1 - EDGE), (tri(t * 2 - far * 0.34 + two) - EDGE) / (1 - EDGE)];
}
// Where each tube's ribbons are, along it and round it. The stem's and its daughter's are one winding (PHASE: where
// its two windings are at the stem's start; closeup.js's branch carries them on from there). The side daughter's
// begin as the stem's own, where it leaves the stem, and tighten to its own width as it goes: so the ribbons run
// from the stem onto both daughters.
export const PHASE = [0.13, 0.531], PITCH = 0.42; // (mm of the tube to one of `far`)
export const farMain = (s) => s / PITCH;
const farSide = (s) => s / PITCH + (1 / 0.36 - 1 / PITCH) * (s < 0.5 ? 0 : s < 2 ? (s - 0.5) ** 2 / 3 : s - 1.25);
const sidePhase = (() => {
  const A = by(main, side.pts[0]), u = main.u[A.i].clone().lerp(main.u[A.i + 1], A.t), v = main.v[A.i].clone().lerp(main.v[A.i + 1], A.t);
  const round = Math.atan2(side.u[0].dot(v), side.u[0].dot(u)) / Math.PI; // (how the side's frame is turned from the stem's there)
  return [PHASE[0] + round + farMain(A.s) * 0.34, PHASE[1] + round - farMain(A.s) * 0.34];
})();
export const rise = (x) => { const y = Math.max(0, Math.min(1, x / 0.6)); return 1 - (1 - y) * (1 - y); }; // (rounded across)
// The fine pleats that run along a tube's wall, and how it swells and narrows a little: what its radius is taken
// times, at an angle round (`q.turn`) and a length along (`q.s`); `k` sets one tube's apart from another's.
// (closeup.js has the stem's pleats and ribbons again, `stemAlong`, for the stretch it carries back along the
// branch: change both together.)
export const pleat = (q, k) => 1 + 0.012 * Math.sin(17 * q.turn + 2.3 * Math.sin(q.s * 1.9 + k)) + 0.02 * Math.sin(3 * q.turn + q.s * 1.3 + k) + 0.022 * Math.sin(q.s * 2.1 + k);
// The tube's outside: below zero inside it. With `want`, also how far across a ribbon the place is (`across`).
export function skin(p, want) {
  const A = by(main, p), B = by(side, p), a = A.dist - A.r * pleat(A, 0), b = B.dist - B.r * pleat(B, 1.7);
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / MELT)), wall = b + (a - b) * h - MELT * h * (1 - h); // (the two run into each other)
  // (The ribbons are each tube's own where that tube is the nearer, and reach a little way onto the other: where the
  // two tubes meet, in the fork, both are there and cross each other.)
  const reach = (x) => { const y = Math.max(0, Math.min(1, (x - 0.12) / 0.38)); return y * y * (3 - 2 * y); };
  let high = 0, across = -1;
  for (const [x1, x2, there] of [[...ribbons(A.turn, farMain(A.s), PHASE), reach(h)], [...ribbons(B.turn, farSide(B.s), sidePhase), reach(1 - h)]]) {
    if (there <= 0) continue;
    high = Math.max(high, (Math.max(rise(x1), rise(x2)) + 0.25 * Math.min(rise(x1), rise(x2))) * there);
    across = Math.max(across, -1 + (Math.max(x1, x2) + 1) * there);
  }
  if (want) want.across = Math.max(-1, Math.min(1, across));
  return wall - HIGH * high;
}
