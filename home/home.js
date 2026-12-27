// The 3D on the homepage: things floating loose in the dark with a white light behind them.
// Each one is drawn where its [data-model] element is, so the layout stays in CSS.
import * as THREE from "three";
import { createEngine } from "./engine.js";
import { mark } from "./shapes.js";

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const mouse = matchMedia("(hover: hover) and (pointer: fine)").matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const near = (from, to, speed, dt) => from + (to - from) * (1 - Math.exp(-speed * dt));
const rnd = (i) => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5; return (v - Math.floor(v)) * 2 - 1; };   // -1..1, same every visit
const std = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: .5, ...o });
const cube = new THREE.BoxGeometry(1, 1, 1), o3 = new THREE.Object3D(), col = new THREE.Color();

/* The light behind an object: a slightly bigger copy, seen only past its outline. light(0..1) */
function backlit(group, width) {
  const glow = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  // Pushed back a little, so it never shows between two parts of the same object
  glow.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\ngl_Position.z += .0009 * gl_Position.w;"); };
  const paint = new Set(), solid = [];
  group.traverse((m) => { if (m.isMesh) { solid.push(m); paint.add(m.material); } });
  for (const m of solid) {
    const { position: p, normal: n } = m.geometry.attributes, sum = {}, g = new THREE.BufferGeometry(), v = new THREE.Vector3();
    const key = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((c) => c.toFixed(4)).join();
    for (let i = 0; i < p.count; i++) (sum[key(i)] ??= new THREE.Vector3()).add(v.fromBufferAttribute(n, i));
    const out = new Float32Array(p.count * 3), grow = m.isInstancedMesh ? .07 : width;
    for (let i = 0; i < p.count; i++) v.copy(sum[key(i)]).normalize().multiplyScalar(grow).add(new THREE.Vector3().fromBufferAttribute(p, i)).toArray(out, i * 3);
    g.setAttribute("position", new THREE.BufferAttribute(out, 3)); g.setIndex(m.geometry.index);
    const h = m.isInstancedMesh ? new THREE.InstancedMesh(g, glow, m.count) : new THREE.Mesh(g, glow);
    if (m.isInstancedMesh) { h.instanceMatrix = m.instanceMatrix; h.frustumCulled = false; }
    m.add(h);
  }
  const base = [...paint].map((m) => [m, m.color.clone()]);
  return (v) => { glow.color.setScalar(v * v * 2.6); for (const [m, c] of base) m.color.copy(c).multiplyScalar(.3 + v * .7); };
}
/* Lots of unit cubes in one mesh. list: [color, x, y, z] */
function blocks(list, o) {
  const m = new THREE.InstancedMesh(cube, std("#fff", { roughness: .7, envMapIntensity: .55, ...o }), list.length);
  list.forEach(([c, x, y, z], i) => { o3.position.set(x, y, z); o3.scale.setScalar(1); o3.rotation.set(0, 0, 0); o3.updateMatrix(); m.setMatrixAt(i, o3.matrix); m.setColorAt(i, col.set(c)); });
  m.frustumCulled = false;
  return m;
}
const palm = (x, y, z, tall, arm) => {
  const list = [["#56b848", x, y + tall, z]];
  for (let i = 0; i < tall; i++) list.push([i % 2 ? "#8a5a33" : "#9b6a3e", x, y + i, z]);
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let i = 1; i <= arm; i++) list.push([i % 2 ? "#3f9d3a" : "#56b848", x + a * i, y + tall - (i === arm ? 1 : 0), z + b * i]);
  return list;
};

