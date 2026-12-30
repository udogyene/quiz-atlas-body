// The muscles as quiz items: for each one a name, the other names that count as right, and one
// short blurb about what it does. The parts or heads of one muscle (the three parts of the
// deltoid, the two heads of the biceps) are one item; a left and a right muscle share an item.
//
// Two sets: every muscle on its own (EVERY, about 170 items), and the main muscles (MAIN, 61
// items), where some neighbours are asked as one group (the scalenes, the forearm flexors, the
// adductors, the small muscles of the hand and of the foot, ...).
//
// A mesh belongs to an item when its name without left/right (`base` in muscles.json) is one of
// the item's bases, or ends in " of <base>" (so "acromial part of deltoid" is the deltoid).
//
// Blurbs: written for this quiz from standard anatomy (as in Gray's Anatomy and OpenStax Anatomy
// and Physiology), one or two sentences each.
import { norm as boneNorm, BONES, LEFT_OUT, figures } from './bones.js';

// Typed answers and the stored names are compared in this form (see bones.js); "muscle" is dropped.
export const norm = (s) => boneNorm(s.replace(/\bmuscles?\b/gi, ' '));

const EVERY = [];
const m = (id, name, bases, also, blurb) => EVERY.push({ id, name, bases, also, blurb });

// ---------------------------------------------------------------- face, scalp and jaw
m('frontalis', 'Frontalis', ['frontalis'], ['occipitofrontalis', 'frontal belly', 'forehead muscle'],
  'The thin muscle of the forehead. It raises the eyebrows, the only muscle that does, and wrinkles the forehead.');
m('occipitalis', 'Occipitalis', ['occipitalis'], ['occipital belly'],
  'A thin muscle at the back of the head. It pulls the scalp back, working with the frontalis across a sheet of tendon over the skull.');
m('temporoparietalis', 'Temporoparietalis', ['temporoparietalis'], [],
  'A thin muscle above the ear, different from person to person. It tightens the scalp.');
m('orbicularis-oculi', 'Orbicularis oculi', ['orbicularis oculi'], ['eye ring muscle'],
  'The ring of muscle around the eye. It closes the eyelids, gently in a blink or tightly in a squeeze. The crow’s feet at the outer corner of the eye are creases across its fibres.');
m('corrugator', 'Corrugator supercilii', ['corrugator supercilii'], ['corrugator'],
  'A small muscle under the inner end of the eyebrow. It draws the eyebrows together and down, as in a frown. Its name is Latin for wrinkler of the eyebrow.');
m('procerus', 'Procerus', ['procerus'], [],
  'A small muscle over the bridge of the nose. It pulls the inner eyebrows down and makes the crease across the top of the nose.');
m('nasalis', 'Nasalis', ['nasalis'], [],
  'The muscle over the side of the nose. It narrows or flares the nostrils.');
m('depressor-septi', 'Depressor septi nasi', ['depressor septi nasi'], ['depressor septi'],
  'A tiny muscle under the nose. It pulls the tip of the nose down.');
m('llsan', 'Levator labii superioris alaeque nasi', ['levator labii superioris alaeque nasi'], [],
  'A strip of muscle beside the nose. It lifts the upper lip and flares the nostril, as in a snarl. Its name is Latin for lifter of the upper lip and of the wing of the nose.');
m('llsup', 'Levator labii superioris', ['levator labii superioris'], [],
  'A flat muscle below the eye. It lifts the upper lip and shows the upper teeth.');
m('levator-anguli', 'Levator anguli oris', ['levator anguli oris'], [],
  'A small muscle above the corner of the mouth. It lifts the corner of the mouth.');
m('zyg-major', 'Zygomaticus major', ['zygomaticus major'], ['smiling muscle'],
  'Runs from the cheekbone to the corner of the mouth and pulls it up and out: the main smiling muscle. In a heartfelt smile the orbicularis oculi joins in, creasing the skin beside the eyes.');
m('zyg-minor', 'Zygomaticus minor', ['zygomaticus minor'], [],
  'A slender muscle from the cheekbone to the upper lip. It lifts the upper lip.');
m('risorius', 'Risorius', ['risorius'], [],
  'A thin muscle that pulls the corner of the mouth straight out to the side, as in a grin. Its name comes from the Latin risus, laughter.');
m('orbicularis-oris', 'Orbicularis oris', ['orbicularis oris'], ['lip muscle', 'mouth ring muscle'],
  'The ring of muscle around the mouth. It closes and purses the lips, for speaking, whistling and kissing. Several other mouth muscles meet it in a knot beside each corner of the mouth, the modiolus.');
m('dao', 'Depressor anguli oris', ['depressor anguli oris'], ['triangularis'],
  'A triangular muscle below the corner of the mouth. It pulls the corner of the mouth down, as in a frown.');
m('dli', 'Depressor labii inferioris', ['depressor labii inferioris'], [],
  'A small muscle below the lower lip. It pulls the lower lip down and out.');
m('mentalis', 'Mentalis', ['mentalis'], ['chin muscle'],
  'A small muscle of the chin. It wrinkles the chin and pushes the lower lip out, as in a pout. Its name comes from mentum, Latin for chin.');
m('buccinator', 'Buccinator', ['buccinator'], ['cheek muscle'],
  'The muscle of the cheek. It presses the cheek against the teeth, keeping food between them while chewing, and helps blow out air: its name is Latin for trumpeter.');
m('masseter', 'Masseter', ['masseter'], ['jaw muscle'],
  'The thick muscle at the angle of the jaw, the strongest for its size in the body. It closes the jaw in chewing, and its name is Greek for chewer.');
m('temporalis', 'Temporalis', ['temporalis'], ['temporal muscle'],
  'A fan-shaped muscle on the side of the head. It closes the jaw and pulls it back. You can feel it tighten at your temple when you clench your teeth.');
m('medial-pterygoid', 'Medial pterygoid', ['medial pterygoid'], ['internal pterygoid'],
  'A muscle on the inside of the jaw. With the masseter it closes the jaw, and it helps grind food from side to side. Its name, Greek for wing-shaped, comes from the plates of bone it starts from.');
m('lateral-pterygoid', 'Lateral pterygoid', ['lateral pterygoid'], ['external pterygoid'],
  'A short muscle deep to the cheekbone. It opens the jaw by pulling it forward, and moves it from side to side.');

