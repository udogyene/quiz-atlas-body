// The closed heart's great vessels, as the opened heart has them: one surface where the drawing has tubes end to end, and
// off each other and the atria (heart-vessels.mjs). Changes public/organs.json:
//
//   npm run closed-heart        once, after build-organs.mjs, untangle.mjs and build-beat.mjs; then ONLY=organs npm run rig
//
// The aorta and the pulmonary trunk are the opened heart's own (public/inside-heart.json), carried on by the rest
// of the body's: the aorta down the chest and the belly, the left pulmonary artery to the lung. They stay the items
// they were: the aorta is made in one piece and then cut where its four parts met, so that both sides of a cut have the same
// corners and normals (`n` in the file).
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Vector3, Ray, DoubleSide } from 'three';
import { MeshoptEncoder } from 'meshoptimizer';
import { decodeLayer } from './overlaps.mjs';
import { MeshoptDecoder } from 'meshoptimizer';
import * as vessels from './heart-vessels.mjs';

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public'), FILE = path.join(PUBLIC, 'organs.json');
const V = (x, y, z) => new Vector3(x, y, z), { count, tidy, joined, stitched, rounder, ends, middle } = vessels;
const records = JSON.parse(readFileSync(FILE, 'utf8')), [head] = records;
if (head.vessels) { console.log('organs.json: done already'); process.exit(0); }
const body = decodeLayer(records, 'organs'), heart = decodeLayer(JSON.parse(readFileSync(path.join(PUBLIC, 'inside-heart.json'), 'utf8')).map((r, i) => (i ? r : { bbox: r.bbox })), 'heart').filter((p) => p.kind !== 'cut');
const one = (list, base) => tidy(joined(list.filter((p) => p.base === base))), show = (...x) => { if (process.env.SHOW) console.log(...x); };
const close = (list) => { let m = joined(list); for (const by of [0.5, 1, 2.4]) m = stitched(m, by); return m; }; // (the closest first)
const facing = (m, l) => { // which way out an open end looks
  const c = middle(m, l), n = V(0, 0, 0), p = (i) => V(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]).sub(c);
  l.forEach((a, i) => n.add(p(a).cross(p(l[(i + 1) % l.length]))));
  let all = V(0, 0, 0); for (let i = 0; i < count(m); i++) all.add(p(i));
  return n.normalize().dot(all) > 0 ? n.negate() : n;
};
const endAt = (m, x, y, z) => ends(m).map((l) => ({ l, c: middle(m, l) })).sort((a, b) => a.c.distanceTo(V(x, y, z)) - b.c.distanceTo(V(x, y, z)))[0];

// ---------------------------------------------------------------- the aorta, from the heart to the pelvis
const parts = ['ascending aorta', 'aortic arch', 'thoracic aorta', 'abdominal aorta'], drawn = parts.map((b) => one(body, b));
const seams = drawn.slice(0, 3).map((m, i) => { // where one part ends on the next
  let best = null;
  for (const a of ends(m)) for (const b of ends(drawn[i + 1])) { const p = middle(m, a), q = middle(drawn[i + 1], b), d = p.distanceTo(q); if (!best || d < best.d) best = { d, c: p.clone().add(q).multiplyScalar(0.5), n: facing(m, a), r: Math.max(...a.map((k) => V(...m.pos.slice(k * 3, k * 3 + 3)).distanceTo(p))) }; }
  return best;
});
const upper = one(heart, 'aorta');
let aorta = close([upper, rounder(drawn[2], 6, 0), rounder(drawn[3], 6, 0)]);
show('aorta: seams', seams.map((s) => `${s.d.toFixed(1)} mm at ${s.c.toArray().map(Math.round)}`).join('; '), '| ends', ends(aorta).map((l) => l.length).join(), '| pieces', vessels.pieces(aorta).length);
aorta = vessels.evened(aorta, (p) => Math.max(...seams.slice(1).map((s) => vessels.smooth(9, 2, p.distanceTo(s.c) - s.r))), 6);

