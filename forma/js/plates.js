// Generated architectural drawings ("plates") on canvas: axonometric,
// elevation, section and plan. No external images.

export const C = {
  paper: '#d8d6d0',
  light: '#f2f1ed',
  mid: '#bab7af',
  dark: '#8c8983',
  deep: '#3e3d3a',
  glass2: '#55534f',
  brick: '#a9a59c',
  ink: '#141413',
  accent: '#ff4f00',
};
const MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';

export function renderPlate(canvas, spec, w, h) {
  if (!canvas || !w || !h) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineJoin = 'miter';
  ctx.fillStyle = spec.bg || C.paper;
  ctx.fillRect(0, 0, w, h);
  (KINDS[spec.kind] || drawAxo)(ctx, w, h, spec);
  drawFrame(ctx, w, h, spec);
}

/* ---------- primitives ---------- */
function poly(ctx, pts) {
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}
function fillPoly(ctx, pts, fill, stroke, lw = 0.75) {
  ctx.beginPath(); poly(ctx, pts);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function line(ctx, x1, y1, x2, y2, color = C.ink, lw = 0.75, alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = lw;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
}
function hatch(ctx, w, h, clipFn, { gap = 4, dir = 1, color = C.ink, alpha = 0.45, lw = 0.5 } = {}) {
  ctx.save();
  ctx.beginPath(); clipFn(); ctx.clip();
  ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = lw;
  ctx.beginPath();
  for (let x = -h; x < w + h; x += gap) {
    if (dir > 0) { ctx.moveTo(x, 0); ctx.lineTo(x + h, h); }
    else { ctx.moveTo(x + h, 0); ctx.lineTo(x, h); }
  }
  ctx.stroke();
  ctx.restore();
}
function hull(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  const upper = [];
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  upper.pop(); lower.pop();
  return lower.concat(upper);
}
function figure(ctx, x, yBase, sc) {
  ctx.save();
  ctx.strokeStyle = C.accent; ctx.fillStyle = C.accent;
  ctx.lineWidth = Math.max(1.2, sc * 0.45);
  ctx.beginPath(); ctx.moveTo(x, yBase); ctx.lineTo(x, yBase - 1.45 * sc); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, yBase - 1.62 * sc, Math.max(1.2, 0.2 * sc), 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
const TONE = { solid: C.mid, light: C.light, glass: C.deep, deep: C.deep, brick: C.brick, dark: C.dark };

/* ---------- axonometric ---------- */
function drawAxo(ctx, w, h, s) {
  const c30 = Math.cos(Math.PI / 6), s30 = 0.5;
  const iso = (x, y, z) => [(x - y) * c30, (x + y) * s30 - z];
  const sun = s.sun || [0.5, -0.45];
  const boxes = s.boxes;

  const shadows = boxes.map((b) => {
    const pts = [];
    for (const [cx, cy] of [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.d], [b.x, b.y + b.d]])
      for (const zz of [b.z, b.z + b.h]) pts.push([cx + sun[0] * zz, cy + sun[1] * zz]);
    return hull(pts);
  });

  const all = [];
  boxes.forEach((b) => {
    for (const x of [b.x, b.x + b.w]) for (const y of [b.y, b.y + b.d]) for (const z of [b.z, b.z + b.h]) all.push(iso(x, y, z));
  });
  shadows.forEach((sh) => sh.forEach(([x, y]) => all.push(iso(x, y, 0))));
  const site = s.site;
  const siteCorners = site ? [[site[0], site[1]], [site[2], site[1]], [site[2], site[3]], [site[0], site[3]]] : [];
  siteCorners.forEach(([x, y]) => all.push(iso(x, y, 0)));

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  all.forEach(([a, b]) => { minX = Math.min(minX, a); maxX = Math.max(maxX, a); minY = Math.min(minY, b); maxY = Math.max(maxY, b); });
  const fit = s.fit || 0.76;
  const sc = Math.min((w * fit) / (maxX - minX), (h * fit) / (maxY - minY));
  const ox = w / 2 - ((minX + maxX) / 2) * sc;
  const oy = h * 0.48 - ((minY + maxY) / 2) * sc;
  const P = (x, y, z) => { const [a, b] = iso(x, y, z); return [ox + a * sc, oy + b * sc]; };

  if (site) {
    const pts = siteCorners.map(([x, y]) => P(x, y, 0));
    fillPoly(ctx, pts, null, C.ink, 0.6);
    ctx.save(); ctx.globalAlpha = 0.14;
    const step = s.grid || 6;
    for (let gx = site[0] + step; gx < site[2]; gx += step) { const a = P(gx, site[1], 0), b = P(gx, site[3], 0); line(ctx, a[0], a[1], b[0], b[1], C.ink, 0.5); }
    for (let gy = site[1] + step; gy < site[3]; gy += step) { const a = P(site[0], gy, 0), b = P(site[2], gy, 0); line(ctx, a[0], a[1], b[0], b[1], C.ink, 0.5); }
    ctx.restore();
  }

  const shadowPath = () => shadows.forEach((sh) => poly(ctx, sh.map(([x, y]) => P(x, y, 0))));
  ctx.save(); ctx.beginPath(); shadowPath(); ctx.fillStyle = 'rgba(20,20,19,0.13)'; ctx.fill('nonzero'); ctx.restore();
  hatch(ctx, w, h, shadowPath, { gap: 3.5, alpha: 0.3, lw: 0.45 });

  const sorted = boxes.slice().sort((a, b) =>
    (a.x + a.w / 2 + a.y + a.d / 2 + a.z * 0.6) - (b.x + b.w / 2 + b.y + b.d / 2 + b.z * 0.6));

  for (const b of sorted) {
    const { x, y, z, d } = b; const bw = b.w, bh = b.h;
    const top = [P(x, y, z + bh), P(x + bw, y, z + bh), P(x + bw, y + d, z + bh), P(x, y + d, z + bh)];
    const right = [P(x + bw, y, z), P(x + bw, y + d, z), P(x + bw, y + d, z + bh), P(x + bw, y, z + bh)];
    const left = [P(x, y + d, z), P(x + bw, y + d, z), P(x + bw, y + d, z + bh), P(x, y + d, z + bh)];
    const glass = b.tone === 'glass';
    const brick = b.tone === 'brick';
    fillPoly(ctx, left, glass ? C.deep : brick ? '#8f8b82' : C.dark);
    fillPoly(ctx, right, glass ? C.glass2 : brick ? C.brick : C.mid);
    fillPoly(ctx, top, C.light);

    const fh = b.floor || 3.2;
    const n = Math.max(1, Math.round(bh / fh));
    if (glass) {
      ctx.save(); ctx.globalAlpha = 0.22;
      for (let m = 1.8; m < bw; m += 1.8) { const a = P(x + m, y + d, z), c = P(x + m, y + d, z + bh); line(ctx, a[0], a[1], c[0], c[1], C.light, 0.5); }
      for (let m = 1.8; m < d; m += 1.8) { const a = P(x + bw, y + m, z), c = P(x + bw, y + m, z + bh); line(ctx, a[0], a[1], c[0], c[1], C.light, 0.5); }
      ctx.restore();
      for (let i = 0; i <= n; i++) {
        const zz = z + (i * bh) / n;
        const z0 = Math.max(z, zz - 0.28), z1 = Math.min(z + bh, zz + 0.28);
        fillPoly(ctx, [P(x, y + d, z0), P(x + bw, y + d, z0), P(x + bw, y + d, z1), P(x, y + d, z1)], C.mid);
        fillPoly(ctx, [P(x + bw, y, z0), P(x + bw, y + d, z0), P(x + bw, y + d, z1), P(x + bw, y, z1)], C.light);
      }
    } else {
      for (let i = 1; i < n; i++) {
        const zz = z + (i * bh) / n;
        let a = P(x, y + d, zz), c = P(x + bw, y + d, zz); line(ctx, a[0], a[1], c[0], c[1], C.ink, 0.5, 0.3);
        a = P(x + bw, y, zz); c = P(x + bw, y + d, zz); line(ctx, a[0], a[1], c[0], c[1], C.ink, 0.5, 0.3);
      }
      const joint = brick ? 1.2 : 2.4;
      for (let m = joint; m < bw; m += joint) { const a = P(x + m, y + d, z), c = P(x + m, y + d, z + bh); line(ctx, a[0], a[1], c[0], c[1], C.ink, 0.4, 0.1); }
      for (let m = joint; m < d; m += joint) { const a = P(x + bw, y + m, z), c = P(x + bw, y + m, z + bh); line(ctx, a[0], a[1], c[0], c[1], C.ink, 0.4, 0.1); }
    }
    fillPoly(ctx, left, null, C.ink, 0.8);
    fillPoly(ctx, right, null, C.ink, 0.8);
    fillPoly(ctx, top, null, C.ink, 0.8);
  }

  if (s.figure) { const p = P(s.figure[0], s.figure[1], 0); figure(ctx, p[0], p[1], sc); }
}

/* ---------- elevation ---------- */
function elevItem(ctx, it, X, Y, sc) {
  const base = it.base || 0;
  const x0 = X(it.x), x1 = X(it.x + it.w), y0 = Y(base), y1 = Y(base + it.h);
  const fill = TONE[it.tone] || C.mid;
  if (it.type === 'gable') {
    const pts = [[x0, y0], [x0, y1], [X(it.x + it.w / 2), Y(base + it.ridge)], [x1, y1], [x1, y0]];
    fillPoly(ctx, pts, fill);
  } else {
    ctx.fillStyle = fill; ctx.fillRect(x0, y1, x1 - x0, y0 - y1);
  }
  ctx.save();
  ctx.beginPath();
  if (it.type === 'gable') poly(ctx, [[x0, y0], [x0, y1], [X(it.x + it.w / 2), Y(base + it.ridge)], [x1, y1], [x1, y0]]);
  else ctx.rect(x0, y1, x1 - x0, y0 - y1);
  ctx.clip();

  if (it.tone === 'brick') {
    const step = sc * 0.3 > 2 ? 0.3 : 0.9;
    const top = base + (it.ridge || it.h);
    for (let yy = base + step; yy < top; yy += step) line(ctx, x0, Y(yy), x1, Y(yy), C.ink, 0.4, 0.13);
  }
  if (it.fins) {
    for (let fx = it.x + it.fins / 2; fx < it.x + it.w; fx += it.fins) {
      const fw = Math.max(1, 0.32 * sc);
      ctx.fillStyle = C.light; ctx.fillRect(X(fx) - fw / 2, y1, fw, y0 - y1);
    }
  }
  if (it.floor && it.tone !== 'glass') {
    for (let yy = base + it.floor; yy < base + it.h - 0.1; yy += it.floor) line(ctx, x0, Y(yy), x1, Y(yy), C.ink, 0.5, 0.3);
  }
  if (it.tone === 'glass') {
    ctx.save(); ctx.globalAlpha = 0.22;
    for (let mx = it.x + 1.8; mx < it.x + it.w; mx += 1.8) line(ctx, X(mx), y1, X(mx), y0, C.light, 0.5);
    ctx.restore();
    const fh = it.floor || 3.2;
    const n = Math.max(1, Math.round(it.h / fh));
    for (let i = 0; i <= n; i++) {
      const yy = base + (i * it.h) / n;
      const a = Math.max(base, yy - 0.3), b = Math.min(base + it.h, yy + 0.3);
      ctx.fillStyle = C.light; ctx.fillRect(x0, Y(b), x1 - x0, Y(a) - Y(b));
    }
  }
  if (it.windows) {
    const wn = it.windows;
    const cols = wn.cols || Math.max(1, Math.floor(it.w / (wn.w + (wn.gap || 1.6))));
    for (const sill of wn.rows) {
      for (let c = 0; c < cols; c++) {
        const cx = it.x + (it.w * (c + 1)) / (cols + 1);
        ctx.fillStyle = C.deep;
        ctx.fillRect(X(cx - wn.w / 2), Y(base + sill + wn.h), wn.w * sc, wn.h * sc);
      }
    }
  }
  if (it.door) {
    ctx.fillStyle = C.ink;
    const dx = it.x + it.w * (it.door.at ?? 0.25);
    ctx.fillRect(X(dx - it.door.w / 2), Y(base + it.door.h), it.door.w * sc, it.door.h * sc);
  }
  ctx.restore();

  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.8;
  ctx.beginPath();
  if (it.type === 'gable') poly(ctx, [[x0, y0], [x0, y1], [X(it.x + it.w / 2), Y(base + it.ridge)], [x1, y1], [x1, y0]]);
  else ctx.rect(x0, y1, x1 - x0, y0 - y1);
  ctx.stroke();
}

function drawElevation(ctx, w, h, s) {
  const W = s.width, H = s.height, water = !!s.water;
  const sc = Math.min((w * 0.82) / W, (h * (water ? 0.4 : 0.58)) / H);
  const gy = water ? h * 0.56 : h * 0.72;
  const ox = (w - W * sc) / 2;
  const X = (x) => ox + x * sc, Y = (y) => gy - y * sc;

  if (s.sun) {
    ctx.beginPath(); ctx.arc(X(s.sun[0]), Y(s.sun[1]), s.sun[2] * sc, 0, Math.PI * 2);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 0.7; ctx.stroke();
  }
  const draw = () => s.items.forEach((it) => elevItem(ctx, it, X, Y, sc));
  draw();

  if (water) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, gy, w, h - gy); ctx.clip();
    ctx.translate(0, gy * 2); ctx.scale(1, -1);
    ctx.globalAlpha = 0.32; draw();
    ctx.restore();
    ctx.fillStyle = C.paper;
    for (let yy = gy + 2; yy < h; yy += 3) ctx.fillRect(0, yy, w, 1.3);
    for (let k = 0; k < 7; k++) {
      const yy = gy + 8 + k * ((h - gy) / 8);
      line(ctx, X(W * 0.1 + k * 3), yy, X(W * 0.1 + k * 3 + W * 0.35), yy, C.ink, 0.5, 0.25);
    }
  } else {
    hatch(ctx, w, h, () => ctx.rect(0, gy, w, Math.min(h - gy, 14 * sc + 10)), { gap: 5, alpha: 0.25 });
  }
  line(ctx, 0, gy, w, gy, C.ink, 1.2);
  if (s.figure) figure(ctx, X(s.figure[0]), gy, sc);
}

