// The body: one scene for the Skeleton, Muscles, Nervous system and Organs quizzes (`system`). It
// shows the meshes, their colours and name labels, runs the camera and its gestures, and works out
// what a tap lands on. The games themselves are in src/engine.js, which asks this scene to show
// things and is told about taps (see the list at the top of that file). The items of each quiz,
// with their names and blurbs, are in bones.js, muscles.js, nerves.js and organs.js.
//
// In the Muscles quiz the skeleton is shown under the muscles as a guide; a tap never lands on it.
// A Peel button hides the muscles layer by layer (outer, then middle; the layers come from
// build/build-muscles.mjs), so the deep ones can be seen and tapped; the peeled muscles fade to an
// outline that taps pass through.
//
// In the Nervous system quiz the skeleton is glass (see-through, like the outer skull below, and
// fainter) and taps go through it, and Peel takes the brain apart instead, in three layers.
// The Organs quiz has the glass skeleton too, and the skin as a fainter outline of the body; each
// organ has its own tint; Peel takes away the front organs, then the heart and its neighbours; and
// the shortcut buttons are Head, Chest, Abdomen and Pelvis.
//
// The camera rides a cylinder around the body. Dragging sideways turns the view about the upright
// axis through the point looked at, dragging up or down slides that point along the body, and
// zooming moves it toward the finger. There is no tilt gesture: the camera tips down by itself
// as the view nears the feet (so the foot bones are seen from above) and the top of the head.
//
// The shortcut buttons (Head, Torso, Arm, Hand, Leg, Foot) frame that part and lock the camera
// onto it: dragging then turns the view freely around the part's centre, over the top and
// underneath too (the sole of the foot, the base of the skull), two fingers slide, and zooming
// stays near the part. The rest of the skeleton fades to an outline that taps pass through. All,
// or the "Around the …" button, goes back to the whole body.
//
// Close to the head a button makes the outer skull see-through (the braincase, face, jaw and
// teeth), so the bones inside it (sphenoid, ethmoid, vomer, palatine, conchae) can be seen and
// tapped. While it is on, a tap picks the inner bone in view before the see-through one in front.
//
// The body is made once for a visit and carries the four quizzes as layers (since 2026-12-19, as
// the globe does): `system` is 'explore', the resting state, where the layers switched on in the
// Layers menu are drawn together and a tap tells what is under the finger (src/explore.js); or a
// quiz's key while a quiz runs (enter), after which the body goes back to exploring (leave). Each
// layer's file is fetched the first time it is wanted; the skeleton always, as the frame the
// others sit on. A quiz looks as its own screen always did. Exploring, the layers further out
// turn to glass when one further in is on (muscles, then the skeleton, then the organs and the
// nervous system), so the innermost is seen through the others, as the Organs quiz shows the
// organs through a glass skeleton; with no Skeleton layer on, the skeleton is still there as a
// guide (under the muscles, or glass around the organs and nerves) that taps do not land on.
//
// Poses (since 2026-12-21), yoga poses to begin with: the body can leave the way it stands for a pose from
// poses.js, moving there over a second or two. Each mesh follows the joints of the rig (rig.js;
// build/build-rig.mjs finds the joints and gives every vertex the joints it follows). While the
// body moves, the graphics card places every vertex each frame; when it arrives, the posed
// positions are written into the meshes themselves, so that from then on the scene is as it always
// was, only with the body in another shape: taps, framing, labels and the rest work on what is
// there. See "poses" below.
import {
  Scene, PerspectiveCamera, WebGLRenderer, Mesh, MeshStandardMaterial, MeshBasicMaterial, HemisphereLight,
  DirectionalLight, Vector2, Vector3, Raycaster, Box3, Plane, Group, FrontSide, GreaterDepth, DoubleSide, BufferAttribute, DataTexture,
  Color, RGBAFormat, FloatType, ShaderChunk, Shape, ShapeGeometry, BufferGeometry, LineLoop, LineBasicMaterial,
} from 'three';
import { $, coarse, reducedMotion, clamp, place, hide, keyboardTop } from '../shared/util.js';
import { createSpring } from '../shared/spring.js';
import { loadAirways, loadInside, loadLayer, loadModel, loadSkins, loadStrain, skinOf } from './load.js';
import { aimEyes, eyeMaterial } from './eyes.js';
import { createInside, mendNormals, placeOf } from './inside.js';
import { INSIDES } from './inside-parts.js';
import { shapeMotion } from './motion.js';
import { createMotionBar } from './motion-bar.js';
import { createRig, dualOf } from './rig.js';
import { POSES } from './poses.js';
import * as BONE_SET from './bones.js';
import * as MUSCLE_SET from './muscles.js';
import * as NERVE_SET from './nerves.js';
import * as ORGAN_SET from './organs.js';
import { WITHIN } from './organs.js';

// ---------------------------------------------------------------- constants
const DEG = Math.PI / 180;
const FOV = 30;
const TAN_HALF_FOV = Math.tan((FOV / 2) * DEG);
const AXIS_Z = -0.02; // the body's upright axis runs through the pelvis, a little behind the model's centre
const HALF_WIDTH = 0.34; // metres from that axis to the fingertips, as the body stands
const MIN_DIST = 0.16; // closest zoom: metres from the camera to the point looked at
const FOOT_PITCH = 0.95; // radians the camera looks down when the view is at the feet
const HEAD_PITCH = 0.6; // and at the very top of the head
const MAX_PITCH = 1.45; // when locked on a part: how far over the top or underneath the camera may go
const MIN_SIZE = 0.12; // a framed bone is treated as at least this big, so a pea-sized one keeps its neighbours in view
const COLORS = { selected: 0xffc94d, right: 0x6cc4ff, wrong: 0xff5346, outside: 0xb69cf2 };

// The layers, from the outside in, with their items, the kind of mesh each asks about and its colour.
const DEPTH = { muscles: 0, skeleton: 1, organs: 2, nerves: 2 };
const SETS = { skeleton: BONE_SET, muscles: MUSCLE_SET, nerves: NERVE_SET, organs: ORGAN_SET };
const KIND_OF = { skeleton: 'bone', muscles: 'muscle', nerves: 'neural', organs: 'organ' };
const ITEM_COLORS = { skeleton: 0xe7dbc4, muscles: 0xc4877c, nerves: 0xe3b49a, organs: 0xd69a8c };
const MAX_HITS = 6; // exploring: what a tap tells, the thing tapped and at most five under "Also here"

const smooth = (t) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10); // a pose's motion: off gently, in gently

// While the body moves between poses its meshes are drawn through three.js's skinning (a mesh
// marked `isSkinnedMesh`), whose shader pieces these replace; this bundle has its own copy of
// three.js. Each joint's place comes as three texels of `boneTexture`: a turn, the shift with it
// (the two halves of a dual quaternion; rig.js, `dualOf`) and whether the joint is one that turns
// about its bone's length (the radius). A vertex follows up to four joints (`skinIndex`,
// `skinWeight`), and is placed twice over: where each joint by itself would put it, averaged by
// weight (a muscle between chest and raised arm is then stretched straight between the two, as a
// muscle is), and by the blend of the joints' turns (which keeps a limb's girth where it twists
// along its length, where the plain average would pinch it like a sweet's wrapper). It takes the
// second the more of its weight is on a joint that twists: in the forearm, in short. `bake` below
// does the same sums on the processor when the body arrives.
ShaderChunk.skinning_pars_vertex = `
#ifdef USE_SKINNING
	uniform highp sampler2D boneTexture;
	vec4 poseTurn[ 4 ];
	vec3 poseShift[ 4 ];
	vec4 poseReal;
	vec4 poseDual;
	float poseTwist;
	vec3 poseSpin( vec4 q, vec3 v ) { return v + 2.0 * cross( q.xyz, cross( q.xyz, v ) + q.w * v ); }
#endif
`;
ShaderChunk.skinbase_vertex = `
#ifdef USE_SKINNING
	{
		ivec4 at = ivec4( skinIndex ) * 3;
		vec4 w = skinWeight;
		vec4 dual[ 4 ];
		poseTwist = 0.0;
		for ( int i = 0; i < 4; i ++ ) {
			poseTurn[ i ] = texelFetch( boneTexture, ivec2( at[ i ], 0 ), 0 );
			dual[ i ] = texelFetch( boneTexture, ivec2( at[ i ] + 1, 0 ), 0 );
			poseTwist += skinWeight[ i ] * texelFetch( boneTexture, ivec2( at[ i ] + 2, 0 ), 0 ).x;
			poseShift[ i ] = 2.0 * ( poseTurn[ i ].w * dual[ i ].xyz - dual[ i ].w * poseTurn[ i ].xyz + cross( poseTurn[ i ].xyz, dual[ i ].xyz ) );
			if ( i > 0 && dot( poseTurn[ 0 ], poseTurn[ i ] ) < 0.0 ) w[ i ] = - w[ i ];
		}
		poseTwist = clamp( poseTwist * 4.0, 0.0, 1.0 );
		poseReal = w.x * poseTurn[ 0 ] + w.y * poseTurn[ 1 ] + w.z * poseTurn[ 2 ] + w.w * poseTurn[ 3 ];
		poseDual = w.x * dual[ 0 ] + w.y * dual[ 1 ] + w.z * dual[ 2 ] + w.w * dual[ 3 ];
		float poseLength = length( poseReal );
		poseReal /= poseLength;
		poseDual /= poseLength;
	}
#endif
`;
ShaderChunk.skinnormal_vertex = `
#ifdef USE_SKINNING
	{
		vec3 each = vec3( 0.0 );
		for ( int i = 0; i < 4; i ++ ) each += skinWeight[ i ] * poseSpin( poseTurn[ i ], objectNormal );
		objectNormal = mix( each, poseSpin( poseReal, objectNormal ), poseTwist );
	}
#endif
`;
ShaderChunk.skinning_vertex = `
#ifdef USE_SKINNING
	{
		vec3 each = vec3( 0.0 );
		for ( int i = 0; i < 4; i ++ ) each += skinWeight[ i ] * ( poseSpin( poseTurn[ i ], transformed ) + poseShift[ i ] );
		vec3 blent = poseSpin( poseReal, transformed ) + 2.0 * ( poseReal.w * poseDual.xyz - poseDual.w * poseReal.xyz + cross( poseReal.xyz, poseDual.xyz ) );
		transformed = mix( each, blent, poseTwist );
	}
#endif
`;
const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from)); // shortest way round

