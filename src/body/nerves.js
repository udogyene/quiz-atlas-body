// The nervous system as quiz items: for each part a name, the other names that count as right, and
// one short blurb about what it does. A left and a right part share an item, and a nerve's own
// branches go with it (the median nerve with its digital branches in the hand).
//
// Two sets: every part on its own (EVERY, 104 items: each gyrus of the brain, each cranial
// nerve and branch of the trigeminal, the small nerves of shoulder and hip), and the main parts
// (MAIN, 46 items), where the gyri are asked as the four lobes, the caudate, putamen and globus
// pallidus as the basal ganglia, the cavities as the ventricles, and some nerves together with
// their branches (the brachial plexus with the nerves of the shoulder).
//
// A mesh belongs to an item when its name without left/right (`base` in nerves.json) is one of the
// item's bases. The brain's meshes are BodyParts3D's and keep its names; the nerves are
// Z-Anatomy's, in lower case (build/build-nerves.mjs).
//
// The cerebral aqueduct (inside the midbrain) and a few small bands and sheets are shown but not
// asked: no tap reaches them, or they are too small and obscure (SHOWN, below).
//
// Blurbs: written for this quiz from standard anatomy (as in Gray's Anatomy and OpenStax Anatomy
// and Physiology), one or two sentences each.
import { norm as boneNorm, LEFT_OUT, figures } from './bones.js';

// Typed answers and the stored names are compared in this form (see bones.js). Words that only say
// what kind of part it is are dropped, so "median" is the median nerve and "pituitary" the
// pituitary gland.
export const norm = (s) => boneNorm(s.replace(/\b(nerves?|lobes?|gyrus|gyri|glands?|bod(y|ies)|nucleus|nuclei)\b/gi, ' '));

const EVERY = [];
// id, name, bases, other names, blurb; more: { plural }
const p = (id, name, bases, also, blurb, more) => EVERY.push({ id, name, bases, also, blurb, ...more });
const many = { plural: true };

// ---------------------------------------------------------------- cerebral cortex
p('sfg', 'Superior frontal gyrus', ['superior frontal gyrus'], [],
  'The uppermost of the long folds of the frontal lobe, beside the midline. Its back part helps plan movements; the rest takes part in working memory and attention.');
p('mfg', 'Middle frontal gyrus', ['middle frontal gyrus'], [],
  'The middle fold of the frontal lobe. Much of the prefrontal cortex that plans, keeps attention and holds things in mind is here.');
// BodyParts3D calls this mesh "accessory short gyrus" (a fold of the insula), but it lies on the
// outside of the frontal lobe below the middle frontal gyrus and in front of the precentral
// gyrus: the inferior frontal gyrus.
p('ifg', 'Inferior frontal gyrus', ['accessory short gyrus'], ['broca area', "broca's area"],
  'The lowest fold of the frontal lobe, above the lateral sulcus. On the left side it holds Broca\'s area, which puts speech together. Paul Broca found it damaged in 1861 in a patient who could say little but the word “tan”.');
p('precentral', 'Precentral gyrus', ['precentral gyrus'], ['primary motor cortex', 'motor cortex', 'motor strip'],
  'The fold just in front of the central sulcus: the primary motor cortex. Each stretch of it moves one part of the opposite side of the body, the leg at the top, the face at the bottom. The hand and mouth, which move most finely, get far more of it than the trunk.');
p('orbital', 'Orbital gyri', ['orbital gyri straight gyrus'], ['orbitofrontal cortex', 'straight gyrus', 'gyrus rectus', 'orbital gyrus'],
  'The underside of the frontal lobe, resting on the roofs of the eye sockets, with the straight gyrus beside the midline. It weighs up rewards and helps keep behaviour in check: Phineas Gage lived after an iron rod tore through it in 1848, but was much changed.', many);
p('postcentral', 'Postcentral gyrus', ['postcentral gyrus'], ['primary somatosensory cortex', 'somatosensory cortex', 'sensory cortex', 'sensory strip'],
  'The fold just behind the central sulcus: the primary somatosensory cortex. It receives touch, pain, temperature and position from the opposite side of the body, mapped part by part. The lips and fingertips get far more of it than the back.');
p('spl', 'Superior parietal lobule', ['superior parietal lobule precuneus'], ['precuneus', 'superior parietal lobe'],
  'The upper part of the parietal lobe, with the precuneus on its inner face. It works out where the body and the things around it are, to guide reaching and looking.');
p('supramarginal', 'Supramarginal gyrus', ['supramarginal gyrus'], [],
  'Curves around the end of the lateral sulcus in the parietal lobe. It takes part in language, mostly on the left side, and in sensing where the body is and what it touches.');
p('angular', 'Angular gyrus', ['angular gyrus'], [],
  'A curved fold at the back of the parietal lobe, where it meets the temporal and occipital lobes. It links words with their meaning, for reading, writing and arithmetic.');
p('stg', 'Superior temporal gyrus', ['anterior part of superior temporal gyrus', 'posterior part of superior temporal gyrus'], ['wernicke area', "wernicke's area", 'auditory cortex'],
  'The top fold of the temporal lobe, under the lateral sulcus. It holds the hearing cortex and, at its back on the left side, Wernicke\'s area, for understanding speech. Damage to Wernicke\'s area leaves speech fluent but empty of sense.');
p('mtg', 'Middle temporal gyrus', ['middle temporal gyrus'], [],
  'The middle fold on the side of the temporal lobe. It takes part in understanding the meaning of words and in recognising things that are seen.');
p('itg', 'Inferior temporal gyrus', ['inferior temporal gyrus'], [],
  'The lowest fold on the side of the temporal lobe. It recognises objects and shapes from what the eyes see.');
p('fusiform', 'Fusiform gyrus', ['fusiform gyrus'], ['occipitotemporal gyrus', 'lateral occipitotemporal gyrus'],
  'A long fold on the underside of the temporal and occipital lobes. It recognises faces, written words and other fine detail that is seen. Damage here can leave a person unable to recognise faces, even of their own family (face blindness).');
p('occipital', 'Occipital lobe', ['occipital lobe'], ['visual cortex', 'occipital'],
  'The back of each hemisphere, behind the parietal and temporal lobes. It is the visual cortex: it receives what the eyes see and works out shape, colour and movement. Damage to one side blinds both eyes to the opposite half of the world.');
