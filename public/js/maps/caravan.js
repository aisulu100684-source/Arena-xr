// «Караван-сарай» — своя карта для режима «Закладка бомбы».
// Планировка придумана для этой игры (не копия карт других игр): база террористов на юге, спецназа — на севере,
// две точки закладки — двор A на северо-востоке и рынок B на северо-западе; к каждой ведут длинный путь и путь через площадь.
// Всё строится кодом при загрузке: план на сетке 1 м — проходимые участки (улицы, дворы, рынок) и дома между ними;
// текстуры рисуются на canvas (штукатурка, брусчатка, песок, ящики, окна, двери, пальмы) — без внешних файлов.
import * as THREE from 'three';

const X0 = -50, X1 = 50, Z0 = -44, Z1 = 44, NX = X1 - X0, NZ = Z1 - Z0;
const SAND = 1, PAVE = 2;
// проходимые прямоугольники [x0, z0, x1, z1, покрытие]; север — к −z (спецназ), юг — к +z (террористы)
const WALK = [
  [-14, 30, 14, 42, SAND],    // двор террористов
  [-3, 8, 3, 30, PAVE],       // средняя улица
  [14, 32, 36, 40, SAND],     // проход к длинной A
  [26, -10, 36, 40, SAND],    // длинная A
  [36, 6, 40, 14, SAND],      // ниша на длинной A
  [28, -12, 34, -10, PAVE],   // ворота во двор A
  [18, -34, 44, -12, PAVE],   // двор A — точка закладки A
  [-10, -10, 10, 8, PAVE],    // площадь с колодцем
  [-9, -22, -4, -10, PAVE], [-9, -27, 0, -22, PAVE], [-5, -34, 0, -27, PAVE],   // северный переулок к спецназу
  [10, -6, 16, -1, PAVE], [12, -24, 16, -6, PAVE], [16, -24, 18, -20, PAVE],    // короткий проход к A
  [-16, -4, -10, 1, PAVE], [-16, -22, -12, -4, PAVE], [-18, -22, -16, -18, PAVE], // короткий проход к B
  [-44, -30, -18, -8, PAVE],  // рынок — точка закладки B
  [-42, -8, -34, 39, PAVE],   // галерея (длинная B)
  [-40, 33, -14, 39, SAND],   // проход к галерее
  [-12, -42, 12, -34, PAVE],  // база спецназа
  [12, -40, 24, -35, PAVE], [18, -35, 24, -34, PAVE],       // спецназ → A
  [-24, -40, -12, -35, PAVE], [-24, -35, -19, -30, PAVE],   // спецназ → B
];

// для режима «Закладка бомбы»: точки закладки, места появления, зоны закупки, позиции ботов
export const META = {
  sites: {
    A: { box: [24, -32, 40, -14], c: [32, -23], plant: [[33, -26.2], [37.5, -21], [27.5, -18]] },
    B: { box: [-40, -28, -22, -12], c: [-31, -20], plant: [[-31, -22.6], [-36, -17], [-26, -26]] },
  },
  spawns: {
    T: [[-6, 37], [-3, 39], [0, 36], [3, 39], [6, 37], [-8, 40], [8, 40], [0, 41], [-10, 36], [10, 36]],
    CT: [[-6, -38], [-3, -40], [0, -37], [3, -40], [6, -38], [-9, -40], [9, -40], [0, -41], [-10, -36.5], [10, -36.5]],
  },
  yaw: { T: 0, CT: Math.PI },
  pick: { pos: [0, 2.2, 18], look: [0, 3.5, -22] },   // вид на экране выбора стороны
  buy: { T: [-14, 30, 14, 42], CT: [-12, -42, 12, -34] },
  // где держать оборону: [x, z, куда смотреть x, z]
  hold: {
    A: [[41, -30, 31, -11], [26, -30, 17, -22], [37, -16, 31, -11], [20, -14, 31, -11]],
    B: [[-41, -27, -38, -8], [-21, -13, -17, -20], [-24, -27, -38, -8], [-33, -19, -17, -20]],
    mid: [[-6.5, -24.5, -6.5, -12]],
  },
  // пути к точкам: через какую точку идти (длинный путь и через площадь)
  routes: { A: [[31, 18], [14, -12]], B: [[-38, 15], [-14, -12]] },
  // входы на точки (куда смотреть, ожидая противника)
  entries: { A: [[31, -11], [17, -22], [21, -35]], B: [[-38, -8], [-17, -20], [-21, -33]] },
};