export function createBody({ game: firstGame, stage, overlay }) {
  // What the body is doing (see the top of this file), and what follows from it; set by setSystem.
  let system = 'explore';
  let EXPLORE = true;
  let MUSCLES = false;
  let NERVES = false;
  let ORGANS = false;
  let GLASSY = false; // the skeleton is glass, a guide that taps go through
  let SET = BONE_SET; // the quiz's items, names and wording
  let ITEM_KIND = 'bone'; // the kind of mesh the quiz asks about
  function setSystem(key) {
    system = key;
    EXPLORE = key === 'explore';
    MUSCLES = key === 'muscles';
    NERVES = key === 'nerves';
    ORGANS = key === 'organs';
    GLASSY = NERVES || ORGANS;
    SET = SETS[key] || BONE_SET;
    ITEM_KIND = KIND_OF[key] || 'bone';
  }
  const norm = (text) => SET.norm(text);
  let game = firstGame; // the quiz being played, or while exploring the explorer's stand-in for one
  let quiz = game.quiz;
  let layersOn = new Set(); // exploring: the layers switched on
  const input = $('guess');
  const ac = new AbortController(); // every listener added here goes when the scene is disposed
  const on = (el, type, fn, options) => el.addEventListener(type, fn, { ...options, signal: ac.signal });
  let disposed = false;
  let framed = null; // {it, part} while the view is the automatic framing of the picked bone
  let hovered = null;
  let missed = null; // the item a wrong tap in Find it was looking for, shown through the bones in front of it

  const canvas = document.createElement('canvas');
  canvas.className = 'view';
  canvas.setAttribute('aria-label', 'The body. Drag sideways to turn the body, up or down to move along it, scroll or pinch to zoom, pick a part to read about it.');
  stage.insertBefore(canvas, overlay);

  // ---------------------------------------------------------------- three.js scene
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    canvas.remove();
    err.userMessage = 'This browser could not start 3D graphics, so the body cannot be shown.';
    throw err;
  }
  renderer.setClearColor(0x04060c);
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.05, 30);
  scene.add(camera);
  scene.add(new HemisphereLight(0xeef2ff, 0x4a4d57, 1.7));
  // The main light travels with the camera, from over the viewer's right shoulder.
  const lamp = new DirectionalLight(0xfff6e8, 1.6);
  lamp.position.set(0.45, 0.7, 1);
  lamp.target.position.set(0, 0, -1);
  camera.add(lamp, lamp.target);

  const bony = (color, more) => new MeshStandardMaterial({ color, roughness: 0.62, metalness: 0, ...more });
  // The colour of each layer's items: bone, a muscle's dusky rose, the nervous system's pale
  // apricot (all kept well away from the yellow of a pick, the red of a wrong answer and the blue
  // of a right one; each organ, nerve and part of the brain has its own tint); and of one under the pointer, or one of the last
  // few to name.
  const ITEMS = {}, HOVERS = {}, REMAINS = {};
  for (const [k, color] of Object.entries(ITEM_COLORS)) {
    ITEMS[k] = bony(color, k === 'skeleton' ? {} : { roughness: 0.55 });
    REMAINS[k] = bony(color, { emissive: 0x0e4a78 });
  }
  HOVERS.skeleton = bony(0xfff3d0, { emissive: 0x3d3520 });
  HOVERS.muscles = bony(0xe7aea3, { emissive: 0x3a1a14 });
  HOVERS.nerves = bony(0xf4d2bf, { emissive: 0x3a2214 });
  HOVERS.organs = bony(0xedbcb0, { emissive: 0x3a1d16 });
  const MATS = {
    dim: bony(0x9f988a), // bones that are not asked in the set being played
    bone: bony(0xd9cfbc), // in the Muscles quiz: the skeleton underneath
    muscle: bony(0x8e5f58, { roughness: 0.6 }), // muscles that are not asked in the set being played
    neural: bony(0x96705f, { roughness: 0.6 }), // parts of the nervous system not asked in the set being played
    organ: bony(0x8f6258, { roughness: 0.6 }), // organs not asked in the set being played
    eye: bony(0xe9e3d8, { roughness: 0.3 }), // Nervous system: the eyeballs, at the ends of the optic nerves (see eyeOf)
    skin: bony(0xe7dbc4), // Organs: the outline of the body
    tendon: bony(0xe4ded2, { roughness: 0.45 }),
    cartilage: bony(0xc4ada6, { roughness: 0.85 }), // a muted rose, so it never reads as the blue of a bone right
    tooth: bony(0xf3f0e8, { roughness: 0.35 }),
    selected: bony(COLORS.selected, { emissive: 0x5a3c00 }),
    outside: bony(COLORS.outside, { emissive: 0x2a1650 }), // tapped, but left out of the set being played (--outside in the page)
    right: bony(COLORS.right, { emissive: 0x06283d }),
    wrong: bony(COLORS.wrong, { emissive: 0x3d0a06 }),
  };
  // See-through versions of these for the outer skull, made when first needed. They work like an
  // x-ray: a surface seen face-on is nearly clear, one seen edge-on is nearly solid, so the skull
  // keeps its outline while the bones inside show through. A tinted bone stays easier to see.
  const ghosts = new Map();
  const PLAIN = new Set([...Object.values(ITEMS), ...Object.values(HOVERS), MATS.dim, MATS.tooth]);
  // Glass (`glass`), fainter still: in the Nervous system and Organs quizzes the whole skeleton is
  // see-through like this, so the brain shows through the skull, the spinal cord through the
  // vertebrae and the lungs through the ribs; taps go through it. So are the eyeballs in the
  // Nervous system quiz, there for the optic nerves to reach, and in Organs the skin, fainter
  // again: the body's outline. Exploring, so is any layer further out than one that is on.
  function ghostOf(mat, glass) {
    const key = glass ? 'glass' : 'xray';
    let g = ghosts.get(mat) && ghosts.get(mat)[key];
    if (!g) {
      const skin = mat === MATS.skin;
      const face = skin ? 0.02 : glass ? 0.04 : PLAIN.has(mat) ? 0.07 : 0.4; // how much shows face-on, as a share of edge-on
      g = mat.clone();
      g.transparent = true;
      g.opacity = skin ? 0.16 : glass ? 0.3 : PLAIN.has(mat) ? 0.55 : 0.8;
      g.depthWrite = false;
      g.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
          float edge = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
          gl_FragColor.a *= mix(${face.toFixed(2)}, 1.0, edge * edge);`);
      };
      g.customProgramCacheKey = () => 'ghost' + face;
      if (skin) g.side = FrontSide;
      ghosts.set(mat, { ...ghosts.get(mat), [key]: g });
    }
    return g;
  }
  // While locked on a part, every other bone is a faint outline that taps pass through; so is a
  // peeled muscle.
  const FADED = new MeshStandardMaterial({ color: 0xe7dbc4, roughness: 0.62, transparent: true, opacity: 0.08, depthWrite: false });
  // A peeled part of the brain is fainter still: dozens of folds of cortex, one over another, would
  // otherwise cloud what the peel was for. The glass skull keeps the shape of the head.
  // (A peeled muscle is as faded as the bones off the part locked on.)
  const FAINT = new MeshStandardMaterial({ color: 0xe7dbc4, roughness: 0.62, transparent: true, opacity: 0.025, depthWrite: false });
  // The eyes (eyes.js) have a look of their own, and keep their iris and pupil when they are marked.
  // The Nervous system's, the ends of the optic nerves, are drawn whole like the organs' own,
  // though taps go through them as through the glass skull.
  const eyeLooks = new Map(); // a part's material -> the eyes' one for the same state
  function eyeOf(mat) {
    const key = mat === MATS.eye || tints.has(mat.color.getHex()) || Object.values(ITEMS).includes(mat) ? null : mat;
    if (!eyeLooks.has(key)) eyeLooks.set(key, eyeMaterial(key));
    return eyeLooks.get(key);
  }
  const dress = (m, mat) => {
    const u = m.userData;
    m.visible = u.shown;
    m.material = u.eyes && !u.faded && (!u.glass || u.source === 'nerves') ? eyeOf(mat) : u.faded ? (u.peeled && u.source !== 'muscles' ? FAINT : FADED) : u.glass ? ghostOf(mat, true) : u.ghost ? ghostOf(mat, false) : mat;
  };
  // Puts every mesh back in the material for its state, after the ghost or faded marks changed.
  function redress() {
    // (Meshes of a layer that is off are dressed here, since no item of theirs is painted below: hidden,
    // or, the skeleton, drawn as the guide it then is.)
    for (const m of meshes) if (!m.userData.item || !m.userData.shown || !onLayer(m.userData.source)) dress(m, baseMaterial(m));
    for (const it of EXPLORE ? exploreItems() : items) paint(it);
    requestRender();
  }
  // A see-through copy drawn over everything, so a bone picked out stays visible behind others.
  const through = (color) => new MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthTest: false, depthWrite: false });
  const THROUGH = { selected: through(COLORS.selected), wrong: through(COLORS.wrong) };
  // (An eye's is drawn only where something is in front of it, so that it keeps its iris and pupil.)
  const THROUGH_EYE = Object.fromEntries(Object.entries(THROUGH).map(([k, m]) => {
    const c = m.clone();
    c.depthTest = true;
    c.depthFunc = GreaterDepth;
    return [k, c];
  }));
  const spot = new Group();
  scene.add(spot);

  // ---------------------------------------------------------------- the bones
  // Can a tap in a quiz land on this mesh? Not when it is hidden or faded, nor on what is glass.
  const tappable = (m) => m.userData.shown && !m.userData.faded && !m.userData.glass;
  let height = 1.64; // of the body as it is posed: the top of it above the floor
  let mid = 0.82;
  let halfWidth = HALF_WIDTH; // from the upright axis to the furthest of it
  let standing = 1.64; // the height of the body as it stands
  // Poses (see "poses" below): the rig, the pose the body is in or on its way to (null: as it
  // stands), and the move while it is on its way.
  let rig = null;
  let posture = null;
  let move = null;
  const posed = () => posture !== null;
  const head = new Vector3(); // the middle of the skull, as the body is posed
  const meshes = []; // every mesh: bones, teeth, cartilage, and the muscles and tendons, or the brain, nerves and eyes, or the organs and skin
  let pickable = meshes; // the meshes a tap in a quiz can land on: those shown, but the faded and glass ones
  let seeable = meshes; // the meshes drawn, glass included, but the faded ones
  const sets = {}; // the items of each set, made the first time it is played
  const byId = new Map();
  let items = [];
  let fine = null; // which set is on show: every bone (true) or the main bones (false)

  function addMeshes(parts, source) {
    for (const [at, part] of parts.entries()) {
      const g = part.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const mesh = new Mesh(g, ITEMS[source]);
      mesh.visible = false;
      const centre = g.boundingSphere.center;
      // Which way the bone faces out from the body: decides from where its name label is shown.
      const out = new Vector3(centre.x, 0, centre.z - AXIS_Z);
      if (out.length() < 0.03) out.set(0, 0, part.group === 'spine' ? -1 : 1);
      else out.normalize();
      // (`pose`: the pose whose positions the mesh holds, null for the way the body stands.)
      mesh.userData = { part, source, at, item: null, xitem: null, index: 0, about: null, centre, radius: g.boundingSphere.radius, out, ghost: false, glass: false, shown: false, tint: source === 'organs' || (source === 'nerves' && part.kind === 'neural') ? tintFor(SETS[source], part.base) : null, pose: null };
      if (part.base === 'eyeball') { mesh.userData.eyes = true; mesh.onBeforeRender = aimEyes; }
      scene.add(mesh);
      meshes.push(mesh);
    }
  }
  // Each organ, and each nerve and part of the brain, in its own tint (organs.js, nerves.js), one material per colour.
  const tints = new Map();
  function tintFor(set, base) {
    const color = set.tintOf(base);
    if (color === null) return null;
    if (!tints.has(color)) tints.set(color, bony(color, { roughness: 0.55 }));
    return tints.get(color);
  }
  // A mesh's colour when nothing marks it. Exploring, every part of a layer that is on has its
  // layer's colour (or, an organ or a nerve, its own tint); in a quiz the parts not asked are darker, and the
  // skeleton under the muscles or nerves is the plain bone of a guide.
  const onLayer = (src) => (EXPLORE ? layersOn.has(src) : src === system);
  function plainMaterial(m) {
    const u = m.userData;
    const k = u.part.kind, src = u.source;
    if (EXPLORE && src === 'muscles' && u.strain) return u.strain;
    if (u.item && !u.item.pseudo && onLayer(src)) return u.tint || ITEMS[src];
    if (k === 'bone') return !onLayer(src) ? MATS.bone : EXPLORE ? ITEMS.skeleton : MATS.dim;
    if (k === 'muscle') return EXPLORE ? ITEMS.muscles : MATS.muscle;
    if (k === 'neural') return EXPLORE ? u.tint || ITEMS.nerves : MATS.neural;
    if (k === 'organ') return src === 'nerves' ? MATS.eye : EXPLORE ? u.tint || ITEMS.organs : MATS.organ;
    return MATS[k] || MATS.dim; // tooth, cartilage, tendon, skin
  }
  const baseMaterial = (m) => {
    const u = m.userData;
    if (u.peek) return u.about.tag ? MATS.outside : MATS.selected; // the thing just tapped, though not asked (see peek below)
    return plainMaterial(m);
  };
  // Hands every mesh to its item in this set, or marks it as something shown but not asked.
  function setLevel(f) {
    if (fine === f) return;
    fine = f;
    for (const m of meshes) m.userData.peek = false;
    peeked = [];
    const key = system + f;
    if (!sets[key]) sets[key] = SET.itemsFor(f).map((it) => ({ ...it, meshes: [], anchors: [], labels: null }));
    for (const it of sets[key]) it.meshes = [];
    for (const m of meshes) {
      const u = m.userData;
      u.item = u.part.kind === ITEM_KIND && u.source === system ? sets[key].find((it) => it.has(u.part.base)) || null : null;
      if (u.item) {
        u.index = u.item.meshes.length;
        u.item.meshes.push(m);
        u.about = null;
      } else u.about = u.shown ? SET.describe(u.part, f) : null;
      dress(m, baseMaterial(m));
    }
    items = sets[key].filter((it) => it.meshes.length);
    byId.clear();
    for (const it of items) {
      byId.set(it.id, it);
      // One name label on each side of the body, on the bone nearest the middle of that side's group.
      it.anchors = ['left', 'right', ''].flatMap((side) => {
        const group = it.meshes.filter((m) => m.userData.part.side === side);
        if (!group.length) return [];
        const c = group.reduce((sum, m) => sum.add(m.userData.centre), new Vector3()).divideScalar(group.length);
        const m = group.reduce((a, b) => (b.userData.centre.distanceToSquared(c) < a.userData.centre.distanceToSquared(c) ? b : a));
        return [{ pos: m.userData.centre, out: m.userData.out, radius: m.userData.radius, mesh: m }];
      });
    }
    hovered = null;
    missed = null;
    remainingOn = false;
    syncSpot();
  }

  // What an item currently shows: its answer or selection, else hover, else nothing.
  let remainingOn = false;
  function paint(it) {
    const s = game.stateOf(it) || (hovered === it ? 'hover' : remainingOn && !quiz.answers.has(it.id) ? 'remaining' : 'item');
    for (const m of it.meshes) {
      const src = m.userData.source;
      dress(m, s === 'item' ? plainMaterial(m) : s === 'hover' ? HOVERS[src] : s === 'remaining' ? REMAINS[src] : MATS[s]);
    }
    syncSpot();
    requestRender();
  }
  let spotKey = '';
  function syncSpot() {
    const picked = quiz.selected && game.stateOf(quiz.selected) === 'selected' ? quiz.selected : null;
    const it = picked || missed;
    const kind = picked ? 'selected' : 'wrong';
    const key = it ? it.id + kind + (lock ? lock.key : '') + peel : '';
    if (key === spotKey) return;
    spotKey = key;
    spot.clear();
    if (!it) return;
    for (const m of it.meshes) {
      if (m.userData.faded) continue;
      const copy = new Mesh(m.geometry, (m.userData.eyes ? THROUGH_EYE : THROUGH)[kind]);
      copy.renderOrder = 5;
      copy.userData.of = m;
      follow(copy);
      spot.add(copy);
    }
  }
  function clearMissed() {
    if (!missed) return;
    missed = null;
    syncSpot();
    requestRender();
  }
  // Near the end of a naming game the bones still to name glow blue, so they can be found.
  function sync() {
    const now = game.endgame();
    if (now === remainingOn) return;
    remainingOn = now;
    for (const it of items) if (!quiz.answers.has(it.id)) paint(it);
  }

  // ---------------------------------------------------------------- view state and camera
  let W = 1;
  let H = 1;
  let homeDist = 4;
  let baseShift = 0; // pixels the body's middle sits below mid-screen, to clear the bars at the top
  // yaw: where the camera stands around the body (0 is in front). tx, ty, tz: the point looked at.
  // dist: how far the camera is from it. shift: the same as baseShift, for the view in use.
  // pitch: how far the camera looks down (negative: up from below). It follows the height of the
  // point looked at (pitchAt), except while locked on a part or while a move animates it.
  const view = { yaw: 0, tx: 0, ty: mid, tz: AXIS_Z, dist: 4, shift: 0, pitch: 0 };
  // While locked on a part: { key, name, center, reach (how far the point looked at may move from
  // the centre), maxDist }.
  let lock = null;
  let within = null; // the opened organ (createInside), while one is open or on its way in or out (see "inside an organ")

  let dirty = true;
  const requestRender = () => { dirty = true; };

  const pitchAt = (y) => FOOT_PITCH * smooth((0.3 - y) / 0.24) + HEAD_PITCH * smooth((y - (height - 0.07)) / 0.07);
  function applyCamera() {
    const free = lock || spring.moving('pitch');
    if (!free) view.pitch = pitchAt(view.ty);
    const p = view.pitch;
    const flat = view.dist * Math.cos(p);
    camera.position.set(view.tx + flat * Math.sin(view.yaw), view.ty + view.dist * Math.sin(p), view.tz + flat * Math.cos(view.yaw));
    camera.up.set(0, 1, 0);
    camera.lookAt(view.tx, view.ty, view.tz);
    // (Well inside the lungs, what lies between the eye and the place it looks at would hide it: the view begins most of the way there.)
    camera.near = within ? view.dist * (within.airways && !leaving ? 0.08 + 0.5 * smooth((0.25 - view.dist) / 0.19) * (1 - within.near.shown) : 0.08) : Math.max(0.02, view.dist * 0.08);
    camera.far = view.dist + 4;
    if (Math.abs(view.shift) > 0.5) camera.setViewOffset(W, H, 0, view.shift, W, H);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  // How far the view may wander. On the whole body: nowhere when zoomed right out, anywhere on the
  // body up close. Locked on a part: near that part.
  const limited = (v) => (lock ? lockLimited(v) : bodyLimited(v));
  // (Inside an organ with finer parts, the lungs, by what is there at the point looked at: inside.js.)
  const nearTo = new Vector3();
  const closest = (v = view) => {
    const fine = lock && lock.key === 'inside' && within ? within.closest(nearTo.set(v.tx, v.ty, v.tz)) : null;
    return fine !== null ? fine : (lock && lock.minDist) || MIN_DIST;
  };
  function lockLimited(v) {
    v.dist = clamp(v.dist, closest(v), lock.maxDist);
    if ('pitch' in v) v.pitch = clamp(v.pitch, -MAX_PITCH, MAX_PITCH);
    const dx = v.tx - lock.center.x, dy = v.ty - lock.center.y, dz = v.tz - lock.center.z;
    const off = Math.hypot(dx, dy, dz);
    if (off > lock.reach) {
      const k = lock.reach / off;
      v.tx = lock.center.x + dx * k;
      v.ty = lock.center.y + dy * k;
      v.tz = lock.center.z + dz * k;
    }
    return v;
  }
  function bodyLimited(v) {
    v.dist = clamp(v.dist, MIN_DIST, homeDist * 1.15);
    const closeness = (1 - v.dist / homeDist) * 1.7;
    const k = clamp(closeness + 0.1, 0, 1);
    v.ty = clamp(v.ty, mid - mid * k, mid + (height - mid) * k);
    const reach = halfWidth * 1.05 * clamp(closeness, 0, 1);
    const dx = v.tx, dz = v.tz - AXIS_Z;
    const off = Math.hypot(dx, dz);
    if (off > reach) {
      v.tx = (dx / off) * reach;
      v.tz = AXIS_Z + (dz / off) * reach;
    }
    return v;
  }
  const limit = () => limited(view);

  const jumpRow = $('jump');
  let fullH = 0; // tallest the stage has been at this width, i.e. with no keyboard taking room
  // How far off the whole body is seen (`homeDist`) and how far down the screen it sits
  // (`baseShift`), from the stage's size and the body's (which a pose changes).
  function measure() {
    // The body is fitted between the bars at the top and the row of buttons at the bottom.
    const stageTop = stage.getBoundingClientRect().top;
    // The dock under the stat bar holds a bone's name and blurb, so it is taller than one line.
    // (Exploring, the bar with Home, Layers and Quiz is there in place of the stat bar.)
    const bar = Math.max($('hud').getBoundingClientRect().bottom, $('xbar').getBoundingClientRect().bottom);
    const top = Math.min(H * 0.42, bar - stageTop + (W < 520 ? 138 : 106));
    const bottom = jumpRow.hidden ? 12 : clamp(H - (jumpRow.getBoundingClientRect().top - stageTop) + 6, 12, H * 0.2);
    baseShift = -Math.round((top - bottom) / 2);
    homeDist = Math.max((height * 0.535) / (TAN_HALF_FOV * ((H - top - bottom) / H)), (halfWidth * 1.1) / (TAN_HALF_FOV * camera.aspect));
  }
  function resize() {
    const newW = Math.max(1, stage.clientWidth);
    H = Math.max(1, stage.clientHeight);
    fullH = newW === W ? Math.max(fullH, H) : H;
    W = newW;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    const oldBase = baseShift;
    const oldHome = homeDist;
    measure();
    if (oldHome !== homeDist && view.dist >= oldHome * 0.98) view.dist = homeDist;
    if (framed && quiz.selected) refit();
    else if (!spring.active && view.shift === oldBase) view.shift = baseShift; // keep a framed view as it is
    if (!spring.active) limit();
    requestRender();
  }

  const worldPerPx = () => (2 * view.dist * TAN_HALF_FOV) / H; // metres one pixel covers at the point looked at

  const tmp = new Vector3();
  // Screen position of a point in the scene, or null when it is behind the camera.
  function project(v) {
    tmp.copy(v).project(camera);
    if (tmp.z < -1 || tmp.z > 1) return null;
    return [(tmp.x * 0.5 + 0.5) * W, (-tmp.y * 0.5 + 0.5) * H];
  }

  // ---------------------------------------------------------------- motion: inertia and fly-to
  let inertia = null; // {vx, vy} px per ms
  const spring = createSpring(view, { log: ['dist'], eps: { shift: 0.25, dist: 5e-4 } });
  const MOVES = ['yaw', 'tx', 'ty', 'tz', 'dist', 'pitch'];

  // One finger. On the whole body: sideways turns the view about the upright axis, up and down
  // slides along the body. Locked on a part: the view turns around it in every direction, as if
  // the part were held and turned (drag down to see it from above, up to see it from below).
  function turnAndSlide(dx, dy) {
    if (lock) {
      const k = coarse ? 0.011 : 0.008;
      view.yaw -= dx * k;
      view.pitch += dy * k;
    } else {
      const k = worldPerPx();
      view.yaw -= dx * clamp(k / 0.2, 0.003, 0.011);
      view.ty += dy * k;
    }
    limit();
    requestRender();
  }
  // Two fingers, or a drag with Shift or the right button: the view slides with the pointer, in
  // the plane of the screen.
  const across = new Vector3();
  const upward = new Vector3();
  function pan(dx, dy) {
    const k = worldPerPx();
    across.setFromMatrixColumn(camera.matrixWorld, 0);
    upward.setFromMatrixColumn(camera.matrixWorld, 1);
    if (!lock) upward.set(0, 1, 0); // on the whole body, up and down is along the body
    view.tx += (-across.x * dx + upward.x * dy) * k;
    view.ty += (-across.y * dx + upward.y * dy) * k;
    view.tz += (-across.z * dx + upward.z * dy) * k;
    limit();
    requestRender();
  }

  function flyTo(target, ms = 480) {
    const to = { ...target };
    if ('yaw' in to) to.yaw = view.yaw + turn(view.yaw, to.yaw);
    if ('dist' in to) to.dist = clamp(to.dist, closest({ ...view, ...to }), lock ? lock.maxDist : homeDist * 1.15);
    inertia = null;
    if (reducedMotion || ms <= 0) spring.jump(to);
    else spring.to(to, ms);
    requestRender();
  }
  // The person took hold of the body: stop turning and zooming, but let a sideways slide finish.
  function stopMotion() {
    spring.stop(MOVES);
    inertia = null;
    if (descent) endDescent(false);
  }

  // ---------------------------------------------------------------- rays: zooming and picking
  const ray = new Raycaster();
  const ndc = new Vector2();
  function aim(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }
  // Where the pointer's ray meets the plane that faces the camera at the point looked at.
  const plane = new Plane();
  const forward = new Vector3();
  function planePoint(clientX, clientY, out) {
    aim(clientX, clientY);
    camera.getWorldDirection(forward);
    plane.setFromNormalAndCoplanarPoint(forward, tmp.set(view.tx, view.ty, view.tz));
    return ray.ray.intersectPlane(plane, out);
  }
  // Zoom by a factor while keeping what is under (x, y) under it.
  const before = new Vector3();
  const after = new Vector3();
  function zoomAt(factor, clientX, clientY) {
    if (goOn(factor)) return;
    if (factor < 1 && clientX !== undefined && within && !leaving && within.airways && homeIn(factor, clientX, clientY)) return;
    const held = clientX !== undefined && planePoint(clientX, clientY, before);
    view.dist = clamp(view.dist * factor, closest(), homeDist * 1.15);
    if (held) {
      applyCamera();
      if (planePoint(clientX, clientY, after)) {
        view.tx += before.x - after.x;
        view.ty += before.y - after.y;
        view.tz += before.z - after.z;
      }
    }
    limit();
    requestRender();
  }
  // Coming closer inside the lungs: the view goes to what is under the fingers, a branch or the model close up, at
  // whatever depth that lies, and keeps it under them. While the model stands, one pinch (or one run of the wheel)
  // holds on to the piece of it that it began at (`grip`), so that no gap that comes under the fingers on the way lets
  // the view through to something else; one that began beside the model draws the nearest piece under the fingers.
  // Where the view can come no nearer because nothing fine is there, it is drawn to the end of the nearest drawn
  // branch, where the model stands. False if there is nothing to go by.
  let grip = null; // { at, x, y, t }
  function homeIn(factor, clientX, clientY) {
    aim(clientX, clientY);
    const share = Math.min(1, (1 - factor) * 2.5), wanted = view.dist * factor, now = performance.now();
    if (!within.stands()) grip = null;
    else if (!grip || now - grip.t > 500) { const at = within.under(ray); grip = at && { at }; }
    if (grip) Object.assign(grip, { x: clientX, y: clientY, t: now });
    const at = grip ? grip.at : within.under(ray);
    if (!at && wanted >= closest()) return false;
    if (at) {
      camera.getWorldDirection(forward);
      // (how far beside it the fingers are: none, or less with each step)
      plane.setFromNormalAndCoplanarPoint(forward, at);
      const beside = ray.ray.intersectPlane(plane, before) ? before.sub(at).multiplyScalar(1 - share) : before.set(0, 0, 0);
      const deeper = tmp.set(view.tx, view.ty, view.tz).sub(at).dot(forward) * -share; // (the point looked at goes to its depth)
      view.tx += forward.x * deeper; view.ty += forward.y * deeper; view.tz += forward.z * deeper;
      view.dist = clamp(wanted, closest(), homeDist * 1.15);
      applyCamera();
      aim(clientX, clientY);
      if (ray.ray.intersectPlane(plane, after)) { view.tx += at.x + beside.x - after.x; view.ty += at.y + beside.y - after.y; view.tz += at.z + beside.z - after.z; }
    }
    if (wanted < closest()) {
      const to = within.pull(tmp.set(view.tx, view.ty, view.tz));
      if (!to && !at) return false;
      if (to) { view.tx += (to.x - view.tx) * share; view.ty += (to.y - view.ty) * share; view.tz += (to.z - view.tz) * share; }
    }
    view.dist = clamp(wanted, closest(), homeDist * 1.15);
    limit();
    requestRender();
    return true;
  }

  // What a ray through this point of the screen meets: `pick`, the bone the tap is about, and
  // `seen`, every bone it can fairly be said to land on. Normally both are the bone in front.
  // While the skull is see-through, the first skull bone behind the see-through ones is picked if
  // there is one, since that is the bone in plain view; the see-through bones in front of it
  // count as seen as well.
  function look(clientX, clientY) {
    aim(clientX, clientY);
    const found = ray.intersectObjects(pickable, false);
    const hits = found.map((h) => h.object);
    if (!hits.length) return null;
    let pick = hits[0];
    if (pick.userData.ghost) pick = hits.find((m) => !m.userData.ghost && m.userData.part.group === 'skull') || pick;
    const at = hits.indexOf(pick);
    const seen = hits.slice(0, at + 1).filter((m) => m === pick || m.userData.ghost).concat(inner(hits, at));
    return { pick, seen, dist: found[at].distance };
  }
  // The organs that lie wholly inside the one hit and under the same point of the screen (the
  // urethra in the penis and the prostate): short of peeling, nothing of them can be tapped.
  function inner(hits, at) {
    const holder = hits[at].userData;
    if (holder.source !== 'organs') return [];
    return [...new Set(hits.slice(at + 1))].filter((m) => (WITHIN[m.userData.part.base] || []).includes(holder.part.base));
  }
  const cast = (clientX, clientY) => { const l = look(clientX, clientY); return l ? l.pick : null; };
  // A finger is only so precise, and finger bones are small: a tap that misses everything, or
  // just misses the bone asked for, looks around it within `reach` pixels.
  // In the Muscles quiz a tap is only ever about muscles (and tendons): the skeleton is there as a
  // guide and hides what is behind it, but a tap never lands on a bone, a tooth or cartilage
  // (bones and muscles are separate quizzes). The model has no skin or nose cartilage,
  // so a tap on the face can also go through an opening (the nose) to a muscle far behind. So the
  // tap spot wins only if it is a muscle or tendon no more than DEEPER behind the nearest muscle
  // within reach; otherwise that nearest muscle does; with no muscle in reach, nothing.
  const AROUND = [[1, 0], [0.71, 0.71], [0, 1], [-0.71, 0.71], [-1, 0], [-0.71, -0.71], [0, -1], [0.71, -0.71]];
  const DEEPER = 0.04; // metres
  const ringOf = (clientX, clientY, reach) => [reach * 0.5, reach].flatMap((r) => AROUND.map(([ax, ay]) => look(clientX + ax * r, clientY + ay * r)));
  function castNear(clientX, clientY, reach, wanted) {
    const first = look(clientX, clientY);
    if (MUSCLES && !wanted) {
      const looks = [first, ...ringOf(clientX, clientY, reach)].filter(Boolean);
      const muscles = looks.filter((l) => l.pick.userData.part.kind === 'muscle');
      const near = muscles.length ? muscles.reduce((a, b) => (b.dist < a.dist ? b : a)) : null;
      const soft = first && (first.pick.userData.part.kind === 'muscle' || first.pick.userData.part.kind === 'tendon');
      if (soft && (!near || first.dist <= near.dist + DEEPER)) return first.pick;
      if (near) return near.pick;
      const tendon = looks.find((l) => l.pick.userData.part.kind === 'tendon');
      return tendon ? tendon.pick : null;
    }
    const match = (l) => (!l ? null : wanted ? l.seen.find((m) => m.userData.item === wanted) || null : l.pick);
    const m0 = match(first);
    if (m0) return m0;
    for (const r of [reach * 0.5, reach]) {
      for (const [ax, ay] of AROUND) {
        const m = match(look(clientX + ax * r, clientY + ay * r));
        if (m) return m;
      }
    }
    return null;
  }
  // Something tapped that is not asked in this game (a muscle of the other set, a bone, a tendon)
  // lights up like a selection until the next tap, together with its other side and parts, so a
  // tap always shows what it landed on.
  let peeked = [];
  function peek(m) {
    for (const p of peeked) { p.userData.peek = false; dress(p, baseMaterial(p)); }
    peeked = m ? meshes.filter((x) => !x.userData.item && x.userData.about && x.userData.about.name === m.userData.about.name) : [];
    for (const p of peeked) { p.userData.peek = true; dress(p, baseMaterial(p)); }
    requestRender();
  }
  // What the engine is told about a tap: an item of the game and which of its bones was hit, or a
  // line about something that is shown but not asked (a tooth, cartilage, a bone of the other set).
  function hit(clientX, clientY) {
    settle();
    clearMissed();
    const m = castNear(clientX, clientY, coarse ? 14 : 5, null);
    peek(m && !m.userData.item ? m : null);
    if (!m) return null;
    const u = m.userData;
    if (u.item) return { item: u.item, part: u.index };
    const a = u.about;
    return { other: a.tag ? `${a.name}: not in this set. ${a.why}.` : `${a.name}. ${a.why}.`, about: a };
  }
  // Does this tap land on the item? Asked about the wanted item first, so a near miss on a small
  // bone still counts. Gives which of its bones was hit, or -1.
  function hitItem(it, clientX, clientY) {
    settle();
    clearMissed();
    peek(null);
    const m = castNear(clientX, clientY, coarse ? 12 : 4, it);
    return m ? m.userData.index : -1;
  }

  function hover(clientX, clientY) {
    if (move) return;
    if (EXPLORE) {
      // Exploring: the pointer only says that there is something here to read about.
      canvas.classList.toggle('pointing', meshes.length > 0 && walk(clientX, clientY).length > 0);
      return;
    }
    const m = quiz.lost ? null : cast(clientX, clientY);
    const it = m ? m.userData.item : null;
    const open = it && (quiz.mode === 'learn' || !quiz.answers.has(it.id));
    canvas.classList.toggle('pointing', !!open);
    const next = open && quiz.selected !== it ? it : null;
    if (next === hovered) return;
    const previous = hovered;
    hovered = next;
    if (previous) paint(previous);
    if (next) paint(next);
  }

  // ---------------------------------------------------------------- name labels
  let labelOrder = []; // name labels of answered items, most important first
  function label(it, ok) {
    unlabel(it);
    it.labels = it.anchors.map((anchor) => {
      const el = document.createElement('div');
      el.className = 'label ' + (ok ? 'right' : 'wrong');
      el.textContent = it.short;
      overlay.appendChild(el);
      return { it, anchor, el, w: el.offsetWidth, h: el.offsetHeight };
    });
  }
  function unlabel(it) {
    if (it.labels) for (const l of it.labels) l.el.remove();
    it.labels = null;
  }
  function sortLabels() {
    const last = quiz.order[quiz.order.length - 1];
    labelOrder = quiz.order.flatMap((id) => (byId.get(id) && byId.get(id).labels) || [])
      .sort((a, b) => (b.it.id === last) - (a.it.id === last) || b.anchor.radius - a.anchor.radius);
  }
  function layoutOverlay() {
    const camX = Math.sin(view.yaw), camZ = Math.cos(view.yaw);
    const pxPerMetre = 1 / worldPerPx();
    const taken = [];
    for (const l of labelOrder) {
      // No label on a bone that faces away: its name would float over whatever is in front of it.
      // Nor on a faded bone, while locked on another part.
      const away = l.anchor.mesh.userData.faded;
      const s = !away && l.anchor.out.x * camX + l.anchor.out.z * camZ > -0.15 ? project(l.anchor.pos) : null;
      if (!s) { hide(l.el); continue; }
      // On a big bone the name sits in its middle; a small bone would vanish under it, so there
      // the name goes just below.
      const r = l.anchor.radius * pxPerMetre;
      const x0 = s[0] - l.w / 2;
      const y0 = r > l.h * 1.6 ? s[1] - l.h / 2 : s[1] + Math.min(r, l.h) * 0.7 + 3;
      const x1 = x0 + l.w, y1 = y0 + l.h;
      let clash = x0 < 2 || y0 < 2 || x1 > W - 2 || y1 > H - 2; // never show a name cut off at the edge
      for (let i = 0; !clash && i < taken.length; i += 4) {
        clash = x0 < taken[i + 2] + 3 && x1 > taken[i] - 3 && y0 < taken[i + 3] + 2 && y1 > taken[i + 1] - 2;
      }
      if (clash) { hide(l.el); continue; }
      taken.push(x0, y0, x1, y1);
      place(l.el, x0, y0);
    }
  }

  // ---------------------------------------------------------------- framing
  const box = new Box3();
  const centre = new Vector3();
  function boxOf(list) {
    box.makeEmpty();
    for (const m of list) box.union(m.geometry.boundingBox);
    return box;
  }
  // The view that shows a box in the screen space left free by the bars at the top, the row of
  // buttons at the bottom and, on touch screens, the keyboard. `room` is how many times the
  // box's half-size the view shows around its centre.
  // `floor`: where on the screen something lies over the view from there down.
  // `ceiling`: where a panel that is not there yet will reach down to.
  function fit(b, room, least = MIN_SIZE, floor = null, ceiling = null) {
    b.getCenter(centre);
    // Half-sizes as the camera sees them: the wider of the two level directions, and the height
    // plus, where the camera looks down, the depth that then runs up the screen.
    const across = Math.max(b.max.x - b.min.x, b.max.z - b.min.z, least) / 2;
    const up = Math.max(b.max.y - b.min.y, least) / 2 + across * Math.sin(pitchAt(centre.y));
    const stageTop = stage.getBoundingClientRect().top;
    const yTop = clamp(ceiling === null ? $('top').getBoundingClientRect().bottom - stageTop : ceiling, 0, H * 0.6) + 12;
    const below = Math.min(floor === null ? H : floor - stageTop, jumpRow.hidden ? H : jumpRow.getBoundingClientRect().top - stageTop - 4);
    const yBot = Math.max(Math.min(keyboardTop({ stage, input, W, H, fullH }), below) - 8, Math.min(H, yTop + 110));
    const half = Math.max(50, (yBot - yTop) / 2 - 14);
    const tx = (Math.max(50, W / 2 - (coarse ? 14 : 70)) / (H / 2)) * TAN_HALF_FOV;
    const ty = (half / (H / 2)) * TAN_HALF_FOV;
    const dist = clamp(Math.max(across / tx, up / ty) * room, closest({ tx: centre.x, ty: centre.y, tz: centre.z }), homeDist);
    return limited({ tx: centre.x, ty: centre.y, tz: centre.z, dist, shift: Math.round(H / 2 - (yTop + yBot) / 2) });
  }
  // A single bone is framed by itself. For a group, such as the ribs, the whole group on the
  // side that was tapped.
  function fitItem(it, part) {
    const m = it.meshes[part] || it.meshes[0];
    const side = m.userData.part.side;
    const list = it.meshes.length <= 2 ? [m] : it.meshes.filter((x) => !side || !x.userData.part.side || x.userData.part.side === side);
    return fit(boxOf(list), 1.7);
  }
  // Locked on a part, a bone of that part is framed without leaving it; any other bone ends the lock.
  function onLocked(it, part) {
    if (!lock) return false;
    const c = (it.meshes[part] || it.meshes[0]).userData.centre;
    if (c.distanceTo(lock.center) <= lock.reach * 1.25) return true;
    unlock();
    return false;
  }
  // The pitch to arrive at: kept while locked; on the whole body, the one for the destination.
  const arrive = (to) => (lock ? to : { ...to, pitch: pitchAt(to.ty) });
  // A muscle asked about or shown is never left peeled away.
  function reveal(it) {
    const top = Math.min(...it.meshes.map((m) => m.userData.part.layer || 99));
    if (peel >= top) setPeel(top - 1);
  }
  function frame(it, part, ms = 560) {
    settle();
    reveal(it);
    framed = { it, part };
    onLocked(it, part);
    flyTo(arrive(fitItem(it, part)), ms);
  }
  function refit() {
    if (framed && quiz.selected === framed.it) flyTo(arrive(fitItem(framed.it, framed.part)), 320);
  }
  // Turn to an item that was missed and show it through whatever is in front of it. In Find it
  // the view does not zoom in, so the next one is not a pinch away; a lost game may zoom.
  function show(it, part, zoomIn) {
    settle();
    reveal(it);
    missed = it;
    syncSpot();
    // Its bone that faces the camera best; the view only turns when none faces it at all.
    const facing = (m) => Math.abs(turn(view.yaw, Math.atan2(m.userData.out.x, m.userData.out.z)));
    const best = it.meshes.reduce((a, b) => (facing(b) < facing(a) ? b : a));
    onLocked(it, best.userData.index);
    const f = fitItem(it, best.userData.index);
    const to = zoomIn ? f : limited({ ...f, dist: Math.max(view.dist, f.dist) });
    if (facing(best) > 1.2) to.yaw = Math.atan2(best.userData.out.x, best.userData.out.z);
    framed = null;
    flyTo(arrive(to), 700);
  }
  const homeView = () => ({ tx: 0, ty: mid, tz: AXIS_Z, dist: homeDist, shift: baseShift, pitch: pitchAt(mid) });

  // ---------------------------------------------------------------- shortcuts to parts of the body
  const inGroups = (...groups) => (m) => m.userData.shown && groups.includes(m.userData.part.group);
  // For a limb, the one on the camera's side; seen from the front or back, the left.
  const nearSide = () => (Math.sin(view.yaw) < -0.3 ? 'right' : 'left');
  // Once locked, keep that limb even after turning to its far side or changing layers.
  const limb = (...groups) => (side) => meshes.filter(inGroups(...groups)).filter((m) => m.userData.part.side === side);
  // Organs: there are none in the limbs, so the buttons are the parts of the trunk. (Exploring,
  // the same when the organs are the one layer on; with other layers, the whole set.)
  const ORGAN_REGIONS = {
    all: ['All', null],
    head: ['Head', 'the head and neck', () => meshes.filter(inGroups('skull', 'teeth', 'neck'))],
    chest: ['Chest', 'the chest', () => meshes.filter(inGroups('thorax'))],
    abdomen: ['Abdomen', 'the abdomen', () => meshes.filter(inGroups('abdomen'))],
    pelvis: ['Pelvis', 'the pelvis', () => meshes.filter(inGroups('pelvis'))],
  };
  const BODY_REGIONS = {
    all: ['All', null],
    // In the Nervous system quiz the neck holds only the vagus and accessory nerves, which run
    // down into the chest: they go with the torso, so the head stays the size of the head.
    head: ['Head', 'the head', () => meshes.filter(showing() === 'nerves' ? inGroups('skull', 'teeth') : inGroups('skull', 'teeth', 'neck'))],
    torso: ['Torso', 'the torso', () => meshes.filter(inGroups('thorax', 'spine', 'shoulder', 'pelvis', 'back', 'abdomen', ...(showing() === 'nerves' ? ['neck'] : [])))],
    arm: ['Arm', 'the arm', limb('arm', 'hand')],
    hand: ['Hand', 'the hand', limb('hand')],
    leg: ['Leg', 'the leg', limb('leg', 'foot')],
    foot: ['Foot', 'the foot', limb('foot')],
  };
  // Which way the body is shown, for what follows from it here: the quiz's key or, exploring, the
  // one layer that is on ('mixed' for more).
  const showing = () => (!EXPLORE ? system : layersOn.size === 1 ? [...layersOn][0] : 'mixed');
  let REGIONS = BODY_REGIONS;
  let regionBtns = [];
  jumpRow.setAttribute('aria-label', 'Go to a part of the body');
  function syncRegions() {
    const next = showing() === 'organs' ? ORGAN_REGIONS : BODY_REGIONS;
    if (next === REGIONS && regionBtns.length) return;
    REGIONS = next;
    jumpRow.innerHTML = Object.entries(REGIONS).map(([key, [name]]) => `<button type="button" data-r="${key}">${name}</button>`).join('');
    regionBtns = [...jumpRow.querySelectorAll('button')];
    syncLock();
  }

  // Shows which part the camera is locked on, and is the way back to the whole body.
  const unlockBtn = document.createElement('button');
  unlockBtn.type = 'button';
  unlockBtn.id = 'unlock';
  unlockBtn.hidden = true;
  unlockBtn.title = 'Back to the whole body';
  $('play').appendChild(unlockBtn);
  function syncLock() {
    unlockBtn.hidden = !lock;
    if (lock) unlockBtn.textContent = `Around ${lock.name}  \u2715`;
    for (const b of regionBtns) b.setAttribute('aria-pressed', String(!!lock && b.dataset.r === lock.key));
  }
  function lockOn(key, side = nearSide()) {
    if (!REGIONS[key]?.[2]) return;
    settle();
    const [, name, list] = REGIONS[key];
    const parts = list(side);
    if (!parts.length) return;
    const b = boxOf(parts);
    const size = b.getSize(new Vector3()).length();
    lock = { key, side, name, part: new Set(parts), center: b.getCenter(new Vector3()), reach: size * 0.45, maxDist: homeDist };
    for (const m of meshes) if (m.userData.part.kind === 'skin') lock.part.add(m); // the body's outline stays as it is
    refade();
    const to = fit(b, 1.2); // limited by the new lock, so it stays on the part
    lock.maxDist = clamp(to.dist * 2.5, to.dist, homeDist * 1.15);
    syncLock();
    flyTo({ ...to, pitch: pitchAt(to.ty) }, 700); // the usual angle for that height to start from
  }
  function unlock() {
    if (!lock) return;
    lock = null;
    refade();
    syncLock();
  }
  function wholeBody() {
    unlock();
    framed = null;
    flyTo(homeView(), 700);
  }
  on(jumpRow, 'click', (e) => {
    const b = e.target.closest('button');
    if (!b || !meshes.length) return;
    framed = null;
    if (b.dataset.r === 'all') wholeBody();
    else lockOn(b.dataset.r);
  });
  on(unlockBtn, 'click', wholeBody);

  // The row of shortcuts is there in every game. While a name is typed on a phone, the keyboard
  // covers it.
  function applyMode() {
    jumpRow.hidden = false;
    peek(null);
    if (hovered) { const h = hovered; hovered = null; paint(h); }
    canvas.classList.remove('pointing');
    resize(); // the row changes how much room the body has
  }

  // ---------------------------------------------------------------- faded meshes and Peel
  // A mesh is faded (an outline that taps pass through) when the camera is locked on another part,
  // or when it is a muscle, tendon or part of the brain in a layer peeled away.
  let peel = 0; // how many layers are peeled away: 0, 1 or 2 (in the Nervous system quiz, up to 3)
  let peelable = []; // the layers Peel takes apart: those on and drawn solid that have layers of their own
  function refade() {
    for (const m of meshes) {
      const u = m.userData;
      const layer = u.part.layer;
      u.peeled = peel > 0 && layer > 0 && layer <= peel && peelable.includes(u.source);
      u.faded = (!!lock && !lock.part.has(m)) || u.peeled;
    }
    pickable = meshes.filter(tappable);
    seeable = meshes.filter((m) => m.userData.shown && !m.userData.faded);
    redress();
  }
  const peelBtn = document.createElement('button');
  peelBtn.type = 'button';
  peelBtn.id = 'peel';
  peelBtn.hidden = true;
  $('play').appendChild(peelBtn);
  // In the Nervous system quiz Peel takes the brain apart in three steps: the cerebral cortex with
  // the white matter under it; the corpus callosum, basal ganglia and lateral ventricles with the
  // deep folds of cortex; the fornix and what else covers the thalamus, with the cerebellum (the
  // layers are set in build/build-nerves.mjs).
  // In the Organs quiz it takes away the front organs (lungs, liver, stomach, intestines, and the
  // brain), then the heart and what else lies in front of the back wall (build/build-organs.mjs).
  // (Exploring with two such layers on, the organs and the nervous system, Peel takes both apart
  // a step at a time, in plainer words.)
  const PEELS = {
    nerves: [['Peel the cortex', 'Peel next layer', 'Peel last layer', 'Show the whole brain'],
      ['Hide the cerebral cortex to see inside the brain', 'Hide the corpus callosum and the basal ganglia too, down to the thalamus',
        'Hide the fornix and the cerebellum too, to see the ventricles and the back of the brainstem', 'Bring back the whole brain']],
    organs: [['Peel front organs', 'Peel next layer', 'Show all organs'],
      ['Hide the lungs, liver, stomach, intestines, prostate and penis to see what is behind or inside them', 'Hide the heart, pancreas and spleen too, down to the kidneys and the great vessels', 'Bring back every organ']],
    muscles: [['Peel outer layer', 'Peel next layer', 'Show all layers'],
      ['Hide the outer muscles to see the ones under them', 'Hide the middle layer too, down to the deepest muscles', 'Bring back every muscle']],
  };
  let PEEL_TEXT = PEELS.muscles[0];
  let PEEL_TITLE = PEELS.muscles[1];
  function syncPeel() {
    if (peelable.length === 1) [PEEL_TEXT, PEEL_TITLE] = PEELS[peelable[0]];
    else if (peelable.length) {
      const n = Math.max(...peelable.map((k) => PEELS[k][0].length));
      PEEL_TEXT = ['Peel outer layer', 'Peel next layer', 'Peel last layer'].slice(0, n - 1).concat('Show all layers');
      PEEL_TITLE = PEEL_TEXT.map((t, i) => (i < n - 1 ? 'Hide the outer parts of the layers inside, a step at a time' : 'Bring back every part'));
    }
    peelBtn.hidden = !peelable.length;
    xrayBtn.classList.toggle('stacked', !peelBtn.hidden); // the see-through skull above Peel
    if (peel >= PEEL_TEXT.length) peel = 0;
  }
  function setPeel(n) {
    peel = n;
    peelBtn.textContent = PEEL_TEXT[n];
    peelBtn.title = PEEL_TITLE[n];
    peelBtn.setAttribute('aria-pressed', String(n > 0));
    refade();
  }
  on(peelBtn, 'click', () => {
    if (!meshes.length) return;
    clearMissed();
    setPeel((peel + 1) % PEEL_TEXT.length);
  });

  // Is the skull there, and solid? (Not when it is glass: then it is see-through already.)
  const skullSolid = () => meshes.some((m) => m.userData.source === 'skeleton' && m.userData.shown && !m.userData.glass);

  // ---------------------------------------------------------------- see-through skull
  // The braincase, the face, the jaw and the teeth; the bones inside them stay solid.
  const SHELL = new Set(['frontal bone', 'parietal bone', 'temporal bone', 'occipital bone', 'zygomatic bone', 'nasal bone', 'maxilla', 'mandible']);
  const inShell = (m) => m.userData.part.kind === 'tooth' || SHELL.has(m.userData.part.base);
  let xray = false;
  let headBottom = Infinity; // lowest point of the skull, in metres up from the feet
  const xrayBtn = document.createElement('button');
  xrayBtn.type = 'button';
  xrayBtn.id = 'xray';
  xrayBtn.hidden = true;
  $('play').appendChild(xrayBtn); // (above Peel when both show; with Peel it reaches the deep jaw muscles)
  function setXray(on) {
    xray = on;
    xrayBtn.textContent = on ? 'Solid skull' : 'See inside skull';
    xrayBtn.setAttribute('aria-pressed', String(on));
    xrayBtn.title = on ? 'Make the skull solid again' : 'Make the outer skull see-through, to reach the bones inside it';
    for (const m of meshes) m.userData.ghost = on && inShell(m);
    redress();
  }
  on(xrayBtn, 'click', () => setXray(!xray));
  // The button is offered while locked on the head or close to it, and while the skull is
  // see-through. (In the Muscles quiz the head takes in the neck, so its centre is lower.)
  function syncXrayButton() {
    // (In a pose the head can be anywhere: near it is then within a head's width of its middle.)
    const by = posed() ? Math.hypot(view.tx - head.x, view.ty - head.y, view.tz - head.z) < 0.2 : view.ty > headBottom - 0.04;
    const near = (lock && lock.key === 'head') || (view.dist < homeDist * 0.5 && by);
    const show = !within && skullSolid() && (xray || (near && meshes.length > 0));
    if (xrayBtn.hidden === show) xrayBtn.hidden = !show;
  }

  // ---------------------------------------------------------------- pointer, wheel and keyboard input
  const pointers = new Map();
  let gesture = null; // {moved, slide, startX, startY, vx, vy, pinched, resumed, restX, restY, restAt}
  let pinch = null;
  let lastMove = 0;
  let hoverAt = null; // the mouse's last place, looked up once per frame

  const pinchState = () => {
    const [a, b] = [...pointers.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };

  on(canvas, 'pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button > 2) return;
    if (flying) return;
    // A first finger means no other is down, so anything still held is a finger whose lift was never
    // reported (iOS can drop it when a finger slides off the screen in a wide pinch). Forget it, or
    // every later drag counts as a pinch and taps stop picking.
    if (e.isPrimary && pointers.size) forgetTouches();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stopMotion();
    if (pointers.size === 1) {
      const slide = e.pointerType === 'mouse' && (e.button !== 0 || e.shiftKey);
      gesture = { moved: false, slide, startX: e.clientX, startY: e.clientY, vx: 0, vy: 0 };
    } else if (pointers.size === 2) {
      if (gesture) { gesture.moved = true; gesture.pinched = true; gesture.resumed = false; gesture.vx = gesture.vy = 0; }
      framed = null;
      inertia = null;
      pinch = pinchState();
      grip = null;
    }
  });
  on(canvas, 'pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse') { hoverAt = [e.clientX, e.clientY]; requestRender(); }
      return;
    }
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (pointers.size === 1 && gesture && gesture.pinched && !gesture.resumed) {
      // Two fingers never lift at the same instant. The one left behind after a pinch only moves
      // the view again once it has clearly stayed down and moved on purpose.
      const now = performance.now();
      if (now - gesture.restAt > 220 && Math.hypot(e.clientX - gesture.restX, e.clientY - gesture.restY) > 14) {
        gesture.resumed = true;
        lastMove = now;
      }
    } else if (pointers.size === 1 && gesture) {
      if (!gesture.moved && Math.hypot(e.clientX - gesture.startX, e.clientY - gesture.startY) > (e.pointerType === 'mouse' ? 4 : 9)) {
        gesture.moved = true;
        framed = null;
        canvas.classList.add('dragging');
        if (hovered) { const h = hovered; hovered = null; paint(h); }
      }
      if (gesture.moved) {
        if (gesture.slide) pan(dx, dy);
        else turnAndSlide(dx, dy);
        const now = performance.now();
        const dt = Math.max(1, now - lastMove);
        lastMove = now;
        gesture.vx = gesture.vx * 0.6 + (dx / dt) * 0.4;
        gesture.vy = gesture.vy * 0.6 + (dy / dt) * 0.4;
      }
    } else if (pointers.size === 2 && pinch) {
      const now = pinchState();
      pan(now.x - pinch.x, now.y - pinch.y);
      applyCamera();
      if (now.dist > 0 && pinch.dist > 0) zoomAt(pinch.dist / now.dist, now.x, now.y);
      pinch = now;
    }
  });
  const release = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    canvas.classList.remove('dragging');
    if (pointers.size === 1) {
      pinch = null;
      if (gesture) {
        const [left] = [...pointers.values()];
        Object.assign(gesture, { resumed: false, restX: left.x, restY: left.y, restAt: performance.now(), vx: 0, vy: 0 });
      }
    } else if (pointers.size === 0) {
      pinch = null;
      const coasting = gesture && gesture.moved && !gesture.slide && (!gesture.pinched || gesture.resumed);
      if (coasting && !reducedMotion && performance.now() - lastMove < 80) {
        const speed = Math.hypot(gesture.vx, gesture.vy);
        if (speed > 0.08) inertia = { vx: gesture.vx, vy: gesture.vy };
      }
    }
  };
  on(canvas, 'pointerup', release);
  on(canvas, 'pointercancel', release);
  on(canvas, 'lostpointercapture', release); // a finger the page no longer follows has lifted, as far as we know
  // Leaving the page mid-gesture (another app, the home screen) ends it.
  on(document, 'visibilitychange', () => { if (document.hidden) forgetTouches(); });
  function forgetTouches() {
    pointers.clear();
    pinch = null;
    gesture = null;
    gestureDist = 0;
    canvas.classList.remove('dragging');
  }
  on(canvas, 'pointerleave', (e) => { if (e.pointerType === 'mouse' && !pointers.size) { hoverAt = [-1e5, -1e5]; requestRender(); } });
  on(canvas, 'contextmenu', (e) => e.preventDefault()); // the right button slides the view

  // A click only counts when the pointer did not travel, so moving the view never picks a bone.
  on(canvas, 'click', (e) => {
    if (gesture && gesture.moved) return;
    game.pick(e.clientX, e.clientY);
  });

  let lastWheel = -Infinity;
  on(canvas, 'wheel', (e) => {
    e.preventDefault();
    const now = performance.now();
    lastWheel = now;
    if (flying || now - wheeled < 180) { wheeled = now; return; }
    stopMotion();
    framed = null;
    const k = e.ctrlKey ? 0.012 : e.deltaMode === 1 ? 0.05 : 0.0016;
    if (grip && Math.hypot(e.clientX - grip.x, e.clientY - grip.y) > 12) grip = null; // (the pointer has gone to something else)
    zoomAt(Math.exp(clamp(e.deltaY, -300, 300) * k), e.clientX, e.clientY);
  }, { passive: false });

  // Trackpad pinch in Safari on a Mac arrives as gesture events (touch pinches are handled above).
  let gestureDist = 0;
  on(canvas, 'gesturestart', (e) => { e.preventDefault(); gestureDist = view.dist; });
  on(canvas, 'gesturechange', (e) => {
    e.preventDefault();
    if (pointers.size || !e.scale || flying) return;
    framed = null;
    view.dist = gestureDist / e.scale;
    limit();
    requestRender();
  });
  on(canvas, 'gestureend', (e) => { e.preventDefault(); gestureDist = 0; });

  on($('zoom-in'), 'click', () => { framed = null; flyTo(limited({ ...view, dist: Math.max(closest(), view.dist * 0.55) }), 260); });
  on($('zoom-out'), 'click', () => { framed = null; flyTo(limited({ ...view, dist: Math.min(homeDist * 1.15, view.dist / 0.55) }), 260); });

  // ---------------------------------------------------------------- frame loop
  let lastFrame = performance.now();
  function tick(now) {
    if (disposed) return;
    const dt = Math.min(50, now - lastFrame);
    lastFrame = now;
    if ('covered' in stage.dataset) { requestAnimationFrame(tick); return; } // (a page lies over it: nothing to draw, src/reader.js)
    if (spring.active) {
      spring.step(dt);
      dirty = true;
    }
    if (inertia) {
      turnAndSlide(inertia.vx * dt, inertia.vy * dt);
      const decay = Math.exp(-dt / 320);
      inertia.vx *= decay;
      inertia.vy *= decay;
      if (Math.hypot(inertia.vx, inertia.vy) < 0.01) inertia = null;
    }
    if (within) stepInside(dt, now);
    if (move) stepPose(now);
    stepMat(dt);
    if (tinting && !(move && !(move.t0 > 0))) stepStrain(dt);
    if (dirty) {
      dirty = false;
      applyCamera();
      if (hoverAt) {
        const [x, y] = hoverAt;
        hoverAt = null;
        if (!pointers.size) hover(x, y);
      }
      layoutOverlay();
      syncXrayButton();
      if (within) { if (within.draw(scene, leaving ? null : view)) dirty = true; syncScale(); } else renderer.render(scene, camera);
    }
    requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- poses
  // The body is either at rest in a pose (`posture`; null is the way the model stands) or moving
  // into one (`move`). At rest every mesh holds its vertices where the pose puts them, so nothing
  // else here needs to know about poses. To move, the meshes in sight go back to their standing
  // vertices and are drawn through the joints (`loosen`), the joints go from where they are to the
  // pose over `move.ms` (`stepPose`), and on arrival the meshes are written out again (`settle`,
  // `bake`). A mesh out of sight is left as it is and written out when it is next shown (arrange).
  // Whatever needs the meshes where they are (a tap, a part's button, a layer coming on) first
  // brings the body to where it is going (`settle`).
  let jointQ = null, jointT = null; // every joint's place now: a turn and a shift (rig.js, `solve`)
  let turns = null; // every joint's turn against its parent now
  let offset = [0, 0]; // and how far the body stands from where it stood, sideways and forward
  let duals = null; // the joints' places as the shader reads them
  let bones = null; // what three.js asks of a skeleton: the texture of them
  const poses = new Map(); // a pose's joints, worked out when first asked for
  function startRig(data) {
    rig = createRig(data);
    jointQ = new Float32Array(rig.n * 4);
    jointT = new Float32Array(rig.n * 3);
    duals = new Float32Array(rig.n * 12); // 12 numbers a joint: turn, shift, and whether it twists
    turns = new Float32Array(rig.still().q);
    for (let j = 0; j < rig.n; j++) duals[j * 12 + 8] = rig.joints[j].tw ? 1 : 0;
    const texture = new DataTexture(duals, rig.n * 3, 1, RGBAFormat, FloatType);
    bones = { boneTexture: texture, update() {} };
    place(turns, 0, 0);
  }
  function poseOf(id) {
    const spec = POSES.find((p) => p.id === id);
    if (!spec) return null;
    if (!poses.has(id)) poses.set(id, { ...rig.pose(spec), id, name: spec.name, sanskrit: spec.sanskrit, view: spec.view || {} });
    return poses.get(id);
  }
  // Puts the joints where the turns `q` have them, the body standing on the floor.
  function place(q, sx, sz) {
    const box = rig.solve(q, sx, sz, jointQ, jointT);
    for (let j = 0; j < rig.n; j++) dualOf(jointQ, jointT, j, duals, j * 12);
    bones.boneTexture.needsUpdate = true;
    return box;
  }
  // The body's size in a pose, for the camera: how tall, and how far it reaches from its axis.
  function sizeFor(p) {
    if (!p) return { height: standing, halfWidth: HALF_WIDTH };
    const b = p.box;
    const reach = Math.max(Math.abs(b[0]), Math.abs(b[3]), Math.abs(b[2] - AXIS_Z), Math.abs(b[5] - AXIS_Z));
    return { height: Math.max(b[4], 0.3), halfWidth: Math.max(reach * 1.05, 0.2) };
  }

  // A mesh's standing vertices, and the joints each follows, kept the first time it is posed.
  function rigged(m) {
    const u = m.userData, g = m.geometry;
    if (!u.part.rest) u.part.rest = { pos: g.attributes.position.array.slice(), nor: g.attributes.normal.array.slice() };
    if (!g.attributes.skinIndex) {
      const skin = skinOf(u.part);
      g.setAttribute('skinIndex', new BufferAttribute(skin.index, 4));
      g.setAttribute('skinWeight', new BufferAttribute(skin.weight, 4, true));
    }
  }
  // Whether a mesh (or the see-through copy of one) is drawn through the joints.
  function follow(m) {
    const on = !!move && (m.userData.of || m).userData.loose === true;
    m.isSkinnedMesh = on;
    m.skeleton = bones;
    m.frustumCulled = !on;
  }
  // A mesh goes back to its standing vertices, to be drawn through the joints while the body moves.
  function loosen(m) {
    const u = m.userData, g = m.geometry;
    rigged(m);
    if (u.pose && !u.loose) {
      g.attributes.position.array.set(u.part.rest.pos);
      g.attributes.normal.array.set(u.part.rest.nor);
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    }
    u.loose = true; // (u.pose stays: it is the pose the mesh was last measured in)
    follow(m);
  }
  // Writes a mesh's vertices where the joints now put them (the same sums as the shader's), and
  // measures it again.
  function bake(m) {
    const u = m.userData, g = m.geometry;
    const upright = u.loose ? true : !u.pose; // its vertices are the standing ones
    u.loose = false;
    follow(m);
    if (u.pose === posture && upright === !posture) return;
    rigged(m);
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    const R = u.part.rest.pos, RN = u.part.rest.nor;
    const count = P.length / 3;
    if (!posture) { if (!upright) { P.set(R); N.set(RN); } } else {
      const skin = u.part.skin, I = skin.index, Wt = skin.weight, D = duals;
      let j0 = -1, rx = 0, ry = 0, rz = 0, rw = 1, dx = 0, dy = 0, dz = 0, dw = 0;
      for (let i = 0; i < count; i++) {
        const o = i * 4, v = i * 3;
        const x = R[v], y = R[v + 1], z = R[v + 2], nx = RN[v], ny = RN[v + 1], nz = RN[v + 2];
        let twist = 1; // how much of the vertex's place is the blend of the turns
        if (Wt[o] === 255) {
          // one joint alone, as nearly every vertex has: its place as it is
          if (I[o] !== j0) { j0 = I[o]; const a = j0 * 12; rx = D[a]; ry = D[a + 1]; rz = D[a + 2]; rw = D[a + 3]; dx = D[a + 4]; dy = D[a + 5]; dz = D[a + 6]; dw = D[a + 7]; }
        } else {
          j0 = -1;
          const a = I[o] * 12, w0 = Wt[o] / 255;
          const ax = D[a], ay = D[a + 1], az = D[a + 2], aw = D[a + 3];
          rx = ax * w0; ry = ay * w0; rz = az * w0; rw = aw * w0;
          dx = D[a + 4] * w0; dy = D[a + 5] * w0; dz = D[a + 6] * w0; dw = D[a + 7] * w0;
          twist = D[a + 8] * w0;
          for (let k = 1; k < 4; k++) {
            let w = Wt[o + k] / 255;
            if (!w) continue;
            const b = I[o + k] * 12;
            twist += D[b + 8] * w;
            if (ax * D[b] + ay * D[b + 1] + az * D[b + 2] + aw * D[b + 3] < 0) w = -w;
            rx += D[b] * w; ry += D[b + 1] * w; rz += D[b + 2] * w; rw += D[b + 3] * w;
            dx += D[b + 4] * w; dy += D[b + 5] * w; dz += D[b + 6] * w; dw += D[b + 7] * w;
          }
          const l = 1 / Math.hypot(rx, ry, rz, rw);
          rx *= l; ry *= l; rz *= l; rw *= l; dx *= l; dy *= l; dz *= l; dw *= l;
          twist = Math.min(1, twist * 4);
        }
        // by the blend of the joints' turns
        let cx = ry * z - rz * y + rw * x, cy = rz * x - rx * z + rw * y, cz = rx * y - ry * x + rw * z;
        let px = x + 2 * (ry * cz - rz * cy) + 2 * (rw * dx - dw * rx + ry * dz - rz * dy);
        let py = y + 2 * (rz * cx - rx * cz) + 2 * (rw * dy - dw * ry + rz * dx - rx * dz);
        let pz = z + 2 * (rx * cy - ry * cx) + 2 * (rw * dz - dw * rz + rx * dy - ry * dx);
        cx = ry * nz - rz * ny + rw * nx; cy = rz * nx - rx * nz + rw * ny; cz = rx * ny - ry * nx + rw * nz;
        let mx = nx + 2 * (ry * cz - rz * cy), my = ny + 2 * (rz * cx - rx * cz), mz = nz + 2 * (rx * cy - ry * cx);
        if (twist < 1) {
          // and where each joint by itself would put it, averaged
          let lx = 0, ly = 0, lz = 0, ex = 0, ey = 0, ez = 0;
          for (let k = 0; k < 4; k++) {
            const w = Wt[o + k] / 255;
            if (!w) continue;
            const b = I[o + k] * 12, qx = D[b], qy = D[b + 1], qz = D[b + 2], qw = D[b + 3], ux = D[b + 4], uy = D[b + 5], uz = D[b + 6], uw = D[b + 7];
            let tx = qy * z - qz * y + qw * x, ty = qz * x - qx * z + qw * y, tz = qx * y - qy * x + qw * z;
            lx += w * (x + 2 * (qy * tz - qz * ty) + 2 * (qw * ux - uw * qx + qy * uz - qz * uy));
            ly += w * (y + 2 * (qz * tx - qx * tz) + 2 * (qw * uy - uw * qy + qz * ux - qx * uz));
            lz += w * (z + 2 * (qx * ty - qy * tx) + 2 * (qw * uz - uw * qz + qx * uy - qy * ux));
            tx = qy * nz - qz * ny + qw * nx; ty = qz * nx - qx * nz + qw * ny; tz = qx * ny - qy * nx + qw * nz;
            ex += w * (nx + 2 * (qy * tz - qz * ty)); ey += w * (ny + 2 * (qz * tx - qx * tz)); ez += w * (nz + 2 * (qx * ty - qy * tx));
          }
          px = lx + (px - lx) * twist; py = ly + (py - ly) * twist; pz = lz + (pz - lz) * twist;
          mx = ex + (mx - ex) * twist; my = ey + (my - ey) * twist; mz = ez + (mz - ez) * twist;
        }
        P[v] = px; P[v + 1] = py; P[v + 2] = pz;
        N[v] = mx; N[v + 1] = my; N[v + 2] = mz;
      }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    g.computeBoundingBox();
    g.computeBoundingSphere(); // (u.centre is this sphere's centre, so it moves too)
    u.radius = g.boundingSphere.radius;
    u.out.set(u.centre.x, 0, u.centre.z - AXIS_Z);
    if (u.out.length() < 0.03) u.out.set(0, 0, u.part.group === 'spine' ? -1 : 1);
    else u.out.normalize();
    u.pose = posture;
  }
  function findHead() {
    const b = boxOf(meshes.filter((m) => m.userData.source === 'skeleton' && m.userData.part.group === 'skull' && m.userData.part.base !== 'hyoid bone'));
    headBottom = b.min.y;
    b.getCenter(head);
  }

  // Moves the body into a pose ('' or null: back to the way it stands). `ms`: how long to take;
  // left out, a second or two by how far the joints have to go.
  let asked = 0; // the latest pose asked for, while the joints for it are fetched
  let preparingPose = false;
  // (Gives a promise: of true once the body is on its way, false if there is no such pose; it
  // fails if the joints of a layer could not be fetched.)
  function setPose(id, ms) {
    if (!rig || disposed || within || (id && !POSES.some((p) => p.id === id))) return Promise.resolve(false); // (an opened organ stays where it was opened)
    const mine = ++asked;
    preparingPose = true;
    return readyPoses().then(() => (mine !== asked || disposed || within ? false : startPose(id, ms)))
      .finally(() => { if (mine === asked) preparingPose = false; });
  }
  // The joints of every layer in the scene: fetched the first time they are wanted.
  // (With the muscles', how far each pose stretches and works them; the same file.)
  const readyPoses = () => Promise.all([...[...here].map(loadSkins), here.has('muscles') && loadStrain().then((s) => { strain = strain || s; })]);
  function startPose(id, ms) {
    const to = id ? poseOf(id) : null;
    if (to === posture) return true;
    if (!turns) turns = new Float32Array(rig.still().q);
    const from = { q: new Float32Array(turns), sx: offset[0], sz: offset[1] };
    const target = to || rig.still();
    // Where an arm or a leg would pass through another part of the body on the straight way
    // there, the body goes by way of standing: two moves, each of its own length.
    const upright = rig.still();
    const round = to && rig.clash(from.q, target.q) > 0.03 && Math.max(rig.clash(from.q, upright.q), rig.clash(upright.q, target.q)) < rig.clash(from.q, target.q);
    const length = (a, b) => clamp(600 + rig.apart(a, b) * 9, 900, 2000);
    posture = to;
    const timed = ms === undefined;
    if (timed) ms = round ? length(from.q, upright.q) : length(from.q, target.q);
    if (reducedMotion) ms = 0;
    move = { from, to: round && ms > 0 ? upright : target, t0: null, ms, then: round && ms > 0 ? { to: target, ms: timed ? length(upright.q, target.q) : ms } : null };
    for (const m of meshes) if (m.userData.shown) loosen(m);
    for (const copy of spot.children) follow(copy);
    place(from.q, from.sx, from.sz);
    // The camera: the whole body in its new shape, from where the pose is best seen.
    unlock();
    framed = null;
    const size = sizeFor(to);
    height = size.height;
    halfWidth = size.halfWidth;
    mid = height / 2;
    measure();
    flyTo(poseView(), Math.max(ms + (move.then ? move.then.ms : 0), 1));
    hideMat();
    syncPoseChip();
    strainTo(ms + (move.then ? move.then.ms : 0));
    if (ms <= 0) settle();
    requestRender();
    return true;
  }
  // The view a pose is best seen from: the whole body, from the side the pose names.
  const poseView = () => ({ yaw: ((posture && posture.view.yaw) || 0) * DEG, ...homeView() });
  function stepPose(now) {
    // One frame is drawn through the joints before the clock starts: the graphics card makes its
    // shaders for that on the first frame, which can take a moment.
    if (move.t0 === null) { move.t0 = -1; dirty = true; return; }
    if (move.t0 < 0) move.t0 = now;
    // (`held`: the checks stop the move part of the way, to look at it.)
    const t = move.held !== undefined ? move.held : move.ms > 0 ? clamp((now - move.t0) / move.ms, 0, 1) : 1;
    if (t >= 1 && move.then) {
      // standing, half way: on to the pose from here
      move = { from: { q: new Float32Array(move.to.q), sx: move.to.sx, sz: move.to.sz }, to: move.then.to, t0: now, ms: move.then.ms, then: null };
      return;
    }
    if (t >= 1) { settle(); return; }
    const e = ease(t);
    rig.blend(move.from.q, move.to.q, e, turns);
    offset = [move.from.sx + (move.to.sx - move.from.sx) * e, move.from.sz + (move.to.sz - move.from.sz) * e];
    place(turns, offset[0], offset[1]);
    dirty = true;
  }
  // The body is where it was going: every mesh in sight is written out there.
  function settle() {
    if (!move) return;
    if (move.then) move.to = move.then.to;
    turns.set(move.to.q);
    offset = [move.to.sx, move.to.sz];
    place(turns, offset[0], offset[1]);
    move = null;
    for (const m of meshes) if (m.userData.shown) bake(m);
    for (const copy of spot.children) follow(copy);
    findHead();
    placeMat();
    requestRender();
  }

  // The pose's name on the screen, in English and Sanskrit: a button, the way back to standing.
  const poseBtn = document.createElement('button');
  poseBtn.type = 'button';
  poseBtn.id = 'posechip';
  poseBtn.hidden = true;
  poseBtn.title = 'Back to standing';
  $('play').appendChild(poseBtn);
  // It fades in and out, and from one name to the next (nothing appears or
  // disappears suddenly).
  // The page fades it (`.gone` in index.html); when it has gone, it goes or takes its new name. The
  // timer is for a fade that never runs (the page out of sight).
  let chipTimer = 0;
  function syncPoseChip() {
    unlockBtn.classList.toggle('stacked', !!posture); // "Around the arm" above it
    clearTimeout(chipTimer);
    if (poseBtn.hidden || reducedMotion) { nameChip(); return; }
    poseBtn.classList.add('gone');
    chipTimer = setTimeout(nameChip, 1500);
  }
  on(poseBtn, 'transitionend', (e) => { if (e.target === poseBtn && e.propertyName === 'opacity' && poseBtn.classList.contains('gone')) nameChip(); });
  // The key to the muscles' colours goes with the name while they show.
  const keyed = () => EXPLORE && strainOn && !!strain && !!posture && layersOn.has('muscles');
  let keyShown = false;
  function syncKey() { if (posture && keyed() !== keyShown) syncPoseChip(); }
  function nameChip() {
    keyShown = keyed();
    clearTimeout(chipTimer);
    if (!posture) { poseBtn.hidden = true; return; }
    const names = document.createElement('span');
    const b = document.createElement('b'), small = document.createElement('small'), x = document.createElement('i');
    b.textContent = posture.name;
    small.textContent = posture.sanskrit;
    small.lang = 'sa-Latn';
    x.textContent = '\u2715';
    x.setAttribute('aria-hidden', 'true');
    names.append(b, small);
    if (keyed()) {
      const key = document.createElement('small');
      key.className = 'strainkey';
      for (const word of ['Stretched', 'Worked']) { const dot = document.createElement('i'); dot.className = word.toLowerCase(); key.append(dot, word + ' '); }
      names.append(key);
    }
    poseBtn.replaceChildren(names, x);
    poseBtn.setAttribute('aria-label', `${posture.name}, ${posture.sanskrit}. Back to standing`);
    if (poseBtn.hidden) {
      poseBtn.classList.add('gone');
      poseBtn.hidden = false;
      void poseBtn.offsetWidth; // (so that it starts from nothing)
    }
    poseBtn.classList.remove('gone');
  }
  on(poseBtn, 'click', () => { setPose('').catch(() => {}); });

  // The mat: a faint sheet on the floor under a posed body, with a finer edge, so that a pose on
  // the floor reads as one. It lies under the lowest point of what is shown, along the pose's
  // longer side. (1.9 m by 0.68 m, its corners rounded.) It fades in once the body has arrived and
  // out as the body leaves, where it lay.
  const matShape = new Shape();
  {
    const w = 0.95, h = 0.34, r = 0.035;
    matShape.moveTo(-w + r, -h);
    matShape.lineTo(w - r, -h); matShape.quadraticCurveTo(w, -h, w, -h + r);
    matShape.lineTo(w, h - r); matShape.quadraticCurveTo(w, h, w - r, h);
    matShape.lineTo(-w + r, h); matShape.quadraticCurveTo(-w, h, -w, h - r);
    matShape.lineTo(-w, -h + r); matShape.quadraticCurveTo(-w, -h, -w + r, -h);
  }
  const mat = new Group();
  const matSheet = new Mesh(new ShapeGeometry(matShape, 6), new MeshBasicMaterial({ color: 0x7088b8, transparent: true, opacity: 0.09, depthWrite: false, side: DoubleSide }));
  const matEdge = new LineLoop(new BufferGeometry().setFromPoints(matShape.getPoints(6)), new LineBasicMaterial({ color: 0x9fb4dc, transparent: true, opacity: 0.32, depthWrite: false }));
  matSheet.renderOrder = matEdge.renderOrder = -1;
  mat.add(matSheet, matEdge);
  mat.rotation.x = -Math.PI / 2;
  mat.visible = false;
  scene.add(mat);
  let matSpot = null; // where it should lie ({ x, y, z, turn }); null: it should not be there
  let matGlow = 0; // how much of it shows, 0 to 1
  const MAT_IN = 600, MAT_OUT = 350; // ms
  const matThere = () => !!matSpot && mat.rotation.z === matSpot.turn && Math.hypot(mat.position.x - matSpot.x, mat.position.z - matSpot.z) < 1e-4;
  function glowMat(v) {
    matGlow = v;
    mat.visible = v > 0;
    const e = v * v * (3 - 2 * v);
    matSheet.material.opacity = 0.09 * e;
    matEdge.material.opacity = 0.32 * e;
    dirty = true;
  }
  // One frame on: what is not where it should be fades out and then comes in at its new place; a
  // layer put on or off under the body only moves the floor by a little, and the mat glides there.
  function stepMat(dt) {
    if (!matSpot) { if (matGlow > 0) glowMat(reducedMotion ? 0 : Math.max(0, matGlow - dt / MAT_OUT)); return; }
    if (!matThere()) {
      if (matGlow > 0 && !reducedMotion) { glowMat(Math.max(0, matGlow - dt / MAT_OUT)); return; }
      mat.rotation.z = matSpot.turn;
      mat.position.set(matSpot.x, matSpot.y, matSpot.z);
    }
    const off = matSpot.y - mat.position.y;
    if (off) {
      mat.position.y = Math.abs(off) < 1e-4 || reducedMotion ? matSpot.y : mat.position.y + off * (1 - Math.exp(-dt / 90));
      dirty = true;
    }
    if (matGlow < 1) glowMat(reducedMotion ? 1 : Math.min(1, matGlow + dt / MAT_IN));
  }
  // (`now`: at once, for the checks.)
  function hideMat(now) {
    matSpot = null;
    if (now) glowMat(0);
  }
  function placeMat() {
    matSpot = null;
    if (!posture || move) return;
    let low = Infinity;
    for (const m of meshes) if (m.userData.shown) low = Math.min(low, m.geometry.boundingBox.min.y);
    if (low === Infinity) return;
    const b = posture.box;
    matSpot = { x: (b[0] + b[3]) / 2, y: low - 0.003, z: (b[2] + b[5]) / 2, turn: b[3] - b[0] > b[5] - b[2] ? 0 : Math.PI / 2 };
  }

  // ---------------------------------------------------------------- stretched and worked
  // In a pose the muscles take a colour by how far it stretches them and how hard it works them:
  // blue for stretched, orange for worked, the stronger the more, between the two for both (the
  // numbers: build/build-strain.mjs). Each muscle has a material of its own for it, whose colour
  // goes from one pose's to the next's along with the move. In a quiz they are their own colour.
  const STRETCHED = new Color(0x1f8fff), WORKED = new Color(0xff5a14), RESTING = new Color(0xb58a80), OWN = new Color(ITEM_COLORS.muscles);
  let strain = null; // { <pose>: { s, w } }, once fetched
  let strainOn = true; // the switch in the Poses menu
  let tinting = null; // { t, ms } while the colours are on their way
  // How strongly a number shows, 0 to 1. A stretch under a third of the way is not felt as one; a
  // pose held by a third of a muscle's strength is hard work.
  const showsStretch = (v) => clamp((v - 30) / 65, 0, 1) ** 1.2;
  const showsWork = (v) => clamp((v - 4) / 36, 0, 1) ** 0.8;
  const strainOf = (m, id) => { const n = strain && strain[id], i = m.userData.at; return n ? { s: n.s[i] || 0, w: n.w[i] || 0 } : null; };
  function strainColor(m, id, out) {
    const n = strainOf(m, id);
    if (!n) return out.copy(OWN);
    const s = showsStretch(n.s), w = showsWork(n.w), k = Math.max(s, w);
    out.copy(RESTING);
    if (k > 0) out.lerp(new Color().copy(STRETCHED).lerp(WORKED, w / (s + w)), k);
    return out;
  }
  const muscleMeshes = () => meshes.filter((m) => m.userData.source === 'muscles' && m.userData.part.kind === 'muscle');
  // The colours go to where they should be now, over `ms`.
  function strainTo(ms) {
    if (!strain && posture && here.has('muscles')) loadStrain().then((s) => { if (!disposed && !strain) { strain = s; strainTo(600); syncKey(); } }).catch(() => {});
    const id = strainOn && strain && posture ? posture.id : '';
    let fresh = false;
    for (const m of muscleMeshes()) {
      const u = m.userData;
      if (!u.strain) {
        if (!id) continue;
        u.strain = ITEMS.muscles.clone();
        fresh = true;
      }
      u.strainFrom = u.strain.color.clone();
      u.strainGoal = strainColor(m, id, new Color());
    }
    tinting = { t: 0, ms: reducedMotion ? 0 : ms, off: !id };
    if (fresh) redress();
    if (tinting.ms <= 0) stepStrain(0);
    requestRender();
  }
  function stepStrain(dt) {
    tinting.t += dt;
    const e = tinting.held !== undefined && move ? ease(tinting.held) : tinting.ms > 0 ? ease(clamp(tinting.t / tinting.ms, 0, 1)) : 1;
    for (const m of muscleMeshes()) {
      const u = m.userData;
      if (!u.strain || !u.strainGoal) continue;
      u.strain.color.copy(u.strainFrom).lerp(u.strainGoal, e);
      const g = ghosts.get(u.strain); // (seen as glass, it is another material)
      if (g) for (const k in g) g[k].color.copy(u.strain.color);
    }
    dirty = true;
    if (e < 1) return;
    const off = tinting.off;
    tinting = null;
    if (!off) return;
    for (const m of muscleMeshes()) { const u = m.userData; if (u.strain) { const g = ghosts.get(u.strain); if (g) for (const k in g) g[k].dispose(); ghosts.delete(u.strain); u.strain.dispose(); u.strain = null; } }
    redress();
  }
  function setStrain(on) {
    if (strainOn === on) return;
    strainOn = on;
    if (posture) strainTo(600);
    syncKey();
  }
  // What a tapped muscle's panel says of it in the pose.
  function strainStats(h) {
    if (!EXPLORE || !strainOn || !strain || !posture || h.layer !== 'muscles') return null;
    const m = h.item.meshes[h.part] || h.item.meshes[0], n = strainOf(m, posture.id);
    return n && n.s + n.w > 0 ? [{ label: 'Stretch', value: n.s + '%' }, { label: 'Work', value: n.w + '%' }] : null;
  }

  // ---------------------------------------------------------------- start and end
  // (A canvas given a new size is blank until drawn: drawn at once, so no blank frame shows.)
  const resizer = new ResizeObserver(() => { resize(); if (disposed) return; applyCamera(); layoutOverlay(); if (within) within.draw(scene, leaving ? null : view); else renderer.render(scene, camera); });
  resizer.observe(stage);
  resize();
  Object.assign(view, homeView());
  applyCamera();
  on(canvas, 'webglcontextrestored', requestRender);
  requestAnimationFrame(tick);

  // ---------------------------------------------------------------- the layers
  // Each layer's file is fetched and its meshes added the first time it is wanted; the skeleton's
  // first of all, since the others sit on it.
  const loaded = {}; // source -> Promise, then true
  const here = new Set(); // the layers whose meshes are in the scene
  function ensure(source) {
    if (!loaded[source]) {
      loaded[source] = (source === 'skeleton' ? Promise.resolve() : ensure('skeleton')).then(() => loadLayer(source))
        // (A layer that comes while the body is posed needs its joints before it can be shown.)
        .then((model) => (posture || move ? loadSkins(source).then(() => model) : model)).then((model) => {
        if (disposed) return;
        if (source === 'skeleton') {
          standing = height = model.height;
          mid = height / 2;
          if (model.rig) startRig(model.rig);
        }
        addMeshes(model.parts, source);
        here.add(source);
        if (source === 'skeleton') findHead();
        buildExplore(source);
      }).catch((err) => { delete loaded[source]; if (err && !err.layer) err.layer = source; throw err; }); // (the layer that did not come, for the explorer's message)
    }
    return loaded[source];
  }
  const ready = ensure('skeleton').then(() => {
    if (disposed) return;
    resize();
    Object.assign(view, homeView());
    jumpRow.hidden = false; // the parts of the body, while exploring (a quiz shows them too)
    requestRender();
  });

  // Which meshes are drawn, and which as glass. Drawn: the layers that are on (a quiz's one layer),
  // and the skeleton under any of them. Glass: exploring, a layer further out than one that is on;
  // the skeleton when it is only the guide around the organs or the nervous system; and always the
  // skin and the Nervous system's eyeballs. With the organs and the nervous system both on, the
  // nervous system's detailed brain stands for the organs' one, and the organs' eyes for its eyes.
  function arrange() {
    settle();
    const on = EXPLORE ? layersOn : new Set([system]);
    const inner = Math.max(-1, ...[...on].map((k) => DEPTH[k]));
    const both = on.has('nerves') && on.has('organs');
    for (const m of meshes) {
      const u = m.userData;
      const src = u.source, k = u.part.kind;
      u.shown = (on.has(src) || (src === 'skeleton' && on.size > 0))
        && !(both && ((src === 'organs' && u.part.base === 'brain') || (src === 'nerves' && k === 'organ')));
      u.glass = on.has(src) ? DEPTH[src] < inner : src === 'skeleton' && inner >= 2;
      if (k === 'skin' || (src === 'nerves' && k === 'organ')) u.glass = true;
      if (u.shown && u.pose !== posture) {
        // a mesh that was out of sight when the body last moved (its joints are there by now,
        // but for a layer that arrived at the very moment a pose was chosen: then when they come)
        if (u.part.rig) bake(m);
        else { u.shown = false; loadSkins(src).then(() => { if (!disposed && !move) arrange(); }, () => {}); }
      }
    }
    peelable = ['muscles', 'organs', 'nerves'].filter((k) => on.has(k) && meshes.some((m) => m.userData.source === k && m.userData.shown && !m.userData.glass));
    syncPeel();
    if (xray && !skullSolid()) xray = false, setXray(false);
    syncRegions();
    if (lock) {
      // (The part locked on keeps its meshes, of whichever layers now show.)
      const [, , list] = REGIONS[lock.key] || [];
      if (list) { lock.part = new Set(list(lock.side)); for (const m of meshes) if (m.userData.part.kind === 'skin') lock.part.add(m); } else lock = null;
      syncLock();
    }
    setPeel(peel);
    placeMat();
    // (Muscles put on in a pose come in its colours.)
    if (EXPLORE && posture && on.has('muscles') && muscleMeshes().some((m) => !m.userData.strain)) strainTo(0);
    syncKey();
  }

  // ---------------------------------------------------------------- exploring
  // Every part of a layer is something to read about while exploring: the items of its main set,
  // and the rest grouped by name (a tooth, a tendon, a muscle left out of the main set). Nothing is
  // asked and nothing counted: the one thing marked is what was tapped last.
  const explore = {}; // source -> items
  function buildExplore(source) {
    const S = SETS[source];
    const list = S.itemsFor(false).map((it) => ({ ...it, layer: source, meshes: [], anchors: [], labels: null }));
    const pseudo = new Map();
    for (const m of meshes) {
      const u = m.userData;
      if (u.source !== source || u.part.kind === 'skin' || (source === 'nerves' && u.part.kind === 'organ')) continue;
      let it = u.part.kind === KIND_OF[source] ? list.find((x) => x.has(u.part.base)) : null;
      if (!it) {
        const a = S.describe(u.part, false);
        it = pseudo.get(a.name);
        if (!it) {
          it = { id: 'about:' + a.name, name: a.name, blurb: [a.blurb, !a.tag && a.why && a.why + '.'].filter(Boolean).join(' '), stats: a.stats, layer: source, pseudo: true, meshes: [] };
          pseudo.set(a.name, it);
        }
      }
      u.xitem = it;
      it.meshes.push(m);
    }
    explore[source] = [...list.filter((it) => it.meshes.length), ...pseudo.values()];
  }
  const exploreItems = () => Object.entries(explore).filter(([k]) => layersOn.has(k)).flatMap(([, list]) => list);
  // Puts the body as the layers that are on want it.
  function arrangeExplore() {
    if (!EXPLORE || disposed) return;
    comeOut(0);
    for (const m of meshes) { const u = m.userData; u.item = u.xitem; u.about = null; u.peek = false; }
    peeked = [];
    if (quiz.selected && !layersOn.has(quiz.selected.layer)) quiz.selected = null;
    items = exploreItems();
    arrange();
    requestRender();
  }
  function setLayers(keys) {
    layersOn = new Set(keys.filter((k) => SETS[k]));
    arrangeExplore(); // what is already here shows at once
    return Promise.all([ready, ...[...layersOn].map(ensure)]).then(() => arrangeExplore());
  }
  // What a ray through this point meets, as things to tell: the first solid part of a layer that
  // is on, and before it the glass ones it went through (a glass rib in front of a lung). Stops at
  // the first solid mesh, of a layer or of the guide.
  function walk(clientX, clientY) {
    aim(clientX, clientY);
    if (within && !leaving) return within.hits(ray).slice(0, MAX_HITS).map(({ item, part }) => ({ layer: item.layer, item, part }));
    const out = [], met = ray.intersectObjects(seeable, false).map((h) => h.object);
    for (const [i, m] of met.entries()) {
      const u = m.userData;
      const see = u.glass || u.ghost;
      if (layersOn.has(u.source) && u.xitem && !out.some((o) => o.item === u.xitem)) out.push({ layer: u.source, item: u.xitem, part: u.xitem.meshes.indexOf(m), solid: !see });
      if (see) continue;
      if (layersOn.has(u.source)) for (const n of inner(met, i)) out.push({ layer: n.userData.source, item: n.userData.xitem, part: n.userData.xitem.meshes.indexOf(n), solid: false });
      break;
    }
    // The solid one first: it is what is seen there. Then the glass ones, front to back, and what is inside it.
    return out.sort((a, b) => b.solid - a.solid).slice(0, MAX_HITS).map(({ layer, item, part }) => ({ layer, item, part }));
  }
  // Everything under a tap. A finger is only so precise: a tap on nothing, or on the guide (a bone
  // under the muscles), looks around within reach, as a quiz does.
  function hitsAt(clientX, clientY) {
    if (!meshes.length) return [];
    settle();
    let hits = walk(clientX, clientY);
    const reach = coarse ? 14 : 5;
    for (const r of [reach * 0.5, reach]) {
      for (const [ax, ay] of AROUND) {
        if (hits.length) return hits;
        hits = walk(clientX + ax * r, clientY + ay * r);
      }
    }
    return hits;
  }
  // (`inside`: it can be opened; what the button for it says.)
  // (`deeper`: inside the organ, the button leads on down from this part: what it says.)
  const about = (h) => ({ name: h.item.name, blurb: h.item.blurb, stats: strainStats(h) ? [...(h.item.stats || []), ...strainStats(h)] : h.item.stats, inside: insideOf(h.item) ? `Look inside ${insideOf(h.item).the}` : null,
    deeper: within && !leaving && within.organ.deeper && h.item.fine !== undefined ? within.organ.deeper : (within && !leaving && h.item.leads) || null });
  function select(h) {
    const before = quiz.selected;
    const it = h ? h.item : null;
    quiz.selected = it;
    quiz.selectedPart = h ? h.part : 0;
    if (within && !leaving) { within.select(it); requestRender(); return; }
    if (before && before !== it) paint(before);
    if (it) paint(it);
    else { syncSpot(); requestRender(); }
  }
  const alive = (h) => layersOn.has(h.layer);
  // Search (src/search.js): a thing it found, as a tap on it gives it; a promise (null: not here).
  // A part of the Every sets (`bases`) is told as the item it is in, framed on that part; inside an
  // opened organ, its parts, and those of what is close up in it (`far`: `reach` leads there). `turnTo` frames it, and first lays it bare: the muscles over it
  // peeled away, the skull see-through for a bone inside it. `layersFor`: its layer, and of those
  // on none further in, which would turn it to glass.
  function find(t) {
    if (within && !leaving) {
      const it = within.items.find((x) => x.id === t.id), far = it ? null : within.deep.find((x) => x.id === t.id);
      return Promise.resolve(it || far ? { layer: t.layer, item: it || far, part: 0, far: !!far } : null);
    }
    const it = (explore[t.layer] || []).find((x) => x.id === t.id);
    if (!it) return Promise.resolve(null);
    const own = t.bases ? it.meshes.filter((m) => t.bases.includes(m.userData.part.base)) : it.meshes;
    return Promise.resolve({ layer: t.layer, item: it, part: Math.max(0, it.meshes.indexOf(own[0])), own });
  }
  function turnTo(h) {
    if (within && !leaving && deep && !h.far) { rise(); return; } // (a part of the whole organ, asked for from close up)
    if (within || !h.item.meshes) return;
    const own = h.own || h.item.meshes;
    const top = Math.min(...own.map((m) => m.userData.part.layer || 99));
    if (top < 99 && peel < top - 1 && peelable.includes(h.layer)) setPeel(top - 1);
    if (h.layer === 'skeleton' && !xray && skullSolid() && own.every((m) => m.userData.part.group === 'skull' && !inShell(m))) setXray(true);
    frame(h.item, h.part, 1100); // (a gentler move than a quiz's, from wherever the view was)
  }
  // A part of the models close up (`far`): the way down to them first, once the organ stands open, or on from the one to
  // the other. A promise: true when the view is there.
  async function reach(h) {
    const made = within, there = () => within === made && !leaving;
    while (there() && (flying || within.moving)) await new Promise((ok) => { requestAnimationFrame(ok); });
    if (!there()) return false;
    const stage = h.item.last ? 2 : 1;
    if (!(await goDeeper(within.stands() ? { close: true, leads: stage === 2 } : { fine: -1, stage }))) return false;
    while (there() && !within.stands()) { requestRender(); await new Promise((ok) => { requestAnimationFrame(ok); }); } // (it grows in as the view gets there)
    return there();
  }
  const layersFor = (key, on) => [...on.filter((k) => DEPTH[k] < DEPTH[key]), key];

  // ---------------------------------------------------------------- inside an organ
  // An organ with an entry in inside-parts.js can be opened while exploring (inside.js): from its
  // panel, or by pinching on into it while it is the one picked. The camera is then locked onto
  // it, closer than it comes to anything else, and taps are about its parts. Pinching out past the
  // furthest, or the explorer's way back, goes back to the body as it was seen before. The
  // explorer (src/explore.js) keeps the panel and the buttons; `game.dive` and `game.surface` are
  // how a pinch tells it.
  let from = null; // the view, and the part locked on, to go back to
  let leaving = false;
  let pushed = 1; // how far a pinch has gone on past where the view stops
  // On the way in or out the view flies by itself, and one hand at a time has the camera: a finger
  // or a wheel still going then does nothing until it is lifted, or rests, and starts again.
  let flying = 0; // ms still to go
  let wheeled = -1e9; // when a wheel was last turned during a flight
  const insideOf = (it) => (it && it.layer === 'organs' && !it.inside && INSIDES[it.id]) || null;
  const frontBtn = document.createElement('button');
  frontBtn.type = 'button';
  frontBtn.id = 'front';
  frontBtn.hidden = true;
  $('play').appendChild(frontBtn);
  function syncFront(open) {
    frontBtn.textContent = open ? 'Close ' + within.organ.the : 'Open ' + within.organ.the;
    frontBtn.setAttribute('aria-pressed', String(!open));
    frontBtn.dataset.open = open ? '1' : '';
  }
  on(frontBtn, 'click', () => {
    if (!within || leaving) return;
    const open = !frontBtn.dataset.open;
    within.go('open', open ? 1 : 0, reducedMotion ? 0 : 600);
    syncFront(open);
    requestRender();
  });
  // An organ that moves in life moves here once it is open (motion.js), with its controls.
  const motionBar = createMotionBar($('play'), { on, redraw: () => requestRender(), begun: () => { if (within && within.breath) makeRoom(); } });
  let heartPlayback = 1;
  function syncHeartbeat() {
    if (within?.organ === INSIDES.heart) within.motion?.setPlayback(heartPlayback);
  }
  // What flows through it (flow.js) has a switch there, and the choice is kept from one visit to the next.
  const FLOW_KEY = 'body-flow-v1';
  let flowOn = false;
  try { flowOn = localStorage.getItem(FLOW_KEY) === '1'; } catch (err) { /* storage is off */ }
  const flowSwitch = () => within && within.flow && {
    ...within.organ.flow,
    on: flowOn,
    set(to) {
      flowOn = to;
      try { localStorage.setItem(FLOW_KEY, to ? '1' : '0'); } catch (err) { /* storage is off */ }
      if (within && !leaving) {
        within.go('flow', to ? 1 : 0, reducedMotion ? 0 : 350);
        // The view moves up to it, or back, unless it has been moved or zoomed by hand meanwhile (turned, it stays turned).
        const there = to ? views.open : views.flow;
        if (there && ['tx', 'ty', 'tz', 'shift'].every((k) => Math.abs(view[k] - there[k]) < (k === 'shift' ? 2 : 0.001)) && Math.abs(view.dist / there.dist - 1) < 0.01) {
          if (to) views.flow = flowView();
          flyTo(to ? views.flow : views.open, 500);
        }
      }
      requestRender();
    },
  };
  // The lungs do not move as a whole, but the models close up do, as they breathe (breathing.js): the controls come
  // with the models and go with them. The air and the blood have the same switch; they are part of what there is to
  // see there, so they are on until switched off.
  const AIR_KEY = 'body-air-v1';
  let airOn = true, breathUp = false;
  try { airOn = localStorage.getItem(AIR_KEY) !== '0'; } catch (err) { /* storage is off */ }
  const airSwitch = () => ({
    ...within.organ.runs,
    on: airOn,
    waits: () => !within || (!within.breath.playing && within.breath.amount <= 0),
    set(to) {
      airOn = to;
      try { localStorage.setItem(AIR_KEY, to ? '1' : '0'); } catch (err) { /* storage is off */ }
      if (within && !leaving) within.go('flow', to ? 1 : 0, reducedMotion ? 0 : 350);
      requestRender();
    },
  });
  function syncBreath() {
    const up = !leaving && within.stands() && (breathUp || !descent);
    if (up === breathUp) return;
    breathUp = up;
    motionBar.show(up ? within.breath : null, up ? airSwitch() : null);
    if (up) within.go('flow', airOn ? 1 : 0, 0);
    else within.breath.still(reducedMotion ? 0 : 300);
  }
  // Play is pressed: the words told on arriving make way, and what they left no room for is shown larger, clear of the
  // controls. Not if the view has been moved by hand since, nor while a part is being read about.
  let arrival = null; // { stage, view }: where the last flight went
  function makeRoom() {
    if (!arrival || !game.moves || !game.moves()) return;
    const v = arrival.view;
    if (!['tx', 'ty', 'tz'].every((k) => Math.abs(view[k] - v[k]) < 1e-5) || Math.abs(view.dist / v.dist - 1) > 0.01) return;
    const to = frameOf(within.facing(null, arrival.stage), arrival.stage, view.yaw, view.pitch, motionBar.top());
    arrival.view = to;
    flyTo(to, 700);
  }
  // The view an organ is opened with, and the one while its flow is on: higher, since the controls would lie over the
  // lower end of what it runs through, and as large as there is room for.
  const views = { open: null, flow: null };
  function flowView() {
    const floor = motionBar.top();
    if (floor === null) return { ...views.open };
    const b = views.box.clone();
    b.min.y = Math.max(b.min.y, new Vector3(0, within.flow.lowest, 0).applyMatrix4(within.body.matrix).y - 0.004);
    return fit(b, 1, 0, floor);
  }
  // A promise of true once the organ is opening (false if something else came first).
  // Everything is loaded and made ready before anything moves (`prepare` in inside.js).
  let wanted = 0;
  let nearer = false; // a pinch is what opens it (goOn)
  // The organ picked may be opened next: its file is fetched and read while the panel is read.
  const insideFor = (it, parts, organ = insideOf(it)) => createInside({ parts, organ, fine: parts.fine, place: placeOf(it.meshes.filter((m) => !organ.side || !m.userData.part.side || m.userData.part.side === organ.side)), renderer, camera, pick: COLORS.selected, whole: it.meshes[0] });
  // The organ's file, and with it what else it draws (the lungs' finer airways: without them it still opens).
  const loadWith = (id, organ) => Promise.all([loadInside(id), organ.fine ? loadAirways().catch(() => null) : null, organ.closeup ? loadModel(organ.closeup).catch(() => null) : null, organ.further ? loadModel(organ.further).catch(() => null) : null]).then(([parts, fine, close, further]) => { parts.fine = fine; parts.close = close; parts.further = close && further; return parts; });
  function readyInside(it) {
    const organ = insideOf(it);
    if (!organ || within) return;
    loadWith(it.id, organ).then(async (parts) => {
      mendNormals(parts, organ.crease);
      await shapeMotion(parts);
      // Where the browser builds the graphics card's programs beside its own work, those too.
      if (disposed || within || quiz.selected !== it || !renderer.extensions.has('KHR_parallel_shader_compile')) return null;
      const trial = insideFor(it, parts);
      return trial.prepare(scene, true).finally(() => trial.dispose());
    }).catch(() => {});
  }
  function goInside(it) {
    const organ = insideOf(it);
    if (!organ || within) return Promise.resolve(false);
    const mine = ++wanted;
    const pinched = nearer;
    nearer = false;
    const off = () => disposed || mine !== wanted || within || !EXPLORE || !layersOn.has('organs');
    return loadWith(it.id, organ).then(async (parts) => {
      mendNormals(parts, organ.crease);
      await shapeMotion(parts);
      if (off()) return false;
      if (typeof settle === 'function') settle();
      const pose = posture;
      const made = insideFor(it, parts);
      try { await made.prepare(scene); } catch (err) { console.warn(err); } // (then it is made ready on the way, as it goes)
      if (off()) { made.dispose(); return false; }
      if (move || posture !== pose) { made.dispose(); nearer = pinched; return goInside(it); } // (the body has moved meanwhile)
      select(null);
      framed = null;
      within = made;
      from = { view: { ...view }, lock };
      leaving = false;
      const b = new Box3();
      for (const m of within.meshes) if (!m.userData.item.outer) b.union(tmpBox.setFromBufferAttribute(m.geometry.attributes.position).applyMatrix4(m.matrixWorld));
      const size = b.getSize(new Vector3()).length();
      lock = { key: 'inside', name: organ.the, part: new Set(), center: b.getCenter(new Vector3()), reach: size * 0.5, maxDist: homeDist, minDist: size * 0.28 };
      const to = fit(b, organ.room || 1.12, 0);
      lock.maxDist = to.dist * 1.6;
      if (pinched) to.dist = clamp(view.dist, lock.minDist, to.dist); // (a pinch goes on inward: never back out first)
      forgetTouches();
      flying = reducedMotion ? 0 : 900;
      // Seen from the side it is opened on, wherever the body's pose has turned that.
      const face = new Vector3(...organ.look).transformDirection(within.body.matrix);
      syncHeartbeat();
      motionBar.show(within.motion, flowSwitch()); // (it waits for play)
      Object.assign(views, { box: b, open: to, flow: null });
      const side = { yaw: Math.atan2(face.x, face.z), pitch: clamp(Math.asin(face.y), -MAX_PITCH, MAX_PITCH) };
      flyTo({ ...to, ...side }, 1000);
      within.go('shown', 1, reducedMotion ? 0 : 650, 150);
      within.go('open', 1, reducedMotion ? 0 : 900, 750);
      syncFront(true);
      frontBtn.hidden = false;
      if (within.flow && flowOn) {
        within.go('flow', 1, reducedMotion ? 0 : 400, 1500); // (once the way in is over)
        // (The way in goes to its higher view, set before anything is drawn but after the panel has the organ's text, which it has to clear.)
        setTimeout(() => {
          if (disposed || within !== made || leaving) return;
          views.flow = flowView();
          if (pinched) views.flow.dist = Math.min(views.flow.dist, to.dist);
          flyTo({ ...views.flow, ...side }, 1000);
        }, 0);
      }
      requestRender();
      return true;
    });
  }
  const tmpBox = new Box3();
  // ---- deeper: the lungs' finer airways and what they lead to, close up (airways.js, closeup.js)
  // The way down from a branch to the model is one flight: the point looked at goes there while the view is
  // still wide, and the eye then comes on at an even pace, each second some three times nearer, turning a
  // little so that the depth shows. A finger or a wheel stops it where it is.
  let descent = null; // { t, ms, from, to, done }
  let deep = false; // the view is well inside: the way back leads to the whole organ first
  function endDescent(arrived) {
    const d = descent;
    descent = null;
    if (!arrived && within) within.free();
    if (d && d.done) d.done(arrived);
  }
  function flight(to, ms, lead = 0.45) {
    if (descent) endDescent(false);
    spring.stop(MOVES);
    inertia = null;
    framed = null;
    forgetTouches();
    return new Promise((done) => {
      if (reducedMotion || ms <= 0) { Object.assign(view, to); requestRender(); done(true); return; }
      descent = { t: 0, ms, lead, from: { ...view }, to: { ...to, yaw: view.yaw + turn(view.yaw, to.yaw) }, done };
      requestRender();
    });
  }
  function stepDescent(dt) {
    const d = descent;
    d.t = Math.min(1, d.t + dt / d.ms);
    const e = (x) => x * x * (3 - 2 * x), go = e(d.t), place = d.lead > 0 ? e(Math.min(1, d.t / d.lead)) : e(Math.max(0, (d.t - 1) / -d.lead + 1));
    for (const k of ['tx', 'ty', 'tz']) view[k] = d.from[k] + (d.to[k] - d.from[k]) * place;
    for (const k of ['yaw', 'pitch', 'shift']) view[k] = d.from[k] + (d.to[k] - d.from[k]) * go;
    view.dist = Math.exp(Math.log(d.from.dist) + (Math.log(d.to.dist) - Math.log(d.from.dist)) * go);
    dirty = true;
    if (d.t >= 1) endDescent(true);
  }
  // The view that shows what `f` (`facing` in inside.js) says is to be shown, corners of a box and balls, from the side
  // that `yaw` and `pitch` say, between a panel that comes down to `ceiling` (or none) and what lies over the view
  // from `floor` down.
  function frameOf(f, stage, yaw, pitch, floor = null, ceiling = null) {
    const eye = new Vector3(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw)), right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), up = new Vector3().crossVectors(eye, right);
    const span = [[1e9, -1e9], [1e9, -1e9]]; // (how far it reaches to the sides and up and down, as seen from there)
    for (const [p, r] of [...f.corners.map((c) => [c, 0]), ...f.balls.map((o) => [o.at, o.reach])]) [right, up].forEach((axis, k) => { const x = p.dot(axis); span[k][0] = Math.min(span[k][0], x - r); span[k][1] = Math.max(span[k][1], x + r); });
    const wide = (span[0][1] - span[0][0]) / 2, high = (span[1][1] - span[1][0]) / 2, mid = f.at.clone();
    mid.addScaledVector(right, (span[0][0] + span[0][1]) / 2 - mid.dot(right)).addScaledVector(up, (span[1][0] + span[1][1]) / 2 - mid.dot(up));
    return fit(new Box3().setFromCenterAndSize(mid, tmp.set(wide * 2, high * 2, wide * 2)), stage === 2 ? 1.06 : 1.04, 0, floor, ceiling);
  }
  // A promise of what is there to tell about (false if there is no way down from this item, or the flight was stopped).
  function goDeeper(it) {
    if (!within || leaving) return Promise.resolve(false);
    const d = within.descend(it);
    if (!d) return Promise.resolve(false);
    // It is looked at from the side, so that its whole length shows: of the two sides, the one a short turn on from here.
    let yaw = view.yaw;
    const pitch = clamp(view.pitch, -0.35, 0.5), level = Math.hypot(d.way.x, d.way.z);
    if (d.fresh && level > 0.25) {
      const round = Math.atan2(d.way.x, d.way.z), off = Math.acos(clamp(-Math.tan(pitch) * d.way.y / level, -1, 1));
      const one = turn(view.yaw, round + off), two = turn(view.yaw, round - off);
      yaw += Math.abs(one - 0.3) < Math.abs(two - 0.3) ? one : two;
    }
    const f = within.facing(d.fresh ? new Vector3(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw)) : null, d.stage);
    // (the panel that tells about it comes down to about there; lower where it has the button that leads on)
    const to = { ...frameOf(f, d.stage, yaw, pitch, frontBtn.getBoundingClientRect().top - 4, f.onward ? Math.min(H * 0.42, 276) : Math.min(H * 0.4, 250)), yaw, pitch };
    const far = Math.abs(Math.log(view.dist / to.dist)), ms = clamp(far * 950, 900, 6500);
    arrival = null;
    return flight(to, ms).then((ok) => { if (!ok || !within || leaving) return false; arrival = { stage: d.stage, view: { ...to } }; return within.told(d.stage); });
  }
  // Back out to the whole organ, as it was opened.
  function rise() {
    if (!within || leaving || !views.open) return;
    within.free();
    const far = Math.log(views.open.dist / view.dist);
    flight({ ...views.open, yaw: view.yaw, pitch: view.pitch }, clamp(far * 600, 500, 3200), -0.5);
  }
  // The measure at the top of the view: how long a round length is on the screen, where the eye is looking.
  const scaleBar = document.createElement('div');
  scaleBar.id = 'scale';
  scaleBar.hidden = true;
  scaleBar.innerHTML = '<i></i><b></b>';
  $('play').appendChild(scaleBar);
  let scaleText = '';
  function syncScale() {
    const on = !!(within && !leaving && within.airways && within.state.shown >= 1);
    if (scaleBar.hidden === on) scaleBar.hidden = !on;
    if (!on) return;
    const perPx = worldPerPx(), want = perPx * 84; // metres
    const mag = 10 ** Math.floor(Math.log10(want)), step = [1, 2, 5, 10].find((x) => x * mag >= want * 0.75) * mag;
    const mm = step * 1000, text = mm >= 10 ? `${+(mm / 10).toPrecision(2)} cm` : `${+mm.toPrecision(2)} mm`;
    scaleBar.firstChild.style.width = `${(step / perPx).toFixed(1)}px`;
    if (text !== scaleText) { scaleText = text; scaleBar.lastChild.textContent = text; }
    const is = !!views.open && view.dist < views.open.dist * 0.45;
    if (is !== deep) { deep = is; if (game.deep) game.deep(deep, within.organ); }
  }
  // Back to the body: the organ closes, the body comes back round it and the view returns.
  function comeOut(ms = 700) {
    wanted++;
    if (!within) return;
    if (reducedMotion) ms = 0;
    if (descent) endDescent(false);
    if (deep) { deep = false; if (game.deep) game.deep(false, within.organ); }
    scaleBar.hidden = true;
    if (!leaving) {
      select(null);
      leaving = true;
      frontBtn.hidden = true;
      motionBar.show(null);
      if (within.motion) within.motion.still(ms);
      if (within.breath) { breathUp = false; within.breath.still(ms); }
      arrival = null;
      within.go('flow', 0, ms * 0.3);
      lock = from.lock;
      forgetTouches();
      flying = ms;
      flyTo({ ...from.view }, ms * 1.3);
    }
    within.go('open', 0, ms * 0.6);
    within.go('shown', 0, ms * 0.7, ms * 0.35);
    if (ms <= 0) stepInside(0);
    requestRender();
  }
  function stepInside(dt, now = performance.now()) {
    flying = Math.max(0, flying - dt);
    if (descent) stepDescent(dt);
    if (within.step(dt)) dirty = true;
    // (It waits for the way in to end, so that opening has the whole of the device to itself.)
    if (within.breath) syncBreath();
    const clock = within.motion || (within.breath && (breathUp || within.breath.amount > 0) ? within.breath : null);
    if (clock && (leaving || !(flying || within.moving)) && clock.step(now)) { dirty = true; motionBar.follow(); }
    if (!leaving || within.moving) return;
    within.dispose();
    within = null;
    leaving = false;
    flying = 0;
    dirty = true;
  }
  // A pinch that goes on: into the organ picked, once it more than fills the screen, or out of
  // the one that is open, once the view is as far off as it goes. True when it has done so.
  function goOn(factor) {
    if (within) {
      if (leaving) return true;
      pushed = factor > 1 && view.dist >= lock.maxDist * 0.995 ? pushed * factor : 1;
      if (pushed < 1.3) return false;
      pushed = 1;
      if (game.surface) game.surface();
      return true;
    }
    const it = quiz.selected;
    if (!EXPLORE || factor >= 1 || !insideOf(it) || !game.dive) return false;
    const b = boxOf(it.meshes), c = b.getCenter(centre);
    const wide = b.getSize(tmp).length() * 0.4; // metres, about what is seen of it from any side
    if (tmp.set(view.tx, view.ty, view.tz).distanceTo(c) > wide * 1.5) return false;
    if (view.dist > Math.max(fit(b, insideOf(it).room || 1.12, 0).dist * 0.65, MIN_DIST * 1.02)) return false;
    nearer = true;
    game.dive();
    nearer = false;
    return false; // (the pinch goes on until everything is ready to open)
  }

  // A preview refresh waits for the body to settle and for any open organ to close. Restore
  // the pose before rebuilding a lock: both its centre and its reach depend on the pose.
  const viewBusy = () => pointers.size > 0 || gestureDist > 0 || performance.now() - lastWheel < 180 ||
    !!inertia || spring.active || preparingPose || !!move || !!tinting || !!within || [...layersOn].some((k) => !here.has(k));
  const captureView = () => ({ ...view, pose: posture ? posture.id : '', lock: lock && { key: lock.key, side: lock.side }, peel, xray });
  async function restoreView(saved) {
    if (disposed || !EXPLORE || within || !saved || ![...MOVES, 'shift'].every((k) => Number.isFinite(saved[k]))) return;
    const { yaw, tx, ty, tz, dist, shift, pitch, pose } = saved;
    if (pose !== (posture ? posture.id : '') && !(await setPose(pose, 0))) return;
    if (disposed || !EXPLORE || within) return;
    stopMotion();
    framed = null;
    measure();
    unlock();
    if (saved.lock) lockOn(saved.lock.key, saved.lock.side);
    if (peelable.length && Number.isInteger(saved.peel)) setPeel(clamp(saved.peel, 0, PEEL_TEXT.length - 1));
    if (skullSolid()) setXray(!!saved.xray);
    spring.jump(limited({ yaw, tx, ty, tz, dist, shift: clamp(shift, -H / 2, H / 2), pitch }));
    applyCamera();
    requestRender();
  }

  // ---------------------------------------------------------------- a quiz on one layer
  function enter(key, g) {
    return Promise.all([ready, ensure(key)]).then(() => {
      if (disposed) return null;
      comeOut(0);
      select(null);
      game = g;
      quiz = g.quiz;
      setSystem(key);
      for (const m of meshes) m.userData.item = null;
      hovered = null;
      framed = null;
      missed = null;
      peel = 0;
      arrange();
      fine = null;
      setLevel(false);
      resize(); // the stat bar is back, so the body sits lower
      return api;
    });
  }
  function leave(g) {
    for (const l of labelOrder) l.el.remove();
    labelOrder = [];
    for (const it of items) it.labels = null;
    game = g;
    quiz = g.quiz;
    setSystem('explore');
    hovered = null;
    framed = null;
    missed = null;
    remainingOn = false;
    peel = 0;
    arrangeExplore();
    jumpRow.hidden = false;
    canvas.classList.remove('pointing');
    resize();
  }

  function dispose() {
    disposed = true;
    ac.abort();
    resizer.disconnect();
    if (within) within.dispose();
    motionBar.remove();
    frontBtn.remove();
    scaleBar.remove();
    spot.clear();
    // (The geometries are kept for the next visit: they go back to the way the body stands.)
    move = null;
    for (const m of meshes) {
      const u = m.userData;
      if (!u.pose) continue;
      if (!u.loose) { m.geometry.attributes.position.array.set(u.part.rest.pos); m.geometry.attributes.normal.array.set(u.part.rest.nor); }
      m.geometry.computeBoundingBox();
      m.geometry.computeBoundingSphere();
    }
    if (bones) bones.boneTexture.dispose();
    for (const m of meshes) m.geometry.dispose(); // frees this renderer's copy; the data is kept for the next visit
    for (const m of new Set([...Object.values(MATS), ...Object.values(ITEMS), ...Object.values(HOVERS), ...Object.values(REMAINS), ...Object.values(THROUGH), ...Object.values(THROUGH_EYE),
      ...[...ghosts.values()].flatMap((g) => Object.values(g)), ...tints.values(), ...eyeLooks.values(), FADED, FAINT])) m.dispose();
    xrayBtn.remove();
    peelBtn.remove();
    unlockBtn.remove();
    clearTimeout(chipTimer);
    poseBtn.remove();
    for (const o of [matSheet, matEdge]) { o.geometry.dispose(); o.material.dispose(); }
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    overlay.textContent = '';
    jumpRow.hidden = true;
    jumpRow.textContent = '';
    delete window.__quiz;
  }

  // Small hook for automated checks. (`byId`, `items`: the quiz's or, exploring, of the layer the
  // explorer has in mind for the next quiz.)
  const focus = () => (EXPLORE ? (explore[game.focus] || []).filter((it) => !it.pseudo) : items);
  window.__quiz = {
    view, meshes, project, flyTo, requestRender, hitItem, setXray, look, hitsAt,
    lock: () => lock && lock.key,
    goInside, comeOut, goDeeper, rise, get descending() { return !!descent; }, get flying() { return flying; }, pickInside: (id) => { const it = within && within.items.find((x) => x.id === id); within.select(it || null); requestRender(); },
    get inside() { return within && { organ: within.organ, items: within.items, meshes: within.meshes, state: within.state, motion: within.motion, flow: within.flow, breath: within.breath, airways: within.airways, close: within.close, tiny: within.near, moving: within.moving, leaving, hits: (x, y) => { aim(x, y); return within.hits(ray); }, near: (x, y) => { aim(x, y); const h = ray.intersectObjects(within.motion ? within.motion.now() : within.meshes, false)[0]; return h && h.point; } }; },
    tapAt: (x, y) => { const m = castNear(x, y, coarse ? 14 : 5, null); return m && m.userData.part.base; }, // for checks
    items: () => focus(),
    get quiz() { return quiz; },
    get byId() { return new Map(focus().map((it) => [it.id, it])); },
    get system() { return system; },
    get layers() { return [...layersOn]; },
    setPose, poseOf, settle,
    holdPose: (t) => { if (move) { move.held = t; if (tinting) tinting.held = t; requestRender(); } },
    poseView: () => poseView(),
    hideMat,
    get mat() { return !!matSpot; }, // (it should be there)
    get matGlow() { return matGlow; },
    setStrain, get strain() { return strain; }, get tinting() { return !!tinting; },
    get pose() { return posture ? posture.id : ''; },
    get moving() { return !!move; },
    get rig() { return rig; },
    get size() { return { height, halfWidth, homeDist }; },
    isRight: (...a) => game.isRight(...a), pick: (...a) => game.pick(...a), select: (...a) => game.select(...a), startGame: (...a) => game.startGame(...a),
    nextTarget: (...a) => game.nextTarget(...a),
  };

  const api = {
    ready,
    applyPip(settings) {
      heartPlayback = Number.isFinite(settings?.heartbeat) ? clamp(settings.heartbeat, 0.25, 2) : 1;
      syncHeartbeat();
    },
    get items() { return items; },
    norm,
    configure(q, opt) { setLevel(!!opt); },
    expand: (id) => (SET.standsFor ? SET.standsFor(id, fine) : []),
    paint,
    label,
    unlabel,
    sortLabels,
    resetLabels() { labelOrder = []; },
    sync,
    applyMode,
    hit,
    hitItem,
    frame,
    refit,
    show,
    home() { unlock(); if (peel) setPeel(0); flyTo({ yaw: 0, ...homeView() }); },
    unhover(it) { if (hovered === it) hovered = null; },
    validPart: (it, part) => (it.meshes[part] ? part : 0),
    // The saved game is back: draw, and measure the labels again once the web font is in, since it
    // changes their width.
    started() {
      requestRender();
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
          for (const l of labelOrder) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
          requestRender();
        });
      }
    },
    explore: {
      zoom(factor) { framed = null; flyTo(limited({...view,dist:view.dist*factor}),260); }, pan, reset() { framed = null; flyTo(homeView()); },

      setLayers, hitsAt, about, select, alive, find, turnTo, reach, layersFor, captureView, restoreView, viewBusy, get moving() { return spring.active || !!descent; },
      // The poses there are, moving into one ('' for the way the body stands), and the one it is in.
      poses: POSES.map((p) => ({ id: p.id, name: p.name, sanskrit: p.sanskrit })),
      setPose,
      // The muscles' colours in a pose, by how far it stretches and how hard it works each.
      setStrain, get strainOn() { return strainOn; },
      readyPoses, // (the Poses menu asks for the joints when it opens, so a choice need not wait)
      get pose() { return posture ? posture.id : ''; },
      goInside, readyInside, comeOut, goDeeper, rise, get deep() { return deep; }, get within() { return within && !leaving ? within.organ : null; },
    },
    enter,
    leave,
    dispose,
  };
  return api;
}