p('insula', 'Insula', ['insula'], ['insular cortex', 'island of reil', 'insular lobe'],
  'A fold of cortex hidden deep in the lateral sulcus, covered by the frontal, parietal and temporal lobes. It senses the state of the body, such as heartbeat, hunger and pain, and takes part in taste and emotion. Its name is Latin for island.');
p('cingulate', 'Cingulate gyrus', ['cingulate gyrus'], ['cingulate cortex', 'cingulum'],
  'Arches over the corpus callosum on the inner face of each hemisphere. Part of the limbic system, it ties emotion to attention, pain and choosing what to do. Its name comes from Latin cingulum, a belt.');
p('parahippocampal', 'Parahippocampal gyrus', ['parahippocampal gyrus'], [],
  'On the underside of the temporal lobe, beside the hippocampus. It passes memories of places and scenes to the hippocampus.');

// ---------------------------------------------------------------- deep in the cerebrum
p('corpus-callosum', 'Corpus callosum', ['corpus callosum'], ['callosum'],
  'The thick bridge of nerve fibres between the left and right hemispheres, so the two halves of the brain work together. Surgeons have cut it to treat severe epilepsy, and studies of these split-brain patients won Roger Sperry a Nobel Prize in 1981.');
p('fornix', 'Fornix', ['fornix of forebrain', 'commissure of fornix of forebrain'], [],
  'An arch of nerve fibres under the corpus callosum; its name is Latin for arch. It carries signals from the hippocampus to the mammillary bodies, part of the circuit that lays down memories.');
p('septum-pellucidum', 'Septum pellucidum', ['septum pellucidum'], ['septum'],
  'A thin upright sheet in the midline between the two lateral ventricles, from the corpus callosum down to the fornix. Its name means see-through wall, for it is so thin.');
p('anterior-commissure', 'Anterior commissure', ['anterior commissure'], [],
  'A small bundle of fibres crossing the midline in front of the third ventricle. It joins parts of the two temporal lobes and the paths of smell.');
p('internal-capsule', 'Internal capsule', ['anterior limb of internal capsule'], ['anterior limb of internal capsule'],
  'The broad band of fibres between the basal ganglia and the thalamus that carries nearly all the traffic between the cortex and the parts below; this is its front part, between the caudate nucleus and the putamen.');
p('caudate', 'Caudate nucleus', ['caudate nucleus'], ['caudate'],
  'A C-shaped mass of grey matter curving along the wall of the lateral ventricle. One of the basal ganglia, it helps start and steer movement and takes part in learning habits. It wastes away in Huntington’s disease.');
p('putamen', 'Putamen', ['putamen'], [],
  'The outer part of the basal ganglia, under the insula. It helps control movement and learn skills of movement. Its name is Latin for shell.');
p('pallidus', 'Globus pallidus', ['globus pallidus'], ['pallidum'],
  'A pale wedge of grey matter inside the putamen, the main way out of the basal ganglia; its name means pale globe. It keeps unwanted movements in check.');
p('thalamus', 'Thalamus', ['thalamus'], [],
  'Two egg-shaped masses of grey matter in the middle of the brain. Every sense but smell passes through the thalamus on its way to the cortex, and it helps run sleep and alertness. Its name is Greek for inner room.');
p('hypothalamus', 'Hypothalamus', ['hypothalamus, nsn', 'tuber cinereum'], [],
  'Below the thalamus, above the pituitary gland. It keeps the body steady: temperature, hunger, thirst and sleep, and through the pituitary, the hormones. A fever is the hypothalamus turning up the body’s thermostat during an infection.');
p('mammillary', 'Mammillary bodies', ['mammillary body'], ['mamillary bodies', 'mammillary', 'mamillary'],
  'Two small round bumps on the underside of the brain, behind the stalk of the pituitary gland. They relay memory signals from the hippocampus, through the fornix, to the thalamus. Lack of vitamin B1, often in heavy drinkers, damages them (Korsakoff’s syndrome).', many);
p('pituitary', 'Pituitary gland', ['pituitary gland'], ['hypophysis', 'pituitary'],
  'A pea-sized gland hanging under the hypothalamus in a hollow of the sphenoid bone. Its hormones control growth, the thyroid and adrenal glands, and reproduction. Its name is Latin for phlegm: it was once thought to drain mucus from the brain to the nose.');
p('pineal', 'Pineal gland', ['pineal body'], ['pineal body', 'epiphysis'],
  'A small gland shaped like a pine cone at the back of the third ventricle. It makes melatonin at night, part of the body’s daily rhythm. Descartes thought it was the seat of the soul.');
p('hippocampus', 'Hippocampus', ['hippocampus'], [],
  'A curved ridge of grey matter in the floor of the lateral ventricle, inside the temporal lobe; its name means seahorse. It lays down new memories and maps of places. After surgery on both sides in 1953, the patient H.M. could form no new memories of events.');
p('amygdala', 'Amygdala', ['amygdala'], ['amygdaloid body', 'amygdalae'],
  'A cluster of grey matter in front of the hippocampus, deep in the temporal lobe; its name is Greek for almond, for its shape. It picks out danger and drives fear and other strong feelings, and helps remember them.');

// ---------------------------------------------------------------- ventricles
p('lateral-ventricles', 'Lateral ventricles', ['lateral ventricle'], ['lateral ventricle'],
  'The two largest cavities of the brain, one in each hemisphere, full of cerebrospinal fluid. The fluid made in them flows on to the third and fourth ventricles and around the brain and cord.', many);
p('third-ventricle', 'Third ventricle', ['third ventricle', 'interventricular foramen'], ['3rd ventricle', 'ventricle 3'],
  'A narrow upright slit of fluid in the midline between the two halves of the thalamus. It takes cerebrospinal fluid from the lateral ventricles and passes it down the cerebral aqueduct.');
p('fourth-ventricle', 'Fourth ventricle', ['fourth ventricle'], ['4th ventricle', 'ventricle 4'],
  'A tent-shaped cavity between the pons and medulla in front and the cerebellum behind. Openings in it let cerebrospinal fluid out to bathe the brain and spinal cord.');
p('choroid-plexus', 'Choroid plexus', ['choroid plexus of cerebral hemisphere'], [],
  'Fronds of tiny blood vessels inside the lateral ventricles. It makes the cerebrospinal fluid, enough to replace all of it several times a day.');

