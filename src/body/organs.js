// The organs as quiz items: for each one a name, the other names that count as right, one short
// blurb about what it does, and a tint. A left and a right organ share an item (the kidneys, the
// lobes of the lungs); the right and left atrium and ventricle do not, they are different chambers.
//
// Two sets: every part on its own (EVERY, 58 items: the lobes of the lungs, the chambers of the
// heart, the stretches of the aorta and of the gut, each salivary gland, the small glands and
// ducts), and the main organs (MAIN, 32 items), where those are asked as the lungs, the heart, the
// aorta, the small and the large intestine, the salivary glands, and so on.
//
// A mesh belongs to an item when its `base` in organs.json (build/build-organs.mjs gives the
// names) is one of the item's bases.
//
// Tints: each organ has its own muted colour, close to the usual atlas colours (a brown liver, a
// green gallbladder), so neighbours can be told apart; all kept away from the yellow of a pick, the
// blue of one seen or right, the red of a wrong answer and the violet of one left out of the set
// (so the veins are a grey plum, not blue, and the heart a dull brick, not red).
//
// Blurbs: written for this quiz from standard anatomy (as in Gray's Anatomy and OpenStax Anatomy
// and Physiology), one or two sentences each.
import { norm as boneNorm, LEFT_OUT, figures } from './bones.js';

// Typed answers and the stored names are compared in this form (see bones.js, which drops "left"
// and "right"): here the side stays where it says which chamber of the heart is meant, and
// "gland" is dropped, so "thyroid" is the thyroid gland.
// What runs wholly inside other organs, by the bases of the meshes: a tap on one of those is also a
// tap on it where it lies under the finger (`inner` in scene.js), and Peel takes them away.
export const WITHIN = { urethra: ['prostate', 'penis'] };

export const norm = (s) => boneNorm(s.replace(/\b(left|right)\s+(atrium|atria|ventricle|auricle)\b/gi, '$1$2').replace(/\bglands?\b/gi, ' '));

const EVERY = [];
// id, name, bases, other names, tint, blurb; more: { plural }
const o = (id, name, bases, also, tint, blurb, more) => EVERY.push({ id, name, bases, also, tint, blurb, ...more });
const many = { plural: true };

// ---------------------------------------------------------------- head and neck
o('brain', 'Brain', ['brain'], ['cerebrum', 'encephalon'], 0xe0b9a8,
  'Nerve tissue inside the skull: the cerebrum, the cerebellum under its back, and the brainstem running down to the spinal cord. It runs the body and is where thinking, memory and feeling happen. (Its parts are in the Nervous system quiz.)');
o('eyes', 'Eyes', ['eyeball'], ['eye', 'eyeball', 'eyeballs', 'globe of the eye'], 0xe9e3d8,
  'The organs of sight, each a ball in its socket. The cornea and lens focus light on the retina at the back, which turns it into signals for the optic nerve. Where that nerve leaves the eye the retina has no light cells: the blind spot.', many);
o('pituitary', 'Pituitary gland', ['pituitary gland'], ['hypophysis', 'master gland'], 0xd9a37f,
  'A pea-sized gland hanging under the brain in a hollow of the sphenoid bone. Its hormones control growth, the thyroid and adrenal glands, and reproduction. In turn it is run by the hypothalamus just above it.');
o('tongue', 'Tongue', ['tongue'], ['lingua'], 0xc98078,
  'A mass of muscle that carries most of the taste buds. It moves food around the mouth and back to be swallowed, tastes it, and shapes the sounds of speech. Every part with taste buds senses all the basic tastes: the old map of taste zones is wrong.');
o('parotid', 'Parotid gland', ['parotid gland'], ['parotid', 'parotid salivary gland'], 0xd9b38a,
  'The largest salivary gland, in front of and below each ear. Its duct crosses the cheek and opens opposite the upper back teeth. Mumps makes it swell. The facial nerve runs through it, splitting into the branches that move the face.');
o('submandibular', 'Submandibular gland', ['submandibular gland'], ['submandibular', 'submaxillary gland', 'submandibular salivary gland'], 0xd2a67c,
  'A salivary gland under the back of the lower jaw on each side. It makes most of the saliva between meals; its duct opens under the tongue. Most salivary stones form in it or its duct.');
