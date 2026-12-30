// The airways beyond the ones the model has: grown by rule into the lobes (public/airways.json,
// build/build-airways.mjs), GENERATED, not scanned, and the panel says so. The file has them all, some 60,000
// down to the terminal bronchioles, and what each one feeds is told from that; but only the first few forks
// are drawn, down to branches of about a millimetre (`DRAWN`), and they are all there from the start: more
// of them, coming and going with the view, were a thicket. What lies beyond is shown by one model, close up
// (closeup.js).
import {
  Group, Mesh, MeshStandardMaterial, InstancedBufferGeometry, InstancedBufferAttribute, BufferAttribute, Vector3, Vector2, Vector4, Matrix4, Color,
} from 'three';

const MM = 0.001;
const DRAWN = 0.65 * MM; // radius: branches as wide as this and wider are drawn
const ACINI_ALVEOLI = 16000; // alveoli to an acinus: 480 million (Ochs and others, 2004) in some 30,000 acini (Haefeli-Bleuer and Weibel, 1988)

// Reads the file: `q` its branches (dx, dy, dz in the file's unit; width and daughters in the fourth).
// Positions in metres in the body's frame (see load.js).
export function treeOf(data, q, frame) {
  const n = data.n, from = new Float32Array(n * 3), to = new Float32Array(n * 3), rad = new Float32Array(n), kids = new Uint8Array(n), parent = new Int32Array(n), gen = new Uint8Array(n), part = new Uint8Array(n);
  const roots = new Map();
  for (let k = 0; k < data.roots.length; k += 6) roots.set(data.roots[k], data.roots.slice(k + 1, k + 6));
  const stack = [], left = [];
  for (let i = 0; i < n; i++) {
    const r = roots.get(i), u = data.unit * MM;
    if (r) {
      parent[i] = -1; gen[i] = r[3]; part[i] = r[4];
      from[i * 3] = (r[0] - frame.cx) * MM; from[i * 3 + 1] = (r[2] - frame.fz) * MM; from[i * 3 + 2] = (frame.cy - r[1]) * MM;
      stack.length = 0; left.length = 0;
    } else {
      const p = stack[stack.length - 1];
      parent[i] = p; gen[i] = gen[p] + 1; part[i] = part[p];
      for (let k = 0; k < 3; k++) from[i * 3 + k] = to[p * 3 + k];
      if (--left[left.length - 1] === 0) { stack.pop(); left.pop(); }
    }
    to[i * 3] = from[i * 3] + q[i * 4] * u; to[i * 3 + 1] = from[i * 3 + 1] + q[i * 4 + 2] * u; to[i * 3 + 2] = from[i * 3 + 2] - q[i * 4 + 1] * u;
    const w = q[i * 4 + 3] & 0xffff;
    kids[i] = w & 3;
    rad[i] = 0.5 * data.width[0] * data.width[1] ** (w >> 2) * MM;
    if (kids[i]) { stack.push(i); left.push(kids[i]); }
  }
  // All that a branch leads to follows it in the list: `size` branches, itself counted, `ends` of them the last ones.
  const size = new Int32Array(n).fill(1), ends = new Int32Array(n);
  for (let i = n - 1; i >= 0; i--) { if (!kids[i]) ends[i] = 1; if (parent[i] >= 0) { size[parent[i]] += size[i]; ends[parent[i]] += ends[i]; } }
  return { n, from, to, rad, kids, parent, gen, part, size, ends, parts: data.parts, acini: data.acini, mm3: data.mm3 };
}

