// «Пески» — своя карта для режима «Закладка бомбы» в духе классических пустынных карт, но с собственной планировкой:
// слева длинная улица с воротами поднимается к террасе A, в центре — спуск к площади с балконом и воротами,
// справа — крытые ходы и зал со световым колодцем ведут во двор B. Уровни: 0 — площадь, 1.2 — улицы, 2.4 — террасы.
// Как и «Караван-сарай», строится кодом: сетка 1 м, у каждого участка своя высота пола (или уклон) и, если крытый, потолок.
import * as THREE from '../../public/vendor/three/build/three.module.min.js';
import { rng, mats, Parts, ONE, mul, _m4, _s4, TRS, hquad, abox, lbox, decalQ, awningQ, cylAB, frameAt, cart } from './kit.mjs';
import { facade, winHole, window3, doorHole, door3, crate3, palm3, foliage, cable, pipe, clothesline, board, wm, om, vtx as V, bar, pF, reveal, WIN } from './detail.mjs';
import { portal as portal0 } from './arches.mjs';
import { front, stall3, sandbags, lamp3, sail3, dentils, roofJunk, slab } from './town.mjs';

const X0 = -50, X1 = 48, Z0 = -50, Z1 = 50, NX = X1 - X0, NZ = Z1 - Z0;
const SAND = 1, PAVE = 2;
// участки: [x0, z0, x1, z1, покрытие, пол, { c — потолок, top — верх крыши, st — ступени }]
// пол — число или уклон ['x' | 'z', высота у x0/z0, высота у x1/z1]; при наложении главнее тот, что выше в списке
const AREAS = [
  [-8, 34, 22, 46, SAND, 2.4],                      // база террористов
  [-30, 36, -8, 42, SAND, 2.4], [-34, 36, -30, 42, SAND, ['x', 1.2, 2.4]],   // улица к воротам
  [-46, 34, -34, 42, PAVE, 1.2, { c: 5.4, top: 7.6 }],                       // ворота длинной улицы
  [-46, -12, -37, 34, SAND, 1.2], [-37, 6, -32, 14, SAND, 1.2],              // длинная улица и ниша
  [-46, -20, -37, -12, PAVE, ['z', 2.4, 1.2]],                                // подъём к A
  [-46, -43, -22, -20, PAVE, 2.4],                  // терраса A
  [-22, -43, -12, -38, PAVE, ['x', 2.4, 0]],        // спецназ → A
  [0, 22, 9, 34, SAND, ['z', 0, 2.4]], [0, 2, 9, 22, PAVE, 0],               // спуск и средняя улица
  [-10, -10, 9, 2, PAVE, 0], [-14, -8, -10, 2, PAVE, 0],                     // площадь
  [-14, 4, 0, 9, PAVE, ['x', 2.4, 0], { st: 14 }],  // лестница на балкон
  [-20, -24, -14, 9, PAVE, 2.4], [-22, -24, -20, -20, PAVE, 2.4, { c: 5.9, top: 7.4 }],   // балкон над площадью → A
  [-8, -14, -2, -10, PAVE, 0, { c: 4.7, top: 7.2 }], [-8, -32, -2, -14, PAVE, 0],         // ворота площади и переулок
  [-2, -24, 12, -19, PAVE, 0], [12, -24, 17, -19, PAVE, ['x', 0, 1.2]], [17, -24, 20, -19, PAVE, 1.2, { c: 5.3, top: 7.2 }],   // переулок → B
  [-12, -46, 16, -32, PAVE, 0],                     // база спецназа
  [16, -42, 30, -36, PAVE, 0], [24, -36, 30, -30, PAVE, ['z', 0, 1.2]],      // спецназ → B
  [20, -30, 44, -4, PAVE, 1.2],                     // двор B
  [22, 37, 32, 42, SAND, 2.4], [32, 36, 40, 42, PAVE, 2.4, { c: 6, top: 8 }],               // вход в крытый ход
  [34, 24, 40, 36, PAVE, ['z', 1.2, 2.4], { c: 6, top: 8 }],
  [34, 14, 38, 18, PAVE, 1.2], [30, 8, 42, 24, PAVE, 1.2, { c: 5.8, top: 7.8 }],            // зал, в середине — световой колодец
  [36, -4, 41, 8, PAVE, 1.2, { c: 5.1, top: 7.2 }],                          // выход во двор B
  [9, 10, 18, 15, PAVE, 0, { c: 4.8, top: 7 }], [18, 10, 28, 15, PAVE, ['x', 0, 1.2], { c: 4.8, top: 7 }], [28, 10, 30, 15, PAVE, 1.2, { c: 4.8, top: 7 }],   // нижний ход: площадь → зал
];
// фонари: [x, y, z, нормаль стены]
const LAMPS = [[-40, 4.2, 42, 0, -1], [36, 5, 42, 0, -1], [40, 4.6, 30, -1, 0], [42, 4, 20, -1, 0], [42, 4, 11, -1, 0], [30, 4, 20, 1, 0], [33, 4, 8, 0, 1], [36, 4, 2, 1, 0],
  [14, 3.2, 10, 0, 1], [24, 3.8, 15, 0, -1], [-21, 5, -24, 0, 1], [-8, 3.4, -12, 1, 0]];

// ковры, пальмы, буквы: [x, z, нормаль стены, …]; рядом с ними окна и двери не ставятся
const RUGS = [[-46, 9.5, 1, 0, 2.6], [9, 0.8, -1, 0, 1.4], [-20, -10, 1, 0, 3.8], [2, -32, 0, -1, 1.5], [26, -4, 0, -1, 2.7], [13, 46, 0, -1, 3.9]];
const PALMS = [[20.6, 44.8, 6], [-32.8, 12.2, 5.6], [-24, -28.6, 5.8], [-9, 1, 6.4], [21.4, -5.4, 6], [-10.8, -44.8, 6.2], [43.2, -28.9, 5.4], [-45, 32, 6.2]];
const SIGNS = [[-35, -43, 0, 1], [32, -30, 0, 1], [-4, 34, 0, 1], [15, 34, 0, 1], [-46, 21, 1, 0], [42, 16, -1, 0], [-20, 5.5, 1, 0], [15, -19, 0, -1]];
const busy = (x, z) => [...RUGS, ...SIGNS].some(([a, b], k) => Math.hypot(a - x, b - z) < (k < RUGS.length ? 1.7 : 2.4));

