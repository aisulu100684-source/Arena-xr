// АК «Лунная царица»: дама с лунной диадемой, золотые волосы, алое сияние, фазы луны, звёзды.
// Рисунок на весь автомат 4096 × 1153; координаты — как у шаблона АК (цевьё x = 0…497, приклад до 2048), ствол уходит в минус.
ART['ak-luna'] = () => {
  const w = 4096, h = 1153, S = 1.4427, k = new Kit(h, 23, w), R = rng(77);
  const TE = ramp([[0, '#071a24'], [0.35, '#0c2f3c'], [0.65, '#114756'], [1, '#1c6a78']]), RED = ['#5e0d1c', '#a5172c', '#c9243b', '#e8505c'].map(hex), GO = ['#4a2c08', '#a86f14', '#dba32a', '#f6cf5c', '#fff0b4'].map(hex), IVO = hex('#f4ead2'), INK = hex('#1a0d08');
  k.px((x, y) => { const n = fbm(x / 230, y / 130, 5, 3), g = fbm(x / 26, y / 8, 3, 9); return { c: TE(0.12 + n * 0.72 + (g - 0.5) * 0.16), r: 0.24 + n * 0.12, m: 0.42, z: 0.5 }; });
  for (const q of ['C', 'R', 'M', 'H']) k[q].setTransform(S, 0, 0, S, 1141.5, 0);
  const G = (q, wd, a = 1) => k.p(q, { c: GO[3], w: wd, r: 0.24, m: 0.85, z: 0.75, a }), GF = (q, c = GO[2]) => k.p(q, { c, r: 0.24, m: 0.85, z: 0.75 });
  const star = (x, y, r, t = 0.2, a = 0) => P(q => { for (let i = 0; i < 8; i++) { const b = a + i * TAU / 8, l = i % 2 ? r * t : (i % 4 ? r * 0.72 : r); const X = x + Math.sin(b) * l, Y = y - Math.cos(b) * l; i ? q.lineTo(X, Y) : q.moveTo(X, Y); } q.closePath(); });
  const rh = (x, y, a, b, t) => P(q => { const c = Math.cos(t), s = Math.sin(t); [[a, 0], [0, b], [-a, 0], [0, -b]].forEach(([u, v], i) => { const X = x + u * c - v * s, Y = y + u * s + v * c; i ? q.lineTo(X, Y) : q.moveTo(X, Y); }); q.closePath(); });
  const ornament = (pts, sep, sd, gap = 0.42) => { const f = inPoly(pts), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); k.p(poly(...pts), { c: hex('#0a1a1e'), r: 0.4, m: 0.4, z: 0.42 }); for (const L of streams([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], sep, sd, { amp: 0.6, sx: 22, sy: 18, k: 13, len: 40, min: 7, inside: f, n: 16000 })) { k.p(line(L), { c: GO[1], w: sep * gap * 1.35, r: 0.3, m: 0.8, z: 0.6 }); k.p(line(L), { c: GO[3], w: sep * gap * 0.75, r: 0.22, m: 0.85, z: 0.8 }); } };
  // --- ствол: алые газовая трубка и колодка ---
  k.p(poly([-352, 0], [6, 0], [6, 119], [-246, 119], [-246, 216], [-352, 216]), { c: RED[2], r: 0.22, m: 0.6, z: 0.5 }); for (const x of [-340, -258, -120, -12]) G(line([[x, 0], [x, 119]]), 2.6); k.p(star(-298, 84, 17), { c: GO[3], r: 0.24, m: 0.85, z: 0.75 });
  // --- сияние: лучи вокруг головы дамы ---
  const cx = 712, cy = 158, r0 = 132, r1 = 158, halo = P(q => q.arc(cx, cy, r1, 0, TAU));
  const redZone = P(q => { q.moveTo(372, 0); q.lineTo(1010, 0); q.lineTo(1000, 62); q.quadraticCurveTo(900, 96, 860, 130); q.lineTo(cx, cy); q.lineTo(690, 300); q.lineTo(372, 300); q.quadraticCurveTo(394, 150, 372, 0); q.closePath(); });
  const rg = k.C.createRadialGradient(cx, cy, r0, cx, cy, 360); [[0, RED[3]], [0.35, RED[2]], [1, RED[1]]].forEach(([t, c]) => rg.addColorStop(t, rgb(c))); k.p(redZone, { c: rg, r: 0.28, m: 0.35, z: 0.5 });
  for (let i = 0; i < 128; i++) { const a = i / 128 * TAU, l = i % 4 === 0 ? 360 : i % 2 ? 205 : 270 + 40 * R(), wd = i % 4 === 0 ? 0.0105 : 0.0062, q = poly([cx + Math.cos(a - wd) * (r1 + 5), cy + Math.sin(a - wd) * (r1 + 5)], [cx + Math.cos(a) * l, cy + Math.sin(a) * l], [cx + Math.cos(a + wd) * (r1 + 5), cy + Math.sin(a + wd) * (r1 + 5)]); k.p(q, { c: i % 4 ? GO[3] : GO[4], r: 0.24, m: 0.85, z: 0.75, clip: redZone }); }
  k.p(halo, { c: TE(0.28), r: 0.3, m: 0.4, z: 0.46 }); for (let i = 0; i < 96; i++) { const a = i / 96 * TAU, l = i % 3 ? 14 : 25; G(line([[cx + Math.cos(a) * (r1 - 4), cy + Math.sin(a) * (r1 - 4)], [cx + Math.cos(a) * (r1 - 4 - l), cy + Math.sin(a) * (r1 - 4 - l)]]), i % 3 ? 1.5 : 2.4); }
  G(halo, 4); G(circ(cx, cy, r1 + 7), 1.6);
  G(P(q => { q.moveTo(372, 0); q.quadraticCurveTo(394, 150, 372, 300); }), 3.4); G(P(q => { q.moveTo(364, 0); q.quadraticCurveTo(386, 150, 364, 300); }), 1.5);
  // --- цевьё: орнамент, фазы луны, золотые «пиксели» ---
  k.p(rect(0, 0, 46, 300), { c: RED[1], r: 0.3, m: 0.4, z: 0.5 }); for (const x of [3, 46, 52]) G(line([[x, 0], [x, 300]]), 2.4); for (let i = 0; i < 7; i++) GF(rh(24, 42 + i * 32, 9, 13, 0), i % 2 ? GO[3] : IVO);
  ornament([[56, 214], [98, 142], [336, 142], [360, 172], [362, 300], [56, 300]], 5.6, 5);
  k.p(P(q => { q.moveTo(86, 170); q.quadraticCurveTo(86, 138, 116, 138); q.lineTo(312, 138); q.quadraticCurveTo(342, 138, 342, 170); q.quadraticCurveTo(342, 202, 312, 202); q.lineTo(116, 202); q.quadraticCurveTo(86, 202, 86, 170); q.closePath(); }), { c: TE(0.2), r: 0.3, m: 0.4, z: 0.46 });
  [[116, 14, 0.72, 1], [160, 18, 0.25, 1], [213, 23, 9, 1], [266, 18, 0.25, -1], [310, 14, 0.72, -1]].forEach(([x, r, ph, d]) => { const y = 170; k.p(circ(x, y, r + 4), { c: hex('#081820'), r: 0.35, m: 0.4, z: 0.4 }); G(circ(x, y, r + 4), 2); k.p(circ(x, y, r), { c: IVO, r: 0.4, m: 0.1, z: 0.7 });
    if (ph < 9) { k.p(P(q => q.arc(x + d * r * (1.45 - ph), y, r * 1.02, 0, TAU)), { c: hex('#0b222c'), r: 0.35, m: 0.4, z: 0.45, clip: circ(x, y, r + 0.6) }); } else { k.p(circ(x - 7, y - 6, 5), { c: hex('#d9cba6'), z: 0.62 }); k.p(circ(x + 7, y + 3, 6.5), { c: hex('#dccfac'), z: 0.62 }); k.p(circ(x - 3, y + 11, 3.6), { c: hex('#d5c69e'), z: 0.62 }); } });
  for (let i = 0; i < 28; i++) for (let j = 0; j < 9; j++) { const x = 58 + i * 10.6, y = 32 + j * 10.6, p = 1.15 - i / 17; if (i > 21) continue; if ((i + j) % 2 === 0 ? R() < p : R() < p * 0.35 - 0.1) k.p(rect(x, y, 10, 10), { c: mixc(GO[1], GO[3], R()), r: 0.26, m: 0.8, z: 0.66 }); else if (R() < 0.05) k.p(rect(x, y, 10, 10), { c: IVO, r: 0.35, m: 0.2, z: 0.66 }); }
  // --- приклад и задняя часть: звёздное небо, созвездие ---
  for (let i = 0; i < 520; i++) { const x = k.r(-800, 2048), y = k.r(0, 799); if (x > 360 && x < 1290 && y < 295) continue; const s = R() ** 7 * 5 + 0.7; if (s > 2.6) k.p(rh(x, y, s * 1.5, s * 0.8, k.r(-0.5, 0.3)), { c: R() < 0.75 ? IVO : GO[3], r: 0.35, m: 0.2, z: 0.62 }); else k.p(circ(x, y, s), { c: mixc(IVO, hex('#8fd0d8'), R()), a: k.r(0.35, 1), r: 0.35 }); }
  { const C = [[1440, 236], [1530, 268], [1622, 214], [1716, 262], [1690, 352], [1806, 398], [1856, 300], [1716, 262]], X = [[1530, 268], [1572, 336], [1690, 352]]; for (const L of [C, X]) G(line(L), 1.5, 0.85); C.slice(0, 7).forEach(([x, y], i) => { k.p(circ(x, y, 12), { c: TE(0.3), blur: 3 }); GF(star(x, y, i % 3 === 1 ? 19 : 14), GO[4]); }); GF(star(1572, 336, 14), GO[4]); }
  G(line([[1962, 150], [1962, 372], [1905, 520]]), 3.4); G(line([[1978, 150], [1978, 376], [1920, 530]]), 1.8); k.p(star(2012, 452, 34, 0.17), { c: GO[4], r: 0.24, m: 0.85, z: 0.75 }); for (const [y, r] of [[222, 13], [262, 9], [292, 6]]) GF(star(2012, y, r), GO[3]);
  ornament([[1160, 60], [1300, 150], [1418, 186], [1412, 214], [1352, 252], [1330, 318], [1188, 300], [1206, 210]], 5.6, 9);
  G(line([[1424, 180], [1417, 217], [1357, 256], [1334, 322]]), 2.6);
  // --- рукоять ---
  { const g = [[1056, 300], [1230, 300], [1206, 350], [1262, 512], [1206, 586], [1174, 560], [1108, 388], [1056, 372]]; ornament(g, 5.6, 13); G(poly(...g), 3); }
  // --- магазин: (u поперёк от передней кромки, v вниз) ---
  { const f = spline([[624, 255], [606, 380], [536, 510], [388, 648]], 40), b = spline([[850, 262], [812, 410], [724, 575], [512, 806]], 40), M = (u, v) => { const i = clamp(v, 0, 1) * (f.length - 1) | 0, t = v - 0; const a = f[i], c = b[i]; return [lerp(a[0], c[0], u), lerp(a[1], c[1], u) + (t > 1 ? 20 : 0)]; };
    const strip = (u0, u1, v0 = 0, v1 = 1) => { const o = []; for (let i = 0; i <= 40; i++) o.push(M(u0, lerp(v0, v1, i / 40))); for (let i = 40; i >= 0; i--) o.push(M(u1, lerp(v0, v1, i / 40))); return poly(...o); };
    k.C.save(); const mg = k.C.createLinearGradient(640, 280, 520, 780); [[0, RED[2]], [0.55, RED[1]], [1, hex('#741226')]].forEach(([t, c]) => mg.addColorStop(t, rgb(c))); k.p(strip(-0.06, 1.06), { c: mg, r: 0.28, m: 0.35, z: 0.5 }); k.C.restore();
    const cl = strip(-0.06, 1.06); k.p(strip(-0.06, 0.2), { c: TE(0.22), r: 0.3, m: 0.4, z: 0.46 }); G(strip(0.2, 0.2), 2.4); for (let i = 1; i < 21; i++) { const v = i / 21; k.p(line([M(-0.05, v), M(0.15, v - 0.012)]), { c: RED[2], w: 4, r: 0.25, m: 0.5, z: 0.7 }); }
    // низ рассыпается ромбами в тёмное
    for (let i = 0; i < 34; i++) for (let j = 0; j < 11; j++) { const v = 0.36 + i * 0.0195, u = 0.24 + (j + (i % 2) * 0.5) * 0.074, p = sstep(0.42, 0.98, v + (u - 0.5) * 0.25); if (u > 1 || R() > p * 1.15) continue; const [x, y] = M(u, v), t = lerp(0.25, 0.85, v), c = R(); k.p(rh(x, y, 11.6, 11.6, t), { c: c < 0.62 ? TE(0.25 + R() * 0.2) : c < 0.86 ? mixc(GO[1], GO[3], R()) : IVO, r: 0.28, m: c < 0.62 ? 0.4 : 0.7, z: 0.6, clip: cl }); }
    for (let i = 0; i < 26; i++) { const [x, y] = M(k.r(0.45, 0.98), k.r(0.08, 0.6)); k.p(rh(x, y, k.r(3, 8), k.r(2, 5), k.r(0, 3)), { c: R() < 0.6 ? GO[3] : TE(0.3), r: 0.26, m: 0.7, z: 0.62, clip: cl }); }
    for (let i = 0; i < 12; i++) { const v = 0.07 + i * 0.079, [x, y] = M(0.36 + 0.035 * Math.sin(i * 1.9), v), s = 25 - i * 0.7; k.p(star(x, y, s + 3, 0.23, lerp(0.05, 0.75, v)), { c: [60, 6, 18], a: 0.55, blur: 2 }); k.p(star(x, y, s, 0.19, lerp(0.05, 0.75, v)), { c: IVO, r: 0.32, m: 0.25, z: 0.72 }); } }
  // === дама ===
  const FS = 1.52, fx = 660, fy = 160, F = (pts) => pts.map(([x, y]) => [fx + x * FS, fy + y * FS]), sp = (pts, n = 12) => { const q = F(pts), L = spline(q, n); L.push(q[q.length - 1]); return L; };
  // волосы: пряди от головы назад волной; end — куда приходят, w — ширина
  const lock = (pts, wd, sd, tone = 0) => { const L = spline(pts, 26), W1 = t => wd * (0.3 + 0.7 * Math.sin(Math.PI * clamp(0.2 + t * 0.62))) * (1 - sstep(0.78, 1, t)) + 0.4, body = ribbon(L, W1), r = rng(sd), bw = Math.max(5, wd / 6 | 0);
    k.p(body, { c: INK, w: 4.4, r: 0.4, m: 0.1, z: 0.3 }); const g = k.C.createLinearGradient(L[0][0], 0, L[L.length - 1][0], 0); [[0, mixc(GO[1], GO[2], 0.35 + tone)], [0.4, GO[3]], [0.62, mixc(GO[2], GO[1], 0.25 - tone)], [0.85, GO[3]], [1, GO[2]]].forEach(([t, c]) => g.addColorStop(t, rgb(c))); k.p(body, { c: g, r: 0.3, m: 0.45, z: 0.6 });
    const off = (s, t0, t1) => { const o = []; for (let i = Math.floor(t0 * (L.length - 1)); i <= t1 * (L.length - 1); i++) { const t = i / (L.length - 1), a = tang(L, i) + Math.PI / 2, q = W1(t) * s; o.push([L[i][0] + Math.cos(a) * q, L[i][1] + Math.sin(a) * q]); } return o; };
    for (let i = 0; i < bw * 5; i++) { const s = r() * 1.9 - 0.95, t0 = r() * 0.55, t1 = Math.min(1, t0 + 0.25 + r() * 0.6), o = off(s, t0, t1); if (o.length < 6) continue; const d = r(); k.p(ribbon(o, t => (0.35 + d * 1.1) * Math.sin(Math.PI * clamp(t * 0.96 + 0.02)) + 0.1), d < 0.45 ? { c: GO[0], a: 0.75, r: 0.35, m: 0.3, z: 0.48 } : { c: d < 0.75 ? GO[4] : GO[1], a: 0.8, r: 0.24, m: 0.55, z: 0.72 }); }
    k.p(ribbon(off(0.45, 0.08, 0.8), t => wd * 0.07 * Math.sin(Math.PI * t)), { c: GO[4], a: 0.7, r: 0.2, m: 0.5, z: 0.75, blur: 1.4 }); };
  // задние пряди
  lock([[742, 150], [850, 232], [960, 222], [1070, 168], [1160, 168], [1196, 226], [1160, 262]], 30, 1, -0.1);
  lock([[735, 200], [812, 268], [905, 262], [985, 236], [1052, 250], [1064, 286]], 17, 2, -0.15);
  lock([[738, 100], [836, 104], [948, 164], [1058, 120], [1165, 92], [1236, 150], [1218, 214]], 33, 3, 0);
  // шея и ворот
  const neck = [...sp([[17, 50], [18, 66], [13, 80], [5, 96]]), ...sp([[52, 96], [47, 74], [48, 40]])];
  const skin = k.C.createLinearGradient(fx - 14, 0, fx + 72, 0); [[0, '#fbe3c4'], [0.35, '#f4c99f'], [0.75, '#d99a6c'], [1, '#a9623e']].forEach(([t, c]) => skin.addColorStop(t, c));
  k.p(poly(...neck), { c: INK, w: 4, r: 0.4, z: 0.4 }); k.p(poly(...neck), { c: skin, r: 0.42, m: 0.02, z: 0.6 });
  k.p(line(sp([[14, 60], [26, 64], [44, 50]])), { c: hex('#8a4527'), w: 17, a: 0.5, blur: 6, clip: poly(...neck) });
  { const cq = ribbon(sp([[-4, 83], [14, 88], [34, 87], [58, 79]]), () => 7.5); k.p(cq, { c: INK, w: 3 }); GF(cq, GO[2]); for (let i = 0; i < 6; i++) { const [x, y] = F([[1 + i * 9.6, 85.6 - (i > 3 ? (i - 3) * 1.8 : 0)]])[0]; k.p(circ(x, y, 3.6), { c: i % 2 ? RED[2] : IVO, r: 0.15, m: 0.2, z: 0.85 }); } }
  // лицо
  const prof = sp([[14, -36], [6, -24], [1.6, -12], [1, -4], [4, 2.5], [1.6, 9], [-3.4, 17], [-7.6, 22.6], [-6.4, 25.6], [-1.6, 27.4], [-1.4, 30.2], [-5, 33.6], [-4.8, 35.6], [-1.6, 37], [-4.2, 39.4], [-3.4, 42.6], [0.6, 45.2], [-0.4, 49.6], [1.8, 54.6], [8, 57], [20, 53.4], [35, 44], [45, 28]], 14), face = poly(...prof, ...F([[52, 0], [46, -34]]));
  k.p(face, { c: INK, w: 4.4, r: 0.4, z: 0.4 }); k.p(face, { c: skin, r: 0.4, m: 0.02, z: 0.62 });
  const sh = (pts, c, wd, a, bl) => k.p(line(sp(pts)), { c: hex(c), w: wd * FS, a, blur: bl * S, clip: face }), dot = (x, y, a, b, c, o, bl) => { const [X, Y] = F([[x, y]])[0]; k.p(ell(X, Y, a * FS, b * FS), { c: hex(c), a: o, blur: bl * S, clip: face }); };
  sh([[12, 58], [24, 52], [38, 42], [46, 26]], '#a85c38', 9, 0.6, 4); sh([[5, -2], [9, 1], [16, -1]], '#b86f4a', 5, 0.5, 2.5); dot(17, 25, 9, 6.5, '#e8705a', 0.5, 5); dot(3, 23, 3.4, 2.4, '#c4754f', 0.55, 1.6); dot(4, 46, 4, 1.6, '#b86a48', 0.55, 1.5); dot(9, 13, 6, 5, '#fff0d8', 0.6, 3); dot(-0.5, 14, 1.6, 5, '#fff4e0', 0.8, 1.2); dot(4, 51.5, 3, 2, '#fff0dc', 0.6, 1.4); dot(8, -16, 6, 9, '#fff0da', 0.55, 4);
  const pen = (pts, wd, c = INK, a = 1) => k.p(ribbon(sp(pts), t => wd * FS * (0.15 + Math.sin(Math.PI * clamp(t * 0.95 + 0.03)))), { c, r: 0.4, m: 0, z: 0.56, a, clip: undefined });
  // бровь, прикрытое веко с ресницами, тень и стрелка
  pen([[3.2, -5.4], [8, -9.4], [15, -9.2], [21.5, -5]], 0.85, hex('#6b3410')); dot(10.6, 2.4, 5.8, 3.6, '#c9772f', 0.6, 1.4); dot(10, 1.2, 5, 2, '#f2c050', 0.75, 1); pen([[5.4, 2.4], [9, -1.6], [15, -1.2], [19, 2.6]], 0.3, hex('#8a4a22'));
  pen([[4.4, 4.6], [6.6, 7], [11, 7.4], [16, 5.4], [20, 2.4]], 0.85); for (const [x, y, dx, dy] of [[4.6, 5.2, -3.6, 1.6], [6, 6.6, -3.4, 3], [8.2, 7.4, -2.2, 4], [10.8, 7.6, -0.8, 4.3], [13.4, 6.8, 1, 4]]) pen([[x, y], [x + dx * 0.45, y + dy * 0.62], [x + dx, y + dy]], 0.32);
  // ноздря, губы
  pen([[-3.4, 24.8], [-1.4, 23.2], [0.6, 24.8]], 0.4, hex('#7a3520')); pen([[1.6, 20], [3.6, 23], [1.8, 25.6]], 0.3, hex('#a35c3a'));
  const lip = (pts, c) => k.p(poly(...sp(pts)), { c, r: 0.18, m: 0.05, z: 0.68 }); lip([[-1.6, 31], [-5, 33.4], [-4.8, 35.8], [-1.4, 37], [3, 36.8], [7.4, 36.2], [3, 33.4], [-1.6, 31]], hex('#b3202f')); lip([[-1.6, 37], [-4.2, 39.4], [-3.2, 42.2], [1, 42], [4.6, 39.6], [7.4, 36.4], [2, 37.2], [-1.6, 37]], hex('#d8404a')); pen([[-2, 37], [2.4, 37.3], [8, 36]], 0.34, hex('#4a0c14')); dot(-1.4, 39.4, 1.6, 0.8, '#ffc0b4', 0.8, 0.6);
  // передние пряди закрывают висок и щёку
  lock([[684, 112], [742, 116], [788, 186], [872, 206], [968, 148], [1084, 66], [1198, 96], [1262, 176], [1212, 250]], 34, 4, 0.1);
  lock([[694, 124], [736, 158], [752, 214], [806, 262], [878, 246], [920, 262]], 15, 5, 0.1);
  lock([[688, 108], [720, 134], [730, 186], [724, 232], [742, 278], [728, 300]], 9, 6, 0.15);
  lock([[740, 96], [840, 88], [930, 118], [1020, 96], [1096, 82], [1150, 116]], 13, 7, 0.15);
  { const [x, y] = [732, 236]; k.p(circ(x, y, 9), { c: INK, w: 3 }); GF(circ(x, y, 7), GO[3]); GF(star(x, y + 22, 15), GO[4]); }
  // диадема: полумесяц и лучи
  { const band = ribbon(spline([[676, 122], [704, 104], [738, 92], [776, 88]], 16), () => 5.6), sk = (x, y, a, l, wd) => { const q = poly([x + Math.cos(a - 1.57) * wd, y + Math.sin(a - 1.57) * wd], [x + Math.cos(a) * l, y + Math.sin(a) * l], [x + Math.cos(a + 1.57) * wd, y + Math.sin(a + 1.57) * wd]); k.p(q, { c: INK, w: 3 }); GF(q, GO[3]); G(line([[x, y], [x + Math.cos(a) * l * 0.8, y + Math.sin(a) * l * 0.8]]), 1.3); };
    [[684, 114, -2.05, 34, 4.5], [698, 106, -1.93, 50, 5], [732, 93, -1.7, 48, 5], [750, 90, -1.6, 40, 5], [768, 88, -1.5, 30, 4.5]].forEach(a => sk(...a)); k.p(band, { c: INK, w: 3.4 }); GF(band, GO[2]); for (let i = 0; i < 6; i++) k.p(circ(684 + i * 17, 115 - i * 7 + i * i * 0.45, 2.6), { c: i % 2 ? IVO : RED[2], r: 0.15, z: 0.85 });
    const mx = 707, my = 74, moon = P(q => { q.arc(mx, my, 20, 0.5, 0.5 + 4.6); q.arc(mx + 5.5, my - 5.5, 15.5, 0.25 + 4.6, 0.75, true); q.closePath(); }); k.p(moon, { c: INK, w: 4 }); GF(moon, GO[4]); k.p(star(mx + 5, my - 6, 10), { c: IVO, r: 0.25, m: 0.3, z: 0.85 }); }
  // концы волос рассыпаются золотыми квадратами
  for (let i = 0; i < 12; i++) for (let j = 0; j < 20; j++) { const x = 1108 + i * 11, y = 74 + j * 11, p = sstep(1100, 1235, x) * 0.55; if ((i + j) % 2 || R() > p) continue; const c = R(); k.p(rect(x, y, 10.6, 10.6), { c: c < 0.62 ? TE(0.2) : c < 0.88 ? GO[4] : IVO, r: 0.28, m: 0.5, z: 0.64 }); }
  // золотые заклёпки ствольной коробки
  for (const [x, y] of [[527, 178], [578, 178], [1155, 221], [1234, 181], [864, 330]]) { k.p(circ(x, y, 12), { c: INK, a: 0.5, blur: 2 }); GF(circ(x, y, 10.5), GO[2]); GF(circ(x - 2, y - 2, 5), GO[4]); }
  // спуск, планка (рисунок взят из места над прикладом)
  k.p(poly([975, 272], [1062, 272], [1040, 300], [1030, 345], [980, 366]), { c: GO[2], r: 0.24, m: 0.85, z: 0.6 }); k.p(rect(1560, 0, 340, 92), { c: hex('#141d22'), r: 0.45, m: 0.7, z: 0.5 });
  for (const q of ['C', 'R', 'M', 'H']) k[q].setTransform(1, 0, 0, 1, 0, 0);
  k.age({ blot: 0.05, grain: 0.03, rough: 0.05, scratches: 60, col: '#c8d4d6' }); k.cover([rect(0, 0, w, h)]); return k.out();
};
