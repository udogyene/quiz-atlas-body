// What the opened lungs lead to, close up: one bronchiole, a model of its own (public/inside-bronchiole.json,
// build/build-bronchiole.mjs: modelled after the textbooks' diagrams, not scanned), and, on the end of one of its
// daughters, the alveoli it leads to (public/inside-alveoli.json, build/build-alveoli.mjs). It carries on from the end of
// the branch that the view has come to, at its true size and along the branch's own way (its skin is carried
// back along the branch, so that no seam shows where it begins: `stemAlong`), and the lungs behind it go dim
// while it is looked at: one thing, drawn with care, where thousands could only be a thicket.
//
// It is drawn by itself, over the lungs' picture, in a light of its own: soft from all round, as in a studio,
// with the lamp that rides with the camera, so that the wet shine and the shade in its creases (which came
// with the file) can be seen.
import {
  Scene, Group, Mesh, MeshPhysicalMaterial, MeshBasicMaterial, HemisphereLight, DirectionalLight, PMREMGenerator, PlaneGeometry, OrthographicCamera, Color, Vector3, Matrix4, Box3, Ray, Triangle, Vector2, DoubleSide, FrontSide, BufferGeometry, BufferAttribute, ACESFilmicToneMapping,
} from 'three';
import { createBreathing, BREATHE } from './breathing.js';
import { AIR } from './breath.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// How each tissue is drawn: its colour, how rough, how wet (a clear coat), a soft sheen, and how strong its fine grain is.
// The skin is the wall and the muscle in one: each corner knows how far across a ribbon of muscle it is.
const LOOKS = {
  skin: { color: 0xde9f8e, roughness: 0.62, clearcoat: 0.22, clearcoatRoughness: 0.45, sheen: 0.8, sheenColor: 0xffd0c0, sheenRoughness: 0.5, grain: 0.55 },
  lining: { color: 0xc9708a, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.25, sheen: 0.3, sheenColor: 0xffc0d0, sheenRoughness: 0.4, grain: 0.35 },
  cut: { color: 0xf0cbbd, roughness: 0.7, clearcoat: 0.1, clearcoatRoughness: 0.6, sheen: 0.3, sheenColor: 0xffffff, sheenRoughness: 0.6, grain: 0.6 },
  // What the bronchiole leads to (build-alveoli.mjs): its skin is the tubes' wall and muscle, as `skin`, and besides
  // the alveoli, their inside where a bunch is cut open, and the cut's face, by what each corner knows; the vessels
  // are coloured by how far the blood in them has come, from the arteriole's blue to the venule's red.
  sac: { color: 0xde9f8e, roughness: 0.62, clearcoat: 0.22, clearcoatRoughness: 0.45, sheen: 0.8, sheenColor: 0xffd0c0, sheenRoughness: 0.5, grain: 0.55 },
  vessel: { color: 0xffffff, roughness: 0.36, clearcoat: 0.55, clearcoatRoughness: 0.3, sheen: 0.2, sheenColor: 0xffffff, sheenRoughness: 0.5, grain: 0.3 },
};
const MUSCLE = 0xa43c2c, SAC = 0xecb9ab, INNER = 0xd68b9b, FACE = 0xf4dccf, BLUE = 0x3d5cc2, RED = 0xc7352b;
// What a tap can pick, by its name in the files, and the number the skins know it by.
const PICKS = { 'bronchiole wall': 1, 'smooth muscle': 2, 'terminal bronchiole': 3, 'respiratory bronchiole': 4, alveolus: 5, 'alveolar sac': 6, 'alveolar wall': 7, arteriole: 8, capillaries: 9, venule: 10 };
// How shaded the model's skin lies by where across a ribbon a place is (measured on the file: darkest at a ribbon's foot).
const SHADE = [[-1, 0.995], [-0.7, 0.983], [-0.5, 0.968], [-0.3, 0.942], [-0.1, 0.875], [0.1, 0.854], [0.3, 0.967], [0.5, 0.998], [1, 1]];
const shadeAt = (x) => { let k = 1; while (k < SHADE.length - 1 && SHADE[k][0] < x) k++; const [a, b] = [SHADE[k - 1], SHADE[k]]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0]))); };
// Where a ray first meets a mesh. The models have some quarter of a million faces: they are looked through in blocks
// of faces that lie together (the files' order keeps neighbours together), each with a ball round it, and only the
// blocks whose ball the ray passes are looked into. Gives { object, face: { a, b, c }, w, point, distance } (`w`: how
// near the point is to each of the three corners, in all 1; the point in the
// scene's frame), or `best` if that is nearer.
const BLOCK = 192, blocks = new WeakMap(), inverse = new Matrix4(), local = new Ray(), ta = new Vector3(), tb = new Vector3(), tc = new Vector3(), met = new Vector3(), mid = new Vector3();
function blocksOf(g) {
  if (!blocks.has(g)) {
    const idx = g.index.array, p = g.attributes.position, n = Math.ceil(idx.length / 3 / BLOCK), balls = new Float32Array(n * 4), box = new Box3();
    for (let b = 0; b < n; b++) {
      const from = b * BLOCK * 3, to = Math.min(idx.length, from + BLOCK * 3);
      box.makeEmpty(); for (let i = from; i < to; i++) box.expandByPoint(ta.fromBufferAttribute(p, idx[i]));
      box.getCenter(mid); let r = 0; for (let i = from; i < to; i++) r = Math.max(r, mid.distanceToSquared(ta.fromBufferAttribute(p, idx[i])));
      balls.set([mid.x, mid.y, mid.z, r], b * 4);
    }
    blocks.set(g, balls);
  }
  return blocks.get(g);
}
// (`moved`, or none: { most, at(corner's `aGo`) }, how far the breath has the corners from where the file has them.)
function struck(mesh, ray, best, moved = null) {
  if (!mesh.visible) return best;
  const g = mesh.geometry, idx = g.index.array, p = g.attributes.position, balls = blocksOf(g), way = moved && g.attributes.aGo;
  const corner = (out, i) => { out.fromBufferAttribute(p, i); if (way) { const x = way.getX(i), y = way.getY(i), z = way.getZ(i), k = moved.late(x, y, z); out.x += x * k; out.y += y * k; out.z += z * k; } return out; };
  const more = way ? moved.widest * 0.0011 : 0; // (no corner goes further than that)
  local.copy(ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
  let near = Infinity, face = null;
  for (let b = 0; b * 4 < balls.length; b++) {
    if (local.distanceSqToPoint(mid.set(balls[b * 4], balls[b * 4 + 1], balls[b * 4 + 2])) > (more ? (Math.sqrt(balls[b * 4 + 3]) + more) ** 2 : balls[b * 4 + 3])) continue;
    for (let i = b * BLOCK * 3, to = Math.min(idx.length, i + BLOCK * 3); i < to; i += 3) {
      if (!local.intersectTriangle(corner(ta, idx[i]), corner(tb, idx[i + 1]), corner(tc, idx[i + 2]), false, met)) continue;
      const far = met.distanceToSquared(local.origin);
      if (far < near) { near = far; face = i; }
    }
  }
  if (face === null) return best;
  const point = local.at(Math.sqrt(near), new Vector3()), w = Triangle.getBarycoord(point, corner(ta, idx[face]), corner(tb, idx[face + 1]), corner(tc, idx[face + 2]), new Vector3()) || new Vector3(1, 0, 0);
  const distance = point.applyMatrix4(mesh.matrixWorld).distanceTo(ray.origin);
  return best && best.distance <= distance ? best : { object: mesh, face: { a: idx[face], b: idx[face + 1], c: idx[face + 2] }, w, point, distance };
}
// The corner of a mesh that lies nearest to a ray as the eye sees it (by the angle between the two): { point, off },
// the point in the scene's frame, or `best` if that is nearer. Blocks that cannot hold a nearer one are passed over.
function beside(mesh, ray, best) {
  const g = mesh.geometry, idx = g.index.array, p = g.attributes.position, balls = blocksOf(g);
  local.copy(ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
  let off = best ? best.off : Infinity, corner = -1;
  const angle = (q, less) => { const along = tb.subVectors(q, local.origin).dot(local.direction); return along <= 0 ? Infinity : Math.max(0, Math.sqrt(local.distanceSqToPoint(q)) - less) / (along + less); };
  for (let b = 0; b * 4 < balls.length; b++) {
    if (angle(mid.set(balls[b * 4], balls[b * 4 + 1], balls[b * 4 + 2]), Math.sqrt(balls[b * 4 + 3])) >= off) continue;
    for (let i = b * BLOCK * 3, to = Math.min(idx.length, i + BLOCK * 3); i < to; i++) { const a = angle(ta.fromBufferAttribute(p, idx[i]), 0); if (a < off) { off = a; corner = idx[i]; } }
  }
  return corner < 0 ? best : { point: new Vector3().fromBufferAttribute(p, corner).applyMatrix4(mesh.matrixWorld), off };
}
const lights = new WeakMap(); // a renderer's soft light from all round, made once
const DARKER = 0.28; // and how much darker still from close by, where the alveoli are looked at
const VEIL = 0.6; // how dark the lungs go behind the model: they stay to be seen, so that it is seen to carry on from its branch

// `model`: loadModel's; `further` (or null): the model of what it leads to, in its frame; `items`: by a part's base,
// what a tap on it tells; `pick`: the colour of what is picked.
// `course`: the breath in time (breath.js), if the models are to breathe.
export function createCloseUp({ model, further, items, pick, renderer, course }) {
  const scene = new Scene();
  if (!lights.has(renderer)) { const maker = new PMREMGenerator(renderer); lights.set(renderer, maker.fromScene(new RoomEnvironment(), 0.04).texture); maker.dispose(); }
  scene.environment = lights.get(renderer);
  scene.environmentIntensity = 0.42;
  scene.add(new HemisphereLight(0xdfe8ff, 0x2a2026, 0.35));
  // The lamp shines from the upper left of the view, well to the side, and what stands out throws its shadow: it is
  // put where that side is, from the model's middle, each frame (`draw`). A second light from behind picks out the edges.
  const rider = new Group(), lamp = new DirectionalLight(0xfff0de, 2.7), rim = new DirectionalLight(0xffc8b8, 1.6), LAMP = new Vector3(-0.75, 0.9, 0.55).normalize();
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1536, 1536);
  lamp.shadow.bias = -0.0006; lamp.shadow.normalBias = 0.000012;
  scene.add(lamp, lamp.target);
  rim.position.set(0.9, 0.2, -1.7); rim.target.position.set(0, 0, -1);
  rider.add(rim, rim.target);
  rider.matrixAutoUpdate = false;
  const holder = new Group(), group = new Group(); // the frame of the organ it belongs to; the model's own place in that
  holder.matrixAutoUpdate = false;
  holder.add(group);
  scene.add(rider, holder);

  const cache = new Map(), tissue = { value: 0 }, chosen = { value: 0 }, uBreath = { value: new Vector2(0, 0) }, uGlass = { value: 0 }; // (`uBreath`, `uGlass`: breathing.js; `tissue`: which of the skins' tissues is picked, a number of PICKS; `chosen`: which alveolus)
  function material(look, picked, clear = false) {
    const key = look + (picked ? '+' : '') + (clear ? '~' : '');
    if (!cache.has(key)) {
      const { grain, ...l } = LOOKS[look], m = new MeshPhysicalMaterial({ ...l, metalness: 0, vertexColors: true, side: DoubleSide }), sac = look === 'sac', vessel = look === 'vessel', skin = look === 'skin' || sac;
      if (picked) { m.color.set(pick); m.emissive.set(0x5a3c00); }
      if (clear) { m.transparent = true; m.side = FrontSide; } // (each corner then says how much of it is there)
      // A fine grain, so that no surface is a smooth sheet: the surface leans by a noise that fills space, coarse and fine.
      // On the skin, the muscle besides: its colour where a ribbon is, its fibres running along the ribbon as fine ridges,
      // a shade on the wall at the ribbon's foot.
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { uGrain: { value: grain }, uMuscle: { value: new Color(MUSCLE) }, uPick: { value: new Color(pick) }, uBreath, uGlass, uTissue: tissue, uChosen: chosen, uOwn: { value: new Color(l.color) }, uSac: { value: new Color(SAC) }, uInner: { value: new Color(INNER) }, uFace: { value: new Color(FACE) }, uBlue: { value: new Color(BLUE) }, uRed: { value: new Color(RED) } });
        const more = sac || vessel; // (four more numbers a corner: load.js, build-alveoli.mjs)
        shader.vertexShader = BREATHE.head + 'varying vec3 vOwn;\n' + (skin ? 'attribute float aAcross;\nvarying float vAcross;\n' : '') + (more ? 'attribute vec4 aMore;\nvarying vec3 vMore;\nflat varying vec2 vWhat;\n' : '')
          + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vOwn = position * 1000.0;' + BREATHE.body + (skin ? ' vAcross = aAcross;' : '')
            // (vMore: how much an alveolus', how far onto the cut's face or, a vessel's, how far the blood has come, and whether of the inside; vWhat: what it belongs to and which alveolus, the same all over a face)
            + (more ? ' vMore = vec3( aMore.x / 255.0, aMore.z / 127.5 - 1.0, aMore.w > 2.5 && aMore.w < 3.5 ? 1.0 : 0.0 ); vWhat = aMore.wy;' : ''));
        shader.fragmentShader = `${sac ? '#define SAC\n' : ''}uniform float uGlass;\nuniform float uGrain;\nuniform vec3 uMuscle;\nuniform vec3 uPick;\nuniform float uTissue;\nuniform float uChosen;\nuniform vec3 uOwn;\nuniform vec3 uSac;\nuniform vec3 uInner;\nuniform vec3 uFace;\nuniform vec3 uBlue;\nuniform vec3 uRed;\nvarying vec3 vOwn;\n${skin ? 'varying float vAcross;' : ''}\n${more ? 'varying vec3 vMore;\nflat varying vec2 vWhat;' : ''}\nfloat ownHigh;
          float ownHash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
          float ownNoise( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
            return mix( mix( mix( ownHash( i ), ownHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( ownHash( i + vec3( 0, 1, 0 ) ), ownHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( ownHash( i + vec3( 0, 0, 1 ) ), ownHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( ownHash( i + vec3( 0, 1, 1 ) ), ownHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }\n${shader.fragmentShader}`
          .replace('#include <color_fragment>', `#include <color_fragment>
            {
              float coarse = ownNoise( vOwn * 9.0 ), fine = ownNoise( vOwn * 40.0 );
              ownHigh = ( 0.6 * ownNoise( vOwn * 22.0 ) + 0.3 * ownNoise( vOwn * 55.0 ) + 0.15 * ownNoise( vOwn * 130.0 ) ) * uGrain;
              diffuseColor.rgb *= 0.88 + 0.2 * coarse * uGrain + 0.1 * fine * uGrain; // (its colour is not quite even)
              ${skin ? `
              float wide = fwidth( vAcross ), edge = wide * 1.2 + 0.01, on = smoothstep( - edge, edge, vAcross );
              // (the fibres: uneven, and gone where they would be finer than the screen can show)
              float fibre = cos( vAcross * 6.2832 * 3.2 + 3.5 * coarse + 1.5 * fine ) * ( 1.0 - smoothstep( 0.04, 0.11, wide ) ) * ( 0.5 + 0.5 * ownNoise( vOwn * 15.0 ) );
              float foot = ( 1.0 - on ) * smoothstep( -0.5, 0.0, vAcross ), cut = 0.0;
              vec3 lit = diffuseColor.rgb / uOwn; // (how light the place is: its shade and its grain)
              vec3 wall = diffuseColor.rgb * ( 1.0 - 0.4 * foot ), flesh = uMuscle * ( 0.86 + 0.14 * fibre ) * ( 0.85 + 0.3 * coarse ) * vColor.rgb, face = uFace * lit;
              #ifdef SAC
                // (an alveolus' outside, the inside of the bunch that is cut open, the cut's face: none of them bears muscle)
                float alveolus = smoothstep( 0.3, 0.7, vMore.x ), inner = step( 0.5, vMore.z ), line = fwidth( vMore.y ) * 1.2 + 0.02;
                wall = mix( mix( wall, uSac * lit, alveolus ), uInner * lit, inner );
                on *= ( 1.0 - alveolus ) * ( 1.0 - inner );
                cut = smoothstep( - line, line, vMore.y );
              #endif
              if ( uTissue > 0.5 ) {
                if ( uTissue < 1.5 ) {
                  #ifndef SAC
                    wall = mix( wall, uPick, 0.75 );
                  #endif
                } else if ( uTissue < 2.5 ) flesh = mix( flesh, uPick, 0.75 );
                #ifdef SAC
                  else if ( uTissue < 3.5 ) { if ( vWhat.x < 0.5 ) wall = mix( wall, uPick, 0.75 ); }
                  else if ( uTissue < 4.5 ) { if ( vWhat.x > 0.5 && vWhat.x < 1.5 ) wall = mix( wall, uPick, 0.75 ); }
                  else if ( uTissue < 5.5 ) { if ( vWhat.x > 1.5 && vWhat.y > 0.5 && ( uChosen < 0.5 || abs( vWhat.y - uChosen ) < 0.5 ) ) wall = mix( wall, uPick, 0.75 ); } // (that one, or, asked for by name and not by a tap, all)
                  else if ( uTissue < 6.5 ) { if ( vWhat.x > 2.5 && vWhat.y < 0.5 ) wall = mix( wall, uPick, 0.75 ); }
                  else if ( uTissue < 7.5 ) face = mix( face, uPick, 0.75 );
                #endif
              }
              diffuseColor.rgb = mix( mix( wall, flesh, on ), face, cut );
              ownHigh = mix( ownHigh, 0.6 * ownHigh + 0.9 * fibre * smoothstep( 0.0, 0.25, vAcross ), on );` : ''}
              ${vessel ? `
              vec3 blood = mix( uBlue, uRed, smoothstep( 0.2, 0.8, vMore.y * 0.5 + 0.5 ) );
              if ( uTissue > 7.5 && abs( vWhat.x - ( uTissue - 4.0 ) ) < 0.5 ) blood = mix( blood, uPick, 0.75 );
              diffuseColor.rgb *= blood;` : ''}
            }`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            {
              vec2 dH = vec2( dFdx( ownHigh ), dFdy( ownHigh ) ) * 0.000012;
              vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ), r1 = cross( sy, normal ), r2 = cross( normal, sx );
              float det = dot( sx, r1 ) * faceDirection;
              normal = normalize( abs( det ) * normal - sign( det ) * ( dH.x * r1 + dH.y * r2 ) );
            }`);
      };
      // (The vessels turn to glass while the blood is to be seen running in them: clear where one looks straight in, not at the edges.)
      if (vessel) { m.transparent = true; m.side = FrontSide; const compile = m.onBeforeCompile; m.onBeforeCompile = (shader) => { compile(shader); shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a *= mix( 1.0, 0.3 + 0.6 * pow( 1.0 - abs( dot( normal, normalize( vViewPosition ) ) ), 1.6 ), uGlass );\n#include <opaque_fragment>'); }; }
      if (sac) { const compile = m.onBeforeCompile; m.onBeforeCompile = (shader) => { compile(shader); shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix( roughnessFactor, 0.3, step( 0.5, vMore.z ) ); // (the inside is wet)'); }; }
      m.customProgramCacheKey = () => 'closeup' + (sac ? '-sac' : vessel ? '-vessel' : skin ? '-skin' : '');
      cache.set(key, m);
    }
    return cache.get(key);
  }
  const meshes = [], skinItems = [items['bronchiole wall'], items['smooth muscle']];
  for (const part of [...model.parts, ...(further ? further.parts.map((p) => ({ ...p, far: true })) : [])]) {
    const mesh = new Mesh(part.geometry);
    mesh.userData = { item: items[part.base], look: part.far ? (part.kind === 'vessel' ? 'vessel' : 'sac') : part.kind === 'cut' ? 'cut' : part.kind === 'skin' ? 'skin' : part.base };
    mesh.material = material(mesh.userData.look, false);
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    if (mesh.userData.look === 'vessel') mesh.renderOrder = 3; // (after all that is solid, the cells in it among them)
    meshes.push(mesh); group.add(mesh);
  }
  const breathing = course && further && further.breath ? createBreathing({ data: further.breath, bunches: further.bunches, meshes, parent: group, course, look: AIR, uBreath, uGlass }) : null;
  group.visible = false;
  // The boxes: the model's own, that of what it leads to (the bunches of alveoli, and no more of the tubes than lies
  // between them), and the two together, which is what the view is held to.
  const box = new Box3(new Vector3(...model.box.slice(0, 3)), new Vector3(...model.box.slice(3))), box2 = new Box3(), all = box.clone();
  if (further) { for (const b of further.bunches) box2.expandByPoint(new Vector3(...b.at).addScalar(b.reach)).expandByPoint(new Vector3(...b.at).subScalar(b.reach)); all.union(new Box3(new Vector3(...further.box.slice(0, 3)), new Vector3(...further.box.slice(3)))); }
  const middle = all.getCenter(new Vector3()), reach = all.getSize(new Vector3()).length() / 2, alone = { middle: box.getCenter(new Vector3()), reach: box.getSize(new Vector3()).length() / 2 };
  const cornersOf = (b) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => whole(new Vector3(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z)));
  const start = new Vector3(...model.at), fork = new Vector3(...model.fork);
  // The model's own frame where it starts: the way its stem runs there, and across it (its ribbons' angles are counted from `up0`).
  const way0 = new Vector3(...model.way).normalize(), up0 = new Vector3(...model.up).addScaledVector(way0, -new Vector3(...model.up).dot(way0)).normalize();
  const own = new Matrix4().makeBasis(new Vector3().crossVectors(up0, way0), up0, way0).transpose(), upward = new Vector3();

  // The dark that falls over the lungs' picture while the model is looked at.
  const veilScene = new Scene(), flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const veil = new Mesh(new PlaneGeometry(2, 2), new MeshBasicMaterial({ color: renderer.getClearColor(new Color()), transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
  veil.frustumCulled = false;
  veilScene.add(veil);

  let shown = 0, selected = null, attached = null, stem = null, back = 0, shaded = '', turnOf = 0;
  // The stretch of the model's skin along a branch's curve, from its end back: `curve.p` the four points of the curve,
  // in the organ's frame; `curve.wide(t)` the half-width of the branch as it is drawn, which lies just under this.
  // The surface is the model's own where it starts (build-bronchiole.mjs, `skin`: the same pleats, the same ribbons,
  // counted round from the same side), so the two meet exactly; the corners are relative to the branch's end.
  function stemAlong(curve) {
    const [p0, p1, p2, p3] = curve.p, R = model.ribbons, MM = 0.001, AROUND = 112, OVER = 0.00003;
    const run = p3.distanceTo(p2) * 3, long = p0.distanceTo(p3), from = Math.max(0.08, 1 - 0.0042 / long), rings = Math.max(24, Math.min(170, Math.ceil(((1 - from) * long) / 0.000032)));
    back = (1 - from) * long;
    const a = new Vector3().subVectors(p1, p0).normalize(), flat = new Vector3().crossVectors(a, new Vector3().subVectors(p3, p2).normalize()), straight = flat.lengthSq() < 1e-4;
    const along = new Vector3(), side1 = new Vector3(), side2 = new Vector3(), at = new Vector3(), out = new Vector3();
    const frame = (t) => {
      const u = 1 - t;
      at.set(0, 0, 0).addScaledVector(p0, u * u * u).addScaledVector(p1, 3 * u * u * t).addScaledVector(p2, 3 * u * t * t).addScaledVector(p3, t * t * t);
      along.set(0, 0, 0).addScaledVector(p0, -3 * u * u).addScaledVector(p1, 3 * u * u - 6 * u * t).addScaledVector(p2, 6 * u * t - 3 * t * t).addScaledVector(p3, 3 * t * t).normalize();
      // (round the branch as airways.js's shader goes round it: from across the plane it bends in)
      if (straight) side1.crossVectors(along, Math.abs(along.y) < 0.9 ? out.set(0, 1, 0) : out.set(1, 0, 0)); else side1.copy(flat);
      side1.addScaledVector(along, -side1.dot(along)).normalize(); side2.crossVectors(along, side1);
    };
    frame(1);
    const turned = Math.atan2(upward.dot(side2), upward.dot(side1)); // (the model counts round from `upward`)
    const tri = (x) => Math.abs(x - Math.floor(x) - 0.5) * 2, rise = (x) => { const y = Math.max(0, Math.min(1, x / 0.6)); return 1 - (1 - y) * (1 - y); };
    const n = rings * AROUND, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 4), across = new Float32Array(n), go = new Float32Array(n * 3);
    for (let k = 0; k < rings; k++) {
      const t = from + ((1 - from) * k) / (rings - 1), s = ((t - 1) * run) / MM, far = s / R.pitch, there = Math.max(0, Math.min(1, ((t - from) / (1 - from) - 0.04) / 0.4)), clear = there * there * (3 - 2 * there);
      frame(t);
      const base = (t >= 1 ? model.wide : curve.wide(t) + OVER) / MM;
      for (let j = 0; j < AROUND; j++) {
        const round = (j / AROUND) * 2 * Math.PI, q = round / (2 * Math.PI), i = k * AROUND + j;
        const pleat = 1 + 0.012 * Math.sin(17 * round + 2.3 * Math.sin(s * 1.9)) + 0.02 * Math.sin(3 * round + s * 1.3) + 0.022 * Math.sin(s * 2.1);
        const x1 = (tri(q * 2 + far * R.turn + R.phase[0]) - R.edge) / (1 - R.edge), x2 = (tri(q * 2 - far * R.turn + R.phase[1]) - R.edge) / (1 - R.edge);
        const high = Math.max(rise(x1), rise(x2)) + 0.25 * Math.min(rise(x1), rise(x2)), r = (base * pleat + R.high * high) * MM;
        out.set(0, 0, 0).addScaledVector(side1, Math.cos(round + turned)).addScaledVector(side2, Math.sin(round + turned));
        pos[i * 3] = at.x + out.x * r - p3.x; pos[i * 3 + 1] = at.y + out.y * r - p3.y; pos[i * 3 + 2] = at.z + out.z * r - p3.z;
        across[i] = Math.max(-1, Math.min(1, Math.max(x1, x2)));
        go[i * 3] = out.x * r * clear; go[i * 3 + 1] = out.y * r * clear; go[i * 3 + 2] = out.z * r * clear; // (it widens with the breath as the model does, breathing.js; not where it gives way to the branch's own look)
        col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = shadeAt(across[i]); col[i * 4 + 3] = clear;
      }
    }
    // (each corner faces the way its neighbours say the skin lies)
    const P = (k, j, o) => o.fromArray(pos, (Math.max(0, Math.min(rings - 1, k)) * AROUND + ((j + AROUND) % AROUND)) * 3), d1 = new Vector3(), d2 = new Vector3(), index = [];
    for (let k = 0; k < rings; k++) for (let j = 0; j < AROUND; j++) {
      P(k, j + 1, d1).sub(P(k, j - 1, out)); P(k + 1, j, d2).sub(P(k - 1, j, out));
      d1.cross(d2).normalize().toArray(nor, (k * AROUND + j) * 3);
      if (k + 1 < rings) { const a0 = k * AROUND + j, a1 = k * AROUND + ((j + 1) % AROUND), b0 = a0 + AROUND, b1 = a1 + AROUND; index.push(a0, a1, b1, a0, b1, b0); }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('normal', new BufferAttribute(nor, 3)); g.setAttribute('color', new BufferAttribute(col, 4)); g.setAttribute('aAcross', new BufferAttribute(across, 1));
    g.setAttribute('aGo', new BufferAttribute(go, 3));
    g.setIndex(index);
    if (breathing) { // (and the air comes along it: its middle, in the model's own frame)
      const lead = [], turn = group.quaternion.clone().invert();
      for (let k = 0; k < 14; k++) { const t = from + ((1 - from) * k) / 14; frame(t); out.copy(at).sub(p3).applyQuaternion(turn).add(start); lead.push([out.x, out.y, out.z, curve.wide(t)]); }
      breathing.setLead(lead);
    }
    return g;
  }
  const m4 = new Matrix4(), x = new Vector3(), y = new Vector3(), z = new Vector3(), anchor = new Vector3();
  // (The model's own start is put on the place it grows from, whatever its size: worked out from that place each time,
  // never from where the model was last.)
  const grow = (size) => { group.scale.setScalar(size); group.position.copy(anchor).sub(x.copy(start).multiplyScalar(size).applyQuaternion(group.quaternion)); group.updateMatrix(); };
  const whole = (p) => p.clone().sub(start).applyQuaternion(group.quaternion).add(anchor);
  return {
    scene, group, meshes, radius: reach, breathing,
    // Where it stands, in the organ's frame: it carries on from the end of a branch, its start at `at`, and its stem along the way the branch ends (`dir`); turned about that so that the
    // fork lies open to the eye (`eyeward`: the way from there to the eye).
    place(at, dir, eyeward) {
      z.copy(dir).normalize();
      y.copy(eyeward).addScaledVector(z, -eyeward.dot(z));
      if (y.lengthSq() < 1e-8) y.set(Math.abs(z.x) < 0.8 ? 1 : 0, Math.abs(z.x) < 0.8 ? 0 : 1, 0).addScaledVector(z, -(Math.abs(z.x) < 0.8 ? z.x : z.y));
      y.normalize(); x.crossVectors(y, z).normalize();
      group.quaternion.setFromRotationMatrix(m4.makeBasis(x, y, z).multiply(own)); // (its stem's own start along `dir`, exactly)
      upward.copy(y);
      anchor.copy(at);
      grow(Math.max(shown, 1e-3));
    },
    // In the organ's frame, for the model at its full size: where to look (its middle) and how far it reaches from
    // there; and where it starts.
    spot: () => ({ at: whole(alone.middle), reach: alone.reach * 0.95 }),
    middle: () => whole(middle),
    forkAt: () => whole(fork),
    cutsAt: () => model.cuts.map((c) => ({ at: whole(new Vector3(...c.at)), out: new Vector3(...c.out).applyQuaternion(group.quaternion) })), // (its far ends, and which way each faces: the last of them is cut across, and shows the wall and the lining)
    bunches: () => (further ? further.bunches.map((b) => whole(new Vector3(...b.at))) : []), // (the middles of the bunches of alveoli)
    startAt: () => start.clone().applyMatrix4(group.matrix), // (where its start is drawn, as it stands now)
    wide: model.wide,
    tones: { wall: LOOKS.skin.color, muscle: MUSCLE },
    // How its muscle winds where it starts, for the branch to wind the same: the model's (load.js), and the way, in the
    // organ's frame, that the angles round it are counted from.
    ribbons: () => ({ ...model.ribbons, up: upward.clone() }),
    // The corners of the box it fills, at its full size, in the organ's frame.
    corners: () => cornersOf(box),
    // What a flight there is to show: the model with what hangs on it (stage 1) or what it leads to alone (2): a
    // middle, the corners of the model's box, and the bunches of alveoli as balls.
    frame: (stage) => {
      const balls = further ? further.bunches.map((b) => ({ at: whole(new Vector3(...b.at)), reach: b.reach * 0.9 })) : [];
      return stage === 2 && further ? { at: whole(box2.getCenter(new Vector3())), corners: [], balls } : { at: whole(alone.middle), corners: cornersOf(box), balls };
    },
    // How near the eye may come to a place (in the organ's frame): nearer to the alveoli, which are smaller, until
    // one of them about fills a phone's width: any nearer, its wall is all there is to see.
    // (No step between the two: the view would be thrown back where it passes from the one to the other.)
    nearest: (p) => (further ? Math.min(0.0018, 0.0011 + 1.2 * Math.max(0, box2.distanceToPoint(p.clone().sub(anchor).applyQuaternion(group.quaternion.clone().invert()).add(start)) - 0.0004)) : 0.0018),
    // What it carries on from (airways.js, `lead`), drawn with it in its light.
    attach(mesh) { if (attached && attached !== mesh) holder.remove(attached); attached = mesh; mesh.renderOrder = 1; holder.add(mesh); },
    // Its stem, carried back along the branch it stands on (`curve`: airways.js's): the same skin as the model's start,
    // its pleats and its ribbons of muscle running on with no seam, back to where the branch's own look takes over.
    // To be called after `place`.
    lengthen(curve) {
      if (stem) { holder.remove(stem); stem.geometry.dispose(); }
      stem = new Mesh(stemAlong(curve), material('skin', false, true));
      stem.position.copy(anchor);
      stem.userData = { item: items['bronchiole wall'], look: 'skin' };
      stem.frustumCulled = false; stem.castShadow = stem.receiveShadow = true; if (breathing) stem.customDepthMaterial = breathing.shadow; stem.renderOrder = 2;
      stem.visible = group.visible;
      holder.add(stem);
    },
    // `amount`: 0 not there, 1 whole. It grows out of the place where it starts, which stays where it is.
    set(amount) {
      shown = amount;
      group.visible = amount > 0.001;
      if (stem) { stem.visible = group.visible; stem.material.opacity = Math.min(1, amount * 1.2); }
      grow(Math.max(amount, 1e-3));
      veil.material.opacity = VEIL * Math.min(1, amount * 1.3);
    },
    // Drawn over what is there: `frame` the organ's own (a matrix), `camera` the view, `aim` (or none) the place the
    // view looks at, in the scene's frame, and how far the eye is from it (tx, ty, tz, dist).
    draw(frame, camera, aim) {
      if (shown <= 0.001) return;
      holder.matrix.copy(frame); holder.matrixWorldNeedsUpdate = true;
      rider.matrix.copy(camera.matrixWorld); rider.matrixWorldNeedsUpdate = true;
      scene.updateMatrixWorld();
      // (the lamp, and the box its shadows are worked out in: round the model, however it is turned)
      // (the stem that runs back along the branch is in it too: the box's middle moves half that way back; and from
      // close by, the box is no more than what the view shows, round the place looked at: the finer the shadows)
      const scale = holder.matrix.getMaxScaleOnAxis(), more = stem ? back / 2 : 0, cam = lamp.shadow.camera;
      const at = middle.clone().addScaledVector(way0, -more / Math.max(group.scale.x, 1e-3)).applyMatrix4(group.matrixWorld);
      let size = (reach * group.scale.x + more) * scale * 1.15;
      if (aim && aim.dist * 0.6 < size) { size = Math.max(aim.dist * 0.6, 0.0009); at.set(aim.tx, aim.ty, aim.tz); }
      // (and the nearer, the darker what is behind: from close by the lungs' branches are only in the way)
      veil.material.opacity = (VEIL + (aim ? DARKER * Math.max(0, Math.min(1, (0.034 - aim.dist) / 0.012)) : 0)) * Math.min(1, shown * 1.3);
      lamp.target.position.copy(at);
      lamp.position.copy(LAMP).transformDirection(camera.matrixWorld).multiplyScalar(size * 3).add(at);
      Object.assign(cam, { left: -size, right: size, top: size, bottom: -size, near: size * 0.5, far: size * 5.5 });
      cam.updateProjectionMatrix();
      const auto = renderer.autoClear, tone = renderer.toneMapping, exposure = renderer.toneMappingExposure, shadows = renderer.shadowMap.enabled;
      renderer.autoClear = false;
      renderer.render(veilScene, flat);
      renderer.clearDepth();
      // (the bright parts roll off as on film, where the lungs' own picture is drawn plainly)
      renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
      // (The shadows are worked out anew when the view has changed, and for every other frame of what only breathes: it
      // moves too little from one to the next for that to show, and they are the half of what a frame costs.)
      const now = `${camera.matrixWorld.elements.join()},${size},${shown}`;
      renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = now !== shaded || ++turnOf % 2 === 0; shaded = now;
      renderer.render(scene, camera);
      renderer.shadowMap.enabled = shadows; renderer.shadowMap.autoUpdate = true;
      renderer.toneMapping = tone; renderer.toneMappingExposure = exposure;
      renderer.autoClear = auto;
    },
    // For the card to build its programs ahead (see `prepare` in inside.js).
    warm(frame, camera) {
      const was = group.visible, tone = renderer.toneMapping, shadows = renderer.shadowMap.enabled;
      group.visible = true; holder.matrix.copy(frame); holder.matrixWorldNeedsUpdate = true;
      renderer.toneMapping = ACESFilmicToneMapping; renderer.shadowMap.enabled = true;
      const done = renderer.compileAsync(scene, camera).then(() => { group.visible = was; });
      renderer.toneMapping = tone; renderer.shadowMap.enabled = shadows;
      return done;
    },
    // The piece of it that a ray passes nearest to, in the scene's frame.
    beside(ray) {
      scene.updateMatrixWorld();
      let best = null;
      for (const m of meshes) best = beside(m, ray, best);
      return best && best.point;
    },
    // What a ray meets: { item, distance } or null. On the skin, the muscle or the wall, by where on a ribbon the place is.
    hit(raycaster) {
      if (shown < 0.5) return null;
      scene.updateMatrixWorld();
      let h = null;
      const moved = breathing && breathing.widest > 0 ? breathing : null;
      for (const m of stem ? [...meshes, stem] : meshes) h = struck(m, raycaster.ray, h, moved);
      if (!h) return null;
      let item = h.object.userData.item;
      if (h.object.userData.look === 'skin') {
        const g = h.object.geometry, p = g.attributes.position, a = g.attributes.aAcross, f = h.face;
        const w = h.w;
        item = skinItems[a.getX(f.a) * w.x + a.getX(f.b) * w.y + a.getX(f.c) * w.z > 0 ? 1 : 0];
      } else if (h.object.userData.look === 'sac' || h.object.userData.look === 'vessel') {
        // (by what the nearest corner belongs to; an alveolus is told as itself: `alveolus`, its number)
        const g = h.object.geometry, p = g.attributes.position, m = g.attributes.aMore, a = g.attributes.aAcross, f = h.face;
        const w = h.w;
        const v = w.x >= w.y && w.x >= w.z ? f.a : w.y >= w.z ? f.b : f.c, what = m.getW(v), id = m.getY(v), mix = (t, get) => get.call(t, f.a) * w.x + get.call(t, f.b) * w.y + get.call(t, f.c) * w.z;
        if (h.object.userData.look === 'vessel') item = items[what === 4 ? 'arteriole' : what === 6 ? 'venule' : 'capillaries'];
        else if (mix(m, m.getZ) > 127.5) item = items['alveolar wall'];
        else if (what >= 2) item = id ? { ...items.alveolus, alveolus: id } : items[what === 3 ? 'alveolar sac' : 'alveolus'];
        else item = mix(a, a.getX) > 0 ? items['smooth muscle'] : items[what === 0 ? 'terminal bronchiole' : 'respiratory bronchiole'];
      }
      return { item, distance: h.distance, point: h.point };
    },
    select(item) {
      selected = item;
      tissue.value = (item && PICKS[item.base]) || 0;
      chosen.value = (item && item.alveolus) || 0;
      for (const m of meshes) if (m.userData.look === 'lining' || m.userData.look === 'cut') m.material = material(m.userData.look, !!item && m.userData.item === item && m.userData.look !== 'cut');
    },
    get selected() { return selected; },
    dispose() { if (breathing) breathing.dispose(); if (stem) stem.geometry.dispose(); for (const m of cache.values()) m.dispose(); veil.geometry.dispose(); veil.material.dispose(); },
  };
}
