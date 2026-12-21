// Halcyon One — page orchestration: loader, smooth scroll, scroll-driven 3D, UI.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { FINISHES } from './finishes.js';
import { initCursor, initMagnetic, splitChars, splitWords } from './interactions.js';
import { createAncDemo } from './anc.js';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smoothstep = (t) => t * t * (3 - 2 * t);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const html = document.documentElement;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const mqMobile = window.matchMedia('(max-width: 760px)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
if (reduced) html.classList.add('reduced');
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.scrollTo(0, 0);

const PRICE = 449;
const MAX_QTY = 4;
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const state = { finish: 'graphite', qty: 1, bag: 0 };
const intro = { v: reduced ? 1 : 0 };
let scene = null;
let lenis = null;

/* =========================================================
   Loader with real progress
   ========================================================= */

const loader = {
  el: $('#loader'),
  num: $('#loader-num'),
  bar: $('#loader-bar'),
  status: $('#loader-status'),
  target: 0,
  shown: 0,
  raf: 0,
};
const WEIGHTS = { fonts: 0.12, three: 0.28, model: 0.1, environment: 0.1, compile: 0.08, shots: 0.27, layout: 0.05 };
const STEP_LABELS = { model: 'Lighting the studio', environment: 'Compiling shaders', compile: 'Rendering finishes' };
const completed = {};

function progress(name, frac = 1, label) {
  completed[name] = clamp(frac);
  loader.target = Object.entries(WEIGHTS).reduce((sum, [k, w]) => sum + w * (completed[k] || 0), 0);
  if (label) loader.status.textContent = label;
}

function loaderLoop() {
  loader.shown += (loader.target - loader.shown) * 0.1;
  if (Math.abs(loader.target - loader.shown) < 0.001) loader.shown = loader.target;
  const pct = Math.round(loader.shown * 100);
  loader.num.textContent = String(pct);
  loader.bar.style.transform = `scaleX(${loader.shown.toFixed(4)})`;
  loader.el.setAttribute('aria-valuenow', String(pct));
  loader.raf = requestAnimationFrame(loaderLoop);
}

function loaderFull() {
  return new Promise((resolve) => {
    const check = () => (loader.shown >= 0.999 ? resolve() : requestAnimationFrame(check));
    check();
  });
}

/* =========================================================
   Text preparation
   ========================================================= */

let heroChars = [];
function prepareText() {
  // Rolling label on buttons: two stacked copies.
  $$('.btn__roll').forEach((el) => {
    const text = el.textContent.trim();
    el.textContent = '';
    const a = document.createElement('span');
    a.className = 'btn__roll-a';
    a.textContent = text;
    const b = document.createElement('span');
    b.className = 'btn__roll-b';
    b.setAttribute('aria-hidden', 'true');
    b.textContent = text;
    el.append(a, b);
  });

  // Mobile callout markers show their number.
  $$('.callout').forEach((el) => { el.dataset.num = $('.callout__num', el).textContent; });

  if (reduced) return;
  heroChars = $$('.hero__title .line__inner').flatMap((el) => splitChars(el));
  gsap.set(heroChars, { yPercent: 115 });
  gsap.set('[data-hero-fade]', { autoAlpha: 0, y: 22 });
  gsap.set('.nav > *', { autoAlpha: 0, y: -14 });
}

/* =========================================================
   Smooth scroll
   ========================================================= */

function setupLenis() {
  if (reduced) return;
  lenis = new Lenis({
    duration: 1.15,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
  });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  lenis.stop();
}

function scrollToHash(hash) {
  const target = hash === '#top' ? 0 : $(hash);
  if (target === null) return;
  if (lenis) {
    lenis.scrollTo(target, { duration: 1.8, easing: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)) });
  } else {
    const top = target === 0 ? 0 : target.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top, behavior: 'auto' });
  }
  if (target !== 0) {
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }
}

/* =========================================================
   UI: finishes, bag, toast, newsletter, links
   ========================================================= */

function setFinish(name, instant = false) {
  if (!FINISHES[name]) return;
  state.finish = name;
  const f = FINISHES[name];
  $$('.js-finish-name').forEach((el) => { el.textContent = f.label; });
  $$('.finish-dot').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.finish === name)));
  $$('input[name="finish"]').forEach((r) => { r.checked = r.value === name; });
  $('#finish-note').textContent = f.note;
  if (scene) scene.setFinish(name, instant || reduced ? 0 : 1.1);
}