// ---------------------------------------------------------------- brainstem and cerebellum
p('midbrain', 'Midbrain', ['midbrain, nsn', 'interpeduncular fossa'], ['mesencephalon'],
  'The top part of the brainstem, between the forebrain and the pons. It carries the paths between brain and spinal cord, and steers the eyes and the reflexes to sight and sound. In Parkinson’s disease the dopamine-making cells of its substantia nigra die.');
p('peduncles', 'Cerebral peduncles', ['peduncle of midbrain'], ['cerebral peduncle', 'crus cerebri', 'crura cerebri', 'peduncles of midbrain'],
  'The two thick stalks on the front of the midbrain. They carry the fibres from the cortex down to the brainstem and spinal cord.', many);
p('superior-colliculi', 'Superior colliculi', ['superior colliculus', 'brachium of superior colliculus'], ['superior colliculus'],
  'Two small bumps on the back of the midbrain. They turn the eyes and head toward something seen. Colliculus is Latin for little hill.', many);
p('inferior-colliculi', 'Inferior colliculi', ['inferior colliculus', 'brachium of inferior colliculus'], ['inferior colliculus'],
  'Two small bumps on the back of the midbrain, below the superior colliculi. A relay on the path of hearing, they turn the head toward a sound. Colliculus is Latin for little hill.', many);
p('lgb', 'Lateral geniculate body', ['lateral geniculate body'], ['lateral geniculate nucleus', 'lgn'],
  'A small bump under the back of the thalamus: the relay that passes what the eyes see from the optic tract to the visual cortex. Geniculate means bent like a knee.');
p('mgb', 'Medial geniculate body', ['medial geniculate body'], ['medial geniculate nucleus', 'mgn'],
  'A small bump under the back of the thalamus: the relay on the path of hearing, on the way to the hearing cortex. Geniculate means bent like a knee.');
p('pons', 'Pons', ['pons'], [],
  'The bulging middle part of the brainstem, in front of the cerebellum; its name means bridge. It relays signals between the cortex and the cerebellum and helps run breathing and sleep. A stroke here can lock a person in: awake, but able to move only the eyes.');
p('medulla', 'Medulla oblongata', ['medulla oblongata'], ['medulla'],
  'The lowest part of the brainstem, running on into the spinal cord. It runs the heartbeat, blood pressure, breathing and reflexes such as swallowing, coughing and being sick. Most motor fibres cross here, so each half of the brain moves the opposite side.');
p('cerebellum', 'Cerebellum', ['cerebellum'], ['little brain'],
  'The “little brain” at the back, under the cerebrum. It coordinates movement, balance and posture and helps learn skills, and it holds more than half of the brain’s nerve cells.');

// ---------------------------------------------------------------- cranial nerves
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
// "Optic nerve (II)" also answers to "optic nerve", "II", "CN 2", "CN II", "cranial nerve 2" and
// "second cranial nerve".
const cn = (n, id, name, bases, also, blurb) => {
  const r = ROMAN[n - 1];
  p(id, `${name} (${r})`, bases, [name, r, `cn ${n}`, `cn ${r}`, `cranial nerve ${n}`, `cranial nerve ${r}`, `${ORD[n - 1]} cranial nerve`, ...also], blurb);
};
cn(1, 'olfactory', 'Olfactory nerve', ['olfactory nerve (i)'], ['olfactory bulb'],
  'The nerve of smell. Its fine threads rise from the roof of the nose through the ethmoid bone to the olfactory bulb under the frontal lobe. Its nerve cells, in the lining of the nose, are among the few that are replaced throughout life.');
cn(2, 'optic', 'Optic nerve', ['optic nerve'], [],
  'The nerve of sight, from the back of the eye to the optic chiasm, carrying what the retina sees. Where it leaves the eye there are no light-sensing cells, so each eye has a blind spot, which the brain fills in.');
cn(3, 'oculomotor', 'Oculomotor nerve', ['oculomotor nerve (iii)'], [],
  'Moves the eye with four of its six muscles and lifts the upper eyelid. It also narrows the pupil and focuses the lens. If it fails, the eye turns down and out, the lid droops and the pupil widens.');
cn(4, 'trochlear', 'Trochlear nerve', ['trochlear nerve (iv)'], [],
  'The thinnest cranial nerve and the only one to leave the back of the brainstem. It works the superior oblique muscle, which turns the eye down and in. Its name means pulley, after the loop its muscle’s tendon runs through.');
cn(5, 'trigeminal', 'Trigeminal nerve', ['trigeminal nerve (v)', 'sensory root of trigeminal nerve', 'motor root of trigeminal nerve'], ['trigeminal ganglion'],
  'The largest cranial nerve; its name means triplet. Through its ophthalmic, maxillary and mandibular branches it carries feeling from the face, teeth and mouth, and it works the chewing muscles.');
p('ophthalmic', 'Ophthalmic nerve', ['ophthalmic nerve'], ['v1', 'ophthalmic division', 'first division of trigeminal'],
  'The first branch of the trigeminal nerve. It carries feeling from the forehead, scalp, upper eyelid, eye and nose.');
p('maxillary', 'Maxillary nerve', ['maxillary nerve', 'meningeal branch of maxillary nerve'], ['v2', 'maxillary division', 'second division of trigeminal'],
  'The second branch of the trigeminal nerve. It carries feeling from the cheek, upper lip, upper teeth, palate and side of the nose.');
const MANDIBULAR = ['anterior division of mandibular nerve', 'posterior division of mandibular nerve', 'buccal nerve', 'lingual nerve', 'inferior alveolar nerve', 'mental nerve', 'nerve to mylohyoid muscle'];
p('mandibular', 'Mandibular nerve', MANDIBULAR, ['v3', 'mandibular division', 'third division of trigeminal', 'lingual nerve', 'inferior alveolar nerve', 'mental nerve', 'buccal nerve'],
  'The third branch of the trigeminal nerve, with the lingual, inferior alveolar and mental nerves among its branches. It carries feeling from the lower teeth, lower lip, chin and tongue, and works the chewing muscles.');
cn(6, 'abducens', 'Abducens nerve', ['abducens nerve (vi)'], ['abducent nerve'],
  'Works one eye muscle, the lateral rectus, which turns the eye outward. Its name means leading away, as it turns the eye away from the nose.');
cn(7, 'facial', 'Facial nerve', ['facial nerve (vii)', 'chorda tympani'], [],
  'Works the muscles of facial expression. Its branches also carry taste from the front of the tongue (the chorda tympani) and drive the tear and salivary glands. In Bell’s palsy it stops working and one side of the face droops, usually for weeks or months.');
