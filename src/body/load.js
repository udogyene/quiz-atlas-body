// Loads the body's meshes into three.js geometries, a layer at a time: skeleton.json (made by
// build/build-skeleton.mjs), muscles.json (build/build-muscles.mjs), nerves.json
// (build/build-nerves.mjs) and organs.json (build/build-organs.mjs).
// Positions come back in metres, y up, the body facing +z, feet at y = 0, centred on x and z, all
// in the skeleton's frame, so the muscles sit on the bones. The body's left is +x, so it shows on
// the viewer's right when the body faces the camera.
//
// The rig, for the poses (build/build-rig.mjs): skeleton.json carries the joints, and for each
// bone the joint it follows. Which joints the other layers' parts follow is in rig.json, fetched
// the first time the body is posed (`loadSkins`), so that a visit that never poses the body
// downloads nothing for it. `skinOf` unpacks a part's joints when first asked for.
import { BufferGeometry, BufferAttribute } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { eyesFrom } from './eyes.js';
import { treeOf } from './airways.js';

// The meshes travel as base64 text inside the JSON.
function bytes(base64) {
  const text = atob(base64);
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  return out;
}

function fetchJson(file) {
  return fetch(file).then((r) => {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  });
}

// Decodes a file's parts. `frame` (from the skeleton, in mm): { cx, cy, fz }, the centre on x and
// y and the floor on z that become 0.
function decode(records, frame) {
  const [x0, y0, z0, x1, y1, z1] = records[0].bbox;
  const sx = (x1 - x0) / 65535, sy = (y1 - y0) / 65535, sz = (z1 - z0) / 65535;
  return records.slice(1).map((p) => {
    const vc = p.vn;
    const q = new Uint16Array(vc * 4);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(q.buffer), vc, 8, bytes(p.v));
    const pos = new Float32Array(vc * 3);
    for (let i = 0; i < vc; i++) {
      const x = x0 + q[i * 4] * sx, y = y0 + q[i * 4 + 1] * sy, z = z0 + q[i * 4 + 2] * sz;
      pos[i * 3] = (x - frame.cx) / 1000;      // body's left -> +x
      pos[i * 3 + 1] = (z - frame.fz) / 1000;  // up -> +y
      pos[i * 3 + 2] = (frame.cy - y) / 1000;  // anterior -> +z
    }
    const idx = p.iw === 4 ? new Uint32Array(p.in) : new Uint16Array(p.in);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), p.in, p.iw, bytes(p.i));
    let g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setIndex(new BufferAttribute(idx, 1));
    if (p.n) { // the file brings the normals (build/mesh-pack.mjs); its axes are turned as above
      const o = new Int16Array(vc * 2), nor = new Float32Array(vc * 3);
      MeshoptDecoder.decodeVertexBuffer(new Uint8Array(o.buffer), vc, 4, bytes(p.n));
      for (let i = 0; i < vc; i++) {
        let x = o[i * 2] / 1023, y = o[i * 2 + 1] / 1023;
        const z = 1 - Math.abs(x) - Math.abs(y);
        if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
        const l = Math.hypot(x, y, z) || 1;
        nor[i * 3] = x / l; nor[i * 3 + 1] = z / l; nor[i * 3 + 2] = -y / l;
      }
      g.setAttribute('normal', new BufferAttribute(nor, 3));
    } else g.computeVertexNormals();
    g.computeBoundingSphere();
    if (p.base === 'eyeball') g = eyesFrom(g); // modelled in code, where the source has its two balls
    // (`vn`: the vertices the part came with, which rig.json is matched against; the eyes' mesh,
    // made in code, has another count, and follows one joint as a whole)
    return { id: p.id, name: p.name, base: p.base, side: p.side, group: p.group, kind: p.kind, layer: p.layer || 0, front: !!p.front, smooth: !!p.n, geometry: g, vn: vc,
      film: !!p.from, // from another body than the rest, and drawn so (inside.js, `filmMaterial`)
      own: p.own || null, by: p.by || '', // how it moves of itself, and by which of the organ's shares (motion.js)
      at: p.at ? [(p.at[0] - frame.cx) / 1000, (p.at[2] - frame.fz) / 1000, (frame.cy - p.at[1]) / 1000] : null,
      rig: p.sj ? { joints: p.sj, packed: p.sw } : p.j === undefined ? null : { joint: p.j } };
  });
}

// How far each of n points goes in one of an organ's shapes (motion.js), in mm in the source's axes.
export function unpackShifts(text, n, unit) {
  const q = new Int16Array(n * 4), out = new Float32Array(n * 3);
  MeshoptDecoder.decodeVertexBuffer(new Uint8Array(q.buffer), n, 8, bytes(text));
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = q[i * 4 + k] * unit;
  return out;
}

