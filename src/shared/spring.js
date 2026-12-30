// Camera moves run on a critically damped spring per value. A new target mid-move keeps the
// current speed, so a correction (the keyboard coming up, say) folds into one smooth motion.
// `view` is the object whose numeric keys are moved. Keys listed in `log` move in log space
// (zoom distances); `eps` gives, per key, how close counts as arrived.
export function createSpring(view, { log = [], eps = {}, baseEps = 2e-6 } = {}) {
  let motion = null; // { omega (1/s), keys: { name: { to, v } } }
  const isLog = (k) => log.includes(k);
  return {
    get active() { return motion !== null; },
    // Is this key on its way somewhere?
    moving(key) { return !!motion && key in motion.keys; },
    // Where this key is headed, or, at rest, where it is.
    goal(key) { return this.moving(key) ? (isLog(key) ? Math.exp(motion.keys[key].to) : motion.keys[key].to) : view[key]; },
    to(target, ms) {
      if (!motion) motion = { omega: 5200 / ms, keys: {} };
      for (const k of Object.keys(target)) {
        const goal = isLog(k) ? Math.log(target[k]) : target[k];
        const running = motion.keys[k];
        motion.keys[k] = { to: goal, v: running ? running.v : 0 };
      }
    },
    // Go there at once.
    jump(target) {
      Object.assign(view, target);
      motion = null;
    },
    // Exact step of a critically damped spring: no overshoot, and speed carries across new targets.
    step(dtMs) {
      const w = motion.omega;
      const h = dtMs / 1000;
      const e = Math.exp(-w * h);
      for (const k of Object.keys(motion.keys)) {
        const st = motion.keys[k];
        const x = isLog(k) ? Math.log(view[k]) : view[k];
        const delta = x - st.to;
        const temp = (st.v + w * delta) * h;
        st.v = (st.v - w * temp) * e;
        let nx = st.to + (delta + temp) * e;
        const close = k in eps ? eps[k] : baseEps;
        if (Math.abs(nx - st.to) < close && Math.abs(st.v) < close * 20) {
          nx = st.to;
          delete motion.keys[k];
        }
        view[k] = isLog(k) ? Math.exp(nx) : nx;
      }
      if (!Object.keys(motion.keys).length) motion = null;
    },
    // Stop moving these keys; the others finish their move.
    stop(keys) {
      if (!motion) return;
      for (const k of keys) delete motion.keys[k];
      if (!Object.keys(motion.keys).length) motion = null;
    },
  };
}