// ---------------------------------------------------------------- the pulmonary arteries
// (The left one was moved with the lung it lies in (keep-in.mjs), and came out pressed flat at its bend, 2 mm by area where it was
// 6. So it is the opened heart's to its end, then the body's own from beyond the flat stretch, and a new tube between them.)
const trunk0 = one(heart, 'pulmonary trunk'), left = vessels.pieces(one(body, 'pulmonary arteries')).find((m) => endAt(m, 83, -71, 1216).c.distanceTo(V(83, -71, 1216)) < 5);
const far = vessels.coarser(vessels.beyond(rounder(left, 4, 2), V(74, -67, 1239), V(7, -5, -19).normalize()), () => 1.6);
let trunk = vessels.bridged(trunk0, far);
trunk = close([vessels.finer(trunk, () => 5)]);
show('pulmonary arteries: ends', ends(trunk).map((l) => l.length).join(), '| pieces', vessels.pieces(trunk).length);
vessels.evened(trunk, (p) => vessels.smooth(26, 14, p.distanceTo(V(69, -65, 1248))), 10);

// ---------------------------------------------------------------- the veins, on this heart's atria
const RA = one(body, 'right atrium'), LA = one(body, 'left atrium');
const upperCava = vessels.onRim(vessels.rimOf(RA, ...vessels.OPENINGS.upperCava, 0), [rounder(one(body, 'superior vena cava'))], { foot: 1, lap: 0.25 });
const lowerCava = vessels.onRim(vessels.rimOf(RA, ...vessels.OPENINGS.lowerCava, 0), [rounder(close([one(body, 'inferior vena cava')]))], { foot: 1, lap: 0.25 });
const lungVeins = vessels.lungVeins(one(body, 'pulmonary veins'), LA);