// ---------------------------------------------------------------- neck
m('platysma', 'Platysma', ['platysma'], [],
  'A thin sheet of muscle just under the skin of the neck. It tenses the skin of the neck and pulls the corners of the mouth down. Its name is Greek for a flat plate.');
m('scm', 'Sternocleidomastoid', ['sternocleidomastoid'], ['scm', 'sternomastoid'],
  'The strap from behind the ear to the breastbone and collarbone. It turns the head to the other side and bends the neck. Its name lists those attachments: sternum, clavicle and mastoid process.');
m('digastric', 'Digastric', ['digastric'], [],
  'A muscle under the jaw whose bellies are joined by a tendon in a sling; its name is Greek for two bellies. It opens the jaw and lifts the hyoid bone when swallowing.');
m('stylohyoid', 'Stylohyoid', ['stylohyoid'], [],
  'A slender muscle from the base of the skull to the hyoid bone. It pulls the hyoid up and back when swallowing.');
m('mylohyoid', 'Mylohyoid', ['mylohyoid'], [],
  'The muscle that forms the floor of the mouth. It raises the floor of the mouth and the tongue when swallowing.');
m('geniohyoid', 'Geniohyoid', ['geniohyoid'], [],
  'A narrow muscle from the chin to the hyoid bone, above the mylohyoid. It pulls the hyoid forward.');
m('sternohyoid', 'Sternohyoid', ['sternohyoid'], [],
  'A strap muscle from the breastbone to the hyoid bone. It pulls the hyoid down after swallowing.');
m('sternothyroid', 'Sternothyroid', ['sternothyroid'], [],
  'A strap muscle from the breastbone to the thyroid cartilage. It pulls the larynx down.');
m('thyrohyoid', 'Thyrohyoid', ['thyrohyoid'], [],
  'A short strap muscle from the thyroid cartilage to the hyoid bone. It lowers the hyoid or lifts the larynx.');
m('omohyoid', 'Omohyoid', ['omohyoid'], [],
  'A thin muscle from the shoulder blade to the hyoid bone, its bellies joined by a tendon. It pulls the hyoid down. Omo- is from the Greek for shoulder.');
m('scalenus-anterior', 'Scalenus anterior', ['scalenus anterior'], ['anterior scalene'],
  'One of the three scalene muscles on the side of the neck. It lifts the first rib in deep breathing and bends the neck. The nerves and main artery of the arm pass out between it and the scalenus medius.');
m('scalenus-medius', 'Scalenus medius', ['scalenus medius'], ['middle scalene'],
  'The largest scalene muscle. It lifts the first rib and bends the neck to the side.');
m('scalenus-posterior', 'Scalenus posterior', ['scalenus posterior'], ['posterior scalene'],
  'The smallest and deepest scalene muscle. It lifts the second rib and bends the neck to the side.');
m('longus-colli', 'Longus colli', ['longus colli'], [],
  'A deep muscle on the front of the neck vertebrae. It bends the neck forward.');
m('longus-capitis', 'Longus capitis', ['longus capitis'], [],
  'A deep muscle in front of the upper neck vertebrae. It bends the head forward.');
m('rca', 'Rectus capitis anterior', ['rectus capitis anterior'], [],
  'A small deep muscle between the atlas and the skull. It nods the head forward.');
m('rcl', 'Rectus capitis lateralis', ['rectus capitis lateralis'], [],
  'A small deep muscle between the atlas and the skull. It tilts the head to the side.');
m('rcpmaj', 'Rectus capitis posterior major', ['rectus capitis posterior major'], [],
  'A small muscle under the back of the skull, from the axis. It tips the head back and turns it.');
m('rcpmin', 'Rectus capitis posterior minor', ['rectus capitis posterior minor'], [],
  'A small muscle from the atlas to the back of the skull. It tips the head back.');
m('ocs', 'Obliquus capitis superior', ['obliquus capitis superior'], ['superior oblique of the head'],
  'A small muscle from the atlas to the skull. It tips the head back and to the side.');
m('oci', 'Obliquus capitis inferior', ['obliquus capitis inferior'], ['inferior oblique of the head'],
  'A small muscle from the axis to the atlas. It turns the head.');

// ---------------------------------------------------------------- back
m('trapezius', 'Trapezius', ['trapezius'], ['traps', 'trap'],
  'The large diamond of muscle over the upper back and neck. It lifts, squeezes back and lowers the shoulder blades, and tips the head back. It is named for its four-sided shape, a trapezium.');
m('lats', 'Latissimus dorsi', ['latissimus dorsi'], ['lats', 'lat', 'latissimus'],
  'The broadest muscle of the back, which is what its Latin name means. It pulls the arm down and back, as in climbing or swimming.');
m('rhomboid-major', 'Rhomboid major', ['rhomboid major'], [],
  'A flat muscle between the spine and the shoulder blade, below the rhomboid minor. It pulls the shoulder blade toward the spine.');
m('rhomboid-minor', 'Rhomboid minor', ['rhomboid minor'], [],
  'A small band above the rhomboid major. It pulls the shoulder blade toward the spine.');
m('levator-scapulae', 'Levator scapulae', ['levator scapulae'], [],
  'Runs from the neck vertebrae to the top corner of the shoulder blade, and lifts it, as in a shrug. Its name is Latin for lifter of the shoulder blade.');
m('spsup', 'Serratus posterior superior', ['serratus posterior superior'], [],
  'A thin muscle of the upper back under the rhomboids. It lifts the upper ribs when breathing in.');
m('spinf', 'Serratus posterior inferior', ['serratus posterior inferior'], [],
  'A thin muscle of the lower back. It pulls the lowest ribs down and back.');
m('splenius-capitis', 'Splenius capitis', ['splenius capitis'], [],
  'A broad strap from the neck vertebrae to the skull. It tips the head back and turns it.');
m('splenius-cervicis', 'Splenius cervicis', ['splenius cervicis'], [],
  'A strap below the splenius capitis. It straightens and turns the neck.');
m('iliocostalis', 'Iliocostalis', ['iliocostalis cervicis', 'iliocostalis thoracis', 'iliocostalis lumborum'], [],
  'The outer column of the erector spinae, along the ribs. It straightens the back and bends it to the side.');