// The joints each vertex of a part follows, as three.js wants them for skinning: four joints
// (`index`) and four weights out of 255 (`weight`) a vertex. A part that follows one joint as a
// whole (a bone) has the same four numbers on every vertex.
export function skinOf(part) {
  if (part.skin) return part.skin;
  const n = part.geometry.attributes.position.count;
  const index = new Uint8Array(n * 4), weight = new Uint8Array(n * 4);
  const r = part.rig;
  if (r.packed) {
    const raw = new Uint8Array(n * 8);
    MeshoptDecoder.decodeVertexBuffer(raw, n, 8, bytes(r.packed));
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 4; k++) {
        weight[i * 4 + k] = raw[i * 8 + 4 + k];
        index[i * 4 + k] = r.joints[raw[i * 8 + k]] || 0;
      }
    }
    r.packed = null;
  } else {
    for (let i = 0; i < n; i++) { index[i * 4] = r.joint; weight[i * 4] = 255; }
  }
  part.skin = { index, weight, joint: r.joints ? -1 : r.joint };
  return part.skin;
}

// The joints of a layer's parts, from rig.json: a promise that settles when every part of the
// layer has them (`part.rig`). The skeleton's came with it.
let softRig = null; // Promise of rig.json
const softFile = () => softRig || (softRig = fetchJson('rig.json').catch((err) => { softRig = null; throw err; }));
// How far each pose stretches each part of the muscles and how hard it works it (build/build-strain.mjs):
// { <pose>: { s, w } }, numbers from 0 to 100 in the parts' order.
export const loadStrain = () => softFile().then((data) => data.strain || {});
export function loadSkins(source) {
  if (source === 'skeleton' || !extra[source]) return Promise.resolve();
  softFile();
  return Promise.all([extra[source], softRig]).then(([parts, data]) => {
    const list = data[source] || [];
    parts.forEach((part, i) => {
      if (part.rig) return;
      const e = list[i];
      // (rig.json made for another build of the meshes would send every vertex astray)
      if (!e || e.n !== part.vn) throw new Error('rig.json does not match ' + source + '.json');
      part.rig = e.sj ? { joints: e.sj, packed: e.sw } : { joint: e.j };
    });
  });
}

// Each file is fetched and decoded once; the geometries are kept for later visits.
let skeleton = null; // Promise of { parts, frame, height, rig }
const extra = {}; // muscles, nerves, organs: Promise of parts
function loadSkeleton() {
  if (!skeleton) {
    skeleton = Promise.all([fetchJson('skeleton.json'), MeshoptDecoder.ready]).then(([records]) => {
      const [x0, y0, z0, x1, y1, z1] = records[0].bbox;
      const frame = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, fz: z0 };
      return { parts: decode(records, frame), frame, height: (z1 - z0) / 1000, rig: records[0].rig || null };
    }).catch((err) => { skeleton = null; throw err; });
  }
  return skeleton;
}

// One layer's meshes: { parts, height, rig } ('skeleton', 'muscles', 'nerves' or 'organs'); the
// height is the skeleton's, the frame every layer is placed in, and so is the rig.
export function loadLayer(source) {
  const bones = loadSkeleton();
  if (source === 'skeleton') return bones.then((s) => ({ parts: s.parts, height: s.height, rig: s.rig }));
  if (!extra[source]) {
    extra[source] = Promise.all([bones, fetchJson(source + '.json')]).then(([s, records]) => decode(records, s.frame))
      .catch((err) => { extra[source] = null; throw err; });
  }
  return Promise.all([bones, extra[source]]).then(([s, parts]) => ({ parts, height: s.height, rig: s.rig }));
}

// The inside of an organ: the parts of inside-<organ>.json (build/build-inside.mjs), fetched the
// first time it is opened and kept, in the frame of the other layers.
const insides = {};
export function loadInside(organ) {
  if (!insides[organ]) {
    insides[organ] = Promise.all([loadSkeleton(), fetchJson(`inside-${organ}.json`)]).then(([s, records]) => {
      const parts = decode(records, s.frame);
      if (records[0].motion) parts.motion = { ...records[0].motion, frame: s.frame }; // (an organ that moves: motion.js)
      // (what flows through it: flow.js; its lanes' points come as x, y, z in mm in the source's axes)
      if (records[0].flow) parts.flow = { lanes: records[0].flow.lanes.map((l) => ({ ...l, pts: Array.from({ length: l.pts.length / 3 }, (_, i) => [(l.pts[i * 3] - s.frame.cx) / 1000, (l.pts[i * 3 + 2] - s.frame.fz) / 1000, (s.frame.cy - l.pts[i * 3 + 1]) / 1000]) })) };
      return parts;
    })
      .catch((err) => { insides[organ] = null; throw err; });
  }
  return insides[organ];
}

// The lungs' finer airways (airways.js; build/build-airways.mjs), fetched once the lungs are opened and kept.
let airways = null;
export function loadAirways() {
  if (!airways) {
    airways = Promise.all([loadSkeleton(), fetchJson('airways.json')]).then(([s, data]) => {
      const q = new Int16Array(data.n * 4);
      MeshoptDecoder.decodeVertexBuffer(new Uint8Array(q.buffer), data.n, 8, bytes(data.v));
      return treeOf(data, q, s.frame);
    }).catch((err) => { airways = null; throw err; });
  }
  return airways;
}

