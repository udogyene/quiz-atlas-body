// The organs that can be opened (src/body/inside.js), by the id of their item in organs.js, and
// for each its parts: the name, a line or two about what it does, the figures beside the name and
// a tint. A part's `base` is the name its meshes have in public/inside-<organ>.json
// (build/build-inside.mjs).
//
// `look`: the way the opened side faces in the standing body (x to its left, y up, z forward),
// from which the view goes in. `outer` marks what runs on out of the organ (the great vessels), so
// that the view is fitted to the organ itself. `vessel`: glass a little easier to see, when the front is glass.
//
// Texts are written for this app from standard anatomy, like the organs' own; figures are from the
// sources named beside them. Tints as in organs.js: the veins a grey plum, nothing in the yellow of
// a pick. How a part is drawn: `glass` [face-on, at the edge], how much shows of it as part of the
// glass front; `clear`, the same for one that is clear by nature; `firm`, a clear one that a tap
// stops at; `through`, one that a tap always goes through; `paint`, the eye's own surfaces.
// `deep`: picked, it shows through the closed front though a little of it is part of that.
// `dull`: no shine ('black': none at all).
// `credit`: whose work it is, where that is not the Organs layer's own sources.
// `asIs`: closed, it is the body's own; `crease`: how sharp an edge stays one (inside.js).
// `side`: of a pair, the one that is opened. `room`: how much wider than the organ the view is;
// `pale`: how much paler its cut faces are. `motion`: how it moves in life (motion.js).
// `fine`: it has finer parts in a file of their own (the lungs' generated airways: airways.js). `closeup`: and a model of what
// those lead to, close up (closeup.js), with its parts in `small`; `further`: and a model of what that one leads to, which
// carries on from it (its parts are those of `small` marked `last`). `aka`: other names search finds a part by.
// `flow`: what flows through it (flow.js): the word on its switch, a colour for each kind of it with the
// words of the key and a note beside them, how long an arrowhead is (m) and how many go to what comes in with one cycle in a lane.
import { AIR } from './breath.js';
import { itemsFor } from './nerves.js';
import { heartbeat } from './heartbeat.js';

const figures = (list) => (list || []).map(([label, value]) => ({ label, value }));
const part = (id, name, base, tint, blurb, stats, more) => ({ id: 'in:' + id, name, base, tint, blurb, stats: figures(stats), ...more });