export const META = {
  sites: {
    A: { box: [-43, -40, -27, -24], c: [-35, -32], plant: [[-36.2, -34], [-31, -28], [-40.6, -29.1]] },
    B: { box: [24, -26, 40, -10], c: [32, -18], plant: [[32, -20.6], [28.5, -15], [36.5, -19]] },
  },
  spawns: {
    T: [[7, 40], [4, 42], [10, 42], [1, 40], [13, 40], [-2, 42], [16, 42], [7, 44.5], [-5, 40], [19, 40]],
    CT: [[2, -40], [-1, -42], [5, -42], [-4, -40], [8, -40], [-7, -42], [11, -42], [2, -44.5], [-9, -38.5], [13, -38.5]],
  },
  yaw: { T: 0, CT: Math.PI },
  pick: { pos: [7.6, 2.6, 15], look: [-6, 3.6, -11] },
  buy: { T: [-8, 34, 22, 46], CT: [-12, -46, 16, -32] },
  hold: {
    A: [[-44.6, -41.4, -41, -12], [-24, -41, -21, -22], [-28, -26.5, -40, -14], [-38.3, -36.2, -21, -22]],
    B: [[42.4, -28, 38, -4], [22, -28, 19, -21], [23, -6.5, 38, -4], [30, -25, 19, -21]],
    mid: [[-5, -28, -5, -10]],
  },
  routes: { A: [[-41, 14], [-17, -4]], B: [[36, 11], [6, -21.5]] },
  entries: { A: [[-41, -14], [-21, -22], [-19, -40]], B: [[38, -4], [18.5, -21.5], [27, -32]] },
};

// ---------- план ----------
const GRID = (() => {
  const g = new Int8Array(NX * NZ).fill(-1);
  AREAS.forEach((a, n) => { for (let z = a[1]; z < a[3]; z++) for (let x = a[0]; x < a[2]; x++) { const k = (x - X0) + (z - Z0) * NX; if (g[k] < 0) g[k] = n; } });
  return g;
})();
const cell = (i, j) => (i < 0 || j < 0 || i >= NX || j >= NZ) ? -1 : GRID[i + j * NX];
const areaAt = (x, z) => cell(Math.floor(x) - X0, Math.floor(z) - Z0);
const ceilOf = (n) => n >= 0 ? AREAS[n][6]?.c : undefined;
function floorOf(n, x, z) {
  const a = AREAS[n], h = a[5]; if (typeof h === 'number') return h;
  const k = h[0] === 'x' ? (x - a[0]) / (a[2] - a[0]) : (z - a[1]) / (a[3] - a[1]);
  return h[1] + (h[2] - h[1]) * Math.min(1, Math.max(0, k));
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Свет, «запечённый» в цвет вершин: темнее у стен и в углах, полумрак под крышей, тёплые пятна от фонарей.
const VX = NX + 1, CORNER = new Float32Array(VX * (NZ + 1)), SHADE = new Float32Array(VX * (NZ + 1));
for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
  let near = 0, far = 0, cov = 0, n = 0;
  for (let dj = -3; dj < 3; dj++) for (let di = -3; di < 3; di++) {
    const c = cell(i + di, j + dj), r1 = di >= -1 && di < 1 && dj >= -1 && dj < 1, r2 = di >= -2 && di < 2 && dj >= -2 && dj < 2;
    if (c < 0) { if (r1) near++; else if (r2) far++; } else { n++; if (ceilOf(c)) cov++; }
  }
  CORNER[i + j * VX] = near * 0.13 + far * 0.022; SHADE[i + j * VX] = n ? cov / n : 0;
}
const vtx = (A, x, z) => A[Math.min(NX, Math.max(0, Math.round(x) - X0)) + Math.min(NZ, Math.max(0, Math.round(z) - Z0)) * VX];
const lampGlow = (x, y, z) => { let s = 0; for (const [lx, ly, lz, nx, nz] of LAMPS) { const d2 = (x - lx - nx * 0.5) ** 2 + (y - ly) ** 2 + (z - lz - nz * 0.5) ** 2; if (d2 < 60) s += 2.3 / (1 + d2 / 3) * (1 - d2 / 60); } return s; };
// цвет вершины — только оттенок; свет и тени считает scripts/maps/bake.py
const lit = (x, y, z, tint) => tint;

// ---------- стены ----------
const at = (F, u, o) => [F.ax + F.dx * u + F.nx * o, F.az + F.dz * u + F.nz * o];
// стена вдоль фасада F от u0 до u1, низ — yl..yr (по уклону), верх — top; режется на куски по метру, чтобы лёг запечённый свет
const wallG = (gb, F, u0, u1, yl, yr, top, o, T, tint) => facade(gb, F, u0, u1, yl, yr, top, T, tint, [], null, 4, o);
// горизонтальная полка вдоль фасада (верх цоколя), может идти по уклону
function ledge(gb, F, u0, u1, yl, yr, o0, o1, T, c) {
  const p = [[u0, o1, yl], [u1, o1, yr], [u1, o0, yr], [u0, o0, yl]];
  for (const [u, o, y] of p) { const [x, z] = at(F, u, o); gb.v(x, y, z, 0, 1, 0, x / T, -z / T, c); } gb.quad();
}
const portal = (P, M, F, L, base, top, th, a, b, sp, ri, o = {}) => portal0(P, M, F, L, base, top, th, a, b, sp, ri, { hidden: (x, z) => areaAt(x, z) < 0, ...o });
// распахнутая створка ворот: петля в точке (x, z), створка смотрит под углом ry
const boxG = new THREE.BoxGeometry(1, 1, 1);
function leaf(P, mat, x, y, z, ry, w, h) {
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z).multiply(new THREE.Matrix4().makeTranslation(w / 2, h / 2, 0)).multiply(new THREE.Matrix4().makeScale(w, h, 0.13));
  P.gb(mat).add(boxG, m, lit(x, y + 1, z, ONE, 0.95));
}