cn(8, 'vestibulocochlear', 'Vestibulocochlear nerve', ['vestibulocochlear nerve (viii)'], ['acoustic nerve', 'auditory nerve', 'statoacoustic nerve', 'cochleovestibular nerve'],
  'The nerve of hearing and balance, from the inner ear to the brainstem. Its name joins the two parts it serves: the vestibule, for balance, and the cochlea, for hearing. Only its short stretch inside the skull is in this model.');
cn(9, 'glossopharyngeal', 'Glossopharyngeal nerve', ['glossopharyngeal nerve (ix)'], [],
  'Carries taste and feeling from the back of the tongue and the throat, works a muscle used in swallowing and drives the parotid salivary gland. It also senses blood pressure in the carotid artery.');
cn(10, 'vagus', 'Vagus nerve', ['vagus nerve (x)'], ['vagal nerve', 'pneumogastric nerve'],
  'The longest cranial nerve; its name means wandering. It runs down the neck to the heart, lungs and gut, slowing the heart and driving digestion, and works the voice box. In this model it stops at the top of the chest.');
cn(11, 'accessory', 'Accessory nerve', ['accessory nerve (xi)'], ['spinal accessory nerve'],
  'Works two muscles, the sternocleidomastoid and the trapezius, which turn the head and shrug the shoulders. Unusually, its roots rise from the upper spinal cord into the skull, then leave it again.');
cn(12, 'hypoglossal', 'Hypoglossal nerve', ['hypoglossal nerve (xii)'], [],
  'Works the muscles of the tongue, for speaking, chewing and swallowing. Its name is Greek for under the tongue, where it runs.');
p('optic-chiasm', 'Optic chiasm', ['optic chiasm'], ['chiasm', 'optic chiasma'],
  'Where the two optic nerves meet in an X, in front of the pituitary gland; its name comes from chi, the X-shaped Greek letter. The fibres from the inner half of each eye cross here, so each half of the brain sees the opposite half of the world.');
p('optic-tract', 'Optic tract', ['optic tract'], [],
  'The optic fibres after the chiasm, curving around the brainstem to the lateral geniculate body.');

// ---------------------------------------------------------------- spinal cord
p('spinal-cord', 'Spinal cord', ['white matter of spinal cord'], ['cord', 'medulla spinalis'],
  'The column of nerve tissue that runs down from the medulla inside the vertebrae, carrying messages between brain and body and working reflexes on its own. It ends at about the first lumbar vertebra, as the spine grows faster than the cord.');
p('cauda-equina', 'Cauda equina', ['cauda equina'], ['horse tail', "horse's tail"],
  'The bundle of nerve roots running on down the spinal canal below the end of the cord, like a horse’s tail. They become the nerves of the legs, bladder and bowel. A lumbar puncture needle goes in here, where it cannot reach the cord.');
p('anterior-roots', 'Anterior roots', ['anterior root of spinal nerve'], ['anterior root', 'ventral roots', 'ventral root', 'motor roots', 'front roots'],
  'The front roots of the spinal nerves, one on each side at each level. They carry commands from the spinal cord out to the muscles.', many);
p('posterior-roots', 'Posterior roots', ['posterior root of spinal nerve'], ['posterior root', 'dorsal roots', 'dorsal root', 'sensory roots', 'back roots'],
  'The back roots of the spinal nerves. They carry touch, pain and the other senses from the body into the spinal cord.', many);
p('spinal-ganglia', 'Spinal ganglia', ['spinal ganglion'], ['spinal ganglion', 'dorsal root ganglia', 'dorsal root ganglion', 'drg', 'sensory ganglia'],
  'Swellings on the back roots, just outside the cord, holding the cell bodies of the sensory nerve cells. The chickenpox virus can hide in them for decades and wake as shingles, a rash along the skin of one nerve.', many);
p('sympathetic-trunk', 'Sympathetic trunk', ['sympathetic trunk', 'ganglia of sympathetic trunk', 'sympathetic nerves'], ['sympathetic chain', 'sympathetic ganglia', 'sympathetic chain ganglia'],
  'A chain of nerve ganglia down each side of the spine, from the base of the skull to the tailbone. It carries the “fight or flight” commands of the sympathetic nervous system to the organs, blood vessels and sweat glands.');
p('intercostal', 'Intercostal nerves', ['intercostal nerves'], ['intercostal nerve', 'thoracic nerves', 'rib nerves'],
  'The front branches of the chest’s spinal nerves, running between the ribs. They work the muscles between the ribs and of the belly wall, and carry feeling from the skin over them. Each runs under its rib, so chest needles go in just above a rib.', many);

// ---------------------------------------------------------------- shoulder and arm
const PLEXUS = ['roots of brachial plexus', 'superior trunk of brachial plexus', 'middle trunk of brachial plexus', 'inferior trunk of brachial plexus',
  'anterior division of superior trunk of brachial plexus', 'anterior division of middle trunk of brachial plexus', 'anterior division of inferior trunk of brachial plexus',
  'posterior division of superior trunk of brachial plexus', 'posterior division of middle trunk of brachial plexus', 'posterior division of inferior trunk of brachial plexus',
  'posterior cord of brachial plexus'];
const PLEXUS_BLURB = 'The network of nerves from the lower neck (C5 to T1) behind the collarbone. Its roots join and part again as trunks, divisions and cords, sorting the fibres into the nerves of the arm.';
p('brachial-plexus', 'Brachial plexus', PLEXUS, ['brachial', 'plexus'], PLEXUS_BLURB);
p('suprascapular', 'Suprascapular nerve', ['suprascapular nerve'], [],
  'From the brachial plexus over the top of the shoulder blade, to the supraspinatus and infraspinatus, two of the rotator cuff muscles.');
p('long-thoracic', 'Long thoracic nerve', ['long thoracic nerve'], ['nerve of bell'],
  'Runs down the side of the chest to the serratus anterior, which holds the shoulder blade against the ribs. When it is hurt, the shoulder blade sticks out like a wing.');
p('dorsal-scapular', 'Dorsal scapular nerve', ['dorsal scapular nerve'], [],
  'Runs down beside the inner edge of the shoulder blade to the rhomboids and the levator scapulae.');
p('subclavian', 'Nerve to subclavius', ['subclavian nerve'], ['subclavian nerve', 'subclavius nerve'],
  'A small nerve from the brachial plexus to the subclavius, the little muscle under the collarbone.');
