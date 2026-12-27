// The 3D behind the homepage. Every object is drawn where its [data-model] element sits, so the layout stays in CSS.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { createEngine } from "./engine.js";
import { glyphs, mark } from "./shapes.js";

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (v) => 1 - (1 - clamp(v)) ** 3;
const near = (from, to, speed, dt) => from + (to - from) * (1 - Math.exp(-speed * dt));
const std = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: .5, ...o });
const texture = (src) => {
  const t = new THREE.TextureLoader().load(new URL(`img/${src}`, import.meta.url).href, () => engine.kick());
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};

/* PLEXIUM: letters lean away from the pointer, and tumble back into the dark as you scroll */
function word() {
  const group = new THREE.Group(), material = std("#ffffff", { metalness: 0, roughness: .62, envMapIntensity: .6 });
  const letters = [..."PLEXIUM"].map((ch) => {
    const { w, c } = glyphs[ch], shape = new THREE.Shape();
    const trace = (path, pts) => { path.moveTo(...pts[0]); for (const p of pts.slice(1)) p.length === 2 ? path.lineTo(...p) : path.quadraticCurveTo(...p); return path; };
    trace(shape, c[0]);
    for (const h of c.slice(1)) shape.holes.push(trace(new THREE.Path(), h));
    const g = new THREE.ExtrudeGeometry(shape, { depth: 330, bevelSize: 14, bevelThickness: 18, bevelSegments: 3, curveSegments: 14 });
    g.translate(-w / 2, -675, -165); g.scale(1 / 1350, 1 / 1350, 1 / 1350);
    const mesh = new THREE.Mesh(g, material); mesh.w = w / 1350; mesh.lean = 0; group.add(mesh);
    return mesh;
  });
  const line = new THREE.Mesh(new THREE.BoxGeometry(1, .014, .014), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.6, 2.6) }));
  group.add(line);
  const lay = (row, y) => { let x = -row.reduce((s, l) => s + l.w, 0) / 2; for (const l of row) { l.home = [x + l.w / 2, y]; x += l.w; } return -2 * x; };
  return {
    group,
    size(w, h) {
      const two = w / h < 1.6;
      this.width = two ? 2.62 : 4.62; this.height = two ? 2.15 : 1.2;
      if (two) { lay(letters.slice(0, 4), .54); lay(letters.slice(4), -.54); } else lay(letters, .04);
      line.position.y = two ? -1.16 : -.56;
      return Math.min(w / this.width, h / this.height);
    },
    update({ t, dt, p, mx, my }) {
      letters.forEach((l, i) => {
        const [x, y] = l.home, d = Math.hypot(mx - x, my - y), side = (i % 2 ? 1 : -1);
        l.lean = near(l.lean, clamp(1 - d / .9), 7, dt);
        const go = ease(p) * (1 + (i * 37 % 5) * .22);
        l.position.set(x * (1 + go * .7), y * (1 - go * .4) + go * .45 + side * go * .25, -l.lean * .28 - go * 5);
        l.rotation.set((my - y) * -.35 * l.lean + go * side * .9, (mx - x) * .7 * l.lean + Math.sin(t * .5 + i * .7) * .05 + go * .7 * side, go * .3 * side);
      });
      material.color.setScalar(1 - p * .75); line.material.color.setScalar(2.4 * (1 - p)); line.scale.x = this.width * (.35 + .65 * ease(t / 1.6)) * (1 + p * 2);
    },
  };
}