/* ---------- section ---------- */
function drawSection(ctx, w, h, s) {
  const W = s.width, H = s.height, D = s.depth || 4;
  const sc = Math.min((w * 0.84) / W, (h * 0.68) / (H + D));
  const ox = (w - W * sc) / 2;
  const gy = h * 0.48 + ((H - D) / 2) * sc;
  const X = (x) => ox + x * sc, Y = (y) => gy - y * sc;
  const toPx = (pts) => pts.map(([x, y]) => [X(x), Y(y)]);

  hatch(ctx, w, h, () => ctx.rect(0, gy, w, Y(-D) - gy + 6), { gap: 5, alpha: 0.26 });
  (s.voids || []).forEach((p) => fillPoly(ctx, toPx(p), C.paper));
  (s.beyond || []).forEach((pl) => {
    ctx.save(); ctx.globalAlpha = 0.4; ctx.strokeStyle = C.ink; ctx.lineWidth = 0.55;
    ctx.beginPath(); toPx(pl).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); ctx.restore();
  });
  (s.hatch || []).forEach((p) => {
    const px = toPx(p);
    fillPoly(ctx, px, C.light);
    hatch(ctx, w, h, () => poly(ctx, px), { gap: 2.6, dir: -1, alpha: 0.55, lw: 0.45 });
    fillPoly(ctx, px, null, C.ink, 0.7);
  });
  (s.poche || []).forEach((p) => fillPoly(ctx, toPx(p), C.ink));
  (s.strokes || []).forEach((st) => {
    ctx.save(); ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(0.6, st.lw * sc); ctx.lineJoin = 'miter'; ctx.lineCap = 'square';
    ctx.beginPath(); toPx(st.pts).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); ctx.restore();
  });
  line(ctx, 0, gy, w, gy, C.ink, 1.1);

  ctx.save();
  ctx.font = `500 ${Math.max(8, Math.min(10, w / 70))}px ${MONO}`;
  ctx.fillStyle = C.ink; ctx.textBaseline = 'middle';
  (s.levels || []).forEach((lv) => {
    const yy = Y(lv), xx = X(W) + 8;
    fillPoly(ctx, [[xx, yy], [xx + 6, yy - 4], [xx + 6, yy + 4]], C.ink);
    ctx.fillText((lv >= 0 ? '+' : '') + lv.toFixed(2), xx + 10, yy);
  });
  ctx.restore();
  if (s.figure) figure(ctx, X(s.figure[0]), Y(s.figure[1] || 0), sc);
}

