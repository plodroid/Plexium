// Forma — entry module.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { reducedMotion, clamp, lerp, pad, fmt, wait, debounce, onVisible } from './env.js';
import { initScramble, scramble, setScrambleText } from './scramble.js';
import { splitLines, splitRoll } from './split.js';
import { initCursor } from './cursor.js';
import { initProjects } from './projects.js';
import { initForm } from './form.js';

gsap.registerPlugin(ScrollTrigger);
const expoInOut = (t) => (t === 0 ? 0 : t === 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2);

let lenis = null;
const getLenis = () => lenis;
const root = document.documentElement;
window.scrollTo(0, 0);

/* ---------- Smooth scroll ---------- */
function initLenis() {
  if (reducedMotion) return;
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

function scrollToTarget(target, after) {
  if (target === null || target === undefined) return;
  if (lenis) { lenis.scrollTo(target, { duration: 1.6, easing: expoInOut, onComplete: after }); return; }
  if (typeof target === 'number') { window.scrollTo({ top: target, behavior: reducedMotion ? 'auto' : 'smooth' }); return; }
  { target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' }); after && setTimeout(after, reducedMotion ? 0 : 700); }
}

function initAnchors() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.hasAttribute('data-menu-link')) return;
    const id = a.getAttribute('href');
    const target = id === '#top' ? document.body : document.querySelector(id);
    if (!target) return;
    e.preventDefault();
    if (a.hasAttribute('data-cta')) {
      scrollToTarget(document.querySelector('#enquiry'), () => form && form.focusFirst());
    } else scrollToTarget(id === '#top' ? 0 : target);
  });
}

/* ---------- Theme ---------- */
function initTheme() {
  const btn = document.querySelector('[data-theme-toggle]');
  const label = btn.querySelector('[data-scramble-target]');
  const meta = document.querySelector('meta[name="theme-color"]');
  const apply = (theme, animate) => {
    root.dataset.theme = theme;
    const nextLabel = theme === 'dark' ? 'Light' : 'Dark';
    btn.setAttribute('aria-label', `Switch to ${nextLabel.toLowerCase()} theme`);
    if (animate) setScrambleText(label, nextLabel); else { label.textContent = nextLabel; label.dataset.scrambleText = nextLabel; }
    meta.setAttribute('content', theme === 'dark' ? '#0f0f0e' : '#ecebe7');
  };
  apply(root.dataset.theme === 'dark' ? 'dark' : 'light', false);
  btn.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    apply(next, true);
    try { localStorage.setItem('forma-theme', next); } catch (err) { /* storage unavailable */ }
  });
}

/* ---------- Grid overlay ---------- */
function initGridToggle() {
  const toggle = () => root.classList.toggle('show-grid');
  document.querySelector('[data-grid-toggle]')?.addEventListener('click', toggle);
  document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'g' || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target;
    if (t.closest && t.closest('input, textarea, select, [contenteditable]')) return;
    toggle();
  });
}

/* ---------- Nav ---------- */
function initNav() {
  const nav = document.querySelector('[data-nav]');
  let lastY = window.scrollY, ticking = false;
  const update = () => {
    ticking = false;
    const y = window.scrollY;
    const dy = y - lastY;
    lastY = y;
    if (root.classList.contains('menu-open')) return;
    if (Math.abs(dy) > 2) nav.classList.toggle('is-hidden', dy > 0 && y > innerHeight * 0.6);
    nav.classList.toggle('is-solid', y > innerHeight * 1.6);
  };
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();
}

