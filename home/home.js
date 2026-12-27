// The 3D on the homepage, drawn in nothing but black dots and white dots.
import * as THREE from "three";
import { mark } from "./shapes.js";

// Every material ends here: turn its brightness into an on/off dot, using an 8x8 ordered pattern.
THREE.ShaderChunk.dithering_pars_fragment = `
uniform float ink;
float b2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
float b4(vec2 a){ return b2(.5 * a) * .25 + b2(a); }
float b8(vec2 a){ return b4(.5 * a) * .25 + b2(a); }`;
THREE.ShaderChunk.dithering_fragment = `
float dot8 = b8(gl_FragCoord.xy) + 1. / 128.;
if (ink < dot8) discard;
gl_FragColor = vec4(vec3(step(dot8, dot(gl_FragColor.rgb, vec3(.3, .59, .11)))), 1.);`;

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const near = (from, to, speed, dt) => from + (to - from) * (1 - Math.exp(-speed * dt));
const rnd = (i) => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5; return (v - Math.floor(v)) * 2 - 1; };
const cube = new THREE.BoxGeometry(1, 1, 1), o3 = new THREE.Object3D(), col = new THREE.Color();
/* One object: its group, and a paint box whose colours fade in and out together (ink) */
function thing(make) {
  const ink = { value: 0 }, group = new THREE.Group();
  const paint = (grey, shine = 0) => {
    const m = shine ? new THREE.MeshPhongMaterial({ shininess: shine, specular: "#fff" }) : new THREE.MeshLambertMaterial();
    m.color.setScalar(grey); m.dithering = true;
    m.onBeforeCompile = (s) => { s.uniforms.ink = ink; };
    return m;
  };
  return { group, ink, update: make(group, paint) };
}
const cubes = (paint, list) => {
  const m = new THREE.InstancedMesh(cube, paint(1), list.length);
  list.forEach(([g, x, y, z], i) => { o3.position.set(x, y, z); o3.updateMatrix(); m.setMatrixAt(i, o3.matrix); m.setColorAt(i, col.setScalar(g)); });
  m.frustumCulled = false;
  return m;
};
const palm = (x, y, z, tall, arm) => {
  const list = [[.9, x, y + tall, z]];
  for (let i = 0; i < tall; i++) list.push([i % 2 ? .3 : .5, x, y + i, z]);
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let i = 1; i <= arm; i++) list.push([i % 2 ? .6 : .95, x + a * i, y + tall - (i === arm ? 1 : 0), z + b * i]);
  return list;
};

const browser = () => thing((group, paint) => {
  const g = new THREE.ExtrudeGeometry(mark.map((c) => new THREE.Shape(c.map((v) => new THREE.Vector2(...v)))), { depth: 170, bevelSize: 8, bevelThickness: 10, bevelSegments: 3 });
  g.center(); g.computeBoundingBox(); g.scale(...Array(3).fill(.95 / g.boundingBox.max.y));
  group.add(new THREE.Mesh(g, paint(.7, 30)));
  return (t) => group.rotation.set(.18, Math.sin(t * .7) * .75 - .15, -.06);
});

const ondine = () => thing((group, paint) => {
  const land = [], ring = [];
  for (let x = -10; x <= 10; x++) for (let z = -10; z <= 10; z++) {
    const d = Math.hypot(x, z) + rnd(x * 31 + z) * .5; if (d > 9.5) continue;
    const wet = d > 5.2, deep = Math.round((9.5 - d) * .95 + 1 + rnd(x + z * 17) * .8);
    if (wet) ring.push([x, z]); else land.push([d < 3.4 ? .28 : .62, x, d < 3.4 ? 1 : 0, z]);
    for (let y = 1; y <= deep; y++) if (y === deep || d > 7.5 || y < 2) land.push([wet ? .22 : .4, x, -y, z]);
  }
  const sea = cubes(paint, ring.map(([x, z]) => [1, x, 0, z])), world = new THREE.Group();
  world.add(cubes(paint, [...land, ...palm(1, 2, 0, 6, 4)]), sea); world.scale.setScalar(1 / 10); world.position.y = -.1; group.add(world);
  return (t) => {
    ring.forEach(([x, z], i) => {
      const up = 3.6 * Math.exp((Math.cos(Math.atan2(z, x) - t * 1.2) - 1) * 8) + Math.sin(x * .7 + t * 1.5) * .25;
      o3.position.set(x, Math.round(up * 4) / 4 - .2, z); o3.updateMatrix(); sea.setMatrixAt(i, o3.matrix); sea.setColorAt(i, col.setScalar(clamp(.16 + up * .32)));
    });
    sea.instanceMatrix.needsUpdate = sea.instanceColor.needsUpdate = true;
    group.rotation.set(.46, t * .2, 0);
  };
});