function setupFinishControls() {
  $$('.finish-dot').forEach((b) => b.addEventListener('click', () => setFinish(b.dataset.finish)));
  $$('input[name="finish"]').forEach((r) => r.addEventListener('change', () => r.checked && setFinish(r.value)));
}

function setupQuantity() {
  const out = $('#qty');
  const total = $('#total');
  const [minus, plus] = $$('.stepper__btn');
  const sync = () => {
    minus.disabled = state.qty <= 1;
    plus.disabled = state.qty >= MAX_QTY;
  };
  const setQty = (q) => {
    q = clamp(q, 1, MAX_QTY);
    if (q === state.qty) return;
    const dir = q > state.qty ? 1 : -1;
    state.qty = q;
    out.textContent = String(q);
    total.textContent = money.format(PRICE * q);
    if (!reduced) {
      gsap.fromTo(total, { yPercent: 70 * dir, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.7, ease: 'expo.out', overwrite: true });
      gsap.fromTo(out, { yPercent: 50 * dir, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.6, ease: 'expo.out', overwrite: true });
    }
    sync();
  };
  $$('.stepper__btn').forEach((b) => b.addEventListener('click', () => setQty(state.qty + Number(b.dataset.step))));
  sync();
}

const toast = { el: $('#toast'), timer: 0 };
function showToast() {
  const f = FINISHES[state.finish];
  $('#toast-body').textContent = `Halcyon One — ${f.label} × ${state.qty}`;
  $('#toast-swatch').style.background = f.swatch;
  gsap.killTweensOf(toast.el);
  gsap.fromTo(toast.el, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: reduced ? 0 : 0.8, ease: 'expo.out' });
  clearTimeout(toast.timer);
  toast.timer = setTimeout(hideToast, 3800);
}
function hideToast() {
  clearTimeout(toast.timer);
  gsap.to(toast.el, { autoAlpha: 0, y: 16, duration: reduced ? 0 : 0.45, ease: 'power3.in' });
}

function updateBag() {
  const link = $('#nav-bag');
  const span = $('#bag-count > span');
  link.classList.toggle('has-items', state.bag > 0);
  link.setAttribute('aria-label', `Bag, ${state.bag} item${state.bag === 1 ? '' : 's'}`);
  if (reduced) { span.textContent = String(state.bag); return; }
  gsap.to(span, {
    yPercent: -110, duration: 0.25, ease: 'power3.in', overwrite: true,
    onComplete: () => {
      span.textContent = String(state.bag);
      gsap.fromTo(span, { yPercent: 110 }, { yPercent: 0, duration: 0.6, ease: 'expo.out' });
    },
  });
  // Make sure the bag is visible when it updates.
  $('#nav').classList.remove('is-hidden');
}

function setupBuy() {
  const form = $('#buy-form');
  const btn = $('#add-btn');
  let busy = false;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (busy) return;
    busy = true;
    btn.classList.add('is-added');
    state.bag += state.qty;
    updateBag();
    showToast();
    setTimeout(() => {
      btn.classList.remove('is-added');
      busy = false;
    }, 2200);
  });
  $('#toast-close').addEventListener('click', hideToast);
}

