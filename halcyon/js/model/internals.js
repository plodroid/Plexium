// Halcyon One: procedural ear-cup internals for the exploded "What's inside" view.
// 40 mm dynamic driver, main logic board, Li-ion pouch cell, MEMS microphones and the
// acoustic stack. Everything is generated at runtime (no external files). Geometry,
// textures and materials are built once and shared by both sides; each call to
// buildInternals() only creates a new object tree.
//
// Cup-local frame: origin = cup centre, +X = outward (away from the head), -X = cushion side.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const INTERNALS_ENVELOPE = { radiusY: 0.405, radiusZ: 0.405, depthMin: -0.105, depthMax: 0.11 };

const TAU = Math.PI * 2;
const DS = THREE.DoubleSide;
const V2 = (x, y) => new THREE.Vector2(x, y);

/* ---------- small helpers ---------- */

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
function xf(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _q.setFromEuler(_e.set(rx, ry, rz));
  return g.applyMatrix4(_m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz)));
}
const box = (dx, dy, dz, x = 0, y = 0, z = 0) => xf(new THREE.BoxGeometry(dx, dy, dz), x, y, z);
const rbox = (dx, dy, dz, r, x = 0, y = 0, z = 0) => xf(new RoundedBoxGeometry(dx, dy, dz, 2, r), x, y, z);
const cylX = (r, len, x = 0, seg = 32, open = false) =>
  xf(new THREE.CylinderGeometry(r, r, len, seg, 1, open).rotateZ(-Math.PI / 2), x);

// Lathe around the X axis; profile points are [radius, x].
function lathe(pts, seg = 96) {
  return new THREE.LatheGeometry(pts.map(([r, h]) => V2(r, h)), seg).rotateZ(-Math.PI / 2);
}
// Same, but every profile segment gets its own normals so machined edges stay crisp.
function latheSharp(pts, seg = 96, closed = true) {
  const list = [];
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) list.push(lathe([pts[i], pts[(i + 1) % pts.length]], seg));
  return merge(list);
}
function merge(list) {
  const g = mergeGeometries(list.map((x) => (x.index ? x.toNonIndexed() : x)));
  for (const x of list) x.dispose();
  return g;
}
// Planar shape (sx, sy) extruded along +X from 0 to depth: shape x -> -z, shape y -> y.
// UVs are re-projected from the YZ position: u = ou - z / 2ru, v = ov + y / 2rv.
function slab(shape, depth, ru, rv = ru, ou = 0.5, ov = 0.5, bevel = 0, curveSegments = 64) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, curveSegments, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2,
  });
  g.rotateY(Math.PI / 2);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, ou - p.getZ(i) / (2 * ru), ov + p.getY(i) / (2 * rv));
  return g;
}
const circleShape = (r) => new THREE.Shape().absarc(0, 0, r, 0, TAU, false);
const tint = (g, hex) => {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};
const curve = (pts) => new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal');

