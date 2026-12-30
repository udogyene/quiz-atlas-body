// The bones as quiz items: for each one a name, the other names that count as right, and one
// short blurb about what it is for. BONES is keyed by the BodyParts3D name without left/right
// (`base` in skeleton.json), so a left and a right bone share an entry.
//
// Two sets are made from it: every bone on its own (119 items), and the main bones (30 items),
// where the ribs, the three stretches of the spine, the breastbone and the small bones of the
// wrist, palm, fingers, ankle, forefoot and toes are each asked as one group.
//
// Sources for the blurbs: standard anatomy as found in Gray's Anatomy and OpenStax Anatomy and
// Physiology; they are written fresh for this quiz, one or two sentences each.

const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const NTH = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th'];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------------------------------------------------------------- answer checking
// Typed text and the stored names are compared in this form: no accents, case, spaces or
// punctuation; "left", "right", "the", "of" and "bone" dropped; "first" and "1st" both 1;
// plural endings off. So "Left 1st ribs" and "first rib" are the same answer.
const DROP = new Set(['left', 'right', 'the', 'of', 'a', 'an', 'bone', 'os']);
const WORD = { vertebrae: 'vertebra', phalanges: 'phalanx', phalange: 'phalanx' };
ORD.forEach((w, i) => { WORD[w] = String(i + 1); });
export function norm(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z0-9]+/)
    .map((w) => {
      if (WORD[w]) return WORD[w];
      const n = w.match(/^(\d+)(st|nd|rd|th)$/);
      if (n) return n[1];
      return w.length > 3 && /[^aius]s$/.test(w) ? w.slice(0, -1) : w; // ribs -> rib, but not talus or axis
    })
    .filter((w) => w && !DROP.has(w))
    .join('');
}

// ---------------------------------------------------------------- the bones
export const BONES = {};
const bone = (base, id, name, also, blurb, more) => { BONES[base] = { id, name, also, blurb, ...more }; };

// Skull
bone('frontal bone', 'frontal', 'Frontal bone', ['forehead bone'],
  'Forms the forehead and the roof of each eye socket, and shields the front of the brain. At birth it is in two halves, which usually fuse into one in the first two years.');
bone('parietal bone', 'parietal', 'Parietal bone', [],
  'One of a pair of curved plates that form the roof and upper sides of the skull, over the top of the brain. Its name comes from the Latin paries, a wall.');
bone('temporal bone', 'temporal', 'Temporal bone', ['temple bone'],
  'The side of the skull around the ear. It houses the organs of hearing and balance and carries the socket of the jaw joint. Inside it sit the three bones of the middle ear, among them the stapes, the smallest bone in the body.');
bone('occipital bone', 'occipital', 'Occipital bone', ['occiput'],
  'The back and base of the skull. The spinal cord leaves through its large opening, the foramen magnum, and the skull rests here on the atlas. The bump you can feel low on the back of your head is part of it.');
bone('sphenoid bone', 'sphenoid', 'Sphenoid bone', [],
  'A butterfly-shaped bone across the base of the skull, behind the eyes. It touches every other bone of the braincase, and a hollow on its top, the sella turcica or Turkish saddle, cradles the pituitary gland.');
bone('ethmoid', 'ethmoid', 'Ethmoid bone', [],
  'A light, spongy bone between the eye sockets. It forms the roof of the nose and part of the wall that divides it. Its name is Greek for sieve, after the plate of tiny holes the nerves of smell pass through.');
bone('vomer', 'vomer', 'Vomer', [],
  'A thin blade of bone that forms the lower back part of the wall dividing the nose into left and right. Its name is Latin for ploughshare, after its shape.');
bone('zygomatic bone', 'zygomatic', 'Zygomatic bone', ['cheekbone', 'cheek bone', 'zygoma', 'malar bone'],
  'The cheekbone. It gives the cheek its prominence and forms part of the outer wall and floor of the eye socket. Its name comes from the Greek zygon, a yoke, after the arch it forms with the temporal bone in front of the ear.');
bone('lacrimal bone', 'lacrimal', 'Lacrimal bone', ['tear bone'],
  'The smallest bone of the face, in the inner wall of the eye socket. Its groove holds the duct that drains tears into the nose, which is why your nose runs when you cry.');