o('sublingual', 'Sublingual gland', ['sublingual gland'], ['sublingual', 'sublingual salivary gland'], 0xdcbb96,
  'The smallest of the three pairs of salivary glands, in the floor of the mouth under the tongue. It has many small ducts, most opening along the ridge the gland raises there.');
o('tonsils', 'Palatine tonsils', ['palatine tonsil'], ['tonsils', 'tonsil', 'palatine tonsil'], 0xc78d86,
  'Two lumps of lymphoid tissue, one on each side at the back of the mouth: the ones taken out in a tonsillectomy. They sample what is breathed and swallowed, to prime the immune system.', many);
o('soft-palate', 'Soft palate', ['soft palate'], ['uvula', 'velum', 'palate'], 0xcf9a90,
  'The muscular back part of the roof of the mouth, ending in the uvula. It lifts to close off the nose when you swallow. You can see it rise in a mirror when you say "ah".');
o('pharynx', 'Pharynx', ['pharynx'], ['throat', 'nasopharynx', 'oropharynx', 'laryngopharynx'], 0xc9968a,
  'The throat: a muscular tube behind the nose, the mouth and the larynx, shared by air and food. It carries air to the larynx and food to the esophagus. The tubes from the middle ears open into its upper part.');
o('epiglottis', 'Epiglottis', ['epiglottis'], [], 0xd9cdb8,
  'A leaf-shaped flap of elastic cartilage behind the tongue. When you swallow it folds down over the entrance of the larynx, so food goes to the esophagus and not the windpipe.');
o('larynx', 'Larynx', ['larynx'], ['voice box', 'voicebox', 'thyroid cartilage', 'cricoid cartilage', "adam's apple", 'adams apple'], 0xd6cdbd,
  "The voice box, at the top of the windpipe: a frame of cartilages (the thyroid cartilage, whose front is the Adam's apple, the cricoid ring below it and the small arytenoids) that holds the vocal cords. It makes the voice and guards the airway.");
o('thyroid', 'Thyroid gland', ['thyroid gland'], ['thyroid'], 0xb9736a,
  'A butterfly-shaped gland wrapped around the front of the windpipe, below the larynx. Its hormones set how fast the body uses energy; it needs iodine to make them. Short of iodine, it swells into a goitre.');
o('parathyroids', 'Parathyroid glands', ['parathyroid glands'], ['parathyroid', 'parathyroids'], 0xd8b06e,
  'Tiny glands, each the size of a grain of rice, on the back of the thyroid gland. Their hormone keeps the level of calcium in the blood steady. They were first found in people only in 1880.', many);

// ---------------------------------------------------------------- chest
o('trachea', 'Trachea', ['trachea'], ['windpipe', 'wind pipe'], 0xd8d0c2,
  'The windpipe: a tube from the larynx down into the chest, held open by C-shaped rings of cartilage. It carries air to and from the lungs. The rings are open at the back, against the esophagus, which can bulge into the gap as food goes down.');
o('bronchi', 'Bronchi', ['bronchi'], ['bronchus', 'bronchial tree', 'main bronchi', 'bronchial tubes'], 0xcfc6b6,
  'The branches of the windpipe. It divides into a right and a left main bronchus, one to each lung, and these divide again and again into ever finer tubes inside the lungs. The right one is wider and shorter, and often more upright, so in adults inhaled objects lodge there more often.', many);
o('upper-lobe', 'Upper lobes of the lungs', ['upper lobe of lung'], ['upper lobe', 'superior lobe', 'upper lobe of the lung', 'superior lobe of the lung', 'upper lobes'], 0xdcaaa5,
  'The top lobe of each lung, reaching up above the collarbone. The left one has a tongue-shaped part, the lingula, lying over the heart.', many);
o('middle-lobe', 'Middle lobe of the right lung', ['middle lobe of lung'], ['middle lobe', 'middle lobe of the lung', 'right middle lobe'], 0xd29a96,
  'The wedge-shaped lobe at the front of the right lung, between the upper and the lower lobe. The left lung has none: the heart takes its place.');
