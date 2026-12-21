// Ferment & Co. — page behaviour.
import { ORIGINS, PRODUCTS, BREWS, BREW_ILLUS } from './data.js';
import { bagSVG } from './bag.js';

const root = document.documentElement;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const gsap = window.gsap;
const ScrollTrigger = window.ScrollTrigger;
const animated = Boolean(gsap && ScrollTrigger) && !reduced;

root.classList.add('js-ready');
if (!gsap || !ScrollTrigger) root.classList.add('no-gsap');
if (reduced) root.classList.add('reduced-motion');
if (animated) root.classList.add('anim');
if (gsap && ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
const gbp = (n) => `£${n.toFixed(2)}`;
const EASE = 'power3.out';
const EASE_IO = 'expo.inOut';

/* --------------------------------------------------------------------------
   Smooth scrolling
   -------------------------------------------------------------------------- */
let lenis = null;
if (animated && window.Lenis) {
  lenis = new window.Lenis({ duration: 1.15, easing: (t) => 1 - Math.pow(1 - t, 4), smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  lenis.stop();
}

function scrollToTarget(target) {
  const header = $('[data-header]');
  const offset = target === 0 ? 0 : -(header ? header.offsetHeight : 0);
  if (lenis) {
    lenis.scrollTo(target, { offset, duration: 1.4 });
  } else {
    const y = target === 0 ? 0 : target.getBoundingClientRect().top + window.scrollY + offset;
    window.scrollTo({ top: y, behavior: reduced ? 'auto' : 'smooth' });
  }
}

let scrollLocks = 0;
function lockScroll(on) {
  scrollLocks = Math.max(0, scrollLocks + (on ? 1 : -1));
  const locked = scrollLocks > 0;
  document.body.classList.toggle('is-locked', locked);
  if (lenis) (locked ? lenis.stop() : lenis.start());
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const id = a.getAttribute('href');
  if (id.length < 2) return;
  const target = document.querySelector(id);
  if (!target) return;
  e.preventDefault();
  if (mobileMenu.isOpen()) mobileMenu.close();
  if (cart.isOpen()) cart.close();
  // Wait a beat so drawers release the scroll lock first.
  requestAnimationFrame(() => scrollToTarget(id === '#top' ? 0 : target));
});

/* --------------------------------------------------------------------------
   Toasts
   -------------------------------------------------------------------------- */
const toastHost = $('[data-toasts]');
function toast(message, { action, onAction, duration = 3600 } = {}) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  const text = document.createElement('p');
  text.textContent = message;
  el.appendChild(text);
  if (action) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast__action';
    btn.textContent = action;
    btn.addEventListener('click', () => {
      onAction && onAction();
      dismiss();
    });
    el.appendChild(btn);
  }
  toastHost.appendChild(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-in')));
  // Keep the stack short.
  const all = $$('.toast', toastHost);
  if (all.length > 3) all[0].remove();
  let timer = setTimeout(dismiss, duration);
  el.addEventListener('mouseenter', () => clearTimeout(timer));
  el.addEventListener('mouseleave', () => (timer = setTimeout(dismiss, 1600)));
  function dismiss() {
    clearTimeout(timer);
    el.classList.remove('is-in');
    el.classList.add('is-out');
    setTimeout(() => el.remove(), 500);
  }
}

/* --------------------------------------------------------------------------
   Header & mobile menu
   -------------------------------------------------------------------------- */
const header = $('[data-header]');
let lastY = 0;
function onScrollHeader() {
  const y = window.scrollY;
  header.classList.toggle('is-scrolled', y > 40);
  const hide = y > lastY && y > window.innerHeight * 0.6 && !mobileMenu.isOpen();
  header.classList.toggle('is-hidden', hide);
  lastY = y;
}
window.addEventListener('scroll', onScrollHeader, { passive: true });

const mobileMenu = (() => {
  const el = $('#mobile-menu');
  const btn = $('[data-menu-toggle]');
  let open = false;
  function set(state) {
    open = state;
    el.classList.toggle('is-open', open);
    root.classList.toggle('menu-open', open);
    el.setAttribute('aria-hidden', String(!open));
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    lockScroll(open);
    if (open) header.classList.remove('is-hidden');
    if (open) setTimeout(() => $('a', el)?.focus({ preventScroll: true }), 400);
  }
  btn.addEventListener('click', () => set(!open));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open) {
      set(false);
      btn.focus();
    }
  });
  window.addEventListener('resize', () => {
    if (open && window.innerWidth > 900) set(false);
  });
  return { isOpen: () => open, close: () => open && set(false) };
})();

/* --------------------------------------------------------------------------
   Text splitting helpers
   -------------------------------------------------------------------------- */
function splitWords(el, wrap) {
  const walk = (node) => {
    Array.from(node.childNodes).forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const parts = child.textContent.split(/(\s+)/);
        const frag = document.createDocumentFragment();
        parts.forEach((p) => {
          if (!p) return;
          if (/^\s+$/.test(p)) frag.appendChild(document.createTextNode(' '));
          else frag.appendChild(wrap(p));
        });
        node.replaceChild(frag, child);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        walk(child);
      }
    });
  };
  walk(el);
}

