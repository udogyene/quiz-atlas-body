// Small helpers used by the shell and by every scene. Scenes are bundled separately, so nothing
// here may hold state that two bundles would need to share.
export const $ = (id) => document.getElementById(id);
export const coarse = matchMedia('(pointer: coarse)').matches;
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Overlay elements (labels, marker rings) are moved with a transform and hidden by visibility.
export function place(el, x, y) {
  el.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`;
  if (el.style.visibility !== 'visible') el.style.visibility = 'visible';
}
export function hide(el) {
  if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden';
}

// Where the on-screen keyboard starts, in stage pixels (H when there is none). Inside some
// apps the page runs in a frame that the keyboard does not resize, so the page usually cannot see
// the keyboard at all: while the answer box has focus on a touch screen, its height is estimated
// from the screen size, assuming the frame reaches the bottom of the screen.
// W and H are the stage's size; fullH is the tallest the stage has been at this width.
export function keyboardTop({ stage, input, W, H, fullH }) {
  if (!coarse || document.activeElement !== input) return H;
  const stageTop = stage.getBoundingClientRect().top;
  const vv = window.visualViewport;
  if (vv && vv.height < fullH * 0.85) return clamp(vv.offsetTop + vv.height - stageTop, 0, H); // the browser reports it
  if (H < fullH * 0.85) return H; // the page was already shrunk to make room for it
  const long = Math.max(screen.width, screen.height) || fullH;
  const short = Math.min(screen.width, screen.height) || W;
  const landscape = window.innerWidth > window.innerHeight;
  const tablet = short >= 700;
  // How much of the page the keyboard covers. Tuned by eye on an iPhone in such an app, where
  // the page's frame stops short of the screen bottom: 45% of the screen height put countries too
  // high, 27.5% a little too low.
  const kb = landscape ? short * (tablet ? 0.4 : 0.55) : long * (tablet ? 0.27 : 0.33);
  return Math.max(0, H - kb);
}