p('pectoral', 'Pectoral nerves', ['lateral pectoral nerve', 'medial pectoral nerve'], ['pectoral nerve', 'lateral pectoral nerve', 'medial pectoral nerve'],
  'The lateral and medial pectoral nerves, to the pectoralis major and minor, the muscles of the chest.', many);
p('subscapular', 'Subscapular nerves', ['superior subscapular nerve', 'inferior subscapular nerve'], ['subscapular nerve', 'upper subscapular nerve', 'lower subscapular nerve'],
  'The upper and lower subscapular nerves, to the subscapularis on the front of the shoulder blade and the teres major.', many);
p('thoracodorsal', 'Thoracodorsal nerve', ['thoracodorsal nerve'], [],
  'Runs down the back wall of the armpit to the latissimus dorsi.');
p('axillary', 'Axillary nerve', ['axillary nerve', 'muscular branches of axillary nerve', 'superior lateral brachial cutaneous nerve'], ['circumflex nerve'],
  'Winds around the back of the humerus, just below the shoulder, to the deltoid and teres minor, and carries feeling from the skin over the shoulder. A dislocated shoulder can stretch it.');
p('musculocutaneous', 'Musculocutaneous nerve', ['musculocutaneous nerve', 'lateral antebrachial cutaneous nerve'], [],
  'Works the muscles on the front of the upper arm, the biceps, brachialis and coracobrachialis, then carries feeling from the outer side of the forearm. Its name says it serves both muscle and skin.');
p('radial', 'Radial nerve', ['radial nerve', 'deep branch of radial nerve', 'superficial branch of radial nerve', 'posterior interosseous nerve of forearm', 'muscular branches of radial nerve',
  'dorsal digital branches of radial nerve', 'posterior antebrachial cutaneous nerve', 'inferior lateral brachial cutaneous nerve'], ['posterior interosseous nerve'],
  'Spirals around the back of the humerus and works the muscles that straighten the elbow, wrist and fingers. Its branches carry feeling from the back of the arm, forearm and hand. Sleeping with an arm hung over a chair can press on it, leaving a dropped wrist.');
p('median', 'Median nerve', ['median nerve', 'anterior interosseous nerve of forearm', 'muscular branches of median nerve', 'palmar branch of median nerve',
  'common palmar digital branches of median nerve', 'proper palmar digital branches of median nerve', 'communicating branch of median nerve with ulnar nerve'], ['anterior interosseous nerve'],
  'Runs down the middle of the arm and through the carpal tunnel at the wrist, where it can be squeezed (carpal tunnel syndrome). It works most of the forearm flexors and the muscles of the thumb, and carries feeling from the thumb side of the palm.');
p('ulnar', 'Ulnar nerve', ['ulnar nerve', 'dorsal branch of ulnar nerve', 'deep branch of ulnar nerve', 'superficial branch of ulnar nerve', 'muscular branches of ulnar nerve',
  'palmar branch of ulnar nerve', 'common palmar digital branches of ulnar nerve', 'proper palmar digital branches of ulnar nerve', 'dorsal digital branches of ulnar nerve'], ['funny bone', 'funny bone nerve'],
  'Passes behind the elbow, where a knock gives the “funny bone” tingle. It works most of the small muscles of the hand and carries feeling from the little finger side. Damage to it can curl the ring and little fingers into a claw.');
p('medial-cutaneous-arm', 'Medial cutaneous nerve of arm', ['medial brachial cutaneous nerve'], ['medial brachial cutaneous nerve', 'medial cutaneous nerve of the arm'],
  'Carries feeling from the skin on the inner side of the upper arm.');
p('medial-cutaneous-forearm', 'Medial cutaneous nerve of forearm', ['medial antebrachial cutaneous nerve', 'anterior branch of medial antebrachial cutaneous nerve', 'posterior branch of medial antebrachial cutaneous nerve'],
  ['medial antebrachial cutaneous nerve', 'medial cutaneous nerve of the forearm'],
  'Carries feeling from the skin on the inner side of the forearm.');

// ---------------------------------------------------------------- hip and leg
p('iliohypogastric', 'Iliohypogastric nerve', ['iliohypogastric nerve'], [],
  'From the first lumbar nerve around the belly wall. It works the lower muscles of the belly and carries feeling from the skin over the hip and above the pubis.');
p('ilioinguinal', 'Ilio-inguinal nerve', ['ilio-inguinal nerve'], ['ilioinguinal nerve'],
  'From the first lumbar nerve through the groin. It carries feeling from the upper inner thigh and the genitals.');
p('genitofemoral', 'Genitofemoral nerve', ['genitofemoral nerve', 'femoral branch of genitofemoral nerve', 'genital branch of genitofemoral nerve'], [],
  'Runs down on the psoas muscle and splits in two: a genital branch, to the cremaster muscle and the skin of the genitals, and a femoral branch, to the skin of the upper front of the thigh.');
p('lfcn', 'Lateral femoral cutaneous nerve', ['lateral femoral cutaneous nerve'], ['lateral cutaneous nerve of thigh', 'lateral cutaneous nerve of the thigh', 'lfcn'],
  'Passes under the inguinal ligament to the skin of the outer thigh. Pressed there, it gives a burning numbness of the thigh (meralgia paraesthetica).');
p('femoral', 'Femoral nerve', ['femoral nerve', 'anterior cutaneous branches of femoral nerve'], [],
  'The largest nerve of the lumbar plexus, entering the thigh under the inguinal ligament. It works the quadriceps and carries feeling from the front of the thigh. The knee-jerk reflex, from a tap below the kneecap, runs through it.');
p('saphenous', 'Saphenous nerve', ['saphenous nerve', 'infrapatellar branch of saphenous nerve', 'medial crural cutaneous branches of saphenous nerve'], [],
  'The longest branch of the femoral nerve, down the inner side of the knee, leg and foot. It carries only feeling, from the skin there.');
p('obturator', 'Obturator nerve', ['obturator nerve', 'anterior branch of obturator nerve', 'posterior branch of obturator nerve'], [],
  'Passes through the obturator foramen, the large hole in the hip bone, to the inner thigh. It works the adductors and carries feeling from the inner thigh. Obturator means stopper: a membrane closes most of the hole, leaving a gap for this nerve.');
p('superior-gluteal', 'Superior gluteal nerve', ['superior gluteal nerve'], [],
  'Leaves the pelvis above the piriformis to the gluteus medius and minimus and the tensor fasciae latae, which keep the pelvis level when walking. If it is damaged, standing on that leg lets the pelvis drop on the other side.');