/* ---------- Plex Browser ---------- */
function logoMesh(size) {
  const g = new THREE.ExtrudeGeometry(mark.map((c) => new THREE.Shape(c.map((v) => new THREE.Vector2(...v)))), { depth: 150, bevelSize: 8, bevelThickness: 10, bevelSegments: 3 });
  g.center(); g.computeBoundingBox(); g.scale(...Array(3).fill(size / 2 / g.boundingBox.max.y));
  return new THREE.Mesh(g, std("#ff7f4d", { roughness: .32 }));
}
function logo() {
  const group = new THREE.Group(), m = logoMesh(.9); group.add(m);
  return { group, light: backlit(group, .006), fit: (w, h) => Math.min(w, h) * .84, update({ t }) { m.rotation.set(.12, -.5 + Math.sin(t * .6) * .35, -.08); } };
}
/* The window arrives in loose pieces and clicks together as you scroll */
function browser() {
  const group = new THREE.Group(), W = 1400, H = 900, k = 1 / W;
  const map = new THREE.TextureLoader().load(new URL("img/browser.jpg", import.meta.url).href, () => engine.kick());
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const face = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.35, 1.35, 1.35) }), side = new THREE.MeshBasicMaterial({ color: "#2b1e18" });
  const cuts = [[0, 0, 1400, 51], [50, 51, 1350, 59], [50, 110, 1350, 80], [0, 51, 50, 849]];   // title bar, address, tabs, sidebar
  for (let x = 0; x < 3; x++) for (let y = 0; y < 2; y++) cuts.push([50 + x * 450, 190 + y * 355, 450, 355]);
  const parts = cuts.map(([x, y, w, h], i) => {
    const g = new THREE.BoxGeometry(w * k + .0012, h * k + .0012, .014), uv = g.attributes.uv;
    for (let j = 16; j < 20; j++) uv.setXY(j, (x + uv.getX(j) * w) / W, 1 - (y + (1 - uv.getY(j)) * h) / H);
    const m = new THREE.Mesh(g, [side, side, side, side, face, side]);
    m.home = [(x + w / 2 - W / 2) * k, (H / 2 - y - h / 2) * k]; m.i = i + 1; group.add(m);
    return m;
  });
  const badge = new THREE.Group(), sign = logoMesh(.26); badge.add(sign); group.add(badge);
  const light = backlit(badge, .0022);
  return {
    group, light, fit: (w, h) => Math.min(w / 1.1, h / .78),
    update({ t, p, mx, my, spin }) {
      for (const m of parts) {
        const loose = 1 - smooth(p * 1.5 - (m.i % 5) * .08), a = rnd(m.i), b = rnd(m.i + 40), c = rnd(m.i + 80);
        m.position.set(m.home[0] * (1 + loose * .7) + a * loose * .35, m.home[1] * (1 + loose * .8) + (b - .6) * loose * .34 + Math.sin(t * .8 + m.i) * .02 * loose, c * loose * .7);
        m.rotation.set(b * loose * 1.3, a * loose * 1.6, c * loose * .9);
      }
      group.rotation.set(.05 - my * .1, -.2 + mx * .16 + spin, 0);
      badge.position.set(.38, -.15, .2 + Math.sin(t) * .012); sign.rotation.y = Math.sin(t * .7) * .4 + (1 - smooth(p * 1.3)) * 4;
    },
  };
}