m('longissimus', 'Longissimus', ['longissimus capitis', 'longissimus cervicis', 'longissimus thoracis'], [],
  'The middle column of the erector spinae and, as its Latin name says, the longest. It straightens the back and neck.');
m('spinalis', 'Spinalis', ['spinalis cervicis', 'spinalis thoracis'], [],
  'The inner column of the erector spinae, close to the spine. It straightens the back.');
m('semispinalis', 'Semispinalis', ['semispinalis capitis', 'semispinalis cervicis', 'semispinalis thoracis'], [],
  'A deep muscle of the back and neck. It tips the head back and straightens and turns the spine.');
m('multifidus', 'Multifidus', ['multifidus'], [],
  'Short deep bundles along the whole spine. They steady each vertebra and help straighten and twist the back.');
m('rotatores', 'Rotatores', ['cervical rotator', 'thoracic rotator', 'lumbar rotator'], ['rotators', 'rotatores muscles'],
  'The deepest short muscles of the back, from one vertebra to the next. They steady the spine as it twists.');
m('interspinales', 'Interspinales', ['set of interspinales cervicis', 'set of interspinales thoracis', 'set of interspinales lumborum'], [],
  'Tiny muscles between the spines of neighbouring vertebrae. They help straighten the spine.');
m('intertransversarii', 'Intertransversarii', ['set of anterior cervical intertransversarii', 'set of posterior cervical intertransversarii', 'set of lateral lumbar intertransversarius muscles', 'set of medial lumbar intertransversarius muscles'], [],
  'Tiny muscles between the side processes of neighbouring vertebrae. They help bend the spine to the side.');

// ---------------------------------------------------------------- chest
m('pec-major', 'Pectoralis major', ['pectoralis major'], ['pecs', 'pec', 'pec major', 'chest muscle'],
  'The large fan of muscle over the chest. It pulls the arm forward and across the body and turns it inward. Its lower edge makes the front fold of your armpit.');
m('pec-minor', 'Pectoralis minor', ['pectoralis minor'], ['pec minor'],
  'A thin triangle under the pectoralis major. It pulls the shoulder blade forward and down, and lifts the ribs in deep breathing. The main artery and nerves of the arm pass just behind it.');
m('subclavius', 'Subclavius', ['subclavius'], [],
  'A small muscle under the collarbone. It holds the collarbone steady.');
m('serratus-anterior', 'Serratus anterior', ['serratus anterior'], ['serratus', 'boxer muscle'],
  'The saw-toothed muscle on the side of the ribs. It holds the shoulder blade against the chest and swings it forward, as in a punch. If its nerve is damaged, the shoulder blade sticks out like a wing.');
m('ext-intercostal', 'External intercostals', ['external intercostal muscle'], ['external intercostal'],
  'The outer layer of muscle between the ribs. It lifts the ribs when breathing in. Its fibres run down and forward, like hands slipped into front pockets.');
m('int-intercostal', 'Internal intercostals', ['internal intercostal muscle'], ['internal intercostal'],
  'The middle layer of muscle between the ribs. It pulls the ribs down when breathing out hard.');
m('inn-intercostal', 'Innermost intercostals', ['innermost intercostal muscle'], ['innermost intercostal'],
  'The deepest layer of muscle between the ribs. It works with the internal intercostals.');
m('levatores-costarum', 'Levatores costarum', ['set of levatores costarum breves', 'set of levatores costarum longi'], [],
  'Small muscles from each vertebra to the rib below. They lift the ribs.');
m('transversus-thoracis', 'Transversus thoracis', ['transversus thoracis'], [],
  'A thin muscle on the inside of the front of the chest wall. It pulls the ribs down.');
m('diaphragm', 'Diaphragm', ['diaphragm'], [],
  'The dome of muscle under the lungs, the main muscle of breathing. It tightens and moves down to draw air in. A hiccup is a sudden spasm of it, cut short as the vocal cords snap shut.');

// ---------------------------------------------------------------- abdomen and pelvis
m('rectus-abdominis', 'Rectus abdominis', ['rectus abdominis'], ['abs', 'six pack', 'sixpack', 'abdominals'],
  'The long paired muscle down the front of the abdomen. It bends the trunk forward, and bands of tendon across it make the "six-pack". Here it lies under the external oblique’s sheet of tendon; peel that away to see it.');
m('ext-oblique', 'External oblique', ['external oblique'], ['external abdominal oblique', 'obliques'],
  'The outermost muscle of the side of the abdomen. It bends and twists the trunk. Its broad sheet of tendon covers the front of the abdomen, over the rectus abdominis, and its lower edge is the inguinal ligament.');
m('int-oblique', 'Internal oblique', ['internal oblique'], ['internal abdominal oblique'],
  'The middle layer of the abdominal wall. It bends and twists the trunk, working with the external oblique of the other side, whose fibres run at right angles to its own.');
m('transversus-abdominis', 'Transversus abdominis', ['transversus abdominis'], ['transverse abdominis', 'transverse abdominal'],
  'The deepest abdominal muscle, wrapping around like a belt. It squeezes the abdomen and steadies the trunk.');
m('pyramidalis', 'Pyramidalis', ['pyramidalis'], [],
  'A small triangular muscle at the bottom of the rectus abdominis, missing in some people. It tenses the linea alba.');
m('quadratus-lumborum', 'Quadratus lumborum', ['quadratus lumborum'], ['ql'],
  'A deep muscle of the lower back, from the pelvis to the lowest rib. It bends the trunk to the side and holds the lowest rib steady in breathing. Its name is Latin for square muscle of the loins.');
m('levator-ani', 'Levator ani', ['iliococcygeus', 'pubococcygeus', 'puborectalis'], ['pelvic floor'],
  'The main muscle of the pelvic floor. It holds up the pelvic organs and helps keep the bladder and bowel closed. Pelvic floor (Kegel) exercises strengthen it.');
m('coccygeus', 'Coccygeus', ['coccygeus'], ['ischiococcygeus'],
  'A small muscle at the back of the pelvic floor, from the hip bone to the tailbone. It supports the pelvic organs.');
m('anal-sphincter', 'External anal sphincter', ['external anal sphincter'], ['anal sphincter'],
  'The ring of muscle around the end of the bowel, which keeps it closed until you choose to open it.');

