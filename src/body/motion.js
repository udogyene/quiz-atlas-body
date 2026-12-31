// An opened organ that moves as it does in life, with play, pause and a choice of speeds. This module knows nothing of any one organ. An organ that moves brings
//   shapes   in its file (`motion` in the first record, `own` and `by` of a part; see build/build-beat.mjs): how far every
//            point goes in each of a few deformations, `contract` say. Most parts are moved by where they lie, from a
//            lattice, so that what touches stays touching; what moves of itself (a valve) has its own.
//   a course in inside-parts.js (`motion`; heartbeat.js): how much of each shape there is at each
//            moment of a cycle, how long a cycle lasts, and the speeds to choose from.
//
// `shapeMotion` turns the shapes into three.js morph targets, once a file; the graphics card then
// moves the vertices, and a frame costs the page only a few numbers a part. `createClock` keeps the time (play,
// pause, speed, a place in the cycle), and `createMotion` moves one opened organ by it. (What moves in the lungs is
// not the organ but the models close up: they take the clock and bring ways of their own, breathing.js.)
import { BufferAttribute, BufferGeometry, Mesh } from 'three';
import { unpackShifts } from './load.js';

const FIELDS = ['contract', 'twist', 'fill']; // the shapes on the lattice; a part's own one, by its `by`, comes fourth
const COUNT = FIELDS.length + 1;

// The normals of a mesh with its vertices at P (not yet of length 1 added up by face area).
function normalsAt(P, index) {
  const N = new Float32Array(P.length);
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const v of [a, b, c]) { N[v] += x; N[v + 1] += y; N[v + 2] += z; }
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}

// Works a little at a time, so that a finger on the screen is never kept waiting for it.
export function shapeMotion(parts) {
  const M = parts.motion;
  if (!M) return Promise.resolve();
  if (!M.ready) M.ready = shape(parts, M).catch((err) => { M.ready = null; throw err; });
  return M.ready;
}
// The shapes on the lattice, unpacked once a file: how far each of its points goes, mm in the source's axes.
const latticeOf = (M) => M.lattice || (M.lattice = FIELDS.map((k) => unpackShifts(M.fields[k], M.dim[0] * M.dim[1] * M.dim[2], M.unit)));

// How far a point of the organ goes in each shape of the lattice, for what is no mesh but goes with the
// organ (flow.js). `motion`: the file's (`parts.motion`). The function it gives takes a point in the
// page's axes and metres and fills `out` with x, y, z for each of the shapes in turn; `weights` of a
// motion (below) are how much of each there is.
export function shiftsAt(motion) {
  const { lo, step, dim, frame } = motion, F = latticeOf(motion), sy = dim[0] * 3, sz = dim[0] * dim[1] * 3;
  const cell = (g, n) => Math.min(n - 2, Math.max(0, Math.floor(g)));
  return (px, py, pz, out = new Float32Array(FIELDS.length * 3)) => {
    const gx = (px * 1000 + frame.cx - lo[0]) / step, gy = (frame.cy - pz * 1000 - lo[1]) / step, gz = (py * 1000 + frame.fz - lo[2]) / step;
    const i = cell(gx, dim[0]), j = cell(gy, dim[1]), k = cell(gz, dim[2]), a = Math.min(1, Math.max(0, gx - i)), b = Math.min(1, Math.max(0, gy - j)), c = Math.min(1, Math.max(0, gz - k));
    const q = k * sz + j * sy + i * 3, w00 = (1 - b) * (1 - c), w10 = b * (1 - c), w01 = (1 - b) * c, w11 = b * c;
    FIELDS.forEach((_, f) => {
      const U = F[f], o = [0, 0, 0];
      for (let e = 0; e < 3; e++) { const p = q + e; o[e] = w00 * ((1 - a) * U[p] + a * U[p + 3]) + w10 * ((1 - a) * U[p + sy] + a * U[p + sy + 3]) + w01 * ((1 - a) * U[p + sz] + a * U[p + sz + 3]) + w11 * ((1 - a) * U[p + sy + sz] + a * U[p + sy + sz + 3]); }
      out[f * 3] = o[0] / 1000; out[f * 3 + 1] = o[2] / 1000; out[f * 3 + 2] = -o[1] / 1000;
    });
    return out;
  };
}

