import { escapeHtml } from './env.js';

/**
 * Split a plain-text element into masked lines:
 * <span class="line"><span class="line__inner">…</span></span>
 * Returns the inner spans. Safe to call again after a resize.
 */
export function splitLines(el) {
  if (!el.dataset.splitSource) el.dataset.splitSource = el.textContent.trim().replace(/\s+/g, ' ');
  const words = el.dataset.splitSource.split(' ');
  el.classList.remove('is-split');
  el.innerHTML = words.map((w) => `<span class="w">${escapeHtml(w)}</span>`).join(' ');

  const lines = [];
  let top = null;
  el.querySelectorAll('.w').forEach((s) => {
    const t = s.offsetTop;
    if (top === null || Math.abs(t - top) > 3) { lines.push([]); top = t; }
    lines[lines.length - 1].push(s.textContent);
  });

  el.innerHTML = lines
    .map((l) => `<span class="line"><span class="line__inner">${escapeHtml(l.join(' '))}</span></span>`)
    .join('');
  el.classList.add('is-split');
  el.setAttribute('aria-label', el.dataset.splitSource);
  return [...el.querySelectorAll('.line__inner')];
}

/** Wrap each character for the roll hover effect. */
export function splitRoll(el) {
  const text = el.textContent;
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = [...text]
    .map((c, i) => {
      const ch = c === ' ' ? '&nbsp;' : escapeHtml(c);
      return `<span class="roll__c" style="--i:${i}"><span>${ch}</span><span>${ch}</span></span>`;
    })
    .join('');
}
