// Massing configurator: storeys, twist and cantilever rebuild a floor-by-floor model.
import * as THREE from 'three';
import { createMaterials, createRenderer, modelBoard, setupSun, attachDrag } from './building.js';
import { clamp, damp, onVisible, pixelRatio, isDark } from './env.js';

export const FLOOR_H = 3.4;
export const FP_W = 24;
export const FP_D = 16;
export const SITE_AREA = 1600;
export const MAX_FLOORS = 28;
const SLAB_T = 0.38;
// Offset of each block of four storeys, as a fraction of the cantilever value.
const SHIFT = [[0, 0], [1, 0.25], [-0.6, -0.5], [0.8, 0.55], [-1, 0.1], [0.45, -0.7], [-0.3, 0.75]];

export function floorTarget(i, s) {
  const [sx, sz] = SHIFT[Math.floor(i / 4) % SHIFT.length];
  const t = s.floors > 1 ? i / (s.floors - 1) : 0;
  return {
    x: sx * s.cant,
    z: sz * s.cant * 0.6,
    y: i * FLOOR_H,
    rot: THREE.MathUtils.degToRad(s.twist) * t,
    vis: i < s.floors ? 1 : 0,
  };
}

/** Area schedule and planning checks for a configuration. */
export function computeStats(s) {
  const n = s.floors;
  const gfa = n * FP_W * FP_D;
  const height = n * FLOOR_H + SLAB_T;
  const pct = Math.round((gfa / SITE_AREA) * 100);
  const tps = n > 1 ? s.twist / (n - 1) : 0;
  const r = Math.hypot(FP_W / 2, FP_D / 2);
  let over = 0;
  for (let i = 1; i < n; i++) {
    const a = floorTarget(i - 1, s), b = floorTarget(i, s);
    const shift = Math.hypot(b.x - a.x, b.z - a.z);
    const twist = 2 * r * Math.sin(Math.abs(b.rot - a.rot) / 2);
    over = Math.max(over, shift + twist);
  }
  const notes = [];
  if (pct > 300) notes.push({ flag: true, text: `Bebyggelsesprocent ${pct} % exceeds the lokalplan maximum of 300 %.` });
  else notes.push({ flag: false, text: `Within the lokalplan maximum of 300 % (${300 - pct} % remaining).` });
  if (over > 6) notes.push({ flag: true, text: 'Cantilever over 6 m: storey-deep transfer truss required at each shift.' });
  if ((n - 1) * FLOOR_H > 22) notes.push({ flag: false, text: 'Top floor above 22 m: high-rise fire strategy applies.' });
  if (tps > 6) notes.push({ flag: true, text: `Twist of ${tps.toFixed(1)}° per storey: no repeating facade panels.` });
  if (notes.length === 1 && !notes[0].flag) notes.push({ flag: false, text: 'No structural flags at this configuration.' });
  return { gfa, height, floors: n, pct, over, tps, notes };
}

