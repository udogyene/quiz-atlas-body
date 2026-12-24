// The eyes: modelled here in code, not a scan, with an iris and a pupil. BodyParts3D's own "eyeball" is a drawn ball with a bump on
// it, 31 mm across; what is kept of it is where it sits. The model has the measures of an adult
// eye: 23.5 mm across and 24.6 mm from front to back (CT scans of 250 adults: 24.2 mm wide, 23.7
// high, 22.0 to 24.8 long; Bekerman, Gottlieb and Vaiman 2014), a cornea 11.7 mm wide (Rüfer,
// Schröder and Erb 2005) that curves more sharply than the white (7.8 mm against 11.75 mm), and an
// iris 3.5 mm behind the front of it, with a pupil of 3.6 mm. Each eye keeps the front of the cornea where the source has it, 17.5 mm ahead of the
// outer rim of the socket, which is where an eye sits.
//
// Both eyes are one mesh, as in the data, and take its place in the scene: taps, framing and poses
// treat it as any other. Its shape is the outside alone, the white and the cornea. What is seen
// through the cornea, the iris and the pupil, is worked out in the shader: the line of sight is
// bent as it enters the cornea and followed to the plane of the iris, so that the iris lies deep
// in the eye and shifts behind the cornea as the view turns. The iris' fibres, the vessels in the
// white and the reflections are drawn there too, so there is no picture to load, and nothing
// moves by itself.
import { BufferGeometry, BufferAttribute, Color, Matrix3, Matrix4, MeshStandardMaterial, Vector3 } from 'three';

// Millimetres, from the centre of the eyeball; +z is where the eye looks.
const BALL = 11.75; // radius of the white
const DOME = 7.8; // radius of the cornea's curve
const LIMBUS = 5.85; // where the two meet: half the cornea's width
const RIM_Z = Math.sqrt(BALL * BALL - LIMBUS * LIMBUS);
const DOME_Z = RIM_Z - Math.sqrt(DOME * DOME - LIMBUS * LIMBUS); // the centre of the cornea's curve
const APEX = DOME_Z + DOME; // the front of the eye
const IRIS_Z = APEX - 3.5;
const APART = 2; // mm further out than the source's balls, which lie nearer the nose than the sockets' middles

const AROUND = 96; // vertices round the eye
const near = (m, k) => Math.round(m * k) / k;

// The outline from the front of the cornea to the back of the eye, as [radius, z].
function outline() {
  const out = [];
  const edge = Math.asin(LIMBUS / DOME);
  for (let i = 0; i <= 9; i++) { const a = (edge * i) / 9; out.push([DOME * Math.sin(a), DOME_Z + DOME * Math.cos(a)]); }
  const from = Math.asin(LIMBUS / BALL);
  for (let i = 1; i <= 38; i++) { const a = from + ((Math.PI - from) * i) / 38; out.push([BALL * Math.sin(a), BALL * Math.cos(a)]); }
  return out;
}

