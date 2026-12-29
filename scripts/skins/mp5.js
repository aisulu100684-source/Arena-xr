// MP5: «Аркада» и «Гадюка»
const MP_H = 870;
const mpCover = (k) => k.cover([rect(14, 146, 552, 190), rect(562, 86, 760, 800), rect(340, 380, 360, H0(870)), rect(1858, 0, 190, MP_H), rect(560, 86, 640, 300)], [rect(0, 0, W, 86), rect(1048, 0, 125, 118), rect(1322, 0, 538, MP_H), circ(1238, 312, 17), circ(725, 405, 13), rect(655, 200, 530, 38)]);
function H0(v) { return v; }
ART['mp5-arcade'] = () => {
  const k = new Kit(MP_H, 47), H = MP_H, P5 = ['#ff3f8e', '#14d6c4', '#ffd13b', '#6a3df0', '#ff7a2f', '#fff6e6'];
  k.base(hex('#1b1440'), 0.42, 0, 0.45);
  // крупные плашки с волнистыми краями
  const blob = (x, y, rx, ry, c, s) => { const L = []; for (let i = 0; i <= 80; i++) { const a = i / 80 * TAU, r = 0.75 + 0.5 * fbm(Math.cos(a) * 1.3 + s, Math.sin(a) * 1.3 + s, 2, s | 0); L.push([x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r]); } const q = P(e => { L.forEach(([a, b], i) => i ? e.lineTo(a, b) : e.moveTo(a, b)); e.closePath(); }); k.p(q, { c: hex(c), r: 0.4, z: 0.52 }); return q; };
  const fills = []; for (const [x, y, a, b, c] of [[150, 240, 230, 110, 0], [470, 270, 190, 110, 1], [700, 130, 230, 90, 2], [980, 180, 190, 110, 0], [1220, 200, 150, 140, 1], [760, 340, 190, 90, 3], [1010, 350, 190, 90, 4], [630, 500, 130, 110, 0], [500, 690, 160, 130, 2], [390, 820, 130, 90, 1], [1090, 520, 170, 120, 3], [1160, 670, 150, 110, 4], [1930, 220, 160, 130, 4], [1980, 400, 120, 110, 1], [2000, 560, 110, 100, 0]]) fills.push([blob(x, y, a, b, P5[c], x * 0.13), c, x, y, a, b]);
  // узоры внутри плашек: точки, полосы, клетка, решётка
  fills.forEach(([q, c, x, y, a, b], i) => { const cc = hex(P5[[3, 5, 0, 2, 5][c] ?? 5]); const m = i % 4; if (m === 0) for (let u = x - a * 1.3; u < x + a * 1.3; u += 26) for (let v = y - b * 1.3, r = 0; v < y + b * 1.3; v += 22, r++) k.p(circ(u + (r & 1) * 13, v, 5.4), { c: cc, r: 0.4, z: 0.57, clip: q }); else if (m === 1) for (let u = -a * 2.6; u < a * 2.6; u += 30) k.p(line([[x + u, y - b * 1.4], [x + u + b * 1.6, y + b * 1.4]]), { c: cc, w: 9, r: 0.4, z: 0.57, clip: q }); else if (m === 2) for (let u = x - a * 1.3, j = 0; u < x + a * 1.3; u += 28, j++) for (let v = y - b * 1.3, r = 0; v < y + b * 1.3; v += 28, r++) { if ((j + r) & 1) k.p(rect(u, v, 28, 28), { c: cc, r: 0.4, z: 0.57, clip: q, a: 0.9 }); } else for (let v = y - b * 1.4; v < y + b * 1.4; v += 24) k.p(P(e => { e.moveTo(x - a * 1.4, v); for (let u = 0; u < a * 2.8; u += 30) { e.quadraticCurveTo(x - a * 1.4 + u + 7.5, v - 13, x - a * 1.4 + u + 15, v); e.quadraticCurveTo(x - a * 1.4 + u + 22.5, v + 13, x - a * 1.4 + u + 30, v); } }), { c: cc, w: 6, r: 0.4, z: 0.57, clip: q }); k.p(q, { c: hex('#120c30'), w: 7, r: 0.35, z: 0.5 }); });
  // конфетти: фигуры с жирным контуром и тенью
  const shape = (x, y, s, a, c, t) => { const rot = (pts) => pts.map(([u, v]) => [x + (u * Math.cos(a) - v * Math.sin(a)) * s, y + (u * Math.sin(a) + v * Math.cos(a)) * s]); let q, open = false;
    if (t === 0) q = poly(...rot([[0, -1], [0.9, 0.7], [-0.9, 0.7]])); else if (t === 1) q = circ(x, y, s * 0.8); else if (t === 2) { q = line(rot([[-1.5, 0.4], [-0.9, -0.5], [-0.3, 0.4], [0.3, -0.5], [0.9, 0.4], [1.5, -0.5]])); open = true; } else if (t === 3) q = poly(...rot([[-0.3, -1], [0.3, -1], [0.3, -0.3], [1, -0.3], [1, 0.3], [0.3, 0.3], [0.3, 1], [-0.3, 1], [-0.3, 0.3], [-1, 0.3], [-1, -0.3], [-0.3, -0.3]])); else if (t === 4) { q = P(e => e.arc(x, y, s, a, a + Math.PI)); q.closePath(); } else q = poly(...rot([[-0.75, -0.75], [0.75, -0.75], [0.75, 0.75], [-0.75, 0.75]]));
    const sh = new Path2D(); sh.addPath(q, new DOMMatrix([1, 0, 0, 1, 6, 7])); if (open) { k.p(sh, { c: hex('#120c30'), w: 13, z: 0.5 }); k.p(q, { c: hex('#120c30'), w: 13, z: 0.6 }); k.p(q, { c, w: 7.5, r: 0.35, z: 0.7 }); } else { k.p(sh, { c: hex('#120c30'), z: 0.5 }); k.p(q, { c, r: 0.35, z: 0.68 }); k.p(q, { c: hex('#120c30'), w: 5, z: 0.6 }); if (t === 1) k.p(circ(x, y, s * 0.35), { c: hex('#120c30'), z: 0.6 }); } };
  const used = []; for (let i = 0, n = 0; i < 4000 && n < 150; i++) { const x = k.r(0, W), y = k.r(90, H), s = k.r(13, 25); if (used.some(([a, b, r]) => Math.hypot(a - x, b - y) < r + s + 20)) continue; used.push([x, y, s]); shape(x, y, s, k.r(0, TAU), hex(P5[k.rnd() * 6 | 0]), k.rnd() * 6 | 0); n++; }
  // пиксельные значки (свои, 9×8)
  // кот, сердце, ракета
  const SP = [['#.....#..', '##...##..', '#######..', '#.###.#..', '#######.#', '###.###.#', '.#####..#', '.########'], ['.##...##.', '####.####', '#########', '#########', '.#######.', '..#####..', '...###...', '....#....'], ['....#....', '...###...', '...#.#...', '...###...', '..#####..', '.#######.', '.##.#.##.', '....#....']];
  for (const [x, y, u, t, c] of [[880, 118, 8, 0, 5], [1150, 300, 9, 1, 2], [270, 236, 9, 2, 5], [560, 600, 9, 0, 5], [1090, 590, 11, 1, 5], [1900, 230, 10, 2, 5]]) { SP[t].forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '#') k.p(rect(x + i * u - 3, y + j * u - 3, u + 6, u + 6), { c: hex('#120c30'), r: 0.35, z: 0.66 }); })); SP[t].forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '#') k.p(rect(x + i * u, y + j * u, u + 0.6, u + 0.6), { c: hex(P5[c]), r: 0.35, z: 0.8 }); })); }
  k.age({ blot: 0.04, grain: 0.05, rough: 0.06, scratches: 50 }); mpCover(k); return k.out();
};
ART['mp5-viper'] = () => {
  const k = new Kit(MP_H, 53), H = MP_H; k.base(hex('#0a120c'), 0.5, 0, 0.3);
  // чешуя ромбом: размер и цвет зависят от узора спины (зигзаг)
  const g = ramp([[0, '#0b1a10'], [0.3, '#1f4a22'], [0.55, '#5c8f2a'], [0.8, '#b9d14a'], [1, '#f0f3a0']]), dark = ramp([[0, '#050607'], [1, '#1f1a16']]), rust = ramp([[0, '#5a1c08'], [1, '#d8752a']]);
  // ось «спины»: вдоль коробки, на магазине и рукояти уходит вниз
  const sw = 25, sh = 15;
  for (let r = -2; r * sh < H + 40; r++) for (let j = -2; j * sw < W + 40; j++) {
    const x = j * sw + (r & 1) * sw / 2, y = r * sh, inMag = y > 400 && x < 760, inGrip = y > 420 && x > 760 && x < 1300, inStock = x > 1800; let v, u;
    if (inMag) { const c = 640 - ((y - 380) / 480) ** 1.6 * 240; v = (x - c) / 62; u = y / 1.35; } else if (inGrip) { const c = 1040 + (y - 420) * 0.36; v = (x - c) / 92; u = y / 1.35; } else if (inStock) { v = (x - 1945) / 80; u = y / 1.3; } else { const c = lerp(228, 215, clamp(x / 1200)); v = (y - c) / 128; u = x; }
    const zz = Math.abs(((u / 150) % 2 + 2) % 2 - 1) * 2 - 1, d = Math.abs(v - zz * 0.5), n = fbm(x / 60, y / 60, 3, 2), band = sstep(0.46, 0.34, d), edge = sstep(0.62, 0.5, d) * (1 - band), spot = sstep(0.3, 0.2, Math.hypot(((u / 150 + 0.5) % 1 + 1) % 1 - 0.5, (v + Math.sign(zz) * 0.95) * 0.62));
    let c = g(clamp(0.78 - Math.abs(v) * 0.32 + (n - 0.5) * 0.7)); c = mixc(c, g(1), edge * 0.75); c = mixc(c, rust(n), spot * 0.85); c = mixc(c, dark(n), band * 0.96);
    const jx = k.r(-0.7, 0.7), jy = k.r(-0.5, 0.5), q = P(e => { e.moveTo(x - sw * 0.56 + jx, y); e.quadraticCurveTo(x - sw * 0.2, y - sh * 0.86, x + sw * 0.1, y - sh * 0.82); e.quadraticCurveTo(x + sw * 0.5, y - sh * 0.4, x + sw * 0.6 + jx, y + jy); e.quadraticCurveTo(x + sw * 0.5, y + sh * 0.4, x + sw * 0.1, y + sh * 0.82); e.quadraticCurveTo(x - sw * 0.2, y + sh * 0.86, x - sw * 0.56 + jx, y); e.closePath(); });
    const f = k.r(0.85, 1.12); k.p(q, { c: c.map(z => z * f * 0.62), r: 0.42, m: 0.1, z: 0.55 }); const q2 = P(e => e.ellipse(x + 1, y - 1, sw * 0.4, sh * 0.5, 0, 0, TAU)); k.p(q2, { c: c.map(z => Math.min(255, z * f * 1.06)), r: 0.24, m: 0.2, z: 0.78 }); k.p(line([[x - sw * 0.34, y], [x + sw * 0.4, y]]), { c: c.map(z => Math.min(255, z * 1.35 + 14)), w: 1.7, r: 0.2, m: 0.2, z: 0.95, a: 0.8 });
  }
  k.age({ blot: 0.06, grain: 0.04, rough: 0.05, scratches: 30, col: '#8c9a70' }); mpCover(k); return k.out();
};
