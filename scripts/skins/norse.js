// ---- скандинавское плетение ----
// Нити по линиям paths переплетаются: на каждой линии «над» и «под» чередуются. st(path, w, o) рисует нить; gap — зазор у пересечения.
function interlace(k, paths, w, st, gap) {
  const X = [], per = paths.map(() => []), bx = paths.map(L => [Math.min(...L.map(p => p[0])), Math.max(...L.map(p => p[0])), Math.min(...L.map(p => p[1])), Math.max(...L.map(p => p[1]))]);
  for (let a = 0; a < paths.length; a++) for (let b = a; b < paths.length; b++) {
    if (bx[a][0] > bx[b][1] || bx[b][0] > bx[a][1] || bx[a][2] > bx[b][3] || bx[b][2] > bx[a][3]) continue;
    const A = paths[a], B = paths[b];
    for (let i = 0; i + 1 < A.length; i++) for (let j = a === b ? i + 3 : 0; j + 1 < B.length; j++) {
      const [x1, y1] = A[i], [x2, y2] = A[i + 1], [x3, y3] = B[j], [x4, y4] = B[j + 1]; if (Math.abs(x1 - x3) > 30 || Math.abs(y1 - y3) > 30) continue;
      const d = (x2 - x1) * (y4 - y3) - (y2 - y1) * (x4 - x3); if (!d) continue; const t = ((x3 - x1) * (y4 - y3) - (y3 - y1) * (x4 - x3)) / d, u = ((x3 - x1) * (y2 - y1) - (y3 - y1) * (x2 - x1)) / d;
      if (t < 0 || t >= 1 || u < 0 || u >= 1) continue; if (a === b && i === 0 && j === A.length - 2) continue;
      const c = { p: [[a, i + t], [b, j + u]], o: -1 }; per[a].push([i + t, c, 0]); per[b].push([j + u, c, 1]); X.push(c);
    }
  }
  per.forEach(l => l.sort((p, q) => p[0] - q[0]));
  for (const l of per) { let ph = 0; const f = l.findIndex(e => e[1].o >= 0); if (f >= 0) ph = ((l[f][1].o === l[f][2] ? 0 : 1) + f) % 2; l.forEach(([, c, s], i) => { if (c.o < 0) c.o = (i + ph) % 2 === 0 ? s : 1 - s; }); }
  for (const L of paths) st(line(L), w, 0);
  for (const c of X) { const [a, t] = c.p[c.o], L = paths[a], seg = [], need = w * 1.05; let i = Math.floor(t), s = 0; const m = [lerp(L[i][0], L[i + 1][0], t - i), lerp(L[i][1], L[i + 1][1], t - i)];
    let A = [m], B = [m]; for (let j = i, p = m; j >= 0 && s < need; j--) { s += Math.hypot(L[j][0] - p[0], L[j][1] - p[1]); p = L[j]; A.unshift(p); } s = 0; for (let j = i + 1, p = m; j < L.length && s < need; j++) { s += Math.hypot(L[j][0] - p[0], L[j][1] - p[1]); p = L[j]; B.push(p); }
    seg.push(...A, ...B.slice(1)); st(line(seg), w, gap); }
}
// плетёнка, заполняющая область inside(x, y): решётка со случайными разрывами, свободные концы закручены спиралью
function knotfield(inside, [x0, y0, x1, y1], cell, seed, { brk = 0.24, warp = 0.35, spiral = 1, wd = 6 } = {}) {
  const R = rng(seed), nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell), P = (i, j) => { const x = x0 + i * cell, y = y0 + j * cell; return [x + (fbm(x / 70, y / 70, 2, seed) - 0.5) * cell * 2 * warp, y + (fbm(x / 70 + 50, y / 70, 2, seed) - 0.5) * cell * 2 * warp]; };
  const ok = new Map(), key = (i, j) => i + ',' + j; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) if ((i + j) % 2 === 0) { const [x, y] = P(i, j); if (inside(x, y)) { const r = R(); ok.set(key(i, j), r < brk / 2 ? 'h' : r < brk ? 'v' : 'x'); } }
  // разрывы не должны стоять рядом — иначе петли распадаются
  for (const [q, v] of ok) if (v !== 'x') { const [i, j] = q.split(',').map(Number); for (const [a, b] of [[1, 1], [1, -1], [2, 0], [0, 2], [-1, 1], [-1, -1]]) { const n = key(i + a, j + b); if (ok.get(n) && ok.get(n) !== 'x') ok.set(n, 'x'); } }
  const D = [[-1, -1], [1, -1], [1, 1], [-1, 1]], mid = (i, j, d) => [i + D[d][0] / 2, j + D[d][1] / 2], mk = (m) => m[0] + ',' + m[1], next = { x: [2, 3, 0, 1], h: [1, 0, 3, 2], v: [3, 2, 1, 0] };
  const seen = new Set(), step = (i, j, d) => {   // вошли в узел (i, j) со стороны d -> выходная сторона или -1 (конец нити)
    const v = ok.get(key(i, j)); if (v) return next[v][d]; const arr = [0, 1, 2, 3].filter(q => ok.has(key(i + D[q][0], j + D[q][1]))); if (arr.length === 2) return arr[0] === d ? arr[1] : arr[0];
    if (arr.length === 3) { const lone = arr.find(q => !arr.includes((q + 1) % 4) || !arr.includes((q + 3) % 4)); if (d === lone) return -1; return arr.find(q => q !== d && q !== lone); } return -1; };
  const walk = (i, j, d) => { const pts = []; let end = false; for (let n = 0; n < 900; n++) { const o = step(i, j, d); if (o < 0) { end = [i, j]; break; } const m = mid(i, j, o), v = ok.get(key(i, j)); if (v !== 'x') pts.push([i, j, 0.45, o, d]); const id = mk(m); if (seen.has(id)) { end = null; break; } seen.add(id); pts.push(m); i += D[o][0]; j += D[o][1]; d = (o + 2) % 4; } return { pts, end }; };
  const out = [];
  for (const q of ok.keys()) { const [i, j] = q.split(',').map(Number); for (const d of [0, 1, 2, 3]) { const m = mid(i, j, d); if (seen.has(mk(m))) continue; seen.add(mk(m));
    const f = walk(i, j, d), closed = f.end === null, g = closed ? null : walk(i + D[d][0], j + D[d][1], (d + 2) % 4), raw = [...(g ? g.pts.slice().reverse() : []), m, ...f.pts];
    const pts = raw.filter(p => p.length === 2).map(([a, b]) => P(a, b)); if (closed) pts.push(pts[0]); if (pts.length < 3) continue;
    const S = spline(closed ? [pts[pts.length - 2], ...pts, pts[1]] : pts, 10); let L = closed ? S.slice(10, S.length - 9) : [...S, pts[pts.length - 1]];
    if (!closed) for (const e of [0, 1]) { if (e) L.reverse(); const n = L.length - 1, a = Math.atan2(L[n][1] - L[n - 3][1], L[n][0] - L[n - 3][0]), s = R() < 0.5 ? 1 : -1, r0 = cell * spiral; let [x, y] = L[n], h = a; const add = []; for (let t = 0, r = r0; t < 90 && r > wd * 0.95; t++) { r = r0 - (wd + 4.5) * Math.abs(h - a) / TAU; h += s * 2.6 / Math.max(r, 3); x += Math.cos(h) * 2.6; y += Math.sin(h) * 2.6; add.push([x, y]); } L = [...L, ...add]; if (e) L.reverse(); }
    out.push(L); } }
  return out;
}
// линии тока плавного случайного поля на равном расстоянии sep друг от друга
function streams([x0, y0, x1, y1], sep, sd, { amp = 1.25, sx = 78, sy = 64, k = 7.5, len = 75, min = 14, inside = () => true, n = 1500 } = {}) {
  const R = rng(sd), G = new Map(), gk = (x, y) => Math.floor(x / sep) + ',' + Math.floor(y / sep), all = [];
  const near = (x, y, me, d) => { const a = Math.floor(x / sep), b = Math.floor(y / sep); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of G.get((a + i) + ',' + (b + j)) || []) if (p[2] !== me && (p[0] - x) ** 2 + (p[1] - y) ** 2 < d * d) return true; return false; };
  const ang = (x, y) => Math.sin((x - x0) / 62 + sd) * amp + (fbm(x / sx, y / sy, 2, sd) - 0.5) * k, st = Math.min(2.5, sep / 4);
  for (let id = 0; id < n; id++) { const X = lerp(x0, x1, R()), Y = lerp(y0, y1, R()); if (!inside(X, Y) || near(X, Y, id, sep)) continue;
    const half = (dir) => { let x = X, y = Y; const o = []; for (let i = 0; i < len; i++) { const a = ang(x, y); x += Math.cos(a) * st * dir; y += Math.sin(a) * st * dir; if (x < x0 || x > x1 || y < y0 - 8 || y > y1 + 8 || !inside(x, y) || near(x, y, id, sep * 0.72)) break; o.push([x, y]); } return o; };
    const L = [...half(-1).reverse(), [X, Y], ...half(1)]; if (L.length < min) continue; for (const [x, y] of L) { const q = gk(x, y); (G.get(q) || G.set(q, []).get(q)).push([x, y, id]); } all.push(L); }
  return all;
}
const inPoly = (pts) => (x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((pts[i][1] > y) !== (pts[j][1] > y) && x < (pts[j][0] - pts[i][0]) * (y - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0]) c = !c; return c; };
const shrink = (f, d) => (x, y) => f(x, y) && f(x - d, y) && f(x + d, y) && f(x, y - d) && f(x, y + d);
const RUNES = { f: [[0, 0, 0, 10], [0, 4, 5, 1], [0, 7, 5, 4]], u: [[0, 0, 0, 10], [0, 0, 5, 3], [5, 3, 5, 10]], a: [[0, 0, 0, 10], [0, 0, 5, 3], [0, 4, 5, 7]], r: [[0, 0, 0, 10], [0, 0, 5, 2.5], [5, 2.5, 0, 5], [0, 5, 5, 10]], e: [[0, 0, 0, 10], [0, 0, 2.5, 3], [2.5, 3, 5, 0], [5, 0, 5, 10]], n: [[2.5, 0, 2.5, 10], [0, 3.5, 5, 6.5]], x: [[0, 0, 5, 10], [5, 0, 0, 10]], t: [[2.5, 0, 2.5, 10], [2.5, 0, 0, 3], [2.5, 0, 5, 3]], h: [[0, 0, 0, 10], [5, 0, 5, 10], [0, 3.5, 5, 6.5]] };