/* ---------- Menu ---------- */
function initMenu() {
  const menu = document.querySelector('#menu');
  const openBtn = document.querySelector('[data-menu-open]');
  const closeBtn = menu.querySelector('[data-menu-close]');
  const texts = menu.querySelectorAll('.menu__text');
  const fades = menu.querySelectorAll('.menu__idx, .menu__note, .menu__foot > *, .menu__top > *');
  let open = false;

  const tl = gsap.timeline({ paused: true })
    .set(menu, { visibility: 'visible' })
    .fromTo(menu, { clipPath: 'inset(0% 0% 100% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: reducedMotion ? 0.01 : 0.95, ease: 'expo.inOut' })
    .fromTo(texts, { yPercent: 110 }, { yPercent: 0, duration: reducedMotion ? 0.01 : 1.1, ease: 'expo.out', stagger: 0.06 }, reducedMotion ? 0 : '-=0.5')
    .fromTo(fades, { opacity: 0 }, { opacity: 1, duration: 0.6, stagger: 0.02 }, reducedMotion ? 0 : '-=0.9');
  tl.eventCallback('onReverseComplete', () => gsap.set(menu, { visibility: 'hidden' }));

  const show = () => {
    if (open) return;
    open = true;
    root.classList.add('menu-open');
    menu.setAttribute('aria-hidden', 'false');
    openBtn.setAttribute('aria-expanded', 'true');
    lenis?.stop();
    tl.timeScale(1).play();
    closeBtn.focus({ preventScroll: true });
  };
  const hide = (after) => {
    if (!open) return;
    open = false;
    root.classList.remove('menu-open');
    menu.setAttribute('aria-hidden', 'true');
    openBtn.setAttribute('aria-expanded', 'false');
    lenis?.start();
    tl.timeScale(1.7).reverse();
    if (after) setTimeout(after, reducedMotion ? 0 : 420);
    else openBtn.focus({ preventScroll: true });
  };
  openBtn.addEventListener('click', show);
  closeBtn.addEventListener('click', () => hide());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) hide(); });
  menu.querySelectorAll('[data-menu-link]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    const target = document.querySelector(a.getAttribute('href'));
    hide(() => scrollToTarget(target));
  }));
}

/* ---------- Preloader ---------- */
async function runPreloader(ready) {
  const el = document.querySelector('.preloader');
  if (!el) return;
  const out = el.querySelector('[data-count-out]');
  const bar = el.querySelector('.preloader__bar span');
  const label = el.querySelector('[data-preload-label]');
  const state = { v: 0 };
  const render = () => {
    out.textContent = Math.round(state.v);
    bar.style.transform = `scaleX(${state.v / 100})`;
  };
  const safeReady = Promise.race([ready.catch(() => {}), wait(7000)]);

  if (reducedMotion) {
    await safeReady;
    state.v = 100; render();
    el.remove();
    return;
  }
  await Promise.all([gsap.to(state, { v: 86, duration: 1.9, ease: 'power3.inOut', onUpdate: render }).then(), safeReady]);
  await gsap.to(state, { v: 100, duration: 0.6, ease: 'expo.out', onUpdate: render }).then();
  scramble(label, 'Model ready', { duration: 300 });
  await wait(180);
  await gsap.timeline()
    .to(el.querySelector('.preloader__inner'), { yPercent: -6, opacity: 0, duration: 0.6, ease: 'expo.in' })
    .to(el, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.15, ease: 'expo.inOut' }, '-=0.25')
    .then();
  el.remove();
}

/* ---------- Hero ---------- */
async function initHero() {
  const section = document.querySelector('.hero');
  const canvas = section.querySelector('.hero__canvas');
  const time = section.querySelector('[data-hud-time]');
  const az = section.querySelector('[data-hud-az]');
  try {
    const { createHero } = await import('./hero.js');
    const hero = createHero({
      section, canvas, reduced: reducedMotion,
      onHud: (t, a) => { time.textContent = t; az.textContent = a; },
    });
    ScrollTrigger.create({
      trigger: section, start: 'top top', end: 'bottom bottom',
      onUpdate: (self) => hero.setProgress(self.progress),
    });
    if (reducedMotion) hero.setProgress(0.3);
    await hero.ready;
  } catch (err) {
    console.warn('[forma] WebGL hero unavailable:', err);
    section.classList.add('no-webgl');
    canvas.style.display = 'none';
  }
}

