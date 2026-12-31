// Объёмные детали домов: проёмы в стенах, окна со ставнями, решётки, двери, ящики, пальмы, зелень, трубы, провода.
// Система фасада F: u — вдоль стены вправо, y — вверх, o — наружу.
import * as THREE from '../../public/vendor/three/build/three.module.min.js';
import { ONE, mul, frameAt, wall, lbox, hquad, cylAB } from './kit.mjs';

export const at = (F, u, o = 0) => [F.ax + F.dx * u + F.nx * o, F.az + F.dz * u + F.nz * o];
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), _a = V3(), _b = V3();
// как материал, но свет — в вершинах (мелочь)
export const vtx = (m) => m.vtx ? m : (m._v ||= { name: m.name, vtx: true });
// куда идут волокна на картинке: 'u' — вдоль, 'v' — поперёк
const GRAIN = { wood: 'u', shutG: 'u', shutB: 'u', ply: 'u', crate: 'v', beam: 'v', gate: 'v', gateW: 'v' };
const TILE = { wood: 1.9, shutG: 1.5, shutB: 1.5, ply: 1.6, crate: 1.5, beam: 1.4, gate: 1.7, gateW: 1.7, metal: 1.5, trim: 2.4, ash: 2.4, sack: 0.8, steelB: 2 };
// матрица «у стены»: x — вдоль, y — вверх, z — наружу; ry — поворот вокруг вертикали
export function wm(F, u, y, o = 0, ry = 0, rx = 0, rz = 0) {
  const [x, z] = at(F, u, o), b = new THREE.Matrix4().makeBasis(V3(F.dx, 0, F.dz), V3(0, 1, 0), V3(F.nx, 0, F.nz)).setPosition(x, y, z);
  return ry || rx || rz ? b.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'))) : b;
}
export const om = (x, y, z, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
// брусок в системе матрицы m: волокна — вдоль длинной стороны, рисунок у каждого бруска свой. f — грани XxYyZz
export function board(P, mat, m, x0, y0, z0, x1, y1, z1, c = ONE, f = 'XxYyZz', o = {}) {
  const gb = P.gb(mat, o.collide ?? false, o.cast ?? true), g = GRAIN[mat.name] || 'u', T = o.T || TILE[mat.name] || 2, d = [x1 - x0, y1 - y0, z1 - z0], long = d[0] >= d[1] ? (d[0] >= d[2] ? 0 : 2) : (d[1] >= d[2] ? 1 : 2);
  const s0 = o.off ? o.off[0] : rnd() * 7 | 0, s1 = o.off ? o.off[1] : rnd(), v = o.flat ? 1 : 0.9 + rnd() * 0.2, k = [c[0] * v, c[1] * v, c[2] * v, c[3] || 0]; s0;
  const face = (ax, sg) => {
    const [p, q] = ax === 0 ? [2, 1] : ax === 1 ? [0, 2] : [0, 1], lo = [x0, y0, z0], hi = [x1, y1, z1], n = [0, 0, 0]; n[ax] = sg;
    _b.set(...n).transformDirection(m); let cs = [[0, 0], [1, 0], [1, 1], [0, 1]]; if ((ax === 0 && sg > 0) || (ax === 1 && sg > 0) || (ax === 2 && sg < 0)) cs = [[1, 0], [0, 0], [0, 1], [1, 1]];
    for (const [a, b] of cs) {
      const w = [0, 0, 0]; w[ax] = sg > 0 ? hi[ax] : lo[ax]; w[p] = a ? hi[p] : lo[p]; w[q] = b ? hi[q] : lo[q]; _a.set(...w).applyMatrix4(m);
      let l, t; if (long === p) { l = w[p]; t = w[q]; } else if (long === q) { l = w[q]; t = w[p]; } else { l = w[q]; t = w[p]; }
      l = l / T + s1 * 3; t = t / T + s1 * 5.3; gb.v(_a.x, _a.y, _a.z, _b.x, _b.y, _b.z, g === 'u' ? l : t, g === 'u' ? t : l, k);
    }
    gb.quad();
  };
  for (const ch of f) face('xyz'.indexOf(ch.toLowerCase()), ch < 'a' ? 1 : -1);
}
// ---------- стена с проёмами ----------
// holes: [{ u0, u1, y0, y1 }]; снизу идёт по уклону yl..yr. dmg(u, y) — насколько облезла штукатурка (0..1), в 4-й канал цвета
export function facade(gb, F, u0, u1, yl, yr, top, T, tint, holes = [], dmg = null, step = 2.6, o = 0) {
  const L = u1 - u0; if (L < 1e-3) return;
  const hs = holes.filter((h) => h.u1 > u0 && h.u0 < u1), U = new Set([u0, u1]), Y = new Set([top]), y00 = Math.max(yl, yr);
  for (const h of hs) { U.add(Math.max(u0, h.u0)); U.add(Math.min(u1, h.u1)); if (h.y0 > y00 + 0.02) Y.add(h.y0); Y.add(h.y1); }
  if (dmg) { Y.add(y00 + 0.5); Y.add(y00 + 1.6); }
  const fillIn = (S, st) => { const a = [...S].sort((p, q) => p - q), r = [a[0]]; for (let k = 1; k < a.length; k++) { const d = a[k] - a[k - 1]; if (d < 1e-3) continue; const n = Math.max(1, Math.round(d / st)); for (let i = 1; i <= n; i++) r.push(a[k - 1] + d * i / n); } return r; };
  const us = fillIn(U, step), ys = fillIn(new Set([...Y].filter((y) => y > y00 + 0.02 && y <= top + 1e-6)), 3.2), w0 = F.ax * F.dx + F.az * F.dz, bot = (u) => yl + (yr - yl) * (u - u0) / L;
  if (!ys.length) ys.push(Math.max(top, y00));
  const inHole = (u, y) => hs.some((h) => u > h.u0 && u < h.u1 && y > h.y0 && y < h.y1);
  for (let i = 0; i < us.length - 1; i++) for (let j = -1; j < ys.length - 1; j++) {
    const a = us[i], b = us[i + 1], a0 = j < 0 ? bot(a) : ys[j], b0 = j < 0 ? bot(b) : ys[j], y1 = ys[j + 1]; if (inHole((a + b) / 2, (Math.max(a0, b0) + y1) / 2)) continue;
    for (const [u, y] of [[a, a0], [b, b0], [b, y1], [a, y1]]) { const [x, z] = at(F, u, o); gb.v(x, y, z, F.nx, 0, F.nz, (w0 + u) / T, y / T, [tint[0], tint[1], tint[2], dmg ? dmg(u, y) : 0]); } gb.quad();
  }
}
// боковые стенки, верх и низ проёма
export function reveal(P, mat, F, h, o0, o1, c = ONE, arch = null) {
  const gb = P.gb(mat), T = 2.4, d = o1 - o0;
  for (const [u, sg] of [[h.u0, 1], [h.u1, -1]]) { const [ax, az] = at(F, u, sg > 0 ? o1 : o0), [bx, bz] = at(F, u, sg > 0 ? o0 : o1); wall(gb, ax, az, bx, bz, h.y0, arch ? arch.spring : h.y1, F.dx * sg, F.dz * sg, T, c); }
  const pts = (y) => [at(F, h.u0, o1), at(F, h.u1, o1), at(F, h.u1, o0), at(F, h.u0, o0)];
  hquad(gb, pts(), h.y0, true, T, c); if (!arch) hquad(gb, pts(), h.y1, false, T, c); d;
}
export const archY = (s, rise) => { const r = 1.3, off = r - 1, a = Math.min(1, Math.abs(s)); return rise * Math.sqrt(Math.max(0, r * r - (a + off) ** 2)) / Math.sqrt(r * r - off * off); };
const AN = 10, AR = Array.from({ length: AN + 1 }, (_, k) => -Math.cos(k / AN * Math.PI));
// заполнить углы над аркой в прямоугольном проёме и сделать свод
function spandrel(P, mat, F, h, spring, o0, o1, c) {
  const gb = P.gb(mat), uc = (h.u0 + h.u1) / 2, hw = (h.u1 - h.u0) / 2, rise = h.y1 - spring, T = 2.4;
  for (let k = 0; k < AN; k++) {
    const a = uc + AR[k] * hw, b = uc + AR[k + 1] * hw, ya = spring + archY(AR[k], rise), yb = spring + archY(AR[k + 1], rise);
    for (const [u, y] of [[a, ya], [b, yb], [b, h.y1], [a, h.y1]]) { const [x, z] = at(F, u, o1); gb.v(x, y, z, F.nx, 0, F.nz, u / T, y / T, c); } gb.quad();
    const l = Math.hypot(b - a, yb - ya) || 1, nu = (yb - ya) / l, ny = -(b - a) / l;
    for (const [u, y, d] of [[b, yb, o1], [a, ya, o1], [a, ya, o0], [b, yb, o0]]) { const [x, z] = at(F, u, d); gb.v(x, y, z, F.dx * nu, ny, F.dz * nu, u / T, d / T, c); } gb.quad();
  }
}
// каменный наличник: блоки по бокам через один шире (рустовка), перемычка с замковым камнем, подоконник
function surround(P, M, F, h, o = {}) {
  const t = vtx(M.trim), w = o.w || 0.16, p = o.p || 0.07, H = h.y1 - h.y0, n = Math.max(2, Math.round(H / 0.42)), m = wm(F, 0, 0, 0);
  for (const s of [-1, 1]) for (let k = 0; k < n; k++) { const ya = h.y0 + k * H / n, yb = ya + H / n, ww = w + (o.quoin !== false && (k & 1) ? 0.1 : 0), a = s < 0 ? h.u0 - ww : h.u1, b = s < 0 ? h.u0 : h.u1 + ww, g = 0.006; board(P, t, m, a, ya + g, 0, b, yb - g, p, ONE, s < 0 ? 'xZYy' : 'XZYy'); }
  if (!o.arch) { const nn = 5, a = h.u0 - w - 0.1, b = h.u1 + w + 0.1; for (let k = 0; k < nn; k++) board(P, t, m, a + (b - a) * k / nn + 0.004, h.y1, 0, a + (b - a) * (k + 1) / nn - 0.004, h.y1 + (k === 2 ? 0.3 : 0.24), p + (k === 2 ? 0.045 : 0), ONE, 'XxZYy'); }
  else { const uc = (h.u0 + h.u1) / 2, hw = (h.u1 - h.u0) / 2, gb = P.gb(t, false), pt = (s, e, y) => [uc + s * (hw + e), o.spring + archY(s, h.y1 - o.spring + e * 1.1) + y * 0];
    for (let k = 0; k < AN; k++) { const [a, b, c, d] = [pt(AR[k], 0, 0), pt(AR[k + 1], 0, 0), pt(AR[k + 1], w + 0.06, 0), pt(AR[k], w + 0.06, 0)], v = (k & 1) ? 1.03 : 0.9, q = (L, nn) => { for (const [u, y, e] of L) { const [x, z] = at(F, u, e); gb.v(x, y, z, nn[0], nn[1], nn[2], u / 2.4 + k * 0.31, y / 2.4, mul(ONE, v)); } gb.quad(); };
      q([[...a, p], [...b, p], [...c, p], [...d, p]], [F.nx, 0, F.nz]); q([[...d, p], [...c, p], [...c, 0], [...d, 0]], [0, 1, 0]); q([[...b, p], [...a, p], [...a, 0], [...b, 0]], [0, -1, 0]); } }
  if (o.sill !== false) board(P, t, m, h.u0 - w - 0.06, h.y0 - 0.11, -0.02, h.u1 + w + 0.06, h.y0, p + 0.08, ONE, 'XxZYy');
}
// створка ставни с ламелями: рама и наклонные планки; m — петля в (0, 0), створка идёт по +x
function shutter(P, mat, m, w, h, c, hinge = 1) {
  const v = vtx(mat), s = 0.055, d = 0.035, X = (a) => hinge > 0 ? a : -a, B = (a, y0, b, y1, z0, z1, f) => board(P, v, m, Math.min(X(a), X(b)), y0, z0, Math.max(X(a), X(b)), y1, z1, c, f);
  B(0, 0, s, h, 0, d, 'XxZz'); B(w - s, 0, w, h, 0, d, 'XxZz'); for (const y of [0, h * 0.48, h - s * 1.3]) B(s, y, w - s, y + s * 1.3, 0, d, 'YyZz');
  const gb = P.gb(v, false), n = Math.max(6, Math.round(h / 0.085)), T = 1.5, a0 = Math.min(X(s), X(w - s)), a1 = Math.max(X(s), X(w - s)), nn = V3(0, 0.62, 0.78).transformDirection(m), ni = V3(0, -0.62, -0.78).transformDirection(m);
  for (let k = 0; k < n; k++) {
    const y = s + (h - s * 2) * k / n, y1 = y + (h - s * 2) / n * 1.08, e = 0.88 + rnd() * 0.2, r = rnd();
    for (const [N, L] of [[nn, [[a0, y, d * 0.95], [a1, y, d * 0.95], [a1, y1, 0.004], [a0, y1, 0.004]]], [ni, [[a1, y, d * 0.95], [a0, y, d * 0.95], [a0, y1, 0.004], [a1, y1, 0.004]]]]) { for (const [x, yy, z] of L) { _a.set(x, yy, z).applyMatrix4(m); gb.v(_a.x, _a.y, _a.z, N.x, N.y, N.z, x / T + r, yy / T + r * 3, mul(c, e)); } gb.quad(); }
  }
}
// рама со стеклом и переплётом
function glazing(P, M, F, h, o, c = [0.9, 0.85, 0.8]) {
  const m = wm(F, 0, 0, o), w = vtx(M.wood), t = 0.05, H = h.y1 - h.y0; for (const [a, b, y0, y1] of [[h.u0, h.u0 + t, h.y0, h.y1], [h.u1 - t, h.u1, h.y0, h.y1], [h.u0, h.u1, h.y0, h.y0 + t], [h.u0, h.u1, h.y1 - t, h.y1], [(h.u0 + h.u1) / 2 - t / 2, (h.u0 + h.u1) / 2 + t / 2, h.y0, h.y1], [h.u0, h.u1, h.y0 + H * 0.62, h.y0 + H * 0.62 + t * 0.7]]) board(P, w, m, a, y0, 0, b, y1, 0.05, c, 'XxZYy');
  pane(P, M.glass, F, h, o + 0.012, [0.10, 0.12, 0.14]);
}
function pane(P, mat, F, h, o, c) { const gb = P.gb(mat, true, false);   /* не мелочь: издалека проём не должен быть сквозным */ for (const [u, y] of [[h.u0, h.y0], [h.u1, h.y0], [h.u1, h.y1], [h.u0, h.y1]]) { const [x, z] = at(F, u, o); gb.v(x, y, z, F.nx, 0, F.nz, 0, 0, c); } gb.quad(); }
const COL = { bl: [0.16, 0.13, 0.11], iron: [0.6, 0.55, 0.5] };
const bar = (P, M, a, b, r = 0.011, c = COL.bl, n = 4) => { const g = new THREE.CylinderGeometry(r, r, 1, n, 1, true); cylAB(P.gb(vtx(M.plain), false), g, a, b, c); g.dispose(); };
const pF = (F, u, y, o) => { const [x, z] = at(F, u, o); return V3(x, y, z); };

export const WIN = { shut: [0.95, 1.4], arch: [0.9, 1.6], grille: [0.9, 1.0], lattice: [1.0, 1.35], glass: [1.05, 1.35] };
// проём окна: сначала вырезать (hole), потом построить (window3)
export function winHole(uc, y, kind) { const [w, h] = WIN[kind]; return { u0: uc - w / 2, u1: uc + w / 2, y0: y, y1: y + h, kind }; }
export function window3(P, M, F, h, R, o = {}) {
  const D = 0.2, kind = h.kind, w = h.u1 - h.u0, H = h.y1 - h.y0, arch = kind === 'arch' || kind === 'lattice', spring = h.y1 - w * 0.55, wallM = o.wallM || M.trim, m = wm(F, 0, 0, 0);
  reveal(P, wallM, F, h, -D, 0, o.tint || ONE, arch ? { spring } : null); if (arch) spandrel(P, wallM, F, h, spring, -D, 0, o.tint || ONE);
  surround(P, M, F, h, { arch, spring, quoin: R() < 0.5, w: 0.13 + R() * 0.06 });
  if (kind === 'shut' || kind === 'arch' || kind === 'glass') {
    glazing(P, M, F, h, -D);
    if (kind === 'glass') return;
    const sm = [M.shutG, M.shutB, M.wood, M.shutG][R() * 4 | 0], c = sm === M.wood ? [1.05, 0.95, 0.85] : [0.9 + R() * 0.2, 1, 0.95 + R() * 0.1], hh = (arch ? spring - h.y0 : H) - 0.02, st = R();
    for (const s of [-1, 1]) {
      const ang = st < 0.42 ? 0 : st < 0.62 ? (s < 0 ? 0 : 2.6) : 2.75 + R() * 0.28, u = s < 0 ? h.u0 + 0.01 : h.u1 - 0.01, open = ang > 0.1;   // закрыта, приоткрыта или распахнута к стене
      shutter(P, sm, wm(F, u, h.y0 + 0.01, open ? 0.075 : -0.05, s < 0 ? -ang : ang), w / 2 - 0.015, hh, c, s < 0 ? 1 : -1);
    }
  } else if (kind === 'grille') {
    pane(P, M.dark, F, h, -D, [0.035, 0.03, 0.028]); const b = vtx(M.beam);
    for (const [a, e, y0, y1] of [[h.u0, h.u0 + 0.05, h.y0, h.y1], [h.u1 - 0.05, h.u1, h.y0, h.y1], [h.u0, h.u1, h.y1 - 0.05, h.y1]]) board(P, b, m, a, y0, -D, e, y1, -D + 0.05, ONE, 'XxZYy');
    const n = 6; for (let k = 1; k < n; k++) bar(P, M, pF(F, h.u0 + w * k / n, h.y0, -0.05), pF(F, h.u0 + w * k / n, h.y1, -0.05), 0.012); for (const y of [0.25, 0.5, 0.75]) board(P, vtx(M.plain), m, h.u0, h.y0 + H * y - 0.012, -0.063, h.u1, h.y0 + H * y + 0.012, -0.037, COL.bl, 'ZYy');
  } else {   // деревянная решётка
    pane(P, M.dark, F, h, -D + 0.01, [0.05, 0.035, 0.025]); const b = vtx(M.wood), c = [0.8, 0.68, 0.58], nx = 8, ny = 11;
    for (let k = 0; k <= nx; k++) { const u = h.u0 + w * k / nx, e = k === 0 || k === nx ? 0.045 : 0.012; board(P, b, m, u - e, h.y0, -0.1, u + e, h.y1, -0.07, c, 'XxZ'); }
    for (let k = 0; k <= ny; k++) { const y = h.y0 + H * k / ny, e = k === 0 || k === 6 ? 0.045 : 0.012; board(P, b, m, h.u0, y - e, -0.095, h.u1, y + e, -0.062, c, 'YyZ'); }
  }
}
// дверь: проём, рама, полотно из досок, кованые полосы, кольцо, порог
export function doorHole(uc, g, double = false, arch = false) { const w = double ? 1.9 : 1.12, h = double ? 2.55 : 2.2; return { u0: uc - w / 2, u1: uc + w / 2, y0: g, y1: g + h + (arch ? 0.35 : 0), kind: 'door', double, arch }; }
export function door3(P, M, F, h, R, o = {}) {
  const D = 0.26, w = h.u1 - h.u0, m = wm(F, 0, 0, 0), spring = h.y1 - w * 0.5, wallM = o.wallM || M.trim; reveal(P, wallM, F, h, -D, o.front || 0, o.tint || ONE, h.arch ? { spring } : null); if (h.arch) spandrel(P, wallM, F, h, spring, -D, o.front || 0, o.tint || ONE);
  surround(P, M, F, h, { w: 0.2, p: 0.09 + (o.front || 0), sill: false, arch: h.arch, spring });
  const mat = [M.gate, M.gateW, M.gateW, M.shutG, M.shutB][R() * 5 | 0], b = M.beam, z = -D + 0.03, n = h.double ? 2 : 1, c = [0.95 + R() * 0.12, 1, 0.97], j = 0.09;
  for (const [a, e, y0, y1] of [[h.u0, h.u0 + j, h.y0, h.y1], [h.u1 - j, h.u1, h.y0, h.y1], [h.u0 + j, h.u1 - j, h.y1 - j, h.y1]]) board(P, b, m, a, y0, -D, e, y1, -D + 0.12, [0.95, 0.9, 0.85], 'XxZYy');
  for (let k = 0; k < n; k++) {
    const a = h.u0 + j + (w - 2 * j) * k / n + 0.004, e = h.u0 + j + (w - 2 * j) * (k + 1) / n - 0.004, hin = k === 0 ? a : e, dir = k === 0 ? 1 : -1; board(P, mat, m, a, h.y0 + 0.015, z - 0.03, e, h.y1 - j, z + 0.03, c, 'Z', { collide: true, flat: true });
    for (const y of [0.28, 1.05, 1.85]) { const l = (e - a) * 0.82; board(P, vtx(M.metal), m, Math.min(hin, hin + dir * l), h.y0 + y, z + 0.03, Math.max(hin, hin + dir * l), h.y0 + y + 0.055, z + 0.042, [0.45, 0.42, 0.4], 'XxYyZ'); }
    const hu = k === 0 ? e - 0.12 : a + 0.12, ring = new THREE.TorusGeometry(0.055, 0.009, 5, 12), rm = wm(F, hu, h.y0 + 1.06, z + 0.055); P.gb(vtx(M.plain), false).add(ring, rm, COL.bl);
  }
  board(P, M.trim, m, h.u0 - 0.12, h.y0 - 0.12, -D, h.u1 + 0.12, h.y0 + 0.07, 0.22 + (o.front || 0), [0.95, 0.92, 0.88], 'XxYZ', { collide: true });   // порог
  if (h.arch) pane(P, M.dark, F, { ...h, y0: h.y1 - 0.02 }, -D + 0.01, [0.03, 0.03, 0.03]);
}
// ---------- ящик из досок ----------
export function crate3(P, M, x, y, z, s, ry, R, h = s) {
  const m = om(x, y, z, ry), a = s / 2, e = Math.min(0.12, s * 0.11), d = 0.03, v = 0.84 + R() * 0.26, c = [v, v * 0.98, v * 0.94], mt = M.crate, O = { collide: true }, off = [0, R()];
  board(P, mt, m, -a + d, d, -a + d, a - d, h - d, a - d, mul(c, 0.86), 'XxYZz', { ...O, flat: true, T: 1.25 });
  const v2 = vtx(M.crate); off;
  for (const [dx, dz, rot] of [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]]) {
    const f = m.clone().multiply(new THREE.Matrix4().makeRotationY(rot)); dx; dz;
    for (const y0 of [0, h - e]) board(P, mt, f, -a, y0, a - d, a, y0 + e, a, c, y0 ? 'ZyY' : 'ZY'); for (const u of [-a, a - e]) board(P, mt, f, u, e, a - d, u + e, h - e, a, c, u < 0 ? 'ZX' : 'Zx');
    const g = f.clone().multiply(new THREE.Matrix4().makeTranslation(0, h / 2, 0)).multiply(new THREE.Matrix4().makeRotationZ(Math.atan2(h - 2 * e, s - 2 * e))), l = Math.hypot(h - 2 * e, s - 2 * e) / 2 - e * 0.35; board(P, mt, g, -l, -e / 2, a - d, l, e / 2, a - 0.004, mul(c, 0.95), 'ZYy');
    for (const [u, w] of [[-a + e / 2, e / 2], [a - e / 2, e / 2], [-a + e / 2, h - e / 2], [a - e / 2, h - e / 2]]) board(P, vtx(M.plain), f, u - 0.012, w - 0.012, a, u + 0.012, w + 0.012, a + 0.004, [0.2, 0.17, 0.15], 'Z'); 
  } v2;
  for (const u of [-a, a - e]) board(P, mt, m, -a, h - d, u, a, h, u + e, c, 'YZz'); 
}
// ---------- зелень ----------
// перо пальмы: стержень и узкие листики, без прозрачных картинок
function frond(P, M, C, ang, len, rise, drop, col, R) {
  const gb = P.gb(M.leafy, false), d = V3(Math.cos(ang), 0, Math.sin(ang)), side = V3(-d.z, 0, d.x), n = 14, at_ = (t) => V3(C.x, C.y, C.z).addScaledVector(d, len * (t - 0.12 * t * t)).add(V3(0, rise * Math.sin(t * 1.9) - drop * t * t * t, 0));
  let p = at_(0);
  for (let k = 0; k < n; k++) {
    const t = (k + 1) / n, q = at_(t), dir = V3().subVectors(q, p).normalize(), up = V3().crossVectors(side, dir).normalize(); if (up.y < 0) up.negate(); const r = 0.022 * (1.1 - t);
    for (const [a, b, sa, sb] of [[p, q, r, r * 0.9]]) { const c2 = mul([0.36, 0.33, 0.14], 1); for (const [pt, s] of [[a, -sa], [b, -sb], [b, sb], [a, sa]]) gb.v(pt.x + side.x * s, pt.y + 0.006, pt.z + side.z * s, up.x, up.y, up.z, 0, 0, c2); gb.quad(); }
    if (k > 0) { const l = 0.52 * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI * 0.86) + 0.1;
      for (const s of [-1, 1]) for (const f of [0, 0.5]) {
        const o = V3().lerpVectors(p, q, f), w = 0.024, e = V3().copy(o).addScaledVector(side, s * l * 0.82).addScaledVector(dir, l * 0.55).addScaledVector(up, 0.10 * l); e.y -= l * (0.28 + 0.4 * t + R() * 0.16); const v = 0.8 + R() * 0.4, c = [col[0] * v, col[1] * v, col[2] * v], nn = V3().crossVectors(dir, V3().subVectors(e, o)).normalize(); if (nn.y < 0) nn.negate(); nn.lerp(up, 0.35).normalize();
        const mi = V3().lerpVectors(o, e, 0.45); mi.y += l * 0.07; const a1 = V3().copy(mi).addScaledVector(dir, w), a0 = V3().copy(mi).addScaledVector(dir, -w);
        gb.v(o.x, o.y, o.z, nn.x, nn.y, nn.z, 0, 0, mul(c, 0.8)); gb.v(a0.x, a0.y, a0.z, nn.x, nn.y, nn.z, 0, 0, c); gb.v(e.x, e.y, e.z, nn.x, nn.y, nn.z, 0, 0, mul(c, 1.15)); gb.v(a1.x, a1.y, a1.z, nn.x, nn.y, nn.z, 0, 0, c); gb.quad();
      } }
    p = q;
  }
}
export function palm3(P, M, x, z, h, R, y0 = 0) {
  const bark = P.gb(M.bark), la = R() * 6.28, lean = 0.5 + R() * 0.9, lx = Math.cos(la), lz = Math.sin(la), n = 24, sg = 10, pt = (t) => V3(x + lx * lean * t * t, y0 + h * t, z + lz * lean * t * t);
  // ствол: кольца чуть расширяются кверху — следы срезанных листьев
  const rad = (t) => (0.21 - 0.06 * t) * (1 + 0.5 * Math.exp(-t * 9)); for (let k = 0; k < n; k++) { const a = pt(k / n), b = pt((k + 1) / n), r = rad(k / n), g = new THREE.CylinderGeometry(rad((k + 1) / n) * 1.07, r * 0.96, 1, sg, 1, true); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1, uv.getY(i) * h / n / 1.2 + k * 0.37); cylAB(bark, g, a, b, ONE); }
  const C = pt(1); P.gb(M.leafy, false).add(new THREE.SphereGeometry(0.24, 10, 7), om(C.x, C.y - 0.02, C.z), [0.3, 0.24, 0.13]);
  for (let ring = 0; ring < 3; ring++) { const m = [9, 8, 6][ring]; for (let k = 0; k < m; k++) { const g = 0.85 + R() * 0.3; frond(P, M, C, (k + ring * 0.37 + R() * 0.3) / m * 6.283, [2.9, 2.6, 2.0][ring] * (0.88 + R() * 0.25), [0.35, 0.85, 1.35][ring], [1.75, 1.2, 0.35][ring] * (0.8 + R() * 0.4), [0.20 * g, 0.27 * g, 0.085 * g], R); } }
  for (let k = 0; k < 5; k++) frond(P, M, V3(C.x, C.y - 0.15, C.z), R() * 6.28, 1.5, -0.7, 1.5, [0.42, 0.30, 0.15], R);
  for (let k = 0; k < 2; k++) { const a = R() * 6.28, q = V3(C.x + Math.cos(a) * 0.42, C.y - 0.5, C.z + Math.sin(a) * 0.42); for (let i = 0; i < 14; i++) P.gb(M.leafy, false).add(new THREE.OctahedronGeometry(0.05, 0), om(q.x + (R() - 0.5) * 0.22, q.y - R() * 0.42, q.z + (R() - 0.5) * 0.22), [0.5, 0.24, 0.07]); }   // гроздья фиников
}
// куст или плеть бугенвиллии: много маленьких листьев и цветов; pts — точки, вокруг которых они растут
export function foliage(P, M, pts, n, rad, R, o = {}) {
  const gb = P.gb(M.leafy, false), g0 = o.green || [0.13, 0.21, 0.06], fl = o.flower, s0 = o.size || 0.075;
  for (let k = 0; k < n; k++) {
    const c = pts[R() * pts.length | 0], a = R() * 6.283, b = Math.acos(2 * R() - 1), r = rad * Math.cbrt(R()), d = V3(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)), p = V3(...c).addScaledVector(d, r); if (o.clip && !o.clip(p)) continue;
    const f = fl && R() < (o.fl ?? 0.45), v = 0.7 + R() * 0.6, col = f ? mul(fl, v) : mul(g0, v), s = s0 * (0.7 + R() * 0.6), u = V3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), w = V3().crossVectors(u, d).normalize(), nn = V3().crossVectors(u, w).normalize(); if (nn.dot(d) < 0) nn.negate(); nn.lerp(d, 0.55).add(V3(0, 0.25, 0)).normalize();
    for (const [i, j] of [[-1.25, 0], [0, -0.62], [1.25, 0], [0, 0.62]]) gb.v(p.x + (u.x * i + w.x * j) * s, p.y + (u.y * i + w.y * j) * s, p.z + (u.z * i + w.z * j) * s, nn.x, nn.y, nn.z, 0, 0, col); gb.quad();
  }
}
// ---------- мелочь на фасадах ----------
export function cable(P, M, a, b, sag, r = 0.012, c = [0.06, 0.055, 0.05]) { let p = null; const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(3, Math.min(12, Math.ceil(L / 0.8))); for (let k = 0; k <= n; k++) { const t = k / n, q = V3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t); if (p) bar(P, M, p, q, r, c, 3); p = q; } }
export function pipe(P, M, F, u, y0, y1, o = 0.07, c = [0.75, 0.68, 0.6], r = 0.045) {   // водосток на хомутах
  const g = new THREE.CylinderGeometry(r, r, 1, 9, 1, true), gb = P.gb(vtx(M.metal), false); cylAB(gb, g, pF(F, u, y0 + 0.16, o), pF(F, u, y1, o), c); cylAB(gb, g, pF(F, u, y0 + 0.18, o), pF(F, u, y0 + 0.05, o + 0.14), c);
  for (let y = y0 + 0.7; y < y1; y += 1.4) { const q = new THREE.CylinderGeometry(r * 1.28, r * 1.28, 1, 9, 1, true); cylAB(gb, q, pF(F, u, y, o), pF(F, u, y + 0.05, o), mul(c, 0.8)); board(P, vtx(M.metal), wm(F, u, y, 0), -0.015, 0.01, 0, 0.015, 0.04, o, mul(c, 0.7), 'XxYy'); }
}
export function clothesline(P, M, F, u0, u1, y, o, R) {   // верёвка с бельём вдоль стены
  const a = pF(F, u0, y, o), b = pF(F, u1, y, o); bar(P, M, pF(F, u0, y, 0), a, 0.014); bar(P, M, pF(F, u1, y, 0), b, 0.014); cable(P, M, [a.x, a.y, a.z], [b.x, b.y, b.z], 0.06, 0.005, [0.5, 0.48, 0.42]);
  const gb = P.gb(vtx(M.cloth), false); let u = u0 + 0.12; while (u < u1 - 0.4) { const w = 0.35 + R() * 0.45, h = 0.5 + R() * 0.6, c = [[0.62, 0.56, 0.46], [0.36, 0.12, 0.08], [0.14, 0.22, 0.3], [0.55, 0.38, 0.16], [0.5, 0.5, 0.46]][R() * 5 | 0], n = 5; if (u + w > u1 - 0.08) break; const ph = R() * 6;
    for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) { const q = [[k, j + 1], [k + 1, j + 1], [k + 1, j], [k, j]]; for (const [i, jj] of q) { const t = i / n, f = jj / 2, wv = Math.sin(t * 9 + ph) * 0.03 * (0.3 + f), p = pF(F, u + w * t, y - 0.05 - h * f, o + wv), sl = Math.cos(t * 9 + ph) * 0.27 * (0.3 + f) / w; const nn = V3(F.nx - F.dx * sl, 0, F.nz - F.dz * sl).normalize(); gb.v(p.x, p.y, p.z, nn.x, 0, nn.z, u + w * t, f * h, c); } gb.quad(); }
    u += w + 0.06 + R() * 0.2; }
}
export { bar, pF, pane, COL };
