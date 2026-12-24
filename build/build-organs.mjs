// Builds public/organs.json (committed; build/build-site.mjs copies it into dist/) for the Organs
// quiz. Reading, simplifying and packing are in mesh-pack.mjs, which also describes the file
// format; Z-Anatomy's meshes are read and put in BodyParts3D's frame by z-anatomy.mjs. The meshes
// share the skeleton's coordinates (src/body/load.js).
//
// Two sources. BodyParts3D has most organs but no tongue, thyroid gland, salivary glands or
// pharynx, its colon is one piece and its heart one wall. Z-Anatomy (CC BY-SA 4.0), built on
// BodyParts3D, has those, the colon in four stretches and the heart in four chambers; but it
// reshaped and moved the organs of the abdomen by about a centimetre, so the two do not mix
// freely there (a BodyParts3D colon runs through a Z-Anatomy small intestine). So:
// - from Z-Anatomy (visceral.glb, cardiovascular.glb, lymphatic.glb, skeletal.glb for the
//   cartilages of the larynx): everything it has, so the organs fit each other;
// - from BodyParts3D: the brain (the outer parts of the nervous system quiz, joined into one
//   mesh), the eyeballs, the pituitary gland, the rectum (Z-Anatomy has none), the kidneys
//   (Z-Anatomy's are adapted from a model under a non-commercial licence), and with the kidneys
//   the adrenal glands and ureters, which sit on them; and the skin, the body's outline (shown,
//   not asked, kind "skin").
// Left out: the diaphragm (it is in the Muscles quiz, and would cover the liver and stomach), the
// omenta, mesocolon and pleura (sheets over the organs), the taeniae of the colon, the ducts inside
// the pancreas, the valves and papillary muscles inside the heart, the coronary and the smaller
// vessels (a quiz of their own one day), the renal pelvis and ejaculatory ducts. Neither source
// has female organs: the model is one male body.
//
// Each mesh: kind "organ"; `base`, the name src/body/organs.js knows it by, and `side` (the left
// and right lung are a pair, the left and right atrium are not: those keep the side in the base);
// group skull, neck, thorax, abdomen or pelvis (for the part lock); layer 1 or 2 for the organs
// the Peel button takes away, else 0 (see LAYER1 below).
//
// ERROR=0.5 (mm, the default) sets the simplification error (Z-Anatomy's coarser meshes get 0.6
// of it, the brain and the skin more); SHOW=1 prints a per-part table.
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { OUT, partNames, composites, loadPart, simplifyMesh, pack, report } from './mesh-pack.mjs';
import { ZA, readGlb, toBp, weld } from './z-anatomy.mjs';

const ERROR = Number(process.env.ERROR || 0.5);
mkdirSync(OUT, { recursive: true });

const names = partNames();
const bpId = new Map([...names].map(([id, n]) => [n, id]));
const za = [];
for (const f of ['visceral', 'cardiovascular', 'lymphatic', 'skeletal']) za.push(...(await readGlb(path.join(ZA, f + '.glb'))));
const zaBy = new Map(za.map((m) => [m.name, m]));

// ---------- 1. which meshes ----------
const P = [];
// base, group, source ('bp' or 'za'), that source's names; more: { side, error }
const part = (base, group, src, from, more) => P.push({ base, group, src, from, side: '', ...more });
// a left and a right one: `from(side, l or r)` gives the source's names
const pair = (base, group, src, from, more) => { for (const [side, z] of [['left', 'l'], ['right', 'r']]) part(base, group, src, from(side, z), { side, ...more }); };

