// What moves in the models close up when the lungs breathe (closeup.js draws them, breath.js says how much at every
// moment, motion.js keeps the clock):
//   the tissue  the bunches of alveoli widen and shrink back, each from where it hangs on its tube, and the tubes
//               widen by the same share. Every corner of the models knows where it goes with a breath (`aGo`), worked
//               out here from where it lies, so that what touches stays touching: the net on its alveoli, the wall on
//               its lining. The graphics card then moves them all by two numbers.
//   the air     small arrowheads that drift in with the breath, along ways in the file (build/build-alveoli.mjs), and
//               back out: as the blood's in the heart (flow.js), and drawn, not measured, as they are.
//   the blood   red cells that run through the net, from the arteriole's end to the venule's, by routes in the file,
//               and turn from blue to red as they take up oxygen, in the first part of the way through the capillaries.
// All of it is worked out from the place in the breath alone, so that the strip can be drawn back and forth, and a
// breath ends as the next begins.
import { InstancedMesh, InstancedBufferAttribute, BufferGeometry, BufferAttribute, MeshStandardMaterial, MeshBasicMaterial, MeshDepthMaterial, GreaterDepth, Color, DynamicDrawUsage, Matrix4 } from 'three';
import { headShape } from './flow.js';

const MM = 0.001;
const LATE = 0.9 * MM; // what goes as far as this is as late as anything gets
const DELAY = 0.045; // of a breath: how much later the far end of a bunch moves than its neck: the air gets there later
const DRIFT = 5 * MM; // how far an arrowhead drifts in the widest tube with a breath at rest
const PER = 22; // red cells to a route in a breath
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const smooth = (t) => { const x = clamp01(t); return x * x * (3 - 2 * x); };
const noise = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

// For a material's vertex shader: every corner to where the breath has it. (`transformed`, after three.js has set it.)
export const BREATHE = { head: 'attribute vec3 aGo;\nuniform vec2 uBreath;\n', body: `\n transformed += aGo * mix( uBreath.x, uBreath.y, min( 1.0, length( aGo ) / ${LATE.toFixed(6)} ) );` };