function setupNewsletter() {
  const form = $('#news');
  const input = $('#email');
  const msg = $('#news-msg');
  const field = $('.news__field');
  const DEFAULT = msg.textContent;
  let touched = false;

  const validate = (raw) => {
    const v = raw.trim();
    if (!v) return 'Enter an email address first.';
    if (!v.includes('@')) return 'That address is missing an @.';
    const [local, domain = ''] = v.split('@');
    if (!local) return 'Add the part before the @.';
    if (!domain.includes('.') || domain.startsWith('.') || domain.endsWith('.')) return 'Add a full domain, like name@studio.com.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'That doesn’t look like an email address.';
    return '';
  };
  const setError = (err) => {
    form.classList.toggle('is-error', !!err);
    form.classList.toggle('is-valid', !err);
    input.setAttribute('aria-invalid', String(!!err));
    msg.textContent = err || 'Looks good. Press enter to subscribe.';
  };

  input.addEventListener('input', () => {
    form.classList.remove('is-success');
    const err = validate(input.value);
    if (touched) setError(err);
    else {
      form.classList.toggle('is-valid', !err);
      msg.textContent = err ? DEFAULT : 'Looks good. Press enter to subscribe.';
    }
  });
  input.addEventListener('blur', () => {
    if (!input.value.trim()) return;
    touched = true;
    setError(validate(input.value));
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (form.classList.contains('is-loading')) return;
    touched = true;
    const err = validate(input.value);
    setError(err);
    if (err) {
      input.focus();
      if (!reduced) gsap.fromTo(field, { x: 0 }, { keyframes: { x: [-6, 5, -3, 0] }, duration: 0.45, ease: 'power2.out' });
      return;
    }
    form.classList.add('is-loading');
    msg.textContent = 'Subscribing…';
    setTimeout(() => {
      form.classList.remove('is-loading', 'is-valid');
      form.classList.add('is-success');
      msg.textContent = 'You’re on the list. The first note lands in January.';
      input.value = '';
      input.removeAttribute('aria-invalid');
      touched = false;
    }, 900);
  });
}

function setupLinks() {
  $$('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const hash = a.getAttribute('href');
      if (!hash || hash.length < 2) return;
      e.preventDefault();
      scrollToHash(hash);
    });
  });
}

/* =========================================================
   Scroll-mapped 3D keyframes
   ========================================================= */

const BASE_POSE = { x: 0, y: 0, s: 1, rx: 0, ry: 0, rz: 0, ex: 0, fade: 1 };
let keyframes = [];
const sticky = { insideStart: 0, insideEnd: 0 };

function buildKeyframes() {
  const vh = window.innerHeight;
  const m = mqMobile.matches;
  const top = (el) => el.getBoundingClientRect().top + window.scrollY;
  const pinned = (el, f) => top(el) + f * (el.offsetHeight - vh);
  const story = $('#story');
  const inside = $('#inside');
  const silence = $('#silence');
  const buy = $('#buy');
  const footer = $('.footer');
  const k = (at, d, mob) => ({ at, ...BASE_POSE, ...d, ...(m && mob ? mob : {}) });

  // x is a fraction of the visible half-width; y is in world units.
  const hero = [{ x: 0.3, y: 0.22, s: 0.98, rx: 0.22, ry: -0.55 }, { x: 0, y: 0.32, s: 0.98 }];
  const f1 = [{ x: 0.36, y: 0.02, s: 1.05, rx: 0.08, ry: -1.32 }, { x: 0, y: 0.78, s: 1.05 }];
  const f2 = [{ x: 0.35, y: 0.05, s: 1.0, rx: 0.48, ry: -0.22, rz: 0.12 }, { x: 0, y: 0.8, s: 1 }];
  const f3 = [{ x: 0.36, y: -0.02, s: 0.95, rx: 0.08, ry: 0.72, rz: -0.06 }, { x: 0, y: 0.8, s: 0.98 }];
  const f4 = [{ x: 0.32, y: 0.22, s: 1.45, rx: 0.32, ry: -0.95 }, { x: 0, y: 0.72, s: 1.3 }];
  const i0 = [{ x: 0, y: -0.24, s: 0.78, rx: 0.2, ry: -0.45 }, { y: 0.05, s: 0.82 }];
  const i1 = [{ x: 0, y: -0.34, s: 0.72, rx: 0.24, ry: -0.62, ex: 1 }, { y: 0.05, s: 0.6 }];
  const i2 = [{ x: 0, y: -0.34, s: 0.72, rx: 0.28, ry: -0.92, ex: 1 }, { y: 0.05, s: 0.6 }];
  const i3 = [{ x: 0, y: -0.22, s: 0.8, rx: 0.2, ry: -1.2, ex: 0 }, { y: 0.05, s: 0.82 }];
  const out = [{ x: 0, y: 0.55, s: 0.72, rx: 0.3, ry: -1.5, fade: 0 }, { y: 0.6, s: 0.7 }];
  const b0 = [{ x: -0.42, y: -0.06, s: 0.9, rx: 0.14, ry: 1.2, fade: 0 }, { x: 0, y: 0.7, s: 0.9 }];
  const b1 = [{ x: -0.27, y: -0.02, s: 1.02, rx: 0.16, ry: 0.5 }, { x: 0, y: 0.78, s: 0.98 }];
  const b2 = [{ x: -0.27, y: -0.02, s: 1.02, rx: 0.16, ry: 0.28 }, { x: 0, y: 0.95, s: 0.9, fade: 0 }];
  const end = [{ x: -0.27, y: 0.35, s: 0.95, rx: 0.2, ry: 0.1, fade: 0 }, { x: 0, y: 1, s: 0.9, fade: 0 }];

  const buyEnd = top(buy) + Math.max(vh * 0.35, buy.offsetHeight - vh);
  keyframes = [
    k(0, ...hero),
    k(pinned(story, 0), ...f1),
    k(pinned(story, 0.17), ...f1),
    k(pinned(story, 0.33), ...f2),
    k(pinned(story, 0.42), ...f2),
    k(pinned(story, 0.58), ...f3),
    k(pinned(story, 0.67), ...f3),
    k(pinned(story, 0.83), ...f4),
    k(pinned(story, 1), ...f4),
    k(pinned(inside, 0), ...i0),
    k(pinned(inside, 0.3), ...i1),
    k(pinned(inside, 0.7), ...i2),
    k(pinned(inside, 0.94), ...i3),
    k(top(silence) - vh * 0.75, ...i3),
    k(top(silence) - vh * 0.15, ...out),
    k(top(buy) - vh * 0.85, ...b0),
    k(top(buy) - vh * 0.08, ...b1),
    k(buyEnd, ...b2),
    k(Math.max(buyEnd + 1, top(footer) - vh * 0.25), ...end),
  ].sort((a, b) => a.at - b.at);

  sticky.insideStart = pinned(inside, 0);
  sticky.insideEnd = pinned(inside, 1);
}