/* ---------- Ondine ---------- */
const shades = ["#0d56a0", "#1470c6", "#1f92ea", "#43bbff", "#92deff", "#ffffff"].map((c) => new THREE.Color(c));
shades[5].multiplyScalar(1.12);
const sunlight = () => new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd95a").multiplyScalar(1.42) });
/* A little island that has come loose, with its own ring of sea */
function islet() {
  const group = new THREE.Group(), world = new THREE.Group(), R = 9.5, land = [], ring = [];
  for (let x = -10; x <= 10; x++) for (let z = -10; z <= 10; z++) {
    const d = Math.hypot(x, z) + rnd(x * 31 + z) * .5; if (d > R) continue;
    const wet = d > 5.2, deep = Math.round((R - d) * .95 + 1 + rnd(x + z * 17) * .8);
    if (wet) ring.push([x, z]); else land.push([d < 3.4 ? "#6fc04a" : "#f2d68b", x, d < 3.4 ? 1 : 0, z]);
    for (let y = 1; y <= deep; y++) if (y === deep || d > R - 2 || y < 2) land.push([wet ? "#1565b4" : y < 2 ? "#d9b970" : y < 4 ? "#8a6a4a" : "#77716b", x, -y, z]);
  }
  const rock = blocks([...land, ...palm(1, 2, 0, 6, 4)]), sea = blocks(ring.map(([x, z]) => ["#fff", x, 0, z]), { roughness: .4 });
  const inner = new THREE.Group(); inner.add(rock, sea); const light = backlit(inner, 0);
  const sun = new THREE.Mesh(cube, sunlight()); sun.scale.setScalar(2.4);
  world.add(inner, sun); world.scale.setScalar(1 / 21); world.position.y = -.04; group.add(world);
  return {
    group, light, fit: (w, h) => Math.min(w, h) * .94,
    update({ t }) {
      ring.forEach(([x, z], i) => {
        const a = Math.atan2(z, x) - t * 1.1, c = Math.cos(a), up = 3.4 * Math.exp((c - 1) * 9) + Math.sin(x * .7 + t * 1.5) * .25;
        o3.position.set(x, Math.round(up * 4) / 4 - .2, z); o3.updateMatrix(); sea.setMatrixAt(i, o3.matrix); sea.setColorAt(i, shades[clamp(Math.floor(up * 1.5 + 1), 0, 5)]);
      });
      sea.instanceMatrix.needsUpdate = sea.instanceColor.needsUpdate = true;
      group.rotation.set(.42, t * .16 + .5, 0); sun.position.set(-7, 9.5, -5);
    },
  };
}
/* The whole sea. It runs off both sides of the screen and keeps going into the dark. */
function ondine() {
  const NX = innerWidth < 900 ? 46 : 76, NZ = 26, group = new THREE.Group(), ripples = [], cells = [], DEEP = 26;
  const isle = NX > 60 ? 13 : 6, iz = 1;
  for (let x = 0; x < NX; x++) for (let z = 0; z < NZ; z++) {
    const X = x - NX / 2, Z = z - NZ + 9, d = Math.hypot(X - isle, (Z - iz) * 1.15) + rnd(x * 13 + z) * .5;
    cells.push({ X, Z, land: d < 2.9 ? 2 : d < 5 ? 1 : 0, dark: Math.pow(clamp((Z + NZ - 9) / 13), 1.3) * (1 + rnd(x * 7 + z * 3) * .07) });
  }
  const sea = blocks(cells.map((c) => ["#fff", c.X, 0, c.Z]), { roughness: .42 }), tree = blocks(palm(isle, 3.5, iz, 7, 4));
  const sun = new THREE.Mesh(cube, sunlight()); sun.scale.setScalar(4);
  const clouds = [[-19, 11, -9, 7], [-15, 12, -10, 4], [4, 13.5, -11, 6]].map(([x, y, z, w]) => { const m = new THREE.Mesh(cube, std("#c9d6df", { roughness: 1 })); m.position.set(x, y, z); m.scale.set(w, 1.1, 3); m.x0 = x; group.add(m); return m; });
  group.add(sea, tree, sun);
  let width = 1;
  return {
    group,
    fit(w, h, viewW) { width = Math.max(viewW / (NX * .6), .33); return width; },
    splash(x) { ripples.push({ t: 0, x: x / width, z: rnd(ripples.length + performance.now()) * 3 + 1 }); if (ripples.length > 5) ripples.shift(); },
    update({ t, dt, p, mx, viewW, still }) {
      for (const r of ripples) r.t += dt;
      const half = viewW / width / 2 + 8, roll = still ? -half * .45 : ((t * 7 + half * .7) % (half * 2.6)) - half, under = mx * viewW / width / 2;
      cells.forEach((c, i) => {
        let h = 0, shade;
        if (c.land) { h = c.land === 2 ? 2.4 : 1.4; shade = c.land === 2 ? "#6fc04a" : "#f2d68b"; }
        else {
          const u = c.X + Math.sin(c.Z * .35) * 1.6 + c.Z * .25 - roll;
          h = Math.sin(c.X * .4 + t * 1.3) * .4 + Math.cos(c.Z * .55 + t) * .35 + 8 * Math.exp(-(u * u) / (u > 0 ? 3.5 : 26));
          if (mx) h += 1.5 * Math.exp(-((c.X - under) ** 2) / 14);
          for (const r of ripples) { const d = Math.hypot(c.X - r.x, c.Z - r.z) - r.t * 11; h += 5 * Math.exp(-d * d / 3 - r.t * 1.2); }
          h = Math.round(h * 3) / 3;
          shade = shades[clamp(Math.floor(h * .75 + 1.3), 0, 5)];
        }
        o3.position.set(c.X, (h - DEEP) / 2, c.Z); o3.scale.set(1, DEEP + h, 1); o3.updateMatrix(); sea.setMatrixAt(i, o3.matrix);
        sea.setColorAt(i, col.set(shade).multiplyScalar(c.dark));
      });
      o3.scale.setScalar(1); sea.instanceMatrix.needsUpdate = sea.instanceColor.needsUpdate = true;
      sun.position.set(NX > 60 ? -2 : -5, 4 + smooth(p) * 6, -9); sun.rotation.y = t * .3;
      for (const m of clouds) m.position.x = m.x0 + Math.sin(t * .15 + m.x0) * 3;
      group.rotation.x = .36; group.position.y = NX > 60 ? -7 : -9;
    },
  };
}