// ---------- служебное ----------
function rng(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const rgb = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
function cnv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function mkTex(c, color = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
// мягкое пятно (повторяется через края — текстура бесшовная)
function soft(x, W, H, cx, cy, rad, [r, g, b], a) {
  for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) {
    const px = cx + dx, py = cy + dy;
    if (px + rad < 0 || px - rad > W || py + rad < 0 || py - rad > H) continue;
    const gr = x.createRadialGradient(px, py, 0, px, py, rad);
    gr.addColorStop(0, rgb(r, g, b, a)); gr.addColorStop(1, rgb(r, g, b, 0));
    x.fillStyle = gr; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
}
function grain(x, W, H, R, amt) {
  const d = x.getImageData(0, 0, W, H), a = d.data;
  for (let i = 0; i < a.length; i += 4) { if (!a[i + 3]) continue; const n = (R() - 0.5) * amt; a[i] += n; a[i + 1] += n; a[i + 2] += n; }
  x.putImageData(d, 0, 0);
}
function blotches(x, W, H, R, n, r0, r1, light, dark, a0, a1) {
  for (let i = 0; i < n; i++) soft(x, W, H, R() * W, R() * H, W * (r0 + R() * (r1 - r0)), R() < 0.5 ? light : dark, a0 + R() * (a1 - a0));
}

// ---------- текстуры ----------
function plaster(N, R, [r, g, b]) {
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

function pavers(N, R) {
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
function normalMap(hc, k) {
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

function sand(N, R) {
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

function trimStone(N, R) {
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

function crateTex(N, R) {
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

function planks(N, R) {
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
const DECALS = {
  arch: { cell: [0, 0], r: [0.19, 0.04, 0.81, 0.96], size: [0.95, 1.46] },
  grille: { cell: [1, 0], r: [0.16, 0.1, 0.84, 0.9], size: [1.0, 1.18] },
  door: { cell: [0, 1], r: [0.2, 0.02, 0.8, 0.98], size: [1.5, 2.4] },
  lattice: { cell: [1, 1], r: [0.18, 0.08, 0.82, 0.92], size: [0.9, 1.18] },
};
function decalUV(d) {
  const [cx, cy] = d.cell, r = d.r;
  return [(cx + r[0]) / 2, 1 - (cy + r[3]) / 2, (cx + r[2]) / 2, 1 - (cy + r[1]) / 2];
}
function atlas(N, R) {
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

function fabric(W, H, R) {
  const [c, x] = cnv(W, H), n = 10;
  const pal = [['#b2452f', '#e7d7b5'], ['#c08a2e', '#3f6e5a']];
  for (let half = 0; half < 2; half++) for (let k = 0; k < n; k++) { x.fillStyle = pal[half][k & 1]; x.fillRect(half * W / 2 + k * W / 2 / n, 0, W / 2 / n + 1, H); }
  for (let k = 0; k < 6; k++) { const g = x.createLinearGradient(0, k * H / 6, 0, (k + 1) * H / 6); g.addColorStop(0, 'rgba(0,0,0,0.12)'); g.addColorStop(0.5, 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0.12)'); x.fillStyle = g; x.fillRect(0, k * H / 6, W, H / 6); }
  grain(x, W, H, R, 14);
  return c;
}
function leafTex(W, H, R) {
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
function barkTex(W, H, R) {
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
function metalTex(N, R) {
  const [c, x] = cnv(N, N);
  x.fillStyle = '#7b3f2c'; x.fillRect(0, 0, N, N);
  blotches(x, N, N, R, 30, 0.05, 0.2, [170, 110, 70], [50, 30, 22], 0.15, 0.3);
  x.fillStyle = 'rgba(30,20,16,0.6)'; for (const y of [0.18, 0.82]) x.fillRect(0, y * N - N * 0.03, N, N * 0.06);
  x.fillStyle = 'rgba(255,220,180,0.12)'; for (const y of [0.17, 0.81]) x.fillRect(0, y * N - N * 0.03, N, N * 0.012);
  grain(x, N, N, R, 20);
  return c;
}
// буквы точек и стрелка — краской по стене
function signsTex(C, R) {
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

function makeTextures(N, R) {
  const pv = pavers(N, R);
  return {
    plasterA: mkTex(plaster(N, R, [214, 188, 150])), plasterB: mkTex(plaster(N, R, [230, 214, 186])),
    pave: mkTex(pv.c), paveN: mkTex(normalMap(pv.h, 2.4), false),
    sand: mkTex(sand(N, R)), trim: mkTex(trimStone(N / 2, R)), crate: mkTex(crateTex(N / 2, R)), wood: mkTex(planks(N / 2, R)),
    atlas: mkTex(atlas(N, R), true, false), fabric: mkTex(fabric(N / 2, N / 4, R)), leaf: mkTex(leafTex(N, N / 4, R), true, false),
    bark: mkTex(barkTex(N / 4, N / 2, R)), metal: mkTex(metalTex(N / 4, R)), signs: mkTex(signsTex(N / 2, R), true, false),
  };
}
function makeMaterials(t) {
  const std = (map, o = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0, vertexColors: true, ...o });
  const decal = { alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  return {
    plaster: [std(t.plasterA), std(t.plasterB)], trim: std(t.trim, { roughness: 0.86 }),
    pave: std(t.pave, { normalMap: t.paveN, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.88 }), sand: std(t.sand, { roughness: 1 }),
    crate: std(t.crate, { roughness: 0.82 }), wood: std(t.wood, { roughness: 0.8 }),
    decal: std(t.atlas, { ...decal, roughness: 0.85 }), sign: std(t.signs, decal),
    fabric: std(t.fabric, { side: THREE.DoubleSide, roughness: 0.95 }),
    leaf: std(t.leaf, { side: THREE.DoubleSide, alphaTest: 0.5, roughness: 0.75 }), bark: std(t.bark, { roughness: 0.95 }),
    metal: std(t.metal, { roughness: 0.6, metalness: 0.3 }), dark: std(null, { color: 0x1e1a16, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  };
}

// ---------- геометрия ----------
const ONE = [1, 1, 1];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
// накопитель треугольников одного материала (позиции, нормали, uv, цвет вершин = оттенок × затенение)
class GB {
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
class Parts {
  constructor() { this.m = new Map(); }
  gb(mat, collide = true, cast = true) {
    const k = mat.uuid + (collide ? 'c' : 'n') + (cast ? 's' : '');
    let e = this.m.get(k); if (!e) { e = { gb: new GB(), mat, collide, cast }; this.m.set(k, e); }
    return e.gb;
  }
  group() {
    const g = new THREE.Group(); g.name = 'caravan'; g.userData.built = true;
    for (const e of this.m.values()) {
      if (!e.gb.i.length) continue;
      const mesh = new THREE.Mesh(e.gb.geometry(), e.mat);
      mesh.userData.noCollide = !e.collide; mesh.userData.noCast = !e.cast;
      mesh.matrixAutoUpdate = false; g.add(mesh);
    }
    return g;
  }
}

// вертикальная стена от точки a до b (слева направо, если смотреть снаружи), нормаль (nx, nz); uv — по миру (тайл T м);
// низ стены у земли темнее (ao0) до высоты aoH — мягкая тень
function wall(gb, ax, az, bx, bz, y0, y1, nx, nz, T, tint, aoH = 0, ao0 = 1) {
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
function hquad(gb, pts, y, up, T, c) {
  const ny = up ? 1 : -1, o = up ? [0, 1, 2, 3] : [3, 2, 1, 0];
  for (const k of o) { const [x, z] = pts[k]; gb.v(x, y, z, 0, ny, 0, x / T, -z / T, c); }
  gb.quad();
}
// коробка по осям: грани X/x (+x/−x), Z/z, Y — верх, y — низ
function abox(gb, x0, y0, z0, x1, y1, z1, f, T, c, aoH = 0, ao0 = 1) {
  if (f.includes('X')) wall(gb, x1, z1, x1, z0, y0, y1, 1, 0, T, c, aoH, ao0);
  if (f.includes('x')) wall(gb, x0, z0, x0, z1, y0, y1, -1, 0, T, c, aoH, ao0);
  if (f.includes('Z')) wall(gb, x0, z1, x1, z1, y0, y1, 0, 1, T, c, aoH, ao0);
  if (f.includes('z')) wall(gb, x1, z0, x0, z0, y0, y1, 0, -1, T, c, aoH, ao0);
  const pts = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
  if (f.includes('Y')) hquad(gb, pts, y1, true, T, c);
  if (f.includes('y')) hquad(gb, pts, y0, false, T, c);
}
// коробка в системе фасада F (u — вдоль стены вправо, o — наружу): f — грани: f перед, k зад, l/r торцы, t верх, b низ
function lbox(gb, F, u0, u1, y0, y1, o0, o1, f, T, c, aoH = 0, ao0 = 1) {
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
function decalQ(gb, F, u0, u1, y0, y1, o, uv, c = ONE) {
  const P = (u) => [F.ax + F.dx * u + F.nx * o, F.az + F.dz * u + F.nz * o], a = P(u0), b = P(u1);
  gb.v(a[0], y0, a[1], F.nx, 0, F.nz, uv[0], uv[1], c); gb.v(b[0], y0, b[1], F.nx, 0, F.nz, uv[2], uv[1], c);
  gb.v(b[0], y1, b[1], F.nx, 0, F.nz, uv[2], uv[3], c); gb.v(a[0], y1, a[1], F.nx, 0, F.nz, uv[0], uv[3], c); gb.quad();
}
// наклонный навес у стены: от стены (o = 0, высота yb) наружу до o = depth (высота yf), шириной u0..u1, с подзором
function awningQ(gb, F, u0, u1, depth, yb, yf, half, c = ONE) {
  const P = (u, o) => [F.ax + F.dx * u + F.nx * o, F.az + F.dz * u + F.nz * o];
  const [a, b, cc, d] = [P(u0, depth), P(u1, depth), P(u1, 0), P(u0, 0)];
  const L = Math.hypot(depth, yb - yf), ny = depth / L, no = (yb - yf) / L;
  const ua = half * 0.5, ub = ua + 0.5;
  for (const [p, y, u, w] of [[a, yf, ua, 0], [b, yf, ub, 0], [cc, yb, ub, 1], [d, yb, ua, 1]]) gb.v(p[0], y, p[1], F.nx * no, ny, F.nz * no, u, w, c);
  gb.quad();
  for (const [p, y, u, w] of [[a, yf - 0.28, ua, 0], [b, yf - 0.28, ub, 0], [b, yf, ub, 0.15], [a, yf, ua, 0.15]]) gb.v(p[0], y, p[1], F.nx, 0, F.nz, u, w, c);
  gb.quad();
}
const _m4 = new THREE.Matrix4(), _q4 = new THREE.Quaternion(), _e4 = new THREE.Euler(), _s4 = new THREE.Vector3(), _p4 = new THREE.Vector3();
const TRS = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => _m4.compose(_p4.set(x, y, z), _q4.setFromEuler(_e4.set(rx, ry, rz, 'YXZ')), _s4.set(s, s, s));
// цилиндр между двумя точками
const _up = new THREE.Vector3(0, 1, 0), _ab = new THREE.Vector3();
function cylAB(gb, geo, a, b, col) {
  _ab.subVectors(b, a); const L = _ab.length(); _ab.divideScalar(L);
  _q4.setFromUnitVectors(_up, _ab); _p4.addVectors(a, b).multiplyScalar(0.5);
  _m4.compose(_p4, _q4, _s4.set(1, L, 1)); gb.add(geo, _m4, col);
}

// ---------- план: клетки и дома ----------
function makeGrid() {
  const g = new Uint8Array(NX * NZ);
  for (const [x0, z0, x1, z1, t] of WALK) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { const k = (x - X0) + (z - Z0) * NX; if (!g[k]) g[k] = t; }
  return g;
}
const cellAt = (g, i, j) => (i < 0 || j < 0 || i >= NX || j >= NZ) ? 0 : g[i + j * NX];
const TINTS = [[1, 1, 1], [1.03, 0.99, 0.93], [0.95, 0.93, 0.9], [1.04, 1.0, 0.96], [0.98, 0.95, 0.88]];
// всё непроходимое — дома: жадно собираем клетки в прямоугольники разного размера и высоты
function makeHouses(g, R) {
  const used = new Uint8Array(NX * NZ), out = [];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    if (g[i + j * NX] || used[i + j * NX]) continue;
    const maxW = 4 + (R() * 9 | 0), maxD = 4 + (R() * 9 | 0);
    let w = 1; while (i + w < NX && w < maxW && !g[i + w + j * NX] && !used[i + w + j * NX]) w++;
    let d = 1;
    grow: while (j + d < NZ && d < maxD) { for (let k = i; k < i + w; k++) if (g[k + (j + d) * NX] || used[k + (j + d) * NX]) break grow; d++; }
    for (let jj = j; jj < j + d; jj++) for (let ii = i; ii < i + w; ii++) used[ii + jj * NX] = 1;
    const edge = i === 0 || j === 0 || i + w === NX || j + d === NZ;
    const h = edge ? 7 + Math.round(R() * 5) * 0.5 : 4.5 + Math.round(R() * 6) * 0.5;
    out.push({ i, j, w, d, h, x0: X0 + i, z0: Z0 + j, x1: X0 + i + w, z1: Z0 + j + d, mat: R() < 0.55 ? 0 : 1, tint: TINTS[R() * TINTS.length | 0], style: R(), edge });
  }
  return out;
}
// участки стен дома, выходящие на улицу: {s — сторона, a..b — клетки вдоль стороны}
function runsOf(g, h) {
  const out = [];
  const side = [
    { len: h.w, cell: (k) => [h.i + k, h.j + h.d], c0: [h.i - 1, h.j + h.d - 1], c1: [h.i + h.w, h.j + h.d - 1] },   // юг (+z)
    { len: h.w, cell: (k) => [h.i + k, h.j - 1], c0: [h.i - 1, h.j], c1: [h.i + h.w, h.j] },                           // север (−z)
    { len: h.d, cell: (k) => [h.i + h.w, h.j + k], c0: [h.i + h.w - 1, h.j - 1], c1: [h.i + h.w - 1, h.j + h.d] },     // восток (+x)
    { len: h.d, cell: (k) => [h.i - 1, h.j + k], c0: [h.i, h.j - 1], c1: [h.i, h.j + h.d] },                           // запад (−x)
  ];
  for (let s = 0; s < 4; s++) {
    const S = side[s]; let a = -1;
    for (let k = 0; k <= S.len; k++) {
      const open = k < S.len && cellAt(g, ...S.cell(k)) > 0;
      if (open && a < 0) a = k;
      if (!open && a >= 0) {
        // выпуклый угол дома: карниз и цоколь выступают и за угол
        const ea = a === 0 && cellAt(g, ...S.c0) > 0, eb = k === S.len && cellAt(g, ...S.c1) > 0;
        out.push({ s, a, b: k, ea, eb }); a = -1;
      }
    }
  }
  return out;
}
// система фасада: A — левый край (если смотреть снаружи), d — вправо вдоль стены, n — наружу
function frameOf(h, r) {
  const L = r.b - r.a;
  switch (r.s) {
    case 0: return { ax: h.x0 + r.a, az: h.z1, dx: 1, dz: 0, nx: 0, nz: 1, L, eL: r.ea, eR: r.eb };
    case 1: return { ax: h.x0 + r.b, az: h.z0, dx: -1, dz: 0, nx: 0, nz: -1, L, eL: r.eb, eR: r.ea };
    case 2: return { ax: h.x1, az: h.z0 + r.b, dx: 0, dz: -1, nx: 1, nz: 0, L, eL: r.eb, eR: r.ea };
    default: return { ax: h.x0, az: h.z0 + r.a, dx: 0, dz: 1, nx: -1, nz: 0, L, eL: r.ea, eR: r.eb };
  }
}
// произвольная система «у стены» для пристроек (прилавки, вывески): точка A, нормаль наружу
const frameAt = (ax, az, nx, nz) => ({ ax, az, nx, nz, dx: nz, dz: -nx });

function buildGround(P, M, g) {
  // затенение земли у стен: в каждой вершине сетки — сколько вокруг непроходимых клеток
  const VX = NX + 1, ao = new Float32Array(VX * (NZ + 1));
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    let n1 = 0, n2 = 0;
    for (let dj = -2; dj < 2; dj++) for (let di = -2; di < 2; di++) {
      if (cellAt(g, i + di, j + dj)) continue;
      if (di >= -1 && dj >= -1) n1++; else n2++;
    }
    ao[i + j * VX] = Math.max(0.42, 1 - 0.13 * n1 - 0.022 * n2);
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const t = g[i + j * NX]; if (!t) continue;
    const gb = P.gb(t === SAND ? M.sand : M.pave, true, false), T = t === SAND ? 4 : 3;
    const x0 = X0 + i, z0 = Z0 + j, x1 = x0 + 1, z1 = z0 + 1;
    const a = (ii, jj) => { const k = ao[ii + jj * VX]; return [k, k, k]; };
    gb.v(x0, 0, z1, 0, 1, 0, x0 / T, -z1 / T, a(i, j + 1)); gb.v(x1, 0, z1, 0, 1, 0, x1 / T, -z1 / T, a(i + 1, j + 1));
    gb.v(x1, 0, z0, 0, 1, 0, x1 / T, -z0 / T, a(i + 1, j)); gb.v(x0, 0, z0, 0, 1, 0, x0 / T, -z0 / T, a(i, j));
    gb.quad();
  }
}

function buildHouses(P, M, g, R) {
  const houses = makeHouses(g, R);
  const trim = P.gb(M.trim), deco = P.gb(M.decal, false, false), wood = P.gb(M.wood, false), fab = P.gb(M.fabric, false);
  const viga = new THREE.CylinderGeometry(0.075, 0.085, 1, 6, 1).rotateX(Math.PI / 2);
  const dome = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), drum = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true);
  const winStyle = ['arch', 'lattice', 'grille'];
  for (const h of houses) {
    const gb = P.gb(M.plaster[h.mat]), H = h.h, tint = h.tint;
    abox(gb, h.x0, 0, h.z0, h.x1, H, h.z1, 'XxZz', 4, tint, 1.3, 0.6);
    hquad(gb, [[h.x0, h.z1], [h.x1, h.z1], [h.x1, h.z0], [h.x0, h.z0]], H, true, 4, tint);
    const ws = winStyle[(h.style * 7 | 0) % 3];
    for (const r of runsOf(g, h)) {
      const F = frameOf(h, r), L = F.L;
      // карниз и цоколь
      lbox(trim, F, F.eL ? -0.14 : 0, L + (F.eR ? 0.14 : 0), H - 0.34, H + 0.04, -0.3, 0.14, 'fbtlr', 2, ONE);
      lbox(trim, F, F.eL ? -0.06 : 0, L + (F.eR ? 0.06 : 0), 0, 0.5, 0, 0.06, 'ftlr', 2, [0.82, 0.8, 0.77], 0.4, 0.7);
      if (L < 2) continue;
      // окна второго (и третьего) этажа, двери и окна внизу
      const n = Math.max(1, Math.floor(L / 3.2)), rows = H >= 8 ? [3.6, H - 2.1] : H >= 6 ? [H - 2.1] : H >= 5 ? [3.35] : [];
      const doorK = L >= 3.5 && R() < 0.6 ? (R() * n | 0) : -1;
      for (let k = 0; k < n; k++) {
        const uc = (k + 0.5) * L / n;
        for (const yc of rows) {
          if (R() > 0.82) continue;
          const d = DECALS[ws], [w, hh] = d.size;
          decalQ(deco, F, uc - w / 2, uc + w / 2, yc - hh / 2, yc + hh / 2, 0.02, decalUV(d));
          lbox(trim, F, uc - w / 2 - 0.1, uc + w / 2 + 0.1, yc - hh / 2 - 0.09, yc - hh / 2 + 0.01, 0, 0.13, 'fbtlr', 2, ONE);
        }
        if (k === doorK) {
          const d = DECALS.door, [w, hh] = d.size;
          decalQ(deco, F, uc - w / 2, uc + w / 2, 0, hh, 0.075, decalUV(d));
          if (R() < 0.5) awningQ(fab, F, uc - 1.15, uc + 1.15, 1.25, 3.0, 2.6, R() < 0.5 ? 0 : 1);
        } else if (L >= 4 && R() < 0.3) {
          const d = DECALS.grille, [w, hh] = d.size;
          decalQ(deco, F, uc - w / 2, uc + w / 2, 1.05, 1.05 + hh, 0.075, decalUV(d));
        }
      }
      // балки, торчащие из стены под крышей (у части домов)
      if (h.style < 0.22 && H >= 5) for (let u = 0.6; u < L - 0.4; u += 1.15) {
        const px = F.ax + F.dx * u + F.nx * 0.22, pz = F.az + F.dz * u + F.nz * 0.22;
        _m4.lookAt(_p4.set(0, 0, 0), _v.set(-F.nx, 0, -F.nz), _up); _m4.scale(_s4.set(1, 1, 0.46)); _m4.setPosition(px, H - 0.78, pz);
        wood.add(viga, _m4, [0.85, 0.8, 0.75]);
      }
    }
    // купола на крупных домах
    if (!h.edge && h.w >= 7 && h.d >= 7 && h.style > 0.7) {
      const cx = (h.x0 + h.x1) / 2, cz = (h.z0 + h.z1) / 2, r = Math.min(h.w, h.d) * 0.32;
      const dg = P.gb(M.plaster[1], false);
      dg.add(drum, TRS(cx, H + 0.35, cz).scale(_s4.set(r * 1.03, 0.7, r * 1.03)), [0.97, 0.95, 0.9]);
      dg.add(dome, TRS(cx, H + 0.7, cz).scale(_s4.set(r, r * 0.9, r)), [1.02, 1.0, 0.96]);
    }
  }
}

function buildProps(P, M, R) {
  const trim = P.gb(M.trim), wood = P.gb(M.wood), crateG = P.gb(M.crate), metal = P.gb(M.metal), bark = P.gb(M.bark), leaf = P.gb(M.leaf, false);
  const plasterA = P.gb(M.plaster[0]), fab = P.gb(M.fabric, false), sign = P.gb(M.sign, false, false), deco = P.gb(M.decal, false, false);
  const boxG = new THREE.BoxGeometry(1, 1, 1), barrelG = new THREE.CylinderGeometry(0.31, 0.31, 0.92, 12, 1);
  const crate = (x, z, s, y = 0, ry = (R() - 0.5) * 0.3) => {
    const v = 0.88 + R() * 0.2; crateG.add(boxG, TRS(x, y + s / 2, z, ry, 0, 0, s), [v, v * 0.97, v * 0.92], y < 0.01 ? 0 : null);
  };
  const barrel = (x, z) => { const v = 0.85 + R() * 0.25; metal.add(barrelG, TRS(x, 0.46, z, R() * 6), [v, v, v], 0); };
  // --- двор террористов ---
  crate(-12, 31.5, 1.25); crate(-12.05, 31.55, 0.9, 1.25); crate(-10.7, 31.3, 0.9);
  barrel(12.6, 31.3); barrel(13.2, 32.2); crate(9, 41.2, 0.9); crate(-4.5, 41.3, 0.9);
  // --- средняя улица ---
  crate(2.3, 24, 0.9); crate(2.35, 22.9, 0.9); barrel(-2.5, 14.5); barrel(-2.4, 15.3);
  // --- площадь: колодец ---
  {
    const ring = new THREE.CylinderGeometry(1.35, 1.4, 0.85, 20, 1);
    trim.add(ring, TRS(0, 0.425, -1), ONE, 0);
    P.gb(M.dark, false, false).add(new THREE.CircleGeometry(1.05, 20).rotateX(-Math.PI / 2), TRS(0, 0.852, -1));
    for (const s of [-1, 1]) wood.add(boxG, TRS(s * 1.2, 0.85 + 0.8, -1, 0, 0, 0).scale(_s4.set(0.16, 1.6, 0.16)));
    wood.add(boxG, TRS(0, 2.42, -1).scale(_s4.set(2.7, 0.16, 0.16)));
    const ng = P.gb(M.wood, false); ng.add(boxG, TRS(0, 2.0, -1).scale(_s4.set(0.03, 0.7, 0.03)));
    P.gb(M.metal, false).add(new THREE.CylinderGeometry(0.17, 0.13, 0.3, 10, 1), TRS(0, 1.55, -1));
  }
  crate(8.6, 6.3, 1.25); crate(-9.2, -6, 0.9); crate(-8.9, 6.8, 0.9);
  // --- северный переулок ---
  barrel(-4.6, -13); crate(-0.6, -24.2, 0.9);
  // --- длинная A ---
  crate(27, 25, 1.25); crate(27.05, 25.05, 0.9, 1.25); crate(27.1, 26.3, 0.9);
  crate(38.5, 7, 1.25); crate(38.6, 8.35, 0.9); barrel(26.6, 0); barrel(27.3, -0.6); crate(35.2, -6, 0.9);
  cart(wood, boxG, 33.2, 12, 0.25);
  // --- ворота во двор A: перемычка и открытые створки ---
  abox(trim, 27.4, 4.3, -12.35, 34.6, 5.3, -9.65, 'zZyY', 2, ONE);
  abox(P.gb(M.wood), 24.9, 0, -12.24, 28, 3.9, -12.07, 'xXzZY', 2, [0.9, 0.85, 0.8], 0.6, 0.7);
  abox(P.gb(M.wood), 34, 0, -12.24, 37.1, 3.9, -12.07, 'xXzZY', 2, [0.9, 0.85, 0.8], 0.6, 0.7);
  // --- двор A ---
  abox(trim, 37, 0, -34, 44, 1.2, -26, 'xZY', 2, ONE, 0.6, 0.7);                 // площадка
  ramp(trim, 33, 37, -29.5, -27, 1.2, 2, ONE);
  crate(42.5, -32.5, 0.9, 1.2);
  abox(plasterA, 22, 0, -20.4, 26, 1.05, -19.8, 'xXzZ', 4, ONE, 0.5, 0.7);        // низкая стенка
  abox(trim, 21.9, 1.05, -20.5, 26.1, 1.17, -19.7, 'xXzZY', 2, ONE);
  crate(31, -24, 1.25, 0, 0.05); crate(32.3, -24, 1.25, 0, -0.04); crate(31.6, -24.1, 0.9, 1.25);
  crate(29, -16.5, 0.9); crate(35.5, -19, 1.25);
  barrel(43, -18); barrel(43.4, -19.1); barrel(19.2, -33.2);
  // --- рынок B ---
  stall(P, M, frameAt(-38.5, -30, 0, 1), 3, R, 0);
  stall(P, M, frameAt(-44, -21.5, 1, 0), 3, R, 1);
  crate(-31, -20.5, 1.25); crate(-29.7, -20.5, 0.9); crate(-31.05, -20.55, 0.9, 1.25);
  crate(-28, -26.5, 1.25); crate(-36, -14.5, 0.9); crate(-36.1, -13.55, 0.9);
  barrel(-19, -9); barrel(-19.7, -9.6);
  cart(wood, boxG, -24.5, -14.5, 0.35);
  // --- галерея: колоннада и навес ---
  for (let z = -4; z <= 31; z += 5) {
    abox(trim, -38.8, 0, z - 0.3, -38.2, 3.75, z + 0.3, 'xXzZ', 2, ONE, 1.0, 0.65);
    abox(trim, -38.92, 3.75, z - 0.42, -38.08, 4.0, z + 0.42, 'xXzZy', 2, ONE);
    abox(trim, -38.9, 0, z - 0.4, -38.1, 0.22, z + 0.4, 'xXzZY', 2, [0.85, 0.83, 0.8]);
  }
  abox(trim, -42, 4.0, -8.2, -38.0, 4.32, 33.6, 'XzZY', 2, ONE);
  hquad(P.gb(M.wood), [[-42, 33.6], [-38, 33.6], [-38, -8.2], [-42, -8.2]], 3.999, false, 2, [0.8, 0.78, 0.75]);
  for (let z = -7; z <= 33; z += 2.2) abox(P.gb(M.wood), -42, 3.8, z - 0.09, -38.05, 3.999, z + 0.09, 'xXzZy', 1, [0.85, 0.8, 0.76]);
  // --- проход к галерее и база спецназа ---
  crate(-20, 33.6, 0.9); barrel(-30, 38.4); crate(-26, 38.4, 0.9);
  crate(-10.5, -35, 0.9); crate(10.6, -35.2, 1.25); crate(22.5, -38.5, 0.9); barrel(-22.8, -36.5);
  // --- мост над северным переулком и арки над входами ---
  abox(plasterA, -9.4, 3.4, -18, -3.6, 6.7, -15, 'zZyY', 4, [1.02, 0.98, 0.92]);
  abox(trim, -9.4, 6.7, -18.14, -3.6, 6.84, -14.86, 'zZyY', 2, ONE);
  for (const [z, nz] of [[-15, 1], [-18, -1]]) {
    const F = frameAt(nz > 0 ? -9 : -4, z, 0, nz), d = DECALS.lattice;
    for (const uc of [1.6, 3.4]) decalQ(deco, F, uc - 0.45, uc + 0.45, 4.3, 5.48, 0.02, decalUV(d));
  }
  abox(trim, 9.6, 3.7, -6.35, 10.4, 4.5, -0.65, 'xXyY', 2, ONE);
  abox(trim, -10.4, 3.7, -4.35, -9.6, 4.5, 1.35, 'xXyY', 2, ONE);
  abox(trim, -9.35, 3.9, -10.4, -3.65, 4.7, -9.6, 'zZyY', 2, ONE);
  abox(trim, -3.35, 4.0, 7.6, 3.35, 4.9, 8.4, 'zZyY', 2, ONE);
  // --- пальмы ---
  for (const [x, z, h] of [[-12.5, 40.5, 6], [12.5, 40.5, 5.4], [-8.5, 6.6, 5.8], [8.4, -8.6, 6.3], [35, 31, 6], [42.6, -13.6, 5.5], [-43, -10, 6.2], [-11, -41.2, 5.6], [11, -41.2, 6.1]]) palm(bark, leaf, x, z, h, R);
  // --- буквы точек и указатели ---
  const sg = (F, uc, yc, s, cell, flip) => decalQ(sign, F, uc - s / 2, uc + s / 2, yc - s / 2, yc + s / 2, 0.02, flip ? [(cell + 1) / 3, 0, cell / 3, 1] : [cell / 3, 0, (cell + 1) / 3, 1]);
  sg(frameAt(29, -34, 0, 1), 0, 2.5, 2.3, 0);           // A — на северной стене двора A
  sg(frameAt(-31, -30, 0, 1), 0, 2.6, 2.3, 1);          // B — на северной стене рынка
  sg(frameAt(41.5, -12, 0, -1), 0, 2.4, 1.6, 0);        // A у ворот (со стороны двора)
  const t = frameAt(8, 30, 0, 1); sg(t, 0, 2.3, 1.3, 0); sg(t, 1.4, 2.3, 1.1, 2);   // «A →» во дворе террористов
  const b = frameAt(-8, 30, 0, 1); sg(b, 0, 2.3, 1.3, 1); sg(b, -1.4, 2.3, 1.1, 2, true);   // «← B»: стрелка отражена
  sg(frameAt(-34, 30.8, -1, 0), 0, 2.4, 1.5, 1);        // B на стене прохода к галерее
}

function ramp(gb, x0, x1, z0, z1, H, T, c) {
  const L = Math.hypot(x1 - x0, H), nx = -H / L, ny = (x1 - x0) / L;
  gb.v(x0, 0, z1, nx, ny, 0, x0 / T, -z1 / T, c); gb.v(x1, H, z1, nx, ny, 0, (x0 + L) / T, -z1 / T, c);
  gb.v(x1, H, z0, nx, ny, 0, (x0 + L) / T, -z0 / T, c); gb.v(x0, 0, z0, nx, ny, 0, x0 / T, -z0 / T, c); gb.quad();
  gb.v(x0, 0, z1, 0, 0, 1, x0 / T, 0, c); gb.v(x1, 0, z1, 0, 0, 1, x1 / T, 0, c); gb.v(x1, H, z1, 0, 0, 1, x1 / T, H / T, c); gb.tri();
  gb.v(x1, 0, z0, 0, 0, -1, -x1 / T, 0, c); gb.v(x0, 0, z0, 0, 0, -1, -x0 / T, 0, c); gb.v(x1, H, z0, 0, 0, -1, -x1 / T, H / T, c); gb.tri();
}

// прилавок у стены: стойка, столбы и полосатый навес; F — система стены (u вдоль, o наружу), L — длина
function stall(P, M, F, L, R, half) {
  const wood = P.gb(M.wood), fab = P.gb(M.fabric, false), crateG = P.gb(M.crate, false);
  lbox(wood, F, 0, L, 0, 1.0, 0.6, 1.6, 'fklrt', 1.5, ONE, 0.5, 0.65);
  for (const [u, o, y1] of [[0.05, 1.52, 2.45], [L - 0.05, 1.52, 2.45], [0.05, 0.06, 2.85], [L - 0.05, 0.06, 2.85]]) lbox(wood, F, u - 0.05, u + 0.05, o < 1 ? 0 : 1.0, y1, o - 0.05, o + 0.05, 'fklr', 1, [0.8, 0.75, 0.7]);
  awningQ(fab, F, -0.3, L + 0.3, 2.2, 2.9, 2.4, half);
  for (let k = 0; k < 3; k++) { const u = 0.5 + k * (L - 1) / 2, s = 0.32 + R() * 0.12; lbox(crateG, F, u - s / 2, u + s / 2, 1.0, 1.0 + s, 0.9, 0.9 + s, 'fklrt', s, ONE); }
}

// тележка: кузов на двух колёсах и оглобли
function cart(gb, boxG, x, z, ry) {
  const wheel = new THREE.CylinderGeometry(0.46, 0.46, 0.1, 14, 1).rotateX(Math.PI / 2);
  const base = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z), m = new THREE.Matrix4();
  const put = (g, lx, ly, lz, sx, sy, sz, rz = 0) => { m.compose(_p4.set(lx, ly, lz), _q4.setFromEuler(_e4.set(0, 0, rz)), _s4.set(sx, sy, sz)); gb.add(g, m.premultiply(base), [0.9, 0.86, 0.8]); };
  put(boxG, 0, 0.82, 0, 2.0, 0.12, 1.2);
  for (const s of [-1, 1]) { put(boxG, 0, 1.05, s * 0.57, 2.0, 0.36, 0.06); put(wheel, 0, 0.46, s * 0.7, 1, 1, 1); put(boxG, 1.55, 0.62, s * 0.42, 1.3, 0.07, 0.07, -0.32); }
  put(boxG, -0.97, 1.05, 0, 0.06, 0.36, 1.2); put(boxG, 0.97, 1.05, 0, 0.06, 0.36, 1.2);
}

// пальма: изогнутый ствол из колец и веер листьев
function palm(bark, leaf, x, z, h, R) {
  const seg = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), crown = new THREE.SphereGeometry(0.3, 8, 6);
  const la = R() * 6.28, lean = 0.6 + R() * 0.8, lx = Math.cos(la), lz = Math.sin(la);
  const at = (t) => new THREE.Vector3(x + lx * lean * t * t, h * t, z + lz * lean * t * t);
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

export function build(q) {
  const R = rng(20261214);
  const T = makeTextures(q ? 512 : 256, rng(7));
  const M = makeMaterials(T), g = makeGrid(), P = new Parts();
  buildGround(P, M, g);
  buildHouses(P, M, g, R);
  buildProps(P, M, R);
  const root = P.group();
  root.userData.textures = Object.values(T);
  return { root, meta: META };
}
