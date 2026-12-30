// The inside of an organ, with its internal structure and parts in more detail. From an organ's panel, or by pinching
// on into it, the view goes in: the rest of the body fades away, and the organ's front turns to
// glass over its cut-open inside, whose parts are then what a tap tells about.
//
// This module holds the opened organ: its meshes (public/inside-<organ>.json, fetched when it is
// first opened; build/build-inside.mjs), in a three.js scene of their own, how they are drawn and
// what a ray meets there. The names and texts are in inside-parts.js. scene.js has the camera,
// the gestures and the way in and out, and draws through `draw` here while an organ is open.
//
// Going in and out is one picture fading into another: the body as it is, and the opened organ
// where it lies in the body, seen by the same camera under the same light. Closed, the organ looks
// as it does in the body, so that it seems to stay while the rest goes. When it has gone, only the
// organ is drawn.
import {
  Scene, Group, Mesh, MeshStandardMaterial, MeshBasicMaterial, HemisphereLight, DirectionalLight, DoubleSide, Color, Matrix4,
  BufferAttribute, BufferGeometry, GreaterDepth, WebGLRenderTarget, HalfFloatType, ShaderMaterial, PlaneGeometry, OrthographicCamera, Vector2, Vector3, Quaternion
} from 'three';

import { aimEyes, eyeMaterial, paintEye } from './eyes.js';
import { createClock, createMotion, shiftsAt } from './motion.js';
import { createFlow } from './flow.js';
import { createAirways } from './airways.js';
import { createCloseUp } from './closeup.js';
import { breath as breathing } from './breath.js';

const clamp01 = (t) => Math.min(1, Math.max(0, t));
const ease = (t) => t * t * (3 - 2 * t);

// A front part (`front` in the file) is solid when the organ is closed and glass when it is open:
// nearly clear face-on, clearer still than the glass of the skeleton, and marked at its edges.
// `glass` is shared by all of them: 0 solid, 1 glass. Only the nearest surface of the front is
// drawn (its depth is laid down first), so that glass over glass does not cloud what is inside.
// `paint`: an eye's surface (eyes.js), and how much of a pick's colour goes over it.
function frontMaterial(color, glass, face, edge, paint) {
  const mat = new MeshStandardMaterial({ color, roughness: 0.5, metalness: 0, side: DoubleSide, transparent: true }); // (as rough as the rest: closed, the two are one surface)
  mat.onBeforeCompile = (shader) => {
    if (paint) paintEye(shader, ...paint);
    shader.uniforms.glass = glass;
    shader.uniforms.glassFace = { value: new Vector2(face, edge) };
    shader.fragmentShader = 'uniform float glass;\nuniform vec2 glassFace;\n' + shader.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float rim = 1.0 - abs( dot( normalize( normal ), normalize( vViewPosition ) ) );
      gl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( 1.0, 0.9, 0.86 ), 0.55 * glass );
      gl_FragColor.a = mix( 1.0, mix( glassFace.x, glassFace.y, rim * rim ), glass );`);
  };
  mat.customProgramCacheKey = () => 'front' + (paint || '');
  return mat;
}
// A part that is clear by nature (the cornea, the lens, the vitreous): seen through whether the
// organ is open or closed, shiny, marked at its edges; its front half fainter once open.
function clearMaterial(color, glass, face, edge, front, dull) {
  const mat = new MeshStandardMaterial({ color, roughness: dull ? 1 : 0.12, metalness: dull === 'black' ? 1 : 0, side: DoubleSide, transparent: true, depthWrite: false });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.glass = glass;
    shader.uniforms.glassFace = { value: new Vector2(face, edge) };
    shader.fragmentShader = 'uniform float glass;\nuniform vec2 glassFace;\n' + shader.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float rim = 1.0 - abs( dot( normalize( normal ), normalize( vViewPosition ) ) );
      gl_FragColor.a = mix( glassFace.x, glassFace.y, rim * rim );
      gl_FragColor.a = max( gl_FragColor.a, smoothstep( 0.75, 1.0, min( gl_FragColor.r, gl_FragColor.b ) ) * 0.9 )${front === 'cut' ? ' * glass' : front ? ' * mix( 1.0, 0.4, glass )' : ''};`);
  };
  mat.customProgramCacheKey = () => 'clear' + (front || '');
  return mat;
}

