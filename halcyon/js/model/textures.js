// Procedural textures for the Halcyon One exterior. Everything is generated at
// runtime (no image files). Convention: index 0 of every height field is the
// TOP-LEFT pixel (canvas order); the packers flip rows so that v = 1 is the top,
// which matches CanvasTexture's default flipY.
import * as THREE from 'three';

const made = [];
export function setMaxAnisotropy(n) {
  for (const t of made) { t.anisotropy = n; t.needsUpdate = true; }
}

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function setup(tex, { repeat = [1, 1], srgb = false, clamp = false } = {}) {
  tex.wrapS = tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  made.push(tex);
  return tex;
}

// Packs per-pixel RGBA (0..1) from fn(x, y) in canvas order into a DataTexture.
function pack(w, h, fn, opts) {
  const data = new Uint8Array(w * h * 4);
  const px = [0, 0, 0, 1];
  for (let y = 0; y < h; y++) {
    const row = (h - 1 - y) * w;
    for (let x = 0; x < w; x++) {
      fn(x, y, px);
      const k = (row + x) * 4;
      data[k] = px[0] * 255; data[k + 1] = px[1] * 255; data[k + 2] = px[2] * 255; data[k + 3] = px[3] * 255;
    }
  }
  return setup(new THREE.DataTexture(data, w, h, THREE.RGBAFormat), opts);
}

/* ---------- Height fields ---------- */

// Tileable cellular noise: F2 - F1 gives raised pebbles separated by creases.
function worley(w, h, cell, seed) {
  const r = rng(seed);
  const gx = Math.round(w / cell), gy = Math.round(h / cell);
  const cx = w / gx, cy = h / gy;
  const pts = new Float32Array(gx * gy * 2);
  for (let i = 0; i < gx * gy; i++) { pts[i * 2] = r(); pts[i * 2 + 1] = r(); }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = y / cy, iy = Math.floor(fy);
    for (let x = 0; x < w; x++) {
      const fx = x / cx, ix = Math.floor(fx);
      let f1 = 9, f2 = 9;
      for (let oy = -1; oy <= 1; oy++) {
        const jy = iy + oy, wy = ((jy % gy) + gy) % gy;
        for (let ox = -1; ox <= 1; ox++) {
          const jx = ix + ox, wx = ((jx % gx) + gx) % gx;
          const k = (wy * gx + wx) * 2;
          const dx = jx + pts[k] - fx, dy = jy + pts[k + 1] - fy;
          const d = dx * dx + dy * dy;
          if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
        }
      }
      out[y * w + x] = Math.sqrt(f2) - Math.sqrt(f1);
    }
  }
  return out;
}

// Tileable value noise with smooth interpolation.
function valueNoise(w, h, grid, seed, octaves = 3) {
  const out = new Float32Array(w * h);
  let amp = 1, norm = 0;
  for (let o = 0; o < octaves; o++) {
    const r = rng(seed + o * 101);
    const g = grid << o;
    const lat = new Float32Array(g * g).map(() => r());
    for (let y = 0; y < h; y++) {
      const fy = (y / h) * g, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < w; x++) {
        const fx = (x / w) * g, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx);
        const a = lat[(iy % g) * g + (ix % g)], b = lat[(iy % g) * g + ((ix + 1) % g)];
        const c = lat[((iy + 1) % g) * g + (ix % g)], d = lat[((iy + 1) % g) * g + ((ix + 1) % g)];
        out[y * w + x] += amp * ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy);
      }
    }
    norm += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= norm;
  return out;
}

// Draws into a canvas and returns its red channel as a 0..1 field.
function mask(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.fillStyle = g.strokeStyle = '#fff';
  draw(g);
  const img = g.getImageData(0, 0, w, h).data;
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = img[i * 4] / 255;
  return out;
}

// Tangent-space normal map from a height field (strength = slope per pixel step).
function normalFrom(hf, w, h, strength, opts) {
  const at = (x, y) => hf[(((y + h) % h) * w) + ((x + w) % w)];
  return pack(w, h, (x, y, px) => {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength; // canvas y grows downward, v grows upward
    const l = Math.hypot(dx, dy, 1);
    px[0] = (-dx / l) * 0.5 + 0.5; px[1] = (dy / l) * 0.5 + 0.5; px[2] = 1 / l * 0.5 + 0.5; px[3] = 1;
  }, opts);
}

const grey = (fn, w, h, opts) => pack(w, h, (x, y, px) => { const v = fn(x, y); px[0] = px[1] = px[2] = v; px[3] = 1; }, opts);

/* ---------- Surfaces ---------- */

// Fine pebble-grain protein leather.
export function leather(repeat) {
  const S = 512;
  const cells = worley(S, S, 7, 11);
  const soft = valueNoise(S, S, 4, 5);
  const hf = new Float32Array(S * S);
  for (let i = 0; i < hf.length; i++) hf[i] = smooth(0, 0.32, cells[i]) * 0.85 + soft[i] * 0.35;
  return {
    normal: normalFrom(hf, S, S, 2.2, { repeat }),
    rough: grey((x, y) => { const i = y * S + x; return 0.62 - 0.2 * smooth(0, 0.35, cells[i]) + (soft[i] - 0.5) * 0.12; }, S, S, { repeat }),
  };
}