const maskWord = (word) => {
  const outer = document.createElement('span');
  outer.className = 'w';
  const inner = document.createElement('span');
  inner.className = 'w__i';
  inner.textContent = word;
  outer.appendChild(inner);
  return outer;
};

/* --------------------------------------------------------------------------
   Scroll reveals
   -------------------------------------------------------------------------- */
function initReveals() {
  $$('.reveal-lines').forEach((el) => splitWords(el, maskWord));
  if (!animated) return;

  $$('.reveal-lines').forEach((el) => {
    gsap.fromTo(
      $$('.w__i', el),
      { yPercent: 110 },
      {
        yPercent: 0,
        duration: 1.1,
        ease: EASE,
        stagger: 0.045,
        scrollTrigger: { trigger: el, start: 'top 85%', once: true },
      }
    );
  });

  ScrollTrigger.batch('.reveal', {
    start: 'top 90%',
    once: true,
    onEnter: (batch) =>
      gsap.fromTo(batch, { autoAlpha: 0, y: 28 }, { autoAlpha: 1, y: 0, duration: 1, ease: EASE, stagger: 0.08, overwrite: true }),
  });

  $$('.section-head').forEach((head) => {
    const rule = $('.section-head__rule', head);
    const bits = $$('.section-head__num, .section-head__label', head);
    const tl = gsap.timeline({ scrollTrigger: { trigger: head, start: 'top 88%', once: true } });
    tl.fromTo(rule, { scaleX: 0 }, { scaleX: 1, duration: 1.3, ease: EASE_IO }).fromTo(
      bits,
      { autoAlpha: 0, y: 10 },
      { autoAlpha: 1, y: 0, duration: 0.7, ease: EASE, stagger: 0.08 },
      0.3
    );
  });

  // Image-free parallax layers.
  $$('[data-speed]').forEach((el) => {
    const speed = parseFloat(el.dataset.speed);
    gsap.to(el, {
      yPercent: speed * 100,
      ease: 'none',
      scrollTrigger: { trigger: el.closest('section') || el, start: 'top top', end: 'bottom top', scrub: true },
    });
  });

  // Footer wordmark rises letter by letter.
  const mark = $('.footer__wordmark');
  if (mark) {
    gsap.fromTo(
      mark.children,
      { yPercent: 100 },
      { yPercent: 0, duration: 1.4, ease: EASE, stagger: 0.12, scrollTrigger: { trigger: mark, start: 'top 95%', once: true } }
    );
  }
}

/* --------------------------------------------------------------------------
   Manifesto: words fill in as you read
   -------------------------------------------------------------------------- */
function initManifesto() {
  const el = $('[data-manifesto]');
  if (!el) return;
  splitWords(el, (word) => {
    const s = document.createElement('span');
    s.className = 'mw';
    s.textContent = word;
    return s;
  });
  if (!animated) return;
  const words = $$('.mw', el);
  gsap.fromTo(
    words,
    { opacity: 0.14 },
    {
      opacity: 1,
      ease: 'none',
      stagger: 0.12,
      scrollTrigger: { trigger: el, start: 'top 78%', end: 'bottom 45%', scrub: 0.6 },
    }
  );
}

/* --------------------------------------------------------------------------
   Intro
   -------------------------------------------------------------------------- */
let beans = null;
function runIntro() {
  const intro = $('.intro');
  const titleSpans = $$('.hero__title .line > span');
  const fades = $$('.hero .eyebrow, .hero__sub, .hero__meta');
  const done = () => {
    document.body.classList.remove('is-loading');
    intro.remove();
    lenis && lenis.start();
    beans && beans.reveal();
  };

  if (!animated) {
    done();
    return;
  }

  const counter = $('.intro__count');
  const count = { n: 0 };
  const tl = gsap.timeline({ delay: 0.15 });
  tl.fromTo('.intro__inner > *', { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: EASE, stagger: 0.08 })
    .to(count, {
      n: 412,
      duration: 1.2,
      ease: 'power2.inOut',
      onUpdate: () => (counter.textContent = String(Math.round(count.n)).padStart(3, '0')),
    }, 0.1)
    .to('.intro__inner', { autoAlpha: 0, y: -12, duration: 0.5, ease: 'power2.in' }, '+=0.1')
    .to(intro, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.05, ease: EASE_IO }, '-=0.15')
    .add(() => {
      document.body.classList.remove('is-loading');
      lenis && lenis.start();
      beans && beans.reveal();
    }, '-=0.6')
    .fromTo(titleSpans, { yPercent: 110 }, { yPercent: 0, duration: 1.2, ease: EASE, stagger: 0.11 }, '-=0.55')
    .fromTo(fades, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 1, ease: EASE, stagger: 0.08 }, '-=0.9')
    .add(() => intro.remove());
}

/* --------------------------------------------------------------------------
   Three.js scenes (loaded lazily so the page works without WebGL)
   -------------------------------------------------------------------------- */
function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (err) {
    return false;
  }
}
const hasWebGL = webglAvailable();

