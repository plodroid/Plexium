// Halcyon One: procedural headphone model, studio lighting and the render loop.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { FINISHES } from './finishes.js';
import { createExteriorMaterials, finishTargets, buildHeadphoneModel } from './model/exterior.js';
import { setMaxAnisotropy } from './model/textures.js';

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const POSE_KEYS = ['x', 'y', 's', 'rx', 'ry', 'rz', 'ex', 'fade'];
export const DEFAULT_POSE = { x: 0, y: 0, s: 1, rx: 0, ry: 0, rz: 0, ex: 0, fade: 1 };

/* ---------- Procedural textures ---------- */

// Soft radial blob used as a contact shadow under the model.
function makeShadowTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, 'rgba(0,0,0,0.75)');
  grd.addColorStop(0.45, 'rgba(0,0,0,0.32)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ---------- Public factory ---------- */

export async function createHeadphones(canvas, { finish = 'graphite', mobile = false, reduced = false, onStep } = {}) {
  const step = (label) => onStep && onStep(label);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const maxDpr = mobile ? 1.5 : 2;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  camera.position.set(0, 0.3, 7.2);
  camera.lookAt(0, 0, 0);

  // Internals are optional: if the module is missing the shell still renders.
  let buildInternals = null;
  try {
    ({ buildInternals } = await import('./model/internals.js'));
  } catch (err) {
    console.warn('[halcyon] internals unavailable, rendering exterior only.', err);
  }
  const mats = createExteriorMaterials(finish);
  setMaxAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const { model, parts, anchors } = buildHeadphoneModel(mats, { buildInternals, mobile });
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);
  pivot.add(model);
  scene.add(root);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.5),
    new THREE.MeshBasicMaterial({ map: makeShadowTexture(), transparent: true, depthWrite: false, opacity: 0.8 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.48;
  root.add(shadow);
  step('model');
  await nextFrame();

  // Studio lighting. Reflections come from the RoomEnvironment PMREM with extra
  // softboxes (overhead panel, two strip lights) for crisp product highlights.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment(renderer);
  const softbox = (w, h, power, x, y, z) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power), side: THREE.DoubleSide })
    );
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  softbox(9, 5, 4, 0, 11, 2);     // overhead key panel
  softbox(1.6, 11, 6, -10, 2, 4); // left strip
  softbox(1.4, 10, 4, 9, 1, -7);  // right-rear strip (rim)
  const envTex = pmrem.fromScene(room, 0.03).texture;
  scene.environment = envTex;
  pmrem.dispose();

  // Three-point setup. The key and its shadow live in `root`, so the shadow frustum
  // follows the model wherever the scroll poses put it.
  const key = new THREE.DirectionalLight(0xfff3e6, 2.1);
  key.position.set(2.6, 4.2, 3.6);
  key.castShadow = true;
  const sm = mobile ? 1024 : 2048;
  key.shadow.mapSize.set(sm, sm);
  Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 0.5, far: 12 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 4;
  root.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xdbe4ff, 0.55);
  fill.position.set(-4, 0.5, 3);
  const rim = new THREE.DirectionalLight(0xffffff, 3.0);
  rim.position.set(-2.5, 3, -5);
  const kicker = new THREE.DirectionalLight(0xffe6d6, 1.6);
  kicker.position.set(4.5, 0.5, -3.5);
  scene.add(fill, rim, kicker);
  step('environment');
  await nextFrame();

  const size = { w: 1, h: 1 };
  function resize() {
    size.w = window.innerWidth;
    size.h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(size.w, size.h, false);
    camera.aspect = size.w / size.h;
    camera.updateProjectionMatrix();
  }
  resize();
  renderer.compile(scene, camera);
  step('compile');
  await nextFrame();

  /* State */
  const current = { ...DEFAULT_POSE, fade: 0 };
  const target = { ...DEFAULT_POSE };
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let lastOpacity = -1;
  let currentFinish = finish;

  function setExplode(e) {
    for (const p of parts) {
      const t = easeInOutCubic(clamp01((e - p.delay) / (1 - p.delay)));
      p.obj.position.copy(p.base).addScaledVector(p.off, t);
    }
  }

  function applyPose(p, tiltX = 0, tiltY = 0, floatY = 0) {
    root.position.set(p.x, p.y + floatY, 0);
    root.scale.setScalar(p.s);
    pivot.rotation.set(p.rx + tiltX, p.ry + tiltY, p.rz);
    setExplode(p.ex);
    shadow.material.opacity = 0.8 * (1 - clamp01(p.ex) * 0.65) * (1 - clamp01(Math.abs(p.rx) - 0.4));
  }

  function setFinish(name, duration = 1.1) {
    if (!FINISHES[name]) return;
    currentFinish = name;
    const { colors, scalars } = finishTargets(mats, name);
    for (const [col, c] of colors) {
      gsap.killTweensOf(col);
      if (duration <= 0) col.copy(c);
      else gsap.to(col, { r: c.r, g: c.g, b: c.b, duration, ease: 'power3.inOut' });
    }
    for (const [mat, p] of scalars) {
      gsap.killTweensOf(mat);
      if (duration <= 0) Object.assign(mat, p);
      else gsap.to(mat, { ...p, duration, ease: 'power3.inOut' });
    }
  }
  const tmp = new THREE.Vector3();
  function project(id, out) {
    const obj = anchors[id];
    if (!obj) return null;
    obj.getWorldPosition(tmp).project(camera);
    out.x = (tmp.x + 1) * 0.5 * size.w;
    out.y = (1 - tmp.y) * 0.5 * size.h;
    out.z = tmp.z;
    return out;
  }

  // Screen-space bounding box of the whole model, for laying callouts out beside it.
  const box = new THREE.Box3();
  function bounds(out) {
    box.setFromObject(model);
    out.minX = Infinity; out.maxX = -Infinity; out.minY = Infinity; out.maxY = -Infinity;
    for (let i = 0; i < 8; i++) {
      tmp.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
      const x = (tmp.x + 1) * 0.5 * size.w, y = (1 - tmp.y) * 0.5 * size.h;
      out.minX = Math.min(out.minX, x); out.maxX = Math.max(out.maxX, x);
      out.minY = Math.min(out.minY, y); out.maxY = Math.max(out.maxY, y);
    }
    return out;
  }

  function viewport() {
    const dist = camera.position.length();
    const hh = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist;
    return { hh, hw: hh * camera.aspect };
  }

  let elapsed = 0;
  function tick(dt) {
    elapsed += dt;
    const k = reduced ? 24 : 5.5;
    for (const key of POSE_KEYS) {
      current[key] = damp(current[key], target[key], key === 'fade' ? 7 : k, dt);
    }
    pointer.x = damp(pointer.x, pointer.tx, 3, dt);
    pointer.y = damp(pointer.y, pointer.ty, 3, dt);

    const opacity = Math.round(clamp01(current.fade) * 1000) / 1000;
    if (opacity !== lastOpacity) {
      canvas.style.opacity = String(opacity);
      lastOpacity = opacity;
    }
    // Skip rendering entirely when the model is faded out or the tab is hidden.
    if (opacity < 0.004 || document.hidden) return false;

    const floatY = reduced ? 0 : Math.sin(elapsed * 0.7) * 0.025 * (1 - clamp01(current.ex));
    const tilt = reduced ? 0 : 1;
    applyPose(current, pointer.y * 0.1 * tilt, pointer.x * 0.16 * tilt, floatY);
    renderer.render(scene, camera);
    return true;
  }

  // Studio stills for the gallery, rendered once with the same scene and lights.
  async function renderShots(shots, w, h, onEach) {
    const urls = [];
    const shotCam = new THREE.PerspectiveCamera(26, w / h, 0.1, 60);
    shotCam.position.set(0, 0.25, 7.6);
    shotCam.lookAt(0, 0, 0);
    const restoreFinish = currentFinish;
    for (let i = 0; i < shots.length; i++) {
      const shot = shots[i];
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      setFinish(shot.finish, 0);
      applyPose({ ...DEFAULT_POSE, ...shot.pose });
      scene.background = new THREE.Color(shot.bg);
      renderer.render(scene, shotCam);
      urls.push(renderer.domElement.toDataURL('image/jpeg', 0.86));
      if (onEach) onEach(i + 1, shots.length);
      await nextFrame();
    }
    scene.background = null;
    setFinish(restoreFinish, 0);
    resize();
    return urls;
  }

  return {
    current,
    target,
    resize,
    tick,
    project,
    bounds,
    viewport,
    setFinish,
    renderShots,
    setTarget(p) { Object.assign(target, p); },
    jump(p) { Object.assign(target, p); Object.assign(current, p); },
    setPointer(x, y) { pointer.tx = x; pointer.ty = y; },
  };
}
