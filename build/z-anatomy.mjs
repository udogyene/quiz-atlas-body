// Shared by build-nerves.mjs and build-organs.mjs: reads Z-Anatomy's meshes and puts them in
// BodyParts3D's frame.
//
// Source: data/z-anatomy/*.glb, Z-Anatomy (CC BY-SA 4.0, z-anatomy.com), an open atlas built on
// BodyParts3D, as exported to glTF at github.com/nqwrc/3d-anatomy (public/models/; Z-Anatomy's own
// Blender file is 630 MB). The files are Draco-compressed.
// Z-Anatomy's body is BodyParts3D's, scaled down and moved: glTF metres, y up, facing +z, the left
// at +x. The scale and offset on each axis are fitted here from its skeleton, matching the
// bounding boxes of 21 bones to BodyParts3D's (the fit is printed: about 968 mm to the metre, a
// millimetre or two off at worst; FIT=1 prints every bone more than 2 mm off).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import { root, SRC, partNames } from './mesh-pack.mjs';

export const ZA = path.join(root, 'data', 'z-anatomy');
const names = partNames();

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

// The fit: Z-Anatomy's skeleton against BodyParts3D's, per axis, on the bones' bounding boxes.
// Axes are taken in glTF order: x (left), y (up), z (front); BodyParts3D's are x, z, -y.
// Not the fibula and the heel bone: Z-Anatomy set the lower legs 4 to 6 mm further apart, and the
// fit is best where the cranial nerves meet the brainstem and the spinal cord meets the medulla.
const FIT_BONES = ['femur', 'humerus', 'tibia', 'radius', 'ulna', 'clavicle', 'scapula', 'hip bone'];
const FIT_SINGLE = { 'Body of sternum': 'body of sternum', 'Atlas (C1)': 'atlas', 'Mandible': 'mandible', 'Frontal bone': 'frontal bone', 'Occipital bone': 'occipital bone' };
const bpIds = new Map([...names].map(([id, n]) => [n, id]));
function bpBox(id) {
  const b = readFileSync(path.join(SRC, 'stl', id + '.stl'));
  const n = b.readUInt32LE(80);
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let t = 0; t < n; t++) {
    for (let c = 0; c < 3; c++) {
      const o = 84 + t * 50 + 12 + c * 12;
      const w = [b.readFloatLE(o), b.readFloatLE(o + 8), -b.readFloatLE(o + 4)];
      for (let k = 0; k < 3; k++) { box[k] = Math.min(box[k], w[k]); box[k + 3] = Math.max(box[k + 3], w[k]); }
    }
  }
  return box;
}
function zaBox(m) {
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) { box[k] = Math.min(box[k], m.pos[i + k]); box[k + 3] = Math.max(box[k + 3], m.pos[i + k]); }
  return box;
}
const skel = await readGlb(path.join(ZA, 'skeletal.glb'));
const pairs = [];
for (const b of FIT_BONES) for (const [s, side] of [['l', 'left'], ['r', 'right']]) pairs.push([b.charAt(0).toUpperCase() + b.slice(1) + '.' + s, side + ' ' + b]);
pairs.push(...Object.entries(FIT_SINGLE));
const X = [[], [], []];
const Y = [[], [], []];
for (const [za, bp] of pairs) {
  const m = skel.find((s) => s.name === za);
  if (!m || !bpIds.has(bp)) throw new Error('fit: no ' + (m ? bp : za));
  const zb = zaBox(m), bb = bpBox(bpIds.get(bp));
  for (let k = 0; k < 3; k++) { X[k].push(zb[k], zb[k + 3]); Y[k].push(bb[k], bb[k + 3]); }
}
const FIT = [0, 1, 2].map((k) => {
  const xs = X[k], ys = Y[k], n = xs.length;
  const mx = xs.reduce((s, x) => s + x, 0) / n, my = ys.reduce((s, y) => s + y, 0) / n;
  let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  const scale = sxy / sxx, offset = my - scale * mx;
  const res = xs.map((x, i) => ys[i] - (scale * x + offset));
  const rms = Math.sqrt(res.reduce((s, r) => s + r * r, 0) / n);
  if (process.env.FIT) res.forEach((r, i) => { if (Math.abs(r) > 2) console.log(`  ${"xyz"[k]} ${pairs[i >> 1].join(" / ")} ${i % 2 ? "max" : "min"} off by ${r.toFixed(1)} mm`); });
  console.log(`fit ${'xyz'[k]}: ${scale.toFixed(2)} mm per glTF metre, offset ${offset.toFixed(2)} mm, rms ${rms.toFixed(2)} mm, worst ${Math.max(...res.map(Math.abs)).toFixed(2)} mm`);
  return { scale, offset };
});
// glTF metres -> BodyParts3D millimetres (x left, y posterior, z up)
export function toBp(pos) {
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    const x = FIT[0].scale * pos[i] + FIT[0].offset;
    const up = FIT[1].scale * pos[i + 1] + FIT[1].offset;
    const front = FIT[2].scale * pos[i + 2] + FIT[2].offset;
    out[i] = x; out[i + 1] = -front; out[i + 2] = up;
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

