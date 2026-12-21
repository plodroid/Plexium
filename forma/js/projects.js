// Project index: rows, floating cursor preview, FLIP filter and full-screen overlay.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { PROJECTS } from './data.js';
import { renderPlate } from './plates.js';
import { finePointer, reducedMotion, clamp, lerp, pad, fmt, debounce, escapeHtml } from './env.js';
import { scramble } from './scramble.js';

const ARROW = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16 L16 4 M7 4 H16 V13" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';

export function initProjects({ getLenis }) {
  const list = document.querySelector('[data-plist]');
  if (!list) return;

  list.innerHTML = PROJECTS.map((p, i) => `
    <li class="prow" data-index="${i}" data-type="${p.typology}">
      <button class="prow__btn grid" type="button" data-cursor="View"
        aria-label="Open project ${escapeHtml(p.name)}, ${escapeHtml(p.location)}, ${p.year}">
        <span class="prow__no label">${p.no}</span>
        <span class="prow__name">${escapeHtml(p.name)}</span>
        <span class="prow__loc label">${escapeHtml(p.location)}</span>
        <span class="prow__year label">${p.year}</span>
        <span class="prow__type label">${p.typology}</span>
        <span class="prow__area label">${fmt(p.area)} m²</span>
        <span class="prow__arrow">${ARROW}</span>
      </button>
    </li>`).join('');
  const rows = [...list.querySelectorAll('.prow')];

  if (!reducedMotion) {
    gsap.set(rows, { opacity: 0, y: 30 });
    ScrollTrigger.create({
      trigger: list, start: 'top 85%', once: true,
      onEnter: () => gsap.to(rows, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: 0.07, clearProps: 'opacity,transform' }),
    });
  }

  const preview = initPreview(list, rows);
  const overlay = initOverlay({ getLenis, preview });
  rows.forEach((row) => {
    row.querySelector('button').addEventListener('click', () => {
      overlay.open(+row.dataset.index, row.getBoundingClientRect());
    });
  });
  initFilter(list, rows);
}