const pose = { ...BASE_POSE };
function poseAt(y, hw) {
  const fit = clamp(hw / 1.5, 0.45, 1);
  let a = keyframes[0];
  let b = a;
  let t = 0;
  if (y > a.at) {
    b = keyframes[keyframes.length - 1];
    a = b;
    for (let i = 0; i < keyframes.length - 1; i++) {
      if (y < keyframes[i + 1].at) {
        a = keyframes[i];
        b = keyframes[i + 1];
        t = smoothstep(clamp((y - a.at) / Math.max(1, b.at - a.at)));
        break;
      }
    }
  }
  for (const key in BASE_POSE) pose[key] = a[key] + (b[key] - a[key]) * t;
  pose.x *= hw;
  pose.s *= fit;
  // Intro: the model settles in as the headline lands.
  const iv = intro.v;
  pose.fade *= iv;
  pose.ry -= (1 - iv) * 0.9;
  pose.y -= (1 - iv) * 0.25;
  pose.s *= 0.9 + 0.1 * iv;
  return pose;
}

/* =========================================================
   Scroll-driven sections
   ========================================================= */

function setupStory() {
  const panels = $$('.story__panel');
  const ticks = $$('.story__ticks li');
  const bars = ticks.map((li) => $('i', li));
  const indexEl = $('#story-index');
  let active = 0;

  const show = (idx, dir) => {
    const prev = panels[active];
    const next = panels[idx];
    active = idx;
    indexEl.textContent = String(idx + 1).padStart(2, '0');
    prev.classList.remove('is-active');
    prev.setAttribute('aria-hidden', 'true');
    next.classList.add('is-active');
    next.removeAttribute('aria-hidden');
    ticks.forEach((t, i) => t.classList.toggle('is-active', i === idx));
    if (reduced) return;
    const prevEls = [...prev.children];
    const nextEls = [...next.children];
    gsap.killTweensOf([...prevEls, ...nextEls, prev]);
    gsap.set(prev, { visibility: 'visible' });
    gsap.to(prevEls, {
      y: -36 * dir, autoAlpha: 0, duration: 0.45, ease: 'power2.in', stagger: 0.03,
      onComplete: () => gsap.set(prev, { clearProps: 'visibility' }),
    });
    gsap.fromTo(nextEls, { y: 48 * dir, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 1.1, ease: 'expo.out', stagger: 0.06, delay: 0.2 });
    if (!reduced) gsap.fromTo(indexEl, { yPercent: 60 * dir, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.7, ease: 'expo.out' });
  };

  ScrollTrigger.create({
    trigger: '#story',
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => {
      const p = self.progress;
      bars.forEach((bar, i) => bar.style.setProperty('--p', clamp(p * 4 - i).toFixed(3)));
      const idx = Math.min(3, Math.floor(p * 4));
      if (idx !== active) show(idx, idx > active ? 1 : -1);
    },
  });
}