// ---------------------------------------------------------------- shoulder and arm
m('deltoid', 'Deltoid', ['deltoid'], ['deltoids', 'delts', 'delt', 'shoulder muscle'],
  'The rounded cap of muscle on the shoulder, named for its triangle shape, like the Greek letter delta (Δ). It lifts the arm out to the side; its front and back parts swing it forward and back.');
m('supraspinatus', 'Supraspinatus', ['supraspinatus'], [],
  'A rotator cuff muscle above the ridge of the shoulder blade. It starts lifting the arm to the side and holds the ball of the shoulder in its socket. Its tendon is the one most often torn in the rotator cuff.');
m('infraspinatus', 'Infraspinatus', ['infraspinatus muscle'], ['infraspinatus'],
  'A rotator cuff muscle below the ridge of the shoulder blade. It turns the arm outward and steadies the shoulder. Its name means below the spine, as that ridge is called.');
m('teres-minor', 'Teres minor', ['teres minor'], [],
  'A small rotator cuff muscle below the infraspinatus. It turns the arm outward. Teres is Latin for rounded, from its shape.');
m('subscapularis', 'Subscapularis', ['subscapularis'], [],
  'The rotator cuff muscle on the front of the shoulder blade, against the ribs, and the largest of the four. It turns the arm inward.');
m('teres-major', 'Teres major', ['teres major'], [],
  'Runs from the lower corner of the shoulder blade to the upper arm. It pulls the arm down and back and turns it inward. Unlike the teres minor, it is not part of the rotator cuff.');
m('coracobrachialis', 'Coracobrachialis', ['coracobrachialis'], [],
  'A slender muscle on the inside of the upper arm. It pulls the arm forward and toward the body. It runs from the coracoid process, named for a crow’s beak, to the arm (brachium).');
m('biceps', 'Biceps brachii', ['biceps brachii'], ['biceps', 'bicep'],
  'The muscle on the front of the upper arm. It bends the elbow and turns the palm up. Its name is Latin for two-headed muscle of the arm.');
m('brachialis', 'Brachialis', ['brachialis'], [],
  'Lies under the biceps, at the front of the elbow. It is the main muscle that bends the elbow, whichever way the palm faces, as it ends on the ulna, which does not turn.');
m('triceps', 'Triceps brachii', ['triceps brachii'], ['triceps', 'tricep'],
  'The muscle on the back of the upper arm. It straightens the elbow. Its name is Latin for three-headed muscle of the arm.');
m('anconeus', 'Anconeus', ['anconeus'], [],
  'A small triangle at the back of the elbow. It helps the triceps straighten the elbow. Its name comes from the Greek for elbow.');
m('pronator-teres', 'Pronator teres', ['pronator teres'], [],
  'Crosses the front of the forearm below the elbow. It turns the palm down and helps bend the elbow.');
m('fcr', 'Flexor carpi radialis', ['flexor carpi radialis'], ['fcr'],
  'A muscle on the front of the forearm. It bends the wrist and tilts the hand toward the thumb.');
m('palmaris-longus', 'Palmaris longus', ['palmaris longus'], [],
  'A slender muscle with a long tendon to the palm, missing in about one person in seven. It tenses the palm and helps bend the wrist. Touch thumb to little finger and bend the wrist: if you have it, its tendon stands out mid-wrist.');
m('fcu', 'Flexor carpi ulnaris', ['flexor carpi ulnaris'], ['fcu'],
  'A muscle along the little-finger side of the front of the forearm. It bends the wrist and tilts the hand toward the little finger.');
m('fds', 'Flexor digitorum superficialis', ['flexor digitorum superficialis'], ['fds', 'superficial finger flexor'],
  'A muscle in the middle of the front of the forearm. It bends the middle joints of the four fingers, and the wrist.');
m('fdp', 'Flexor digitorum profundus', ['flexor digitorum profundus'], ['fdp', 'deep finger flexor'],
  'Lies deep in the forearm. It bends the fingertips, the only muscle that does.');
m('fpl', 'Flexor pollicis longus', ['flexor pollicis longus'], ['fpl'],
  'Lies deep in the forearm. It bends the tip of the thumb, the only muscle that does.');
m('pronator-quadratus', 'Pronator quadratus', ['pronator quadratus'], [],
  'A square muscle across the front of the lower forearm. It turns the palm down.');
m('brachioradialis', 'Brachioradialis', ['brachioradialis'], [],
  'The muscle along the thumb side of the forearm. It bends the elbow, most strongly with the thumb up. Its name says where it runs: from the arm (brachium) to the radius.');
m('ecrl', 'Extensor carpi radialis longus', ['extensor carpi radialis longus'], ['ecrl'],
  'A muscle on the thumb side of the back of the forearm. It straightens the wrist and tilts the hand toward the thumb.');
m('ecrb', 'Extensor carpi radialis brevis', ['extensor carpi radialis brevis'], ['ecrb'],
  'Lies beside the longus on the back of the forearm. It straightens the wrist.');
m('extensor-digitorum', 'Extensor digitorum', ['extensor digitorum'], ['extensor digitorum communis', 'edc', 'finger extensor'],
  'The muscle in the middle of the back of the forearm. It straightens the four fingers and the wrist.');
m('edm', 'Extensor digiti minimi', ['extensor digiti minimi'], ['edm'],
  'A slender muscle on the back of the forearm. It straightens the little finger.');
m('ecu', 'Extensor carpi ulnaris', ['extensor carpi ulnaris'], ['ecu'],
  'A muscle along the little-finger side of the back of the forearm. It straightens the wrist and tilts the hand toward the little finger.');
m('supinator', 'Supinator', ['supinator'], [],
  'Wraps around the top of the radius, deep in the forearm. It turns the palm up.');
m('apl', 'Abductor pollicis longus', ['abductor pollicis longus'], ['apl'],
  'A deep muscle of the back of the forearm. It moves the thumb away from the palm and steadies it.');
m('epb', 'Extensor pollicis brevis', ['extensor pollicis brevis'], ['epb'],
  'A deep muscle of the back of the forearm. It straightens the base of the thumb.');
m('epl', 'Extensor pollicis longus', ['extensor pollicis longus'], ['epl'],
  'A deep muscle of the back of the forearm. It straightens the tip of the thumb. With the thumb stretched out, its tendon borders the hollow at the base of the thumb, the anatomical snuffbox.');
m('extensor-indicis', 'Extensor indicis', ['extensor indicis'], [],
  'A deep muscle of the back of the forearm. It straightens the index finger, as in pointing.');