bone('nasal bone', 'nasal', 'Nasal bone', ['nose bone'],
  'One of two small bones that sit side by side to form the bridge of the nose. The rest of the nose is cartilage. They are the most often broken bones of the face.');
bone('maxilla', 'maxilla', 'Maxilla', ['upper jaw', 'upper jawbone', 'upper jaw bone', 'maxillary bone'],
  'The upper jaw. It holds the upper teeth and forms most of the hard palate, the floor of the eye socket and the side of the nose. Inside it is the maxillary sinus, the largest of the air spaces around the nose.');
bone('palatine bone', 'palatine', 'Palatine bone', ['palate bone'],
  'An L-shaped bone at the back of the nose. It forms the rear of the hard palate, the roof of the mouth, and part of the floor of the eye socket. A cleft palate forms when the two sides of the palate do not join before birth.');
bone('inferior nasal concha', 'concha', 'Inferior nasal concha', ['inferior concha', 'inferior turbinate', 'inferior nasal turbinate', 'nasal concha', 'concha', 'turbinate'],
  'A scroll of bone on the side wall of the nose. It stirs the air you breathe in, so it is warmed, moistened and filtered. Unlike the conchae above it, which are part of the ethmoid, it is a bone of its own.');
bone('mandible', 'mandible', 'Mandible', ['jawbone', 'jaw bone', 'lower jaw', 'lower jawbone', 'lower jaw bone', 'jaw'],
  'The lower jaw, the largest and strongest bone of the face and the only one that moves. It holds the lower teeth and does the work of chewing and speaking. Its name comes from the Latin mandere, to chew.');
bone('hyoid bone', 'hyoid', 'Hyoid bone', ['tongue bone', 'lingual bone'],
  'A U-shaped bone in the front of the neck that touches no other bone. It anchors the tongue and helps with swallowing and speech. You can feel it just above your Adam’s apple, and feel it rise when you swallow.');

// Spine
const vertebra = (base, letter, n, word, more, blurb) => bone(base, letter.toLowerCase() + n, `${letter}${n} vertebra`, [
  `${letter}${n}`, `${ORD[n - 1]} ${word} vertebra`, `${word} vertebra ${n}`, `${ORD[n - 1]} ${word}`, `${word} ${n}`, ...more,
], blurb, { short: `${letter}${n}` });
bone('atlas', 'c1', 'Atlas (C1)', ['atlas', 'c1', 'c1 vertebra', 'first cervical vertebra', 'cervical vertebra 1', 'first cervical', 'cervical 1'],
  'The first vertebra of the neck: a ring with no body. It carries the skull, and the joint between them lets you nod. It is named after Atlas, the Titan who held up the sky in Greek myth.', { short: 'Atlas' });
bone('axis', 'c2', 'Axis (C2)', ['axis', 'c2', 'c2 vertebra', 'second cervical vertebra', 'cervical vertebra 2', 'second cervical', 'cervical 2'],
  'The second vertebra of the neck. Its upright peg, the dens, is the pivot the atlas and head turn on when you shake your head. The dens is the body the atlas lacks, joined to the axis as the spine develops.', { short: 'Axis' });
for (let n = 3; n <= 6; n++) {
  vertebra(`${ORD[n - 1]} cervical vertebra`, 'C', n, 'cervical', [],
    'A vertebra of the neck: small and light, with a hole in each side process that carries an artery up to the brain.');
}
vertebra('seventh cervical vertebra', 'C', 7, 'cervical', ['vertebra prominens'],
  'The lowest vertebra of the neck, called the vertebra prominens: its long spine is the bump you can feel at the base of the neck. Doctors use it as the starting point for counting down the spine.');
