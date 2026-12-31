// «Караван-сарай» — своя карта для режима «Закладка бомбы».
// Планировка придумана для этой игры (не копия карт других игр): база террористов на юге, спецназа — на севере,
// две точки закладки — двор A на северо-востоке и рынок B на северо-западе; к каждой ведут длинный путь и путь через площадь.
// Геометрия строится здесь, свет считает bake.py, в игру попадает готовый файл.
import * as THREE from '../../public/vendor/three/build/three.module.min.js';
import { rng, mats, Parts, ONE, mul, _m4, _s4, TRS, hquad, abox, lbox, decalQ, frameAt, ramp, cart, cylAB } from './kit.mjs';
import { crate3, palm3, foliage, cable, board, wm, om, vtx as V, bar, window3, winHole, facade } from './detail.mjs';
import { front, stall3, sandbags, lamp3, sail3, dentils, roofJunk } from './town.mjs';
import { portal } from './arches.mjs';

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

const LAMPS = [[-14, 3.4, 34, 1, 0], [3, 3.3, 20, -1, 0], [26, 3.5, 20, 1, 0], [36, 3.4, 22, -1, 0], [-34, 3.1, 4, -1, 0], [-34, 3.1, 20, -1, 0], [-42, 3.1, 12, 1, 0], [-6.5, 3.1, -15.2, 0, 1], [-18, 3.4, -13, -1, 0], [18, 3.4, -28, 1, 0], [-9, 3.2, -24, 1, 0], [0, 3.3, -30, -1, 0]];
const SIGNS = [[29, -34, 0, 1], [-31, -30, 0, 1], [41.5, -12, 0, -1], [8.7, 30, 0, 1], [-8.7, 30, 0, 1], [-34, 30.8, -1, 0]];
const busy = (x, z) => SIGNS.some(([a, b]) => Math.hypot(a - x, b - z) < 2) || LAMPS.some(([a, , b]) => Math.hypot(a - x, b - z) < 0.7);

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
function buildGround(P, M, g) {
  const drift = (x, z) => { let s = 0; for (let j = -2; j < 2; j++) for (let i = -2; i < 2; i++) { const c = cellAt(g, x + i - X0, z + j - Z0), k = (i >= -1 && i < 1 && j >= -1 && j < 1) ? 1 : 0.35; if (c === SAND) s += 0.3 * k; else if (!c) s += 0.11 * k; } return Math.min(1, s + 0.2 + 0.16 * Math.sin(x * 0.55 + 1.3 * Math.sin(z * 0.31)) * Math.sin(z * 0.47 + x * 0.13)); };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const t = g[i + j * NX]; if (!t) continue;
    const gb = P.gb(t === SAND ? M.sand : M.pave, true, false), T = t === SAND ? 4 : 3, x0 = X0 + i, z0 = Z0 + j;
    for (const [x, z] of [[x0, z0 + 1], [x0 + 1, z0 + 1], [x0 + 1, z0], [x0, z0]]) gb.v(x, 0, z, 0, 1, 0, x / T, -z / T, [1, 1, 1, t === SAND ? 0 : drift(x, z)]); gb.quad();
  }
}