// ---------------------------------------------------------------- hand
m('apb', 'Abductor pollicis brevis', ['abductor pollicis brevis'], ['apb'],
  'A muscle of the ball of the thumb. It moves the thumb away from the palm.');
m('fpb', 'Flexor pollicis brevis', ['flexor pollicis brevis'], ['fpb'],
  'A muscle of the ball of the thumb. It bends the base of the thumb.');
m('opponens-pollicis', 'Opponens pollicis', ['opponens pollicis'], [],
  'A muscle of the ball of the thumb. It turns the thumb across the palm to meet the fingers.');
m('adductor-pollicis', 'Adductor pollicis', ['adductor pollicis'], [],
  'A fan of muscle deep in the palm. It pulls the thumb against the palm, as in a pinch grip.');
m('adm-hand', 'Abductor digiti minimi of the hand', ['abductor digiti minimi of hand'], ['abductor digiti minimi'],
  'A muscle along the little-finger edge of the hand. It moves the little finger away from the others.');
m('fdmb-hand', 'Flexor digiti minimi brevis of the hand', ['flexor digiti minimi brevis of hand'], ['flexor digiti minimi brevis', 'flexor digiti minimi'],
  'A muscle of the ball of the little finger. It bends the base of the little finger.');
m('odm-hand', 'Opponens digiti minimi of the hand', ['opponens digiti minimi of hand'], ['opponens digiti minimi'],
  'A muscle of the ball of the little finger. It turns the little finger toward the thumb, cupping the palm.');
m('lumbricals-hand', 'Lumbricals of the hand', ['set of lumbricals of hand'], ['lumbricals', 'lumbrical'],
  'Small muscles that start on the finger flexor tendons. They bend the knuckles and straighten the finger joints. Their name comes from the Latin lumbricus, earthworm, for their shape.');
m('dorsal-interossei-hand', 'Dorsal interossei of the hand', ['set of dorsal interossei of hand'], ['dorsal interossei'],
  'Muscles between the bones of the palm. They spread the fingers apart.');
m('palmar-interossei', 'Palmar interossei', ['set of palmar interossei of hand'], ['palmar interosseous'],
  'Small muscles between the bones of the palm. They draw the fingers together.');

// ---------------------------------------------------------------- hip
m('glute-max', 'Gluteus maximus', ['gluteus maximus'], ['glute max', 'glutes', 'glute', 'buttock muscle'],
  'The muscle of the buttock, the largest and heaviest in the body. It straightens the hip, as in climbing stairs or standing up.');
m('glute-med', 'Gluteus medius', ['gluteus medius'], ['glute med'],
  'Lies above and partly under the gluteus maximus. It holds the pelvis level when standing on one leg, and moves the thigh out. If it is weak, the pelvis sags on the other side when you stand on that leg.');
m('glute-min', 'Gluteus minimus', ['gluteus minimus'], ['glute min'],
  'The smallest and deepest of the gluteal muscles. It helps the medius hold the pelvis level.');
m('tfl', 'Tensor fasciae latae', ['tensor fasciae latae'], ['tfl', 'tensor fascia lata'],
  'A small muscle at the front of the hip that tightens the iliotibial tract. It helps bend the hip and steadies the knee. Its name is Latin for tightener of the fascia lata, the broad sheet around the thigh.');
m('piriformis', 'Piriformis', ['piriformis'], [],
  'A pear-shaped muscle deep in the buttock, from the sacrum to the femur. It turns the thigh outward. The sciatic nerve usually leaves the pelvis just below it.');
m('gemellus-superior', 'Gemellus superior', ['gemellus superior'], ['superior gemellus'],
  'A small deep muscle of the hip, above the obturator internus. It turns the thigh outward. Its name is Latin for little twin; its twin is the gemellus inferior.');
m('gemellus-inferior', 'Gemellus inferior', ['gemellus inferior'], ['inferior gemellus'],
  'A small deep muscle of the hip, below the obturator internus. It turns the thigh outward. Its name is Latin for little twin; its twin is the gemellus superior.');
m('obturator-internus', 'Obturator internus', ['obturator internus'], ['internal obturator'],
  'A deep hip muscle that starts inside the pelvis. It turns the thigh outward.');
m('obturator-externus', 'Obturator externus', ['obturator externus'], ['external obturator'],
  'A deep muscle on the outside of the front of the pelvis. It turns the thigh outward.');
m('quadratus-femoris', 'Quadratus femoris', ['quadratus femoris'], [],
  'A flat, square, deep muscle of the hip. It turns the thigh outward.');
m('psoas', 'Psoas major', ['psoas major'], ['psoas'],
  'A long muscle from the lumbar spine to the femur. With the iliacus it is the strongest muscle for lifting the thigh. Its name comes from the Greek for the loins.');
m('iliacus', 'Iliacus', ['iliacus'], [],
  'Fills the inside of the hip bone. With the psoas major it lifts the thigh.');

// ---------------------------------------------------------------- thigh
m('sartorius', 'Sartorius', ['sartorius'], ['tailor muscle'],
  'The longest muscle in the body, a strap across the front of the thigh. It bends the hip and knee and turns the thigh out, as when sitting cross-legged, the way tailors once sat: its name is from the Latin sartor, tailor.');
m('rectus-femoris', 'Rectus femoris', ['rectus femoris'], [],
  'The quadriceps muscle down the middle of the front of the thigh, the only one of the four that crosses the hip. It straightens the knee and helps bend the hip.');
m('vastus-lateralis', 'Vastus lateralis', ['vastus lateralis'], [],
  'The largest quadriceps muscle, on the outside of the thigh. It straightens the knee, and babies are usually given injections into it.');
m('vastus-medialis', 'Vastus medialis', ['vastus medialis'], ['vmo'],
  'The quadriceps muscle on the inside of the thigh, the bulge above the knee. It straightens the knee, and its lowest fibres help keep the kneecap from slipping outward.');
m('vastus-intermedius', 'Vastus intermedius', ['vastus intermedius'], [],
  'The quadriceps muscle under the rectus femoris, against the femur. It straightens the knee. Quadriceps is Latin for four-headed: its four muscles join in one tendon to the kneecap.');
m('gracilis', 'Gracilis', ['gracilis'], [],
  'A long muscle on the inside of the thigh whose name is Latin for slender. It pulls the thigh in and bends the knee.');
