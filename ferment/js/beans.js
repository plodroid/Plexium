// Hero: a procedurally modelled cluster of roasted coffee beans.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Deterministic PRNG so the cluster looks the same on every load.
function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Build a bean: an elongated ellipsoid with a flattened front face and an
 * S-curved crease pressed into it. Vertex colours darken the crease so it
 * reads at any lighting angle.
 */
function createBeanGeometry() {
  let geo = new THREE.SphereGeometry(1, 120, 90);
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  geo = mergeVertices(geo);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const ny = v.y;
    const front = v.z > 0;

    // Base proportions, with a slightly blunter top than bottom.
    let x = v.x * 0.74 * (1 - 0.06 * ny * ny);
    let y = v.y * (ny > 0 ? 1.04 : 1.0);
    let z = v.z * (front ? 0.36 : 0.58);

    // Crease: an S-curve running tip to tip across the flat face.
    const cx = 0.09 * Math.sin(ny * 2.6) * (1 - ny * ny * 0.4);
    const d = x - cx;
    const along = 1 - Math.pow(Math.abs(ny), 5);
    const faceMask = front ? smoothstep(0.05, 0.6, v.z) : 0;
    const groove = Math.exp(-(d * d) / 0.0035) * faceMask * along;
    const lips = Math.exp(-(d * d) / 0.03) * faceMask * along;
    z += lips * 0.035 - groove * 0.21;

    // Low-frequency irregularity so no two angles look machined.
    const wobble = 1 + 0.018 * Math.sin(v.x * 4.1 + v.y * 2.3) + 0.012 * Math.sin(v.z * 5.7 - v.y * 3.1);
    pos.setXYZ(i, x * wobble, y * wobble, z * wobble);

    const shade = 1 - groove * 0.62 - (front ? 0 : 0.04);
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade * (1 - groove * 0.08);
    colors[i * 3 + 2] = shade * (1 - groove * 0.12);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export function initBeans(container, { reduced = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 11);

  // Warm, soft studio light: a big key from upper left, a peachy rim.
  const key = new THREE.DirectionalLight(0xffe3c8, 2.1);
  key.position.set(-4, 5, 6);
  const rim = new THREE.DirectionalLight(0xffc49a, 1.4);
  rim.position.set(5, 1, -4);
  const fill = new THREE.HemisphereLight(0xfff4e6, 0x6b4a36, 0.55);
  scene.add(key, rim, fill);

  const geometry = createBeanGeometry();
  const palette = ['#6a3f25', '#5b331d', '#7a4b2d', '#4f2c19'];
  const materials = palette.map(
    (c) =>
      new THREE.MeshPhysicalMaterial({
        color: c,
        roughness: 0.58,
        metalness: 0,
        vertexColors: true,
        sheen: 0.6,
        sheenRoughness: 0.7,
        sheenColor: new THREE.Color('#e0a978'),
        clearcoat: 0.08,
        clearcoatRoughness: 0.6,
        envMapIntensity: 0.55,
      })
  );

  const cluster = new THREE.Group();
  scene.add(cluster);

  const rand = mulberry32(412);
  const beans = [];
  const COUNT = 13;
  for (let i = 0; i < COUNT; i++) {
    const hero = i === 0;
    const mesh = new THREE.Mesh(geometry, materials[i % materials.length]);
    const scale = hero ? 1.35 : 0.32 + rand() * 0.38;
    // Spread on a loose shell around the hero bean, biased toward the camera side.
    // Satellites sit in a loose box around the hero bean, never touching it.
    const base = new THREE.Vector3();
    if (!hero) {
      for (let tries = 0; tries < 40; tries++) {
        base.set(-2.3 + rand() * 4.6, -1.8 + rand() * 3.6, -1.6 + rand() * 2.6);
        const clear = base.length() > 1.75 && beans.every((o) => o.base.distanceTo(base) > 0.95);
        if (clear) break;
      }
    }
    const dir = base.clone().normalize();
    if (hero) dir.set(0.15, -1, 0.35).normalize();
    dir.x += (rand() - 0.5) * 0.6;
    dir.y += (rand() - 0.5) * 0.6 + 0.15;
    mesh.scale.setScalar(scale);
    mesh.position.copy(base);
    const baseRot = new THREE.Euler(rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2);
    if (hero) baseRot.set(-0.35, 0.55, 0.45);
    mesh.rotation.copy(baseRot);
    cluster.add(mesh);
    beans.push({
      mesh,
      hero,
      scale,
      base,
      baseRot,
      dir: dir.normalize(),
      depth: hero ? 0.6 : 0.4 + rand() * 1.2,
      phase: rand() * Math.PI * 2,
      spin: new THREE.Vector3((rand() - 0.5) * 0.25, (rand() - 0.5) * 0.3, (rand() - 0.5) * 0.2),
      tumble: new THREE.Vector3((rand() - 0.5) * 6, (rand() - 0.5) * 6, (rand() - 0.5) * 4),
      distance: hero ? 6 : 7 + rand() * 6,
      delay: hero ? 0 : rand() * 0.5,
    });
  }

  // ---- State ---------------------------------------------------------------
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  const state = { appear: reduced ? 1 : 0, appearTarget: reduced ? 1 : 0, scroll: 0, sScroll: 0, time: 0 };
  let width = 1;
  let height = 1;
  let layoutOffset = new THREE.Vector3();
  let visible = true;
  let running = false;
  let raf = 0;
  let last = performance.now();

  function layout() {
    width = container.clientWidth || window.innerWidth;
    height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    // Wide screens: cluster sits to the right of the headline. Narrow: above it.
    const aspect = width / height;
    if (aspect > 1.15) {
      layoutOffset.set(Math.min(2.6, 1.2 + aspect * 0.8), 0.35, 0);
      cluster.scale.setScalar(1);
    } else {
      layoutOffset.set(0.4, 1.55, 0);
      cluster.scale.setScalar(Math.max(0.6, aspect * 0.95));
    }
    if (!running) render(0);
  }

  function onPointer(e) {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  }

  function readScroll() {
    const h = container.offsetHeight || window.innerHeight;
    state.scroll = Math.min(1.2, Math.max(0, window.scrollY / (h * 0.9)));
  }

  const ease = (t) => t * t * (3 - 2 * t);

  function render(dt) {
    state.time += dt;
    const lerp = reduced ? 1 : 1 - Math.pow(0.0015, dt);
    pointer.sx += (pointer.x - pointer.sx) * (reduced ? 0 : lerp * 0.6);
    pointer.sy += (pointer.y - pointer.sy) * (reduced ? 0 : lerp * 0.6);
    state.sScroll += (state.scroll - state.sScroll) * (reduced ? 1 : lerp);
    state.appear += (state.appearTarget - state.appear) * (reduced ? 1 : 1 - Math.pow(0.08, dt));

    cluster.position.copy(layoutOffset);
    cluster.rotation.y = pointer.sx * 0.28;
    cluster.rotation.x = pointer.sy * 0.18;

    const t = state.time;
    for (const b of beans) {
      const local = Math.max(0, Math.min(1, (state.sScroll - b.delay * 0.4) / (1 - b.delay * 0.4)));
      const s = reduced ? 0 : ease(local);
      const float = reduced ? 0 : Math.sin(t * 0.7 + b.phase) * 0.09 * (b.hero ? 0.8 : 1);
      const appearLocal = Math.max(0, Math.min(1, state.appear * 1.4 - b.delay * 0.8));
      const a = ease(appearLocal);

      b.mesh.position.set(
        b.base.x + b.dir.x * b.distance * s + pointer.sx * b.depth * 0.25,
        b.base.y + b.dir.y * b.distance * s + float - pointer.sy * b.depth * 0.18 - (1 - a) * 0.6,
        b.base.z + b.dir.z * b.distance * s * 0.5
      );
      b.mesh.rotation.set(
        b.baseRot.x + t * b.spin.x + b.tumble.x * s,
        b.baseRot.y + t * b.spin.y + b.tumble.y * s,
        b.baseRot.z + t * b.spin.z + b.tumble.z * s
      );
      b.mesh.scale.setScalar(b.scale * (0.6 + 0.4 * a) * (1 - s * 0.15));
      b.mesh.visible = a > 0.01;
    }
    renderer.render(scene, camera);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    readScroll();
    render(dt);
    raf = requestAnimationFrame(loop);
  }

  function start() {
    if (running || reduced) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  function sync() {
    if (visible && !document.hidden) start();
    else stop();
  }

  const io = new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    sync();
  }, { threshold: 0 });
  io.observe(container);

  const ro = new ResizeObserver(layout);
  ro.observe(container);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pointermove', onPointer, { passive: true });

  layout();
  if (reduced) render(0);

  return {
    reveal() {
      state.appearTarget = 1;
      if (reduced) render(0);
    },
    destroy() {
      stop();
      io.disconnect();
      ro.disconnect();
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', sync);
      geometry.dispose();
      materials.forEach((m) => m.dispose());
      renderer.dispose();
    },
  };
}