// галерея: у стен под навесом двери и лотки не ставим там, где проход узкий
const blocked = (x, z) => x > -10 && x < -3 && z > -19 && z < -14;
function buildHouses(P, M, g, R) {
  const houses = makeHouses(g, R);
  const trim = P.gb(M.trim), wood = P.gb(M.wood, false), viga = new THREE.CylinderGeometry(0.075, 0.085, 0.5, 7, 1), at = (F, u, o) => [F.ax + F.dx * u + F.nx * o, F.az + F.dz * u + F.nz * o];
  const dome = new THREE.SphereGeometry(1, 22, 11, 0, Math.PI * 2, 0, Math.PI / 2), drum = new THREE.CylinderGeometry(1, 1, 1, 22, 1, true);
  for (const h of houses) {
    const mat = M.plaster[h.mat], gb = P.gb(mat), H = h.h, tint = h.tint;
    hquad(gb, [[h.x0, h.z1], [h.x1, h.z1], [h.x1, h.z0], [h.x0, h.z0]], H, true, 4, tint);
    const win = ['arch', 'shut', 'lattice'][(h.style * 7 | 0) % 3], dado = [0.55, 1.05, 1.4][(h.style * 13 | 0) % 3], runs = runsOf(g, h);
    // части стен, закрытые соседними домами: видны только выше чужой крыши — без окон
    for (let s = 0; s < 4; s++) { const len = s < 2 ? h.w : h.d; let a = 0; const rs = runs.filter((r) => r.s === s).sort((p, q) => p.a - q.a); for (const r of [...rs, { a: len, b: len }]) { if (r.a > a) { const F = frameOf(h, { s, a, b: r.a }); facade(gb, F, 0, F.L, 0, 0, H, 4, tint, [], null, 6); } a = r.b; } }
    for (const r of runs) {
      const F = frameOf(h, r), L = F.L, eL = F.eL ? 1 : 0, eR = F.eR ? 1 : 0;
      front(P, M, F, L, { gl: 0, gr: 0, H, dado, tint, mat, win, eL, eR, busyAt: (u) => busy(...at(F, u, 0)), noDoor: blocked(...at(F, L / 2, 0.6)) }, R);
      const cap = (y0, y1, o1, c = ONE, i = 0.3) => lbox(trim, F, -o1 * eL, L + o1 * eR, y0, y1, -i, o1, 'fbtlr', 2, c);
      if (h.style < 0.34) { cap(H - 0.18, H + 0.06, 0.16); cap(H - 0.34, H - 0.18, 0.08, [0.9, 0.87, 0.82], 0); }
      else if (h.style < 0.68) { cap(H - 0.1, H + 0.1, 0.17); dentils(P, M, F, 0, L, H - 0.34, 0.24, 0.13); cap(H - 0.46, H - 0.34, 0.07, ONE, 0); }
      else { cap(H - 0.12, H + 0.04, 0.14); const n = Math.max(1, Math.round(L / 1.5)), st = L / n; for (let k = 0; k < n; k++) { const u = (k + 0.5) * st; lbox(trim, F, u - 0.36, u + 0.36, H + 0.04, H + 0.42, -0.24, 0.05, 'fklrt', 2, ONE); lbox(trim, F, u - 0.18, u + 0.18, H + 0.42, H + 0.68, -0.24, 0.05, 'fklrt', 2, ONE); } }
      if (L >= 2 && H > 5.4) lbox(P.gb(M.trim, false), F, -0.05 * eL, L + 0.05 * eR, 3.05, 3.19, 0, 0.06, 'fbtlr', 2, ONE);
      if (h.style < 0.22 && H >= 5) for (let u = 0.6; u < L - 0.4; u += 1.15) { const [x, z] = at(F, u, 0.2); _m4.makeRotationFromEuler(new THREE.Euler(F.nz ? Math.PI / 2 : 0, 0, F.nx ? Math.PI / 2 : 0)); _m4.setPosition(x, H - 0.62, z); wood.add(viga, _m4, [0.85, 0.8, 0.75]); }
    }
    if (R() < 0.6) roofJunk(P, M, h.x0, h.z0, h.x1, h.z1, H, R);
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
  const trim = P.gb(M.trim), wood = P.gb(M.wood), plasterA = P.gb(M.plaster[0]), sign = P.gb(M.sign, false, false), boxG = new THREE.BoxGeometry(1, 1, 1), F_ = frameAt;
  const crate = (x, z, s, y = 0, ry = (R() - 0.5) * 0.3) => crate3(P, M, x, y, z, s, ry, R);
  const barrel = (x, z) => P.model(['barrelB', 'barrelR', 'wine', 'barrelB'][R() * 4 | 0], om(x, 0, z, R() * 6), [0.8 + R() * 0.3, 0.8 + R() * 0.3, 0.8 + R() * 0.3], { solid: 0.8 });
  const jar = new THREE.LatheGeometry([[0, 0], [0.16, 0], [0.3, 0.22], [0.34, 0.45], [0.26, 0.68], [0.15, 0.8], [0.15, 0.88], [0.21, 0.93], [0.16, 0.93], [0.1, 0.82], [0.1, 0.6], [0, 0.58]].map(([a, b]) => new THREE.Vector2(a, b)), 16);
  const jug = (x, z, s = 1) => { const v = 0.85 + R() * 0.3; P.gb(V(M.plain)).add(jar, TRS(x, 0, z, 0, 0, 0, s), [0.56 * v, 0.27 * v, 0.14 * v]); };
  const bags = (x, z, n, ry, rows = 3) => sandbags(P, M, x, 0, z, n, ry, R, rows);
  // --- двор террористов ---
  crate(-12, 31.5, 1.25); crate(-12.05, 31.55, 0.9, 1.25); crate(-10.7, 31.3, 0.9);
  barrel(12.6, 31.3); barrel(13.2, 32.2); crate(9, 41.2, 0.9); crate(-4.5, 41.3, 0.9);
  // --- средняя улица ---
  crate(2.3, 24, 0.9); crate(2.35, 22.9, 0.9); barrel(-2.5, 14.5); barrel(-2.4, 15.3);
  // --- площадь: колодец ---
  {
    const pr = [[1.42, 0], [1.38, 0.72], [1.47, 0.74], [1.47, 0.86], [1.02, 0.86], [1.02, 0.1]].map(([a, b]) => new THREE.Vector2(a, b)), rg = new THREE.LatheGeometry(pr, 26).toNonIndexed(), uv = rg.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 2.5, uv.getY(k) * 0.8); P.gb(M.ash).add(rg, TRS(0, 0, -1), ONE);
    P.gb(M.water, true, false).add(new THREE.CircleGeometry(1.05, 20).rotateX(-Math.PI / 2), TRS(0, 0.35, -1), [0.03, 0.08, 0.09]);
    for (const s of [-1, 1]) wood.add(boxG, TRS(s * 1.2, 0.85 + 0.8, -1, 0, 0, 0).scale(_s4.set(0.16, 1.6, 0.16)));
    wood.add(boxG, TRS(0, 2.42, -1).scale(_s4.set(2.7, 0.16, 0.16)));
    const ng = P.gb(M.wood, false); ng.add(boxG, TRS(0, 2.0, -1).scale(_s4.set(0.03, 0.7, 0.03)));
    P.model('bucket', om(0, 1.2, -1, 0.6), ONE); { const g = P.gb(M.crate); const T = 1.6; for (const s of [-1, 1]) { const L = Math.hypot(0.95, 0.55), n = [0, 0.95 / L, s * 0.55 / L], q = [[-1.55, 2.55, s * 0.95 - 1], [1.55, 2.55, s * 0.95 - 1], [1.55, 3.1, -1], [-1.55, 3.1, -1]]; const o = s > 0 ? [0, 1, 2, 3] : [1, 0, 3, 2]; for (const f of [1, -1]) { for (const k of f > 0 ? o : [...o].reverse()) g.v(q[k][0], q[k][1] - (f < 0 ? 0.05 : 0), q[k][2], n[0] * f, n[1] * f, n[2] * f, q[k][0] / T, (k > 1 ? L : 0) / T, ONE); g.quad(); } } }
  }
  crate(8.6, 6.3, 1.25); crate(-9.2, -6, 0.9); crate(-8.9, 6.8, 0.9);
  // --- северный переулок ---
  barrel(-4.6, -13); crate(-0.6, -24.2, 0.9);
  // --- длинная A ---
  crate(27, 25, 1.25); crate(27.05, 25.05, 0.9, 1.25); crate(27.1, 26.3, 0.9);
  crate(38.5, 7, 1.25); crate(38.6, 8.35, 0.9); barrel(26.6, 0); barrel(27.3, -0.6); crate(35.2, -6, 0.9);
  cart(wood, boxG, 33.2, 12, 0.25);
  // --- ворота во двор A: перемычка и открытые створки ---
  portal(P, M, F_(28, -10, 0, 1), 6, 0, 5.4, 2, 0.25, 5.75, 3.2, 1.6);
  abox(trim, 27.7, 5.4, -12.15, 34.3, 5.7, -9.85, 'XxzZyY', 2, ONE); for (let x = 28; x < 33.6; x += 1.2) abox(trim, x, 5.7, -11.9, x + 0.6, 6.2, -10.1, 'XxZzY', 2, ONE);
  for (const [x0, x1] of [[24.9, 27.85], [34.15, 37.1]]) { const f = F_(x1, -12.05, 0, -1), m = wm(f, 0, 0, 0); board(P, M.gate, m, 0, 0.05, 0, x1 - x0, 3.7, 0.13, ONE, 'XxYyZ', { collide: true, flat: true }); for (const y of [0.4, 1.9, 3.2]) board(P, V(M.metal), m, 0.05, y, 0.13, x1 - x0 - 0.05, y + 0.1, 0.15, [0.5, 0.45, 0.42], 'XxYyZ'); }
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
  stall3(P, M, frameAt(-38.5, -30, 0, 1), 3, R, 0);
  stall3(P, M, frameAt(-44, -21.5, 1, 0), 3, R, 1);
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
  for (const [z, nz] of [[-15, 1], [-18, -1]]) { const F = F_(nz > 0 ? -9 : -4, z, 0, nz); for (const uc of [1.5, 3.5]) { const gr = winHole(uc, 4.2, 'lattice'), m = wm(F, 0, 0, 0); board(P, M.dark, m, gr.u0, gr.y0, 0.001, gr.u1, gr.y1, 0.006, [0.05, 0.04, 0.03], 'Z'); for (let k = 0; k <= 9; k++) { const u = gr.u0 + k / 9, e = k % 9 ? 0.012 : 0.05; board(P, V(M.wood), m, u - e, gr.y0, 0, u + e, gr.y1, 0.04, ONE, 'XxZ'); } for (let k = 0; k <= 12; k++) { const y = gr.y0 + 1.35 * k / 12, e = k % 12 ? 0.012 : 0.05; board(P, V(M.wood), m, gr.u0, y - e, 0, gr.u1, y + e, 0.046, ONE, 'YyZ'); } } for (let u = 0.4; u < 5; u += 0.7) board(P, M.beam, wm(F, 0, 0, 0), u - 0.09, 3.2, -0.3, u + 0.09, 3.4, 0.28, ONE, 'XxyYZ'); }
  const arch = (f, L, top, th, a, b, sp, ri) => { portal(P, M, f, L, 0, top, th, a, b, sp, ri, { hidden: () => true }); };
  arch(F_(10, -1, -1, 0), 5, 4.5, 0.8, 0.4, 4.6, 2.6, 1.45); arch(F_(-10, -4, 1, 0), 5, 4.5, 0.8, 0.4, 4.6, 2.6, 1.45);
  arch(F_(-9, -10, 0, 1), 5, 4.5, 0.8, 0.4, 4.6, 2.6, 1.45); arch(F_(3, 8, 0, -1), 6, 4.9, 0.8, 0.4, 5.6, 2.8, 1.65);
  for (const [x0, z0, x1, z1, y] of [[9.95, -6, 10.85, -1, 4.5], [-10.85, -4, -9.95, 1, 4.5], [-9, -10.85, -4, -9.95, 4.5], [-3, 7.95, 3, 8.85, 4.9]]) abox(trim, x0, y, z0, x1, y + 0.18, z1, 'XxZzYy', 2, ONE);
  // --- пальмы ---
  for (const [x, z, h] of [[-12.5, 40.5, 6], [12.5, 40.5, 5.4], [-8.5, 6.6, 5.8], [8.4, -8.6, 6.3], [35, 31, 6], [42.6, -13.6, 5.5], [-43, -10, 6.2], [-11, -41.2, 5.6], [11, -41.2, 6.1]]) palm3(P, M, x, z, h, R);
  // --- фонари, мешки, кувшины, навесы, провода ---
  for (const [x, y, z, nx, nz] of LAMPS) lamp3(P, M, F_(x, z, nx, nz), 0, y);
  bags(1.5, 27.6, 4, 0.1); bags(30, 14, 4, 0); bags(27.6, -21, 4, 1.4); bags(-30, -15.6, 5, 0.1); bags(-26, -22.5, 3, 0.8); bags(4.5, -36, 4, 0.05); bags(-38.2, 36, 3, 1.5);
  for (const [x, z, s] of [[13.4, 39.4, 1], [13.3, 38.6, 0.8], [2.5, 12.4, 1], [2.55, 11.7, 0.75], [-9.4, 4.4, 1], [9.4, -9.3, 0.85], [39.4, 13.4, 1], [18.6, -14, 1], [43.4, -14.6, 0.8], [-43.3, -28.6, 1], [-42.7, -29.2, 0.75], [-18.6, -21.4, 0.9], [-11.4, -34.6, 0.9], [-34.6, 32.4, 0.9]]) jug(x, z, s);
  sail3(P, M, [[-3, 5.2, 16.2], [3, 5, 16.4], [3, 5.3, 19.6], [-3, 5.1, 19.2]], 0.45, 0, ONE, R); sail3(P, M, [[26, 5.6, 27], [36, 5.4, 27.4], [36, 5.5, 31], [26, 5.7, 30.6]], 0.6, 1, ONE, R); sail3(P, M, [[-44, 5.2, -14], [-37.5, 4.7, -14.4], [-37.6, 4.8, -18.4], [-44, 5.1, -18.8]], 0.4, 0, ONE, R); sail3(P, M, [[-16, 5.4, -9], [-12, 5.2, -9.2], [-12, 5.3, -12.4], [-16, 5.5, -12]], 0.35, 1, ONE, R);
  for (const x of [-37.55]) for (const z of [-14.4, -18.4]) board(P, M.beam, om(x, 0, z), -0.06, 0, -0.06, 0.06, 4.8, 0.06, ONE, 'XxZz', { collide: true });
  const wires = (a, b, g) => { cable(P, M, a, b, g, 0.014); cable(P, M, [a[0], a[1] - 0.12, a[2]], [b[0], b[1] - 0.08, b[2]], g * 1.25, 0.01); };
  wires([-3, 5.6, 26], [3, 5.7, 24], 0.35); wires([-3, 5.4, 12], [3, 5.5, 13.4], 0.35); wires([26, 5.8, 8], [36, 6, 5], 0.6); wires([26, 5.7, 36], [36, 5.8, 33], 0.6); wires([-9, 5.5, -24], [0, 5.6, -25], 0.45); wires([12, 5.4, -14], [16, 5.5, -16], 0.3); wires([18, 5.8, -20], [18.5, 5.8, -33.9], 0.6);
  P.model('mil', om(20, 0, -31.4, 0.4), ONE, { solid: 1 }); P.model('ammo', om(-37.4, 0, -28.6, 0.1), ONE, { solid: 1 }); P.model('ammo', om(8.8, 0, -41.3, 0.05), ONE, { solid: 1 }); P.model('bench', om(-13.4, 0, 37, Math.PI / 2), ONE, { solid: 0.9 }); P.model('tyre', om(35.6, 0, 1.5, 0.3, -0.18), ONE); P.model('canB', om(-3.8, 0, -28.2, 0.8), ONE, { solid: 0.8 });
  // --- буквы точек и указатели ---
  const sg = (F, uc, yc, s, cell, flip) => decalQ(sign, F, uc - s / 2, uc + s / 2, yc - s / 2, yc + s / 2, 0.03, flip ? [(cell + 1) / 3, 0, cell / 3, 1] : [cell / 3, 0, (cell + 1) / 3, 1]);
  sg(frameAt(29, -34, 0, 1), 0, 2.5, 2.3, 0);           // A — на северной стене двора A
  sg(frameAt(-31, -30, 0, 1), 0, 2.6, 2.3, 1);          // B — на северной стене рынка
  sg(frameAt(41.5, -12, 0, -1), 0, 2.4, 1.6, 0);        // A у ворот (со стороны двора)
  const t = frameAt(8, 30, 0, 1); sg(t, 0, 3.75, 1.3, 0); sg(t, 1.4, 3.75, 1.1, 2);   // «A →» во дворе террористов
  const b = frameAt(-8, 30, 0, 1); sg(b, 0, 3.75, 1.3, 1); sg(b, -1.4, 3.75, 1.1, 2, true);   // «← B»: стрелка отражена
  sg(frameAt(-34, 30.8, -1, 0), 0, 2.4, 1.5, 1);        // B на стене прохода к галерее
}