function heroIntro() {
  const chars = document.querySelectorAll('.wm__c');
  const meta = document.querySelectorAll('.hero__top > *, .hero__hud > *');
  if (reducedMotion) return;
  gsap.to(chars, { yPercent: 0, duration: 1.5, ease: 'expo.out', stagger: 0.07 });
  gsap.to(meta, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: 0.05, delay: 0.35 });
  gsap.to('.hero__wordmark', {
    yPercent: -16, ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom bottom', scrub: true },
  });
  gsap.to('.hero__top', {
    opacity: 0, ease: 'none',
    scrollTrigger: { trigger: '.hero', start: '10% top', end: '40% top', scrub: true },
  });
}

/* ---------- Text reveals ---------- */
function initStatement() {
  const el = document.querySelector('[data-split-lines]');
  if (!el) return;
  let revealed = reducedMotion;
  const build = () => {
    const lines = splitLines(el);
    if (!revealed) gsap.set(lines, { yPercent: 105 });
    return lines;
  };
  build();
  if (!reducedMotion) {
    ScrollTrigger.create({
      trigger: el, start: 'top 78%', once: true,
      onEnter: () => {
        revealed = true;
        gsap.to(el.querySelectorAll('.line__inner'), { yPercent: 0, duration: 1.3, ease: 'expo.out', stagger: 0.09 });
      },
    });
  }
  let lastW = innerWidth;
  window.addEventListener('resize', debounce(() => {
    if (innerWidth === lastW) return;
    lastW = innerWidth;
    build();
    ScrollTrigger.refresh();
  }, 200));
}

function initReveals() {
  if (reducedMotion) return;
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 88%', once: true,
    onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 1.2, ease: 'expo.out', stagger: 0.08, clearProps: 'transform' }),
  });
  document.querySelectorAll('.sec-head').forEach((h) => {
    const rule = h.querySelector('.rule');
    const labels = h.querySelectorAll('.label');
    gsap.set(labels, { opacity: 0, y: 10 });
    ScrollTrigger.create({
      trigger: h, start: 'top 90%', once: true,
      onEnter: () => {
        gsap.to(rule, { scaleX: 1, duration: 1.4, ease: 'expo.inOut' });
        gsap.to(labels, { opacity: 1, y: 0, duration: 0.9, ease: 'expo.out', stagger: 0.06, delay: 0.3 });
        labels.forEach((l) => { if (!l.children.length) scramble(l, l.textContent, { duration: 600 }); });
      },
    });
  });
}

