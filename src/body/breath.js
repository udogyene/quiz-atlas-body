// The breath in time, for the alveoli close up (breathing.js moves them by it; motion.js keeps the clock): how full
// the lungs are at every moment, and how far the air has come.
//
// A breath starts here where the air begins to come in:
//   in      the chest widens, the air flows in, quickest halfway
//   out     it springs back by itself: quick at first, then ever slower (in a hard run the muscles press as well)
//   pause   nothing flows, at rest; gone when one breathes fast
//
// The amounts are an adult's usual ones, in litres (West, Respiratory Physiology): at rest some 12 breaths a minute
// of 0.5, with 2.4 in the lungs before each; in a brisk walk some 20 of 1.2; in a hard run some 40 of 2.3, breathed
// out further, to 2.1. The lungs' tissue widens evenly in every direction, so an alveolus gets wider by the cube
// root of that: 6% at rest, 14% in the walk, 28% in the run.
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const RATES = {
  12: { air: 0.5, left: 2.4, marks: [0, 0.36, 0.84, 1] },
  20: { air: 1.2, left: 2.4, marks: [0, 0.42, 0.95, 1] },
  40: { air: 2.3, left: 2.1, marks: [0, 0.47, 0.995, 1] },
};
// The colours of what runs: air on its way in and out, and red cells poor and rich in oxygen (the textbooks' blue and red).
export const AIR = { fresh: 0x9be7ff, used: 0xb9b2a6, poor: 0x2b45c8, rich: 0xe3241b };
const smooth = (t) => t * t * (3 - 2 * t);

// How much of the breath's air is in, 0 to 1, at a place in it.
function filled(phase, rate) {
  const [, out, pause] = RATES[rate].marks, p = ((phase % 1) + 1) % 1;
  if (p < out) return smooth(p / out);
  const x = clamp01((p - out) / (pause - out));
  return 1 - smooth(1 - (1 - x) ** 1.45); // (most of it leaves in the first half)
}

export const breath = {
  word: 'breath',
  // `rate`: breaths a minute, `slow`: how many times slower than life it is shown.
  speeds: [
    { id: 'slow3', rate: 12, slow: 3, label: '3× slower', sub: 'slow motion' },
    { id: 'rest', rate: 12, slow: 1, label: '12 a min', sub: 'at rest' },
    { id: 'brisk', rate: 20, slow: 1, label: '20 a min', sub: 'brisk walk' },
    { id: 'hard', rate: 40, slow: 1, label: '40 a min', sub: 'hard run' },
  ],
  first: 'rest',
  cycle: (rate) => 60000 / rate,
  marks: (rate) => RATES[rate].marks,
  // What the strip says of each part of it.
  moments: [
    ['In', 'the alveoli widen, fresh air comes'],
    ['Out', 'they shrink back, used air leaves'],
    ['Pause', 'the air rests, the blood runs on'],
  ],
  filled,
  // How much wider the lungs' tissue is than before the breath (0.06: by 6%).
  wider: (phase, rate) => { const { air, left } = RATES[rate]; return Math.cbrt(1 + (air * filled(phase, rate)) / left) - 1; },
  // Which way the air flows and how fast: above 0 in, below 0 out, about 1 at its quickest at rest.
  flows: (phase, rate) => (filled(phase + 0.004, rate) - filled(phase - 0.004, rate)) / 0.032,
  // How far the arrowheads drift with a breath, against one at rest (drawn, not measured: by the root of the air).
  drift: (rate) => Math.sqrt(RATES[rate].air / RATES[12].air),
};
