// Builds public/nerves.json (committed; build/build-site.mjs copies it into dist/) for the Nervous
// system quiz. Reading, simplifying and packing are in mesh-pack.mjs, which also describes the file
// format. The meshes share the skeleton's coordinates (src/body/load.js puts them in its frame).
//
// Two sources, because BodyParts3D 3.0 has only the brain:
// - The brain from BodyParts3D: every part of its "nervous system" that has a mesh (gyri, lobes,
//   basal ganglia, thalamus, brainstem, cerebellum, ventricles, optic nerves...), plus the
//   pituitary gland and the orbital gyri, and the eyeballs for the optic nerves to reach (shown,
//   not asked). BodyParts3D has no spinal cord (only its central canal), no cranial nerve but the
//   optic, and no spinal nerves.
// - The spinal cord and the nerves from Z-Anatomy (CC BY-SA 4.0, z-anatomy.com), an open atlas
//   built on BodyParts3D, as exported to glTF at github.com/nqwrc/3d-anatomy
//   (public/models/nervous.glb and skeletal.glb; Z-Anatomy's own Blender file is 630 MB). Its
//   cranial nerves were adapted from "Cranial Nerves and Foramina", University of Dundee, CAHID,
//   CC BY 4.0. Left out of it: its brain (its cortex came from another source, with its own
//   licence; ours is BodyParts3D's), the inner ear and its nerves (adapted from a model under a
//   non-commercial licence), the eyes, the nuclei and tracts inside the brainstem and cord, and
//   the meninges.
//   Z-Anatomy's body is BodyParts3D's, scaled down and moved; z-anatomy.mjs reads its meshes
//   and fits them onto BodyParts3D's frame from the two skeletons (a millimetre or two off at
//   worst).
//
// Each mesh: kind "neural" (quiz items come from these; which ones is up to src/body/nerves.js)
// or "organ" (the eyeballs); group skull, neck, spine, thorax, shoulder, arm, hand, pelvis, leg,
// foot (for the part lock); layer 1, 2 or 3 for the brain parts the Peel button takes away (see
// LAYER1 below), else 0.
//
// ERROR=0.3 (mm, the default) sets the simplification error (the brain gets 1.5 times as much);
// SHOW=1 prints a per-part table.
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { OUT, partNames, composites, split, loadPart, simplifyMesh, pack, report } from './mesh-pack.mjs';
import { ZA, readGlb, toBp, weld } from './z-anatomy.mjs';

const ERROR = Number(process.env.ERROR || 0.3);
mkdirSync(OUT, { recursive: true });

// ---------- 1. the brain, from BodyParts3D ----------
const names = partNames();
const comp = composites();
const ids = new Set([...comp.get('nervous system')].filter((id) => names.has(id)));
for (const [id, n] of names) if (n === 'pituitary gland' || n === 'orbital gyri straight gyrus' || n === 'eyeball') ids.add(id);
ids.delete([...names].find(([, n]) => n === 'central canal of spinal cord')[0]); // a thin tube with no cord around it

// What the Peel button takes away, layer by layer. Layer 1: the cerebral cortex and the white
// matter under it, which hide everything else in the hemispheres. Layer 2: the deep folds of
// cortex (the insula in the lateral sulcus, the cingulate and parahippocampal gyri on the inner
// and under faces), the corpus callosum, the basal ganglia, the internal capsule and the lateral
// ventricles, so the thalamus, hippocampus and amygdala show. Layer 3: the last coverings of the
// thalamus and third ventricle (fornix, septum pellucidum, choroid plexus, anterior commissure,
// stria terminalis) and the cerebellum, so the third and fourth ventricles, the pineal gland and
// the back of the brainstem show.
const LAYER1 = /gyrus|gyri|lobule|occipital lobe|white matter structure/;
const LAYER2 = /insula|cingulate|parahippocampal|corpus callosum|caudate|putamen|globus pallidus|internal capsule|lateral ventricle/;
const LAYER3 = /fornix|septum pellucidum|choroid plexus|anterior commissure|stria terminalis|cerebellum/;
const layerOf = (base) => (LAYER3.test(base) ? 3 : LAYER2.test(base) ? 2 : LAYER1.test(base) ? 1 : 0);

const brain = [...ids].map((id) => {
  const name = names.get(id);
  const base = split(name).base;
  return { id, name, kind: base === 'eyeball' ? 'organ' : 'neural', group: 'skull', extra: { layer: layerOf(base) }, ...loadPart(id, ERROR * 1.5) };
});