// A model in its own frame (public/inside-<name>.json, made by a build script of its own: the bronchiole's is
// build/build-bronchiole.mjs): its parts in metres as they were modelled, each corner with its normal and with
// how shaded it lies (its colour: white in the open, darker in a crease). Fetched when first wanted and kept.
const models = {};
export function loadModel(name) {
  if (!models[name]) {
    models[name] = Promise.all([fetchJson(`inside-${name}.json`), MeshoptDecoder.ready]).then(([records]) => {
      const [x0, y0, z0, x1, y1, z1] = records[0].bbox, lo = [x0, y0, z0], step = [(x1 - x0) / 65535, (y1 - y0) / 65535, (z1 - z0) / 65535];
      const parts = records.slice(1).map((p) => {
        const n = p.vn, q = new Uint16Array(n * 4), o = new Int16Array(n * 2), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), shade = new Float32Array(n * 3), across = new Float32Array(n);
        MeshoptDecoder.decodeVertexBuffer(new Uint8Array(q.buffer), n, 8, bytes(p.v));
        MeshoptDecoder.decodeVertexBuffer(new Uint8Array(o.buffer), n, 4, bytes(p.n));
        const more = p.x ? new Uint8Array(n * 4) : null; // (four more bytes a corner, where the file has them: build-alveoli.mjs says what)
        if (more) MeshoptDecoder.decodeVertexBuffer(more, n, 4, bytes(p.x));
        for (let i = 0; i < n; i++) {
          for (let k = 0; k < 3; k++) { pos[i * 3 + k] = (lo[k] + q[i * 4 + k] * step[k]) / 1000; shade[i * 3 + k] = (q[i * 4 + 3] >> 8) / 255; }
          across[i] = (q[i * 4 + 3] & 255) / 127.5 - 1;
          let x = o[i * 2] / 1023, y = o[i * 2 + 1] / 1023; const z = 1 - Math.abs(x) - Math.abs(y);
          if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
          const l = Math.hypot(x, y, z) || 1;
          nor[i * 3] = x / l; nor[i * 3 + 1] = y / l; nor[i * 3 + 2] = z / l;
        }
        const idx = p.iw === 4 ? new Uint32Array(p.in) : new Uint16Array(p.in);
        MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), p.in, p.iw, bytes(p.i));
        const g = new BufferGeometry();
        g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('color', new BufferAttribute(shade, 3));
        if (p.kind === 'skin') g.setAttribute('aAcross', new BufferAttribute(across, 1)); // (how far across a ribbon of muscle: 0 at its edge, 1 on its crest)
        if (more) g.setAttribute('aMore', new BufferAttribute(more, 4));
        g.setIndex(new BufferAttribute(idx, 1));
        g.computeBoundingSphere();
        return { base: p.base, kind: p.kind, geometry: g };
      });
      const mm = (l) => l.map((x) => x / 1000);
      const head = records[0];
      if (!head.ends) { // (what carries on from another model: the alveoli; and what moves there with the breath, breathing.js)
        const B = head.blood, places = B && new Uint16Array(B.places * 4), stretches = B && new Uint16Array(B.stretches * 4);
        if (B) { MeshoptDecoder.decodeVertexBuffer(new Uint8Array(places.buffer), B.places, 8, bytes(B.v)); MeshoptDecoder.decodeVertexBuffer(new Uint8Array(stretches.buffer), B.stretches, 8, bytes(B.s)); }
        return {
          parts, box: mm(head.bbox), at: mm(head.at),
          bunches: head.bunches.map((b) => ({ ...b, at: mm(b.at), reach: b.reach / 1000, neck: b.neck && mm(b.neck), rooms: b.rooms && b.rooms.map(mm) })),
          breath: B && { lines: head.lines.map(mm), space: head.space / 1000, air: head.air.map((a) => ({ kind: a.kind, p: mm(a.p) })), blood: { ...B, box: mm(B.box), capillary: B.capillary / 1000, places, stretches } },
        };
      }
      return { parts, at: mm(records[0].at), fork: mm(records[0].fork), box: mm(records[0].bbox), wide: records[0].ends[0][6] / 1000, way: records[0].ends[0].slice(3, 6).map((x) => -x), up: records[0].up, ribbons: records[0].ribbons, cuts: records[0].ends.slice(1).map((e) => ({ at: mm(e.slice(0, 3)), out: e.slice(3, 6) })) }; // (`cuts`: where its other ends are, and which way each faces) // (`wide`: its half-width where it starts, ribbons apart; `way`, `up`: how its stem runs there and what its ribbons' angles are counted from; `ribbons`: how they wind)
    }).catch((err) => { models[name] = null; throw err; });
  }
  return models[name];
}
