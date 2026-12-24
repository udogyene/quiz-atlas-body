// How far each pose stretches each muscle, and how hard it works it: the numbers the page colours
// the muscles by (src/body/scene.js, "stretched and worked"). Written into public/rig.json, beside
// the weights the page fetches when the body is first posed: strain: { <pose>: { s, w } }, a number
// from 0 to 100 for each part of muscles.json in its order.
//
//   s   stretch: how far the muscle has gone from its length as the body stands to the longest the
//       joints' limits (LIMITS in src/body/rig.js) let it be.
//   w   work: the share of its strength it needs to hold the pose still, beyond what standing takes.
//       Every segment's weight is hung on the skeleton, the floor pushes up where the pose rests,
//       and the turn that leaves at each joint is shared out over the muscles there, by their
//       leverage and strength, with the least total effort (the smallest sum of squares).
//
// So work is what holding still against gravity asks, not what a teacher may ask for on top
// ("press the feet apart"), and nothing here was measured on a person. Run it after build-rig
// (`npm run rig` does both). SHOW=all, or SHOW=chair,cobra, prints the muscles and writes nothing.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync } from 'node:fs';
import { readBody, linesOf, lengthOf, volumeOf } from './strain-lengths.mjs';
import { createRig, LIMITS } from '../src/body/rig.js';
import { POSES } from '../src/body/poses.js';