async function initHeroBeans() {
  const el = $('[data-beans]');
  if (!el || !hasWebGL) {
    el && el.classList.add('is-fallback');
    return;
  }
  try {
    const { initBeans } = await import('./beans.js');
    beans = initBeans(el, { reduced });
    if (!document.body.classList.contains('is-loading')) beans.reveal();
  } catch (err) {
    console.warn('Hero beans unavailable:', err);
    el.classList.add('is-fallback');
  }
}

/* --------------------------------------------------------------------------
   Origins
   -------------------------------------------------------------------------- */
const originsUI = (() => {
  const list = $('[data-origin-list]');
  const card = $('[data-origin-card]');
  let globe = null;
  let current = null;

  list.innerHTML = ORIGINS.map(
    (o, i) => `
    <li>
      <button type="button" class="origin-item" data-origin="${o.id}" aria-pressed="false">
        <span class="origin-item__num">0${i + 1}</span>
        <span class="origin-item__country">${o.country}</span>
        <span class="origin-item__region sc">${o.region}</span>
        <span class="origin-item__alt">${o.altitude.split(' masl')[0]}<small> m</small></span>
      </button>
    </li>`
  ).join('');

  function cardHTML(o) {
    return `
      <div class="origin-card__inner">
        <p class="sc origin-card__kicker">${o.region} <span aria-hidden="true">/</span> ${o.country}</p>
        <p class="origin-card__notes">${o.notes.map((n) => `<span>${n}</span>`).join('<i aria-hidden="true">, </i>')}</p>
        <p class="origin-card__cup">${o.cup}</p>
        <dl class="origin-card__facts">
          <div><dt class="sc">Altitude</dt><dd>${o.altitude}</dd></div>
          <div><dt class="sc">Process</dt><dd>${o.process}</dd></div>
          <div><dt class="sc">Varietal</dt><dd>${o.varietal}</dd></div>
          <div><dt class="sc">Harvest</dt><dd>${o.harvest}</dd></div>
          <div class="wide"><dt class="sc">Grown by</dt><dd>${o.producer}</dd></div>
        </dl>
      </div>`;
  }

  function select(id, { instant = false } = {}) {
    if (id === current) return;
    const o = ORIGINS.find((x) => x.id === id);
    if (!o) return;
    current = id;
    $$('.origin-item', list).forEach((b) => {
      const on = b.dataset.origin === id;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    globe && globe.select(id);

    if (!animated || instant) {
      card.innerHTML = cardHTML(o);
      return;
    }
    const old = $('.origin-card__inner', card);
    const swapIn = () => {
      card.innerHTML = cardHTML(o);
      const inner = $('.origin-card__inner', card);
      gsap.fromTo(inner, { clipPath: 'inset(0% 0% 100% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.8, ease: EASE_IO });
      gsap.fromTo($$('.origin-card__notes span, .origin-card__facts > div', inner), { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.7, ease: EASE, stagger: 0.04, delay: 0.2 });
    };
    if (old) {
      gsap.to(old, { clipPath: 'inset(100% 0% 0% 0%)', duration: 0.45, ease: 'power2.in', onComplete: swapIn });
    } else swapIn();
  }

  list.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-origin]');
    if (btn) select(btn.dataset.origin);
  });

  select(ORIGINS[0].id, { instant: true });

  async function initGlobeScene() {
    const el = $('[data-globe]');
    if (!hasWebGL) {
      el.classList.add('is-fallback');
      return;
    }
    try {
      const { initGlobe } = await import('./globe.js');
      globe = initGlobe(el, ORIGINS, { reduced, onSelect: (id) => select(id) });
      if (current) globe.select(current);
    } catch (err) {
      console.warn('Globe unavailable:', err);
      el.classList.add('is-fallback');
    }
  }

  return { initGlobeScene };
})();

/* --------------------------------------------------------------------------
   Cart
   -------------------------------------------------------------------------- */
const cart = (() => {
  const KEY = 'ferment-cart-v1';
  const FREE_SHIP = 30;
  const SHIPPING = 3.95;
  const drawer = $('[data-cart]');
  const overlay = $('[data-cart-overlay]');
  const list = $('[data-cart-list]');
  const empty = $('[data-cart-empty]');
  const openers = $$('[data-cart-open]');
  let items = {};
  let open = false;
  let returnFocus = null;

  try {
    items = JSON.parse(localStorage.getItem(KEY)) || {};
    Object.keys(items).forEach((id) => {
      if (!PRODUCTS.find((p) => p.id === id) || !(items[id] > 0)) delete items[id];
    });
  } catch (err) {
    items = {};
  }

  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
    } catch (err) {
      /* storage unavailable: keep in memory */
    }
  };

  function totals() {
    let count = 0;
    let subtotal = 0;
    for (const [id, qty] of Object.entries(items)) {
      const p = PRODUCTS.find((x) => x.id === id);
      count += qty;
      subtotal += p.price * qty;
    }
    const shipping = count === 0 || subtotal >= FREE_SHIP ? 0 : SHIPPING;
    return { count, subtotal, shipping, total: subtotal + shipping };
  }

  function render() {
    const { count, subtotal, shipping, total } = totals();
    $$('[data-cart-count]').forEach((el) => (el.textContent = count));
    $('[data-cart-items-label]').textContent = `${count} ${count === 1 ? 'bag' : 'bags'}`;
    $('[data-cart-subtotal]').textContent = gbp(subtotal);
    $('[data-cart-shipping]').textContent = count === 0 ? '—' : shipping === 0 ? 'Free' : gbp(shipping);
    $('[data-cart-total]').textContent = gbp(total);
    const remaining = FREE_SHIP - subtotal;
    $('[data-ship-msg]').innerHTML =
      count === 0
        ? `Spend <strong>${gbp(FREE_SHIP)}</strong> for free UK delivery.`
        : remaining > 0
        ? `You're <strong>${gbp(remaining)}</strong> away from free delivery.`
        : `Delivery is on us. It'll go out Wednesday.`;
    $('[data-ship-bar]').style.transform = `scaleX(${Math.min(1, subtotal / FREE_SHIP)})`;
    drawer.classList.toggle('is-empty', count === 0);

    const ids = Object.keys(items);
    // Rebuild rows, preserving existing nodes for a calmer update.
    $$('.cart-item', list).forEach((row) => {
      if (!items[row.dataset.id]) row.remove();
    });
    ids.forEach((id) => {
      const p = PRODUCTS.find((x) => x.id === id);
      let row = $(`.cart-item[data-id="${id}"]`, list);
      if (!row) {
        row = document.createElement('li');
        row.className = 'cart-item';
        row.dataset.id = id;
        row.innerHTML = `
          <div class="cart-item__thumb" aria-hidden="true">${bagSVG(p, 'thumb-' + p.id)}</div>
          <div class="cart-item__body">
            <div class="cart-item__top">
              <p class="cart-item__name">${p.name}</p>
              <p class="cart-item__line" data-line></p>
            </div>
            <p class="cart-item__meta sc">${p.origin} · 250g · ${gbp(p.price)}</p>
            <div class="cart-item__actions">
              <div class="stepper" role="group" aria-label="Quantity of ${p.name}">
                <button type="button" data-step="-1" aria-label="One fewer">−</button>
                <output data-qty aria-live="polite"></output>
                <button type="button" data-step="1" aria-label="One more">+</button>
              </div>
              <button type="button" class="cart-item__remove link" data-remove>Remove</button>
            </div>
          </div>`;
        list.appendChild(row);
        if (animated) gsap.fromTo(row, { autoAlpha: 0, x: 24 }, { autoAlpha: 1, x: 0, duration: 0.6, ease: EASE });
      }
      $('[data-qty]', row).textContent = items[id];
      $('[data-line]', row).textContent = gbp(p.price * items[id]);
    });
  }

  function bump() {
    $$('.cart-btn').forEach((b) => {
      b.classList.remove('is-bumped');
      void b.offsetWidth;
      b.classList.add('is-bumped');
    });
  }

  function add(id, qty = 1) {
    items[id] = (items[id] || 0) + qty;
    save();
    render();
    bump();
  }

  function setQty(id, qty) {
    if (qty <= 0) delete items[id];
    else items[id] = Math.min(qty, 20);
    save();
    render();
  }

  function setOpen(state) {
    if (state === open) return;
    open = state;
    drawer.classList.toggle('is-open', open);
    overlay.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', String(!open));
    openers.forEach((b) => b.setAttribute('aria-expanded', String(open)));
    lockScroll(open);
    if (open) {
      returnFocus = document.activeElement;
      setTimeout(() => $('[data-cart-close]', drawer)?.focus({ preventScroll: true }), 300);
    } else if (returnFocus && returnFocus.focus) {
      returnFocus.focus({ preventScroll: true });
    }
  }

  openers.forEach((b) => b.addEventListener('click', () => setOpen(true)));
  overlay.addEventListener('click', () => setOpen(false));
  $$('[data-cart-close]', drawer).forEach((b) => b.addEventListener('click', () => setOpen(false)));
  document.addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.key === 'Escape') setOpen(false);
    if (e.key === 'Tab') {
      // Keep focus inside the drawer.
      const focusables = $$('button, a[href], input, output[tabindex]', drawer).filter((el) => el.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const lastEl = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  list.addEventListener('click', (e) => {
    const row = e.target.closest('.cart-item');
    if (!row) return;
    const id = row.dataset.id;
    const step = e.target.closest('[data-step]');
    if (step) setQty(id, (items[id] || 0) + Number(step.dataset.step));
    if (e.target.closest('[data-remove]')) {
      const p = PRODUCTS.find((x) => x.id === id);
      const qty = items[id];
      if (animated) {
        gsap.to(row, { autoAlpha: 0, x: 24, duration: 0.35, ease: 'power2.in', onComplete: () => setQty(id, 0) });
      } else setQty(id, 0);
      toast(`${p.name} removed.`, { action: 'Undo', onAction: () => add(id, qty) });
    }
  });

  $('[data-checkout]').addEventListener('click', () => {
    const { count, total } = totals();
    if (!count) {
      toast('Your bag is empty — the shelf is just up there.');
      return;
    }
    items = {};
    save();
    render();
    setOpen(false);
    toast(`Order placed for ${gbp(total)}. This is a demo, so nothing was charged.`, { duration: 5200 });
  });

  render();
  return { add, isOpen: () => open, close: () => setOpen(false), open: () => setOpen(true) };
})();

