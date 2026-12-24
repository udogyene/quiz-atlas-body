// The body's rig: the joints (found from the bones by build/build-rig.mjs, and carried in
// skeleton.json), how a pose written as directions and angles (poses.js) becomes a turn of each
// joint, and where every joint then is. No three.js here: plain arrays, so the checks can use it.
//
// A pose is a turn for each joint, relative to the bone it hangs from ("local"), with the pelvis's
// turn being the whole body's. `solve` works down from the pelvis to give each joint's place in the
// world: a turn Q and a shift T, so that a point p of the standing body goes to Q p + T. It then
// stands the body on the floor: the lowest of the bones' probe points (a few per joint, also from
// the build) is put at the height the standing body's lowest point has.
//
// Frame, as everywhere in the body: metres, y up, the body facing +z, its left at +x.
// Quaternions are [x, y, z, w].
const DEG = Math.PI / 180;
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];

// ---------------------------------------------------------------- vectors and quaternions
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const square = (a, b) => unit(sub(a, scale(b, dot(a, b)))); // a made square to the unit vector b

const IDENT = [0, 0, 0, 1];
const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qinv = (q) => [-q[0], -q[1], -q[2], q[3]];
const qaxis = (axis, deg) => { const h = (deg * DEG) / 2, s = Math.sin(h); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(h)]; };
const qrot = (q, v) => {
  const u = [q[0], q[1], q[2]];
  const t = scale(cross(u, v), 2);
  const c = cross(u, t);
  return [v[0] + q[3] * t[0] + c[0], v[1] + q[3] * t[1] + c[1], v[2] + q[3] * t[2] + c[2]];
};
const qunit = (q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
// The shortest turn that takes the unit vector a to b.
function qbetween(a, b) {
  const d = dot(a, b);
  if (d < -0.999999) { const o = unit(cross(Math.abs(a[0]) < 0.9 ? X : Y, a)); return [o[0], o[1], o[2], 0]; }
  const c = cross(a, b);
  return qunit([c[0], c[1], c[2], 1 + d]);
}
// The turn that takes the pair (a0, b0) to (a1, b1): a exactly, b as nearly as a allows.
function qpair(a0, b0, a1, b1) {
  const first = qbetween(unit(a0), unit(a1));
  const from = square(qrot(first, b0), unit(a1)), to = square(b1, unit(a1));
  return qmul(qbetween(from, to), first);
}
// The angle, in degrees, of the turn about the unit axis that takes a to b (both square to it).
const angleAbout = (axis, a, b) => Math.atan2(dot(cross(a, b), axis), dot(a, b)) / DEG;
// q as a turn about `axis` followed by the rest: [twist, rest] with q = twist * rest.
function twistFirst(q, axis) {
  const p = dot([q[0], q[1], q[2]], axis);
  const twist = qunit([axis[0] * p, axis[1] * p, axis[2] * p, q[3]]);
  return [twist, qmul(qinv(twist), q)];
}
const angleOf = (q) => (2 * Math.atan2(Math.hypot(q[0], q[1], q[2]), Math.abs(q[3]))) / DEG;

// ---------------------------------------------------------------- how the spine shares a bend
// Each joint's share of a movement, from the range each level of the spine has (White and
// Panjabi's figures, in degrees): [joint, bending forward and back, to the side, turning]. A
// joint here is the vertebra named and the one under it (the head: the skull on the atlas).
const SPINE = [
  ['L5', 17, 3, 1], ['L4', 16, 6, 2], ['L3', 15, 8, 2], ['L2', 14, 6, 2], ['L1', 12, 6, 2],
  ['T12', 12, 8, 2], ['T11', 12, 9, 2], ['T10', 9, 7, 2], ['T9', 6, 6, 4], ['T8', 6, 6, 6], ['T7', 6, 6, 7],
  ['T6', 5, 6, 7], ['T5', 4, 6, 8], ['T4', 4, 6, 8], ['T3', 4, 5, 8], ['T2', 4, 6, 8], ['T1', 4, 5, 9],
];
const NECK = [['C7', 9, 4, 2], ['C6', 17, 7, 6], ['C5', 20, 8, 7], ['C4', 20, 11, 7], ['C3', 15, 11, 7], ['C2', 10, 10, 3], ['C1', 20, 5, 40], ['head', 25, 5, 5]];
// Bending forward, the low back gives more than its range alone would say, the chest less (the
// ribs hold it): the low back's part of each movement.
const LUMBAR = { flex: 0.62, back: 0.55, side: 0.42, twist: 0.12 };
function shares(table, lumbar) {
  const out = {};
  for (const [k, col] of [['flex', 1], ['back', 1], ['side', 2], ['twist', 3]]) {
    const low = table.filter((r) => r[0][0] === 'L'), high = table.filter((r) => r[0][0] !== 'L');
    const sum = (rows) => rows.reduce((s, r) => s + r[col], 0);
    const part = lumbar && low.length ? lumbar[k] : 0;
    out[k] = Object.fromEntries(table.map((r) => [r[0], r[0][0] === 'L' && lumbar ? (part * r[col]) / sum(low) : ((1 - part) * r[col]) / sum(high)]));
  }
  return out;
}
const SPINE_SHARE = shares(SPINE, LUMBAR);
const NECK_SHARE = shares(NECK, null);

// How far each movement goes in a healthy adult, in degrees, for the report the checks read
// (rounded from the usual tables of ranges of motion; the floor and a hand can push a joint a
// little past what its own muscles reach, and these allow for that).
export const LIMITS = {
  spine: { flex: [-35, 85], side: [-40, 40], twist: [-45, 45] },
  neck: { flex: [-70, 55], side: [-45, 45], twist: [-80, 80] },
  clavicle: { up: [-10, 45], fwd: [-30, 30] },
  scapula: { up: [-10, 60] },
  humerus: { lift: [0, 125], raise: [0, 180], turn: [-80, 95] },
  ulna: { flex: [-5, 150], off: [0, 4] },
  radius: { pron: [-5, 175] },
  hand: { flex: [-90, 85], dev: [-25, 40], twist: [-15, 15] },
  femur: { flex: [-30, 130], abd: [-35, 55], twist: [-45, 60] },
  tibia: { flex: [-5, 155], off: [0, 4] },
  foot: { flex: [-70, 40], inv: [-35, 42], twist: [-20, 20] }, // (with the joints of the arch: the model's foot is one piece)
  toes: { flex: [-45, 90] },
};

// ---------------------------------------------------------------- the rig
export function createRig(data) {
  const joints = data.joints;
  const n = joints.length;
  const id = Object.fromEntries(joints.map((j, i) => [j.name, i]));
  const parent = joints.map((j) => j.p);
  const centre = joints.map((j) => j.c);
  const np = data.probes.length / 4;
  const probeJoint = new Uint8Array(np);
  const probe = new Float32Array(np * 3);
  for (let i = 0; i < np; i++) {
    probeJoint[i] = data.probes[i * 4];
    for (let k = 0; k < 3; k++) probe[i * 3 + k] = data.probes[i * 4 + 1 + k] / 1000;
  }
  const CHEST = joints[data.chest].name; // the joint the sternum and collarbones ride on

  // ---- where every joint is
  // Fills Q (4 per joint) and T (3 per joint) from the local turns q; the pelvis's centre stays
  // where it is in the standing body.
  function chain(q, Q, T) {
    for (let j = 0; j < n; j++) {
      const p = parent[j], c = centre[j], o = j * 4;
      const l = [q[o], q[o + 1], q[o + 2], q[o + 3]];
      let w, at;
      if (p < 0) { w = l; at = c; } else {
        const P = [Q[p * 4], Q[p * 4 + 1], Q[p * 4 + 2], Q[p * 4 + 3]];
        w = qunit(qmul(P, l));
        const r = qrot(P, c);
        at = [r[0] + T[p * 3], r[1] + T[p * 3 + 1], r[2] + T[p * 3 + 2]];
      }
      const back = qrot(w, c);
      Q[o] = w[0]; Q[o + 1] = w[1]; Q[o + 2] = w[2]; Q[o + 3] = w[3];
      T[j * 3] = at[0] - back[0]; T[j * 3 + 1] = at[1] - back[1]; T[j * 3 + 2] = at[2] - back[2];
    }
  }
  // The box around the probes: [minx, miny, minz, maxx, maxy, maxz].
  function extent(Q, T) {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < np; i++) {
      const j = probeJoint[i];
      const qx = Q[j * 4], qy = Q[j * 4 + 1], qz = Q[j * 4 + 2], qw = Q[j * 4 + 3];
      const x = probe[i * 3], y = probe[i * 3 + 1], z = probe[i * 3 + 2];
      const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
      const px = x + qw * tx + qy * tz - qz * ty + T[j * 3];
      const py = y + qw * ty + qz * tx - qx * tz + T[j * 3 + 1];
      const pz = z + qw * tz + qx * ty - qy * tx + T[j * 3 + 2];
      if (px < b[0]) b[0] = px; if (px > b[3]) b[3] = px;
      if (py < b[1]) b[1] = py; if (py > b[4]) b[4] = py;
      if (pz < b[2]) b[2] = pz; if (pz > b[5]) b[5] = pz;
    }
    return b;
  }
  const still = new Float32Array(n * 4);
  for (let j = 0; j < n; j++) still[j * 4 + 3] = 1;
  const Q0 = new Float32Array(n * 4), T0 = new Float32Array(n * 3);
  chain(still, Q0, T0);
  const home = extent(Q0, T0); // the standing body's box

  // Every joint's place for the local turns q, the body standing on the floor. `sx`, `sz`: how
  // far the body is moved sideways and forward, which a pose brings with it (so that it stays
  // over the same spot of the floor). Gives the box around it.
  function solve(q, sx, sz, Q, T) {
    chain(q, Q, T);
    const b = extent(Q, T);
    const sy = home[1] - b[1];
    for (let j = 0; j < n; j++) { T[j * 3] += sx; T[j * 3 + 1] += sy; T[j * 3 + 2] += sz; }
    return [b[0] + sx, b[1] + sy, b[2] + sz, b[3] + sx, b[4] + sy, b[5] + sz];
  }

  // ---- a pose from its description
  // `tip`: degrees by which a limb's directions are tipped down (see `pose`, planted limbs).
  function turnsFor(spec, tip) {
    const q = new Float32Array(still);
    const get = (name) => { const o = id[name] * 4; return [q[o], q[o + 1], q[o + 2], q[o + 3]]; };
    const set = (name, v) => q.set(qunit(v), id[name] * 4);
    const world = (name) => { let w = IDENT; for (let j = id[name]; j >= 0; j = parent[j]) w = qmul([q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3]], w); return qunit(w); };
    const J = (name) => joints[id[name]];

    // The pelvis: bowing forward, leaning to the left, turning to the left.
    const pv = spec.pelvis || {};
    set('pelvis', qmul(qmul(qaxis(Y, pv.turn || 0), qaxis(Z, -(pv.lean || 0))), qaxis(X, pv.pitch || 0)));
    // The spine and the neck: a bend forward (back: negative), to the left, a turn to the left,
    // each shared out over the vertebrae.
    const bend = (table, share, s = {}) => {
      const f = s.flex || 0;
      for (const [name] of table) {
        const k = share[f >= 0 ? 'flex' : 'back'][name];
        set(name, qmul(qmul(qaxis(Y, (s.twist || 0) * share.twist[name]), qaxis(Z, -(s.side || 0) * share.side[name])), qaxis(X, f * k)));
      }
    };
    bend(SPINE, SPINE_SHARE, spec.spine);
    bend(NECK, NECK_SHARE, spec.neck);

    // A hinge (elbow, knee): the bone above already points along `u` (its world turn is `over`);
    // turn it about its own length so that the hinge can bring the bone below to `to`. Gives that
    // turn (degrees about u) and the hinge's angle; null when the limb is straight.
    const hinge = (over, u, axis0, below0, to, sign) => {
      const a = qrot(over, axis0), f = qrot(over, below0);
      const ap = sub(a, scale(u, dot(a, u)));
      const A = dot(to, ap), B = dot(to, cross(u, ap)), C = dot(to, scale(u, dot(a, u))) - dot(f, a);
      const R = Math.hypot(A, B);
      if (R < 0.05) return null;
      const base = Math.atan2(B, A), spread = Math.acos(Math.max(-1, Math.min(1, -C / R)));
      let best = null;
      for (const phi of [base + spread, base - spread]) {
        const tw = qaxis(u, phi / DEG);
        const a2 = qrot(tw, a), f2 = qrot(tw, f);
        const ang = angleAbout(a2, square(f2, a2), square(to, a2)) * sign;
        if (!best || ang > best.angle) best = { twist: phi / DEG, angle: ang };
      }
      return best;
    };

    // Where a joint's centre is, the pelvis still where it is in the standing body.
    const Qw = new Float32Array(n * 4), Tw = new Float32Array(n * 3);
    const where = (name) => { chain(q, Qw, Tw); const j = id[name]; const r = qrot([Qw[j * 4], Qw[j * 4 + 1], Qw[j * 4 + 2], Qw[j * 4 + 3]], centre[j]); return [r[0] + Tw[j * 3], r[1] + Tw[j * 3 + 1], r[2] + Tw[j * 3 + 2]]; };
    // A limb given by where its end goes (`to`: a place, or a joint and a step from it): the two
    // directions of its bones, the middle joint bending toward `bend`.
    const reach = (top, mid, end, to, bend) => {
      const target = Array.isArray(to) ? to : add(where(to.joint), to.plus || [0, 0, 0]);
      const from = where(top);
      const l1 = Math.hypot(...sub(centre[id[mid]], centre[id[top]])), l2 = Math.hypot(...sub(centre[id[end]], centre[id[mid]]));
      const span = sub(target, from);
      const d = Math.max(Math.abs(l1 - l2) + 1e-4, Math.min(l1 + l2 - 1e-4, Math.hypot(...span)));
      const along = unit(span);
      const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
      const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
      const out = square(unit(bend), along);
      const elbow = add(from, add(scale(along, a), scale(out, h)));
      return { first: unit(sub(elbow, from)), second: unit(sub(add(from, scale(along, d)), elbow)) };
    };

    const DOWN = [0, -1, 0];
    const leg = (S) => {
      const s = S === 'L' ? 1 : -1;
      const g = spec['leg' + S] || {};
      const F = J('femur' + S), Tb = J('tibia' + S), Ft = J('foot' + S), To = J('toes' + S);
      const hips = get('pelvis');
      const ik = g.to ? reach('femur' + S, 'tibia' + S, 'foot' + S, g.to, g.bend || [0, 0, 1]) : null;
      const thigh = ik ? tipped(ik.first, tip['leg' + S]) : g.thigh ? tipped(g.thigh, tip['leg' + S]) : null;
      const shinTo = ik ? ik.second : g.shin;
      let bendKnee = g.knee || 0;
      if (thigh) {
        let over = qmul(qbetween(qrot(hips, F.dir), thigh), hips);
        const h = shinTo ? hinge(over, thigh, Tb.x, Tb.dir, tipped(shinTo, tip['leg' + S]), 1) : null;
        // (A turn about the thigh's own length: outward is positive.)
        over = qmul(qaxis(thigh, h ? h.twist : -s * (g.twist || 0)), over);
        if (h) bendKnee = h.angle;
        set('femur' + S, qmul(qinv(hips), over));
      } else if (g.twist) set('femur' + S, qaxis(F.dir, -s * g.twist));
      set('tibia' + S, qaxis(Tb.x, bendKnee));
      set('patella' + S, qaxis(Tb.x, bendKnee * 0.7)); // the kneecap slides round the end of the femur
      // The foot: flat on the floor, or by where its length and its sole face, or by the ankle's
      // angles (`flex`: toes up; `inv`: the sole turned to the midline).
      const shin = world('tibia' + S);
      const f = g.foot;
      if (f === 'flat') set('foot' + S, qmul(qinv(shin), qmul(qbetween(qrot(shin, DOWN), DOWN), shin)));
      else if (f && f.sole) {
        const sole = unit(f.sole);
        const along = square(f.dir ? unit(f.dir) : qrot(shin, Ft.z), sole);
        set('foot' + S, qmul(qinv(shin), qpair(DOWN, Ft.z, sole, along)));
      } else if (f) set('foot' + S, qmul(qaxis(Ft.z, -s * (f.inv || 0)), qaxis(Ft.x, -(f.flex || 0))));
      // The toes: bent up by an angle, or flat on the floor behind a lifted heel.
      if (g.toes === 'flat') {
        const foot = world('foot' + S);
        const [, rest2] = twistFirst(qmul(qinv(foot), qmul(qbetween(qrot(foot, DOWN), DOWN), foot)), To.z);
        set('toes' + S, rest2);
      } else if (g.toes) set('toes' + S, qaxis(To.x, -g.toes));
    };

    const arm = (S) => {
      const s = S === 'L' ? 1 : -1;
      const a = spec['arm' + S] || {};
      const chest = world(CHEST);
      const H = J('humerus' + S), U = J('ulna' + S), Rd = J('radius' + S), Hd = J('hand' + S);
      const blade = unit([-s * 0.5, 0, 0.87]); // square to the shoulder blade
      // The shoulder blade and collarbone go with the arm as it lifts (about a third of the lift
      // is theirs). `lift`: how far the arm is from hanging, seen from the chest.
      const girdle = (upper) => {
        const lift = upper ? Math.acos(Math.max(-1, Math.min(1, -qrot(qinv(chest), upper)[1]))) / DEG : 0;
        const more = Math.max(0, lift - 30);
        const cl = { up: more * 0.14, fwd: 0, ...(a.clav || {}) };
        const sp = { up: more * 0.2, tilt: 0, ...(a.scap || {}) };
        set('clavicle' + S, qmul(qaxis(Y, -s * cl.fwd), qaxis(Z, s * cl.up)));
        set('scapula' + S, qmul(qaxis(blade, s * sp.up), qaxis(X, -sp.tilt)));
      };
      let upper = a.upper ? tipped(a.upper, tip['arm' + S]) : null;
      let foreTo = a.fore;
      girdle(upper);
      if (a.to) {
        // (Twice: where the shoulder is depends on how far the arm lifts.)
        for (let i = 0; i < 2; i++) {
          const ik = reach('humerus' + S, 'ulna' + S, 'hand' + S, a.to, a.bend || [s * 0.5, -0.6, -0.6]);
          upper = tipped(ik.first, tip['arm' + S]);
          foreTo = ik.second;
          girdle(upper);
        }
      }
      const rest = { elbow: angleAbout(U.x, square(H.dir, U.x), square(U.dir, U.x)) * -1 };
      let bendElbow = (a.elbow === undefined ? rest.elbow : a.elbow) - rest.elbow;
      if (upper) {
        // The arm swings from the way it hangs to where it points by the shortest way, or, with
        // `swing: 'front'`, forward and on from there: for an arm raised overhead, where the
        // shortest way could as well be round the side and would leave the arm turned otherwise.
        const hang = qrot(chest, H.dir);
        const front = qrot(chest, Z);
        let over = a.swing === 'front' ? qmul(qmul(qbetween(front, upper), qbetween(hang, front)), chest) : qmul(qbetween(hang, upper), chest);
        const h = foreTo ? hinge(over, upper, U.x, U.dir, tipped(foreTo, tip['arm' + S]), -1) : null;
        // (A turn about the arm's own length: outward is positive.)
        over = qmul(qaxis(upper, h ? h.twist : -s * (a.twist || 0)), over);
        if (h) bendElbow = h.angle;
        set('humerus' + S, qmul(qinv(world('scapula' + S)), over));
      } else if (a.twist) set('humerus' + S, qaxis(H.dir, -s * a.twist));
      set('ulna' + S, qaxis(U.x, -bendElbow));
      // The hand: by the way the palm faces and the fingers point, or by the forearm's turn
      // (`pron`, palm turning back from facing forward) and the wrist's angles.
      if (a.palm) {
        const fingers = a.fingers ? unit(a.fingers) : qrot(world('ulna' + S), Hd.y);
        const palm = square(unit(a.palm), fingers);
        const want = qpair(Hd.y, scale(Hd.z, -1), fingers, palm);
        const [turn, wrist] = twistFirst(qmul(qinv(world('ulna' + S)), want), Rd.y);
        set('radius' + S, turn);
        set('hand' + S, wrist);
      } else {
        const w = a.wrist || {};
        set('radius' + S, qaxis(Rd.y, s * (a.pron || 0)));
        set('hand' + S, qmul(qaxis(Hd.z, s * (w.dev || 0)), qaxis(Hd.x, -(w.flex || 0))));
      }
    };
    // (The legs first: a hand may be sent to a foot.)
    leg('L'); leg('R'); arm('L'); arm('R');

    return q;
  }
  // A direction tipped toward the floor by some degrees, about the level line square to it.
  const tipped = (dir, deg) => {
    const d = unit(dir);
    if (!deg) return d;
    const level = cross(d, Y);
    return Math.hypot(...level) < 1e-6 ? d : qrot(qaxis(unit(level), -deg), d);
  };
  // The joints under a limb, whose lowest probe says how far that limb is from the floor.
  const LIMB = Object.fromEntries(['L', 'R'].flatMap((S) => [['arm' + S, ['ulna' + S, 'radius' + S, 'hand' + S]], ['leg' + S, ['tibia' + S, 'foot' + S, 'toes' + S]]]));
  function lowest(Q, T, only, but) {
    let low = Infinity;
    for (let i = 0; i < np; i++) {
      const j = probeJoint[i];
      if (only ? !only.has(j) : but.has(j)) continue;
      const qx = Q[j * 4], qz = Q[j * 4 + 2], qw = Q[j * 4 + 3];
      const x = probe[i * 3], y = probe[i * 3 + 1], z = probe[i * 3 + 2];
      const tx = 2 * (Q[j * 4 + 1] * z - qz * y), tz = 2 * (qx * y - Q[j * 4 + 1] * x);
      const py = y + qw * 2 * (qz * x - qx * z) + qz * tx - qx * tz + T[j * 3 + 1];
      if (py < low) low = py;
    }
    return low;
  }
  // A pose: the joints' turns, where it stands, and the box around it. A limb with `plant: true`
  // in its description is tipped up or down from the directions given until its lowest point is
  // level with the lowest point of the rest of the body: a hand or a foot set on the floor.
  function pose(spec = {}) {
    const Q = new Float32Array(n * 4), T = new Float32Array(n * 3);
    const planted = Object.keys(LIMB).filter((k) => spec[k] && spec[k].plant);
    const sets = Object.fromEntries(planted.map((k) => [k, new Set(LIMB[k].map((name) => id[name]))]));
    const all = new Set(planted.flatMap((k) => [...sets[k]]));
    const tip = {};
    let q = turnsFor(spec, tip);
    const gap = (k) => { chain(q, Q, T); return lowest(Q, T, sets[k], null) - lowest(Q, T, null, all); };
    for (let round = 0; round < (planted.length > 1 ? 3 : 1); round++) {
      for (const k of planted) {
        // (Tipping a limb down lowers it: find the tip where the gap closes, between two that bracket it.)
        let lo = (tip[k] || 0) - 25, hi = (tip[k] || 0) + 25;
        for (let i = 0; i < 18; i++) {
          tip[k] = (lo + hi) / 2;
          q = turnsFor(spec, tip);
          if (gap(k) > 0) lo = tip[k]; else hi = tip[k];
        }
      }
    }
    chain(q, Q, T);
    const b = extent(Q, T);
    const sx = (home[0] + home[3]) / 2 - (b[0] + b[3]) / 2, sz = (home[2] + home[5]) / 2 - (b[2] + b[5]) / 2;
    return { q, sx, sz, box: solve(q, sx, sz, Q, T), tip };
  }
  // How high above the floor each of these joints' lowest point is in a pose, in millimetres.
  function heights(p, names) {
    const Q = new Float32Array(n * 4), T = new Float32Array(n * 3);
    solve(p.q, p.sx, p.sz, Q, T);
    return Object.fromEntries(names.map((name) => [name, Math.round((lowest(Q, T, new Set([id[name]]), null) - home[1]) * 1000)]));
  }

  // The local turns part of the way from pose a to pose b.
  function blend(a, b, t, out) {
    for (let o = 0; o < n * 4; o += 4) {
      let bx = b[o], by = b[o + 1], bz = b[o + 2], bw = b[o + 3];
      let d = a[o] * bx + a[o + 1] * by + a[o + 2] * bz + a[o + 3] * bw;
      if (d < 0) { d = -d; bx = -bx; by = -by; bz = -bz; bw = -bw; }
      let ka = 1 - t, kb = t;
      if (d < 0.9995) { const th = Math.acos(d), sn = Math.sin(th); ka = Math.sin((1 - t) * th) / sn; kb = Math.sin(t * th) / sn; }
      const x = a[o] * ka + bx * kb, y = a[o + 1] * ka + by * kb, z = a[o + 2] * ka + bz * kb, w = a[o + 3] * ka + bw * kb;
      const l = Math.hypot(x, y, z, w) || 1;
      out[o] = x / l; out[o + 1] = y / l; out[o + 2] = z / l; out[o + 3] = w / l;
    }
  }

  // How far the two poses are apart: the largest turn any joint makes between them, in degrees.
  function apart(a, b) {
    let most = 0;
    for (let o = 0; o < n * 4; o += 4) {
      const d = Math.abs(a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3]);
      most = Math.max(most, (2 * Math.acos(Math.min(1, d))) / DEG);
    }
    return most;
  }

  // ---- limbs through each other on the way between two poses
  // The body as a few rounded rods (a thigh, a forearm, the chest), each from one joint's centre
  // to another's with a thickness. Two rods that are not neighbours should not sink into each
  // other on the way between two poses more than they do in the poses themselves (hands pressed
  // together, a foot set on a thigh).
  const ROD = (a, b, r) => ({ a: id[a], b: id[b], r });
  const RODS = [
    ROD('pelvis', 'L1', 0.11), ROD('L1', 'T5', 0.115), ROD('T5', 'C7', 0.1), ROD('head', 'head', 0.095),
    ...['L', 'R'].flatMap((S) => [
      ROD('humerus' + S, 'ulna' + S, 0.04), ROD('ulna' + S, 'hand' + S, 0.035), ROD('hand' + S, 'hand' + S, 0.04),
      ROD('femur' + S, 'tibia' + S, 0.06), ROD('tibia' + S, 'foot' + S, 0.045), ROD('foot' + S, 'toes' + S, 0.035),
    ]),
  ];
  // Rods that touch as they are made (a limb's own pieces, a limb and the trunk it hangs from).
  const NEAR = (i, k) => {
    const [p, q] = [RODS[i], RODS[k]];
    if (i < 4 && k < 4) return true; // the trunk and head with themselves
    const own = (r) => joints[r.a].side || '';
    const limb = (r) => (/^(humerus|ulna|hand)/.test(joints[r.a].name) ? 'arm' : /^(femur|tibia|foot)/.test(joints[r.a].name) ? 'leg' : 'trunk');
    if (limb(p) === limb(q) && own(p) === own(q)) return true; // one limb's own pieces
    const first = (r) => /^(humerus|femur)/.test(joints[r.a].name);
    if (limb(p) === 'trunk' && first(q)) return true; // an upper arm or a thigh and the trunk
    if (limb(q) === 'trunk' && first(p)) return true;
    return false;
  };
  const between = (p1, q1, p2, q2) => { // the least distance between two segments
    const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2);
    const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
    let s2 = 0, t2 = 0;
    if (a > 1e-9 && e > 1e-9) {
      const b = dot(d1, d2), c = dot(d1, r), den = a * e - b * b;
      s2 = den > 1e-12 ? Math.max(0, Math.min(1, (b * f - c * e) / den)) : 0;
      t2 = (b * s2 + f) / e;
      if (t2 < 0) { t2 = 0; s2 = Math.max(0, Math.min(1, -c / a)); } else if (t2 > 1) { t2 = 1; s2 = Math.max(0, Math.min(1, (b - c) / a)); }
    } else if (a > 1e-9) s2 = Math.max(0, Math.min(1, -dot(d1, r) / a));
    else if (e > 1e-9) t2 = Math.max(0, Math.min(1, f / e));
    return Math.hypot(...sub(add(p1, scale(d1, s2)), add(p2, scale(d2, t2))));
  };
  // How deep each pair of rods is in each other for the turns q: a list, a number a pair (0: apart).
  function depths(q, Q, T) {
    chain(q, Q, T);
    const at = (j) => { const r = qrot([Q[j * 4], Q[j * 4 + 1], Q[j * 4 + 2], Q[j * 4 + 3]], centre[j]); return [r[0] + T[j * 3], r[1] + T[j * 3 + 1], r[2] + T[j * 3 + 2]]; };
    const ends = RODS.map((r) => [at(r.a), at(r.b)]);
    const out = [];
    for (let i = 0; i < RODS.length; i++) for (let k = i + 1; k < RODS.length; k++) {
      if (NEAR(i, k)) continue;
      out.push(Math.max(0, RODS[i].r + RODS[k].r - between(ends[i][0], ends[i][1], ends[k][0], ends[k][1])));
    }
    return out;
  }
  // The most that any two rods sink into each other on the way from a to b, beyond what they do
  // at either end, in metres.
  function clash(a, b, steps = 16) {
    const Q = new Float32Array(n * 4), T = new Float32Array(n * 3), q = new Float32Array(n * 4);
    const d0 = depths(a, Q, T), d1 = depths(b, Q, T);
    let worst = 0;
    for (let i = 1; i < steps; i++) {
      blend(a, b, i / steps, q);
      depths(q, Q, T).forEach((d, k) => { worst = Math.max(worst, d - Math.max(d0[k], d1[k])); });
    }
    return worst;
  }

  // ---- what a pose asks of each joint, in the body's own terms, for the checks
  // [{ joint, name of the movement: degrees, ..., out: the ones past their limit }]
  function report(p) {
    const q = p.q;
    const loc = (name) => { const o = id[name] * 4; return [q[o], q[o + 1], q[o + 2], q[o + 3]]; };
    const out = [];
    const add = (joint, kind, v) => {
      const lim = LIMITS[kind];
      const past = Object.keys(v).filter((k) => lim[k] && (v[k] < lim[k][0] - 0.5 || v[k] > lim[k][1] + 0.5));
      out.push({ joint, ...Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Math.round(x)])), out: past });
    };
    // A turn's three parts about a joint's axes, small ones exactly, large ones nearly enough.
    const parts = (name, order) => {
      const j = joints[id[name]];
      const [tw, rest] = twistFirst(loc(name), j[order[0]]);
      const second = j[order[1]], third = j[order[2]];
      const v = [rest[0], rest[1], rest[2]];
      const k = angleOf(rest) / (Math.hypot(...v) || 1);
      return [Math.sign(dot([tw[0], tw[1], tw[2]], j[order[0]]) * tw[3] || 1) * angleOf(tw), dot(v, second) * k * Math.sign(rest[3] || 1), dot(v, third) * k * Math.sign(rest[3] || 1)];
    };
    const total = (table, kind) => {
      const sum = { flex: 0, side: 0, twist: 0 };
      for (const [name] of table) { const [t, f, sd] = parts(name, ['y', 'x', 'z']); sum.twist += t; sum.flex += f; sum.side -= sd; }
      add(kind, kind, sum);
    };
    total(SPINE, 'spine');
    total(NECK, 'neck');
    for (const S of ['L', 'R']) {
      const s = S === 'L' ? 1 : -1;
      let [t, x, z] = parts('clavicle' + S, ['y', 'x', 'z']);
      add('clavicle' + S, 'clavicle', { up: s * z, fwd: -s * t });
      const blade = unit([-s * 0.5, 0, 0.87]);
      const [bt] = twistFirst(loc('scapula' + S), blade);
      add('scapula' + S, 'scapula', { up: s * Math.sign(dot([bt[0], bt[1], bt[2]], blade) * bt[3] || 1) * angleOf(bt) });
      // The shoulder: how far the arm is lifted in its socket (`lift`, against the shoulder
      // blade) and from the chest (`raise`), and its turn about its own length (`turn`, outward
      // positive) from where lifting alone leaves it: the arm brought to the side by `raise`,
      // then round to the front as far as it is in front, as the turn is measured on a person.
      [t, x, z] = parts('humerus' + S, ['y', 'x', 'z']);
      const H = joints[id['humerus' + S]];
      let rel = IDENT; // the arm against the chest
      for (let j = id['humerus' + S]; j !== id[CHEST]; j = parent[j]) rel = qmul([q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3]], rel);
      const d = qrot(rel, H.dir);
      const raise = Math.acos(Math.max(-1, Math.min(1, -d[1]))) / DEG;
      const round = Math.atan2(d[2], s * d[0]) / DEG;
      const d0 = H.dir, raise0 = Math.acos(-d0[1]) / DEG, round0 = Math.atan2(d0[2], s * d0[0]) / DEG;
      const plain = (up, rnd) => qmul(qaxis(Y, -s * rnd), qaxis(Z, s * up));
      const own = qmul(rel, qinv(qmul(plain(raise, round), qinv(plain(raise0, round0))))); // what is left: a turn about the arm
      const turn = Math.sign(dot([own[0], own[1], own[2]], d) * own[3] || 1) * angleOf(own);
      // (With the arm straight overhead "round to the front" loses its meaning, and the turn with it.)
      add('humerus' + S, 'humerus', { lift: Math.hypot(x, z), raise, ...(raise < 165 ? { turn: -s * turn } : {}) });
      [t, x, z] = parts('ulna' + S, ['y', 'x', 'z']);
      add('ulna' + S, 'ulna', { flex: -x + 13, off: Math.hypot(t, z) });
      add('radius' + S, 'radius', { pron: s * parts('radius' + S, ['y', 'x', 'z'])[0] });
      [t, x, z] = parts('hand' + S, ['y', 'x', 'z']);
      add('hand' + S, 'hand', { flex: -x, dev: s * z, twist: t });
      // The hip, in the thigh's own terms: how far the thigh is swung from the way it hangs,
      // toward its own front (the kneecap's side: bending) and its own outer side (spreading),
      // and the turn that is left between it and the pelvis. A thigh turned out and swung to the
      // side is bending, as in a wide stance with the foot turned out, and is measured so.
      // (The thigh's axes: x to the body's left, y down its length, z to the back.)
      [t, x, z] = parts('femur' + S, ['y', 'x', 'z']);
      add('femur' + S, 'femur', { flex: -x, abd: -s * z, twist: -s * t });
      [t, x, z] = parts('tibia' + S, ['y', 'x', 'z']);
      add('tibia' + S, 'tibia', { flex: x, off: Math.hypot(t, z) });
      [t, x, z] = parts('foot' + S, ['y', 'x', 'z']);
      add('foot' + S, 'foot', { flex: -x, inv: -s * z, twist: -s * t });
      [t, x, z] = parts('toes' + S, ['y', 'x', 'z']);
      add('toes' + S, 'toes', { flex: -x });
    }
    return out;
  }

  return { n, joints, id, parent, centre, home, pose, solve, blend, apart, clash, report, heights, still: () => pose({}) };
}

// A joint's place as a dual quaternion (8 numbers at `o`): the form the skinning blends, so that a
// vertex between two joints turns part of the way instead of collapsing toward the joint's axis.
export function dualOf(Q, T, j, out, o) {
  const x = Q[j * 4], y = Q[j * 4 + 1], z = Q[j * 4 + 2], w = Q[j * 4 + 3];
  const tx = T[j * 3], ty = T[j * 3 + 1], tz = T[j * 3 + 2];
  out[o] = x; out[o + 1] = y; out[o + 2] = z; out[o + 3] = w;
  out[o + 4] = 0.5 * (tx * w + ty * z - tz * y);
  out[o + 5] = 0.5 * (-tx * z + ty * w + tz * x);
  out[o + 6] = 0.5 * (tx * y - ty * x + tz * w);
  out[o + 7] = -0.5 * (tx * x + ty * y + tz * z);
}
