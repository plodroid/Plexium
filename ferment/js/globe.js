// Origins: a dotted globe with origin markers. Click a marker to select it.
import * as THREE from 'three';
import { MASK_W, MASK_H, MASK_HEX } from './landmask.js';

const DEG = Math.PI / 180;
const INK = new THREE.Color('#2b1d15');
const ACCENT = new THREE.Color('#b5532f');

function isLand(lat, lon) {
  const col = Math.min(MASK_W - 1, Math.max(0, Math.floor((lon + 180) / 2)));
  const row = Math.min(MASK_H - 1, Math.max(0, Math.floor((90 - lat) / 2)));
  const idx = row * MASK_W + col;
  const nibble = parseInt(MASK_HEX[idx >> 2], 16);
  return ((nibble >> (3 - (idx & 3))) & 1) === 1;
}

// lon 0 faces +Z; rotating the globe by -lon (Y) then +lat (X) centres a point.
export function latLonToVec3(lat, lon, r = 1, out = new THREE.Vector3()) {
  const la = lat * DEG;
  const lo = lon * DEG;
  return out.set(Math.cos(la) * Math.sin(lo) * r, Math.sin(la) * r, Math.cos(la) * Math.cos(lo) * r);
}

function buildDots(pixelRatio) {
  const N = 26000;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const positions = [];
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = golden * i;
    const x = Math.cos(th) * r;
    const z = Math.sin(th) * r;
    const lat = Math.asin(y) / DEG;
    const lon = Math.atan2(x, z) / DEG;
    if (isLand(lat, lon)) positions.push(x * 1.001, y * 1.001, z * 1.001);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: INK.clone() },
      uSize: { value: 2.6 * pixelRatio },
    },
    vertexShader: /* glsl */ `
      uniform float uSize;
      varying float vFacing;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normalize(position));
        vFacing = dot(n, normalize(-mv.xyz));
        gl_PointSize = uSize * (0.55 + 0.45 * clamp(vFacing, 0.0, 1.0));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vFacing;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float edge = smoothstep(0.5, 0.36, d);
        float a = edge * smoothstep(-0.05, 0.45, vFacing) * 0.85;
        gl_FragColor = vec4(uColor, a);
        #include <colorspace_fragment>
      }
    `,
  });
  return new THREE.Points(geo, mat);
}

function buildCore() {
  // A paper-toned sphere with a soft darkened limb so the globe has body.
  return new THREE.Mesh(
    new THREE.SphereGeometry(1, 64, 48),
    new THREE.ShaderMaterial({
      uniforms: { uCenter: { value: new THREE.Color('#efe7da') }, uEdge: { value: new THREE.Color('#ddd0bc') } },
      vertexShader: /* glsl */ `
        varying float vFacing;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vFacing = dot(normalize(normalMatrix * normal), normalize(-mv.xyz));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uCenter;
        uniform vec3 uEdge;
        varying float vFacing;
        void main() {
          float t = smoothstep(0.0, 0.85, vFacing);
          gl_FragColor = vec4(mix(uEdge, uCenter, t), 1.0);
          #include <colorspace_fragment>
        }
      `,
    })
  );
}

function buildGraticule() {
  const group = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.12 });
  const ring = (fn) => {
    const pts = [];
    for (let i = 0; i <= 128; i++) pts.push(fn((i / 128) * 360 - 180));
    return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
  };
  for (const lat of [-60, -30, 0, 30, 60]) group.add(ring((lon) => latLonToVec3(lat, lon, 1.002)));
  for (let lon = -180; lon < 180; lon += 30) group.add(ring((a) => latLonToVec3(a / 2, lon, 1.002)));
  return group;
}