for (let n = 1; n <= 12; n++) {
  vertebra(`${ORD[n - 1]} thoracic vertebra`, 'T', n, 'thoracic', [`${ORD[n - 1]} dorsal vertebra`],
    n === 1 ? 'The first vertebra of the chest. The first pair of ribs joins it, and every vertebra from here to the lower back carries a pair.'
      : n >= 11 ? 'One of the last two vertebrae of the chest. It carries a floating rib and begins the change in shape toward the lower back.'
        : 'A vertebra of the chest. A pair of ribs joins it, which makes this part of the spine stiff and helps protect the heart and lungs.');
}
for (let n = 1; n <= 5; n++) {
  vertebra(`${ORD[n - 1]} lumbar vertebra`, 'L', n, 'lumbar', [],
    n === 5 ? 'The lowest vertebra of the lower back and the largest of all. It passes the weight of the upper body on to the sacrum. The discs just above and below it are where most slipped discs in the lower back happen.'
      : 'A vertebra of the lower back. These are the largest vertebrae, because they carry the weight of the whole upper body.');
}
bone('sacrum', 'sacrum', 'Sacrum and coccyx', ['sacrum', 'coccyx', 'tailbone', 'tail bone', 'sacrum and tailbone'],
  'A wedge of fused vertebrae that locks the spine into the pelvis. The small tailbone (coccyx) at its tip is part of the same piece in this model. Coccyx is Greek for cuckoo: its shape was likened to the bird’s beak.', { short: 'Sacrum' });

// Chest
bone('manubrium', 'manubrium', 'Manubrium', ['manubrium of sternum', 'manubrium sterni'],
  'The top part of the breastbone. The collarbones and the first pair of ribs join it; the notch at the base of your throat is its upper edge. Its name is Latin for handle: the breastbone was likened to a sword, with this part as the hilt.');
bone('body of sternum', 'sternum-body', 'Body of the sternum', ['body of sternum', 'sternum body', 'sternal body', 'sternum', 'breastbone', 'breast bone', 'gladiolus'],
  'The long middle part of the breastbone. Ribs two to seven join it through their cartilages, and it shields the heart. The ridge you can feel where it meets the manubrium is where the second rib joins.', { short: 'Sternum' });
bone('xiphoid process', 'xiphoid', 'Xiphoid process', ['xiphoid', 'xiphisternum', 'xyphoid process', 'xyphoid'],
  'The small tip of the breastbone. It is cartilage in the young and turns to bone in adults; the diaphragm and abdominal muscles attach to it. Its name means sword-shaped in Greek.');
for (let n = 1; n <= 12; n++) {
  bone(`${ORD[n - 1]} rib`, 'rib' + n, `${NTH[n - 1]} rib`, [`rib ${n}`],
    n === 1 ? 'The shortest, flattest and most curved rib. It is a true rib, joined to the top of the breastbone, and the main vessels to the arm cross over it.'
      : n <= 7 ? 'A true rib: its own cartilage joins it to the breastbone. With the others it cages the heart and lungs and lifts with every breath.'
        : n <= 10 ? 'A false rib: its cartilage joins the cartilage of the rib above instead of reaching the breastbone directly.'
          : 'A floating rib: short, with a free front end that joins nothing. It guards the kidney from behind.');
}

// Shoulder and arm
bone('clavicle', 'clavicle', 'Clavicle', ['collarbone', 'collar bone'],
  'The collarbone. A strut that holds the shoulder out from the chest; it is the only bony link between the arm and the trunk. It is the first bone to start hardening before birth and one of the last to finish, in the mid-twenties.');
bone('scapula', 'scapula', 'Scapula', ['shoulder blade', 'shoulderblade'],
  'The shoulder blade. A flat triangle that glides over the back of the ribs; its shallow socket holds the head of the humerus, which gives the shoulder its wide reach. The bony point at the top of your shoulder is its acromion.');
bone('humerus', 'humerus', 'Humerus', ['upper arm bone', 'arm bone'],
  'The bone of the upper arm, from shoulder to elbow. Its ball fits the socket of the shoulder blade, and its lower end forms the hinge of the elbow. Your funny bone is the nerve that runs behind the bump on its inner side at the elbow.');
bone('radius', 'radius', 'Radius', [],
  'The forearm bone on the thumb side. It rolls around the ulna to turn the palm up or down, and it carries most of the wrist joint. Its lower end is the most often broken part of the arm, usually in a fall onto an outstretched hand.');
bone('ulna', 'ulna', 'Ulna', [],
  'The forearm bone on the little-finger side. Its hooked upper end grips the humerus to make the elbow hinge; its tip is the point of the elbow. Its lower end is the knob on the little-finger side of the back of your wrist.');

