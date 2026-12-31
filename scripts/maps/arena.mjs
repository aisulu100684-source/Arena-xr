// «Тренировочная арена»: планировка прежняя (arena_src.json — сетка из примера three.js), сверху — бетон, сталь, краска,
// обвязка краёв, рёбра стен, ограждение, ящики и бочки, а вокруг — промзона с контейнерами, цехами и мачтами света.
import fs from 'fs';
import * as THREE from '../../public/vendor/three/build/three.module.min.js';
import { rng, mats, Parts, ONE, mul, abox, frameAt } from './kit.mjs';
import { board, wm, om, vtx as V, bar, crate3, cable } from './detail.mjs';
import { sandbags } from './town.mjs';
const S = JSON.parse(fs.readFileSync(new URL('arena_src.json', import.meta.url))), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const M = mats(['conc', 'concD', 'floor', 'plate', 'sheetG', 'sheet', 'steelB', 'metal', 'crate', 'trim', 'plain', 'beam', 'wood', 'glass', 'dark'], ['leafy', 'sack', 'glow']);
const pt = (k) => V3(S.p[k * 3], S.p[k * 3 + 1], S.p[k * 3 + 2]), T = [];
for (let k = 0; k < S.i.length; k += 3) { const id = [S.i[k], S.i[k + 1], S.i[k + 2]], v = id.map(pt), n = V3().subVectors(v[1], v[0]).cross(V3().subVectors(v[2], v[0])), a = n.length() / 2; if (a < 1e-6) continue; T.push({ id, v, n: n.normalize(), a, c: S.c[k / 3], m: V3().add(v[0]).add(v[1]).add(v[2]).divideScalar(3) }); }
// луч по сетке: расстояние до ближайшей грани
const _r = new THREE.Ray(), _h = V3(); const cast = (o, d, max = 50) => { _r.origin.copy(o); _r.direction.copy(d).normalize(); let b = max, t = null; for (const f of T) { if (_r.intersectTriangle(f.v[0], f.v[1], f.v[2], false, _h)) { const q = _h.distanceTo(o); if (q < b) { b = q; t = f; } } } return { d: b, t }; };
const YEL = [0.72, 0.46, 0.03], OR = [0.62, 0.17, 0.03], DK = [0.09, 0.09, 0.1], ST = [0.3, 0.31, 0.33];

