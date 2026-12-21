// Halcyon One exterior: ear cups, cushions, yokes, sliders and headband, built from
// swept and revolved profiles with smooth normals, plus their physical materials.
//
// Model space: cups sit at (±CUP.x, CUP.y, 0). Each cup group uses the frame the
// internals contract expects: origin = cup centre, +X outward (away from the head).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FINISHES } from '../finishes.js';
import * as TX from './textures.js';

export const CUP = { x: 1.08, y: -0.75 };
const KY = 1.18;   // cup outline: vertical stretch
const SE = 2.35;   // cup outline: superellipse exponent (soft rounded-rect oval)
const TAU = Math.PI * 2;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* =========================================================
   Geometry helpers
   ========================================================= */

// Superellipse unit point [cos-ish, sin-ish] for angle t.
function se(t, n) {
  const c = Math.cos(t), s = Math.sin(t), e = 2 / n;
  return [Math.sign(c) * Math.abs(c) ** e, Math.sign(s) * Math.abs(s) ** e];
}

// Rounds polyline corners. pts = [[a, b, radius?], ...]; quadratic fillets.
function fillet(pts, steps = 6, closed = false) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [a, b, rad = 0] = pts[i];
    if (rad <= 0 || (!closed && (i === 0 || i === n - 1))) { out.push([a, b]); continue; }
    const p = pts[(i - 1 + n) % n], q = pts[(i + 1) % n];
    const d1 = Math.hypot(p[0] - a, p[1] - b), d2 = Math.hypot(q[0] - a, q[1] - b);
    const r1 = Math.min(rad, d1 * 0.5), r2 = Math.min(rad, d2 * 0.5);
    const s0 = [a + ((p[0] - a) / d1) * r1, b + ((p[1] - b) / d1) * r1];
    const s1 = [a + ((q[0] - a) / d2) * r2, b + ((q[1] - b) / d2) * r2];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, u = 1 - t;
      out.push([u * u * s0[0] + 2 * u * t * a + t * t * s1[0], u * u * s0[1] + 2 * u * t * b + t * t * s1[1]]);
    }
  }
  return out;
}