async function shape(parts, M) {
  const { unit, lo, step, dim, frame } = M;
  // The lattice in the page's own axes and metres (load.js, `decode`): x left, y up, z forward.
  const F = latticeOf(M);
  const sy = dim[0], sz = dim[0] * dim[1], h = step * 0.6;
  const o = new Float32Array(3);
  const sample = (U, x, y, z) => { // (x, y, z in mm in the lattice's axes)
    const gx = (x - lo[0]) / step, gy = (y - lo[1]) / step, gz = (z - lo[2]) / step, i = Math.floor(gx), j = Math.floor(gy), k = Math.floor(gz), a = gx - i, b = gy - j, c = gz - k;
    const q = (k * sz + j * sy + i) * 3, w00 = (1 - b) * (1 - c), w10 = b * (1 - c), w01 = (1 - b) * c, w11 = b * c;
    for (let e = 0; e < 3; e++) {
      const p = q + e, y3 = sy * 3, z3 = sz * 3;
      o[e] = w00 * ((1 - a) * U[p] + a * U[p + 3]) + w10 * ((1 - a) * U[p + y3] + a * U[p + y3 + 3]) + w01 * ((1 - a) * U[p + z3] + a * U[p + z3 + 3]) + w11 * ((1 - a) * U[p + y3 + z3] + a * U[p + y3 + z3 + 3]);
    }
  };
  let since = performance.now();
  const rest = async () => { if (performance.now() - since > 7) { await new Promise((ok) => { setTimeout(ok, 0); }); since = performance.now(); } };
  for (const part of parts) {
    const g = part.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, index = g.index.array, count = P.length / 3;
    const pos = Array.from({ length: COUNT }, () => new Float32Array(P.length)), nor = Array.from({ length: COUNT }, () => new Float32Array(P.length));
    const mine = {};
    for (const k of Object.keys(part.own || {})) { // its own ways, turned into the page's axes and metres
      const d = unpackShifts(part.own[k], count, unit), out = new Float32Array(P.length);
      for (let i = 0; i < d.length; i += 3) { out[i] = d[i] / 1000; out[i + 1] = d[i + 2] / 1000; out[i + 2] = -d[i + 1] / 1000; }
      mine[k] = out;
    }
    const t1 = [0, 0, 0], t2 = [0, 0, 0], q = new Float32Array(3), e1 = new Float32Array(3), e2 = new Float32Array(3);
    for (let v = 0; v < P.length; v += 3) {
      if (v % 1500 === 0) await rest();
      const x = P[v] * 1000 + frame.cx, y = frame.cy - P[v + 2] * 1000, z = P[v + 1] * 1000 + frame.fz;
      FIELDS.forEach((f, k) => {
        if (mine[f]) return;
        sample(F[k], x, y, z);
        pos[k][v] = o[0] / 1000; pos[k][v + 1] = o[2] / 1000; pos[k][v + 2] = -o[1] / 1000;
      });
      if (part.own) continue; // (its normals from its own faces, below)
      // The normal turns with the surface: two short steps along it, and where each shape takes them.
      const nx = N[v], ny = -N[v + 2], nz = N[v + 1]; // in the lattice's axes
      if (Math.abs(nx) < 0.8) { t1[0] = 0; t1[1] = nz; t1[2] = -ny; } else { t1[0] = -nz; t1[1] = 0; t1[2] = nx; }
      const l = Math.hypot(...t1) || 1; t1[0] /= l; t1[1] /= l; t1[2] /= l;
      t2[0] = ny * t1[2] - nz * t1[1]; t2[1] = nz * t1[0] - nx * t1[2]; t2[2] = nx * t1[1] - ny * t1[0];
      let px = nx, py = ny, pz = nz;
      const steps = (k, along, to) => { sample(F[k], x + along[0] * h, y + along[1] * h, z + along[2] * h); q[0] = o[0]; q[1] = o[1]; q[2] = o[2]; sample(F[k], x - along[0] * h, y - along[1] * h, z - along[2] * h); for (let e = 0; e < 3; e++) to[e] += (q[e] - o[e]) / (2 * h); };
      for (const k of [0, 1, 2]) { // (the twist comes on top of the contraction; the filling by itself)
        if (k !== 1) for (let e = 0; e < 3; e++) { e1[e] = t1[e]; e2[e] = t2[e]; }
        steps(k, t1, e1); steps(k, t2, e2);
        let ax = e1[1] * e2[2] - e1[2] * e2[1], ay = e1[2] * e2[0] - e1[0] * e2[2], az = e1[0] * e2[1] - e1[1] * e2[0];
        const m = Math.hypot(ax, ay, az) || 1; ax /= m; ay /= m; az /= m;
        const [bx, by, bz] = k === 1 ? [px, py, pz] : [nx, ny, nz];
        nor[k][v] = ax - bx; nor[k][v + 1] = az - bz; nor[k][v + 2] = -(ay - by);
        if (k === 0) { px = ax; py = ay; pz = az; }
      }
    }
    if (part.own) {
      if (mine.open) pos[3].set(mine.open);
      if (mine.contract) { pos[0].set(mine.contract); pos[2].set(mine.fill); }
      const at = (list) => { const A = P.slice(); for (const k of list) for (let i = 0; i < A.length; i++) A[i] += pos[k][i]; return normalsAt(A, index); };
      const still = at([]), full = at([0]);
      const diff = (k, A, B) => { for (let i = 0; i < A.length; i++) nor[k][i] = A[i] - B[i]; };
      diff(0, full, still); diff(1, at([0, 1]), full); diff(2, at([2]), still);
      if (mine.open) diff(3, at([3]), still);
    }
    g.morphTargetsRelative = true;
    g.morphAttributes = { position: pos.map((a) => new BufferAttribute(a, 3)), normal: nor.map((a) => new BufferAttribute(a, 3)) };
    part.own = null;
  }
}

