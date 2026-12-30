// Общие инструменты для карт, которые строятся кодом: текстуры на canvas, накопитель геометрии, стены, навесы, пальмы.
import * as THREE from 'three';

// ---------- служебное ----------
export function rng(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const rgb = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
export function cnv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
export function mkTex(c, color = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
// мягкое пятно (повторяется через края — текстура бесшовная)
export function soft(x, W, H, cx, cy, rad, [r, g, b], a) {
  for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) {
    const px = cx + dx, py = cy + dy;
    if (px + rad < 0 || px - rad > W || py + rad < 0 || py - rad > H) continue;
    const gr = x.createRadialGradient(px, py, 0, px, py, rad);
    gr.addColorStop(0, rgb(r, g, b, a)); gr.addColorStop(1, rgb(r, g, b, 0));
    x.fillStyle = gr; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
}
export function grain(x, W, H, R, amt) {
  const d = x.getImageData(0, 0, W, H), a = d.data;
  for (let i = 0; i < a.length; i += 4) { if (!a[i + 3]) continue; const n = (R() - 0.5) * amt; a[i] += n; a[i + 1] += n; a[i + 2] += n; }
  x.putImageData(d, 0, 0);
}
export function blotches(x, W, H, R, n, r0, r1, light, dark, a0, a1) {
  for (let i = 0; i < n; i++) soft(x, W, H, R() * W, R() * H, W * (r0 + R() * (r1 - r0)), R() < 0.5 ? light : dark, a0 + R() * (a1 - a0));
}

// ---------- текстуры ----------
export function plaster(N, R, [r, g, b]) {
  const [c, x] = cnv(N, N);
  x.fillStyle = rgb(r, g, b); x.fillRect(0, 0, N, N);
  blotches(x, N, N, R, 26, 0.08, 0.26, [255, 250, 236], [128, 100, 72], 0.05, 0.12);
  blotches(x, N, N, R, 110, 0.012, 0.05, [255, 246, 228], [112, 90, 66], 0.05, 0.11);
  // отбитая штукатурка: под ней кирпич
  for (let k = 0; k < 1; k++) {
    const cx = N * (0.2 + R() * 0.6), cy = N * (0.2 + R() * 0.6), rad = N * (0.025 + R() * 0.03);
    const pts = []; for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2, rr = rad * (0.55 + R() * 0.55); pts.push([cx + Math.cos(a) * rr * 1.6, cy + Math.sin(a) * rr]); }
    const poly = (grow) => { x.beginPath(); pts.forEach(([px, py], i) => { const qx = cx + (px - cx) * grow, qy = cy + (py - cy) * grow; i ? x.lineTo(qx, qy) : x.moveTo(qx, qy); }); x.closePath(); };
    poly(1.12); x.fillStyle = 'rgba(255,248,232,0.35)'; x.fill();    // светлая кромка
    poly(1); x.fillStyle = '#5b4535'; x.fill();                         // раствор
    x.save(); poly(1); x.clip();
    const bh = N / 42, bw = bh * 2.3;
    for (let yy = cy - rad * 1.3, row = 0; yy < cy + rad * 1.3; yy += bh, row++) {
      for (let xx = cx - rad * 1.9 - (row & 1) * bw / 2; xx < cx + rad * 1.9; xx += bw) {
        const v = 0.8 + R() * 0.25; x.fillStyle = rgb(176 * v, 132 * v, 96 * v); x.fillRect(xx + 1, yy + 1, bw - 2, bh - 2);
      }
    }
    x.restore();
  }
  // трещины
  x.lineWidth = Math.max(1, N / 512);
  for (let k = 0; k < 5; k++) {
    let px = N * (0.15 + R() * 0.7), py = N * (0.15 + R() * 0.7), a = R() * 6.28;
    x.strokeStyle = 'rgba(76,58,42,0.42)'; x.beginPath(); x.moveTo(px, py);
    for (let i = 0; i < 14; i++) { a += (R() - 0.5) * 1.1; px += Math.cos(a) * N * 0.011; py += Math.sin(a) * N * 0.011; x.lineTo(px, py); }
    x.stroke();
  }
  // подтёки сверху вниз
  for (let k = 0; k < 9; k++) {
    const sx = R() * N, w = N * (0.004 + R() * 0.01), len = N * (0.1 + R() * 0.3), sy = R() * N;
    const gr = x.createLinearGradient(0, sy, 0, sy + len); gr.addColorStop(0, 'rgba(90,70,50,0.12)'); gr.addColorStop(1, 'rgba(90,70,50,0)');
    x.fillStyle = gr; x.fillRect(sx, sy, w, len); if (sy + len > N) x.fillRect(sx, sy - N, w, len);
  }
  for (let i = 0; i < N * 1.6; i++) { x.fillStyle = `rgba(64,48,32,${0.07 + R() * 0.12})`; const s = 0.6 + R() * 1.3; x.fillRect(R() * N, R() * N, s, s); }
  grain(x, N, N, R, 14);
  return c;
}

export function pavers(N, R) {
  const [c, x] = cnv(N, N), [hc, h] = cnv(N, N);
  x.fillStyle = '#72644f'; x.fillRect(0, 0, N, N);
  h.fillStyle = '#000'; h.fillRect(0, 0, N, N);
  const rows = 8, rh = N / rows, gap = Math.max(2, N / 150);
  for (let r = 0; r < rows; r++) {
    const ws = []; let sum = 0;
    while (sum < N - rh * 1.2) { const w = rh * (1.15 + R() * 1.1); ws.push(w); sum += w; }
    const k = N / sum; let px = R() * rh * 1.5;
    for (const w0 of ws) {
      const w = w0 * k, v = 0.84 + R() * 0.24, warm = R() * 16;
      for (const dx of [-N, 0]) {
        const X = px + dx; if (X > N || X + w < 0) continue;
        const x0 = X + gap / 2, y0 = r * rh + gap / 2, ww = w - gap, hh = rh - gap;
        x.fillStyle = rgb(198 * v + warm, 180 * v + warm * 0.6, 152 * v); x.beginPath(); x.roundRect(x0, y0, ww, hh, gap * 1.6); x.fill();
        x.fillStyle = 'rgba(255,255,255,0.10)'; x.fillRect(x0 + gap, y0, ww - gap * 2, gap);
        x.fillStyle = 'rgba(0,0,0,0.13)'; x.fillRect(x0 + gap, y0 + hh - gap, ww - gap * 2, gap);
        h.fillStyle = '#9a9a9a'; h.beginPath(); h.roundRect(x0, y0, ww, hh, gap * 1.6); h.fill();
        h.fillStyle = '#fff'; h.beginPath(); h.roundRect(x0 + gap * 1.2, y0 + gap * 1.2, ww - gap * 2.4, hh - gap * 2.4, gap); h.fill();
      }
      px += w;
    }
  }
  blotches(x, N, N, R, 70, 0.02, 0.09, [250, 240, 220], [84, 70, 56], 0.05, 0.1);
  for (let i = 0; i < N * 0.8; i++) { x.fillStyle = `rgba(60,50,40,${0.1 + R() * 0.15})`; x.fillRect(R() * N, R() * N, 1 + R() * 1.5, 1 + R() * 1.5); }
  grain(x, N, N, R, 16);
  const [bc, b] = cnv(N, N); b.filter = `blur(${Math.max(1, N / 400)}px)`; b.drawImage(hc, 0, 0);
  return { c, h: bc };
}
// карта нормалей из карты высот (бесшовно)
export function normalMap(hc, k) {
  const W = hc.width, H = hc.height, src = hc.getContext('2d').getImageData(0, 0, W, H).data;
  const [c, x] = cnv(W, H), out = x.createImageData(W, H), o = out.data;
  const hv = (px, py) => src[((((py + H) % H) * W) + ((px + W) % W)) * 4] / 255;
  for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) {
    const nx = -(hv(X + 1, y) - hv(X - 1, y)) * k, ny = (hv(X, y + 1) - hv(X, y - 1)) * k, l = Math.hypot(nx, ny, 1), i = (y * W + X) * 4;
    o[i] = (nx / l * 0.5 + 0.5) * 255; o[i + 1] = (ny / l * 0.5 + 0.5) * 255; o[i + 2] = (1 / l * 0.5 + 0.5) * 255; o[i + 3] = 255;
  }
  x.putImageData(out, 0, 0);
  return c;
}