// сколько песка намело на плиты: у стен, у стыка с песчаными улицами и пятнами посередине
const drift = (x, z) => { let s = 0; for (let j = -2; j < 2; j++) for (let i = -2; i < 2; i++) { const c = areaAt(x + i + 0.5, z + j + 0.5), k = (i >= -1 && i < 1 && j >= -1 && j < 1) ? 1 : 0.35; if (c >= 0 && AREAS[c][4] === SAND) s += 0.3 * k; else if (c < 0) s += 0.11 * k; } return Math.min(1, s + 0.2 + 0.16 * Math.sin(x * 0.55 + 1.3 * Math.sin(z * 0.31)) * Math.sin(z * 0.47 + x * 0.13)) * (ceilOf(areaAt(x, z)) ? 0.45 : 1); };
function buildGround(P, M) {
  const hidden = P.gb(M.trim, true, false, false), ceilG = P.gb(M.wood), roof = P.gb(M.plaster[2]);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const n = cell(i, j); if (n < 0) continue;
    const A = AREAS[n], o = A[6] || {}, x0 = X0 + i, z0 = Z0 + j, x1 = x0 + 1, z1 = z0 + 1, sn = A[4] === SAND, T = sn ? 4 : 3;
    const gb = o.st ? hidden : P.gb(sn ? M.sand : M.pave, true, false);
    // пол
    const sl = Array.isArray(A[5]) ? (A[5][2] - A[5][1]) / (A[5][0] === 'x' ? A[2] - A[0] : A[3] - A[1]) : 0, q = Math.hypot(1, sl), nx = sl && A[5][0] === 'x' ? -sl / q : 0, nz = sl && A[5][0] === 'z' ? -sl / q : 0;
    for (const [x, z] of [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]) { const y = floorOf(n, x, z); gb.v(x, y, z, nx, 1 / q, nz, x / T, -z / T, [1, 1, 1, sn ? 0 : drift(x, z)]); }
    gb.quad();
    // потолок и плоская крыша крытых ходов
    if (o.c) {
      for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) ceilG.v(x, o.c, z, 0, -1, 0, x / 2, z / 2, lit(x, o.c, z, [0.95, 0.88, 0.78], 0.85)); ceilG.quad();
      hquad(roof, [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], o.top, true, 4, ONE);
    }
    // стыки с соседями: подпорные стенки у перепадов пола, торцы крыш над входами
    for (const [di, dj, F] of [[1, 0, { ax: x1, az: z0, dx: 0, dz: 1, nx: -1, nz: 0 }], [-1, 0, { ax: x0, az: z1, dx: 0, dz: -1, nx: 1, nz: 0 }], [0, 1, { ax: x1, az: z1, dx: -1, dz: 0, nx: 0, nz: -1 }], [0, -1, { ax: x0, az: z0, dx: 1, dz: 0, nx: 0, nz: 1 }]]) {
      const m = cell(i + di, j + dj); if (m < 0 || m === n) continue;
      const [ax, az] = at(F, 0, 0), [bx, bz] = at(F, 1, 0), l0 = floorOf(n, ax, az), r0 = floorOf(n, bx, bz), l1 = floorOf(m, ax, az), r1 = floorOf(m, bx, bz);
      if (l1 - l0 > 0.03 || r1 - r0 > 0.03) {
        const w = P.gb(M.ash), s = (ax * F.dx + az * F.dz) / 4, c = (x, y, z, k) => lit(x, y, z, ONE, k);
        for (const [x, y, z, u, k] of [[ax, l0, az, s, 0.66], [bx, r0, bz, s + 0.25, 0.66], [bx, Math.max(r0, r1), bz, s + 0.25, 1], [ax, Math.max(l0, l1), az, s, 1]]) w.v(x, y, z, F.nx, 0, F.nz, u, y / 4, c(x, y, z, k)); w.quad();
      }
      const B = AREAS[m][6] || {}, back = { ...F, ax: bx, az: bz, dx: -F.dx, dz: -F.dz, nx: -F.nx, nz: -F.nz };
      if (o.c && !B.c) wallG(roof, back, 0, 1, o.c, o.c, o.top, 0, 4, ONE, false);                                  // наружу, над входом
      else if (o.c && B.c && B.c > o.c + 0.01) wallG(P.gb(M.ash), back, 0, 1, o.c, o.c, B.c, 0, 4, ONE, false);      // внутри — перепад потолков
      if (o.c && B.c && o.top > B.top + 0.01) wallG(roof, back, 0, 1, B.top, B.top, o.top, 0, 4, ONE, false);
    }
  }
  // ступени (видимые) поверх гладкого невидимого уклона
  for (const A of AREAS) if (A[6]?.st) {
    const n = A[6].st, [ax, ha, hb] = A[5], g = P.gb(M.trim, false), lo = Math.min(ha, hb), H = Math.abs(hb - ha), up = hb > ha, L = A[2] - A[0];
    const hx = up ? A[2] : A[0]; abox(g, hx - (up ? 0 : 0.01), lo + H - H / n, A[1], hx + (up ? 0.01 : 0), lo + H, A[3], up ? 'x' : 'X', 2, mul(ONE, 0.94));   // подступенок у верхней площадки
    // стены стоят на уклоне, а ступени местами ниже него — закрываем щель у боковых стен
    for (const F of [{ ax: A[0], az: A[1], dx: 1, dz: 0, nx: 0, nz: 1 }, { ax: A[2], az: A[3], dx: -1, dz: 0, nx: 0, nz: -1 }]) { const e = F.dx > 0 ? [ha, hb] : [hb, ha], q = H / n; wallSlope(P.gb(M.ash, false), F, 0, L, e[0] - q, e[1] - q, q + 0.01, 0.047); }
    for (let k = 0; k < n; k++) { const y = lo + (k + 0.5) * H / n, a = k * L / n, b = (k + 1) * L / n, [x0, x1] = up ? [A[0] + a, A[0] + b] : [A[2] - b, A[2] - a]; abox(g, x0, Math.max(0, y - H / n), A[1], x1, y, A[3], up ? 'xY' : 'XY', 2, mul(ONE, 0.94 + (k & 1) * 0.06)); }
  }
}