o('lower-lobe', 'Lower lobes of the lungs', ['lower lobe of lung'], ['lower lobe', 'inferior lobe', 'lower lobe of the lung', 'inferior lobe of the lung', 'lower lobes'], 0xc98f8c,
  'The bottom lobe of each lung, resting on the diaphragm and making up most of the back of the lung.', many);
o('right-atrium', 'Right atrium', ['right atrium'], ['right auricle'], 0xa2625c,
  'The chamber of the heart that receives the blood coming back from the body, low in oxygen, through the two venae cavae. It passes it down to the right ventricle. The heartbeat starts in its wall.');
o('right-ventricle', 'Right ventricle', ['right ventricle'], [], 0xb05a4e,
  'The chamber at the front of the heart. It pumps blood through the pulmonary arteries to the lungs to pick up oxygen.');
o('left-atrium', 'Left atrium', ['left atrium'], ['left auricle'], 0x9a5a58,
  'The chamber at the back of the heart that receives the blood, fresh with oxygen, from the lungs through the four pulmonary veins. It passes it down to the left ventricle.');
o('left-ventricle', 'Left ventricle', ['left ventricle'], [], 0xa84f45,
  'The strongest chamber of the heart, with a wall three times as thick as the right ventricle’s. It pumps blood through the aorta to the whole body.');
o('ascending-aorta', 'Ascending aorta', ['ascending aorta'], [], 0xc46a5e,
  'The first stretch of the aorta, rising from the left ventricle. The two coronary arteries, which feed the heart itself, branch from its root.');
o('aortic-arch', 'Aortic arch', ['aortic arch'], ['arch of the aorta', 'arch of aorta'], 0xc87062,
  'The bend of the aorta over the top of the heart. The arteries to the head and the arms branch from it.');
o('thoracic-aorta', 'Thoracic aorta', ['thoracic aorta'], ['descending aorta', 'descending thoracic aorta'], 0xc06458,
  'The aorta on its way down the back of the chest, in front of the spine, giving branches to the ribs and the organs of the chest. It passes through the diaphragm into the abdomen.');
o('abdominal-aorta', 'Abdominal aorta', ['abdominal aorta'], [], 0xbc5e54,
  'The aorta in the abdomen, in front of the spine. It gives branches to the stomach, liver, gut and kidneys, and divides at the level of the navel into the two arteries of the pelvis and legs. Most aortic aneurysms form here.');
o('svc', 'Superior vena cava', ['superior vena cava'], ['svc', 'superior caval vein', 'upper vena cava'], 0x9a8088,
  'The large vein that brings blood from the head, arms and upper chest down into the right atrium.');
o('ivc', 'Inferior vena cava', ['inferior vena cava'], ['ivc', 'inferior caval vein', 'lower vena cava'], 0x8f747e,
  'The largest vein in the body. It runs up the right side of the spine, bringing blood from the legs and abdomen, through the diaphragm into the right atrium.');
o('pulmonary-arteries', 'Pulmonary arteries', ['pulmonary arteries'], ['pulmonary artery', 'pulmonary trunk'], 0xa98a90,
  'The pulmonary trunk leaves the right ventricle and divides into a right and a left pulmonary artery, one to each lung. They are the only arteries that carry blood low in oxygen.', many);
o('pulmonary-veins', 'Pulmonary veins', ['pulmonary veins'], ['pulmonary vein'], 0xbf7f78,
  'The veins, two from each lung, that bring blood fresh with oxygen to the left atrium. They are the only veins that carry blood rich in oxygen.', many);
o('thymus', 'Thymus', ['thymus'], ['thymus gland'], 0xe2c1a0,
  'A two-lobed organ behind the breastbone, in front of the heart. T cells, white blood cells of the immune system, mature here. It is largest in childhood; with age its working tissue slowly gives way to fat. The T in T cell stands for thymus.');
o('esophagus', 'Esophagus', ['esophagus'], ['oesophagus', 'gullet', 'food pipe', 'foodpipe'], 0xcf9b8a,
  'The gullet: a muscular tube from the pharynx down behind the windpipe and the heart, through the diaphragm to the stomach. Waves of its muscle push food down. Stomach acid rising back into it past the ring of muscle at its lower end can be felt as heartburn.');