// head and neck
const BRAIN = /gyrus|gyri|lobule|occipital lobe|insula|white matter structure|cerebellum|^pons$|medulla oblongata|midbrain, nsn|peduncle of midbrain/;
part('brain', 'skull', 'bp', [...composites().get('nervous system')].filter((id) => names.has(id) && BRAIN.test(names.get(id))).map((id) => names.get(id)), { error: 2 });
part('eyeball', 'skull', 'bp', ['eyeball']); // both eyes in one mesh
part('pituitary gland', 'skull', 'bp', ['pituitary gland']);
part('tongue', 'neck', 'za', ['Tongue']);
pair('parotid gland', 'neck', 'za', (s, z) => [`Parotid gland.${z}`, `(Accessory parotid gland).${z}`, `Parotid duct.${z}`]);
pair('submandibular gland', 'neck', 'za', (s, z) => [`Submandibular gland.${z}`, `Submandibular duct.${z}`]);
pair('sublingual gland', 'neck', 'za', (s, z) => [`Sublingual gland.${z}`]);
pair('palatine tonsil', 'neck', 'za', (s, z) => [`Palatine tonsil.${z}`]);
part('soft palate', 'neck', 'za', ['Soft palate', 'Uvula of palate']);
part('pharynx', 'neck', 'za', ['Nasopharynx', 'Oropharynx', 'Laryngopharynx']);
part('epiglottis', 'neck', 'za', ['Epiglottis']);
part('larynx', 'neck', 'za', ['Thyroid cartilage', 'Cricoid cartilage', 'Arytenoid cartilage.l', 'Arytenoid cartilage.r', 'Corniculate cartilage.l', 'Corniculate cartilage.r']);
part('thyroid gland', 'neck', 'za', ['Thyroid gland']);
pair('parathyroid glands', 'neck', 'za', (s, z) => [`Superior parathyroid gland.${z}`, `Inferior parathyroid gland.${z}`]);
// chest
part('trachea', 'thorax', 'za', ['Trachea']);
part('bronchi', 'thorax', 'za', za.filter((m) => /bronchus/i.test(m.name)).map((m) => m.name));
part('upper lobe of lung', 'thorax', 'za', ['Superior lobe of left lung'], { side: 'left' });
part('lower lobe of lung', 'thorax', 'za', ['Inferior lobe of left lung'], { side: 'left' });
part('upper lobe of lung', 'thorax', 'za', ['Superior lobe of right lung'], { side: 'right' });
part('middle lobe of lung', 'thorax', 'za', ['Middle lobe of right lung'], { side: 'right' });
part('lower lobe of lung', 'thorax', 'za', ['Inferior lobe of right lung'], { side: 'right' });
part('right atrium', 'thorax', 'za', ['Right atrium']);
part('right ventricle', 'thorax', 'za', ['Right ventricle']);
part('left atrium', 'thorax', 'za', ['Left atrium']);
part('left ventricle', 'thorax', 'za', ['Left ventricle']);
part('ascending aorta', 'thorax', 'za', ['Ascending aorta']);
part('aortic arch', 'thorax', 'za', ['Aortic arch']);
part('thoracic aorta', 'thorax', 'za', ['Thoracic aorta']);
part('abdominal aorta', 'abdomen', 'za', ['Abdominal aorta']);
part('superior vena cava', 'thorax', 'za', ['Superior vena cava']);
part('inferior vena cava', 'abdomen', 'za', ['Inferior vena cava (abdominal part)', 'Inferior vena cava (thoracic part)']);
part('pulmonary arteries', 'thorax', 'za', ['Pulmonary trunk', 'Bifurcation of pulmonary trunk', 'Left pulmonary artery', 'Right pulmonary artery']);
part('pulmonary veins', 'thorax', 'za', ['Left inferior pulmonary vein', 'Left superior pulmonary vein', 'Right inferior pulmonary vein', 'Right superior pulmonary vein']);
part('thymus', 'thorax', 'za', ['Left lobe of thymus', 'Right lobe of thymus']);
part('esophagus', 'thorax', 'za', ['Oesophagus']);
// abdomen
part('stomach', 'abdomen', 'za', ['Stomach']);
part('liver', 'abdomen', 'za', ['Liver']);
part('gallbladder', 'abdomen', 'za', ['Gallbladder']);
part('bile duct', 'abdomen', 'za', ['Bile duct']);
part('pancreas', 'abdomen', 'za', ['Pancreas']);
part('spleen', 'abdomen', 'za', ['Spleen']);
part('duodenum', 'abdomen', 'za', ['Duodenum']);
part('jejunum and ileum', 'abdomen', 'za', ['Jejunum']); // Z-Anatomy's "Jejunum" is both, in one mesh
part('ascending colon', 'abdomen', 'za', ['Ascending colon']);
part('transverse colon', 'abdomen', 'za', ['Transverse colon']);
part('descending colon', 'abdomen', 'za', ['Descending colon']);
part('sigmoid colon', 'abdomen', 'za', ['Sigmoid colon']);
part('appendix', 'abdomen', 'za', ['Vermiform appendix']);
pair('kidney', 'abdomen', 'bp', (s) => [`${s} kidney`]);
pair('adrenal gland', 'abdomen', 'bp', (s) => [`${s} adrenal gland`]);
pair('ureter', 'abdomen', 'bp', (s) => [`${s} ureter`]);
// pelvis
part('rectum', 'pelvis', 'bp', ['rectum']);
part('urinary bladder', 'pelvis', 'za', ['Urinary bladder']);
part('urethra', 'pelvis', 'za', ['Urethra']);
part('prostate', 'pelvis', 'za', ['Prostate']);
pair('seminal vesicle', 'pelvis', 'za', (s, z) => [`Seminal gland.${z}`]);
pair('ductus deferens', 'pelvis', 'za', (s, z) => [`Ductus deferens.${z}`]);
pair('epididymis', 'pelvis', 'za', (s, z) => [`Epididymis.${z}`]);
pair('testis', 'pelvis', 'za', (s, z) => [`Testis.${z}`]);
part('penis', 'pelvis', 'za', ['Corpus cavernosum of penis', 'Corpus spongiosum of penis', 'Glans penis']);

