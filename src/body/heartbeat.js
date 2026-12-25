// The heart's beat in time, for the opened heart (motion.js moves its parts by it): how much of each
// of the shapes in public/inside-heart.json (build/build-beat.mjs) there is at every moment.
//
// A beat starts here where the ventricles begin to contract, the shape the data has, with all
// four valves shut:
//   squeeze   all valves shut, the pressure rises
//   eject     the outlet valves open; two thirds of the blood leave in the first half
//   relax     all valves shut again, the pressure falls
//   fill      the inlet valves open and the ventricles spring back, filling fast
//   rest      hardly any flow (gone when the heart beats fast)
//   atria     the atria contract and top the ventricles up
// How long each lasts goes by the rate, as measured: the faster the heart, the shorter above all
// the rest between the beats. In ms, `r` beats a minute: from the ventricles' electrical signal to the opening of the aortic valve
// 131 - 0.4 r and the ejection 413 - 1.7 r (Weissler's lines for men; Lewis and others 1977, Circulation 56:146); the fast filling
// and the atria's beat 18 and 16% shorter when the rate doubles (Chung, Karamanoglu and Kovács
// 2004); the aortic valve opens in 29 ms and shuts in 42 (Handke and others 2003 and later MRI).
// More in the README, "Inside data".
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// How far a flow that rises as x^a and falls as (1 - x)^b has come at x, from 0 to 1.
function flow(a, b) {
  const N = 64, sum = new Float64Array(N + 1);
  for (let i = 0; i < N; i++) { const x = (i + 0.5) / N; sum[i + 1] = sum[i] + x ** a * (1 - x) ** b; }
  return (x) => { const t = clamp01(x) * N, i = Math.min(N - 1, Math.floor(t)); return mix(sum[i], sum[i + 1], t - i) / sum[N]; };
}
const ejected = flow(0.9, 1.7), filled = flow(0.9, 1.9), topped = flow(1.2, 1.2);

// The blood (flow.js). A ventricle holds least when it is quite contracted, and the last of its filling is the
// atria's: so its volume goes by the same shares as its shape, a stroke for the whole contraction and KICK of
// one for the last filling (what the left ventricle's shape lacks then: 13 of its 49 mL). The amounts, mL, are
// an adult's usual ones and not this heart's own, which is smaller (its left ventricle holds 89 mL): the
// stroke, the same on both sides, as in life, and what the chambers hold when they are fullest (ventricles)
// or emptiest (atria).
const STROKE = 70, KICK = 0.27, FULL = { lv: 130, rv: 150 }, LEAST = { la: 24, ra: 28 };
// Of a beat's blood, how much has come through the inlet valves since the beat began.
const through = (T, t) => { const f = filled((t - T.open) / T.fill); return f * (1 - KICK * (1 - topped((t - T.kick) / T.atria))); };

const times = new Map(); // by rate
function timesOf(r) {
  if (times.has(r)) return times.get(r);
  const beat = 60000 / r;
  const squeeze = Math.max(18, 131 - 0.4 * r - 53); // (the muscle starts some 53 ms after the signal)
  const eject = 413 - 1.7 * r;
  const relax = 75 * Math.min(1, Math.sqrt(beat / 857));
  const open = squeeze + eject + relax; // the inlet valves open
  const room = beat - open;
  const fill = Math.min(room, 240 * (70 / r) ** 0.286), atria = Math.min(room, 130 * (70 / r) ** 0.25);
  const t = { beat, squeeze, eject, relax, open, shut: squeeze + eject, fill, atria, kick: beat - atria, quick: Math.min(1, eject / 294) };
  // Where the parts of the beat begin, for `marks`.
  t.marks = [0, squeeze, t.shut, open, Math.min(open + fill, t.kick), t.kick, beat];
  // (the atria are emptiest where the blood coming in falls furthest behind what has gone on through the inlet valves)
  t.least = 0;
  for (let i = 0; i <= 240; i++) t.least = Math.min(t.least, i / 240 - through(t, (i / 240) * beat));
  times.set(r, t);
  return t;
}

