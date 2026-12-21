// Three-step enquiry: typology -> budget -> details, with validation and a success state.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { reducedMotion, pad, wait, escapeHtml } from './env.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function initForm() {
  const form = document.querySelector('[data-form]');
  if (!form) return null;
  const steps = [...form.querySelectorAll('[data-step]')];
  const inds = [...form.querySelectorAll('[data-step-ind]')];
  const bar = form.querySelector('[data-form-bar]');
  const pos = form.querySelector('[data-form-pos]');
  const prev = form.querySelector('[data-prev]');
  const nextBtn = form.querySelector('[data-next]');
  const submit = form.querySelector('[data-submit]');
  const body = form.querySelector('[data-form-body]');
  const nav = form.querySelector('.enq__nav');
  const head = form.querySelector('.enq__head');
  const success = form.querySelector('[data-success]');
  let step = 0, animating = false;

  const err = (name, msg) => {
    const el = form.querySelector(`[data-err="${name}"]`);
    if (el) el.textContent = msg || '';
    const field = form.elements[name];
    const wrap = field && field.closest && field.closest('.field');
    if (wrap) wrap.classList.toggle('is-invalid', !!msg);
  };

  function validate(i) {
    const f = form.elements;
    let ok = true, firstBad = null;
    const fail = (name, msg) => { ok = false; err(name, msg); if (!firstBad) firstBad = name; };
    if (i === 0) {
      if (!f.type.value) fail('type', 'Choose the kind of project to continue.'); else err('type');
    }
    if (i === 1) {
      if (!f.budget.value) fail('budget', 'Choose a budget range, or “Not yet defined”.'); else err('budget');
    }
    if (i === 2) {
      const name = f.name.value.trim();
      const email = f.email.value.trim();
      const site = f.site.value.trim();
      const msg = f.message.value.trim();
      if (name.length < 2) fail('name', 'Please enter your name.'); else err('name');
      if (!EMAIL.test(email)) fail('email', 'That email address does not look complete.'); else err('email');
      if (site.length < 2) fail('site', 'Where is the site? A district or town is enough.'); else err('site');
      if (msg.length < 20) fail('message', `A few more words, please (${msg.length} / 20 characters).`); else err('message');
      if (!f.consent.checked) fail('consent', 'We need your consent to store and reply to this enquiry.'); else err('consent');
    }
    if (firstBad) {
      const el = form.elements[firstBad];
      const target = el && (el.length && !el.tagName ? el[0] : el);
      target && target.focus && target.focus({ preventScroll: true });
    }
    return ok;
  }

  function updateChrome() {
    inds.forEach((li, k) => {
      li.classList.toggle('is-active', k === step);
      li.classList.toggle('is-done', k < step);
    });
    bar.style.transform = `scaleX(${(step + 1) / steps.length})`;
    pos.textContent = `Step ${pad(step + 1)} of ${pad(steps.length)}`;
    prev.disabled = step === 0;
    const last = step === steps.length - 1;
    nextBtn.hidden = last;
    submit.hidden = !last;
  }

  async function go(to) {
    if (animating || to === step || to < 0 || to >= steps.length) return;
    animating = true;
    const from = steps[step], into = steps[to];
    const dir = to > step ? 1 : -1;
    if (!reducedMotion) await gsap.to(from, { opacity: 0, x: -24 * dir, duration: 0.35, ease: 'expo.in' }).then();
    from.classList.remove('is-active');
    gsap.set(from, { clearProps: 'all' });
    into.classList.add('is-active');
    step = to;
    updateChrome();
    if (!reducedMotion) {
      await gsap.fromTo(into, { opacity: 0, x: 24 * dir }, { opacity: 1, x: 0, duration: 0.7, ease: 'expo.out', clearProps: 'all' }).then();
    }
    const focusable = into.querySelector('input:checked, input, textarea, select');
    focusable && focusable.focus({ preventScroll: true });
    animating = false;
    ScrollTrigger.refresh();
  }

  nextBtn.addEventListener('click', () => { if (validate(step)) go(step + 1); });
  prev.addEventListener('click', () => go(step - 1));

  // Clear errors as the user corrects them
  form.addEventListener('change', (e) => {
    const n = e.target.name;
    if (n === 'type' || n === 'budget' || n === 'consent') err(n);
  });
  form.addEventListener('input', (e) => {
    const n = e.target.name;
    const wrap = e.target.closest('.field');
    if (wrap && wrap.classList.contains('is-invalid')) err(n);
  });
  // Enter on a radio step advances
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT' && step < steps.length - 1) {
      e.preventDefault();
      if (validate(step)) go(step + 1);
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validate(2)) return;
    submit.classList.add('is-busy');
    submit.firstChild.textContent = 'Sending ';
    await wait(1100);
    const f = form.elements;
    const ref = `FA-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;
    form.querySelector('[data-ref]').textContent = ref;
    form.querySelector('[data-success-name]').textContent = f.name.value.trim().split(/\s+/)[0];
    const rows = [
      ['Typology', f.type.value], ['Budget', f.budget.value], ['Start', f.start.value],
      ['Site', f.site.value.trim()], ['Organisation', f.org.value.trim() || '—'], ['Reply to', f.email.value.trim()],
    ];
    form.querySelector('[data-summary]').innerHTML = rows
      .map(([k, v]) => `<div><dt class="label muted">${k}</dt><dd>${escapeHtml(v)}</dd></div>`).join('');

    const hideEls = [body, nav];
    if (!reducedMotion) await gsap.to(hideEls, { opacity: 0, y: -16, duration: 0.45, ease: 'expo.in' }).then();
    hideEls.forEach((el) => { el.hidden = true; gsap.set(el, { clearProps: 'all' }); });
    inds.forEach((li) => { li.classList.remove('is-active'); li.classList.add('is-done'); });
    bar.style.transform = 'scaleX(1)';
    success.hidden = false;
    success.focus({ preventScroll: true });
    if (!reducedMotion) {
      gsap.fromTo(success.children, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 1, ease: 'expo.out', stagger: 0.06 });
    }
    submit.classList.remove('is-busy');
    submit.firstChild.textContent = 'Send enquiry ';
    ScrollTrigger.refresh();
  });

  form.querySelector('[data-reset]').addEventListener('click', () => {
    form.reset();
    success.hidden = true;
    body.hidden = false; nav.hidden = false;
    steps.forEach((s, k) => s.classList.toggle('is-active', k === 0));
    step = 0;
    updateChrome();
    head.scrollIntoView({ block: 'nearest' });
    form.querySelector('input[name="type"]').focus({ preventScroll: true });
    ScrollTrigger.refresh();
  });

  updateChrome();
  return {
    focusFirst() { const el = steps[step].querySelector('input, textarea, select'); el && el.focus({ preventScroll: true }); },
  };
}