p('nerve-piriformis', 'Nerve to piriformis', ['nerve to piriformis muscle'], [],
  'A short nerve from the sacral plexus to the piriformis, which turns the thigh outward.');
p('nerve-qf', 'Nerve to quadratus femoris', ['nerve to quadratus femoris muscle'], [],
  'From the sacral plexus to the quadratus femoris and inferior gemellus, small muscles that turn the thigh outward.');
p('pfcn', 'Posterior femoral cutaneous nerve', ['posterior femoral cutaneous nerve', 'anterior root of posterior femoral cutaneous nerve', 'posterior root of posterior femoral cutaneous nerve'],
  ['posterior cutaneous nerve of thigh', 'posterior cutaneous nerve of the thigh'],
  'Leaves the pelvis below the piriformis and runs down the back of the thigh, carrying feeling from the skin of the lower buttock and the back of the thigh.');
p('pudendal', 'Pudendal nerve', ['pudendal nerve'], [],
  'Leaves the pelvis and curves back in below it to the perineum. It works the sphincters that hold urine and stool and carries feeling from the genitals. It can be numbed with an injection for childbirth (a pudendal block).');
p('sciatic', 'Sciatic nerve', ['sciatic nerve'], [],
  'The thickest and longest nerve in the body, from the lower back through the buttock and down the back of the thigh. Above the knee it divides into the tibial and common fibular nerves. Sciatica is pain along it, often from a slipped disc pressing on its roots.');
p('tibial', 'Tibial nerve', ['tibial nerve'], [],
  'The larger branch of the sciatic nerve, down the back of the leg and behind the inner ankle into the sole. It works the calf muscles and those that curl the toes.');
p('sural', 'Sural nerve', ['sural nerve', 'medial sural cutaneous nerve', 'sural communicating branch of common fibular nerve'], [],
  'Formed from branches of the tibial and common fibular nerves, down the back of the calf and behind the outer ankle. It carries feeling from the outer side of the foot. Surgeons often take it for nerve grafts, as losing it leaves only a small numb patch.');
p('common-fibular', 'Common fibular nerve', ['common fibular nerve'], ['common peroneal nerve', 'peroneal nerve', 'fibular nerve'],
  'The smaller branch of the sciatic nerve. It winds around the neck of the fibula just under the skin, where it is easily hurt, and divides into the deep and superficial fibular nerves. Injury there leaves a foot drop: the toes drag when walking.');
p('deep-fibular', 'Deep fibular nerve', ['deep fibular nerve', 'muscular branches of deep fibular nerve', 'dorsal digital branches of deep fibular nerve'], ['deep peroneal nerve'],
  'Runs down the front of the leg to the muscles that lift the foot and toes, and to the skin between the first two toes.');
p('superficial-fibular', 'Superficial fibular nerve', ['superficial fibular nerve', 'dorsal digital branches of superficial fibular nerve', 'intermediate dorsal cutaneous nerve of foot', 'medial dorsal cutaneous nerve of foot'],
  ['superficial peroneal nerve'],
  'Works the fibularis muscles on the outside of the leg, then carries feeling from most of the top of the foot.');
p('medial-plantar', 'Medial plantar nerve', ['medial plantar nerve', 'common plantar digital branches of medial plantar nerve', 'proper plantar digital branches of medial plantar nerve'], [],
  'The larger end branch of the tibial nerve, in the sole. It works a few muscles on the big toe side and carries feeling from the inner sole and toes.');
p('lateral-plantar', 'Lateral plantar nerve', ['lateral plantar nerve', 'common plantar digital branches of lateral plantar nerve', 'proper plantar digital branches of lateral plantar nerve'], [],
  'The smaller end branch of the tibial nerve, across the sole to the little toe side. It works most of the small muscles of the sole.');

