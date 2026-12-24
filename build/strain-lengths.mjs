// How long each muscle is in a pose, for build-strain.mjs. A muscle's mesh is cut across into
// slices from the bone at one end to the bone at the other (ATTACH says which), and the middles of
// the slices make its line of pull; a broad muscle gets a few lines side by side. Posed, the
// vertices go where the page's skinning puts them, so the line's length in a pose, and how it
// changes when one joint turns (the muscle's leverage there), come from the model that is drawn.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;

export function readBody(PUB) {
  const read = (f) => JSON.parse(readFileSync(path.join(PUB, f + '.json'), 'utf8'));
  const sk = read('skeleton'), mu = read('muscles'), rig = read('rig'), or = read('organs');
  const bb = sk[0].bbox;
  const frame = { cx: (bb[0] + bb[3]) / 2, cy: (bb[1] + bb[4]) / 2, fz: bb[2] };
  const b64 = (s) => Buffer.from(s, 'base64');
  const decode = (recs, skins) => {
    const [x0, y0, z0, x1, y1, z1] = recs[0].bbox;
    const sx = (x1 - x0) / 65535, sy = (y1 - y0) / 65535, sz = (z1 - z0) / 65535;
    return recs.slice(1).map((p, k) => {
      const q = new Uint16Array(p.vn * 4);
      MeshoptDecoder.decodeVertexBuffer(new Uint8Array(q.buffer), p.vn, 8, b64(p.v));
      const pos = new Float64Array(p.vn * 3);
      for (let i = 0; i < p.vn; i++) {
        pos[i * 3] = (x0 + q[i * 4] * sx - frame.cx) / 1000;
        pos[i * 3 + 1] = (z0 + q[i * 4 + 2] * sz - frame.fz) / 1000;
        pos[i * 3 + 2] = (frame.cy - (y0 + q[i * 4 + 1] * sy)) / 1000;
      }
      const idx = p.iw === 4 ? new Uint32Array(p.in) : new Uint16Array(p.in);
      MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), p.in, p.iw, b64(p.i));
      const r = skins ? skins[k] : p;
      const J = new Uint8Array(p.vn * 4), W = new Float64Array(p.vn * 4);
      if (r.sj) {
        const raw = new Uint8Array(p.vn * 8);
        MeshoptDecoder.decodeVertexBuffer(raw, p.vn, 8, b64(r.sw));
        for (let i = 0; i < p.vn; i++) for (let c = 0; c < 4; c++) { J[i * 4 + c] = r.sj[raw[i * 8 + c]]; W[i * 4 + c] = raw[i * 8 + 4 + c] / 255; }
      } else for (let i = 0; i < p.vn; i++) { J[i * 4] = r.j; W[i * 4] = 1; }
      return { name: p.name, base: p.base, side: p.side, group: p.group, kind: p.kind, n: p.vn, pos, idx, J, W };
    });
  };
  return { rig: sk[0].rig, bones: decode(sk), muscles: decode(mu, rig.muscles), organs: decode(or, rig.organs) };
}

// The joint a vertex follows most.
const mainJoint = (p, i) => { let b = 0; for (let c = 1; c < 4; c++) if (p.W[i * 4 + c] > p.W[i * 4 + b]) b = c; return p.J[i * 4 + b]; };

export function volumeOf(p) { // cubic metres
  let v = 0;
  for (let t = 0; t < p.idx.length; t += 3) {
    const [a, b, c] = [p.idx[t] * 3, p.idx[t + 1] * 3, p.idx[t + 2] * 3], P = p.pos;
    v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
  }
  return Math.abs(v) / 6;
}