/* ---------- Portfolio: the things the three demo sites are about ---------- */
function headphones() {
  const g = new THREE.Group(), metal = std("#cfd2d6", { metalness: .9, roughness: .28 }), dark = std("#2b2c30", { roughness: .75 });
  const add = (geo, m, x = 0, y = 0, turn = 0) => { const a = new THREE.Mesh(geo, m); a.position.set(x, y, 0); a.rotation.z = turn; g.add(a); };
  add(new THREE.TorusGeometry(.36, .026, 14, 48, Math.PI), metal, 0, .06); add(new THREE.TorusGeometry(.345, .034, 14, 40, Math.PI * .5), dark, 0, .06, Math.PI * .25);
  const cup = new THREE.LatheGeometry([[0, -.03], [.16, -.03], [.172, 0], [.165, .035], [.13, .058], [0, .06]].map((v) => new THREE.Vector2(...v)), 40);
  for (const s of [-1, 1]) {
    add(new THREE.CapsuleGeometry(.02, .16, 6, 12), metal, s * .36, 0);
    add(cup, metal, s * .355, -.12, -s * Math.PI / 2);
    const pad = new THREE.Mesh(new THREE.TorusGeometry(.115, .05, 14, 36), dark); pad.position.set(s * .3, -.12, 0); pad.rotation.y = Math.PI / 2; g.add(pad);
  }
  return g;
}
function beans() {
  const g = new THREE.SphereGeometry(1, 56, 40), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), dent = z > 0 ? Math.exp(-((y - Math.sin(x * 2.4) * .1) ** 2) / .006) * .34 : 0;
    p.setXYZ(i, x * .2, y * .145, (z > 0 ? z * .75 - dent * z : z) * .115);
  }
  g.computeVertexNormals();
  const group = new THREE.Group();
  [["#8f4a22", 0, .02, 0, 1.25], ["#7a3c1a", -.27, .23, -.1, .85], ["#a35a2c", .27, .24, .05, .75], ["#6d3417", .27, -.2, .1, .95], ["#94502a", -.25, -.23, .05, .8]].forEach(([c, x, y, z, s], i) => {
    const m = new THREE.Mesh(g, std(c, { roughness: .42 })); m.position.set(x, y, z); m.scale.setScalar(s); m.i = i; m.y0 = y; group.add(m);
  });
  return group;
}
function tower() {
  const group = new THREE.Group(), stone = std("#cfc6b8", { roughness: .85 }), dark = std("#2f2d2b", { roughness: .4 }); let y = -.46;
  for (let i = 0; i < 9; i++) {
    const glass = i % 2, h = glass ? .085 : .1, s = .46 - i * .022, m = new THREE.Mesh(new THREE.BoxGeometry(s - glass * .07, h, s * .8 - glass * .06), glass ? dark : stone);
    m.position.set(rnd(i) * .05, y + h / 2, rnd(i + 9) * .04); y += h; m.i = i; group.add(m);
  }
  return group;
}
const things = (small) => () => {
  const group = new THREE.Group(), set = [headphones(), beans(), tower()], hold = set.map((s) => { const h = new THREE.Group(); h.add(s); group.add(h); return h; });
  const light = backlit(group, .0038);
  let at;
  return {
    group, light,
    fit(w, h) {
      const row = !small && w / h > 1.25;
      at = row ? [[-1.08, .02, 1.12], [0, -.03, 1.12], [1.06, .02, .95]] : [[-.24, .24, .78], [.26, -.27, .72], [.33, .25, .52]];
      return row ? Math.min(w / 3.15, h / 1.05) : Math.min(w / 1.2, h / 1.3);
    },
    update({ t, p, mx, my, spin }) {
      hold.forEach((h, i) => {
        const [x, y, s] = at[i], away = small ? 0 : 1 - smooth(p * 1.45 - i * .16);
        h.position.set(x + (i - 1) * away * .9, y + Math.sin(t * .8 + i * 2) * .025 - away * (1.1 + i * .3), -away * 1.5); h.scale.setScalar(s);
        h.rotation.set(.2 - my * .2 + away * 1.5, [-.5, -.2, .6][i] + Math.sin(t * .4 + i) * .22 + mx * .4 + away * (i % 2 ? -4 : 4) + spin * 2, [.12, 0, -.06][i]);
      });
      for (const b of set[1].children) { b.rotation.set(Math.sin(t * .5 + b.i) * .5, Math.cos(t * .4 + b.i * 2) * .6, b.i * 1.3 + t * .12); b.position.y = b.y0 + Math.sin(t + b.i * 1.7) * .02; }
      for (const s of set[2].children) s.rotation.y = s.i * .11 * Math.sin(t * .35 + .8);
    },
  };
};