export const INSIDES = {
  heart: {
    the: 'the heart',
    title: 'Inside the heart',
    credit: 'BodyParts3D © DBCLS, CC BY-SA 2.1 JP · Z-Anatomy: CC BY-SA · Front flaps of the inlet valves: Human Reference Atlas (HuBMAP), CC BY 4.0, fitted',
    motion: heartbeat,
    // Blue and red are the textbooks' colours; in life the one blood is dark red and the other bright red.
    flow: { word: 'blood', kinds: { poor: 0x2f6bff, rich: 0xff2a1f }, key: [['poor', 'Low in oxygen'], ['rich', 'Rich in oxygen']], note: 'drawn, not measured', size: 0.005, per: 9 },
    blurb: 'Its front is glass now, and the muscle is cut through to show the four chambers. The shapes are from real hearts; the beat is a model, not a scan. Press play for the beat, the drop for the blood. Tap a part to read about it; zoom out, or tap Body, to go back.',
    look: [0.42, 0.22, 0.88],
    parts: [
      part('right-atrium', 'Right atrium', 'right atrium', 0xa2625c,
        'Receives the blood coming back from the body through the two venae cavae, and from the heart’s own veins. Its natural pacemaker, the sinoatrial node, lies in the wall near the superior vena cava and starts each beat.'),
      part('left-atrium', 'Left atrium', 'left atrium', 0x9a5a58,
        'Receives blood fresh with oxygen from the lungs through the pulmonary veins, at the very back of the heart, and passes it down through the mitral valve.'),
      part('right-ventricle', 'Right ventricle', 'right ventricle', 0xb05a4e,
        'Pumps blood to the lungs. They are close by and easy to push blood through, so its wall is thin: see how much thicker the left one is.',
        [['Wall', '3–4 mm']]), // Ho and Nihoyannopoulos 2006, as cited in later guidelines
      part('left-ventricle', 'Left ventricle', 'left ventricle', 0xa84f45,
        'Pumps blood to the whole body, against several times the pressure the right ventricle works against. Its thick wall squeezes the round chamber with a twist, like wringing a cloth.',
        [['Pumps', '70 mL/beat']]),
      part('septum', 'Interventricular septum', 'septum', 0xb8705c,
        'The wall of muscle between the two ventricles. It works mostly with the left one, bulging toward the right. The heart’s wiring runs down it to carry each beat to the tip first. A gap in it from birth is a ventricular septal defect, a hole in the heart.', null, { deep: true }),
      part('tricuspid', 'Tricuspid valve', 'tricuspid valve', 0xe4d6b8,
        'The one-way door from the right atrium to the right ventricle. Its flaps are held by fine cords, the chordae tendineae or heartstrings, so that they shut without turning inside out. (The pale front flap is another real heart’s, the Human Reference Atlas’, fitted; it has no cords.)',
        [['Flaps', '3, often 4']]), // counts vary widely: Schlossbauer et al. 2021; Hahn et al. 2021
      part('mitral', 'Mitral valve', 'mitral valve', 0xe9dcc0,
        'The one-way door from the left atrium to the left ventricle, held by cords like the tricuspid. It is named after a bishop’s mitre. It closes against the highest pressure of the four. (The pale front flap is another real heart’s, the Human Reference Atlas’, fitted; it has no cords.)',
        [['Flaps', '2'], ['Opens to', '4–6 cm²']]), // StatPearls; e-echocardiography.com
      part('pulmonary-valve', 'Pulmonary valve', 'pulmonary valve', 0xdccfb2,
        'Three pockets at the way out of the right ventricle. Blood leaving pushes them flat against the wall; blood falling back fills them, and they meet and close.',
        [['Pockets', '3']]),
      part('aortic-valve', 'Aortic valve', 'aortic valve', 0xe0d2ae,
        'Three pockets at the way out of the left ventricle, behind the pulmonary valve. The two coronary arteries open just above them. Its closing makes part of the second heart sound, the “dub” of lub-dub.',
        [['Pockets', '3']]),
      part('papillary', 'Papillary muscles', 'papillary muscles', 0xc98573,
        'Fingers of muscle rising from the walls of the ventricles. They tighten with each beat and pull on the cords of the valves, to stop the flaps from giving way.',
        [['On the right', '3'], ['On the left', '2']]), // StatPearls
      part('lad', 'Anterior interventricular artery', 'anterior interventricular artery', 0xd2683f,
        'A branch of the left coronary artery, running down the front of the heart in the groove between the ventricles, feeding the front of the left ventricle and most of the septum. Doctors call it the LAD, for left anterior descending.', null, { vessel: true }),
      part('circumflex', 'Circumflex artery', 'circumflex artery', 0xc85d3b,
        'The branch of the left coronary artery that bends round the left edge of the heart, in some people on to its back. The artery’s short stem, from the root of the aorta, is lit with it, hidden behind the pulmonary trunk.', null, { vessel: true }),
      part('right-coronary', 'Right coronary artery', 'right coronary artery', 0xd9744a,
        'Runs down the groove between the right atrium and the right ventricle, feeding both. All the coronary arteries together take a twentieth of the blood the heart pumps.',
        [['All coronaries', '250 mL/min']], { vessel: true }), // at rest, about 5% of what the heart pumps: Oda 2026
      part('pda', 'Posterior interventricular artery', 'posterior interventricular artery', 0xcc6440,
        'Runs along the underside of the heart between the ventricles. In most people, as here, it comes from the right coronary artery; in the others from the left one, or from both.',
        [['From the right', '70–80%']], { vessel: true }), // StatPearls, Cardiac Dominance
      part('cardiac-veins', 'Cardiac veins', 'cardiac veins', 0x8a7280,
        'The veins of the heart’s own muscle, running beside its arteries. Most of them join the coronary sinus at the back.', null, { vessel: true }),
      part('coronary-sinus', 'Coronary sinus', 'coronary sinus', 0x7f6877,
        'A wide vein along the back of the heart, in the groove under the left atrium. It gathers most of the blood from the heart’s muscle and empties into the right atrium.',
        [['Length', '2.5–5 cm']], { vessel: true }), // Didenko 2026
      part('aorta', 'Aorta', 'aorta', 0xc46a5e,
        'The largest artery, carrying blood from the left ventricle to the whole body. It starts deep in the middle of the heart, behind the pulmonary trunk.',
        [['Across', '2.5–3 cm']], { outer: true }),
      part('pulmonary-trunk', 'Pulmonary trunk', 'pulmonary trunk', 0xa98a90,
        'The artery from the right ventricle to the lungs. It starts in front of the aorta, winds up to its left and divides in two, one for each lung.',
        [['Length', '5 cm'], ['Across', '2–3 cm']], { outer: true }), // StatPearls
      part('svc', 'Superior vena cava', 'superior vena cava', 0x9a8088,
        'The large vein that brings blood from the head, arms and upper chest down into the right atrium.', [['Length', '7 cm']], { outer: true }),
      part('ivc', 'Inferior vena cava', 'inferior vena cava', 0x8f747e,
        'The largest vein, bringing blood up from the legs and abdomen through the diaphragm into the right atrium.', null, { outer: true }),
      part('pulmonary-veins', 'Pulmonary veins', 'pulmonary veins', 0xbf7f78,
        'The veins that bring blood fresh with oxygen from the lungs into the left atrium, usually two from each lung.', [['Veins', '4']], { outer: true }),
    ],
  },

  eyes: {
    the: 'the left eye',
    side: 'left',
    title: 'Inside the left eye',
    credit: 'Eye: a model made for this app',
    asIs: true,
    crease: 0.7,
    blurb: 'A model, not a scan: cut from front to back, the upper outer part of it glass. Light comes in at the cornea and is focused on the retina. Tap a part to read about it; zoom out, or tap Body, to go back.',
    look: [0.6, 0.5, 0.62],
    parts: [
      part('cornea', 'Cornea', 'cornea', 0xbcd6e4,
        'The clear window at the front, which does most of the eye’s focusing; the lens does the rest. It has no blood vessels: it takes most of its oxygen from the air, through the tears.',
        [['Of the focusing', '65–75%'], ['Thickness', '0.55 mm']], { clear: [0.1, 0.6] }), // about 0.55 mm at the centre, thicker at the rim (Sridhar 2018); oxygen mainly from the air (Sandoval-Castellanos et al. 2025)
      part('iris', 'Iris', 'iris', 0x7d8a66,
        'The coloured ring. Two muscles in it widen and narrow the pupil, to let in more light or less. Its colour comes from how much pigment it holds and how its tissue scatters light: a blue iris has no blue pigment, only little brown.', null, { paint: 'iris' }), // melanin's amount and kind (Wollstein et al. 2017), light scattered by the stroma (Abbatangelo et al. 2026)
      part('pupil', 'Pupil', 'pupil', 0x000000,
        'Not a thing but a hole: the opening in the iris that lets light in. It looks black because little of the light that goes in comes out again. It is drawn here as a dark disc.', null, { clear: [1, 1], firm: true, dull: 'black' }),
      part('lens', 'Lens', 'lens', 0xe8e2c4,
        'Fine-tunes the focus. For near things the ciliary muscle lets it grow rounder. It stiffens with age, the main reason why people come to need reading glasses; when it clouds, that is a cataract.', null, { clear: [0.42, 0.85], firm: true }),
      part('zonule', 'Zonule', 'zonule', 0xd8d4c6,
        'Fine fibres that hold the lens in place, from its rim to the ciliary body. When the ciliary muscle tightens, they go slack and the lens rounds up.'),
      part('ciliary-body', 'Ciliary body', 'ciliary body', 0x9a5f52,
        'A ring of muscle and folds behind the iris. The muscle focuses the lens; the folds make the watery fluid that fills the front of the eye. If that fluid drains badly the pressure rises, which can lead to glaucoma.'),
      part('sclera', 'Sclera', 'sclera', 0xe6dfd2,
        'The white of the eye: a tough coat of collagen that keeps its shape and gives the eye muscles something to pull on. At the front it passes into the cornea, made of the same stuff but laid out so evenly that it is clear.', null, { paint: 'white' }),
      part('choroid', 'Choroid', 'choroid', 0x7a3a34,
        'A dark layer full of blood vessels between the sclera and the retina. It feeds the outer retina, where the light cells are, and its pigment soaks up stray light. (Drawn thicker than it is.)'),
      part('retina', 'Retina', 'retina', 0xcf8a62,
        'The layer that sees: rods for dim light and cones for colour turn light into signals. It is brain tissue, grown out from the brain before birth. (Drawn thicker than it is.)',
        [['Rods', '92 million'], ['Cones', '4.6 million']]), // counted in eight retinas: Curcio et al. 1990; Hussey et al. 2022 (textbooks round them up to 120 and 6 million)
      part('macula', 'Macula', 'macula', 0xb8783f,
        'The middle of the retina, where the eye looks straight ahead, yellowish from pigments that filter blue light. It gives the sharp sight used for reading and faces. Its wearing out with age is a common cause of poor sight.',
        [['Across', '5.5 mm']]), // about 5.5 mm (Koksaldi et al. 2025; Hussey et al. 2022 give 3-5.5); lutein, zeaxanthin and meso-zeaxanthin (Bernstein 2022)
      part('fovea', 'Fovea', 'fovea', 0x8a4a2c,
        'The pit in the middle of the macula, packed with cones; at its very centre there are no rods and no blood vessels. It is the point of sharpest sight: to look at something is to turn the eye until its image falls here.',
        [['Across', '1–1.5 mm']]), // Hussey et al. 2022
      part('optic-disc', 'Optic disc', 'optic disc', 0xe9cf9e,
        'Where the nerve fibres of the retina gather and leave the eye, and its vessels come and go. It has no light cells, so it is the blind spot; the brain fills in the gap.',
        [['Across', '1.8 mm']]), // Webvision
      part('retinal-arteries', 'Retinal arteries', 'retinal arteries', 0xc0442f,
        'Branches of the central retinal artery, which comes in with the optic nerve. They curve round the macula and leave the fovea free. A doctor can see them through the pupil, the only place where small vessels are in plain view.', null, { vessel: true }),
      part('retinal-veins', 'Retinal veins', 'retinal veins', 0x74485a,
        'They run beside the arteries, a little wider and darker, and leave the eye at the optic disc as the central retinal vein.', null, { vessel: true }),
      part('vitreous', 'Vitreous body', 'vitreous', 0xb9cdd2,
        'A clear jelly, nearly all water, that fills the eye behind the lens. With age it turns partly liquid and its fibres clump; the clumps cast shadows on the retina: floaters.', null, { clear: [0.05, 0.16], through: true, dull: true }),
      part('optic-nerve', 'Optic nerve', 'optic nerve', 0xdcc09a,
        'The cable that carries what the retina sees to the brain. It leaves the eye a little to the side of the nose, and half its fibres cross to the other side in the optic chiasm.',
        [['Fibres', '1.2 million']], { outer: true }),
    ],
  },

  lungs: {
    the: 'the lungs',
    title: 'Inside the lungs',
    blurb: 'The lobes are glass now, and the bronchial tree shows inside them, the scanned bronchi and a few forks more. Tap a small branch and follow it, or pinch in at one, to see a bronchiole close up. Zoom out, or tap Body, to go back.',
    look: [0.12, 0.05, 0.99],
    fine: true,
    // What the small branches lead to, close up (closeup.js): the model's file, the button's words on a branch, the bar's way
    // back from there, and what is told on arriving.
    closeup: 'bronchiole',
    deeper: 'Follow it to a bronchiole',
    back: 'Lungs',
    // And what the bronchiole leads to, at its end: the button's words on the bronchiole, and what is told on arriving.
    further: 'alveoli',
    breathes: true, // (breath.js, breathing.js)
    runs: { label: 'Show the air and the blood', kinds: AIR, key: [['fresh', 'Air in'], ['used', 'Air out'], ['poor', 'Low in oxygen'], ['rich', 'Rich in oxygen']], note: 'drawn, not measured' },
    onward: 'Follow it to the alveoli',
    arrived2: {
      name: 'Alveoli',
      blurb: 'Where the airway ends. The last twigs open into bunches of alveoli, the air sacs where the blood takes up oxygen and gives off carbon dioxide. One bunch is left whole, one is cut open, one wears its net of capillaries, as in the lung they all do. A model after the textbooks\u2019 diagrams, at its true size; walls and capillaries are drawn thicker than they are. Press play to see them breathe, or tap a part.',
      stats: figures([['An alveolus', '0.2 mm'], ['In both lungs', '480 million']]),
    },
    arrived: {
      name: 'Bronchiole',
      blurb: 'One of the small airways, cut across at its ends. No cartilage holds it open any more; ribbons of smooth muscle wind round it, and its lining lies in folds. A model after the textbooks\u2019 diagrams, not a scan, at its true size. Press play to see it breathe, or tap a part.',
      stats: figures([['Width', '0.9 mm'], ['Shown', '7 mm of it']]),
    },
    // The model's parts, by the names its meshes have (build/build-bronchiole.mjs). Standard anatomy: bronchioles have no
    // cartilage and no glands, a ciliated lining with club cells, and smooth muscle in spirals.
    small: [
      part('bronchiole-wall', 'Bronchiole', 'bronchiole wall', 0xe6ad9c,
        'An airway under a millimetre wide. Unlike a bronchus it has no cartilage and no glands: elastic fibres, and the pull of the lung all round it, hold it open. Here it forks in two, each daughter a little narrower. In the lung the alveoli come several forks further on; the model shows that way short.',
        [['Width', '0.9 mm'], ['Wall', '0.1 mm']], { aka: ['bronchioles'] }),
      part('smooth-muscle', 'Smooth muscle', 'smooth muscle', 0xb9523f,
        'Ribbons of muscle winding round the tube both ways, so that their tightening narrows it. They are not under the will: nerves and what is breathed in set them. In asthma they tighten too much, and the air that got in is hard to breathe out.', null, { aka: ['airway muscle', 'bronchial muscle'] }),
      part('lining', 'Lining', 'lining', 0xcf7e93,
        'The inner skin, lying in folds along the tube while the muscle round it is not stretched. Its cells bear cilia, fine hairs that beat mucus and dust up toward the throat; among them stand club cells, which guard and repair it.', null, { aka: ['bronchiole lining', 'airway lining', 'epithelium'] }),
      // The parts of what the bronchiole leads to (build/build-alveoli.mjs). Sizes and counts: an alveolus 0.2 mm across,
      // 480 million of them (Ochs and others, 2004); some 30,000 terminal bronchioles, each feeding one acinus, in which
      // the way forks about nine times more (Haefeli-Bleuer and Weibel, 1988); air and blood 0.6 thousandths of a
      // millimetre apart, the walls 130 square metres together (Gehr, Bachofen and Weibel, 1978; older books say 70);
      // a red cell in a capillary for 0.75 s at rest, its oxygen taken up in the first third (West, Respiratory Physiology).
      part('terminal-bronchiole', 'Terminal bronchiole', 'terminal bronchiole', 0xe6ad9c,
        'The last airway that only carries air, half a millimetre wide. A pair of lungs has some 30,000 of them, and each feeds one acinus: the small unit of the lung where air meets blood, with some 16,000 alveoli.',
        [['Width', '0.5 mm'], ['In both lungs', '30,000']], { last: true, aka: ['terminal bronchioles'] }),
      part('respiratory-bronchiole', 'Respiratory bronchiole', 'respiratory bronchiole', 0xe0a596,
        'A bronchiole with the first alveoli on its wall: from here on the airway itself takes part in the exchange. In the lung the way forks about nine times between the terminal bronchiole and the last sacs; the model shows it short.',
        [['Width', '0.4 mm']], { last: true, aka: ['respiratory bronchioles'] }),
      part('alveolus', 'Alveolus', 'alveolus', 0xecb9ab,
        'An air sac: a cup a fifth of a millimetre across, open to the airway. Its wall is so thin that oxygen passes through it into the blood, and carbon dioxide out, in a fraction of a second. Spread out, the walls of all the alveoli would cover some 70 to 130 square metres.',
        [['Across', '0.2 mm'], ['In both lungs', '480 million'], ['Air to blood', '0.0006 mm']], { last: true, aka: ['alveoli', 'pulmonary alveolus', 'air sac', 'air sacs'] }),
      part('alveolar-sac', 'Alveolar duct and sac', 'alveolar sac', 0xd68b9b,
        'The space the alveoli open into. An alveolar duct is a passage whose wall is nothing but the mouths of alveoli; it ends in sacs, blind chambers made the same way. This bunch is cut open: the cups all round are its alveoli.', null, { last: true, aka: ['alveolar duct', 'alveolar sac', 'alveolar ducts', 'alveolar sacs'] }),
      part('alveolar-wall', 'Alveolar wall', 'alveolar wall', 0xf4dccf,
        'The wall, cut through. Two neighbouring alveoli share one, and the capillaries run inside it, with air on both sides. Its flat cells let the gases through; others make surfactant, which keeps the wet walls from sticking together. Drawn much thicker here than it is.',
        [['In the lung', 'under 0.01 mm']], { last: true, aka: ['alveolar septum', 'interalveolar septum'] }),
      part('arteriole', 'Pulmonary arteriole', 'arteriole', 0x3d5cc2,
        'A last twig of the pulmonary artery, whose branches run along the airways. It brings blood from the right side of the heart, low in oxygen (drawn blue, as in the books; blood is never blue), and hands it to the capillaries.', null, { last: true, aka: ['arteriole', 'arterioles'] }),
      part('capillaries', 'Capillaries', 'capillaries', 0x8d4f9e,
        'The net round an alveolus. A capillary is just wide enough for one red cell, which is in it for some three quarters of a second at rest and has taken up its oxygen in the first third of that. In the lung the net is so dense that the blood runs almost as a sheet; it is drawn open here, and thicker, to be seen.',
        [['Width', '0.007 mm'], ['A red cell passes in', '0.75 s']], { last: true, aka: ['capillary', 'pulmonary capillaries', 'capillary net'] }),
      part('venule', 'Pulmonary venule', 'venule', 0xc7352b,
        'It gathers the blood from the capillaries, now rich in oxygen, and leads it toward the left side of the heart. Unlike the arteries, the veins run apart from the airways, between the small units of the lung.', null, { last: true, aka: ['venule', 'venules'] }),
    ],
    parts: [
      part('trachea', 'Trachea', 'trachea', 0xd8d0c2,
        'The windpipe, held open by rings of cartilage. It ends behind the breastbone in a fork, one branch for each lung.', [['Length', '11 cm']]),
      part('right-main', 'Right main bronchus', 'right main bronchus', 0xcfc0a4,
        'The branch to the right lung: wider and shorter than the left one, and often more upright, so in adults something breathed in by mistake more often goes down here.',
        [['Length', '1.4–2.5 cm']]), // measured: Mi et al. 2015; Adhikari et al. 2025
      part('left-main', 'Left main bronchus', 'left main bronchus', 0xc6b798,
        'The branch to the left lung. It has further to go, under the arch of the aorta and past the heart.',
        [['Length', '4.5–5 cm']]), // measured: Mi et al. 2015; Adhikari et al. 2025
      part('lobar', 'Lobar bronchi', 'lobar bronchi', 0xb9a27c,
        'One for each lobe: three on the right, two on the left. Each then divides into the bronchi of its segments.', [['Right', '3'], ['Left', '2']]),
      part('seg-ru', 'Segments of the right upper lobe', 'segments of the right upper lobe', 0xd0917a,
        'Three bronchi: to the tip of the lung, to its back and to its front. A segment has its own bronchus and its own artery, so a surgeon can take one out and leave the rest.', [['Segments', '3']]),
      part('seg-rm', 'Segments of the right middle lobe', 'segments of the right middle lobe', 0xa9b07c,
        'Two bronchi, one to the outer and one to the inner part of the smallest lobe, at the front beside the heart.', [['Segments', '2']]),
      part('seg-rl', 'Segments of the right lower lobe', 'segments of the right lower lobe', 0xb98a5c,
        'Five bronchi: one to the top of the lobe, which points straight back, and four to its base on the diaphragm. Lying on the back, what is breathed in runs into the first.', [['Segments', '5']]),
      part('seg-lu', 'Segments of the left upper lobe', 'segments of the left upper lobe', 0xcf8f8a,
        'Two bronchi up to the tip, back and front, and two down to the lingula, the tongue of lung that lies over the heart where the right lung has its middle lobe.', [['Segments', '4']]),
      part('seg-ll', 'Segments of the left lower lobe', 'segments of the left lower lobe', 0xa98a72,
        'The bronchi to the top of the lobe and to its base. From here on the tubes divide again and again, to end in the air sacs, where oxygen passes into the blood. A tap on one of the finer branches leads on to a bronchiole.', [['Air sacs', '480 million']]),
      part('ru', 'Right upper lobe', 'right upper lobe', 0xdcaaa5, 'The top lobe of the right lung, reaching up above the collarbone. A level cleft parts it from the middle lobe.', null, { glass: [0.05, 0.5] }),
      part('rm', 'Right middle lobe', 'right middle lobe', 0xd29a96, 'The wedge at the front of the right lung. The left lung has none.', null, { glass: [0.05, 0.5] }),
      part('rl', 'Right lower lobe', 'right lower lobe', 0xc98f8c, 'The bottom lobe of the right lung, resting on the diaphragm and making up most of its back.', null, { glass: [0.05, 0.5] }),
      part('lu', 'Left upper lobe', 'left upper lobe', 0xd8a5a0, 'The top lobe of the left lung, with a notch where the heart lies and the lingula below it.', null, { glass: [0.05, 0.5] }),
      part('ll', 'Left lower lobe', 'left lower lobe', 0xc58b88, 'The bottom lobe of the left lung, on the diaphragm. One slanting cleft parts it from the upper lobe.', null, { glass: [0.05, 0.5] }),
      part('p-arteries', 'Pulmonary arteries', 'pulmonary arteries', 0xa98a90,
        'From the right ventricle to the lungs, carrying blood that is low in oxygen. Inside, they branch along with the bronchi; only the first branches are in this model.'),
      part('p-veins', 'Pulmonary veins', 'pulmonary veins', 0xbf6f66,
        'They bring the blood back to the left atrium, fresh with oxygen. Only their last stretch is in this model.', [['Veins', '4']]),
    ],
  },

  kidneys: {
    the: 'the left kidney',
    side: 'left',
    title: 'Inside the left kidney',
    credit: 'Kidney: Human Reference Atlas (HuBMAP), CC BY 4.0, fitted',
    blurb: 'Cut along its length, its front glass. Blood is filtered in the cortex, and the urine gathers through the pyramids into the pelvis. Tap a part to read about it; zoom out, or tap Body, to go back.',
    look: [0.24, 0.2, 0.95],
    room: 1.3,
    pale: 0.12,
    parts: [
      part('cortex', 'Cortex', 'cortex', 0xb06a58,
        'The outer layer. Here the blood is filtered, in tiny knots of vessels called glomeruli, each the start of a nephron, the long tube that turns what is filtered into urine.',
        [['Nephrons', 'About 1 million']]), // in each kidney, on average; from under 200,000 to over 2 million, fewer with age: Kanzaki et al. 2025; Denic et al. 2025
      part('columns', 'Renal columns', 'columns', 0xc48a70,
        'Cortex reaching down between the pyramids, with the arteries and veins running through it.'),
      part('pyramids', 'Renal pyramids', 'pyramids', 0x7c3438,
        'Together the medulla, the inner layer: cones of fine straight tubes, striped to the eye. The tubes draw water back out of the urine. Each pyramid’s tip, the papilla, drips into a minor calyx.',
        [['In this one', '9']]),
      part('minor-calyces', 'Minor calyces', 'minor calyces', 0xe2cf9c,
        'Small cups, one over the tip of each pyramid or of a few, that catch the urine as it drips.', [['In this one', '9']]),
      part('major-calyces', 'Major calyces', 'major calyces', 0xd9c48c,
        'Two or three wider branches in which the minor calyces join, on the way to the renal pelvis.',
        [['Usually', '2–3']]), // StatPearls
      part('pelvis', 'Renal pelvis', 'renal pelvis', 0xe9dcb4,
        'The funnel in which the urine gathers before the ureter. Kidney stones often form here and in the calyces.'),
      part('ureter', 'Ureter', 'ureter', 0xd8c7a6,
        'The tube down to the bladder. Its muscle pushes the urine along in waves, a few each minute.', [['Length', '25–30 cm']], { outer: true }), // about 3 waves a minute (Liu et al. 2026); 25-30 cm (Casarin et al. 2024)
      part('renal-artery', 'Renal artery', 'renal artery', 0xd2683f,
        'Straight from the aorta, bringing blood to be filtered. The kidneys get far more of it than they need for themselves.', null, { outer: true }),
      part('renal-vein', 'Renal vein', 'renal vein', 0x8a7280,
        'Takes the cleaned blood to the inferior vena cava. The left one is the longer: it has to cross in front of the aorta.', null, { outer: true }),
    ],
  },

  liver: {
    the: 'the liver',
    title: 'Inside the liver',
    blurb: 'Glass now, with the vessels and ducts at its gate. Close it to see its eight segments. Tap a part to read about it; zoom out, or tap Body, to go back.',
    look: [0.05, -0.12, 0.99],
    parts: [
      ...[['I', 'The caudate lobe, at the back against the inferior vena cava. It takes its blood from both sides and drains straight into that vein.', 0xa8705a],
        ['II', 'The upper outer part of the left side, under the heart and the diaphragm.', 0x9c5d45],
        ['III', 'The lower outer part of the left side, whose edge lies over the stomach.', 0xb0785a],
        ['IV', 'The part of the left side next to the middle, in front of the gate. The gallbladder lies along its border with segment V.', 0x8f553e],
        ['V', 'The lower front part of the right side, beside the gallbladder.', 0xa8684a],
        ['VI', 'The lower back part of the right side, resting on the kidney and the bend of the colon.', 0x93583f],
        ['VII', 'The upper back part of the right side, deep under the ribs.', 0xab7258],
        ['VIII', 'The upper front part of the right side, the dome under the diaphragm.', 0x9a6048]].map(([n, text, tint]) => part('s' + n, 'Segment ' + n, 'segment ' + n, tint,
        text + ' Each of the eight segments has its own branch of artery, portal vein and bile duct, so that one can be removed and the others live on.', null, { glass: [0.07, 0.55] })),
      part('portal-vein', 'Portal vein', 'hepatic portal vein', 0x8a7280,
        'Brings the blood of the stomach, gut and spleen to the liver first, with all that has been absorbed from food, before it goes on to the heart.',
        [['Of the blood', '75–80%']]), // StatPearls
      part('hepatic-artery', 'Hepatic artery', 'hepatic artery', 0xd2683f,
        'Brings fresh blood, rich in oxygen, from the aorta: a smaller share than the portal vein’s.',
        [['Of the blood', '20–25%']]), // StatPearls
      part('bile-duct', 'Bile duct', 'bile duct', 0x9aa878,
        'Carries the bile that the liver makes down to the duodenum. The gallbladder joins it on the way.'),
      part('gallbladder', 'Gallbladder', 'gallbladder', 0x8fa36a,
        'Stores bile under the liver and thickens it until a meal, especially a fatty one, calls for it.', [['Holds', '30–50 mL']]),
      part('hepatic-veins', 'Hepatic veins', 'hepatic veins', 0x7f6877,
        'Drain the liver at its top into the inferior vena cava. Only their last stretch is in this model; inside, they run between the segments.'),
      part('ivc', 'Inferior vena cava', 'inferior vena cava', 0x8f747e,
        'The great vein from the lower body, lying in a groove on the back of the liver on its way to the heart.', null, { outer: true }),
    ],
  },

  pancreas: {
    the: 'the pancreas',
    title: 'Inside the pancreas',
    blurb: 'Glass now, with the duodenum around its head, to show the ducts. Tap a part to read about it; zoom out, or tap Body, to go back.',
    look: [0.1, 0.1, 0.99],
    parts: [
      part('pancreas', 'Pancreas', 'pancreas', 0xd9bd94,
        'Two glands in one. Most of it makes digestive juice, which leaves by the ducts. Scattered through it are the islets, tiny groups of cells that put insulin and glucagon straight into the blood.', [['Length', '12–15 cm']], { glass: [0.08, 0.6] }),
      part('main-duct', 'Pancreatic duct', 'pancreatic duct', 0xe8d9a0,
        'Runs the length of the gland, taking in side branches like the ribs of a leaf, and usually meets the bile duct where the two enter the duodenum. It widens toward the head.',
        [['Width', '2–3 mm']]), // Mihoc et al. 2024
      part('accessory-duct', 'Accessory pancreatic duct', 'accessory pancreatic duct', 0xc9a76a,
        'A smaller second duct from the upper part of the head, left over from the two buds the gland grows from. In some people it opens into the duodenum by itself.'),
      part('bile-duct', 'Bile duct', 'bile duct', 0x9aa878,
        'Comes down from the liver behind the head of the pancreas and opens with its duct. A gallstone stuck there can dam up both and inflame the pancreas.'),
      part('duodenum', 'Duodenum', 'duodenum', 0xd8a58c,
        'The first bend of the small intestine, around the head of the pancreas. The bile and the pancreatic juice come in halfway down its descending part.', [['Length', '25 cm']], { glass: [0.04, 0.45] }),
    ],
  },

  brain: {
    the: 'the brain',
    title: 'Inside the brain',
    blurb: 'Opened down the middle: the right half is glass, and you look at the inner side of the left. Its parts are those of the Nervous system. Tap one to read about it; zoom out, or tap Body, to go back.',
    look: [-0.95, 0.12, 0.3],
    parts: brainParts(),
  },
};

