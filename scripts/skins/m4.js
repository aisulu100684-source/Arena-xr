// M4A1: «Тайфун» (волны) и «Микросхема»
const M4_H = 854;
const m4Cover = (k) => k.cover([rect(30, 0, 2018, M4_H)], [rect(1376, 150, 56, 95), rect(1155, 0, 135, 112), rect(1870, 322, 118, 145)]);
// гребень волны: тело с полосами, загнутый гребень и «пальцы» пены
function wave(k, x, y, s, d, pal) {
  const X = (u) => x + u * s * d, Y = (v) => y - v * s;
  const back = spline([[-1.9, -0.35], [-1.2, 0.05], [-0.55, 0.62], [0.05, 0.98], [0.55, 0.96], [0.86, 0.68], [0.92, 0.42]].map(([a, b]) => [X(a), Y(b)]), 16);
  const front = spline([[0.92, 0.42], [0.72, 0.6], [0.44, 0.58], [0.26, 0.34], [0.3, 0.02], [0.62, -0.28], [1.3, -0.5]].map(([a, b]) => [X(a), Y(b)]), 16);
  const body = P(q => { back.concat(front).forEach(([a, b], i) => i ? q.lineTo(a, b) : q.moveTo(a, b)); q.lineTo(X(1.3), Y(-1.6)); q.lineTo(X(-1.9), Y(-1.6)); q.closePath(); });
  k.p(body, { c: [4, 12, 34], a: 0.55, blur: s * 0.07 });
  const g = k.C.createLinearGradient(0, Y(1), 0, Y(-1.2)); pal.forEach((c, i) => g.addColorStop(i / (pal.length - 1), c)); k.p(body, { c: g, r: 0.28, m: 0.05, z: 0.55 });
  // струи вдоль тела волны
  for (let i = 1; i < 9; i++) { const t = i / 9, L = back.map(([a, b], j) => { const f = front[Math.min(front.length - 1, Math.round(j / (back.length - 1) * (front.length - 1)))]; const m = front[front.length - 1 - Math.round(j / (back.length - 1) * (front.length - 1))]; return [lerp(a, m[0], t * 0.92), lerp(b, m[1], t * 0.92) + Math.sin(j * 0.12 + i) * s * 0.012]; }); const c = i % 3 === 1 ? '#eaf1ea' : i % 3 === 2 ? '#0a2350' : '#5fb0c4'; k.p(ribbon(L, u => s * 0.016 * (i % 3 === 1 ? 1.25 : 1) * Math.sin(Math.PI * clamp(u * 0.94 + 0.03))), { c: hex(c), r: 0.26, z: i % 3 === 1 ? 0.68 : 0.48, clip: body }); }
  // пена: кромка и «когти»
  k.p(ribbon(back, t => s * lerp(0.018, 0.075, sstep(0.25, 0.8, t))), { c: hex('#f6f3e6'), r: 0.42, z: 0.8 });
  for (let i = Math.floor(back.length * 0.36); i < back.length; i += 3) { const t = i / back.length, a = tang(back, i) + d * (1.25 - 0.5 * t), l = s * k.r(0.13, 0.24) * sstep(0.25, 0.7, t), [px, py] = back[i], L = spline([[px, py], [px + Math.cos(a) * l * 0.6, py + Math.sin(a) * l * 0.6], [px + Math.cos(a + d * 0.7) * l, py + Math.sin(a + d * 0.7) * l]], 8);
    k.p(ribbon(L, u => s * 0.034 * (1 - u * 0.8)), { c: hex('#f6f3e6'), r: 0.42, z: 0.85 }); k.p(circ(...L[L.length - 1], s * 0.022), { c: hex('#f6f3e6'), r: 0.42, z: 0.85 });
    for (let j = 0; j < 3; j++) k.p(circ(px + Math.cos(a - d * 1.2) * l * k.r(0.5, 2.1), py + Math.sin(a - d * 1.2) * l * k.r(0.5, 2.1) - s * 0.05, s * k.r(0.006, 0.02)), { c: hex('#f6f3e6'), r: 0.4, z: 0.8 }); }
  k.p(line(front.slice(0, Math.floor(front.length * 0.75))), { c: hex('#0a1c44'), w: s * 0.016, r: 0.3, z: 0.45 });
}
ART['m4-typhoon'] = () => {
  const k = new Kit(M4_H, 11), H = M4_H;
  const bg = k.C.createLinearGradient(0, 90, 0, 420); [[0, '#e8d9b8'], [0.35, '#f0c9a0'], [0.7, '#e08f72'], [1, '#c65f58']].forEach(([t, c]) => bg.addColorStop(t, c)); k.base(bg, 0.42, 0, 0.5);
  // солнце над ствольной коробкой и полосы облаков
  k.p(circ(1105, 215, 118), { c: hex('#d8362c'), r: 0.3, z: 0.56 }); k.p(circ(1105, 215, 118), { c: hex('#f6e6c4'), w: 3, r: 0.3, m: 0.6, z: 0.62 });
  for (let i = 0; i < 26; i++) { const x = k.r(-50, W), y = k.r(100, 330), l = k.r(90, 330), h = k.r(5, 11); k.p(P(q => { q.roundRect(x, y, l, h, h / 2); q.roundRect(x + l * 0.25, y + h * 1.6, l * 0.55, h, h / 2); }), { c: hex(i % 3 ? '#f7ead0' : '#b9484a'), r: 0.45, a: i % 3 ? 0.8 : 0.5, z: 0.54 }); }
  // птицы
  for (const [x, y] of [[905, 160], [950, 145], [990, 168], [1475, 178], [1520, 165]]) k.p(P(q => { q.moveTo(x - 13, y - 4); q.quadraticCurveTo(x - 5, y - 9, x, y); q.quadraticCurveTo(x + 5, y - 9, x + 13, y - 4); }), { c: hex('#14264e'), w: 3 });
  const p1 = ['#2f7f9e', '#1c4f86', '#0e2c5e', '#081a40'], p2 = ['#1f5f92', '#123a72', '#0a2250', '#071538'], p3 = ['#58b4bd', '#22729c', '#124684', '#0a2354'];
  wave(k, 1790, 330, 170, -1, p2); wave(k, 1560, 345, 130, -1, p3);
  wave(k, 260, 270, 135, 1, p2); wave(k, 470, 290, 120, 1, p1); wave(k, 90, 285, 105, 1, p3);
  wave(k, 760, 330, 205, 1, p2); wave(k, 1260, 370, 165, -1, p1); wave(k, 1905, 420, 180, -1, p3);
  wave(k, 990, 420, 175, 1, p3); wave(k, 1700, 470, 150, -1, p1);
  wave(k, 790, 560, 190, 1, p1); wave(k, 1330, 560, 170, -1, p2); wave(k, 1960, 560, 150, -1, p2);
  wave(k, 730, 760, 200, 1, p3); wave(k, 1400, 740, 180, -1, p3); wave(k, 900, 850, 150, 1, p2);
  // брызги
  for (let i = 0; i < 700; i++) { const x = k.r(0, W), y = k.r(120, H), r = k.r(0.8, 3.2) * (k.rnd() < 0.08 ? 2 : 1); k.p(circ(x, y, r), { c: hex('#f6f3e6'), r: 0.4, z: 0.75, a: k.r(0.4, 1) }); }
  k.age({ blot: 0.05, grain: 0.06, scratches: 60 }); m4Cover(k); return k.out();
};
ART['m4-circuit'] = () => {
  const k = new Kit(M4_H, 5), H = M4_H, G = 11, nx = Math.ceil(W / G), ny = Math.ceil(H / G), occ = new Uint8Array(nx * ny), at = (x, y) => x < 0 || y < 0 || x >= nx || y >= ny ? 1 : occ[y * nx + x];
  // текстолит: тёмно-зелёный с медными полигонами под маской
  k.base(hex('#07211d'), 0.34, 0.1, 0.45);
  for (let i = 0; i < 34; i++) { const x = Math.round(k.r(0, W) / 44) * 44, y = Math.round(k.r(0, H) / 44) * 44, w = k.r(2, 7) * 44, h = k.r(1, 4) * 44; k.p(P(q => { q.moveTo(x + 22, y); q.lineTo(x + w, y); q.lineTo(x + w, y + h - 22); q.lineTo(x + w - 22, y + h); q.lineTo(x, y + h); q.lineTo(x, y + 22); q.closePath(); }), { c: hex(i % 3 ? '#0c3730' : '#051815'), r: 0.3, m: 0.25, z: 0.49 }); }
  // микросхемы
  const chips = [[1010, 268, 210, 84], [742, 285, 116, 110], [1545, 165, 170, 100], [1790, 170, 130, 84], [745, 560, 130, 96], [770, 700, 88, 80], [1255, 520, 96, 100], [1130, 142, 150, 48], [830, 140, 130, 62], [120, 178, 130, 62], [400, 178, 130, 62], [1900, 330, 60, 60]];
  for (const [x, y, w, h] of chips) for (let j = Math.floor((y - 26) / G); j <= (y + h + 26) / G; j++) for (let i = Math.floor((x - 26) / G); i <= (x + w + 26) / G; i++) if (i >= 0 && j >= 0 && i < nx && j < ny) occ[j * nx + i] = 1;
  const copper = ramp([[0, '#7c4a1c'], [0.5, '#d08a3e'], [1, '#ffd596']]), D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const trace = (x, y, d, n, glow, w) => {
    const L = [[x, y]]; if (at(x, y)) return; occ[y * nx + x] = 1; let st = 0;
    for (let i = 0; i < n; i++) { if (st > 5 && k.rnd() < 0.16) { const nd = (d + (k.rnd() < 0.5 ? 1 : 7)) % 8; if (!at(x + D[nd][0], y + D[nd][1])) { d = nd; st = 0; } } let nxp = x + D[d][0], nyp = y + D[d][1];
      if (at(nxp, nyp)) { let ok = false; for (const q of [1, 7, 2, 6]) { const nd = (d + q) % 8; if (!at(x + D[nd][0], y + D[nd][1])) { d = nd; ok = true; break; } } if (!ok) break; nxp = x + D[d][0]; nyp = y + D[d][1]; st = 0; }
      x = nxp; y = nyp; occ[y * nx + x] = 1; st++; L.push([x, y]); }
    if (L.length < 5) return; const Q = L.map(([a, b]) => [a * G + 5, b * G + 5]), q = line(Q), c = glow ? hex('#38ffd0') : copper(k.r(0.35, 0.75));
    if (glow) k.p(q, { c: hex('#0f8f7c'), w: w * 3.4, blur: 5, a: 0.8 });
    k.p(q, { c, w, r: glow ? 0 : 0.24, m: glow ? 0 : 1, z: 0.72 });
    for (const [a, b] of [Q[0], Q[Q.length - 1]]) { k.p(circ(a, b, w * 1.25), { c: glow ? hex('#bffff0') : copper(0.9), r: glow ? 0 : 0.22, m: glow ? 0 : 1, z: 0.8 }); k.p(circ(a, b, w * 0.5), { c: hex('#03100e'), r: 0.6, m: 0, z: 0.3 }); }
  };
  // дорожки от ножек микросхем пучками, потом заполнение
  for (const [ci, [x, y, w, h]] of chips.entries()) { const gl = ci % 3 === 0; for (let i = 0; i * 22 < w; i++) for (const s of [-1, 1]) { const a = Math.round((x + 11 + i * 22) / G), b = Math.round((s < 0 ? y - 33 : y + h + 33) / G); trace(a, b, s < 0 ? 6 : 2, k.r(10, 60) | 0, gl && i % 3 === 1, 5); } for (let j = 0; j * 22 < h; j++) for (const s of [-1, 1]) trace(Math.round((s < 0 ? x - 33 : x + w + 33) / G), Math.round((y + 11 + j * 22) / G), s < 0 ? 4 : 0, k.r(14, 90) | 0, false, 5); }
  for (let i = 0; i < 1500; i++) trace(k.r(0, nx) | 0, k.r(0, ny) | 0, (k.rnd() * 4 | 0) * 2, k.r(8, 46) | 0, k.rnd() < 0.05, k.rnd() < 0.2 ? 7 : 4.5);
  // мелкие детали: резисторы, конденсаторы, переходные отверстия
  for (let i = 0; i < 210; i++) { const x = Math.round(k.r(0, W) / 22) * 22, y = Math.round(k.r(90, H) / 22) * 22, v = k.rnd() < 0.5, w = v ? 26 : 13, h = v ? 13 : 26, c = ['#15181c', '#8a5a2e', '#2a2f38', '#b9a37a'][i % 4]; k.p(rect(x, y, w, h), { c: hex('#c9ced2'), r: 0.3, m: 1, z: 0.8 }); k.p(v ? rect(x + 5, y, w - 10, h) : rect(x, y + 5, w, h - 10), { c: hex(c), r: 0.5, m: 0, z: 0.9 }); }
  for (const [ci, [x, y, w, h]] of chips.entries()) {
    for (let i = 0; i * 22 < w - 8; i++) for (const s of [0, 1]) k.p(rect(x + 7 + i * 22, s ? y + h - 2 : y - 20, 9, 22), { c: hex('#cfd4d8'), r: 0.25, m: 1, z: 0.8 });
    for (let j = 0; j * 22 < h - 8; j++) for (const s of [0, 1]) k.p(rect(s ? x + w - 2 : x - 20, y + 7 + j * 22, 22, 9), { c: hex('#cfd4d8'), r: 0.25, m: 1, z: 0.8 });
    k.p(P(q => q.roundRect(x, y, w, h, 5)), { c: hex('#0d0f12'), r: 0.55, m: 0, z: 0.98 }); k.p(P(q => q.roundRect(x + 5, y + 5, w - 10, h - 10, 3)), { c: hex('#23272d'), w: 2, r: 0.5 }); k.p(circ(x + 15, y + 15, 5), { c: hex('#30353c'), r: 0.5, z: 0.85 });
    // «ядро»: светящийся знак
    const cx = x + w / 2, cy = y + h / 2, s = Math.min(w, h) * 0.24; if (ci % 3 === 0) { k.p(circ(cx, cy, s * 1.5), { c: hex('#0f8f7c'), blur: 10, a: 0.55 }); k.p(poly([cx, cy - s], [cx + s * 0.87, cy - s / 2], [cx + s * 0.87, cy + s / 2], [cx, cy + s], [cx - s * 0.87, cy + s / 2], [cx - s * 0.87, cy - s / 2]), { c: hex('#38ffd0'), w: 4, r: 0, m: 0 }); k.p(circ(cx, cy, s * 0.3), { c: hex('#c8fff2'), r: 0, m: 0 }); }
    else for (let i = 0; i < 3; i++) k.p(rect(x + w * 0.25, y + h * 0.35 + i * 11, w * k.r(0.25, 0.5), 4), { c: hex('#7d858e'), r: 0.5 });
  }
  k.age({ blot: 0.05, grain: 0.03, scratches: 40, col: '#7fa79c' }); m4Cover(k); return k.out();
};