// Splits long segments so displacement and AO have vertices to work with.
function densify(pts, maxLen, closed = false) {
  const out = [];
  const n = pts.length;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / maxLen));
    for (let j = 0; j < k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

// Averages normals of vertices that share a position along a seam.
function weld(geo, groups) {
  const nrm = geo.attributes.normal;
  const v = new THREE.Vector3(), t = new THREE.Vector3();
  for (const ids of groups) {
    v.set(0, 0, 0);
    for (const i of ids) v.add(t.fromBufferAttribute(nrm, i));
    if (v.lengthSq() < 1e-12) continue;
    v.normalize();
    for (const i of ids) nrm.setXYZ(i, v.x, v.y, v.z);
  }
}

function gridGeometry(pos, uv, rows, cols, closedRows) {
  const idx = [];
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) {
    const a = i * cols + j, b = (i + 1) * cols + j, c = a + 1, d = b + 1;
    idx.push(a, b, c, c, b, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const seams = [];
  for (let i = 0; i < rows; i++) seams.push([i * cols, i * cols + cols - 1]);
  if (closedRows) for (let j = 0; j < cols; j++) seams.push([j, (rows - 1) * cols + j]);
  weld(geo, seams);
  return geo;
}

// Revolves a profile [[r, x], ...] about the cup axis (local X) on a superellipse
// outline. Faces point outward when the outer surface is walked with x increasing.
// disp(theta, v) pushes the surface along the profile normal (wrinkles, seams).
function revolve(profile, { seg = 128, n = SE, ky = KY, closed = false, disp = null } = {}) {
  const P = profile.length;
  const rows = closed ? P + 1 : P;
  const lens = [0];
  for (let i = 1; i < rows; i++) {
    const a = profile[(i - 1) % P], b = profile[i % P];
    lens.push(lens[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = lens[rows - 1];
  const pn = profile.map((_, i) => {
    const a = profile[closed ? (i - 1 + P) % P : Math.max(0, i - 1)];
    const b = profile[closed ? (i + 1) % P : Math.min(P - 1, i + 1)];
    const tr = b[0] - a[0], tx = b[1] - a[1], l = Math.hypot(tr, tx) || 1;
    return [tx / l, -tr / l];
  });
  const cols = seg + 1;
  const pos = new Float32Array(rows * cols * 3), uv = new Float32Array(rows * cols * 2);
  const outline = [];
  for (let j = 0; j < cols; j++) outline.push(se((j / seg) * TAU, n));
  for (let i = 0; i < rows; i++) {
    const pi = i % P;
    const [r, x] = profile[pi];
    const vp = lens[pi] / total;
    for (let j = 0; j < cols; j++) {
      let rr = r, xx = x;
      if (disp) { const d = disp((j / seg) * TAU, vp, r, x); rr += pn[pi][0] * d; xx += pn[pi][1] * d; }
      const [c, s] = outline[j];
      const k = i * cols + j;
      pos[k * 3] = xx; pos[k * 3 + 1] = rr * s * ky; pos[k * 3 + 2] = rr * c;
      uv[k * 2] = j / seg; uv[k * 2 + 1] = lens[i] / total;
    }
  }
  const geo = gridGeometry(pos, uv, rows, cols, closed);
  // Collapse normals where the profile touches the axis.
  const hub = [];
  for (let i = 0; i < rows; i++) if (profile[i % P][0] < 1e-6) hub.push([...Array(cols).keys()].map((j) => i * cols + j));
  weld(geo, hub);
  geo.userData.v = profile.map((_, i) => lens[i] / total);
  geo.userData.profile = profile;
  return geo;
}

// Copies uv into uv1 and replaces uv with a planar YZ projection (for logos/prints).
function planarUV(geo, R, flipU) {
  geo.setAttribute('uv1', geo.attributes.uv.clone());
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + (flipU ? -1 : 1) * p.getZ(i) / (2 * R), 0.5 + p.getY(i) / (2 * R));
  return geo;
}

// AO strip for a revolve: fn(r, x, index) per profile point, resampled along v.
function aoFor(geo, fn, res = 128) {
  const { v, profile } = geo.userData;
  const vals = profile.map(([r, x], i) => fn(r, x, i));
  const out = [];
  let k = 0;
  for (let s = 0; s < res; s++) {
    const t = s / (res - 1);
    while (k < v.length - 2 && v[k + 1] < t) k++;
    const span = v[k + 1] - v[k] || 1;
    const f = Math.min(1, Math.max(0, (t - v[k]) / span));
    out.push(vals[k] + (vals[Math.min(k + 1, vals.length - 1)] - vals[k]) * f);
  }
  return TX.aoStrip(out);
}

// Sweeps a superellipse section (w along B, h along N = B x T) along a curve lying in
// the plane with normal B. endRound domes both ends over that fraction of the length.
function sweep(curve, { steps = 160, ring = 32, n = 4, w, h, B, endRound = 0 }) {
  const rows = steps + 1, cols = ring + 1;
  const pos = new Float32Array(rows * cols * 3), uv = new Float32Array(rows * cols * 2);
  const P = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3();
  const sec = [];
  for (let j = 0; j < cols; j++) sec.push(se((j / ring) * TAU, n));
  const scaleAt = (t) => {
    if (!endRound) return 1;
    const e = Math.min(t, 1 - t) / endRound;
    return e >= 1 ? 1 : Math.sqrt(Math.max(0, 1 - (1 - e) ** 2));
  };
  for (let i = 0; i < rows; i++) {
    const t = i / steps;
    curve.getPointAt(t, P);
    curve.getTangentAt(t, T);
    N.crossVectors(B, T).normalize();
    const k = scaleAt(t), hw = (w(t) / 2) * k, hh = (h(t) / 2) * k;
    for (let j = 0; j < cols; j++) {
      const [c, s] = sec[j];
      const q = i * cols + j;
      pos[q * 3] = P.x + N.x * hh * s + B.x * hw * c;
      pos[q * 3 + 1] = P.y + N.y * hh * s + B.y * hw * c;
      pos[q * 3 + 2] = P.z + N.z * hh * s + B.z * hw * c;
      uv[q * 2] = t; uv[q * 2 + 1] = j / ring;
    }
  }
  const geo = gridGeometry(pos, uv, rows, cols, false);
  if (endRound) weld(geo, [0, steps].map((i) => [...Array(cols).keys()].map((j) => i * cols + j)));
  // Surface point at (t, phi) lifted by `off` along the section normal (for stitching).
  geo.userData.at = (t, phi, off, target) => {
    curve.getPointAt(t, P);
    curve.getTangentAt(t, T);
    N.crossVectors(B, T).normalize();
    const [c, s] = se(phi, n);
    const hw = w(t) / 2, hh = h(t) / 2;
    const gz = (Math.sign(c) * Math.abs(c) ** (n - 1)) / hw, gy = (Math.sign(s) * Math.abs(s) ** (n - 1)) / hh;
    const gl = Math.hypot(gz, gy) || 1;
    return target.copy(P)
      .addScaledVector(N, hh * s + (gy / gl) * off)
      .addScaledVector(B, hw * c + (gz / gl) * off);
  };
  return geo;
}

class FnCurve extends THREE.Curve {
  constructor(fn) { super(); this.fn = fn; }
  getPoint(t, target = new THREE.Vector3()) { return this.fn(t, target); }
}

// Elliptical arc in the XY plane (headband) — angle runs a0 -> a1.
class ArcXY extends THREE.Curve {
  constructor(cx, cy, rx, ry, a0, a1) { super(); Object.assign(this, { cx, cy, rx, ry, a0, a1 }); }
  getPoint(t, target = new THREE.Vector3()) {
    const a = this.a0 + (this.a1 - this.a0) * t;
    return target.set(this.cx + this.rx * Math.cos(a), this.cy + this.ry * Math.sin(a), 0);
  }
}

// Superellipse arc in the YZ plane (yoke fork), following the cup outline.
class ArcYZ extends THREE.Curve {
  constructor(rz, ry, a0, a1, n) { super(); Object.assign(this, { rz, ry, a0, a1, n }); }
  getPoint(t, target = new THREE.Vector3()) {
    const [c, s] = se(this.a0 + (this.a1 - this.a0) * t, this.n);
    return target.set(0, this.ry * s, this.rz * c);
  }
}

// Orients an object on a surface: local +Z = normal, local +X = tangent.
function placeOn(obj, p, normal, tangent) {
  const z = normal.clone().normalize();
  const x = tangent.clone().addScaledVector(z, -tangent.dot(z)).normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  obj.position.copy(p);
  obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  return obj;
}

const pill = (radius, length, depth, segs = 20) => {
  const g = new THREE.CapsuleGeometry(radius, length, 6, segs);
  g.rotateZ(Math.PI / 2);
  g.scale(1, 1, depth / (radius * 2));
  return g;
};

// Small revolved part around local Z (hubs, barrels, screws): profile [[r, z, fillet]].
function turned(pts, seg = 48) {
  const geo = revolve(densify(fillet(pts, 4), 0.01), { seg, n: 2, ky: 1 });
  geo.rotateY(-Math.PI / 2); // revolve axis X -> Z
  return geo;
}

/* =========================================================
   Materials
   ========================================================= */

export function createExteriorMaterials(finish) {
  const f = FINISHES[finish];
  const P = (o) => new THREE.MeshPhysicalMaterial(o);
  const leather = TX.leather([18, 5]);
  const bandSkin = TX.bandSkin();
  const capSkin = TX.capSkin();
  const brushed = TX.brushed([3, 10]);
  const bead = TX.bead([18, 6]);
  const knit = TX.knit([70, 14]);
  const scrim = { L: TX.scrimSkin('L'), R: TX.scrimSkin('R') };

  const shellOpts = {
    color: f.shell, metalness: f.metalness, roughness: f.rough,
    normalMap: bead.normal, normalScale: new THREE.Vector2(0.05, 0.05),
    clearcoat: 0.55, clearcoatRoughness: 0.22, envMapIntensity: 0.8,
  };
  const leatherOpts = (color) => ({
    color, roughness: 1, roughnessMap: leather.rough, normalMap: leather.normal, normalScale: new THREE.Vector2(0.4, 0.4),
    sheen: 0.35, sheenRoughness: 0.55, sheenColor: new THREE.Color(f.sheen),
    clearcoat: 0.12, clearcoatRoughness: 0.45, envMapIntensity: 0.55,
  });
  const scrimMat = (s) => P({
    color: '#ffffff', map: s.map, normalMap: s.normal, normalScale: new THREE.Vector2(0.3, 0.3),
    roughness: 0.92, sheen: 0.8, sheenRoughness: 0.4, sheenColor: new THREE.Color('#9a9aa0'), envMapIntensity: 0.5,
  });

  const m = {
    shell: P({ ...shellOpts }),
    housing: P({ ...shellOpts }),
    button: P({ ...shellOpts, normalMap: null, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
    cap: P({
      color: f.cap, metalness: 0.1, roughness: 1, roughnessMap: capSkin.rough, normalMap: capSkin.normal,
      normalScale: new THREE.Vector2(0.9, 0.9), clearcoat: 0.25, clearcoatRoughness: 0.5, envMapIntensity: 0.7,
    }),
    metal: P({
      color: f.metal, metalness: 1, roughness: 1, roughnessMap: brushed.rough,
      anisotropy: 0.75, envMapIntensity: 1.15,
    }),
    steel: P({ color: '#cfd0d3', metalness: 1, roughness: 0.2, envMapIntensity: 1.1 }),
    cushion: P(leatherOpts(f.soft)),
    band: P({
      ...leatherOpts(f.band), map: bandSkin.map, roughnessMap: bandSkin.rough, normalMap: bandSkin.normal,
      normalScale: new THREE.Vector2(0.5, 0.5),
    }),
    knit: P({
      color: f.band, roughness: 0.95, normalMap: knit.normal, normalScale: new THREE.Vector2(0.9, 0.9),
      sheen: 0.7, sheenRoughness: 0.42, sheenColor: new THREE.Color(f.sheen), envMapIntensity: 0.45,
    }),
    thread: P({ color: f.band, roughness: 0.7, sheen: 1, sheenColor: new THREE.Color(f.sheen), alphaMap: TX.stitchAlpha(420), alphaTest: 0.5 }),
    cushionThread: P({ color: f.soft, roughness: 0.7, sheen: 1, sheenColor: new THREE.Color(f.sheen), alphaMap: TX.stitchAlpha(260), alphaTest: 0.5 }),
    scrimL: scrimMat(scrim.L),
    scrimR: scrimMat(scrim.R),
    hole: P({ color: '#050506', roughness: 0.9, metalness: 0, envMapIntensity: 0.2 }),
    rubber: P({ color: '#0d0d0f', roughness: 0.55, metalness: 0.1, clearcoat: 0.3, envMapIntensity: 0.6 }),
    port: P({ color: '#2a2b2e', roughness: 0.4, metalness: 0.6 }),
    led: P({ color: '#0b0b0b', emissive: '#7fe7ff', emissiveIntensity: 2.4, roughness: 0.2 }),
  };
  applyFinish(m, finish);
  return m;
}

// Target colours/scalars for a finish: [[THREE.Color, THREE.Color]] and [[material, props]].
export function finishTargets(m, name) {
  const f = FINISHES[name];
  const C = (h) => new THREE.Color(h);
  const scrim = C(f.soft).lerp(C('#000000'), 0.15).lerp(C(f.sheen), 0.08);
  return {
    colors: [
      [m.shell.color, C(f.shell)], [m.housing.color, C(f.shell)], [m.button.color, C(f.shell)],
      [m.cap.color, C(f.cap)], [m.metal.color, C(f.metal)],
      [m.cushion.color, C(f.soft)], [m.cushion.sheenColor, C(f.sheen)],
      [m.band.color, C(f.band)], [m.band.sheenColor, C(f.sheen)],
      [m.knit.color, C(f.band).lerp(C(f.sheen), 0.1)], [m.knit.sheenColor, C(f.sheen)],
      [m.thread.color, C(f.band).lerp(C(f.sheen), 0.35)], [m.thread.sheenColor, C(f.sheen)],
      [m.cushionThread.color, C(f.soft).lerp(C(f.sheen), 0.3)], [m.cushionThread.sheenColor, C(f.sheen)],
      [m.scrimL.color, scrim], [m.scrimR.color, scrim],
    ],
    scalars: [m.shell, m.housing, m.button].map((mat) => [mat, { roughness: f.rough, metalness: f.metalness }]),
  };
}

function applyFinish(m, name) {
  const { colors, scalars } = finishTargets(m, name);
  for (const [col, c] of colors) col.copy(c);
  for (const [mat, p] of scalars) Object.assign(mat, p);
}

/* =========================================================
   Shared geometry (built once, used by both sides)
   ========================================================= */

const SHELL_RAW = [
  [0.425, -0.118, 0],
  [0.462, -0.118, 0.01],
  [0.477, -0.055, 0.05],
  [0.473, 0.05, 0.09],
  [0.428, 0.15, 0.05],
  [0.384, 0.172, 0.008],
  [0.373, 0.172, 0],
  [0.373, 0.158, 0.004],
  [0.415, 0.142, 0.03],
  [0.452, 0.05, 0.06],
  [0.455, -0.06, 0.03],
  [0.44, -0.112, 0.008],
];
const SHELL_PROFILE = fillet(SHELL_RAW, 7, true);
const SHELL_OUTER = fillet(SHELL_RAW.slice(1, 6), 7); // x increases monotonically

function cupGeometry(detail) {
  const seg = Math.round(160 * detail);
  const G = {};

  // Housing shell (hollow, open toward the cushion).
  const shellPts = densify(SHELL_PROFILE, 0.012, true);
  G.shell = revolve(shellPts, { seg, closed: true });
  const seat = shellPts.findIndex((p) => Math.hypot(p[0] - 0.373, p[1] - 0.172) < 1e-4);
  G.shellAO = aoFor(G.shell, (r, x, i) => {
    if (i >= seat) return 0.35; // cavity wall
    return 1 - 0.55 * smooth(-0.07, -0.118, x) - 0.3 * smooth(0.15, 0.172, x) * smooth(0.4, 0.375, r);
  });
  // Outer-surface lookup r(x) for placing buttons, ports and mic holes.
  G.shellR = (x) => {
    const o = SHELL_OUTER;
    for (let i = 0; i < o.length - 1; i++) {
      const a = o[i], b = o[i + 1];
      if (x >= a[1] && x <= b[1]) return a[0] + ((b[0] - a[0]) * (x - a[1])) / (b[1] - a[1] || 1);
    }
    return o[o.length - 1][0];
  };

  // Chamfered, spun-metal trim ring.
  G.ring = revolve(densify(fillet([
    [0.379, 0.166, 0.002], [0.379, 0.186, 0.004], [0.368, 0.199, 0.003], [0.337, 0.199, 0.002],
    [0.333, 0.192, 0.002], [0.333, 0.17, 0.002],
  ], 4, true), 0.01, true), { seg: seg * 2, closed: true });

  // Recessed, gently domed outer cap.
  const dome = [];
  for (let k = 0; k <= 12; k++) { const r = 0.318 * (1 - k / 12); dome.push([r, 0.1915 + 0.0065 * (1 - (r / 0.318) ** 2)]); }
  const capPts = densify([...fillet([[0, 0.176], [0.334, 0.176, 0.003], [0.334, 0.189, 0.006], [0.318, 0.1915]], 4), ...dome.slice(1)], 0.02);
  G.cap = planarUV(revolve(capPts, { seg }), 0.334 * KY, true);
  G.capAO = aoFor(G.cap, (r, x) => (x < 0.18 ? 0.5 : 1 - 0.55 * smooth(0.29, 0.334, r)));

  // Memory-foam cushion: pillowy closed loop, piped seam on the outer edge and
  // gathered leather wrinkles toward the opening.
  const loop = new THREE.CatmullRomCurve3([
    [0.448, -0.305], [0.462, -0.23], [0.46, -0.16], [0.452, -0.132], [0.432, -0.121], [0.33, -0.12],
    [0.272, -0.122], [0.252, -0.142], [0.247, -0.2], [0.256, -0.284], [0.288, -0.337], [0.345, -0.357],
    [0.405, -0.349], [0.437, -0.331],
  ].map(([r, x]) => new THREE.Vector3(r, x, 0)), true, 'centripetal');
  const cush = loop.getSpacedPoints(150).slice(0, -1).map((p) => [p.x, p.y]);
  const seamIdx = cush.reduce((best, p, i) => {
    const d = Math.hypot(p[0] - 0.447, p[1] + 0.322);
    return d < best.d ? { i, d } : best;
  }, { i: 0, d: 9 }).i;
  const vOf = (i) => i / cush.length;
  const vSeam = vOf(seamIdx), vOpen = vOf(cush.findIndex((p) => p[1] < -0.3 && p[0] < 0.3));
  const wrinkle = (t) => {
    const a = Math.abs(Math.sin(t * 23 + 1.7 * Math.sin(t * 5)));
    const b = Math.abs(Math.sin(t * 41 + 0.9 + 2.3 * Math.sin(t * 3)));
    return Math.pow(a, 0.35) * 0.65 + Math.pow(b, 0.5) * 0.35 - 0.78;
  };
  const vd = (v, c) => Math.min(Math.abs(v - c), 1 - Math.abs(v - c));
  G.cushion = revolve(cush, {
    seg: Math.round(220 * detail),
    closed: true,
    disp: (t, v) => {
      const seam = -0.0045 * Math.exp(-((vd(v, vSeam) / 0.0065) ** 2));
      const gather = Math.exp(-((vd(v, vOpen) / 0.11) ** 2));
      return seam + wrinkle(t) * (0.0045 * gather + 0.0006);
    },
  });
  G.cushionAO = aoFor(G.cushion, (r, x) => {
    let ao = 1 - 0.6 * smooth(-0.15, -0.12, x);
    if (r < 0.27) ao *= 0.78 + 0.22 * smooth(-0.2, -0.3, x);
    return ao;
  });
  // Stitch line just beside the seam, on the outer side wall.
  const sa = cush[(seamIdx + 3) % cush.length], sb = cush[(seamIdx + 5) % cush.length];
  const sl = Math.hypot(sb[0] - sa[0], sb[1] - sa[1]);
  const sp = cush[(seamIdx + 4) % cush.length];
  const sr = sp[0] + ((sb[1] - sa[1]) / sl) * 0.0013, sx = sp[1] - ((sb[0] - sa[0]) / sl) * 0.0013;
  G.cushionSeam = new FnCurve((t, target) => {
    const [c, s] = se(t * TAU, SE);
    return target.set(sx, sr * s * KY, sr * c);
  });

  // Acoustic scrim stretched across the baffle (seen from the head side).
  const scrimPts = densify([[0, -0.124], [0.2, -0.1225], [0.41, -0.1195]], 0.02);
  G.scrim = planarUV(revolve(scrimPts, { seg }), 0.27 * KY, false);
  G.scrimAO = aoFor(G.scrim, (r) => 1 - 0.65 * smooth(0.16, 0.26, r));
  return G;
}

/* =========================================================
   Assemblies
   ========================================================= */

function surfaceFrame(G, theta, x) {
  const at = (t, xx) => {
    const r = G.shellR(xx);
    const [c, s] = se(t, SE);
    return new THREE.Vector3(xx, r * s * KY, r * c);
  };
  const p = at(theta, x);
  const dx = at(theta, x + 0.002).sub(p);
  const dt = at(theta + 0.002, x).sub(p);
  return { p, n: new THREE.Vector3().crossVectors(dx, dt).normalize(), t: dt.normalize() };
}

function cupDetails(m, G, side, shell) {
  const put = (geo, mat, theta, x, lift = 0, spin = 0) => {
    const { p, n, t } = surfaceFrame(G, theta, x);
    const mesh = new THREE.Mesh(geo, mat);
    placeOn(mesh, p.addScaledVector(n, lift), n, t);
    if (spin) mesh.rotateZ(spin);
    shell.add(mesh);
    return mesh;
  };
  // Angles are authored for the right cup (front = local +Z); the left cup is rotated
  // half a turn, so its front is local -Z: mirror the angle there.
  const th = (a) => (side > 0 ? a : Math.PI - a);
  const rear = Math.PI;

  // Mic pinholes: feed-forward pairs front and rear, near the trim ring.
  const holeGeo = new THREE.CircleGeometry(0.0042, 14);
  for (const a of [Math.PI / 2 - 0.62, rear + 0.75, -Math.PI / 2 + 0.5]) {
    for (const dx of [-0.011, 0.011]) put(holeGeo, m.hole, th(a), 0.12 + dx, 0.0004);
  }

  if (side < 0) {
    // Power and ANC buttons on the rear edge, with a status LED.
    const groove = pill(0.0145, 0.05, 0.01), cap = pill(0.0115, 0.046, 0.014);
    [rear + 0.42, rear + 0.72].forEach((a, i) => {
      put(groove, m.rubber, th(a), -0.02, -0.003);
      const b = put(cap, m.button, th(a), -0.02, 0.0025);
      const nub = new THREE.Mesh(i ? pill(0.0016, 0.012, 0.0024, 8) : new THREE.SphereGeometry(0.0028, 12, 8), m.button);
      nub.position.z = 0.0072;
      b.add(nub);
    });
    put(new THREE.CircleGeometry(0.0036, 16), m.led, th(rear + 0.24), -0.02, 0.0006);
  } else {
    // USB-C on the underside with a metal rim, plus the voice mic.
    const down = -Math.PI / 2;
    put(pill(0.0145, 0.056, 0.012), m.metal, down, -0.03, -0.003);
    put(pill(0.0108, 0.05, 0.006), m.hole, down, -0.03, 0.0012);
    put(new RoundedBoxGeometry(0.044, 0.0048, 0.002, 1, 0.0008), m.port, down, -0.03, 0.0008);
    put(holeGeo, m.hole, down + 0.36, -0.03, 0.0004);
  }
}

function buildCup(m, G, side, anchors, buildInternals) {
  const group = new THREE.Group();
  group.position.set(side * CUP.x, CUP.y, 0);
  if (side < 0) group.rotation.y = Math.PI; // same local frame both sides: +X outward
  const prefix = side > 0 ? 'R' : 'L';
  const parts = [];
  const add = (obj, offX) => {
    group.add(obj);
    parts.push({ obj, base: obj.position.clone(), off: new THREE.Vector3(offX, 0, 0), delay: 0 });
    return obj;
  };

  const shell = add(new THREE.Mesh(G.shell, m.shell), 0.66);
  cupDetails(m, G, side, shell);
  add(new THREE.Mesh(G.ring, m.metal), 0.88);
  add(new THREE.Mesh(G.cap, m.cap), 1.0);

  const cushion = add(new THREE.Mesh(G.cushion, m.cushion), -0.8);
  cushion.add(new THREE.Mesh(new THREE.TubeGeometry(G.cushionSeam, 600, 0.0016, 5, true), m.cushionThread));
  anchors[`${prefix}cushion`] = new THREE.Object3D();
  anchors[`${prefix}cushion`].position.set(-0.26, -0.5, 0);
  cushion.add(anchors[`${prefix}cushion`]);

  add(new THREE.Mesh(G.scrim, side > 0 ? m.scrimR : m.scrimL), -0.58);

  if (buildInternals) {
    const inner = buildInternals(side);
    group.add(inner.group);
    for (const p of inner.parts) parts.push({ obj: p.obj, base: p.obj.position.clone(), off: p.off.clone(), delay: 0 });
    for (const [k, obj] of Object.entries(inner.anchors || {})) anchors[`${prefix}${k}`] = obj;
  }
  // Fallback anchors so callouts always have somewhere to point.
  const fallback = { driver: [-0.05, -0.3, 0], pcb: [0.08, 0.3, 0], battery: [0.12, 0, 0.2], mics: [0.12, 0.42, 0] };
  for (const [k, xyz] of Object.entries(fallback)) {
    if (anchors[`${prefix}${k}`]) continue;
    const o = new THREE.Object3D();
    o.position.set(...xyz);
    group.add(o);
    anchors[`${prefix}${k}`] = o;
  }
  return { group, parts };
}

function buildArm(m, side, detail) {
  const arm = new THREE.Group();
  arm.position.set(side * CUP.x, CUP.y, 0);
  if (side < 0) arm.rotation.y = Math.PI;

  // Yoke fork hugging the cup outline, brushed along its length.
  const RZ = 0.512, RY = 0.6;
  const fork = sweep(new ArcYZ(RZ, RY, 0, Math.PI, 2.3), {
    steps: Math.round(140 * detail), ring: 28, n: 4, B: new THREE.Vector3(1, 0, 0),
    w: (t) => 0.058 + 0.016 * Math.sin(Math.PI * t), h: (t) => 0.024 + 0.006 * Math.sin(Math.PI * t),
  });
  arm.add(new THREE.Mesh(fork, m.metal));

  // Pivot hubs with pan-head Torx screws, and the pins into the shell.
  const hub = turned([[0, -0.018], [0.038, -0.018, 0.006], [0.038, 0.018, 0.008], [0, 0.018]]);
  const screw = turned([[0, 0], [0.0105, 0, 0], [0.0105, 0.0022, 0.0016], [0, 0.0042]], 24);
  const torx = new THREE.CylinderGeometry(0.0042, 0.0042, 0.002, 6).rotateX(Math.PI / 2);
  const pin = new THREE.CylinderGeometry(0.013, 0.013, 0.07, 24).rotateX(Math.PI / 2);
  for (const zs of [1, -1]) {
    const g = new THREE.Group();
    g.position.z = zs * RZ;
    if (zs < 0) g.rotation.y = Math.PI;
    g.add(new THREE.Mesh(hub, m.metal));
    const s = new THREE.Mesh(screw, m.steel);
    s.position.z = 0.018;
    g.add(s);
    const tx = new THREE.Mesh(torx, m.hole);
    tx.position.z = 0.0216;
    g.add(tx);
    const p = new THREE.Mesh(pin, m.steel);
    p.position.z = -0.035;
    g.add(p);
    arm.add(g);
  }

  // Fold hinge: block, barrel and side screws.
  const top = RY + 0.014;
  const block = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.05, 0.1, 3, 0.016), m.metal);
  block.position.y = top + 0.012;
  arm.add(block);
  const barrel = new THREE.Mesh(turned([[0, -0.056], [0.02, -0.056, 0.005], [0.02, 0.056, 0.005], [0, 0.056]], 32), m.metal);
  barrel.position.y = top + 0.045;
  arm.add(barrel);
  for (const zs of [1, -1]) {
    const s = new THREE.Mesh(screw, m.steel);
    s.position.set(0, top + 0.045, zs * 0.056);
    if (zs < 0) s.rotation.y = Math.PI;
    arm.add(s);
    const tx = new THREE.Mesh(torx, m.hole);
    tx.position.set(0, top + 0.045, zs * 0.0598);
    arm.add(tx);
  }

  // Telescoping slider with nine engraved position notches.
  const y0 = top + 0.05, y1 = 1.04;
  const slider = sweep(new THREE.LineCurve3(new THREE.Vector3(0, y0, 0), new THREE.Vector3(0, y1, 0)), {
    steps: 8, ring: 24, n: 6, B: new THREE.Vector3(0, 0, 1), w: () => 0.05, h: () => 0.02,
  });
  arm.add(new THREE.Mesh(slider, m.metal));
  const notch = new THREE.BoxGeometry(0.0012, 0.0018, 0.03);
  for (let i = 0; i < 9; i++) {
    const nm = new THREE.Mesh(notch, m.hole);
    nm.position.set(0.01, y0 + 0.03 + i * 0.0125, i % 4 === 0 ? 0 : 0.005);
    if (i % 4 === 0) nm.scale.z = 1.25;
    arm.add(nm);
  }
  return arm;
}

function buildBand(m, detail, anchors) {
  const band = new THREE.Group();
  const B = new THREE.Vector3(0, 0, 1);
  const cy = 0.2, rx = CUP.x, ry = 1.12;

  // Leather-wrapped outer band; debossed wordmark sits at the top centre (u = 0.5).
  const outerCurve = new ArcXY(0, cy, rx, ry, Math.PI - 0.12, 0.12);
  const bw = (t) => 0.19 + 0.1 * Math.sin(Math.PI * t) ** 0.8;
  const bh = (t) => 0.048 + 0.012 * Math.sin(Math.PI * t);
  const outer = sweep(outerCurve, { steps: Math.round(220 * detail), ring: 40, n: 3, B, w: bw, h: bh, endRound: 0.02 });
  band.add(new THREE.Mesh(outer, m.band));

  // Edge stitching on the top face.
  for (const phi of [0.62, Math.PI - 0.62]) {
    const curve = new FnCurve((t, target) => outer.userData.at(0.035 + t * 0.93, phi, 0.0012, target));
    band.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 900, 0.0017, 5, false), m.thread));
  }

  // Knit canopy pad underneath.
  const canopy = sweep(new ArcXY(0, cy, rx - 0.05, ry - 0.05, Math.PI - 0.4, 0.4), {
    steps: Math.round(180 * detail), ring: 32, n: 2.6, B,
    w: (t) => 0.15 + 0.06 * Math.sin(Math.PI * t), h: () => 0.05, endRound: 0.07,
  });
  band.add(new THREE.Mesh(canopy, m.knit));

  // End housings the sliders telescope out of.
  for (const side of [-1, 1]) {
    const x = side * rx;
    const housing = sweep(new THREE.LineCurve3(new THREE.Vector3(x, 0.03, 0), new THREE.Vector3(x, 0.38, 0)), {
      steps: 48, ring: 40, n: 4, B,
      w: (t) => 0.13 + 0.06 * smooth(0.3, 1, t), h: (t) => 0.05 + 0.01 * t, endRound: 0.06,
    });
    band.add(new THREE.Mesh(housing, m.housing));
    const mouth = new THREE.Mesh(pill(0.0105, 0.044, 0.002, 12).rotateX(Math.PI / 2).rotateY(Math.PI / 2), m.hole);
    mouth.position.set(x, 0.0302, 0);
    band.add(mouth);
  }

  anchors.headband = new THREE.Object3D();
  anchors.headband.position.set(0, cy + ry + 0.03, 0);
  band.add(anchors.headband);
  return band;
}

/* =========================================================
   Public: full model
   ========================================================= */

export function buildHeadphoneModel(m, { buildInternals = null, mobile = false } = {}) {
  const detail = mobile ? 0.65 : 1;
  const G = cupGeometry(detail);
  m.shell.aoMap = G.shellAO;
  m.cushion.aoMap = G.cushionAO;
  m.cap.aoMap = G.capAO; m.cap.aoMap.channel = 1;
  for (const s of [m.scrimL, m.scrimR]) { s.aoMap = G.scrimAO; }
  G.scrimAO.channel = 1;

  const model = new THREE.Group();
  const parts = [];
  const anchors = {};
  const addPart = (obj, off) => parts.push({ obj, base: obj.position.clone(), off, delay: 0 });

  const band = buildBand(m, detail, anchors);
  model.add(band);
  addPart(band, new THREE.Vector3(0, 0.6, 0));

  for (const side of [-1, 1]) {
    const arm = buildArm(m, side, detail);
    model.add(arm);
    addPart(arm, new THREE.Vector3(side * 0.42, 0.12, 0));
    const cup = buildCup(m, G, side, anchors, buildInternals);
    model.add(cup.group);
    addPart(cup.group, new THREE.Vector3(side * 0.42, 0, 0));
    parts.push(...cup.parts);
  }

  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  // Outermost parts start moving first, giving the unfold a mechanical cadence.
  const maxOff = Math.max(...parts.map((p) => p.off.length()));
  for (const p of parts) p.delay = 0.28 * (1 - p.off.length() / maxOff);
  return { model, parts, anchors };
}
