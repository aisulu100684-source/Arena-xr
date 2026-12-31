// Общие инструменты для карт, которые строятся кодом: текстуры на canvas, накопитель геометрии, стены, навесы, пальмы.
import * as THREE from '../../public/vendor/three/build/three.module.min.js';

// ---------- служебное ----------
export function rng(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// ---------- геометрия ----------
export const ONE = [1, 1, 1];
export const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
// накопитель треугольников одного материала (позиции, нормали, uv, цвет вершин = оттенок × затенение)
export class GB {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
  v(x, y, z, nx, ny, nz, u, w, c) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, w); this.c.push(c[0], c[1], c[2], c[3] || 0); }
  quad() { const k = this.count - 4; this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  tri() { const k = this.count - 3; this.i.push(k, k + 1, k + 2); }
  // готовая геометрия three.js с матрицей; aoY — вершины ниже этой высоты (в своей системе) темнее (у земли)
  add(geo, m, col = ONE, aoY = null, flip = false) {
    const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv, base = this.count;
    _nm.getNormalMatrix(m);
    for (let k = 0; k < p.count; k++) {
      _v.fromBufferAttribute(p, k); const ly = _v.y; _v.applyMatrix4(m); this.p.push(_v.x, _v.y, _v.z);
      _n.fromBufferAttribute(n, k).applyMatrix3(_nm).normalize(); if (flip) _n.negate(); this.n.push(_n.x, _n.y, _n.z);
      this.u.push(uv ? uv.getX(k) : 0, uv ? uv.getY(k) : 0);
      this.c.push(col[0], col[1], col[2], col[3] || 0);
    }
    const idx = geo.index ? (k) => geo.index.getX(k) : (k) => k, cnt = geo.index ? geo.index.count : p.count;
    for (let k = 0; k < cnt; k += 3) { const a = base + idx(k), b = base + idx(k + 1), c = base + idx(k + 2); flip ? this.i.push(a, c, b) : this.i.push(a, b, c); }
  }
}
// все меши карты: по одному на материал (и отдельно — то, что не участвует в столкновениях / не отбрасывает тень)
// материал здесь — только имя: { name, vtx } (vtx — мелкая или кривая деталь, свет хранится в вершинах, а не в карте света)
export const mats = (list, vtx = []) => Object.fromEntries([...list, ...vtx].map((n) => [n, { name: n, vtx: vtx.includes(n) }]));
export class Parts {
  constructor() { this.m = new Map(); this.inst = []; }
  gb(mat, collide = true, cast = true, vis = true) {
    const k = mat.name + (mat.vtx ? 'v' : '') + (collide ? 'c' : 'n') + (cast ? 's' : '') + (vis ? '' : 'h');
    let e = this.m.get(k); if (!e) { e = { gb: new GB(), mat, collide, cast, vis }; this.m.set(k, e); }
    return e.gb;
  }
  // готовая модель (из scripts/maps/models): имя, матрица, оттенок
  model(name, m, tint = ONE, o = {}) { this.inst.push({ name, m: [...m.elements], tint, ...o }); }
}