function buildShell(P) {
  const X0 = -15.2, X1 = 19.15, Z0 = -14.13, Z1 = 20.23, planes = new Map();
  for (const f of T) {
    const { v, n, m } = f, up = n.y > 0.95, slope = n.y > 0.3 && !up, vert = Math.abs(n.y) < 0.2; let mat = M.concD, t = 3, tint = ONE;
    const rim = m.x < X0 + 0.7 || m.x > X1 - 0.7 || m.z < Z0 + 0.7 || m.z > Z1 - 0.7 || m.y > 3.6;
    if (f.c === 3) { mat = up ? M.plate : M.conc; t = up ? 1.6 : 2.6; } else if (f.c !== 0) { mat = up || slope ? M.plate : M.steelB; t = 1.4; }
    else if (up) { mat = M.floor; t = 4; } else if (slope) { mat = n.y > 0.6 ? M.floor : M.steelB; t = n.y > 0.6 ? 4 : 2; }
    else if (vert && rim) { mat = M.conc; t = 3; }
    else if (vert) { const L = Math.max(...v.map((p) => p.y)) - Math.min(...v.map((p) => p.y)); const key = `${n.x.toFixed(1)},${n.z.toFixed(1)},${(n.dot(m)).toFixed(0)}`; if (!planes.has(key)) planes.set(key, planes.size); const k = (planes.get(key) * 7) % 5; if (L > 1.2 && k === 1) { mat = M.sheet; t = 2.2; } else if (L > 1.2 && k === 3) { mat = M.sheetG; t = 2.2; tint = [0.42, 0.6, 0.72]; } }
    const gb = P.gb(mat), h = Math.hypot(n.x, n.z) || 1, dx = n.z / h, dz = -n.x / h;
    for (const p of v) { const u = up || (slope && n.y > 0.6) ? [p.x / t, -p.z / t] : [(p.x * dx + p.z * dz) / t, p.y / t]; gb.v(p.x, p.y, p.z, n.x, n.y, n.z, u[0], u[1], tint); } gb.tri();
  }
  // рёбра: верхний край стены или площадки
  const E = new Map(); for (const f of T) for (let k = 0; k < 3; k++) { const a = f.id[k], b = f.id[(k + 1) % 3], q = a < b ? a + '_' + b : b + '_' + a; (E.get(q) || E.set(q, []).get(q)).push([f, k]); }
  for (const L of E.values()) {
    if (L.length !== 2) continue; let [[f, i], [g, j]] = L; if (f.n.y < g.n.y) [f, i, g, j] = [g, j, f, i]; if (f.n.y < 0.75 || Math.abs(g.n.y) > 0.3 || f.c !== 0 && f.c !== 3) continue;
    const a = f.v[i], b = f.v[(i + 1) % 3], e = V3().subVectors(b, a), l = e.length(); if (l < 0.25) continue; const o = V3().addVectors(g.n, V3()); if (V3().subVectors(g.m, a).dot(f.n) > -0.001) continue;   // только выпуклые
    const inn = V3().crossVectors(f.n, e).normalize(); const y = Math.max(a.y, b.y), rim = y > 3, low = y < 1.2 && f.c === 0, c = low ? YEL : ST, w = low ? 0.09 : 0.07, z = 0.006, gb = P.gb(M.plain, false, false);
    const q = (pts, n) => { for (const p of pts) gb.v(p.x, p.y, p.z, n.x, n.y, n.z, 0, 0, c); gb.quad(); }, s = (p, d, k) => p.clone().addScaledVector(d, k), dn = V3().crossVectors(e, g.n).normalize(); if (dn.y > 0) dn.negate(); if (V3().crossVectors(f.n, e).dot(V3().subVectors(f.m, a)) < 0) inn.negate();
    const fa = s(a, f.n, z).addScaledVector(g.n, z), fb = s(b, f.n, z).addScaledVector(g.n, z); q([fa, fb, s(fb, inn, w), s(fa, inn, w)], f.n); q([s(fa, dn, w), s(fb, dn, w), fb, fa], g.n); rim; o;
    // заклёпки уголка
    if (!low) for (let u = 0.3; u < l - 0.1; u += 0.6) { const p = V3().lerpVectors(a, b, u / l).addScaledVector(g.n, 0.01).addScaledVector(dn, 0.035); P.gb(V(M.plain), false).add(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 6).rotateX(Math.PI / 2), new THREE.Matrix4().lookAt(V3(), g.n.clone().negate(), V3(0, 1, 0)).setPosition(p), mul(c, 0.8)); }
  }
}
// трафаретные цифры и буквы из сегментов — как краска по бетону
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd', A: 'abcefg', B: 'fgcde', C: 'afed', D: 'bcdeg' };
function digits(P, m, str, u, y, o, h, c = [0.62, 0.62, 0.58]) {
  const w = h * 0.55, t = h * 0.14, g = h * 0.025, H = h / 2; [...str].forEach((ch, k) => { const x = u + k * (w + h * 0.2), R = { a: [t * 0.6, h - t, w - t * 0.6, h], d: [t * 0.6, 0, w - t * 0.6, t], g: [t * 0.6, H - t / 2, w - t * 0.6, H + t / 2], b: [w - t, H + g, w, h - t * 0.6], c: [w - t, t * 0.6, w, H - g], f: [0, H + g, t, h - t * 0.6], e: [0, t * 0.6, t, H - g] };
    for (const q of SEG[ch] || '') { const r = R[q]; board(P, M.plain, m, x + r[0], y + r[1], o - 0.004, x + r[2], y + r[3], o, c, 'Z', { flat: true, cast: false }); } });
}
// светильники под мостами и навесами
const LAMPS = [];
function buildLamps(P) {
  for (let x = -14; x < 18; x += 0.7) for (let z = -13; z < 20; z += 0.7) {
    const o = V3(x, -1.2, z), up = cast(o, V3(0, 1, 0), 5); if (!up.t || up.t.n.y > -0.7 || up.d < 1.5 || up.t.c !== 0) continue; const dn = cast(o, V3(0, -1, 0), 2); if (!dn.t) continue; const y = -1.2 + up.d;
    if (LAMPS.some((l) => Math.hypot(l.p[0] - x, l.p[2] - z) < 3.7)) continue; if ([[0.55, 0], [-0.55, 0], [0, 0.55], [0, -0.55]].some(([a, b]) => { const q = cast(V3(x + a, -1.2, z + b), V3(0, 1, 0), 5); return !q.t || Math.abs(q.d - up.d) > 0.4; })) continue;
    P.gb(V(M.plain), false).add(new THREE.BoxGeometry(0.9, 0.07, 0.2), om(x, y - 0.035, z), ST); P.gb(V(M.glow), false, false).add(new THREE.BoxGeometry(0.82, 0.05, 0.12), om(x, y - 0.09, z), ONE); for (const e of [-0.42, 0, 0.42]) P.gb(V(M.plain), false).add(new THREE.BoxGeometry(0.02, 0.08, 0.17), om(x + e, y - 0.09, z), DK);
    LAMPS.push({ p: [x, y - 0.22, z], c: [1, 0.82, 0.6], i: 4.2 });
  }
}
function buildWalls(P) {
  // внешние стены: рёбра-пилястры, труба, полоса краски, сетка и колючая проволока поверху
  const W = [frameAt(-15.2, -14.13, 0, 1), frameAt(19.15, 20.23, 0, -1), frameAt(19.15, -14.13, -1, 0), frameAt(-15.2, 20.23, 1, 0)], Ls = [34.36, 34.36, 34.35, 34.35];
  W.forEach((F, w) => {
    const L = Ls[w], m = wm(F, 0, 0, 0), off = (u) => u;
    for (let u = 2.1; u < L - 1; u += 4.3) { const q = cast(V3(F.ax + F.dx * off(u) + F.nx * 2.5, 4, F.az + F.dz * off(u) + F.nz * 2.5), V3(-F.nx, 0, -F.nz), 4); if (q.d > 3.5) continue; const o = 2.5 - q.d; board(P, M.concD, m, u - 0.22, 2.0, o, u + 0.22, 5.62, o + 0.16, [1.1, 1.1, 1.1], 'XxZY', { flat: true, T: 3 }); board(P, V(M.metal), m, u - 0.26, 5.5, o, u + 0.26, 5.6, o + 0.19, [0.7, 0.7, 0.7], 'XxZYy'); }
    const o0 = 2.5 - cast(V3(F.ax + F.dx * L / 2 + F.nx * 2.5, 4.4, F.az + F.dz * L / 2 + F.nz * 2.5), V3(-F.nx, 0, -F.nz), 4).d;
    for (let u = 0; u < L - 0.1; u += 4.3) board(P, M.plain, m, u, 4.72, o0 + 0.001, Math.min(L, u + 4.3), 4.98, o0 + 0.006, w % 2 ? OR : [0.05, 0.2, 0.32], 'Z', { flat: true });
    for (const [y, r, c] of [[3.0, 0.06, [0.4, 0.42, 0.42]], [2.82, 0.035, OR]]) { const a = V3(F.ax + F.dx * 0.4 + F.nx * (o0 + 0.13), y, F.az + F.dz * 0.4 + F.nz * (o0 + 0.13)), b = a.clone().addScaledVector(V3(F.dx, 0, F.dz), L - 0.8); for (let k = 0; k < 8; k++) bar(P, M, V3().lerpVectors(a, b, k / 8), V3().lerpVectors(a, b, (k + 1) / 8), r, c, 8); for (let u = 1; u < L - 1; u += 2.15) board(P, V(M.plain), m, u - 0.03, y - r - 0.03, o0, u + 0.03, y + r + 0.03, o0 + 0.13, DK, 'XxYy'); }
    // забор поверху
    const pp = (u, y, o = -0.1) => V3(F.ax + F.dx * u + F.nx * o, y, F.az + F.dz * u + F.nz * o);
    for (let u = 0; u <= L; u += L / 14) { bar(P, M, pp(u, 5.65), pp(u, 7.4), 0.032, ST, 6); bar(P, M, pp(u, 7.4), pp(u, 7.75, 0.28), 0.02, ST, 4); }
    for (const y of [5.85, 7.35]) bar(P, M, pp(0, y), pp(L, y), 0.02, ST, 5);
    for (let k = 0; k < 3; k++) { const y = 7.48 + k * 0.12, o = 0 + k * 0.1; bar(P, M, pp(0, y, o), pp(L, y, o), 0.011, [0.4, 0.4, 0.4], 3); }
    for (let u = 0.1; u < L; u += 0.17) { const h = 7.2 + ((u * 100 | 0) % 2) * 0.02; board(P, V(M.plain), m, u, 5.68, -0.11, u + 0.075, h, -0.095, [0.27, 0.29, 0.3], 'XxZzY', { flat: true }); }
    digits(P, m, 'ABCD'[w] + '1', L / 2 - 1.1, 3.35, o0 + 0.012, 1.15); for (const u of [L * 0.22, L * 0.78]) digits(P, m, '0' + (w * 2 + (u > L / 2 ? 2 : 1)), u - 0.75, 3.4, o0 + 0.012, 1.0);
    for (const u of [L * 0.34, L * 0.66]) { board(P, V(M.plain), m, u - 0.45, 3.35, o0, u + 0.45, 4.35, o0 + 0.24, [0.36, 0.38, 0.38], 'XxZYy'); board(P, V(M.plain), m, u - 0.38, 3.42, o0 + 0.24, u + 0.38, 4.28, o0 + 0.255, [0.42, 0.44, 0.44], 'XxZYy'); board(P, V(M.plain), m, u + 0.26, 3.78, o0 + 0.255, u + 0.3, 3.95, o0 + 0.28, DK, 'XxZYy'); board(P, V(M.plain), m, u - 0.12, 3.85, o0 + 0.256, u + 0.1, 4.07, o0 + 0.262, YEL, 'XxZYy'); for (const e of [-0.2, 0, 0.2]) bar(P, M, V3(F.ax + F.dx * (u + e) + F.nx * (o0 + 0.1), 3.0, F.az + F.dz * (u + e) + F.nz * (o0 + 0.1)), V3(F.ax + F.dx * (u + e) + F.nx * (o0 + 0.1), 3.36, F.az + F.dz * (u + e) + F.nz * (o0 + 0.1)), 0.02, DK, 6); }
    for (let u = 4.25; u < L - 2; u += 8.6) P.model('slight', wm(F, u, 5.1, o0 + 0.2).multiply(new THREE.Matrix4().makeScale(1.3, 1.3, 1.3)));
  });
}
function buildProps(P, R) {
  // расставить у стен там, где есть ровный пол и место, чтобы пройти рядом
  const D8 = Array.from({ length: 12 }, (_, k) => V3(Math.cos(k / 12 * 6.283), 0, Math.sin(k / 12 * 6.283))), used = []; let n = 0;
  const kinds = [
    ['barrels', 0.45], ['crate', 0.8], ['tyres', 0.45], ['barrier', 0.9], ['ammo', 0.7], ['mil', 0.55], ['crates2', 0.95], ['bags', 1.0], ['can', 0.4], ['cement', 0.45], ['ubox', 0.55], ['jerry', 0.35], ['tools', 0.45], ['ladder', 0.6]];
  for (let tr = 0; tr < 9000 && n < 56; tr++) {
    const x = -14 + R() * 32, z = -13 + R() * 32, dn = cast(V3(x, 5, z), V3(0, -1, 0), 12); if (!dn.t || dn.t.n.y < 0.99 || dn.t.c !== 0) continue; const y = 5 - dn.d; if (y > 1) continue;
    const [kind, r] = kinds[n % kinds.length], o = V3(x, y + 0.35, z); let near = 99, dir = null, open = 0, flat = true;
    for (const d of D8) { const q = cast(o, d, 6), q2 = cast(V3(x, y + 0.9, z), d, 6).d, m = Math.min(q.d, q2); if (m < near) { near = m; dir = d; } if (m > 2.4) open++; const f = cast(V3(x + d.x * r, y + 1, z + d.z * r), V3(0, -1, 0), 4); if (Math.abs(f.d - 1) > 0.03) flat = false; }
    if (!flat || near < r * 0.98 || near > r + 0.25 || open < 5 || used.some((u) => Math.hypot(u[0] - x, u[1] - z) < 2.6)) continue;
    used.push([x, z]); n++; const ry = Math.atan2(-dir.x, -dir.z), px = -dir.z, pz = dir.x, t = [0.85 + R() * 0.25, 0.85 + R() * 0.25, 0.85 + R() * 0.25], mod = (name, dx = 0, dz = 0, a = 0, s = 1, o2 = {}) => P.model(name, om(x + px * dx - dir.x * dz, y, z + pz * dx - dir.z * dz, ry + a).multiply(new THREE.Matrix4().makeScale(s, s, s)), t, { solid: 0.85, ...o2 });
    if (kind === 'barrels') { mod(R() < 0.7 ? 'barrelR' : 'barrelB', -0.3, 0, R() * 6); mod(R() < 0.5 ? 'barrelR' : 'barrelB', 0.32, 0.05, R() * 6); } else if (kind === 'crate') crate3(P, M, x, y, z, 1.15, ry + (R() - 0.5) * 0.2, R);
    else if (kind === 'tyres') for (let k = 0; k < 4; k++) P.model('tyre', om(x + (R() - 0.5) * 0.06, y + 0.17 * (k + 1), z + (R() - 0.5) * 0.06, R() * 6, Math.PI / 2), t, k ? {} : { solid: 0 }); else if (kind === 'crates2') { crate3(P, M, x, y, z, 1.25, ry, R); crate3(P, M, x + px * 0.1, y + 1.25, z + pz * 0.1, 0.8, ry + 0.3, R); }
    else if (kind === 'bags') sandbags(P, M, x, y, z, 3, ry, R, 4); else if (kind === 'can') mod(R() < 0.5 ? 'canA' : 'canB'); else if (kind === 'cement') { mod('cement', 0, 0, Math.PI / 2); P.model('cement', om(x, y + 0.17, z, ry + 1.4), t); P.model('cement', om(x, y + 0.34, z, ry + 1.75), t); } else mod(kind, 0, 0, kind === 'ladder' ? 0.5 : 0);
    if (kind === 'tyres') P.gb(M.trim, true, false, false).add(new THREE.BoxGeometry(0.55, 0.68, 0.55), om(x, y + 0.34, z), ONE);
  }
  return n;
}
// промзона вокруг
function buildOutside(P, R) {
  const box = (mat, x0, y0, z0, x1, y1, z1, c = ONE, t = 3) => abox(P.gb(mat), x0, y0, z0, x1, y1, z1, 'XxZzY', t, c), cx = 2, cz = 3, C = [[0.75, 0.2, 0.1], [0.12, 0.3, 0.5], [0.14, 0.36, 0.26], [0.7, 0.62, 0.5], [0.75, 0.42, 0.08], [0.5, 0.52, 0.54]];
  abox(P.gb(M.floor), -140, -3.2, -140, 140, -3.1, 140, 'Y', 4, [0.9, 0.88, 0.84]);
  const cont = (x, y, z, ry90, c) => { const [w, d] = ry90 ? [1.22, 3.03] : [3.03, 1.22]; box(M.sheetG, x - w, y, z - d, x + w, y + 2.59, z + d, c, 2.2); for (const a of [-1, 1]) for (const b of [-1, 1]) box(M.plain, x + a * w - 0.09, y, z + b * d - 0.09, x + a * w + 0.09, y + 2.6, z + b * d + 0.09, mul(c, 0.7)); for (const yy of [y, y + 2.45]) abox(P.gb(M.plain), x - w - 0.02, yy, z - d - 0.02, x + w + 0.02, yy + 0.14, z + d + 0.02, 'XxZzYy', 3, mul(c, 0.75)); };
  for (let k = 0; k < 26; k++) { const a = k / 26 * 6.283, r = 27 + R() * 7, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, h = 3 + (R() * 3 | 0), t = R() < 0.5; if (x > -19 && x < 23 && z > -18 && z < 24) continue; for (let i = 0; i < h; i++) cont(x + (R() - 0.5) * 0.3, -3.1 + i * 2.6, z + (R() - 0.5) * 0.3, t, C[R() * 6 | 0]); }
  for (let k = 0; k < 12; k++) {   // цеха с окнами и трубами
    const a = (k + 0.4) / 12 * 6.283, r = 58 + R() * 16, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, w = 8 + R() * 7, d = 8 + R() * 7, h = 9 + R() * 8, sh = R() < 0.5; box(sh ? M.sheetG : M.conc, x - w, -3, z - d, x + w, h, z + d, sh ? [0.7, 0.72, 0.72] : ONE, sh ? 4 : 5); box(M.plain, x - w - 0.2, h, z - d - 0.2, x + w + 0.2, h + 0.4, z + d + 0.2, ST);
    for (let u = -w + 1.4; u < w - 1; u += 2.6) for (const y of [h - 3.4, h - 6.6]) if (y > 2) { abox(P.gb(M.glass), x + u, y, z - d - 0.05, x + u + 1.7, y + 1.7, z + d + 0.05, 'Zz', 2, [0.12, 0.16, 0.2]); } for (let u = -d + 1.4; u < d - 1; u += 2.6) for (const y of [h - 3.4]) abox(P.gb(M.glass), x - w - 0.05, y, z + u, x + w + 0.05, y + 1.7, z + u + 1.7, 'Xx', 2, [0.12, 0.16, 0.2]);
    if (R() < 0.45) { const g = new THREE.CylinderGeometry(0.9, 1.3, 16, 18); P.gb(M.conc).add(g, om(x + w * 0.5, h + 7, z), ONE); for (const y of [12, 14.4]) P.gb(M.plain).add(new THREE.CylinderGeometry(0.97 + (14.4 - y) * 0.02, 1.0 + (14.4 - y) * 0.02, 1.1, 18), om(x + w * 0.5, h + y - 0.8, z), [0.6, 0.08, 0.05]); }
  }
  for (const [x, z] of [[-19.5, -18.5], [23.5, -18.5], [23.5, 24.5], [-19.5, 24.5]]) {   // мачты света
    const g = P.gb(M.plain); for (const [a, b] of [[-0.35, -0.35], [0.35, -0.35], [0.35, 0.35], [-0.35, 0.35]]) g.add(new THREE.CylinderGeometry(0.05, 0.05, 17, 6), om(x + a, 5.4, z + b), ST);
    for (let y = -2; y < 13.5; y += 1.4) for (const [a, b, c, d] of [[-0.35, -0.35, 0.35, -0.35], [0.35, -0.35, 0.35, 0.35], [0.35, 0.35, -0.35, 0.35], [-0.35, 0.35, -0.35, -0.35]]) { const p = V3(x + a, y, z + b), q = V3(x + c, y + 1.4, z + d), mm = new THREE.Matrix4().compose(V3().addVectors(p, q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), V3().subVectors(q, p).normalize()), V3(1, 1, 1)); g.add(new THREE.CylinderGeometry(0.022, 0.022, p.distanceTo(q), 4, 1, true), mm, ST); }
    const ry = Math.atan2(cx - x, cz - z); for (let i = -1; i <= 1; i++) for (let j = 0; j < 2; j++) { const m = om(x, 14.2 + j * 0.8, z, ry).multiply(new THREE.Matrix4().makeTranslation(i * 0.75, 0, 0.3)).multiply(new THREE.Matrix4().makeRotationX(0.45)); g.add(new THREE.BoxGeometry(0.62, 0.62, 0.25), m, DK); g.add(new THREE.BoxGeometry(0.52, 0.52, 0.02), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.13)), [1.2, 1.2, 1.15]); }
  }
  // козловой кран над площадкой контейнеров
  { const g = P.gb(M.plain), x = -36, y0 = -3.1, H = 17, c = YEL; for (const s of [-1, 1]) for (const e of [-1, 1]) g.add(new THREE.BoxGeometry(0.7, H, 0.7), om(x + e * 3, y0 + H / 2, 4 + s * 15), c); for (const e of [-1, 1]) g.add(new THREE.BoxGeometry(0.8, 1.6, 40), om(x + e * 1.2, y0 + H + 0.6, 4), c); for (const s of [-1, 1]) g.add(new THREE.BoxGeometry(6.6, 0.8, 0.8), om(x, y0 + H - 0.4, 4 + s * 15), c); g.add(new THREE.BoxGeometry(2.4, 2, 2.6), om(x, y0 + H - 1, 9), DK); for (const e of [-0.6, 0.6]) g.add(new THREE.CylinderGeometry(0.03, 0.03, 6, 5), om(x + e, y0 + H - 5, 9), DK); cont(x, y0 + H - 10.6, 9, false, C[4]); }
}
export function build() {
  const R = rng(411), P = new Parts(), B = new Parts(); buildShell(P); buildWalls(P); buildLamps(P); const n = buildProps(P, R); buildOutside(B, R);
  const eyes = []; for (let x = -14; x < 19; x += 1.3) for (let z = -13; z < 20; z += 1.3) for (let top = 5.2, g = 0; g < 3; g++) { const q = cast(V3(x, top, z), V3(0, -1, 0), 12); if (!q.t) break; const y = top - q.d; if (q.t.n.y > 0.6) eyes.push([x, y + 1.6, z]); top = y - 0.3; if (top < -2) break; }
  console.log('предметов', n, 'точек обзора', eyes.length, 'ламп', LAMPS.length);
  return { parts: [...P.m.values(), ...[...B.m.values()].map((e) => ({ ...e, far: true, collide: false }))], models: P.inst, eyes, lamps: LAMPS, cfg: { lift: 0.74, sun: [0.5, 0.75, 0.3], esun: [3.6, 3.35, 2.95], ground: [0.32, 0.31, 0.29] } };
}