/* ---------- plan ---------- */
function drawPlan(ctx, w, h, s) {
  const W = s.width, H = s.height;
  const sc = Math.min((w * 0.8) / W, (h * 0.66) / H);
  const ox = (w - W * sc) / 2, oy = (h - H * sc) / 2 - h * 0.03;
  const X = (x) => ox + x * sc, Y = (y) => oy + y * sc;

  (s.fills || []).forEach((f) => { ctx.fillStyle = TONE[f.tone] || C.light; ctx.fillRect(X(f.r[0]), Y(f.r[1]), f.r[2] * sc, f.r[3] * sc); });
  (s.hatch || []).forEach((r) => hatch(ctx, w, h, () => ctx.rect(X(r[0]), Y(r[1]), r[2] * sc, r[3] * sc), { gap: 3, alpha: 0.4, lw: 0.45 }));
  if (s.columns) {
    const c = s.columns; ctx.fillStyle = C.ink;
    for (let i = 0; i < c.nx; i++) for (let j = 0; j < c.ny; j++) {
      const cs = Math.max(2, 0.45 * sc);
      ctx.fillRect(X(c.x0 + i * c.dx) - cs / 2, Y(c.y0 + j * c.dy) - cs / 2, cs, cs);
    }
  }
  (s.stairs || []).forEach(([x, y, sw, sh, n]) => {
    ctx.save(); ctx.strokeStyle = C.ink; ctx.lineWidth = 0.5;
    ctx.strokeRect(X(x), Y(y), sw * sc, sh * sc);
    for (let i = 1; i < n; i++) { const yy = Y(y + (sh * i) / n); ctx.beginPath(); ctx.moveTo(X(x), yy); ctx.lineTo(X(x + sw), yy); ctx.stroke(); }
    ctx.restore();
  });
  ctx.save(); ctx.strokeStyle = C.ink; ctx.lineCap = 'square';
  (s.walls || []).forEach(([x1, y1, x2, y2, t]) => {
    ctx.lineWidth = Math.max(1, t * sc);
    ctx.beginPath(); ctx.moveTo(X(x1), Y(y1)); ctx.lineTo(X(x2), Y(y2)); ctx.stroke();
  });
  (s.rings || []).forEach(([cx, cy, r, t]) => {
    ctx.lineWidth = Math.max(1, t * sc);
    ctx.beginPath(); ctx.arc(X(cx), Y(cy), r * sc, 0, Math.PI * 2); ctx.stroke();
  });
  ctx.restore();
  (s.doors || []).forEach(([x, y, r, a0]) => {
    ctx.save(); ctx.strokeStyle = C.ink; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.arc(X(x), Y(y), r * sc, a0, a0 + Math.PI / 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(X(x), Y(y)); ctx.lineTo(X(x) + Math.cos(a0 + Math.PI / 2) * r * sc, Y(y) + Math.sin(a0 + Math.PI / 2) * r * sc); ctx.stroke();
    ctx.restore();
  });
  if (s.entry) {
    const [ex, ey] = s.entry; const px = X(ex), py = Y(ey); const k = Math.max(5, sc * 1.2);
    fillPoly(ctx, [[px, py - k], [px - k * 0.7, py + k * 0.4], [px + k * 0.7, py + k * 0.4]], C.accent);
  }
  const nx = w - Math.max(26, w * 0.07), ny = Math.max(26, h * 0.09), nr = Math.max(8, w * 0.018);
  ctx.save(); ctx.strokeStyle = C.ink; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.arc(nx, ny, nr, 0, Math.PI * 2); ctx.stroke();
  fillPoly(ctx, [[nx, ny - nr], [nx - nr * 0.35, ny + nr * 0.5], [nx, ny + nr * 0.2]], C.ink);
  ctx.restore();
}

/* ---------- frame ---------- */
function drawFrame(ctx, w, h, s) {
  const m = Math.max(10, Math.min(w, h) * 0.045);
  const fs = Math.max(8, Math.min(11, w / 60));
  ctx.save();
  ctx.fillStyle = C.ink; ctx.globalAlpha = 0.9;
  ctx.font = `500 ${fs}px ${MONO}`;
  ctx.textBaseline = 'alphabetic';
  if (s.caption) ctx.fillText(s.caption.toUpperCase(), m, h - m);
  ctx.textAlign = 'right';
  ctx.fillText(s.scale || '1:500', w - m, h - m);
  ctx.textAlign = 'left';
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.7;
  const t = 7, i = m * 0.5;
  ctx.beginPath();
  ctx.moveTo(i, i + t); ctx.lineTo(i, i); ctx.lineTo(i + t, i);
  ctx.moveTo(w - i - t, i); ctx.lineTo(w - i, i); ctx.lineTo(w - i, i + t);
  ctx.moveTo(i, h - i - t); ctx.lineTo(i, h - i); ctx.lineTo(i + t, h - i);
  ctx.moveTo(w - i - t, h - i); ctx.lineTo(w - i, h - i); ctx.lineTo(w - i, h - i - t);
  ctx.stroke();
  ctx.restore();
}

const KINDS = { axo: drawAxo, elevation: drawElevation, section: drawSection, plan: drawPlan };