export function initGlobe(container, origins, { reduced = false, onSelect = () => {} } = {}) {
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 0, 4.4);

  const globe = new THREE.Group();
  scene.add(globe);
  globe.add(buildCore(), buildGraticule());
  const dots = buildDots(pixelRatio);
  globe.add(dots);

  // ---- Markers -----------------------------------------------------------
  const labelsEl = container.querySelector('[data-globe-labels]');
  const hitTargets = [];
  const markers = origins.map((o, i) => {
    const group = new THREE.Group();
    const normal = latLonToVec3(o.lat, o.lon, 1).normalize();
    group.position.copy(normal);
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);

    const stemGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0.14)]);
    const stem = new THREE.Line(stemGeo, new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.6 }));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.026, 20, 14), new THREE.MeshBasicMaterial({ color: ACCENT }));
    head.position.z = 0.14;
    const base = new THREE.Mesh(new THREE.CircleGeometry(0.018, 24), new THREE.MeshBasicMaterial({ color: ACCENT }));
    base.position.z = 0.003;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.045, 0.052, 48),
      new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.position.z = 0.004;
    const hit = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.z = 0.1;
    hit.userData.id = o.id;
    hitTargets.push(hit);
    group.add(stem, head, base, ring, hit);
    globe.add(group);

    const label = document.createElement('button');
    label.type = 'button';
    label.className = 'globe__label' + (o.labelBelow ? ' globe__label--below' : '');
    label.innerHTML = `<span class="globe__label-num">0${i + 1}</span>${o.country}`;
    label.addEventListener('click', () => onSelect(o.id));
    labelsEl.appendChild(label);

    return { id: o.id, origin: o, group, head, ring, label, phase: i * 0.7, normal };
  });

  // ---- Rotation state ----------------------------------------------------
  const rot = { x: 0.25, y: -0.6, tx: 0.25, ty: -0.6 };
  let selected = null;
  let dragging = false;
  let dragMoved = 0;
  let lastX = 0;
  let lastY = 0;
  let hoverId = null;

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const canvas = renderer.domElement;

  function pick(e) {
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(hitTargets, false);
    for (const h of hits) {
      // Only accept markers on the visible hemisphere.
      const m = markers.find((mk) => mk.id === h.object.userData.id);
      if (m && facing(m) > 0.1) return m.id;
    }
    return null;
  }

  const tmpN = new THREE.Vector3();
  function facing(m) {
    tmpN.copy(m.normal).applyQuaternion(globe.quaternion);
    return tmpN.z;
  }

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    dragMoved = 0;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (dragging) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      dragMoved += Math.abs(dx) + Math.abs(dy);
      lastX = e.clientX;
      lastY = e.clientY;
      rot.ty += dx * 0.006;
      rot.tx = Math.max(-0.9, Math.min(0.9, rot.tx + dy * 0.004));
      wake();
    } else if (e.pointerType === 'mouse') {
      const id = pick(e);
      if (id !== hoverId) {
        hoverId = id;
        canvas.style.cursor = id ? 'pointer' : 'grab';
      }
    }
  });
  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    if (dragMoved < 6) {
      const id = pick(e);
      if (id) onSelect(id);
    }
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', () => (dragging = false));
  canvas.style.cursor = 'grab';
  canvas.style.touchAction = 'pan-y';

  // ---- Layout & loop -----------------------------------------------------
  let width = 1;
  let height = 1;
  let visible = false;
  let running = false;
  let raf = 0;
  let last = performance.now();
  let time = 0;
  let idleFrames = 0;

  function layout() {
    width = container.clientWidth || 1;
    height = container.clientHeight || 1;
    renderer.setSize(width, height, false);
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    render(0);
  }

  const proj = new THREE.Vector3();
  function updateLabels() {
    for (const m of markers) {
      m.head.getWorldPosition(proj);
      proj.project(camera);
      if (!m.w) m.w = m.label.offsetWidth;
      const x = Math.min((proj.x * 0.5 + 0.5) * width, width - m.w - 16);
      const y = (-proj.y * 0.5 + 0.5) * height;
      const f = facing(m);
      const op = Math.max(0, Math.min(1, (f - 0.05) / 0.25));
      m.label.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      m.label.style.opacity = op.toFixed(2);
      m.label.style.pointerEvents = op > 0.5 ? 'auto' : 'none';
      m.label.tabIndex = op > 0.5 ? 0 : -1;
    }
  }

  function render(dt) {
    time += dt;
    if (!selected && !dragging && !reduced) rot.ty += dt * 0.09;
    const k = reduced ? 1 : 1 - Math.pow(0.02, dt);
    rot.x += (rot.tx - rot.x) * (dt ? k : 1);
    rot.y += (rot.ty - rot.y) * (dt ? k : 1);
    globe.rotation.set(rot.x, rot.y, 0);

    for (const m of markers) {
      const active = m.id === selected;
      const pulse = reduced ? 0.5 : (Math.sin(time * 2.2 + m.phase) + 1) / 2;
      const s = active ? 1.6 + pulse * 0.8 : 1 + pulse * 0.35;
      m.ring.scale.setScalar(s);
      m.ring.material.opacity = active ? 0.9 - pulse * 0.5 : 0.55 - pulse * 0.3;
      const hs = active ? 1.45 : 1;
      m.head.scale.lerp(new THREE.Vector3(hs, hs, hs), dt ? 0.15 : 1);
    }
    renderer.render(scene, camera);
    updateLabels();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    render(dt);
    // With reduced motion, stop once the globe has settled after a selection.
    if (reduced && Math.abs(rot.tx - rot.x) < 1e-4 && Math.abs(rot.ty - rot.y) < 1e-4) {
      if (++idleFrames > 2) {
        running = false;
        return;
      }
    } else idleFrames = 0;
    raf = requestAnimationFrame(loop);
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }
  function wake() {
    if (visible && !document.hidden) start();
  }
  function sync() {
    if (visible && !document.hidden) start();
    else stop();
  }

  const io = new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    sync();
  });
  io.observe(container);
  const ro = new ResizeObserver(layout);
  ro.observe(container);
  document.addEventListener('visibilitychange', sync);
  layout();

  return {
    select(id) {
      const m = markers.find((mk) => mk.id === id);
      if (!m) return;
      selected = id;
      markers.forEach((mk) => mk.label.classList.toggle('is-active', mk.id === id));
      // Shortest way round to -lon, then tilt to lat.
      const target = -m.origin.lon * DEG;
      let delta = (target - rot.ty) % (Math.PI * 2);
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;
      rot.ty += delta;
      rot.tx = Math.max(-0.9, Math.min(0.9, m.origin.lat * DEG));
      if (reduced) {
        rot.x = rot.tx;
        rot.y = rot.ty;
        render(0);
      }
      wake();
    },
  };
}