// ---------------------------------------------------------------- off each other
const A = vessels.outletOf(heart.find((p) => p.base === 'aortic valve'), middle(upper, [...Array(count(upper)).keys()])), B = vessels.outletOf(heart.find((p) => p.base === 'pulmonary valve'), middle(trunk0, [...Array(count(trunk0)).keys()]));
const made = new Map([['pulmonary arteries', trunk], ['superior vena cava', upperCava], ['inferior vena cava', lowerCava], ['pulmonary veins', lungVeins]]);
const walls = ['right atrium', 'left atrium', 'right ventricle', 'left ventricle'].map((b) => { const p = body.find((q) => q.base === b); return { base: b, pos: [...p.pos], idx: [...p.idx], push: /atrium/.test(b) ? undefined : () => 0 }; });
const soft = [...walls, ...['superior vena cava', 'inferior vena cava', 'pulmonary veins'].map((b) => ({ base: b, pos: made.get(b).pos, idx: made.get(b).idx, tube: true }))];
const r = vessels.apart(soft, [vessels.solidOf(upper), vessels.solidOf(trunk)], { clear: 0.6, reach: 14, hold: (v) => Math.min(vessels.offRoot(A, v, -10, -2), vessels.offRoot(B, v, -8, 2)) });
show('atria and veins inside the arteries by', r.first.toFixed(1), 'mm (with the room to be left), now', r.left.toFixed(2), 'after', r.rounds, 'rounds; moved by up to', soft.map((s, i) => `${s.base} ${r.moved[i].toFixed(1)}`).join(', '));
for (const w of walls) made.set(w.base, w);
// The aorta on its way down lies against the back of the left atrium, and in the drawing 7 mm inside it. It goes round as far as the
// spine, the gullet and the nerves beside it let it; what is left, the atrium gives way.
const others = [...body, ...['skeleton', 'nerves'].flatMap((n) => decodeLayer(JSON.parse(readFileSync(path.join(PUBLIC, n + '.json'), 'utf8')), n))].filter((p) => !/lung|atrium|ventricle|aort|vena cava|^pulmonary|thymus|liver|^skin/.test(p.base));
const down = vessels.pieces(aorta)[0], beside = vessels.tree(down), hit = {}, corners = (list, y = -Infinity) => list.flatMap((p) => Array.from({ length: p.pos.length / 3 }, (_, i) => V(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2])).filter((v) => v.y > y && v.z > 1160 && v.z < 1300 && beside.closestPointToPoint(v, hit, 0, 16)));
const inThem = vessels.solidOf(down), stiff = corners(others).filter((v) => { const d = inThem.deep(v, 20); return !d || d.by < 0.3; }), back = walls.find((w) => w.base === 'left atrium');
const b = vessels.bent(down, corners([back], -90), { also: stiff, hold: (v) => vessels.smooth(1303, 1285, v.z) * vessels.smooth(1150, 1180, v.z) * vessels.smooth(-105, -95, v.y) });
show('aorta behind the left atrium: moved by up to', b.most.toFixed(1), 'mm; the atrium still', b.left.toFixed(1), 'in, the rest', b.rest.toFixed(1), 'after', b.rounds, 'rounds;', stiff.length, 'corners beside it');
{
  const go = vessels.apart(soft, [vessels.solidOf(down)], { clear: 0.4, reach: 14, hold: (v) => vessels.smooth(-102, -92, v.y) });
  show('left atrium off it by', go.first.toFixed(1), 'mm, now', go.left.toFixed(2), 'after', go.rounds, 'rounds; moved by up to', soft.map((s, i) => `${s.base} ${go.moved[i].toFixed(1)}`).filter((x) => !/ 0\.0$/.test(x)).join(', '));
}
aorta = down;
{ // and the lower vena cava beside the aorta in the belly
  const go = vessels.apart([{ pos: lowerCava.pos, idx: lowerCava.idx, tube: true }], [vessels.solidOf(aorta)], { clear: 0.3, reach: 14, hold: (v) => vessels.smooth(1180, 1160, v.z) });
  show('lower vena cava off the aorta by', go.first.toFixed(1), 'mm, now', go.left.toFixed(2), 'after', go.rounds, 'rounds; moved by up to', go.most.toFixed(1));
}
// The lung beside it makes room, with what lies in it.
{
  const lobes = body.filter((p) => /lobe of lung/.test(p.base) && beside.closestPointToPoint(V(...p.pos.slice(0, 3)), hit).distance < 200).map((p) => ({ i: p.i, base: p.name, pos: [...p.pos], idx: [...p.idx] }));
  const inLung = body.filter((p) => p.base === 'bronchi').map((p) => ({ i: p.i, base: p.name, pos: [...p.pos], idx: [...p.idx], push: () => 0 }));
  const list = [...lobes, ...inLung, { base: 'pulmonary arteries', pos: trunk.pos, idx: trunk.idx, push: () => 0 }, { base: 'pulmonary veins', pos: lungVeins.pos, idx: lungVeins.idx, push: () => 0 }];
  const go = vessels.apart(list, [vessels.solidOf(aorta)], { clear: 0.2, reach: 16, hold: (v) => (v.x > 0 && v.y > -100 && v.z < 1300 ? 1 : 0) });
  show('lungs off the aorta by', go.first.toFixed(1), 'mm, now', go.left.toFixed(2), 'after', go.rounds, 'rounds; moved by up to', list.map((s, i) => `${s.base} ${go.moved[i].toFixed(1)}`).filter((x) => !/ 0\.0$/.test(x)).join(', '));
  list.forEach((s, i) => { if (s.i !== undefined && go.moved[i] > 1e-3) { s.whole = true; made.set(s.i, s); } });
}