// ---------- дома ----------
const TINTS = [[1, 1, 1], [1.05, 1, 0.92], [0.96, 0.93, 0.88], [1.06, 1.02, 0.97], [0.99, 0.95, 0.86]];
function makeHouses(R) {
  const used = new Uint8Array(NX * NZ), out = [];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    if (GRID[i + j * NX] >= 0 || used[i + j * NX]) continue;
    const free = (a, b) => a < NX && b < NZ && GRID[a + b * NX] < 0 && !used[a + b * NX], mw = 5 + (R() * 9 | 0), md = 5 + (R() * 9 | 0);
    let w = 1, d = 1; while (w < mw && free(i + w, j)) w++;
    grow: while (d < md) { for (let k = i; k < i + w; k++) if (!free(k, j + d)) break grow; d++; }
    let base = 0;
    for (let b = j - 1; b <= j + d; b++) for (let a = i - 1; a <= i + w; a++) { if (a >= i && a < i + w && b >= j && b < j + d) { used[a + b * NX] = 1; continue; } const n = cell(a, b); if (n >= 0 && !ceilOf(n)) base = Math.max(base, floorOf(n, X0 + a + 0.5, Z0 + b + 0.5)); }
    const edge = i === 0 || j === 0 || i + w === NX || j + d === NZ, h = base + (edge ? 5.6 + Math.round(R() * 5) * 0.5 : 4.4 + Math.round(R() * 6) * 0.5);
    out.push({ i, j, w, d, h: Math.max(h, 6), base, x0: X0 + i, z0: Z0 + j, x1: X0 + i + w, z1: Z0 + j + d, mat: R() * 3 | 0, tint: TINTS[R() * TINTS.length | 0], style: R(), dado: [0.55, 1.1, 1.5][R() * 3 | 0], edge });
  }
  return out;
}
// участки фасада дома: { F — система (u вправо, n наружу), L, gl/gr — пол у левого/правого края, cov — под крышей, open — снаружи проход }
function runsOf(h) {
  const S = [
    { n: h.w, F: { ax: h.x0, az: h.z1, dx: 1, dz: 0, nx: 0, nz: 1 }, c: (k) => [h.i + k, h.j + h.d], e: [[h.i - 1, h.j + h.d - 1], [h.i + h.w, h.j + h.d - 1]] },
    { n: h.w, F: { ax: h.x1, az: h.z0, dx: -1, dz: 0, nx: 0, nz: -1 }, c: (k) => [h.i + h.w - 1 - k, h.j - 1], e: [[h.i + h.w, h.j], [h.i - 1, h.j]] },
    { n: h.d, F: { ax: h.x1, az: h.z1, dx: 0, dz: -1, nx: 1, nz: 0 }, c: (k) => [h.i + h.w, h.j + h.d - 1 - k], e: [[h.i + h.w - 1, h.j + h.d], [h.i + h.w - 1, h.j - 1]] },
    { n: h.d, F: { ax: h.x0, az: h.z0, dx: 0, dz: 1, nx: -1, nz: 0 }, c: (k) => [h.i - 1, h.j + k], e: [[h.i, h.j - 1], [h.i, h.j + h.d]] },
  ], out = [];
  const key = (n) => { if (n < 0) return 'x'; const A = AREAS[n]; return (typeof A[5] === 'number' ? 'f' + A[5] : 'r' + n) + '|' + (A[6]?.c || ''); };
  for (const s of S) for (let a = 0; a < s.n;) {
    const m = cell(...s.c(a)), k = key(m); let b = a + 1; while (b < s.n && key(cell(...s.c(b))) === k) b++;
    const [ax, az] = at(s.F, a, 0), F = { ...s.F, ax, az }, L = b - a, g = (u) => { const [x, z] = at(s.F, u, 0); return floorOf(cell(...s.c(Math.min(b - 1, Math.max(a, Math.floor(u))))), x, z); };
    if (m < 0) out.push({ F, L, open: false }); else out.push({ F, L, open: true, gl: g(a), gr: g(b), cov: ceilOf(m), top: AREAS[m][6]?.top, eL: a === 0 && cell(...s.e[0]) >= 0, eR: b === s.n && cell(...s.e[1]) >= 0 });
    a = b;
  }
  return out;
}
// деревянный резной эркер на кронштейнах
function oriel(P, M, F, uc, y, w = 1.7, h = 1.75, d = 0.72) {
  const wd = P.gb(M.wood), c = [0.86, 0.76, 0.66], u0 = uc - w / 2, u1 = uc + w / 2;
  lbox(wd, F, u0, u1, y, y + h, 0, d, 'flrb', 1.6, c); lbox(wd, F, u0 - 0.1, u1 + 0.1, y + h, y + h + 0.12, 0, d + 0.14, 'flrtb', 1.6, mul(c, 0.8)); lbox(wd, F, u0 - 0.05, u1 + 0.05, y - 0.1, y, 0, d + 0.06, 'flrtb', 1.6, mul(c, 0.8));
  for (const u of [u0 + 0.2, u1 - 0.2]) { lbox(wd, F, u - 0.06, u + 0.06, y - 0.34, y - 0.1, 0, d * 0.75, 'flrb', 1, mul(c, 0.7)); lbox(wd, F, u - 0.06, u + 0.06, y - 0.6, y - 0.34, 0, d * 0.35, 'flrb', 1, mul(c, 0.7)); }
  // резные решётки спереди и с боков
  const gr = (f, a, b) => { const m = wm(f, 0, 0, 0), y0 = y + 0.42, y1 = y + h - 0.2, wv = V(M.wood), nx = Math.round((b - a) / 0.085), ny = Math.round((y1 - y0) / 0.085); board(P, V(M.dark), m, a, y0, 0.001, b, y1, 0.004, [0.06, 0.045, 0.03], 'Z'); for (let k = 0; k <= nx; k++) { const u = a + (b - a) * k / nx, e = k % nx ? 0.011 : 0.035; board(P, wv, m, u - e, y0, 0, u + e, y1, 0.03, mul(c, 0.9), 'XxZ'); } for (let k = 0; k <= ny; k++) { const yy = y0 + (y1 - y0) * k / ny, e = k % ny ? 0.011 : 0.035; board(P, wv, m, a, yy - e, 0, b, yy + e, 0.036, mul(c, 0.9), 'YyZ'); } };
  const F2 = { ...F, ax: F.ax + F.nx * d, az: F.az + F.nz * d }; gr(F2, u0 + 0.12, uc - 0.06); gr(F2, uc + 0.06, u1 - 0.12);
  for (const [u, sg] of [[u0, -1], [u1, 1]]) gr(frameAt(...at(F, u, sg > 0 ? d : 0), F.dx * sg, F.dz * sg), 0.1, d - 0.1);
}
function buildHouses(P, M, R) {
  const houses = makeHouses(R), trim = P.gb(M.trim), fab = P.gb(M.fabric, false), wood = P.gb(M.wood, false), ash = P.gb(M.ash);
  const viga = new THREE.CylinderGeometry(0.075, 0.085, 0.5, 7, 1), dome = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), drum = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true);
  houses.forEach((h) => {
    const gb = P.gb(M.plaster[h.mat]), H = h.h, win = ['arch', 'shut', 'lattice'][h.style * 7 % 3 | 0];
    hquad(gb, [[h.x0, h.z1], [h.x1, h.z1], [h.x1, h.z0], [h.x0, h.z0]], H, true, 4, h.tint);
    const flat = runsOf(h);
    for (const r of flat) {
      const { F, L } = r;
      if (!r.open) { wallG(gb, F, 0, L, 0, 0, H, 0, 4, h.tint, false); continue; }
      if (r.cov) {   // под крышей: стена до потолка, выше крыши — снова фасад
        wallG(gb, F, 0, L, r.gl, r.gr, r.cov, 0, 4, h.tint); 
        const dh = 1.15; wallG(ash, F, 0, L, r.gl, r.gr, Math.min(r.gl, r.gr) + dh, 0.045, 4, ONE); ledge(trim, F, 0, L, Math.min(r.gl, r.gr) + dh, Math.min(r.gl, r.gr) + dh, 0, 0.045, 2, mul(ONE, 0.6));
        if (H > r.top) wallG(gb, F, 0, L, r.top, r.top, H, 0, 4, h.tint, false);
        else if (H < r.top) { const [ax, az] = at(F, L, 0); wallG(P.gb(M.plaster[2]), { ax, az, dx: -F.dx, dz: -F.dz, nx: -F.nx, nz: -F.nz }, 0, L, H, H, r.top, 0, 4, ONE, false); }   // крыша прохода выше дома — её боковая стенка
        continue;
      }
      const eL = r.eL ? 1 : 0, eR = r.eR ? 1 : 0, g = Math.max(r.gl, r.gr), level = Math.abs(r.gl - r.gr) < 0.01, D = 0.045;   // выступ меньше, чем нужно, чтобы на нём стоять
      front(P, M, F, L, { gl: r.gl, gr: r.gr, H, dado: h.dado, tint: h.tint, mat: M.plaster[h.mat], win, eL, eR, busyAt: (u) => busy(...at(F, u, 0)) || (false) }, R);
      // верх: карниз, резной пояс или зубцы
      const cap = (y0, y1, o1, c = ONE, i = 0.3) => lbox(trim, F, -o1 * eL, L + o1 * eR, y0, y1, -i, o1, 'fbtlr', 2, c);
      if (h.style < 0.34) { cap(H - 0.18, H + 0.06, 0.16); cap(H - 0.34, H - 0.18, 0.08, [0.9, 0.87, 0.82], 0); }
      else if (h.style < 0.68) { cap(H - 0.1, H + 0.1, 0.17); dentils(P, M, F, 0, L, H - 0.34, 0.24, 0.13); cap(H - 0.46, H - 0.34, 0.07, ONE, 0); }
      else {
        cap(H - 0.12, H + 0.04, 0.14);
        const n = Math.max(1, Math.round(L / 1.5)), st = L / n; for (let k = 0; k < n; k++) { const u = (k + 0.5) * st; lbox(trim, F, u - 0.36, u + 0.36, H + 0.04, H + 0.42, -0.24, 0.05, 'fklrt', 2, ONE); lbox(trim, F, u - 0.18, u + 0.18, H + 0.42, H + 0.68, -0.24, 0.05, 'fklrt', 2, ONE); }
      }
      if (L < 2) continue;
      if (H - g > 5.2) lbox(P.gb(M.trim, false), F, -0.05 * eL, L + 0.05 * eR, g + 3.05, g + 3.19, 0, 0.06, 'fbtlr', 2, ONE);   // межэтажный пояс
      if (h.style > 0.2 && h.style < 0.32) for (let u = 0.7; u < L - 0.4; u += 1.2) { const [x, z] = at(F, u, 0.2); _m4.makeRotationFromEuler(new THREE.Euler(F.nz ? Math.PI / 2 : 0, 0, F.nx ? Math.PI / 2 : 0)); _m4.setPosition(x, H - 0.62, z); wood.add(viga, _m4, [0.82, 0.74, 0.66]); }
    }
    if (R() < 0.6) roofJunk(P, M, h.x0, h.z0, h.x1, h.z1, H, R);
    // купола и надстройки
    const rf = P.gb(M.plaster[(h.mat + 1) % 3], false), cx = (h.x0 + h.x1) / 2, cz = (h.z0 + h.z1) / 2;
    if (h.w >= 6 && h.d >= 6) {
      if (h.style > 0.6 || h.style < 0.12) { const r = Math.min(h.w, h.d) * 0.3; rf.add(drum, TRS(cx, H + 0.4, cz).scale(_s4.set(r * 1.04, 0.8, r * 1.04)), [0.98, 0.95, 0.9]); rf.add(dome, TRS(cx, H + 0.8, cz).scale(_s4.set(r, r * 0.95, r)), [1.05, 1.02, 0.96]); trim.add(new THREE.ConeGeometry(0.1, 0.7, 8), TRS(cx, H + 1.1 + r * 0.95, cz), ONE); }
      else if (h.style > 0.4) { const w = h.w * 0.24, d = h.d * 0.24; abox(rf, cx - w, H, cz - d, cx + w, H + 2.3, cz + d, 'XxZzY', 4, h.tint); abox(trim, cx - w - 0.1, H + 2.3, cz - d - 0.1, cx + w + 0.1, H + 2.45, cz + d + 0.1, 'XxZzYy', 2, ONE); }
    }
  });
}
const wallSlope = (gb, F, u0, u1, ya, yb, H, o) => slab(gb, F, u0, u1, ya, yb, H, o);

