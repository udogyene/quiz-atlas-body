// A small page that shows the body by itself: the layers, a tap on a part, the poses and a look
// inside an organ. In Quiz Atlas the same scene (src/body/scene.js) is driven by the app's own
// explorer and quizzes; here `game` below stands in for them. The scene is made by the bundle
// body.js (src/body/index.js), which registers itself on window.__atlas.
const $ = (id) => document.getElementById(id);
const LAYERS = [['skeleton', 'Skeleton'], ['muscles', 'Muscles'], ['organs', 'Organs'], ['nerves', 'Nervous system']];
let on = new Set(['skeleton']);
let hits = [];
let shown = 0;
let inside = false;

// What the scene asks of whoever drives it: the state of a game that is not being played, and where
// to send a tap (`pick`) or a pinch into and out of an organ (`dive`, `surface`).
const game = {
  quiz: { mode: 'learn', mine: false, opt: false, region: null, selected: null, selectedPart: 0, answers: new Map(), order: [], lost: false, done: false },
  focus: null,
  endgame: () => false,
  stateOf: (item) => (game.quiz.selected === item ? 'selected' : null),
  pick(x, y) { hits = scene.explore.hitsAt(x, y); show(0); },
  dive, surface,
};
const scene = window.__atlas.subjects.body.create({ game, stage: $('stage'), overlay: $('overlay') });
window.__viewer = { scene, game, setLayers, dive, surface };

function tell(name, text = '', stats = []) {
  $('name').textContent = name;
  $('text').textContent = text;
  $('stats').textContent = stats.map((s) => `${s.label}: ${s.value}`).join(' · '); // (figures(), in src/body/bones.js)
  $('also').replaceChildren();
}
function button(text, act) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.addEventListener('click', act);
  $('also').append(b);
}
function show(i) {
  shown = i;
  const h = hits[i];
  scene.explore.select(h || null);
  if (!h) { tell(inside ? scene.explore.within.title : 'Tap a part to see what it is'); if (inside) button('Back to the body', surface); return; }
  const a = scene.explore.about(h);
  tell(a.name, a.blurb, a.stats || []);
  if (a.inside) button(a.inside, dive);
  hits.forEach((o, j) => { if (j !== i) button(scene.explore.about(o).name, () => show(j)); });
  if (inside) button('Back to the body', surface);
}
async function dive() {
  const h = hits[shown];
  if (!h || inside) return;
  tell('Opening…');
  try { inside = await scene.explore.goInside(h.item); } catch (err) { console.error(err); }
  if (!inside) { show(shown); return; }
  $('play').classList.add('inside');
  hits = [];
  const { title, blurb } = scene.explore.within;
  tell(title, blurb);
  button('Back to the body', surface);
}
function surface() {
  if (!inside) return;
  inside = false;
  hits = [];
  $('play').classList.remove('inside');
  scene.explore.comeOut();
  show(0);
}
function setLayers(keys) {
  on = new Set(keys);
  for (const box of document.querySelectorAll('#xbar input')) box.checked = on.has(box.value);
  return scene.explore.setLayers([...on]).then(() => { if (!hits.length || !scene.explore.alive(hits[shown])) { hits = []; show(0); } },
    (err) => { console.error(err); tell('That layer did not load'); });
}

for (const [key, title] of LAYERS) {
  const row = document.createElement('label');
  const box = Object.assign(document.createElement('input'), { type: 'checkbox', value: key, checked: on.has(key) });
  box.addEventListener('change', () => { if (box.checked) on.add(key); else on.delete(key); setLayers([...on]); });
  row.append(box, title);
  $('xbar').append(row);
}
const poses = document.createElement('select');
poses.setAttribute('aria-label', 'Pose');
poses.append(new Option('Standing', ''), ...scene.explore.poses.map((p) => new Option(p.name, p.id)));
poses.addEventListener('change', () => { scene.explore.setPose(poses.value); });
$('xbar').append(poses);

scene.ready.then(() => { scene.started(); return setLayers([...on]); }).catch((err) => { console.error(err); tell('The body did not load'); });