/* The browser window, cut into its real parts, clicking together as you scroll */
function browser() {
  const group = new THREE.Group(), map = texture("browser.jpg"), W = 1400, H = 900, k = 1 / 1400;
  const back = new THREE.Mesh(new RoundedBoxGeometry(1.03, .673, .05, 5, .022), std("#2a1d17", { metalness: .5, roughness: .35 }));
  back.position.z = -.03; group.add(back);
  const rim = new THREE.Mesh(new RoundedBoxGeometry(1.038, .681, .012, 4, .006), new THREE.MeshBasicMaterial({ color: new THREE.Color("#df7653").multiplyScalar(2.4) }));
  rim.position.z = -.035; group.add(rim);
  const face = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.35, 1.35, 1.35) }), side = std("#3a2a22", { roughness: .6 });
  // [x, y, width, height] in the screenshot, then how far it floats out when apart
  const parts = [[50, 190, 1350, 710, .0], [0, 51, 50, 849, .22], [50, 110, 1350, 80, .34], [50, 51, 1350, 59, .5], [0, 0, 1400, 51, .66]].map(([x, y, w, h, out]) => {
    const g = new THREE.BoxGeometry(w * k, h * k, .012), uv = g.attributes.uv;
    for (let i = 16; i < 20; i++) uv.setXY(i, (x + uv.getX(i) * w) / W, 1 - (y + (1 - uv.getY(i)) * h) / H);
    const m = new THREE.Mesh(g, [side, side, side, side, face, side]);
    m.position.set((x + w / 2 - W / 2) * k, (H / 2 - y - h / 2) * k, 0); m.out = out; group.add(m);
    return m;
  });
  const logo = new THREE.Mesh(new THREE.ExtrudeGeometry(mark.map((c) => new THREE.Shape(c.map((v) => new THREE.Vector2(...v)))), { depth: 110, bevelSize: 8, bevelThickness: 10, bevelSegments: 3 }), std("#ff8a5c", { roughness: .4 }));
  logo.geometry.center(); logo.geometry.computeBoundingBox();
  logo.geometry.scale(...Array(3).fill(.27 / logo.geometry.boundingBox.max.y / 2)); group.add(logo);
  return {
    group, size: (w, h) => Math.min(w / 1.2, h / .98),
    update({ t, p, mx, my }) {
      const apart = 1 - ease(p * 1.7);
      parts.forEach((m) => { m.position.z = .006 + m.out * apart * .9; });
      group.rotation.set(.1 + apart * .35 - my * .12, -.3 - apart * .55 + mx * .16, apart * .06);
      logo.position.set(.43, -.27, .16 + apart * .5 + Math.sin(t) * .012);
      logo.rotation.set(0, .25 + Math.sin(t * .7) * .3 + apart * 3, 0);
    },
  };
}

