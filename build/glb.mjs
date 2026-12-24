// Reading glTF files (GLB, Draco-compressed or not), for the builds: moved out of z-anatomy.mjs, which needs the
// skeletons' source data as soon as it is loaded.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });

// Every mesh of a GLB in world space: { name (Z-Anatomy's), pos (glTF metres), idx }.
export async function readGlb(file) {
  const doc = await io.read(file);
  const out = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const M = node.getWorldMatrix();
    const det = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]);
    const pos = [];
    const idx = [];
    for (const p of mesh.listPrimitives()) {
      const a = p.getAttribute('POSITION');
      const base = pos.length / 3;
      const v = [0, 0, 0];
      for (let i = 0; i < a.getCount(); i++) {
        a.getElement(i, v);
        for (let k = 0; k < 3; k++) pos.push(M[k] * v[0] + M[4 + k] * v[1] + M[8 + k] * v[2] + M[12 + k]);
      }
      const ind = p.getIndices();
      const n = ind ? ind.getCount() : a.getCount();
      for (let t = 0; t < n; t += 3) {
        const [i0, i1, i2] = [0, 1, 2].map((k) => base + (ind ? ind.getScalar(t + k) : t + k));
        if (det < 0) idx.push(i0, i2, i1); // a mirrored copy (the right side shares the left's mesh): keep the faces outward
        else idx.push(i0, i1, i2);
      }
    }
    out.push({ name: node.getExtras()?.za_name || node.getName(), pos, idx });
  }
  return out;
}

// Joins corners that share a position (the export splits them along seams), so the simplifier
// sees one surface.
export function weld(pos, idx) {
  const map = new Map();
  const out = [];
  const remap = new Uint32Array(pos.length / 3);
  for (let i = 0; i < pos.length / 3; i++) {
    const key = Math.round(pos[i * 3] * 1e3) + ',' + Math.round(pos[i * 3 + 1] * 1e3) + ',' + Math.round(pos[i * 3 + 2] * 1e3);
    let v = map.get(key);
    if (v === undefined) { v = out.length / 3; map.set(key, v); out.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); }
    remap[i] = v;
  }
  const tri = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = remap[idx[t]], b = remap[idx[t + 1]], c = remap[idx[t + 2]];
    if (a !== b && b !== c && a !== c) tri.push(a, b, c);
  }
  return { pos: new Float32Array(out), idx: new Uint32Array(tri) };
}
