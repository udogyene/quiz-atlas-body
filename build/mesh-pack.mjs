// Shared by build-skeleton.mjs, build-muscles.mjs, build-nerves.mjs and build-organs.mjs: reads BodyParts3D meshes, simplifies them and
// packs them into the JSON the page loads (src/body/load.js).
//
// Each mesh is welded, simplified with meshoptimizer to an absolute error (in mm), quantized to
// 16-bit positions inside the file's bounding box, then packed with the meshopt vertex and index
// codecs (decoded in the page by three's meshopt_decoder). Normals are rebuilt in the page.
//
// Output format: one array with a record per line. The first record is
//   { bbox: [minx,miny,minz,maxx,maxy,maxz] } (mm); the others are the parts:
//   { id, name, base, side, group, kind, vn, v, in, iw, i, ...extra }
//   v: the encoded vertex buffer (vn vertices) as base64; i: the encoded index buffer (`in`
//   indices of iw bytes each) as base64; n, in some files: the vertices' normals (see `pack`). The meshes travel as text inside JSON, not as a separate
//   binary file, because one of the places the page is hosted takes standard web file types only.
//
// Source: data/BodyParts3D_data/ (the mirror at github.com/Kevin-Mattheus-Moerman/BodyParts3D,
// folder assets/BodyParts3D_data): stl/FMA<id>.stl (binary STL, millimetres, z up, x > 0 is the
// body's left, y > 0 posterior), parts_list_e.txt (id -> English name) and composite_parts.txt.
// Licence: BodyParts3D, (c) The Database Center for Life Science, CC BY-SA 2.1 JP. The simplified
// meshes made here are derived work under the same licence.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SRC = path.join(root, 'data', 'BodyParts3D_data');
export const OUT = path.join(root, 'public');

await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;