// Wrist
bone('scaphoid', 'scaphoid', 'Scaphoid', [],
  'A boat-shaped wrist bone at the base of the thumb that links the two rows of wrist bones, and the one most often broken in a fall on the hand. Blood reaches it mainly from its thumb end, so a break can starve the rest and heal slowly.');
bone('lunate', 'lunate', 'Lunate', ['semilunar'],
  'A crescent-shaped bone in the middle of the wrist. Together with the scaphoid it meets the radius to form the wrist joint. It is the wrist bone most often dislocated.');
bone('triquetral', 'triquetrum', 'Triquetrum', ['triquetral', 'triangular bone', 'pyramidal'],
  'A pyramid-shaped wrist bone on the little-finger side. The pea-sized pisiform rides on its palm side. After the scaphoid, it is the wrist bone most often broken.');
bone('pisiform', 'pisiform', 'Pisiform', [],
  'A pea-sized bone on the palm side of the wrist. It sits inside a tendon, like a tiny kneecap, and gives that muscle better leverage. You can feel it as the knob at the heel of your hand, on the little-finger side.');
bone('trapezium', 'trapezium', 'Trapezium', ['greater multangular'],
  'The wrist bone under the thumb. Its saddle-shaped joint with the first metacarpal is what lets the thumb swing across the palm. That joint is one of the commonest places for arthritis in the hand.');
bone('trapezoid', 'trapezoid', 'Trapezoid', ['lesser multangular'],
  'A small wedge-shaped wrist bone that holds the base of the index finger’s metacarpal firmly in place. Sheltered by its neighbours, it is the wrist bone least often broken.');
bone('capitate', 'capitate', 'Capitate', [],
  'The largest wrist bone, in the centre of the wrist. The hand pivots around it, and it carries the metacarpal of the middle finger. It is the first of the wrist bones to harden, in a baby’s first months.');
bone('hamate', 'hamate', 'Hamate', ['unciform'],
  'A wedge-shaped wrist bone on the little-finger side with a hook on its palm side. It carries the metacarpals of the ring and little fingers. The hook can break when a golf club, bat or racket handle presses into the palm.');

// Palm and fingers. `forms` are the ways a digit may be named in an answer.
const FINGERS = [
  { name: 'thumb', forms: ['thumb'] },
  { name: 'index finger', forms: ['index finger', 'index', 'forefinger', 'pointer finger'] },
  { name: 'middle finger', forms: ['middle finger', 'long finger'] },
  { name: 'ring finger', forms: ['ring finger', 'ring'] },
  { name: 'little finger', forms: ['little finger', 'little', 'pinky', 'pinkie', 'pinky finger', 'small finger'] },
];
const TOES = [
  { name: 'big toe', forms: ['big toe', 'great toe', 'hallux', 'first toe', 'toe 1'] },
  { name: 'second toe', forms: ['second toe', 'toe 2'] },
  { name: 'third toe', forms: ['third toe', 'toe 3'] },
  { name: 'fourth toe', forms: ['fourth toe', 'toe 4'] },
  { name: 'little toe', forms: ['little toe', 'fifth toe', 'toe 5', 'pinky toe', 'small toe'] },
];
const digitAliases = (kind, n, forms) => [
  `${kind} ${n}`, `${NTH[n - 1]} ${kind}`,
  ...forms.flatMap((f) => [`${kind} ${f}`, `${f} ${kind}`]),
];
FINGERS.forEach((d, i) => {
  const n = i + 1;
  bone(`${ORD[i]} metacarpal bone`, 'mc' + n, `${NTH[i]} metacarpal`, digitAliases('metacarpal', n, d.forms),
    n === 1 ? 'The palm bone of the thumb. Shorter and much more mobile than the others, it lets the thumb swing across to meet the fingers.'
      : `The palm bone that leads to the ${d.name}. Its rounded head is the knuckle of that finger.`);
  for (const row of ['proximal', 'middle', 'distal']) {
    if (n === 1 && row === 'middle') continue; // the thumb has two bones
    const blurb = n === 1
      ? (row === 'proximal' ? 'The first of the thumb’s two bones. Unlike the fingers, the thumb has no middle phalanx. Skier’s thumb is a torn ligament at its base, from a fall that wrenches the thumb outward.'
        : 'The tip bone of the thumb. Its broad end supports the pad and the nail.')
      : row === 'proximal' ? `The first bone of the ${d.name}, between the knuckle and the first joint.`
        : row === 'middle' ? `The middle bone of the ${d.name}, between its two joints.`
          : `The tip bone of the ${d.name}. Its flattened end supports the fingertip pad and the nail.`;
    bone(`${row} phalanx of ${d.name}`, 'h' + row[0] + n, `${cap(row)} phalanx of the ${d.name}`,
      [...digitAliases(`${row} phalanx`, n, d.forms), ...d.forms.map((f) => `${row} ${f} phalanx`)], blurb, { short: `${cap(row)} phalanx` });
  }
});