/* Ondine: a chunk of summer sea with a wave that keeps rolling at the island */
function ondine() {
  const group = new THREE.Group(), world = new THREE.Group(), N = 24, box = new THREE.BoxGeometry(1, 1, 1), o = new THREE.Object3D(), col = new THREE.Color();
  const cells = [], ripples = [];
  for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) {
    const X = x - N / 2 + .5, Z = z - N / 2 + .5, d = Math.hypot(X - 5, Z - 4.5) + Math.sin(x * 2.1 + z * 1.3) * .5;
    cells.push({ X, Z, land: d < 3 ? 2 : d < 5 ? 1 : 0, late: Math.hypot(X, Z) / N + (x * 7 + z * 13) % 9 * .02 });
  }
  const sea = new THREE.InstancedMesh(box, std("#fff", { roughness: .38, envMapIntensity: .55 }), cells.length);
  const shades = ["#0f5fae", "#1677cf", "#2196ec", "#45bcff", "#8fdcff", "#ffffff"].map((c) => new THREE.Color(c));
  const sand = new THREE.Color("#f2d68b"), grass = new THREE.Color("#6fc04a");
  const still = [], put = (color, x, y, z, a = 1, b = 1, c = 1) => still.push([color, x, y, z, a, b, c]);
  for (let i = 0; i < 6; i++) put(i % 2 ? "#8a5a33" : "#9b6a3e", 5 + (i > 3 ? 1 : 0), 5.5 + i, 5);
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let i = 1; i < 5; i++) put(i % 2 ? "#3f9d3a" : "#56b848", 6 + a * i, 11.5 - (i > 2 ? i - 2 : 0), 5 + b * i);
  put("#56b848", 6, 11.5, 5);
  put("#e8503a", 3, 5.2, 7.5, 1, .4, 2); put("#ffffff", 3, 5.25, 7.5, .35, .4, 2);
  const props = new THREE.InstancedMesh(box, std("#fff", { roughness: .8, envMapIntensity: .5 }), still.length);
  still.forEach(([c, x, y, z, a, b, d], i) => { o.position.set(x, y, z); o.scale.set(a, b, d); o.updateMatrix(); props.setMatrixAt(i, o.matrix); props.setColorAt(i, col.set(c)); });
  const sun = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd95a").multiplyScalar(1.7) })); sun.scale.setScalar(3.4);
  const clouds = [[-6, 15, -6, 6, 3], [-4, 16, -5, 3, 2], [7, 17, -8, 5, 3]].map(([x, y, z, w, d]) => { const m = new THREE.Mesh(box, std("#c4d2dc", { roughness: 1, envMapIntensity: .6 })); m.position.set(x, y, z); m.scale.set(w, 1, d); m.x0 = x; world.add(m); return m; });
  cells.forEach((_, i) => sea.setColorAt(i, sand));
  sea.frustumCulled = props.frustumCulled = false;
  world.add(sea, props, sun); world.scale.setScalar(1 / 31); world.position.y = -.2; group.add(world);
  return {
    group, size: (w, h) => Math.min(w / 1.12, h / 1.12),
    splash() { ripples.push({ t: 0, x: -4 + Math.random() * 6, z: -5 + Math.random() * 6 }); if (ripples.length > 4) ripples.shift(); },
    update({ t, dt, p, mx, my }) {
      for (const r of ripples) r.t += dt;
      const roll = (t * 3.2) % 34 - 17, rise = p * 2.4;
      cells.forEach((c, i) => {
        const up = ease(rise - c.late);
        let h = 3.4, shade;
        if (c.land) { h = c.land === 2 ? 5 : 4.4; shade = c.land === 2 ? grass : sand; }
        else {
          const u = (c.X + c.Z) * .7 - roll;
          h += Math.sin(c.X * .55 + t * 1.3) * .35 + Math.cos(c.Z * .5 + t) * .3 + 3.4 * Math.exp(-(u * u) / (u > 0 ? 2.2 : 9));
          for (const r of ripples) { const d = Math.hypot(c.X - r.x, c.Z - r.z) - r.t * 9; h += 3 * Math.exp(-d * d / 2.5 - r.t * 1.1); }
          h = Math.round(h * 4) / 4;
          shade = shades[clamp(Math.floor((h - 2.6) * 1.25), 0, 5)];
        }
        h = Math.max(.01, h * up);
        o.position.set(c.X, h / 2 - (1 - up) * 9, c.Z); o.scale.set(.985, h, .985); o.updateMatrix();
        sea.setMatrixAt(i, o.matrix); sea.setColorAt(i, shade);
      });
      sea.instanceMatrix.needsUpdate = sea.instanceColor.needsUpdate = true;
      const land = ease(rise - .75);
      props.position.y = (1 - land) * 14 - .5; props.visible = land > .01; props.scale.setScalar(Math.max(.001, land));
      sun.position.set(-9, 6 + ease(rise) * 13, -9); sun.rotation.y = t * .3;
      for (const m of clouds) m.position.x = m.x0 + Math.sin(t * .15 + m.x0) * 3;
      group.rotation.set(.5 - my * .08, -.72 + p * .35 + mx * .14, 0);
    },
  };
}

/* Portfolio: site covers on a wheel, like a rolodex. Scroll turns it, so does pointing at a name. */
function portfolio() {
  const group = new THREE.Group(), side = std("#8f8f8f", { roughness: .6 });
  const cards = ["halcyon", "ferment", "forma", "portfolio"].map((name) => {
    const face = new THREE.MeshBasicMaterial({ map: texture(`${name}.jpg`) });
    const card = new THREE.Mesh(new THREE.BoxGeometry(1, .625, .014), [side, side, side, side, face, side]);
    card.face = face; group.add(card);
    return card;
  });
  const glow = new THREE.Mesh(new THREE.BoxGeometry(1.012, .637, .006), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.7, 1.7) }));
  group.add(glow);
  let at = 0;
  return {
    group, pick: null, size: (w, h) => Math.min(w / 1.12, h / 1.2),
    update({ dt, p, mx, my }) {
      at = near(at, this.pick ?? clamp(p * 1.25 - .08) * (cards.length - 1), 6, dt);
      cards.forEach((c, i) => {
        const a = (i - at) * .82, R = .78;
        c.position.set(0, -Math.sin(a) * R, Math.cos(a) * R - R); c.rotation.x = a;
        c.visible = Math.abs(a) < 2.2;
        c.face.color.setScalar(clamp(1.02 - Math.abs(a) * .75, .08));
      });
      const front = cards[Math.round(at)], off = Math.abs(at - Math.round(at));
      glow.position.copy(front.position); glow.position.z -= .006; glow.rotation.copy(front.rotation); glow.visible = off < .12;
      group.rotation.set(-my * .1, .26 + mx * .18, -.03);
    },
  };
}

