// The 3D on the homepage: every project sits inside clear acrylic that is lit from its edges.
// Each piece is drawn where its [data-model] element is, so the layout stays in CSS.
import * as THREE from "three";
import { createEngine } from "./engine.js";
import { mark } from "./shapes.js";

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const near = (from, to, speed, dt) => from + (to - from) * (1 - Math.exp(-speed * dt));
const std = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: .5, ...o });
const cube = new THREE.BoxGeometry(1, 1, 1);
const textures = {};
const texture = (src) => {
  if (textures[src]) return textures[src];
  const t = new THREE.TextureLoader().load(new URL(`img/${src}`, import.meta.url).href, () => engine.kick());
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return textures[src] = t;
};

/* A piece of acrylic. Its twelve edges carry the light, the bottom ones most, like an LED sign. */
function acrylic(w, h, d, thick = .006) {
  const group = new THREE.Group(), edge = new THREE.MeshBasicMaterial({ color: "#fff" }), base = edge.clone();
  const glass = new THREE.Mesh(cube, std("#dfe9ee", { transparent: true, opacity: .1, roughness: .06, metalness: .2, depthWrite: false, side: THREE.DoubleSide }));
  glass.scale.set(w, h, d); glass.renderOrder = 3; group.add(glass);
  const bar = (x, y, z, a, b, c, m) => { const e = new THREE.Mesh(cube, m); e.position.set(x, y, z); e.scale.set(a, b, c); group.add(e); };
  for (const s of [-1, 1]) for (const r of [-1, 1]) {
    bar(0, s * h / 2, r * d / 2, w + thick, thick, thick, s < 0 ? base : edge);
    bar(s * w / 2, 0, r * d / 2, thick, h, thick, edge);
    bar(s * w / 2, r * h / 2, 0, thick, thick, d, r < 0 ? base : edge);
  }
  return { group, light(v) { edge.color.setScalar(.12 + v * 1.28); base.color.setScalar(.15 + v * 2.8); } };
}

/* Plex Browser: the window set inside a block, with the logo floating in front of it */
function browser() {
  const group = new THREE.Group(), block = acrylic(1.5, 1, .34); group.add(block.group);
  const face = new THREE.MeshBasicMaterial({ map: texture("browser.jpg") }), side = std("#4a3027");
  const win = new THREE.Mesh(new THREE.BoxGeometry(1.26, .81, .02), [side, side, side, side, face, side]); win.position.z = -.06; group.add(win);
  const paint = std("#ff8a5c", { roughness: .35 });
  const logo = new THREE.Mesh(new THREE.ExtrudeGeometry(mark.map((c) => new THREE.Shape(c.map((v) => new THREE.Vector2(...v)))), { depth: 120, bevelSize: 8, bevelThickness: 10, bevelSegments: 3 }), paint);
  logo.geometry.center(); logo.geometry.computeBoundingBox(); logo.geometry.scale(...Array(3).fill(.17 / logo.geometry.boundingBox.max.y)); group.add(logo);
  return {
    group, w: 1.5, h: 1,
    update({ t, lit }) {
      block.light(lit); face.color.setScalar(.45 + lit * 1.05); paint.color.set("#ff8a5c").multiplyScalar(.35 + lit * .65);
      logo.position.set(.42, -.2 + Math.sin(t * 1.1) * .012, .1); logo.rotation.y = Math.sin(t * .6) * .45;
    },
  };
}