// A red cell, one unit in half-width, flat along z: a disc with a dent in either side.
function cellShape(n = 9) {
  const rings = [[0, 0.13], [0.5, 0.2], [0.86, 0.27], [1, 0]], pos = [], idx = [], row = (side, k) => 1 + k * n + side * (1 + 2 * n);
  for (const side of [0, 1]) { // (either side its middle and two rings; the rim is one ring for both)
    const z = side ? -1 : 1;
    pos.push(0, 0, rings[0][1] * z);
    for (const [r, h] of rings.slice(1, 3)) for (let k = 0; k < n; k++) { const a = (k / n) * 2 * Math.PI; pos.push(Math.cos(a) * r, Math.sin(a) * r, h * z); }
  }
  const rim = pos.length / 3;
  for (let k = 0; k < n; k++) { const a = (k / n) * 2 * Math.PI; pos.push(Math.cos(a), Math.sin(a), 0); }
  for (const side of [0, 1]) for (let k = 0; k < n; k++) {
    const q = (k + 1) % n, c = side * (1 + 2 * n), a = row(side, 0), b = row(side, 1), put = (x, y, z) => (side ? idx.push(x, z, y) : idx.push(x, y, z));
    put(c, a + k, a + q); put(a + k, b + k, b + q); put(a + k, b + q, a + q); put(b + k, rim + k, rim + q); put(b + k, rim + q, b + q);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(Float32Array.from(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// `data`: the alveoli's `breath` (load.js); `bunches`: where they are and hang; `meshes`: the models'; `parent`: the
// models' own frame; `course`: breath.js; `look`: { fresh, used, poor, rich }, the colours; `uBreath`, `uGlass`: the
// materials' numbers, set here: how much wider the tissue is (now, and a little earlier), and how far the vessels are
// glass, so that the cells in them are seen.
export function createBreathing({ data, bunches, meshes, parent, course, look, uBreath, uGlass }) {
  // ---------------------------------------------------------------- where a place goes
  // By how much more it is, in full: a place on a tube away from the tube's middle, one in a bunch away from the
  // bunch's neck, and between the two something between. (Metres, for tissue that got twice as wide.)
  const lines = data.lines, room = data.space + 0.24 * MM;
  const toRoom = (x, y, z, [ax, ay, az, bx, by, bz]) => { const ux = bx - ax, uy = by - ay, uz = bz - az, t = clamp01(((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / (ux * ux + uy * uy + uz * uz)); return Math.hypot(x - ax - t * ux, y - ay - t * uy, z - az - t * uz); };
  const near = new Float64Array(4); // the nearest place on a tube's middle line, and the tube's half-width there
  function go(x, y, z, out, o = 0) {
    let best = Infinity;
    for (const L of lines) for (let i = 0; i + 7 < L.length; i += 4) {
      const ux = L[i + 4] - L[i], uy = L[i + 5] - L[i + 1], uz = L[i + 6] - L[i + 2], t = clamp01(((x - L[i]) * ux + (y - L[i + 1]) * uy + (z - L[i + 2]) * uz) / (ux * ux + uy * uy + uz * uz));
      const cx = L[i] + t * ux, cy = L[i + 1] + t * uy, cz = L[i + 2] + t * uz, r = L[i + 3] + t * (L[i + 7] - L[i + 3]), off = Math.hypot(x - cx, y - cy, z - cz) - r;
      if (off < best) { best = off; near[0] = cx; near[1] = cy; near[2] = cz; near[3] = r; }
    }
    let all = 0, gx = 0, gy = 0, gz = 0;
    for (const b of bunches) {
      const [nx, ny, nz] = b.neck, dx = x - nx, dy = y - ny, dz = z - nz, along = dx * b.way[0] + dy * b.way[1] + dz * b.way[2];
      let w = smooth((along + 0.2 * MM) / (0.35 * MM));
      if (w <= 0) continue;
      let off = Infinity; for (const r of b.rooms) off = Math.min(off, toRoom(x, y, z, r));
      w *= 1 - smooth((off - room) / (0.45 * MM));
      all += w; gx += w * dx; gy += w * dy; gz += w * dz;
    }
    const share = all > 1 ? 1 / all : 1, tube = (1 - Math.min(1, all)) * (1 - smooth((best - 0.05 * MM) / (0.3 * MM)));
    out[o] = gx * share + (x - near[0]) * tube; out[o + 1] = gy * share + (y - near[1]) * tube; out[o + 2] = gz * share + (z - near[2]) * tube;
  }
  const late = (x, y, z) => { const t = Math.min(1, Math.hypot(x, y, z) / LATE); return uBreath.value.x * (1 - t) + uBreath.value.y * t; };

  // ---------------------------------------------------------------- the air
  // Each way once: places close together, where each goes, how wide the room is there, and how far along it is as the
  // air goes: it is slower where the way is wide in all, which is where it is narrow and one of many.
  const shape = headShape();
  const solid = new MeshStandardMaterial({ color: look.fresh, roughness: 0.4, metalness: 0, emissive: look.fresh, emissiveIntensity: 0.35 });
  const faint = new MeshBasicMaterial({ color: look.fresh, transparent: true, opacity: 0.75, depthFunc: GreaterDepth, depthWrite: false, toneMapped: false }); // (seen through the wall in front)
  const heads = new InstancedMesh(shape, solid, 900), ghosts = new InstancedMesh(shape, faint, 900);
  heads.instanceMatrix.setUsage(DynamicDrawUsage);
  ghosts.instanceMatrix = heads.instanceMatrix;
  ghosts.renderOrder = 4;
  let ways = [], lead = []; // (`lead`: the stretch of branch before the model starts, as [x, y, z, half-width] a place)
  function lay() {
    const [x0, y0, z0] = lines[0];
    ways = data.air.map((a, n) => {
      const P = a.p.slice();
      // (a way in the stem begins further back, in the branch that leads to it, at the same side of the middle)
      if (a.kind === 'stem') { const o = [P[0] - x0, P[1] - y0, P[2] - z0], add = []; for (const [x, y, z, r] of lead) add.push(x + o[0], y + o[1], z + o[2], r); P.unshift(...add); }
      const count = P.length / 4, G = new Float32Array(count * 3), S = new Float32Array(count), early = a.kind === 'stem' ? lead.length : 0;
      for (let i = 0; i < count; i++) {
        if (i >= early) go(P[i * 4], P[i * 4 + 1], P[i * 4 + 2], G, i * 3);
        if (i) S[i] = S[i - 1] + Math.hypot(P[i * 4] - P[i * 4 - 4], P[i * 4 + 1] - P[i * 4 - 3], P[i * 4 + 2] - P[i * 4 - 2]) / Math.max(0.16, Math.min(1, P[i * 4 + 3] / (0.45 * MM)));
      }
      return { P, G, S, count, gap: (a.kind === 'stem' ? 1.25 : a.kind === 'open' ? 1.5 : 1.7) * MM, off: noise(n, 3) };
    });
  }

  // ---------------------------------------------------------------- the blood
  // Each route once, as places at even times: where, where it goes, the vessel's half-width, how much oxygen.
  const B = data.blood, SAMPLES = 72, routes = [], NET = 0.15; // (0.15 of a breath in the capillaries: 0.75 s of 5, West)
  const cell = cellShape(), flesh = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0 });
  const cells = new InstancedMesh(cell, flesh, 4200);
  cells.instanceMatrix.setUsage(DynamicDrawUsage);
  cells.instanceColor = new InstancedBufferAttribute(new Float32Array(4200 * 3), 3).setUsage(DynamicDrawUsage);
  const poor = new Color(look.poor), rich = new Color(look.rich);
  const place = (i) => [0, 1, 2].map((e) => B.box[e] + (B.places[i * 4 + e] / 65535) * (B.box[e + 3] - B.box[e])).concat(B.places[i * 4 + 3] * 1e-5 * MM);
  let between = null;
  function follow(net) {
    if (!between) { between = new Map(); const s = B.stretches; for (let i = 0; i < s.length; i += 4) { const list = Array.from({ length: s[i + 3] }, (_, k) => s[i + 2] + k); between.set(s[i] * 65536 + s[i + 1], list); between.set(s[i + 1] * 65536 + s[i], [...list].reverse()); } }
    const root = (up, i) => { const list = [i]; while (up[i] !== undefined) { i = up[i]; list.push(i); } return list; };
    const a = root(B.up[0], net[0]).reverse(), v = root(B.up[1], net[net.length - 1]), line = [], add = (i, part) => line.push([...place(i), part]);
    const walk = (list, part) => list.forEach((k, i) => { if (i) for (const m of between.get(list[i - 1] * 65536 + k) || []) add(m, part); if (i || part !== 1) add(k, part); });
    for (let i = 0; i < B.ends[0][1] - 1; i++) add(B.ends[0][0] + i, 0);
    walk(a, 0); walk(net, 1); walk(v.slice(1).length ? v : [], 2);
    for (let i = 1; i < B.ends[1][1]; i++) add(B.ends[1][0] + i, 2);
    return line;
  }
  function lead2(net, n, speed) {
    const L = follow(net), t = [0];
    for (let i = 1; i < L.length; i++) t.push(t[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1], L[i][2] - L[i - 1][2]) / (speed * ((L[i][3] + L[i - 1][3]) / 2 / B.capillary) ** 0.6));
    const first = L.findIndex((p) => p[4] === 1), last = L.findIndex((p) => p[4] === 2), from = t[Math.max(0, first - 1)], to = t[last < 0 ? t.length - 1 : last - 1], all = t[t.length - 1];
    const P = new Float32Array(SAMPLES * 3), G = new Float32Array(SAMPLES * 3), R = new Float32Array(SAMPLES), O = new Float32Array(SAMPLES);
    for (let m = 0, k = 0; m < SAMPLES; m++) {
      const at = (m / (SAMPLES - 1)) * all; while (k + 2 < L.length && t[k + 1] < at) k++;
      const f = clamp01((at - t[k]) / Math.max(1e-9, t[k + 1] - t[k])), o = m * 3;
      for (let e = 0; e < 3; e++) P[o + e] = L[k][e] + (L[k + 1][e] - L[k][e]) * f;
      R[m] = L[k][3] + (L[k + 1][3] - L[k][3]) * f;
      O[m] = smooth((at - from) / Math.max(1e-6, to - from) / 0.6);
      go(P[o], P[o + 1], P[o + 2], G, o);
    }
    routes.push({ P, G, R, O, all, from: from - 0.03, to: to + 0.03, off: noise(n, 5) / PER });
  }

  for (const m of [heads, ghosts, cells]) { m.count = 0; m.frustumCulled = false; m.userData.flow = true; parent.add(m); }
  cells.receiveShadow = true;

  // Worked out a little at a time, so that a finger on the screen is never kept waiting for it. (Once.)
  let readying = null, ready = false, gone = false;
  function prepare() {
    if (!readying) readying = (async () => {
      let since = performance.now();
      const rest = async () => { if (performance.now() - since > 7) { await new Promise((ok) => { setTimeout(ok, 0); }); since = performance.now(); } };
      for (const { geometry: g } of meshes) {
        if (g.attributes.aGo) continue; // (the models are kept from one opening to the next)
        const p = g.attributes.position.array, out = new Float32Array(p.length);
        for (let i = 0; i < p.length; i += 3) { if (i % 900 === 0) await rest(); if (gone) return; go(p[i], p[i + 1], p[i + 2], out, i); }
        g.setAttribute('aGo', new BufferAttribute(out, 3));
      }
      const longs = B.routes.map((net) => { let l = 0; for (let i = 1; i < net.length; i++) { const a = place(net[i - 1]), b = place(net[i]); l += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); } return l; }).sort((a, b) => a - b), speed = longs[longs.length >> 1] / NET;
      for (let n = 0; n < B.routes.length; n++) { await rest(); if (gone) return; lead2(B.routes[n], n, speed); }
      lay();
      ready = true;
    })();
    return readying;
  }

  const M = new Matrix4();
  // One small thing at `p` (moved by the breath), its x along (ax, ay, az), its z along (cx, cy, cz), `s` in size.
  const put = (mesh, i, x, y, z, ax, ay, az, cx, cy, cz, s) => {
    const bx = cy * az - cz * ay, by = cz * ax - cx * az, bz = cx * ay - cy * ax, e = M.elements;
    e[0] = ax * s; e[1] = ay * s; e[2] = az * s; e[4] = bx * s; e[5] = by * s; e[6] = bz * s; e[8] = cx * s; e[9] = cy * s; e[10] = cz * s; e[12] = x; e[13] = y; e[14] = z;
    mesh.setMatrixAt(i, M);
  };
  const a3 = new Float64Array(3), b3 = new Float64Array(3);
  const spot = (P, G, stride, i, t, out) => { const a = i * stride, b = a + stride, g = i * 3; const gx = G[g] + (G[g + 3] - G[g]) * t, gy = G[g + 1] + (G[g + 4] - G[g + 1]) * t, gz = G[g + 2] + (G[g + 5] - G[g + 2]) * t, k = late(gx, gy, gz); out[0] = P[a] + (P[b] - P[a]) * t + gx * k; out[1] = P[a + 1] + (P[b + 1] - P[a + 1]) * t + gy * k; out[2] = P[a + 2] + (P[b + 2] - P[a + 2]) * t + gz * k; };

  function drawAir(phase, rate, level) {
    const flows = course.flows(phase, rate), strong = level * smooth(Math.abs(flows) / 0.3), shift = DRIFT * course.drift(rate) * course.filled(phase, rate);
    let n = 0;
    if (strong > 0.01) for (const w of ways) {
      const all = w.S[w.count - 1];
      let i = 0;
      for (let u = (((w.off * w.gap + shift) % w.gap) + w.gap) % w.gap; u < all && n < 900; u += w.gap) {
        while (i + 2 < w.count && w.S[i + 1] < u) i++;
        const t = clamp01((u - w.S[i]) / Math.max(1e-9, w.S[i + 1] - w.S[i]));
        spot(w.P, w.G, 4, i, Math.max(0, t - 0.04), a3); spot(w.P, w.G, 4, i, Math.min(1, t + 0.04), b3);
        let ax = b3[0] - a3[0], ay = b3[1] - a3[1], az = b3[2] - a3[2]; const l = Math.hypot(ax, ay, az) || 1, turn = flows < 0 ? -1 : 1;
        ax *= turn / l; ay *= turn / l; az *= turn / l;
        // (small where a way begins and ends, so that none appears from nowhere)
        const wide = w.P[i * 4 + 3] + (w.P[i * 4 + 7] - w.P[i * 4 + 3]) * t, s = strong * Math.max(0.04 * MM, 0.42 * wide) * smooth(Math.min(u, all - u) / (0.7 * MM));
        if (s < 0.002 * MM) continue;
        // (the head points along its y: that is laid along the way)
        const cx = Math.abs(ax) < 0.8 ? 0 : -az, cy = Math.abs(ax) < 0.8 ? az : 0, cz = Math.abs(ax) < 0.8 ? -ay : ax, c = Math.hypot(cx, cy, cz) || 1;
        const px = cx / c, py = cy / c, pz = cz / c, qx = ay * pz - az * py, qy = az * px - ax * pz, qz = ax * py - ay * px;
        put(heads, n++, (a3[0] + b3[0]) / 2, (a3[1] + b3[1]) / 2, (a3[2] + b3[2]) / 2, qx, qy, qz, px, py, pz, s);
      }
    }
    heads.count = ghosts.count = n;
    heads.instanceMatrix.needsUpdate = true;
    const tone = flows < 0 ? look.used : look.fresh;
    solid.color.set(tone); solid.emissive.set(tone); faint.color.set(tone);
  }
  function drawBlood(phase, level) {
    let n = 0;
    const tint = cells.instanceColor.array, size = B.capillary * 1.12; // (they fill a capillary, as in life, and bulge from it a little)
    if (level > 0.01) for (let r = 0; r < routes.length; r++) {
      const w = routes[r];
      for (let j = Math.ceil((-phase - w.off) * PER); n < 4200; j++) {
        const at = phase + w.off + j / PER;
        if (at >= w.all) break;
        if (at < 0) continue;
        // (Of the cells of a route one in seven comes the whole way; the others only show in the net and near it: in the
        // wide vessels, where all the routes run together, there are enough. Which is which is by its number in the breath.)
        const me = ((j % PER) + PER) % PER, whole = (me + r) % 7 === 0, from = whole ? 0 : w.from, to = whole ? w.all : w.to;
        if (at <= from || at >= to) continue;
        const f = (at / w.all) * (SAMPLES - 1), i = Math.min(SAMPLES - 2, Math.floor(f)), t = f - i;
        spot(w.P, w.G, 3, i, t, a3); spot(w.P, w.G, 3, i, Math.min(1, t + 0.25), b3);
        let ax = w.P[i * 3 + 3] - w.P[i * 3], ay = w.P[i * 3 + 4] - w.P[i * 3 + 1], az = w.P[i * 3 + 5] - w.P[i * 3 + 2]; const l = Math.hypot(ax, ay, az);
        if (l < 1e-9) continue;
        ax /= l; ay /= l; az /= l;
        // (it lies with its edge along the way, turned about that as it likes, and off to that side where there is room)
        const s1 = noise(r * 17 + me, 1) - 0.5, s2 = noise(r * 17 + me, 2) - 0.5, s3 = noise(r * 17 + me, 4) - 0.5;
        let cx = s2 * az - s3 * ay, cy = s3 * ax - s1 * az, cz = s1 * ay - s2 * ax; const c = Math.hypot(cx, cy, cz) || 1; cx /= c; cy /= c; cz /= c;
        const rad = w.R[i] + (w.R[i + 1] - w.R[i]) * t, off = Math.max(0, rad - size) * 0.9 * Math.sqrt(noise(r * 17 + me, 6)), end = Math.min(at - from, to - at);
        put(cells, n, a3[0] + cx * off, a3[1] + cy * off, a3[2] + cz * off, ax, ay, az, cx, cy, cz, size * level * smooth(end / 0.03));
        const o = w.O[i] + (w.O[i + 1] - w.O[i]) * t;
        tint[n * 3] = poor.r + (rich.r - poor.r) * o; tint[n * 3 + 1] = poor.g + (rich.g - poor.g) * o; tint[n * 3 + 2] = poor.b + (rich.b - poor.b) * o;
        n++;
      }
    }
    cells.count = n;
    cells.instanceMatrix.needsUpdate = true; cells.instanceColor.needsUpdate = true;
  }

  const shadow = new MeshDepthMaterial(); // (the shadows go with it)
  shadow.onBeforeCompile = (shader) => { shader.uniforms.uBreath = uBreath; shader.vertexShader = BREATHE.head + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + BREATHE.body); };
  shadow.customProgramCacheKey = () => 'breathing';
  for (const m of meshes) m.customDepthMaterial = shadow;

  return {
    shadow, prepare, go,
    get ready() { return ready; },
    get widest() { return Math.max(uBreath.value.x, uBreath.value.y); },
    late,
    get heads() { return heads.count; },
    get cells() { return cells.count; },
    routes, get ways() { return ways; },
    // The stretch of the branch before the model starts: [x, y, z, half-width] a place, in the model's own frame.
    setLead(list) { lead = list; if (ready) lay(); },
    // `clock`: motion.js's; `level`: how far the air and the blood are switched on, 0 to 1. Both by how much of the
    // motion there is: before it is first played there is nothing to see of any of it.
    update(clock, level) {
      const { phase, amount } = clock, rate = clock.speed.rate, there = ready ? amount : 0, lit = there * level;
      uBreath.value.set(course.wider(phase, rate) * there, course.wider(phase - DELAY, rate) * there);
      uGlass.value = lit;
      if (lit > 0 || heads.count || cells.count) { drawAir(phase, rate, lit); drawBlood(phase, lit); }
      heads.visible = ghosts.visible = heads.count > 0; cells.visible = cells.count > 0;
    },
    dispose() { gone = true; for (const m of [heads, ghosts, cells]) { parent.remove(m); m.dispose(); } for (const x of [shape, solid, faint, cell, flesh, shadow]) x.dispose(); },
  };
}