function setupGallery() {
  const gallery = $('#gallery');
  const track = $('#gallery-track');
  const bar = $('#gallery-bar');
  const indexEl = $('#gallery-index');
  const count = track.children.length;
  if (reduced) return;

  const distance = () => Math.max(0, track.scrollWidth - window.innerWidth);
  const size = () => { gallery.style.height = `${distance() + window.innerHeight}px`; };
  size();
  ScrollTrigger.addEventListener('refreshInit', size);

  let lastIndex = 1;
  const tween = gsap.to(track, {
    x: () => -distance(),
    ease: 'none',
    scrollTrigger: {
      trigger: gallery,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        bar.style.transform = `scaleX(${self.progress.toFixed(4)})`;
        const idx = Math.min(count, Math.round(self.progress * (count - 1)) + 1);
        if (idx !== lastIndex) {
          lastIndex = idx;
          indexEl.textContent = String(idx).padStart(2, '0');
        }
      },
    },
  });

  $$('.gcard__media img', track).forEach((img) => {
    gsap.fromTo(img, { xPercent: -5 }, {
      xPercent: 5,
      ease: 'none',
      scrollTrigger: { trigger: img.closest('.gcard'), containerAnimation: tween, start: 'left right', end: 'right left', scrub: true },
    });
  });
}

function setupReveals() {
  if (reduced) return;
  $$('[data-split]').forEach((el) => {
    const words = splitWords(el);
    gsap.set(words, { yPercent: 110 });
    ScrollTrigger.create({
      trigger: el,
      start: 'top 88%',
      once: true,
      onEnter: () => gsap.to(words, { yPercent: 0, duration: 1.3, ease: 'expo.out', stagger: 0.05 }),
    });
  });

  const items = $$('[data-reveal]');
  gsap.set(items, { autoAlpha: 0, y: 36 });
  ScrollTrigger.batch(items, {
    start: 'top 90%',
    once: true,
    onEnter: (batch) => gsap.to(batch, { autoAlpha: 1, y: 0, duration: 1.2, ease: 'expo.out', stagger: 0.08, overwrite: true }),
  });

  // Inside headline reveals as the section pins.
  const insideTitle = $('.inside__title');
  const words = splitWords(insideTitle);
  gsap.set(words, { yPercent: 110 });
  ScrollTrigger.create({
    trigger: '#inside',
    start: 'top 60%',
    once: true,
    onEnter: () => gsap.to(words, { yPercent: 0, duration: 1.3, ease: 'expo.out', stagger: 0.05 }),
  });
}

function setupCounters() {
  $$('[data-count]').forEach((el) => {
    if (reduced) return;
    const end = Number(el.dataset.count);
    const o = { v: 0 };
    el.textContent = '0';
    ScrollTrigger.create({
      trigger: el,
      start: 'top 90%',
      once: true,
      onEnter: () => gsap.to(o, {
        v: end,
        duration: 2.2,
        ease: 'expo.out',
        onUpdate: () => { el.textContent = Math.round(o.v).toLocaleString('en-US'); },
      }),
    });
  });
}

function setupNavCurrent() {
  $$('.nav__link').forEach((link) => {
    const section = $(link.getAttribute('href'));
    if (!section) return;
    ScrollTrigger.create({
      trigger: section,
      start: 'top 55%',
      end: 'bottom 55%',
      onToggle: (self) => link.classList.toggle('is-current', self.isActive),
    });
  });
}

/* =========================================================
   Frame loop: nav, progress, model, callouts
   ========================================================= */