/* Ondine: a tank with a sea of blocks in it. Lean it with the pointer, tap it for a splash. */
const shades = ["#0d56a0", "#1470c6", "#1f92ea", "#43bbff", "#92deff", "#ffffff"].map((c) => new THREE.Color(c));
const sand = new THREE.Color("#f2d68b"), grass = new THREE.Color("#6fc04a");
const tank = (NX, NZ) => () => {
  const W = 1.5, k = W / NX, D = NZ * k, top = 1 / k, group = new THREE.Group(), box = acrylic(W + .03, 1.03, D + .03);
  const world = new THREE.Group(); world.scale.setScalar(k); world.position.y = -.5; group.add(world, box.group);
  const o = new THREE.Object3D(), c = new THREE.Color(), cells = [], ripples = [], level = top * .3, ix = NX * .27, iz = NZ * .04;
  for (let x = 0; x < NX; x++) for (let z = 0; z < NZ; z++) {
    const X = x - NX / 2 + .5, Z = z - NZ / 2 + .5, d = Math.hypot(X - ix, Z - iz) + Math.sin(x * 2.1 + z * 1.3) * .45;
    cells.push({ X, Z, land: d < NZ * .17 ? 2 : d < NZ * .31 ? 1 : 0 });
  }
  const water = std("#fff", { roughness: .4, envMapIntensity: .6 }), matte = std("#fff", { roughness: .85, envMapIntensity: .6 });
  const sea = new THREE.InstancedMesh(cube, water, cells.length); cells.forEach((_, i) => sea.setColorAt(i, sand));
  const tree = [], g = level + 1.6, tx = Math.round(ix) + .5, tz = Math.round(iz) + .5, tall = Math.round(top * .27), arm = Math.max(2, Math.round(NZ * .2));
  for (let i = 0; i < tall; i++) tree.push([i % 2 ? "#8a5a33" : "#9b6a3e", tx, g + i + .5, tz]);
  tree.push(["#56b848", tx, g + tall + .5, tz]);
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let i = 1; i <= arm; i++) tree.push([i % 2 ? "#3f9d3a" : "#56b848", tx + a * i, g + tall + .5 - (i === arm ? 1 : 0), tz + b * i]);
  const props = new THREE.InstancedMesh(cube, matte, tree.length);
  tree.forEach(([color, x, y, z], i) => { o.position.set(x, y, z); o.scale.setScalar(1); o.updateMatrix(); props.setMatrixAt(i, o.matrix); props.setColorAt(i, c.set(color)); });
  sea.frustumCulled = props.frustumCulled = false;
  const glow = new THREE.MeshBasicMaterial(), sun = new THREE.Mesh(cube, glow); sun.scale.setScalar(NX * .1); sun.position.set(-NX * .32, top * .8, -NZ * .2);
  const cloud = new THREE.Mesh(cube, std("#c9d6df", { roughness: 1 })); cloud.scale.set(NX * .2, 1, NZ * .25);
  world.add(sea, props, sun, cloud);
  let lean = 0;
  return {
    group, w: W + D * .4, h: 1.16,
    splash() { ripples.push({ t: 0, x: -NX * .3 + Math.random() * NX * .35, z: (Math.random() - .5) * NZ * .6 }); if (ripples.length > 4) ripples.shift(); },
    update({ t, dt, lit, mx }) {
      box.light(lit); lean = near(lean, mx, 3, dt);
      water.color.setScalar(.3 + lit * .7); matte.color.setScalar(.3 + lit * .7); glow.color.set("#ffd95a").multiplyScalar(.4 + lit * 1.25);
      for (const r of ripples) r.t += dt;
      const roll = (t * NX * .16) % (NX * 1.7) - NX * .8;
      cells.forEach((cell, i) => {
        let h = level, shade;
        if (cell.land) { h += cell.land === 2 ? 1.6 : 1; shade = cell.land === 2 ? grass : sand; }
        else {
          const u = cell.X + cell.Z * .35 - roll;
          h += Math.sin(cell.X * .5 + t * 1.4) * .3 + Math.cos(cell.Z * .6 + t) * .25 - lean * cell.X / NX * top * .22 + top * .3 * Math.exp(-(u * u) / (NX * (u > 0 ? .12 : .6)));
          for (const r of ripples) { const d = Math.hypot(cell.X - r.x, cell.Z - r.z) - r.t * NX * .4; h += top * .25 * Math.exp(-d * d / 2.5 - r.t * 1.2); }
          h = Math.round(clamp(h, 1, top - 1) * 4) / 4;
          shade = shades[clamp(Math.floor((h - level + 1) * 6 / (top * .33)), 0, 5)];
        }
        o.position.set(cell.X, h / 2, cell.Z); o.scale.set(.985, h, .985); o.updateMatrix(); sea.setMatrixAt(i, o.matrix); sea.setColorAt(i, shade);
      });
      sea.instanceMatrix.needsUpdate = sea.instanceColor.needsUpdate = true;
      sun.rotation.y = t * .3; cloud.position.set(NX * .06 + Math.sin(t * .2) * NX * .08, top * .88, -NZ * .15);
    },
  };
};