export function sand(N, R) {
  const [c, x] = cnv(N, N);
  x.fillStyle = '#d4bb90'; x.fillRect(0, 0, N, N);
  blotches(x, N, N, R, 46, 0.05, 0.22, [242, 226, 192], [168, 138, 98], 0.08, 0.16);
  // рябь от ветра: волнистые полосы (по горизонтали период = ширине — текстура повторяется)
  const lines = 24;
  for (let k = 0; k < lines; k++) {
    const y0 = (k + R() * 0.4) * N / lines, ph = R() * 6.28, amp = N * (0.006 + R() * 0.01), m = 1 + (R() * 3 | 0);
    for (const dy of [-N, 0, N]) for (const [off, col] of [[0, 'rgba(255,246,222,0.24)'], [N * 0.007, 'rgba(118,90,58,0.17)']]) {
      x.strokeStyle = col; x.lineWidth = N * 0.0045; x.beginPath();
      for (let px = 0; px <= N; px += N / 64) {
        const py = y0 + dy + off + Math.sin(px / N * 6.2832 * m + ph) * amp + Math.sin(px / N * 6.2832 * (m + 2) + ph * 2) * amp * 0.4;
        px ? x.lineTo(px, py) : x.moveTo(px, py);
      }
      x.stroke();
    }
  }
  for (let i = 0; i < N * 0.7; i++) { const v = R(); x.fillStyle = rgb(110 + v * 70, 92 + v * 60, 70 + v * 40, 0.55); x.beginPath(); x.arc(R() * N, R() * N, (0.6 + R() * 1.6) * N / 1024, 0, 7); x.fill(); }
  grain(x, N, N, R, 22);
  return c;
}

export function trimStone(N, R) {
  const [c, x] = cnv(N, N);
  x.fillStyle = '#d2c09e'; x.fillRect(0, 0, N, N);
  blotches(x, N, N, R, 40, 0.04, 0.2, [250, 242, 224], [120, 98, 74], 0.06, 0.12);
  x.strokeStyle = 'rgba(96,76,56,0.38)'; x.lineWidth = Math.max(1, N / 180);
  for (let r = 0; r < 4; r++) {
    const y = r * N / 4; x.beginPath(); x.moveTo(0, y); x.lineTo(N, y); x.stroke();
    const off = (r & 1) * N / 4;
    for (let k = 0; k < 2; k++) { const px = off + k * N / 2; x.beginPath(); x.moveTo(px, y); x.lineTo(px, y + N / 4); x.stroke(); }
  }
  for (let i = 0; i < N; i++) { x.fillStyle = `rgba(70,55,40,${0.06 + R() * 0.12})`; x.fillRect(R() * N, R() * N, 1.2, 1.2); }
  grain(x, N, N, R, 12);
  return c;
}