function startFrameLoop() {
  const nav = $('#nav');
  const bar = $('#progress');
  const meter = $('#explode-meter');
  const callouts = $$('.callout').map((el) => ({
    el,
    id: el.dataset.anchor,
    up: el.dataset.side === 'up',
    p: { x: 0, y: 0, z: 0 },
    left: null,
    line: $('.callout__line', el),
    text: $('.callout__text', el),
  }));
  const box = {};
  let calloutsOn = false;
  let lastY = window.scrollY;
  let navHidden = false;
  let navScrolled = false;
  let lastMeter = -1;

  nav.addEventListener('focusin', () => { nav.classList.remove('is-hidden'); navHidden = false; });

  gsap.ticker.add((time, deltaMs) => {
    const dt = Math.min(deltaMs / 1000, 0.05);
    const y = window.scrollY;

    // Sticky nav: hide going down, reveal going up.
    const dy = y - lastY;
    if (Math.abs(dy) > 4) {
      const hide = dy > 0 && y > window.innerHeight * 0.3;
      if (hide !== navHidden) { nav.classList.toggle('is-hidden', hide); navHidden = hide; }
      lastY = y;
    }
    const scrolled = y > 24;
    if (scrolled !== navScrolled) { nav.classList.toggle('is-scrolled', scrolled); navScrolled = scrolled; }

    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    bar.style.transform = `scaleX(${clamp(y / max).toFixed(4)})`;

    if (!scene || !keyframes.length) return;
    const { hw } = scene.viewport();
    scene.setTarget(poseAt(y, hw));
    scene.tick(dt);

    const ex = scene.current.ex;
    if (Math.abs(ex - lastMeter) > 0.002) {
      meter.style.transform = `scaleX(${clamp(ex).toFixed(3)})`;
      lastMeter = ex;
    }

    const vis = clamp((ex - 0.7) / 0.25) * clamp(scene.current.fade);
    if (vis <= 0.001) {
      if (calloutsOn) {
        callouts.forEach((c) => { c.el.style.opacity = '0'; });
        calloutsOn = false;
      }
      return;
    }
    calloutsOn = true;
    const W = window.innerWidth;
    const cx = W / 2;
    const wide = W > 760; // at or below 760px the CSS shows numbered dots only
    scene.bounds(box);
    // Label columns sit just outside the model's screen bounds, so text never covers a part.
    const colL = Math.max(box.minX - 28, 210);
    const colR = Math.min(box.maxX + 28, W - 210);
    const cols = { L: [], R: [] };
    callouts.forEach((c, i) => {
      scene.project(c.id, c.p);
      const left = !c.up && c.p.x < cx;
      if (left !== c.left) { c.el.classList.toggle('is-left', left); c.left = left; }
      c.el.style.transform = `translate3d(${c.p.x.toFixed(1)}px, ${c.p.y.toFixed(1)}px, 0)`;
      c.el.style.opacity = clamp(vis * 1.5 - i * 0.08).toFixed(3);
      if (!c.up && wide) cols[left ? 'L' : 'R'].push(c);
    });
    // Stack each column top to bottom, keeping labels at least GAP apart.
    const GAP = 62;
    for (const side of ['L', 'R']) {
      let prev = -Infinity;
      cols[side].sort((a, b) => a.p.y - b.p.y).forEach((c) => {
        const ty = Math.max(c.p.y, prev + GAP);
        prev = ty;
        const dx = (side === 'L' ? colL : colR) - c.p.x;
        const dy = ty - c.p.y;
        const len = Math.hypot(dx, dy);
        c.line.style.cssText = `left:0;right:auto;top:0;width:${len.toFixed(1)}px;transform-origin:0 0;transform:rotate(${Math.atan2(dy, dx).toFixed(4)}rad)`;
        c.text.style.cssText = side === 'L'
          ? `left:auto;right:${(-dx + 8).toFixed(1)}px;top:${(dy - 9).toFixed(1)}px`
          : `right:auto;left:${(dx + 8).toFixed(1)}px;top:${(dy - 9).toFixed(1)}px`;
      });
    }
  });
}

function setupPointer() {
  if (!finePointer || reduced) return;
  window.addEventListener('pointermove', (e) => {
    if (!scene) return;
    scene.setPointer((e.clientX / window.innerWidth - 0.5) * 2, (e.clientY / window.innerHeight - 0.5) * 2);
  }, { passive: true });
}

let resizeRaf = 0;
function setupResize() {
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => { if (scene) scene.resize(); });
  });
  ScrollTrigger.addEventListener('refresh', buildKeyframes);
}

/* =========================================================
   Intro
   ========================================================= */

