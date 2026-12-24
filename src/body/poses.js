// The poses the body can take, written the way a teacher would call them out: where the pelvis
// faces, how the spine bends, where each limb points. src/body/rig.js turns each into a turn for
// every joint; tests/poses.cjs checks every joint against how far a body can go (LIMITS there).
//
// Directions are [x, y, z] in the room: x to the body's left as it stands at the start, y up, z
// the way it faces at the start. Angles are in degrees.
//
//   pelvis  { pitch: bowing forward, lean: to the left, turn: to the left }
//   spine   { flex: bending forward (negative: back), side: to the left, twist: to the left },
//           shared out over the 17 vertebrae from the pelvis to the neck
//   neck    the same, over the neck's vertebrae and the head
//   armL/R  { upper: where the upper arm points, fore: where the forearm points (or elbow: its
//             bend), or to: where the wrist goes, with bend: which way the elbow points
//             (`to` is a place in the standing body's frame, [x, y, z] in metres with the floor
//             at 0, or a joint and a step from it: { joint: 'footL', plus: [x, y, z] }),
//             swing: 'front' for an arm raised overhead by way of the front,
//             twist: the upper arm turned outward about its length,
//             pron: the forearm turned palm-back from facing forward, wrist: { flex, dev },
//             or palm + fingers: where the palm faces and the fingers point,
//             clav: { up, fwd }, scap: { up, tilt }: the shoulder girdle, when the rule that it
//             follows the arm is not enough }
//   legL/R  { thigh: where the thigh points, shin: where the shin points (or knee: its bend),
//             or to: where the ankle goes, with bend: which way the knee points,
//             twist: the thigh turned outward (when the leg is straight),
//             foot: 'flat' on the floor, or { sole: where the sole faces, dir: heel to toes },
//             or { flex: toes up, inv: sole to the midline }, toes: bent up, or 'flat' }
//   plant   on an arm or a leg: true to have it tipped up or down from the directions given until
//           it rests on the floor, level with the lowest of the rest of the body
//   view    { yaw }: where the camera goes to see it, degrees round to the body's left
//
// Left out on purpose: the fingers stay as they are, and so do the toes among themselves.
export const POSES = [
  {
    id: 'mountain', name: 'Mountain', sanskrit: 'Tāḍāsana',
    armL: { upper: [0.07, -1, 0.02], elbow: 4, pron: 80 },
    armR: { upper: [-0.07, -1, 0.02], elbow: 4, pron: 80 },
    legL: { thigh: [-0.07, -1, -0.06], foot: 'flat', twist: -6 },
    legR: { thigh: [0.07, -1, -0.06], foot: 'flat', twist: -6 },
    view: { yaw: 0 },
  },
  {
    id: 'tree', name: 'Tree', sanskrit: 'Vṛkṣāsana',
    legL: { thigh: [-0.185, -1, -0.045], foot: 'flat' }, // (leaning till the body's weight is over the foot)
    legR: { to: [-0.095, 0.64, 0.0], bend: [-1, -0.25, 0.75], foot: { sole: [1, 0.05, 0], dir: [0.15, -1, 0.1] } },
    armL: { to: [0.035, 1.16, 0.2], bend: [0.7, -0.7, 0.1], palm: [-1, 0, 0], fingers: [-0.05, 1, 0.25] },
    armR: { to: [-0.035, 1.16, 0.2], bend: [-0.7, -0.7, 0.1], palm: [1, 0, 0], fingers: [0.05, 1, 0.25] },
    view: { yaw: 0 },
  },
  {
    id: 'warrior1', name: 'Warrior I', sanskrit: 'Vīrabhadrāsana I',
    pelvis: { pitch: 4 },
    spine: { flex: -16 },
    neck: { flex: -12 },
    armL: { upper: [0.1, 1, 0.02], swing: 'front', twist: -45, elbow: 3, pron: 45 },
    armR: { upper: [-0.1, 1, 0.02], swing: 'front', twist: -45, elbow: 3, pron: 45 },
    legL: { thigh: [0.03, -0.37, 0.93], shin: [0, -1, 0.03], foot: 'flat' },
    legR: { thigh: [-0.06, -0.7, -0.71], knee: 0, twist: 35, foot: 'flat', plant: true },
    view: { yaw: 65 },
  },
  {
    id: 'warrior2', name: 'Warrior II', sanskrit: 'Vīrabhadrāsana II',
    pelvis: { turn: 28 },
    spine: { twist: -25 },
    neck: { twist: 70 },
    armL: { upper: [1, 0, 0], elbow: 0, pron: 90 },
    armR: { upper: [-1, 0, 0], elbow: 0, pron: 90 },
    legL: { thigh: [0.93, -0.33, 0.14], shin: [0.02, -1, 0], foot: 'flat' },
    legR: { thigh: [-0.72, -0.69, -0.05], knee: 0, twist: -10, foot: 'flat', plant: true },
    view: { yaw: 0 },
  },
  {
    id: 'triangle', name: 'Triangle', sanskrit: 'Trikoṇāsana',
    pelvis: { lean: 42, turn: 22 },
    spine: { side: 22, twist: -20 },
    neck: { twist: -60, side: -10 },
    // (The feet a little behind the hips, so that the weight is over them.)
    legL: { thigh: [0.6, -0.8, -0.025], knee: 0, twist: 58, foot: 'flat' },
    legR: { thigh: [-0.6, -0.8, -0.085], knee: 0, twist: -8, foot: 'flat', plant: true },
    armL: { to: { joint: 'footL', plus: [-0.03, 0.2, 0.09] }, bend: [0.3, 0.2, -1], pron: 60 },
    armR: { upper: [-0.03, 1, 0], elbow: 0, pron: 60 },
    view: { yaw: 0 },
  },
  {
    id: 'chair', name: 'Chair', sanskrit: 'Utkaṭāsana',
    pelvis: { pitch: 34 },
    spine: { flex: -12 },
    neck: { flex: -14 },
    armL: { upper: [0.09, 0.84, 0.54], swing: 'front', twist: -45, elbow: 3, pron: 45 },
    armR: { upper: [-0.09, 0.84, 0.54], swing: 'front', twist: -45, elbow: 3, pron: 45 },
    legL: { thigh: [-0.04, -0.5, 0.87], shin: [0, -0.9, -0.43], foot: 'flat' },
    legR: { thigh: [0.04, -0.5, 0.87], shin: [0, -0.9, -0.43], foot: 'flat' },
    view: { yaw: 70 },
  },
  {
    id: 'downdog', name: 'Downward-Facing Dog', sanskrit: 'Adho Mukha Śvānāsana',
    pelvis: { pitch: 128 },
    spine: { flex: -4 },
    neck: { flex: 8 },
    legL: { thigh: [0, -0.87, -0.5], knee: 0, foot: 'flat' },
    legR: { thigh: [0, -0.87, -0.5], knee: 0, foot: 'flat' },
    armL: { upper: [0.06, -0.62, 0.78], swing: 'front', twist: -40, elbow: 2, palm: [0, -1, 0], fingers: [0.1, 0, 1], plant: true },
    armR: { upper: [-0.06, -0.62, 0.78], swing: 'front', twist: -40, elbow: 2, palm: [0, -1, 0], fingers: [-0.1, 0, 1], plant: true },
    view: { yaw: 90 },
  },
  {
    id: 'cobra', name: 'Cobra', sanskrit: 'Bhujaṅgāsana',
    pelvis: { pitch: 84 },
    spine: { flex: -34 },
    neck: { flex: -30 },
    legL: { thigh: [0.02, 0.03, -1], knee: 0, foot: { flex: -66 }, toes: -22 },
    legR: { thigh: [-0.02, 0.03, -1], knee: 0, foot: { flex: -66 }, toes: -22 },
    armL: { upper: [0.12, -0.35, -0.93], fore: [0.02, -0.9, 0.42], palm: [0, -1, 0], fingers: [0, 0, 1], plant: true },
    armR: { upper: [-0.12, -0.35, -0.93], fore: [-0.02, -0.9, 0.42], palm: [0, -1, 0], fingers: [0, 0, 1], plant: true },
    view: { yaw: 90 },
  },
  {
    id: 'child', name: "Child's Pose", sanskrit: 'Bālāsana',
    pelvis: { pitch: 60 },
    spine: { flex: 63 },
    neck: { flex: 4 },
    legL: { thigh: [0.03, -0.48, 0.88], shin: [0, -0.02, -1], foot: { flex: -66 }, toes: -22 },
    legR: { thigh: [-0.03, -0.48, 0.88], shin: [0, -0.02, -1], foot: { flex: -66 }, toes: -22 },
    armL: { upper: [0.1, -0.25, 0.96], swing: 'front', twist: -40, elbow: 8, palm: [0, -1, 0], fingers: [0, 0, 1], plant: true },
    armR: { upper: [-0.1, -0.25, 0.96], swing: 'front', twist: -40, elbow: 8, palm: [0, -1, 0], fingers: [0, 0, 1], plant: true },
    view: { yaw: 90 },
  },
  {
    id: 'forwardbend', name: 'Seated Forward Bend', sanskrit: 'Paścimottānāsana',
    pelvis: { pitch: 28 },
    spine: { flex: 52 },
    neck: { flex: 5 },
    legL: { thigh: [0.01, -0.02, 1], knee: 0, foot: { flex: 5 } },
    legR: { thigh: [-0.01, -0.02, 1], knee: 0, foot: { flex: 5 } },
    armL: { to: { joint: 'footL', plus: [0.075, 0.07, -0.05] }, bend: [1, -0.4, 0], swing: 'front', palm: [-1, 0, 0], fingers: [0, -0.15, 1] },
    armR: { to: { joint: 'footR', plus: [-0.075, 0.07, -0.05] }, bend: [-1, -0.4, 0], swing: 'front', palm: [1, 0, 0], fingers: [0, -0.15, 1] },
    view: { yaw: 90 },
  },
];
