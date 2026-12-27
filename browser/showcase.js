// The demo window at the top of the page, and the Ondine wave at the bottom.
(() => {
  const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)];

  const tabs = $$("[role=tab]");
  const open = (i, focus) => {
    i = (i + tabs.length) % tabs.length;
    tabs.forEach((t, n) => { t.ariaSelected = String(n === i); t.tabIndex = n === i ? 0 : -1; document.getElementById(t.getAttribute("aria-controls")).hidden = n !== i; });
    $("#address").textContent = tabs[i].dataset.address;
    // Only the tab strip may scroll, never the page
    const list = tabs[i].parentElement; list.scrollTo({ left: tabs[i].offsetLeft - list.offsetLeft - 40, behavior: "smooth" });
    if (focus) tabs[i].focus({ preventScroll: true });
  };
  const now = () => tabs.findIndex((t) => t.ariaSelected === "true");
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => open(i));
    t.addEventListener("keydown", (e) => { const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key]; if (to !== undefined) { e.preventDefault(); open(to, true); } });
  });
  $("#back").addEventListener("click", () => open(now() - 1));
  $("#next").addEventListener("click", () => open(now() + 1));

  $$(".pick").forEach((group) => group.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    group.querySelectorAll("button").forEach((x) => { x.ariaPressed = String(x === b); });
    if (b.dataset.go) b.form.action = b.dataset.go;
    if (b.dataset.level) $("#meters").style.setProperty("--level", b.dataset.level);
  }));
  $("#block").addEventListener("change", (e) => $("#page").classList.toggle("blocked", e.target.checked));
  $$(".folder button").forEach((b) => b.addEventListener("click", () => { const on = b.ariaExpanded !== "true"; $$(".folder button").forEach((x) => { x.ariaExpanded = "false"; }); b.ariaExpanded = String(on); }));
  $("#find").addEventListener("input", (e) => {
    const q = e.target.value.trim().toLowerCase(); let left = 0;
    $$("#found li").forEach((li) => { li.hidden = !li.textContent.toLowerCase().includes(q); left += !li.hidden; });
    $("#none").textContent = left ? "" : "No open tab has that in its name.";
  });

  /* Blocky sea */
  const c = $("#wave"), g = c.getContext("2d"), B = 12;
  let w = 0, h = 0, raf = 0, last = 0;
  const paint = (t) => {
    g.clearRect(0, 0, w, h);
    for (let x = 0; x < w; x += B) {
      const crest = ((t * 90) % (w + 500)) - 200, d = x - crest;
      const y = 70 + Math.sin(x / 95 + t * 1.2) * 12 + Math.sin(x / 41 - t) * 6 + 62 * Math.exp(-(d * d) / (d > 0 ? 1800 : 16000));
      const top = Math.round((h - y) / B) * B;
      [["#ffffff", 0], ["#45bcff", 1], ["#2196ec", 3], ["#1677cf", 6], ["#0f5fae", 9]].forEach(([color, down]) => { g.fillStyle = color; g.fillRect(x, top + down * B, B, h); });
    }
  };
  const size = () => { w = c.width = c.clientWidth; h = c.height = c.clientHeight; paint(2); };
  const loop = (ms) => { if (ms - last > 50) { last = ms; paint(ms / 1000); } raf = requestAnimationFrame(loop); };
  size(); addEventListener("resize", size);
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); if (e.isIntersecting) raf = requestAnimationFrame(loop); }).observe(c);
})();