export function crateTex(N, R) {
  const [c, x] = cnv(N, N);
  const n = 5, ph = N / n;
  for (let k = 0; k < n; k++) {
    const v = 0.82 + R() * 0.26; x.fillStyle = rgb(152 * v, 106 * v, 62 * v); x.fillRect(0, k * ph, N, ph);
    for (let s = 0; s < 16; s++) {
      x.strokeStyle = `rgba(72,46,24,${0.08 + R() * 0.16})`; x.lineWidth = 1; x.beginPath();
      const y = k * ph + R() * ph; x.moveTo(0, y); x.bezierCurveTo(N * 0.3, y + (R() - 0.5) * 6, N * 0.6, y + (R() - 0.5) * 6, N, y + (R() - 0.5) * 4); x.stroke();
    }
    x.fillStyle = 'rgba(40,24,12,0.7)'; x.fillRect(0, k * ph, N, Math.max(1.5, N / 110));
  }
  const fw = N * 0.12;
  x.save(); x.beginPath(); x.rect(fw, fw, N - fw * 2, N - fw * 2); x.clip();
  x.translate(N / 2, N / 2); x.rotate(-Math.PI / 4); x.fillStyle = '#a87648'; x.fillRect(-N * 0.75, -fw / 2, N * 1.5, fw);
  x.strokeStyle = 'rgba(40,24,12,0.55)'; x.lineWidth = Math.max(1.5, N / 128); x.strokeRect(-N * 0.75, -fw / 2, N * 1.5, fw);
  x.restore();
  x.fillStyle = '#ad7a4b';
  x.fillRect(0, 0, N, fw); x.fillRect(0, N - fw, N, fw); x.fillRect(0, 0, fw, N); x.fillRect(N - fw, 0, fw, N);
  x.strokeStyle = 'rgba(40,24,12,0.6)'; x.lineWidth = Math.max(1.5, N / 110); x.strokeRect(fw, fw, N - fw * 2, N - fw * 2); x.strokeRect(1, 1, N - 2, N - 2);
  x.fillStyle = 'rgba(46,42,38,0.9)';
  for (const [a, b] of [[0.06, 0.06], [0.94, 0.06], [0.06, 0.94], [0.94, 0.94], [0.5, 0.06], [0.5, 0.94]]) { x.beginPath(); x.arc(a * N, b * N, N * 0.012, 0, 7); x.fill(); }
  grain(x, N, N, R, 18);
  return c;
}

export function planks(N, R) {
  const [c, x] = cnv(N, N);
  const n = 4, pw = N / n;
  for (let k = 0; k < n; k++) {
    const v = 0.72 + R() * 0.32; x.fillStyle = rgb(120 * v, 84 * v, 54 * v); x.fillRect(k * pw, 0, pw, N);
    for (let s = 0; s < 20; s++) {
      x.strokeStyle = `rgba(48,30,16,${0.08 + R() * 0.16})`; x.lineWidth = 1; x.beginPath();
      const px = k * pw + R() * pw; x.moveTo(px, 0); x.bezierCurveTo(px + (R() - 0.5) * 6, N * 0.3, px + (R() - 0.5) * 6, N * 0.7, px, N); x.stroke();
    }
    x.fillStyle = 'rgba(28,16,8,0.75)'; x.fillRect(k * pw, 0, Math.max(1.5, N / 110), N);
  }
  grain(x, N, N, R, 16);
  return c;
}