const PUB = process.env.PUB || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const DEG = Math.PI / 180, G = 9.81, MASS = 62, GRIP = 1.1; // (a yoga mat holds)
const body = readBody(PUB), rig = createRig(body.rig), { id, n, parent, joints } = rig;
const M = body.muscles, lines = linesOf(body, id);
const use = M.map((m, i) => i).filter((i) => lines[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qrot = (q, v) => { const t = cross(q, v).map((x) => 2 * x), c = cross(q, t); return [0, 1, 2].map((k) => v[k] + q[3] * t[k] + c[k]); };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const at = (p) => { const Q = new Float64Array(n * 4), T = new Float64Array(n * 3); rig.solve(p.q, p.sx || 0, p.sz || 0, Q, T); return { Q, T }; };
const put = ({ Q, T }, j, p) => { const r = qrot([Q[j * 4], Q[j * 4 + 1], Q[j * 4 + 2], Q[j * 4 + 3]], p); return [r[0] + T[j * 3], r[1] + T[j * 3 + 1], r[2] + T[j * 3 + 2]]; };

// ---------------------------------------------------------------- how long each muscle can get
// The knees, elbows, wrists, ankles and toes bend far, and there the drawn muscle cuts the corner a
// real one goes round. So a muscle's length is measured with those straight, and each adds what its
// leverage (over the first half of its bend) makes of its angle. The turning of the forearm is left out.
const still = at(rig.still());
const L0 = M.map((m, i) => (lines[i] ? lengthOf(lines[i], still.Q, still.T) : 0));
const HINGE = [['tibia', 'flex', 'x', 1, 45], ['ulna', 'flex', 'x', -1, 45], ['foot', 'flex', 'x', -1, 20], ['foot', 'inv', 'z', 0, 15], ['toes', 'flex', 'x', -1, 20], ['hand', 'flex', 'x', -1, 30], ['hand', 'dev', 'z', 0, 15]];
const UPRIGHT = {}; for (const r of rig.report(rig.still())) UPRIGHT[r.joint] = r;
const set = (q, j, ax, deg) => { const h = deg * DEG / 2; q.set([...ax.map((x) => x * Math.sin(h)), Math.cos(h)], j * 4); };
const lever = HINGE.map(([nm, , ax, sg, by]) => ['L', 'R'].map((S) => {
  const j = id[nm + S], a = joints[j][ax], sign = sg || (nm === 'foot' ? (S === 'L' ? -1 : 1) : (S === 'L' ? 1 : -1));
  const l = [-1, 1].map((d) => { const q = Float32Array.from(rig.still().q), t = d < 0 ? (sg && (nm === 'tibia' || nm === 'ulna') ? 0 : -by) : by; set(q, j, a, sign * t); if (nm === 'tibia') set(q, id['patella' + S], joints[id['patella' + S]].x, sign * t * 0.7); const w = at({ q }); return [t, M.map((m, i) => (lines[i] ? lengthOf(lines[i], w.Q, w.T) : 0))]; });
  return M.map((m, i) => (l[1][1][i] - l[0][1][i]) / (l[1][0] - l[0][0]));
}));
// The tendons that turn round the ankle bones do not run straight, so theirs are given, in
// centimetres: [toes up, sole in]. Sole in and out: as Klein measured on ten feet (tibialis
// posterior 1.9, fibularis longus and brevis 2.2 and 2.1) and, against the first, Foot Ankle Int.
// 1994 (the toes' long flexors 0.75 and 0.62 of it). Toes up and down: round figures of anatomy.
const ANKLE = { 'tibialis anterior': [4, 0.5], 'extensor digitorum longus': [3.6, -1], 'extensor hallucis longus': [3.9, 0], 'fibularis tertius': [2.7, -1.8], 'tibialis posterior': [-0.8, 1.9], 'flexor digitorum longus': [-1.4, 1.5], 'flexor hallucis longus': [-2.2, 1.1], 'fibularis longus': [-1, -2.2], 'fibularis brevis': [-0.7, -2], plantaris: [-4.5, 0.4] };
M.forEach((m, i) => { const a = ANKLE[m.base]; if (a && lines[i]) for (const s of [0, 1]) { lever[2][s][i] = -a[0] / 100 * DEG; lever[3][s][i] = -a[1] / 100 * DEG; } });
// (a muscle has none in the other side's joints)
lever.forEach((h) => h.forEach((l, s) => M.forEach((m, i) => { if (m.side !== (s ? 'right' : 'left')) l[i] = 0; })));
const BENT = ['tibia', 'patella', 'ulna', 'radius', 'foot', 'toes', 'hand'].flatMap((x) => [id[x + 'L'], id[x + 'R']]);
function lengths(p, rep) {
  const q = Float32Array.from(p.q); for (const j of BENT) q.set([0, 0, 0, 1], j * 4);
  const w = at({ q }), by = {}; for (const r of rep) by[r.joint] = r;
  const out = new Float64Array(M.length); for (const i of use) out[i] = lengthOf(lines[i], w.Q, w.T);
  HINGE.forEach(([nm, k], h) => ['L', 'R'].forEach((S, s) => { const d = by[nm + S][k] - UPRIGHT[nm + S][k]; for (const i of use) out[i] += lever[h][s][i] * d; }));
  return out;
}
const longest = L0.slice();
const tryAt = (spec) => { const p = rig.pose(spec), rep = rig.report(p); if (rep.some((r) => r.out.length)) return 0; const l = lengths(p, rep); for (const i of use) if (l[i] > longest[i]) longest[i] = l[i]; return 1; };
let tried = 0, fit = 0; const go = (s) => { tried++; fit += tryAt(s); };
const both = (f) => ({ [f.k + 'L']: f.of(1), [f.k + 'R']: f.of(-1) });
for (const f of [-28, -10, 15, 45, 75, 100, 122]) for (const a of [-28, -12, 0, 20, 48]) for (const tw of [-35, 0, 45]) for (const [knee, ank] of [[0, 32], [0, -60], [0, 0], [70, 0], [150, 32], [150, -60]])
  go(both({ k: 'leg', of: (s) => ({ thigh: [s * Math.sin(a * DEG), -Math.cos(f * DEG) * Math.cos(a * DEG), Math.sin(f * DEG) * Math.cos(a * DEG)], knee, twist: tw, foot: { flex: ank, inv: ank === 0 ? 25 : 0 }, toes: ank > 0 ? -30 : 60 }) }));
for (const r of [15, 45, 80, 110, 140, 170]) for (const az of [-50, 0, 40, 90, 125]) for (const tw of [-60, 0, 60]) for (const [elbow, pron] of [[0, 0], [0, 170], [140, 0], [140, 170]]) for (const swing of [undefined, 'front'])
  go(both({ k: 'arm', of: (s) => ({ upper: [s * Math.sin(r * DEG) * Math.cos(az * DEG), -Math.cos(r * DEG), Math.sin(r * DEG) * Math.sin(az * DEG)], elbow, pron, twist: tw, ...(swing ? { swing } : {}) }) }));
for (const flex of [-75, 0, 75]) for (const dev of [-20, 0, 32]) for (const elbow of [0, 90, 145]) for (const pron of [0, 90, 170]) go(both({ k: 'arm', of: (s) => ({ upper: [s * 0.1, -1, 0], elbow, pron, wrist: { flex, dev } }) }));
for (const flex of [-34, 0, 40, 82]) for (const side of [-38, 0, 38]) for (const twist of [-42, 0, 42]) for (const nf of [-60, 0, 50]) for (const nt of [-70, 0, 70]) for (const up of [0, 1]) go({ spine: { flex, side, twist }, neck: { flex: nf, side: side ? Math.sign(side) * 35 : 0, twist: nt }, ...(up ? both({ k: 'arm', of: (s) => ({ upper: [s * 0.1, 1, 0.2], swing: 'front', twist: -45, elbow: 3, pron: 45 }) }) : {}) });

// ---------------------------------------------------------------- the body's weight
// Every 8 mm cell inside the skin goes with the bone it is nearest to through the body; each
// segment's share of the weight is de Leva's (1996, men).
const SEG = [[/^(head|C\d)$/, 6.94], [/^(pelvis|L\d|T\d+|clavicle.|scapula.)$/, 43.46], [/^humerus(L)$/, 2.71], [/^humerus(R)$/, 2.71], [/^(ulna|radius)L$/, 1.62], [/^(ulna|radius)R$/, 1.62], [/^handL$/, 0.61], [/^handR$/, 0.61], [/^femurL$/, 14.16], [/^femurR$/, 14.16], [/^(tibia|patella)L$/, 4.33], [/^(tibia|patella)R$/, 4.33], [/^(foot|toes)L$/, 1.37], [/^(foot|toes)R$/, 1.37]];
const skin = body.organs.find((p) => p.kind === 'skin');
const mass = new Float64Array(n), com = joints.map(() => [0, 0, 0]);
{
  const V = 0.008, lo = [0, 1, 2].map((k) => { let m = Infinity; for (let i = 0; i < skin.n; i++) m = Math.min(m, skin.pos[i * 3 + k]); return m - 3 * V; });
  const hi = [0, 1, 2].map((k) => { let m = -Infinity; for (let i = 0; i < skin.n; i++) m = Math.max(m, skin.pos[i * 3 + k]); return m + 3 * V; });
  const N = lo.map((l, k) => Math.ceil((hi[k] - l) / V)), cell = new Int16Array(N[0] * N[1] * N[2]).fill(-1); // -1 inside, -2 skin, -3 air, else the joint
  const ix = (x, y, z) => x + N[0] * (y + N[1] * z), of = (p) => ix(...[0, 1, 2].map((k) => Math.floor((p[k] - lo[k]) / V)));
  const v = (m, i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]];
  const fill = (m, f) => { for (let t = 0; t < m.idx.length; t += 3) { const a = v(m, m.idx[t]), b = v(m, m.idx[t + 1]), c = v(m, m.idx[t + 2]); const s = Math.ceil(Math.max(Math.hypot(...sub(a, b)), Math.hypot(...sub(b, c)), Math.hypot(...sub(c, a))) / (V / 2.5)) + 1; for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) f(of([0, 1, 2].map((k) => (a[k] * i + b[k] * j + c[k] * (s - i - j)) / s)), m.idx[t]); } };
  fill(skin, (c) => { cell[c] = -2; });
  const step = (c, f) => { const x = c % N[0], y = Math.floor(c / N[0]) % N[1], z = Math.floor(c / (N[0] * N[1])); if (x) f(c - 1); if (x < N[0] - 1) f(c + 1); if (y) f(c - N[0]); if (y < N[1] - 1) f(c + N[0]); if (z) f(c - N[0] * N[1]); if (z < N[2] - 1) f(c + N[0] * N[1]); };
  let q = [0]; cell[0] = -3; while (q.length) { const c = q.pop(); step(c, (o) => { if (cell[o] === -1) { cell[o] = -3; q.push(o); } }); }
  q = []; for (const b of body.bones) fill(b, (c, i) => { if (cell[c] === -1 || cell[c] === -2) { let k = 0; for (let e = 1; e < 4; e++) if (b.W[i * 4 + e] > b.W[i * 4 + k]) k = e; cell[c] = b.J[i * 4 + k]; q.push(c); } });
  while (q.length) { const nx = []; for (const c of q) step(c, (o) => { if (cell[o] === -1 || cell[o] === -2) { cell[o] = cell[c]; nx.push(o); } }); q = nx; }
  const chest = id.T3;
  for (let c = 0; c < cell.length; c++) { let j = cell[c]; if (j < 0) continue; if (/^(clavicle|scapula)/.test(joints[j].name)) j = chest; if (/^patella/.test(joints[j].name)) j = parent[j]; const p = [c % N[0], Math.floor(c / N[0]) % N[1], Math.floor(c / (N[0] * N[1]))]; mass[j]++; for (let k = 0; k < 3; k++) com[j][k] += lo[k] + (p[k] + 0.5) * V; }
  for (let j = 0; j < n; j++) if (mass[j]) com[j] = com[j].map((x) => x / mass[j]);
  for (const [re, share] of SEG) { const js = joints.map((j, i) => i).filter((i) => re.test(joints[i].name)); const t = js.reduce((a, j) => a + mass[j], 0); for (const j of js) mass[j] *= (share / 100) * MASS / t; }
}