/* ---------- Configurator ---------- */
async function initConfigurator() {
  const stage = document.querySelector('.config__stage');
  const canvas = stage.querySelector('.config__canvas');
  const { createConfigurator, computeStats } = await import('./configurator.js');
  let api = null;
  try { api = createConfigurator({ stage, canvas, reduced: reducedMotion }); }
  catch (err) { console.warn('[forma] WebGL configurator unavailable:', err); stage.classList.add('no-webgl'); }

  const inputs = { floors: '#c-floors', twist: '#c-twist', cant: '#c-cant' };
  const outs = {
    floors: document.querySelector('[data-out="floors"]'),
    twist: document.querySelector('[data-out="twist"]'),
    cant: document.querySelector('[data-out="cant"]'),
  };
  const statEls = {};
  document.querySelectorAll('[data-stat]').forEach((el) => { statEls[el.dataset.stat] = el; });
  const notes = document.querySelector('[data-notes]');
  const shown = { gfa: 0, height: 0, floors: 0, pct: 0, over: 0, tps: 0 };
  const DEC = { gfa: 0, height: 1, floors: 0, pct: 0, over: 1, tps: 1 };
  const PRESETS = {
    slab: { floors: 5, twist: 0, cant: 0 },
    stack: { floors: 14, twist: 0, cant: 6.5 },
    twist: { floors: 22, twist: 90, cant: 1.5 },
    tower: { floors: 28, twist: 30, cant: 2.5 },
  };
  const read = () => ({
    floors: +document.querySelector(inputs.floors).value,
    twist: +document.querySelector(inputs.twist).value,
    cant: +document.querySelector(inputs.cant).value,
  });
  let lastNotes = '';
  const update = (fromPreset) => {
    const s = read();
    outs.floors.textContent = pad(s.floors);
    outs.twist.textContent = `${s.twist}°`;
    outs.cant.textContent = `${s.cant.toFixed(1)} m`;
    api && api.set(s);
    const st = computeStats(s);
    Object.keys(DEC).forEach((k) => {
      const el = statEls[k];
      if (!el) return;
      const render = () => { el.textContent = k === 'floors' ? pad(Math.round(shown[k])) : fmt(shown[k], DEC[k]); };
      if (reducedMotion) { shown[k] = st[k]; render(); return; }
      gsap.to(shown, { [k]: st[k], duration: 0.8, ease: 'expo.out', overwrite: 'auto', onUpdate: render });
    });
    const html = st.notes.map((n) => `<li class="${n.flag ? 'is-flag' : ''}">${n.text}</li>`).join('');
    if (html !== lastNotes) { lastNotes = html; notes.innerHTML = html; }
    if (!fromPreset) document.querySelectorAll('[data-preset]').forEach((b) => b.classList.remove('is-active'));
  };
  Object.values(inputs).forEach((sel) => document.querySelector(sel).addEventListener('input', () => update(false)));
  document.querySelectorAll('[data-preset]').forEach((btn) => btn.addEventListener('click', () => {
    const p = PRESETS[btn.dataset.preset];
    document.querySelector(inputs.floors).value = p.floors;
    document.querySelector(inputs.twist).value = p.twist;
    document.querySelector(inputs.cant).value = p.cant;
    document.querySelectorAll('[data-preset]').forEach((b) => b.classList.toggle('is-active', b === btn));
    update(true);
  }));
  update(false);
}

/* ---------- Process (pinned horizontal) ---------- */
function initProcess() {
  const section = document.querySelector('.process');
  const pin = section.querySelector('.process__pin');
  const viewport = section.querySelector('.process__viewport');
  const track = section.querySelector('.process__track');
  const bar = section.querySelector('.process__progress span');
  const label = section.querySelector('[data-process-stage]');
  const stages = [...section.querySelectorAll('.stage')];
  let current = 1;

  if (reducedMotion) { section.classList.add('is-static'); return; }

  const dist = () => Math.max(0, track.scrollWidth - viewport.clientWidth);
  const tween = gsap.to(track, {
    x: () => -dist(), ease: 'none',
    scrollTrigger: {
      trigger: pin, pin: true, start: 'top top', end: () => `+=${dist()}`, refreshPriority: 1,
      scrub: 1, invalidateOnRefresh: true,
      onUpdate(self) {
        bar.style.transform = `scaleX(${self.progress})`;
        const n = clamp(Math.floor(self.progress * stages.length * 0.999) + 1, 1, stages.length);
        if (n !== current) { current = n; scramble(label, `Stage ${pad(n)} / ${pad(stages.length)}`, { duration: 360 }); }
      },
    },
  });
  stages.forEach((st) => {
    gsap.fromTo(st.querySelector('.stage__num'), { xPercent: 18 }, {
      xPercent: -10, ease: 'none',
      scrollTrigger: { trigger: st, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true },
    });
    gsap.fromTo(st.querySelectorAll('.stage__body > *'), { opacity: 0, y: 24 }, {
      opacity: 1, y: 0, duration: 1, ease: 'expo.out', stagger: 0.06,
      scrollTrigger: { trigger: st, containerAnimation: tween, start: 'left 70%', toggleActions: 'play none none reverse' },
    });
  });
}