// Flat flex strip that follows a curve lying in an XY plane (width along Z).
function ribbon(path, width, segs = 80, thick = 0.0012) {
  const pos = [];
  const uv = [];
  const idx = [];
  const side = new THREE.Vector3(0, 0, 1);
  const n = new THREE.Vector3();
  for (let s = 0; s < 2; s++) {
    const base = pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const c = path.getPointAt(t);
      n.crossVectors(path.getTangentAt(t), side).normalize().multiplyScalar(s ? -thick / 2 : thick / 2);
      for (let j = 0; j < 2; j++) {
        pos.push(c.x + n.x, c.y + n.y, c.z + (j - 0.5) * width);
        uv.push(j, t);
      }
    }
    for (let i = 0; i < segs; i++) {
      const a = base + i * 2;
      if (s) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      else idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ---------- procedural textures ---------- */

function cnv(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, srgb, rep) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (rep) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep[0], rep[1]);
  }
  return t;
}
// Height (red channel) -> tangent-space normal map.
function normalFrom(c, strength, rep) {
  const w = c.width;
  const h = c.height;
  const src = c.getContext('2d').getImageData(0, 0, w, h).data;
  const [o, g] = cnv(w, h);
  const img = g.createImageData(w, h);
  const d = img.data;
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = -(H(x + 1, y) - H(x - 1, y)) * strength;
      const ny = (H(x, y + 1) - H(x, y - 1)) * strength;
      const l = Math.hypot(nx, ny, 1);
      const i = (y * w + x) * 4;
      d[i] = (nx / l * 0.5 + 0.5) * 255;
      d[i + 1] = (ny / l * 0.5 + 0.5) * 255;
      d[i + 2] = (1 / l * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return tex(o, false, rep);
}
function heightCanvas(w, h, fn) {
  const [c, g] = cnv(w, h);
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = Math.max(0, Math.min(255, fn(x, y) * 255));
      const i = (y * w + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

function weaveTexture() {
  const cell = 16;
  return heightCanvas(128, 128, (x, y) => {
    const over = (Math.floor(x / cell) + Math.floor(y / cell)) % 2;
    const warp = Math.sin(Math.PI * (x % cell) / cell) * (over ? 1 : 0.55);
    const weft = Math.sin(Math.PI * (y % cell) / cell) * (over ? 0.55 : 1);
    return Math.max(warp, weft);
  });
}
function foamTexture() {
  const [c, g] = cnv(256);
  const r = rng(42);
  g.fillStyle = '#d0d0d0';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1500; i++) {
    const x = r() * 256;
    const y = r() * 256;
    const rad = 1.5 + r() * 5;
    for (const [ox, oy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) {
      const grd = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      grd.addColorStop(0, 'rgba(0,0,0,0.85)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
  }
  return c;
}
function coilTexture() {
  // 32 turns of enamelled wire per tile, slightly irregular.
  return heightCanvas(16, 256, (x, y) => Math.pow(Math.abs(Math.sin(Math.PI * y / 8 + 0.15 * Math.sin(x))), 0.45));
}
function brushedTexture() {
  const r = rng(5);
  const rows = Array.from({ length: 256 }, () => 0.75 + r() * 0.25);
  const [c, g] = cnv(16, 256);
  for (let y = 0; y < 256; y++) {
    const v = Math.round(rows[y] * 255);
    g.fillStyle = `rgb(255,${v},255)`;
    g.fillRect(0, y, 16, 1);
  }
  return c;
}

// Baffle perforation: hex holes in the centre, kidney vents on a ring, screw holes.
const BAFFLE_R = 0.405;
const BAFFLE_SCREWS = [0, 1, 2].map((i) => {
  const a = Math.PI / 2 + (i * TAU) / 3;
  return [0.367 * Math.cos(a), 0.367 * Math.sin(a)];
});
function perfTexture() {
  const S = 1024;
  const R = BAFFLE_R;
  const k = S / (2 * R);
  const P = (y, z) => [(0.5 - z / (2 * R)) * S, (0.5 - y / (2 * R)) * S];
  const [c, g] = cnv(S);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, S, S);
  g.fillStyle = '#000';
  const pitch = 0.0165;
  const rowH = pitch * Math.sin(Math.PI / 3);
  for (let row = -16; row <= 16; row++) {
    for (let col = -16; col <= 16; col++) {
      const y = row * rowH;
      const z = col * pitch + (Math.abs(row) % 2 ? pitch / 2 : 0);
      if (Math.hypot(y, z) > 0.235) continue;
      if (Math.abs(y - 0.17) < 0.032 && Math.abs(z) < 0.032) continue; // land for the feedback mic
      const [px, py] = P(y, z);
      g.beginPath();
      g.arc(px, py, 0.0052 * k, 0, TAU);
      g.fill();
    }
  }
  // Mic port right under the feedback mic.
  let [px, py] = P(0.17, 0);
  g.beginPath();
  g.arc(px, py, 0.006 * k, 0, TAU);
  g.fill();
  g.strokeStyle = '#000';
  g.lineCap = 'round';
  g.lineWidth = 0.028 * k;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + Math.PI / 12;
    g.beginPath();
    for (let j = 0; j <= 8; j++) {
      const b = a - 0.15 + (0.3 * j) / 8;
      [px, py] = P(0.305 * Math.cos(b), 0.305 * Math.sin(b));
      if (j) g.lineTo(px, py);
      else g.moveTo(px, py);
    }
    g.stroke();
  }
  for (const [y, z] of BAFFLE_SCREWS) {
    [px, py] = P(y, z);
    g.beginPath();
    g.arc(px, py, 0.0085 * k, 0, TAU);
    g.fill();
  }
  return tex(c, false);
}

// Driver basket vents; lathe UVs: u = around, v = profile point index / (n-1).
const FRAME_PROFILE = [
  [0.303, -0.0615], [0.301, -0.066], [0.277, -0.066], [0.268, -0.06],
  [0.205, -0.04], [0.152, -0.024], [0.14, -0.0205], [0.124, -0.0205],
];
function ventTexture() {
  const W = 1024;
  const H = 256;
  const [c, g] = cnv(W, H);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#000';
  const n = FRAME_PROFILE.length - 1;
  const band = (v0, v1, count, width, phase) => {
    for (let i = 0; i < count; i++) {
      const u = (i + phase) / count;
      const x0 = (u - width / 2) * W;
      const y0 = (1 - v1) * H;
      const rr = Math.min(width * W, (v1 - v0) * H) * 0.35;
      for (const dx of [0, -W, W]) {
        g.beginPath();
        g.roundRect(x0 + dx, y0, width * W, (v1 - v0) * H, rr);
        g.fill();
      }
    }
  };
  band(3 / n + 0.02, 4 / n - 0.015, 6, 0.115, 0.5);
  band(4 / n + 0.015, 5 / n - 0.02, 6, 0.09, 0);
  return tex(c, false);
}

function screwTextures() {
  const S = 128;
  const [c, g] = cnv(S);
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grd.addColorStop(0, '#d8d8d8');
  grd.addColorStop(0.8, '#bdbdbd');
  grd.addColorStop(1, '#8a8a8a');
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);
  const cross = (ctx, col, w, l) => {
    ctx.fillStyle = col;
    ctx.fillRect(S / 2 - w / 2, S / 2 - l / 2, w, l);
    ctx.fillRect(S / 2 - l / 2, S / 2 - w / 2, l, w);
  };
  cross(g, '#2a2a2a', S * 0.15, S * 0.58);
  const [h, hg] = cnv(S);
  hg.fillStyle = '#fff';
  hg.fillRect(0, 0, S, S);
  hg.filter = 'blur(3px)';
  cross(hg, '#000', S * 0.15, S * 0.58);
  hg.filter = 'none';
  return { map: tex(c, true), normal: normalFrom(h, 3) };
}

function socLabel() {
  const S = 256;
  const [c, g] = cnv(S);
  g.fillStyle = '#1b1c1f';
  g.fillRect(0, 0, S, S);
  const r = rng(3);
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = `rgba(255,255,255,${r() * 0.035})`;
    g.fillRect(r() * S, r() * S, 1.5, 1.5);
  }
  g.fillStyle = '#7d8087';
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.font = 'bold 50px Arial, Helvetica, sans-serif';
  g.fillText('HLC-A1', 30, 118);
  g.font = '24px Consolas, "Courier New", monospace';
  g.fillText('HALCYON  BT5.4', 32, 158);
  g.fillText('2547  A3B7K', 32, 190);
  g.fillText('TAIWAN  e1', 32, 222);
  g.fillStyle = '#0d0e10';
  g.beginPath();
  g.arc(36, 40, 11, 0, TAU);
  g.fill();
  g.strokeStyle = '#3a3c41';
  g.lineWidth = 2;
  g.stroke();
  return tex(c, true);
}

function flexTextures() {
  const W = 128;
  const H = 512;
  const [c, g] = cnv(W, H);
  const [o, og] = cnv(W, H);
  g.fillStyle = '#c4801f';
  g.fillRect(0, 0, W, H);
  og.fillStyle = 'rgb(255,85,0)';
  og.fillRect(0, 0, W, H);
  const lanes = [0.2, 0.33, 0.46, 0.59, 0.72, 0.85];
  g.strokeStyle = '#9b5512';
  g.lineWidth = 6;
  for (const u of lanes) {
    g.beginPath();
    g.moveTo(u * W, 0);
    g.lineTo(u * W, H);
    g.stroke();
  }
  for (const u of lanes) {
    g.fillStyle = '#e3bb63';
    g.fillRect(u * W - 6, H * 0.93, 12, H * 0.07);
    og.fillStyle = 'rgb(255,45,255)';
    og.fillRect(u * W - 6, H * 0.93, 12, H * 0.07);
  }
  g.fillStyle = '#e8e4d6';
  g.font = '12px Arial';
  g.save();
  g.translate(W * 0.1, H * 0.5);
  g.rotate(-Math.PI / 2);
  g.fillText('HLC-FPC-03  94V-0', 0, 0);
  g.restore();
  return { map: tex(c, true), orm: tex(o, false) };
}

/* ---------- main board layout + textures ---------- */

const PCB = { R: 0.37, HOLE: 0.115, CUT: -0.31, X: 0.034, T: 0.012 };
const PCB_HOLES = [[0.12, 0.31], [0.12, -0.31], [-0.265, -0.22]];

const PASSIVE_TYPES = [
  { len: 0.0145, wid: 0.0072, h: 0.005, w: 0.7 }, // 0402
  { len: 0.0087, wid: 0.0044, h: 0.0035, w: 0.2 }, // 0201
  { len: 0.023, wid: 0.0116, h: 0.0068, w: 0.1 }, // 0603
];

function pcbLayout() {
  const rand = rng(1050);
  const { R, HOLE, CUT } = PCB;
  const ics = [
    { id: 'U1', y: 0.205, z: 0.0, sy: 0.078, sz: 0.078, h: 0.0095, kind: 'soc' },
    { id: 'U2', y: 0.15, z: -0.175, sy: 0.05, sz: 0.05, h: 0.007, leads: 10 },
    { id: 'U3', y: 0.21, z: 0.17, sy: 0.042, sz: 0.054, h: 0.007, leads: 8 },
    { id: 'U4', y: -0.02, z: 0.255, sy: 0.052, sz: 0.052, h: 0.007, leads: 10 },
    { id: 'U5', y: -0.165, z: 0.205, sy: 0.034, sz: 0.034, h: 0.006, leads: 6 },
    { id: 'U6', y: 0.03, z: -0.275, sy: 0.034, sz: 0.042, h: 0.006, leads: 7 },
    { id: 'U7', y: -0.17, z: -0.2, sy: 0.03, sz: 0.03, h: 0.006, leads: 6 },
  ];
  const fixed = {
    L1: { y: 0.075, z: -0.205, sy: 0.03, sz: 0.03 },
    L2: { y: -0.06, z: -0.235, sy: 0.03, sz: 0.03 },
    Y1: { y: 0.13, z: 0.11, sy: 0.024, sz: 0.032 },
    ANT1: { y: 0.325, z: -0.03, sy: 0.018, sz: 0.064 },
    J1: { y: -0.235, z: -0.11, sy: 0.03, sz: 0.09 },
    J2: { y: -0.255, z: 0.1, sy: 0.022, sz: 0.045 },
  };
  const L = { ics, fixed, passives: [], traces: [], pads: [], vias: [], silk: [], tps: [], fids: [] };
  const occ = [];
  const onBoard = (y, z, m) => {
    const r = Math.hypot(y, z);
    return r < R - m && r > HOLE + m && y > CUT + m;
  };
  const free = (y, z, hy, hz, m = 0.0025) => {
    for (const [cy, cz] of [[y - hy, z - hz], [y + hy, z - hz], [y - hy, z + hz], [y + hy, z + hz]]) {
      if (!onBoard(cy, cz, 0.006)) return false;
    }
    if (y + hy > 0.282 && Math.abs(z) < 0.125) return false; // antenna keep-out
    for (const o of occ) if (Math.abs(y - o.y) < hy + o.hy + m && Math.abs(z - o.z) < hz + o.hz + m) return false;
    return true;
  };
  const take = (y, z, hy, hz) => occ.push({ y, z, hy, hz });
  const route = (a, b) => {
    const dy = b[0] - a[0];
    const dz = b[1] - a[1];
    const ady = Math.abs(dy);
    const adz = Math.abs(dz);
    const m = ady > adz ? [a[0] + Math.sign(dy) * (ady - adz), a[1]] : [a[0], a[1] + Math.sign(dz) * (adz - ady)];
    return [a, m, b];
  };

  for (const ic of ics) take(ic.y, ic.z, ic.sy / 2 + 0.004, ic.sz / 2 + 0.004);
  for (const f of Object.values(fixed)) take(f.y, f.z, f.sy / 2 + 0.004, f.sz / 2 + 0.004);
  for (const [y, z] of PCB_HOLES) take(y, z, 0.018, 0.018);
  take(-0.292, -0.005, 0.012, 0.06); // test pads
  take(-0.185, 0.03, 0.022, 0.085); // board legend
  take(-0.1, 0.15, 0.016, 0.016); // data matrix
  L.fids.push([0.255, -0.105], [-0.205, 0.12], [0.04, 0.33]);
  for (const [y, z] of L.fids) take(y, z, 0.009, 0.009);

  // Bus traces between parts (drawn first, the components cover their ends).
  const c = (id) => {
    const o = ics.find((i) => i.id === id) || fixed[id];
    return [o.y, o.z];
  };
  const bus = (a, b, n, w = 0.0018, pitch = 0.0042) => {
    const A = c(a);
    const B = c(b);
    const major = Math.abs(B[0] - A[0]) > Math.abs(B[1] - A[1]);
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * pitch;
      const d = major ? [0, o] : [o, 0];
      L.traces.push({ pts: route([A[0] + d[0], A[1] + d[1]], [B[0] + d[0], B[1] + d[1]]), w });
    }
  };
  bus('U1', 'U3', 8);
  bus('U1', 'U2', 6);
  bus('U1', 'U4', 7);
  bus('U4', 'U5', 4);
  bus('U2', 'U6', 4);
  bus('U1', 'Y1', 2, 0.0024);
  bus('J1', 'U4', 9);
  bus('J1', 'U7', 4);
  bus('U2', 'L1', 2, 0.007, 0.009);
  bus('U6', 'L2', 2, 0.006, 0.009);
  bus('U7', 'J2', 2, 0.006, 0.01);
  bus('U5', 'J2', 3, 0.004, 0.007);
  // 50-ohm RF feed to the chip antenna with a via fence.
  const rf = [[0.244, 0.012], [0.276, 0.012], [0.304, -0.016], [0.318, -0.016]];
  L.traces.push({ pts: rf, w: 0.0045 });
  for (let t = 0.248; t < 0.3; t += 0.008) L.vias.push([t, 0.012 + 0.009], [t, 0.012 - 0.009]);

  const pickType = () => {
    let x = rand();
    for (const t of PASSIVE_TYPES) if ((x -= t.w) < 0) return t;
    return PASSIVE_TYPES[0];
  };
  const capColors = ['#b89a6e', '#a88b63', '#9a8468', '#b5a080'];
  const addPassive = (y, z, alongZ, type) => {
    const hy = (alongZ ? type.wid : type.len) / 2;
    const hz = (alongZ ? type.len : type.wid) / 2;
    if (!free(y, z, hy, hz)) return false;
    take(y, z, hy, hz);
    const cap = rand() < 0.66;
    L.passives.push({ y, z, alongZ, ...type, color: cap ? capColors[Math.floor(rand() * 4)] : '#141417' });
    for (const s of [-1, 1]) {
      const off = s * type.len * 0.36;
      L.pads.push({
        y: y + (alongZ ? 0 : off), z: z + (alongZ ? off : 0),
        hy: alongZ ? type.wid * 0.6 : type.len * 0.19, hz: alongZ ? type.len * 0.19 : type.wid * 0.6,
      });
    }
    if (rand() < 0.22) L.silk.push({ t: 'text', y: y + hy + 0.005, z, s: 0.0055, str: (cap ? 'C' : 'R') + (10 + L.passives.length) });
    return true;
  };

  // Decoupling rows along IC edges.
  for (const ic of ics) {
    for (const [ny, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (rand() < 0.3) continue;
      const type = pickType();
      const half = ny ? ic.sy / 2 : ic.sz / 2;
      const sideLen = ny ? ic.sz : ic.sy;
      const dist = half + 0.0085 + type.len / 2;
      const pitch = type.wid + 0.0045;
      const n = Math.max(1, Math.floor((sideLen * 0.9) / pitch));
      for (let i = 0; i < n; i++) {
        const t = (i - (n - 1) / 2) * pitch;
        const y = ic.y + ny * dist + (ny ? 0 : t);
        const z = ic.z + nz * dist + (nz ? 0 : t);
        if (!addPassive(y, z, nz !== 0, type)) continue;
        // Outer pad -> short stub -> via; inner pad -> IC edge.
        const outer = [y + ny * type.len * 0.36, z + nz * type.len * 0.36];
        const inner = [y - ny * type.len * 0.36, z - nz * type.len * 0.36];
        L.traces.push({ pts: [inner, [ic.y + ny * half, ic.z + nz * half].map((v, k) => (k === (ny ? 1 : 0) ? inner[k] : v))], w: 0.0016 });
        if (rand() < 0.8) {
          const run = 0.006 + rand() * 0.012;
          const turn = (rand() < 0.5 ? -1 : 1) * 0.005;
          const p1 = [outer[0] + ny * run, outer[1] + nz * run];
          const p2 = [p1[0] + ny * 0.005 + (ny ? 0 : turn), p1[1] + nz * 0.005 + (nz ? 0 : turn)];
          if (onBoard(p2[0], p2[1], 0.01)) {
            L.traces.push({ pts: [outer, p1, p2], w: 0.0016 });
            L.vias.push(p2);
          }
        }
      }
    }
  }
  // Scattered passives.
  for (let i = 0, placed = 0; i < 1500 && placed < 85; i++) {
    const a = rand() * TAU;
    const r = HOLE + 0.02 + rand() * (R - HOLE - 0.035);
    const y = r * Math.cos(a);
    const z = r * Math.sin(a);
    const alongZ = rand() < 0.5;
    const type = pickType();
    if (!addPassive(y, z, alongZ, type)) continue;
    placed++;
    if (rand() < 0.7) {
      const ends = [-1, 1].map((s) => [y + (alongZ ? 0 : s * type.len * 0.36), z + (alongZ ? s * type.len * 0.36 : 0)]);
      for (const [ey, ez] of ends) {
        const d = 0.007 + rand() * 0.012;
        const p1 = alongZ ? [ey, ez + Math.sign(ez - z) * d] : [ey + Math.sign(ey - y) * d, ez];
        const p2 = [p1[0] + (rand() - 0.5) * 0.012, p1[1] + (rand() - 0.5) * 0.012];
        if (!onBoard(p2[0], p2[1], 0.01)) continue;
        L.traces.push({ pts: [[ey, ez], p1, p2], w: 0.0016 });
        L.vias.push(p2);
      }
    }
  }
  // QFN leads: pads + fan-out.
  for (const ic of ics) {
    if (ic.kind === 'soc') {
      // BGA escape: dog-bone vias around the package.
      for (let i = 0; i < 28; i++) {
        const s = Math.floor(i / 7);
        const t = ((i % 7) - 3) * 0.0095;
        const [ny, nz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][s];
        const half = ny ? ic.sy / 2 : ic.sz / 2;
        const p0 = [ic.y + ny * (half - 0.004) + (ny ? 0 : t), ic.z + nz * (half - 0.004) + (nz ? 0 : t)];
        const p1 = [p0[0] + ny * 0.011, p0[1] + nz * 0.011];
        L.traces.push({ pts: [p0, p1], w: 0.0014 });
        L.vias.push(p1);
      }
      continue;
    }
    ic.leadPos = [];
    for (const [ny, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const half = ny ? ic.sy / 2 : ic.sz / 2;
      const sideLen = ny ? ic.sz : ic.sy;
      for (let i = 0; i < ic.leads; i++) {
        const t = (i / (ic.leads - 1) - 0.5) * sideLen * 0.72;
        const y = ic.y + ny * half + (ny ? 0 : t);
        const z = ic.z + nz * half + (nz ? 0 : t);
        ic.leadPos.push([y, z, ny, nz]);
        const pw = (sideLen * 0.72) / (ic.leads - 1) * 0.5;
        L.pads.push({ y: y + ny * 0.0012, z: z + nz * 0.0012, hy: ny ? 0.0032 : pw / 2, hz: nz ? 0.0032 : pw / 2 });
        if (rand() < 0.45) {
          const run = 0.008 + rand() * 0.016;
          const p1 = [y + ny * run, z + nz * run];
          if (onBoard(p1[0], p1[1], 0.01)) {
            L.traces.push({ pts: [[y, z], p1], w: 0.0014 });
            L.vias.push(p1);
          }
        }
      }
    }
  }
  // Stitching vias in the ground pour.
  for (let i = 0; i < 700; i++) {
    const y = (rand() * 2 - 1) * R;
    const z = (rand() * 2 - 1) * R;
    if (free(y, z, 0.003, 0.003, 0.002)) L.vias.push([y, z]);
  }
  // Test pads.
  const tpNames = ['VBAT', 'GND', 'SWDIO', 'SWCLK', 'TX', 'RX'];
  tpNames.forEach((name, i) => {
    const y = -0.288;
    const z = -0.05 + i * 0.018;
    L.tps.push([y, z]);
    L.silk.push({ t: 'text', y: y - 0.0115, z, s: 0.0052, str: name });
  });
  L.silk.push({ t: 'text', y: -0.288, z: -0.068, s: 0.0068, str: 'TP' });
  // Legends and outlines.
  for (const ic of ics) {
    L.silk.push({ t: 'rect', y: ic.y, z: ic.z, hy: ic.sy / 2 + 0.006, hz: ic.sz / 2 + 0.006 });
    L.silk.push({ t: 'dot', y: ic.y + ic.sy / 2 + 0.0095, z: ic.z + ic.sz / 2 + 0.006, r: 0.0022 });
    L.silk.push({ t: 'text', y: ic.y - ic.sy / 2 - 0.013, z: ic.z, s: 0.0085, str: ic.id });
  }
  for (const [id, f] of Object.entries(fixed)) {
    if (id === 'ANT1') continue;
    L.silk.push({ t: 'rect', y: f.y, z: f.z, hy: f.sy / 2 + 0.004, hz: f.sz / 2 + 0.004 });
    L.silk.push({ t: 'text', y: f.y + f.sy / 2 + 0.01, z: f.z, s: 0.0075, str: id });
  }
  L.silk.push({ t: 'dash', y: 0.316, z: 0, hy: 0.032, hz: 0.118 });
  L.silk.push({ t: 'text', y: 0.3, z: 0.075, s: 0.0065, str: 'ANT1  KEEP OUT' });
  L.silk.push({ t: 'text', y: -0.255, z: 0.137, s: 0.008, str: '+' });
  L.silk.push({ t: 'text', y: -0.255, z: 0.063, s: 0.008, str: '−' });
  L.silk.push({ t: 'text', y: -0.172, z: 0.03, s: 0.0145, str: 'HALCYON ONE', bold: true });
  L.silk.push({ t: 'text', y: -0.193, z: 0.03, s: 0.0075, str: 'HLC-MB-01  REV C  2547' });
  L.silk.push({ t: 'text', y: -0.206, z: 0.03, s: 0.006, str: '94V-0   ROHS   E482917' });
  L.silk.push({ t: 'matrix', y: -0.1, z: 0.15, s: 0.026 });
  for (const [y, z] of PCB_HOLES) L.silk.push({ t: 'circle', y, z, r: 0.0175 });
  return L;
}

function pcbTextures(L) {
  const S = 1024;
  const { R } = PCB;
  const k = S / (2 * R);
  const P = (y, z) => [(0.5 - z / (2 * R)) * S, (0.5 - y / (2 * R)) * S];
  const PAL = {
    color: {
      base: '#10301f', gap: '#07150d', trace: '#174330', pad: '#dcb866', padGap: '#06110b',
      via: '#1c4c33', hole: '#040504', silk: '#ebebe4', fid: '#e2c072',
    },
    height: {
      base: '#8c8c8c', gap: '#585858', trace: '#a2a2a2', pad: '#b4b4b4', padGap: '#585858',
      via: '#b2b2b2', hole: '#000000', silk: '#cecece', fid: '#b4b4b4',
    },
    orm: {
      base: 'rgb(255,92,0)', gap: 'rgb(255,100,0)', trace: 'rgb(255,84,0)', pad: 'rgb(255,52,255)', padGap: 'rgb(255,100,0)',
      via: 'rgb(255,90,0)', hole: 'rgb(255,255,0)', silk: 'rgb(255,215,0)', fid: 'rgb(255,40,255)',
    },
  };
  const rect = (g, y, z, hy, hz) => {
    const [x0, y0] = P(y + hy, z + hz);
    g.fillRect(x0, y0, 2 * hz * k, 2 * hy * k);
  };
  const dot = (g, y, z, r) => {
    const [x, yy] = P(y, z);
    g.beginPath();
    g.arc(x, yy, r * k, 0, TAU);
    g.fill();
  };
  const out = {};
  for (const [name, C] of Object.entries(PAL)) {
    const [c, g] = cnv(S);
    out[name] = c;
    g.fillStyle = C.base;
    g.fillRect(0, 0, S, S);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    for (const pass of ['gap', 'trace']) {
      g.strokeStyle = C[pass];
      for (const t of L.traces) {
        g.lineWidth = (t.w + (pass === 'gap' ? 0.0024 : 0)) * k;
        g.beginPath();
        t.pts.forEach(([y, z], i) => (i ? g.lineTo(...P(y, z)) : g.moveTo(...P(y, z))));
        g.stroke();
      }
    }
    for (const [y, z] of L.vias) {
      g.fillStyle = C.gap;
      dot(g, y, z, 0.0042);
      g.fillStyle = C.via;
      dot(g, y, z, 0.0031);
      g.fillStyle = C.hole;
      dot(g, y, z, 0.0012);
    }
    for (const p of L.pads) {
      g.fillStyle = C.padGap;
      rect(g, p.y, p.z, p.hy + 0.0009, p.hz + 0.0009);
      g.fillStyle = C.pad;
      rect(g, p.y, p.z, p.hy, p.hz);
    }
    for (const [y, z] of PCB_HOLES) {
      g.fillStyle = C.padGap;
      dot(g, y, z, 0.0165);
      g.fillStyle = C.pad;
      dot(g, y, z, 0.0148);
    }
    for (const [y, z] of L.tps) {
      g.fillStyle = C.padGap;
      dot(g, y, z, 0.0068);
      g.fillStyle = C.pad;
      dot(g, y, z, 0.0056);
    }
    for (const [y, z] of L.fids) {
      g.fillStyle = C.padGap;
      dot(g, y, z, 0.0085);
      g.fillStyle = C.fid;
      dot(g, y, z, 0.0038);
    }
    // Silkscreen.
    g.fillStyle = g.strokeStyle = C.silk;
    g.lineWidth = 0.0011 * k;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const r = rng(9);
    for (const s of L.silk) {
      if (s.t === 'rect' || s.t === 'dash') {
        const [x0, y0] = P(s.y + s.hy, s.z + s.hz);
        g.setLineDash(s.t === 'dash' ? [0.004 * k, 0.003 * k] : []);
        g.strokeRect(x0, y0, 2 * s.hz * k, 2 * s.hy * k);
        g.setLineDash([]);
      } else if (s.t === 'dot') {
        dot(g, s.y, s.z, s.r);
      } else if (s.t === 'circle') {
        const [x, y] = P(s.y, s.z);
        g.beginPath();
        g.arc(x, y, s.r * k, 0, TAU);
        g.stroke();
      } else if (s.t === 'text') {
        g.font = `${s.bold ? '600 ' : ''}${Math.max(6, Math.round(s.s * k))}px Arial, Helvetica, sans-serif`;
        g.fillText(s.str, ...P(s.y, s.z));
      } else if (s.t === 'matrix') {
        const n = 14;
        const cell = (s.s * k) / n;
        const [x0, y0] = P(s.y + s.s / 2, s.z + s.s / 2);
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < n; j++) {
            const edge = i === n - 1 || j === 0 || (i === 0 && j % 2 === 0) || (j === n - 1 && i % 2 === 1);
            if (edge || r() < 0.45) g.fillRect(x0 + j * cell, y0 + i * cell, cell, cell);
          }
        }
      }
    }
  }
  return {
    color: tex(out.color, true),
    normal: normalFrom(out.height, 2.4),
    orm: tex(out.orm, false),
  };
}