/* Portfolio: site covers printed on loose sheets, dealt off the front one by one */
function portfolio() {
  const group = new THREE.Group();
  const sheets = ["halcyon", "ferment", "forma", "portfolio"].map((name) => {
    const s = acrylic(1.16, .755, .03, .005), print = new THREE.MeshBasicMaterial({ map: texture(`${name}.jpg`), transparent: true });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.08, .675), print); p.position.z = .018; p.renderOrder = 4; s.group.add(p); group.add(s.group);
    return { ...s, print };
  });
  let at = 0;
  return {
    group, w: 1.5, h: 1,
    update({ dt, lit, p = 0 }) {
      // Rest on each sheet, then deal it quickly
      const go = clamp(p * 1.7 - .6) * (sheets.length - 1), n = Math.floor(go);
      at = near(at, n + smooth((go - n - .55) / .35), 9, dt);
      sheets.forEach((s, i) => {
        const off = i - at, gone = clamp(-off);
        s.group.position.set(-.17 + off * .115 - gone * .5, -.1 + off * .085 - gone * .75, .34 - off * .24 + gone * .25);
        s.group.rotation.z = gone * .35; s.group.visible = gone < .85;
        const v = lit * (1 - gone) * clamp(1 - Math.max(0, off) * .2);
        s.light(v); s.print.opacity = 1 - gone; s.print.color.setScalar(.3 + v * .75);
      });
    },
  };
}

/* ---------- Page ---------- */
const makers = { browser, ondine: tank(30, 16), portfolio, "mini-browser": browser, "mini-ondine": tank(18, 10), "mini-portfolio": portfolio };
const slots = [...document.querySelectorAll("[data-model]")].map((el) => ({ el, name: el.dataset.model, link: el.closest(".pieces a"), section: el.closest("section"), title: el.parentElement.querySelector("h2"), readme: el.closest("section").querySelector(".readme"), mx: 0, my: 0, lit: 0, hot: false }));
for (const s of slots) if (s.link) {
  const set = (v) => () => { s.hot = v; };
  s.link.addEventListener("pointerenter", set(true)); s.link.addEventListener("pointerleave", set(false));
  s.link.addEventListener("focus", set(true)); s.link.addEventListener("blur", set(false));
}
const mouse = matchMedia("(hover: hover) and (pointer: fine)").matches;
let start = null;
const engine = createEngine(document.getElementById("stage"), { reduced, draw });
function draw(now, dt) {
  const { built, size, ctx, camera } = engine, unit = 2 * camera.position.z * Math.tan(camera.fov * Math.PI / 360) / size.h;
  const t = now - (start ??= now), some = slots.some((s) => s.hot);
  for (const s of slots) {
    const o = built[s.name]; if (!o?.ready) continue;
    const r = s.el.getBoundingClientRect(), sec = s.section.getBoundingClientRect();
    o.holder.visible = r.bottom > -40 && r.top < size.h + 40 && sec.bottom > 0;
    if (!o.holder.visible) continue;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    o.holder.position.set((cx - size.w / 2) * unit, (size.h / 2 - cy) * unit, 0);
    o.holder.scale.setScalar(Math.min(r.width / (o.w * 1.16), r.height / (o.h * 1.2)) * unit);
    const on = ctx.mx !== undefined && !reduced;
    s.mx = near(s.mx, on ? clamp((ctx.mx - cx) / size.w * 2, -1) : 0, 5, dt); s.my = near(s.my, on ? clamp((cy - ctx.my) / size.h * 2, -1) : 0, 5, dt);
    let turn, tip = .16;
    if (s.link) {
      // On the shelf: the one you point at lights up and faces you. Scrolling away turns them all edge-on.
      const away = smooth(-sec.top / (size.h * .75)), wake = reduced ? 1 : smooth(t / 1.1 - slots.indexOf(s) * .22);
      s.lit = near(s.lit, reduced ? 1 : (mouse && some ? (s.hot ? 1 : .22) : .8) * wake, 7, dt);
      turn = (s.hot ? -.12 : -.42) + away * -1.15 + (1 - wake) * -1.1;
      o.update({ t, dt, lit: s.lit, mx: s.hot ? s.mx : 0 });
    } else {
      // On its own: starts as one thin line of light, then turns to face you
      const p = reduced ? 1 : clamp((size.h * .6 - sec.top) / (size.h * 1.15)), open = smooth(p / .62);
      s.lit = .35 + .65 * open; turn = 1.5708 * (1 - open) - .3 * open; tip = .15 * open;
      s.title.style.opacity = clamp((s.readme.getBoundingClientRect().top / size.h - .62) / .2);   // gone before the README reaches it
      o.update({ t, dt, p, lit: s.lit, mx: s.mx });
    }
    s.turn = near(s.turn ?? turn, turn, reduced ? 99 : 8, dt);
    o.group.rotation.set(tip - s.my * .1, s.turn + s.mx * .16, 0);
  }
}
engine.load(makers).then(() => document.documentElement.classList.add("gl")).catch((e) => console.warn("3D is off:", e));

const wave = () => engine.built.ondine?.splash?.();
document.getElementById("wave").addEventListener("click", wave);
document.querySelector("[data-model=ondine]").addEventListener("click", wave);
