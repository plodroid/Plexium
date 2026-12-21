// Shared Three.js building blocks: materials, solid and glazed volumes, model board.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, pixelRatio } from './env.js';

let concreteMap = null;

/** Procedural concrete speckle texture (no external images). */
export function concreteTexture() {
  if (concreteMap) return concreteMap;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const rnd = mulberry32(11);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 232 + (rnd() * 20 - 10);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.fillStyle = 'rgba(0,0,0,0.07)';
  for (let k = 0; k < 140; k++) {
    g.beginPath();
    g.arc(rnd() * size, rnd() * size, 0.5 + rnd() * 1.3, 0, Math.PI * 2);
    g.fill();
  }
  concreteMap = new THREE.CanvasTexture(c);
  concreteMap.colorSpace = THREE.SRGBColorSpace;
  concreteMap.wrapS = concreteMap.wrapT = THREE.RepeatWrapping;
  concreteMap.anisotropy = 4;
  return concreteMap;
}

export function createMaterials() {
  const map = concreteTexture();
  return {
    concrete: new THREE.MeshStandardMaterial({ color: 0xdad7d0, map, roughness: 0.93, metalness: 0 }),
    slab: new THREE.MeshStandardMaterial({ color: 0xe7e4dd, map, roughness: 0.9, metalness: 0 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x2a2b2c, roughness: 0.26, metalness: 0.2 }),
    // Pushed back in depth so edge lines lying on the board (block footprints, board rim) don't flicker.
    board: new THREE.MeshStandardMaterial({ color: 0xdcd9d2, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    context: new THREE.MeshStandardMaterial({ color: 0xf1efea, roughness: 1, metalness: 0 }),
    line: new THREE.LineBasicMaterial({ color: 0x161615, transparent: true, opacity: 0.3 }),
    mullion: new THREE.LineBasicMaterial({ color: 0x9a9893, transparent: true, opacity: 0.35 }),
  };
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(pixelRatio());
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

function rectRing(pts, hw, hd, y) {
  pts.push(-hw, y, -hd, hw, y, -hd, hw, y, -hd, hw, y, hd, hw, y, hd, -hw, y, hd, -hw, y, hd, -hw, y, -hd);
}
function lineGeo(pts) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return g;
}

/** Board-marked concrete volume with floor lines. Base at y = 0. */
export function solidVolume(w, h, d, m, floorH = 3.2) {
  const group = new THREE.Group();
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(0, h / 2, 0);
  const mesh = new THREE.Mesh(geo, m.concrete);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);

  const pts = [];
  const e = 0.04, hw = w / 2 + e, hd = d / 2 + e;
  const n = Math.max(1, Math.round(h / floorH));
  for (let i = 0; i <= n; i++) rectRing(pts, hw, hd, Math.min(h + e, (i * h) / n + (i === 0 ? 0.02 : 0)));
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pts.push(sx * hw, 0, sz * hd, sx * hw, h, sz * hd);
  group.add(new THREE.LineSegments(lineGeo(pts), m.line));
  return group;
}

/** Glazed volume: dark glass core between projecting slabs. Base at y = 0. */
export function glazedVolume(w, h, d, m, floorH = 3.4) {
  const group = new THREE.Group();
  const n = Math.max(1, Math.round(h / floorH));
  const fh = h / n, t = 0.38, inset = 0.7;

  // Core stops half a slab short at each end so its caps sit inside the slabs
  // (full-height caps were coplanar with the roof slab top and z-fought).
  const core = new THREE.BoxGeometry(w - inset * 2, h - t, d - inset * 2);
  core.translate(0, h / 2, 0);
  const coreMesh = new THREE.Mesh(core, m.glass);
  coreMesh.castShadow = coreMesh.receiveShadow = true;
  group.add(coreMesh);

  const slabs = [];
  const linePts = [];
  for (let i = 0; i <= n; i++) {
    const y0 = i === n ? h - t : i * fh;
    const s = new THREE.BoxGeometry(w, t, d);
    s.translate(0, y0 + t / 2, 0);
    slabs.push(s);
    rectRing(linePts, w / 2 + 0.03, d / 2 + 0.03, y0);
    rectRing(linePts, w / 2 + 0.03, d / 2 + 0.03, y0 + t);
  }
  const slabMesh = new THREE.Mesh(mergeGeometries(slabs), m.slab);
  slabMesh.castShadow = slabMesh.receiveShadow = true;
  group.add(slabMesh);
  slabs.forEach((s) => s.dispose());
  group.add(new THREE.LineSegments(lineGeo(linePts), m.line));

  const mp = [];
  const gw = w / 2 - inset + 0.02, gd = d / 2 - inset + 0.02;
  for (let x = -gw + 1.8; x < gw; x += 1.8) mp.push(x, 0, gd, x, h, gd, x, 0, -gd, x, h, -gd);
  for (let z = -gd + 1.8; z < gd; z += 1.8) mp.push(gw, 0, z, gw, h, z, -gw, 0, z, -gw, h, z);
  group.add(new THREE.LineSegments(lineGeo(mp), m.mullion));
  return group;
}

/** Square model base board with a faint 5 m grid. Top surface at y = 0. */
export function modelBoard(size, m) {
  const group = new THREE.Group();
  const geo = new THREE.BoxGeometry(size, 1.2, size);
  geo.translate(0, -0.6, 0);
  const mesh = new THREE.Mesh(geo, m.board);
  mesh.receiveShadow = true;
  group.add(mesh);

  const grid = new THREE.GridHelper(size, Math.round(size / 5), 0x161615, 0x161615);
  grid.material.transparent = true;
  grid.material.opacity = 0.07;
  grid.material.depthWrite = false;
  grid.position.y = 0.02;
  group.add(grid);

  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), m.line);
  group.add(edges);
  return group;
}

export function setupSun(scene, { mapSize = 2048, extent = 60 } = {}) {
  const hemi = new THREE.HemisphereLight(0xf4f1ea, 0x6d6a64, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mapSize, mapSize);
  const cam = sun.shadow.camera;
  cam.left = -extent; cam.right = extent; cam.top = extent; cam.bottom = -extent;
  cam.near = 1; cam.far = 320;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  scene.add(sun.target);
  return { hemi, sun };
}

/** Simple orbit drag with limits. Returns live offsets {az, el}. */
export function attachDrag(el, { azLimit = 1.0, elMin = -0.18, elMax = 0.35, onStart, onEnd } = {}) {
  const state = { az: 0, el: 0, dragging: false };
  let start = null;
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    start = { x: e.clientX, y: e.clientY, az: state.az, el: state.el, type: e.pointerType };
    state.dragging = true;
    if (e.pointerType === 'mouse') el.setPointerCapture(e.pointerId);
    onStart && onStart();
  });
  el.addEventListener('pointermove', (e) => {
    if (!start) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    state.az = Math.max(-azLimit, Math.min(azLimit, start.az - dx * 0.006));
    if (start.type === 'mouse') state.el = Math.max(elMin, Math.min(elMax, start.el + dy * 0.004));
  });
  const end = () => { if (!start) return; start = null; state.dragging = false; onEnd && onEnd(); };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
  return state;
}
