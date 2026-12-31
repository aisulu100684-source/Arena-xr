// Южный город: общие для «Песков» и «Караван-сарая» фасады, прилавки, мешки, фонари, навесы.
import * as THREE from '../../public/vendor/three/build/three.module.min.js';
import { ONE, mul, lbox, hquad, awningQ, frameAt, wall } from './kit.mjs';
import { at, facade, winHole, window3, doorHole, door3, foliage, cable, pipe, clothesline, board, wm, om, vtx, bar, pF, archY, COL } from './detail.mjs';

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), sc = (m, s) => m.clone().multiply(new THREE.Matrix4().makeScale(s, s, s));
// кусок цоколя с уклоном: верх повторяет землю
export function slab(gb, F, u0, u1, ya, yb, H, o, T = 4) {
  const w = F.ax * F.dx + F.az * F.dz, [ax, az] = at(F, u0, o), [bx, bz] = at(F, u1, o);
  gb.v(ax, ya, az, F.nx, 0, F.nz, (w + u0) / T, ya / T, ONE); gb.v(bx, yb, bz, F.nx, 0, F.nz, (w + u1) / T, yb / T, ONE); gb.v(bx, yb + H, bz, F.nx, 0, F.nz, (w + u1) / T, (yb + H) / T, ONE); gb.v(ax, ya + H, az, F.nx, 0, F.nz, (w + u0) / T, (ya + H) / T, ONE); gb.quad();
}
export function ledgeQ(gb, F, u0, u1, yl, yr, o0, o1, T, c) { for (const [u, o, y] of [[u0, o1, yl], [u1, o1, yr], [u1, o0, yr], [u0, o0, yl]]) { const [x, z] = at(F, u, o); gb.v(x, y, z, 0, 1, 0, x / T, -z / T, c); } gb.quad(); }
export function dentils(P, M, F, u0, u1, y, h, o, step = 0.3) { const n = Math.max(1, Math.round((u1 - u0) / step)), st = (u1 - u0) / n, m = wm(F, 0, 0, 0); for (let k = 0; k < n; k++) board(P, vtx(M.trim), m, u0 + (k + 0.22) * st, y, 0, u0 + (k + 0.78) * st, y + h, o, ONE, 'XxyZ'); }

