// The opened organs (public/inside-<organ>.json) moved as the organs themselves were by
// `npm run untangle`, which calls this last: closed, an opened organ has to stand where the body's
// own does, and meet the same neighbours.
//
// Every point inside goes as the organ's surface near it went: the mean of the moves of the layer's
// vertices round it, each weighing more the nearer it is (Shepard's way, over a reach that grows with
// the distance, so that the move changes smoothly from place to place). Pieces that met at a cut had
// the same points there, so they get the same moves and still meet. The normals a file brings are
// turned with the surface.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

// which of the Organs layer's parts lead each (the brain, the eyes and the heart do not move)
export const LED = {
  lungs: /lobe of lung|^(trachea|bronchi)$|^pulmonary/,
  kidneys: /^(kidney|ureter)$/,
  liver: /^(liver|gallbladder|bile duct)$|inferior vena cava/,
  pancreas: /^(pancreas|duodenum|bile duct)$/,
};
const SIDE = { kidneys: 'left' };

// How a point at x, y, z moves, from the vertices of `list` (meshes with `rest`, where they were, and `pos`).
export function field(list) {
  const n = list.reduce((s, m) => s + m.pos.length / 3, 0), P = new Float64Array(n * 3), D = new Float64Array(n * 3);
  let o = 0;
  for (const m of list) for (let i = 0; i < m.pos.length; i++, o++) { P[o] = m.rest[i]; D[o] = m.pos[i] - m.rest[i]; }
  const d = new Float64Array(n);
  return (x, y, z) => {
    let least = Infinity;
    for (let i = 0, j = 0; i < n; i++, j += 3) { const a = P[j] - x, b = P[j + 1] - y, c = P[j + 2] - z; d[i] = Math.sqrt(a * a + b * b + c * c); if (d[i] < least) least = d[i]; }
    const R = least * 2 + 10;
    let w = 0, u = 0, v = 0, t = 0;
    for (let i = 0, j = 0; i < n; i++, j += 3) {
      if (d[i] >= R) continue;
      const k = ((R - d[i]) / (R * (d[i] + 0.3))) ** 2;
      w += k; u += D[j] * k; v += D[j + 1] * k; t += D[j + 2] * k;
    }
    return [u / w, v / w, t / w];
  };
}