// ---------- ворота, укрытия, мелочи ----------
function buildProps(P, M, R) {
  const trim = P.gb(M.trim), wood = P.gb(M.wood), crateG = P.gb(M.crate), ash = P.gb(M.ash), none = 0;
  const sign = P.gb(M.sign, false, false), barrelG = new THREE.CylinderGeometry(0.31, 0.31, 0.92, 14, 1);
  const fl = (x, z) => floorOf(areaAt(x, z), x, z);
  const crate = (x, z, s, up = 0, ry = (R() - 0.5) * 0.24) => crate3(P, M, x, fl(x, z) + up, z, s, ry, R);
  const barrel = (x, z) => P.model(['barrelB', 'barrelR', 'wine', 'barrelB'][R() * 4 | 0], om(x, fl(x, z), z, R() * 6), [0.8 + R() * 0.3, 0.8 + R() * 0.3, 0.8 + R() * 0.3], { solid: 0.8 });
  const bags = (x, z, n, ry, rows = 3) => sandbags(P, M, x, fl(x, z), z, n, ry, R, rows);
  const jar = new THREE.LatheGeometry([[0, 0], [0.16, 0], [0.3, 0.22], [0.34, 0.45], [0.26, 0.68], [0.15, 0.8], [0.15, 0.88], [0.21, 0.93], [0.16, 0.93], [0.1, 0.82], [0.1, 0.6], [0, 0.58]].map(([a, b]) => new THREE.Vector2(a, b)), 16);
  const jug = (x, z, s = 1) => { const v = 0.85 + R() * 0.3; P.gb(V(M.plain)).add(jar, TRS(x, fl(x, z), z, 0, 0, 0, s), lit(x, 2, z, [0.56 * v, 0.27 * v, 0.14 * v], 1), 0.1); };
  // фонтан: каменная чаша с водой и столб с малой чашей
  const fountain = (x, z, y) => {
    const o = trim, ring = (r0, r1, y0, y1, c = ONE) => { const pr = [[r1, y0], [r1, y1 - 0.08], [r1 + 0.07, y1 - 0.08], [r1 + 0.07, y1], [r0, y1], [r0, y0]].map(([a, b]) => new THREE.Vector2(a, b)); o.add(new THREE.LatheGeometry(pr, 24).toNonIndexed(), TRS(x, y, z), c); };
    ring(1.55, 1.85, 0, 0.62); P.gb(M.water, true, false).add(new THREE.CircleGeometry(1.6, 24).rotateX(-Math.PI / 2), TRS(x, y + 0.42, z), [0.05, 0.17, 0.18]);
    o.add(new THREE.CylinderGeometry(0.2, 0.28, 1.35, 12), TRS(x, y + 0.67, z), ONE); o.add(new THREE.LatheGeometry([[0.2, 0], [0.45, 0.08], [0.72, 0.26], [0.72, 0.32], [0.6, 0.3], [0, 0.2]].map(([a, b]) => new THREE.Vector2(a, b)), 20), TRS(x, y + 1.3, z), ONE);
  };
  // павильон с куполом: четыре арки, внутри можно пройти и заложить бомбу
  const pavilion = (x, z, w, y) => {
    const t = y + 4.1, op = [0.55, w - 0.55, y + 1.9, 1.55, { mat: M.trim }];
    for (const f of [frameAt(x, z + w, 0, 1), frameAt(x + w, z, 0, -1), frameAt(x + w, z + w, 1, 0), frameAt(x, z, -1, 0)]) portal(P, M, f, w, y, t, 0.5, ...op);
    abox(trim, x - 0.18, t, z - 0.18, x + w + 0.18, t + 0.3, z + w + 0.18, 'XxZzYy', 2, ONE);
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) abox(trim, x + a * (w - 0.5), t + 0.3, z + b * (w - 0.5), x + a * (w - 0.5) + 0.5, t + 0.9, z + b * (w - 0.5) + 0.5, 'XxZzY', 2, ONE);
    const c = P.gb(M.plaster[1]), dr = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true), dm = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), r = w * 0.4;
    c.add(dr, TRS(x + w / 2, t + 0.6, z + w / 2).scale(_s4.set(r * 1.04, 0.7, r * 1.04)), ONE); c.add(dm, TRS(x + w / 2, t + 0.95, z + w / 2).scale(_s4.set(r, r * 1.05, r)), [1.04, 1.02, 0.97]); trim.add(new THREE.ConeGeometry(0.1, 0.8, 8), TRS(x + w / 2, t + 1.3 + r * 1.05, z + w / 2), ONE);
  };
  const parapet = (x0, z0, x1, z1, y, h = 0.95) => { abox(P.gb(M.ash), x0, y, z0, x1, y + h, z1, 'XxZz', 4, ONE); abox(trim, x0 - 0.06, y + h, z0 - 0.06, x1 + 0.06, y + h + 0.12, z1 + 0.06, 'XxZzYy', 2, ONE); };

  // --- порталы: арки на входах крытых ходов и улиц ---
  const F = frameAt;
  portal(P, M, F(-37, 34, 0, -1), 9, 1.2, 5.4, 0.8, 1.5, 7.5, 3.5, 1.45);      // ворота длинной улицы
  portal(P, M, F(-34, 42, 1, 0), 6, 1.2, 5.4, 0.7, 0.8, 5.2, 3.3, 1.4);
  portal(P, M, F(-22, -24, -1, 0), 4, 2.4, 5.9, 0.5, 0.5, 3.5, 4.3, 1.1);      // балкон → A
  portal(P, M, F(-20, -20, 1, 0), 4, 2.4, 5.9, 0.5, 0.5, 3.5, 4.3, 1.1);
  portal(P, M, F(-8, -10, 0, 1), 6, 0, 4.7, 0.8, 0.7, 5.3, 2.5, 1.7);          // ворота площади
  portal(P, M, F(-2, -14, 0, -1), 6, 0, 4.7, 0.8, 0.7, 5.3, 2.5, 1.7);
  portal(P, M, F(17, -24, -1, 0), 5, 1.2, 5.3, 0.6, 0.5, 4.5, 3.2, 1.5);       // ворота B
  portal(P, M, F(20, -19, 1, 0), 5, 1.2, 5.3, 0.6, 0.5, 4.5, 3.2, 1.5);
  portal(P, M, F(32, 37, -1, 0), 5, 2.4, 6, 0.6, 0.5, 4.5, 4.2, 1.35);         // вход в крытый ход
  portal(P, M, F(41, -4, 0, -1), 5, 1.2, 5.1, 0.6, 0.5, 4.5, 3.1, 1.5); portal(P, M, F(36, 8, 0, 1), 5, 1.2, 5.1, 0.6, 0.5, 4.5, 3.1, 1.5);
  portal(P, M, F(40, 24, 0, -1), 6, 1.2, 5.8, 0.6, 0.7, 5.3, 3.3, 1.7);
  portal(P, M, F(9, 10, -1, 0), 5, 0, 4.8, 0.6, 0.5, 4.5, 2.4, 1.7); portal(P, M, F(30, 15, 1, 0), 5, 1.2, 4.8, 0.6, 0.5, 4.5, 3, 1.3);
  // большие арки поперёк улиц
  const bigArch = (f, L, base, top, a, b, sp, ri, box) => { portal(P, M, f, L, base, top, 1, a, b, sp, ri); abox(trim, box[0], top, box[1], box[2], top + 0.3, box[3], 'XxZzYy', 2, ONE); for (let x = box[0] + 0.5; x < box[2] - 0.3; x += 1.25) abox(trim, x, top + 0.3, box[1] + 0.3, x + 0.62, top + 0.85, box[3] - 0.3, 'XxZzY', 2, ONE); };
  bigArch(F(-37, -12, 0, -1), 9, 1.2, 7.9, 1, 8, 4.1, 2.9, [-46, -12.18, -37, -10.82]);
  bigArch(F(0, 22, 0, 1), 9, 0, 6.8, 0.9, 8.1, 3.2, 2.7, [0, 20.82, 9, 22.18]);
  // створки ворот
  const D = Math.PI / 180;
  leaf(P, M.gate, -38.5, 1.24, 33.8, 78 * D, 2.9, 3.5); leaf(P, M.gate, -44.5, 1.24, 33.8, 112 * D, 2.9, 3.5);
  leaf(P, M.gateW, -7.3, 0.04, -9.8, -66 * D, 2.25, 3.1); leaf(P, M.gateW, -2.7, 0.04, -9.8, -97 * D, 2.25, 3.1);
  leaf(P, M.gate, 20.2, 1.24, -19.5, -12 * D, 1.95, 3.2); leaf(P, M.gate, 20.2, 1.24, -23.5, 24 * D, 1.95, 3.2);

  // --- база террористов ---
  crate(-6.8, 35, 1.25); crate(-5.5, 35, 0.9); crate(-6.7, 35.05, 0.9, 1.25); barrel(20.9, 35); barrel(21.2, 35.8); crate(17, 45.2, 1.25); jug(-7.4, 45.4); jug(-6.8, 45.5, 0.8);
  bags(11.6, 35.2, 4, 0);
  // --- улица к воротам и ворота ---
  barrel(-29, 41.4); barrel(-28.3, 41.5); crate(-14.6, 36.8, 0.9); jug(-20.5, 41.4); jug(-21.1, 41.5, 0.75); crate(-45.2, 41.2, 1.25); crate(-45.2, 39.8, 0.9);
  // --- длинная улица ---
  crate(-38, 24, 1.6); crate(-38.1, 25.6, 1.25); crate(-38, 24.1, 0.9, 1.6); crate(-45, 17.4, 1.25); barrel(-45.4, 16.2); crate(-33, 7.2, 1.25); crate(-33, 8.6, 0.9); jug(-32.6, 13.4); jug(-33.3, 13.5, 0.8);
  crate(-44.9, 0, 1.6); crate(-44.9, 0, 1.25, 1.6); crate(-45.1, 1.7, 0.9); barrel(-37.6, -4); barrel(-37.7, -4.8); bags(-41, -5.2, 4, 0.1);
  // --- терраса A ---
  crate(-35, -31, 1.6); crate(-33.35, -31.05, 1.6); crate(-34.2, -31, 1.6, 1.6); crate(-35.1, -32.6, 1.25); crate(-41.4, -33.6, 1.25); crate(-41.5, -34.9, 0.9);
  crate(-28, -36.5, 1.25); crate(-28.1, -36.5, 0.9, 1.25); crate(-26.8, -36.4, 0.9); barrel(-22.7, -26); barrel(-22.6, -26.8); barrel(-45.4, -42.3); bags(-29.5, -23.6, 5, 0.35); bags(-39.5, -39.6, 4, -0.2);
  pavilion(-42.9, -31.4, 4.6, 2.4); stall3(P, M, F(-46, -36.5, 1, 0), 3, R, 1, 2.4);
  jug(-23, -42.3); jug(-23.7, -42.4, 0.8);
  // --- средняя улица ---
  crate(8, 18, 1.25); crate(8.05, 16.7, 0.9); crate(1, 12.5, 1.6); crate(0.9, 14, 0.9); barrel(0.6, 20); jug(8.3, 9); bags(4.6, 3.2, 4, 0.05);
  crate(1.1, 32.6, 0.9); barrel(8.4, 26);
  // --- площадь под балконом ---
  parapet(-14.36, -8, -14.02, -5, 2.4); parapet(-14.36, -2.4, -14.02, 2, 2.4);
  stall3(P, M, F(9, -2.5, -1, 0), 3, R, 0); crate(-13, 1, 1.25); crate(-13, -0.4, 0.9); crate(3.6, -9.1, 1.25); crate(4.95, -9.2, 0.9); barrel(8.3, -9.3); jug(-9.4, -9.3); jug(-10.2, -7.3, 0.8);
  cart(wood, boxG, -1.5, -3.2, 0.5);
  // --- балкон ---
  crate(-19.3, -6, 0.9); barrel(-19.4, 7.9); jug(-19.5, 2); jug(-14.6, -22.8, 0.9); crate(-14.8, -13.5, 1.25);
  // --- переулок и база спецназа ---
  crate(-7.2, -22.5, 1.25); crate(-7.3, -23.7, 0.9); barrel(-2.6, -30.8); crate(5, -23.2, 1.25); jug(11.2, -19.6);
  crate(-11, -33.1, 1.25); crate(-9.8, -33, 0.9); barrel(15.3, -33); barrel(15.2, -33.9); crate(14.9, -45.2, 0.9); bags(3, -33.6, 5, 0); jug(-11.4, -45.4);
  // --- двор B ---
  for (let k = 0; k < 5; k++) portal(P, M, F(40, -27 + k * 4, -1, 0), 4, 1.2, 5.5, 0.55, 0.36, 3.64, 3.3, 1.5, { mat: M.trim });
  abox(trim, 39.75, 5.5, -27.25, 44, 5.85, -6.75, 'xZzYy', 2, ONE); for (const z of [-27.12, -7]) abox(trim, 39.98, 1.2, z, 40.57, 5.5, z + 0.12, 'xXZz', 2, ONE);
  crate(31.6, -18.4, 1.6); crate(33.25, -18.3, 1.25); crate(31.7, -18.45, 1.25, 1.6); crate(31.4, -16.9, 0.9); crate(26, -23.5, 1.6); crate(27.5, -23.6, 0.9); crate(22, -8.5, 1.25); crate(22, -7.1, 0.9); crate(22.05, -8.45, 0.9, 1.25);
  barrel(20.7, -28.9); barrel(21.4, -29.2); crate(36.4, -26.6, 1.25); bags(32.5, -9.2, 5, -0.15); bags(27.2, -12, 3, 0.9); jug(43.2, -26); jug(43.3, -8); jug(42.7, -7.6, 0.8);
  cart(wood, boxG, 37.2, -22, 1.35, 1.2);
  stall3(P, M, F(28, -4, 0, -1), 3, R, 1, 1.2); stall3(P, M, F(20, -11.5, 1, 0), 3, R, 0, 1.2); jug(29, -4.7); jug(29.7, -4.6, 0.8); jug(19.9 + 0.6, -10.9);
  fountain(36, -14.6, 1.2);
  // --- крытые ходы ---
  crate(31, 9.1, 1.25); crate(41, 22.8, 1.25); crate(41, 21.5, 0.9); crate(31.1, 22.9, 1.6); barrel(41.62, 8.38); jug(35.4, 41.4); crate(33, 41.3, 0.9);
  for (const [x, z] of [[33.6, 13.6], [38.4, 13.6], [33.6, 18.4], [38.4, 18.4]]) { abox(ash, x - 0.36, 1.2, z - 0.36, x + 0.36, 5.8, z + 0.36, 'XxZz', 4, lit(x, 3, z, ONE, 1)); for (const [y0, y1, e] of [[1.2, 1.5, 0.12], [5.2, 5.8, 0.16]]) abox(trim, x - 0.36 - e, y0, z - 0.36 - e, x + 0.36 + e, y1, z + 0.36 + e, 'XxZzYy', 2, lit(x, 3, z, ONE, 0.95)); }

  // --- фонари ---
  for (const [x, y, z, nx, nz] of LAMPS) lamp3(P, M, F(x, z, nx, nz), 0, y);
  // --- провода между домами ---
  const wires = (a, b, g) => { cable(P, M, a, b, g, 0.014); cable(P, M, [a[0], a[1] - 0.12, a[2]], [b[0], b[1] - 0.08, b[2]], g * 1.25, 0.01); };
  wires([-46, 6.2, 28], [-37, 5.8, 26.4], 0.5); wires([-46, 6, 26.8], [-37, 5.9, 20], 0.6); wires([-46, 6.3, 6], [-37, 5.7, 3.6], 0.45); wires([0, 5.6, 17], [9, 5.8, 15.6], 0.5); wires([-20, 5.7, 4], [-14, 5.6, 2.8], 0.3); wires([-8, 5.6, -26], [-2, 5.7, -28], 0.35); wires([20, 6, -13], [28, 5.8, -4], 0.5); wires([-18, 6.6, 36], [-17, 6.4, 42], 0.35);
  // --- полотняные навесы над улицами ---
  const sail = (p, sag, half, tint) => sail3(P, M, p, sag, half, tint, R);
  sail([[0, 5.3, 6.2], [9, 5.1, 6.4], [9, 5.4, 9.6], [0, 5.2, 9.2]], 0.5, 0, [1, 0.96, 0.9]);
  sail([[-46, 6.1, 11.4], [-37, 5.6, 11.2], [-37, 5.7, 14.8], [-46, 6, 15.2]], 0.55, 1, ONE);
  sail([[20, 5.7, -28.6], [20.2, 5.5, -25], [24, 5.2, -25.4], [24, 5.6, -30]], 0.35, 0, ONE);
  sail([[-16, 6.6, 36], [-10.5, 6.6, 36], [-11, 6.4, 42], [-15.6, 6.5, 42]], 0.5, 1, ONE);
  // --- ковры на стенах ---
  const rug = (x, z, nx, nz, y, w = 1.25, h = 2) => decalQ(P.gb(M.rug, false, false), F(x, z, nx, nz), -w / 2, w / 2, y, y + h, 0.1, [0, 0, 1, 1]);
  for (const [x, z, nx, nz, y] of RUGS) rug(x, z, nx, nz, y);
  // --- пальмы ---
  for (const [x, z, h] of PALMS) palm3(P, M, x, z, h, R, fl(x, z) - 0.05);
  // --- буквы точек и указатели ---
  const sg = ([x, z, nx, nz], du, yc, s, c, flip) => decalQ(sign, F(x, z, nx, nz), du - s / 2, du + s / 2, yc - s / 2, yc + s / 2, 0.1, flip ? [(c + 1) / 3, 0, c / 3, 1] : [c / 3, 0, (c + 1) / 3, 1]);
  sg(SIGNS[0], 0, 5.1, 2.3, 0); sg(SIGNS[1], 0, 3.9, 2.3, 1);
  sg(SIGNS[2], 0.7, 4.7, 1.3, 0); sg(SIGNS[2], -0.7, 4.7, 1.1, 2, true); sg(SIGNS[3], -0.7, 4.7, 1.3, 1); sg(SIGNS[3], 0.7, 4.7, 1.1, 2);
  sg(SIGNS[4], 0, 3.7, 1.6, 0); sg(SIGNS[5], 0, 3.7, 1.4, 1); sg(SIGNS[6], 0, 4.7, 1.5, 0); sg(SIGNS[7], 0, 3, 1.4, 1);
}