// ---------------------------------------------------------------- the main set
// A string is a part asked on its own; an object is a group of parts from EVERY.
const MAIN = [
  { id: 'frontal', name: 'Frontal lobe', of: ['sfg', 'mfg', 'ifg', 'precentral', 'orbital'], also: ['frontal', 'frontal cortex', 'prefrontal cortex'], single: true,
    blurb: 'The front of each hemisphere, back to the central sulcus. It plans and makes movements, puts speech together (Broca\'s area, on the left) and steers behaviour. In 1848 an iron rod passed through Phineas Gage\'s frontal lobe: he lived, but his personality changed.' },
  { id: 'parietal', name: 'Parietal lobe', of: ['postcentral', 'spl', 'supramarginal', 'angular'], also: ['parietal', 'parietal cortex'], single: true,
    blurb: 'The top of each hemisphere, behind the central sulcus. It receives touch and the sense of the body, and works out where things are. Damage on the right side can make a person ignore everything on their left, even the food on that side of the plate.' },
  { id: 'temporal', name: 'Temporal lobe', of: ['stg', 'mtg', 'itg', 'fusiform'], also: ['temporal', 'temporal cortex'], single: true,
    blurb: 'The side of each hemisphere, below the lateral sulcus. It handles hearing, understanding speech (Wernicke\'s area, on the left) and recognising what is seen. It lies under the temple, which gives it its name.' },
  'occipital', 'insula', 'corpus-callosum',
  { id: 'thalamus-main', name: 'Thalamus', of: ['thalamus', 'lgb', 'mgb'], also: [], single: true, blurb: EVERY.find((d) => d.id === 'thalamus').blurb },
  { id: 'hypothalamus-main', name: 'Hypothalamus', of: ['hypothalamus', 'mammillary'], also: [], single: true, blurb: EVERY.find((d) => d.id === 'hypothalamus').blurb },
  'pituitary', 'pineal', 'hippocampus', 'amygdala',
  { id: 'basal-ganglia', name: 'Basal ganglia', of: ['caudate', 'putamen', 'pallidus'], also: ['basal ganglion', 'basal nuclei', 'striatum', 'corpus striatum'],
    blurb: 'Masses of grey matter deep in each hemisphere: the caudate nucleus, putamen and globus pallidus. With the cortex they start wanted movements and hold back unwanted ones; Parkinson’s disease upsets this circuit.' },
  { id: 'ventricles', name: 'Ventricles', of: ['lateral-ventricles', 'third-ventricle', 'fourth-ventricle'], also: ['ventricle', 'ventricles of the brain', 'ventricular system', 'brain ventricles'],
    blurb: 'The linked cavities inside the brain, full of cerebrospinal fluid: the two lateral ventricles, the third and the fourth, joined by the cerebral aqueduct. The fluid cushions the brain and cord; if it cannot drain, the ventricles swell (hydrocephalus).' },
  { id: 'midbrain-main', name: 'Midbrain', of: ['midbrain', 'peduncles', 'superior-colliculi', 'inferior-colliculi'], also: ['mesencephalon'], single: true, blurb: EVERY.find((d) => d.id === 'midbrain').blurb },
  'pons', 'medulla', 'cerebellum',
  'olfactory', 'optic', 'oculomotor', 'trochlear',
  { id: 'trigeminal-main', name: 'Trigeminal nerve (V)', of: ['trigeminal', 'ophthalmic', 'maxillary', 'mandibular'], single: true, also: EVERY.find((d) => d.id === 'trigeminal').also, blurb: EVERY.find((d) => d.id === 'trigeminal').blurb },
  'abducens', 'facial', 'vestibulocochlear', 'glossopharyngeal', 'vagus', 'accessory', 'hypoglossal',
  'spinal-cord', 'cauda-equina',
  { id: 'spinal-roots', name: 'Spinal nerve roots', of: ['anterior-roots', 'posterior-roots', 'spinal-ganglia'], also: ['spinal nerves', 'spinal nerve', 'nerve roots', 'roots', 'spinal roots', 'dorsal roots', 'ventral roots', 'anterior roots', 'posterior roots', 'dorsal root ganglia', 'spinal ganglia'],
    blurb: 'Where the spinal nerves leave the cord: a front root that carries commands out to the muscles, and a back root that brings the senses in, with a swelling on it, the spinal ganglion. Shingles is the chickenpox virus waking up in one of these ganglia.' },
  'sympathetic-trunk', 'intercostal',
  { id: 'brachial-plexus-main', name: 'Brachial plexus', of: ['brachial-plexus', 'suprascapular', 'long-thoracic', 'dorsal-scapular', 'subclavian', 'pectoral', 'subscapular', 'thoracodorsal'], also: ['brachial', 'plexus'], single: true,
    blurb: PLEXUS_BLURB + ' Here with the nerves it sends to the shoulder.' },
  'axillary', 'musculocutaneous', 'radial', 'median', 'ulnar',
  'femoral', 'obturator', 'sciatic',
  { id: 'tibial-main', name: 'Tibial nerve', of: ['tibial', 'medial-plantar', 'lateral-plantar'], also: [], single: true,
    blurb: 'The larger branch of the sciatic nerve, down the back of the leg and behind the inner ankle, where it splits into the medial and lateral plantar nerves of the sole. It works the calf muscles and the muscles of the sole.' },
  { id: 'common-fibular-main', name: 'Common fibular nerve', of: ['common-fibular', 'deep-fibular', 'superficial-fibular'], also: ['common peroneal nerve', 'peroneal nerve', 'fibular nerve'], single: true,
    blurb: 'The smaller branch of the sciatic nerve. It winds around the neck of the fibula just under the skin, where injury leaves a dropped foot, and with its deep and superficial branches works the muscles that lift the foot and turn it out.' },
];