export const heartbeat = {
  word: 'beat',
  // `rate`: beats a minute, `slow`: how many times slower than life it is shown.
  speeds: [
    { id: 'slow8', rate: 70, slow: 8, label: '8× slower', sub: 'slow motion' },
    { id: 'slow3', rate: 70, slow: 3, label: '3× slower', sub: 'slow motion' },
    { id: 'rest', rate: 70, slow: 1, label: '70 bpm', sub: 'at rest' },
    { id: 'brisk', rate: 110, slow: 1, label: '110 bpm', sub: 'brisk walk' },
    { id: 'hard', rate: 160, slow: 1, label: '160 bpm', sub: 'hard run' },
  ],
  first: 'rest',
  cycle: (rate) => timesOf(rate).beat, // ms
  marks: (rate) => timesOf(rate).marks.map((x) => x / timesOf(rate).beat),
  // `phase`: how far through the beat, 0 to 1. Gives the share of each shape.
  shares(phase, rate) {
    const T = timesOf(rate), t = phase * T.beat, q = T.quick;
    const e = ejected((t - T.squeeze) / T.eject), f = filled((t - T.open) / T.fill), a = topped((t - T.kick) / T.atria);
    // The twist grows with the ejection and comes undone early: two fifths of it before the inlet valves open.
    const back = 0.4 * smooth(T.shut, T.open, t) + 0.6 * smooth(0, 0.6, (t - T.open) / T.fill);
    // An inlet valve: wide open in the fast filling, half shut at rest, open again for the atria's beat.
    const inlet = (from, to) => smooth(from, from + 45 * q, t) * (1 - smooth(to - 55 * q, to, t)) * mix(0.5, 1, Math.max(1 - smooth(0.35, 0.95, (t - T.open) / T.fill), 0.85 * smooth(T.kick - 25 * q, T.kick + 45 * q, t)));
    // An outlet valve: opens at once, gives way a little as the flow falls, then shuts quickly.
    const outlet = (from, to) => smooth(from, from + 29 * q, t) * mix(1, 0.8, smooth(from + 29 * q, to - 42 * q, t)) * (1 - smooth(to - 42 * q, to, t));
    // The great arteries' swelling: up with the ejection, then slowly down until the next.
    const top = T.squeeze + 0.4 * T.eject, low = Math.exp(-(T.beat - top) / (0.55 * T.beat));
    const swell = t < T.squeeze ? 0 : t < top ? smooth(T.squeeze, top, t) : Math.max(0, (Math.exp(-(t - top) / (0.55 * T.beat)) - low) / (1 - low));
    return {
      contract: e * (1 - f), twist: e * (1 - back), fill: f * (1 - a),
      mitral: inlet(T.open, T.beat - 12 * q), tricuspid: inlet(T.open - 12 * q, T.beat),
      aortic: outlet(T.squeeze, T.shut), pulmonary: outlet(T.squeeze - 12 * q, T.shut + 25 * q),
      aorta: swell, trunk: swell,
    };
  },
  // The blood: how much leaves each ventricle in a beat, and how much each chamber holds at a moment of it, mL.
  // It comes in from the veins evenly, all through the beat; what the atria hold is what has come in and not yet gone on.
  stroke: STROKE,
  most: { lv: FULL.lv, rv: FULL.rv, la: LEAST.la + STROKE, ra: LEAST.ra + STROKE },
  volumes(phase, rate) {
    const T = timesOf(rate), t = phase * T.beat, out = STROKE * ejected((t - T.squeeze) / T.eject), on = STROKE * through(T, t), waiting = STROKE * (phase - T.least) - on;
    return { lv: FULL.lv - out + on, rv: FULL.rv - out + on, la: LEAST.la + waiting, ra: LEAST.ra + waiting };
  },
  // The parts of a beat, in the order of `marks`: a name and what the valves do.
  moments: [
    ['Squeeze', 'all four valves shut'],
    ['Eject', 'aortic and pulmonary valves open'],
    ['Relax', 'all four valves shut'],
    ['Fill', 'mitral and tricuspid valves open'],
    ['Rest', 'hardly any flow'],
    ['Atria', 'the atria top the ventricles up'],
  ],
};