// Pelvis and leg
bone('hip bone', 'hip', 'Hip bone', ['pelvis', 'pelvic bone', 'coxal bone', 'os coxae', 'coxa', 'innominate bone'],
  'Half of the pelvis, fused from the ilium, ischium and pubis. It passes the weight of the trunk to the leg, and its deep socket holds the head of the femur. You sit on the ischium; the rim at your waist is the ilium.');
bone('femur', 'femur', 'Femur', ['thigh bone', 'thighbone'],
  'The thigh bone, the longest and strongest bone in the body. Its ball sits in the hip socket and its lower end forms the top of the knee. A broken hip is a break of its upper end, through the neck below the ball or a little lower down.');
bone('patella', 'patella', 'Patella', ['kneecap', 'knee cap'],
  'The kneecap, the largest sesamoid bone in the body. It sits inside the tendon of the thigh muscles, shields the knee and gives those muscles better leverage. A baby’s kneecap is cartilage; it begins to turn to bone between the ages of three and six.');
bone('tibia', 'tibia', 'Tibia', ['shin bone', 'shinbone', 'shin'],
  'The shin bone, the weight-bearing bone of the lower leg, from knee to ankle. The bump on the inside of your ankle is its lower end. It is the second-longest bone in the body, and its front edge lies just under the skin of the shin.');
bone('fibula', 'fibula', 'Fibula', ['calf bone'],
  'The slender bone on the outside of the lower leg. It bears little weight, but muscles attach along it and its lower end is the outer bump of the ankle. Surgeons can take a length of it to rebuild other bones, such as the jaw.');

// Foot
bone('talus', 'talus', 'Talus', ['ankle bone', 'anklebone', 'astragalus'],
  'The ankle bone. It sits between the leg and the heel and passes the whole weight of the body on to the foot, yet no muscle attaches to it. In ancient times the tali of sheep and goats were used as dice.');
bone('calcaneus', 'calcaneus', 'Calcaneus', ['heel bone', 'heelbone', 'heel', 'calcaneum'],
  'The heel bone, the largest bone of the foot. It takes the first impact of each step, and the Achilles tendon pulls on its back. Of the tarsal bones it is the one most often broken, usually in a fall from a height onto the feet.');
bone('navicular bone of foot', 'navicular', 'Navicular', ['navicular bone of the foot', 'navicular of the foot', 'foot navicular'],
  'A boat-shaped bone on the inner side of the foot, in front of the talus. It sits at the top of the foot’s inner arch. You can feel it as a bump on the inner side of your foot, a little in front of the ankle.');
bone('medial cuneiform bone', 'cuneiform1', 'Medial cuneiform', ['first cuneiform', 'inner cuneiform', 'internal cuneiform', 'cuneiform 1'],
  'The largest of three wedge-shaped bones in the middle of the foot. It carries the metatarsal of the big toe and supports the inner arch. Cuneiform, from the Latin cuneus, a wedge, is also the name of the wedge-shaped writing of ancient Mesopotamia.');
bone('intermediate cuneiform bone', 'cuneiform2', 'Intermediate cuneiform', ['second cuneiform', 'middle cuneiform', 'cuneiform 2'],
  'The smallest of the three wedge bones. The base of the second metatarsal is locked in beside it, which stiffens the middle of the foot. Tearing this lock apart is called a Lisfranc injury, after a surgeon in Napoleon’s army.');
bone('lateral cuneiform bone', 'cuneiform3', 'Lateral cuneiform', ['third cuneiform', 'outer cuneiform', 'external cuneiform', 'cuneiform 3'],
  'The outermost of the three wedge bones, between the navicular and the third metatarsal, with the cuboid on its outer side.');
