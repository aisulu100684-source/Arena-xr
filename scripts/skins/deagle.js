// Desert Eagle: «Золотая вязь» (гравировка) и «Каньон» (слои бумаги)
const DE_H = 1166;
const deCover = (k) => k.cover([rect(0, 0, W, DE_H)], [circ(1562, 768, 63), circ(1758, 904, 20), circ(1235, 402, 24), circ(1306, 603, 26), circ(988, 428, 30), rect(905, 55, 250, 125), poly([1465, 95], [1660, 95], [1700, 160], [1660, 222], [1510, 245], [1470, 190]), rect(1575, 0, 92, 78), rect(30, 0, 105, 50), rect(1350, 1136, 430, 40)]);
// аканты: побег-спираль с листьями, рекурсивно
function scroll(k, x, y, r, a, d, dep, C, clip) {
  const L = [], n = 90, T = 1.55 * TAU; for (let i = 0; i <= n; i++) { const t = i / n, q = a + d * t * T, R = r * (1 - t * 0.93); L.push([x + Math.cos(q) * R, y + Math.sin(q) * R]); }
  const th = r * 0.052;
  // листья сидят снаружи побега
  for (let i = 3; i < n * 0.86; i += 6) { const t = i / n, [px, py] = L[i], b = tang(L, i), len = r * 0.72 * (1 - t * 0.74), o = b - d * 0.55, tip = [px + Math.cos(o) * len, py + Math.sin(o) * len], m1 = [px + Math.cos(o - d * 0.65) * len * 0.62, py + Math.sin(o - d * 0.65) * len * 0.62], m2 = [px + Math.cos(o + d * 0.35) * len * 0.5, py + Math.sin(o + d * 0.35) * len * 0.5], curlT = [tip[0] + Math.cos(b + d * 0.9) * len * 0.22, tip[1] + Math.sin(b + d * 0.9) * len * 0.22];
    const leaf = P(q => { q.moveTo(px, py); q.quadraticCurveTo(m1[0], m1[1], curlT[0], curlT[1]); q.quadraticCurveTo(tip[0], tip[1], (m2[0] + tip[0]) / 2, (m2[1] + tip[1]) / 2); q.quadraticCurveTo(m2[0], m2[1], px + Math.cos(b) * len * 0.42, py + Math.sin(b) * len * 0.42); q.closePath(); });
    const g = k.C.createLinearGradient(px, py, tip[0], tip[1]); C.forEach((c, j) => g.addColorStop(j / (C.length - 1), c)); k.p(leaf, { c: g, r: 0.24, m: 1, z: 0.8, clip });
    for (const f of [0.3, 0.55]) k.p(P(q => { q.moveTo(px, py); q.quadraticCurveTo(lerp(m1[0], m2[0], f), lerp(m1[1], m2[1], f), lerp(px, tip[0], 0.85), lerp(py, tip[1], 0.85)); }), { c: hex('#5d3a0c'), w: Math.max(1, r * 0.011), r: 0.5, m: 1, z: 0.5, clip }); }
  k.p(ribbon(L, t => th * (1.15 - t * 0.6)), { c: hex('#e9b94f'), r: 0.2, m: 1, z: 0.92, clip }); k.p(line(L.map(([a1, b1]) => [a1 - th * 0.2, b1 - th * 0.3])), { c: hex('#fff0bf'), w: th * 0.38, r: 0.15, m: 1, clip });
  // розетка в центре
  for (let i = 0; i < 6; i++) { const q = i / 6 * TAU + a; k.p(ell(x + Math.cos(q) * r * 0.12, y + Math.sin(q) * r * 0.12, r * 0.1, r * 0.055, q), { c: hex('#f2cb6c'), r: 0.2, m: 1, z: 0.9, clip }); } k.p(circ(x, y, r * 0.055), { c: hex('#fff0bf'), r: 0.16, m: 1, z: 1, clip });
  if (dep > 0) for (const i of [16, 40]) { const [px, py] = L[i], b = tang(L, i) - d * 1.25, R = r * (0.52 - i * 0.004), cx = px + Math.cos(b) * R * 1.02, cy = py + Math.sin(b) * R * 1.02; scroll(k, cx, cy, R, Math.atan2(py - cy, px - cx), -d, dep - 1, C, clip); }
}
ART['deagle-scroll'] = () => {
  const k = new Kit(DE_H, 13), H = DE_H;
  // воронёная сталь с синевой и мелким штрихом гравёра
  k.px((x, y) => { const n = fbm(x / 260, y / 130, 4, 1), l = Math.sin((x * 0.7 + y) * 0.9) * 0.5 + 0.5; return { c: mixc([18, 24, 42], [46, 60, 104], clamp(n * 1.1 + l * 0.1 - 0.1)), r: 0.27 + l * 0.1, m: 0.92, z: 0.4 + l * 0.035 }; });
  const C = ['#8a5a16', '#e0aa40', '#ffe6a0'];
  for (let i = 0; i < 26000; i++) k.p(circ(k.r(0, W), k.r(0, H), k.r(0.8, 1.7)), { c: [9, 12, 24], r: 0.55, z: 0.3, a: 0.7 });
  const rear = poly([1190, 58], [1430, 58], [1470, 190], [1500, 250], [1660, 230], [1700, 110], [1800, 220], [1815, 340], [1240, 340], [1185, 150]);
  // затвор: чередующиеся побеги вдоль грани
  for (let i = 0; i < 11; i++) scroll(k, 270 + i * 92, 292, 47, i % 2 ? 2.6 : -0.4, i % 2 ? 1 : -1, 1, C, P(q => q.rect(222, 246, 975, 92)));
  for (let i = 0; i < 8; i++) scroll(k, 262 + i * 80, 148, 38, i % 2 ? 0.4 : 3.4, i % 2 ? -1 : 1, 0, C, P(q => q.rect(222, 112, 660, 74)));
  scroll(k, 105, 270, 62, 0.3, 1, 1, C, rect(20, 214, 190, 128)); scroll(k, 110, 185, 28, 2.5, -1, 0, C); scroll(k, 1275, 105, 40, 1, 1, 0, C); scroll(k, 1380, 105, 40, 4, -1, 0, C);
  // зад затвора: побеги между насечками и над ними
  for (const [x, y, R, a, d] of [[1262, 200, 46, 1.4, 1], [1350, 262, 58, 3.4, -1], [1430, 175, 44, 0.6, 1], [1530, 292, 44, 5, -1], [1640, 285, 42, 1, 1], [1735, 270, 50, 2.6, -1], [1255, 300, 36, 5, -1], [1440, 300, 34, 2, 1], [1710, 175, 38, 0.4, 1]]) scroll(k, x, y, R, a, d, 1, C, rear);
  // рамка, хвост и рукоять — крупный раппорт вокруг медальона
  scroll(k, 1090, 372, 26, 0, 1, 0, C); for (let i = 0; i < 9; i++) scroll(k, 170 + i * 88, 384, 22, i % 2 ? 0 : 3, i % 2 ? 1 : -1, 0, C);
  scroll(k, 1735, 400, 44, 2, -1, 1, C); scroll(k, 1890, 372, 26, 3, 1, 0, C); scroll(k, 1600, 420, 52, 4, 1, 1, C);
  scroll(k, 1470, 590, 104, 1.9, 1, 2, C); scroll(k, 1640, 600, 84, 1.2, -1, 2, C); scroll(k, 1515, 975, 112, 4.2, -1, 2, C); scroll(k, 1700, 980, 90, 5.2, 1, 2, C); scroll(k, 1430, 790, 64, 0, -1, 1, C); scroll(k, 1705, 790, 66, 3.1, 1, 1, C); scroll(k, 1420, 1080, 50, 1, 1, 1, C); scroll(k, 1800, 1060, 60, 2, -1, 1, C);
  scroll(k, 975, 560, 30, 1, 1, 0, C);
  // канты: двойная золотая линия и бусины
  const frame = (q) => { k.p(q, { c: hex('#e9b94f'), w: 6, r: 0.2, m: 1, z: 0.9 }); k.p(q, { c: hex('#6b430e'), w: 1.6, r: 0.4, m: 1, z: 0.6 }); };
  frame(line([[222, 243], [1130, 243]])); frame(line([[222, 341], [1200, 341]])); frame(line([[222, 188], [800, 188]])); frame(line([[212, 200], [212, 345]])); frame(line([[20, 210], [205, 210]]));
  k.p(circ(1562, 768, 84), { c: hex('#0f1526'), r: 0.3, m: 0.9, z: 0.4 }); frame(circ(1562, 768, 74)); for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; k.p(circ(1562 + Math.cos(a) * 88, 768 + Math.sin(a) * 88, 4.6), { c: hex('#f4d27c'), r: 0.18, m: 1, z: 0.95 }); }
  frame(line([[1340, 1078], [1870, 1078]])); for (let i = 0; i < 30; i++) k.p(circ(1370 + i * 17, 1100, 4.4), { c: hex('#f4d27c'), r: 0.18, m: 1, z: 0.95 });
  k.age({ blot: 0.05, grain: 0.03, rough: 0.05, scratches: 36, col: '#8fa0c8' }); deCover(k); return k.out();
};
ART['deagle-canyon'] = () => {
  const k = new Kit(DE_H, 17), H = DE_H;
  // небо и солнце за первым слоем
  const g = k.C.createLinearGradient(0, 0, 0, 260); g.addColorStop(0, '#ffcf86'); g.addColorStop(1, '#ff9a5c'); k.base(g, 0.55, 0, 0.3);
  k.p(circ(420, 150, 74), { c: hex('#fff3d0'), r: 0.5, z: 0.34 }); k.p(circ(420, 150, 112), { c: hex('#fff3d0'), a: 0.25, blur: 14 });
  // слои-вырезки: каждый со своей кромкой, тенью и светлым срезом
  const cols = ['#ff8a4a', '#f56b3f', '#e14d43', '#c33a4e', '#a02d59', '#7d2760', '#5b2264', '#3f1d5e', '#2a1850', '#1a123c', '#100c2a'], n = cols.length;
  cols.forEach((c, i) => {
    const y0 = 105 + i * 96 + i * i * 1.6, L = []; for (let x = -10; x <= W + 10; x += 5) { const m = fbm(x / 330 + i * 7.1, i * 3.3, 3, i), t = Math.round(m * 7) / 7, v = lerp(m, t, 0.7); L.push([x, y0 - (v - 0.5) * 190 + (fbm(x / 26, i, 3, i + 40) - 0.5) * 14 + x * 0.012]); }
    const q = P(e => { L.forEach(([x, y], j) => j ? e.lineTo(x, y) : e.moveTo(x, y)); e.lineTo(W + 10, H + 10); e.lineTo(-10, H + 10); e.closePath(); });
    k.p(P(e => { L.forEach(([x, y], j) => j ? e.lineTo(x + 5, y - 9) : e.moveTo(x + 5, y - 9)); e.lineTo(W + 10, H + 10); e.lineTo(-10, H + 10); e.closePath(); }), { c: [20, 6, 24], a: 0.5, blur: 13 });
    const base = hex(c), gr = k.C.createLinearGradient(0, y0 - 80, 0, y0 + 170); gr.addColorStop(0, rgb(mixc(base, [255, 225, 180], 0.16))); gr.addColorStop(1, rgb(base.map(v => v * 0.8))); const z = 0.35 + i * 0.05;
    k.p(q, { c: gr, r: 0.62, m: 0, z }); k.p(line(L), { c: mixc(base, [255, 240, 215], 0.55), w: 3.4, r: 0.55, z: z + 0.1 });
    // пласты породы
    for (let j = 1; j < 5; j++) k.p(line(L.map(([x, y]) => [x, y + j * 19 + (fbm(x / 120, j + i * 9, 2, 5) - 0.5) * 16])), { c: base.map(v => v * (j % 2 ? 0.82 : 1.12)), w: j % 2 ? 2.2 : 5, a: 0.5, clip: q });
    // кактусы и птицы на кромках
    if (i > 1 && i < 9) for (let q2 = 0; q2 < 5; q2++) { const x = k.r(60, W - 60), y = L[Math.round((x + 10) / 5)][1], h = k.r(22, 44), cc = mixc(base, [10, 6, 24], 0.55), st = { c: cc, w: h * 0.2, r: 0.6, z: z + 0.05 }; k.p(line([[x, y + 6], [x, y - h]]), st); k.p(P(e => { e.moveTo(x, y - h * 0.35); e.quadraticCurveTo(x - h * 0.34, y - h * 0.33, x - h * 0.34, y - h * 0.72); }), { ...st, w: h * 0.14 }); k.p(P(e => { e.moveTo(x, y - h * 0.5); e.quadraticCurveTo(x + h * 0.32, y - h * 0.48, x + h * 0.32, y - h * 0.85); }), { ...st, w: h * 0.14 }); }
  });
  for (const [x, y, s] of [[560, 120, 1], [610, 140, 0.8], [300, 90, 0.7], [1260, 80, 0.9], [1330, 100, 0.7]]) k.p(P(q => { q.moveTo(x - 22 * s, y - 6 * s); q.quadraticCurveTo(x - 8 * s, y - 14 * s, x, y); q.quadraticCurveTo(x + 8 * s, y - 14 * s, x + 22 * s, y - 6 * s); }), { c: hex('#5b2264'), w: 4 * s });
  // звёзды на рукояти — в самых тёмных слоях
  for (let i = 0; i < 420; i++) { const y = k.r(800, H); k.p(circ(k.r(1300, 1900), y, k.r(0.8, 2.4)), { c: hex('#ffd9a0'), a: k.r(0.3, 1) * sstep(780, 960, y) }); }
  k.age({ blot: 0.05, grain: 0.07, rough: 0.06, scratches: 36 }); deCover(k); return k.out();
};
