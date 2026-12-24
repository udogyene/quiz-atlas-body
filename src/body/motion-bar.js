// The controls of an opened organ that moves (motion.js), at the thumb's end of the screen: play or
// pause, the speed (a button that says which, and opens a row to choose from) and, while it is
// paused or slowed, a strip to draw the finger along through one beat. In #play, so clear of the
// iPhone's home bar; on the left, where "Close the heart" leaves room.
const ICONS = {
  play: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 3.2v13.6L16.8 10z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.8 3.5h3.6v13H4.8zM11.6 3.5h3.6v13h-3.6z" fill="currentColor"/></svg>',
};
const el = (tag, id, parent, more = {}) => { const e = Object.assign(document.createElement(tag), { id, ...more }); parent.appendChild(e); return e; };

// `parent`: where it goes; `redraw`: asks for a frame. `show(motion)` puts it up for an organ's motion, `show(null)` away.
export function createMotionBar(parent, { redraw, on }) {
  const bar = el('div', 'motion', parent, { hidden: true });
  bar.setAttribute('role', 'group');
  const speeds = el('div', 'motion-speeds', bar, { hidden: true });
  speeds.setAttribute('role', 'group');
  speeds.setAttribute('aria-label', 'Speed');
  const strip = el('div', 'motion-strip', bar);
  const place = el('input', 'motion-place', strip, { type: 'range', min: 0, max: 1000, step: 1 });
  const row = el('div', 'motion-row', bar);
  const play = el('button', 'motion-play', row, { type: 'button' });
  const speed = el('button', 'motion-speed', row, { type: 'button' });
  let motion = null, icon = '', dragging = false;

  function sync() {
    if (!motion) return;
    const { word } = motion.course, now = motion.playing ? 'pause' : 'play';
    if (icon !== now) { icon = now; play.innerHTML = ICONS[now]; }
    play.setAttribute('aria-label', (motion.playing ? 'Pause' : 'Play') + ' the ' + word);
    speed.textContent = motion.speed.label;
    speed.setAttribute('aria-label', `Speed: ${motion.speed.label}, ${motion.speed.sub}`);
    for (const b of speeds.children) b.setAttribute('aria-pressed', String(b.dataset.id === motion.speed.id));
    strip.hidden = motion.playing && motion.speed.slow === 1;
    follow();
  }
  // The strip's mark goes with the beat.
  function follow() { if (motion && !strip.hidden && !dragging) place.value = String(Math.round(motion.phase * 1000)); }
  const openSpeeds = (open) => { speeds.hidden = !open; speed.setAttribute('aria-expanded', String(open)); };

  on(play, 'click', () => { if (!motion) return; if (motion.playing) motion.pause(); else motion.play(); redraw(); });
  on(speed, 'click', () => openSpeeds(speeds.hidden));
  on(speeds, 'click', (e) => { const b = e.target.closest('button'); if (!b || !motion) return; motion.setSpeed(b.dataset.id); redraw(); });
  // Drawing the finger along it holds the beat there; let go, it stays (press play to go on).
  on(place, 'input', () => { if (!motion) return; dragging = true; if (motion.playing) motion.pause(); motion.seek(Number(place.value) / 1000); redraw(); });
  on(place, 'change', () => { dragging = false; });

  return {
    follow,
    show(m) {
      if (motion) motion.onchange = null;
      motion = m;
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
