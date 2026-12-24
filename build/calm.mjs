// The last touch of the untangling: no point sticks out alone. Where two thin sheets run through each other
// (the diaphragm and the muscles of the belly's wall, the top of the psoas), the pushes pull single points
// of a surface out of it as spikes. Here each point's way from where it was drawn may differ from its
// neighbours' by STRAY at most, less where the mesh is fine; what is over goes back into the surface. The
// parts may then sink into each other a little there again, which is not seen; a spike is.
const STRAY = 1.5; // mm
const PARTS = /^((ascending|transverse|descending|sigmoid) colon|rectum|jejunum.*|thoracic aorta|abdominal aorta|inferior vena cava)$/; // (these go ring by ring, or as a bundle)
export function calm(all, log = () => {}, stray = STRAY) {
  let spikes = 0, parts = 0;
  for (const m of all) {
    if (m.layer === 'organs' && PARTS.test(m.base)) continue;
    const R = m.rest, P = m.pos, n = P.length / 3, at = new Map(), id = new Int32Array(n), first = [];
    for (let v = 0; v < n; v++) { const k = R[v * 3] + ',' + R[v * 3 + 1] + ',' + R[v * 3 + 2]; if (!at.has(k)) { at.set(k, first.length); first.push(v); } id[v] = at.get(k); }
    const near = first.map(() => new Set());
    for (let t = 0; t < m.idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = id[m.idx[t + k]], b = id[m.idx[t + ((k + 1) % 3)]]; if (a !== b) { near[a].add(b); near[b].add(a); } }
    const D = new Float64Array(first.length * 3), most = new Float64Array(first.length);
    first.forEach((v, p) => { let edge = 0; for (const q of near[p]) edge += Math.hypot(R[v * 3] - R[first[q] * 3], R[v * 3 + 1] - R[first[q] * 3 + 1], R[v * 3 + 2] - R[first[q] * 3 + 2]) / near[p].size;
      most[p] = Math.min(stray, 0.3 + 0.3 * edge); for (let k = 0; k < 3; k++) D[p * 3 + k] = P[v * 3 + k] - R[v * 3 + k]; });
    let had = 0;
    for (let it = 0; it < 300; it++) {
      let over = 0;
      for (let p = 0; p < first.length; p++) {
        if (!near[p].size) continue;
        let x = 0, y = 0, z = 0; for (const q of near[p]) { x += D[q * 3]; y += D[q * 3 + 1]; z += D[q * 3 + 2]; }
        const c = near[p].size; x = D[p * 3] - x / c; y = D[p * 3 + 1] - y / c; z = D[p * 3 + 2] - z / c;
        const r = Math.hypot(x, y, z); if (r <= most[p] * 1.02) continue;
        const f = 1 - most[p] / r; D[p * 3] -= x * f; D[p * 3 + 1] -= y * f; D[p * 3 + 2] -= z * f; over++;
      }
      if (!it) had = over;
      if (!over) break;
    }
    if (!had) continue;
    spikes += had; parts++;
    for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) P[v * 3 + k] = R[v * 3 + k] + D[id[v] * 3 + k];
    const b = (m.box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); m.tree = m.lump = null;
    for (let i = 0; i < P.length; i++) { const k = i % 3; b[k] = Math.min(b[k], P[i]); b[k + 3] = Math.max(b[k + 3], P[i]); }
  }
  log(`  ${spikes} points that stuck out went back, in ${parts} parts`);
}
