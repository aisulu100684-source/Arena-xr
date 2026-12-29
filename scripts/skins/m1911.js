// M1911: «Ар-деко» и «Малахит»
const M19_H = 1399;
const m19Cover = (k) => k.cover([rect(0, 0, W, M19_H)], [rect(0, 40, 24, 340), rect(28, 0, 108, 44), rect(1516, 0, 230, 82), circ(1500, 450, 37), circ(1723, 1142, 37), circ(1912, 1211, 26), rect(1480, 1296, 420, 110), poly([1800, 240], [2010, 230], [1990, 372], [1830, 372], [1800, 330]), poly([1035, 300], [1310, 300], [1310, 356], [1190, 372], [1060, 378], [1035, 345]), circ(1320, 604, 40)]);
const GRIP19 = poly([1328, 380], [1400, 345], [1500, 333], [1590, 342], [1628, 352], [1932, 1142], [1890, 1204], [1596, 1276]);
ART['m1911-deco'] = () => {
  const k = new Kit(M19_H, 41), H = M19_H;
  k.px((x, y) => { const n = fbm(x / 240, y / 180, 4, 1), l = vnoise(x / 40, y / 1.4, 2); return { c: mixc([12, 13, 17], [30, 31, 38], n), r: 0.24 + l * 0.12, m: 0.55, z: 0.42 }; });
  const br = hex('#e2b257'), hi = hex('#fff0c4'), dk = hex('#7a5218'), ln = (q, w = 5, c = br, clip) => { k.p(q, { c: dk, w: w + 2.4, r: 0.4, m: 1, z: 0.6, clip }); k.p(q, { c, w, r: 0.2, m: 1, z: 0.88, clip }); };
  // веер лучей: ступенчатые дуги и расходящиеся полосы
  const fan = (x, y, R, a0, a1, n, clip, tint) => { k.p(P(q => { q.moveTo(x, y); q.arc(x, y, R, a0, a1); q.closePath(); }), { c: hex(tint), r: 0.18, m: 0.25, z: 0.5, clip }); for (let i = 0; i < n; i++) { const a = lerp(a0, a1, (i + 0.5) / n), b = (a1 - a0) / n * 0.25, l = R * (i % 2 ? 0.98 : 0.84); const g = k.C.createLinearGradient(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l); g.addColorStop(0, '#8a5c1c'); g.addColorStop(0.6, '#e2b257'); g.addColorStop(1, '#fff0c4'); k.p(poly([x + Math.cos(a) * R * 0.2, y + Math.sin(a) * R * 0.2], [x + Math.cos(a - b) * l, y + Math.sin(a - b) * l], [x + Math.cos(a) * l * 1.04, y + Math.sin(a) * l * 1.04], [x + Math.cos(a + b) * l, y + Math.sin(a + b) * l]), { c: g, r: 0.2, m: 1, z: 0.85, clip }); }
    for (const f of [1, 0.24, 0.16]) ln(P(q => q.arc(x, y, R * f, a0, a1)), f === 1 ? 6 : 3.5, br, clip); k.p(circ(x, y, R * 0.1), { c: hi, r: 0.16, m: 1, z: 0.95, clip }); };
  // затвор: ряд вееров вверх, под ними ступени
  const sl = poly([30, 62], [1300, 72], [1300, 280], [400, 280], [210, 212], [30, 206]);
  for (let i = 0; i < 8; i++) fan(150 + i * 170, 282 - (i < 1 ? 74 : i < 2 ? 40 : 0), 118, -Math.PI * 0.94, -Math.PI * 0.06, 13, sl, i % 2 ? '#0f4a46' : '#5a1420');
  for (let i = 0; i < 9; i++) { const x = 65 + i * 170; for (let j = 0; j < 4; j++) ln(line([[x - 34 + j * 9, 66 + j * 17], [x + 34 - j * 9, 66 + j * 17]]), 4, br, sl); ln(poly([x, 138], [x + 9, 152], [x, 166], [x - 9, 152]), 2.5, hi, sl); }
  ln(line([[30, 56], [870, 62]])); ln(line([[1220, 66], [1515, 68]])); ln(line([[410, 292], [1310, 298]])); ln(line([[26, 222], [210, 226], [300, 246], [400, 292]]), 5);
  // насечки и зад затвора
  for (let i = 0; i < 9; i++) k.p(poly([1318 + i * 37, 118], [1330 + i * 37, 118], [1365 + i * 37, 284], [1353 + i * 37, 284]), { c: br, r: 0.22, m: 1, z: 0.8 });
  fan(1705, 292, 120, -Math.PI * 0.98, -Math.PI * 0.3, 11, poly([1625, 100], [1745, 100], [1795, 290], [1630, 290]), '#0f4a46');
  // рамка: пояса из шевронов
  const fr = poly([24, 230], [200, 232], [400, 300], [1330, 312], [1330, 700], [900, 690], [885, 470], [800, 402], [24, 372]);
  for (let i = 0; i < 56; i++) { const x = 30 + i * 24; for (const [y, w] of [[350, 5]]) ln(line([[x, y - 13], [x + 12, y + 9], [x + 24, y - 13]]), w * 0.7, br, fr); } ln(line([[24, 326], [1040, 326]]), 4, br, fr); ln(line([[24, 372], [410, 374]]), 4, br, fr); ln(line([[415, 392], [810, 394], [880, 452]]), 4, br, fr);
  ln(P(q => { q.ellipse(1070, 548, 190, 148, 0, 0.5, TAU * 0.74); }), 6);
  for (let j = 0; j < 4; j++) ln(line([[1265 - j * 5, 400 + j * 15], [1322, 400 + j * 15]]), 3.5);
  // рукоять: тёмно-зелёная эмаль, веера чешуёй, между винтами — «небоскрёб»
  k.p(GRIP19, { c: hex('#08302d'), r: 0.14, m: 0.15, z: 0.55 });
  for (let row = -1; row < 21; row++) for (let j = -1; j < 7; j++) { const y = 400 + row * 44, x = 1290 + row * 16 + (j + (row & 1) * 0.5) * 98; k.p(P(q => q.arc(x, y, 50, Math.PI, TAU)), { c: hex((row + j) % 2 ? '#0e5a52' : '#0a3f3b'), r: 0.14, m: 0.2, z: 0.6, clip: GRIP19 }); for (let i = 0; i < 9; i++) { const a = Math.PI + (i + 0.5) / 9 * Math.PI; k.p(line([[x + Math.cos(a) * 13, y + Math.sin(a) * 13], [x + Math.cos(a) * 41, y + Math.sin(a) * 41]]), { c: br, w: 3.2, r: 0.2, m: 1, z: 0.85, clip: GRIP19 }); } ln(P(q => q.arc(x, y, 49, Math.PI, TAU)), 4, br, GRIP19); ln(P(q => q.arc(x, y, 12, Math.PI, TAU)), 2.6, hi, GRIP19); }
  ln(GRIP19, 8); for (const [x, y] of [[1500, 450], [1723, 1142]]) { k.p(circ(x, y, 58), { c: hex('#0b0c10'), r: 0.2, m: 0.4, z: 0.7 }); ln(circ(x, y, 56), 5); ln(circ(x, y, 45), 3, hi); }
  // спинка рукояти и низ рамки: горизонтальные ступени
  for (let i = 0; i < 40; i++) { const y = 480 + i * 20; ln(line([[1650 + i * 7.8, y], [2010, y]]), 3, i % 4 ? br : hi, poly([1660, 470], [1790, 480], [1790, 600], [1870, 770], [2015, 1195], [1950, 1200])); ln(line([[1300, 760 + i * 13], [1330 + i * 7, 760 + i * 13]]), 3, br, poly([1365, 770], [1420, 770], [1596, 1276], [1510, 1262])); }
  ln(line([[1690, 400], [1745, 480], [1855, 415]]), 4);
  k.age({ blot: 0.05, grain: 0.03, rough: 0.05, scratches: 34, col: '#a7a294' }); m19Cover(k); return k.out();
};
ART['m1911-malachite'] = () => {
  const k = new Kit(M19_H, 43), H = M19_H, S = [];
  // «почки» малахита: слоистые кольца вокруг центров, стыки ячеек — тёмные
  for (let y = -80; y < H + 80; y += 62) for (let x = -80; x < W + 80; x += 62) if (k.rnd() < 0.2) S.push([x + k.r(-30, 30), y + k.r(-30, 30)]);
  const V = voronoi(S, 190), ph = S.map(() => k.r(0, 9)), fr = S.map(() => k.r(0.8, 1.35)), el = S.map(() => [k.r(0.55, 1), k.r(0, 3)]);
  const col = ramp([[0, '#022a1c'], [0.22, '#045238'], [0.5, '#087048'], [0.7, '#1a9462'], [0.88, '#4dbb85'], [1, '#93dcb2']]);
  k.px((x, y) => {
    const wx = x + (fbm(x / 95, y / 95, 4, 1) - 0.5) * 120, wy = y + (fbm(x / 95, y / 95, 4, 2) - 0.5) * 120, [i, e] = V(wx, wy), dx = wx - S[i][0], dy = wy - S[i][1], c0 = Math.cos(el[i][1]), s0 = Math.sin(el[i][1]), u = dx * c0 + dy * s0, v = (-dx * s0 + dy * c0) / el[i][0];
    const d = Math.hypot(u, v) * fr[i] - Math.min(e, 40) * 0.35, b = fbm(d / 11 + ph[i] * 7, i * 3.1, 3, 3), fine = 0.5 + 0.5 * Math.sin(d * 0.75 + ph[i]), t = clamp((b - 0.5) * 2.1 + 0.36 + fine * 0.13 + (fbm(x / 240, y / 240, 2, 6) - 0.5) * 0.3), q = sstep(7, 0, e) * 0.5;
    return { c: mixc(col(t), [2, 26, 18], q), r: 0.1 + 0.05 * b, m: 0.05, z: 0.5 };
  });
  // золотая оправа: затвор — картуш, рукоять — кант и ромбы
  const g1 = (q, w, clip) => { k.p(q, { c: hex('#6d4710'), w: w + 3, r: 0.4, m: 1, z: 0.62, clip }); k.p(q, { c: hex('#e6b54c'), w, r: 0.2, m: 1, z: 0.92, clip }); k.p(q, { c: hex('#fff0bf'), w: w * 0.3, r: 0.15, m: 1, z: 1, clip }); };
  g1(P(q => { q.moveTo(70, 88); q.lineTo(860, 92); q.quadraticCurveTo(888, 130, 930, 132); q.lineTo(1250, 134); q.quadraticCurveTo(1288, 200, 1262, 262); q.lineTo(440, 258); q.quadraticCurveTo(330, 200, 210, 188); q.lineTo(70, 184); q.quadraticCurveTo(52, 136, 70, 88); q.closePath(); }), 7);
  g1(line([[30, 300], [330, 304]]), 5); g1(line([[30, 350], [400, 354]]), 5); g1(line([[425, 330], [1020, 334]]), 5); g1(line([[425, 378], [820, 380]]), 5);
  g1(line([[1306, 100], [1306, 285]]), 6); g1(line([[1628, 100], [1650, 285]]), 6);
  g1(GRIP19, 9);
  k.p(GRIP19, { c: hex('#0b0f0e'), w: 2 });
  // на рукояти — резной картуш с перламутровой вставкой
  const dm = (x, y, w, h) => poly([x, y - h], [x + w, y], [x, y + h], [x - w, y]);
  for (const [x, y, w, h] of [[1612, 790, 92, 170]]) { k.p(dm(x, y, w, h), { c: hex('#e9efe6'), r: 0.12, m: 0.1, z: 0.62 }); k.p(dm(x, y, w, h), { c: hex('#bfe6da'), blur: 24, a: 0.55 }); g1(dm(x, y, w, h), 8); g1(dm(x, y, w * 0.72, h * 0.72), 3); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; const L = spline([[x, y], [x + Math.cos(a + 0.4) * 24, y + Math.sin(a + 0.4) * 34], [x + Math.cos(a) * 42, y + Math.sin(a) * 74]], 10); k.p(ribbon(L, t => 9 * Math.sin(Math.PI * clamp(0.1 + t * 0.9))), { c: hex(i % 2 ? '#e6b54c' : '#0a8055'), r: 0.2, m: i % 2 ? 1 : 0.1, z: 0.85 }); } k.p(circ(x, y, 13), { c: hex('#fff0bf'), r: 0.15, m: 1, z: 1 }); }
  for (const [x, y] of [[1500, 450], [1723, 1142]]) g1(circ(x, y, 50), 7);
  g1(P(q => q.ellipse(1070, 548, 188, 147, 0, 0.45, TAU * 0.74)), 5);
  k.age({ blot: 0.02, grain: 0.02, rough: 0.03, scratches: 26, col: '#8fcab0' }); m19Cover(k); return k.out();
};
