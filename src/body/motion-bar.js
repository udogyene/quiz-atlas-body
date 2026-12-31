// The controls of an opened organ that moves (motion.js), at the thumb's end of the screen: play or
// pause, the speed (a button that says which, and opens a row to choose from) and, while it is
// paused or slowed, a strip to draw the finger along through one beat, with the name of the part of
// the beat it is at and what happens then (the course's `moments`). An organ with a flow (flow.js)
// has a switch for it beside them, and while it is on a key to its colours. In #play, so clear of the
// iPhone's home bar; on the left, where "Close the heart" leaves room.
const ICONS = {
  play: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 3.2v13.6L16.8 10z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.8 3.5h3.6v13H4.8zM11.6 3.5h3.6v13h-3.6z" fill="currentColor"/></svg>',
  flow: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.4c2.9 3.6 5.2 6.4 5.2 9.3a5.2 5.2 0 0 1-10.4 0c0-2.9 2.3-5.7 5.2-9.3z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
};
const el = (tag, id, parent, more = {}) => { const e = Object.assign(document.createElement(tag), { id, ...more }); parent.appendChild(e); return e; };

// `parent`: where it goes; `redraw`: asks for a frame; `begun` (or none): called when play is pressed. `show(motion, flow)` puts it up for an organ's motion, `show(null)` away.
export function createMotionBar(parent, { redraw, on, begun = null }) {
  const bar = el('div', 'motion', parent, { hidden: true });
  bar.setAttribute('role', 'group');
  const speeds = el('div', 'motion-speeds', bar, { hidden: true });
  speeds.setAttribute('role', 'group');
  speeds.setAttribute('aria-label', 'Speed');
  const key = el('div', 'motion-key', bar, { hidden: true });
  const strip = el('div', 'motion-strip', bar);
  const moment = el('div', 'motion-moment', strip);
  const place = el('input', 'motion-place', strip, { type: 'range', min: 0, max: 1000, step: 1 });
  const row = el('div', 'motion-row', bar);
  const play = el('button', 'motion-play', row, { type: 'button' });
  const speed = el('button', 'motion-speed', row, { type: 'button' });
  const flowBtn = el('button', 'motion-flow', row, { type: 'button', hidden: true, innerHTML: ICONS.flow });
  let motion = null, flow = null, icon = '', dragging = false, at = -1;

  function sync() {
    if (!motion) return;
    const { word } = motion.course, now = motion.playing ? 'pause' : 'play';
    if (icon !== now) { icon = now; play.innerHTML = ICONS[now]; }
    play.setAttribute('aria-label', (motion.playing ? 'Pause' : 'Play') + ' the ' + word);
    speed.textContent = motion.speed.label;
    const playback = motion.playback !== 1 ? `${Number(motion.playback.toFixed(2))}× playback` : '';
    if (playback) {
      const note = el('small', 'motion-playback', speed, { textContent: playback });
      note.style.cssText = 'display:block; font-size:10px; letter-spacing:0; margin-top:3px';
    }
    speed.setAttribute('aria-label', `Speed: ${motion.speed.label}, ${motion.speed.sub}${playback ? ', ' + playback : ''}`);
    for (const b of speeds.children) b.setAttribute('aria-pressed', String(b.dataset.id === motion.speed.id));
    const waits = !flow || !!(flow.waits && flow.waits()); // (what flows only while the rest moves has no switch before that)
    flowBtn.hidden = waits;
    strip.hidden = (motion.playing && motion.playback >= motion.speed.slow) || !!(flow && waits);
    if (flow) { flowBtn.setAttribute('aria-pressed', String(flow.on)); flowBtn.setAttribute('aria-label', flow.label || `Show the way the ${flow.word} takes`); }
    key.hidden = waits || !flow.on;
    at = -1;
    follow();
  }
  // The strip's mark goes with the beat, and the words over it say which part of the beat that is.
  function follow() {
    if (!motion || strip.hidden) return;
    if (!dragging) place.value = String(Math.round(motion.phase * 1000));
    const names = motion.course.moments;
    moment.hidden = !names;
    if (!names) return;
    const marks = motion.course.marks(motion.speed.rate);
    let i = 0;
    while (i < names.length - 1 && motion.phase >= marks[i + 1]) i++;
    if (i === at) return;
    at = i;
    moment.innerHTML = `<b>${names[i][0]}</b> ${names[i][1]}`;
  }
  const openSpeeds = (open) => { speeds.hidden = !open; speed.setAttribute('aria-expanded', String(open)); };

  on(play, 'click', () => { if (!motion) return; if (motion.playing) motion.pause(); else { motion.play(); if (begun) begun(); } redraw(); });
  on(speed, 'click', () => openSpeeds(speeds.hidden));
  on(speeds, 'click', (e) => { const b = e.target.closest('button'); if (!b || !motion) return; motion.setSpeed(b.dataset.id); redraw(); });
  // Drawing the finger along it holds the beat there; let go, it stays (press play to go on).
  on(place, 'input', () => { if (!motion) return; dragging = true; if (motion.playing) motion.pause(); motion.seek(Number(place.value) / 1000); if (flow && flowBtn.hidden) sync(); redraw(); });
  on(place, 'change', () => { dragging = false; });
  on(flowBtn, 'click', () => { if (!flow) return; flow.on = !flow.on; flow.set(flow.on); sync(); });

  return {
    follow,
    // Where on the screen it begins when all of it is up (the key and the strip come and go), if it reaches into the
    // middle, over what is looked at; on a wide screen it lies beside that, and this is null.
    top() {
      if (bar.hidden) return null;
      const was = [key.hidden, strip.hidden];
      key.hidden = !flow; strip.hidden = false;
      const first = (flow ? key : strip).getBoundingClientRect(), over = Math.max(first.right, strip.getBoundingClientRect().right) > window.innerWidth / 2;
      [key.hidden, strip.hidden] = was;
      return over ? first.top : null;
    },
    // `f`: the organ's flow, if it has one: { word (or label, for the switch), key, kinds, note, on, set(on), waits() (or none) }
    show(m, f) {
      if (motion) motion.onchange = null;
      motion = m;
      flow = (m && f) || null;
      key.innerHTML = flow ? flow.key.map(([kind, words]) => `<span><i style="background:#${flow.kinds[kind].toString(16).padStart(6, '0')}"></i>${words}</span>`).join('') + (flow.note ? `<span>${flow.note}</span>` : '') : '';
      bar.hidden = !m;
      openSpeeds(false);
      if (!m) return;
      m.onchange = sync;
      bar.setAttribute('aria-label', 'The ' + m.course.word);
      place.setAttribute('aria-label', `Place in the ${m.course.word}`);
      speeds.textContent = '';
      for (const s of m.speeds) { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = s.id; b.innerHTML = `<b>${s.label}</b><small>${s.sub}</small>`; speeds.appendChild(b); }
      icon = '';
      sync();
    },
    remove() { bar.remove(); },
  };
}