// One branch's shape: a tube of `sides` round and `rings` along, which the card bends along the branch's curve.
// Its corners are (across, across, how far along); `aLat` rounds off the far end.
function tube(sides, rings, cap) {
  const pos = [], lat = [], idx = [], ring = (t, l) => { const s = pos.length / 3; for (let k = 0; k < sides; k++) { const a = (k / sides) * 2 * Math.PI; pos.push(Math.cos(a), Math.sin(a), t); lat.push(l); } return s; };
  const list = [];
  for (let j = 0; j <= rings; j++) list.push(ring(j / rings, 0));
  if (cap) list.push(ring(1, 0.6), ring(1, 1.15));
  for (let j = 0; j + 1 < list.length; j++) for (let k = 0; k < sides; k++) { const a = list[j] + k, b = list[j] + ((k + 1) % sides), c = list[j + 1] + k, d = list[j + 1] + ((k + 1) % sides); idx.push(a, b, c, b, d, c); }
  if (cap) { const tip = pos.length / 3, last = list[list.length - 1]; pos.push(0, 0, 1); lat.push(Math.PI / 2); for (let k = 0; k < sides; k++) idx.push(tip, last + k, last + ((k + 1) % sides)); }
  return { position: new BufferAttribute(new Float32Array(pos), 3), aLat: new BufferAttribute(new Float32Array(lat), 1), index: new BufferAttribute(new Uint16Array(idx), 1) };
}