// настенный фонарь на кованом кронштейне
export function lamp3(P, M, F, u, y) {
  const m = wm(F, u, y, 0), k = vtx(M.plain), c = COL.bl; board(P, k, m, -0.05, -0.22, 0, 0.05, 0.1, 0.02, c, 'XxZYy'); board(P, k, m, -0.012, 0.0, 0, 0.012, 0.03, 0.44, c, 'XxZYy');
  bar(P, M, pF(F, u, y - 0.18, 0.01), pF(F, u, y, 0.26), 0.009); bar(P, M, pF(F, u, y, 0.42), pF(F, u, y - 0.07, 0.42), 0.007);
  const [x, z] = at(F, u, 0.42), a = P.gb(k, false), g = P.gb(M.glow, false, false); a.add(new THREE.ConeGeometry(0.16, 0.11, 6, 1), om(x, y - 0.13, z), c); a.add(new THREE.CylinderGeometry(0.075, 0.06, 0.03, 6), om(x, y - 0.46, z), c); g.add(new THREE.CylinderGeometry(0.085, 0.062, 0.24, 6, 1, true), om(x, y - 0.32, z), ONE);
  for (let i = 0; i < 6; i++) { const t = i / 6 * 6.283; bar(P, M, V3(x + Math.sin(t) * 0.1, y - 0.18, z + Math.cos(t) * 0.1), V3(x + Math.sin(t) * 0.068, y - 0.45, z + Math.cos(t) * 0.068), 0.006, c, 4); }
}
// мешки с песком; hid — невидимая коробка для столкновений
const sackG = (() => { const g = new THREE.SphereGeometry(1, 11, 7), p = g.attributes.position, uv = g.attributes.uv, e = (v, k) => Math.sign(v) * Math.abs(v) ** k; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, e(x, 0.55), e(y, 0.8) * (1 - 0.25 * Math.abs(x) ** 3), e(z, 0.62)); uv.setXY(i, uv.getX(i) * 2.2, uv.getY(i) * 0.7); } g.computeVertexNormals(); return g; })();
export function sandbags(P, M, x, y, z, n, ry, R, rows = 3) {
  const c = Math.cos(ry), s = Math.sin(ry), gb = P.gb(vtx(M.sack), false);
  for (let r = 0; r < rows; r++) for (let k = 0; k < n - (r & 1); k++) { const u = (k - (n - 1 - (r & 1)) / 2) * 0.58, v = 0.82 + R() * 0.36, m = om(x + c * u, y + 0.105 + r * 0.19, z - s * u, ry + (R() - 0.5) * 0.16, (R() - 0.5) * 0.08, (R() - 0.5) * 0.1).multiply(new THREE.Matrix4().makeScale(0.325, 0.125, 0.215)); gb.add(sackG, m, [v, v * 0.97, v * 0.92]); }
  P.gb(M.trim, true, false, false).add(new THREE.BoxGeometry(n * 0.6, rows * 0.2 + 0.03, 0.4), om(x, y + rows * 0.1, z, ry), ONE);
}
// полотняный навес над улицей: провис, бахрома, верёвки к стенам
export function sail3(P, M, p, sag, half, tint, R) {
  const fab = P.gb(M.fabric, false), n = 14, m = 9, B = (a, b, i) => (p[0][i] * (1 - a) + p[1][i] * a) * (1 - b) + (p[3][i] * (1 - a) + p[2][i] * a) * b;
  const pt = (a, b) => { const x = B(a, b, 0), y = B(a, b, 1), z = B(a, b, 2); return V3(x, y - sag * 16 * a * (1 - a) * b * (1 - b) - sag * 0.35 * Math.sin(a * Math.PI) + 0.035 * Math.sin(a * 21 + b * 5) * Math.sin(b * Math.PI), z); };
  const nr = (a, b) => { const e = 0.02, v = V3().subVectors(pt(a, Math.min(1, b + e)), pt(a, Math.max(0, b - e))).cross(V3().subVectors(pt(Math.min(1, a + e), b), pt(Math.max(0, a - e), b))).normalize(); return v.y < 0 ? v.negate() : v; };
  const V = (a, b) => { const q = pt(a, b), k = nr(a, b); fab.v(q.x, q.y, q.z, k.x, k.y, k.z, half * 0.5 + a * 0.5, b, tint); };
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { V(i / n, j / m); V((i + 1) / n, j / m); V((i + 1) / n, (j + 1) / m); V(i / n, (j + 1) / m); fab.quad(); }
  for (const b of [0, 1]) for (let i = 0; i < n * 2; i++) { const a0 = i / n / 2, a1 = (i + 0.86) / n / 2, q0 = pt(a0, b), q1 = pt(a1, b), l = 0.13 + R() * 0.05, nn = V3(q1.z - q0.z, 0, q0.x - q1.x).normalize(); for (const [q, d, u] of [[q0, -l, a0], [q1, -l, a1], [q1, 0, a1], [q0, 0, a0]]) fab.v(q.x, q.y + d, q.z, nn.x, nn.y, nn.z, half * 0.5 + u * 0.5, d, tint); fab.quad(); }
}
const SPICE = [[0.55, 0.2, 0.03], [0.6, 0.42, 0.05], [0.35, 0.07, 0.03], [0.3, 0.26, 0.08], [0.5, 0.34, 0.2]];
// прилавок: столбы, настил, полосатый навес, корзины, кувшины, специи
export function stall3(P, M, F, L, R, half, y = 0) {
  const w = M.beam, m = wm(F, 0, y, 0), O = { collide: true }; P.gb(M.trim, true, false, false); lbox(P.gb(M.trim, true, false, false), F, 0, L, y, y + 0.92, 0.62, 1.55, 'fklrt', 2, ONE);
  for (const u of [0.05, L / 2, L - 0.05]) for (const o of [0.68, 1.5]) board(P, w, m, u - 0.045, 0, o - 0.045, u + 0.045, 0.86, o + 0.045, ONE, 'XxZz');
  for (let k = 0; k < 5; k++) board(P, M.crate, m, -0.06, 0.87, 0.6 + k * 0.2, L + 0.06, 0.92, 0.79 + k * 0.2, [0.95, 0.92, 0.88], 'XxYyZz'); for (const h of [0.2, 0.45, 0.7]) board(P, M.crate, m, 0, h, 1.53, L, h + 0.14, 1.555, [0.9, 0.87, 0.82], 'XxYyZz');
  for (const [u, o, h] of [[0.05, 1.5, 2.45], [L - 0.05, 1.5, 2.45], [0.05, 0.06, 2.85], [L - 0.05, 0.06, 2.85]]) board(P, w, m, u - 0.04, o < 1 ? 0 : 0.9, o - 0.04, u + 0.04, h, o + 0.04, [0.9, 0.86, 0.8], 'XxZz', O);
  board(P, w, m, 0, 2.38, 1.47, L, 2.45, 1.54, ONE, 'XxYyZz');
  const fab = P.gb(M.fabric, false), n = 12, g = (t, d) => { const o = 0.03 + d * 2.1, sg = 0.09 * Math.sin(d * Math.PI) * (0.7 + 0.5 * Math.abs(Math.sin(t * Math.PI * 2))), [x, z] = at(F, -0.3 + t * (L + 0.6), o); return V3(x, y + 2.93 - d * 0.5 - sg, z); };
  for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) { const q = [[i, j + 1], [i + 1, j + 1], [i + 1, j], [i, j]].map(([a, b]) => [a / n, b / 6]), nn = V3().subVectors(g(...q[1]), g(...q[0])).cross(V3().subVectors(g(...q[3]), g(...q[0]))).normalize(); for (const [a, b] of q) { const v = g(a, b); fab.v(v.x, v.y, v.z, nn.x, nn.y, nn.z, half * 0.5 + a * 0.5, b, ONE); } fab.quad(); }
  for (let i = 0; i < n * 2; i++) { const a = g(i / n / 2, 1), b = g((i + 1) / n / 2, 1), l0 = 0.2 + 0.06 * Math.sin(i * 1.7), c = [a.x, a.y - l0, a.z, b.x, b.y - (0.2 + 0.06 * Math.sin((i + 1) * 1.7)), b.z], u0 = half * 0.5 + i / n / 4, u1 = half * 0.5 + (i + 1) / n / 4; fab.v(c[0], c[1], c[2], F.nx, 0, F.nz, u0, 0.1, ONE); fab.v(c[3], c[4], c[5], F.nx, 0, F.nz, u1, 0.1, ONE); fab.v(b.x, b.y, b.z, F.nx, 0, F.nz, u1, 0, ONE); fab.v(a.x, a.y, a.z, F.nx, 0, F.nz, u0, 0, ONE); fab.quad(); }
  let u = 0.3; while (u < L - 0.2) { const o = 0.82 + R() * 0.45, k = R(), pm = (s, h = 0.92) => sc(wm(F, u, y + h, o, R() * 6), s);
    if (k < 0.42) { P.model('basket', pm(1.5)); const c = SPICE[R() * 5 | 0], q = wm(F, u, y + 0.92 + 0.24, o); P.gb(M.leafy, false).add(new THREE.SphereGeometry(0.135, 10, 4, 0, 6.29, 0, 1.4), q, c); u += 0.42; }
    else if (k < 0.62) { P.model('vaseB', pm(1.1), [0.75, 0.42, 0.25]); u += 0.32; } else if (k < 0.75) { P.model('vaseA', pm(0.85)); u += 0.32; } else if (k < 0.9) { P.model('cpot', pm(0.75)); u += 0.55; } else { P.model('chest', sc(wm(F, u + 0.2, y + 0.92, 1.05, 0.2), 0.8)); u += 0.8; } }
}
// мелочь на стене: водосток, кабели, кондиционеры, щиток, бельё, цветы
export function frontClutter(P, M, F, L, g, H, holes, R, o = {}) {
  const free = (a, b, y0, y1) => !holes.some((h) => h.u1 + 0.25 > a && h.u0 - 0.25 < b && h.y1 + 0.3 > y0 && h.y0 - 0.2 < y1), up = H - g;
  if (o.busyAt) for (let u = 0.2; u < L; u += 0.4) if (o.busyAt(u)) holes = [...holes, { u0: u - 0.2, u1: u + 0.2, y0: g + 1, y1: H, kind: 'door' }];   // у букв и ковров стена чистая
  if (L > 3.5 && R() < 0.4) { const u = R() < 0.5 ? 0.28 : L - 0.28; if (free(u - 0.1, u + 0.1, g, H)) pipe(P, M, F, u, g, H - 0.4, 0.13, [0.9, 0.86, 0.8].map((k) => k * (0.8 + R() * 0.4))); }
  if (L > 2.5 && R() < 0.55) { const y = g + 2.92 + R() * 0.5, n = 1 + (R() * 3 | 0); if (free(0, L, y - 0.05, y + 0.05) || up > 4) for (let k = 0; k < n; k++) { const q = Math.max(2, Math.round(L / 2.2)); for (let i = 0; i < q; i++) { const a = pF(F, 0.05 + (L - 0.1) * i / q, y + k * 0.05, 0.085), b = pF(F, 0.05 + (L - 0.1) * (i + 1) / q, y + k * 0.05, 0.085); cable(P, M, [a.x, a.y, a.z], [b.x, b.y, b.z], 0.03 + R() * 0.06, 0.009); } } }
  for (const h of holes) if (h.kind !== 'door' && h.y0 > g + 2.2) {
    if (R() < 0.2) { const u = R() < 0.5 ? h.u0 - 0.75 : h.u1 + 0.75; if (u > 0.5 && u < L - 0.5 && free(u - 0.4, u + 0.4, h.y0, h.y0 + 0.9)) { P.model(R() < 0.45 ? 'acA' : 'acB', wm(F, u, h.y0 - 0.1, 0.2)); const q = pF(F, u + 0.3, h.y0 + 0.2, 0.05); cable(P, M, [q.x, q.y, q.z], [q.x, Math.max(g + 0.3, h.y0 - 2.4), q.z], 0, 0.016, [0.4, 0.37, 0.32]); continue; } }
    if (R() < 0.13 && free(h.u0 - 0.6, h.u0 - 0.3, g + 2, h.y0) && free(h.u1 + 0.3, h.u1 + 0.6, g + 2, h.y0)) { clothesline(P, M, F, h.u0 - 0.5, h.u1 + 0.5, h.y0 - 0.22, 0.42, R); continue; }
    if (R() < 0.16) { board(P, M.crate, wm(F, 0, 0, 0), h.u0, h.y0 - 0.02, 0.1, h.u1, h.y0 + 0.17, 0.32, ONE, 'XxZYy'); const c = [[0.55, 0.06, 0.1], [0.6, 0.18, 0.05], [0.5, 0.08, 0.3]][R() * 3 | 0], pts = []; for (let k = 0; k < 7; k++) { const q = pF(F, h.u0 + (h.u1 - h.u0) * k / 6, h.y0 + 0.24 - (k & 1) * 0.12, 0.25 + (k & 1) * 0.1); pts.push([q.x, q.y, q.z]); } foliage(P, M, pts, 210, 0.17, R, { flower: c, fl: 0.35, size: 0.045 }); }
  }
  if (L > 4 && R() < 0.24) { const u = R() < 0.5 ? 0.75 : L - 0.75; if (free(u - 0.3, u + 0.3, g + 1.2, g + 2)) { P.model('pbox', wm(F, u, g + 1.35, 0.12)); const q = pF(F, u, g + 1.85, 0.05); cable(P, M, [q.x, q.y, q.z], [q.x, g + 3, q.z], 0, 0.014, [0.3, 0.28, 0.25]); } }
  if (up > 4.5 && L > 4 && R() < 0.15) {   // бугенвиллия свисает с крыши
    const uc = 0.8 + R() * (L - 1.6), c = [[0.52, 0.05, 0.22], [0.58, 0.14, 0.05]][R() * 2 | 0], pts = []; for (let k = 0; k < 26; k++) { const t = R(), q = pF(F, uc + (R() - 0.5) * (2.2 - 1.4 * t), H + 0.25 - t * t * Math.min(3, up - 2.6), 0.12 + 0.18 * (1 - t)); pts.push([q.x, q.y, q.z]); } foliage(P, M, pts, 1300, 0.34, R, { flower: c, fl: 0.55, size: 0.06, clip: (p) => (p.x - F.ax) * F.nx + (p.z - F.az) * F.nz > 0.02 }); }
}
// Целый фасад: стена с проёмами, цоколь, окна, двери, мелочь.
// q: { gl, gr — земля слева/справа, H — верх, dado — высота цоколя, mat, tint, win, eL, eR — угол дома открыт, busyAt(u) — занято ковром/буквой }
export function front(P, M, F, L, q, R) {
  const { gl, gr, H, dado, tint } = q, g = Math.max(gl, gr), level = Math.abs(gl - gr) < 0.01, D = 0.045, up = H - g, eL = q.eL ? 1 : 0, eR = q.eR ? 1 : 0, ash = P.gb(M.ash), trim = P.gb(M.trim);
  const holes = [], n = Math.max(1, Math.floor(L / 3.2)), doorK = level && L >= 3 && !q.noDoor && R() < 0.6 ? (R() * n | 0) : -1, rows = up >= 7.4 ? [3.65, up - 2.5] : up >= 4.8 ? [Math.min(3.65, up - 2.5)] : [];
  const add = (h) => { if (h.u0 < 0.3 || h.u1 > L - 0.3 || h.y1 > H - 0.55 || holes.some((e) => e.u1 + 0.3 > h.u0 && e.u0 - 0.3 < h.u1 && e.y1 + 0.3 > h.y0 && e.y0 - 0.3 < h.y1)) return null; holes.push(h); return h; };
  if (L >= 2) for (let k = 0; k < n; k++) {
    const uc = (k + 0.5) * L / n; if (q.busyAt?.(uc)) continue;
    if (k === doorK) { const h = add(doorHole(uc, g, L / n > 3.6 && R() < 0.4, R() < 0.35)); if (h && R() < 0.5) { h.awn = R() < 0.5 ? 0 : 1; } }
    else if (level && !q.noDoor && L >= 4 && R() < 0.3) add(winHole(uc, g + Math.max(1.3, dado + 0.2), 'grille'));
    rows.forEach((y) => { if (y < 2.6 || R() > 0.88) return; add(winHole(uc, g + y, R() < 0.75 ? q.win : ['shut', 'glass', 'lattice'][R() * 3 | 0])); });
  }
  const dmg = (u, y) => { const c = Math.min(eL ? u : 9, eR ? L - u : 9); return 0.44 * (1 - sm(0, 1.7, y - g)) + 0.22 * (1 - sm(0, 1.2, c)) + 0.12 * (1 - sm(0, 1, H - y)); };
  facade(P.gb(q.mat), F, 0, L, gl, gr, H, 4, tint, holes, dmg);
  // цоколь по уклону, с просветами у дверей
  const sl = (gr - gl) / L, doors = holes.filter((h) => h.kind === 'door').sort((a, b) => a.u0 - b.u0), gaps = []; let p = -D * eL; for (const h of doors) { gaps.push([p, h.u0]); p = h.u1; } gaps.push([p, L + D * eR]);
  if (dado > 0) for (const [a, b] of gaps) { if (b - a < 0.02) continue; slab(ash, F, a, b, gl + sl * a, gl + sl * b, dado, D); ledgeQ(trim, F, a, b, gl + sl * a + dado, gl + sl * b + dado, 0, D, 2, ONE); }
  if (dado > 0) for (const [e, u, sg, y] of [[eL, 0, -1, gl], [eR, L, 1, gr]]) { if (!e) continue; const f = frameAt(...at(F, u + sg * D * e, sg > 0 ? D : 0), F.dx * sg, F.dz * sg); facade(ash, f, 0, D, y, y, y + dado, 4, ONE); }
  for (const h of holes) {
    if (h.kind !== 'door') { window3(P, M, F, h, R, { wallM: q.mat, tint }); continue; }
    door3(P, M, F, h, R, { wallM: q.mat, tint, front: 0 }); const uc = (h.u0 + h.u1) / 2;
    if (h.awn != null && H - g > 4) awn(P, M, F, uc - (h.u1 - h.u0) / 2 - 0.55, uc + (h.u1 - h.u0) / 2 + 0.55, 1.25, g + 3.02, g + 2.66, h.awn); else if (R() < 0.6) P.model('slight', sc(wm(F, uc, h.y1 + 0.32, 0.2), 0.8));
    if (R() < 0.5) { const s = R() < 0.5 ? h.u0 - 0.5 : h.u1 + 0.5; if (s > 0.3 && s < L - 0.3 && !q.busyAt?.(s)) { const k = 1.9 + R() * 0.5, m = sc(wm(F, s, g, 0.36, R() * 6), k); P.model('planter', m, ONE, { solid: 0.8 }); const c = pF(F, s, g + 0.22 * k + 0.2, 0.36), pts = [[c.x, c.y, c.z], [c.x, c.y + 0.2, c.z], [c.x + 0.08, c.y + 0.35, c.z - 0.06]]; foliage(P, M, pts, 330, 0.27, R, R() < 0.5 ? { flower: [0.6, 0.1, 0.12], fl: 0.2, size: 0.05 } : { size: 0.055 }); } }
  }
  frontClutter(P, M, F, L, g, H, holes, R, { busyAt: q.busyAt });
  return holes;
}
// козырёк из ткани над дверью на железных прутьях
export function awn(P, M, F, u0, u1, d, yb, yf, half) {
  const fab = P.gb(M.fabric, false), n = 8, g = (t, k) => { const [x, z] = at(F, u0 + (u1 - u0) * t, 0.02 + d * k); return V3(x, yb + (yf - yb) * k - 0.05 * Math.sin(k * 3.14) * (0.6 + 0.4 * Math.sin(t * 9)), z); };
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const q = [[i, j + 1], [i + 1, j + 1], [i + 1, j], [i, j]].map(([a, b]) => [a / n, b / 4]), nn = V3().subVectors(g(...q[1]), g(...q[0])).cross(V3().subVectors(g(...q[3]), g(...q[0]))).normalize(); for (const [a, b] of q) { const v = g(a, b); fab.v(v.x, v.y, v.z, nn.x, nn.y, nn.z, half * 0.5 + a * 0.5, b * 0.6, ONE); } fab.quad(); }
  for (let i = 0; i < 12; i++) { const a = g(i / 12, 1), b = g((i + 1) / 12, 1), l = (k) => 0.17 + 0.05 * Math.abs(Math.sin(k * 1.57)); for (const [v, dy, u] of [[a, -l(i), i / 12], [b, -l(i + 1), (i + 1) / 12], [b, 0, (i + 1) / 12], [a, 0, i / 12]]) fab.v(v.x, v.y + dy, v.z, F.nx, 0, F.nz, half * 0.5 + u * 0.5, 0.7 + dy, ONE); fab.quad(); }
  for (const u of [u0 + 0.04, u1 - 0.04]) { bar(P, M, pF(F, u, yf - 0.02, d), pF(F, u, yb - 0.75, 0.01), 0.011); } bar(P, M, pF(F, u0, yf - 0.02, d), pF(F, u1, yf - 0.02, d), 0.012);
}
// крыша: бачки, антенны, кондиционеры
export function roofJunk(P, M, x0, z0, x1, z1, y, R) {
  const n = 1 + (R() * 2 | 0); for (let k = 0; k < n; k++) { const x = x0 + 0.9 + R() * Math.max(0.1, x1 - x0 - 1.8), z = z0 + 0.9 + R() * Math.max(0.1, z1 - z0 - 1.8), t = R();
    if (t < 0.4) { const g = new THREE.CylinderGeometry(0.55, 0.55, 1.25, 18), c = R() < 0.5 ? [0.5, 0.5, 0.48] : [0.12, 0.2, 0.32]; P.gb(M.plain, false).add(g, om(x, y + 1.05, z), c); P.gb(M.plain, false).add(new THREE.ConeGeometry(0.57, 0.18, 18), om(x, y + 1.76, z), c); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) bar(P, M, V3(x + a * 0.36, y, z + b * 0.36), V3(x + a * 0.36, y + 0.45, z + b * 0.36), 0.025, [0.2, 0.17, 0.14]); }
    else if (t < 0.88) { const h = 1.8 + R() * 1.2; bar(P, M, V3(x, y, z), V3(x, y + h, z), 0.018, [0.25, 0.24, 0.23]); for (let i = 0; i < 6; i++) { const w = 0.55 - i * 0.05; bar(P, M, V3(x - w / 2, y + h - 0.1, z + i * 0.16 - 0.4), V3(x + w / 2, y + h - 0.1, z + i * 0.16 - 0.4), 0.007, [0.3, 0.3, 0.3], 4); } bar(P, M, V3(x, y + h - 0.1, z - 0.45), V3(x, y + h - 0.1, z + 0.5), 0.01, [0.3, 0.3, 0.3]); }
    else P.model('acB', om(x, y, z, R() * 6)); }
}
