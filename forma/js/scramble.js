import { reducedMotion } from './env.js';

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+#';
const running = new WeakMap();

/** Scramble el's text towards `text`, locking characters left to right. */
export function scramble(el, text, { duration = 480 } = {}) {
  if (!el) return;
  const final = text ?? el.dataset.scrambleText ?? el.textContent;
  if (reducedMotion) { el.textContent = final; return; }
  cancelAnimationFrame(running.get(el));
  const start = performance.now();
  const len = final.length || 1;
  const frame = (now) => {
    const p = Math.min(1, (now - start) / duration);
    let out = '';
    for (let i = 0; i < final.length; i++) {
      const ch = final[i];
      if (ch === ' ' || p >= 0.25 + 0.75 * (i / len)) out += ch;
      else out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
    }
    el.textContent = out;
    if (p < 1) running.set(el, requestAnimationFrame(frame));
    else el.textContent = final;
  };
  running.set(el, requestAnimationFrame(frame));
}

/** Set a new resting text for a scramble target and play it. */
export function setScrambleText(el, text) {
  if (!el) return;
  el.dataset.scrambleText = text;
  scramble(el, text);
}

export function initScramble(root = document) {
  root.querySelectorAll('[data-scramble]').forEach((el) => {
    if (el.dataset.scrambleBound) return;
    el.dataset.scrambleBound = '1';
    const target = el.querySelector('[data-scramble-target]') || el;
    if (!target.dataset.scrambleText) target.dataset.scrambleText = target.textContent;
    el.addEventListener('mouseenter', () => scramble(target, target.dataset.scrambleText));
    el.addEventListener('focus', () => scramble(target, target.dataset.scrambleText));
  });
}