/* ---------- Marquee ---------- */
function initMarquee() {
  const el = document.querySelector('[data-marquee]');
  if (!el) return;
  const track = el.querySelector('.marquee__track');
  const group = track.querySelector('.marquee__group');
  const clone = group.cloneNode(true);
  clone.setAttribute('aria-hidden', 'true');
  track.appendChild(clone);
  if (reducedMotion) return;

  let x = 0, skew = 0, dir = 1, inView = false, hover = 0, hoverT = 0;
  let w = group.offsetWidth;
  window.addEventListener('resize', debounce(() => { w = group.offsetWidth; }, 150));
  onVisible(el, (v) => { inView = v; });
  el.addEventListener('mouseenter', () => { hoverT = 1; });
  el.addEventListener('mouseleave', () => { hoverT = 0; });

  gsap.ticker.add((time, deltaMs) => {
    if (!inView || !w) return;
    const dt = Math.min(0.05, deltaMs / 1000);
    const v = lenis ? lenis.velocity : 0;
    if (Math.abs(v) > 0.5) dir = v > 0 ? 1 : -1;
    hover = lerp(hover, hoverT, 0.08);
    const speed = (42 + Math.min(Math.abs(v), 80) * 22) * (1 - hover * 0.75);
    x -= dir * speed * dt;
    if (x <= -w) x += w;
    if (x > 0) x -= w;
    skew = lerp(skew, clamp(-v * 0.22, -9, 9), 0.12);
    track.style.transform = `translate3d(${x.toFixed(2)}px,0,0) skewX(${skew.toFixed(3)}deg)`;
  });
}

/* ---------- Counters ---------- */
function initCounters() {
  document.querySelectorAll('[data-count]').forEach((el) => {
    const target = +el.dataset.count;
    if (reducedMotion) { el.textContent = fmt(target); return; }
    const o = { v: 0 };
    el.textContent = '0';
    ScrollTrigger.create({
      trigger: el, start: 'top 88%', once: true,
      onEnter: () => gsap.to(o, { v: target, duration: 2.2, ease: 'expo.out', onUpdate: () => { el.textContent = fmt(Math.round(o.v)); } }),
    });
  });
}

/* ---------- Copenhagen clock ---------- */
function initClock() {
  const full = document.querySelector('[data-clock]');
  const short = document.querySelector('[data-clock-short]');
  const status = document.querySelector('[data-clock-status]');
  const dot = document.querySelector('[data-clock-dot]');
  const fmtTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Copenhagen', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const fmtParts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Copenhagen', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false, timeZoneName: 'short' });
  let lastStatus = '';
  const tick = () => {
    const now = new Date();
    const t = fmtTime.format(now);
    full.textContent = t;
    short.textContent = `CPH ${t.slice(0, 5)}`;
    const parts = Object.fromEntries(fmtParts.formatToParts(now).map((p) => [p.type, p.value]));
    const mins = (+parts.hour % 24) * 60 + +parts.minute;
    const weekday = !['Sat', 'Sun'].includes(parts.weekday);
    const open = weekday && mins >= 8 * 60 + 30 && mins < 17 * 60;
    const s = open
      ? `Studio open — ${parts.timeZoneName}`
      : `Studio closed — we reply next working day (${parts.timeZoneName})`;
    if (s !== lastStatus) { lastStatus = s; status.textContent = s; dot.classList.toggle('is-open', open); }
  };
  tick();
  setInterval(tick, 1000);
}

/* ---------- Boot ---------- */
let form = null;

async function boot() {
  initLenis();
  initTheme();
  initCursor();
  initScramble();
  initAnchors();
  initGridToggle();
  initNav();
  initMenu();
  splitRoll(document.querySelector('[data-roll]'));

  if (!reducedMotion) {
    gsap.set('.wm__c', { yPercent: 105 });
    gsap.set('.hero__top > *, .hero__hud > *', { opacity: 0, y: 14 });
  }

  const fonts = document.fonts ? document.fonts.ready : Promise.resolve();
  const heroReady = initHero();
  await runPreloader(Promise.all([fonts, heroReady]));

  heroIntro();
  lenis?.start();
  initStatement();
  initReveals();
  initProjects({ getLenis });
  await initConfigurator().catch((err) => console.warn('[forma] configurator failed:', err));
  initProcess();
  initMarquee();
  initCounters();
  initClock();
  form = initForm();
  initScramble();
  ScrollTrigger.refresh();
}

boot();