// окна и двери: атлас 2×2, рисунок в своём прямоугольнике клетки (доли клетки), остальное прозрачно
export const DECALS = {
  arch: { cell: [0, 0], r: [0.19, 0.04, 0.81, 0.96], size: [0.95, 1.46] },
  grille: { cell: [1, 0], r: [0.16, 0.1, 0.84, 0.9], size: [1.0, 1.18] },
  door: { cell: [0, 1], r: [0.2, 0.02, 0.8, 0.98], size: [1.5, 2.4] },
  lattice: { cell: [1, 1], r: [0.18, 0.08, 0.82, 0.92], size: [0.9, 1.18] },
};
export function decalUV(d) {
  const [cx, cy] = d.cell, r = d.r;
  return [(cx + r[0]) / 2, 1 - (cy + r[3]) / 2, (cx + r[2]) / 2, 1 - (cy + r[1]) / 2];
}
export function atlas(N, R) {
  const [c, x] = cnv(N, N), C = N / 2;
  const rect = (d) => { const [cx, cy] = d.cell; return [cx * C + d.r[0] * C, cy * C + d.r[1] * C, (d.r[2] - d.r[0]) * C, (d.r[3] - d.r[1]) * C]; };
  const arch = (X, Y, W, H) => { x.beginPath(); x.moveTo(X, Y + H); x.lineTo(X, Y + W / 2); x.arc(X + W / 2, Y + W / 2, W / 2, Math.PI, 0); x.lineTo(X + W, Y + H); x.closePath(); };
  const stone = '#dccaa8', dark = '#221b16';
  // 1) арочное окно со ставнями
  {
    const [X, Y, W, H] = rect(DECALS.arch), f = W * 0.11;
    arch(X, Y, W, H); x.fillStyle = stone; x.fill();
    x.strokeStyle = 'rgba(90,70,50,0.5)'; x.lineWidth = 2; x.stroke();
    arch(X + f, Y + f, W - f * 2, H - f * 2.3); x.fillStyle = dark; x.fill();
    x.save(); arch(X + f, Y + f, W - f * 2, H - f * 2.3); x.clip();
    const ix = X + f, iy = Y + f, iw = W - f * 2, ih = H - f * 2.3;
    for (const s of [0, 1]) {
      const sx = ix + s * iw * 0.53, sw = iw * 0.44;
      x.fillStyle = '#70805a'; x.fillRect(sx, iy, sw, ih);
      for (let yy = iy + ih * 0.1; yy < iy + ih; yy += ih / 15) { x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(sx + sw * 0.1, yy, sw * 0.8, Math.max(1, ih / 45)); x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(sx + sw * 0.1, yy + ih / 45, sw * 0.8, Math.max(1, ih / 90)); }
      x.strokeStyle = 'rgba(0,0,0,0.45)'; x.lineWidth = 2; x.strokeRect(sx + 1, iy + 1, sw - 2, ih - 2);
    }
    x.restore();
    x.fillStyle = '#e6d8ba'; x.fillRect(X - 1, Y + H - f * 1.3, W + 2, f * 1.3);
    x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(X + f, Y + H - f * 1.3 - 2, W - f * 2, 2);
  }
  // 2) прямоугольное окно с решёткой
  {
    const [X, Y, W, H] = rect(DECALS.grille), f = W * 0.1;
    x.fillStyle = stone; x.fillRect(X, Y, W, H);
    x.fillStyle = dark; x.fillRect(X + f, Y + f, W - f * 2, H - f * 2.2);
    const g = x.createLinearGradient(X + f, 0, X + W * 0.55, 0); g.addColorStop(0, 'rgba(150,60,40,0.85)'); g.addColorStop(1, 'rgba(150,60,40,0)');
    x.fillStyle = g; x.fillRect(X + f, Y + f, W * 0.45, H - f * 2.2);
    x.fillStyle = '#2e2a26';
    for (let k = 1; k < 5; k++) x.fillRect(X + f + (W - f * 2) * k / 5 - 2, Y + f, 4, H - f * 2.2);
    x.fillRect(X + f, Y + f + (H - f * 2.2) * 0.45, W - f * 2, 4);
    x.fillStyle = '#e6d8ba'; x.fillRect(X - 1, Y + H - f * 1.2, W + 2, f * 1.2);
    x.strokeStyle = 'rgba(90,70,50,0.5)'; x.lineWidth = 2; x.strokeRect(X + 1, Y + 1, W - 2, H - 2);
  }
  // 3) арочная деревянная дверь
  {
    const [X, Y, W, H] = rect(DECALS.door), f = W * 0.09;
    arch(X, Y, W, H); x.fillStyle = stone; x.fill();
    x.save(); arch(X + f, Y + f, W - f * 2, H - f); x.clip();
    const ix = X + f, iw = W - f * 2;
    for (let k = 0; k < 6; k++) { const v = 0.75 + R() * 0.3; x.fillStyle = rgb(112 * v, 72 * v, 42 * v); x.fillRect(ix + iw * k / 6, Y, iw / 6 + 1, H); x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(ix + iw * k / 6, Y, 2, H); }
    x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(ix + iw / 2 - 2, Y, 4, H);
    x.fillStyle = '#3a3430';
    for (const yy of [0.32, 0.62, 0.9]) x.fillRect(ix, Y + H * yy, iw, Math.max(3, H / 70));
    for (let yy = 0.25; yy < 0.95; yy += 0.12) for (let xx = 0.1; xx < 1; xx += 0.2) { x.beginPath(); x.arc(ix + iw * xx, Y + H * yy, Math.max(1.5, W / 110), 0, 7); x.fill(); }
    x.strokeStyle = '#2b2622'; x.lineWidth = Math.max(2, W / 60);
    for (const s of [-1, 1]) { x.beginPath(); x.arc(ix + iw / 2 + s * iw * 0.09, Y + H * 0.58, W * 0.035, 0, 7); x.stroke(); }
    x.restore();
    x.strokeStyle = 'rgba(80,60,40,0.55)'; x.lineWidth = 2; arch(X + f, Y + f, W - f * 2, H - f); x.stroke();
  }
  // 4) окно с деревянной решёткой
  {
    const [X, Y, W, H] = rect(DECALS.lattice), f = W * 0.1;
    x.fillStyle = '#7a5434'; x.fillRect(X, Y, W, H);
    x.fillStyle = dark; x.fillRect(X + f, Y + f, W - f * 2, H - f * 2);
    x.save(); x.beginPath(); x.rect(X + f, Y + f, W - f * 2, H - f * 2); x.clip();
    x.strokeStyle = '#8a6240'; x.lineWidth = Math.max(2, W / 30);
    const s = W / 7;
    for (let k = -10; k < 20; k++) { x.beginPath(); x.moveTo(X + k * s, Y); x.lineTo(X + k * s + H, Y + H); x.stroke(); x.beginPath(); x.moveTo(X + k * s, Y + H); x.lineTo(X + k * s + H, Y); x.stroke(); }
    x.restore();
    x.strokeStyle = 'rgba(0,0,0,0.45)'; x.lineWidth = 2; x.strokeRect(X + f, Y + f, W - f * 2, H - f * 2);
    x.fillStyle = '#e6d8ba'; x.fillRect(X - 1, Y + H - f, W + 2, f);
  }
  return c;
}