// дальний город за стенами: дома, купола и башни (без столкновений и теней)
function buildBackdrop(P, M, R) {
  const dome = new THREE.SphereGeometry(1, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), cyl = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true), trim = P.gb(M.trim), dk = P.gb(M.dark), DK = [0.1, 0.09, 0.08];
  for (let k = 0; k < 46; k++) {
    const a = k / 46 * Math.PI * 2 + R() * 0.1, d = 64 + R() * 26, w = 4 + R() * 5, dp = 4 + R() * 5, h = 9 + R() * 7, g = P.gb(M.plaster[R() * 3 | 0]);
    // дом целиком за пределами карты: иначе в углах он протыкал стены террасы A и базы
    let x = Math.cos(a) * d, z = Math.sin(a) * d; while (x + w > X0 - 2 && x - w < X1 + 2 && z + dp > Z0 - 2 && z - dp < Z1 + 2) { x += Math.cos(a); z += Math.sin(a); }
    abox(g, x - w, 0, z - dp, x + w, h, z + dp, 'XxZzY', 4, ONE); abox(trim, x - w - 0.2, h - 0.1, z - dp - 0.2, x + w + 0.2, h + 0.3, z + dp + 0.2, 'XxZzYy', 2, ONE);
    for (let i = 0; i < 6; i++) { const u = (i - 2.5) * w * 0.3; for (const y of [h - 2.6]) { abox(dk, x + u - 0.4, y, z - dp - 0.03, x + u + 0.4, y + 1.3, z + dp + 0.03, 'Zz', 2, DK); abox(dk, x - w - 0.03, y, z + (i - 2.5) * dp * 0.3 - 0.4, x + w + 0.03, y + 1.3, z + (i - 2.5) * dp * 0.3 + 0.4, 'Xx', 2, DK); } }
    if (R() < 0.3) { const r = Math.min(w, dp) * 0.75; P.gb(M.plaster[1]).add(cyl, TRS(x, h + 0.8, z).scale(_s4.set(r * 1.03, 1.6, r * 1.03)), ONE); P.gb(M.plaster[1]).add(dome, TRS(x, h + 1.6, z).scale(_s4.set(r, r * 1.05, r)), ONE); }
  }
  for (const [x, z, h, r] of [[-26, -66, 27, 1.7], [58, -52, 24, 1.5], [62, 24, 22, 1.5], [-66, 30, 25, 1.6]]) {
    const g = P.gb(M.plaster[1]); abox(g, x - r * 1.5, 0, z - r * 1.5, x + r * 1.5, h * 0.5, z + r * 1.5, 'XxZzY', 4, ONE); g.add(cyl, TRS(x, h * 0.68, z).scale(_s4.set(r, h * 0.4, r)), ONE);
    trim.add(new THREE.CylinderGeometry(r * 1.5, r, 0.9, 18), TRS(x, h * 0.86, z), ONE); trim.add(new THREE.CylinderGeometry(r * 1.5, r * 1.5, 0.9, 18), TRS(x, h * 0.86 + 0.9, z), ONE);
    g.add(cyl, TRS(x, h * 0.93, z).scale(_s4.set(r * 0.65, h * 0.14, r * 0.65)), ONE); g.add(dome, TRS(x, h, z).scale(_s4.set(r * 0.8, r * 1.1, r * 0.8)), ONE); trim.add(new THREE.ConeGeometry(0.12, 1.6, 8), TRS(x, h + r * 1.1 + 0.6, z), ONE);
  }
}