// Jersey knit: interlocking V loops for the headband canopy.
export function knit(repeat) {
  const S = 256, C = 16;
  const r = rng(3);
  const jitter = new Float32Array((S / C) ** 2).map(() => 0.8 + r() * 0.2);
  const fib = valueNoise(S, S, 32, 9, 2);
  const lobe = (u, v, cx, ang) => {
    const du = u - cx, dv = v - 0.5;
    const a = du * Math.cos(ang) - dv * Math.sin(ang), b = du * Math.sin(ang) + dv * Math.cos(ang);
    return Math.max(0, 1 - (a / 0.2) ** 2 - (b / 0.52) ** 2);
  };
  const hf = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x % C) / C, v = (y % C) / C;
    const cell = Math.floor(y / C) * (S / C) + Math.floor(x / C);
    const l = Math.max(lobe(u, v, 0.27, 0.42), lobe(u, v, 0.73, -0.42));
    hf[y * S + x] = Math.sqrt(l) * jitter[cell] + fib[y * S + x] * 0.25;
  }
  return { normal: normalFrom(hf, S, S, 1.6, { repeat }) };
}

// Bead-blasted micro texture for the anodised / painted shells.
export function bead(repeat) {
  const S = 256;
  const n = valueNoise(S, S, 64, 21, 2);
  return { normal: normalFrom(n, S, S, 0.9, { repeat }) };
}

// Brushed metal: streaks run along u so they line up with the anisotropy direction.
export function brushed(repeat) {
  const W = 256, H = 256;
  const r = rng(7);
  const rows = new Float32Array(H).map(() => r());
  const soft = rows.map((_, y) => (rows[(y + H - 1) % H] + rows[y] * 2 + rows[(y + 1) % H]) / 4);
  return {
    rough: grey((x, y) => 0.2 + soft[y] * 0.1 + rows[y] * 0.04 + (r() - 0.5) * 0.02, W, H, { repeat }),
  };
}

// Headband top: grain + debossed wordmark. u runs along the band, v around its section
// (v = 0.25 is the centre of the top face, see sweep() in exterior.js).
export function bandSkin() {
  const W = 4096, H = 512;
  const cells = worley(W, H, 4, 17);
  const soft = valueNoise(W, H, 8, 23);
  const word = mask(W, H, (g) => {
    g.save();
    g.translate(W / 2, H * 0.75);
    g.scale(1.7, 1); // u texels are ~1.7x denser than v texels on the band
    g.font = '600 40px "Helvetica Neue", Helvetica, Arial, sans-serif';
    if ('letterSpacing' in g) g.letterSpacing = '22px';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.filter = 'blur(0.8px)';
    g.fillText('HALCYON', 11, 0);
    g.restore();
  });
  const hf = new Float32Array(W * H);
  for (let i = 0; i < hf.length; i++) {
    const grain = smooth(0, 0.32, cells[i]) * 0.8 + soft[i] * 0.3;
    hf[i] = grain * 0.4 * (1 - word[i] * 0.7) - word[i] * 0.9;
  }
  return {
    normal: normalFrom(hf, W, H, 1.2, {}),
    rough: grey((x, y) => { const i = y * W + x; return 0.64 - 0.16 * smooth(0, 0.35, cells[i]) - word[i] * 0.14; }, W, H, {}),
    map: grey((x, y) => 1 - word[y * W + x] * 0.45, W, H, { srgb: true }),
  };
}

// Outer cap: soft-touch matte with a glossy debossed horizon mark. Planar UVs.
export function capSkin() {
  const S = 512;
  const logo = mask(S, S, (g) => {
    g.filter = 'blur(0.7px)';
    g.lineWidth = 5;
    g.beginPath(); g.arc(S / 2, S / 2, 34, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(S / 2, S / 2 + 2, 17, Math.PI, 0); g.closePath(); g.fill();
    g.fillRect(S / 2 - 34, S / 2 + 6, 68, 4);
    g.fillRect(S / 2 - 24, S / 2 + 14, 48, 3);
  });
  const n = valueNoise(S, S, 128, 31, 1);
  const hf = new Float32Array(S * S);
  for (let i = 0; i < hf.length; i++) hf[i] = n[i] * 0.04 - logo[i] * 2.5;
  return {
    normal: normalFrom(hf, S, S, 1.2, { clamp: true }),
    rough: grey((x, y) => 0.6 + (n[y * S + x] - 0.5) * 0.08 - logo[y * S + x] * 0.45, S, S, { clamp: true }),
  };
}

// Acoustic scrim with a printed side marker. Planar UVs, seen from the head side.
export function scrimSkin(letter) {
  const S = 512, P = 5;
  const print = mask(S, S, (g) => {
    g.font = '700 46px "Helvetica Neue", Helvetica, Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(letter, S / 2, S * 0.34);
    g.lineWidth = 3;
    g.beginPath(); g.arc(S / 2, S * 0.34, 34, 0, Math.PI * 2); g.stroke();
  });
  const hf = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const a = Math.sin((x / P) * Math.PI), b = Math.sin((y / P) * Math.PI);
    hf[y * S + x] = (Math.floor(x / P) + Math.floor(y / P)) % 2 ? a * a : b * b;
  }
  return {
    normal: normalFrom(hf, S, S, 0.8, { clamp: true }),
    map: pack(S, S, (x, y, px) => { const v = 0.5 + print[y * S + x] * 0.5; px[0] = px[1] = px[2] = v; px[3] = 1; }, { srgb: true, clamp: true }),
  };
}

// Dashed alpha for stitching threads (tube u runs along the thread).
export function stitchAlpha(count) {
  return grey((x) => (x < 20 ? 1 : 0), 32, 2, { repeat: [count, 1] });
}

// 1-D ambient occlusion strip sampled along v (the profile direction of a revolve).
export function aoStrip(values) {
  const n = values.length;
  return grey((x, y) => values[n - 1 - y], 1, n, { clamp: true });
}