/* --------------------------------------------------------------------------
   Shop
   -------------------------------------------------------------------------- */
function initShop() {
  const grid = $('[data-products]');
  const roastLabel = { light: 'Light roast', medium: 'Medium roast', dark: 'Dark roast' };
  grid.innerHTML = PRODUCTS.map(
    (p, i) => `
    <article class="product" data-roast="${p.roast}" data-id="${p.id}">
      <div class="product__media" data-tilt>
        <span class="product__glow" aria-hidden="true"></span>
        <span class="product__index sc" aria-hidden="true">No. ${String(i + 1).padStart(2, '0')}</span>
        <div class="product__bag">${bagSVG(p, 'card-' + p.id)}</div>
        <span class="product__shadow" aria-hidden="true"></span>
        <span class="product__roast sc"><i class="roast-dots roast-dots--${p.roast}" aria-hidden="true"><b></b><b></b><b></b></i>${roastLabel[p.roast]}</span>
      </div>
      <div class="product__info">
        <div class="product__row">
          <h3 class="product__name">${p.name}</h3>
          <span class="product__price">${gbp(p.price)}</span>
        </div>
        <p class="product__origin sc">${p.origin}</p>
        <p class="product__notes">${p.notes}</p>
        <div class="product__foot">
          <span class="product__date sc">Roasted ${p.roasted} · 250g</span>
          <button type="button" class="quick-add" data-add="${p.id}" aria-label="Add ${p.name} to bag">
            <span class="quick-add__label">Add to bag</span><span class="quick-add__plus" aria-hidden="true">+</span>
          </button>
        </div>
      </div>
    </article>`
  ).join('');

  const cards = $$('.product', grid);

  // Reveal.
  if (animated) {
    ScrollTrigger.batch(cards, {
      start: 'top 88%',
      once: true,
      onEnter: (batch) =>
        gsap.fromTo(
          batch,
          { autoAlpha: 0, y: 40, clipPath: 'inset(8% 0% 0% 0%)' },
          { autoAlpha: 1, y: 0, clipPath: 'inset(0% 0% 0% 0%)', duration: 1.1, ease: EASE, stagger: 0.1, clearProps: 'clipPath' }
        ),
    });
  }

  // Cursor-following light + tilt.
  $$('[data-tilt]', grid).forEach((media) => {
    let frame = 0;
    media.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = media.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        media.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
        media.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
        if (canHover && !reduced) {
          media.style.setProperty('--rx', `${((0.5 - py) * 9).toFixed(2)}deg`);
          media.style.setProperty('--ry', `${((px - 0.5) * 11).toFixed(2)}deg`);
        }
      });
    });
    media.addEventListener('pointerleave', () => {
      cancelAnimationFrame(frame);
      media.style.setProperty('--rx', '0deg');
      media.style.setProperty('--ry', '0deg');
    });
  });

  // Quick add.
  grid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-add]');
    if (!btn) return;
    const p = PRODUCTS.find((x) => x.id === btn.dataset.add);
    cart.add(p.id);
    btn.classList.add('is-added');
    $('.quick-add__label', btn).textContent = 'Added';
    clearTimeout(btn._t);
    btn._t = setTimeout(() => {
      btn.classList.remove('is-added');
      $('.quick-add__label', btn).textContent = 'Add to bag';
    }, 1600);
    toast(`${p.name} is in your bag.`, { action: 'View bag', onAction: () => cart.open() });
  });

  // Filters.
  const chips = $$('[data-filter]');
  let busy = null;
  chips.forEach((chip) =>
    chip.addEventListener('click', () => {
      const f = chip.dataset.filter;
      chips.forEach((c) => {
        const on = c === chip;
        c.classList.toggle('is-active', on);
        c.setAttribute('aria-pressed', String(on));
      });
      grid.dataset.filtered = f === 'all' ? '' : 'true';
      const match = (c) => f === 'all' || c.dataset.roast === f;
      const showing = cards.filter(match);
      const leaving = cards.filter((c) => !match(c) && !c.hidden);

      const swap = () => {
        cards.forEach((c) => (c.hidden = !match(c)));
        if (animated) {
          gsap.fromTo(showing, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: EASE, stagger: 0.07, overwrite: true });
          ScrollTrigger.refresh();
        }
      };
      if (busy) busy.kill();
      if (animated && leaving.length) {
        busy = gsap.to(leaving, { autoAlpha: 0, y: 12, duration: 0.28, ease: 'power2.in', onComplete: swap });
      } else swap();
    })
  );
}