export function createConfigurator({ stage, canvas, reduced }) {
  const renderer = createRenderer(canvas);
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 900);
  const m = createMaterials();

  scene.add(modelBoard(72, m));

  // Plot boundary in the signal colour, dashed.
  const sitePts = [-20, 0.06, -20, 20, 0.06, -20, 20, 0.06, 20, -20, 0.06, 20, -20, 0.06, -20];
  const siteGeo = new THREE.BufferGeometry();
  siteGeo.setAttribute('position', new THREE.Float32BufferAttribute(sitePts, 3));
  const siteLine = new THREE.Line(siteGeo, new THREE.LineDashedMaterial({ color: 0xff4f00, dashSize: 1.1, gapSize: 0.8 }));
  siteLine.computeLineDistances();
  scene.add(siteLine);

  const { hemi, sun } = setupSun(scene, { extent: 70 });
  sun.position.set(-70, 110, 60);
  sun.target.position.set(0, 20, 0);
  sun.color.set(0xfff3e6);
  sun.intensity = 2.5;
  hemi.intensity = 0.85;

  // Shared geometry
  const slabGeo = new THREE.BoxGeometry(FP_W, SLAB_T, FP_D);
  slabGeo.translate(0, SLAB_T / 2, 0);
  const glassH = FLOOR_H - SLAB_T;
  const glassGeo = new THREE.BoxGeometry(FP_W - 1.2, glassH, FP_D - 1.2);
  glassGeo.translate(0, SLAB_T + glassH / 2, 0);
  const slabEdges = new THREE.EdgesGeometry(slabGeo);
  const mp = [];
  const gw = FP_W / 2 - 0.58, gd = FP_D / 2 - 0.58;
  for (let x = -gw + 2; x < gw; x += 2) mp.push(x, SLAB_T, gd, x, FLOOR_H, gd, x, SLAB_T, -gd, x, FLOOR_H, -gd);
  for (let z = -gd + 2; z < gd; z += 2) mp.push(gw, SLAB_T, z, gw, FLOOR_H, z, -gw, SLAB_T, z, -gw, FLOOR_H, z);
  const mullGeo = new THREE.BufferGeometry();
  mullGeo.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3));

  const building = new THREE.Group();
  scene.add(building);
  const floors = [];
  for (let i = 0; i < MAX_FLOORS; i++) {
    const g = new THREE.Group();
    const slab = new THREE.Mesh(slabGeo, m.slab);
    const glass = new THREE.Mesh(glassGeo, m.glass);
    slab.castShadow = slab.receiveShadow = glass.castShadow = glass.receiveShadow = true;
    g.add(slab, glass, new THREE.LineSegments(slabEdges, m.line), new THREE.LineSegments(mullGeo, m.mullion));
    g.visible = false;
    building.add(g);
    floors.push({ g, cur: { x: 0, z: 0, y: i * FLOOR_H, rot: 0, vis: 0 } });
  }
  const roof = new THREE.Group();
  const roofSlab = new THREE.Mesh(slabGeo, m.slab);
  roofSlab.castShadow = roofSlab.receiveShadow = true;
  roof.add(roofSlab, new THREE.LineSegments(slabEdges, m.line));
  building.add(roof);

  let state = { floors: 12, twist: 24, cant: 4 };
  let changedAt = 0;
  let camY = 20, camR = 120, autoAz = 0;
  const drag = attachDrag(canvas, { azLimit: Math.PI, elMin: -0.25, elMax: 0.5 });
  let dAz = 0, dEl = 0;
  let width = 1, height = 1;
  const clock = new THREE.Clock();
  let time = 0;

  function set(next) {
    state = { ...state, ...next };
    changedAt = time;
    if (reduced) snap();
  }
  function snap() {
    floors.forEach((f, i) => Object.assign(f.cur, floorTarget(i, state)));
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    width = Math.max(1, r.width); height = Math.max(1, r.height);
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function update(dt) {
    time += dt;
    for (let i = 0; i < MAX_FLOORS; i++) {
      const f = floors[i];
      const t = floorTarget(i, state);
      const delay = changedAt + i * 0.022;
      if (reduced || time >= delay) {
        const k = reduced ? 1 : 1 - Math.exp(-9 * dt);
        f.cur.x += (t.x - f.cur.x) * k;
        f.cur.z += (t.z - f.cur.z) * k;
        f.cur.y += (t.y - f.cur.y) * k;
        f.cur.rot += (t.rot - f.cur.rot) * k;
        f.cur.vis += (t.vis - f.cur.vis) * k;
      }
      const c = f.cur;
      f.g.visible = c.vis > 0.01;
      f.g.position.set(c.x, c.y - (1 - c.vis) * 3, c.z);
      f.g.rotation.y = c.rot;
      f.g.scale.set(1, Math.max(0.001, c.vis), 1);
    }
    // Roof follows the top visible storey
    let topIdx = 0;
    for (let i = 0; i < MAX_FLOORS; i++) if (floors[i].cur.vis > 0.5) topIdx = i;
    const top = floors[topIdx].cur;
    roof.position.set(top.x, top.y + FLOOR_H * Math.max(0.001, top.vis), top.z);
    roof.rotation.y = top.rot;

    const h = state.floors * FLOOR_H;
    const aspect = width / height;
    camY = damp(camY, h * 0.5 + 2, 3, dt);
    camR = damp(camR, (95 + h * 1.75) * Math.max(1, 1.2 / aspect), 3, dt);
    if (!reduced && !drag.dragging) autoAz += dt * 0.08;
    dAz = damp(dAz, drag.az, 7, dt);
    dEl = damp(dEl, drag.el, 7, dt);
    const az = THREE.MathUtils.degToRad(35) + autoAz + dAz;
    const el = clamp(0.26 + dEl, 0.05, 1.1);
    camera.position.set(Math.sin(az) * Math.cos(el) * camR, camY + Math.sin(el) * camR, Math.cos(az) * Math.cos(el) * camR);
    camera.lookAt(0, camY, 0);
    renderer.toneMappingExposure = isDark() ? 0.92 : 1.05;
  }

  let running = false, raf = 0, last = 0, inView = false;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    clock.getDelta();
    update(dt);
    renderer.render(scene, camera);
  }
  function setRunning(v) {
    if (v === running) return;
    running = v;
    if (v) { last = performance.now(); raf = requestAnimationFrame(frame); }
    else cancelAnimationFrame(raf);
  }
  const sync = () => setRunning(inView && !document.hidden);
  onVisible(stage, (v) => { inView = v; sync(); });
  document.addEventListener('visibilitychange', sync);
  new ResizeObserver(resize).observe(canvas);

  resize();
  snap();
  floors.forEach((f) => { f.cur.vis = 0; });
  set(state);
  update(0.016);
  renderer.render(scene, camera);

  return { set, get state() { return { ...state }; } };
}