// «Фьорд»: ложа — синий перламутр с серебряной плетёнкой, остальное — резная кость. Рисунок на всё оружие, 4096 × 774.
ART['awp-fjord'] = () => {
  const w = 4096, h = 774, k = new Kit(h, 17, w), sky = ramp([[0, '#5a58c8'], [0.16, '#3f68d2'], [0.42, '#3a78d6'], [0.62, '#3a92e0'], [0.82, '#42b2ea'], [1, '#5ac8f0']]);
  const IV = ['#6e6148', '#a3967a', '#cfc5a9', '#e9e3cf'].map(hex), ivr = ramp([[0, IV[0]], [0.35, IV[1]], [0.65, IV[2]], [1, IV[3]]]);
  // --- кость: основа, поры, лёгкая желтизна ---
  k.px((x, y) => { const n = fbm(x / 120, y / 60, 4, 5), g = fbm(x / 9, y / 3.2, 3, 7); return { c: ivr(0.66 + (n - 0.5) * 0.3 + (g - 0.5) * 0.1), r: 0.52 + (g - 0.5) * 0.12, m: 0.05, z: 0.5 + (g - 0.5) * 0.03 }; });
  const silver = (q, s, gap, dim = 1) => { const t = [[1, '#5d86c4', 0.6], [0.78, '#a9c6ea', 0.74], [0.5, '#e4f0fb', 0.88], [0.22, '#ffffff', 0.95]]; k.p(q, { c: hex('#0a1650'), w: s + (gap ? 5.5 : 4), r: 0.42, m: 0.4, z: 0.3 }); for (const [a, c, z] of t) k.p(q, { c: hex(c), w: s * a, r: 0.2, m: 0.55, z, a: dim }); };
  const bone = (q, s, gap) => { k.p(q, { c: IV[0], w: s + (gap ? 4.5 : 3.5), r: 0.75, m: 0, z: 0.28 }); for (const [a, c, z] of [[1, IV[1], 0.6], [0.72, IV[2], 0.76], [0.4, IV[3], 0.9]]) k.p(q, { c, w: s * a, r: 0.42, m: 0, z }); };
  // --- ложа ---
  const stock = [[1645, 296], [2500, 296], [2770, 296], [3000, 300], [3070, 338], [3928, 338], [3928, 716], [3750, 712], [3730, 628], [3570, 630], [3475, 735], [3300, 750], [3200, 774], [3110, 774], [3085, 690], [3060, 560], [2990, 610], [2870, 610], [2820, 560], [2480, 540], [2330, 465], [1645, 465]], S = poly(...stock), hole = [3287, 550];
  k.px((x, y) => { const c = sky((x - 1650) / 2280), n = fbm(x / 160, y / 90, 4, 21), sh = 0.5 + 0.5 * Math.sin(x / 95 + n * 9 + y / 60), hb = Math.abs(((x + (Math.floor(y / 7) % 2 ? y : -y)) % 9 + 9) % 9 - 4.5) < 0.9;   // перелив и тонкая гравировка «ёлочкой»
    const m = mixc(c, hex('#7a4fe0'), clamp(sh * 0.34 * (1 - (x - 1650) / 3000))), q = 0.86 + 0.3 * n; return { c: m.map(v => Math.min(255, v * q * (hb ? 0.82 : 1))), r: 0.24 + (n - 0.5) * 0.12, m: 0.62, z: hb ? 0.46 : 0.5 }; }, [1640, 290, 3930, 774]);
  // границы ложи наружу возвращаем кости
  const outside = (f) => k.p(P(q => { q.rect(1640, 290, 2290, 484); q.addPath(S); }), f);
  // поле под узор: тёмно-синее, с двойной серебряной каймой
  const field = (pts, o = {}) => { const q = poly(...pts); k.p(q, { c: hex(o.c || '#173f9c'), a: o.a ?? 0.7, r: 0.36, m: 0.5, z: 0.40 }); if (o.edge !== 0) { silver(q, o.edge || 4.2, 0); } return inPoly(pts); };
  const weave = (pts, cell, sd, wd, o = {}) => { const f = field(pts, o), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), cut = o.hole ? (x, y) => ((x - hole[0]) / 142) ** 2 + ((y - hole[1]) / 122) ** 2 > 1 : () => true; interlace(k, knotfield(shrink((x, y) => f(x, y) && cut(x, y), cell * 0.75), [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], cell, sd, { wd, ...o }), wd, silver, 1); };
  // косичка в пазу цевья и кармашек
  { const y0 = 341, a = []; field([[1785, 326], [2330, 326], [2342, 341], [2330, 356], [1785, 356]], { edge: 2.6 }); for (const s of [0, 1]) { const L = []; for (let x = 1794; x <= 2326; x += 2) L.push([x, y0 + Math.cos((x - 1794) / 26 * Math.PI + s * Math.PI) * 8.5]); a.push(L); } interlace(k, a, 4.6, silver, 1); }
  weave([[1678, 328], [1772, 328], [1772, 412], [1678, 412]], 13, 5, 5, { edge: 3, brk: 0.3 });
  // ромб с треугольниками и полосы на цевье
  { const f = [[1800, 409], [1880, 374], [2230, 374], [2318, 409], [2262, 440], [1880, 440]]; field(f); const D = (cx, cy, a, b) => poly([cx - a, cy], [cx, cy - b], [cx + a, cy], [cx, cy + b]);
    for (const [cx, a, b] of [[2050, 92, 29], [1925, 26, 20], [2176, 26, 20]]) { silver(D(cx, 407, a, b), 3.2, 0); k.p(D(cx, 407, a * 0.55, b * 0.55), { c: hex('#2f78e0'), r: 0.25, m: 0.6, z: 0.55 }); silver(D(cx, 407, a * 0.55, b * 0.55), 2.2, 0); }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = 2050 + s * (36 + i * 13); silver(line([[x, 407 - 24 + i * 5], [x + s * 7, 407], [x, 407 + 24 - i * 5]]), 2, 0); }
    silver(line([[1660, 432], [1800, 432]]), 3, 0); silver(line([[1660, 444], [1850, 444], [1880, 452], [2290, 452]]), 3, 0); }
  // середина: крупная плетёнка; над скобой — пояс из треугольников
  weave([[2366, 318], [2760, 318], [2985, 330], [3022, 384], [2852, 392], [2818, 520], [2520, 500], [2394, 440], [2352, 380]], 21, 11, 8, { brk: 0.3 });
  { const y0 = 402, y1 = 440, x0 = 2872, x1 = 3118; field([[x0, y0], [x1, y0], [x1 + 14, (y0 + y1) / 2], [x1, y1], [x0, y1]]); const n = 7, s = (x1 - x0) / n; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const u = i % 2, a = x0 + i * s, q = j * 9; silver(line(u ? [[a + 3 + q, y1 - 5], [a + s * 0.5 + q * 0.5 + 2, y0 + 5]] : [[a + 3 + q, y0 + 5], [a + s * 0.5 + q * 0.5 + 2, y1 - 5]]), 2.4, 0); } }
  // руны вдоль гребня
  { let x = 3112; silver(line([[3090, 352], [3470, 352]]), 2.6, 0); silver(line([[3108, 386], [3470, 386]]), 2.6, 0); for (const c of 'arenaxfaturxhanter') { for (const [a, b, d, e] of RUNES[c]) silver(line([[x + a * 1.9, 358 + b * 2.2], [x + d * 1.9, 358 + e * 2.2]]), 2.6, 0); x += 20; } }
  // рукоять вокруг отверстия, приклад, пятка
  weave([[3120, 452], [3250, 402], [3390, 404], [3466, 470], [3530, 585], [3462, 712], [3300, 728], [3200, 756], [3124, 756], [3100, 640]], 20, 23, 7.6, { hole: true, brk: 0.26 });
  weave([[3484, 352], [3808, 352], [3808, 454], [3912, 454], [3912, 592], [3582, 592], [3546, 560], [3478, 440]], 24, 37, 9, { brk: 0.3 });
  weave([[3764, 622], [3914, 622], [3914, 698], [3772, 698]], 17, 41, 6.5, { brk: 0.2 });
  for (const r of [0, 9]) silver(ell(hole[0], hole[1], 124 + r, 104 + r), 3, 0);
  // --- кость: резьба ---
  const ivRect = (x, y, a, b, t = 0.66) => k.px((X, Y) => { const n = fbm(X / 120, Y / 60, 4, 5), g = fbm(X / 9, Y / 3.2, 3, 7); return { c: ivr(t + (n - 0.5) * 0.3 + (g - 0.5) * 0.1), r: 0.5, m: 0.04, z: 0.5 }; }, [x, y, x + a, y + b]);
  // резные волны: линии тока плавного поля на равном расстоянии, концы сужаются, часть закручена
  const waves = (x0, y0, x1, y1, sep, wd, sd, amp = 1.25) => { const all = streams([x0, y0, x1, y1], sep, sd, { amp }), F = L => clamp(L.length / 45, 0.55, 1), W1 = (L, s) => t => s * wd * F(L) * Math.sin(Math.PI * clamp(t * 0.93 + 0.04)) ** 0.55;
    for (const L of all) k.p(ribbon(L, W1(L, 1)), { c: IV[0], w: 4.5, r: 0.75, z: 0.25 });
    for (const L of all) { k.p(ribbon(L, W1(L, 1)), { c: IV[2], r: 0.45, z: 0.66 }); k.p(ribbon(L, W1(L, 0.55)), { c: IV[3], r: 0.38, z: 0.85, blur: 1 }); } };
  // прицел: середина y 120, полуширина 97
  k.p(rect(2130, 0, 1050, 262), { c: ivr(0.5), r: 0.5, m: 0.04, z: 0.5 }); ivRect(2130, 0, 1050, 262, 0.5);
  waves(2170, 23, 2500, 217, 19, 6.2, 3); waves(2852, 23, 3086, 217, 18, 5.8, 9);
  for (const [a, b] of [[2140, 2166], [3090, 3172]]) { k.p(rect(a, 0, b - a, 262), { c: IV[1], r: 0.45, z: 0.62 }); k.p(rect(a, 0, 3, 262), { c: IV[0], z: 0.3 }); k.p(rect(b - 3, 0, 3, 262), { c: IV[0], z: 0.3 }); }
  for (let i = 0; i < 5; i++) { const y = 38 + i * 41, L = []; for (let t = 0; t < 9.5; t += 0.2) L.push([3130 + Math.cos(t) * (15 - t * 1.4), y + Math.sin(t) * (15 - t * 1.4)]); bone(line(L), 3, 0); }
  k.p(rect(2598, 0, 154, 262), { c: hex('#8a7c60'), r: 0.5, m: 0.1, z: 0.5 }); for (const x of [2604, 2612, 2738, 2746]) k.p(line([[x, 0], [x, 262]]), { c: IV[0], w: 2.5, z: 0.35 }); for (const r of [18, 27, 36, 44]) k.p(circ(2675, 118, r), { c: r % 2 ? IV[3] : IV[0], w: 2.6, r: 0.5, z: r % 2 ? 0.75 : 0.3 }); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; k.p(line([[2675 + Math.cos(a) * 30, 118 + Math.sin(a) * 30], [2675 + Math.cos(a) * 41, 118 + Math.sin(a) * 41]]), { c: IV[2], w: 3, z: 0.7 }); }
  // кольца прицела — синие
  const ring = (x0, x1, y0, y1, u) => { k.px((x, y) => { const n = fbm(x / 60, y / 60, 3, 9); return { c: mixc(sky(u + (y - y0) / (y1 - y0) * 0.25), hex('#8a5cf0'), 0.45 * n + 0.1).map(v => v * (0.85 + 0.3 * n)), r: 0.24, m: 0.65, z: 0.5 }; }, [x0, y0, x1, y1]); };
  for (const x of [2503, 2779]) { ring(x, x + 71, 0, 262, 0.1); for (const y of [214, 238]) silver(line([[x + 14, y - 8], [x + 35, y + 8], [x + 57, y - 8]]), 3, 0); for (const y of [92, 148]) silver(line([[x + 8, y], [x + 63, y]]), 2.6, 0); }
  // ствол: середина y 680, полоса 620…740; спереди витые ленты, дальше чешуя
  k.px((x, y) => { const v = (y - 620) / 120, tw = x < 640 ? 1 - sstep(560, 640, x) : 0, a = (x / 74 + v * 1.5) % 1, ta = Math.min(a, 1 - a) * 2, hb = sstep(0.12, 0.5, ta), ln = v * 4, row = Math.floor(ln), fy = Math.abs(ln - row - 0.5) * 2, fx = ((x / 40 + (row % 2) * 0.5 + v * 0.8) % 1 + 1) % 1, e = fx - (1 - fy * fy) * 0.34, t = e < 0 ? e + 1 : e, hs = sstep(0, 0.16, t) * (1 - 0.55 * t) * (0.55 + 0.45 * (1 - fy ** 4)), q = lerp(hs, hb * 0.9, tw), n = fbm(x / 60, y / 30, 3, 13);
    return { c: ivr(clamp(0.12 + q * 0.92 + (n - 0.5) * 0.25)), r: lerp(0.72, 0.4, q), m: 0.05, z: 0.25 + q * 0.6 }; }, [300, 612, 2430, 748]);
  k.p(rect(0, 612, 62, 136), { c: hex('#3a3e46'), r: 0.4, m: 0.85, z: 0.5 }); ring(180, 298, 612, 748, 0.02); for (const x of [190, 288]) silver(line([[x, 612], [x, 748]]), 3, 0); for (const y of [650, 680, 710]) silver(poly([239, y - 11], [254, y], [239, y + 11], [224, y]), 2.6, 0);
  for (const x of [70, 80, 172, 306, 316]) k.p(line([[x, 612], [x, 748]]), { c: IV[0], w: 3, z: 0.3 });
  // ствольная коробка (перенесена влево вверх): планка тёмная, бок — сетка и узел
  k.p(rect(0, 0, 680, 24), { c: hex('#2a2e36'), r: 0.5, m: 0.7, z: 0.5 }); k.px((x, y) => { const a = Math.abs((x + y * 1.7) % 15 - 7.5) / 7.5, b = Math.abs((x - y * 1.7 + 900) % 15 - 7.5) / 7.5, q = Math.min(a, b); return { c: ivr(0.45 + q * 0.4), r: 0.5, m: 0.05, z: 0.4 + q * 0.3 }; }, [10, 30, 440, 66]);
  { const f = inPoly([[452, 24], [660, 24], [660, 104], [452, 104]]); interlace(k, knotfield(shrink(f, 8), [452, 24, 660, 104], 15, 53, { brk: 0.25, wd: 5 }), 5, bone, 1); }
  // магазин, щека, затылок, рукоятка затвора, сошки
    { const f = inPoly([[3244, 40], [3494, 58], [3494, 126], [3244, 112]]); interlace(k, knotfield(shrink(f, 7), [3240, 40, 3500, 130], 17, 61, { brk: 0.3, wd: 5.4 }), 5.4, bone, 1); }
  ivRect(3488, 284, 436, 54, 0.6); waves(3496, 286, 3916, 336, 15, 4.8, 71, 0.6);
  ivRect(3922, 290, 174, 484, 0.68); for (const x of [3932, 3940, 4078]) k.p(line([[x, 290], [x, 774]]), { c: IV[0], w: 3, r: 0.7, z: 0.3 });
  for (let i = 0; i < 8; i++) { const y = 300 + i * 58, u = i % 2; for (const [s, wd] of [[1, 5], [0.62, 4], [0.26, 3.4]]) { const cx = 4008, cy = y + 29, a = 54 * s, b = 25 * s; bone(u ? poly([cx - a, cy - b], [cx + a, cy - b], [cx, cy + b]) : poly([cx - a, cy + b], [cx + a, cy + b], [cx, cy - b]), wd, 0); } }
  k.p(rect(690, 40, 170, 160), { c: ivr(0.6), r: 0.4, m: 0.05, z: 0.5 }); for (const y of [90, 104, 118]) k.p(line([[690, y], [860, y]]), { c: IV[0], w: 3, z: 0.3 });
  for (const x of [1000, 1065, 1325, 1385, 1510]) k.p(line([[x, 52], [x, 122]]), { c: IV[0], w: 3, z: 0.35 });
  k.age({ blot: 0.05, grain: 0.03, rough: 0.05, scratches: 90, col: '#cfd8e6' });
  k.cover([rect(0, 0, w, h)]); return k.out();
};