m('pectineus', 'Pectineus', ['pectineus'], [],
  'A flat muscle at the top of the inner thigh. It pulls the thigh in and forward.');
m('adductor-longus', 'Adductor longus', ['adductor longus'], [],
  'A muscle of the inner thigh, whose tendon you can feel at the groin. It pulls the thigh toward the other one. It is the muscle most often torn in a groin strain.');
m('adductor-brevis', 'Adductor brevis', ['adductor brevis'], [],
  'Lies under the adductor longus. It pulls the thigh in.');
m('adductor-magnus', 'Adductor magnus', ['adductor magnus'], [],
  'The largest of the adductors. It pulls the thigh in, and its back part helps straighten the hip.');
m('adductor-minimus', 'Adductor minimus', ['adductor minimus'], [],
  'The uppermost part of the adductor magnus. It pulls the thigh in.');
m('biceps-femoris', 'Biceps femoris', ['biceps femoris'], [],
  'The hamstring on the outside of the back of the thigh. It bends the knee and straightens the hip. Of the hamstrings, it is the one most often strained, typically in sprinting.');
m('semitendinosus', 'Semitendinosus', ['semitendinosus'], [],
  'A hamstring on the inside of the back of the thigh, with a long tendon: its name means half tendon. It bends the knee and straightens the hip.');
m('semimembranosus', 'Semimembranosus', ['semimembranosus'], [],
  'The deeper of the two inner hamstrings. It bends the knee and straightens the hip. Its name means half membrane, from the flat sheet of tendon at its upper end.');

// ---------------------------------------------------------------- leg
m('tib-anterior', 'Tibialis anterior', ['tibialis anterior'], ['tib anterior', 'shin muscle', 'anterior tibialis'],
  'The muscle beside the shin bone. It lifts the foot and turns the sole inward. If its nerve is damaged, the foot hangs and the toes drag in walking: foot drop.');
m('edl', 'Extensor digitorum longus', ['extensor digitorum longus'], ['edl'],
  'A muscle on the front of the leg. It straightens the four smaller toes and lifts the foot.');
m('ehl', 'Extensor hallucis longus', ['extensor hallucis longus'], ['ehl'],
  'A muscle on the front of the leg. It straightens the big toe and helps lift the foot.');
m('fib-tertius', 'Fibularis tertius', ['fibularis tertius'], ['peroneus tertius'],
  'A small muscle on the front of the leg, missing in some people. It lifts the foot and turns the sole outward.');
m('fib-longus', 'Fibularis longus', ['fibularis longus'], ['peroneus longus'],
  'A muscle on the outside of the leg. It points the foot, turns the sole outward and supports the arch.');
m('fib-brevis', 'Fibularis brevis', ['fibularis brevis'], ['peroneus brevis'],
  'Lies under the fibularis longus. It points the foot and turns the sole outward.');
m('gastrocnemius', 'Gastrocnemius', ['gastrocnemius'], ['gastroc', 'calf muscle', 'calf'],
  'The calf muscle just under the skin. It points the foot, as in rising onto the toes, and helps bend the knee. Its name is Greek for belly of the leg.');
m('soleus', 'Soleus', ['soleus'], [],
  'The flat calf muscle under the gastrocnemius. It points the foot and keeps the body from tipping forward when standing. With the gastrocnemius it ends in the Achilles tendon.');
m('plantaris', 'Plantaris', ['plantaris'], [],
  'A small muscle behind the knee with a very long thin tendon. It helps the calf muscles a little. The tendon looks so like a nerve that it is nicknamed the freshman’s nerve.');
m('popliteus', 'Popliteus', ['popliteus'], [],
  'A small muscle behind the knee. It unlocks the straightened knee by turning it slightly.');
m('tib-posterior', 'Tibialis posterior', ['tibialis posterior'], ['tib posterior', 'posterior tibialis'],
  'The deepest muscle of the calf. It points the foot, turns the sole inward and supports the arch. When its tendon wears out, the arch falls: the usual cause of flat feet that start in adults.');
m('fdl', 'Flexor digitorum longus', ['flexor digitorum longus'], ['fdl'],
  'A deep muscle of the calf. It bends the four smaller toes.');
m('fhl', 'Flexor hallucis longus', ['flexor hallucis longus'], ['fhl'],
  'A deep muscle of the calf. It bends the big toe and helps push off in walking.');

// ---------------------------------------------------------------- foot
m('edb', 'Extensor digitorum brevis', ['extensor digitorum brevis'], ['edb'],
  'A small muscle on the top of the foot. It helps straighten the toes.');
m('ehb', 'Extensor hallucis brevis', ['extensor hallucis brevis'], ['ehb'],
  'A small muscle on the top of the foot. It helps straighten the big toe.');
m('abd-hallucis', 'Abductor hallucis', ['abductor hallucis'], [],
  'A muscle along the inner edge of the sole. It moves the big toe away from the others and supports the arch.');
m('fdb', 'Flexor digitorum brevis', ['flexor digitorum brevis'], ['fdb'],
  'A muscle in the middle of the sole. It bends the four smaller toes.');
m('adm-foot', 'Abductor digiti minimi of the foot', ['abductor digiti minimi of foot'], ['abductor digiti minimi'],
  'A muscle along the outer edge of the sole. It moves the little toe away from the others.');
m('quadratus-plantae', 'Quadratus plantae', ['flexor accessorius'], ['flexor accessorius'],
  'A square muscle in the sole. It helps the long toe flexor pull the toes straight back.');
m('lumbricals-foot', 'Lumbricals of the foot', ['first lumbrical of foot', 'second lumbrical of foot', 'third lumbrical of foot', 'fourth lumbrical of foot'], ['lumbricals', 'lumbrical'],
  'Small muscles in the sole. They bend the toes at the ball of the foot. Their name comes from the Latin lumbricus, earthworm, for their shape.');
m('fhb', 'Flexor hallucis brevis', ['flexor hallucis brevis'], ['fhb'],
  'A muscle in the sole under the big toe. It bends the base of the big toe.');
m('add-hallucis', 'Adductor hallucis', ['adductor hallucis'], [],
  'A muscle deep in the sole. It pulls the big toe toward the others and supports the arch.');
