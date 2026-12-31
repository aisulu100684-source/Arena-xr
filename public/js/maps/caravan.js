// «Караван-сарай» — своя карта для режима «Закладка бомбы».
// Планировка придумана для этой игры (не копия карт других игр): база террористов на юге, спецназа — на севере,
// две точки закладки — двор A на северо-востоке и рынок B на северо-западе; к каждой ведут длинный путь и путь через площадь.
// Всё строится кодом при загрузке: план на сетке 1 м — проходимые участки (улицы, дворы, рынок) и дома между ними;
// текстуры рисуются на canvas (штукатурка, брусчатка, песок, ящики, окна, двери, пальмы) — без внешних файлов.
import * as THREE from 'three';
import { rng, mkTex, plaster, pavers, normalMap, sand, trimStone, crateTex, planks, decalUV, atlas, fabric, leafTex, barkTex, metalTex, signsTex, Parts, hquad, abox, lbox, decalQ, awningQ, ramp, stall, cart, palm, ONE, _v, _m4, _s4, _p4, TRS, _up, frameAt, DECALS } from './kit.js?v=202612311400';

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

// для режима «Закладка бомбы»: точки закладки, места появления, зоны закупки, позиции ботов
export const META = {
  sites: {
    A: { box: [24, -32, 40, -14], c: [32, -23], plant: [[33, -26.2], [37.5, -21], [27.5, -18]] },
    B: { box: [-40, -28, -22, -12], c: [-31, -20], plant: [[-31, -22.6], [-36, -17], [-26, -26]] },
  },
  spawns: {
    T: [[-6, 37], [-3, 39], [0, 36], [3, 39], [6, 37], [-8, 40], [8, 40], [0, 41], [-10, 36], [10, 36]],
    CT: [[-6, -38], [-3, -40], [0, -37], [3, -40], [6, -38], [-9, -40], [9, -40], [0, -41], [-10, -36.5], [10, -36.5]],
  },
  yaw: { T: 0, CT: Math.PI },
  pick: { pos: [0, 2.2, 18], look: [0, 3.5, -22] },   // вид на экране выбора стороны
  buy: { T: [-14, 30, 14, 42], CT: [-12, -42, 12, -34] },
  // где держать оборону: [x, z, куда смотреть x, z]
  hold: {
    A: [[41, -30, 31, -11], [26, -30, 17, -22], [37, -16, 31, -11], [20, -14, 31, -11]],
    B: [[-41, -27, -38, -8], [-21, -13, -17, -20], [-24, -27, -38, -8], [-33, -19, -17, -20]],
    mid: [[-6.5, -24.5, -6.5, -12]],
  },
  // пути к точкам: через какую точку идти (длинный путь и через площадь)
  routes: { A: [[31, 18], [14, -12]], B: [[-38, 15], [-14, -12]] },
  // входы на точки (куда смотреть, ожидая противника)
  entries: { A: [[31, -11], [17, -22], [21, -35]], B: [[-38, -8], [-17, -20], [-21, -33]] },
};