/* --------------------------------------------------------------------------
   Brew guide
   -------------------------------------------------------------------------- */
function initBrew() {
  const tabs = $$('[data-brew-tabs] [role="tab"]');
  const ink = $('.tabs__ink');
  const panel = $('[data-brew-panel]');
  const specsEl = $('[data-brew-specs]');
  const stepsEl = $('[data-brew-steps]');
  const illus = $('[data-brew-illus]');
  const ring = $('[data-timer-ring]');
  const timeEl = $('[data-timer-time]');
  const totalEl = $('[data-timer-total]');
  const nowEl = $('[data-timer-now]');
  const toggle = $('[data-timer-toggle]');
  const reset = $('[data-timer-reset]');
  const C = 2 * Math.PI * 88;
  ring.style.strokeDasharray = `${C}`;

  let method = 'v60';
  let elapsed = 0;
  let running = false;
  let startAt = 0;
  let raf = 0;
  let currentStep = -1;

  const fmt = (s) => {
    s = Math.max(0, Math.floor(s));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  function moveInk(tab) {
    ink.style.width = `${tab.offsetWidth}px`;
    ink.style.transform = `translateX(${tab.offsetLeft}px)`;
  }

  function renderMethod() {
    const b = BREWS[method];
    specsEl.innerHTML = b.specs.map(([k, v]) => `<div><dt class="sc">${k}</dt><dd>${v}</dd></div>`).join('');
    stepsEl.innerHTML = b.steps
      .map((s, i) => {
        const end = b.steps[i + 1] ? b.steps[i + 1].at : b.total;
        return `
        <li class="step" data-step-i="${i}">
          <span class="step__time">${fmt(s.at)}</span>
          <div class="step__body">
            <h3 class="step__title">${s.title}</h3>
            <p>${s.text}</p>
            <span class="step__bar" aria-hidden="true"><span style="transition-duration:${reduced ? 0 : 0.2}s"></span></span>
          </div>
          <span class="visually-hidden">From ${fmt(s.at)} to ${fmt(end)}</span>
        </li>`;
      })
      .join('');
    illus.innerHTML = BREW_ILLUS[method];
    totalEl.textContent = `of ${fmt(b.total)}`;
    resetTimer();

    if (animated) {
      gsap.fromTo($$('.step', stepsEl), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: EASE, stagger: 0.07 });
      gsap.fromTo($$('.specs > div', specsEl), { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: EASE, stagger: 0.04 });
      $$('path', illus).forEach((p, i) => {
        const len = p.getTotalLength();
        gsap.fromTo(p, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1.4, ease: 'power2.inOut', delay: i * 0.08, clearProps: 'strokeDasharray,strokeDashoffset' });
      });
    }
  }

  function draw() {
    const b = BREWS[method];
    const t = Math.min(elapsed, b.total);
    timeEl.textContent = fmt(t);
    ring.style.strokeDashoffset = `${C * (1 - t / b.total)}`;
    let idx = -1;
    b.steps.forEach((s, i) => {
      if (t >= s.at) idx = i;
    });
    if (!running && elapsed === 0) idx = -1;
    $$('.step', stepsEl).forEach((li, i) => {
      li.classList.toggle('is-current', i === idx);
      li.classList.toggle('is-done', i < idx || (t >= b.total && i === idx));
      const start = b.steps[i].at;
      const end = b.steps[i + 1] ? b.steps[i + 1].at : b.total;
      const p = Math.max(0, Math.min(1, (t - start) / (end - start)));
      $('.step__bar > span', li).style.transform = `scaleX(${p})`;
    });
    if (idx !== currentStep) {
      currentStep = idx;
      if (idx >= 0) nowEl.innerHTML = `<strong>${b.steps[idx].title}.</strong> ${b.steps[idx].text}`;
    }
  }

  function tick(now) {
    const b = BREWS[method];
    elapsed = (now - startAt) / 1000;
    if (elapsed >= b.total) {
      elapsed = b.total;
      running = false;
      draw();
      setToggle('Again');
      nowEl.innerHTML = `<strong>Done.</strong> ${method === 'espresso' ? 'Stir it and taste.' : 'Give it a minute to cool — it opens up.'}`;
      toast(`${b.name} finished at ${fmt(b.total)}. Enjoy it.`);
      return;
    }
    draw();
    raf = requestAnimationFrame(tick);
  }

  function setToggle(label) {
    $('span', toggle).textContent = label;
    toggle.setAttribute('aria-pressed', String(running));
  }

  function startTimer() {
    const b = BREWS[method];
    if (elapsed >= b.total) elapsed = 0;
    running = true;
    startAt = performance.now() - elapsed * 1000;
    setToggle('Pause');
    raf = requestAnimationFrame(tick);
  }

  function pauseTimer() {
    running = false;
    cancelAnimationFrame(raf);
    setToggle('Resume');
    draw();
  }

  function resetTimer() {
    running = false;
    cancelAnimationFrame(raf);
    elapsed = 0;
    currentStep = -1;
    setToggle('Start');
    draw();
    nowEl.textContent =
      method === 'espresso' ? 'Start the timer as you start the shot.' : "Press start as the first water hits the coffee.";
  }

  toggle.addEventListener('click', () => (running ? pauseTimer() : startTimer()));
  reset.addEventListener('click', resetTimer);

  function selectTab(tab, focus = false) {
    tabs.forEach((t) => {
      const on = t === tab;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    if (focus) tab.focus();
    moveInk(tab);
    panel.setAttribute('aria-labelledby', tab.id);
    if (method !== tab.dataset.method) {
      method = tab.dataset.method;
      renderMethod();
    }
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', (e) => {
      let next = null;
      if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
      if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
      if (e.key === 'Home') next = tabs[0];
      if (e.key === 'End') next = tabs[tabs.length - 1];
      if (next) {
        e.preventDefault();
        selectTab(next, true);
      }
    });
  });

  renderMethod();
  const syncInk = () => moveInk(tabs.find((t) => t.classList.contains('is-active')));
  syncInk();
  window.addEventListener('resize', syncInk);
  document.fonts && document.fonts.ready.then(syncInk);
}