// The trunk's root goes down inside the right ventricle's wall: where it comes out through it, it is drawn in.
{
  const wall = vessels.tree(walls.find((w) => w.base === 'right ventricle')), P = Array.from({ length: count(trunk) }, (_, i) => V(...trunk.pos.slice(i * 3, i * 3 + 3))), out = P.map((v) => {
    const d = v.clone().sub(B.mid), h = d.dot(B.up), o = B.mid.clone().addScaledVector(B.up, h), e = v.clone().sub(o), r = e.length();
    if (h > 14 || r > 24) return 0;
    const l = []; for (const x of wall.raycast(new Ray(o, e.normalize()), DoubleSide).map((q) => q.distance).filter((q) => q < 26).sort((a, b) => a - b)) if (!l.length || x - l.at(-1) > 0.15) l.push(x);
    return l.length > 1 ? Math.max(0, r - (l[1] - 0.5)) : 0;
  });
  show('pulmonary trunk: out through the right ventricle by', Math.max(...out).toFixed(1), 'mm at', out.filter((x) => x > 0.05).length, 'corners');
  P.forEach((v, i) => { let by = 0; out.forEach((x, j) => { if (x) by = Math.max(by, x * vessels.smooth(9, 0, P[j].distanceTo(v))); }); if (!by) return; const d = v.clone().sub(B.mid), h = d.dot(B.up), e = v.clone().sub(B.mid.clone().addScaledVector(B.up, h)); v.addScaledVector(e.normalize(), -by).toArray(trunk.pos, i * 3); });
}

// ---------------------------------------------------------------- the aorta's four parts again, and the file
const normals = (m) => { const n = Array.from({ length: count(m) }, () => V(0, 0, 0)), p = (i) => V(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); for (let t = 0; t < m.idx.length; t += 3) { const v = [0, 1, 2].map((k) => m.idx[t + k]), f = p(v[1]).sub(p(v[0])).cross(p(v[2]).sub(p(v[0]))); v.forEach((i) => n[i].add(f)); } return n.map((x) => x.normalize()); };
{
  const whole = vessels.divided(aorta, seams), n = normals(whole), near = drawn.map((m) => vessels.tree(m)), hit = {};
  for (const idx of whole.parts) {
    const on = near.map(() => 0);
    for (let t = 0; t < idx.length; t += 9) { const p = V(...whole.pos.slice(idx[t] * 3, idx[t] * 3 + 3)), d = near.map((x) => x.closestPointToPoint(p, hit).distance); on[d.indexOf(Math.min(...d))]++; }
    const base = parts[on.indexOf(Math.max(...on))], used = [...new Set(idx)], at = new Map(used.map((v, i) => [v, i]));
    if (made.has(base)) throw new Error('two pieces for ' + base);
    made.set(base, { pos: used.flatMap((v) => whole.pos.slice(v * 3, v * 3 + 3)), idx: idx.map((v) => at.get(v)), nor: used.flatMap((v) => n[v].toArray()) });
  }
}
const [x0, y0, z0, x1, y1, z1] = head.bbox, box = [x0, y0, z0], ext = [x1 - x0, y1 - y0, z1 - z0], b64 = (u) => Buffer.from(u).toString('base64');
for (const [base, full] of made) {
  // (Thinned, with the normals of the full shape, so that the larger faces do not show.)
  const m = walls.includes(full) || full.whole ? full : vessels.fewer(full.nor ? full : { ...full, nor: normals(full).flatMap((v) => v.toArray()) }, 0.12);
  const rec = typeof base === 'number' ? records[base + 1] : records.find((q) => q.base === base), was = rec.vn, n = count(m), q = new Uint16Array(n * 4), idx = new Uint16Array(m.idx);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) q[i * 4 + k] = Math.round(((m.pos[i * 3 + k] - box[k]) / ext[k]) * 65535);
  Object.assign(rec, { vn: n, v: b64(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(q.buffer), n, 8)), in: idx.length, iw: 2, i: b64(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(idx.buffer), idx.length, 2)) });
  if (m.nor) { // (mesh-pack.mjs, `pack`)
    const o = new Int16Array(n * 2);
    for (let i = 0; i < n; i++) { let [x, y, z] = m.nor.slice(i * 3, i * 3 + 3); const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; z /= l; if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]; o[i * 2] = Math.round(x * 1023); o[i * 2 + 1] = Math.round(y * 1023); }
    rec.n = b64(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(o.buffer), n, 4));
  }
  show(`  ${rec.name}: ${was} corners, now ${n}`);
}
head.vessels = true;
const json = '[' + records.map((x) => JSON.stringify(x)).join(',\n') + ']\n';
writeFileSync(FILE, json);
console.log(`organs.json: ${(json.length / 1024).toFixed(0)} KB`);