bone('cuboid bone', 'cuboid', 'Cuboid', [],
  'A cube-like bone on the outer side of the foot, between the heel bone and the fourth and fifth metatarsals. It steadies the outer edge of the foot. A tendon from the outer side of the leg runs in a groove under it on its way across the sole.');
TOES.forEach((d, i) => {
  const n = i + 1;
  bone(`${ORD[i]} metatarsal bone`, 'mt' + n, `${NTH[i]} metatarsal`, digitAliases('metatarsal', n, d.forms),
    n === 1 ? 'The shortest and thickest of the long bones of the forefoot, leading to the big toe. It takes much of the load when you push off. A bunion is the bump that forms at its head when the big toe slants toward the others.'
      : n === 5 ? 'The long bone of the forefoot that leads to the little toe. The bump halfway along the outer edge of your foot is its base.'
        : `The long bone of the forefoot that leads to the ${d.name}. The heads of the metatarsals form the ball of the foot.`);
  for (const row of ['proximal', 'middle', 'distal']) {
    if (n === 1 && row === 'middle') continue; // the big toe has two bones
    const blurb = n === 1
      ? (row === 'proximal' ? 'The first of the big toe’s two bones. Like the thumb, the big toe has no middle phalanx. Turf toe is a sprain of the joint at its base, from bending the toe too far back.'
        : 'The tip bone of the big toe. It takes the final push of every step.')
      : row === 'proximal' ? `The first bone of the ${d.name}, joined to its metatarsal at the ball of the foot.`
        : row === 'middle' ? `The short middle bone of the ${d.name}.`
          : `The tip bone of the ${d.name}, under the nail.`;
    bone(`${row} phalanx of ${d.name}`, 'f' + row[0] + n, `${cap(row)} phalanx of the ${d.name}`,
      [...digitAliases(`${row} phalanx`, n, d.forms), ...d.forms.map((f) => `${row} ${f} phalanx`)], blurb, { short: `${cap(row)} phalanx` });
  }
});
bone('sesamoid bone of foot', 'sesamoid', 'Sesamoid bones of the big toe', ['sesamoid', 'sesamoid bones', 'sesamoid bone of the foot', 'sesamoids of the foot', 'hallux sesamoids'],
  'Pea-sized bones under the joint at the base of the big toe, set inside a tendon. They act as pulleys and take load when you push off. Their name means like a sesame seed, after their shape.', { plural: true, short: 'Sesamoids' });