// id -> English name, for every part that has a mesh.
export function partNames() {
  const names = new Map();
  for (const line of readFileSync(path.join(SRC, 'parts_list_e.txt'), 'utf8').split('\n').slice(1)) {
    const [id, name] = line.replace(/"/g, '').split('\t');
    if (id && name && existsSync(path.join(SRC, 'stl', id.trim() + '.stl'))) names.set(id.trim(), name.trim());
  }
  return names;
}

// composite name -> the ids of its primitive parts.
export function composites() {
  const out = new Map();
  for (const line of readFileSync(path.join(SRC, 'composite_parts.txt'), 'utf8').split('\n').slice(1)) {
    const f = line.split('\t');
    if (f.length < 4) continue;
    if (!out.has(f[1])) out.set(f[1], new Set());
    out.get(f[1]).add(f[2].trim());
  }
  return out;
}

// "left femur" -> side "left", base "femur"; "navicular bone of left foot" -> "navicular bone of foot"
export function split(n) {
  const m = n.match(/\b(left|right) /);
  if (!m) return { side: '', base: n };
  return { side: m[1], base: n.replace(m[0], '').replace(/\s+/g, ' ') };
}

// Reads a binary STL and welds its corners: { pos, idx, tris }.
function readStl(file) {
  const buf = readFileSync(file);
  const n = buf.readUInt32LE(80);
  if (84 + n * 50 !== buf.length) throw new Error(`${file}: not a binary STL`);
  const map = new Map();
  const pos = [];
  const idx = new Uint32Array(n * 3);
  for (let t = 0; t < n; t++) {
    const o = 84 + t * 50 + 12;
    for (let k = 0; k < 3; k++) {
      const x = buf.readFloatLE(o + k * 12), y = buf.readFloatLE(o + k * 12 + 4), z = buf.readFloatLE(o + k * 12 + 8);
      const key = x + ',' + y + ',' + z;
      let v = map.get(key);
      if (v === undefined) { v = pos.length / 3; map.set(key, v); pos.push(x, y, z); }
      idx[t * 3 + k] = v;
    }
  }
  // drop triangles that collapsed in welding
  let m = 0;
  for (let t = 0; t < n; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    if (a !== b && b !== c && a !== c) { idx[m++] = a; idx[m++] = b; idx[m++] = c; }
  }
  return { pos: new Float32Array(pos), idx: idx.slice(0, m), tris: n };
}

// Reads and simplifies one part to `error` mm: { pos (Float32Array, mm), idx, tris, out, vcount }.
export function loadPart(id, error) {
  const { pos, idx, tris } = readStl(path.join(SRC, 'stl', id + '.stl'));
  return simplifyMesh(pos, idx, tris, error);
}

// Simplifies a welded mesh (positions in mm) to `error` mm: { pos, idx, tris, out, vcount }.
export function simplifyMesh(pos, idx, tris, error) {
  const [simp] = MeshoptSimplifier.simplify(idx, pos, 3, 0, error, ['ErrorAbsolute', 'Prune']);
  const [remap, vcount] = MeshoptSimplifier.compactMesh(simp); // simp is rewritten in place
  const sp = new Float32Array(vcount * 3);
  for (let i = 0; i < remap.length; i++) {
    const r = remap[i];
    if (r !== 0xffffffff) sp.set(pos.subarray(i * 3, i * 3 + 3), r * 3);
  }
  return { pos: sp, idx: simp, tris, out: simp.length / 3, vcount };
}

// Packs meshes ({ id, name, group, kind, pos, idx, vcount, extra?, base?, side? }) into the JSON text.
export function pack(meshes) {
  const bbox = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const m of meshes)
    for (let i = 0; i < m.vcount; i++)
      for (let k = 0; k < 3; k++) {
        bbox[k] = Math.min(bbox[k], m.pos[i * 3 + k]);
        bbox[k + 3] = Math.max(bbox[k + 3], m.pos[i * 3 + k]);
      }
  const b64 = (bytes) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  const ext = [0, 1, 2].map((k) => bbox[k + 3] - bbox[k]);
  const parts = [];
  for (const m of meshes) {
    const q = new Uint16Array(m.vcount * 4); // x, y, z, pad: meshopt wants a stride that is a multiple of 4
    for (let i = 0; i < m.vcount; i++)
      for (let k = 0; k < 3; k++) q[i * 4 + k] = Math.round(((m.pos[i * 3 + k] - bbox[k]) / ext[k]) * 65535);
    const v = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(q.buffer), m.vcount, 8);
    // `nor`, where given (build-inside.mjs): each vertex's normal, which the page otherwise works out from the
    // triangles. As two numbers of 11 bits, the octahedral way.
    let n = null;
    if (m.nor) {
      const o = new Int16Array(m.vcount * 2);
      for (let i = 0; i < m.vcount; i++) {
        let [x, y, z] = m.nor.subarray(i * 3, i * 3 + 3);
        const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
        x /= l; y /= l; z /= l;
        if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
        o[i * 2] = Math.round(x * 1023); o[i * 2 + 1] = Math.round(y * 1023);
      }
      n = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(o.buffer), m.vcount, 4);
    }
    const wide = m.vcount > 65535;
    const ib = wide ? new Uint32Array(m.idx) : new Uint16Array(m.idx);
    const ie = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(ib.buffer), ib.length, wide ? 4 : 2);
    // `base` given: the name is used as it is (the right atrium is not a right-hand "atrium")
    const { side, base } = m.base ? { side: m.side || '', base: m.base } : split(m.name);
    parts.push({
      id: m.id, name: m.name, base, side, group: m.group, kind: m.kind, ...(m.extra || {}),
      vn: m.vcount, v: b64(v), ...(n ? { n: b64(n) } : {}), in: ib.length, iw: wide ? 4 : 2, i: b64(ie),
    });
    m.bytes = v.length + ie.length + (n ? n.length : 0);
  }
  const records = [{ bbox: bbox.map((x) => +x.toFixed(2)) }, ...parts];
  return '[' + records.map((r) => JSON.stringify(r)).join(',\n') + ']\n';
}

// The report printed at the end of a build.
export function report(file, json, meshes, error) {
  const sum = (k) => meshes.reduce((s, m) => s + m[k], 0);
  if (process.env.SHOW)
    for (const m of [...meshes].sort((a, b) => b.bytes - a.bytes))
      console.log(`${m.id}\t${m.kind}\t${m.tris} -> ${m.out}\t${(m.bytes / 1024).toFixed(1)} KB\t${m.name}`);
  const counts = Object.groupBy(meshes, (m) => m.kind);
  console.log(`meshes: ${meshes.length} (${Object.entries(counts).map(([k, v]) => `${v.length} ${k}`).join(', ')})`);
  console.log(`triangles: ${sum('tris')} -> ${sum('out')}`);
  console.log(`${file}: ${(json.length / 1048576).toFixed(2)} MB (${(sum('bytes') / 1048576).toFixed(2)} MB of meshes) at ERROR=${error} mm`);
}
