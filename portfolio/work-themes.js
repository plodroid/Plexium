/* Selected work: per-project theme + 3D emblem behind the active card.
   Classic script, three.js r128 global. The wheel in index.html calls
   WorkThemes.init(...) once, WorkThemes.set(id) on every project change and
   WorkThemes.tick(t) on every visible frame. */
(function () {
  const THEMES = {
    // Plex Browser: the original wheel look. css:null means "no inline vars", so the
    // stylesheet fallbacks (global --blue/--on) apply exactly as before.
    browser: { bg: "#0d0c0b", dim: "#0d0b0a", rim: "#ff6913", emis: "#8a2c04", halo: 1, css: null },
    halcyon: { bg: "#0b0b0c", dim: "#0b0b0c", rim: "#2f8fd0", emis: "#0b2f48", halo: 0.8,
      css: { bg: "#0b0b0c", ink: "#edece7", muted: "#86857f", kind: "#ff5b2e", accent: "#ff5b2e", hover: "#ff7a54", on: "#0b0b0c", line: "#edece7" } },
    ferment: { bg: "#1d140e", dim: "#1d140e", rim: "#a8452a", emis: "#3d160a", halo: 0.7,
      css: { bg: "#1d140e", ink: "#f3ede4", muted: "#b5a695", kind: "#d98b66", accent: "#b5532f", hover: "#c4643f", on: "#f3ede4", line: "#f3ede4" } },
    // forma's own dark palette (light would wash out the global glass nav over the section)
    forma: { bg: "#121211", dim: "#121211", rim: "#e9e8e4", emis: "#2e2d2b", halo: 0.4,
      css: { bg: "#121211", ink: "#e9e8e4", muted: "#8b8984", kind: "#ff4f00", accent: "#ff4f00", hover: "#ff6a26", on: "#0f0f0e", line: "#e9e8e4" } }
  };
  const KEYS = ["bg", "ink", "muted", "kind", "accent", "hover", "on", "line"];
  const DUR = 600;
  const rm = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  // any CSS colour -> [r,g,b]
  const cx = document.createElement("canvas").getContext("2d");
  const rgb = (s) => {
    cx.fillStyle = "#000";
    cx.fillStyle = String(s).trim();
    const h = cx.fillStyle;
    if (h[0] === "#") return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    return h.match(/[\d.]+/g).slice(0, 3).map(Number);
  };
  const hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

  let S = null; // scene refs
  let cur = null, from = null, to = null, t0 = 0, tweening = false, target = "browser";
  const emblems = {};

  // numeric snapshot of a theme (css:null resolves to the live stylesheet defaults)
  function resolve(id) {
    const th = THEMES[id] || THEMES.browser, cs = getComputedStyle(document.documentElement);
    const css = th.css || { bg: "#0d0c0b", ink: "#f5f1ea", muted: "#a8a095", kind: cs.getPropertyValue("--blue2"), accent: cs.getPropertyValue("--blue"), hover: cs.getPropertyValue("--blue2"), on: cs.getPropertyValue("--on"), line: "#ffebdc" };
    const o = { bg: rgb(th.bg), dim: rgb(th.dim), rim: rgb(th.rim), emis: rgb(th.emis), halo: th.halo };
    KEYS.forEach((k) => (o["c_" + k] = rgb(css[k])));
    return o;
  }
  function lerpTheme(a, b, k) {
    const o = {};
    for (const key in a) o[key] = typeof a[key] === "number" ? a[key] + (b[key] - a[key]) * k : mix(a[key], b[key], k);
    return o;
  }
  const col = (c) => new THREE.Color(c[0] / 255, c[1] / 255, c[2] / 255);

  function apply(th, plain) {
    const { R, scene, rim, halos, floor, meshes, sec } = S;
    R.setClearColor(col(th.bg), 1);
    scene.fog.color.copy(col(th.bg));
    rim.material.color.copy(col(th.rim));
    rim.material.emissive.copy(col(th.emis));
    halos.forEach((h) => {
      h.material.color.copy(col(th.rim));
      h.material.opacity = h.userData.base * th.halo;
    });
    floor.material.color.copy(col(th.rim));
    const d = th.dim;
    meshes.forEach((m) => m.material.uniforms.uBg && m.material.uniforms.uBg.value.set(d[0] / 255, d[1] / 255, d[2] / 255));
    if (plain) {
      KEYS.forEach((k) => sec.style.removeProperty("--wk-" + k));
      return;
    }
    KEYS.forEach((k) => {
      const c = th["c_" + k];
      sec.style.setProperty("--wk-" + k, k === "line" ? c.map(Math.round).join(",") : hex(c));
    });
  }

  /* ---------- emblems ---------- */
  function mat(o) {
    return new THREE.MeshStandardMaterial(Object.assign({ transparent: true, opacity: 0, roughness: 0.6, metalness: 0.1 }, o));
  }
  function headset() {
    const g = new THREE.Group();
    const shell = mat({ color: 0x2a2a2f, roughness: 0.55, metalness: 0.3, emissive: 0xff5b2e, emissiveIntensity: 0.05 });
    const pad = mat({ color: 0x161618, roughness: 0.85 });
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const a = -Math.PI / 2 + (i / 24) * Math.PI;
      pts.push(new THREE.Vector3(Math.sin(a) * 1.45, Math.cos(a) * 1.22, 0));
    }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.075, 10, false), shell));
    [-1, 1].forEach((s) => {
      const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), shell);
      yoke.position.set(s * 1.45, -0.2, 0);
      g.add(yoke);
      const cup = new THREE.Group();
      cup.position.set(s * 1.5, -0.78, 0);
      cup.rotation.z = Math.PI / 2;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.52, 0.3, 40), shell);
      body.scale.set(1, 1, 1.22);
      const cushion = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.13, 14, 40), pad);
      cushion.rotation.x = Math.PI / 2;
      cushion.scale.set(1, 1.22, 1);
      cushion.position.y = s * 0.17;
      cup.add(body, cushion);
      g.add(cup);
    });
    return { g, mats: [[shell, 0.55], [pad, 0.55]], spin: (t, g2) => { g2.rotation.y = Math.sin(t * 0.00028) * 0.5; g2.rotation.x = 0.08; } };
  }
  function beans(mobile) {
    const g = new THREE.Group();
    const geo = new THREE.SphereGeometry(0.5, 36, 24), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i) * 0.74, y = p.getY(i), z = p.getZ(i) * 0.56;
      if (z > 0) {
        const cx2 = x - 0.05 * Math.sin(y * 5);
        z -= 0.13 * Math.exp(-(cx2 * cx2) / 0.0035) * Math.min(1, z / 0.12);
      }
      p.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    const m = mat({ color: 0x6a3a22, roughness: 0.48, emissive: 0xb5532f, emissiveIntensity: 0.06 });
    const spots = [[-1.95, 1.0, -0.3, 0.5], [2.0, 1.15, 0, 0.58], [1.15, 1.38, -0.7, 0.34], [-1.05, 1.32, -0.6, 0.3], [2.55, 0.15, -0.5, 0.34], [-2.5, 0.05, -0.6, 0.3]];
    const list = (mobile ? spots.slice(0, 4) : spots).map((s, i) => {
      const b = new THREE.Mesh(geo, m);
      b.position.set(s[0], s[1], s[2]);
      b.scale.setScalar(s[3]);
      b.rotation.set(i * 1.3, i * 2.1, i * 0.7);
      b.userData.v = [0.00021 + i * 0.00004, 0.00016 - i * 0.00002, 0.00012];
      g.add(b);
      return b;
    });
    return { g, mats: [[m, 0.78]], spin: (t) => list.forEach((b, i) => {
      const v = b.userData.v;
      b.rotation.set(i * 1.3 + t * v[0], i * 2.1 + t * v[1], i * 0.7 + t * v[2]);
      b.position.y = spots[i][1] + Math.sin(t * 0.0006 + i * 1.7) * 0.06;
    }) };
  }
  function blocks() {
    const g = new THREE.Group();
    const conc = mat({ color: 0x8a8781, roughness: 0.95 });
    const dark = mat({ color: 0x2c2b29, roughness: 0.85 });
    const acc = mat({ color: 0xff4f00, roughness: 0.8, emissive: 0xff4f00, emissiveIntensity: 0.12 });
    // cantilevered stack: w, h, d, x, z, material
    const S2 = [[2.3, 0.52, 1.2, -0.75, 0, conc], [2.1, 0.52, 1.0, 0.85, 0.1, dark], [1.7, 0.52, 1.05, -0.35, -0.05, conc], [1.15, 0.07, 0.8, -0.35, -0.05, acc]];
    let y = 0;
    S2.forEach((b) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b[0], b[1], b[2]), b[5]);
      m.position.set(b[3], y + b[1] / 2, b[4]);
      y += b[1];
      g.add(m);
    });
    g.position.y = -0.8;
    const wrap = new THREE.Group();
    wrap.add(g);
    return { g: wrap, mats: [[conc, 0.45], [dark, 0.6], [acc, 0.7]], spin: (t, g2) => { g2.rotation.y = -0.35 + Math.sin(t * 0.00022) * 0.3; } };
  }

  // where each emblem sits relative to the front card (card centre is at z = RAD)
  const PLACE = {
    halcyon: { d: { p: [0, -0.62, -3.2], s: 1.68 }, m: { p: [0, 0.45, -2.2], s: 1.15 } },
    ferment: { d: { p: [0, 0, -2.0], s: 1 }, m: { p: [0, 0.3, -1.8], s: 0.9 } },
    forma: { d: { p: [0, 0.05, -3.6], s: 1.45 }, m: { p: [0, 0.3, -2.3], s: 0.9 } }
  };
  function placeAll() {
    const mob = S.mobile();
    for (const id in emblems) {
      const e = emblems[id], pl = PLACE[id][mob ? "m" : "d"];
      e.g.position.set(pl.p[0], pl.p[1], S.RAD + pl.p[2]);
      e.g.scale.setScalar(pl.s);
    }
  }

  let last = 0;
  window.WorkThemes = {
    init(refs) {
      S = refs;
      S.halos.forEach((h) => (h.userData.base = h.material.opacity));
      const mob = S.mobile();
      emblems.halcyon = headset();
      emblems.ferment = beans(mob);
      emblems.forma = blocks();
      for (const id in emblems) {
        const e = emblems[id];
        e.op = 0;
        e.g.visible = false;
        e.g.renderOrder = -1;
        S.scene.add(e.g);
        e.spin(0, e.g);
      }
      placeAll();
      addEventListener("resize", placeAll);
      cur = resolve(target);
    },
    set(id) {
      if (!S || id === target) return;
      target = id;
      from = cur;
      to = resolve(id);
      t0 = performance.now();
      tweening = true;
      if (rm) {
        cur = to;
        tweening = false;
        apply(cur, !THEMES[id].css);
      }
    },
    tick(t) {
      if (!S) return;
      const dt = Math.min(50, t - (last || t));
      last = t;
      if (tweening) {
        const k = Math.min(1, (performance.now() - t0) / DUR);
        cur = lerpTheme(from, to, ease(k));
        if (k >= 1) tweening = false;
        apply(cur, !tweening && !THEMES[target].css);
      }
      for (const id in emblems) {
        const e = emblems[id], want = id === target ? 1 : 0;
        e.op += (want - e.op) * Math.min(1, dt / 160);
        if (Math.abs(want - e.op) < 0.002) e.op = want;
        e.g.visible = e.op > 0.002;
        if (!e.g.visible) continue;
        e.mats.forEach(([m, base]) => (m.opacity = base * e.op));
        if (!rm) e.spin(t, e.g);
      }
    }
  };
})();
