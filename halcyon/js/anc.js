// Interactive ANC demo: the grey lines are ambient noise riding on top of the
// music signal (accent). Cancellation collapses the noise onto the music.
import { gsap } from 'gsap';

const ENVIRONMENTS = {
  train: { db: 82, low: 1.0, mid: 0.4, high: 0.22 },
  cafe: { db: 68, low: 0.3, mid: 1.0, high: 0.55 },
  cabin: { db: 86, low: 0.75, mid: 0.3, high: 0.95 },
};
const MAX_REDUCTION = 42; // dB

// 1D value noise from a fixed random table: cheap and stable between frames.
const TABLE = new Float32Array(512);
let seed = 7;
for (let i = 0; i < TABLE.length; i++) {
  seed = (seed * 16807) % 2147483647;
  TABLE[i] = seed / 2147483647;
}
function noise1d(x) {
  const i = Math.floor(x);
  const f = x - i;
  const a = TABLE[i & 511];
  const b = TABLE[(i + 1) & 511];
  const u = f * f * (3 - 2 * f);
  return a + (b - a) * u;
}

export function createAncDemo({ root, reduced = false }) {
  const canvas = root.querySelector('#anc-canvas');
  const range = root.querySelector('#anc-range');
  const output = root.querySelector('#anc-out');
  const toggle = root.querySelector('#anc-toggle');
  const ambientEl = root.querySelector('#anc-ambient');
  const earEl = root.querySelector('#anc-ear');
  const modeEl = root.querySelector('#anc-mode');
  const envButtons = [...root.querySelectorAll('[data-env]')];
  const ctx = canvas.getContext('2d');

  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#ff5b2e';
  const state = {
    target: Number(range.value) / 100,
    cancel: Number(range.value) / 100,
    env: 'train',
    mix: { ...ENVIRONMENTS.train },
    level: ENVIRONMENTS.train.db,
    shownAmbient: ENVIRONMENTS.train.db,
    shownEar: ENVIRONMENTS.train.db,
  };
  let width = 0;
  let height = 0;
  let dpr = 1;
  let running = false;
  let raf = 0;
  let last = performance.now();
  let time = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function setTarget(v, fromUser = false) {
    state.target = Math.min(1, Math.max(0, v));
    const pct = Math.round(state.target * 100);
    if (!fromUser) range.value = String(pct);
    range.style.setProperty('--val', `${pct}%`);
    output.textContent = `${pct}%`;
    toggle.setAttribute('aria-checked', String(pct > 0));
    toggle.classList.toggle('is-on', pct > 0);
  }

  function setEnv(name) {
    if (!ENVIRONMENTS[name]) return;
    state.env = name;
    envButtons.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.env === name)));
    const e = ENVIRONMENTS[name];
    gsap.to(state.mix, { low: e.low, mid: e.mid, high: e.high, duration: reduced ? 0 : 1.2, ease: 'power3.inOut' });
    gsap.to(state, { level: e.db, duration: reduced ? 0 : 1.2, ease: 'power3.inOut' });
  }

  function wave(x, t, i, cancel) {
    const m = state.mix;
    const music = Math.sin(x * 0.011 - t * 1.5) * 0.55 + Math.sin(x * 0.019 - t * 0.9 + 1.2) * 0.22;
    const low = Math.sin(x * 0.006 + t * 1.1 + i * 0.8) * 0.9 + Math.sin(x * 0.0037 - t * 0.6 + i) * 0.5;
    const mid = Math.sin(x * 0.034 - t * 3.3 + i * 1.7) * 0.45 + (noise1d(x * 0.03 + t * 2.5 + i * 13) - 0.5) * 1.3;
    const high = (noise1d(x * 0.16 + t * 18 + i * 41) - 0.5) * 1.4;
    const noise = (low * m.low + mid * m.mid + high * m.high) * (state.level / 86);
    return { music, noise: noise * (1 - cancel * 0.96) };
  }

  function draw() {
    if (!width) return;
    ctx.clearRect(0, 0, width, height);
    const cy = height / 2;
    const amp = height * 0.17;
    const cancel = state.cancel;

    // Baseline and ticks.
    ctx.strokeStyle = 'rgba(237,236,231,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, cy + 0.5);
    ctx.lineTo(width, cy + 0.5);
    for (let x = 0; x <= width; x += 48) {
      ctx.moveTo(x + 0.5, height - 10);
      ctx.lineTo(x + 0.5, height);
    }
    ctx.stroke();

    const stepX = width > 600 ? 3 : 4;
    const lines = 6;
    for (let i = 0; i < lines; i++) {
      ctx.beginPath();
      for (let x = 0; x <= width + stepX; x += stepX) {
        const env = Math.pow(Math.sin(Math.PI * Math.min(1, x / width)), 0.5);
        const { music, noise } = wave(x, time, i, cancel);
        const y = cy + (music + noise * (0.7 + i * 0.12)) * amp * env;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(237,236,231,${0.1 + i * 0.05 + (1 - cancel) * 0.06})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // The music signal itself: steady regardless of the room.
    ctx.beginPath();
    for (let x = 0; x <= width + stepX; x += stepX) {
      const env = Math.pow(Math.sin(Math.PI * Math.min(1, x / width)), 0.5);
      const { music } = wave(x, time, 0, 1);
      const y = cy + music * amp * env;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function updateReadouts(dt) {
    const ear = state.level - MAX_REDUCTION * state.cancel;
    const k = 1 - Math.exp(-dt * 8);
    state.shownAmbient += (state.level - state.shownAmbient) * k;
    state.shownEar += (ear - state.shownEar) * k;
    ambientEl.textContent = String(Math.round(state.shownAmbient));
    earEl.textContent = String(Math.round(state.shownEar));
    const pct = Math.round(state.target * 100);
    modeEl.textContent = pct === 0 ? 'Off' : pct === 100 ? 'Adaptive' : 'Manual';
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt * (reduced ? 0.25 : 1);
    state.cancel += (state.target - state.cancel) * (1 - Math.exp(-dt * 6));
    updateReadouts(dt);
    draw();
    if (running) raf = requestAnimationFrame(loop);
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  // Events.
  range.addEventListener('input', () => setTarget(Number(range.value) / 100, true));
  toggle.addEventListener('click', () => {
    const on = state.target === 0;
    const proxy = { v: state.target };
    gsap.to(proxy, {
      v: on ? 1 : 0,
      duration: reduced ? 0 : 1.1,
      ease: 'expo.out',
      onUpdate: () => setTarget(proxy.v),
    });
  });
  envButtons.forEach((b) => b.addEventListener('click', () => setEnv(b.dataset.env)));
  // Arrow keys move between environment radios.
  root.querySelector('[role="radiogroup"]').addEventListener('keydown', (e) => {
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const idx = envButtons.findIndex((b) => b.dataset.env === state.env);
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    const next = envButtons[(idx + dir + envButtons.length) % envButtons.length];
    next.focus();
    setEnv(next.dataset.env);
  });

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => (entry.isIntersecting ? start() : stop()), { rootMargin: '80px' }).observe(canvas);

  setTarget(state.target);
  setEnv('train');
  resize();
}