m('fdmb-foot', 'Flexor digiti minimi brevis of the foot', ['flexor digiti minimi brevis of foot'], ['flexor digiti minimi brevis', 'flexor digiti minimi'],
  'A small muscle under the little toe. It bends the base of the little toe.');
m('odm-foot', 'Opponens digiti minimi of the foot', ['opponens digiti minimi of foot'], ['opponens digiti minimi'],
  'A small slip of muscle on the fifth metatarsal, not found in everyone. It pulls the fifth metatarsal toward the sole.');
m('plantar-interossei', 'Plantar interossei', ['first plantar interosseous of foot', 'second plantar interosseous of foot', 'third plantar interosseous of foot'], ['plantar interosseous'],
  'Small muscles between the bones of the sole. They draw the toes together.');
m('dorsal-interossei-foot', 'Dorsal interossei of the foot', ['set of dorsal interossei of foot'], ['dorsal interossei'],
  'Muscles between the bones of the foot. They spread the toes apart.');

// ---------------------------------------------------------------- the main set
// A string is a muscle asked on its own; an object is a group of muscles from EVERY.
const MAIN = [
  'frontalis', 'temporalis', 'masseter', 'orbicularis-oculi', 'orbicularis-oris', 'zyg-major', 'buccinator', 'scm', 'platysma',
  { id: 'scalenes', name: 'Scalenes', of: ['scalenus-anterior', 'scalenus-medius', 'scalenus-posterior'], also: ['scalene', 'scalene muscles', 'scaleni'],
    blurb: 'Muscles on the side of the neck, from the neck vertebrae to the first two ribs. They bend the neck and lift the ribs in deep breathing. Their name is Greek for uneven, as in a scalene triangle.' },
  'pec-major', 'pec-minor', 'serratus-anterior',
  { id: 'intercostals', name: 'Intercostals', of: ['ext-intercostal', 'int-intercostal', 'inn-intercostal'], also: ['intercostal', 'intercostal muscles', 'rib muscles'],
    blurb: 'Thin layers of muscle between the ribs. They lift and lower the ribs as you breathe.' },
  'diaphragm', 'rectus-abdominis', 'ext-oblique', 'int-oblique', 'transversus-abdominis',
  'trapezius', 'lats',
  { id: 'rhomboids', name: 'Rhomboids', of: ['rhomboid-major', 'rhomboid-minor'], also: ['rhomboid'],
    blurb: 'Flat muscles between the spine and the shoulder blade, named for their rhombus shape. They pull the shoulder blades together.' },
  'levator-scapulae',
  { id: 'erector-spinae', name: 'Erector spinae', of: ['iliocostalis', 'longissimus', 'spinalis'], also: ['erectors', 'erector', 'sacrospinalis', 'spinal erectors', 'back extensors'],
    blurb: 'Long columns of muscle beside the spine: iliocostalis, longissimus and spinalis. They hold the back upright and straighten it. In the lower back you can feel them as a firm ridge on each side of the spine.' },
  'quadratus-lumborum',
  'deltoid', 'supraspinatus', 'infraspinatus', 'teres-minor', 'teres-major', 'subscapularis',
  'biceps', 'triceps', 'brachialis', 'brachioradialis', 'coracobrachialis',
  { id: 'forearm-flexors', name: 'Forearm flexors', of: ['pronator-teres', 'fcr', 'palmaris-longus', 'fcu', 'fds', 'fdp', 'fpl', 'pronator-quadratus'], also: ['flexors', 'wrist flexors', 'flexor muscles', 'flexor group'],
    blurb: 'The muscles on the palm side of the forearm. They bend the wrist and fingers and turn the palm down. Most start from the bony bump on the inside of the elbow, which hurts in golfer’s elbow.' },
  { id: 'forearm-extensors', name: 'Forearm extensors', of: ['ecrl', 'ecrb', 'extensor-digitorum', 'edm', 'ecu', 'supinator', 'apl', 'epb', 'epl', 'extensor-indicis', 'anconeus'], also: ['extensors', 'wrist extensors', 'extensor muscles', 'extensor group'],
    blurb: 'The muscles on the back of the forearm. They straighten the wrist, fingers and thumb, and turn the palm up. Many start from the bony bump on the outside of the elbow, which hurts in tennis elbow.' },
  { id: 'hand-muscles', name: 'Muscles of the hand', of: ['apb', 'fpb', 'opponens-pollicis', 'adductor-pollicis', 'adm-hand', 'fdmb-hand', 'odm-hand', 'lumbricals-hand', 'dorsal-interossei-hand', 'palmar-interossei'],
    also: ['hand muscles', 'intrinsic hand muscles', 'thenar', 'hypothenar'],
    blurb: 'The small muscles inside the hand: in the ball of the thumb, the ball of the little finger and between the bones of the palm. They make the fine movements of the fingers. Carpal tunnel syndrome can waste the ball of the thumb.' },
  'glute-max', 'glute-med', 'glute-min',
  { id: 'iliopsoas', name: 'Iliopsoas', single: true, of: ['psoas', 'iliacus'], also: ['hip flexor', 'hip flexors', 'psoas'],
    blurb: 'The psoas major and the iliacus, which join on their way to the femur. Together they are the strongest muscle for lifting the thigh. Psoas is Greek for the loins; iliacus comes from the ilium, the hip bone.' },
  'tfl', 'piriformis',
  'sartorius', 'rectus-femoris', 'vastus-lateralis', 'vastus-medialis', 'vastus-intermedius', 'gracilis',
  { id: 'adductors', name: 'Adductors', of: ['adductor-longus', 'adductor-brevis', 'adductor-magnus', 'adductor-minimus', 'pectineus'], also: ['adductor', 'adductor group', 'groin muscles', 'inner thigh muscles'],
    blurb: 'The muscles of the inner thigh: the adductors longus, brevis, magnus and minimus, and the pectineus. They pull the thigh toward the other one. A groin strain is usually a tear in one of them, most often the adductor longus.' },
  'biceps-femoris', 'semitendinosus', 'semimembranosus',
  'tib-anterior', 'gastrocnemius', 'soleus',
  { id: 'fibularis', name: 'Fibularis muscles', of: ['fib-longus', 'fib-brevis', 'fib-tertius'], also: ['fibularis', 'fibulares', 'peroneals', 'peroneus', 'peroneal muscles'],
    blurb: 'The muscles on the outside of the leg: fibularis longus, brevis and tertius. They turn the sole outward and steady the ankle. Their older name, peroneal, comes from perone, Greek for the fibula.' },
  'tib-posterior',
  { id: 'foot-muscles', name: 'Muscles of the foot', of: ['edb', 'ehb', 'abd-hallucis', 'fdb', 'adm-foot', 'quadratus-plantae', 'lumbricals-foot', 'fhb', 'add-hallucis', 'fdmb-foot', 'odm-foot', 'plantar-interossei', 'dorsal-interossei-foot'],
    also: ['foot muscles', 'intrinsic foot muscles', 'sole muscles'],
    blurb: 'The small muscles of the sole and the top of the foot. They move the toes and hold up the arches.' },
];