function playIntro() {
  cancelAnimationFrame(loader.raf);
  const unlock = () => {
    html.classList.remove('is-loading');
    if (lenis) lenis.start();
  };

  if (reduced) {
    gsap.to(loader.el, { autoAlpha: 0, duration: 0.3, onComplete: () => loader.el.remove() });
    unlock();
    return;
  }

  const tl = gsap.timeline();
  tl.to('.loader__top, .loader__bottom', { autoAlpha: 0, y: -20, duration: 0.5, ease: 'power3.in', stagger: 0.05 })
    .to(loader.el, { yPercent: -100, duration: 1.15, ease: 'expo.inOut' }, '-=0.1')
    .add(unlock, '-=0.6')
    .to(heroChars, { yPercent: 0, duration: 1.5, ease: 'expo.out', stagger: 0.022 }, '-=0.55')
    .to(intro, { v: 1, duration: 2.2, ease: 'expo.out' }, '<')
    .to('[data-hero-fade]', { autoAlpha: 1, y: 0, duration: 1.2, ease: 'expo.out', stagger: 0.07 }, '<0.35')
    .to('.nav > *', { autoAlpha: 1, y: 0, duration: 1, ease: 'expo.out', stagger: 0.06 }, '<0.1')
    .add(() => loader.el.remove());
}

/* =========================================================
   Boot
   ========================================================= */

const SHOTS = [
  { finish: 'graphite', bg: '#141416', pose: { x: 0, y: 0, s: 1.0, rx: 0.22, ry: -0.62 } },
  { finish: 'sand', bg: '#1c1a17', pose: { x: -0.55, y: 1.0, s: 1.85, rx: 0.12, ry: -1.25, rz: 0.06 } },
  { finish: 'moss', bg: '#141612', pose: { x: 0, y: 0, s: 1.05, rx: 0.06, ry: -1.38 } },
  { finish: 'ice', bg: '#16181a', pose: { x: 0, y: 0.1, s: 1.0, rx: 1.0, ry: -0.3 } },
  { finish: 'graphite', bg: '#0f0f10', pose: { x: 0, y: -0.05, s: 0.7, rx: 0.25, ry: -0.55, ex: 0.75 } },
];

async function boot() {
  loaderLoop();
  prepareText();
  setupLenis();
  setupLinks();
  setupFinishControls();
  setupQuantity();
  setupBuy();
  setupNewsletter();
  initCursor();
  if (!reduced) initMagnetic();
  createAncDemo({ root: $('#silence'), reduced });

  const fontsReady = (document.fonts ? Promise.race([document.fonts.ready, wait(4000)]) : Promise.resolve())
    .then(() => progress('fonts', 1, 'Fetching renderer'));

  try {
    const mod = await import('./scene.js');
    progress('three', 1, 'Building the model');
    scene = await mod.createHeadphones($('#webgl'), {
      finish: state.finish,
      mobile: mqMobile.matches,
      reduced,
      onStep: (s) => progress(s, 1, STEP_LABELS[s]),
    });
    const small = mqMobile.matches;
    const sizes = [[900, 1100], [1400, 1000], [900, 1100], [900, 1100], [1400, 1000]];
    const urls = [];
    for (let i = 0; i < SHOTS.length; i++) {
      const [w, h] = sizes[i];
      const scale = small ? 0.6 : 1;
      const [url] = await scene.renderShots([SHOTS[i]], Math.round(w * scale), Math.round(h * scale));
      urls.push(url);
      progress('shots', (i + 1) / SHOTS.length, `Rendering finishes ${i + 1}/${SHOTS.length}`);
    }
    urls.forEach((url, i) => {
      const img = $(`img[data-shot="${i}"]`);
      if (img) img.src = url;
    });
  } catch (err) {
    console.warn('[halcyon] 3D unavailable, continuing without it.', err);
    html.classList.add('no-webgl');
    scene = null;
    ['three', 'model', 'environment', 'compile', 'shots'].forEach((k) => progress(k, 1));
  }

  await fontsReady;
  setupStory();
  setupGallery();
  setupReveals();
  setupCounters();
  setupNavCurrent();
  setupPointer();
  setupResize();
  ScrollTrigger.refresh();
  buildKeyframes();
  if (scene) {
    const { hw } = scene.viewport();
    scene.jump({ ...poseAt(0, hw) });
  }
  startFrameLoop();
  progress('layout', 1, 'Ready');

  await loaderFull();
  playIntro();
}

boot();