// ---------------------------------------------------------------- building the items
const byId = new Map(EVERY.map((d) => [d.id, d]));
// The figures shown beside an item's name in Learn and after an answer (`stats`, see showFigures
// in src/engine.js), by item id: [label, value]: sizes and lengths stand beside the name as
// numbers and not in the text. Standard adult values, rounded as textbooks give them.
const STATS = {
  'corpus-callosum': [['Fibres', '200 million']],
  hypothalamus: [['Weight', '4 g']],
  'hypothalamus-main': [['Weight', '4 g']],
  pituitary: [['Weight', '0.5 g']],
  'choroid-plexus': [['Makes', '0.5 L/day']],
  lgb: [['Layers', '6']],
  cerebellum: [['Weight', '150 g']],
  optic: [['Fibres', '1.2 million']],
  trigeminal: [['Branches', '3']],
  'trigeminal-main': [['Branches', '3']],
  'spinal-cord': [['Length', '42–45 cm'], ['Nerve pairs', '31']],
  'spinal-roots': [['Pairs', '31']],
  intercostal: [['Pairs', '11']],
  'brachial-plexus': [['Roots', '5']],
  'brachial-plexus-main': [['Roots', '5']],
  sciatic: [['Across', '2 cm']],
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

// The items of a set, from the brain down. fine: every part on its own.
export function itemsFor(fine) {
  if (fine) return EVERY.map((d) => item(d, d.bases, d.plural));
  return MAIN.map((x) => {
    if (typeof x === 'string') { const d = byId.get(x); return item(d, d.bases, d.plural); }
    return item(x, x.of.flatMap((id) => byId.get(id).bases), !x.single);
  });
}

// ---------------------------------------------------------------- what is shown but not asked
// The cerebral aqueduct runs inside the midbrain, where no tap can reach it, so it is not asked;
// it is only named if a tap ever reaches it.
const AQUEDUCT = ['Cerebral aqueduct', 'The narrow channel through the midbrain from the third ventricle to the fourth. When it is blocked, fluid builds up in the brain (hydrocephalus).'];
const SHOWN = {
  'cerebral aqueduct': AQUEDUCT,
  'white matter structure of cerebral hemisphere': ['White matter', 'The nerve fibres under the cortex that link its parts with each other and with the rest of the nervous system; their fatty sheaths make them pale.'],
  habenula: ['Habenula', 'A tiny knot of grey matter at the back of the thalamus, beside the pineal gland, on the paths of reward and mood.'],
  'stria medullaris of thalamus': ['Stria medullaris', 'A thin band of fibres along the top of the thalamus, running back to the habenula.'],
  'stria terminalis': ['Stria terminalis', 'A thin band of fibres from the amygdala, curving along the caudate nucleus to the hypothalamus.'],
  'lamina terminalis': ['Lamina terminalis', 'A thin sheet that closes the front of the third ventricle.'],
  'posterior commissure': ['Posterior commissure', 'A small bundle of fibres crossing the midline above the cerebral aqueduct; it carries the reflex that narrows both pupils to light.'],
  eyeball: ['Eye', 'The eyeball, where the optic nerve begins.'],
};
const everyItem = (base) => EVERY.find((d) => d.bases.includes(base));
// Name and blurb of a mesh that is not an item of the game being played. `part` is its record from
// nerves.json or skeleton.json; `fine` the set being played.
export function describe(part, fine) {
  if (part.kind === 'neural') {
    if (SHOWN[part.base]) { const [name, blurb] = SHOWN[part.base]; return { name, blurb, why: 'Not asked in this quiz' }; }
    const d = everyItem(part.base);
    return d && !fine ? { name: d.name, blurb: d.blurb, ...figures(STATS, d.id), ...LEFT_OUT('part') } : { name: d ? d.name : part.base, blurb: d ? d.blurb : '', why: 'Not in this game' };
  }
  if (part.kind === 'organ') { const [name, blurb] = SHOWN[part.base] || [part.base, '']; return { name, blurb, why: 'Not part of the nervous system' }; }
  return { name: part.base, blurb: '', why: 'Part of the skeleton' }; // bones are glass here and never tapped
}

export const COUNTS = { every: EVERY.length, main: MAIN.length };

// Tints, so that neighbours can be told apart: the brain by its regions (a colour to each lobe, a shade of it to each
// fold; the brainstem, the deep nuclei and the ventricles their own), the nerves each its own colour from the spine to the last
// branch, neighbours far apart. All muted, and kept away from the yellow of a pick, the blue of one right, the red of a wrong
// answer and the violet of one left out of the set. By item (EVERY), and by name for what is only shown.
const TINTS = {
  // frontal lobe: rose
  sfg: 0xd9a097, mfg: 0xc98a82, ifg: 0xe0aea6, precentral: 0xb8776f, orbital: 0xd0958d,
  // parietal lobe: sage
  postcentral: 0x8fae83, spl: 0xa9c29b, supramarginal: 0x9ab88d, angular: 0x7f9f76,
  // temporal lobe: teal
  stg: 0x78aaa3, mtg: 0x8fbdb5, itg: 0x6b9a95, fusiform: 0x83b0ac,
  occipital: 0xb492ab,
  // the folds round the middle, and what works with them: terracotta
  insula: 0xc98f62, cingulate: 0xd49b6d, parahippocampal: 0xb97f55, hippocampus: 0xc47a4e, amygdala: 0xa9694a, fornix: 0xdcae84, mammillary: 0xb5805f, 'septum-pellucidum': 0xe2c7a6,
  // the bridges and bundles of fibres: ivory
  'corpus-callosum': 0xe6dcc3, 'anterior-commissure': 0xd8ccae, 'internal-capsule': 0xdfd3b6,
  // the deep nuclei
  caudate: 0x6f9f8a, putamen: 0x86b296, pallidus: 0xa8c9a4, thalamus: 0xc48794, lgb: 0xb27584, mgb: 0xd6a0ab, hypothalamus: 0xa8785e, pituitary: 0xd98f7a, pineal: 0x8d6d86,
  // the ventricles: slate
  'lateral-ventricles': 0x7e8fa8, 'third-ventricle': 0x6c7d97, 'fourth-ventricle': 0x8d9db4, 'choroid-plexus': 0xb0606a,
  // brainstem and cerebellum
  midbrain: 0xc9a77a, peduncles: 0xd8b98e, 'superior-colliculi': 0xb39166, 'inferior-colliculi': 0xdcc39c, pons: 0xb98c66, medulla: 0xd3ab82, cerebellum: 0x9a9fbf,
  // cranial nerves
  olfactory: 0xc9ae7a, optic: 0xdd9a5e, 'optic-chiasm': 0xe4ab78, 'optic-tract': 0xcb8a50, oculomotor: 0x74b08c, trochlear: 0xd48aa0, trigeminal: 0xd9c9a0, ophthalmic: 0x6fb0ac, maxillary: 0x9cbf74, mandibular: 0xe0935f, abducens: 0x929cd0,
  facial: 0xd987a6, vestibulocochlear: 0xa8ad62, glossopharyngeal: 0x5fa8a0, vagus: 0x7dbb85, accessory: 0xdf9a62, hypoglossal: 0xb887b4,
  // the cord and what leaves it: the roots that move orange, the roots that feel teal
  'spinal-cord': 0xe8dcbc, 'cauda-equina': 0xd9c08c, 'anterior-roots': 0xd98a58, 'posterior-roots': 0x6fb3ac, 'spinal-ganglia': 0x4f938e, 'sympathetic-trunk': 0xcf7f9f, intercostal: 0x93ab84,
  // shoulder and arm
  'brachial-plexus': 0xe3c39a, suprascapular: 0xa3b765, 'long-thoracic': 0x62b0a2, 'dorsal-scapular': 0xb98ab8, subclavian: 0x8fa0cf, pectoral: 0xd98b9b, subscapular: 0x86b574, thoracodorsal: 0xd59a55,
  axillary: 0xd77f98, musculocutaneous: 0xb3b863, radial: 0xd67f62, median: 0x72c08a, ulnar: 0x939ddb, 'medial-cutaneous-arm': 0xc79ab6, 'medial-cutaneous-forearm': 0x5cb3b3,
  // pelvis and leg
  iliohypogastric: 0xa9b566, ilioinguinal: 0xd38aa6, genitofemoral: 0x62b0a2, lfcn: 0xc49ac0, femoral: 0x74bd84, saphenous: 0x58b0b4, obturator: 0xd8809a, 'superior-gluteal': 0xb3b863, 'nerve-piriformis': 0x929cd0, 'nerve-qf': 0xd59a55,
  pfcn: 0x9dbb78, pudendal: 0xb783b0, sciatic: 0xe6cf9f, tibial: 0xd67f62, sural: 0xaeb966, 'common-fibular': 0x939ddb, 'deep-fibular': 0x5fb5a4, 'superficial-fibular': 0xd985a4, 'medial-plantar': 0x78bf86, 'lateral-plantar': 0xb79ad0,
};
const SHOWN_TINTS = { 'white matter structure of cerebral hemisphere': 0xe3d9c1, 'cerebral aqueduct': 0x7e8fa8, habenula: 0xa66f7c, 'stria medullaris of thalamus': 0xe0d0ae, 'stria terminalis': 0xd6be98, 'lamina terminalis': 0xcbb590, 'posterior commissure': 0xd8ccae };
// The colour of a mesh, by its base.
export const tintOf = (base) => { const d = everyItem(base); return (d ? TINTS[d.id] : SHOWN_TINTS[base]) ?? null; };