// At most so many ms between two drawings on a device that cannot keep up (see `step`).
const PACES = [0, 1000 / 30, 1000 / 20, 1000 / 12];
const SLOW = [45, 8]; // this many drawings in a row, each taking longer than this many ms: draw less often

// The clock of what moves: play, pause, speed, a place in the cycle. `course` says how long a cycle lasts and where its
// parts begin (heartbeat.js, breath.js); `put(clock)` is called whenever there is something new to show.
export function createClock(course, put = () => {}) {
  const speeds = course.speeds;
  let speed = speeds.find((s) => s.id === course.first), phase = 0, playing = false;
  let playback = 1; // scales elapsed time only, so shapes and flow still use the chosen physical rate
  let amount = 0, toward = 0; // how much of the motion there is: it comes on and dies away, never jumps
  let pace = 0, slowRun = 0, last = 0, drawn = 0, owed = true, wasDrawn = false;
  const show = () => { put(api); owed = true; };
  // Where in the cycle the same moment is at another rate: as far through the same part of it.
  function translate(p, from, to) {
    if (from === to) return p;
    const A = course.marks(from), B = course.marks(to);
    let i = 0;
    while (i < A.length - 2 && p >= A[i + 1]) i++;
    return Math.min(0.9999, B[i] + (B[i + 1] - B[i]) * Math.min(1, (p - A[i]) / Math.max(1e-6, A[i + 1] - A[i])));
  }
  const api = {
    course, speeds,
    get playing() { return playing; },
    get phase() { return phase; },
    get speed() { return speed; },
    get playback() { return playback; },
    get amount() { return amount; },
    get pace() { return pace; },
    onchange: null, // called when it starts, stops or changes speed
    play() { playing = true; toward = 1; slowRun = 0; if (api.onchange) api.onchange(); },
    pause() { playing = false; if (api.onchange) api.onchange(); },
    setPlayback(value) {
      if (value === playback) return;
      playback = value;
      if (api.onchange) api.onchange();
    },
    setSpeed(id) {
      const next = speeds.find((s) => s.id === id);
      if (!next) return;
      phase = translate(phase, speed.rate, next.rate);
      speed = next;
      show();
      if (api.onchange) api.onchange();
    },
    // Goes to a place in the cycle, by hand.
    seek(p) { phase = Math.min(0.9999, Math.max(0, p)); toward = 1; amount = 1; show(); },
    // Back to the shape the data has, from wherever it is, before the organ closes.
    still(ms) { playing = false; toward = 0; if (ms <= 0) { amount = 0; show(); } },
    // Moves on to the time `now` (ms). True when there is something new to draw.
    step(now) {
      const dt = Math.min(250, Math.max(0, now - last));
      last = now;
      // A drawing that takes long shows as a long wait for the next frame. Then fewer are drawn; the beat keeps its time.
      if (wasDrawn && playing) { if (dt > SLOW[0]) { if (++slowRun >= SLOW[1] && pace < PACES.length - 1) { pace++; slowRun = 0; } } else slowRun = 0; }
      wasDrawn = false;
      if (amount !== toward) { amount = toward > amount ? Math.min(toward, amount + dt / 180) : Math.max(toward, amount - dt / 220); show(); }
      if (playing) { phase = (phase + dt * playback / (course.cycle(speed.rate) * speed.slow)) % 1; show(); }
      if (!owed || (playing && now - drawn < PACES[pace] - 4)) return false;
      owed = false;
      drawn = now;
      wasDrawn = true;
      return true;
    },
  };
  show();
  return api;
}

