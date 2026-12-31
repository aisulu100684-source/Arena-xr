// Каменные арки и порталы.
import { ONE, mul, lbox, frameAt } from './kit.mjs';
import { at, facade, archY } from './detail.mjs';
const wallG = (gb, F, u0, u1, yl, yr, top, o, T, tint) => facade(gb, F, u0, u1, yl, yr, top, T, tint, [], null, 4, o);
// стрельчатая арка: высота свода над пятой для s = −1..1
export const ARC = Array.from({ length: 15 }, (_, k) => -Math.cos(k / 14 * Math.PI));
// каменный наличник арки: выступает на o1, шириной w; клинчатые камни чередуются по тону
export function archRing(gb, F, c, hw, base, spring, rise, o0, o1, w, tint = ONE) {
  const pt = (s, k) => [c + s * (hw + k * w), spring + archY(s, rise + k * w * 1.15)];
  const q = (P, n) => { for (const [u, y, o, i] of P) { const [x, z] = at(F, u, o); gb.v(x, y, z, n[0], n[1], n[2], u / 2, y / 2, mul(tint, i)); } gb.quad(); };
  const N = [F.nx, 0, F.nz], m = 14;
  for (let k = 0; k < m; k++) {
    const [s0, s1] = [ARC[k], ARC[k + 1]], [a, b, d, e] = [pt(s0, 0), pt(s1, 0), pt(s1, 1), pt(s0, 1)], v = (k & 1) ? 1.05 : 0.9;
    q([[...a, o1, v], [...b, o1, v], [...d, o1, v], [...e, o1, v]], N);
    q([[...b, o1, 0.7], [...a, o1, 0.7], [...a, o0, 0.7], [...b, o0, 0.7]], [0, -1, 0]);
    q([[...e, o1, 1], [...d, o1, 1], [...d, o0, 1], [...e, o0, 1]], [0, 1, 0]);
  }
  if (spring > base) for (const s of [-1, 1]) { const u = c + s * (hw + w / 2); lbox(gb, F, u - w / 2, u + w / 2, base, spring, o0, o1, 'flr', 2, tint); }
}
const at3 = (F, u, y) => { const [x, z] = at(F, u, 0.2); return [x, y, z]; };
// стена толщиной th с арочным проёмом от a до b; снаружи (по нормали F) и внутри — наличники
export function portal(P, M, F, L, base, top, th, a, b, spring, rise, o = {}) {
  const gb = P.gb(o.mat || M.ash), trim = P.gb(M.trim, false), c = (a + b) / 2, hw = (b - a) / 2, T = 4;
  const G = { ...F, ...(() => { const [x, z] = at(F, L, -th); return { ax: x, az: z }; })(), dx: -F.dx, dz: -F.dz, nx: -F.nx, nz: -F.nz };
  for (const [f, x0, x1] of [[F, a, b], [G, L - b, L - a]]) {
    wallG(gb, f, 0, x0, base, base, top, 0, T, ONE); wallG(gb, f, x1, L, base, base, top, 0, T, ONE);
    for (let k = 0; k < 14; k++) {
      const u0 = (x0 + x1) / 2 + ARC[k] * hw, u1 = (x0 + x1) / 2 + ARC[k + 1] * hw, y0 = spring + archY(ARC[k], rise), y1 = spring + archY(ARC[k + 1], rise), w0 = F.ax * f.dx + F.az * f.dz;
      for (const [u, y] of [[u0, y0], [u1, y1], [u1, top], [u0, top]]) { const [x, z] = at(f, u, 0); gb.v(x, y, z, f.nx, 0, f.nz, (w0 + u) / T, y / T, ONE); } gb.quad();
    }
    if (!o.plain) archRing(trim, f, (x0 + x1) / 2, hw, base, spring, rise, 0, 0.09, 0.42);
  }
  // откосы и свод проёма
  const side = (u, sg) => { const f = frameAt(...at(F, u, sg > 0 ? 0 : -th), F.dx * sg, F.dz * sg); wallG(gb, f, 0, th, base, base, spring, 0, T, [0.9, 0.88, 0.84]); };
  side(a, 1); side(b, -1);
  // торец арки: если он выходит в проход, а не упирается в дом, закрываем — иначе сквозь стену видно, что за ней
  if (!o.mat) for (const [u, sg] of [[L, 1], [0, -1]]) {
    if (o.hidden?.(...at(F, u + sg * 0.3, -th / 2))) continue;
    wallG(gb, frameAt(...at(F, u, sg > 0 ? 0 : -th), F.dx * sg, F.dz * sg), 0, th, base, base, top, 0, T, ONE);
  }
  for (let k = 0; k < 14; k++) {
    const u0 = c + ARC[k] * hw, u1 = c + ARC[k + 1] * hw, y0 = spring + archY(ARC[k], rise), y1 = spring + archY(ARC[k + 1], rise), l = Math.hypot(u1 - u0, y1 - y0) || 1, nu = (y1 - y0) / l, ny = -(u1 - u0) / l;
    for (const [u, y, d] of [[u1, y1, 0], [u0, y0, 0], [u0, y0, -th], [u1, y1, -th]]) { const [x, z] = at(F, u, d); gb.v(x, y, z, F.dx * nu, ny, F.dz * nu, u / T, d / T, [0.8, 0.78, 0.74]); } gb.quad();
  }
}