/* --------------------------------------------------------------------------
   Subscription builder
   -------------------------------------------------------------------------- */
function initSubscription() {
  const form = $('[data-builder]');
  const BASE = 11.5;
  const DISCOUNT = { weekly: 0.15, fortnightly: 0.12, monthly: 0.1 };
  const MULTI = { 1: 0, 2: 0.03, 3: 0.06 };
  const PER_MONTH = { weekly: 52 / 12, fortnightly: 26 / 12, monthly: 1 };
  const WORDS = { 1: 'One bag', 2: 'Two bags', 3: 'Three bags' };
  const FREQ = { weekly: 'every week', fortnightly: 'every other week', monthly: 'once a month' };
  const GRIND = { whole: 'whole bean', filter: 'ground for filter', espresso: 'ground for espresso', cafetiere: 'ground for cafetière' };
  const state = { frequency: 'fortnightly', bags: '2', grind: 'whole' };
  const priceEl = $('[data-sub-price]');
  const shown = { v: 0 };

  function nextTuesday() {
    const d = new Date();
    const day = d.getDay();
    let add = (2 - day + 7) % 7;
    // Orders close Monday midnight; on a Tuesday, the next roast is the following week.
    if (add === 0) add = 7;
    d.setDate(d.getDate() + add);
    return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  }

  function placeThumb(seg) {
    const active = $('button.is-active', seg);
    const thumb = $('.segmented__thumb', seg);
    if (!active || !thumb) return;
    thumb.style.width = `${active.offsetWidth}px`;
    thumb.style.transform = `translateX(${active.offsetLeft}px)`;
  }

  function update(first = false) {
    const bags = Number(state.bags);
    const rrp = BASE * bags;
    const perDelivery = rrp * (1 - DISCOUNT[state.frequency] - MULTI[bags]);
    const shopEquivalent = rrp + (rrp >= 30 ? 0 : 3.95);
    const saving = shopEquivalent - perDelivery;
    const monthly = perDelivery * PER_MONTH[state.frequency];

    $('[data-sub-sentence]').innerHTML = `<em>${WORDS[bags]}</em> of the roaster's choice, ${GRIND[state.grind]}, ${FREQ[state.frequency]}.`;
    $('[data-sub-saving]').textContent = `${gbp(saving)} a delivery`;
    $('[data-sub-month]').textContent = `≈ ${gbp(monthly)}`;
    $('[data-sub-first]').textContent = nextTuesday();

    if (animated && !first) {
      gsap.to(shown, {
        v: perDelivery,
        duration: 0.9,
        ease: 'power3.out',
        overwrite: true,
        onUpdate: () => (priceEl.textContent = shown.v.toFixed(2)),
      });
    } else {
      shown.v = perDelivery;
      priceEl.textContent = perDelivery.toFixed(2);
    }
    return perDelivery;
  }

  $$('[data-segment]', form).forEach((seg) => {
    const key = seg.dataset.segment;
    seg.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-value]');
      if (!btn) return;
      $$('button[data-value]', seg).forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      state[key] = btn.dataset.value;
      placeThumb(seg);
      update();
    });
  });

  const placeAll = () => $$('[data-segment]', form).forEach(placeThumb);
  placeAll();
  window.addEventListener('resize', placeAll);
  document.fonts && document.fonts.ready.then(placeAll);
  // Enable the thumb transition only after it has been placed once.
  requestAnimationFrame(() => form.classList.add('is-ready'));

  update(true);

  // Count up from zero the first time the builder scrolls into view.
  if (animated) {
    const target = shown.v;
    shown.v = 0;
    priceEl.textContent = '0.00';
    ScrollTrigger.create({
      trigger: form,
      start: 'top 80%',
      once: true,
      onEnter: () =>
        gsap.to(shown, { v: target, duration: 1.6, ease: 'power3.out', onUpdate: () => (priceEl.textContent = shown.v.toFixed(2)) }),
    });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const price = update(true);
    toast(`Subscription started at ${gbp(price)} a delivery. First roast ${nextTuesday()}. (A demo — no card needed.)`, { duration: 5200 });
  });
}