// A part from another heart than the rest (`film`: the front flap of the mitral valve): a thin film, so that what lies behind it, the opening itself, is seen as well.
function filmMaterial(color, picked) {
  const mat = new MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, side: DoubleSide, transparent: true, depthWrite: false });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.filmFace = { value: new Vector2(picked ? 0.45 : 0.4, 0.94) };
    shader.fragmentShader = 'uniform vec2 filmFace;\n' + shader.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float rim = 1.0 - abs( dot( normalize( normal ), normalize( vViewPosition ) ) );
      gl_FragColor.a = mix( filmFace.x, filmFace.y, rim * rim );`);
  };
  mat.customProgramCacheKey = () => 'film';
  return mat;
}

// The turn and shift that carry the organ from where it lies in the standing body to where it lies
// now: the best fit between its meshes' standing vertices and the ones they have (a body pose
// bends the chest a little, and an opened organ is moved as one piece). Standing, it is nothing.
export function placeOf(meshes) {
  const out = new Matrix4();
  const A = [], B = [];
  for (const m of meshes) {
    const rest = m.userData.part.rest, now = m.geometry.attributes.position.array;
    if (!rest || !m.userData.pose) continue;
    for (let i = 0; i < now.length; i += 3 * Math.max(1, Math.floor(now.length / 900))) {
      A.push(new Vector3(rest.pos[i], rest.pos[i + 1], rest.pos[i + 2]));
      B.push(new Vector3(now[i], now[i + 1], now[i + 2]));
    }
  }
  if (!A.length) return out;
  const mean = (l) => l.reduce((s, v) => s.add(v), new Vector3()).divideScalar(l.length);
  const a0 = mean(A), b0 = mean(B);
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  A.forEach((a, i) => { const p = a.clone().sub(a0).toArray(), q = B[i].clone().sub(b0).toArray(); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) S[r][c] += p[r] * q[c]; });
  // Horn's method: the turn is the leading eigenvector of this matrix, found by applying it over
  // and over (made positive first, so that the leading one is the largest).
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S;
  const N = [[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz], [zx - xz, xy + yx, yy - xx - zz, yz + zy], [xy - yx, zx + xz, yz + zy, zz - xx - yy]];
  const up = N.reduce((s, r) => Math.max(s, r.reduce((t, x) => t + Math.abs(x), 0)), 0);
  let v = [1, 0.1, 0.2, 0.3];
  for (let k = 0; k < 200; k++) {
    const w = N.map((r, i) => r.reduce((s, x, j) => s + x * v[j], up * v[i]));
    const l = Math.hypot(...w);
    v = w.map((x) => x / l);
  }
  const q = new Quaternion(v[1], v[2], v[3], v[0]).normalize();
  return out.makeRotationFromQuaternion(q).setPosition(b0.sub(a0.applyQuaternion(q)));
}

// A cut leaves two pieces that meet edge to edge, and each piece's shading there would be worked out
// from its own side alone: closed, the organ would show the cut as a line. So where pieces share a
// point of the surface they share its normal too, the one the uncut surface had: the mean of the
// faces that meet there, each by its angle at the point, since the cut slices faces into slivers.
// `crease` (the cosine of an angle): faces that meet more sharply than that keep a sharp edge
// between them, as the turned solids of the eye have at their rims; without it only the points
// along the cut are changed. (Done once a file.)
export function mendNormals(parts, crease) {
  if (parts.mended) return;
  parts.mended = true;
  const list = parts.filter((p) => p.kind !== 'cut' && !p.smooth); // (`smooth`: the file has the uncut surface's normals)
  const at = new Map(); // a point of the surface -> the faces that meet there: normal, angle
  const faces = list.map(({ geometry: g }) => {
    const P = g.attributes.position.array, I = g.index.array, open = new Map(), edge = new Set();
    if (crease === undefined) {
      for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = I[t + k], b = I[t + ((k + 1) % 3)], e = a < b ? a * 65536 + b : b * 65536 + a; open.set(e, (open.get(e) || 0) + 1); }
      for (const [e, n] of open) if (n === 1) { edge.add(Math.floor(e / 65536)); edge.add(e % 65536); }
    }
    const key = (v) => P[v * 3] + ',' + P[v * 3 + 1] + ',' + P[v * 3 + 2];
    const normals = new Float32Array(I.length); // of each face
    const p = [new Vector3(), new Vector3(), new Vector3()], u = new Vector3(), w = new Vector3();
    for (let t = 0; t < I.length; t += 3) {
      for (let k = 0; k < 3; k++) p[k].fromArray(P, I[t + k] * 3);
      const n = u.subVectors(p[1], p[0]).cross(w.subVectors(p[2], p[0])).normalize();
      n.toArray(normals, t);
      for (let k = 0; k < 3; k++) {
        const v = I[t + k];
        if (crease === undefined && !edge.has(v)) continue;
        const angle = u.subVectors(p[(k + 1) % 3], p[k]).angleTo(w.subVectors(p[(k + 2) % 3], p[k]));
        const q = key(v), all = at.get(q);
        const f = [normals[t], normals[t + 1], normals[t + 2], angle || 0];
        if (all) all.push(f); else at.set(q, [f]);
      }
    }
    return { key, normals, edge };
  });
  const mean = (all, n) => { const s = [0, 0, 0]; for (const f of all) if (!n || f[0] * n[0] + f[1] * n[1] + f[2] * n[2] > crease) for (let k = 0; k < 3; k++) s[k] += f[k] * f[3]; const l = Math.hypot(...s); return l > 1e-9 ? s.map((x) => x / l) : null; };
  list.forEach((part, i) => {
    const { key, normals, edge } = faces[i], g = part.geometry;
    if (crease === undefined) {
      const N = g.attributes.normal;
      for (const v of edge) { const m = mean(at.get(key(v))); if (m) N.setXYZ(v, ...m); }
      N.needsUpdate = true;
      return;
    }
    // a vertex for each side of a sharp edge
    const P = g.attributes.position.array, I = g.index.array, made = new Map(), pos = [], nor = [], idx = new Uint32Array(I.length);
    for (let c = 0; c < I.length; c++) {
      const v = I[c], t = c - (c % 3), n = [normals[t], normals[t + 1], normals[t + 2]], m = mean(at.get(key(v)), n) || n;
      const q = v + ',' + m.map((x) => x.toFixed(3));
      if (!made.has(q)) { made.set(q, pos.length / 3); pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); nor.push(...m); }
      idx[c] = made.get(q);
    }
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
    g.setIndex(new BufferAttribute(idx, 1));
  });
}

// `parts`: the decoded file; `organ`: its entry in inside-parts.js; `marks`: the colour of a pick.
// `whole`: the body's own mesh of it, for an organ that is shown as that when it is closed (`asIs`).
// `fine`: the lungs' finer airways (airways.js), where the organ has them and they have come.
export function createInside({ parts, organ, place, renderer, camera, pick, whole, fine }) {
  const scene = new Scene();
  scene.background = renderer.getClearColor(new Color()).clone();
  scene.add(new HemisphereLight(0xeef2ff, 0x4a4d57, 1.7)); // the same light as the body's
  const rider = new Group(); // rides with the camera, as the body's lamp does
  const lamp = new DirectionalLight(0xfff6e8, 1.6);
  lamp.position.set(0.45, 0.7, 1);
  lamp.target.position.set(0, 0, -1);
  rider.add(lamp, lamp.target);
  rider.matrixAutoUpdate = false;
  const body = new Group();
  body.applyMatrix4(place);
  scene.add(rider, body);

  const glass = { value: 0 };
  // What flows through the organ (flow.js), when that is switched on: 0 off, 1 on. Then the vessels that run
  // on out of it (`outer`) are glass too, so that what runs in them shows.
  const flowing = { value: 0 };
  let runs = false; // it is on, or going on or off
  const depthOnly = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide, transparent: true });
  const cache = new Map();
  // A mesh's material: its part's tint, paler where it is cut, or the colour of a pick.
  function material(mesh, picked) {
    const u = mesh.userData;
    const tube = runs && !picked && !!u.item.outer; // a vessel the flow is seen through
    const key = [picked ? 'pick' : u.item.tint, u.cut, u.film, u.front, u.item.vessel, u.item.glass, u.item.clear, u.item.paint, tube].join();
    if (!cache.has(key)) {
      const color = new Color(picked ? pick : u.item.tint);
      if (u.cut) color.lerp(new Color(0xf2b9a6), picked ? 0.25 : organ.pale === undefined ? 0.42 : organ.pale);
      const [face, edge] = picked ? [0.24, 0.8] : u.item.glass || (u.item.vessel ? [0.12, 0.4] : [0.03, 0.42]);
      const paint = u.item.paint && !u.cut ? [u.item.paint, picked ? 0.65 : 0] : null;
      let m;
      if (u.item.clear) m = clearMaterial(color, glass, ...(picked ? [Math.max(0.3, u.item.clear[0]), 0.8] : u.item.clear), u.cut ? 'cut' : u.front, u.item.dull);
      else if (u.film) m = filmMaterial(color, picked);
      else if (u.front) m = frontMaterial(color, glass, face, edge, paint);
      else if (tube) { m = frontMaterial(color, flowing, 0.2, 0.7); m.depthWrite = false; } // (both its walls show, the far one through the near one)
      else {
        m = new MeshStandardMaterial({ color, roughness: u.cut ? 0.75 : 0.5, metalness: 0, side: DoubleSide });
        if (paint) { m.onBeforeCompile = (shader) => paintEye(shader, ...paint); m.customProgramCacheKey = () => 'paint' + paint; }
      }
      if (picked) m.emissive.set(0x5a3c00);
      cache.set(key, m);
    }
    return cache.get(key);
  }
  mendNormals(parts, organ.crease);
  const items = organ.parts.map((p) => ({ ...p, layer: 'organs', inside: true, dot: '#' + new Color(p.tint).getHexString(), meshes: [] }));
  const meshes = [];
  for (const part of parts) {
    const item = items.find((it) => it.base === part.base);
    if (!item) { console.warn('inside: no part ' + part.base); continue; }
    const mesh = new Mesh(part.geometry);
    mesh.userData = { part, item, cut: part.kind === 'cut', front: !!part.front, film: part.film };
    if (item.paint && part.at && !part.geometry.attributes.eye) { // where each vertex is in the eye, in mm
      const p = part.geometry.attributes.position, e = new Float32Array(p.count * 3);
      for (let i = 0; i < e.length; i++) e[i] = (p.array[i] - part.at[i % 3]) * 1000;
      part.geometry.setAttribute('eye', new BufferAttribute(e, 3));
    }
    mesh.material = material(mesh, false);
    // (What is clear inside is drawn before the front's depth is laid down, which would hide it; the
    // front's own clear parts after it.)
    // (See `settle`: closed, both halves are drawn together, as the one thing they then are.)
    if (part.film) mesh.renderOrder = 0.6;
    else if (item.clear) mesh.renderOrder = part.front ? 3 : 0.5;
    else if (mesh.userData.front) {
      const under = new Mesh(part.geometry, depthOnly);
      under.renderOrder = 1;
      under.userData.of = mesh;
      mesh.renderOrder = 2;
      body.add(under);
    }
    item.meshes.push(mesh);
    meshes.push(mesh);
    body.add(mesh);
  }
  // An organ that moves (motion.js): what is drawn of a part more than once moves as one.
  const motion = organ.motion && parts.motion ? createMotion(meshes, organ.motion) : null;
  const follow = (copy, mesh) => { if (motion) copy.morphTargetInfluences = mesh.morphTargetInfluences; return copy; };
  for (const m of body.children) if (m.userData.of) follow(m, m.userData.of);
  const flow = motion && parts.flow && organ.flow ? createFlow({ flow: parts.flow, shifts: shiftsAt(parts.motion), course: organ.motion, look: organ.flow, parent: body }) : null;

  // The finer airways: drawn by how near the view is, and told about branch by branch (airways.js).
  const airways = fine ? createAirways({ tree: fine, pick, tints: fine.parts.map((base) => (organ.parts.find((x) => x.base === base) || {}).tint) }) : null;
  if (airways) body.add(airways.group);
  const figures = (list) => list.map(([label, value]) => ({ label, value }));
  let twig = null; // the item of the branch last asked about
  const twigItem = (i) => (twig && twig.fine === i ? twig : (twig = { id: 'in:airway', fine: i, ...airways.about(i), layer: 'organs', inside: true, dot: '#c4a68a', meshes: [] }, twig.stats = figures(twig.stats), twig));
  // What the airways lead to, close up (closeup.js): one model, which stands at the end of the drawn branch that the
  // view is nearest to, once the view is near enough, and grows out of it as the view comes on, while the lungs go dark.
  // (`leads`: the button's words on a part from which the way goes on, to what the model itself leads to: `further`.)
  const small = Object.fromEntries((organ.small || []).map((p) => [p.base, { ...p, layer: 'organs', inside: true, close: true, leads: parts.further && !p.last ? organ.onward : null, dot: '#' + new Color(p.tint).getHexString(), meshes: [] }]));
  const close = airways && parts.close ? createCloseUp({ model: parts.close, further: parts.further || null, items: small, pick, renderer, course: organ.breathes ? breathing : null }) : null;
  // What the models do as the lungs breathe (breathing.js), and its clock: it waits for play, and there is something to play once they stand.
  const breath = close && close.breathing ? createClock(breathing) : null;
  const SEEN = [0.14, 0.07]; // metres from the eye to what it looks at: the model begins to show, and is whole
  const near = { tip: -1, shown: 0, pinned: false, last: 0 };
  const inv = new Matrix4(), spot3 = new Vector3(), eye3 = new Vector3(), way3 = new Vector3(), up3 = new Vector3();
  const local = (p, out) => out.copy(p).applyMatrix4(inv.copy(body.matrixWorld).invert());
  // The branch that leads to the model, drawn with it: it narrows to the model's width and winds its muscle as the
  // model does, and over its last stretch the model's own skin is carried back along it (so, anew whenever the model
  // is turned).
  const UNDER = 0.00003; // (the branch's own end lies that far under the model's skin, which is drawn on along it)
  const led = () => { close.attach(airways.lead(near.tip, close.wide - UNDER, close.tones, close.ribbons())); close.lengthen(airways.curve(near.tip, close.wide - UNDER)); };
  function stand(tip) {
    near.tip = tip;
    if (breath) close.breathing.prepare(); // (worked out beside everything else, once)
    close.place(airways.end(tip), airways.endWay(tip), local(camera.position, eye3).sub(airways.end(tip)));
    led();
  }
  // Each frame: `aim` is the view (tx, ty, tz the point looked at, dist how far the eye is from it). True while it changes.
  function tend(aim) {
    const now = performance.now(), dt = Math.min(100, now - (near.last || now)); near.last = now;
    const focus = local(spot3.set(aim.tx, aim.ty, aim.tz), spot3);
    let want = near.tip;
    // (The view has left the model when that is out of the picture, not as soon as something else is in the middle of it.)
    const left = near.tip < 0 || close.middle().distanceTo(focus) > Math.max(close.radius * 1.4, close.radius + aim.dist * 0.3);
    if (near.pinned && near.tip >= 0) {
      if (near.shown >= 1 && left) near.pinned = false;
    } else if (left) want = aim.dist < SEEN[0] ? airways.tipNear(focus, false, 0.012) : -1;
    // (One gives way before another stands: it follows the zoom as it grows, and goes quickly.)
    if (near.shown <= 0 && want !== near.tip) { if (want >= 0) stand(want); else near.tip = -1; }
    const goal = want === near.tip && want >= 0 ? ease(clamp01((SEEN[0] - aim.dist) / (SEEN[0] - SEEN[1]))) : 0, before = near.shown;
    near.shown = goal >= near.shown ? Math.min(goal, near.shown + dt / 300) : Math.max(goal, near.shown - dt / 200);
    close.set(near.shown);
    airways.hold(near.shown > 0.001 ? near.tip : -1, near.shown);
    return near.shown !== before || near.shown !== goal || want !== near.tip;
  }

  // The eye, closed, is the eye the body shows, whole and uncut (eyes.js); it fades as the model
  // under it opens. (Of its mesh of two eyes, the left one: the first half of its faces.)
  let cover = null;
  const covers = [];
  if (organ.asIs && whole) {
    const g = new BufferGeometry();
    for (const k of ['position', 'normal', 'eye']) g.setAttribute(k, whole.geometry.attributes[k]);
    g.setIndex(new BufferAttribute(whole.geometry.index.array.slice(0, whole.geometry.index.count / 2), 1));
    g.userData.marks = whole.geometry.userData.marks;
    for (const mark of [null, { color: new Color(pick), emissive: new Color(0x5a3c00) }]) {
      const m = eyeMaterial(mark);
      Object.assign(m, { transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      covers.push(m);
    }
    cover = new Mesh(g, covers[0]);
    cover.renderOrder = 4;
    cover.onBeforeRender = aimEyes;
    scene.add(cover); // (its vertices are where the body's pose has them)
  }
  // (Always near enough in view; and `prepare` has to reach every one of them.)
  scene.traverse((o) => { o.frustumCulled = false; });
  scene.updateMatrixWorld(true);

  // The part picked also shows faintly through what is in front of it, so that it can be found.
  const through = new MeshBasicMaterial({ color: pick, transparent: true, opacity: 0.2, depthFunc: GreaterDepth, depthWrite: false });
  const spot = new Group();
  body.add(spot);
  let selected = null;
  function select(item) {
    spot.clear();
    if (item) for (const m of item.meshes) if (!m.userData.front) { const copy = follow(new Mesh(m.geometry, through), m); copy.renderOrder = 5; spot.add(copy); }
    for (const it of [selected, item]) if (it) for (const m of it.meshes) { m.material = material(m, it === item); if (it.outer) m.renderOrder = runs && it !== item ? 0.9 : 0; }
    selected = item;
    if (airways) airways.select(item && item.fine !== undefined ? item.fine : null);
    if (close) close.select(item && item.close ? item : null);
    settle();
  }

  // ---------------------------------------------------------------- opening and closing
  // Two things move, each from where it is to where it is going: `shown`, how far the body has
  // given way to the organ, and `open`, how far the front has turned to glass.
  const state = { shown: 0, open: 0, flow: 0 }; // (`flow`: how far what flows through it is switched on)
  const moves = {}; // name -> { from, to, wait, ms, t }
  const go = (name, to, ms, wait = 0) => {
    if (ms <= 0) { delete moves[name]; state[name] = to; } else moves[name] = { from: state[name], to, ms, wait, t: 0 };
  };
  // What changes once the front is quite closed: the cut faces are inside and need no drawing; the
  // clear parts' halves are drawn in one go; and a pick's faint copy, meant for what lies behind
  // other things, does not mark the back half of a part whose front half is in plain view.
  let shut = null;
  const covering = () => state.open < 1 && !(selected && !['sclera', 'optic nerve'].includes(selected.base));
  function settle() {
    shut = state.open <= 0;
    for (const m of meshes) {
      const u = m.userData;
      if (u.cut) m.visible = !shut;
      if (u.item.clear && !u.front) m.renderOrder = shut ? 3 : 0.5;
    }
    if (cover) {
      // (A part that the whole eye cannot show picked, the iris say, is shown on the model.)
      cover.visible = covering();
      cover.material = covers[selected && selected.base === 'sclera' ? 1 : 0];
      for (const m of body.children) if (m.isMesh) m.visible = shut && cover.visible ? !!(m.userData.item && m.userData.item.outer) : !(m.userData.cut && shut);
    }
    spot.visible = !shut || !selected || !!selected.deep || !selected.meshes.some((m) => m.userData.front);
  }
  function step(dt) {
    let moving = false;
    for (const [name, m] of Object.entries(moves)) {
      m.t += dt;
      const t = clamp01((m.t - m.wait) / m.ms);
      state[name] = m.from + (m.to - m.from) * ease(t);
      if (t >= 1) { state[name] = m.to; delete moves[name]; }
      moving = true;
    }
    glass.value = state.open;
    flowing.value = state.flow;
    if (runs !== state.flow > 0) {
      runs = state.flow > 0;
      // (drawn after what is solid and before the front's depth is laid down, like what is clear inside)
      for (const m of meshes) if (m.userData.item.outer) { m.material = material(m, m.userData.item === selected); m.renderOrder = runs && m.userData.item !== selected ? 0.9 : 0; }
    }
    if (cover) for (const m of covers) m.opacity = 1 - state.open;
    if (cover) cover.visible = covering();
    if (shut !== state.open <= 0) settle();
    return moving;
  }

  // ---------------------------------------------------------------- drawing
  let target = null; // the organ's picture while it fades in or out
  const sheet = new Scene();
  const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fade = new ShaderMaterial({
    uniforms: { picture: { value: null }, amount: { value: 0 } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: 'uniform sampler2D picture; uniform float amount; varying vec2 at; void main() { gl_FragColor = vec4( texture2D( picture, at ).rgb, 1.0 );\n#include <colorspace_fragment>\ngl_FragColor.a = amount; }',
    transparent: true, depthTest: false, depthWrite: false,
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), fade);
  quad.frustumCulled = false;
  sheet.add(quad);
  const size = new Vector2();
  function sizeTarget(tiny) {
    renderer.getDrawingBufferSize(size);
    if (tiny) size.set(1, 1);
    if (target && target.width === size.x && target.height === size.y) return;
    if (target) target.dispose();
    target = new WebGLRenderTarget(size.x, size.y, { type: HalfFloatType, samples: 4 });
  }
  // Makes everything ready that the way in will draw, before anything moves: the graphics card
  // builds a program for each kind of surface, one for the picture that fades in and another for
  // the screen, and takes in the meshes. Left to the first frame that needs them, each of these
  // stopped the zoom for a moment (it started smoothly, stopped, then
  // jumped forward). `under`: the body's scene, drawn last, so that no trial is ever seen.
  const later = (ms = 0) => new Promise((ok) => { setTimeout(ok, ms); });
  let gone = false, drawn = false;
  async function prepare(under, programs) { // (`programs`: only those)
    rider.matrix.copy(camera.matrixWorld);
    rider.matrixWorldNeedsUpdate = true;
    const onto = (t, f) => { renderer.setRenderTarget(t); try { return f(); } finally { renderer.setRenderTarget(null); } };
    if (close) await close.warm(body.matrixWorld, camera); // (what only shows from close by has its programs built as well)
    if (gone) return;
    sizeTarget(programs);
    for (const picture of [true, false]) {
      await onto(picture ? target : null, () => renderer.compileAsync(scene, camera)); // (built beside the page's own work where the browser can)
      if (gone) return;
    }
    if (programs) return;
    drawn = true;
    for (const open of [0, 0.5]) for (const picture of [true, false]) {
      state.open = open;
      step(0);
      if (picture) sizeTarget();
      onto(picture ? target : null, () => renderer.render(scene, camera));
      if (picture) blend(0);
      state.open = 0;
      step(0);
      renderer.render(under, camera);
      await later();
      if (gone) return;
    }
    // The card works these off in its own time: the way in starts when it is done with them.
    const gl = renderer.getContext(), done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    for (let n = 0; done && n < 150 && !gone && gl.getSyncParameter(done, gl.SYNC_STATUS) !== gl.SIGNALED; n++) await later(10);
    if (done) gl.deleteSync(done);
  }
  function blend(amount) {
    fade.uniforms.picture.value = target.texture;
    fade.uniforms.amount.value = amount;
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(sheet, flat);
    renderer.autoClear = auto;
  }
  // Draws the frame: the organ alone, or, on the way in or out, over the body's `scene`.
  // (`aim`: the view, for what depends on how near it is. True if it has to be drawn again at once.)
  function draw(under, aim) {
    rider.matrix.copy(camera.matrixWorld);
    rider.matrixWorldNeedsUpdate = true;
    if (flow) flow.update(motion.phase, motion.speed.rate, motion.weights, state.flow);
    let again = false;
    if (airways) {
      body.updateWorldMatrix(true, false);
      if (aim && close) again = tend(aim);
      airways.update(camera, renderer.getDrawingBufferSize(size).y, aim ? aim.dist : 1, renderer.getPixelRatio());
    }
    if (state.shown >= 1) {
      if (target) { target.dispose(); target = null; }
      renderer.render(scene, camera);
      if (breath) close.breathing.update(breath, state.flow);
      if (close) close.draw(body.matrixWorld, camera, aim);
      return again;
    }
    renderer.render(under, camera);
    if (state.shown <= 0) return again;
    sizeTarget();
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    blend(state.shown);
    return again;
  }

  // What a ray meets: the first solid part, and the glass ones it went through on the way.
  function hits(ray) {
    const out = [], thin = airways && airways.hit(ray.ray);
    if (close && near.shown > 0.5) { // (the model is what is looked at: the lungs behind it are in the dark)
      const h = close.hit(ray);
      return h ? [{ item: h.item, part: 0, solid: true }] : [];
    }
    for (const h of ray.intersectObjects(motion ? motion.now() : meshes, false)) {
      const u = h.object.userData;
      if (thin && thin.distance < h.distance && !out.some((o) => o.item.fine !== undefined)) { out.push({ item: twigItem(thin.i), part: 0, solid: true }); if (!(u.front && state.open > 0.5)) break; }
      // (`through`: a part that a tap goes through though it is drawn: the vitreous fills the eye.)
      const see = (u.front && state.open > 0.5) || u.item.through || (u.item.clear && !u.item.firm && !u.cut);
      if (!out.some((o) => o.item === u.item)) out.push({ item: u.item, part: u.item.meshes.indexOf(u.of || h.object), solid: !see });
      if (!see) break;
    }
    if (thin && !out.some((o) => o.solid)) out.push({ item: twigItem(thin.i), part: 0, solid: true });
    return out.sort((a, b) => b.solid - a.solid);
  }

  // How near the eye may come to a point (in the scene's frame): to within a couple of millimetres where the model
  // stands, or will when the view that is on its way to it gets there, and to a few centimetres elsewhere in the lungs. Null: as near as to any opened organ.
  function closest(p) {
    if (!airways || !close) return null;
    if (near.tip >= 0 && (near.shown > 0 || near.pinned)) { const far = close.middle().distanceTo(local(p, spot3)) - close.radius; return far <= 0 ? close.nearest(local(p, spot3)) : Math.min(0.05, 0.0018 + far * 8); }
    const far = airways.tipNear(local(p, spot3), true, 0.012);
    return Math.min(0.05, 0.02 + far * 2.5);
  }
  // Whether the model stands and is what is looked at: the lungs behind it are only its background then, for a tap
  // (`hits`) and for a pinch alike.
  const stands = () => !!close && near.tip >= 0 && near.shown > 0.5;
  // What a pinch there is going to, in the scene's frame. While the model stands, always a piece of it: the one the ray
  // meets, or, in a gap or beside it, the one it passes nearest to; never a branch behind. Else a drawn branch, or null.
  function under(ray) {
    if (!airways) return null;
    if (stands()) { const h = close.hit(ray); return h ? h.point.clone() : close.beside(ray.ray); }
    const b = airways.hit(ray.ray, 3);
    return b ? ray.ray.at(b.distance, new Vector3()) : null;
  }
  // Where the view should go when it can come no nearer to the point `p` (in the scene's frame) it looks at: the end
  // of the nearest drawn branch, where the model will stand. Or null: there is none near, or the model stands already,
  // and the view stays at the piece of it that it has come to.
  function pull(p) {
    if (!airways || !close) return null;
    if (stands()) return null;
    const tip = airways.tipNear(local(p, spot3), false, 0.04);
    return tip < 0 ? null : airways.end(tip).applyMatrix4(body.matrixWorld);
  }
  // The way down from a branch (an item of the airways): the model is stood at the end of a last drawn branch that
  // it leads to, and stays there. And on from a part of the model (stage 2): to what the model itself leads to, the
  // alveoli at its end. (`item.stage`, with a branch: straight on to that.) Gives the way that branch ends, in the scene's frame, whether the model is newly stood there
  // (`fresh`), and the stage; `facing` then turns it to where the eye will be.
  function descend(item) {
    if (!airways || !close || !item) return null;
    let fresh = false, stage = 1;
    if (item.fine !== undefined) {
      const tip = airways.descend(item.fine, local(camera.position, eye3));
      if (item.stage) stage = item.stage;
      if (tip !== near.tip || near.shown <= 0) { near.shown = 0; stand(tip); fresh = true; } // (while it is not to be seen, it can be turned)
      near.pinned = true;
    } else if (item.close && near.tip >= 0) { if (item.leads) stage = 2; near.pinned = true; } else return null;
    return { way: airways.endWay(near.tip).transformDirection(body.matrixWorld), fresh, stage };
  }
  // The model, turned so that its fork lies open to an eye that way off (`toEye`, a direction in the scene's frame;
  // without, as it stands): what is flown to (stage 1 the bronchiole with what hangs on it, 2 the alveoli), as a middle,
  // the corners of a box and balls, in the scene's frame; and whether the way leads on from there.
  function facing(toEye, stage = 1) {
    if (toEye) { close.place(airways.end(near.tip), airways.endWay(near.tip), way3.copy(toEye).transformDirection(inv.copy(body.matrixWorld).invert())); led(); }
    const b = close.frame(stage), scale = body.matrixWorld.getMaxScaleOnAxis();
    return { at: b.at.applyMatrix4(body.matrixWorld), corners: b.corners.map((p) => p.applyMatrix4(body.matrixWorld)), balls: b.balls.map((o) => ({ at: o.at.applyMatrix4(body.matrixWorld), reach: o.reach * scale })), onward: stage === 1 && !!parts.further };
  }
  // What is told on arriving there, and, where the way leads on, the button's words and a part to go on from.
  const told = (stage) => (stage === 2 ? organ.arrived2 : { ...organ.arrived, ...(parts.further ? { onward: organ.onward, item: Object.values(small).find((x) => x.leads) } : {}) });
  return {
    organ, items, deep: close ? Object.values(small) : [], meshes, body, // (`deep`: the parts of the models close up)
    state, motion, flow, breath, airways, close, near, closest, descend, facing, told, stands, under, pull, go, step, draw, hits, select, prepare,
    free() { near.pinned = false; },
    get moving() { return Object.keys(moves).length > 0; },
    dispose() {
      gone = true;
      if (cover) {
        // (Its shape is the body's own eyes', lent. Given back first: disposing of it would delete the
        // graphics card's copy, and the body would go on drawing the deleted one, so that the eyes
        // stayed where they were when the head moved into a pose.)
        for (const k of ['position', 'normal', 'eye']) cover.geometry.deleteAttribute(k);
        cover.geometry.dispose();
      }
      if (drawn) for (const m of meshes) m.geometry.dispose(); // (this renderer's copy; the data is kept for the next time)
      // (The materials are left: the programs they hold, much the same from organ to organ, are then
      // there for the next. They go with the renderer.)
      quad.geometry.dispose();
      if (flow) flow.dispose();
      if (airways) airways.dispose();
      if (close) close.dispose();
      if (target) target.dispose();
    },
  };
}