export function fabric(W, H, R) {
  const [c, x] = cnv(W, H), n = 10;
  const pal = [['#b2452f', '#e7d7b5'], ['#c08a2e', '#3f6e5a']];
  for (let half = 0; half < 2; half++) for (let k = 0; k < n; k++) { x.fillStyle = pal[half][k & 1]; x.fillRect(half * W / 2 + k * W / 2 / n, 0, W / 2 / n + 1, H); }
  for (let k = 0; k < 6; k++) { const g = x.createLinearGradient(0, k * H / 6, 0, (k + 1) * H / 6); g.addColorStop(0, 'rgba(0,0,0,0.12)'); g.addColorStop(0.5, 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0.12)'); x.fillStyle = g; x.fillRect(0, k * H / 6, W, H / 6); }
  grain(x, W, H, R, 14);
  return c;
}
export function leafTex(W, H, R) {
  const [c, x] = cnv(W, H), cy = H / 2;
  for (let i = 0; i < 46; i++) {
    const t = 0.04 + i / 46 * 0.94, px = t * W, L = H * 0.47 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.5), w = Math.max(2, W / 120);
    for (const s of [-1, 1]) {
      const g = 0.75 + R() * 0.3;
      x.fillStyle = t > 0.85 && R() < 0.5 ? rgb(150, 120, 60) : rgb(70 * g, 112 * g, 44 * g);
      x.beginPath(); x.moveTo(px, cy); x.lineTo(px + W * 0.06, cy + s * L); x.lineTo(px + W * 0.06 + w, cy + s * L * 0.96); x.lineTo(px + w * 1.5, cy); x.closePath(); x.fill();
    }
  }
  x.strokeStyle = '#8a8a4a'; x.lineWidth = Math.max(2, H / 28); x.beginPath(); x.moveTo(0, cy); x.lineTo(W, cy); x.stroke();
  return c;
}
export function barkTex(W, H, R) {
  const [c, x] = cnv(W, H);
  x.fillStyle = '#7d6449'; x.fillRect(0, 0, W, H);
  const n = 16;
  for (let k = 0; k < n; k++) {
    const y = k * H / n; const g = x.createLinearGradient(0, y, 0, y + H / n);
    g.addColorStop(0, 'rgba(40,28,18,0.55)'); g.addColorStop(0.3, 'rgba(160,130,95,0.25)'); g.addColorStop(1, 'rgba(40,28,18,0.1)');
    x.fillStyle = g; x.fillRect(0, y, W, H / n);
  }
  for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(30,20,12,0.25)'; x.fillRect(R() * W, R() * H, 1 + R() * 2, H / n * (0.5 + R())); }
  grain(x, W, H, R, 18);
  return c;
}
export function metalTex(N, R) {
  const [c, x] = cnv(N, N);
  x.fillStyle = '#7b3f2c'; x.fillRect(0, 0, N, N);
  blotches(x, N, N, R, 30, 0.05, 0.2, [170, 110, 70], [50, 30, 22], 0.15, 0.3);
  x.fillStyle = 'rgba(30,20,16,0.6)'; for (const y of [0.18, 0.82]) x.fillRect(0, y * N - N * 0.03, N, N * 0.06);
  x.fillStyle = 'rgba(255,220,180,0.12)'; for (const y of [0.17, 0.81]) x.fillRect(0, y * N - N * 0.03, N, N * 0.012);
  grain(x, N, N, R, 20);
  return c;
}
// буквы точек и стрелка — краской по стене
export function signsTex(C, R) {
  const [c, x] = cnv(C * 3, C);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  const paint = (cx, draw) => {
    x.save(); x.fillStyle = '#b4382a'; x.strokeStyle = '#6e1e16'; x.lineWidth = C * 0.03; draw(cx); x.restore();
  };
  for (const [k, L] of [[0, 'A'], [1, 'B']]) paint(k * C + C / 2, (cx) => { x.font = `900 ${C * 0.86}px Arial Black, Arial, sans-serif`; x.fillText(L, cx, C * 0.54); x.strokeText(L, cx, C * 0.54); });
  paint(2 * C + C / 2, (cx) => {
    x.beginPath(); x.moveTo(cx - C * 0.42, C * 0.42); x.lineTo(cx + C * 0.1, C * 0.42); x.lineTo(cx + C * 0.1, C * 0.24); x.lineTo(cx + C * 0.44, C * 0.5);
    x.lineTo(cx + C * 0.1, C * 0.76); x.lineTo(cx + C * 0.1, C * 0.58); x.lineTo(cx - C * 0.42, C * 0.58); x.closePath(); x.fill(); x.stroke();
  });
  // краска облезла: мелкие пропуски
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < C * 2.5; i++) { x.fillStyle = `rgba(0,0,0,${0.3 + R() * 0.7})`; x.beginPath(); x.arc(R() * C * 3, R() * C, (0.5 + R() * 2.2) * C / 256, 0, 7); x.fill(); }
  x.globalCompositeOperation = 'source-over';
  return c;
}