// `tree`: treeOf's; `pick`: the colour of what is picked; `tints`: the colour of each drawn part that branches leave
// (tree.parts), which they keep where they are wide and lose for the pink of a bronchiole as they narrow.
//
// How a branch is drawn follows the textbooks' diagrams: a soft tube that leaves its parent along the parent's
// way and bends off to its own, narrowing as it goes; faint plates of cartilage on it, and where it is thin,
// ribbons of muscle. Those are a pattern here, for the look of the whole tree; the model close up has them as shape.
export function createAirways({ tree, pick, tints = [] }) {
  const group = new Group();
  const { n, from, to, rad } = tree;
  // Everything is kept relative to the middle of the tree, where the numbers are small and so exact.
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n * 3; i++) { const k = i % 3; lo[k] = Math.min(lo[k], to[i]); hi[k] = Math.max(hi[k], to[i]); }
  const origin = new Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
  group.position.copy(origin);
  // Which are drawn, and which of those are the last: a branch with no drawn daughter.
  const list = [], tip = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (rad[i] >= DRAWN && (tree.parent[i] < 0 || rad[tree.parent[i]] >= DRAWN)) list.push(i);
  const drawn = new Uint8Array(n); for (const i of list) drawn[i] = 1;
  const kidsOf = (i) => { const a = i + 1; return tree.kids[i] > 1 ? [a, a + tree.size[a]] : tree.kids[i] ? [a] : []; };
  for (const i of list) tip[i] = kidsOf(i).some((k) => drawn[k]) ? 0 : 1;

  // ---------------------------------------------------------------- each branch's curve
  // From where its parent ends, at first along the way the parent ends (`way`), then round to its own end, which it
  // reaches heading a little toward what it leads to; and never quite straight. Two points between shape it (c1, c2).
  const way = new Float32Array(n * 3), c1 = new Float32Array(n * 3), c2 = new Float32Array(n * 3), wide0 = new Float32Array(n);
  const chord = (i, out) => out.fromArray(to, i * 3).sub(v1.fromArray(from, i * 3));
  const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3();
  const noise = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < n; i++) {
    const own = chord(i, v2).normalize();
    if (tree.kids[i]) {
      const a = i + 1, b = tree.kids[i] > 1 ? a + tree.size[a] : -1;
      chord(a, v3).normalize(); if (b >= 0) v3.add(chord(b, v4).normalize()).normalize();
      own.multiplyScalar(0.6).addScaledVector(v3, 0.4).normalize();
    }
    own.toArray(way, i * 3);
  }
  for (let i = 0; i < n; i++) {
    const p = tree.parent[i], long = chord(i, v2).length(), across = v2.clone().normalize();
    const start = p >= 0 ? v3.fromArray(way, p * 3) : v3.copy(across), end = v4.fromArray(way, i * 3);
    // (a little off the straight way, to one side and another)
    const side = new Vector3(noise(i, 1) - 0.5, noise(i, 2) - 0.5, noise(i, 3) - 0.5).cross(across).normalize(), off = long * 0.09;
    for (let k = 0; k < 3; k++) {
      c1[i * 3 + k] = from[i * 3 + k] + start.getComponent(k) * long * 0.36 + side.getComponent(k) * off * (noise(i, 4) - 0.3);
      c2[i * 3 + k] = to[i * 3 + k] - end.getComponent(k) * long * 0.33 + side.getComponent(k) * off * (noise(i, 5) - 0.7);
    }
    // (As wide where it starts as what it leaves, or, a much thinner daughter, as a twig coming out of its side.)
    wide0[i] = p >= 0 ? Math.min(rad[p], rad[i] * 1.6) : rad[i];
  }
  const curveAt = (i, t, out) => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return out.set(a * from[i * 3] + b * c1[i * 3] + c * c2[i * 3] + d * to[i * 3], a * from[i * 3 + 1] + b * c1[i * 3 + 1] + c * c2[i * 3 + 1] + d * to[i * 3 + 1], a * from[i * 3 + 2] + b * c1[i * 3 + 2] + c * c2[i * 3 + 2] + d * to[i * 3 + 2]); };

  const picked = { value: new Vector2(-1, -1) }, front = { value: new Vector2(0, 1e-6) }, sizes = { value: new Vector2(1, 1) }, held = { value: -1 };
  const heldFade = { value: new Vector2(0, 1) }, leadShown = { value: 0 }, join = { value: new Vector4(0, 0, 0, 0.74) }, wallTone = { value: new Color(0xde9f8e) }, deepTone = { value: new Color(0xa43c2c) };
  // Two looks of the one pattern: the tree's own, and (`lit`) that of the branches that lead to the model close up,
  // which are drawn again in the model's picture and light (see `lead`).
  const dress = (lit) => (shader) => {
    const partTints = Array.from({ length: 6 }, (_, k) => new Color(tints[k] === undefined ? 0xc4a68a : tints[k]));
    Object.assign(shader.uniforms, { uPicked: picked, uFront: front, uSizes: sizes, uHeld: held, uHeldFade: heldFade, uLead: leadShown, uJoin: join, uWall: wallTone, uDeep: deepTone, uPick: { value: new Color(pick) }, uParts: { value: partTints }, uPink: { value: new Color(0xf0c2b2) }, uMuscle: { value: new Color(0xd9806c) }, uPlate: { value: new Color(0xf1ead9) } });
    shader.vertexShader = `attribute vec4 b0;\nattribute vec4 b1;\nattribute vec4 b2;\nattribute vec4 b3;\nattribute float aLat;\nuniform vec2 uPicked;\nuniform vec2 uFront;\nuniform vec2 uSizes;\nuniform float uHeld;\nuniform vec2 uHeldFade;\nuniform float uLead;\n#ifdef LIT\nattribute vec2 b4;\n#endif\nvarying float vFade;\nvarying float vLast;\nvarying vec2 vJoin;\nuniform vec4 uJoin;\nuniform vec3 uParts[6];\nuniform vec3 uPink;\nvarying vec3 vTint;\nvarying float vPicked;\nvarying float vThere;\nvarying vec2 vAround;\nvarying vec4 vTube;\nvec3 tubeOut;\nvec3 tubeAt;\n${shader.vertexShader}`
      .replace('#include <beginnormal_vertex>', `
        float t = position.z, u = 1.0 - t;
        tubeAt = u * u * u * b0.xyz + 3.0 * u * u * t * b1.xyz + 3.0 * u * t * t * b2.xyz + t * t * t * b3.xyz;
        vec3 along = normalize( 3.0 * u * u * ( b1.xyz - b0.xyz ) + 6.0 * u * t * ( b2.xyz - b1.xyz ) + 3.0 * t * t * ( b3.xyz - b2.xyz ) );
        // (across the plane the curve bends in, so that the tube does not twist along it)
        vec3 flat1 = cross( normalize( b1.xyz - b0.xyz ), normalize( b3.xyz - b2.xyz ) );
        if ( dot( flat1, flat1 ) < 1e-4 ) flat1 = abs( along.y ) < 0.9 ? cross( along, vec3( 0.0, 1.0, 0.0 ) ) : cross( along, vec3( 1.0, 0.0, 0.0 ) );
        vec3 side1 = normalize( flat1 - along * dot( flat1, along ) ), side2 = cross( along, side1 );
        tubeOut = ( side1 * position.x + side2 * position.y ) * cos( aLat ) + along * sin( aLat ) * 0.6; // (the far end rounded off, a little flat)
        vec3 objectNormal = normalize( tubeOut );`)
      .replace('#include <begin_vertex>', `
        float wide = abs( b3.w );
        float away = -( modelViewMatrix * vec4( ( b0.xyz + b3.xyz ) * 0.5, 1.0 ) ).z;
        vThere = smoothstep( uFront.x, uFront.y, away ); // (what is in front of the place looked at makes way, well inside: it thins out like mist)
        // (The lit branches come in over the tree's own, from clear to whole (vFade); under them the tree's last one goes,
        // since theirs ends narrower than it.)
        #ifdef LIT
          vThere = 1.0;
          vFade = ( 1.0 - smoothstep( 0.3, 1.0, mix( b4.x, b4.y, t ) ) ) * uLead;
          vLast = fract( b1.w ) > 0.4 ? smoothstep( 0.1, 0.85, t ) : 0.0; // (the last of them takes on the model's look as it reaches it)
          vJoin = fract( b1.w ) > 0.4 ? vec2( 1.0, ( t - 1.0 ) * uJoin.z ) : vec2( 0.0 ); // (and winds its muscle as the model does: how far back from it, in the model's measure)
        #else
          vFade = abs( b1.w - uHeld ) < 0.1 ? ( 1.0 - smoothstep( 0.3, 1.0, mix( uHeldFade.x, uHeldFade.y, t ) ) ) * uLead : 0.0;
          vLast = 0.0;
          vJoin = vec2( 0.0 );
        #endif
        vec3 transformed = tubeAt + tubeOut * mix( b0.w, wide, smoothstep( 0.0, 0.55, t ) ) * ( vThere < 0.02 ? 0.0 : 1.0 );
        float part = floor( b2.w ), seed = fract( b2.w ) * 1.1;
        vec3 own = part < 0.5 ? uParts[0] : part < 1.5 ? uParts[1] : part < 2.5 ? uParts[2] : part < 3.5 ? uParts[3] : part < 4.5 ? uParts[4] : uParts[5];
        vTint = mix( uPink, own, smoothstep( 0.0004, 0.0012, wide ) ) * ( 0.95 + 0.1 * seed );
        vPicked = step( uPicked.x, b1.w ) * step( b1.w, uPicked.y - 0.5 );
        vAround = position.xy;
        vTube = vec4( t * distance( b0.xyz, b3.xyz ) / wide, wide * uSizes.x / max( away, 1e-9 ) * ( 1.0 - smoothstep( 0.0, 0.4, aLat ) ), wide * 1000.0, seed ); // (no pattern on the rounded end)`);
    shader.fragmentShader = `uniform vec3 uPick;\nuniform vec4 uJoin;\nvarying vec2 vJoin;\nuniform vec3 uWall;\nuniform vec3 uDeep;\nvarying float vFade;\nvarying float vLast;\nuniform vec3 uMuscle;\nuniform vec3 uPlate;\nvarying vec3 vTint;\nvarying float vPicked;\nvarying float vThere;\nvarying vec2 vAround;\nvarying vec4 vTube;\nfloat tubeHigh;\nvec2 tubeHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.xx + q.yz ) * q.zy ); }\n${shader.fragmentShader}`
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float grain = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
        #ifdef LIT
          if ( vFade < 0.004 ) discard;
        #else
          if ( ( vThere < 0.995 && vThere < grain ) || ( vFade > 0.5 && smoothstep( 0.5, 0.95, vFade ) > grain ) ) discard;
        #endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          // vTube: how far along (in the branch's own half-widths), how wide on the screen (pixels of the page), its half-width in mm, a number of its own
          float turn = atan( vAround.y, vAround.x ) * 0.15915494, far = vTube.x, seen = smoothstep( 3.0, 8.0, vTube.y ), soft = clamp( 0.7 / max( vTube.y, 1.0 ), 0.03, 0.3 );
          float bronchus = smoothstep( 0.42, 0.62, vTube.z ) * ( 1.0 - vLast ); // (the plates end, and the muscle stands out in bands)
          float one = turn * 2.0 + far * 0.36 + vTube.w, two = turn * 2.0 - far * 0.36 + vTube.w * 1.7, edge = 0.74;
          #ifdef LIT
            if ( vJoin.x > 0.5 ) { one = turn * 2.0 + vJoin.y + uJoin.x; two = turn * 2.0 - vJoin.y + uJoin.y; edge = uJoin.w; } // (the model's own windings, carried back from where it starts)
          #endif
          float a = abs( fract( one ) - 0.5 ) * 2.0, b = abs( fract( two ) - 0.5 ) * 2.0;
          float on = max( smoothstep( edge - soft, edge + soft, a ), smoothstep( edge - soft, edge + soft, b ) );
          float round = sqrt( clamp( ( max( a, b ) - edge ) / ( 1.0 - edge ), 0.0, 1.0 ) );
          float ribbon = on * mix( 1.0, 0.25, bronchus );
          vec2 at = vec2( turn * 5.0 + vTube.w * 9.0, far * 0.5 ), cell = floor( at ), in1 = fract( at ); float near = 9.0;
          for ( int x = -1; x <= 1; x++ ) for ( int y = -1; y <= 1; y++ ) { vec2 g = vec2( float( x ), float( y ) ), c = cell + g; c.x = mod( c.x, 5.0 ); vec2 o = g + 0.2 + 0.6 * tubeHash( c ) - in1; near = min( near, dot( o, o ) ); }
          float plate = ( 1.0 - smoothstep( 0.2, 0.42, sqrt( near ) ) ) * bronchus;
          vec3 tissue = mix( mix( vTint, uWall, vLast ), mix( uMuscle, uDeep, vLast ) * ( 0.8 + 0.25 * round ), mix( 0.8, 1.0, vLast ) * ribbon * seen );
          tissue = mix( tissue, uPlate, 0.3 * plate * seen );
          tubeHigh = ( ribbon * ( 0.5 + 0.7 * round ) + 0.8 * plate ) * seen;
          diffuseColor.rgb = mix( tissue, uPick, vPicked );
          #ifdef LIT
            diffuseColor.rgb *= LIT;
            diffuseColor.a = vFade;
          #endif
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 dH = vec2( dFdx( tubeHigh ), dFdy( tubeHigh ) ) * vTube.z * 0.00012;
          vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ), r1 = cross( sy, normal ), r2 = cross( normal, sx );
          float det = dot( sx, r1 ) * faceDirection;
          normal = normalize( abs( det ) * normal - sign( det ) * ( dH.x * r1 + dH.y * r2 ) );
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vPicked * vec3( 0.105, 0.045, 0.0 );')
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * 0.2 * pow( 1.0 - abs( dot( normal, normalize( vViewPosition ) ) ), 2.5 );\n#include <opaque_fragment>');
    if (lit) { shader.vertexShader = '#define LIT 0.7\n' + shader.vertexShader; shader.fragmentShader = '#define LIT 0.7\n' + shader.fragmentShader; } // (how bright it is in the model's light, which is the stronger)
  };
  const looks = [false, true].map((lit) => { const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0 }); m.onBeforeCompile = dress(lit); m.customProgramCacheKey = () => (lit ? 'airways lit' : 'airways'); m.transparent = lit; return m; }), material = looks[0];

  // One mesh for all that are drawn, in two finenesses: for the whole tree in view, and from close by.
  const b = [0, 1, 2, 3].map(() => new Float32Array(list.length * 4));
  list.forEach((i, k) => {
    [from, c1, c2, to].forEach((src, m) => { for (let j = 0; j < 3; j++) b[m][k * 4 + j] = src[i * 3 + j] - origin.getComponent(j); });
    b[0][k * 4 + 3] = wide0[i];
    b[1][k * 4 + 3] = i;
    b[2][k * 4 + 3] = tree.part[i] + noise(i, 6) * 0.9; // (the part it leaves, and a number of its own)
    b[3][k * 4 + 3] = rad[i];
  });
  const attrs = b.map((m) => new InstancedBufferAttribute(m, 4));
  const geometries = [tube(8, 5, true), tube(14, 10, true)].map((s) => { const g = new InstancedBufferGeometry(); g.setAttribute('position', s.position); g.setAttribute('normal', s.position); g.setAttribute('aLat', s.aLat); g.setIndex(s.index); attrs.forEach((a, m) => g.setAttribute('b' + m, a)); g.instanceCount = list.length; return g; });
  const mesh = new Mesh(geometries[0], material);
  mesh.frustumCulled = false;
  group.add(mesh);

  // The branch that the model close up carries on from, with those that lead to it, as a mesh of their own for the
  // model's picture, where they stand in its light while the rest is dim. The last one narrows to the model's width
  // (`wide`) and takes on its colours (`tones`: wall, muscle), so that the two join; back along the way they thin out
  // into the tree's own, over a centimetre or so. (They are marked a part off their numbers: the last one a half.)
  const MOST = 16, FADE = 0.012, chain = [4, 4, 4, 4, 2].map((n) => new Float32Array(MOST * n)), links = chain.map((m, k) => new InstancedBufferAttribute(m, k < 4 ? 4 : 2));
  const leading = new InstancedBufferGeometry();
  { const s = tube(16, 14, true); leading.setAttribute('position', s.position); leading.setAttribute('normal', s.position); leading.setAttribute('aLat', s.aLat); leading.setIndex(s.index); links.forEach((a, m) => leading.setAttribute('b' + m, a)); leading.instanceCount = 0; }
  const path = new Mesh(leading, looks[1]);
  path.frustumCulled = false;
  path.position.copy(origin);
  function lead(last, wide, tones, ribbons) {
    if (tones) { wallTone.value.set(tones.wall); deepTone.value.set(tones.muscle); }
    if (ribbons) {
      // The angle round the branch's end is counted as the shader counts it (from across the plane the branch bends in);
      // the model counts from `ribbons.up`: the windings are set off by the angle between the two.
      const i3 = last * 3, a = new Vector3(c1[i3] - from[i3], c1[i3 + 1] - from[i3 + 1], c1[i3 + 2] - from[i3 + 2]).normalize(), along = new Vector3(to[i3] - c2[i3], to[i3 + 1] - c2[i3 + 1], to[i3 + 2] - c2[i3 + 2]), run = along.length() * 3; // (how fast the curve runs at its end)
      along.normalize();
      const flat = new Vector3().crossVectors(a, along);
      if (flat.lengthSq() < 1e-4) flat.crossVectors(along, Math.abs(along.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0));
      const side1 = flat.addScaledVector(along, -flat.dot(along)).normalize(), side2 = new Vector3().crossVectors(along, side1);
      const off = Math.atan2(ribbons.up.dot(side2), ribbons.up.dot(side1)) / Math.PI;
      join.value.set(ribbons.phase[0] - off, ribbons.phase[1] - off, ((run * 1000) / ribbons.pitch) * ribbons.turn, ribbons.edge);
    }
    const long = (i) => Math.hypot(to[i * 3] - from[i * 3], to[i * 3 + 1] - from[i * 3 + 1], to[i * 3 + 2] - from[i * 3 + 2]);
    let whole = 0;
    for (let i = last; i >= 0 && drawn[i]; i = tree.parent[i]) whole += long(i);
    const over = Math.min(whole, FADE); // (from there back they are not there: how far back a place is, in that, goes to the shader)
    let k = 0, back = 0;
    for (let i = last; i >= 0 && drawn[i] && k < MOST && back < over; i = tree.parent[i], k++) {
      [from, c1, c2, to].forEach((src, m) => { for (let j = 0; j < 3; j++) chain[m][k * 4 + j] = src[i * 3 + j] - origin.getComponent(j); });
      chain[0][k * 4 + 3] = wide0[i]; chain[1][k * 4 + 3] = i + (k ? 0.25 : 0.5); chain[2][k * 4 + 3] = tree.part[i] + noise(i, 6) * 0.9; chain[3][k * 4 + 3] = k ? rad[i] : wide;
      chain[4][k * 2 + 1] = back / over; back += long(i); chain[4][k * 2] = back / over;
      if (!k) heldFade.value.set(chain[4][0], chain[4][1]);
    }
    for (const a of links) a.needsUpdate = true;
    leading.instanceCount = k;
    return path;
  }

  // ---------------------------------------------------------------- each frame
  const m4 = new Matrix4();
  let scale = 1; // pixels a metre takes at one metre's distance
  // `height`: the picture's, in pixels; `dist`: how far the eye is from the point it looks at; `ratio`: the screen's own pixels to one of the page's.
  function update(camera, height, dist = 1, ratio = 1) {
    scale = (camera.projectionMatrix.elements[5] * height) / 2;
    sizes.value.set(scale / ratio, ratio);
    const inside = Math.min(1, Math.max(0, (0.25 - dist) / 0.19)), well = inside * inside * (3 - 2 * inside);
    front.value.set(well * dist * 0.6, well * dist * 0.85 + 1e-6);
    mesh.geometry = geometries[dist < 0.18 ? 1 : 0];
  }

  // ---------------------------------------------------------------- what a ray meets
  // The branch nearest the eye: { i, distance } or null. `slack`: pixels beside a thin one that still count.
  const o = new Vector3(), d = new Vector3(), a = new Vector3(), b2 = new Vector3(), ab = new Vector3(), ao = new Vector3();
  function hit(ray, slack = 0) {
    group.updateWorldMatrix(true, false);
    m4.copy(group.matrixWorld).invert();
    o.copy(ray.origin).applyMatrix4(m4); d.copy(ray.direction).transformDirection(m4);
    let best = null;
    for (const i of list) {
      const r = rad[i];
      // its curve as four straight pieces: the nearest approach of the ray to each one's middle line
      curveAt(i, 0, b2).sub(origin);
      for (let piece = 1; piece <= 4; piece++) {
        a.copy(b2); curveAt(i, piece / 4, b2).sub(origin);
        ab.subVectors(b2, a); ao.subVectors(a, o);
        const dd = ab.dot(d), ll = ab.lengthSq(), e = ao.dot(d), f = ao.dot(ab), den = ll - dd * dd;
        const s = den > 1e-18 ? Math.max(0, Math.min(1, (dd * e - f) / den)) : 0;
        const at = e + s * dd; // along the ray
        if (at <= front.value.x || (best && at - r > best.distance)) continue;
        const off = Math.sqrt(Math.max(0, ao.lengthSq() + 2 * s * f + s * s * ll - at * at));
        if (off > r + (slack * at) / scale) continue;
        const distance = at - Math.sqrt(Math.max(0, r * r - Math.min(off, r) ** 2));
        if (!best || distance < best.distance) best = { i, distance, slack: off > r };
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- telling about one
  const width = (i) => { const mm = (rad[i] * 2) / MM; return mm >= 0.95 ? mm.toFixed(1) + ' mm' : mm.toFixed(2).replace(/0$/, '') + ' mm'; };
  const count = (x) => (x >= 1e6 ? (x / 1e6).toFixed(x < 1e7 ? 1 : 0) + ' million' : x >= 1e4 ? Math.round(x / 1000) + ',000' : x >= 1000 ? (Math.round(x / 100) * 100).toLocaleString('en') : String(x));
  function about(i) {
    const ends = tree.ends[i], last = !tree.kids[i], small = rad[i] * 2 < 1 * MM;
    const name = last ? 'Terminal bronchiole' : small ? 'Bronchiole' : 'Small bronchus';
    const blurb = last
      ? 'The last tube that only carries air. Past its end the walls begin to bear alveoli: it leads into one acinus, a few millimetres of ducts and air sacs where the breathing is done.'
      : small
        ? 'Under about a millimetre the airways are bronchioles: no cartilage holds them open any more, only the pull of the lung around them, and rings of muscle can narrow them, as in asthma.'
        : 'A branch of a segment\u2019s bronchus, still stiffened by plates of cartilage. It forks again and again, each daughter a little narrower.';
    return {
      name, blurb: blurb + ' This branch is generated: grown by rule to published measurements, not scanned from a body.',
      stats: [['Width', width(i)], ['Forks from the windpipe', String(tree.gen[i])], ...(last ? [['Leads to', '1 acinus']] : [['Acini fed', count(ends)]]), ['Alveoli, about', count(ends * ACINI_ALVEOLI)]],
    };
  }
  function select(i) { picked.value.set(i === null || i === undefined ? -1 : i, i === null || i === undefined ? -1 : i + tree.size[i]); }

  // The way down from a branch to a last one of those drawn. With `eye` (a point in the body's frame): of all the
  // last ones it leads to, one that runs across the view rather than toward the eye or away, and not far off, so
  // that what carries on from it shows from the side. Without: at each fork the daughter that feeds more.
  function descend(i, eye) {
    if (eye) { // (-1 for the branch: of all there are)
      let best = -1, score = -Infinity; const p = new Vector3(), w = new Vector3();
      for (let j = Math.max(0, i), end = i < 0 ? tree.size.length : i + tree.size[i]; j < end; j++) {
        if (!drawn[j] || !tip[j]) continue;
        const off = p.fromArray(to, j * 3).sub(eye), far = off.length(), s = 1 - Math.abs(w.fromArray(way, j * 3).dot(off) / far) + 0.5 * Math.abs(w.y) - far * 4;
        if (s > score) { score = s; best = j; }
      }
      if (best >= 0) return best;
    }
    while (drawn[i] && !tip[i]) {
      const [first, second] = kidsOf(i).filter((k) => drawn[k]);
      i = second === undefined || tree.ends[first] >= tree.ends[second] ? first : second;
    }
    return i;
  }
  // The last drawn branch whose end is nearest to a point (in the body's frame), or -1 if none ends within `reach`; with `far`, how far that end is instead.
  const tips = list.filter((i) => tip[i]), end = new Vector3();
  function tipNear(point, far = false, reach = 0.03) {
    let best = -1, bd = reach;
    for (const i of tips) { const dist = end.fromArray(to, i * 3).distanceTo(point); if (dist < bd) { bd = dist; best = i; } }
    return far ? bd : best;
  }

  return {
    group, tree, update, hit, about, select, descend, tipNear, lead, count: list.length, tips: tips.length,
    // The last branch that the model stands on (or -1), and how much of the model is there (0 to 1): see `lead`.
    hold(i, amount = 1) { held.value = i; leadShown.value = i < 0 ? 0 : amount; },
    end: (i) => new Vector3().fromArray(to, i * 3), way: (i) => new Vector3().fromArray(way, i * 3),
    // A branch's curve (its four points) and how wide it is drawn along it (half-widths, 0 to 1 along; `wide`: at its end).
    curve: (i, wide = rad[i]) => ({ p: [from, c1, c2, to].map((src) => new Vector3().fromArray(src, i * 3)), wide: (t) => { const x = Math.max(0, Math.min(1, t / 0.55)); return wide0[i] + (wide - wide0[i]) * x * x * (3 - 2 * x); } }),
    // The way a branch's curve itself runs where it ends (`way` is what it heads for; the curve is a little off that).
    endWay: (i) => new Vector3(to[i * 3] - c2[i * 3], to[i * 3 + 1] - c2[i * 3 + 1], to[i * 3 + 2] - c2[i * 3 + 2]).normalize(),
    dispose() { for (const g of geometries) g.dispose(); leading.dispose(); for (const m of looks) m.dispose(); },
  };
}