// ---------- 2. read, join, simplify ----------
// Several meshes as one.
function merge(list) {
  const pos = new Float32Array(list.reduce((n, m) => n + m.pos.length, 0));
  const idx = new Uint32Array(list.reduce((n, m) => n + m.idx.length, 0));
  let vo = 0, io = 0;
  for (const m of list) {
    pos.set(m.pos, vo * 3);
    for (let i = 0; i < m.idx.length; i++) idx[io + i] = m.idx[i] + vo;
    vo += m.pos.length / 3;
    io += m.idx.length;
  }
  return { pos, idx };
}
const fromZa = (n) => { const m = zaBy.get(n); if (!m) throw new Error('no Z-Anatomy mesh ' + n); return weld(toBp(m.pos), m.idx); };
// BodyParts3D meshes are read whole and simplified once, after joining
const fromBp = (n) => { if (!bpId.has(n)) throw new Error('no BodyParts3D mesh ' + n); const p = loadPart(bpId.get(n), 0); return { pos: p.pos, idx: p.idx }; };

const meshes = P.map((p) => {
  const m = merge(p.from.map(p.src === 'za' ? fromZa : fromBp));
  const error = ERROR * (p.error || (p.src === 'za' ? 0.6 : 1));
  const name = (p.side ? p.side + ' ' : '') + p.base;
  return { id: p.src.toUpperCase() + ':' + name, name, base: p.base, side: p.side, kind: 'organ', group: p.group, ...simplifyMesh(m.pos, m.idx, m.idx.length / 3, error) };
});

// ---------- 3. layers ----------
// What the Peel button takes away. Set by hand, so each step shows a picture worth seeing (worked
// out from the meshes, as for the muscles, the first layer also took the kidneys, the aorta and
// the bladder, which show from behind and below).
// Layer 1, the front organs: the lungs, thymus, liver, stomach, small intestine and colon (with the
// appendix, which hangs from it), the brain (over the pituitary gland), and the prostate and the
// penis (round the urethra, which nothing else shows). Under them: the heart with its vessels, the bronchi, the
// pancreas, duodenum, spleen and gallbladder, and the kidneys.
// Layer 2: the heart, the pulmonary arteries, the pancreas, duodenum, spleen and gallbladder, the
// tongue and the thyroid gland. Left: the back wall (aorta, venae cavae, esophagus, kidneys,
// adrenal glands, ureters), the windpipe with the bronchi and pulmonary veins, the bile duct, the
// small glands of the mouth and neck, and the pelvis.
const LAYER1 = /^brain$|lobe of lung|^thymus$|^liver$|^stomach$|^jejunum and ileum$|colon$|^appendix$|^prostate$|^penis$/;
const LAYER2 = /atrium$|ventricle$|^pulmonary arteries$|^pancreas$|^duodenum$|^spleen$|^gallbladder$|^tongue$|^thyroid gland$/;
for (const m of meshes) m.extra = { layer: LAYER1.test(m.base) ? 1 : LAYER2.test(m.base) ? 2 : 0 };

const skin = { id: bpId.get('skin'), name: 'skin', kind: 'skin', group: 'skin', extra: { layer: 0 }, ...loadPart(bpId.get('skin'), ERROR * 6) };

// ---------- 4. pack ----------
const all = [...meshes, skin];
const json = pack(all);
writeFileSync(path.join(OUT, 'organs.json'), json);
report('organs.json', json, all, ERROR);
for (const l of [1, 2]) console.log(`layer ${l}: ${meshes.filter((m) => m.extra.layer === l).map((m) => m.name).join(', ')}`);
