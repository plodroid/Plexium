// Hero: a working model of a stacked, cantilevered building on a base board.
// Scroll orbits the camera and moves the sun from morning to dusk.
import * as THREE from 'three';
import {
  createMaterials, createRenderer, solidVolume, glazedVolume, modelBoard, setupSun, attachDrag,
} from './building.js';
import { clamp, damp, lerp, pad, isDark, onVisible, pixelRatio } from './env.js';

// Centres (x, z), base y, size. Metres.
const MASSING = [
  { t: 'solid', x: -2, z: 0, y: 0, w: 34, h: 4.8, d: 22 },
  { t: 'glass', x: -5, z: 1, y: 4.8, w: 26, h: 10.2, d: 17 },
  { t: 'solid', x: 7, z: -2, y: 15, w: 30, h: 6.4, d: 12 },
  { t: 'glass', x: -7, z: 3, y: 21.4, w: 20, h: 10.2, d: 15 },
  { t: 'solid', x: 5, z: -3, y: 31.6, w: 28, h: 5.2, d: 10 },
  { t: 'glass', x: -3, z: 2, y: 36.8, w: 13, h: 6.8, d: 12 },
];

const CONTEXT = [
  [-38, -30, 18, 7, 14], [-40, 8, 14, 10, 20], [-36, 36, 20, 6, 12],
  [34, -34, 22, 12, 10], [40, 20, 12, 5, 16], [30, 36, 18, 9, 14], [0, -40, 16, 4, 10],
];

// time of day keys: t, colour, intensity, elevation (deg)
const SUN_KEYS = [
  [0.0, new THREE.Color(0xffdcc0), 1.5, 9],
  [0.25, new THREE.Color(0xfff0e2), 2.4, 32],
  [0.5, new THREE.Color(0xfffaf3), 2.8, 54],
  [0.75, new THREE.Color(0xffe2c6), 2.4, 30],
  [1.0, new THREE.Color(0xffa572), 1.6, 9],
];

export function createHero({ section, canvas, reduced, onHud }) {
  const renderer = createRenderer(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 900);
  const m = createMaterials();

  const model = new THREE.Group();
  MASSING.forEach((v) => {
    const g = v.t === 'solid' ? solidVolume(v.w, v.h, v.d, m) : glazedVolume(v.w, v.h, v.d, m);
    g.position.set(v.x, v.y, v.z);
    model.add(g);
  });
  scene.add(model);
  scene.add(modelBoard(110, m));

  CONTEXT.forEach(([x, z, w, d, h]) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate(0, h / 2, 0);
    const mesh = new THREE.Mesh(geo, m.context);
    mesh.position.set(x, 0, z);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), m.line);
    e.position.copy(mesh.position);
    scene.add(e);
  });

  const { hemi, sun } = setupSun(scene, { extent: 62 });
  const target = new THREE.Vector3(0, 14, 0);
  sun.target.position.set(0, 10, 0);
  const tmpColor = new THREE.Color();
  const hemiWarm = new THREE.Color(0xf6ebe2);
  const hemiCool = new THREE.Color(0xf4f1ea);

  const drag = attachDrag(canvas, {
    onStart: () => section.classList.add('is-dragging'),
    onEnd: () => section.classList.remove('is-dragging'),
  });

  let progress = 0, targetProgress = 0, dAz = 0, dEl = 0;
  let width = 1, height = 1;
  let lastHud = '';

  function resize() {
    const r = canvas.getBoundingClientRect();
    width = Math.max(1, r.width); height = Math.max(1, r.height);
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function setSun(tod) {
    let i = 0;
    while (i < SUN_KEYS.length - 2 && tod > SUN_KEYS[i + 1][0]) i++;
    const a = SUN_KEYS[i], b = SUN_KEYS[i + 1];
    const k = clamp((tod - a[0]) / (b[0] - a[0]), 0, 1);
    tmpColor.copy(a[1]).lerp(b[1], k);
    sun.color.copy(tmpColor);
    sun.intensity = lerp(a[2], b[2], k);
    const el = THREE.MathUtils.degToRad(lerp(a[3], b[3], k));
    const az = THREE.MathUtils.degToRad(-115 + tod * 230);
    sun.position.set(Math.sin(az) * Math.cos(el) * 140, Math.sin(el) * 140 + 10, Math.cos(az) * Math.cos(el) * 140);
    const day = Math.sin(Math.PI * tod);
    hemi.intensity = 0.85 + day * 0.3;
    hemi.color.copy(hemiWarm).lerp(hemiCool, day);
    return tod;
  }

  function update(dt, time) {
    progress = reduced ? targetProgress : damp(progress, targetProgress, 5, dt);
    dAz = damp(dAz, drag.az, 7, dt);
    dEl = damp(dEl, drag.el, 7, dt);
    const idle = reduced ? 0 : Math.sin(time * 0.11) * 0.05;
    const az = THREE.MathUtils.degToRad(-32) + progress * THREE.MathUtils.degToRad(125) + dAz + idle;
    const el = clamp(THREE.MathUtils.degToRad(22) - progress * 0.1 + dEl, 0.06, 1.0);
    const aspect = width / height;
    const radius = clamp(150 * Math.max(1, 1.15 / aspect), 150, 600); // stays inside the 900 m far plane
    target.y = aspect < 1 ? 20 : 14;
    camera.position.set(
      Math.sin(az) * Math.cos(el) * radius,
      target.y + Math.sin(el) * radius,
      Math.cos(az) * Math.cos(el) * radius,
    );
    camera.lookAt(target);

    const drift = reduced ? 0 : Math.sin(time * 0.07) * 0.02;
    const tod = clamp(0.06 + progress * 0.88 + drift, 0, 1);
    setSun(tod);
    renderer.toneMappingExposure = isDark() ? 0.92 : 1.05;

    if (onHud) {
      const minutes = Math.round(6 * 60 + 20 + tod * 14 * 60);
      const deg = ((THREE.MathUtils.radToDeg(az) % 360) + 360) % 360;
      const hud = `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}|${pad(Math.round(deg), 3)}°`;
      if (hud !== lastHud) { lastHud = hud; const [t, a] = hud.split('|'); onHud(t, a); }
    }
  }

  let running = false, raf = 0, last = 0, inView = true;
  const clock = new THREE.Clock();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    update(dt, clock.getElapsedTime());
    renderer.render(scene, camera);
  }
  function setRunning(v) {
    if (v === running) return;
    running = v;
    if (v) { last = performance.now(); raf = requestAnimationFrame(frame); }
    else cancelAnimationFrame(raf);
  }
  const sync = () => setRunning(inView && !document.hidden);
  onVisible(section, (v) => { inView = v; sync(); }, '0px');
  document.addEventListener('visibilitychange', sync);
  new ResizeObserver(resize).observe(canvas);

  resize();
  update(0.016, 0);
  renderer.render(scene, camera);
  const ready = new Promise((r) => requestAnimationFrame(() => r()));
  sync();

  return {
    ready,
    setProgress(p) { targetProgress = clamp(p, 0, 1); },
  };
}