const M = { ...mats(['ash', 'trim', 'pave', 'sand', 'crate', 'wood', 'beam', 'sign', 'fabric', 'rug', 'gate', 'gateW', 'shutG', 'shutB', 'dark', 'glass', 'water', 'bark', 'metal', 'plain'], ['leafy', 'cloth', 'sack', 'glow']), plaster: ['plasterA', 'plasterB', 'plasterC'].map((name) => ({ name })) };
export function build() {
  const R = rng(20270103), P = new Parts(), B = new Parts();
  buildGround(P, M); buildHouses(P, M, R); buildProps(P, M, R); buildBackdrop(B, M, R);
  const eyes = []; for (let j = 1; j < NZ; j += 2) for (let i = 1; i < NX; i += 2) { const n = cell(i, j); if (n >= 0) { const x = X0 + i + 0.5, z = Z0 + j + 0.5; eyes.push([x, floorOf(n, x, z) + 1.65, z]); } }
  const lamps = LAMPS.map(([x, y, z, nx, nz]) => ({ p: [x + nx * 0.42, y - 0.36, z + nz * 0.42], c: [1, 0.78, 0.54], i: 5 }));
  return { parts: [...P.m.values(), ...[...B.m.values()].map((e) => ({ ...e, far: true, collide: false }))], models: P.inst, eyes, lamps, cfg: { sun: [0.62, 0.86, 0.42], esun: [3.9, 3.4, 2.8] } };
}
