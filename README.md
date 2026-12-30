# Quiz Atlas Body

The human body of [Quiz Atlas](https://quiz.udogyene.com/#body) in 3D, for the web: skeleton, muscles,
organs and nervous system as layers, poses, and organs that open. This is the source of that part of the
site: the code that draws the model, the adapted models themselves, and the scripts that make them from
the open atlases they come from.

**Licence: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)** (full text in `LICENSE`), for the
code and the models alike. You may use, change and share them, also commercially, if you credit the sources
below, say what you changed, and share your version under the same licence.

The code and the changes to the models are © 2026 Quiz Atlas; please credit them as "Quiz Atlas", with a link here.

The rest of Quiz Atlas (the globe, the night sky, the quizzes' engine) does not depend on the body
model and is not part of this.

## Run it

Node 20 or later: `npm install`, then `npm start`, and open http://localhost:8000. `npm run site` only builds,
into `dist/`.

## What is here

- `src/body/`: the scene (`scene.js`), and beside it each layer's names, texts and lists of parts, the eyes, the
  opened organs, the skeleton's joints and the poses. The same files the site is built from. Comments that
  mention `src/engine.js` or `src/explore.js` mean the site's quiz engine and explorer.
- `src/viewer.html`, `src/viewer.js`: a small page made for this repository, in their place.
- `src/shared/`: two small helpers.
- `public/`: the adapted models (meshes as text in JSON; `src/body/load.js` reads them).
- `build/`: what makes the models from the sources. `docs/DATA.md` says where to get the sources, what was
  taken from which, and how each step works.

## Credits

As their authors ask:

- **"Z-Anatomy"**, the libre 3D atlas of anatomy, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
  ([z-anatomy.com](https://www.z-anatomy.com/),
  [licence document](https://docs.google.com/document/d/1peWW_7IiVgTTAwcI_auv38YSJ6qGWRuTMxzzhkRpXIk)), by
  Gauthier Kervyn and others. From it: the spinal cord and its roots, the cranial nerves but the optic, the
  nerves of the trunk and limbs, and most of the organs.
- **"BodyParts3D"**, © The Database Center for Life Science, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
  (its release 3.0, used here, was first published under CC BY-SA 2.1 Japan). From it: the skeleton, the
  muscles, the brain, the kidneys, the rectum, the skin, and most of the opened heart.
- **"Cranial Nerves and Foramina"**, University of Dundee, CAHID, CC BY 4.0: the source of Z-Anatomy's cranial
  nerves.
- **Human Reference Atlas**, HuBMAP, CC BY 4.0: the inside of the opened kidney, and the front flaps of the opened
  heart's mitral and tricuspid valves.

Z-Anatomy also lists two models under non-commercial licences, "Kidney" (Lissie Cowley) and "Anatomy of the
Inner Ear" (University of Dundee School of Medicine). Neither is used here.

None of them has endorsed this work.

## What was changed

- **From Z-Anatomy**: the chosen meshes were scaled and moved to fit BodyParts3D's skeleton, simplified, joined or
  split into the parts the site names, and packed. The heart's chambers, the great vessels, the lungs, the
  liver and the pancreas were also cut open for the inside views. Where parts passed through one another they
  were shifted and bent apart (`build/untangle.mjs`), and every point was given the joints it follows in a
  pose (`build/build-rig.mjs`).
- **From BodyParts3D**: parts chosen, welded, simplified and packed; the same shifting apart and joints.
- **From the Human Reference Atlas**: the kidney fitted to this body's, cut open, simplified; one flap cut from the
  heart's mitral valve and one from its tricuspid valve, each fitted to this heart's ring, stretched to meet the
  other flaps, and shut.
- **In the opened lungs**: everything past the branches of the segments is made here, not scanned: the finer airways are grown
  by rule into each lobe (`build/build-airways.mjs`), and the bronchiole and the alveoli are models after textbook diagrams
  (`build/build-bronchiole.mjs`, `build/build-alveoli.mjs`), which breathe by textbook volumes (`src/body/breath.js`).
- **In the opened heart**: the ends of the aorta and the pulmonary trunk bent onto their valves; the great vessels' pieces joined
  into one surface each, carried onto the atria's openings, and moved off each other and the atria where they overlapped
  (`build/heart-vessels.mjs`; in the closed heart too, `build/closed-heart.mjs`); and the movement of every part in a beat, which is modelled, not measured (`build/build-beat.mjs`); and the blood's way through
  it, lines drawn along the vessels' middles and through the valves' openings, not measured (`build/build-flow.mjs`).
- **Made here**: the eyes, the poses, the texts, the colours, the cut faces, the viewer and all the code.

This is for learning, not for medical use.

## Three.js and other libraries

Not included; `npm install` fetches them under their own licences (three.js, meshoptimizer, three-mesh-bvh,
glTF Transform, Earcut and esbuild: MIT or ISC; Draco and Manifold: Apache 2.0).