// ---------- геометрия ----------
export const ONE = [1, 1, 1];
export const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
// накопитель треугольников одного материала (позиции, нормали, uv, цвет вершин = оттенок × затенение)
export class GB {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
  v(x, y, z, nx, ny, nz, u, w, c) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, w); this.c.push(c[0], c[1], c[2]); }
  quad() { const k = this.count - 4; this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  tri() { const k = this.count - 3; this.i.push(k, k + 1, k + 2); }
  // готовая геометрия three.js с матрицей; aoY — вершины ниже этой высоты (в своей системе) темнее (у земли)
  add(geo, m, col = ONE, aoY = null, flip = false) {
    const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv, base = this.count;
    _nm.getNormalMatrix(m);
    for (let k = 0; k < p.count; k++) {
      _v.fromBufferAttribute(p, k); const ly = _v.y; _v.applyMatrix4(m); this.p.push(_v.x, _v.y, _v.z);
      _n.fromBufferAttribute(n, k).applyMatrix3(_nm).normalize(); if (flip) _n.negate(); this.n.push(_n.x, _n.y, _n.z);
      this.u.push(uv ? uv.getX(k) : 0, uv ? uv.getY(k) : 0);
      const c = aoY != null && ly < aoY ? mul(col, 0.68) : col; this.c.push(c[0], c[1], c[2]);
    }
    const idx = geo.index ? (k) => geo.index.getX(k) : (k) => k, cnt = geo.index ? geo.index.count : p.count;
    for (let k = 0; k < cnt; k += 3) { const a = base + idx(k), b = base + idx(k + 1), c = base + idx(k + 2); flip ? this.i.push(a, c, b) : this.i.push(a, b, c); }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
// все меши карты: по одному на материал (и отдельно — то, что не участвует в столкновениях / не отбрасывает тень)
export class Parts {
  constructor() { this.m = new Map(); }
  gb(mat, collide = true, cast = true, vis = true) {
    const k = mat.uuid + (collide ? 'c' : 'n') + (cast ? 's' : '') + (vis ? '' : 'h');
    let e = this.m.get(k); if (!e) { e = { gb: new GB(), mat, collide, cast, vis }; this.m.set(k, e); }
    return e.gb;
  }
  group(name) {
    const g = new THREE.Group(); g.name = name; g.userData.built = true;
    for (const e of this.m.values()) {
      if (!e.gb.i.length) continue;
      const mesh = new THREE.Mesh(e.gb.geometry(), e.mat);
      mesh.userData.noCollide = !e.collide; mesh.userData.noCast = !e.cast; mesh.visible = e.vis;   // vis = false — только для столкновений (гладкий пандус под ступенями)
      mesh.matrixAutoUpdate = false; g.add(mesh);
    }
    return g;
  }
}

// вертикальная стена от точки a до b (слева направо, если смотреть снаружи), нормаль (nx, nz); uv — по миру (тайл T м);
// низ стены у земли темнее (ao0) до высоты aoH — мягкая тень
export function wall(gb, ax, az, bx, bz, y0, y1, nx, nz, T, tint, aoH = 0, ao0 = 1) {
  const L = Math.hypot(bx - ax, bz - az); if (L < 1e-4 || y1 - y0 < 1e-4) return;
  const dx = (bx - ax) / L, dz = (bz - az) / L, ua = (ax * dx + az * dz) / T, ub = ua + L / T;
  const seg = (ya, yb, ka, kb) => {
    const ca = mul(tint, ka), cb = mul(tint, kb);
    gb.v(ax, ya, az, nx, 0, nz, ua, ya / T, ca); gb.v(bx, ya, bz, nx, 0, nz, ub, ya / T, ca);
    gb.v(bx, yb, bz, nx, 0, nz, ub, yb / T, cb); gb.v(ax, yb, az, nx, 0, nz, ua, yb / T, cb); gb.quad();
  };
  if (aoH > y0 + 0.01 && aoH < y1 - 0.01 && y0 < 0.01) { seg(y0, aoH, ao0, 1); seg(aoH, y1, 1, 1); }
  else seg(y0, y1, 1, 1);
}
// горизонтальный четырёхугольник: точки по кругу против часовой (если смотреть сверху на +y)
export function hquad(gb, pts, y, up, T, c) {
  const ny = up ? 1 : -1, o = up ? [0, 1, 2, 3] : [3, 2, 1, 0];
  for (const k of o) { const [x, z] = pts[k]; gb.v(x, y, z, 0, ny, 0, x / T, -z / T, c); }
  gb.quad();
}
// коробка по осям: грани X/x (+x/−x), Z/z, Y — верх, y — низ
export function abox(gb, x0, y0, z0, x1, y1, z1, f, T, c, aoH = 0, ao0 = 1) {
  if (f.includes('X')) wall(gb, x1, z1, x1, z0, y0, y1, 1, 0, T, c, aoH, ao0);
  if (f.includes('x')) wall(gb, x0, z0, x0, z1, y0, y1, -1, 0, T, c, aoH, ao0);
  if (f.includes('Z')) wall(gb, x0, z1, x1, z1, y0, y1, 0, 1, T, c, aoH, ao0);
  if (f.includes('z')) wall(gb, x1, z0, x0, z0, y0, y1, 0, -1, T, c, aoH, ao0);
  const pts = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
  if (f.includes('Y')) hquad(gb, pts, y1, true, T, c);
  if (f.includes('y')) hquad(gb, pts, y0, false, T, c);
}
// коробка в системе фасада F (u — вдоль стены вправо, o — наружу): f — грани: f перед, k зад, l/r торцы, t верх, b низ
export function lbox(gb, F, u0, u1, y0, y1, o0, o1, f, T, c, aoH = 0, ao0 = 1) {
  const P = (u, o) => [F.ax + F.dx * u + F.nx * o, F.az + F.dz * u + F.nz * o];
  const [a, b, cc, d] = [P(u0, o1), P(u1, o1), P(u1, o0), P(u0, o0)];
  if (f.includes('f')) wall(gb, a[0], a[1], b[0], b[1], y0, y1, F.nx, F.nz, T, c, aoH, ao0);
  if (f.includes('k')) wall(gb, cc[0], cc[1], d[0], d[1], y0, y1, -F.nx, -F.nz, T, c, aoH, ao0);
  if (f.includes('l')) wall(gb, d[0], d[1], a[0], a[1], y0, y1, -F.dx, -F.dz, T, c, aoH, ao0);
  if (f.includes('r')) wall(gb, b[0], b[1], cc[0], cc[1], y0, y1, F.dx, F.dz, T, c, aoH, ao0);
  if (f.includes('t')) hquad(gb, [a, b, cc, d], y1, true, T, c);
  if (f.includes('b')) hquad(gb, [a, b, cc, d], y0, false, T, c);
}
// плоская наклейка на фасаде (окно, дверь, буква) с uv из атласа [u0, v0, u1, v1]
export function decalQ(gb, F, u0, u1, y0, y1, o, uv, c = ONE) {
  const P = (u) => [F.ax + F.dx * u + F.nx * o, F.az + F.dz * u + F.nz * o], a = P(u0), b = P(u1);
  gb.v(a[0], y0, a[1], F.nx, 0, F.nz, uv[0], uv[1], c); gb.v(b[0], y0, b[1], F.nx, 0, F.nz, uv[2], uv[1], c);
  gb.v(b[0], y1, b[1], F.nx, 0, F.nz, uv[2], uv[3], c); gb.v(a[0], y1, a[1], F.nx, 0, F.nz, uv[0], uv[3], c); gb.quad();
}
// наклонный навес у стены: от стены (o = 0, высота yb) наружу до o = depth (высота yf), шириной u0..u1, с подзором
export function awningQ(gb, F, u0, u1, depth, yb, yf, half, c = ONE) {
  const P = (u, o) => [F.ax + F.dx * u + F.nx * o, F.az + F.dz * u + F.nz * o];
  const [a, b, cc, d] = [P(u0, depth), P(u1, depth), P(u1, 0), P(u0, 0)];
  const L = Math.hypot(depth, yb - yf), ny = depth / L, no = (yb - yf) / L;
  const ua = half * 0.5, ub = ua + 0.5;
  for (const [p, y, u, w] of [[a, yf, ua, 0], [b, yf, ub, 0], [cc, yb, ub, 1], [d, yb, ua, 1]]) gb.v(p[0], y, p[1], F.nx * no, ny, F.nz * no, u, w, c);
  gb.quad();
  for (const [p, y, u, w] of [[a, yf - 0.28, ua, 0], [b, yf - 0.28, ub, 0], [b, yf, ub, 0.15], [a, yf, ua, 0.15]]) gb.v(p[0], y, p[1], F.nx, 0, F.nz, u, w, c);
  gb.quad();
}
export const _m4 = new THREE.Matrix4(), _q4 = new THREE.Quaternion(), _e4 = new THREE.Euler(), _s4 = new THREE.Vector3(), _p4 = new THREE.Vector3();
export const TRS = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => _m4.compose(_p4.set(x, y, z), _q4.setFromEuler(_e4.set(rx, ry, rz, 'YXZ')), _s4.set(s, s, s));
// цилиндр между двумя точками
export const _up = new THREE.Vector3(0, 1, 0), _ab = new THREE.Vector3();
export function cylAB(gb, geo, a, b, col) {
  _ab.subVectors(b, a); const L = _ab.length(); _ab.divideScalar(L);
  _q4.setFromUnitVectors(_up, _ab); _p4.addVectors(a, b).multiplyScalar(0.5);
  _m4.compose(_p4, _q4, _s4.set(1, L, 1)); gb.add(geo, _m4, col);
}

// произвольная система «у стены» для пристроек (прилавки, вывески): точка A, нормаль наружу
export const frameAt = (ax, az, nx, nz) => ({ ax, az, nx, nz, dx: nz, dz: -nx });

export function ramp(gb, x0, x1, z0, z1, H, T, c) {
  const L = Math.hypot(x1 - x0, H), nx = -H / L, ny = (x1 - x0) / L;
  gb.v(x0, 0, z1, nx, ny, 0, x0 / T, -z1 / T, c); gb.v(x1, H, z1, nx, ny, 0, (x0 + L) / T, -z1 / T, c);
  gb.v(x1, H, z0, nx, ny, 0, (x0 + L) / T, -z0 / T, c); gb.v(x0, 0, z0, nx, ny, 0, x0 / T, -z0 / T, c); gb.quad();
  gb.v(x0, 0, z1, 0, 0, 1, x0 / T, 0, c); gb.v(x1, 0, z1, 0, 0, 1, x1 / T, 0, c); gb.v(x1, H, z1, 0, 0, 1, x1 / T, H / T, c); gb.tri();
  gb.v(x1, 0, z0, 0, 0, -1, -x1 / T, 0, c); gb.v(x0, 0, z0, 0, 0, -1, -x0 / T, 0, c); gb.v(x1, H, z0, 0, 0, -1, -x1 / T, H / T, c); gb.tri();
}

// прилавок у стены: стойка, столбы и полосатый навес; F — система стены (u вдоль, o наружу), L — длина
export function stall(P, M, F, L, R, half, y = 0) {
  const wood = P.gb(M.wood), fab = P.gb(M.fabric, false), crateG = P.gb(M.crate, false);
  lbox(wood, F, 0, L, y, y + 1.0, 0.6, 1.6, 'fklrt', 1.5, ONE, 0.5, 0.65);
  for (const [u, o, y1] of [[0.05, 1.52, 2.45], [L - 0.05, 1.52, 2.45], [0.05, 0.06, 2.85], [L - 0.05, 0.06, 2.85]]) lbox(wood, F, u - 0.05, u + 0.05, y + (o < 1 ? 0 : 1.0), y + y1, o - 0.05, o + 0.05, 'fklr', 1, [0.8, 0.75, 0.7]);
  awningQ(fab, F, -0.3, L + 0.3, 2.2, y + 2.9, y + 2.4, half);
  for (let k = 0; k < 3; k++) { const u = 0.5 + k * (L - 1) / 2, s = 0.32 + R() * 0.12; lbox(crateG, F, u - s / 2, u + s / 2, y + 1.0, y + 1.0 + s, 0.9, 0.9 + s, 'fklrt', s, ONE); }
}

// тележка: кузов на двух колёсах и оглобли
export function cart(gb, boxG, x, z, ry, y = 0) {
  const wheel = new THREE.CylinderGeometry(0.46, 0.46, 0.1, 14, 1).rotateX(Math.PI / 2);
  const base = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z), m = new THREE.Matrix4();
  const put = (g, lx, ly, lz, sx, sy, sz, rz = 0) => { m.compose(_p4.set(lx, ly, lz), _q4.setFromEuler(_e4.set(0, 0, rz)), _s4.set(sx, sy, sz)); gb.add(g, m.premultiply(base), [0.9, 0.86, 0.8]); };
  put(boxG, 0, 0.82, 0, 2.0, 0.12, 1.2);
  for (const s of [-1, 1]) { put(boxG, 0, 1.05, s * 0.57, 2.0, 0.36, 0.06); put(wheel, 0, 0.46, s * 0.7, 1, 1, 1); put(boxG, 1.55, 0.62, s * 0.42, 1.3, 0.07, 0.07, -0.32); }
  put(boxG, -0.97, 1.05, 0, 0.06, 0.36, 1.2); put(boxG, 0.97, 1.05, 0, 0.06, 0.36, 1.2);
}

// пальма: изогнутый ствол из колец и веер листьев
export function palm(bark, leaf, x, z, h, R, y0 = 0) {
  const seg = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), crown = new THREE.SphereGeometry(0.3, 8, 6);
  const la = R() * 6.28, lean = 0.6 + R() * 0.8, lx = Math.cos(la), lz = Math.sin(la);
  const at = (t) => new THREE.Vector3(x + lx * lean * t * t, y0 + h * t, z + lz * lean * t * t);
  const n = 6;
  for (let k = 0; k < n; k++) {
    const a = at(k / n), b = at((k + 1) / n), r0 = 0.22 - 0.07 * k / n, r1 = 0.22 - 0.07 * (k + 1) / n;
    const g = new THREE.CylinderGeometry(r1, r0, 1, 8, 1, true); cylAB(bark, g, a, b, ONE); g.dispose();
  }
  const C = at(1); bark.add(crown, TRS(C.x, C.y, C.z), [0.8, 0.75, 0.6]);
  const side = new THREE.Vector3(), d = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3();
  const frond = (ang, len, up1, down2, col) => {
    d.set(Math.cos(ang), 0, Math.sin(ang)); side.set(-d.z, 0, d.x);
    p1.copy(C).addScaledVector(d, len * 0.45); p1.y += up1; p2.copy(C).addScaledVector(d, len); p2.y -= down2;
    const W = [0.1, 0.5, 0.1], pts = [C, p1, p2], U = [0, 0.45, 1];
    for (let s = 0; s < 2; s++) {
      const A = pts[s], B = pts[s + 1];
      const v = [[A, -W[s], U[s], 0], [B, -W[s + 1], U[s + 1], 0], [B, W[s + 1], U[s + 1], 1], [A, W[s], U[s], 1]];
      _n.subVectors(B, A).cross(side).normalize(); if (_n.y < 0) _n.negate();
      for (const [p, w, u, vv] of v) leaf.v(p.x + side.x * w, p.y, p.z + side.z * w, _n.x, _n.y, _n.z, u, vv, col);
      leaf.quad();
    }
  };
  const nf = 11;
  for (let k = 0; k < nf; k++) { const g = 0.85 + R() * 0.25; frond(k / nf * 6.28 + R() * 0.3, 2.4 + R() * 0.7, 0.3 + R() * 0.3, 0.5 + R() * 0.6, [g, g, g * 0.95]); }
  for (let k = 0; k < 3; k++) frond(R() * 6.28, 1.6, -0.6, 2.0, [0.9, 0.62, 0.36]);   // сухие листья висят вниз
  seg.dispose();
}
