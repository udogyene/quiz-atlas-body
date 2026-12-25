# The body's data

Where the models come from and how they are made. "The page" is Quiz Atlas (https://quiz.udogyene.com/#body).

## Body data (skeleton and muscles)

- Source: BodyParts3D 3.0 (DBCLS; one adult male scan), mirrored as binary STL at
  github.com/Kevin-Mattheus-Moerman/BodyParts3D. Clone it with
  `GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1` (about 1.8 GB) and link or copy its
  `assets/BodyParts3D_data` folder to `data/BodyParts3D_data`. Files used: `stl/FMA<id>.stl`
  (millimetres, z up, x > 0 the body's left, y > 0 posterior) and `parts_list_e.txt` (id → name).
- **Licence: CC BY-SA 2.1 JP.** The page credits "BodyParts3D, © The Database Center for Life
  Science, CC BY-SA 2.1 JP" (bottom left of the skeleton screen); the simplified meshes carry the
  same licence.
- Meshes are picked by name: 203 bones (skull 23, spine 25 with the sacrum including the coccyx,
  thorax 27, shoulder 4, arm 6, hand 54, pelvis 2, leg 8, foot 54 with the two sesamoids), plus 28
  teeth and 39 cartilages (costal cartilages, intervertebral disks) that are shown but not asked.
  No ear ossicles in the source. Muscles that share bone words (trapezius, fibularis, hyoid muscles)
  are filtered out.
- Each mesh is welded, simplified with meshoptimizer to 0.2 mm absolute error (`ERROR=`; teeth and
  cartilage 1.5×), quantized to 16 bits inside the skeleton's box, and packed with the meshopt
  codecs: 2.33 M triangles → 273 k. `skeleton.json` is one array with a record per line; each part
  carries its two buffers as base64 (1.65 MB, 1.16 MB gzipped). It is JSON and not a binary file
  because one of the places the page is hosted takes standard web file types only.
- Muscles (`build/build-muscles.mjs`): the BodyParts3D composites "muscle of upper limb", "muscle
  of lower limb" and "musculature of" back, head, neck, thorax, abdomen and perineum, plus parts
  they leave out (diaphragm, rectus abdominis, extensor carpi ulnaris, linea alba, two intermediate
  tendons): 437 meshes, 424 muscles and 13 tendons and ligaments (shown, not asked). Simplified to
  0.6 mm: 18.3 M triangles → 435 k, `muscles.json` 3.1 MB. No eye muscles in the source.
- Peel layers: from 40 directions around the body, a grid of rays (6 mm apart) is shot at the
  muscles still in place; a muscle seen first by at least 15% of the rays through it, from at least
  6 directions, is in the current layer. Round 1 gives the outer layer (206 meshes), round 2 the
  middle (152), the rest are deep (79). In this model the external oblique's aponeurosis covers the
  rectus abdominis (as the rectus sheath does), so the rectus shows after the first peel; and the
  long tendons at wrist and ankle are missing, so the ends of some deep muscles show there.
- All three body files (with `nerves.json`, below) share the skeleton's frame: in the page, metres,
  y up, the body facing +z, its left at +x, feet at y = 0.

## Rig and poses (`npm run rig`)

- `build/build-rig.mjs` needs none of the sources above: it reads `public/skeleton.json`,
  `muscles.json`, `nerves.json` and `organs.json` as they are, writes `skeleton.json` back with the
  rig in it, and writes `public/rig.json`. Run it after any of the four is rebuilt (about three
  minutes; `ONLY=muscles` works one file's weights out again). `muscles.json`, `nerves.json` and
  `organs.json` are not changed by it.
- **The joints** (48), from the bones' shapes: the pelvis; each of the 24 vertebrae, turning on the
  disk under it (the atlas on the axis's peg); the head on the atlas; on each side the collarbone
  (at its end by the sternum), shoulder blade (at the collarbone's outer end), humerus (the centre
  of a sphere fitted to its head, 21 mm in radius), ulna (the elbow: the line through the humerus's
  epicondyles), radius (turning about the line from its head to the ulna's head, carrying the hand),
  hand (the wrist, between lunate and capitate), femur (a sphere fitted to its head, 23 mm), tibia
  with fibula (the knee: the line through the femur's condyles), kneecap (it goes 0.7 of the way
  round with the knee), foot (the ankle: the line through the two malleoli) and toes (the line
  through the heads of the metatarsals). The hand's 27 bones are one piece, and so are the toes
  among themselves.
- **Bones** follow one joint each. The exceptions give a little, as they do in a body: a rib is
  fixed to its vertebra at the back and goes half way with the sternum (which rides on T5) at the
  front, the costal cartilages take up the rest, and a disk is shared between the vertebrae above
  and below it. The two lowest ribs float.
- **The soft parts** (`rig.json`: 1.4 MB, 1.0 MB gzipped): each vertex follows the bones near it,
  the nearest most (a bone twice as far counts a sixteenth; one more than 2.7 times as far as the
  nearest not at all), at most four joints. A bone has to be in sight from the vertex inside the
  body, or to meet a bone that is (the hand hangs 6 cm from the thigh's skin, and must not pull
  it): the room round the skin is cut into 4 mm cells, flood-filled from a corner, and a line
  through a cell of air is out of sight. (BodyParts3D's skin is a thick layer with an inner face,
  so counting crossings of it tells nothing; and its coarse copy here lets the shin and the
  knuckles stick out of it, so a line's ends are not counted.) Parts may only follow joints that
  make sense for where they are (an arm's muscles none of the ribs they hang beside, the organs no
  limb). A nerve is taken at the middle of its tube, so it stays round where it bends. In the
  forearm a vertex goes with the radius by how far down the forearm it is, whichever bone it lies
  on, so pronation twists the forearm evenly. The weights are smoothed over each part within
  3.5 cm, and for muscle and skin far from any bone within more (up to 11 cm for what is 5 cm
  from the nearest bone; not below the elbow or the knee), so that the span of a muscle between
  the ribs and a raised arm stretches along its length and is not pulled thin just at the arm. The file is JSON for the
  same reason the meshes are.
- **Probes**: for each joint the points of its bones that stick out furthest in 42 directions
  (1,928 in all), from which the page finds a posed body's lowest point and its size without
  touching the meshes.

## Nervous system data

- What BodyParts3D 3.0 has (checked 2026-12-07): the brain only, in detail. Its "nervous system"
  has 98 meshes: the gyri and lobes of the cerebrum, insula, corpus callosum, fornix, basal
  ganglia, internal capsule (front limb), thalamus, hypothalamus, hippocampus, amygdala, pineal,
  midbrain with its colliculi and peduncles, pons, medulla, the cerebellum in one piece, the
  ventricles and choroid plexus, and the optic nerves, chiasm and tracts; the pituitary gland and
  the eyeballs are elsewhere in it. No spinal cord (only its central canal, a thin tube), no
  cranial nerve but the optic, no spinal nerves or plexuses. Its mesh named "accessory short
  gyrus" (a fold of the insula) lies where the inferior frontal gyrus is, and is asked as that.
- The rest comes from **Z-Anatomy** (z-anatomy.com, **CC BY-SA 4.0**), an open atlas built on
  BodyParts3D, through the glTF export of it at github.com/nqwrc/3d-anatomy (Z-Anatomy's own
  Blender file is 630 MB and not on GitHub). Fetch it without the rest of that repository:
  `git clone --depth 1 --filter=blob:none --no-checkout https://github.com/nqwrc/3d-anatomy.git`,
  then in it `git checkout HEAD -- public/models/nervous.glb public/models/skeletal.glb
  public/models/License.txt` (for the organs also `visceral.glb`, `cardiovascular.glb` and
  `lymphatic.glb` in the same folder), and copy those files to `data/z-anatomy/`. The glTF files are
  Draco-compressed; `@gltf-transform/core` and `draco3dgltf` (dev dependencies) read them.
- Z-Anatomy's body is BodyParts3D's, scaled down (about 968 mm to its metre) and moved.
  `z-anatomy.mjs` (first part of `build-nerves.mjs` until 2026-12-11) fits the scale and offset of each axis from 21 bones of Z-Anatomy's skeleton
  against BodyParts3D's (bounding boxes; rms 0.2 to 0.9 mm, worst 2.3 mm) and applies them to
  every nerve, so the nerves sit on our skeleton. The fibula and heel bone are left out of the fit:
  Z-Anatomy set the lower legs 4 to 6 mm further apart.
- Taken from Z-Anatomy: the spinal cord (its outer white matter), cauda equina, spinal roots and
  ganglia, sympathetic trunk, intercostal nerves, the cranial nerves but the optic (with the
  trigeminal's branches and the chorda tympani), the brachial plexus and every nerve of the arm,
  hip and leg it has. Left out: its own brain (the cortex there came from another source, with its
  own licence), the inner ear and the cochlear and vestibular nerves (adapted from a model under a
  non-commercial licence), the eyes, the nuclei and tracts inside the brainstem and cord, and the
  meninges. Z-Anatomy credits its cranial nerves to "Cranial Nerves and Foramina", University of
  Dundee, CAHID, CC BY 4.0. The page's credit line names all three, short enough for a phone:
  "BodyParts3D © DBCLS, Z-Anatomy: CC BY-SA · Univ. of Dundee: CC BY". Not in Z-Anatomy: the phrenic nerve, and
  the lateral and medial cords of the brachial plexus; its vagus stops at the top of the chest and
  its vestibulocochlear nerve is only the stretch inside the skull.
- 350 meshes: 99 of the brain and the eyeballs from BodyParts3D, 250 nerves. Simplified to 0.3 mm
  (`ERROR=`; the brain 0.45 mm): 3.27 M triangles → 112 k, `nerves.json` 0.71 MB (0.48 MB gzipped).
- The brain's Peel layers are set by name in `build-nerves.mjs` (the comment there lists them):
  1, the cortex and its white matter (30 meshes); 2, the deep folds of cortex, corpus callosum,
  basal ganglia, internal capsule and lateral ventricles (17); 3, the fornix, septum pellucidum,
  choroid plexus, anterior commissure, stria terminalis and the cerebellum (10).

## Organs data

- What the two sources have (checked 2026-12-11). BodyParts3D: the lungs by lobe, the heart as one
  wall with three valves, the aorta, venae cavae and pulmonary vessels, thymus, trachea and
  bronchi, esophagus, stomach, duodenum, jejunum, ileum, the colon in one piece, appendix, rectum,
  liver, gallbladder, pancreas, spleen, kidneys, adrenal glands, ureters, bladder, urethra, the male
  reproductive organs, the eyeballs, the pituitary gland and the skin; no tongue, thyroid gland,
  salivary glands, pharynx or larynx but the thyroid cartilage. Z-Anatomy has those too, and adds
  the tongue, the three salivary glands, tonsils, soft palate, pharynx, epiglottis, thyroid and
  parathyroid glands, the colon in four stretches, the heart in four chambers and the bile duct; it
  has no rectum, and its jejunum and ileum are one mesh. Neither has female organs: the model is one
  male body.
- Z-Anatomy reshaped and moved the organs of the abdomen (its stomach, liver, pancreas and spleen
  are 5 to 15 mm from BodyParts3D's, while its bones, bladder and prostate match to a millimetre),
  so the two do not mix freely there. `build-organs.mjs` takes from Z-Anatomy everything it has
  (`visceral.glb`, `cardiovascular.glb`, `lymphatic.glb`, and the cartilages of the larynx from
  `skeletal.glb`), so the organs fit each other, and from BodyParts3D: the brain (the outer meshes
  of the Nervous system quiz joined into one), the eyeballs, the pituitary gland, the rectum, the
  kidneys (Z-Anatomy's are adapted from a model under a non-commercial licence, "Kidney" by
  lissiecowley, CC BY-NC 4.0) and with them the adrenal glands and ureters, which sit on them, and
  the skin. The BodyParts3D rectum meets Z-Anatomy's sigmoid colon, and the kidneys lie clear of
  Z-Anatomy's liver, spleen and colon (looked at on screen).
- Left out: the diaphragm (in the Muscles quiz; it would cover the liver and stomach), the omenta,
  mesocolon and pleura (sheets over the organs), the taeniae of the colon, the ducts inside the
  pancreas, the valves and papillary muscles inside the heart and the coronary vessels (since
  2026-12-22 in the opened heart, see Inside data), the smaller vessels,
  the renal pelvis and the ejaculatory ducts.
- 73 meshes: 72 organs (a left and a right one are two meshes; several source meshes of one organ
  are joined, such as the 31 pieces of the bronchial tree) and the skin. Simplified to 0.5 mm
  (`ERROR=`; Z-Anatomy's coarser meshes 0.3 mm, the brain 1 mm, the skin 3 mm): 3.2 M triangles →
  126 k, `organs.json` 0.87 MB (0.58 MB gzipped).
- Licences: BodyParts3D CC BY-SA 2.1 JP, Z-Anatomy CC BY-SA 4.0 (none of the meshes used come from
  the third-party models Z-Anatomy lists). The page credits "BodyParts3D © DBCLS, Z-Anatomy: CC
  BY-SA".
- The two Peel layers are set by name in `build-organs.mjs`: 1, the front organs (lungs, thymus,
  liver, stomach, jejunum and ileum, colon, appendix), the brain, and the prostate and the penis; 2, the heart, pulmonary
  arteries, pancreas, duodenum, spleen, gallbladder, tongue and thyroid gland. Worked out from the
  meshes as for the muscles, the first layer also took the kidneys, aorta and bladder, which show
  from behind and below, so the layers were chosen for what each step shows instead.

## Inside data (`npm run inside`)

- `build/build-inside.mjs` builds `public/inside-<organ>.json`, one file an organ, fetched when it is
  first opened (`ONLY=heart,brain` builds some). It needs the same source files as the organs and the
  nervous system (`public/nerves.json` too, for the brain) and, for the kidney, the Human Reference
  Atlas (below). In all 2 MB, 1.3 MB gzipped: the brain 0.45 MB and the heart 0.4 MB gzipped, the
  eye 0.16, the others 0.03 to 0.11 each. The service worker keeps them on the device like the
  other data.
- The pieces of what is cut carry their normals in the file (`n`; `normalsOf` in the build, the
  uncut and unsimplified surface's), 11 bits an axis. Worked out in the page from each piece's own
  triangles, they left the cut to be seen as a line when the organ was closed.
- What is measured and what is modelled. **Measured** (BodyParts3D and Z-Anatomy, in this body's own
  frame): the heart, lungs, liver, pancreas and brain. **Measured in another body and fitted**: the
  kidney. **Modelled here**: the eye. Chosen here in all: the planes of the cuts, whose cut faces are
  filled in.
- The heart: from BodyParts3D the wall as one closed solid with its true thickness, the tricuspid,
  mitral and pulmonary valves with their cords, the five papillary muscles, the coronary arteries
  and cardiac veins; from Z-Anatomy, whose heart is the same one to the millimetre, the aortic
  valve, the great vessels and which chamber a piece of the wall is part of. Chosen here: where one
  chamber's wall ends and the next begins, and the septum (the muscle with the left ventricle on one
  side and the right one on the other, below the roots of the great vessels).
- The heart's beat (`npm run beat`, `build/build-beat.mjs`, after `npm run inside`; it reads
  `public/inside-heart.json` and writes the motion into it: 261 KB of its 941). The shapes are real, **the motion is
  modelled**. The data's own shape, all four valves shut, is taken as the moment the ventricles begin to
  contract. Three deformations of space on a lattice of 5 mm (contraction, twist, the last filling) move every part
  by where it lies, so the cut faces, the glass front and the coronaries cannot part (0.012 mm at most where parts
  meet); the valves' flaps and cords and the papillary muscles have ways of their own. `src/body/heartbeat.js` is the beat in
  time, `src/body/motion.js` moves the parts and knows nothing of hearts: another organ brings shapes in its file and a course.
  Against measurements (read as search extracts, not whole papers):
  the base comes down 13.5 to 23 mm (209 adults by MRI: 13 to 17 on the left, 26 at the tricuspid ring, 23 in
  another set); the twist is 4 degrees one way at the base and 7.5 the other at the tip (4.1 and 7.5 in eight adults); the muscle keeps
  its volume to 6%; the whole heart shrinks by 9% (8.2, 4.8 to 10.6, in eight); the left ventricle empties by 54%
  (58 ± 5 in men); the inlet rings narrow by 6% across (area 11 ± 8%). **Off**: the right ventricle empties by only 35%, and the
  left wall thickens by 34 to 41% where MRI has 64 to 79. Timing by the rate: Weissler's lines for the
  ejection (413 - 1.7 x rate ms) and what comes before it (131 - 0.4 x rate), the filling and the atria's beat 18 and
  16% shorter when the rate doubles (Chung and others 2004), the aortic valve opening in 29 ms and shutting in 42;
  two fifths of the twist undone before the inlet valves open. The time the pressure takes to fall (75 ms at rest) and the
  arteries' swelling (0.9 mm) are chosen here, without a source.
- The heart's valves: the source has all three pockets of the aortic and the pulmonary valve, but one of the mitral's two flaps and
  two of the tricuspid's three, the front ones left off (Z-Anatomy the same). The mitral's front flap is the Human
  Reference Atlas' (the man's heart, `VH_Male/v1.2/VH_M_Heart.glb`; its corners lie at 50 and 235 degrees round the ring,
  ours at 43 and 227): cut from its valve along the slit, scaled to 0.75, lengthened to twice at the corners, and
  swung shut until it meets the back flap. The tricuspid's third flap is the same heart's (its corners at 50 and 172
  degrees, ours at 85 and 245), scaled to 0.70; but it had to be lengthened to some 2.5 times in its middle, since the two flaps here leave more
  than half of the opening to it: its outline is the least measured shape in the heart. Shut, the valve leaves 4 to 6 mm² of 1,000
  open. Neither flap has cords there, so they get none; both are drawn as a pale film (`from` in the file).
  At full squeeze some flap edges dip 2 to 3 mm into the wall.
- The great arteries' ends: the source's pulmonary trunk stops 1 to 2.5 mm above its valve and
  its aorta ends in a ring some 6 mm off its own. `build-beat.mjs` bends the last 24 mm of each onto the valve (the end
  itself by 4 to 7 mm and by 2 to 9), round the pockets and 3 mm below their rims. When the valves open only the pockets'
  inner leaves move, each as one even sheet; the outer ones are the artery's wall.
- The great vessels, each one surface (`build/heart-vessels.mjs`, used by `build-beat.mjs`): in the source they are tubes that end on each
  other with gaps of up to 0.3 mm (2 mm in the pulmonary trunk), a right pulmonary artery pushed through the trunk's wall,
  and veins that stop inside the atria's openings or short of them. Ends that lie on each other now share their corners; the trunk and its branch are one surface,
  rounded where they meet (a union by Manifold, `manifold-3d`); each vein widens over its last 5 mm onto the rim of its opening. The veins from the lungs are cut off
  short in the source, some before they are out of the atrium: the left ones are moved out along their opening by 5 mm and the
  right lower ones by 11, so that they show. One stub that lay inside its neighbour (left upper) is left out.
- Vessels and walls off each other (the same file, `apart`): in the source the upper vena cava lay 2.4 mm inside the aorta, the pulmonary
  trunk 3.2, the right atrium's wall 5 and the left one's 7, inside one or the other. The softer gives way until there is
  0.6 mm of room, as it would in life: the trunk to the aorta (moved by up to 4.5 mm), the atria and the veins to both (the upper vena cava by 5,
  the right atrium's wall by 4 to 6, at one point 9), what lies beside a pushed place going along, so that nothing opens or folds. Beside the pulmonary valve, where the trunk is held, the aorta is dented instead. The
  arteries' swelling with the beat stops where they lie against something.
- The closed heart in the body (`npm run closed-heart`, `build/closed-heart.mjs`; once, after `untangle` and `beat`, then `ONLY=organs npm run rig`) gets the same
  in `organs.json`: the aorta and the pulmonary trunk are the opened heart's own, carried on by the body's; the veins stand on the
  atria's rims; the atria give way as they do in the opened heart, so that the two match when it opens (half of the points within 0.3 mm; the lower vena cava 1.7, bent for the liver here). The aorta is made in one piece down to the pelvis and
  cut where its four items met: both sides of a cut have the same corners and normals, and follow the same bones in a pose (`build-rig.mjs`).
  Behind the left atrium it lay 7 mm inside it: it is bent round by up to 9 mm, as far as the spine, the gullet and the nerves let it, the atrium gives
  the last 3, and the left lung makes room with what lies in it. The left pulmonary artery had come out of the untangling pressed flat at its bend
  (as wide as a tube of 2 mm where it is 6 in the source); that stretch is a new tube. Left as they were: the thymus, 11 mm
  into the pulmonary trunk from in front (pushed out, it tore), and what lies in the lungs.
- `npm run heart-check` (`build/heart-check.mjs`, five seconds) measures it: every pair of parts at six moments of the beat, how deep
  one lies in the other, and every open end. It fails if a great vessel is more than 1 mm inside another or in an atrium, or has a hole; then the closed heart, at rest. Listed but not counted: valves in
  their arteries, the arteries' roots in the ventricles' walls (1.4 and 3.6 mm), the veins' feet in the rims they stand on. `ALL=1` lists the
  small vessels and the valves too. It says nothing about how a thing looks: look at pictures as well.
- The blood's way (`npm run flow`, `build/build-flow.mjs`, after `npm run beat`, which writes the first record anew and so drops it; it adds `flow` to the first record of
  `public/inside-heart.json`, 8 KB). **The lanes are drawn, not measured**: real blood swirls, and here it does not. Eight lanes, each
  a line of points from where a share of the blood comes in to where it leaves: on the right from each vena cava to each lung (the
  upper vein brings 35% and the right lung takes 55%, round figures chosen here), on the left from each of the four pulmonary veins to
  the aorta. From the shapes: the great vessels' middle lines and widths (rings of each tube's corners, as far along its surface
  from the heart's end one as the other), and so what they hold (the aorta 84 mL to its cut end, the trunk with a branch 56 and 65,
  the venae cavae 11 and 8). Chosen: a few points inside each chamber, each then moved to where it has most room; that a ventricle
  is run through from its way in round a half circle near the tip (12 or 13 mm of radius, joined to both valves with little bending and turned to face the way the heart is opened, since a
  turn seen edge on looks like a sharp one) to its way out, which makes too much of the detour. Each lane is then smoothed like a
  springy wire (`relaxed`): held at its ends and at the openings it passes, pushed off the walls and the other lanes, and otherwise bending as little
  as it can. Through the tricuspid and the mitral valve the lanes go down the middle of the opening: with the valve wide open, the point furthest from
  all flaps at the ring, 7 and 14 mm below it; every lane is within 2.5 mm of it. So the lanes to the two lungs leave the pulmonary valve side by side, each on its lung's side, and part gradually, and no lane turns more
  sharply than on a circle of 6.9 mm in a chamber or 11 in a vessel (21 in the great arteries). `src/body/flow.js` draws them and knows nothing of hearts: arrowheads spaced by amount, not by
  length, so that between two of them there is always as much blood. A vessel holds a set amount; a chamber what the beat gives it
  at that moment (`volumes` in `heartbeat.js`). So nothing passes a shut valve, the heads crowd out of an emptying chamber, and their
  speed in a vessel is what its width makes of the flow (about half a metre a second in the aorta while the ventricle ejects). The lanes
  go with the heart as it moves (the lattice, sampled at their points). The amounts are an adult's usual ones, the same on both sides, as in
  life: 70 mL a beat, the ventricles 130 and 150 mL full, the atria 24 and 28 at their emptiest; blood comes in from the veins evenly
  all through the beat, which in life it does not quite. They are not this heart's own, which is smaller and whose two sides do not
  eject the same: measured on the shapes (a grid of 3 mm, a few percent off), the left ventricle holds 89 mL full and 40 squeezed, the
  right one 83 and 54, the left atrium 47 to 61 and the right 51 to 68. From the shapes is only the atria's share of the filling, 27%:
  what the left ventricle lacks before the atria's beat, 13 of its 49 mL (the right one 0.29). Blue and red are the textbooks' colours: in life the one
  blood is dark red and the other bright red.
  **Shut in the source**: the left ventricle's wall has no opening straight under the aortic valve (6 to 10 mm of muscle between the
  chamber and the valve). The lanes come to the valve from the side, two of the four through 2 to 4 mm of the wall's edge, and a head in the
  muscle is drawn as faintly as any that something hides. The build checks every lane at rest and at full squeeze and stops if
  one runs through a wall anywhere else, leaves its vessel, turns more sharply than 6 mm or passes an open inlet valve more than 3.5 mm off its middle (`SHOW=1` lists the room each has, mm by mm).
- The papillary muscles: the root goes just as the wall it is in, the tip with its cords; what is between
  thickens by at most 1.3 mm, so they lose volume at full squeeze. They used to thicken at the root too, and the front one of the
  right ventricle came 0.7 mm out through its thin wall; the build now warns if any
  comes out.
- The lungs, liver and pancreas: Z-Anatomy's lobes, bronchi by segment and the first branches of the
  pulmonary vessels; the eight segments of the liver with the vessels and the duct at its gate
  (their branches inside it are not in the source); the pancreas with both ducts, and the duodenum.
- The kidney: the Human Reference Atlas' left kidney (cortex, columns, nine pyramids with papillae,
  calyces, pelvis, vessels), laid on BodyParts3D's by the affine map that fits their surfaces best
  (3 mm off on average, scaled by 0.76 to 0.92), and cut along its length facing forward. In that atlas
  the left renal artery is named the right one. Z-Anatomy's vessels inside the kidneys were not
  used: they may belong to its non-commercial kidney.
- The eye: solids turned round its axis, to the measures of the eyes the layers show
  (`src/body/eyes.js`), with the usual pattern of vessels on the retina. The choroid and the retina
  are drawn thicker than they are, 0.3 mm each, or they would not be seen; the panel says so.
- The brain: the Nervous system's own meshes, opened down the middle; its parts take their names and
  texts from `src/body/nerves.js`. Left out: what lies buried in the half that stays (insula, basal
  ganglia, internal capsule), which Peel in the Nervous system shows.
- The Human Reference Atlas' 3D reference organs (HuBMAP): github.com/hubmapconsortium/ccf-3d-reference-object-library,
  licence CC BY 4.0 (its `LICENSE`; the Allen brain in it has terms of its own and is not used),
  made from the Visible Human. The page credits it while the kidney is open. Clone it into
  `data/hra` with `git clone --depth 1 --filter=blob:none --no-checkout`, then `git checkout HEAD --
  VH_Male/v1.2/VH_M_Kidney_L.glb VH_Male/v1.2/VH_M_Ureter_L.glb
  VH_Male/v1.2/VH_M_Blood_Vasculature_Kidney.glb VH_Male/v1.2/VH_M_Heart.glb`. It also has an eye in about 23 layers, lungs, a liver with
  ducts and vessels, a pancreas, a bladder and a heart.
- Figures and facts: from the sources named beside them in `src/body/inside-parts.js` (StatPearls,
  Webvision, Radiopaedia and others, read through a web search on 2026-12-22); what could not be confirmed was left out. The rest is standard anatomy.