const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
// Rewrites one organ's file (records as read) in place; gives how far its points went.
export async function follow(rec, move) {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const b = rec[0].bbox, moved = [], box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], seen = new Map();
  const at = (x, y, z) => { const k = x + ',' + y + ',' + z; if (!seen.has(k)) seen.set(k, move(x, y, z)); return seen.get(k); };
  let far = 0;
  for (const p of rec.slice(1)) {
    const q = new Uint16Array(p.vn * 4), pos = new Float64Array(p.vn * 3);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(q.buffer), p.vn, 8, Buffer.from(p.v, 'base64'));
    const o = p.n ? new Int16Array(p.vn * 2) : null;
    if (o) MeshoptDecoder.decodeVertexBuffer(new Uint8Array(o.buffer), p.vn, 4, Buffer.from(p.n, 'base64'));
    for (let v = 0; v < p.vn; v++) {
      const [x, y, z] = [0, 1, 2].map((k) => b[k] + (q[v * 4 + k] * (b[k + 3] - b[k])) / 65535), D = at(x, y, z);
      far = Math.max(far, Math.hypot(...D));
      [x, y, z].forEach((c, k) => { const to = c + D[k]; pos[v * 3 + k] = to; box[k] = Math.min(box[k], to); box[k + 3] = Math.max(box[k + 3], to); });
      if (!o) continue;
      let nx = o[v * 2] / 1023, ny = o[v * 2 + 1] / 1023;
      const nz = 1 - Math.abs(nx) - Math.abs(ny);
      if (nz < 0) [nx, ny] = [(1 - Math.abs(ny)) * (nx < 0 ? -1 : 1), (1 - Math.abs(nx)) * (ny < 0 ? -1 : 1)];
      // for a small bend, a normal n becomes n - (how the move changes along each axis, against n)
      const J = [at(x + 1, y, z), at(x, y + 1, z), at(x, y, z + 1)].map((E) => (E[0] - D[0]) * nx + (E[1] - D[1]) * ny + (E[2] - D[2]) * nz);
      let [X, Y, Z] = [nx - J[0], ny - J[1], nz - J[2]];
      const l = Math.abs(X) + Math.abs(Y) + Math.abs(Z) || 1;
      X /= l; Y /= l; Z /= l;
      if (Z < 0) [X, Y] = [(1 - Math.abs(Y)) * (X < 0 ? -1 : 1), (1 - Math.abs(X)) * (Y < 0 ? -1 : 1)];
      o[v * 2] = Math.round(X * 1023); o[v * 2 + 1] = Math.round(Y * 1023);
    }
    if (p.at) { const D = at(...p.at); p.at = p.at.map((c, k) => +(c + D[k]).toFixed(2)); }
    moved.push([p, pos, o]);
  }
  const lo = box.map((c, k) => (k < 3 ? Math.floor(c * 100) : Math.ceil(c * 100)) / 100);
  for (const [p, pos, o] of moved) {
    const q = new Uint16Array(p.vn * 4);
    for (let v = 0; v < p.vn; v++) for (let k = 0; k < 3; k++) q[v * 4 + k] = Math.round(((pos[v * 3 + k] - lo[k]) / (lo[k + 3] - lo[k])) * 65535);
    p.v = b64(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(q.buffer), p.vn, 8));
    if (o) p.n = b64(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(o.buffer), p.vn, 4));
  }
  rec[0].bbox = lo;
  return far;
}

export const put = (rec, p, pos) => {
  const b = rec[0].bbox, q = new Uint16Array(p.vn * 4);
  for (let v = 0; v < p.vn; v++) for (let k = 0; k < 3; k++) q[v * 4 + k] = Math.max(0, Math.min(65535, Math.round(((pos[v * 3 + k] - b[k]) / (b[k + 3] - b[k])) * 65535)));
  p.v = b64(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(q.buffer), p.vn, 8));
};
// What lies inside the opened organ stays inside it (keep-in.mjs).
async function tuck(organ, rec, from, log) {
  const { readLayer, decodeLayer } = await import('./overlaps.mjs'), { keepIn } = await import('./keep-in.mjs');
  const was = await readLayer(`inside-${organ}`, from), now = decodeLayer(rec, `inside-${organ}`);
  now.forEach((m, i) => { m.rest = was[i].pos; });
  const old = now.map((m) => m.pos);
  keepIn(now, log);
  now.forEach((m, i) => { if (m.pos !== old[i]) put(rec, rec[m.i + 1], m.pos); });
}

// Every opened organ after the layer's `meshes` (with `rest` and `pos`), from the files in `from` to those in `to`.
export async function followAll(meshes, from, to, log = () => {}) {
  for (const [organ, re] of Object.entries(LED)) {
    const lead = meshes.filter((m) => re.test(m.base) && (!SIDE[organ] || m.side === SIDE[organ]));
    const rec = JSON.parse(readFileSync(`${from}/inside-${organ}.json`, 'utf8'));
    if (rec[0].untangled) throw new Error(`inside-${organ}.json has been moved already: npm run inside first`);
    const far = await follow(rec, field(lead));
    rec[0].untangled = true;
    if (organ === 'lungs') await tuck(organ, rec, from, log);
    writeFileSync(`${to}/inside-${organ}.json`, '[' + rec.map((r) => JSON.stringify(r)).join(',\n') + ']\n');
    log(`  inside-${organ}.json follows ${lead.length} meshes, up to ${far.toFixed(1)} mm`);
  }
}