// The mesh for both eyes in place of the source's `geometry` (metres, the body's frame). `eye`
// holds each vertex in its own eye's millimetres, which is what the shader works in.
export function eyesFrom(geometry) {
  geometry.computeBoundingBox();
  const b = geometry.boundingBox;
  const r = (b.max.y - b.min.y) / 2; // of the source's ball
  const y = (b.max.y + b.min.y) / 2;
  const x = b.max.x - r + APART / 1000;
  const z = b.max.z - APEX / 1000;
  const rings = outline();
  const each = 1 + (rings.length - 2) * AROUND + 1;
  const pos = new Float32Array(each * 6), nor = new Float32Array(each * 6), eye = new Float32Array(each * 6);
  const idx = [];
  [x, -x].forEach((cx, side) => {
    const base = side * each;
    let n = base;
    const put = (ex, ey, ez) => {
      eye.set([ex, ey, ez], n * 3);
      pos.set([cx + ex / 1000, y + ey / 1000, z + ez / 1000], n * 3);
      const c = ez > RIM_Z - 1e-4 ? DOME_Z : 0;
      const l = Math.hypot(ex, ey, ez - c);
      nor.set([ex / l, ey / l, (ez - c) / l], n * 3);
      n++;
    };
    put(0, 0, APEX);
    for (const [rad, rz] of rings.slice(1, -1)) for (let i = 0; i < AROUND; i++) { const a = (i / AROUND) * 2 * Math.PI; put(rad * Math.cos(a), rad * Math.sin(a), rz); }
    put(0, 0, -BALL);
    const at = (ring, i) => base + 1 + ring * AROUND + (i % AROUND);
    const last = rings.length - 3;
    for (let i = 0; i < AROUND; i++) {
      idx.push(base, at(0, i), at(0, i + 1));
      for (let k = 0; k < last; k++) idx.push(at(k, i), at(k + 1, i), at(k + 1, i + 1), at(k, i), at(k + 1, i + 1), at(k, i + 1));
      idx.push(at(last, i), base + each - 1, at(last, i + 1));
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setAttribute('eye', new BufferAttribute(eye, 3));
  g.setIndex(new BufferAttribute(new Uint16Array(idx), 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  // Three vertices of one eye that tell which way the eyes look, wherever the body's pose has put them.
  g.userData.marks = [0, 1 + 12 * AROUND, 1 + 12 * AROUND + AROUND / 4];
  return g;
}

// Which way the eyes look: the turn from their own axes to the scene's, read from where the
// vertices now are. (While the body moves between poses the vertices stand still and the graphics
// card turns them: then it is the turn of the joint they follow, the head.)
const P = [new Vector3(), new Vector3(), new Vector3()];
const Q = [new Vector3(), new Vector3(), new Vector3()];
const M = new Matrix4(), N = new Matrix4();
const axes = (v, m) => { // a frame from three points
  const a = v[1].sub(v[0]).normalize(), c = v[2].sub(v[0]).cross(a).negate().normalize();
  return m.makeBasis(a, new Vector3().crossVectors(c, a), c);
};
const turns = new WeakMap();
function turnOf(mesh) {
  const g = mesh.geometry;
  let t = turns.get(g);
  if (!t) turns.set(g, t = { version: -1, m: new Matrix4() });
  if (mesh.isSkinnedMesh && mesh.skeleton && g.attributes.skinIndex) {
    const d = mesh.skeleton.boneTexture.image.data, o = g.attributes.skinIndex.array[0] * 12;
    const [qx, qy, qz, qw] = [d[o], d[o + 1], d[o + 2], d[o + 3]];
    t.version = -1;
    return t.m.set(
      1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw), 0,
      2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw), 0,
      2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy), 0, 0, 0, 0, 1);
  }
  const p = g.attributes.position;
  if (t.version !== p.version) {
    t.version = p.version;
    g.userData.marks.forEach((i, k) => { P[k].fromBufferAttribute(g.attributes.eye, i); Q[k].fromBufferAttribute(p, i); });
    t.m.multiplyMatrices(axes(Q, N), axes(P, M).transpose());
  }
  return t.m;
}
// To be the mesh's onBeforeRender: hands its material the turn from the eyes' axes to the camera's.
const look = new Matrix4();
export function aimEyes(renderer, scene, camera) {
  const u = this.material.userData.eye;
  if (u) { u.value.setFromMatrix4(look.multiplyMatrices(camera.matrixWorldInverse, turnOf(this))); this.material.uniformsNeedUpdate = true; }
}

const f = (x) => near(x, 1e4).toFixed(4);
const PARS = `
varying vec3 vEye;
uniform mat3 eyeTurn;
uniform vec3 eyeTint;
uniform float eyeTinted;
float eyeHash( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
float eyeNoise( vec3 p ) {
	vec3 i = floor( p ), u = fract( p );
	u = u * u * ( 3.0 - 2.0 * u );
	return mix(
		mix( mix( eyeHash( i ), eyeHash( i + vec3( 1, 0, 0 ) ), u.x ), mix( eyeHash( i + vec3( 0, 1, 0 ) ), eyeHash( i + vec3( 1, 1, 0 ) ), u.x ), u.y ),
		mix( mix( eyeHash( i + vec3( 0, 0, 1 ) ), eyeHash( i + vec3( 1, 0, 1 ) ), u.x ), mix( eyeHash( i + vec3( 0, 1, 1 ) ), eyeHash( i + vec3( 1, 1, 1 ) ), u.x ), u.y ), u.z );
}
// The vessels of the white run from the back of the eye toward the iris, wandering and forking.
// The eye is divided round its axis into count strips with one vessel each, or none; how much
// of one is at this place. at: round the axis (0 to 1); back: mm along the eye from the iris' edge.
float eyeVessels( float at, float back, float girth, float count, float seed, float width, float blur ) {
	float sum = 0.0;
	for ( int k = - 1; k <= 1; k ++ ) {
		float strip = floor( at * count ) + float( k );
		float id = mod( strip, count );
		float a = eyeHash( vec3( id, seed, 1.7 ) ), b = eyeHash( vec3( id, seed, 8.3 ) );
		float starts = 1.0 + a * a * 9.0; // how near the iris it comes
		if ( b < 0.25 ) continue;
		float wander = ( eyeNoise( vec3( id * 7.1, back * 0.42, seed ) ) - 0.5 ) * 0.85 + ( eyeNoise( vec3( id * 3.3, back * 1.5, seed + 5.0 ) ) - 0.5 ) * 0.10;
		float side = ( at * count - strip - 0.5 - ( a - 0.5 ) * 0.5 - wander ) * girth / count; // mm to the side of it
		float fork = max( 0.0, starts + 3.0 + 4.0 * b - back ); // nearer the iris than this it is two
		side = abs( abs( side ) - fork * ( 0.10 + 0.10 * a ) );
		float w = width * ( 0.45 + 0.55 * smoothstep( starts, starts + 9.0, back ) ) * ( 0.6 + 0.6 * b );
		float line = 1.0 - smoothstep( w, w + 0.05 + blur, side );
		sum = max( sum, line * smoothstep( starts, starts + 2.5, back ) * w / ( w + blur * 0.6 ) );
	}
	return sum;
}
// The iris at p (mm from its middle).
vec3 eyeIris( vec2 p, float blur ) {
	float r = length( p );
	vec2 d = p / max( r, 1e-3 );
	float t = clamp( ( r - 1.8 ) / 4.05, 0.0, 1.0 ); // 0 at the pupil, 1 at the rim
	float wave = eyeNoise( vec3( d * 5.0, r * 0.5 ) ) - 0.5;
	float fine = eyeNoise( vec3( d * 34.0 + wave * 2.2, r * 0.55 ) );
	float finer = eyeNoise( vec3( d * 78.0 + wave * 3.0, r * 0.9 + 7.0 ) );
	float soft = clamp( blur * 5.0, 0.0, 1.0 ); // far off, the fibres run together
	float fibre = mix( fine * 0.62 + finer * 0.38, 0.5, soft );
	float ring = 0.30 + ( eyeNoise( vec3( d * 6.5, 3.0 ) ) - 0.5 ) * 0.16; // the collarette, a frill a third of the way out
	float inner = 1.0 - smoothstep( ring - 0.05, ring + 0.07, t );
	float hollow = smoothstep( 0.62, 0.8, eyeNoise( vec3( d * 9.0, r * 1.5 + 11.0 ) ) ) * ( 1.0 - soft ); // crypts
	vec3 outer = mix( vec3( 0.085, 0.125, 0.095 ), vec3( 0.36, 0.42, 0.30 ), smoothstep( 0.22, 0.78, fibre ) );
	vec3 warm = mix( vec3( 0.13, 0.065, 0.025 ), vec3( 0.50, 0.29, 0.12 ), smoothstep( 0.2, 0.8, fibre ) );
	vec3 c = mix( outer, warm, clamp( inner + 0.45 * ( 1.0 - smoothstep( 0.25, 0.75, t + wave * 0.5 ) ), 0.0, 1.0 ) );
	c *= 1.0 + 0.45 * ( 1.0 - smoothstep( 0.0, 0.05, abs( t - ring ) ) ) * ( 1.0 - soft );
	c *= 1.0 - 0.5 * hollow * ( 1.0 - inner );
	c *= 1.0 - 0.82 * smoothstep( 0.74, 1.0, t ); // the dark ring at the edge
	c *= smoothstep( -0.01, 0.06 + blur * 0.2, t ); // the brown-black margin of the pupil
	return c;
}
// What the wet surface mirrors, by the direction it is seen in (from the camera's side): a
// window over the viewer's right shoulder, where the scene's lamp is, and a pale room.
float eyeRoom( vec3 d, float soft ) {
	vec3 w = normalize( vec3( 0.45, 0.7, 1.0 ) );
	vec3 across = normalize( cross( vec3( 0.0, 1.0, 0.0 ), w ) );
	vec3 up = cross( w, across );
	float ahead = max( dot( d, w ), 1e-3 );
	vec2 q = abs( vec2( dot( d, across ), dot( d, up ) ) / ahead );
	float pane = ( 1.0 - smoothstep( 0.27 - soft, 0.27 + soft, q.x ) ) * ( 1.0 - smoothstep( 0.36 - soft, 0.36 + soft, q.y ) ) * step( 0.0, dot( d, w ) );
	pane *= mix( 1.0, 0.25 + 0.75 * smoothstep( 0.012, 0.03, q.x ) * smoothstep( 0.012, 0.03, q.y ), clamp( 1.0 - soft * 6.0, 0.0, 1.0 ) );
	return pane * 3.2;
}
// The white at e (mm): warm, pinker toward the back, with faint vessels that thin out toward the iris.
vec3 eyeWhite( vec3 e, float blur ) {
	float back = smoothstep( 7.0, -9.0, e.z );
	float patchy = eyeNoise( e * 0.28 + 4.0 );
	vec3 c = mix( vec3( 0.86, 0.83, 0.78 ), vec3( 0.80, 0.66, 0.58 ), back * ( 0.55 + 0.5 * patchy ) );
	float at = atan( e.y, e.x ) / 6.2831853 + 0.5;
	float behind = ${f(BALL)} * ( acos( clamp( normalize( e ).z, - 1.0, 1.0 ) ) - ${f(Math.asin(LIMBUS / BALL))} );
	float girth = 6.2831853 * max( length( e.xy ), 1.0 );
	float vessels = eyeVessels( at, behind, girth, 17.0, 3.0, 0.085, blur ) * 0.9;
	vessels = max( vessels, eyeVessels( at + 0.013, behind, girth, 43.0, 11.0, 0.03, blur ) * 0.55 );
	vessels *= ( 0.45 + 0.55 * smoothstep( 0.35, 0.65, patchy ) ) * smoothstep( 0.3, 2.5, behind ) * ( 1.0 - 0.75 * clamp( blur * 1.2 - 0.3, 0.0, 1.0 ) );
	return mix( c, vec3( 0.58, 0.14, 0.11 ), vessels * 0.7 );
}
// (END OF PAINT)
vec3 eyeShine = vec3( 0.0 );
vec3 eyeNormal = vec3( 0.0, 0.0, 1.0 );
float eyeOpen = 0.0; // the pupil: nothing comes back out of it
float eyeDeep = 0.0; // behind the cornea
`;
const COLOR = `
{
	float blur = max( length( dFdx( vEye ) ), length( dFdy( vEye ) ) ); // mm a pixel covers
	float r = length( vEye.xy );
	vec3 white = normalize( vEye );
	vec3 dome = normalize( vEye - vec3( 0.0, 0.0, ${f(DOME_Z)} ) );
	float front = step( 0.0, vEye.z );
	float cornea = front * ( 1.0 - smoothstep( ${f(LIMBUS - 0.55)}, ${f(LIMBUS + 0.3)}, r ) );
	vec3 n = normalize( mix( white, dome, cornea ) );
	vec3 toEye = normalize( transpose( eyeTurn ) * vViewPosition ); // toward the camera, in the eye's own axes

	vec3 sclera = eyeWhite( vEye, blur );
	float patchy = eyeNoise( vEye * 0.28 + 4.0 );

	// through the cornea: the line of sight bent at its surface and followed down to the iris
	vec3 ray = refract( - toEye, n, 1.0 / 1.336 );
	float down = ( vEye.z - ${f(IRIS_Z)} ) / max( - ray.z, 0.12 );
	vec2 p = vEye.xy + ray.xy * down;
	float pr = length( p );
	vec3 iris = eyeIris( p, blur );
	float open = 1.0 - smoothstep( 1.8 - blur * 0.5, 1.85 + blur * 0.5, pr );
	iris *= 1.0 - open;
	iris = mix( iris, vec3( 0.10, 0.085, 0.075 ), smoothstep( 5.8, 6.3, pr ) ); // past the iris: the shaded angle of the eye
	vec3 lamp = transpose( eyeTurn ) * normalize( vec3( 0.45, 0.7, 1.0 ) );
	iris *= 1.0 + 0.55 * clamp( dot( normalize( p + 1e-4 ), - lamp.xy ), -0.6, 1.0 ) * smoothstep( 1.5, 5.0, pr ); // light gathers on the far side

	sclera = mix( sclera, eyeTint, eyeTinted );
	iris = mix( iris, eyeTint * 0.5, eyeTinted * 0.22 * smoothstep( 1.8, 2.4, pr ) );
	float edge = front * ( 1.0 - smoothstep( ${f(LIMBUS - 0.75)}, ${f(LIMBUS + 0.35)}, r + 0.25 * ( patchy - 0.5 ) ) );
	diffuseColor.rgb = mix( sclera, iris, edge );
	eyeOpen = open * edge;
	eyeDeep = edge;
	eyeNormal = normalize( eyeTurn * n );

	// the film of tears: sharp on the cornea, softer and broken on the white
	vec3 bumpy = normalize( n + ( vec3( eyeNoise( vEye * 1.3 ), eyeNoise( vEye * 1.3 + 31.0 ), eyeNoise( vEye * 1.3 + 67.0 ) ) - 0.5 ) * 0.10 * ( 1.0 - cornea ) );
	float facing = clamp( dot( bumpy, toEye ), 0.0, 1.0 );
	float mirror = 0.025 + 0.975 * pow( 1.0 - facing, 5.0 );
	vec3 bounce = eyeTurn * reflect( - toEye, bumpy );
	float soft = mix( 0.22, 0.02, cornea ) + clamp( blur * 0.12, 0.0, 0.3 );
	eyeShine = vec3( 1.0, 0.98, 0.94 ) * eyeRoom( bounce, soft ) * mix( 0.05, 0.24, cornea );
	eyeShine += vec3( 0.55, 0.62, 0.72 ) * min( mirror, 0.5 ) * smoothstep( -0.5, 0.9, bounce.y ) * mix( 0.12, 0.5, cornea );
}
`;

// The eyes' material: as they are, or in the colour of a game's mark (`mark`, the material any
// other part would take). A marked eye takes the colour on its white and keeps its iris and pupil.
export function eyeMaterial(mark = null) {
  const mat = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0 });
  const turn = { value: new Matrix3() };
  mat.userData.eye = turn;
  const tint = mark ? mark.color.clone() : new Color(1, 1, 1);
  if (mark) mat.emissive.copy(mark.emissive);
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { eyeTurn: turn, eyeTint: { value: tint }, eyeTinted: { value: mark ? 0.72 : 0 } });
    shader.vertexShader = 'attribute vec3 eye;\nvarying vec3 vEye;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvEye = eye;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <color_fragment>', COLOR)
      .replace('#include <normal_fragment_maps>', 'normal = eyeNormal;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = eyeOpen;') // (so that the pupil has no sheen of its own)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= 1.0 - 0.7 * eyeDeep - 0.3 * eyeOpen;\ntotalEmissiveRadiance += eyeShine;');
  };
  mat.customProgramCacheKey = () => 'eye';
  return mat;
}

// For the opened eye (inside.js): gives a material the look of the same white, or of the same iris,
// on a mesh with the `eye` attribute (mm in the eye's own axes). Called from its onBeforeCompile;
// `mark`: how much of the material's own colour stays (for a pick).
export function paintEye(shader, what, mark = 0) {
  shader.vertexShader = 'attribute vec3 eye;\nvarying vec3 vEye;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvEye = eye;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\n' + PARS.slice(0, PARS.indexOf('// (END OF PAINT)')))
    .replace('#include <color_fragment>', `{
	float blur = max( length( dFdx( vEye ) ), length( dFdy( vEye ) ) );
	diffuseColor.rgb = mix( ${what === 'iris' ? 'eyeIris( vEye.xy, blur ) * 1.25' : 'eyeWhite( vEye, blur )'}, diffuseColor.rgb, ${mark.toFixed(2)} );
}`);
}