// ---------------------------------------------------------------- abdomen
o('stomach', 'Stomach', ['stomach'], ['gaster'], 0xdba58f,
  'A J-shaped bag under the left ribs. It stores a meal, churns it with acid and enzymes that begin to break down protein, and lets it out a little at a time into the duodenum. A layer of mucus, with bicarbonate from the lining beneath it, shields its wall from the acid and enzymes.');
o('liver', 'Liver', ['liver'], ['hepar'], 0x9c5d45,
  'The largest organ inside the body, under the right ribs. It processes what the gut absorbs, stores sugar, makes bile and blood proteins, and clears toxins and drugs from the blood. If part of it is removed, the rest grows until the liver is back to about its former size.');
o('gallbladder', 'Gallbladder', ['gallbladder'], ['gall bladder', 'cholecyst'], 0x8fa36a,
  'A small pear-shaped bag under the liver. It stores and thickens bile and squeezes it into the duodenum after a meal, especially a fatty one. Gallstones form here. If it is taken out, bile flows straight from the liver to the gut.');
o('bile-duct', 'Bile duct', ['bile duct'], ['common bile duct', 'biliary duct', 'bile ducts'], 0x9aa878,
  'The tube that carries bile from the liver and the gallbladder down behind the duodenum, where it opens together with the duct of the pancreas. A gallstone stuck in it can block the bile and cause jaundice, yellowing the skin and eyes.');
o('pancreas', 'Pancreas', ['pancreas'], [], 0xd9bd94,
  'A long soft gland lying across the back of the abdomen, behind the stomach, its head in the curve of the duodenum. It makes digestive juice for the gut, and insulin and glucagon, which control blood sugar.');
o('spleen', 'Spleen', ['spleen'], ['lien'], 0x8a5560,
  'A fist-sized organ high on the left, behind the stomach, under the ribs. It filters the blood, removes worn-out red cells and holds white cells that fight infection. You can live without it, though some infections then become more dangerous.');
o('duodenum', 'Duodenum', ['duodenum'], [], 0xd8a58c,
  'The first part of the small intestine, a C-shaped curve around the head of the pancreas. Bile and pancreatic juice enter here and neutralise the stomach’s acid. Its name, from Latin for twelve, recalls its length of twelve finger-widths.');
o('jejunum-ileum', 'Jejunum and ileum', ['jejunum and ileum'], ['jejunum', 'ileum', 'small bowel'], 0xe0b0a0,
  'The long coiled part of the small intestine: the jejunum first, then the ileum. Most of the food’s nutrients and most of the water are absorbed here. Jejunum is Latin for empty: it was usually found empty after death.');
o('ascending-colon', 'Ascending colon', ['ascending colon'], ['cecum', 'caecum'], 0xc99484,
  'The first stretch of the large intestine, up the right side of the abdomen from the cecum, the pouch where the small intestine opens into it.');
o('transverse-colon', 'Transverse colon', ['transverse colon'], [], 0xc38c7c,
  'The stretch of the large intestine that hangs across the abdomen from right to left, below the liver and the stomach.');
o('descending-colon', 'Descending colon', ['descending colon'], [], 0xbd8474,
  'The stretch of the large intestine that runs down the left side of the abdomen.');
o('sigmoid-colon', 'Sigmoid colon', ['sigmoid colon'], ['sigmoid', 'sigma'], 0xb77c6e,
  'The S-shaped last stretch of the colon, in the lower left of the abdomen, leading to the rectum. Its name means shaped like sigma, the Greek letter S.');
o('appendix', 'Appendix', ['appendix'], ['vermiform appendix'], 0xd28a7a,
  'A narrow blind tube, about as long as a finger, hanging from the cecum in the lower right of the abdomen. It holds lymphoid tissue and gut bacteria; when it is inflamed, that is appendicitis.');
o('kidneys', 'Kidneys', ['kidney'], ['kidney', 'ren', 'renes'], 0x94544a,
  'Two bean-shaped organs at the back of the abdomen, one on each side of the spine. They filter the blood and make urine from the waste and the water not needed. The right one sits a little lower than the left, pushed down by the liver.', many);
