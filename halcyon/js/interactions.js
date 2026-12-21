// Cursor, magnetic buttons and text splitting.
import { gsap } from 'gsap';

const INTERACTIVE = 'a, button, input, label, select, textarea, [data-cursor]';

export function initCursor() {
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const el = document.querySelector('.cursor');
  if (!fine || !el) return;
  document.documentElement.classList.add('has-cursor');

  const ring = el.querySelector('.cursor__ring');
  const dot = el.querySelector('.cursor__dot');
  const label = el.querySelector('.cursor__label');
  const ringX = gsap.quickTo(ring, 'x', { duration: 0.55, ease: 'power3.out' });
  const ringY = gsap.quickTo(ring, 'y', { duration: 0.55, ease: 'power3.out' });
  const dotX = gsap.quickTo(dot, 'x', { duration: 0.12, ease: 'power3.out' });
  const dotY = gsap.quickTo(dot, 'y', { duration: 0.12, ease: 'power3.out' });
  let visible = false;

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (!visible) {
      gsap.set([ring, dot], { x: e.clientX, y: e.clientY });
      el.classList.add('is-visible');
      visible = true;
    }
    ringX(e.clientX);
    ringY(e.clientY);
    dotX(e.clientX);
    dotY(e.clientY);
  }, { passive: true });

  document.addEventListener('pointerover', (e) => {
    const target = e.target.closest(INTERACTIVE);
    const text = e.target.closest('input[type="email"], input[type="text"]');
    el.classList.toggle('is-hover', !!target && !text);
    el.classList.toggle('is-text', !!text);
    const labelled = e.target.closest('[data-cursor-label]');
    label.textContent = labelled ? labelled.dataset.cursorLabel : '';
    el.classList.toggle('has-label', !!labelled);
  });
  document.addEventListener('pointerleave', () => {
    el.classList.remove('is-visible');
    visible = false;
  });
  window.addEventListener('pointerdown', () => el.classList.add('is-down'));
  window.addEventListener('pointerup', () => el.classList.remove('is-down'));
}

export function initMagnetic(selector = '.magnetic') {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  document.querySelectorAll(selector).forEach((el) => {
    const strength = Number(el.dataset.magnet || 0.32);
    const inner = el.querySelector('.btn__inner') || el.firstElementChild;
    const xTo = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'power3.out' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'power3.out' });
    const ixTo = inner ? gsap.quickTo(inner, 'x', { duration: 0.6, ease: 'power3.out' }) : null;
    const iyTo = inner ? gsap.quickTo(inner, 'y', { duration: 0.6, ease: 'power3.out' }) : null;

    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      xTo(dx * strength);
      yTo(dy * strength);
      if (ixTo) { ixTo(dx * strength * 0.4); iyTo(dy * strength * 0.4); }
    });
    el.addEventListener('pointerleave', () => {
      xTo(0); yTo(0);
      if (ixTo) { ixTo(0); iyTo(0); }
    });
  });
}

// Wraps every character in .char (inside .word so lines still wrap on spaces).
export function splitChars(el) {
  const chars = [];
  const walk = (node) => {
    [...node.childNodes].forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) {
            frag.appendChild(document.createTextNode(' '));
            return;
          }
          const word = document.createElement('span');
          word.className = 'word';
          for (const ch of part) {
            const span = document.createElement('span');
            span.className = 'char';
            span.textContent = ch;
            word.appendChild(span);
            chars.push(span);
          }
          frag.appendChild(word);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === Node.ELEMENT_NODE && child.tagName !== 'BR') {
        walk(child);
      }
    });
  };
  walk(el);
  return chars;
}

// Wraps each word in a clipping mask for line-style reveals.
export function splitWords(el) {
  const words = [];
  const walk = (node) => {
    [...node.childNodes].forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) {
            frag.appendChild(document.createTextNode(' '));
            return;
          }
          const mask = document.createElement('span');
          mask.className = 'wmask';
          const inner = document.createElement('span');
          inner.className = 'winner';
          inner.textContent = part;
          mask.appendChild(inner);
          frag.appendChild(mask);
          words.push(inner);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === Node.ELEMENT_NODE && child.tagName !== 'BR') {
        walk(child);
      }
    });
  };
  walk(el);
  return words;
}