// ---------------------------------------------------------------- the main set
// A string is a bone asked on its own; an object is a group, with the bones it takes in.
const cervical = (b) => b === 'atlas' || b === 'axis' || / cervical vertebra$/.test(b);
const handPhalanx = (b) => / phalanx of /.test(b) && /(finger|thumb)$/.test(b);
const footPhalanx = (b) => / phalanx of /.test(b) && /toe$/.test(b);
const WRIST = ['scaphoid', 'lunate', 'triquetral', 'pisiform', 'trapezium', 'trapezoid', 'capitate', 'hamate'];
const ANKLE = ['talus', 'calcaneus', 'navicular bone of foot', 'medial cuneiform bone', 'intermediate cuneiform bone', 'lateral cuneiform bone', 'cuboid bone'];
const MAIN = [
  'frontal bone', 'parietal bone', 'temporal bone', 'occipital bone', 'zygomatic bone', 'nasal bone', 'maxilla', 'mandible',
  { id: 'cervical', name: 'Cervical vertebrae', also: ['cervical vertebra', 'cervical spine', 'neck vertebrae', 'cervicals', 'neck'], has: cervical,
    blurb: 'The vertebrae of the neck, C1 to C7. They are the smallest and most mobile; they hold up the head and let it turn and nod. Almost every mammal, even the giraffe, has the same number.' },
  { id: 'thoracic', name: 'Thoracic vertebrae', also: ['thoracic vertebra', 'thoracic spine', 'chest vertebrae', 'dorsal vertebrae', 'thoracics'], has: (b) => / thoracic vertebra$/.test(b),
    blurb: 'The vertebrae of the chest, T1 to T12. Each carries a pair of ribs, so this part of the spine moves the least. Its backward curve is present at birth; the neck and lower back curves form later.' },
  { id: 'lumbar', name: 'Lumbar vertebrae', also: ['lumbar vertebra', 'lumbar spine', 'lower back vertebrae', 'lumbars'], has: (b) => / lumbar vertebra$/.test(b),
    blurb: 'The vertebrae of the lower back, L1 to L5. They are the largest, because they carry the weight of the whole upper body. Slipped discs happen here more than anywhere else in the spine.' },
  'sacrum',
  { id: 'sternum', name: 'Sternum', single: true, also: ['breastbone', 'breast bone'], has: (b) => ['manubrium', 'body of sternum', 'xiphoid process'].includes(b),
    blurb: 'The breastbone, a flat bone in the middle of the chest: the manubrium, the body and the xiphoid process. The ribs join it through cartilage, and it shields the heart. In CPR, the chest is pressed down on its lower half.' },
  { id: 'ribs', name: 'Ribs', also: ['rib', 'rib cage', 'ribcage', 'costae'], has: (b) => / rib$/.test(b),
    blurb: 'Curved bones that cage the heart and lungs and move with each breath. The true ribs reach the breastbone on their own cartilage, the ones below join through the rib above, and the floating ribs at the bottom not at all.' },
  'clavicle', 'scapula', 'humerus', 'radius', 'ulna',
  { id: 'carpals', name: 'Carpals', also: ['carpal bones', 'carpal', 'wrist bones', 'wrist', 'carpus'], has: (b) => WRIST.includes(b),
    blurb: 'The small bones of the wrist, in two rows. They slide against each other so the hand can bend and tilt in every direction. On the palm side they form the carpal tunnel, where a squeezed nerve causes carpal tunnel syndrome.' },
  { id: 'metacarpals', name: 'Metacarpals', also: ['metacarpal bones', 'metacarpal', 'metacarpus', 'palm bones', 'palm'], has: (b) => / metacarpal bone$/.test(b),
    blurb: 'The bones of the palm, one leading to each digit. Their rounded heads are the knuckles. A punch that lands badly often breaks the little finger’s metacarpal, the boxer’s fracture.' },
  { id: 'hand-phalanges', name: 'Phalanges of the hand', short: 'Phalanges', also: ['phalanges', 'phalanx', 'finger bones', 'fingers', 'finger', 'hand phalanges', 'phalanges of the fingers', 'digits'], has: handPhalanx,
    blurb: 'The bones of the fingers and thumb, named proximal, middle and distal from the knuckle out; the thumb has no middle one. Phalanx is Greek for a row of soldiers in battle order.' },
  'hip bone', 'femur', 'patella', 'tibia', 'fibula',
  { id: 'tarsals', name: 'Tarsals', also: ['tarsal bones', 'tarsal', 'tarsus', 'ankle bones', 'ankle'], has: (b) => ANKLE.includes(b),
    blurb: 'The bones of the ankle, the heel and the back half of the foot. They carry the weight of the body and build the arches of the foot. Only the talus joins the leg bones, and the heel bone is the largest.' },
  { id: 'metatarsals', name: 'Metatarsals', also: ['metatarsal bones', 'metatarsal', 'metatarsus', 'forefoot bones'], has: (b) => / metatarsal bone$/.test(b),
    blurb: 'The long bones of the forefoot, one leading to each toe. Their heads form the ball of the foot. Long marches can give them stress fractures, once called march fractures after the soldiers who got them.' },
  { id: 'foot-phalanges', name: 'Phalanges of the foot', short: 'Phalanges', also: ['phalanges', 'phalanx', 'toe bones', 'toes', 'toe', 'foot phalanges', 'phalanges of the toes', 'digits'], has: footPhalanx,
    blurb: 'The bones of the toes. They help with balance and with the push-off of each step. In many people the last two bones of the little toe are fused into one.' },
];