o('adrenals', 'Adrenal glands', ['adrenal gland'], ['adrenal', 'adrenals', 'suprarenal gland', 'suprarenal glands', 'suprarenal'], 0xcfae7c,
  'A small gland on top of each kidney. The outer part makes cortisol and other steroid hormones; the core makes adrenaline for fight or flight. Their name comes from Latin for near the kidney; adrenaline is named after them.', many);
o('ureters', 'Ureters', ['ureter'], ['ureter'], 0xd8c7a6,
  'Two narrow tubes. Waves of their muscle carry urine from the kidneys down to the bladder. A kidney stone stuck in one can cause the severe pain of renal colic.', many); // renal colic: Hedlund et al. 2024

// ---------------------------------------------------------------- pelvis
o('rectum', 'Rectum', ['rectum'], ['back passage'], 0xb5766a,
  'The last stretch of the large intestine, in front of the sacrum. It stores stool until it is passed through the anus. Its name is Latin for straight, though in people it curves.');
o('bladder', 'Bladder', ['urinary bladder'], ['urinary bladder', 'vesica'], 0xdccfb2,
  'A muscular bag behind the pubic bone. It stores urine and squeezes it out through the urethra. As it fills, it expands like a balloon.'); // a balloon-shaped organ that expands as it fills (NIDDK, The urinary tract and how it works)
o('urethra', 'Urethra', ['urethra'], [], 0xd0bf9e,
  'The tube that carries urine from the bladder out of the body. In men it runs through the prostate and the penis and also carries semen. In women it is short, one reason they get bladder infections more often.');
o('prostate', 'Prostate', ['prostate'], ['prostate gland'], 0xc79a8c,
  'A gland the size of a walnut below the bladder, around the start of the urethra. It adds fluid to semen. It often enlarges with age and can then slow the flow of urine. A doctor can feel it through the front wall of the rectum.');
o('seminal-vesicles', 'Seminal vesicles', ['seminal vesicle'], ['seminal vesicle', 'seminal gland', 'seminal glands', 'vesicular gland'], 0xd4ab94,
  'Two coiled glands behind the bladder. They make most of the fluid of semen, rich in sugar that feeds the sperm.', many);
o('vas-deferens', 'Vas deferens', ['ductus deferens'], ['ductus deferens', 'deferent duct', 'sperm duct', 'vasa deferentia', 'spermatic duct'], 0xc8a892,
  'The tube that carries sperm from each epididymis up over the bladder to the prostate. It is the tube cut in a vasectomy. Its name is Latin for the vessel that carries away.');
o('epididymis', 'Epididymis', ['epididymis'], ['epididymides'], 0xcba08e,
  'A tightly coiled tube on the back of each testis. Sperm mature and are stored here. Its name is Greek for upon the twins, an old word for the testes.');
o('testes', 'Testes', ['testis'], ['testis', 'testicle', 'testicles'], 0xd9b3a4,
  'The two male sex glands, in the scrotum, where they stay a little cooler than the body. They make sperm and the hormone testosterone. They form in the abdomen and usually descend before birth.', many); // usually complete by birth (Rey & Grinspon 2024); in the last two months before birth or shortly after (SEER)
o('penis', 'Penis', ['penis'], [], 0xd3a696,
  'The male organ through which urine and semen leave the body. Its spongy tissue fills with blood to make it erect.');

