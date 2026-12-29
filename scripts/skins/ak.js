// АК-47: «Жар-птица» и «Кинцуги»
const AK_H = 799;
const akCover = (k) => k.cover([rect(22, 0, 2002, AK_H)], [rect(330, 0, 230, 126), rect(497, 0, 62, 158), rect(838, 272, 220, 130)]);
// перо: стержень-кривая, бородки штрихами, глазок на конце
function feather(k, pts, w, o) {
  const L = spline(pts, 18), n = L.length, col = ramp(o.col);
  k.p(ribbon(L, t => w * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.95)) ** 0.7 * (0.45 + 0.75 * t)), { c: hex(o.under || '#3a0b12'), r: 0.45, m: 0.1, z: 0.5, a: 0.92 });
  for (let i = 1; i < n; i++) for (let s = 0; s < 3; s++) {
    const t = (i + s / 3) / n, a = tang(L, i), [x, y] = L[i], len = w * (0.4 + 0.9 * t) * Math.sin(Math.PI * clamp(0.06 + t * 0.94)) ** 0.55 * k.r(0.86, 1.1);
    for (const d of [-1, 1]) {
      const b = a + d * (0.62 + 0.25 * t), ex = x + Math.cos(b) * len * 1.25, ey = y + Math.sin(b) * len * 1.25, q = new Path2D();
      q.moveTo(x, y); q.quadraticCurveTo(x + Math.cos(a + d * 1.15) * len * 0.55, y + Math.sin(a + d * 1.15) * len * 0.55, ex, ey);
      const c = col(clamp(t + k.r(-0.1, 0.1))), v = k.r(0.75, 1.2); k.p(q, { c: c.map(z => Math.min(255, z * v)), r: 0.32, m: 0.35, z: 0.55 + 0.25 * k.rnd(), w: k.r(1.2, 2.6) * (w / 26), a: 0.95 });
    }
  }
  k.p(line(L), { c: hex(o.shaft || '#ffe39a'), r: 0.25, m: 0.8, z: 0.95, w: Math.max(1.5, w * 0.075) });
  if (o.eye !== 0) { const [x, y] = L[Math.floor(n * 0.86)], a = tang(L, Math.floor(n * 0.86)), e = w * (o.eye ?? 0.62);
    for (const [q, c, r, m, z] of [[1.25, '#ffd45c', 0.22, 0.9, 0.9], [1.05, '#a8231a', 0.35, 0.2, 0.7], [0.82, '#ff9d2e', 0.28, 0.6, 0.8], [0.62, '#12a79d', 0.2, 0.4, 0.75], [0.4, '#0c1f5c', 0.15, 0.4, 0.8]]) k.p(ell(x + Math.cos(a) * e * 0.2 * (1 - q), y + Math.sin(a) * e * 0.2 * (1 - q), e * q * 1.15, e * q * 0.85, a), { c: hex(c), r, m, z });
    k.p(ell(x + Math.cos(a - 0.8) * e * 0.22, y + Math.sin(a - 0.8) * e * 0.22, e * 0.13, e * 0.09, a), { c: [255, 250, 225], r: 0.2, m: 0 }); }
}
// завиток с листьями (русский орнамент)
function curl(k, x, y, s, a, d, c, o = {}) {
  const L = []; for (let i = 0; i <= 60; i++) { const t = i / 60, r = s * (1 - t) ** 0.85 * 1.0 + s * 0.06, q = a + d * t * 5.6; L.push([x + Math.cos(q) * r, y + Math.sin(q) * r]); }
  k.p(ribbon(L, t => s * 0.075 * (0.35 + Math.sin(Math.PI * clamp(t * 0.9 + 0.1)))), { c, r: o.r ?? 0.25, m: o.m ?? 0.95, z: 0.9 });
  k.p(circ(x, y, s * 0.13), { c, r: o.r ?? 0.25, m: o.m ?? 0.95, z: 1 });
  for (let i = 4; i < 34; i += 7) { const [px, py] = L[i], t = tang(L, i) - d * 0.9, l = s * (0.42 - i * 0.006); k.p(P(q => { q.moveTo(px, py); q.quadraticCurveTo(px + Math.cos(t + d * 0.6) * l * 0.6, py + Math.sin(t + d * 0.6) * l * 0.6, px + Math.cos(t) * l, py + Math.sin(t) * l); q.quadraticCurveTo(px + Math.cos(t - d * 0.5) * l * 0.5, py + Math.sin(t - d * 0.5) * l * 0.5, px, py); }), { c, r: o.r ?? 0.25, m: o.m ?? 0.95, z: 0.85 }); }
}
ART['ak-firebird'] = () => {
  const k = new Kit(AK_H, 7), H = AK_H;
  const bg = k.C.createLinearGradient(0, 0, W, H); [[0, '#07102a'], [0.3, '#0c1638'], [0.6, '#16102f'], [1, '#060b24']].forEach(([t, c]) => bg.addColorStop(t, c)); k.base(bg, 0.3, 0.25, 0.5);
  // звёздная пыль и тёмные завитки по фону
  for (let i = 0; i < 900; i++) k.p(circ(k.r(0, W), k.r(0, H), k.r(0.5, 1.8)), { c: mixc(hex('#ffb547'), hex('#ffe9b8'), k.rnd()), r: 0.25, m: 0.8, a: k.r(0.2, 0.9) });
  for (let i = 0; i < 46; i++) curl(k, k.r(0, W), k.r(0, H), k.r(26, 60), k.r(0, 6), k.rnd() < 0.5 ? 1 : -1, hex('#1d3468'), { r: 0.22, m: 0.5 });
  // магазин и рукоять: чешуя из перьев
  const T = [[0, '#7a0f1a'], [0.4, '#d8361c'], [0.72, '#ff8a1f'], [1, '#ffd45c']], B = [[0, '#0e2a5e'], [0.45, '#12778f'], [0.8, '#3fd0b2'], [1, '#e8f7a8']];
  for (let row = 0; row < 7; row++) for (let j = 0; j < 4; j++) { const t = 1 - row / 7, y = 300 + t * 440, cx = 735 - (t ** 1.7) * 260, a = 0.55 + t * 0.55, off = (j - 1.5 + (row % 2) * 0.5) * 62, x = cx + Math.cos(a - 0.25) * off, yy = y + Math.sin(a - 0.25) * off * 0.7; feather(k, [[x + 46 * Math.sin(a), yy - 92 * Math.cos(a) * 0.9], [x + 12 * Math.sin(a), yy - 36], [x - 30 * Math.sin(a), yy + 28]], 27, { col: (row + j) % 3 ? T : B, eye: 0.42 }); }
  for (let row = 5; row >= 0; row--) for (let j = 0; j < 3; j++) { const y = 320 + row * 52, x = 1095 + row * 22 + (j + (row % 2) * 0.5) * 58; feather(k, [[x - 20, y - 50], [x, y - 8], [x + 14, y + 44]], 25, { col: (row + j) % 3 ? T : B, eye: 0.4 }); }
  // цевьё: языки пламени-перьев, летящие назад
  for (let i = 0; i < 17; i++) { const x = 470 - i * 28 + k.r(-6, 6), y = 50 + (i * 83 % 190); feather(k, [[x, y + k.r(-14, 14)], [x - 60, y + k.r(-22, 10)], [x - 150, y + k.r(-8, 30)]], k.r(17, 25), { col: i % 4 === 2 ? B : T, eye: 0.5 }); }
  // хвост жар-птицы: длинные перья через весь приклад
  const tail = [[-0.36, 720, 30], [-0.2, 760, 34], [0.0, 770, 36], [0.17, 800, 36], [0.33, 770, 34], [0.48, 650, 30], [-0.1, 560, 28], [0.09, 590, 30], [0.27, 560, 28], [0.42, 460, 26], [-0.02, 390, 25], [0.2, 400, 25]];
  tail.forEach(([a, l, w], i) => { const x = 1235, y = 205, wob = (i % 2 ? 1 : -1) * 26; feather(k, [[x, y], [x + Math.cos(a) * l * 0.35, y + Math.sin(a) * l * 0.3 + wob], [x + Math.cos(a) * l * 0.7, y + Math.sin(a) * l * 0.55 - wob * 0.4], [x + Math.cos(a) * l, y + Math.sin(a) * l * 0.68 + 12]], w, { col: i % 4 === 1 ? B : T, eye: 0.68 }); });
  // тело: ряды мелких перьев-чешуек, шея и голова смотрят к дулу
  const bw = ramp([[0, [30, 0, 0]], [0.2, [62, 0, 0]], [0.42, [68, 0, 0]], [0.62, [44, 0, 0]], [0.8, [27, 0, 0]], [1, [24, 0, 0]]].map(([t, c]) => [t, c]));
  const body = spline([[1262, 212], [1150, 222], [1030, 214], [935, 178], [880, 128], [830, 104], [775, 112]], 26);
  k.p(ribbon(body, t => bw(t)[0]), { c: hex('#8c1420'), r: 0.35, m: 0.3, z: 0.6 });
  for (let i = 4; i < body.length - 2; i += 3) { const t = i / body.length, a = tang(body, i) + Math.PI, hw = bw(t)[0]; for (let j = -3; j <= 3; j++) { const o = (j + (i % 2) * 0.5) / 3.4 * hw, x = body[i][0] + Math.cos(a + 1.57) * o, y = body[i][1] + Math.sin(a + 1.57) * o, c = ramp(T)(clamp(0.45 + t * 0.55 - Math.abs(j) * 0.07 + k.r(-0.08, 0.08))); k.p(P(q => { q.ellipse(x, y, 15, 9.5, a, 0, TAU); }), { c, r: 0.28, m: 0.45, z: 0.62 + 0.05 * (i % 3) }); k.p(P(q => { q.ellipse(x, y, 15, 9.5, a, -1.7, 1.7); }), { c: hex('#5a0c14'), w: 1.6, r: 0.4, z: 0.5 }); k.p(line([[x + Math.cos(a) * 10, y + Math.sin(a) * 10], [x - Math.cos(a) * 9, y - Math.sin(a) * 9]]), { c: hex('#ffe39a'), w: 1.1, r: 0.25, m: 0.8, a: 0.8 }); } }
  // крыло поверх тела: три ряда маховых перьев веером назад
  for (const [n, l, w, c] of [[10, 372, 24, T], [9, 262, 23, B], [8, 165, 22, T]]) for (let i = 0; i < n; i++) { const t = i / (n - 1), a = lerp(0.2, -0.3, t), x = lerp(955, 985, t), y = lerp(232, 158, t); feather(k, [[x, y], [x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.36], [x + Math.cos(a) * l, y + Math.sin(a) * l * 0.72 + 6]], w, { col: c, eye: 0 }); }
  for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) { const x = 948 + j * 24 + (i % 2) * 12, y = 150 + i * 15 - j * 2; k.p(ell(x, y, 19, 12, 0.1), { c: ramp(T)(0.95 - j * 0.15), r: 0.25, m: 0.6, z: 0.85 }); k.p(P(q => q.ellipse(x, y, 19, 12, 0.1, -1.6, 1.6)), { c: hex('#7a0f1a'), w: 2, z: 0.6 }); }
  for (const g of [k.C, k.R, k.M, k.H]) { g.save(); g.translate(55, 6); }
  k.p(ell(712, 104, 40, 31, 0.35), { c: hex('#ff8a1f'), r: 0.25, m: 0.5, z: 0.8 }); k.p(ell(722, 96, 28, 19, 0.35), { c: hex('#ffc648'), r: 0.22, m: 0.6, z: 0.85, blur: 4 });
  k.p(P(q => { q.moveTo(684, 88); q.quadraticCurveTo(640, 92, 622, 126); q.quadraticCurveTo(652, 122, 682, 118); q.closePath(); }), { c: hex('#ffe39a'), r: 0.18, m: 0.95, z: 0.95 }); k.p(line([[634, 114], [660, 107], [684, 104]]), { c: hex('#7a4a10'), w: 2.4, z: 0.6 });
  k.p(circ(706, 98, 8.5), { c: [255, 248, 220], r: 0.15 }); k.p(circ(704.5, 98, 5.4), { c: [12, 14, 40], r: 0.1 }); k.p(circ(702.6, 96, 1.8), { c: [255, 255, 255] });
  k.p(P(q => { q.moveTo(716, 92); q.quadraticCurveTo(736, 92, 752, 108); }), { c: hex('#8c1420'), w: 3 });
  for (const [x, y] of [[742, 26], [780, 32], [814, 50]]) { const L = spline([[722, 78], [(722 + x) / 2 + 2, (78 + y) / 2 - 12], [x, y]], 12); k.p(line(L), { c: hex('#ffd45c'), w: 3.4, r: 0.2, m: 0.95, z: 0.9 }); for (const [r, c] of [[10, '#ffd45c'], [7, '#12a79d'], [3.6, '#0c1f5c']]) k.p(circ(x, y, r), { c: hex(c), r: 0.2, m: 0.7, z: 0.9 }); }
  for (const g of [k.C, k.R, k.M, k.H]) g.restore();
  // золотые завитки в просветах и кант
  for (const [x, y, s, a, d] of [[560, 215, 34, 0, 1], [618, 200, 26, 3, -1], [600, 100, 28, 1, 1], [1960, 215, 34, 2, -1], [1975, 465, 34, 4, 1], [1380, 205, 26, 5, 1]]) curl(k, x, y, s, a, d, hex('#f0bd4e'));
  k.age({ blot: 0.06, scratches: 50 }); akCover(k); return k.out();
};
ART['ak-kintsugi'] = () => {
  const k = new Kit(AK_H, 21), H = AK_H, S = [];
  // осколки: крупнее на прикладе, мельче у «удара» на коробке
  const hits = [[930, 170], [1780, 300], [180, 140], [600, 560], [1200, 500]];
  for (let y = -60; y < H + 60; y += 26) for (let x = -60; x < W + 60; x += 26) { let d = 1e9; for (const [a, b] of hits) d = Math.min(d, Math.hypot(x - a, y - b)); const pr = lerp(0.16, 0.035, sstep(0, 260, d)); if (k.rnd() < pr) S.push([x + k.r(-13, 13), y + k.r(-13, 13)]); }
  const V = voronoi(S, 130), kind = S.map(() => k.rnd()), tint = S.map(() => k.r(-1, 1)), wd = S.map(() => k.r(0.7, 1.5));
  const ivory = ramp([[0, '#d8cfbd'], [0.5, '#eee7d8'], [1, '#fbf7ee']]), ink = ramp([[0, '#0b2a5c'], [0.5, '#16458c'], [1, '#2a63b4']]), blk = ramp([[0, '#0b0c10'], [1, '#1d2028']]);
  k.px((x, y) => {
    const wx = x + (fbm(x / 46, y / 46, 3, 1) - 0.5) * 46 + (vnoise(x / 9, y / 9, 7) - 0.5) * 5, wy = y + (fbm(x / 46, y / 46, 3, 2) - 0.5) * 46 + (vnoise(x / 9, y / 9, 8) - 0.5) * 5, [i, e, j] = V(wx, wy);
    const w = 3.1 * (wd[i] + wd[j]) / 2 * (0.75 + 0.9 * vnoise(x / 30, y / 30, 3)), n = fbm(x / 70 + tint[i] * 9, y / 70, 4, 4);
    if (e < w) { const t = 1 - e / w, g = gold(clamp(0.38 + 0.5 * t + (fbm(x / 7, y / 7, 3, 9) - 0.5) * 0.7)); return { c: g, r: 0.24 + 0.16 * vnoise(x / 5, y / 5, 6), m: 1, z: 0.62 + 0.38 * Math.sqrt(t) }; }
    const edge = sstep(w + 9, w, e);   // глазурь темнеет у скола
    let c, r = 0.14, z = 0.56 - edge * 0.1;
    if (kind[i] < 0.60) {   // слоновая кость с тонкой сеткой кракелюра
      c = ivory(clamp(0.5 + tint[i] * 0.3 + (n - 0.5) * 0.9)); const q = Math.abs(fbm(x / 26 + 40, y / 26, 3, 12) - 0.5); if (q < 0.012) c = mixc(c, [150, 132, 104], 0.4 * (1 - q / 0.012));
    } else if (kind[i] < 0.86) {   // кобальт: волны-чешуйки кистью
      const s = 30, row = Math.floor(y / (s / 2)); let hit = null; for (let q = row + 2; q >= row - 1 && hit === null; q--) { const cx = Math.round((x - (q & 1) * s / 2) / s) * s + (q & 1) * s / 2, cy = (q + 0) * s / 2 + 2, d = Math.hypot(x - cx, y - cy); if (d < s / 2 + 1 && y <= cy + 0.5) hit = d; }
      const d = hit ?? 0, l = Math.min(Math.abs(d - 15), Math.abs(d - 10), Math.abs(d - 5)); c = mixc(ink(clamp(0.4 + tint[i] * 0.25 + (n - 0.5))), [236, 232, 220], sstep(1.9, 0.7, l) * (0.72 + 0.28 * vnoise(x / 6, y / 6, 5)));
    } else { c = blk(n); r = 0.1; }   // чёрный лак с золотой пылью
    if (kind[i] >= 0.86 && h2(x >> 1, y >> 1, 33) > 0.988) return { c: gold(0.6), r: 0.3, m: 1, z };
    return { c: mixc(c, c.map(v => v * 0.55), edge * 0.75), r, m: 0, z };
  });
  k.age({ grain: 0.025, blot: 0.03, rough: 0.04, scratches: 24, col: '#8d8270' }); akCover(k); return k.out();
};