// вертикальная стена от точки a до b (слева направо, если смотреть снаружи), нормаль (nx, nz); uv — по миру (тайл T м);
// низ стены у земли темнее (ao0) до высоты aoH — мягкая тень
export function wall(gb, ax, az, bx, bz, y0, y1, nx, nz, T, tint, aoH = 0, ao0 = 1) {
  const L = Math.hypot(bx - ax, bz - az); if (L < 1e-4 || y1 - y0 < 1e-4) return;
  const dx = (bx - ax) / L, dz = (bz - az) / L, ua = (ax * dx + az * dz) / T, ub = ua + L / T;
  const seg = (ya, yb, ka, kb) => {
    const ca = mul(tint, ka), cb = mul(tint, kb);
    gb.v(ax, ya, az, nx, 0, nz, ua, ya / T, ca); gb.v(bx, ya, bz, nx, 0, nz, ub, ya / T, ca);
    gb.v(bx, yb, bz, nx, 0, nz, ub, yb / T, cb); gb.v(ax, yb, az, nx, 0, nz, ua, yb / T, cb); gb.quad();
  };
  seg(y0, y1, 1, 1);
}
// горизонтальный четырёхугольник: точки по кругу против часовой (если смотреть сверху на +y)
export function hquad(gb, pts, y, up, T, c) {
  const ny = up ? 1 : -1, o = up ? [0, 1, 2, 3] : [3, 2, 1, 0];
  for (const k of o) { const [x, z] = pts[k]; gb.v(x, y, z, 0, ny, 0, x / T, -z / T, c); }
  gb.quad();
}
// коробка по осям: грани X/x (+x/−x), Z/z, Y — верх, y — низ
export function abox(gb, x0, y0, z0, x1, y1, z1, f, T, c, aoH = 0, ao0 = 1) {
  if (f.includes('X')) wall(gb, x1, z1, x1, z0, y0, y1, 1, 0, T, c, aoH, ao0);
  if (f.includes('x')) wall(gb, x0, z0, x0, z1, y0, y1, -1, 0, T, c, aoH, ao0);
  if (f.includes('Z')) wall(gb, x0, z1, x1, z1, y0, y1, 0, 1, T, c, aoH, ao0);
  if (f.includes('z')) wall(gb, x1, z0, x0, z0, y0, y1, 0, -1, T, c, aoH, ao0);
  const pts = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
  if (f.includes('Y')) hquad(gb, pts, y1, true, T, c);
  if (f.includes('y')) hquad(gb, pts, y0, false, T, c);
}
// коробка в системе фасада F (u — вдоль стены вправо, o — наружу): f — грани: f перед, k зад, l/r торцы, t верх, b низ
export function lbox(gb, F, u0, u1, y0, y1, o0, o1, f, T, c, aoH = 0, ao0 = 1) {
  const P = (u, o) => [F.ax + F.dx * u + F.nx * o, F.az + F.dz * u + F.nz * o];
  const [a, b, cc, d] = [P(u0, o1), P(u1, o1), P(u1, o0), P(u0, o0)];
  if (f.includes('f')) wall(gb, a[0], a[1], b[0], b[1], y0, y1, F.nx, F.nz, T, c, aoH, ao0);
  if (f.includes('k')) wall(gb, cc[0], cc[1], d[0], d[1], y0, y1, -F.nx, -F.nz, T, c, aoH, ao0);
  if (f.includes('l')) wall(gb, d[0], d[1], a[0], a[1], y0, y1, -F.dx, -F.dz, T, c, aoH, ao0);
  if (f.includes('r')) wall(gb, b[0], b[1], cc[0], cc[1], y0, y1, F.dx, F.dz, T, c, aoH, ao0);
  if (f.includes('t')) hquad(gb, [a, b, cc, d], y1, true, T, c);
  if (f.includes('b')) hquad(gb, [a, b, cc, d], y0, false, T, c);
}
// плоская наклейка на фасаде (окно, дверь, буква) с uv из атласа [u0, v0, u1, v1]
export function decalQ(gb, F, u0, u1, y0, y1, o, uv, c = ONE) {
  const P = (u) => [F.ax + F.dx * u + F.nx * o, F.az + F.dz * u + F.nz * o], a = P(u0), b = P(u1);
  gb.v(a[0], y0, a[1], F.nx, 0, F.nz, uv[0], uv[1], c); gb.v(b[0], y0, b[1], F.nx, 0, F.nz, uv[2], uv[1], c);
  gb.v(b[0], y1, b[1], F.nx, 0, F.nz, uv[2], uv[3], c); gb.v(a[0], y1, a[1], F.nx, 0, F.nz, uv[0], uv[3], c); gb.quad();
}
// наклонный навес у стены: от стены (o = 0, высота yb) наружу до o = depth (высота yf), шириной u0..u1, с подзором
export function awningQ(gb, F, u0, u1, depth, yb, yf, half, c = ONE) {
  const P = (u, o) => [F.ax + F.dx * u + F.nx * o, F.az + F.dz * u + F.nz * o];
  const [a, b, cc, d] = [P(u0, depth), P(u1, depth), P(u1, 0), P(u0, 0)];
  const L = Math.hypot(depth, yb - yf), ny = depth / L, no = (yb - yf) / L;
  const ua = half * 0.5, ub = ua + 0.5;
  for (const [p, y, u, w] of [[a, yf, ua, 0], [b, yf, ub, 0], [cc, yb, ub, 1], [d, yb, ua, 1]]) gb.v(p[0], y, p[1], F.nx * no, ny, F.nz * no, u, w, c);
  gb.quad();
  for (const [p, y, u, w] of [[a, yf - 0.28, ua, 0], [b, yf - 0.28, ub, 0], [b, yf, ub, 0.15], [a, yf, ua, 0.15]]) gb.v(p[0], y, p[1], F.nx, 0, F.nz, u, w, c);
  gb.quad();
}
export const _m4 = new THREE.Matrix4(), _q4 = new THREE.Quaternion(), _e4 = new THREE.Euler(), _s4 = new THREE.Vector3(), _p4 = new THREE.Vector3();
export const TRS = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => _m4.compose(_p4.set(x, y, z), _q4.setFromEuler(_e4.set(rx, ry, rz, 'YXZ')), _s4.set(s, s, s));
// цилиндр между двумя точками
export const _up = new THREE.Vector3(0, 1, 0), _ab = new THREE.Vector3();
export function cylAB(gb, geo, a, b, col) {
  _ab.subVectors(b, a); const L = _ab.length(); _ab.divideScalar(L);
  _q4.setFromUnitVectors(_up, _ab); _p4.addVectors(a, b).multiplyScalar(0.5);
  _m4.compose(_p4, _q4, _s4.set(1, L, 1)); gb.add(geo, _m4, col);
}