// ---------------------------------------------------------------- the main set
// A string is an organ asked on its own; an object is a group of parts from EVERY.
const blurbOf = (id) => EVERY.find((d) => d.id === id).blurb;
const MAIN = [
  'brain', 'eyes', 'tongue',
  { id: 'salivary-glands', name: 'Salivary glands', of: ['parotid', 'submandibular', 'sublingual'], also: ['salivary gland', 'spit glands', 'parotid gland', 'submandibular gland', 'sublingual gland'],
    blurb: 'Paired glands around the mouth: the parotid in front of the ear, the submandibular under the jaw and the sublingual under the tongue. Their saliva wets food and starts to digest starch. Hundreds of tiny glands also line the lips, cheeks and palate.' },
  'pharynx',
  { id: 'larynx-main', name: 'Larynx', of: ['larynx', 'epiglottis'], single: true, also: EVERY.find((d) => d.id === 'larynx').also.concat('epiglottis'), blurb: blurbOf('larynx') },
  'thyroid', 'trachea', 'bronchi',
  { id: 'lungs', name: 'Lungs', of: ['upper-lobe', 'middle-lobe', 'lower-lobe'], also: ['lung', 'pulmo', 'pulmones'],
    blurb: 'The two organs of breathing, filling most of the chest. In their tiny air sacs oxygen passes into the blood and carbon dioxide out of it. The left lung is the smaller, leaving room for the heart.' },
  { id: 'heart', name: 'Heart', of: ['right-atrium', 'right-ventricle', 'left-atrium', 'left-ventricle'], single: true, also: ['cor'],
    blurb: 'A hollow muscle the size of a fist, between the lungs, a little to the left. Its right side pumps blood to the lungs and its left side to the rest of the body. The coronary arteries feed its own muscle; a blockage in one causes most heart attacks.' },
  { id: 'aorta', name: 'Aorta', of: ['ascending-aorta', 'aortic-arch', 'thoracic-aorta', 'abdominal-aorta'], single: true, also: ['main artery'],
    blurb: 'The largest artery. It rises from the left ventricle, arches over the heart and runs down in front of the spine, and every artery of the body except those to the lungs branches from it.' },
  { id: 'venae-cavae', name: 'Venae cavae', of: ['svc', 'ivc'], also: ['vena cava', 'venae cavae', 'caval veins', 'superior vena cava', 'inferior vena cava'],
    blurb: 'The two great veins. The superior vena cava brings blood from the head and arms, the inferior vena cava from the abdomen and legs; both empty into the right atrium.' },
  'thymus', 'esophagus', 'stomach', 'liver', 'gallbladder', 'pancreas', 'spleen',
  { id: 'small-intestine', name: 'Small intestine', of: ['duodenum', 'jejunum-ileum'], single: true, also: ['small bowel', 'small intestines', 'duodenum', 'jejunum', 'ileum'],
    blurb: 'The narrow gut coiled in the middle of the abdomen: the duodenum, then the jejunum and the ileum. Food is broken down here and most of its nutrients absorbed. Tiny finger-like villi line it, greatly enlarging the surface that takes food in.' },
  { id: 'large-intestine', name: 'Large intestine', of: ['ascending-colon', 'transverse-colon', 'descending-colon', 'sigmoid-colon'], single: true, also: ['colon', 'large bowel', 'large intestines', 'bowel'],
    blurb: 'The wide gut framing the small intestine: the colon runs up the right side, across and down the left. It takes water and salts out of what is left of the food and forms the stool, with the help of trillions of bacteria.' },
  'appendix', 'rectum', 'kidneys', 'adrenals', 'ureters', 'bladder', 'urethra', 'prostate',
  { id: 'testes-main', name: 'Testes', of: ['testes', 'epididymis'], also: EVERY.find((d) => d.id === 'testes').also, blurb: blurbOf('testes') + ' On the back of each lies the epididymis, where the sperm mature.' },
  'penis',
];