// `meshes`: the opened organ's, each with `userData.part`; `course`: the organ's (heartbeat.js).
export function createMotion(meshes, course) {
  const own = meshes.map((m) => m.userData.part.by || '');
  const sets = meshes.map(() => new Array(COUNT).fill(0));
  meshes.forEach((m, i) => { m.morphTargetInfluences = sets[i]; });
  let still = null, stamp = 0, stillAt = -1; // the meshes where they are now, for a ray
  const weights = new Array(FIELDS.length).fill(0); // how much of each shape on the lattice there is now
  const clock = createClock(course, ({ phase, speed, amount }) => {
    const s = course.shares(phase, speed.rate);
    FIELDS.forEach((f, k) => { weights[k] = s[f] * amount; });
    sets.forEach((w, i) => { FIELDS.forEach((f, k) => { w[k] = s[f] * amount; }); w[3] = own[i] ? s[own[i]] * amount : 0; });
    stamp++;
  });
  return Object.assign(clock, {
    weights,
    // The meshes as they are at this moment, for a ray to meet (three.js can ask the moving ones, but
    // vertex by vertex for each ray): copies whose vertices are worked out when first asked for.
    now() {
      if (!still) {
        still = meshes.map((m) => {
          const g = new BufferGeometry();
          g.setAttribute('position', new BufferAttribute(m.geometry.attributes.position.array.slice(), 3));
          g.setIndex(m.geometry.index);
          const copy = new Mesh(g, m.material);
          copy.userData = { ...m.userData, of: m };
          copy.matrixAutoUpdate = false;
          return copy;
        });
      }
      still.forEach((c, i) => { c.material = meshes[i].material; c.matrixWorld.copy(meshes[i].matrixWorld); });
      if (stillAt !== stamp) {
        stillAt = stamp;
        still.forEach((c, i) => {
          const P = meshes[i].geometry.attributes.position.array, A = c.geometry.attributes.position.array;
          A.set(P);
          meshes[i].geometry.morphAttributes.position.forEach((d, k) => { const w = sets[i][k], D = d.array; if (w) for (let v = 0; v < A.length; v++) A[v] += w * D[v]; });
          c.geometry.computeBoundingSphere();
        });
      }
      return still;
    },
    setOf: (mesh) => sets[meshes.indexOf(mesh)],
  });
}