// The brain's parts are the Nervous system's items (nerves.js), by id, with a tint for each lobe or
// family so that they can be told apart. (Not those buried in the half that stays: build-inside.mjs.)
function brainParts() {
  const TINTS = {
    0xd9a08c: ['sfg', 'mfg', 'ifg', 'precentral', 'orbital'], 0xd8bd92: ['postcentral', 'spl', 'supramarginal', 'angular'],
    0xb9a684: ['stg', 'mtg', 'itg', 'fusiform'], 0xc48f9a: ['occipital'], 0xcf8a70: ['cingulate', 'parahippocampal'],
    0xe9dcc4: ['corpus-callosum', 'anterior-commissure', 'optic-tract', 'optic-chiasm'], 0xdcc7a8: ['fornix', 'septum-pellucidum'],
    0xb5705c: ['thalamus'], 0xc9835c: ['hypothalamus', 'mammillary'], 0xd9a37f: ['pituitary', 'pineal'],
    0xb8866a: ['hippocampus', 'amygdala'], 0x9aa3a6: ['lateral-ventricles', 'third-ventricle', 'fourth-ventricle'], 0xb06a66: ['choroid-plexus'],
    0xd2ad86: ['midbrain', 'peduncles'], 0xbf9a78: ['superior-colliculi', 'inferior-colliculi', 'mgb'], 0xcfa07c: ['pons'], 0xdab48e: ['medulla'], 0xc09078: ['cerebellum'],
  };
  const tint = (id) => Number((Object.entries(TINTS).find(([, ids]) => ids.includes(id)) || [])[0]);
  return [
    ...itemsFor(true).filter((it) => tint(it.id)).map((it) => ({ id: 'in:' + it.id, name: it.name, base: it.id, tint: tint(it.id), blurb: it.blurb, stats: it.stats })),
    part('white-matter', 'White matter', 'white-matter', 0xece2d0,
      'The wiring under the cortex: nerve fibres that link its parts with each other and with the rest of the nervous system, white from the fat that insulates them.'),
    part('small-parts', 'Small tracts of the thalamus', 'small-parts', 0xc7a98a,
      'Thin bands and sheets around the thalamus and the third ventricle, among them the habenula, the stria terminalis and the posterior commissure.'),
  ];
}
