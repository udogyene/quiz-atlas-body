// What flows through an opened organ, drawn as small arrowheads that drift the way it goes: the blood
// through the heart. This module knows nothing of any one organ. An organ with a flow brings
//   lanes    in its file (`flow` in the first record; build/build-flow.mjs): lines through the organ,
//            each the way a share of the flow takes, as points, and cut into stretches. A stretch
//            holds a set amount (a vessel), or what a chamber holds at that moment, by its name.
//   amounts  in its course (heartbeat.js): how much comes in with each cycle (`stroke`) and how much
//            each chamber holds at every moment of it (`volumes`).
// The heads are spaced by amount, not by length: between two of them there is always as much. So
// where a chamber empties they crowd through its way out, where a valve is shut nothing passes, and
// how fast they go in a vessel is what its width makes of the flow. Nothing else is worked out: the
// lanes are drawn lines, and the flow has no eddies. The lanes go with the organ as it moves
// (`shifts`: motion.js).
import { InstancedMesh, BufferGeometry, BufferAttribute, MeshStandardMaterial, MeshBasicMaterial, Matrix4, Vector3, Quaternion, GreaterDepth, Color, DynamicDrawUsage } from 'three';

// A smooth line through the points W ([[x, y, z], ...]), a sample every `step`: the samples, and for
// each point of W the sample that lies on it.
export function lineThrough(W, step) {
  const pts = [], mark = [];
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (let i = 0; i < W.length - 1; i++) {
    mark.push(pts.length / 3);
    const p0 = W[Math.max(0, i - 1)], p1 = W[i], p2 = W[i + 1], p3 = W[Math.min(W.length - 1, i + 2)], n = Math.max(2, Math.round(d(p1, p2) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      for (let e = 0; e < 3; e++) pts.push(0.5 * (2 * p1[e] + (p2[e] - p0[e]) * t + (2 * p0[e] - 5 * p1[e] + 4 * p2[e] - p3[e]) * t2 + (3 * p1[e] - p0[e] - 3 * p2[e] + p3[e]) * t3));
    }
  }
  mark.push(pts.length / 3);
  pts.push(...W[W.length - 1]);
  return { pts: Float32Array.from(pts), mark };
}

// An arrowhead along +y, one unit long: a cone with its back hollowed, so that it reads as a head
// from the side and from behind.
export function headShape(wide = 0.36, notch = 0.26, n = 10) {
  const pos = [0, 0.5, 0, 0, -0.5 + notch, 0], idx = [];
  for (let k = 0; k < n; k++) { const a = (k / n) * 2 * Math.PI; pos.push(Math.cos(a) * wide, -0.5, Math.sin(a) * wide); }
  for (let k = 0; k < n; k++) { const a = 2 + k, b = 2 + ((k + 1) % n); idx.push(0, b, a, 1, a, b); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(Float32Array.from(pos), 3));
  g.setIndex(idx);
  const flat = g.toNonIndexed(); // (every face its own normal: small as they are, the heads read better faceted)
  flat.computeVertexNormals();
  g.dispose();
  return flat;
}

// `flow`: the organ's lanes, in the page's axes and metres (load.js); `shifts(x, y, z, out)`: how far
// a point goes in each of the organ's shapes (motion.js, `shiftsAt`); `course`: the organ's (heartbeat.js);
// `look`: { kinds: { <kind>: colour }, size: a head's length in metres, per: heads to a cycle's amount in a lane }.
export function createFlow({ flow, shifts, course, look, parent }) {
  const step = look.size * 0.2, fields = shifts(0, 0, 0).length / 3;
  // Each lane once: its samples, how far each goes in every shape, and its stretches.
  const lanes = flow.lanes.map((lane) => {
    const { pts, mark } = lineThrough(lane.pts, step), n = pts.length / 3, go = new Float32Array(n * 3 * fields), o = new Float32Array(fields * 3);
    for (let i = 0; i < n; i++) { shifts(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], o); go.set(o, i * 3 * fields); }
    let from = 0;
    const parts = lane.parts.map(([end, holds]) => {
      const i0 = mark[from], i1 = mark[end], sum = new Float32Array(i1 - i0 + 1);
      for (let i = i0; i < i1; i++) {
        const l = Math.hypot(pts[i * 3 + 3] - pts[i * 3], pts[i * 3 + 4] - pts[i * 3 + 1], pts[i * 3 + 5] - pts[i * 3 + 2]);
        // (a chamber is wide in its middle: more of what it holds is there, and it goes slowly)
        sum[i - i0 + 1] = sum[i - i0] + l * (typeof holds === 'string' ? 0.3 + Math.sin(Math.PI * ((i - i0 + 0.5) / (i1 - i0))) : 1);
      }
      from = end;
      return { i0, i1, sum, holds };
    });
    return { kind: lane.kind, share: lane.share, pts, go, n, parts, start: new Float64Array(parts.length + 1) };
  });
  const most = (kind) => 16 + lanes.filter((l) => l.kind === kind).reduce((s, l) => s + look.per * Math.ceil(l.parts.reduce((v, p) => v + (typeof p.holds === 'string' ? course.most[p.holds] * l.share : p.holds), 0) / (course.stroke * l.share) + 1), 0);

  const shape = headShape();
  const kinds = Object.entries(look.kinds).map(([kind, color]) => {
    const solid = new MeshStandardMaterial({ color, roughness: 0.45, metalness: 0, emissive: new Color(color).multiplyScalar(0.45) });
    // (the same heads once more, faintly, where something solid is in front of them)
    const faint = new MeshBasicMaterial({ color, transparent: true, opacity: 0.38, depthFunc: GreaterDepth, depthWrite: false });
    const mesh = new InstancedMesh(shape, solid, most(kind)), ghost = new InstancedMesh(shape, faint, mesh.instanceMatrix.count);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    ghost.instanceMatrix = mesh.instanceMatrix;
    ghost.renderOrder = 0.7; // (before the glass front's depth is laid down: inside.js)
    for (const m of [mesh, ghost]) { m.count = 0; m.frustumCulled = false; m.userData.flow = true; parent.add(m); }
    return { kind, mesh, ghost, room: mesh.instanceMatrix.count, used: 0 };
  });

  const M = new Matrix4(), at = new Vector3(), to = new Vector3(), q = new Quaternion(), up = new Vector3(0, 1, 0), size = new Vector3();
  const place = (lane, f, w, out) => { // the point at sample `f` (between two), as the organ is now
    const i = Math.min(lane.n - 2, Math.max(0, Math.floor(f))), t = f - i, P = lane.pts, G = lane.go, a = i * 3, b = a + 3, ga = a * fields, gb = b * fields;
    let x = P[a] + (P[b] - P[a]) * t, y = P[a + 1] + (P[b + 1] - P[a + 1]) * t, z = P[a + 2] + (P[b + 2] - P[a + 2]) * t;
    for (let k = 0; k < fields; k++) {
      const s = w[k]; if (!s) continue;
      x += s * (G[ga + k * 3] + (G[gb + k * 3] - G[ga + k * 3]) * t); y += s * (G[ga + k * 3 + 1] + (G[gb + k * 3 + 1] - G[ga + k * 3 + 1]) * t); z += s * (G[ga + k * 3 + 2] + (G[gb + k * 3 + 2] - G[ga + k * 3 + 2]) * t);
    }
    return out.set(x, y, z);
  };
  return {
    lanes,
    // How low the flow gets in what it runs through (not in the vessels), in the organ's own frame.
    lowest: Math.min(...lanes.flatMap((l) => l.parts.filter((p) => typeof p.holds === 'string').flatMap((p) => { const y = []; for (let i = p.i0; i <= p.i1; i++) y.push(l.pts[i * 3 + 1]); return y; }))),
    get count() { return kinds.reduce((s, k) => s + k.mesh.count, 0); },
    // Where the heads are (for a check): [{ kind, lane, part, x, y, z }], in the organ's own frame.
    heads: [],
    // `phase`: how far through the cycle; `rate`: the course's; `weights`: how much of each shape the
    // organ has now (motion.js); `level`: how far the flow is switched on, 0 to 1.
    update(phase, rate, weights, level) {
      for (const k of kinds) k.used = 0;
      this.heads.length = 0;
      if (level > 0) {
        const holds = course.volumes(phase, rate), L = look.size, grow = 1 / (L * 1.2);
        lanes.forEach((lane, li) => {
          const k = kinds.find((x) => x.kind === lane.kind), S = lane.start, amount = course.stroke * lane.share, gap = amount / look.per;
          lane.parts.forEach((p, j) => { S[j + 1] = S[j] + (typeof p.holds === 'string' ? holds[p.holds] * lane.share : p.holds); });
          const last = lane.parts.length - 1, length = lane.parts.reduce((s, p) => s + p.sum[p.sum.length - 1], 0);
          let j = 0, run = 0; // (the stretch, and the lane's length before it)
          for (let u = (amount * phase) % gap; u < S[last + 1] && k.used < k.room; u += gap) {
            while (j < last && u >= S[j + 1]) { run += lane.parts[j].sum[lane.parts[j].sum.length - 1]; j++; }
            const p = lane.parts[j], sum = p.sum, want = ((u - S[j]) / (S[j + 1] - S[j])) * sum[sum.length - 1];
            let lo = 0, hi = sum.length - 1;
            while (hi - lo > 1) { const m = (lo + hi) >> 1; if (sum[m] <= want) lo = m; else hi = m; }
            const f = p.i0 + lo + (want - sum[lo]) / Math.max(1e-12, sum[hi] - sum[lo]);
            place(lane, f - 0.5, weights, at); place(lane, f + 0.5, weights, to);
            to.sub(at);
            const len = to.length();
            if (len < 1e-9) continue;
            q.setFromUnitVectors(up, to.multiplyScalar(1 / len));
            place(lane, f, weights, at);
            // (a head comes in and goes out at a lane's ends small, so that none appears from nowhere)
            const along = run + want, s = L * level * Math.max(0, Math.min(1, along * grow, (length - along) * grow));
            M.compose(at, q, size.set(s, s, s));
            k.mesh.setMatrixAt(k.used++, M);
            this.heads.push({ kind: lane.kind, lane: li, part: j, x: at.x, y: at.y, z: at.z });
          }
        });
      }
      for (const k of kinds) { k.mesh.count = k.ghost.count = k.used; k.mesh.instanceMatrix.needsUpdate = true; }
    },
    dispose() { for (const k of kinds) { k.mesh.dispose(); k.ghost.dispose(); k.mesh.material.dispose(); k.ghost.material.dispose(); } shape.dispose(); },
  };
}