// произвольная система «у стены» для пристроек (прилавки, вывески): точка A, нормаль наружу
export const frameAt = (ax, az, nx, nz) => ({ ax, az, nx, nz, dx: nz, dz: -nx });

export function ramp(gb, x0, x1, z0, z1, H, T, c) {
  const L = Math.hypot(x1 - x0, H), nx = -H / L, ny = (x1 - x0) / L;
  gb.v(x0, 0, z1, nx, ny, 0, x0 / T, -z1 / T, c); gb.v(x1, H, z1, nx, ny, 0, (x0 + L) / T, -z1 / T, c);
  gb.v(x1, H, z0, nx, ny, 0, (x0 + L) / T, -z0 / T, c); gb.v(x0, 0, z0, nx, ny, 0, x0 / T, -z0 / T, c); gb.quad();
  gb.v(x0, 0, z1, 0, 0, 1, x0 / T, 0, c); gb.v(x1, 0, z1, 0, 0, 1, x1 / T, 0, c); gb.v(x1, H, z1, 0, 0, 1, x1 / T, H / T, c); gb.tri();
  gb.v(x1, 0, z0, 0, 0, -1, -x1 / T, 0, c); gb.v(x0, 0, z0, 0, 0, -1, -x0 / T, 0, c); gb.v(x1, H, z0, 0, 0, -1, -x1 / T, H / T, c); gb.tri();
}


// тележка: кузов на двух колёсах и оглобли
export function cart(gb, boxG, x, z, ry, y = 0) {
  const wheel = new THREE.CylinderGeometry(0.46, 0.46, 0.1, 14, 1).rotateX(Math.PI / 2);
  const base = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z), m = new THREE.Matrix4();
  const put = (g, lx, ly, lz, sx, sy, sz, rz = 0) => { m.compose(_p4.set(lx, ly, lz), _q4.setFromEuler(_e4.set(0, 0, rz)), _s4.set(sx, sy, sz)); gb.add(g, m.premultiply(base), [0.9, 0.86, 0.8]); };
  put(boxG, 0, 0.82, 0, 2.0, 0.12, 1.2);
  for (const s of [-1, 1]) { put(boxG, 0, 1.05, s * 0.57, 2.0, 0.36, 0.06); put(wheel, 0, 0.46, s * 0.7, 1, 1, 1); put(boxG, 1.55, 0.62, s * 0.42, 1.3, 0.07, 0.07, -0.32); }
  put(boxG, -0.97, 1.05, 0, 0.06, 0.36, 1.2); put(boxG, 0.97, 1.05, 0, 0.06, 0.36, 1.2);
}