// The figures shown beside an item's name in Learn and after an answer (`stats`, see showFigures
// in src/engine.js), by item id: [label, value]: sizes and lengths stand beside the name as
// numbers and not in the text. Standard adult values, rounded as textbooks give them.
const STATS = {
  maxilla: [['Adult teeth', '16'], ['Baby teeth', '10']],
  mandible: [['Adult teeth', '16'], ['Baby teeth', '10']],
  cervical: [['Vertebrae', '7']],
  thoracic: [['Vertebrae', '12']],
  lumbar: [['Vertebrae', '5']],
  sacrum: [['Sacral vertebrae', '5'], ['Coccyx bones', '3–5']],
  sternum: [['Parts', '3']],
  ribs: [['Pairs', '12'], ['True ribs', '7 pairs'], ['Floating ribs', '2 pairs']],
  carpals: [['Bones', '8']],
  metacarpals: [['Bones', '5']],
  'hand-phalanges': [['Bones', '14'], ['Each finger', '3'], ['Thumb', '2']],
  hip: [['Fused bones', '3']],
  femur: [['Length', 'About 45 cm']], // on average 47 cm in men and 43 cm in women: Simon et al. 2023
  tarsals: [['Bones', '7']],
  metatarsals: [['Bones', '5']],
  'foot-phalanges': [['Bones', '14'], ['Other toes', '3'], ['Big toe', '2']],
  sesamoid: [['Bones', '2']],
};
// An item's figures, for the item or for the panel of a part left out of the set: { stats } or {}.
export const figures = (table, id) => (table[id] ? { stats: table[id].map(([label, value]) => ({ label, value })) } : {});

// "the femur", "the C3 vertebra", "the ribs"
const inText = (name) => 'the ' + (/^[A-Z]\d/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1));
const item = (d, has) => ({
  id: d.id, name: d.name, short: d.short || d.name, the: inText(d.name), plural: !!d.plural, blurb: d.blurb, ...figures(STATS, d.id),
  aliases: [...new Set([d.name, ...d.also].map(norm).filter(Boolean))],
  has, // (base) => is this mesh part of the item
});

// The items of a set, in body order. fine: every bone on its own.
export function itemsFor(fine) {
  if (fine) return Object.entries(BONES).map(([base, d]) => item(d, (b) => b === base));
  return MAIN.map((m) => (typeof m === 'string'
    ? item(BONES[m], (b) => b === m)
    : item({ ...m, plural: !m.single }, m.has)));
}

// ---------------------------------------------------------------- what is shown but not asked
const numbered = (base) => {
  const i = ORD.findIndex((w) => base.startsWith(w + ' '));
  return i < 0 ? cap(base) : NTH[i] + base.slice(ORD[i].length);
};
const TEETH = [
  ['incisor', 'A front tooth with a straight edge for cutting food.'],
  ['canine', 'The pointed tooth, for gripping and tearing food.'],
  ['premolar', 'A tooth with two points, between the canine and the molars, for crushing food.'],
  ['molar', 'A broad back tooth for grinding food.'],
];
// Name and blurb of a mesh that is not an item of the game being played. `part` is its record
// from skeleton.json; `fine` the set being played.
// How a muscle or bone left out of the main set says so when tapped, in the panel and in a line
// (with only a sentence at the end of the blurb, such a muscle looked like one that was not
// working).
// The tag says it in the panel; `why` is for the one line in Name it and Find it.
export const LEFT_OUT = (what) => ({
  tag: 'Not in this set',
  why: `Only in the Every ${what} set`,
});

export function describe(part, fine) {
  if (part.kind === 'tooth') {
    const [kind, blurb] = TEETH.find(([k]) => part.base.includes(k)) || ['tooth', ''];
    const name = cap(part.base.replace(' secondary', '').replace(' tooth', ''));
    return { name: name.includes(kind) ? name : 'Tooth', blurb: `${blurb} Its enamel is harder than bone, but unlike bone it cannot heal.`.trim(), why: 'A tooth, not a bone' };
  }
  if (part.kind === 'cartilage') {
    return /disk/.test(part.base)
      ? { name: 'Intervertebral disc', blurb: 'A cushion of cartilage with a soft centre, between two vertebrae. It absorbs shock and lets the spine bend.', why: 'Cartilage, not a bone' }
      : { name: numbered(part.base), blurb: 'A bar of flexible cartilage that joins a rib to the breastbone and lets the chest spring outward with each breath.', why: 'Cartilage, not a bone' };
  }
  const d = BONES[part.base];
  return fine ? { name: d.name, blurb: d.blurb, why: 'Not in this game' } : { name: d.name, blurb: d.blurb, ...figures(STATS, d.id), ...LEFT_OUT('bone') };
}