/* ---------- Page ---------- */
const slots = [...document.querySelectorAll("[data-model]")].map((el) => ({ el, name: el.dataset.model, box: el.closest("section"), pin: el.closest(".pin"), px: 0, py: 0 }));
const makers = { word, browser, ondine, portfolio };
const dust = () => {
  const g = new THREE.BufferGeometry(), n = 420, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([(Math.random() - .5) * 44, (Math.random() - .5) * 40, -4 - Math.random() * 22], i * 3);
  g.setAttribute("position", new THREE.BufferAttribute(a, 3));
  const group = new THREE.Group(); group.add(new THREE.Points(g, new THREE.PointsMaterial({ color: "#8a8a8a", size: .045 })));
  return { group };
};

let start = null;
const engine = createEngine(document.getElementById("stage"), { reduced, draw });
function draw(now, dt) {
  const { built, size, ctx, camera } = engine, unit = 2 * camera.position.z * Math.tan(camera.fov * Math.PI / 360) / size.h;
  start ??= now;
  if (built.dust?.ready) { built.dust.holder.visible = true; built.dust.group.position.y = (scrollY * unit * .12) % 10; }
  for (const s of slots) {
    const o = built[s.name]; if (!o?.ready) continue;
    const r = s.el.getBoundingClientRect(), sec = s.box.getBoundingClientRect();
    o.holder.visible = r.bottom > -size.h * .3 && r.top < size.h * 1.15;
    if (!o.holder.visible) continue;
    // Pinned: how far through the pin. Not pinned: how far up the screen it has come.
    const room = sec.height - size.h, pinned = getComputedStyle(s.pin).position === "sticky";
    const p = s.name === "word" ? clamp(-sec.top / (pinned ? room : sec.height)) : pinned ? clamp((size.h * .55 - sec.top) / (size.h * .55 + room * .85)) : clamp((size.h - r.top) / (size.h * 1.05));
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, scale = o.size(r.width * unit, r.height * unit);
    o.holder.position.set((cx - size.w / 2) * unit, (size.h / 2 - cy) * unit, 0); o.holder.scale.setScalar(scale);
    const on = ctx.mx !== undefined && !reduced;
    if (s.name === "word") o.update({ t: now - start, dt, p, mx: on ? (ctx.mx - cx) * unit / scale : 99, my: on ? (cy - ctx.my) * unit / scale : 99 });
    else {
      s.px = near(s.px, on ? clamp((ctx.mx - cx) / size.w * 2, -1) : 0, 5, dt); s.py = near(s.py, on ? clamp((cy - ctx.my) / size.h * 2, -1) : 0, 5, dt);
      o.update({ t: now - start, dt, p: reduced ? 1 : p, mx: s.px, my: s.py });
    }
  }
}

engine.load({ dust, ...makers }).then(() => document.documentElement.classList.add("gl")).catch((e) => console.warn("3D is off:", e));

const wave = () => engine.built.ondine?.splash?.();
document.getElementById("wave").addEventListener("click", wave);
document.querySelector("[data-model=ondine]").addEventListener("click", wave);
document.querySelectorAll(".works li").forEach((li, i) => {
  const pick = (v) => () => { if (engine.built.portfolio) engine.built.portfolio.pick = v; };
  li.addEventListener("pointerenter", pick(i)); li.addEventListener("focusin", pick(i));
  li.addEventListener("pointerleave", pick(null)); li.addEventListener("focusout", pick(null));
});