/* ---------- battery label ---------- */

const CELL = { cx: 0.08, hx: 0.025, hy: 0.15, hz: 0.21, puff: 0.18 };

function batteryTextures() {
  const W = 1024;
  const H = Math.round((W * CELL.hy) / CELL.hz);
  const [c, g] = cnv(W, H);
  const [o, og] = cnv(W, H);
  const r = rng(11);
  // Aluminium laminate.
  const grd = g.createLinearGradient(0, 0, W, H);
  grd.addColorStop(0, '#c4c7cb');
  grd.addColorStop(0.5, '#dfe1e4');
  grd.addColorStop(1, '#b3b6ba');
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},0.05)`;
    g.fillRect(0, r() * H, W, 1);
  }
  og.fillStyle = 'rgb(255,80,255)';
  og.fillRect(0, 0, W, H);
  // Printed label.
  const lx = 50;
  const ly = 44;
  const lw = W - 100;
  const lh = H - 88;
  for (const [ctx, col] of [[g, '#1c1e22'], [og, 'rgb(255,150,0)']]) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(lx, ly, lw, lh, 16);
    ctx.fill();
  }
  g.fillStyle = '#ff5b2e';
  g.fillRect(lx + 40, ly + 132, 120, 6);
  g.fillStyle = '#ecebe6';
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  g.font = '600 64px Arial, Helvetica, sans-serif';
  g.letterSpacing = '10px';
  g.fillText('HALCYON', lx + 40, ly + 104);
  g.letterSpacing = '0px';
  g.font = '26px Arial, Helvetica, sans-serif';
  g.fillStyle = '#9fa2a8';
  g.fillText('Rechargeable Li-ion Polymer Battery', lx + 40, ly + 182);
  g.font = '28px Consolas, "Courier New", monospace';
  g.fillStyle = '#ecebe6';
  const rows = [
    ['Model', 'HLC-BP1050'],
    ['Nominal', '3.85V ⎓ 1050mAh  4.04Wh'],
    ['Charge limit', '4.40V'],
    ['Cell', 'LP505070  1S1P'],
  ];
  rows.forEach(([a, b], i) => {
    g.fillStyle = '#8b8e94';
    g.fillText(a, lx + 40, ly + 240 + i * 40);
    g.fillStyle = '#ecebe6';
    g.fillText(b, lx + 250, ly + 240 + i * 40);
  });
  g.font = '15px Arial, Helvetica, sans-serif';
  g.fillStyle = '#8b8e94';
  [
    'CAUTION: Risk of fire and burns. Do not puncture, crush, short-circuit,',
    'disassemble, heat above 60°C or incinerate. Replace only with a genuine',
    'Halcyon battery. Dispose of properly; do not discard with household waste.',
  ].forEach((t, i) => g.fillText(t, lx + 40, ly + 425 + i * 21));
  // Recycling-style marks (generic symbols).
  g.strokeStyle = g.fillStyle = '#ecebe6';
  g.lineWidth = 4;
  const mx = lx + lw - 330;
  const my = ly + 470;
  // Recycle triangle with "Li-ion".
  g.beginPath();
  g.moveTo(mx, my + 20);
  g.lineTo(mx + 32, my - 36);
  g.lineTo(mx + 64, my + 20);
  g.closePath();
  g.stroke();
  for (const [ax, ay, ang] of [[mx + 16, my - 8, -1.05], [mx + 48, my - 8, 1.05], [mx + 32, my + 20, Math.PI]]) {
    g.save();
    g.translate(ax, ay);
    g.rotate(ang);
    g.beginPath();
    g.moveTo(-8, -6);
    g.lineTo(8, 0);
    g.lineTo(-8, 6);
    g.fill();
    g.restore();
  }
  g.font = 'bold 15px Arial';
  g.textAlign = 'center';
  g.fillText('Li-ion', mx + 32, my + 46);
  // Crossed-out bin.
  const bx = mx + 110;
  g.strokeRect(bx, my - 30, 40, 50);
  g.fillRect(bx - 6, my - 38, 52, 5);
  g.beginPath();
  g.moveTo(bx - 10, my - 44);
  g.lineTo(bx + 50, my + 28);
  g.moveTo(bx + 50, my - 44);
  g.lineTo(bx - 10, my + 28);
  g.stroke();
  g.fillRect(bx - 4, my + 34, 48, 8);
  // Circled "HC" conformity-style mark (fictional).
  g.beginPath();
  g.arc(mx + 230, my - 4, 30, 0, TAU);
  g.stroke();
  g.font = 'bold 26px Arial';
  g.textBaseline = 'middle';
  g.fillText('HC', mx + 230, my - 3);
  g.textBaseline = 'alphabetic';
  // Barcode + serial.
  g.textAlign = 'left';
  let x = lx + lw - 330;
  while (x < lx + lw - 50) {
    const w = 2 + Math.floor(r() * 3) * 2;
    if (r() > 0.4) g.fillRect(x, ly + 228, w, 90);
    x += w + 2;
  }
  g.font = '18px Consolas, monospace';
  g.fillText('HLC1050A2547K0193', lx + lw - 330, ly + 345);
  g.font = '18px Arial';
  g.fillStyle = '#8b8e94';
  g.fillText('Made for Halcyon Audio  ·  2547', lx + 40, ly + lh - 26);
  return { map: tex(c, true), orm: tex(o, false) };
}

/* ---------- geometry builders ---------- */

function screwHead(rad = 0.0135) {
  const g = lathe(
    [[0, 0.0042], [0.004, 0.0041], [0.008, 0.0036], [0.011, 0.0027], [0.0128, 0.0015], [0.0135, 0.0006], [0.0135, 0]]
      .map(([r, h]) => [(r * rad) / 0.0135, (h * rad) / 0.0135]),
    32,
  );
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 - p.getZ(i) / (2 * rad), 0.5 + p.getY(i) / (2 * rad));
  return g;
}

function pouchGeometry() {
  const { hx, hy, hz, puff, cx } = CELL;
  const rad = hx * 0.92;
  let g = new THREE.BoxGeometry(2 * hx, 2 * hy, 2 * hz, 6, 32, 44);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const inner = new THREE.Vector3(hx - rad, hy - rad, hz - rad);
  const cl = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    cl.copy(v).clamp(inner.clone().negate(), inner);
    const d = v.clone().sub(cl);
    if (d.lengthSq() > 1e-12) v.copy(cl).add(d.normalize().multiplyScalar(rad));
    v.x *= 1 + puff * (1 - (v.y / hy) ** 4) * (1 - (v.z / hz) ** 4);
    p.setXYZ(i, v.x + cx, v.y, v.z);
  }
  g.computeVertexNormals();
  const n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    if (n.getX(i) > -0.3) {
      uv[i * 2] = 0.5 - p.getZ(i) / (2 * hz);
      uv[i * 2 + 1] = 0.5 + p.getY(i) / (2 * hy);
    } else {
      uv[i * 2] = 0.01;
      uv[i * 2 + 1] = 0.01;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
// Back face height of the pouch (for parts that are stuck to it).
function pouchBackX(y, z) {
  const { hx, hy, hz, puff, cx } = CELL;
  return cx - hx * (1 + puff * (1 - (y / hy) ** 4) * (1 - (z / hz) ** 4));
}

// MEMS microphone module in its own frame: flex in the YZ plane facing +X, tail toward -Y.
function micModuleGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.025, 0.025);
  s.lineTo(0.025, 0.025);
  s.lineTo(0.025, -0.024);
  s.lineTo(0.011, -0.032);
  s.lineTo(0.011, -0.11);
  s.lineTo(-0.011, -0.11);
  s.lineTo(-0.011, -0.032);
  s.lineTo(-0.025, -0.024);
  s.closePath();
  const flex = slab(s, 0.0025, 0.025, 0.07, 0.5, 0.786, 0.0004, 4);
  const can = merge([
    rbox(0.012, 0.026, 0.034, 0.0016, 0.0025 + 0.006, 0, 0),
    box(0.0028, 0.004, 0.006, 0.0025 + 0.0014, -0.019, 0.012), // 0201 bypass cap
    box(0.0028, 0.004, 0.006, 0.0025 + 0.0014, -0.019, -0.012),
  ]);
  const meshDisc = new THREE.CircleGeometry(0.0094, 28).rotateY(Math.PI / 2);
  const uv = meshDisc.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 3);
  const top = merge([
    latheSharp([[0.0092, 0.0145], [0.0168, 0.0145], [0.0168, 0.0198], [0.0092, 0.0198]], 40),
    xf(meshDisc, 0.0185),
  ]);
  return { flex, can, top };
}

/* ---------- prototypes (built once, shared by both sides) ---------- */

let PROTO = null;

function makeResources() {
  const weaveH = weaveTexture();
  const T = {
    weaveN: normalFrom(weaveH, 2, [10, 10]),
    foamN: normalFrom(foamTexture(), 2.5, [1, 1]),
    coilN: normalFrom(coilTexture(), 3, [1, 2]),
    brushed: tex(brushedTexture(), false, [1, 1]),
    perf: perfTexture(),
    vents: ventTexture(),
    soc: socLabel(),
  };
  T.screw = screwTextures();
  T.flex = flexTextures();
  T.cell = batteryTextures();
  const layout = pcbLayout();
  T.pcb = pcbTextures(layout);
  const Pm = (o) => new THREE.MeshPhysicalMaterial(o);
  const M = {
    steel: Pm({ color: '#8c9095', metalness: 1, roughness: 0.3, roughnessMap: T.brushed, anisotropy: 0.85, side: DS }),
    nickel: Pm({ color: '#d5d7da', metalness: 1, roughness: 0.15, side: DS }),
    frame: Pm({
      color: '#9a9ea4', metalness: 1, roughness: 0.46, anisotropy: 0.3, alphaMap: T.vents, alphaTest: 0.5, side: DS,
    }),
    copper: Pm({ color: '#d4804a', metalness: 1, roughness: 0.3, normalMap: T.coilN, normalScale: V2(1, 1) }),
    tinsel: Pm({ color: '#d39a6a', metalness: 1, roughness: 0.38 }),
    former: Pm({ color: '#c4791d', roughness: 0.38, clearcoat: 0.6, side: DS }),
    film: Pm({
      color: '#cfcac0', metalness: 0.8, roughness: 0.2, iridescence: 1, iridescenceIOR: 1.4,
      iridescenceThicknessRange: [300, 480], clearcoat: 0.6, clearcoatRoughness: 0.15, side: DS,
    }),
    surround: Pm({ color: '#2b2c30', roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.2, side: DS }),
    cloth: Pm({
      color: '#2b2c30', roughness: 0.92, sheen: 1, sheenColor: '#80838c', sheenRoughness: 0.45, normalMap: T.weaveN, side: DS,
    }),
    foam: Pm({
      color: '#33353b', roughness: 1, sheen: 0.8, sheenColor: '#62666f', sheenRoughness: 0.7,
      normalMap: T.foamN, normalScale: V2(0.55, 0.55), side: DS,
    }),
    dustcap: Pm({
      color: '#4d4f55', roughness: 0.95, sheen: 1, sheenColor: '#a3a6ae', sheenRoughness: 0.4, normalMap: T.weaveN, side: DS,
    }),
    plastic: Pm({ color: '#151618', roughness: 0.42, clearcoat: 0.25, side: DS }),
    baffle: Pm({ color: '#1d1e21', roughness: 0.6, alphaMap: T.perf, alphaTest: 0.5, side: DS }),
    baffleRim: Pm({ color: '#1d1e21', roughness: 0.6 }),
    paper: Pm({
      color: '#ddd7c9', roughness: 0.95, sheen: 0.6, sheenColor: '#ffffff', normalMap: T.weaveN, normalScale: V2(0.35, 0.35), side: DS,
    }),
    pcb: Pm({
      map: T.pcb.color, normalMap: T.pcb.normal, normalScale: V2(0.7, 0.7), roughnessMap: T.pcb.orm, metalnessMap: T.pcb.orm,
      roughness: 1, metalness: 1, clearcoat: 0.75, clearcoatRoughness: 0.3,
    }),
    mask: Pm({ color: '#153826', roughness: 0.35, clearcoat: 0.75, clearcoatRoughness: 0.3 }),
    chip: Pm({ color: '#1b1c1f', roughness: 0.58 }),
    socTop: Pm({ map: T.soc, roughness: 0.52 }),
    substrate: Pm({ color: '#38402c', roughness: 0.38, clearcoat: 0.6 }),
    passive: Pm({ color: '#ffffff', roughness: 0.5 }),
    tin: Pm({ color: '#d2d5d9', metalness: 1, roughness: 0.22 }),
    gold: Pm({ color: '#e2b863', metalness: 1, roughness: 0.2 }),
    ceramic: Pm({ color: '#ece8dd', roughness: 0.42 }),
    thermal: Pm({ color: '#8f9db3', roughness: 0.85, sheen: 0.4, sheenColor: '#c9d3e6' }),
    kapton: Pm({
      color: '#e0921f', roughness: 0.15, clearcoat: 1, transparent: true, opacity: 0.6, depthWrite: false, side: DS,
    }),
    flex: Pm({
      map: T.flex.map, roughnessMap: T.flex.orm, metalnessMap: T.flex.orm, roughness: 1, metalness: 1,
      clearcoat: 0.6, clearcoatRoughness: 0.25, side: DS,
    }),
    pouch: Pm({
      map: T.cell.map, roughnessMap: T.cell.orm, metalnessMap: T.cell.orm, roughness: 1, metalness: 1,
      clearcoat: 0.35, clearcoatRoughness: 0.3,
    }),
    foil: Pm({ color: '#c6c9cd', metalness: 1, roughness: 0.32 }),
    wireRed: Pm({ color: '#c42620', roughness: 0.33, clearcoat: 0.6 }),
    wireBlack: Pm({ color: '#161617', roughness: 0.33, clearcoat: 0.6 }),
    rubber: Pm({ color: '#1a1a1b', roughness: 0.72 }),
    adhesive: Pm({ vertexColors: true, roughness: 0.55, clearcoat: 0.3 }),
    screw: Pm({ color: '#a2a6ab', map: T.screw.map, normalMap: T.screw.normal, metalness: 1, roughness: 0.3 }),
  };
  return { T, M, layout };
}

function buildPrototypes() {
  const { T, M, layout } = makeResources();
  const parts = [];
  const mesh = (geo, mat, name) => {
    const m = new THREE.Mesh(geo, mat);
    if (name) m.name = name;
    return m;
  };
  const part = (name, off, children) => {
    const g = new THREE.Group();
    g.name = name;
    for (const c of children) g.add(c);
    parts.push({ obj: g, off: new THREE.Vector3(...off) });
    return g;
  };
  const anchor = (name, x, y, z) => {
    const a = new THREE.Object3D();
    a.name = `anchor-${name}`;
    a.position.set(x, y, z);
    return a;
  };
  const screwProto = screwHead();
  const screws = (list) => merge(list.map(([x, y, z, flip]) => xf(screwProto.clone(), x, y, z, 0, flip ? Math.PI : 0, 0)));
  const mic = micModuleGeometry();
  const micMeshes = (mat4) => [
    mesh(mic.flex.clone().applyMatrix4(mat4), M.flex),
    mesh(mic.can.clone().applyMatrix4(mat4), M.nickel),
    mesh(mic.top.clone().applyMatrix4(mat4), M.cloth),
  ];
  const micMatrix = (x, y, z, rx) => new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(1, 1, 1),
  );

  /* 1. Perforated baffle with acoustic paper and screws */
  {
    const plate = xf(slab(circleShape(BAFFLE_R), 0.006, BAFFLE_R, BAFFLE_R, 0.5, 0.5, 0, 96), -0.1);
    const paper = xf(new THREE.CircleGeometry(0.112, 72).rotateY(Math.PI / 2), -0.0937);
    part('baffle', [-0.46, 0, 0], [
      mesh(plate, [M.baffle, M.baffleRim]),
      mesh(paper, M.paper),
      mesh(screws(BAFFLE_SCREWS.map(([y, z]) => [-0.1, y, z, true])), M.screw),
    ]);
  }

  /* 2. ANC feedback mic: in the front cavity, on the back of the baffle, facing the diaphragm */
  part('feedback-mic', [-0.36, 0.05, 0], micMeshes(micMatrix(-0.094, 0.17, 0, Math.PI)));

  /* 3. Diaphragm assembly: dome + surround + voice coil + tinsel */
  const DIR = new THREE.Vector2(-0.939, -0.344); // toward the terminal board
  const TAN = new THREE.Vector2(-DIR.y, DIR.x);
  const PHI = Math.atan2(DIR.y, DIR.x);
  const onDir = (r, lat, x) => [x, r * DIR.x + lat * TAN.x, r * DIR.y + lat * TAN.y];
  {
    const domeX = (r) => -0.064 - 0.018 * Math.pow(Math.max(0, 1 - (r / 0.096) ** 2), 0.75);
    const filmPts = [];
    for (let i = 0; i <= 18; i++) {
      const r = (0.096 * i) / 18;
      filmPts.push([r, domeX(r)]);
    }
    for (let i = 1; i <= 40; i++) {
      const t = i / 40;
      filmPts.push([0.096 + 0.119 * t, -0.064 - 0.003 * t - 0.0009 * Math.sin(t * Math.PI * 7) ** 2]);
    }
    const surroundPts = [];
    for (let i = 0; i <= 40; i++) {
      const s = i / 40;
      surroundPts.push([0.215 + 0.062 * s, -0.067 - 0.0075 * Math.sin(Math.PI * s) + 0.0006 * Math.sin(s * Math.PI * 12)]);
    }
    surroundPts.push([0.296, -0.067]);
    const capPts = [];
    for (let i = 0; i <= 10; i++) {
      const r = (0.042 * i) / 10;
      capPts.push([r, domeX(r) - 0.0012 + (i === 10 ? 0.0009 : 0)]);
    }
    const clamp = latheSharp([[0.274, -0.0735], [0.298, -0.0735], [0.298, -0.0675], [0.274, -0.0675]], 128);
    const tinselGeo = merge([-1, 1].map((sgn) => {
      const lat = sgn * 0.011;
      const pts = [
        [0.098, -0.059], [0.101, -0.0658], [0.13, -0.0668], [0.18, -0.0686], [0.215, -0.0694],
        [0.246, -0.0762], [0.272, -0.0755], [0.288, -0.0754], [0.303, -0.0737], [0.316, -0.0716],
      ].map(([r, x]) => onDir(r, lat * (0.6 + 0.4 * (r / 0.316)), x));
      return new THREE.TubeGeometry(curve(pts), 80, 0.0015, 6);
    }));
    part('diaphragm', [-0.26, 0, 0], [
      mesh(lathe(filmPts, 96), M.film),
      mesh(lathe(surroundPts, 96), M.surround),
      mesh(lathe(capPts, 64), M.dustcap),
      mesh(clamp, M.plastic),
      mesh(cylX(0.0955, 0.024, -0.052, 64, true), M.former),
      mesh(cylX(0.0975, 0.016, -0.05, 64, true), M.copper),
      mesh(tinselGeo, M.tinsel),
    ]);
  }

  /* 4. Neodymium magnet + pole piece (lifts out of the yoke) */
  part('magnet', [-0.15, 0, 0], [
    mesh(latheSharp([[0, -0.043], [0.0875, -0.043], [0.09, -0.0405], [0.09, -0.035], [0, -0.035]], 72), M.steel),
    mesh(latheSharp([[0, -0.035], [0.081, -0.035], [0.082, -0.034], [0.082, 0.003], [0.081, 0.004], [0, 0.004]], 72), M.nickel),
  ]);

  /* 5. Driver frame: stamped vented basket, yoke cup, terminal board, rear damping cloth */
  {
    const yoke = latheSharp([
      [0.02, 0.013], [0.12, 0.013], [0.124, 0.009], [0.124, -0.045], [0.102, -0.045], [0.102, 0.004], [0.02, 0.004],
    ], 96);
    const lug = xf(box(0.0015, 0.05, 0.052), ...onDir(0.31, 0, -0.06525), PHI);
    const board = xf(box(0.0045, 0.032, 0.046), ...onDir(0.322, 0, -0.06825), PHI);
    const solder = merge([-1, 1].flatMap((s) => [
      xf(box(0.0008, 0.013, 0.012), ...onDir(0.322, s * 0.011, -0.0708), PHI),
      xf(new THREE.SphereGeometry(0.0055, 16, 10), ...onDir(0.318, s * 0.011, -0.0712), 0, 0, 0, 0.35, 1, 1),
    ]));
    const rearCloth = xf(new THREE.CircleGeometry(0.034, 48).rotateY(Math.PI / 2), 0.0134);
    part('driver', [-0.06, 0, 0], [
      mesh(lathe(FRAME_PROFILE, 128), M.frame),
      mesh(merge([yoke, lug]), M.steel),
      mesh(board, M.mask),
      mesh(solder, M.tin),
      mesh(rearCloth, M.cloth),
      anchor('driver', -0.072, 0.29, 0.03),
    ]);
  }

  /* 6. Damping foam ring behind the basket */
  {
    const pts = [];
    const [r0, r1, x0, x1, rr] = [0.145, 0.296, -0.018, 0.012, 0.005];
    const corners = [[r1 - rr, x0 + rr, -Math.PI / 2], [r1 - rr, x1 - rr, 0], [r0 + rr, x1 - rr, Math.PI / 2], [r0 + rr, x0 + rr, Math.PI]];
    for (const [cr, cx, a0] of corners) {
      for (let i = 0; i <= 5; i++) {
        const a = a0 + (i / 5) * (Math.PI / 2);
        pts.push([cr + rr * Math.cos(a), cx + rr * Math.sin(a)]);
      }
    }
    pts.push(pts[0]);
    const foam = lathe(pts, 128);
    const fp = foam.attributes.position;
    const fuv = foam.attributes.uv;
    for (let i = 0; i < fp.count; i++) fuv.setXY(i, (fp.getZ(i) + fp.getX(i)) * 5, fp.getY(i) * 5);
    part('foam', [0.1, 0, 0], [mesh(foam, M.foam)]);
  }

  /* 7. Main logic board */
  {
    const { R, HOLE, CUT, X } = PCB;
    const a0 = Math.asin(CUT / R);
    const shape = new THREE.Shape();
    shape.absarc(0, 0, R, a0, Math.PI - a0, false);
    shape.closePath();
    // Shape coords: sx = -z, sy = y.
    shape.holes.push(new THREE.Path().absarc(0, 0, HOLE, 0, TAU, true));
    for (const [y, z] of PCB_HOLES) shape.holes.push(new THREE.Path().absarc(-z, y, 0.0072, 0, TAU, true));
    // Rotate the shape so the flat edge sits at -y in cup space: the arc above was built in (x, y),
    // and with sy = y the chord is already at y = CUT.
    const board = xf(slab(shape, PCB.T - 0.001, R, R, 0.5, 0.5, 0.0005, 96), X - PCB.T + 0.0005);
    {
      const n = board.attributes.normal;
      const uv = board.attributes.uv;
      for (let i = 0; i < n.count; i++) if (n.getX(i) < -0.5) uv.setXY(i, 0.012, 0.012);
    }

    const chip = [];
    const tin = [];
    const gold = [];
    const ceramic = [];
    const sub = [];
    const top = X;
    for (const ic of layout.ics) {
      if (ic.kind === 'soc') continue;
      chip.push(box(ic.h, ic.sy, ic.sz, top + 0.0004 + ic.h / 2, ic.y, ic.z));
      for (const [y, z, ny, nz] of ic.leadPos) {
        tin.push(box(0.0012, ny ? 0.0034 : 0.0022, nz ? 0.0034 : 0.0022, top + 0.0006, y - ny * 0.0008, z - nz * 0.0008));
      }
    }
    const F = layout.fixed;
    // Power inductors.
    for (const id of ['L1', 'L2']) {
      const f = F[id];
      chip.push(rbox(0.014, f.sy, f.sz, 0.002, top + 0.007, f.y, f.z));
      for (const s of [-1, 1]) tin.push(box(0.003, 0.012, 0.004, top + 0.0015, f.y, f.z + s * (f.sz / 2 + 0.0005)));
    }
    // Crystal.
    sub.push(box(0.0016, F.Y1.sy, F.Y1.sz, top + 0.0008, F.Y1.y, F.Y1.z));
    tin.push(rbox(0.0036, F.Y1.sy - 0.002, F.Y1.sz - 0.002, 0.0008, top + 0.0016 + 0.0018, F.Y1.y, F.Y1.z));
    // Chip antenna.
    ceramic.push(box(0.008, F.ANT1.sy, F.ANT1.sz - 0.012, top + 0.004, F.ANT1.y, F.ANT1.z));
    for (const s of [-1, 1]) tin.push(box(0.0084, F.ANT1.sy + 0.0006, 0.006, top + 0.0042, F.ANT1.y, F.ANT1.z + s * (F.ANT1.sz / 2 - 0.003)));
    // Board-to-board FPC connector with flip lock.
    chip.push(box(0.0045, 0.02, 0.085, top + 0.00225, F.J1.y, F.J1.z));
    chip.push(box(0.0022, 0.009, 0.082, top + 0.0045 + 0.0011, F.J1.y + 0.0085, F.J1.z));
    for (let i = 0; i < 22; i++) {
      const z = F.J1.z - 0.036 + i * (0.072 / 21);
      for (const s of [-1, 1]) gold.push(box(0.0009, 0.004, 0.0016, top + 0.00045, F.J1.y + s * 0.0118, z));
    }
    // Battery connector receptacle.
    ceramic.push(box(0.009, F.J2.sy, F.J2.sz, top + 0.0045, F.J2.y, F.J2.z));
    for (const s of [-1, 1]) tin.push(box(0.0012, 0.006, 0.005, top + 0.0006, F.J2.y - 0.013, F.J2.z + s * 0.012));
    // SoC: substrate + mould cap with laser marking on +X.
    const soc = layout.ics[0];
    sub.push(box(0.003, soc.sy, soc.sz, top + 0.0019, soc.y, soc.z));
    const socCap = box(0.0065, soc.sy - 0.012, soc.sz - 0.012, top + 0.0034 + 0.00325, soc.y, soc.z);
    // Thermal pad on the PMIC and Kapton over the FPC latch.
    const pmic = layout.ics[1];
    const thermal = rbox(0.005, pmic.sy + 0.006, pmic.sz + 0.006, 0.0012, top + 0.0074 + 0.0025, pmic.y, pmic.z);
    const kapton = box(0.0012, 0.062, 0.1, top + 0.0072, F.J1.y - 0.012, F.J1.z);

    // 0402 / 0201 / 0603 passives: instanced bodies and terminations.
    const P = layout.passives;
    const unit = new THREE.BoxGeometry(1, 1, 1);
    const bodies = new THREE.InstancedMesh(unit, M.passive, P.length);
    const caps = new THREE.InstancedMesh(unit, M.tin, P.length * 2);
    const o = new THREE.Object3D();
    P.forEach((p, i) => {
      const len = p.len;
      o.position.set(top + p.h / 2, p.y, p.z);
      o.scale.set(p.h, p.alongZ ? p.wid : len * 0.62, p.alongZ ? len * 0.62 : p.wid);
      o.updateMatrix();
      bodies.setMatrixAt(i, o.matrix);
      bodies.setColorAt(i, new THREE.Color(p.color));
      for (const s of [0, 1]) {
        const off = (s ? 1 : -1) * len * 0.38;
        o.position.set(top + p.h * 0.51, p.y + (p.alongZ ? 0 : off), p.z + (p.alongZ ? off : 0));
        o.scale.set(p.h * 1.03, p.alongZ ? p.wid * 1.02 : len * 0.24, p.alongZ ? len * 0.24 : p.wid * 1.02);
        o.updateMatrix();
        caps.setMatrixAt(i * 2 + s, o.matrix);
      }
    });

    // Flex ribbon from the FPC connector round the board edge to the driver terminal.
    const ribbonPath = curve([
      [0.0405, -0.228, -0.11], [0.0428, -0.262, -0.11], [0.043, -0.3, -0.11], [0.036, -0.334, -0.11],
      [0.018, -0.352, -0.11], [-0.008, -0.355, -0.11], [-0.035, -0.346, -0.11], [-0.052, -0.33, -0.11],
      [-0.06, -0.312, -0.11], [-0.0625, -0.3005, -0.11],
    ]);
    const flex = merge([
      ribbon(ribbonPath, 0.03),
      box(0.0016, 0.022, 0.032, -0.0618, -0.302, -0.11), // stiffener at the solder end
    ]);
    const screwList = PCB_HOLES.map(([y, z]) => [X, y, z, false]);
    part('pcb', [0.26, 0, 0], [
      mesh(board, M.pcb),
      mesh(merge(chip), M.chip),
      mesh(socCap, [M.socTop, M.chip, M.chip, M.chip, M.chip, M.chip]),
      mesh(merge(sub), M.substrate),
      mesh(merge(tin), M.tin),
      mesh(merge(gold), M.gold),
      mesh(merge(ceramic), M.ceramic),
      mesh(thermal, M.thermal),
      bodies,
      caps,
      mesh(flex, M.flex),
      mesh(screws(screwList), M.screw),
      mesh(kapton, M.kapton),
      anchor('pcb', X + 0.012, soc.y, soc.z),
    ]);
  }

  /* 8. Feed-forward MEMS mics around the rim */
  [40, 140, 220, 320].forEach((deg, i) => {
    const a = (deg * Math.PI) / 180;
    const yo = Math.cos(a);
    const zo = Math.sin(a);
    const children = micMeshes(micMatrix(0.085, 0.375 * yo, 0.375 * zo, Math.atan2(zo, yo)));
    if (i === 0) children.push(anchor('mics', 0.105, 0.375 * yo, 0.375 * zo));
    part(`mic-${i}`, [0.36, 0.12 * yo, 0.12 * zo], children);
  });

  /* 9. Battery: pouch cell, PCM strip, leads, adhesive */
  {
    const { cx, hx, hy, hz } = CELL;
    const seal = rbox(0.005, 2 * hy - 0.03, 0.03, 0.002, cx - hx * 0.35, 0, hz + 0.011);
    const tabs = merge([-1, 1].map((s) => box(0.0016, 0.02, 0.03, cx + 0.002, s * 0.075, hz + 0.022)));
    const pcmY = 0.12;
    const pcmX = cx + 0.006;
    const pcm = box(0.004, 2 * pcmY, 0.028, pcmX, 0, hz + 0.034);
    const pcmTop = pcmX + 0.002;
    const pcmChips = [];
    const pcmTin = [];
    for (const [y, w] of [[-0.04, 0.03], [0.0, 0.03], [0.045, 0.022]]) {
      pcmChips.push(box(0.0035, w * 0.55, 0.016, pcmTop + 0.00175, y, hz + 0.034));
      for (let k = -1; k <= 1; k++) {
        for (const s of [-1, 1]) pcmTin.push(box(0.0012, 0.0024, 0.004, pcmTop + 0.0006, y + k * w * 0.18, hz + 0.034 + s * 0.0095));
      }
    }
    for (let k = 0; k < 6; k++) {
      const y = 0.07 + (k % 3) * 0.012;
      const z = hz + 0.034 + (k < 3 ? -0.006 : 0.006);
      pcmChips.push(box(0.003, 0.0045, 0.0085, pcmTop + 0.0015, y, z));
      for (const s of [-1, 1]) pcmTin.push(box(0.0031, 0.0047, 0.0022, pcmTop + 0.0015, y, z + s * 0.0035));
    }
    for (const s of [-1, 1]) pcmTin.push(xf(new THREE.SphereGeometry(0.007, 14, 8), pcmTop, s * 0.075, hz + 0.03, 0, 0, 0, 0.3, 1, 0.8));
    // Leads to the JST-style plug that mates with J2 on the logic board.
    const leadPts = [
      [0.08, -0.108, 0.249], [0.078, -0.165, 0.252], [0.07, -0.225, 0.217], [0.058, -0.252, 0.165], [0.052, -0.255, 0.124],
    ];
    const wire = (dx) => new THREE.TubeGeometry(curve(leadPts.map(([x, y, z]) => [x + dx, y, z])), 64, 0.0033, 8);
    const plug = box(0.011, 0.02, 0.04, 0.0515, -0.255, 0.1);
    const plugPins = merge([-1, 1].map((s) => box(0.0012, 0.006, 0.004, 0.0465, -0.268, 0.1 + s * 0.012)));
    const startDir = curve(leadPts).getTangentAt(0);
    const relief = new THREE.CylinderGeometry(0.0085, 0.0085, 0.022, 20);
    relief.applyMatrix4(new THREE.Matrix4().compose(
      curve(leadPts).getPointAt(0.04), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), startDir), new THREE.Vector3(1, 1, 1),
    ));
    const kapton = box(0.0012, 0.15, 0.036, pcmTop + 0.0045, -0.035, hz + 0.032);
    // Stretch-release adhesive strips on the back face, with pull tabs past the edge.
    const strips = [];
    for (const y of [-0.075, 0.075]) {
      const g = new THREE.BoxGeometry(0.0012, 0.05, 0.36, 1, 1, 36);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        p.setX(i, p.getX(i) + pouchBackX(y + p.getY(i), p.getZ(i)) - 0.0006);
        p.setY(i, p.getY(i) + y);
      }
      p.needsUpdate = true;
      g.computeVertexNormals();
      strips.push(tint(g, '#e6e3da'));
      strips.push(tint(xf(rbox(0.0014, 0.05, 0.05, 0.0006), pouchBackX(0, 0.2) + 0.003, y, -0.205, 0, 0.35, 0), '#1d1d1f'));
    }
    part('battery', [0.5, 0, 0], [
      mesh(pouchGeometry(), M.pouch),
      mesh(merge([seal, tabs]), M.foil),
      mesh(pcm, M.mask),
      mesh(merge(pcmChips), M.chip),
      mesh(merge([...pcmTin, plugPins]), M.tin),
      mesh(wire(0.0036), M.wireRed),
      mesh(wire(-0.0036), M.wireBlack),
      mesh(relief, M.rubber),
      mesh(plug, M.ceramic),
      mesh(kapton, M.kapton),
      mesh(merge(strips), M.adhesive),
      anchor('battery', cx + hx * (1 + CELL.puff) + 0.002, 0.02, -0.04),
    ]);
  }

  for (const p of parts) {
    p.obj.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }
  return { parts, T, M };
}

/**
 * Build one side's internals. Shared geometry/materials; new object tree per call.
 * @param {number} side -1 left, +1 right (the cup group is expected to be rotated, not mirrored,
 *   so both sides use the same local frame and the printed text stays readable).
 */
export function buildInternals(side = 1) {
  if (!PROTO) PROTO = buildPrototypes();
  const group = new THREE.Group();
  group.name = side < 0 ? 'internals-L' : 'internals-R';
  const parts = PROTO.parts.map(({ obj, off }) => {
    const c = obj.clone();
    group.add(c);
    return { obj: c, off: off.clone() };
  });
  const anchors = {};
  for (const k of ['driver', 'pcb', 'battery', 'mics']) anchors[k] = group.getObjectByName(`anchor-${k}`);
  return { group, parts, anchors };
}

// Frees the shared GPU resources (only call once both sides are gone).
export function disposeInternals() {
  if (!PROTO) return;
  const seen = new Set();
  for (const { obj } of PROTO.parts) {
    obj.traverse((o) => {
      if (o.geometry && !seen.has(o.geometry)) {
        seen.add(o.geometry);
        o.geometry.dispose();
      }
    });
  }
  for (const m of Object.values(PROTO.M)) m.dispose();
  const disposeTex = (v) => {
    if (v && v.isTexture) v.dispose();
    else if (v && typeof v === 'object') Object.values(v).forEach(disposeTex);
  };
  disposeTex(PROTO.T);
  PROTO = null;
}
