import { finePointer, reducedMotion, lerp } from './env.js';
import { scramble } from './scramble.js';

/** Square cursor with a context label (View / Drag / Open / Next / Close). */
export function initCursor() {
  if (!finePointer) return null;
  const dot = document.querySelector('.cursor-dot');
  const label = document.querySelector('.cursor-label');
  if (!dot || !label) return null;
  const text = label.querySelector('span');
  document.documentElement.classList.add('has-cursor');

  let x = -100, y = -100, lx = -100, ly = -100, current = '', shown = false;

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    x = e.clientX; y = e.clientY;
    if (!shown) { shown = true; lx = x; ly = y; dot.classList.add('is-visible'); }
  }, { passive: true });

  document.addEventListener('mouseleave', () => { shown = false; dot.classList.remove('is-visible'); label.classList.remove('is-on'); });
  window.addEventListener('pointerdown', () => dot.classList.add('is-down'));
  window.addEventListener('pointerup', () => dot.classList.remove('is-down'));

  const set = (t) => {
    if (t === current) return;
    current = t;
    if (t) {
      label.classList.add('is-on');
      dot.classList.add('is-label');
      scramble(text, t, { duration: 320 });
    } else {
      label.classList.remove('is-on');
      dot.classList.remove('is-label');
    }
  };

  document.addEventListener('mouseover', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    const ctx = target.closest('[data-cursor]');
    set(ctx ? ctx.dataset.cursor : '');
    const link = !ctx && target.closest('a, button, label, select, input[type="range"]');
    dot.classList.toggle('is-link', !!link);
  });

  const loop = () => {
    lx = reducedMotion ? x : lerp(lx, x, 0.22);
    ly = reducedMotion ? y : lerp(ly, y, 0.22);
    dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    label.style.transform = `translate3d(${lx + 14}px, ${ly + 14}px, 0)`;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  return { set };
}