const portfolio = () => thing((group, paint) => {
  const metal = paint(.5, 60), pad = paint(.12, 12);
  const add = (geo, m, x = 0, y = 0, turn = 0) => { const a = new THREE.Mesh(geo, m); a.position.set(x, y, 0); a.rotation.z = turn; group.add(a); return a; };
  add(new THREE.TorusGeometry(.74, .055, 16, 64, Math.PI), metal, 0, .14); add(new THREE.TorusGeometry(.7, .075, 16, 48, Math.PI * .5), pad, 0, .14, Math.PI * .25);
  const cup = new THREE.LatheGeometry([[0, -.06], [.32, -.06], [.35, 0], [.335, .07], [.26, .115], [.24, .1], [0, .1]].map((v) => new THREE.Vector2(...v)), 48);
  for (const s of [-1, 1]) {
    add(new THREE.CapsuleGeometry(.04, .3, 6, 12), metal, s * .74, 0);
    add(cup, metal, s * .73, -.28, -s * Math.PI / 2);
    add(new THREE.TorusGeometry(.235, .1, 16, 40), pad, s * .62, -.28).rotation.y = Math.PI / 2;
  }
  return (t) => group.rotation.set(.2, t * .45 - .5, Math.sin(t * .6) * .08);
});

/* Ondine's section: a whole sea with one big wave. It runs off both sides of the screen. */
const small = innerWidth < 900, NX = small ? 46 : 76, NZ = 26, DEEP = 26, ripples = [];
let seaScale = 1, pointer = null;
const ocean = () => thing((group, paint) => {
  const isle = small ? 6 : 13, cells = [];
  for (let x = 0; x < NX; x++) for (let z = 0; z < NZ; z++) {
    const X = x - NX / 2, Z = z - NZ + 9, d = Math.hypot(X - isle, (Z - 1) * 1.15) + rnd(x * 13 + z) * .5;
    cells.push({ X, Z, land: d < 2.9 ? 2 : d < 5 ? 1 : 0, far: clamp((Z + NZ - 9) / 12) });
  }
  const sea = cubes(paint, cells.map((c) => [1, c.X, 0, c.Z])), sun = new THREE.Mesh(new THREE.CircleGeometry(4.6, 48), paint(1));
  sun.material.emissive.setScalar(1); sun.position.set(small ? -4 : -7, 8, -14);
  group.add(sea, sun, cubes(paint, palm(isle, 3.5, 1, 7, 4)));
  group.rotation.x = .36;
  return (t, dt, viewW) => {
    for (const r of ripples) r.t += dt;
    const half = viewW / seaScale / 2 + 8, roll = reduced ? -half * .4 : ((t * 7 + half * .7) % (half * 2.6)) - half;
    cells.forEach((c, i) => {
      let h, g;
      if (c.land) { h = c.land === 2 ? 2.4 : 1.4; g = c.land === 2 ? .4 : .95; }
      else {
        const u = c.X + Math.sin(c.Z * .35) * 1.6 + c.Z * .25 - roll;
        h = Math.sin(c.X * .4 + t * 1.3) * .4 + Math.cos(c.Z * .55 + t) * .35 + 8 * Math.exp(-(u * u) / (u > 0 ? 3.5 : 26));
        if (pointer !== null) h += 1.5 * Math.exp(-((c.X - pointer / seaScale) ** 2) / 14);
        for (const r of ripples) { const d = Math.hypot(c.X - r.x / seaScale, c.Z - r.z) - r.t * 11; h += 5 * Math.exp(-d * d / 3 - r.t * 1.2); }
        h = Math.round(h * 3) / 3; g = clamp(.13 + Math.max(0, h + .6) * .14) * c.far;
      }
      o3.position.set(c.X, (h - DEEP) / 2, c.Z); o3.scale.set(1, DEEP + h, 1); o3.updateMatrix(); sea.setMatrixAt(i, o3.matrix); sea.setColorAt(i, col.setScalar(g));
    });
    o3.scale.setScalar(1); sea.instanceMatrix.needsUpdate = sea.instanceColor.needsUpdate = true;
  };
});

