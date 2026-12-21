// Shared environment helpers.

export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const pad = (n, l = 2) => String(n).padStart(l, '0');
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const isDark = () => document.documentElement.dataset.theme === 'dark';

/** Thousands separated by a thin space, the Danish way. */
export const fmt = (n, decimals = 0) => {
  const fixed = Number(n).toFixed(decimals);
  const [int, dec] = fixed.split('.');
  const s = int.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  return dec ? `${s}.${dec}` : s;
};

export const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 1.75);

/** Deterministic PRNG. */
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Run cb(true/false) as el enters/leaves the viewport. */
export function onVisible(el, cb, rootMargin = '120px') {
  const io = new IntersectionObserver(([e]) => cb(e.isIntersecting), { rootMargin });
  io.observe(el);
  return io;
}

export function debounce(fn, ms = 150) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