/* --------------------------------------------------------------------------
   Farm to cup — pinned horizontal scroll
   -------------------------------------------------------------------------- */
function initJourney() {
  const section = $('#farm-to-cup');
  const pin = $('[data-journey]');
  const track = $('[data-journey-track]');
  const bar = $('[data-journey-bar]');
  const ghost = $('[data-journey-ghost]');

  if (!animated) {
    section.classList.add('is-static');
    track.addEventListener(
      'scroll',
      () => {
        const max = track.scrollWidth - track.clientWidth;
        bar.style.transform = `scaleX(${max > 0 ? track.scrollLeft / max : 0})`;
      },
      { passive: true }
    );
    return;
  }

  const distance = () => Math.max(0, track.scrollWidth - window.innerWidth);
  const tween = gsap.to(track, {
    x: () => -distance(),
    ease: 'none',
    scrollTrigger: {
      trigger: pin,
      start: 'top top',
      end: () => `+=${distance()}`,
      pin: true,
      scrub: 0.8,
      invalidateOnRefresh: true,
      anticipatePin: 1,
      refreshPriority: 1,
      onUpdate: (self) => (bar.style.transform = `scaleX(${self.progress})`),
    },
  });

  gsap.to(ghost, {
    x: () => -distance() * 0.35,
    ease: 'none',
    scrollTrigger: { trigger: pin, start: 'top top', end: () => `+=${distance()}`, scrub: 0.8, invalidateOnRefresh: true, refreshPriority: 1 },
  });

  $$('.stage', track).forEach((stage) => {
    const art = $$('.stage__art *', stage);
    const tl = gsap.timeline({
      scrollTrigger: { trigger: stage, containerAnimation: tween, start: 'left 82%', toggleActions: 'play none none reverse' },
    });
    tl.fromTo($('.stage__num', stage), { yPercent: 60, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.9, ease: EASE })
      .fromTo($$('.stage__title, .stage__when, p:not(.stage__when), .btn', stage), { y: 20, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, ease: EASE, stagger: 0.06 }, 0.1);
    art.forEach((shape, i) => {
      const len = shape.getTotalLength ? shape.getTotalLength() : 0;
      if (!len) return;
      tl.fromTo(shape, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1.2, ease: 'power2.inOut' }, 0.15 + i * 0.06);
    });
  });
}