const M = { ...mats(['ash', 'trim', 'pave', 'sand', 'crate', 'wood', 'beam', 'sign', 'fabric', 'rug', 'gate', 'gateW', 'shutG', 'shutB', 'dark', 'glass', 'water', 'bark', 'metal', 'plain'], ['leafy', 'cloth', 'sack', 'glow']), plaster: ['plasterA', 'plasterB'].map((name) => ({ name })) };
// дальние дома за стенами
function buildBackdrop(P, R) {
  const dome = new THREE.SphereGeometry(1, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), cyl = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true), trim = P.gb(M.trim), dk = P.gb(M.dark), pl = ['plasterA', 'plasterB', 'plasterC'].map((name) => ({ name }));
  for (let k = 0; k < 44; k++) {
    const a = k / 44 * Math.PI * 2 + R() * 0.1, d = 62 + R() * 26, w = 4 + R() * 5, dp = 4 + R() * 5, h = 8 + R() * 7, g = P.gb(pl[R() * 3 | 0]); let x = Math.cos(a) * d, z = Math.sin(a) * d; while (x + w > X0 - 2 && x - w < X1 + 2 && z + dp > Z0 - 2 && z - dp < Z1 + 2) { x += Math.cos(a); z += Math.sin(a); }
    abox(g, x - w, 0, z - dp, x + w, h, z + dp, 'XxZzY', 4, ONE); abox(trim, x - w - 0.2, h - 0.1, z - dp - 0.2, x + w + 0.2, h + 0.3, z + dp + 0.2, 'XxZzYy', 2, ONE);
    for (let i = 0; i < 6; i++) { const u = (i - 2.5) * w * 0.3, y = h - 2.6; abox(dk, x + u - 0.4, y, z - dp - 0.03, x + u + 0.4, y + 1.3, z + dp + 0.03, 'Zz', 2, [0.1, 0.09, 0.08]); abox(dk, x - w - 0.03, y, z + (i - 2.5) * dp * 0.3 - 0.4, x + w + 0.03, y + 1.3, z + (i - 2.5) * dp * 0.3 + 0.4, 'Xx', 2, [0.1, 0.09, 0.08]); }
    if (R() < 0.3) { const r = Math.min(w, dp) * 0.75; g.add(cyl, TRS(x, h + 0.8, z).scale(_s4.set(r * 1.03, 1.6, r * 1.03)), ONE); g.add(dome, TRS(x, h + 1.6, z).scale(_s4.set(r, r * 1.05, r)), ONE); }
  }
  for (const [x, z, h, r] of [[-30, -62, 25, 1.7], [60, -40, 23, 1.5], [-64, 26, 24, 1.6]]) { const g = P.gb(pl[1]); abox(g, x - r * 1.5, 0, z - r * 1.5, x + r * 1.5, h * 0.5, z + r * 1.5, 'XxZzY', 4, ONE); g.add(cyl, TRS(x, h * 0.68, z).scale(_s4.set(r, h * 0.4, r)), ONE); trim.add(new THREE.CylinderGeometry(r * 1.5, r, 0.9, 18), TRS(x, h * 0.86, z), ONE); trim.add(new THREE.CylinderGeometry(r * 1.5, r * 1.5, 0.9, 18), TRS(x, h * 0.86 + 0.9, z), ONE); g.add(cyl, TRS(x, h * 0.93, z).scale(_s4.set(r * 0.65, h * 0.14, r * 0.65)), ONE); g.add(dome, TRS(x, h, z).scale(_s4.set(r * 0.8, r * 1.1, r * 0.8)), ONE); }
}
export function build() {
  const R = rng(20261214), g = makeGrid(), P = new Parts(), B = new Parts();
  buildGround(P, M, g); buildHouses(P, M, g, R); buildProps(P, M, R); buildBackdrop(B, R);
  const eyes = []; for (let j = 1; j < NZ; j += 2) for (let i = 1; i < NX; i += 2) if (cellAt(g, i, j)) eyes.push([X0 + i + 0.5, 1.65, Z0 + j + 0.5]);
  const lamps = LAMPS.map(([x, y, z, nx, nz]) => ({ p: [x + nx * 0.42, y - 0.36, z + nz * 0.42], c: [1, 0.78, 0.54], i: 4.5 }));
  return { parts: [...P.m.values(), ...[...B.m.values()].map((e) => ({ ...e, far: true, collide: false }))], models: P.inst, eyes, lamps, cfg: { sun: [0.45, 0.8, 0.35], esun: [3.9, 3.35, 2.7] } };
}