// ---------------------------------------------------------------- where each muscle is attached
// base: [from, to, fibre length in metres, the part its tendon goes on through]. Joints by name, a
// limb's without its side; T5 carries the breastbone and the ribs' front halves. From standard
// anatomy. Fibre lengths, which with a muscle's volume give its strength: about those of Arnold et
// al. 2010 (leg) and Holzbaur et al. 2005 (arm); 0 where none is at hand (the trunk and neck: then
// six tenths of the muscle's own length). A muscle not in the list stays its own colour: the
// face's and jaw's, the hand's and foot's own small ones, the breathing and pelvic floor muscles,
// the short deep ones between neighbouring vertebrae, and the forearm's small ones that only the
// turning of the forearm lengthens (the page draws that turn in another way than is summed here).
const seq = (l, a, b) => Array.from({ length: b - a + 1 }, (_, i) => l + (a + i));
const T = (a, b) => seq('T', a, b), L = (a, b) => seq('L', a, b), C = (a, b) => seq('C', a, b);
export const ATTACH = {
  // hip and thigh
  'gluteus maximus': [['pelvis'], ['femur'], 0.157], 'gluteus medius': [['pelvis'], ['femur'], 0.073], 'gluteus minimus': [['pelvis'], ['femur'], 0.068],
  'tensor fasciae latae': [['pelvis'], ['tibia'], 0.095, 'iliotibial tract'], piriformis: [['pelvis'], ['femur'], 0.026], 'quadratus femoris': [['pelvis'], ['femur'], 0.054],
  'obturator internus': [['pelvis'], ['femur'], 0], 'obturator externus': [['pelvis'], ['femur'], 0], 'gemellus superior': [['pelvis'], ['femur'], 0], 'gemellus inferior': [['pelvis'], ['femur'], 0],
  'psoas major': [[...L(1, 4), 'T12'], ['femur'], 0.117], iliacus: [['pelvis'], ['femur'], 0.107], pectineus: [['pelvis'], ['femur'], 0.133],
  'adductor longus': [['pelvis'], ['femur'], 0.108], 'adductor brevis': [['pelvis'], ['femur'], 0.103], 'adductor magnus': [['pelvis'], ['femur'], 0.145], 'adductor minimus': [['pelvis'], ['femur'], 0.1],
  gracilis: [['pelvis'], ['tibia'], 0.228], sartorius: [['pelvis'], ['tibia'], 0.403],
  semitendinosus: [['pelvis'], ['tibia'], 0.193], semimembranosus: [['pelvis'], ['tibia'], 0.069], 'long head of biceps femoris': [['pelvis'], ['tibia'], 0.098], 'short head of biceps femoris': [['femur'], ['tibia'], 0.11],
  'rectus femoris': [['pelvis'], ['patella'], 0.076], 'vastus lateralis': [['femur'], ['patella'], 0.099], 'vastus medialis': [['femur'], ['patella'], 0.097], 'vastus intermedius': [['femur'], ['patella'], 0.099],
  // leg
  'medial head of gastrocnemius': [['femur'], ['foot'], 0.051, 'calcaneal tendon'], 'lateral head of gastrocnemius': [['femur'], ['foot'], 0.059, 'calcaneal tendon'], soleus: [['tibia'], ['foot'], 0.044, 'calcaneal tendon'],
  plantaris: [['femur'], ['foot'], 0.05], popliteus: [['femur'], ['tibia'], 0.02],
  'tibialis anterior': [['tibia'], ['foot'], 0.068], 'extensor digitorum longus': [['tibia'], ['toes'], 0.069], 'extensor hallucis longus': [['tibia'], ['toes'], 0.075], 'fibularis tertius': [['tibia'], ['foot'], 0.08],
  'tibialis posterior': [['tibia'], ['foot'], 0.038], 'flexor digitorum longus': [['tibia'], ['toes'], 0.045], 'flexor hallucis longus': [['tibia'], ['toes'], 0.053],
  'fibularis longus': [['tibia'], ['foot'], 0.051], 'fibularis brevis': [['tibia'], ['foot'], 0.045],
  // shoulder
  'clavicular part of deltoid': [['clavicle'], ['humerus'], 0.098], 'acromial part of deltoid': [['scapula'], ['humerus'], 0.108], 'spinal part of deltoid': [['scapula'], ['humerus'], 0.137],
  supraspinatus: [['scapula'], ['humerus'], 0.068], 'infraspinatus muscle': [['scapula'], ['humerus'], 0.076], subscapularis: [['scapula'], ['humerus'], 0.087], 'teres minor': [['scapula'], ['humerus'], 0.074], 'teres major': [['scapula'], ['humerus'], 0.162],
  coracobrachialis: [['scapula'], ['humerus'], 0.093], 'latissimus dorsi': [['pelvis', ...L(1, 5), ...T(7, 12)], ['humerus'], 0.254],
  'clavicular part of pectoralis major': [['clavicle'], ['humerus'], 0.144], 'sternocostal part of pectoralis major': [T(1, 8), ['humerus'], 0.138], 'abdominal part of pectoralis major': [T(4, 10), ['humerus'], 0.138],
  'pectoralis minor': [T(1, 7), ['scapula'], 0], 'serratus anterior': [T(1, 11), ['scapula'], 0], subclavius: [T(1, 5), ['clavicle'], 0],
  'descending part of trapezius': [['head', ...C(1, 7)], ['clavicle', 'scapula'], 0], 'transverse part of trapezius': [['C7', ...T(1, 4)], ['scapula'], 0], 'ascending part of trapezius': [T(4, 12), ['scapula'], 0],
  'rhomboid major': [['C7', ...T(1, 6)], ['scapula'], 0], 'rhomboid minor': [['C6', 'C7', ...T(1, 2)], ['scapula'], 0], 'levator scapulae': [C(1, 4), ['scapula'], 0],
  // arm and forearm
  'long head of biceps brachii': [['scapula'], ['radius'], 0.116], 'short head of biceps brachii': [['scapula'], ['radius'], 0.132], brachialis: [['humerus'], ['ulna'], 0.086], brachioradialis: [['humerus'], ['radius'], 0.173],
  'long head of triceps brachii': [['scapula'], ['ulna'], 0.134], 'lateral head of triceps brachii': [['humerus'], ['ulna'], 0.114], 'medial head of triceps brachii': [['humerus'], ['ulna'], 0.114], anconeus: [['humerus'], ['ulna'], 0.027],
  'humeral head of pronator teres': [['humerus'], ['radius'], 0.049], 
  'flexor carpi radialis': [['humerus'], ['hand'], 0.063], 'palmaris longus': [['humerus'], ['hand'], 0.064], 'humeral head of flexor carpi ulnaris': [['humerus'], ['hand'], 0.051], 'ulnar head of flexor carpi ulnaris': [['ulna'], ['hand'], 0.051],
  'humeroulnar head of flexor digitorum superficialis': [['humerus'], ['hand'], 0.08], 'flexor digitorum profundus': [['ulna'], ['hand'], 0.075], 'flexor pollicis longus': [['radius'], ['hand'], 0.055],
  'extensor carpi radialis longus': [['humerus'], ['hand'], 0.081], 'extensor carpi radialis brevis': [['humerus'], ['hand'], 0.059], 'humeral head of extensor carpi ulnaris': [['humerus'], ['hand'], 0.062], 
  'extensor digitorum': [['humerus'], ['hand'], 0.07], 'extensor digiti minimi': [['humerus'], ['hand'], 0.068], 
  // trunk
  'rectus abdominis': [['pelvis'], T(4, 9), 0.3], 'external oblique': [T(5, 12), ['pelvis'], 0], 'internal oblique': [['pelvis'], T(5, 12), 0], 'quadratus lumborum': [['pelvis'], ['L1', 'L2', ...T(11, 12)], 0],
  'iliocostalis lumborum': [['pelvis'], T(5, 12), 0], 'longissimus thoracis': [['pelvis'], T(1, 9), 0], multifidus: [['pelvis'], ['L1', 'L2', ...T(9, 12)], 0], 'spinalis thoracis': [['L1', 'L2', ...T(11, 12)], T(1, 8), 0],
  'iliocostalis thoracis': [T(7, 12), T(1, 6), 0], 'semispinalis thoracis': [T(6, 12), ['C6', 'C7', ...T(1, 4)], 0],
  // neck
  'iliocostalis cervicis': [T(1, 7), C(3, 6), 0], 'longissimus cervicis': [T(1, 6), C(2, 6), 0], 'longissimus capitis': [['C5', 'C6', 'C7', ...T(1, 5)], ['head'], 0], 'semispinalis capitis': [['C6', 'C7', ...T(1, 7)], ['head'], 0], 'semispinalis cervicis': [T(1, 7), C(2, 5), 0],
  'splenius capitis': [['C6', 'C7', ...T(1, 4)], ['head'], 0], 'splenius cervicis': [T(2, 6), C(1, 3), 0], sternocleidomastoid: [['T5', 'T1', 'T2', 'T3', 'clavicle'], ['head'], 0.108],
  'scalenus anterior': [C(3, 6), T(1, 2), 0], 'scalenus medius': [C(1, 6), T(1, 2), 0], 'scalenus posterior': [C(4, 7), T(1, 3), 0], 'longus capitis': [C(3, 7), ['head'], 0],
  'rectus capitis posterior major': [['C2'], ['head'], 0], 'rectus capitis posterior minor': [['C1'], ['head'], 0], 'obliquus capitis superior': [['C1'], ['head'], 0], 'obliquus capitis inferior': [['C2'], ['C1'], 0],
};

