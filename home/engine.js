// What both designs share: renderer, studio light, bloom, the clock, and loading objects without freezing the page.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

async function studio(renderer, compile) {
  const s = new THREE.Scene();
  s.background = new THREE.Color("#242424");
  const panel = (w, h, color, power, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  panel(12, 5, "#ffffff", 3.4, 0, 11, 3);
  panel(2, 13, "#f0f0f0", 3.6, -10, 1, 5);
  panel(1.4, 11, "#ffffff", 3.6, 10, 2, 4);
  panel(9, 9, "#ffffff", 3, 9, 0, -8);
  panel(9, 9, "#ffffff", 2.4, -9, -2, -8);
  panel(14, 5, "#6a6a6a", 1.4, 0, -10, 0);
  const pm = new THREE.PMREMGenerator(renderer);
  // Its blur shader takes half a second to compile. fromScene() would make the page wait for it, so start it
  // here first (underscore names: check them when updating the vendored three.js)
  pm._setSize(256); pm._allocateTargets().dispose();
  await compile([pm._blurMaterial]);
  const tex = pm.fromScene(s, 0.02).texture;
  pm.dispose();
  return tex;
}

/* draw(t, dt) places and animates things; return false when the last picture is still right. */
export function createEngine(canvas, { reduced = false, fov = 40, near = 0.1, far = 90, draw, onResize }) {
  const small = matchMedia("(max-width: 860px)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.debug.checkShaderErrors = false;   // asking for errors makes the page wait for the compiler
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, near, far);
  camera.position.z = 20;
  const key = new THREE.DirectionalLight("#ffffff", 2); key.position.set(3, 5, 6);
  const rim = new THREE.DirectionalLight("#ffffff", 5); rim.position.set(-5, 2, -5);
  // Always in the scene, off until a model uses it: a light that comes and goes recompiles every material
  const lamp = new THREE.PointLight("#b8b8b8", 0, 9, 1.6);
  scene.add(key, rim, lamp);

  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: small ? 2 : 4 });
  const composer = new EffectComposer(renderer, rt);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.75, 1);
  // Tiny mirror highlights are hundreds of times brighter than white and bloom into squares; cap them
  bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace("texture2D( tDiffuse, vUv );", "min( texture2D( tDiffuse, vUv ), vec4( 5. ) );");
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const size = { w: 1, h: 1 };
  let level = small ? 1.5 : 1.75;
  const resize = () => {
    size.w = canvas.clientWidth; size.h = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio || 1, level);
    renderer.setPixelRatio(dpr); renderer.setSize(size.w, size.h, false);
    composer.setPixelRatio(dpr); composer.setSize(size.w, size.h);
    camera.aspect = size.w / size.h;
    onResize?.(size, camera);
    camera.updateProjectionMatrix();
  };
  addEventListener("resize", () => { resize(); kick(); });

  /* The pointer, in the shape the models expect */
  const ctx = { px: 0, py: 0, pointerIdle: true, lamp, lastMove: -9 };
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    ctx.mx = e.clientX; ctx.my = e.clientY; ctx.lastMove = performance.now() / 1000;
  }, { passive: true });

  /* ---- loading: build, compile off to the side, then upload a few parts per frame ---- */
  const built = {};
  const nextFrame = () => new Promise((r) => { const id = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(id); r(); }); });
  const tiny = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: small ? 2 : 4 });
  const eye = camera.clone(); eye.layers.set(1);
  for (const l of [key, rim, lamp]) l.layers.enable(1);
  // Shaders differ between canvas and render target; compile the kind the composer draws with
  const compile = (object, into) => {
    renderer.setRenderTarget(tiny);
    const done = renderer.compileAsync(object, camera, into);
    renderer.setRenderTarget(null);
    return done;
  };
  const compileMaterials = (materials) => {
    const s = new THREE.Scene(), plane = new THREE.PlaneGeometry(2, 2);
    for (const m of materials) s.add(new THREE.Mesh(plane, m));
    return compile(s);
  };
  async function upload(o) {
    const parts = [];
    o.group.traverse((x) => { if (x.geometry) parts.push(x); });
    while (parts.length) {
      await nextFrame();
      const some = parts.splice(0, 8), culled = some.map((x) => x.frustumCulled);
      o.holder.visible = true;
      for (const x of some) { x.layers.enable(1); x.frustumCulled = false; }
      renderer.setRenderTarget(tiny); renderer.render(scene, eye); renderer.setRenderTarget(null);
      some.forEach((x, i) => { x.layers.disable(1); x.frustumCulled = culled[i]; });
      o.holder.visible = false;
    }
  }
  /* makers: { name: () => ({ group, update, wait? }) }. progress(0..1) moves the loading screen. */
  async function load(makers, progress = () => {}) {
    const names = Object.keys(makers), total = 2 + names.length * 2;
    let done = 0;
    const tick = () => progress(++done / total);
    [scene.environment] = await Promise.all([
      studio(renderer, compileMaterials),
      compileMaterials([bloom.materialHighPassFilter, ...bloom.separableBlurMaterials, bloom.compositeMaterial, bloom.blendMaterial]),
    ]);
    tick();
    const jobs = [];
    for (const name of names) {
      await nextFrame();
      try {
        const o = makers[name]();
        o.holder = new THREE.Group(); o.holder.visible = false; o.holder.add(o.root || o.group); scene.add(o.holder);
        built[name] = o;
        jobs.push([name, Promise.all([compile(o.holder, scene), o.wait])]);
      } catch (err) { console.warn(`${name} is off:`, err); }
      tick();
    }
    for (const [name, ready] of jobs) {
      try { await ready; await upload(built[name]); built[name].ready = true; } catch (err) { console.warn(`${name} is off:`, err); }
      tick();
    }
    live = true;
    last = performance.now();
    draw(last / 1000, 0.016); composer.render(0.016);
    progress(1);
    kick();
  }

  // Reduced motion: no clock, but the scene still follows the scroll position.
  let last = 0, queued = 0, slow = 0, live = false;
  const loop = (now) => {
    queued = 0;
    const raw = (now - last) / 1000; last = now;
    const dt = Math.min(Math.max(raw, 0), 0.05);   // the first frame can be stamped before `last`
    if (reduced) { for (let i = 0; i < 3; i++) draw(1, 1); composer.render(1); return; }
    if (draw(now / 1000, dt) !== false) composer.render(dt);
    // Weak GPU: drop the resolution before dropping frames
    slow = raw > 0.028 && raw < 0.3 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 45 && level > 0.75) { level -= 0.25; slow = 0; resize(); }
    kick();
  };
  const kick = () => { if (live && !queued && !document.hidden) queued = requestAnimationFrame(loop); };
  document.addEventListener("visibilitychange", kick);
  if (reduced) addEventListener("scroll", kick, { passive: true });
  resize();

  return { renderer, scene, camera, bloom, lamp, size, ctx, built, load, kick };
}