// ---------------------------------------------------------------- building the items
const byId = new Map(EVERY.map((d) => [d.id, d]));
const covers = (bases) => (b) => bases.includes(b) || bases.some((x) => b.endsWith(' of ' + x));
// The figures shown beside an item's name in Learn and after an answer (`stats`, see showFigures
// in src/engine.js), by item id: [label, value]: sizes and lengths stand beside the name as
// numbers and not in the text. Standard adult values, rounded as textbooks give them.
const STATS = {
  scalenes: [['Muscles', '3']],
  intercostals: [['Layers', '3']],
  rhomboids: [['Muscles', '2']],
  'erector-spinae': [['Columns', '3']],
  biceps: [['Heads', '2']],
  triceps: [['Heads', '3']],
  'forearm-flexors': [['Muscles', '8']],
  'biceps-femoris': [['Heads', '2']],
  gastrocnemius: [['Heads', '2']],
  digastric: [['Bellies', '2']],
  omohyoid: [['Bellies', '2']],
  'levator-ani': [['Parts', '3']],
  'lumbricals-hand': [['Muscles', '4']],
  'dorsal-interossei-hand': [['Muscles', '4']],
  fhb: [['Heads', '2']],
  'add-hallucis': [['Heads', '2']],
  'lumbricals-foot': [['Muscles', '4']],
  'plantar-interossei': [['Muscles', '3']],
  'dorsal-interossei-foot': [['Muscles', '4']],
};
const item = (d, has, plural) => ({
  id: d.id, name: d.name, short: d.name, the: 'the ' + d.name.charAt(0).toLowerCase() + d.name.slice(1), plural, blurb: d.blurb, ...figures(STATS, d.id),
  aliases: [...new Set([d.name, ...d.also].map(norm).filter(Boolean))],
  has, // (base) => is this mesh part of the item
});
// Names that take "these are": the sets of small muscles. Groups in MAIN are plural unless single.
const many = (name) => /intercostals|rotatores|interspinales|intertransversarii|levatores|lumbricals|interossei/i.test(name);

// The items of a set, in body order. fine: every muscle on its own.
// For a saved game from the other set: the ids in this set (fine or not) that an id stands for.
// A group of the main set is its muscles in EVERY, and a muscle of EVERY is its group in the main
// set; anything else, nothing.
export function standsFor(id, fine) {
  const groups = MAIN.filter((x) => typeof x !== 'string');
  if (fine) { const g = groups.find((x) => x.id === id); return g ? g.of : []; }
  const g = groups.find((x) => x.of.includes(id));
  return g ? [g.id] : [];
}

export function itemsFor(fine) {
  if (fine) return EVERY.map((d) => item(d, covers(d.bases), many(d.name)));
  return MAIN.map((x) => {
    if (typeof x === 'string') { const d = byId.get(x); return item(d, covers(d.bases), many(d.name)); }
    const bases = x.of.flatMap((id) => byId.get(id).bases);
    return item(x, covers(bases), !x.single);
  });
}

// ---------------------------------------------------------------- what is shown but not asked
const TENDONS = {
  'iliotibial tract': ['Iliotibial tract', 'A long band of tough connective tissue down the outside of the thigh, from the hip to below the knee. It steadies the hip and knee.'],
  'calcaneal tendon': ['Achilles tendon', 'The calcaneal or Achilles tendon, the thickest tendon in the body. It joins the calf muscles to the heel bone.'],
  'inguinal ligament': ['Inguinal ligament', 'A band along the crease between the abdomen and the thigh, from the point of the hip bone to the pubis.'],
  'flexor retinaculum of wrist': ['Flexor retinaculum', 'A band across the front of the wrist. It holds the finger flexor tendons in place and forms the roof of the carpal tunnel.'],
  'aponeurosis of epicranius': ['Galea aponeurotica', 'A tough sheet of tendon over the top of the skull, joining the frontalis in front to the occipitalis behind.'],
  'linea alba': ['Linea alba', 'A band of tendon down the middle of the abdomen, where the sheets of tendon of the abdominal muscles meet.'],
  'tendinous arch of levator ani': ['Tendinous arch of levator ani', 'A band of tendon on the side wall of the pelvis, where the levator ani starts.'],
  'intermediate tendon': ['Intermediate tendon', 'The tendon between the two bellies of a neck muscle (the digastric or the omohyoid), held down by a sling of tissue.'],
};
const everyItem = (base) => EVERY.find((d) => covers(d.bases)(base));
// Name and blurb of a mesh that is not an item of the game being played. `part` is its record
// from skeleton.json or muscles.json; `fine` the set being played.
export function describe(part, fine) {
  if (part.kind === 'tendon') {
    const [name, blurb] = TENDONS[part.base] || [part.base, ''];
    return { name, blurb, why: 'Tendon, not a muscle' };
  }
  if (part.kind === 'muscle') {
    const d = everyItem(part.base);
    return d && !fine ? { name: d.name, blurb: d.blurb, ...figures(STATS, d.id), ...LEFT_OUT('muscle') }
      : { name: d ? d.name : part.base, blurb: d ? d.blurb : '', why: 'Not in this game' };
  }
  if (part.kind === 'bone') {
    const d = BONES[part.base];
    return { name: d ? d.name : part.base, blurb: d ? d.blurb : '', why: 'A bone, not a muscle' };
  }
  if (part.kind === 'tooth') return { name: 'Tooth', blurb: '', why: 'A tooth, not a muscle' };
  return { name: /disk/.test(part.base) ? 'Intervertebral disc' : 'Costal cartilage', blurb: '', why: 'Cartilage, not a muscle' };
}
