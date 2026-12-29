// Инструменты для росписи скинов (выполняется в браузере, холст Canvas 2D).
// Рисунок — вид сбоку: дуло слева, приклад справа, 2048 точек в ширину. Четыре слоя: цвет, шероховатость, металл, рельеф.
const W = 2048, TAU = Math.PI * 2;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hex = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mixc = (a, b, t) => [0, 1, 2].map(i => lerp(a[i], b[i], t));
const ramp = (stops) => { const s = stops.map(([t, h]) => [t, typeof h === 'string' ? hex(h) : h]); return (t) => { if (t <= s[0][0]) return s[0][1]; for (let i = 1; i < s.length; i++) if (t <= s[i][0]) return mixc(s[i - 1][1], s[i][1], (t - s[i - 1][0]) / (s[i][0] - s[i - 1][0])); return s[s.length - 1][1]; }; };
// шум
const h2 = (x, y, s = 0) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const vnoise = (x, y, s = 0) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(h2(i, j, s), h2(i + 1, j, s), u), lerp(h2(i, j + 1, s), h2(i + 1, j + 1, s), u), v); };
const fbm = (x, y, o = 4, s = 0) => { let a = 0.5, r = 0, n = 0; for (let i = 0; i < o; i++) { r += a * vnoise(x, y, s + i * 17); n += a; x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; a *= 0.5; } return r / n; };