/* ---------- Page ---------- */
const canvas = document.getElementById("stage"), open = document.getElementById("top"), show = document.querySelector(".sea");
const links = [...document.querySelectorAll(".pick a")];
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 1, 80);
camera.position.z = 20;
const key = new THREE.DirectionalLight("#fff", 3.2), back = new THREE.DirectionalLight("#fff", 3); key.position.set(4, 6, 6); back.position.set(-6, 2, -3);
scene.add(key, back, new THREE.AmbientLight("#fff", .25));
const picks = [browser(), ondine(), portfolio()], water = ocean();
for (const o of [...picks, water]) scene.add(o.group);

let W = 1, H = 1, unit = 1;
function resize() {
  W = innerWidth; H = canvas.clientHeight || innerHeight;
  const dpr = devicePixelRatio || 1, n = Math.max(1, Math.round(2.4 * dpr)), w = Math.ceil(W * dpr / n), h = Math.ceil(H * dpr / n);   // n screen pixels per dot
  renderer.setPixelRatio(1); renderer.setSize(w, h, false);
  canvas.style.width = `${w * n / dpr}px`;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  unit = 2 * camera.position.z * Math.tan(camera.fov * Math.PI / 360) / H;
}
let hover = -1, turn = 0, tx = 0, ty = 0, sx = 0, sy = 0, last = 0;
links.forEach((a, i) => {
  a.addEventListener("pointerenter", (e) => { if (e.pointerType !== "touch") hover = i; }); a.addEventListener("focus", () => { hover = i; });
  for (const n of ["pointerleave", "blur"]) a.addEventListener(n, () => { if (hover === i) { turn = i * 4; hover = -1; } });
});
addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; tx = e.clientX / W - .5; ty = e.clientY / H - .5; pointer = (e.clientX - W / 2) * unit; }, { passive: true });

function draw(t, dt) {
  const top = open.getBoundingClientRect(), s = show.getBoundingClientRect(), viewW = W * unit;
  if (!reduced && hover < 0) turn += dt;                       // nobody pointing: next one every 4 seconds
  const on = hover < 0 ? Math.floor(turn / 4) % 3 : hover;
  links.forEach((a, i) => a.classList.toggle("on", i === on));
  sx = near(sx, reduced ? 0 : tx, 5, dt); sy = near(sy, reduced ? 0 : ty, 5, dt);
  const tall = W < 900 || W < H, size = tall ? Math.min(viewW * .34, H * unit * .165) : Math.min(viewW * .23, H * unit * .36);
  picks.forEach((o, i) => {
    o.ink.value = near(o.ink.value, i === on ? 1.02 : 0, reduced ? 99 : 7, dt);
    o.group.visible = top.bottom > 0 && o.ink.value > .02;
    if (!o.group.visible) return;
    o.update(t);
    o.group.rotation.x += sy * .4; o.group.rotation.y += sx * .8;
    o.group.position.set(tall ? viewW * .1 : viewW * .24, H * unit * (tall ? .07 : -.01) - top.top * unit * .75, 0); o.group.scale.setScalar(size);
  });
  water.group.visible = s.top < H && s.bottom > 0;
  if (water.group.visible) {
    seaScale = Math.max(viewW / (NX * .6), .28); water.ink.value = 1.02; water.group.scale.setScalar(seaScale);
    water.group.position.y = (H / 2 - (s.top + s.height / 2)) * unit - (small ? 7.5 : 5.6) * seaScale;
    water.update(t, dt, viewW);
  }
  const seen = picks.some((o) => o.group.visible) || water.group.visible;
  canvas.style.opacity = seen ? 1 : 0;
  if (seen) renderer.render(scene, camera);
}
const frame = (now) => { const dt = Math.min((now - last) / 1000, .05); last = now; if (!document.hidden) draw(now / 1000, dt); if (!reduced) requestAnimationFrame(frame); };
const still = () => draw(2.2, 1);
resize(); addEventListener("resize", () => { resize(); if (reduced) still(); });
if (reduced) { still(); addEventListener("scroll", still, { passive: true }); for (const a of links) for (const n of ["pointerenter", "focus"]) a.addEventListener(n, still); }
else requestAnimationFrame(frame);
document.documentElement.classList.add("gl");

const splash = (px) => { ripples.push({ t: 0, x: (px - W / 2) * unit, z: Math.random() * 6 - 2 }); if (ripples.length > 5) ripples.shift(); };
show.addEventListener("click", (e) => splash(e.clientX));
document.getElementById("wave").addEventListener("click", () => {
  show.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  [0, 350, 700].forEach((ms, i) => setTimeout(() => splash(W * (.25 + i * .2)), 500 + ms));
});