// ---------------------------------------------------------------- holding a pose
const under = joints.map((_, j) => { const s = new Uint8Array(n); for (let k = 0; k < n; k++) { let a = k; while (a >= 0 && a !== j) a = parent[a]; if (a === j) s[k] = 1; } return s; });
// The movements muscles have to hold, about each joint's own axes; the rest the joint itself does
// (a knee does not bend sideways).
const AXES = (nm) => (/^(tibia|ulna|toes)/.test(nm) ? ['x'] : /^radius/.test(nm) ? ['y'] : /^(hand|foot)/.test(nm) ? ['x', 'z'] : /^(pelvis|patella)/.test(nm) ? [] : ['x', 'y', 'z']);
const FMAX = M.map((m, i) => (lines[i] ? (60e4 * volumeOf(m)) / (lines[i].fibre || L0[i] * 0.6) : 0)); // N: 60 N/cm2 of cross-section
// What rests on the floor in each pose (tests/poses.cjs checks that it does).
const FEET = ['footL', 'footR', 'toesL', 'toesR'];
const FLOOR = { standing: FEET, mountain: FEET, tree: ['footL', 'toesL'], warrior1: FEET, warrior2: FEET, triangle: FEET, chair: FEET, downdog: [...FEET, 'handL', 'handR'], cobra: ['handL', 'handR', 'pelvis', 'femurL', 'femurR', 'tibiaL', 'tibiaR', ...FEET], child: ['handL', 'handR', 'head', 'tibiaL', 'tibiaR', ...FEET], forwardbend: ['pelvis', 'femurL', 'femurR', 'tibiaL', 'tibiaR', 'footL', 'footR'] };
// Parts of the body that lean on or hold each other in a pose.
const LEAN = { triangle: [['radiusL', 'tibiaL']], tree: [['footR', 'femurL'], ['handL', 'handR']], child: [['L1', 'femurL'], ['L1', 'femurR'], ['T10', 'femurL'], ['T10', 'femurR'], ['pelvis', 'tibiaL'], ['pelvis', 'tibiaR'], ['femurL', 'tibiaL'], ['femurR', 'tibiaR']], forwardbend: [['handL', 'footL'], ['handR', 'footR'], ['T11', 'femurL'], ['T11', 'femurR']] };
const skinJoint = Array.from({ length: skin.n }, (_, i) => { let k = 0; for (let e = 1; e < 4; e++) if (skin.W[i * 4 + e] > skin.W[i * 4 + k]) k = e; return skin.J[i * 4 + k]; });