class Kit {
  constructor(h, seed = 1, w = W) {
    this.w = w; this.h = h; this.rnd = rng(seed);
    for (const k of ['C', 'R', 'M', 'H', 'A']) { const c = document.createElement('canvas'); c.width = w; c.height = h; this[k] = c.getContext('2d', { willReadFrequently: true }); this[k].lineCap = this[k].lineJoin = 'round'; }
  }
  r(a = 0, b = 1) { return a + (b - a) * this.rnd(); }
  // нарисовать контур сразу во все слои: c — цвет/градиент, r/m/z — шероховатость, металл, высота (0..1), w — толщина линии (без неё — заливка)
  p(path, o) {
    const go = (g, st) => {
      if (st === undefined || st === null) return;
      g.save(); if (o.clip) g.clip(o.clip); if (o.blur) g.filter = `blur(${o.blur}px)`; if (o.op) g.globalCompositeOperation = g === this.C ? o.op : 'source-over'; g.globalAlpha = o.a ?? 1;
      const v = typeof st === 'number' ? rgb([st * 255, st * 255, st * 255]) : Array.isArray(st) ? rgb(st) : st;
      if (o.w) { g.strokeStyle = v; g.lineWidth = o.w; g.stroke(path); } else { g.fillStyle = v; g.fill(path); }
      g.restore();
    };
    go(this.C, o.c); go(this.R, o.r); go(this.M, o.m); go(this.H, o.z);
  }
  base(c, r = 0.5, m = 0, z = 0.5) { const q = new Path2D(); q.rect(0, 0, this.w, this.h); this.p(q, { c, r, m, z }); }
  // попиксельно: f(x, y, [r,g,b], u) -> { c, r, m, z } (что не вернули — не меняется); step — шаг для быстрых черновиков
  px(f, box) {
    const [x0, y0, x1, y1] = box || [0, 0, this.w, this.h], w = x1 - x0, h = y1 - y0, L = ['C', 'R', 'M', 'H'].map(k => this[k].getImageData(x0, y0, w, h));
    const cur = [0, 0, 0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4; cur[0] = L[0].data[i]; cur[1] = L[0].data[i + 1]; cur[2] = L[0].data[i + 2];
      const o = f(x + x0, y + y0, cur, i, L); if (!o) continue;
      if (o.c) { L[0].data[i] = o.c[0]; L[0].data[i + 1] = o.c[1]; L[0].data[i + 2] = o.c[2]; L[0].data[i + 3] = 255; }
      for (const [k, n] of [['r', 1], ['m', 2], ['z', 3]]) if (o[k] !== undefined) { const v = o[k] * 255; L[n].data[i] = L[n].data[i + 1] = L[n].data[i + 2] = v; L[n].data[i + 3] = 255; }
    }
    ['C', 'R', 'M', 'H'].forEach((k, n) => this[k].putImageData(L[n], x0, y0));
  }
  // где нанесена краска: контуры add минус контуры cut
  cover(add, cut = []) { const g = this.A; g.fillStyle = '#fff'; for (const q of add) g.fill(q); g.globalCompositeOperation = 'destination-out'; for (const q of cut) g.fill(q); g.globalCompositeOperation = 'source-over'; }
  // лёгкая неоднородность краски и царапины — чтобы не выглядело плоской заливкой
  age({ grain = 0.05, blot = 0.08, rough = 0.1, scratches = 60, col = '#d8d4cc' } = {}) {
    const s = this.rnd() * 999 | 0;
    this.px((x, y, c, i, L) => { const n = 1 + (fbm(x / 90, y / 90, 4, s) - 0.5) * 2 * blot + (h2(x, y, s) - 0.5) * grain; const q = L[1].data[i] / 255; return { c: [Math.min(255, c[0] * n), Math.min(255, c[1] * n), Math.min(255, c[2] * n)], r: q < 0.06 ? q : clamp(q + (fbm(x / 40, y / 40, 4, s + 5) - 0.5) * 2 * rough, 0.07, 1) }; });
    for (let k = 0; k < scratches; k++) { const x = this.r(0, this.w), y = this.r(0, this.h), a = this.r(-0.5, 0.5) + (this.rnd() < 0.2 ? 1.3 : 0), l = this.r(8, 60); const q = new Path2D(); q.moveTo(x, y); q.quadraticCurveTo(x + Math.cos(a) * l / 2 + this.r(-3, 3), y + Math.sin(a) * l / 2 + this.r(-3, 3), x + Math.cos(a) * l, y + Math.sin(a) * l); this.p(q, { c: hex(col), r: 0.4, z: 0.42, w: this.r(0.5, 1.2), a: this.r(0.08, 0.35) }); }
  }
  out() {
    const g = this.C; g.globalCompositeOperation = 'destination-in'; g.drawImage(this.A.canvas, 0, 0); g.globalCompositeOperation = 'source-over';
    const c = document.createElement('canvas'); c.width = this.w; c.height = this.h; const q = c.getContext('2d'), D = q.createImageData(this.w, this.h), [R, M, H] = ['R', 'M', 'H'].map(k => this[k].getImageData(0, 0, this.w, this.h).data);
    for (let i = 0; i < D.data.length; i += 4) { D.data[i] = R[i]; D.data[i + 1] = M[i]; D.data[i + 2] = H[i]; D.data[i + 3] = 255; }
    q.putImageData(D, 0, 0); return { art: g.canvas, mask: c };
  }
}
// ---- контуры ----
const P = (f) => { const q = new Path2D(); f(q); return q; };
const poly = (...pts) => P(q => { pts.forEach(([x, y], i) => i ? q.lineTo(x, y) : q.moveTo(x, y)); q.closePath(); });
const rect = (x, y, w, h) => P(q => q.rect(x, y, w, h));
const circ = (x, y, r) => P(q => q.arc(x, y, r, 0, TAU));
const ell = (x, y, a, b, t = 0) => P(q => q.ellipse(x, y, a, b, t, 0, TAU));
// плавная линия через точки (Катмулл — Ром), возвращает массив точек с касательными
function spline(pts, n = 24) { const o = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i - 1] || pts[i], b = pts[i], c = pts[i + 1], d = pts[i + 2] || c; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); } } o.push(pts[pts.length - 1].slice(0, 2)); return o; }
const tang = (L, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
const line = (L) => P(q => L.forEach(([x, y], i) => i ? q.lineTo(x, y) : q.moveTo(x, y)));
// полоса переменной толщины вдоль линии: w(t)
const ribbon = (L, w) => { const a = [], b = []; L.forEach(([x, y], i) => { const t = i / (L.length - 1), n = tang(L, i) + Math.PI / 2, k = w(t); a.push([x + Math.cos(n) * k, y + Math.sin(n) * k]); b.push([x - Math.cos(n) * k, y - Math.sin(n) * k]); }); return poly(...a, ...b.reverse()); };
// ячейки Вороного: возвращает f(x, y) -> [номер ячейки, расстояние до границы]
function voronoi(sites, cell) {
  const G = new Map(); sites.forEach((s, i) => { const k = (Math.floor(s[0] / cell)) + ',' + Math.floor(s[1] / cell); (G.get(k) || G.set(k, []).get(k)).push(i); });
  return (x, y) => { const cx = Math.floor(x / cell), cy = Math.floor(y / cell); let b = -1, bd = 1e18; const near = [];
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const l = G.get((cx + i) + ',' + (cy + j)); if (l) for (const s of l) { const d = (sites[s][0] - x) ** 2 + (sites[s][1] - y) ** 2; near.push(s); if (d < bd) { bd = d; b = s; } } }
    let e = 1e9, nb = -1; for (const s of near) if (s !== b) { const ax = sites[s][0] - sites[b][0], ay = sites[s][1] - sites[b][1], l = Math.hypot(ax, ay), d = ((sites[s][0] + sites[b][0]) / 2 - x) * ax / l + ((sites[s][1] + sites[b][1]) / 2 - y) * ay / l; if (d < e) { e = d; nb = s; } }
    return [b, e, nb]; };
}
const GOLD = [[0, '#6d4710'], [0.35, '#b98225'], [0.6, '#e6b54c'], [0.85, '#ffe9a8'], [1, '#fff6d6']];
const gold = ramp(GOLD);