/* --------------------------------------------------------------------------
   FAQ accordion
   -------------------------------------------------------------------------- */
function initAccordion() {
  const acc = $('[data-accordion]');
  acc.addEventListener('click', (e) => {
    const btn = e.target.closest('.acc__btn');
    if (!btn) return;
    const item = btn.closest('.acc');
    const willOpen = btn.getAttribute('aria-expanded') !== 'true';
    $$('.acc', acc).forEach((other) => {
      const b = $('.acc__btn', other);
      const on = other === item && willOpen;
      b.setAttribute('aria-expanded', String(on));
      other.classList.toggle('is-open', on);
    });
    if (animated) setTimeout(() => ScrollTrigger.refresh(), 650);
  });
}

/* --------------------------------------------------------------------------
   Footer: newsletter, opening status, back to top
   -------------------------------------------------------------------------- */
function initFooter() {
  const form = $('[data-newsletter]');
  const input = $('input', form);
  const err = $('[data-nl-error]');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = input.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) {
      err.textContent = v ? "That address doesn't look quite right." : 'Pop your email in first.';
      form.classList.add('is-error');
      input.focus();
      return;
    }
    err.textContent = '';
    form.classList.remove('is-error');
    input.value = '';
    toast("You're on the list. The next letter goes out on the first of the month.");
  });
  input.addEventListener('input', () => {
    if (form.classList.contains('is-error')) {
      form.classList.remove('is-error');
      err.textContent = '';
    }
  });

  // Opening status, in London time.
  const status = $('[data-open-status]');
  const HOURS = { 0: [10, 14], 3: [8, 15], 4: [8, 15], 5: [8, 15], 6: [9, 16] };
  const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function setStatus() {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
    const get = (t) => parts.find((p) => p.type === t)?.value;
    const day = NAMES.indexOf(get('weekday'));
    const hour = Number(get('hour')) + Number(get('minute')) / 60;
    const today = HOURS[day];
    if (today && hour >= today[0] && hour < today[1]) {
      status.innerHTML = `<span class="dot is-open"></span>Open now, until ${today[1]}:00`;
      return;
    }
    for (let i = 0; i < 8; i++) {
      const d = (day + i) % 7;
      const h = HOURS[d];
      if (h && (i > 0 || hour < h[0])) {
        status.innerHTML = `<span class="dot"></span>Closed now — opens ${i === 0 ? 'today' : i === 1 ? 'tomorrow' : NAMES[d]} at ${h[0]}:00`;
        return;
      }
    }
  }
  setStatus();
  setInterval(setStatus, 60000);

  $('[data-back-top]').addEventListener('click', () => scrollToTarget(0));
}

/* --------------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------------- */
initReveals();
initManifesto();
initShop();
initBrew();
initSubscription();
initJourney();
initAccordion();
initFooter();
onScrollHeader();

initHeroBeans();
originsUI.initGlobeScene();

const fontsReady = document.fonts ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]) : Promise.resolve();
if (!animated) runIntro();
fontsReady.then(() => {
  if (animated) runIntro();
  if (ScrollTrigger) ScrollTrigger.refresh();
});