// ---------------------------------------------------------------- building the items
const byId = new Map(EVERY.map((d) => [d.id, d]));
// The figures shown beside an item's name in Learn and after an answer (`stats`, see showFigures
// in src/engine.js), by item id: [label, value]: sizes and lengths stand beside the name as
// numbers and not in the text. Standard adult values, rounded as textbooks give them.
const STATS = {
  brain: [['Weight', '1.2–1.4 kg'], ['Neurons', '86 billion'], ['Body’s energy', '20%']], // an adult's, Pirozzi et al. 2018; 1.4 kg is young men's
  eyes: [['Front to back', '24 mm']], // about 23.6 mm in young adults: Nilagiri et al. 2023
  tongue: [['Muscles', '8 pairs']],
  'salivary-glands': [['Pairs', '3'], ['Saliva', '0.5–1.5 L/day']], // Vanelli et al. 2026; Abd El-Aziz and Singh 2026
  larynx: [['Cartilages', '9']],
  'larynx-main': [['Cartilages', '9']],
  parathyroids: [['Glands', '4']],
  trachea: [['Length', '11 cm'], ['Rings', '14–22']], // counts differ: Soriano et al. 2021; Fockens et al. 2021
  lungs: [['Air sacs', '480 million'], ['Right lobes', '3'], ['Left lobes', '2']],
  'left-ventricle': [['Pumps', '70 mL/beat']],
  heart: [['Chambers', '4'], ['Beats', '100,000/day'], ['Pumps', '5 L/min']],
  aorta: [['Across', '1.5–3 cm']], // about 3 cm near the heart (Wu et al. 2023), 1.4-1.9 cm low in the belly (Kim, Cho and Joh 2026)
  'ascending-aorta': [['Length', '5 cm']],
  'aortic-arch': [['Branches', '3']],
  svc: [['Length', '7 cm']],
  'pulmonary-veins': [['Veins', '4']],
  esophagus: [['Length', '25 cm']],
  liver: [['Weight', '1.5 kg']],
  gallbladder: [['Length', '7–10 cm'], ['Holds', '30–50 mL']],
  pancreas: [['Length', '12–20 cm']], // sources differ: 12-15 (Orellana-Donoso et al. 2023), 14-18 (Dolenšek et al. 2015), 15-20 (Mihoc et al. 2024)
  duodenum: [['Length', '25 cm']],
  'jejunum-ileum': [['Length', '6 m']],
  'small-intestine': [['Length', '6–7 m']],
  'large-intestine': [['Length', '1.5 m']],
  kidneys: [['Filters', '180 L/day'], ['Urine', '1–2 L/day']],
  ureters: [['Length', '25–30 cm']], // about 25 cm (SEER), 25-30 cm (Casarin et al. 2024; Talwar et al. 2025)
  rectum: [['Length', '12 cm']],
  bladder: [['Holds', '0.3–0.5 L']], // 300-500 mL before the urge to empty (Hafid et al. 2023); 1.5-2 cups (NIDDK)
  urethra: [['In men', '20 cm'], ['In women', '3–4 cm']], // women 3-4 cm (SEER), 3.4 cm on average in one MRI study (Li et al. 2026)
  epididymis: [['Uncoiled', '6 m']],
};
const item = (d, bases, plural) => ({
  id: d.id, name: d.name, short: d.name, the: 'the ' + d.name.charAt(0).toLowerCase() + d.name.slice(1), plural: !!plural, blurb: d.blurb, ...figures(STATS, d.id),
  aliases: [...new Set([d.name, ...d.also].map(norm).filter(Boolean))],
  has: (b) => bases.includes(b), // is this mesh part of the item
});

// For a saved game from the other set: the ids in this set (fine or not) that an id stands for.
// A group of the main set is its parts in EVERY, and a part of EVERY is its group in the main set;
// anything else, nothing.
export function standsFor(id, fine) {
  const groups = MAIN.filter((x) => typeof x !== 'string');
  if (fine) { const g = groups.find((x) => x.id === id); return g ? g.of : []; }
  const g = groups.find((x) => x.of.includes(id));
  return g ? [g.id] : [];
}

// The items of a set, from the head down. fine: every part on its own.
export function itemsFor(fine) {
  if (fine) return EVERY.map((d) => item(d, d.bases, d.plural));
  return MAIN.map((x) => {
    if (typeof x === 'string') { const d = byId.get(x); return item(d, d.bases, d.plural); }
    return item(x, x.of.flatMap((id) => byId.get(id).bases), !x.single);
  });
}

const everyItem = (base) => EVERY.find((d) => d.bases.includes(base));
// The colour of a mesh, by its base.
export const tintOf = (base) => { const d = everyItem(base); return d ? d.tint : null; };

// Name and blurb of a mesh that is not an item of the game being played: an organ of the Every
// part set while the main organs are played. (The skeleton and the skin are glass here and never
// tapped.) `part` is its record from organs.json; `fine` the set being played.
export function describe(part, fine) {
  const d = everyItem(part.base);
  if (part.kind === 'organ' && d && !fine) return { name: d.name, blurb: d.blurb, ...figures(STATS, d.id), ...LEFT_OUT('part') };
  return { name: d ? d.name : part.base, blurb: d ? d.blurb : '', why: 'Not in this game' };
}