// ---------- 2. the nerves, from Z-Anatomy (read and fitted by z-anatomy.mjs) ----------
// Which Z-Anatomy meshes, and the part of the body each belongs to.
const LEAVE_OUT = /gyr|sulc|lobul|pole|Lat_Fis|cuneus|insula|temporal plane|culmen|declive|folium|tuber of|pyramis|uvula|nodule|lingula|flocculus|tonsil|central lobule|quadrangular|semilunar|biventral|peduncle|amygdal|caudate|choroid|corpus callosum|fornix|pallidus|habenula|hippocamp|hypothal|lentiform|mamillary|medulla|midbrain|pons|putamen|red nucleus|septal|septum|stria|thalamus|ventricle|aqueduct|commissure|geniculate|colliculus|interpeduncular|olive|pyramid|white matter of telen|nucle|chamber|cornea|iris|lens|retina|sclera|vitreous|zonular|eyeball|lacrimal|^cochlear nerve|cochlea$|vestibule|vestibular nerve|tympanic|auditory tube|falx|tentorium|dura|tract|fasciculus|horn of|central canal|intermedio|lateral intermediate|reticular|optic nerve|optic chiasm/i;
const GROUPS = [
  ['skull', /\((i|ii|iii|iv|v|vi|vii|viii|ix|xii)\)|ophthalmic|maxillary|mandibular|buccal|lingual|alveolar|mental|chorda|trigeminal|mylohyoid/i],
  ['neck', /\((x|xi)\)/i],
  ['spine', /spinal|cauda|sympathetic|ganglia/i],
  ['thorax', /intercostal/i],
  ['shoulder', /brachial plexus|scapular|thoracic|pectoral|thoracodorsal|subclavian/i],
  ['foot', /plantar|of foot|digital branches of (deep|superficial) fibular/i],
  ['hand', /digital|palmar branch|communicating branch of median|deep branch of ulnar|superficial branch of ulnar/i],
  ['arm', /median|ulnar|radial|axillary|musculocutaneous|brachial cutaneous|antebrachial|interosseous nerve of forearm/i],
  ['pelvis', /iliohypogastric|ilio-inguinal|genitofemoral nerve$|pudendal|gluteal|piriformis|quadratus femoris|posterior femoral cutaneous/i],
  ['leg', /femoral|obturator|sciatic|tibial|fibular|saphenous|sural|genital branch/i],
];
const groupOf = (n) => { const g = GROUPS.find(([, re]) => re.test(n)); if (!g) throw new Error('no group for ' + n); return g[0]; };

const za = await readGlb(path.join(ZA, 'nervous.glb'));
const nerves = [];
const seen = new Set();
for (const m of za) {
  const plain = m.name.replace(/\.(l|r)$/, '').trim();
  if (LEAVE_OUT.test(plain)) continue;
  const w = weld(toBp(m.pos), m.idx);
  // ".l" is the body's left (x > 0); a paired nerve that lost its suffix is placed by its side.
  let side = m.name.endsWith('.l') ? 'left' : m.name.endsWith('.r') ? 'right' : '';
  const paired = za.some((o) => o !== m && o.name.replace(/\.(l|r)$/, '').trim() === plain);
  if (!side && paired) {
    let sx = 0;
    for (let i = 0; i < w.pos.length; i += 3) sx += w.pos[i];
    side = sx > 0 ? 'left' : 'right';
  }
  const base = plain.toLowerCase().replace(/^\((.*)\)$/, '$1').replace(/\s+/g, ' ');
  const name = (side ? side + ' ' : '') + base;
  if (seen.has(name)) throw new Error('twice: ' + name);
  seen.add(name);
  // (one so small that nothing is left of it, the mental nerve, is simplified less)
  let small = simplifyMesh(w.pos, w.idx, w.idx.length / 3, ERROR);
  for (let e = ERROR / 2; !small.out && e > 0.01; e /= 2) small = simplifyMesh(w.pos, w.idx, w.idx.length / 3, e);
  nerves.push({ id: 'ZA:' + plain + (side ? '.' + side[0] : ''), name, kind: 'neural', group: groupOf(base), extra: { layer: 0 }, ...small });
}

// ---------- 3. pack ----------
const meshes = [...brain, ...nerves];
const json = pack(meshes);
writeFileSync(path.join(OUT, 'nerves.json'), json);
report('nerves.json', json, meshes, ERROR);
console.log(`brain ${brain.length} meshes, nerves ${nerves.length}; layers: ${Object.entries(Object.groupBy(meshes, (m) => m.extra.layer)).map(([l, ms]) => `${l}: ${ms.length}`).join(', ')}`);