export function hold(ps, stretch) {
  const p = rig.pose(ps), w = at(p), rep = rig.report(p);
  const C = joints.map((j, k) => put(w, k, j.c)), W = joints.map((j, k) => put(w, k, com[k]));
  const rows = [], names = [];
  joints.forEach((jt, j) => AXES(jt.name).forEach((ax) => { rows.push({ j, ax, a: qrot([w.Q[j * 4], w.Q[j * 4 + 1], w.Q[j * 4 + 2], w.Q[j * 4 + 3]], jt[ax]) }); names.push(jt.name + ax); }));
  const root = rows.length, m = root + 6, b = new Float64Array(m), cols = [];
  const col = (o) => { const c = { A: new Float64Array(m), cost: 1, lo: 0, hi: Infinity, ...o }; cols.push(c); return c; };
  // Weight.
  rows.forEach((r, k) => { for (let j = 0; j < n; j++) if (under[r.j][j] && mass[j]) b[k] -= dot(r.a, cross(sub(W[j], C[r.j]), [0, -mass[j] * G, 0])); });
  for (let j = 0; j < n; j++) if (mass[j]) { b[root + 1] += mass[j] * G; const t = cross(sub(W[j], C[0]), [0, -mass[j] * G, 0]); for (let k = 0; k < 3; k++) b[root + 3 + k] -= t[k]; }
  // Muscles: what a newton of each does about each axis, from how it shortens.
  const arm = rows.map((r) => {
    const h = 0.4 * DEG, ls = [-1, 1].map((s) => {
      const q = Float32Array.from(p.q), P = parent[r.j], pq = P < 0 ? [0, 0, 0, 1] : [w.Q[P * 4], w.Q[P * 4 + 1], w.Q[P * 4 + 2], w.Q[P * 4 + 3]], inv = [-pq[0], -pq[1], -pq[2], pq[3]];
      const turn = (j, k) => { const d = [...r.a.map((x) => x * Math.sin((h * s * k) / 2)), Math.cos((h * s * k) / 2)]; q.set(qmul(qmul(qmul(inv, d), pq), [q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3]]), j * 4); };
      turn(r.j, 1); const nm = joints[r.j].name; if (/^tibia/.test(nm)) turn(id['patella' + nm.slice(-1)], 0.7);
      const v = at({ q, sx: p.sx, sz: p.sz }); return use.map((i) => lengthOf(lines[i], v.Q, v.T));
    });
    const nm = joints[r.j].name;
    return use.map((i, k) => {
      const a = /^foot/.test(nm) && ANKLE[M[i].base];
      if (a) return M[i].side[0].toUpperCase() !== nm.slice(-1) ? 0 : r.ax === 'x' ? -a[0] / 100 : (nm.endsWith('L') ? -1 : 1) * a[1] / 100;
      return -(ls[1][k] - ls[0][k]) / (2 * h);
    });
  });
  // The two obliques of a side lie one on the other and hold the trunk together, and which of them
  // the least effort picks hangs on millimetres. So they pull as one (sharing the
  // work, as in Triangle), and what either does more than the other, for a turn, costs more.
  const pair = (i) => (/^(external|internal) oblique$/.test(M[i].base) ? M.findIndex((m) => m.side === M[i].side && m.base === (M[i].base[0] === 'e' ? 'internal oblique' : 'external oblique')) : -1);
  use.forEach((i, k) => {
    const o = pair(i), k2 = use.indexOf(o);
    if (o > i) { const both = col({ kind: 'work', i, also: o, cost: 2, hi: 1 }); rows.forEach((r, y) => { both.A[y] = arm[y][k] * FMAX[i] + arm[y][k2] * FMAX[o]; }); }
    const c = col({ kind: 'work', i, hi: 1, cost: o < 0 ? 1 : 40 }), e = col({ kind: 'passive', i, cost: 0.02, hi: 0.15 * smooth(0.75, 1, stretch[i]) });
    rows.forEach((r, y) => { c.A[y] = e.A[y] = arm[y][k] * FMAX[i]; });
  });
  // The floor under what touches it, and what leans on what.
  const push = (pt, f, js, k0) => { const c = col({ kind: 'floor', cost: 0.002 * k0 }); for (const [j, s] of js) { rows.forEach((r, y) => { if (under[r.j][j]) c.A[y] += s * dot(r.a, cross(sub(pt, C[r.j]), f)); }); if (js.length === 1) { for (let k = 0; k < 3; k++) c.A[root + k] += f[k]; const t = cross(sub(pt, C[0]), f); for (let k = 0; k < 3; k++) c.A[root + 3 + k] += t[k]; } } };
  const U = 100, cone = (nrm, mu) => { const t1 = Math.abs(nrm[1]) > 0.7 ? [1, 0, 0] : [0, 1, 0]; const u = cross(nrm, t1), lu = Math.hypot(...u), a = u.map((x) => x / lu), d = cross(nrm, a); return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => nrm.map((v, k) => (v + mu * (a[k] * x + d[k] * y)) * U)); };
  const sk = []; for (let i = 0; i < skin.n; i++) { let q = [0, 0, 0]; for (let c = 0; c < 4; c++) if (skin.W[i * 4 + c]) { const t = put(w, skin.J[i * 4 + c], [skin.pos[i * 3], skin.pos[i * 3 + 1], skin.pos[i * 3 + 2]]); q = q.map((x, k) => x + skin.W[i * 4 + c] * t[k]); } sk.push(q); }
  const touch = {};
  for (const nm of FLOOR[ps.id]) { const mine = sk.filter((q, i) => skinJoint[i] === id[nm]), low = Math.min(...mine.map((q) => q[1])), seen = new Set(); touch[nm] = 0; for (const q of mine) { if (q[1] > low + 0.015) continue; const k = Math.round(q[0] / 0.03) + ':' + Math.round(q[2] / 0.03); if (seen.has(k)) continue; seen.add(k); touch[nm]++; push(q, [0, U, 0], [[id[nm], 1]], 1); for (const f of cone([0, 1, 0], GRIP)) push(q, f, [[id[nm], 1]], 6); } } // (sideways costs a little)
  for (const [x, y] of LEAN[ps.id] || []) { const X = [], Y = []; sk.forEach((q, i) => { if (skinJoint[i] === id[x]) X.push(q); else if (skinJoint[i] === id[y]) Y.push(q); }); let best = [Infinity]; for (const p1 of X) for (const p2 of Y) { const d = Math.hypot(...sub(p1, p2)); if (d < best[0]) best = [d, p1, p2]; } if (best[0] > 0.25 || !X.length || !Y.length) { touch['no ' + x + '-' + y] = +(best[0] * 100).toFixed(0); continue; } const pt = [0, 1, 2].map((k) => (best[1][k] + best[2][k]) / 2); let nr = sub(C[id[x]], C[id[y]]); if (/^hand/.test(x)) { for (const s of [1, -1]) for (const ax of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) push(pt, ax.map((v) => v * s * U), [[id[x], 1], [id[y], -1]], 40); continue; } const l = Math.hypot(...nr); nr = nr.map((v) => v / l); for (const f of cone(nr, 0.5)) push(pt, f, [[id[x], 1], [id[y], -1]], 1); }
  // What is left to ligaments and the small muscles not counted: dear, but for a joint at its stop.
  rows.forEach((r, y) => {
    const nm = joints[r.j].name, ax = names[y].slice(-1), R = rep.find((o) => o.joint === nm) || {};
    const c = col({ kind: 'rest', y, lo: -Infinity, cost: 1 }); c.A[y] = /^(foot|hand|toes|radius)/.test(nm) ? 6 : /^(C|head)/.test(nm) ? 4 : /^T/.test(nm) ? 20 : 12; // (the rib cage is stiff)
    const stop = (sign, f, max) => { if (f > 0.02) { const s = col({ kind: 'stop', y, hi: f, cost: 0.02 }); s.A[y] = sign * max; } };
    if (ax === 'x') {
      if (/^tibia/.test(nm)) stop(1, 1 - smooth(1, 8, R.flex), 80); // a straight knee and elbow lock
      if (/^ulna/.test(nm)) stop(-1, 1 - smooth(1, 9, R.flex), 30);
      if (/^femur/.test(nm)) stop(-1, 1 - smooth(LIMITS.femur.flex[0], LIMITS.femur.flex[0] + 15, R.flex), 60);
    }
    if (/^[LT]\d/.test(nm)) { const s = rep.find((o) => o.joint === 'spine'); if (ax === 'x') { stop(-1, smooth(45, 85, s.flex), 90); stop(1, smooth(15, 35, -s.flex), 40); } }
  });
  const x = solve(cols, b, m);
  const left = new Float64Array(m); cols.forEach((c, k) => { for (let y = 0; y < m; y++) left[y] += c.A[y] * x[k]; });
  const eq = [...names, 'Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz'], off = [...left].map((v, y) => [eq[y], v - b[y]]).sort((a, c) => Math.abs(c[1]) - Math.abs(a[1])).slice(0, 3).map(([a, v]) => a + ' ' + v.toFixed(1)).join(', '), worst = Math.abs(+off.split(',')[0].split(' ')[1]);
  const work = M.map(() => 0); cols.forEach((c, k) => { if (c.kind === 'work') { work[c.i] += x[k]; if (c.also !== undefined) work[c.also] += x[k]; } });
  const rest = cols.map((c, k) => [c, x[k]]).filter(([c]) => c.kind === 'rest').map(([c, v]) => [names[c.y], c.A[c.y] * v]).sort((a, z) => Math.abs(z[1]) - Math.abs(a[1])).slice(0, 5).map(([a, v]) => a + ' ' + v.toFixed(0));
  const tot = mass.reduce((a, v) => a + v, 0), cg = [0, 1, 2].map((k) => W.reduce((a, v, j) => a + v[k] * mass[j], 0) / tot), foot = FLOOR[ps.id].map((nm) => C[id[nm]]);
  return { work, how: `${solve.steps} steps, ${solve.far.toExponential(0)} ${solve.move.toExponential(0)}, ${solve.rounds} rounds`, touch, worst, off, rest, cg: cg.map((v) => +v.toFixed(2)), foot: foot.map((v) => [v[0], v[2]].map((e) => e.toFixed(2)).join()) };
}
// The least effort (the sum of the squares) that balances everything: ADMM, the balance held exactly.
function solve(cols, b, m) {
  const N = cols.length, S = Array.from({ length: m }, () => new Float64Array(m)), D = new Float64Array(N), rho = new Float64Array(N);
  let k0 = 0.6;
  const factor = () => {
    for (const r of S) r.fill(0);
    for (let k = 0; k < N; k++) { rho[k] = Math.max(cols[k].cost * k0, 1e-4); D[k] = 1 / (cols[k].cost + rho[k]); const A = cols[k].A; for (let i = 0; i < m; i++) if (A[i]) for (let j = 0; j <= i; j++) S[i][j] += A[i] * A[j] * D[k]; }
    for (let i = 0; i < m; i++) S[i][i] += 1e-6;
    for (let i = 0; i < m; i++) for (let j = 0; j <= i; j++) { let s = S[i][j]; for (let k = 0; k < j; k++) s -= S[i][k] * S[j][k]; S[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / S[j][j]; }
  };
  factor();
  const z = new Float64Array(N), u = new Float64Array(N), x = new Float64Array(N), y = new Float64Array(m);
  for (let it = 1; it <= 20000; it++) {
    for (let i = 0; i < m; i++) y[i] = -b[i];
    for (let k = 0; k < N; k++) { x[k] = rho[k] * (z[k] - u[k]) * D[k]; const A = cols[k].A; if (x[k]) for (let i = 0; i < m; i++) y[i] += A[i] * x[k]; }
    for (let i = 0; i < m; i++) { let s = y[i]; for (let k = 0; k < i; k++) s -= S[i][k] * y[k]; y[i] = s / S[i][i]; }
    for (let i = m - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < m; k++) s -= S[k][i] * y[k]; y[i] = s / S[i][i]; }
    let far = 0, move = 0; // how far the two copies are apart, and how far the answer still moves (in effort)
    for (let k = 0; k < N; k++) { const A = cols[k].A; let s = 0; for (let i = 0; i < m; i++) s += A[i] * y[i]; x[k] -= s * D[k]; const r = 1.6 * x[k] - 0.6 * z[k], nz = Math.min(cols[k].hi, Math.max(cols[k].lo, r + u[k])), c = Math.sqrt(cols[k].cost); u[k] += r - nz; far = Math.max(far, Math.abs(x[k] - nz) * c); move = Math.max(move, Math.abs(nz - z[k]) * rho[k] / c); z[k] = nz; }
    if (far < 2e-5 && move < 2e-5) break;
    if (it % 100 === 0 && it < 15000 && (far > move * 8 || move > far * 8)) { const f = far > move ? 1.7 : 1 / 1.7; k0 *= f; for (let k = 0; k < N; k++) u[k] /= f; factor(); }
    solve.steps = it; solve.far = far; solve.move = move;
  }
  // Then exactly: what is at a bound stays there, the rest is solved for.
  const fixed = cols.map((c, k) => (z[k] <= c.lo + 1e-4 ? c.lo : z[k] >= c.hi - 1e-4 ? c.hi : NaN));
  for (let round = 0; round < 60; round++) { solve.rounds = round;
    const R = Float64Array.from(b), H = Array.from({ length: m }, () => new Float64Array(m));
    for (let k = 0; k < N; k++) { const A = cols[k].A; if (!Number.isNaN(fixed[k])) { if (fixed[k]) for (let i = 0; i < m; i++) R[i] -= A[i] * fixed[k]; } else for (let i = 0; i < m; i++) if (A[i]) for (let j = 0; j <= i; j++) H[i][j] += A[i] * A[j] / cols[k].cost; }
    for (let i = 0; i < m; i++) H[i][i] += 1e-3;
    for (let i = 0; i < m; i++) for (let j = 0; j <= i; j++) { let s = H[i][j]; for (let k = 0; k < j; k++) s -= H[i][k] * H[j][k]; H[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / H[j][j]; }
    for (let i = 0; i < m; i++) { let s = R[i]; for (let k = 0; k < i; k++) s -= H[i][k] * R[k]; R[i] = s / H[i][i]; }
    for (let i = m - 1; i >= 0; i--) { let s = R[i]; for (let k = i + 1; k < m; k++) s -= H[k][i] * R[k]; R[i] = s / H[i][i]; }
    let bad = 0;
    for (let k = 0; k < N; k++) {
      const c = cols[k]; let s = 0; for (let i = 0; i < m; i++) s += c.A[i] * R[i];
      if (Number.isNaN(fixed[k])) { z[k] = s / c.cost; if (z[k] < c.lo - 1e-9) { fixed[k] = c.lo; bad++; } else if (z[k] > c.hi + 1e-9) { fixed[k] = c.hi; bad++; } } else { z[k] = fixed[k]; const g = c.cost * fixed[k] - s; if (c.lo < c.hi && ((fixed[k] === c.lo && g < -1e-4) || (fixed[k] === c.hi && g > 1e-4))) { fixed[k] = NaN; bad++; } }
    }
    if (!bad) break;
  }
  return z.map((v, k) => Math.min(cols[k].hi, Math.max(cols[k].lo, v)));
}
export const stretchIn = (ps) => { const p = rig.pose(ps), ls = lengths(p, rig.report(p)); return M.map((m, i) => { if (!lines[i]) return 0; const l = ls[i], room = longest[i] - L0[i]; return Math.max(0, Math.min(1, (l - L0[i]) / Math.max(room, L0[i] * 0.06))); }); };
// A pose that is the same on both sides is worked out the same on both.
const twin = M.map((m) => M.findIndex((o) => o.base === m.base && o.side !== m.side && o.name.replace(/\b(left|right)\b/, '') === m.name.replace(/\b(left|right)\b/, '')));
const flat = (o) => JSON.stringify(o, (k, v) => (Array.isArray(v) && k !== 'plus' && v.length === 3 && typeof v[0] === 'number' ? [Math.abs(v[0]), v[1], v[2]] : v && v.joint ? { ...v, joint: v.joint.slice(0, -1), plus: [Math.abs(v.plus[0]), v.plus[1], v.plus[2]] } : v));
const same = (p) => flat(p.armL) === flat(p.armR) && flat(p.legL) === flat(p.legR) && !['lean', 'turn', 'side', 'twist'].some((k) => (p.pelvis || {})[k] || (p.spine || {})[k] || (p.neck || {})[k]);
const even = (p, v) => (same(p) ? v.map((x, i) => (twin[i] >= 0 ? (x + v[twin[i]]) / 2 : x)) : v);
const plain = even({}, hold({ id: 'standing' }, M.map(() => 0)).work);
const strainOf = (ps) => { const s = even(ps, stretchIn(ps)), h = hold(ps, s); return { ...h, s, work: even(ps, h.work).map((v, i) => Math.max(0, v - plain[i])) }; };
if (!process.env.SHOW) {
  const file = path.join(PUB, 'rig.json'), data = JSON.parse(readFileSync(file, 'utf8')), pct = (v) => Math.round(v * 100);
  const strain = Object.fromEntries(POSES.map((ps) => { const h = strainOf(ps); if (h.worst > 5) throw new Error(`${ps.id} does not balance: ${h.off}`); return [ps.id, { s: h.s.map(pct), w: h.work.map(pct) }]; }));
  const list = (l) => '[' + l.map((r) => JSON.stringify(r)).join(',\n') + ']';
  writeFileSync(file, '{' + ['muscles', 'nerves', 'organs'].map((f) => `"${f}":` + list(data[f])).join(',\n') + ',\n"strain":{' + Object.entries(strain).map(([k, v]) => `"${k}":` + JSON.stringify(v)).join(',\n') + '}}\n');
  console.log('rig.json: strain of ' + use.length + ' muscle parts in ' + POSES.length + ' poses');
} else {
  console.log(`tried ${tried}, ${fit} within the joints' limits; ${use.length} meshes measured`);
  const only = process.env.SHOW.split(',');
  for (const ps of POSES) {
    if (only[0] !== 'all' && !only.includes(ps.id)) continue;
    const h = strainOf(ps), s = h.s;
    const top = (v, c) => use.filter((i) => !same(ps) || M[i].side === 'left').map((i) => [M[i], v[i]]).filter((x) => x[1] > c).sort((a, b) => b[1] - a[1]).slice(0, +(process.env.TOP || 22)).map(([m, x]) => `${m.base.replace(' part of', '').replace(' head of', '')} ${m.side[0].toUpperCase()} ${(x * 100).toFixed(0)}`).join(', ');
    console.log(`\n== ${ps.name}  touches ${JSON.stringify(h.touch)}  off balance ${h.off} [${h.how}]  ligaments ${h.rest.join(', ')}  weight over ${h.cg} feet ${h.foot.slice(0, 2).join(' | ')}\n STRETCH ${top(s, 0.35)}\n WORK ${top(h.work, 0.06)}`);
  }
}
if (process.env.LEVER) {
  for (const b of ['tibialis anterior', 'extensor digitorum longus', 'tibialis posterior', 'flexor digitorum longus', 'flexor hallucis longus', 'fibularis longus', 'fibularis brevis', 'fibularis tertius', 'soleus', 'medial head of gastrocnemius', 'vastus lateralis', 'rectus femoris', 'semitendinosus', 'long head of biceps femoris', 'brachialis', 'long head of biceps brachii', 'medial head of triceps brachii', 'flexor pollicis longus', 'flexor digitorum profundus', 'extensor digitorum']) {
    const i = M.findIndex((m) => m.base === b && m.side === 'left');
    console.log(b.padEnd(34), HINGE.map(([nm, k], h) => nm + ' ' + k + ' ' + (-lever[h][0][i] / DEG * 100).toFixed(1)).join('  '), ' room', ((longest[i] - L0[i]) * 100).toFixed(1));
  }
  const ps = POSES.find((p) => p.id === 'cobra'), s = stretchIn(ps); for (const b of ['rectus abdominis', 'external oblique', 'internal oblique', 'psoas major', 'iliacus', 'rectus femoris', 'sternocostal part of pectoralis major', 'clavicular part of pectoralis major', 'sternocleidomastoid']) console.log('cobra', b, (s[M.findIndex((m) => m.base === b && m.side === 'left')] * 100).toFixed(0));
}
