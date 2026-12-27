// The Plexium cursor. Sits exactly on the pointer and stretches the way it moves.
if (matchMedia("(pointer: fine)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const c = document.createElement("div");
  c.className = "cursor"; c.setAttribute("aria-hidden", "true");
  document.body.append(c);
  let lx = 0, ly = 0, lt = 0, angle = 0, stretch = 0, target = 0, speed = 0, raf = 0;
  const frame = () => {
    stretch += (target - stretch) * .26; target *= .84; speed *= .88;
    c.style.setProperty("--trail", `${(speed * 23).toFixed(1)}px`);
    c.style.setProperty("--trail-opacity", (speed * .26).toFixed(3));
    c.style.setProperty("--blur", `${(speed * 3.6).toFixed(1)}px`);
    c.style.transform = `translate3d(${lx}px,${ly}px,0) translate(-50%,-50%) rotate(${angle}deg) scale(${1 + stretch},${1 - stretch * .3})`;
    raf = stretch > .002 || target > .002 ? requestAnimationFrame(frame) : 0;
  };
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const now = performance.now(), dx = e.clientX - lx, dy = e.clientY - ly;
    speed = Math.min(1, Math.hypot(dx, dy) / Math.max(7, now - lt) / 2.2);
    if (Math.abs(dx) + Math.abs(dy) > .1) angle = Math.atan2(dy, dx) * 180 / Math.PI;
    target = speed * .58; lx = e.clientX; ly = e.clientY; lt = now;
    document.documentElement.classList.add("custom-cursor"); c.classList.add("ready");
    raf ||= requestAnimationFrame(frame);
  }, { passive: true });
  addEventListener("pointerdown", () => c.classList.add("down"));
  addEventListener("pointerup", () => c.classList.remove("down"));
  document.addEventListener("mouseover", (e) => c.classList.toggle("hover", !!e.target.closest("a,button,[data-touch]")));
  document.documentElement.addEventListener("mouseleave", () => c.classList.remove("ready"));
}