// ---------------------------------------------------------------- the lines of pull
const CELL = 0.005, SLICE = 0.035, WIDE = 0.07;
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const pointsBy = (body) => {
  const by = new Map();
  for (const b of body.bones) for (let i = 0; i < b.n; i++) { const j = mainJoint(b, i); if (!by.has(j)) by.set(j, []); by.get(j).push([b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]]); }
  return by;
};
// { lines: [[slice, ...], ...] }, a slice being [joint, x, y, z, w, ...]: what the joints carry of it.
export function linesOf(body, id) {
  const by = pointsBy(body);
  const find = (base, side) => body.muscles.find((m) => m.base === base && m.side === side);
  const named = (list, side) => list.map((n) => id[n] ?? id[n + (side === 'left' ? 'L' : 'R')]);
  const own = body.muscles.map((m) => {
    const a = ATTACH[m.base];
    if (!a) return null;
    const [from, to] = [named(a[0], m.side), named(a[1], m.side)];
    const on = a[3] && find(a[3], m.side); // the tendon it goes on through, a mesh of its own
    const first = cut(m, (p) => nearest(by, from, p), on ? (p) => [nearestTo(on, p)] : (p) => nearest(by, to, p));
    if (on) { const rest = cut(on, (p) => [nearestTo(m, p)], (p) => nearest(by, to, p), 1); first.forEach((l) => l.push(...rest[0].slice(1))); }
    // The four parts of the quadriceps pull on the shin through the kneecap and its ligament.
    if (a[1][0] === 'patella') { const c = m.side === 'left' ? 'L' : 'R', knee = body.rig.joints[id['tibia' + c]].c; const bump = by.get(id['tibia' + c]).filter((p) => p[1] < knee[1] - 0.045 && p[1] > knee[1] - 0.065).reduce((x, y) => (y[2] > x[2] ? y : x)); for (const l of first) l.push([id['tibia' + c], ...bump, 1]); }
    return { lines: first, fibre: a[2] };
  });
  // The two sides of the model are not quite alike, and where two muscles are near a tie a slice
  // a centimetre off can hand the work from one to the other. So a muscle is measured by its own
  // lines and its twin's, mirrored, together: both sides then have the same.
  const across = body.rig.joints.map((j) => id[j.name.replace(/[LR]$/, (c) => (c === 'L' ? 'R' : 'L'))] ?? id[j.name]);
  const mirrored = (line) => line.map((s) => s.map((v, k) => (k % 5 === 0 ? across[v] : k % 5 === 1 ? -v : v)));
  return body.muscles.map((m, i) => {
    if (!own[i]) return null;
    const t = body.muscles.findIndex((o) => o.base === m.base && o.side && o.side !== m.side);
    return t < 0 ? own[i] : { ...own[i], lines: [...own[i].lines, ...own[t].lines.map(mirrored)] };
  });
}
// [how far, the joint of that bone]
const nearest = (by, js, p) => { let d = Infinity, of; for (const j of js) for (const q of by.get(j) || []) { const e = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; if (e < d) { d = e; of = j; } } return [Math.sqrt(d), of]; };
const nearestTo = (m, p) => { let d = Infinity; for (let i = 0; i < m.n; i += 2) { const e = (m.pos[i * 3] - p[0]) ** 2 + (m.pos[i * 3 + 1] - p[1]) ** 2 + (m.pos[i * 3 + 2] - p[2]) ** 2; if (e < d) d = e; } return Math.sqrt(d); };
function cut(m, toA, toB, most = 4) {
  // The mesh as a cloud of small cells, neighbours joined: fast, and pieces that nearly touch are one.
  const cells = new Map();
  for (let i = 0; i < m.n; i++) { const c = [0, 1, 2].map((k) => Math.floor(m.pos[i * 3 + k] / CELL)), k = c.join(); if (!cells.has(k)) cells.set(k, { c, v: [], p: [0, 0, 0] }); const e = cells.get(k); e.v.push(i); for (let q = 0; q < 3; q++) e.p[q] += m.pos[i * 3 + q]; }
  const list = [...cells.values()]; list.forEach((e, i) => { e.i = i; e.p = e.p.map((x) => x / e.v.length); e.near = []; });
  for (const R of [1, 2]) for (const e of list) { if (R === 2 && e.near.length > 3) continue; for (let x = -R; x <= R; x++) for (let y = -R; y <= R; y++) for (let z = -R; z <= R; z++) { const o = cells.get([e.c[0] + x, e.c[1] + y, e.c[2] + z].join()); if (o && o !== e) { const d = dist3(e.p, o.p); e.near.push([o.i, d]); if (R === 2) o.near.push([e.i, d]); } } }
  const comp = () => { const seen = new Int32Array(list.length).fill(-1); let c = 0; for (const s of list) if (seen[s.i] < 0) { const st = [s.i]; seen[s.i] = c; while (st.length) for (const [b] of list[st.pop()].near) if (seen[b] < 0) { seen[b] = c; st.push(b); } c++; } return [c, seen]; };
  for (let [c, seen] = comp(); c > 1; [c, seen] = comp()) { let best = [Infinity]; for (const e of list) if (seen[e.i] === 0) for (const o of list) if (seen[o.i]) { const d = dist3(e.p, o.p); if (d < best[0]) best = [d, e.i, o.i]; } list[best[1]].near.push([best[2], best[0]]); list[best[2]].near.push([best[1], best[0]]); }
  // The cells at an end, and the bone each is on: the tendon holds to it, so the line's last point
  // goes with the bone alone, however softly the mesh is drawn there.
  const holds = new Map();
  const end = (f, tag) => { const d = list.map((e) => f(e.p)), lo = Math.min(...d.map((x) => x[0])); return list.filter((e, i) => d[i][0] <= lo + 0.008).map((e) => { holds.set(tag + e.i, d[e.i][1]); return e.i; }); };
  let A = end(toA, 'a'), B = end(toB, 'b'); const inA = new Set(A), both = new Set(B.filter((x) => inA.has(x)));
  if (both.size && both.size < Math.min(A.length, B.length)) { A = A.filter((x) => !both.has(x)); B = B.filter((x) => !both.has(x)); }
  const ways = (src) => { // shortest ways from a set of cells, and which of them each cell is nearest
    const d = new Float64Array(list.length).fill(Infinity), of = new Int32Array(list.length).fill(-1); let q = src.map((s, i) => { d[s] = 0; of[s] = i; return s; });
    while (q.length) { const nx = new Set(); for (const a of q) for (const [b, w] of list[a].near) if (d[a] + w < d[b] - 1e-9) { d[b] = d[a] + w; of[b] = of[a]; nx.add(b); } q = [...nx]; }
    return [d, of];
  };
  // A broad muscle in strips: by which stretch of its wider end each cell is nearest.
  const width = (l) => Math.max(...l.map((a) => dist3(list[a].p, list[l[0]].p)));
  const wide = width(A) >= width(B) ? A : B, R = Math.max(1, Math.min(most, Math.round(width(wide) / WIDE)));
  const seeds = [wide.reduce((x, y) => (dist3(list[y].p, list[wide[0]].p) > dist3(list[x].p, list[wide[0]].p) ? y : x))];
  while (seeds.length < R) seeds.push(wide.reduce((x, y) => { const f = (k) => Math.min(...seeds.map((s) => dist3(list[k].p, list[s].p))); return f(y) > f(x) ? y : x; }));
  const strip = wide.map((a) => { let k = 0; seeds.forEach((s, i) => { if (dist3(list[a].p, list[s].p) < dist3(list[a].p, list[seeds[k]].p)) k = i; }); return k; });
  const [dA, ofA] = ways(A), [dB, ofB] = ways(B), of = wide === A ? ofA : ofB;
  const long = Math.max(...A.map((a) => dB[a]).filter(Number.isFinite)), K = Math.max(2, Math.min(12, Math.round(long / SLICE) + 1));
  const out = [];
  const setA = new Set(A), setB = new Set(B);
  for (let r = 0; r < R; r++) {
    const slices = Array.from({ length: K }, () => new Map()), n = new Array(K).fill(0);
    const add = (k, j, w, x, y, z) => { if (!slices[k].has(j)) slices[k].set(j, [0, 0, 0, 0]); const t = slices[k].get(j); t[0] += w * x; t[1] += w * y; t[2] += w * z; t[3] += w; };
    for (const e of list) {
      const mine = strip[of[e.i]] === r, atA = setA.has(e.i), atB = setB.has(e.i);
      if (atA || atB) { // (the narrow end is every strip's)
        if ((atA ? A : B) === wide && !mine) continue;
        const k = atA ? 0 : K - 1, j = holds.get((atA ? 'a' : 'b') + e.i);
        for (const i of e.v) { n[k]++; if (j !== undefined) add(k, j, 1, m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); else for (let c = 0; c < 4; c++) if (m.W[i * 4 + c]) add(k, m.J[i * 4 + c], m.W[i * 4 + c], m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); }
        continue;
      }
      if (!mine || K < 3) continue;
      const f = dA[e.i] / (dA[e.i] + dB[e.i] || 1), k = Math.max(1, Math.min(K - 2, 1 + Math.floor(f * (K - 2))));
      for (const i of e.v) { n[k]++; for (let c = 0; c < 4; c++) if (m.W[i * 4 + c]) add(k, m.J[i * 4 + c], m.W[i * 4 + c], m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); }
    }
    const line = slices.map((s, k) => [...s].flatMap(([j, t]) => [j, ...t.map((x) => x / n[k])])).filter((s, k) => n[k]);
    if (line.length > 1) out.push(line);
  }
  return out;
}
// The places of a line's points with the joints at Q, T.
export function placeLine(line, Q, T) {
  return line.map((s) => {
    let px = 0, py = 0, pz = 0;
    for (let k = 0; k < s.length; k += 5) {
      const j = s[k], x = s[k + 1], y = s[k + 2], z = s[k + 3], w = s[k + 4], a = Q[j * 4], b = Q[j * 4 + 1], e = Q[j * 4 + 2], r = Q[j * 4 + 3];
      const tx = 2 * (b * z - e * y), ty = 2 * (e * x - a * z), tz = 2 * (a * y - b * x);
      px += x + r * tx + b * tz - e * ty + w * T[j * 3]; py += y + r * ty + e * tx - a * tz + w * T[j * 3 + 1]; pz += z + r * tz + a * ty - b * tx + w * T[j * 3 + 2];
    }
    return [px, py, pz];
  });
}
export function lineLength(line, Q, T) { const p = placeLine(line, Q, T); let l = 0; for (let i = 1; i < p.length; i++) l += dist3(p[i], p[i - 1]); return l; }
export const lengthOf = (s, Q, T) => s.lines.reduce((t, l) => t + lineLength(l, Q, T), 0) / s.lines.length;