/* ---------- floating preview ---------- */
function initPreview(list, rows) {
  const root = document.querySelector('[data-preview]');
  const frame = root.querySelector('[data-preview-frame]');
  const cap = root.querySelector('[data-preview-cap]');
  const no = root.querySelector('[data-preview-no]');
  const items = PROJECTS.map(() => {
    const c = document.createElement('canvas');
    c.className = 'preview__item';
    frame.appendChild(c);
    return c;
  });
  const draw = () => {
    const w = frame.clientWidth, h = frame.clientHeight;
    items.forEach((c, i) => renderPlate(c, PROJECTS[i].plates[0], w, h));
  };
  draw();
  window.addEventListener('resize', debounce(draw, 200));

  const api = { hide() {} };
  if (!finePointer) return api;

  let tx = innerWidth / 2, ty = innerHeight / 2, px = tx, py = ty, rot = 0;
  let visible = false, active = -1, z = 1, raf = 0;
  window.addEventListener('pointermove', (e) => { tx = e.clientX; ty = e.clientY; }, { passive: true });

  const loop = () => {
    px = lerp(px, tx, reducedMotion ? 1 : 0.13);
    py = lerp(py, ty, reducedMotion ? 1 : 0.13);
    const vx = tx - px;
    rot = reducedMotion ? 0 : lerp(rot, clamp(vx * 0.03, -3, 3), 0.1);
    const pw = root.offsetWidth, ph = root.offsetHeight;
    let x = px + 36;
    if (x + pw > innerWidth - 12) x = px - pw - 36;
    const y = clamp(py - ph / 2, 12, innerHeight - ph - 12);
    root.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${rot}deg)`;
    if (visible || Math.abs(vx) > 0.5) raf = requestAnimationFrame(loop);
    else raf = 0;
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };

  const setActive = (i, animate) => {
    if (i === active) return;
    const item = items[i];
    item.style.zIndex = ++z;
    if (animate && !reducedMotion) {
      gsap.fromTo(item, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.8, ease: 'expo.out' });
    } else gsap.set(item, { clipPath: 'inset(0% 0% 0% 0%)' });
    active = i;
    scramble(cap, PROJECTS[i].plates[0].caption.split('—')[0].trim(), { duration: 360 });
    no.textContent = `${PROJECTS[i].no} / ${pad(PROJECTS.length)}`;
  };

  rows.forEach((row) => {
    row.addEventListener('mouseenter', () => {
      const i = +row.dataset.index;
      if (!visible) {
        px = tx; py = ty;
        setActive(i, false);
        visible = true;
        root.classList.add('is-visible');
        kick();
      } else setActive(i, true);
    });
  });
  const hide = () => {
    visible = false;
    active = -1;
    root.classList.remove('is-visible');
  };
  list.addEventListener('mouseleave', hide);
  api.hide = hide;
  return api;
}

/* ---------- FLIP filter ---------- */
function initFilter(list, rows) {
  const buttons = [...document.querySelectorAll('[data-filter]')];
  const count = document.querySelector('[data-plist-count]');
  let current = 'all', busy = false;

  buttons.forEach((btn) => btn.addEventListener('click', () => {
    const type = btn.dataset.filter;
    if (type === current || busy) return;
    current = type;
    buttons.forEach((b) => {
      const on = b === btn;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    apply(type);
  }));

  function apply(type) {
    const show = (r) => type === 'all' || r.dataset.type === type;
    const visibleNow = rows.filter((r) => !r.hidden);
    const leaving = visibleNow.filter((r) => !show(r));
    const entering = rows.filter((r) => r.hidden && show(r));
    const staying = visibleNow.filter((r) => show(r));
    count.textContent = pad(rows.filter(show).length);

    if (reducedMotion) {
      leaving.forEach((r) => { r.hidden = true; });
      entering.forEach((r) => { r.hidden = false; });
      ScrollTrigger.refresh();
      return;
    }
    busy = true;
    const listRect = list.getBoundingClientRect();
    const first = new Map(visibleNow.map((r) => [r, r.getBoundingClientRect()]));
    const h0 = list.offsetHeight;

    leaving.forEach((r) => {
      const b = first.get(r);
      r.classList.add('is-leaving');
      Object.assign(r.style, { position: 'absolute', top: `${b.top - listRect.top}px`, left: '0', right: '0' });
    });
    entering.forEach((r) => { r.hidden = false; });
    const h1 = list.offsetHeight;

    const D = 0.95;
    staying.forEach((r) => {
      const dy = first.get(r).top - r.getBoundingClientRect().top;
      if (Math.abs(dy) > 0.5) gsap.fromTo(r, { y: dy }, { y: 0, duration: D, ease: 'expo.inOut', clearProps: 'transform' });
    });
    gsap.fromTo(list, { height: h0 }, { height: h1, duration: D, ease: 'expo.inOut', clearProps: 'height' });
    leaving.forEach((r) => gsap.to(r, {
      opacity: 0, clipPath: 'inset(0% 0% 100% 0%)', duration: 0.5, ease: 'expo.in',
      onComplete() {
        r.hidden = true;
        r.classList.remove('is-leaving');
        r.removeAttribute('style');
      },
    }));
    entering.forEach((r, k) => gsap.fromTo(r,
      { opacity: 0, clipPath: 'inset(100% 0% 0% 0%)' },
      { opacity: 1, clipPath: 'inset(0% 0% 0% 0%)', duration: 0.9, delay: 0.35 + k * 0.07, ease: 'expo.out', clearProps: 'opacity,clipPath' }));

    gsap.delayedCall(D + 0.4, () => { busy = false; ScrollTrigger.refresh(); });
  }
}

/* ---------- overlay ---------- */
function template(p, i) {
  const next = PROJECTS[(i + 1) % PROJECTS.length];
  const meta = [
    ['Location', p.location], ['Year', p.year], ['Typology', p.typology],
    ['GFA', `${fmt(p.area)} m²`], ['Client', p.client], ['Status', p.status],
  ];
  return `
    <header class="ov__head grid">
      <p class="label ov__no"><span class="mask"><span data-ov-r>(${p.no}) — ${escapeHtml(p.city)}</span></span></p>
      <h2 class="ov__title" id="ov-title"><span class="mask"><span data-ov-r>${escapeHtml(p.name)}</span></span></h2>
      <p class="ov__lede" data-ov-f>${escapeHtml(p.lede)}</p>
    </header>
    <dl class="ov__meta grid">
      ${meta.map(([k, v]) => `<div data-ov-f><dt class="label muted">${k}</dt><dd>${escapeHtml(v)}</dd></div>`).join('')}
    </dl>
    <figure class="ov__fig ov__fig--main"><canvas data-plate="0" role="img" aria-label="${escapeHtml(p.plates[0].caption)}"></canvas></figure>
    <div class="ov__text grid">
      <p class="label muted">(A) Project</p>
      <div class="ov__body">${p.body.map((t) => `<p>${escapeHtml(t)}</p>`).join('')}</div>
      <dl class="ov__facts">
        ${p.facts.map(([k, v]) => `<div><dt class="label muted">${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`).join('')}
        <div><dt class="label muted">Collaborators</dt><dd>${escapeHtml(p.team)}</dd></div>
      </dl>
    </div>
    <div class="ov__plates grid">
      <figure class="ov__fig"><canvas data-plate="1" role="img" aria-label="${escapeHtml(p.plates[1].caption)}"></canvas></figure>
      <figure class="ov__fig"><canvas data-plate="2" role="img" aria-label="${escapeHtml(p.plates[2].caption)}"></canvas></figure>
    </div>
    <button class="ov__next grid" type="button" data-ov-next data-cursor="Next">
      <span class="label">Next project — ${next.no} / ${pad(PROJECTS.length)}</span>
      <span class="label ov__next-meta">${escapeHtml(next.location)}, ${next.year}</span>
      <span class="ov__next-name"><span>${escapeHtml(next.name)}</span>${ARROW}</span>
    </button>`;
}

function initOverlay({ getLenis, preview }) {
  const ov = document.querySelector('[data-overlay]');
  const content = ov.querySelector('[data-ov-content]');
  const countEl = ov.querySelector('[data-ov-count]');
  const typeEl = ov.querySelector('[data-ov-type]');
  const closeBtn = ov.querySelector('[data-ov-close]');
  const wipe = ov.querySelector('.ov__wipe');
  let index = -1, isOpen = false, busy = false, lastFocus = null, figs = [];

  function drawPlates() {
    const p = PROJECTS[index];
    content.querySelectorAll('[data-plate]').forEach((c) => {
      const fig = c.parentElement;
      renderPlate(c, p.plates[+c.dataset.plate], fig.clientWidth, fig.clientHeight);
    });
  }

  function fill(i) {
    index = i;
    const p = PROJECTS[i];
    content.innerHTML = template(p, i);
    countEl.textContent = `Project ${p.no} / ${pad(PROJECTS.length)}`;
    typeEl.textContent = `${p.typology} — ${p.year}`;
    drawPlates();
    content.querySelector('[data-ov-next]').addEventListener('click', next);
    figs = [...content.querySelectorAll('.ov__fig')];
    if (reducedMotion) figs.forEach((f) => f.classList.add('is-in'));
  }

  // Reveal plates as they scroll into the overlay viewport.
  function checkFigs() {
    const limit = innerHeight * 0.9;
    figs.forEach((f) => {
      if (!f.classList.contains('is-in') && f.getBoundingClientRect().top < limit) f.classList.add('is-in');
    });
  }
  ov.addEventListener('scroll', checkFigs, { passive: true });

  function revealContent(delay = 0) {
    if (reducedMotion) return;
    gsap.fromTo(content.querySelectorAll('[data-ov-r]'), { yPercent: 110 }, { yPercent: 0, duration: 1.2, ease: 'expo.out', stagger: 0.07, delay });
    gsap.fromTo(content.querySelectorAll('[data-ov-f]'), { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 1, ease: 'expo.out', stagger: 0.04, delay: delay + 0.15 });
    gsap.delayedCall(delay + 0.35, checkFigs);
  }

  function open(i, rect) {
    if (isOpen || busy) return;
    isOpen = true; busy = true;
    lastFocus = document.activeElement;
    preview.hide();
    fill(i);
    ov.scrollTop = 0;
    ov.style.visibility = 'visible';
    ov.setAttribute('aria-hidden', 'false');
    getLenis()?.stop();
    document.documentElement.classList.add('is-locked');
    const top = rect ? Math.max(0, rect.top) : innerHeight;
    const bottom = rect ? Math.max(0, innerHeight - rect.bottom) : 0;
    if (reducedMotion) {
      gsap.set(ov, { clipPath: 'inset(0px 0px 0px 0px)' });
      busy = false;
    } else {
      gsap.fromTo(ov, { clipPath: `inset(${top}px 0px ${bottom}px 0px)` }, {
        clipPath: 'inset(0px 0px 0px 0px)', duration: 1.1, ease: 'expo.inOut',
        onComplete: () => { busy = false; },
      });
      revealContent(0.55);
    }
    closeBtn.focus({ preventScroll: true });
  }

  function close() {
    if (!isOpen || busy) return;
    busy = true;
    const done = () => {
      ov.style.visibility = 'hidden';
      ov.setAttribute('aria-hidden', 'true');
      content.innerHTML = '';
      isOpen = false; busy = false;
      document.documentElement.classList.remove('is-locked');
      getLenis()?.start();
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    };
    if (reducedMotion) { gsap.set(ov, { clipPath: `inset(0px 0px ${innerHeight}px 0px)` }); done(); return; }
    gsap.to(ov, { clipPath: `inset(0px 0px ${innerHeight}px 0px)`, duration: 0.9, ease: 'expo.inOut', onComplete: done });
  }

  function next() {
    if (busy) return;
    const n = (index + 1) % PROJECTS.length;
    if (reducedMotion) { fill(n); ov.scrollTop = 0; closeBtn.focus({ preventScroll: true }); return; }
    busy = true;
    gsap.timeline({ onComplete: () => { busy = false; } })
      .set(wipe, { transformOrigin: 'bottom' })
      .to(wipe, { scaleY: 1, duration: 0.6, ease: 'expo.in' })
      .add(() => { fill(n); ov.scrollTop = 0; closeBtn.focus({ preventScroll: true }); })
      .set(wipe, { transformOrigin: 'top' })
      .to(wipe, { scaleY: 0, duration: 0.8, ease: 'expo.out' })
      .add(() => revealContent(0), '<0.1');
  }

  closeBtn.addEventListener('click', close);
  document.addEventListener('keydown', (e) => {
    if (!isOpen) return;
    if (e.key === 'Escape') close();
    if (e.key === 'Tab') {
      const f = [...ov.querySelectorAll('button, a[href]')].filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const firstEl = f[0], lastEl = f[f.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
    }
  });
  window.addEventListener('resize', debounce(() => { if (isOpen) drawPlates(); }, 200));

  return { open, close };
}