// ---------- материалы ----------
function makeTextures(N, R) {
  const pv = pavers(N, R);
  return {
    plasterA: mkTex(plaster(N, R, [214, 188, 150])), plasterB: mkTex(plaster(N, R, [230, 214, 186])),
    pave: mkTex(pv.c), paveN: mkTex(normalMap(pv.h, 2.4), false),
    sand: mkTex(sand(N, R)), trim: mkTex(trimStone(N / 2, R)), crate: mkTex(crateTex(N / 2, R)), wood: mkTex(planks(N / 2, R)),
    atlas: mkTex(atlas(N, R), true, false), fabric: mkTex(fabric(N / 2, N / 4, R)), leaf: mkTex(leafTex(N, N / 4, R), true, false),
    bark: mkTex(barkTex(N / 4, N / 2, R)), metal: mkTex(metalTex(N / 4, R)), signs: mkTex(signsTex(N / 2, R), true, false),
  };
}
function makeMaterials(t) {
  const std = (map, o = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0, vertexColors: true, ...o });
  const decal = { alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  return {
    plaster: [std(t.plasterA), std(t.plasterB)], trim: std(t.trim, { roughness: 0.86 }),
    pave: std(t.pave, { normalMap: t.paveN, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.88 }), sand: std(t.sand, { roughness: 1 }),
    crate: std(t.crate, { roughness: 0.82 }), wood: std(t.wood, { roughness: 0.8 }),
    decal: std(t.atlas, { ...decal, roughness: 0.85 }), sign: std(t.signs, decal),
    fabric: std(t.fabric, { side: THREE.DoubleSide, roughness: 0.95 }),
    leaf: std(t.leaf, { side: THREE.DoubleSide, alphaTest: 0.5, roughness: 0.75 }), bark: std(t.bark, { roughness: 0.95 }),
    metal: std(t.metal, { roughness: 0.6, metalness: 0.3 }), dark: std(null, { color: 0x1e1a16, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  };
}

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
  // затенение земли у стен: в каждой вершине сетки — сколько вокруг непроходимых клеток
  const VX = NX + 1, ao = new Float32Array(VX * (NZ + 1));
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    let n1 = 0, n2 = 0;
    for (let dj = -2; dj < 2; dj++) for (let di = -2; di < 2; di++) {
      if (cellAt(g, i + di, j + dj)) continue;
      if (di >= -1 && dj >= -1) n1++; else n2++;
    }
    ao[i + j * VX] = Math.max(0.42, 1 - 0.13 * n1 - 0.022 * n2);
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const t = g[i + j * NX]; if (!t) continue;
    const gb = P.gb(t === SAND ? M.sand : M.pave, true, false), T = t === SAND ? 4 : 3;
    const x0 = X0 + i, z0 = Z0 + j, x1 = x0 + 1, z1 = z0 + 1;
    const a = (ii, jj) => { const k = ao[ii + jj * VX]; return [k, k, k]; };
    gb.v(x0, 0, z1, 0, 1, 0, x0 / T, -z1 / T, a(i, j + 1)); gb.v(x1, 0, z1, 0, 1, 0, x1 / T, -z1 / T, a(i + 1, j + 1));
    gb.v(x1, 0, z0, 0, 1, 0, x1 / T, -z0 / T, a(i + 1, j)); gb.v(x0, 0, z0, 0, 1, 0, x0 / T, -z0 / T, a(i, j));
    gb.quad();
  }
}