/* ---------- Page ---------- */
const makers = { "mini-browser": logo, "mini-ondine": islet, "mini-portfolio": things(true), browser, ondine, portfolio: things(false) };
const slots = [...document.querySelectorAll("[data-model]")].map((el) => ({ el, name: el.dataset.model, link: el.closest(".pieces a"), track: el.closest(".act, .open"), mx: 0, my: 0, lit: 0, spin: 0, push: 0 }));
const middle = (el) => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; };
slots.forEach((s, i) => {
  s.i = i;
  if (s.link) {
    const set = (v) => () => { s.hot = v; };
    s.link.addEventListener("pointerenter", set(true)); s.link.addEventListener("pointerleave", set(false));
    s.link.addEventListener("focus", set(true)); s.link.addEventListener("blur", set(false));
    return;
  }
  // Drag to spin it. It keeps going when you let go, then settles facing you.
  s.el.addEventListener("pointerdown", (e) => { s.x = e.clientX; s.el.setPointerCapture(e.pointerId); });
  s.el.addEventListener("pointermove", (e) => { if (s.x === undefined) return; s.push = (e.clientX - s.x) * .006; s.spin += s.push; s.x = e.clientX; engine.kick(); });
  for (const n of ["pointerup", "pointercancel"]) s.el.addEventListener(n, () => { s.x = undefined; });
});

let start = null;
const engine = createEngine(document.getElementById("stage"), { reduced, draw });
const perPx = () => 2 * engine.camera.position.z * Math.tan(engine.camera.fov * Math.PI / 360) / engine.size.h;
function draw(now, dt) {
  const { built, size, ctx } = engine, unit = perPx(), t = reduced ? 2 : now - (start ??= now), some = mouse && slots.some((s) => s.hot);
  for (const s of slots) {
    const o = built[s.name]; if (!o?.ready) continue;
    const r = s.el.getBoundingClientRect(), top = s.track.getBoundingClientRect().top;
    o.holder.visible = r.bottom > -size.h * .1 && r.top < size.h * 1.1;
    if (!o.holder.visible) continue;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, on = ctx.mx !== undefined && !reduced, viewW = size.w * unit;
    s.mx = near(s.mx, on ? clamp((ctx.mx - cx) / size.w * 2, -1) : 0, 5, dt); s.my = near(s.my, on ? clamp((cy - ctx.my) / size.h * 2, -1) : 0, 5, dt);
    if (s.x === undefined) { s.spin += s.push; s.push *= Math.exp(-3 * dt); s.spin = near(s.spin, Math.round(s.spin / 6.2832) * 6.2832, Math.abs(s.push) < .01 ? 3 : 0, dt); }
    let y = 0, z = 0, grow = 1, p = 1;
    if (s.link) {
      // Three things adrift: they float up out of the dark, and leave at different speeds
      const come = reduced ? 1 : smooth(t / 1.3 - s.i * .2), gone = reduced ? 0 : clamp(-top / size.h);
      s.big = near(s.big ?? 1, s.hot ? 1.1 : 1, 9, dt); grow = s.big * (.4 + .6 * come);
      y = Math.sin(t * .7 + s.i * 2.1) * .12 - (1 - come) * 5 + gone * [3, 7, 4.5][s.i]; z = -(1 - come) * 8;
      s.lit = near(s.lit, (some ? (s.hot ? 1 : .15) : .62) * come, 7, dt);
      o.group.parent.rotation.set(-s.my * .15 + gone * .8, s.mx * .25 + gone * [1.5, -1, 2][s.i], gone * [.5, -.3, .7][s.i]);
    } else { p = reduced ? 1 : clamp((size.h * .7 - top) / (size.h * 1.25)); s.lit = .72; }
    o.light?.(s.lit);
    o.holder.position.set((cx - size.w / 2) * unit, (size.h / 2 - cy) * unit + y, z);
    o.holder.scale.setScalar(o.fit(r.width * unit, r.height * unit, viewW) * grow);
    o.update({ t, dt, p, mx: s.mx, my: s.my, spin: s.spin, viewW, still: reduced });
  }
}
engine.load(makers).then(() => document.documentElement.classList.add("gl")).catch((e) => console.warn("3D is off:", e));

const sea = document.querySelector("[data-model=ondine]");
const splash = (px) => engine.built.ondine?.splash((px - middle(sea)) * perPx());
sea.addEventListener("click", (e) => splash(e.clientX));
document.getElementById("wave").addEventListener("click", () => {
  sea.scrollIntoView({ block: "end", behavior: reduced ? "auto" : "smooth" });
  [0, 350, 700].forEach((ms, i) => setTimeout(() => splash(innerWidth * (.25 + i * .2)), 500 + ms));
});