function buildHouses(P, M, g, R) {
  const houses = makeHouses(g, R);
  const trim = P.gb(M.trim), deco = P.gb(M.decal, false, false), wood = P.gb(M.wood, false), fab = P.gb(M.fabric, false);
  const viga = new THREE.CylinderGeometry(0.075, 0.085, 1, 6, 1).rotateX(Math.PI / 2);
  const dome = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), drum = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true);
  const winStyle = ['arch', 'lattice', 'grille'];
  for (const h of houses) {
    const gb = P.gb(M.plaster[h.mat]), H = h.h, tint = h.tint;
    abox(gb, h.x0, 0, h.z0, h.x1, H, h.z1, 'XxZz', 4, tint, 1.3, 0.6);
    hquad(gb, [[h.x0, h.z1], [h.x1, h.z1], [h.x1, h.z0], [h.x0, h.z0]], H, true, 4, tint);
    const ws = winStyle[(h.style * 7 | 0) % 3];
    for (const r of runsOf(g, h)) {
      const F = frameOf(h, r), L = F.L;
      // карниз и цоколь
      lbox(trim, F, F.eL ? -0.14 : 0, L + (F.eR ? 0.14 : 0), H - 0.34, H + 0.04, -0.3, 0.14, 'fbtlr', 2, ONE);
      lbox(trim, F, F.eL ? -0.06 : 0, L + (F.eR ? 0.06 : 0), 0, 0.5, 0, 0.06, 'ftlr', 2, [0.82, 0.8, 0.77], 0.4, 0.7);
      if (L < 2) continue;
      // окна второго (и третьего) этажа, двери и окна внизу
      const n = Math.max(1, Math.floor(L / 3.2)), rows = H >= 8 ? [3.6, H - 2.1] : H >= 6 ? [H - 2.1] : H >= 5 ? [3.35] : [];
      const doorK = L >= 3.5 && R() < 0.6 ? (R() * n | 0) : -1;
      for (let k = 0; k < n; k++) {
        const uc = (k + 0.5) * L / n;
        for (const yc of rows) {
          if (R() > 0.82) continue;
          const d = DECALS[ws], [w, hh] = d.size;
          decalQ(deco, F, uc - w / 2, uc + w / 2, yc - hh / 2, yc + hh / 2, 0.02, decalUV(d));
          lbox(trim, F, uc - w / 2 - 0.1, uc + w / 2 + 0.1, yc - hh / 2 - 0.09, yc - hh / 2 + 0.01, 0, 0.13, 'fbtlr', 2, ONE);
        }
        if (k === doorK) {
          const d = DECALS.door, [w, hh] = d.size;
          decalQ(deco, F, uc - w / 2, uc + w / 2, 0, hh, 0.075, decalUV(d));
          if (R() < 0.5) awningQ(fab, F, uc - 1.15, uc + 1.15, 1.25, 3.0, 2.6, R() < 0.5 ? 0 : 1);
        } else if (L >= 4 && R() < 0.3) {
          const d = DECALS.grille, [w, hh] = d.size;
          decalQ(deco, F, uc - w / 2, uc + w / 2, 1.05, 1.05 + hh, 0.075, decalUV(d));
        }
      }
      // балки, торчащие из стены под крышей (у части домов)
      if (h.style < 0.22 && H >= 5) for (let u = 0.6; u < L - 0.4; u += 1.15) {
        const px = F.ax + F.dx * u + F.nx * 0.22, pz = F.az + F.dz * u + F.nz * 0.22;
        _m4.lookAt(_p4.set(0, 0, 0), _v.set(-F.nx, 0, -F.nz), _up); _m4.scale(_s4.set(1, 1, 0.46)); _m4.setPosition(px, H - 0.78, pz);
        wood.add(viga, _m4, [0.85, 0.8, 0.75]);
      }
    }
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
  const trim = P.gb(M.trim), wood = P.gb(M.wood), crateG = P.gb(M.crate), metal = P.gb(M.metal), bark = P.gb(M.bark), leaf = P.gb(M.leaf, false);
  const plasterA = P.gb(M.plaster[0]), fab = P.gb(M.fabric, false), sign = P.gb(M.sign, false, false), deco = P.gb(M.decal, false, false);
  const boxG = new THREE.BoxGeometry(1, 1, 1), barrelG = new THREE.CylinderGeometry(0.31, 0.31, 0.92, 12, 1);
  const crate = (x, z, s, y = 0, ry = (R() - 0.5) * 0.3) => {
    const v = 0.88 + R() * 0.2; crateG.add(boxG, TRS(x, y + s / 2, z, ry, 0, 0, s), [v, v * 0.97, v * 0.92], y < 0.01 ? 0 : null);
  };
  const barrel = (x, z) => { const v = 0.85 + R() * 0.25; metal.add(barrelG, TRS(x, 0.46, z, R() * 6), [v, v, v], 0); };
  // --- двор террористов ---
  crate(-12, 31.5, 1.25); crate(-12.05, 31.55, 0.9, 1.25); crate(-10.7, 31.3, 0.9);
  barrel(12.6, 31.3); barrel(13.2, 32.2); crate(9, 41.2, 0.9); crate(-4.5, 41.3, 0.9);
  // --- средняя улица ---
  crate(2.3, 24, 0.9); crate(2.35, 22.9, 0.9); barrel(-2.5, 14.5); barrel(-2.4, 15.3);
  // --- площадь: колодец ---
  {
    const ring = new THREE.CylinderGeometry(1.35, 1.4, 0.85, 20, 1);
    trim.add(ring, TRS(0, 0.425, -1), ONE, 0);
    P.gb(M.dark, false, false).add(new THREE.CircleGeometry(1.05, 20).rotateX(-Math.PI / 2), TRS(0, 0.852, -1));
    for (const s of [-1, 1]) wood.add(boxG, TRS(s * 1.2, 0.85 + 0.8, -1, 0, 0, 0).scale(_s4.set(0.16, 1.6, 0.16)));
    wood.add(boxG, TRS(0, 2.42, -1).scale(_s4.set(2.7, 0.16, 0.16)));
    const ng = P.gb(M.wood, false); ng.add(boxG, TRS(0, 2.0, -1).scale(_s4.set(0.03, 0.7, 0.03)));
    P.gb(M.metal, false).add(new THREE.CylinderGeometry(0.17, 0.13, 0.3, 10, 1), TRS(0, 1.55, -1));
  }
  crate(8.6, 6.3, 1.25); crate(-9.2, -6, 0.9); crate(-8.9, 6.8, 0.9);
  // --- северный переулок ---
  barrel(-4.6, -13); crate(-0.6, -24.2, 0.9);
  // --- длинная A ---
  crate(27, 25, 1.25); crate(27.05, 25.05, 0.9, 1.25); crate(27.1, 26.3, 0.9);
  crate(38.5, 7, 1.25); crate(38.6, 8.35, 0.9); barrel(26.6, 0); barrel(27.3, -0.6); crate(35.2, -6, 0.9);
  cart(wood, boxG, 33.2, 12, 0.25);
  // --- ворота во двор A: перемычка и открытые створки ---
  abox(trim, 27.4, 4.3, -12.35, 34.6, 5.3, -9.65, 'zZyY', 2, ONE);
  abox(P.gb(M.wood), 24.9, 0, -12.24, 28, 3.9, -12.07, 'xXzZY', 2, [0.9, 0.85, 0.8], 0.6, 0.7);
  abox(P.gb(M.wood), 34, 0, -12.24, 37.1, 3.9, -12.07, 'xXzZY', 2, [0.9, 0.85, 0.8], 0.6, 0.7);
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
  stall(P, M, frameAt(-38.5, -30, 0, 1), 3, R, 0);
  stall(P, M, frameAt(-44, -21.5, 1, 0), 3, R, 1);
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
  for (const [z, nz] of [[-15, 1], [-18, -1]]) {
    const F = frameAt(nz > 0 ? -9 : -4, z, 0, nz), d = DECALS.lattice;
    for (const uc of [1.6, 3.4]) decalQ(deco, F, uc - 0.45, uc + 0.45, 4.3, 5.48, 0.02, decalUV(d));
  }
  abox(trim, 9.6, 3.7, -6.35, 10.4, 4.5, -0.65, 'xXyY', 2, ONE);
  abox(trim, -10.4, 3.7, -4.35, -9.6, 4.5, 1.35, 'xXyY', 2, ONE);
  abox(trim, -9.35, 3.9, -10.4, -3.65, 4.7, -9.6, 'zZyY', 2, ONE);
  abox(trim, -3.35, 4.0, 7.6, 3.35, 4.9, 8.4, 'zZyY', 2, ONE);
  // --- пальмы ---
  for (const [x, z, h] of [[-12.5, 40.5, 6], [12.5, 40.5, 5.4], [-8.5, 6.6, 5.8], [8.4, -8.6, 6.3], [35, 31, 6], [42.6, -13.6, 5.5], [-43, -10, 6.2], [-11, -41.2, 5.6], [11, -41.2, 6.1]]) palm(bark, leaf, x, z, h, R);
  // --- буквы точек и указатели ---
  const sg = (F, uc, yc, s, cell, flip) => decalQ(sign, F, uc - s / 2, uc + s / 2, yc - s / 2, yc + s / 2, 0.02, flip ? [(cell + 1) / 3, 0, cell / 3, 1] : [cell / 3, 0, (cell + 1) / 3, 1]);
  sg(frameAt(29, -34, 0, 1), 0, 2.5, 2.3, 0);           // A — на северной стене двора A
  sg(frameAt(-31, -30, 0, 1), 0, 2.6, 2.3, 1);          // B — на северной стене рынка
  sg(frameAt(41.5, -12, 0, -1), 0, 2.4, 1.6, 0);        // A у ворот (со стороны двора)
  const t = frameAt(8, 30, 0, 1); sg(t, 0, 3.75, 1.3, 0); sg(t, 1.4, 3.75, 1.1, 2);   // «A →» во дворе террористов
  const b = frameAt(-8, 30, 0, 1); sg(b, 0, 3.75, 1.3, 1); sg(b, -1.4, 3.75, 1.1, 2, true);   // «← B»: стрелка отражена
  sg(frameAt(-34, 30.8, -1, 0), 0, 2.4, 1.5, 1);        // B на стене прохода к галерее
}

export function build(q) {
  const R = rng(20261214);
  const T = makeTextures(q ? 512 : 256, rng(7));
  const M = makeMaterials(T), g = makeGrid(), P = new Parts();
  buildGround(P, M, g);
  buildHouses(P, M, g, R);
  buildProps(P, M, R);
  const root = P.group('caravan');
  root.userData.textures = Object.values(T);
  return { root, meta: META };
}
