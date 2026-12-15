// Руки от первого лица и анимации оружия: доставание, перезарядка, осмотр.
// Руки — CC0-модель (перчатки, рукава, часы) на том же скелете, что и солдаты.
// Готовых свободных анимаций от первого лица для этих стволов нет, поэтому все клипы
// написаны здесь ключевыми кадрами, а руки ставятся на оружие через IK: кисть берёт
// настоящий магазин, рукоятку затвора, цевьё, затвор пистолета или болт винтовки.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { assets, loadGLTF } from './assets.js?v=202612151553';
import { makeSoldierMaterial, setGloveUniforms, GLOVES, GLOVE_CUT } from './charmat.js?v=202612151553';
import { solveArm } from './avatar.js?v=202612151553';
import { uspsMech } from './weapons.js?v=202612151553';

const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _v = V(), _v2 = V(), _v3 = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const _x = V(1, 0, 0);
// худее рукава и предплечья, чем у модели солдата (у камеры они казались «накачанными»): [плечо, предплечье]
const ARM_SLIM = [0.8, [0.78, 1.2]], ARM_FADE = [0.98, 1.12];   // толщина: плечо; предплечье [у локтя, у запястья] (>1 — толще); за запястьем — к исходной, ладонь не трогаем
function gloveCoords(mesh, sides) {
  const sk = mesh.skeleton, geo = mesh.geometry, pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const n = pos.count, out = new Float32Array(n * 4), out2 = new Float32Array(n * 3), bind = mesh.bindMatrix;
  const head = (b) => V().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[sk.bones.indexOf(b)]).invert());
  const S = sides.filter(H => H.hand).map(H => {
    const hi = sk.bones.indexOf(H.hand), inv = sk.boneInverses[hi];
    const set = new Set([H.hand, ...H.fingers.flat(), ...H.thumb].filter(Boolean).map(b => sk.bones.indexOf(b)));
    const th = H.thumb.map(b => sk.bones.indexOf(b));
    const loc = (b) => head(b).applyMatrix4(inv);
    const L = loc(H.fingers[1][0]).length();
    const ay = V(0, 1, 0), az = H.palmLocal.clone().normalize(), ax = V().crossVectors(ay, az).normalize();
    if (loc(H.thumb[0]).dot(ax) < 0) ax.negate();
    return { inv, set, th, L, ax, ay, az, wrist: head(H.hand) };
  });
  const v = V(), p = V();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(bind);
    let best = null, bd = 1e9;
    for (const H of S) {
      let w = 0; for (let c = 0; c < 4; c++) if (H.set.has(si.getComponent(i, c))) w += sw.getComponent(i, c);
      const d = v.distanceTo(H.wrist);
      if (w >= 0.5) { best = H; bd = -1; out[i * 4 + 3] = 1; break; }
      if (d < bd) { bd = d; best = H; }
    }
    // координаты считаем для всех вершин рук (по ближней кисти): по «вдоль» (y) обрезаем рукав у голых рук
    p.copy(v).applyMatrix4(best.inv);
    out[i * 4] = p.dot(best.ax) / best.L; out[i * 4 + 1] = p.dot(best.ay) / best.L; out[i * 4 + 2] = p.dot(best.az) / best.L;
    // вес большого пальца, его последней фаланги и средней (на ней чёрная полоса у спортивных перчаток)
    for (let c = 0; c < 4; c++) { const j = si.getComponent(i, c), w = sw.getComponent(i, c); if (best.th.includes(j)) { out2[i * 3] += w; if (j === best.th[2]) out2[i * 3 + 1] += w; if (j === best.th[1]) out2[i * 3 + 2] += w; } }
  }
  geo.setAttribute('aGlove', new THREE.BufferAttribute(out, 4));
  geo.setAttribute('aGlove2', new THREE.BufferAttribute(out2, 3));
}
// спортивные перчатки «прямые»: сглаженная (Таубин) кисть — смещение aFlat для тыла кисти и пальцев, без бугров костяшек
function flatHands(mesh) {
  const geo = mesh.geometry, pos = geo.attributes.position, AG = geo.attributes.aGlove, A2 = geo.attributes.aGlove2, n = pos.count;
  const key = new Map(), id = new Int32Array(n); let u = 0;
  for (let i = 0; i < n; i++) { const k = `${Math.round(pos.getX(i) * 1e5)},${Math.round(pos.getY(i) * 1e5)},${Math.round(pos.getZ(i) * 1e5)}`; let j = key.get(k); if (j === undefined) { j = u++; key.set(k, j); } id[i] = j; }
  const P = new Float64Array(u * 3), M = new Float32Array(u), nb = Array.from({ length: u }, () => new Set());
  for (let i = 0; i < n; i++) {
    const j = id[i]; P[j * 3] = pos.getX(i); P[j * 3 + 1] = pos.getY(i); P[j * 3 + 2] = pos.getZ(i);
    const b = AG.getY(i), m = AG.getW(i) > 0.5 ? THREE.MathUtils.smoothstep(b, 0.4, 0.7) * (1 - Math.min(1, A2.getX(i) * 1.5)) : 0;
    M[j] = Math.max(M[j], m);
  }
  const ix = geo.index.array;
  for (let t = 0; t < ix.length; t += 3) { const a = id[ix[t]], b = id[ix[t + 1]], c = id[ix[t + 2]]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
  const Q = Float64Array.from(P), T = new Float64Array(u * 3), NB = nb.map(s => Int32Array.from(s));
  for (let it = 0; it < 45; it++) for (const k of [0.6, -0.63]) {
    for (let j = 0; j < u; j++) {
      if (!M[j] || !NB[j].length) continue;
      let x = 0, y = 0, z = 0; for (const q of NB[j]) { x += Q[q * 3]; y += Q[q * 3 + 1]; z += Q[q * 3 + 2]; }
      const c = NB[j].length, f = k * M[j];
      T[j * 3] = Q[j * 3] + f * (x / c - Q[j * 3]); T[j * 3 + 1] = Q[j * 3 + 1] + f * (y / c - Q[j * 3 + 1]); T[j * 3 + 2] = Q[j * 3 + 2] + f * (z / c - Q[j * 3 + 2]);
    }
    for (let j = 0; j < u; j++) if (M[j] && NB[j].length) { Q[j * 3] = T[j * 3]; Q[j * 3 + 1] = T[j * 3 + 1]; Q[j * 3 + 2] = T[j * 3 + 2]; }
  }
  // нормали сглаженной кисти (по сваренным вершинам), смещение — с весом маски
  const N = new Float64Array(u * 3), e1 = V(), e2 = V(), fn = V(), pa = V(), pb = V(), pc = V();
  for (let t = 0; t < ix.length; t += 3) {
    const a = id[ix[t]], b = id[ix[t + 1]], c = id[ix[t + 2]];
    pa.fromArray(Q, a * 3); pb.fromArray(Q, b * 3); pc.fromArray(Q, c * 3);
    fn.crossVectors(e1.subVectors(pb, pa), e2.subVectors(pc, pa));
    for (const q of [a, b, c]) { N[q * 3] += fn.x; N[q * 3 + 1] += fn.y; N[q * 3 + 2] += fn.z; }
  }
  const out = new Float32Array(n * 3), outN = new Float32Array(n * 3), NO = geo.attributes.normal, nn = V(), no = V();
  for (let i = 0; i < n; i++) {
    const j = id[i]; for (let c = 0; c < 3; c++) out[i * 3 + c] = Q[j * 3 + c] - P[j * 3 + c];
    if (!M[j]) continue;
    nn.fromArray(N, j * 3).normalize(); no.fromBufferAttribute(NO, i);
    if (nn.dot(no) < 0) nn.negate();
    nn.sub(no).multiplyScalar(M[j]); nn.toArray(outN, i * 3);
  }
  geo.setAttribute('aFlat', new THREE.BufferAttribute(out, 3));
  geo.setAttribute('aFlatN', new THREE.BufferAttribute(outN, 3));
}
// сетка из колец точек (кольца — вдоль, точки — по кругу): позиции и индексы; closed — замкнуть по кругу
function gridGeo(rings, closed = true) {
  const R = rings.length, A = rings[0].length, pos = new Float32Array(R * A * 3), idx = [];
  rings.forEach((r, i) => r.forEach((p, j) => p.toArray(pos, (i * A + j) * 3)));
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < (closed ? A : A - 1); j++) {
    const a = i * A + j, b = i * A + (j + 1) % A, c = (i + 1) * A + j, d = (i + 1) * A + (j + 1) % A;
    idx.push(a, c, b, b, c, d);
  }
  return { pos, idx };
}
function fromGeo(g) { const ng = g.index ? g : g; return { pos: Float32Array.from(ng.attributes.position.array), idx: ng.index ? Array.from(ng.index.array) : [...Array(ng.attributes.position.count).keys()] }; }
// поджимает вершины к оси костей плеча и предплечья (в позе привязки); у запястья — плавно к исходной толщине, кисть не трогаем
function slimArms(mesh, k) {
  const sk = mesh.skeleton, geo = mesh.geometry = mesh.geometry.clone();
  const pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const bind = mesh.bindMatrix, bindInv = mesh.bindMatrixInverse;
  const idx = (n) => sk.bones.findIndex(b => b.name === THREE.PropertyBinding.sanitizeNodeName(n));
  const segs = new Map();
  for (const s of ['L', 'R']) {
    const ids = ['DEF-upper_arm.', 'DEF-forearm.', 'DEF-hand.'].map(n => idx(n + s));
    if (ids.some(i => i < 0)) continue;
    const head = ids.map(i => V().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[i]).invert()));
    for (let j = 0; j < 2; j++) {
      const ax = V().subVectors(head[j + 1], head[j]), len = ax.length();
      segs.set(ids[j], { h: head[j], ax: ax.divideScalar(len), len, k: k[j], fade: j === 1 });
    }
  }
  const v = V(), d = V(), r = V();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(bind); d.set(0, 0, 0);
    for (let c = 0; c < 4; c++) {
      const S = segs.get(si.getComponent(i, c)), w = sw.getComponent(i, c);
      if (!S || w <= 0) continue;
      const t = r.subVectors(v, S.h).dot(S.ax);
      r.addScaledVector(S.ax, -t);   // от оси к вершине
      const kk = Array.isArray(S.k) ? THREE.MathUtils.lerp(S.k[0], S.k[1], THREE.MathUtils.smoothstep(t / S.len, 0.35, 0.85)) : S.k;
      let f = 1 - kk;
      if (S.fade) f *= 1 - THREE.MathUtils.smoothstep(t / S.len, ARM_FADE[0], ARM_FADE[1]);
      d.addScaledVector(r, -f * w);
    }
    if (d.lengthSq() > 0) { v.add(d).applyMatrix4(bindInv); pos.setXYZ(i, v.x, v.y, v.z); }
  }
  pos.needsUpdate = true; geo.computeBoundingSphere();
}
const _tq = new THREE.Quaternion(), _tq2 = new THREE.Quaternion(), _qw = new THREE.Quaternion();
const _qHI = new THREE.Quaternion(), _qHI2 = new THREE.Quaternion(), _eHI = new THREE.Euler();
// направление пальцев относительно рукояти ножа: своя поза покоя (handF), в анимациях по ключам — обычная (вес handW)
const handDir = (k) => { const d = V(0.55, -0.83, 0).normalize(); return k?.handF ? d.lerp(V(...k.handF).normalize(), k.handW ?? 1).normalize() : d; };
const TWIST = 0.85;   // какая доля скрута кисти уходит в предплечье (запястье без скрута не «сужается»)
const LEFT_POLE = [-1.5, -0.3, -0.2], LEFT_SH = [-0.12, 0.05, -0.1], RIGHT_POLE = [1.4, -0.5, 0.3];   // левая рука с ножом: куда тянется локоть и вынос плеча (камера)
const RIGHT_FA = null;
// осмотр керамбита. Вход и выход: рука вытянута — локоть вправо-вниз, плечо вынесено вправо-вперёд, предплечье по диагонали из правого нижнего угла.
// Удержание (вес k.armBend — по ключам): рука согнута, локоть внизу у самой камеры — видно только начало предплечья, круто уходящее
// в правый нижний угол, как в CS2; плечо и локоть заданы для запястья в INSP_W и едут за ним — форма руки та же, где бы ни была кисть
const INSP_POLE0 = [1.5, -0.4, 0.2], INSP_SH0 = [0.25, 0.0, -0.15];
const INSP_POLE = [0.1, -0.7, -0.4], INSP_SH = [0.118, 0.121, -0.135], INSP_W = [0.144, -0.121, -0.636];
const inspMix = (a0, a1, k, dW) => V(...a0).lerp(V(...a1).add(dW || V()), k?.armBend ?? 0);
const inspPole = (k, dW) => { const w = k?.ringW ?? 0; return w > 0 ? V(...RIGHT_POLE).lerp(inspMix(INSP_POLE0, INSP_POLE, k, dW), w).toArray() : RIGHT_POLE; };
// большой палец: в покое — под рукоятью (thumbDir), при осмотре — по ключам (thumbH, вверх вдоль кисти)
const thumbAim = (k, rt) => {
  if (rt) return V(...rt[0]).normalize();
  const a = V(...k.thumbDir).normalize().multiplyScalar(k.handW ?? 1);
  if (k.thumbH && k.thumbHW > 0) a.addScaledVector(k.thumbH, k.thumbHW);
  return a.lengthSq() > 1e-6 ? a.normalize() : V(...k.thumbDir).normalize();
};
const RING_AT = 0.4;   // где на основной фаланге указательного сидит кольцо керамбита (0 — сустав у ладони, 1 — средний сустав)   // добавка к сгибу пальцев правой руки с ножом [указательный, средний, безымянный, мизинец]
const LEFT_GUARD = [[-0.168, -0.175, -0.6], [0.782, 0.271, -0.561], [0.027, -0.915, -0.403], 0.05, [0.685, -0.238, -0.689], 0.2, 0.15, [[-0.05, 0.25, 0.2], [0.1, 0.3, 0.5], [0.15, 1.6, 1.3], [0.9, 1.6, 1.2]]];   // левая рука с ножом: точка ладони, пальцы, нормаль ладони (камера), сгиб пальцев, куда смотрит большой палец, его сгиб, сведение пальцев, сгиб каждого пальца (указательный чуть вверх и дальше прямо, средний прямой с опущенным кончиком, расслабленно; безымянный: первая фаланга прямая, дальше резко вниз за кисть; мизинец поджат)

// Ключи [[t, a, b, ...], ...] → значения в момент t (плавно между ключами)
function keyed(rows, t, out) {
  const n = rows[0].length - 1;
  let a = rows[0], b = rows[0], u = 0;
  if (t > rows[0][0]) {
    a = b = rows[rows.length - 1];
    for (let r = 1; r < rows.length; r++) if (t <= rows[r][0]) { a = rows[r - 1]; b = rows[r]; u = sm((t - a[0]) / Math.max(1e-4, b[0] - a[0])); break; }
  }
  for (let i = 0; i < n; i++) out[i] = a[i + 1] + (b[i + 1] - a[i + 1]) * u;
  return out;
}
// то же, но плавно сквозь промежуточные ключи (кубический Эрмит, касательные по соседям; на крайних ключах — остановка)
function keyedCR(rows, t, out) {
  const n = rows[0].length - 1, L = rows.length;
  if (t <= rows[0][0] || L < 2) { for (let i = 0; i < n; i++) out[i] = rows[0][i + 1]; return out; }
  if (t >= rows[L - 1][0]) { for (let i = 0; i < n; i++) out[i] = rows[L - 1][i + 1]; return out; }
  let r = 1; while (r < L - 1 && t > rows[r][0]) r++;
  const a = rows[r - 1], b = rows[r], h = Math.max(1e-4, b[0] - a[0]), u = (t - a[0]) / h;
  const u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  const tan = (k, i) => (k <= 0 || k >= L - 1) ? 0 : (rows[k + 1][i + 1] - rows[k - 1][i + 1]) / Math.max(1e-4, rows[k + 1][0] - rows[k - 1][0]);
  for (let i = 0; i < n; i++) out[i] = h00 * a[i + 1] + h10 * h * tan(r - 1, i) + h01 * b[i + 1] + h11 * h * tan(r, i);
  return out;
}
// Цели руки [[t, 'имя'], ...] → { a, b, u }
function keyedTarget(rows, t) {
  if (t <= rows[0][0]) return { a: rows[0][1], b: rows[0][1], u: 0 };
  for (let r = 1; r < rows.length; r++) if (t <= rows[r][0]) { const a = rows[r - 1], b = rows[r]; return { a: a[1], b: b[1], u: sm((t - a[0]) / Math.max(1e-4, b[0] - a[0])) }; }
  const l = rows[rows.length - 1][1]; return { a: l, b: l, u: 0 };
}

// ---------------------------------------------------------------------------
// Клипы. Время нормировано 0..1 на длительность клипа.
// gun:  [t, наклон вверх, поворот влево, крен против часовой, x, y, z] — смещение оружия у камеры (рад, м)
// mag:  [t, x, y, z, качание, видим] — магазин в системе оружия (+Z назад, -Y вниз)
// lh/rh: цели левой/правой руки; ch/slide/bolt/boltRot/pump — ход деталей; ev — звуки и события
// ---------------------------------------------------------------------------
const POCKET_MAG = [-0.16, -0.48, 0.18];
const REST = [0, 0, 0, 0, 0, 0];

function rifleReload(kind, empty) {
  // kind: 'ar' (M4: магазин выпадает, кнопка затворной задержки), 'ak' (магазин вынимают рукой с качанием, рукоятка справа),
  //       'hk' (MP5: взвести рукоятку слева в конце), 'bolt' (M40: болт правой рукой)
  const roll = kind === 'ak' ? -0.62 : kind === 'bolt' ? -0.3 : -0.48;
  const tilt = [roll * -0.38, 0.13, roll, -0.025, 0.035, 0.02];
  const c = {
    gun: [[0, ...REST], [0.12, ...tilt], [0.3, tilt[0] + 0.04, tilt[1] + 0.03, roll - 0.06, -0.03, 0.035, 0.02],
      [0.6, ...tilt], [0.645, tilt[0] + 0.1, tilt[1], roll + 0.04, -0.025, 0.052, 0.02], [0.7, ...tilt],
      [empty ? 0.86 : 0.88, tilt[0] * 0.4, 0.06, roll * 0.25, -0.01, 0.012, 0.01], [1, ...REST]],
    lh: [], rh: [[0, 'grip'], [1, 'grip']], ev: [],
  };
  if (kind === 'ak') {
    // рука берёт магазин, выкачивает его вперёд и уносит; новый — передним краем в окно и «докатить» назад
    c.mag = [[0, 0, 0, 0, 0, 1], [0.13, 0, 0, 0, 0, 1], [0.2, 0, -0.012, 0.004, -0.32, 1], [0.27, 0, -0.1, 0.03, -0.42, 1],
      [0.38, ...POCKET_MAG, -0.3, 1], [0.48, 0, -0.11, -0.01, -0.42, 1], [0.58, 0, -0.022, -0.004, -0.34, 1], [0.645, 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, 1]];
    c.lh = [[0, 'grip'], [0.11, 'mag'], [0.68, 'mag']];
    c.ev = [[0.17, 'magout'], [0.36, 'cloth'], [0.645, 'magin']];
  } else {
    // магазин выпадает (копия падает), рука достаёт новый из подсумка и вставляет снизу
    c.mag = [[0, 0, 0, 0, 0, 1], [0.13, 0, 0, 0, 0, 1], [0.14, 0, 0, 0, 0, 0], [0.33, ...POCKET_MAG, 0, 0], [0.34, ...POCKET_MAG, 0, 1],
      [0.5, 0, -0.12, 0.012, 0, 1], [0.6, 0, -0.025, 0.002, 0, 1], [0.645, 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, 1]];
    c.lh = [[0, 'grip'], [0.1, 'grip'], [0.3, 'pocket'], [0.36, 'mag'], [0.66, 'mag'], [0.71, 'tap']];
    c.drop = 0.135;
    c.ev = [[0.13, 'magout'], [0.31, 'cloth'], [0.645, 'magin'], [0.71, 'tap']];
  }
  const ret = c.lh[c.lh.length - 1][0];
  if (empty && kind === 'ar') {
    c.lh.push([ret + 0.07, 'catch'], [ret + 0.11, 'catch'], [0.9, 'grip']);
    c.ev.push([ret + 0.1, 'forward']);
  } else if (empty && kind === 'ak') {
    c.lh.push([0.75, 'chR'], [0.85, 'chR'], [0.93, 'grip']);
    c.ch = [[0, 0], [0.76, 0], [0.8, 0.1], [0.84, 0]];
    c.ev.push([0.8, 'rack'], [0.84, 'forward']);
  } else if (empty && kind === 'hk') {
    c.lh.push([0.75, 'chL'], [0.84, 'chL'], [0.93, 'grip']);
    c.ch = [[0, 0], [0.76, 0], [0.8, 0.07], [0.84, 0]];
    c.ev.push([0.8, 'rack'], [0.84, 'forward']);
  } else c.lh.push([ret + 0.16, 'grip']);
  if (kind === 'bolt') {
    // болт: правая рука открывает (вверх и назад) до смены магазина и закрывает после
    c.rh = [[0, 'grip'], [0.07, 'bolt'], [0.2, 'bolt'], [0.28, 'grip'], [0.7, 'grip'], [0.76, 'bolt'], [0.88, 'bolt'], [0.95, 'grip']];
    c.boltRot = [[0, 0], [0.1, 0], [0.14, 1], [0.8, 1], [0.86, 0]];
    c.bolt = [[0, 0], [0.14, 0], [0.19, 1], [0.78, 1], [0.82, 0]];
    c.ev.push([0.15, 'rack'], [0.82, 'forward']);
  }
  return c;
}

// АК — как в видео (полная и пустая одинаковы): ствол задирается вверх, левая рука выкачивает магазин и уносит вниз-влево,
// приносит новый и вставляет; затем рука идёт поверх ствольной коробки к рукоятке затвора — автомат переворачивается
// правым боком вверх (крен ~90°) и уходит влево-вниз, рука дёргает рукоятку, автомат возвращается.
// Позы — подбор по кадрам видео (ствол вверх, смена магазина), переворот — по виду кадров; смещения — для АК в настоящем размере
function akReload() {
  return {
    real: true, spline: true,
    gun: [[0, ...REST],
      [0.08, 0.370, 0.156, -0.194, -0.040, 0.0645, 0],
      [0.14, 0.392, 0.205, -0.285, -0.044, 0.060, 0],
      [0.21, 0.405, 0.245, -0.340, -0.047, 0.054, 0],
      [0.29, 0.418, 0.272, -0.369, -0.048, 0.0506, 0],
      [0.39, 0.425, 0.255, -0.430, -0.040, 0.053, 0],
      [0.46, 0.441, 0.236, -0.494, -0.032, 0.0556, 0],
      [0.53, 0.470, 0.240, -0.500, -0.030, 0.062, 0],
      [0.57, 0.440, 0.290, -0.200, -0.060, 0.062, -0.025],
      [0.623, 0.383, 0.353, 0.288, -0.099, 0.058, -0.047],
      [0.67, 0.307, 0.417, 1.536, -0.184, -0.0235, -0.026],
      [0.717, 0.313, 0.445, 1.617, -0.231, -0.056, -0.067],
      [0.764, 0.310, 0.460, 1.200, -0.200, -0.040, -0.070],
      [0.811, 0.312, 0.478, 0.667, -0.149, -0.012, -0.060],
      [0.882, 0.325, 0.280, 0.450, -0.094, 0.028, -0.019],
      [0.953, 0.060, 0.040, 0.030, -0.006, 0.006, 0],
      [1, ...REST]],
    mag: [[0, 0, 0, 0, 0, 1], [0.1, 0, 0, 0, 0, 1], [0.14, 0, -0.012, 0.004, -0.32, 1], [0.2, 0, -0.1, 0.03, -0.42, 1],
      [0.28, ...POCKET_MAG, -0.3, 1], [0.39, ...POCKET_MAG, -0.3, 1], [0.46, 0, -0.11, -0.01, -0.42, 1], [0.505, 0, -0.022, -0.004, -0.34, 1], [0.53, 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, 1]],
    lh: [[0, 'grip'], [0.07, 'mag'], [0.21, 'mag'], [0.28, 'pocket'], [0.39, 'pocket'], [0.45, 'mag'], [0.552, 'mag'], [0.62, 'chOver'], [0.665, 'chTop'], [0.76, 'chTop'], [0.815, 'mag'], [0.88, 'grip'], [1, 'grip']],
    rh: [[0, 'grip'], [0.6, 'grip'], [0.65, 'low'], [0.8, 'low'], [0.88, 'grip'], [1, 'grip']],
    ch: [[0, 0], [0.69, 0], [0.72, 0.1], [0.745, 0]],
    ev: [[0.13, 'magout'], [0.26, 'cloth'], [0.53, 'magin'], [0.72, 'rack'], [0.745, 'forward']],
  };
}

function pistolReload(empty) {
  const tilt = [0.15, 0.12, -0.28, -0.03, 0.02, 0.02];
  const c = {
    gun: [[0, ...REST], [0.13, ...tilt], [0.6, ...tilt], [0.64, tilt[0] + 0.12, tilt[1], tilt[2] + 0.04, -0.035, 0.066, 0.03], [0.7, ...tilt], [0.9, 0.08, 0.04, -0.05, -0.01, 0.01, 0.01], [1, ...REST]],
    mag: [[0, 0, 0, 0, 0, 1], [0.12, 0, 0, 0, 0, 1], [0.13, 0, 0, 0, 0, 0], [0.33, ...POCKET_MAG, 0, 0], [0.34, ...POCKET_MAG, 0, 1],
      [0.5, 0, -0.1, 0.01, 0, 1], [0.58, 0, -0.02, 0, 0, 1], [0.62, 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, 1]],
    lh: [[0, 'grip'], [0.08, 'grip'], [0.29, 'pocket'], [0.35, 'mag'], [0.62, 'mag'], [0.67, 'tap']],
    rh: [[0, 'grip'], [1, 'grip']], drop: 0.125,
    ev: [[0.12, 'magout'], [0.31, 'cloth'], [0.62, 'magin'], [0.67, 'tap']],
    slide: [[0, empty ? 1 : 0], [1, empty ? 1 : 0]],
  };
  if (empty) {
    // затвор на задержке: схватить сверху, оттянуть и отпустить
    c.lh.push([0.75, 'slide'], [0.82, 'slide'], [0.92, 'grip']);
    c.slide = [[0, 1], [0.76, 1], [0.8, 1.2], [0.83, 0], [1, 0]];
    c.ev.push([0.83, 'forward']);
  } else c.lh.push([0.85, 'grip']);
  return c;
}

// Дробовик: патроны по одному в окно снизу, при пустом — передёрнуть цевьё
function shotgunReload(n, empty) {
  const roll = -0.75, tilt = [0.25, 0.1, roll, -0.02, 0.05, 0.02];
  const lead = 0.4, per = 0.42, tail = empty ? 0.55 : 0.3;
  const T = lead + per * n + tail, k = (s) => s / T;
  const c = { dur: T, gun: [[0, ...REST], [k(lead * 0.8), ...tilt]], lh: [[0, 'grip'], [k(lead * 0.6), 'pocket']], rh: [[0, 'grip'], [1, 'grip']], shell: [[0, 0]], ev: [] };
  for (let i = 0; i < n; i++) {
    const s0 = lead + per * i;
    c.lh.push([k(s0 + per * 0.15), 'pocket'], [k(s0 + per * 0.55), 'port'], [k(s0 + per * 0.72), 'portIn'], [k(s0 + per), 'pocket']);
    c.shell.push([k(s0 + per * 0.12), 0], [k(s0 + per * 0.14), 1], [k(s0 + per * 0.72), 1], [k(s0 + per * 0.74), 0]);
    c.gun.push([k(s0 + per * 0.72), tilt[0] + 0.05, tilt[1], roll + 0.03, -0.02, 0.056, 0.02], [k(s0 + per * 0.9), ...tilt]);
    c.ev.push([k(s0 + per * 0.72), 'shell']);
  }
  const e = lead + per * n;
  c.lh.push([k(e + 0.15), 'grip']);
  c.gun.push([k(e + 0.18), 0.05, 0.03, -0.1, -0.01, 0.01, 0.01]);
  if (empty) {
    c.pump = [[0, 0], [k(e + 0.2), 0], [k(e + 0.32), 1], [k(e + 0.44), 0]];
    c.gun.push([k(e + 0.32), 0.06, 0.04, -0.06, 0, 0.0, 0.03]);
    c.ev.push([k(e + 0.32), 'rack'], [k(e + 0.44), 'forward']);
  }
  c.gun.push([1, ...REST]);
  return c;
}

// Осмотр: показать правый бок (скин), перевернуть на левый, проверить патронник, вернуть.
function inspectClip(kind) {
  const pistol = isPistol(kind);
  const c = {
    dur: pistol ? 3.0 : 3.4,
    gun: pistol ? [[0, ...REST], [0.14, 0.12, 0.62, 0.32, -0.07, 0.05, 0.03], [0.38, 0.18, 0.86, 0.45, -0.09, 0.06, 0.04],
      [0.52, 0.05, 0.2, -0.1, -0.05, 0.05, 0.02], [0.66, 0.1, -0.62, -0.38, -0.1, 0.055, 0.0], [0.78, 0.12, -0.68, -0.44, -0.1, 0.055, 0.0],
      [0.88, 0.25, 0.1, -0.35, -0.04, 0.05, 0.02], [1, ...REST]]
      : [[0, ...REST], [0.13, 0.1, 0.55, 0.38, -0.06, 0.05, 0.03], [0.36, 0.16, 0.82, 0.52, -0.08, 0.06, 0.04],
        [0.5, 0.06, 0.2, -0.1, -0.05, 0.05, 0.02], [0.63, 0.12, -0.55, -0.36, -0.12, 0.065, -0.02], [0.76, 0.14, -0.6, -0.42, -0.12, 0.065, -0.02],
        [0.86, 0.22, 0.08, -0.45, -0.05, 0.05, 0.02], [1, ...REST]],
    lh: [[0, 'grip'], [1, 'grip']], rh: [[0, 'grip'], [1, 'grip']], ev: [[0.12, 'cloth'], [0.6, 'cloth']],
  };
  // проверка патронника в конце
  if (pistol) { c.lh = [[0, 'grip'], [0.84, 'grip'], [0.89, 'slide'], [0.95, 'slide'], [1, 'grip']]; c.slide = [[0, 0], [0.9, 0], [0.92, 0.45], [0.95, 0]]; c.ev.push([0.92, 'rack']); }
  else if (kind === 'ar') { c.lh = [[0, 'grip'], [0.84, 'grip'], [0.89, 'ch'], [0.95, 'ch'], [1, 'grip']]; c.ch = [[0, 0], [0.9, 0], [0.92, 0.025], [0.95, 0]]; c.ev.push([0.92, 'rack']); }
  else if (kind === 'ak') { c.lh = [[0, 'grip'], [0.84, 'grip'], [0.89, 'chR'], [0.95, 'chR'], [1, 'grip']]; c.ch = [[0, 0], [0.9, 0], [0.92, 0.04], [0.95, 0]]; c.ev.push([0.92, 'rack']); }
  else if (kind === 'pump') { c.pump = [[0, 0], [0.88, 0], [0.92, 0.35], [0.96, 0]]; c.ev.push([0.92, 'rack']); }
  return c;
}

// АК (как в видео 1, 3.36–7.46 с): быстрый поворот левым боком к камере, автомат отводится влево и медленно поднимается
// (левая рука держит цевьё снизу), потом перекат на правый бок — ствол вверх-влево, магазин вправо, левая кисть отпускает цевьё
// и раскрыта рядом, пальцы вверх; затем автомат подтягивается к себе и возвращается в покой.
// Позы подобраны по кадрам видео (прицельные точки и силуэт), смещения — от позы покоя при взгляде вниз.
function akInspect() {
  const T0 = 3.36, D = 4.1, k = (t) => +((t - T0) / D).toFixed(4);
  return {
    real: true, spline: true, dur: D,
    gun: [[0, ...REST],
      [k(3.5), -0.1746, 0.4654, 0.0134, -0.0982, -0.0451, -0.2052],
      [k(3.6), -0.2131, 0.6802, 0.1562, -0.1425, -0.0358, -0.1951],
      [k(3.8), -0.0254, 1.0214, -0.2204, -0.1733, -0.0106, -0.2255],
      [k(4.4), 0.208, 0.9592, -0.1521, -0.1609, 0.0016, -0.1948],
      [k(5.0), 0.2122, 0.9261, -0.2446, -0.1572, 0.0016, -0.1727],
      [k(5.5), 0.1753, 0.9064, -0.1368, -0.159, 0.0025, -0.1521],
      [k(5.7), 0.0688, 0.7645, 0.3074, -0.1416, 0.0055, -0.1043],
      [k(5.9), 0.2034, 0.5292, 0.75, -0.1887, -0.0571, -0.1752],
      [k(6.1), 0.2898, 0.483, 1.3933, -0.1598, -0.1047, -0.1116],
      [k(6.5), 0.291, 0.4594, 1.3579, -0.1647, -0.0947, -0.1452],
      [k(6.9), 0.2529, 0.418, 1.3265, -0.1426, -0.0939, -0.1218],
      [k(7.05), 0.027, 0.3336, 0, -0.0777, 0.0069, 0.0148],
      [k(7.2), 0.0187, 0.254, 0, -0.0291, 0.0137, -0.0452],
      [1, ...REST]],
    // левая кисть: в профиль цевьё лежит на раскрытой ладони (3.5–5.55 с), потом снова хват; после переворота — раскрыта и двигается (5.95–6.85 с)
    lh: [[0, 'grip'], [k(3.4), 'grip'], [k(3.53), 'cradle'], [k(5.55), 'cradle'], [k(5.72), 'grip'], [k(5.95), 'open'], [k(6.3), 'open2'], [k(6.62), 'open3'], [k(6.85), 'open4'], [k(7.05), 'grip'], [1, 'grip']],
    rh: [[0, 'grip'], [1, 'grip']],
    ev: [[k(3.42), 'cloth'], [k(5.75), 'cloth'], [k(6.95), 'cloth']],
  };
}

// АК (как в видео): автомат поднимается снизу, левая рука через верх берётся за рукоятку затвора и передёргивает её
// (автомат при этом повёрнут правым боком вверх, как при перезарядке), потом возвращается в покой; ready — с какой доли можно стрелять
function akDraw() {
  return {
    real: true, spline: true, dur: 0.84, ready: 0.78,
    gun: [[0, 0.45, 0.30, 0.10, -0.03, -0.30, -0.05],
      [0.083, 0.383, 0.353, 0.288, -0.046, -0.152, -0.047],
      [0.143, 0.383, 0.353, 0.288, -0.118, -0.073, -0.047],
      [0.202, 0.383, 0.353, 0.40, -0.148, -0.004, -0.047],
      [0.262, 0.307, 0.417, 1.536, -0.189, -0.040, -0.026],
      [0.381, 0.313, 0.445, 1.617, -0.237, -0.063, -0.067],
      [0.5, 0.307, 0.417, 1.45, -0.193, -0.027, -0.026],
      [0.619, 0.312, 0.478, 1.0, -0.176, -0.012, -0.060],
      [0.738, 0.325, 0.280, 0.45, -0.090, 0.009, -0.019],
      [0.857, 0.12, 0.10, 0.10, -0.03, 0.01, 0],
      [1, ...REST]],
    lh: [[0, 'pocket'], [0.04, 'pocket'], [0.17, 'chOver'], [0.262, 'chTop'], [0.5, 'chTop'], [0.6, 'chOver'], [0.85, 'grip'], [1, 'grip']],
    rh: [[0, 'low'], [0.62, 'low'], [0.78, 'grip'], [1, 'grip']],
    ch: [[0, 0], [0.3, 0], [0.36, 0.1], [0.42, 0]],
    ev: [[0.36, 'rack'], [0.42, 'forward']],
  };
}

// USP-S (как в видео CounterFlame, 1.81–2.75 с): пистолет выходит снизу почти горизонтально, левая кисть сверху на затворе;
// ствол задирается (~40°) — левая рука передёргивает затвор, отпускает его и уходит вниз; пистолет рывком встаёт вертикально
// у лица (глушитель вверх), затем опускается в покой (с лёгким перехлёстом вниз), левая рука возвращается на рукоять.
// Позы — подбор по каждому кадру видео: силуэт (фон вычтен) + красные кольца глушителя + курок и задник рамки; смещения — от покоя.
function uspsDraw(empty) {
  const T0 = 1.81, D = 0.94, k = (t) => +((t - T0) / D).toFixed(4);
  const c = {
    real: true, spline: true, dur: D, ready: k(2.58),
    gun: [
      [0, -0.2864, -0.0398, 0.1193, 0.0872, -0.1395, -0.0149],
      [0.0213, -0.1877, -0.0351, 0.1379, 0.0791, -0.0955, -0.0397],
      [0.0426, -0.1206, -0.0313, 0.169, 0.0708, -0.0649, -0.0393],
      [0.0638, -0.114, -0.0283, 0.1892, 0.0614, -0.0487, -0.0117],
      [0.0851, 0.0144, -0.0211, 0.1848, 0.0603, -0.0379, -0.0145],
      [0.1064, 0.1415, -0.0099, 0.1674, 0.0677, -0.0314, -0.0405],
      [0.1277, 0.2592, 0.0013, 0.16, 0.0748, -0.0284, -0.0399],
      [0.1489, 0.3617, 0.011, 0.1788, 0.085, -0.0204, -0.0528],
      [0.1702, 0.4828, -0.0038, 0.2207, 0.0895, -0.0209, -0.0574],
      [0.1915, 0.6331, -0.0359, 0.2368, 0.0868, -0.029, -0.0424],
      [0.2128, 0.6674, -0.0583, 0.2136, 0.0905, -0.0165, -0.0428],
      [0.234, 0.6429, -0.0711, 0.1784, 0.0913, 0.0051, -0.0276],
      [0.2553, 0.6976, -0.0766, 0.1665, 0.0955, 0.005, -0.019],
      [0.2766, 0.6925, -0.1291, 0.1791, 0.0793, 0.0122, 0.0007],
      [0.2979, 0.7412, -0.1399, 0.1973, 0.0834, 0.008, -0.0017],
      [0.3191, 0.8151, -0.1074, 0.2264, 0.0923, -0.0038, -0.0138],
      [0.3404, 0.9365, -0.084, 0.2705, 0.0994, -0.0177, -0.0322],
      [0.3617, 0.9552, -0.0935, 0.297, 0.0869, -0.0199, -0.0242],
      [0.383, 1.2559, -0.037, 0.2604, 0.096, -0.0486, -0.0323],
      [0.4043, 1.3641, 0.0116, 0.1752, 0.1046, -0.0599, -0.0258],
      [0.4255, 1.4057, 0.0258, 0.108, 0.108, -0.0627, -0.0181],
      [0.4468, 1.3993, 0.0198, 0.1006, 0.1011, -0.0612, 0.0069],
      [0.4681, 1.3968, 0.0066, 0.1617, 0.0944, -0.0521, 0.0209],
      [0.4894, 1.4071, 0.0006, 0.2396, 0.0926, -0.0398, 0.0033],
      [0.5106, 1.404, -0.0035, 0.2696, 0.0893, -0.0276, -0.0097],
      [0.5319, 1.3029, -0.0157, 0.2314, 0.0848, -0.0117, -0.0006],
      [0.5532, 1.161, -0.0294, 0.1537, 0.0771, 0.0075, 0.0117],
      [0.5745, 1.0351, -0.0501, 0.0962, 0.0682, 0.0296, 0.0117],
      [0.5957, 0.9039, -0.0761, 0.0881, 0.0575, 0.0471, 0.0153],
      [0.617, 0.7653, -0.0678, 0.113, 0.0526, 0.0585, -0.0064],
      [0.6383, 0.635, -0.0338, 0.137, 0.0538, 0.0618, -0.0202],
      [0.6596, 0.5682, -0.012, 0.1422, 0.0509, 0.0548, -0.0153],
      [0.6809, 0.4312, 0.0036, 0.1287, 0.0446, 0.049, -0.0269],
      [0.7021, 0.2663, 0.0232, 0.1007, 0.0402, 0.0453, -0.0417],
      [0.7234, 0.223, 0.0328, 0.07, 0.0388, 0.0404, -0.0405],
      [0.7447, 0.1071, 0.0283, 0.0575, 0.0312, 0.0282, -0.0461],
      [0.766, -0.0483, 0.0113, 0.0574, 0.0187, 0.0098, -0.0561],
      [0.7872, -0.0811, 0.0114, 0.0631, 0.015, 0.0049, -0.0509],
      [0.8085, -0.1166, 0.0061, 0.0756, 0.0097, -0.0016, -0.0443],
      [0.8298, -0.0415, 0.0061, 0.0881, 0.0086, 0.0027, -0.005],
      [0.8511, -0.0416, 0.0005, 0.0977, 0.0048, -0.0017, -0.0012],
      [0.8723, -0.0292, -0.0067, 0.1035, 0.0012, -0.0064, -0.002],
      [0.8936, -0.0016, -0.0164, 0.1088, -0.0024, -0.0121, -0.0076],
      [0.9149, 0.011, -0.0183, 0.1016, -0.0037, -0.0127, -0.0137],
      [0.9362, 0.0035, -0.0094, 0.0817, -0.0017, -0.0065, -0.0225],
      [0.9574, 0.0008, -0.0044, 0.0565, -0.0008, -0.0029, -0.0223],
      [0.9787, -0, -0.0014, 0.0288, -0.0003, -0.0009, -0.0147],
      [1, 0, 0, 0, 0, 0, 0]],
    lh: [[0, 'rackFist'], [k(2.14), 'rackFist'], [k(2.23), 'pocket'], [k(2.27), 'pocket'], [k(2.43), 'grip'], [1, 'grip']],
    rh: [[0, 'grip'], [1, 'grip']],
    slide: [[0, 0], [k(1.97), 0], [k(2.05), 1], [k(2.09), 1], [k(2.115), 0], [1, 0]],
    ev: [[k(1.99), 'rack'], [k(2.115), 'forward'], [k(2.4), 'cloth']],
  };
  // пустой магазин: затвор стоит на задержке, передёргивать нечего
  if (empty) { c.slide = [[0, 1], [1, 1]]; c.ev = [[k(2.4), 'cloth']]; }
  return c;
}

function drawClip(kind, opts = {}) {
  if (kind === 'ak') return akDraw();
  if (kind === 'usps') return uspsDraw(opts.empty);
  const c = {
    dur: isPistol(kind) ? 0.45 : 0.6,
    gun: [[0, -0.9, 0.35, 0.5, 0.05, -0.22, 0.06], [0.55, 0.06, -0.02, -0.04, 0, 0.004, 0], [0.8, -0.015, 0, 0.01, 0, -0.002, 0], [1, ...REST]],
    lh: [[0, 'grip'], [1, 'grip']], rh: [[0, 'grip'], [1, 'grip']], ev: [],
  };
  if (kind === 'ar' || kind === 'hk') { c.lh = [[0, 'pocket'], [0.5, 'grip'], [1, 'grip']]; }
  return c;
}

const KIND = { pistol: 'pistol', smg: 'hk', ak: 'ak', m4: 'ar', shotgun: 'pump', sniper: 'bolt' };
// пистолеты: у USP-S (vkind 'usps') свои клипы, хват кистей — пистолетный
const isPistol = (k) => k === 'pistol' || k === 'usps';
// постановка левой кисти на цевье: { p: сдвиг от метки, f, n, curl, idx, inset, thumb, td, spread, fc, fr } (система оружия)
const GRIP_L = {
  // АК: кисть снизу-слева под нижним цевьём, пальцы обхватывают его справа (не лежат сверху и не торчат за ствольной коробкой),
  // тыльная сторона кисти к камере и закрывает низ цевья, запястье ниже-левее, предплечье уходит вниз-влево — как в видео 1 (2.9 с);
  // подобрано по контуру перчатки и предплечья в кадре видео (совпадение 0.62 против 0.54 у прежнего хвата)
  ak: { p: [0.0077, -0.0171, -0.0505], f: [0.5325, 0.1647, -0.8303], n: [-0.549, 0.8138, -0.1906], curl: 0.9, idx: 0.85, inset: [0.07, 0.034], thumb: 0.15, td: [0.2579, 0.527, -0.8098] },
};
// правая кисть на пистолетной рукояти: { p, f, n, curl, idx, inset, thumb, td, fc }
const GRIP_R = {
  // pFar — в покое (база дальше от лица) кисть ниже по рукояти: костяшки не торчат из-под ствольной коробки, как в CounterFlame
  ak: { idx: 1.1, pFar: [0, -0.025, 0.009] },   // указательный на спуске, согнут (кисть близко к камере — иначе палец торчит снизу вдоль ствольной коробки)
};
// плечо (смещение от позы привязки) и точка, куда смотрит локоть (pole), в системе камеры
const ARM = {
  // АК: локоть внизу слева — предплечье уходит из-под кисти вниз-влево, как в видео
  ak: { L: { sh: [0.04, -0.1013, -0.2525], pole: [-0.45, -1.309, -0.703] } },
};
// левая кисть у рукоятки затвора (перезарядка АК, как в видео): ладонная точка p — смещение от рукоятки, f, n — в системе оружия;
// arm — плечо и локоть (в системе камеры), пока кисть там: предплечье уходит влево-вниз почти в плоскости экрана
// (подобрано по запястью, костяшкам и наклону предплечья; отладка — window.__chTop / window.__chOver)
const CH_POSE = {
  // кулак на рукоятке, тянет её (кадры 4.7 и 4.8 с)
  chTop: { ak: { p: [-0.029, 0.001, -0.08], f: [0.2037, -0.7931, -0.574], n: [-0.9781, -0.1393, -0.1546], curl: 0.95, idx: 0.95, inset: [0.065, 0.025],
    arm: { sh: [0.01, 0.018, -0.317], pole: [-0.844, -0.6, -0.45] } } },
  // по пути от магазина: раскрытая кисть слева от ствольной коробки, пальцы через верх, большой — к рукоятке (кадр 4.6 с)
  chOver: { ak: { p: [-0.097, -0.028, -0.156], f: [0.5835, 0.343, -0.7361], n: [0.3133, -0.9313, -0.1857], curl: 0.55, idx: 0.5, inset: [0.065, 0.025],
    arm: { sh: [-0.001, 0.0105, -0.347], pole: [-0.644, -1, -0.75] } } },
};
// осмотр АК (видео 1, 5.95–6.85 с): кисть отпускает цевьё, но не висит в воздухе, а держит автомат — нижняя грань цевья
// у заднего края лежит на пятке ладони, пальцы раскрыты и уходят выше правого бока оружия (на экране — вверх, справа от цевья).
// Всё в системе оружия, поэтому кисть движется вместе с автоматом: p — ладонная точка у пятки ладони (inset — от запястья
// вдоль кисти и к ладони), f — к пальцам, n — куда смотрит ладонь (к цевью), td — большой палец;
// arm — плечо и локоть в системе камеры (отладка — window.__open)
const OPEN_L = { p: [0, -0.072, -0.135], f: [0.8678, 0.0149, -0.4966], n: [-0.0556, 0.9962, -0.0673], td: [0.6471, 0.3073, 0.6977],
  thumb: 0.3, spread: 0.22, inset: [0.04, 0.03], arm: { sh: [0.04, -0.1013, -0.2525], pole: [0, -1, -0.8] } };
// раскрытая кисть не замирает (как в видео): пальцы расходятся веером — указательный вверх, средний наискось, безымянный влево,
// мизинец поджат (5.95–6.3 с), чуть шевелятся (до 6.62 с) и сжимаются в кулак, прежде чем снова взять цевьё (6.85 с).
// dp — сдвиг ладонной точки и rot — поворот кисти [x, y, z] (рад), всё в системе оружия; fc — сгиб каждого пальца
// [указательный, средний, безымянный, мизинец] (число или [фаланга 1, 2, 3] в радианах) (отладка — window.__openK)
const OPEN_K = {
  open: { fc: [[0.05, 0.1, 0.05], [0.3, 0.15, 0.1], [0.5, 0.25, 0.15], [0.7, 0.4, 0.25]] },
  open2: { fc: [[0, 0, 0], [0.55, 0.1, 0.05], [1.0, 0.2, 0.1], [1.25, 0.9, 0.6]] },
  open3: { rot: [0, 0, 0.05], fc: [[0.05, 0.05, 0.05], [0.47, 0.12, 0.06], [0.9, 0.25, 0.12], [1.2, 0.95, 0.6]] },
  // 6.85 с: кисть съезжает по цевью ниже и обхватывает его — сразу за этим снова хват
  open4: { dp: [-0.045, -0.01, 0.005], fc: [[0.6, 0.7, 0.4], [0.8, 0.9, 0.5], [0.95, 0.95, 0.55], [1.05, 0.95, 0.55]] },
};
// осмотр АК (видео 1, 3.5–5.55 с): цевьё лежит на полураскрытой кисти у его заднего края — ладонь вверх и к камере, пальцы уходят под цевьё,
// большой палец вверх-вперёд к стволу; p, f, n, td — в системе оружия (сняты с кадров 4.4 и 5.0 с); arm — плечо и локоть в системе камеры:
// локоть левее — предплечье уходит из-под кисти вниз-влево, а не столбом вниз (отладка — window.__cradle)
const CRADLE_L = { ak: { p: [-0.02, -0.1, -0.1], f: [0.5834, 0.1614, -0.796], n: [-0.244, 0.9697, 0.0122], curl: 0.5, idx: 0.42, spread: 0.2, thumb: 0.1, td: [-0.25, 0.75, -0.6], inset: [0.07, 0.034],
  arm: { sh: [0.04, -0.1013, -0.2525], pole: [-1.2, -1.0, -0.2] } } };
// сведение пальцев числом (как в setCurl) → массивом по пальцам
const sprA = (x) => typeof x === 'number' ? [x, 0, x, 1.6 * x] : x;
// смешать «свои» параметры пальцев двух целей: массивы по пальцам (числа или [фаланги]); у цели без них — общий сгиб
function mixF(a, b, u, ca, cb, ia, ib) {
  if (!a && !b) return undefined;
  const one = (x, f, c, i) => x?.[f] ?? (c === undefined ? 0 : f === 0 ? i ?? c : c);
  const out = [];
  for (let f = 0; f < 4; f++) {
    const x = one(a, f, ca, ia), y = one(b, f, cb, ib);
    if (Array.isArray(x) || Array.isArray(y)) { const amt = [1.05, 1.25, 0.85]; const X = Array.isArray(x) ? x : amt.map(k => x * k), Y = Array.isArray(y) ? y : amt.map(k => y * k); out.push(X.map((v, i) => v + (Y[i] - v) * u)); }
    else out.push(x + (y - x) * u);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Руки
// ---------------------------------------------------------------------------
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
export class ViewArms {
  constructor(scene, camo) {
    this.scene = scene;
    const src = assets.arms;
    this.group = new THREE.Group(); this.group.name = 'view-arms';
    this.model = SkeletonUtils.clone(src.scene);
    // модель смотрит в +Z: разворачиваем к камере (-Z), плечи чуть ниже и позади глаз
    this.model.rotation.y = Math.PI;
    this.model.position.set(0, -1.75, 0.05);
    this.group.add(this.model);
    // перчатки и рукава красятся тем же шейдером, что и солдаты (камуфляж игрока)
    let mat = null;
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false; o.castShadow = false; o.receiveShadow = true;
      if (!mat) {
        mat = makeSoldierMaterial(o.material, { seed: 7, camo: camo || 'desert' }); mat.userData.charUniforms.uHideParts.value = 0; mat.userData.charUniforms.uArms.value = 1; mat.envMapIntensity = 0.8;
        // перчатки серые, как стандартные в CS2 (сетка «в шашечку», накладки и швы — в текстуре)
        const g = new THREE.Color().setRGB(0.34, 0.34, 0.345, THREE.SRGBColorSpace);
        mat.userData.charUniforms.uPal.value[2].set(g.r, g.g, g.b);
      }
      o.material = mat;
    });
    this.mat = mat;
    this.model.traverse((o) => { if (o.isSkinnedMesh) { slimArms(o, window.__armSlim ?? ARM_SLIM); this.armMesh = o; } });
    const bones = {};
    this.model.traverse((o) => { if (o.isBone) bones[o.name] = o; });
    const bn = (n) => bones[THREE.PropertyBinding.sanitizeNodeName(n)];
    const side = (s) => ({
      upper: bn('DEF-upper_arm.' + s), fore: bn('DEF-forearm.' + s), hand: bn('DEF-hand.' + s),
      fingers: FINGERS.map(f => [1, 2, 3].map(i => bn(`DEF-f_${f}.0${i}.${s}`))),
      thumb: [1, 2, 3].map(i => bn(`DEF-thumb.0${i}.${s}`)),
    });
    this.R = side('R'); this.L = side('L');
    this.ok = !!(this.R.hand && this.L.hand && this.R.upper && this.L.upper);
    // исходные повороты и направления (в позе привязки ладони смотрят вниз)
    this.model.updateMatrixWorld(true);
    const modelQ = this.model.getWorldQuaternion(new THREE.Quaternion());
    for (const H of [this.R, this.L]) {
      if (!H.hand) continue;
      H.upperP = H.upper.position.clone();
      H.upperQ = H.upper.quaternion.clone(); H.foreQ = H.fore.quaternion.clone(); H.handQ = H.hand.quaternion.clone();
      const hq = H.hand.getWorldQuaternion(new THREE.Quaternion());
      const palm = V(0, -1, 0).applyQuaternion(modelQ).applyQuaternion(hq.clone().invert());
      palm.addScaledVector(V(0, 1, 0), -palm.y).normalize();
      H.palmLocal = palm;
      H.rest = new Map();
      for (const b of [...H.fingers.flat(), ...H.thumb]) if (b) H.rest.set(b, b.quaternion.clone());
      // знак сгиба пальцев: кончик должен уходить к ладони
      H.curlSign = this.probeCurl(H, H.fingers[1], hq.clone(), palm);
      H.thumbAxis = this.probeThumb(H, palm);
      H.spreadSign = this.probeSpread(H);
      H.curl = 0.8; H.idx = 0.8;
      // вынос плеча в системе камеры: левое — вперёд и к центру, правое — чуть вперёд
      H.shoulder = H === this.L ? V(0.07, 0.01, -0.17) : V(-0.01, 0.0, -0.06);
    }
    // координаты на кисти для рисунка перчаток: поперёк (+ — сторона большого пальца), вдоль (0 — запястье, 1 — костяшки), сторона ладони (+) / тыла (−)
    this.model.traverse((o) => { if (o.isSkinnedMesh) { gloveCoords(o, [this.R, this.L]); flatHands(o); } });
    // гильза дробовика в левой руке
    const shell = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.0104, 0.0104, 0.058, 14), new THREE.MeshStandardMaterial({ color: 0x8c1d18, roughness: 0.55 }));
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.0112, 0.0112, 0.014, 14), new THREE.MeshStandardMaterial({ color: 0xc8a050, metalness: 1, roughness: 0.3 }));
    base.position.y = -0.03; shell.add(hull, base); shell.visible = false;
    this.shell = shell; scene.add(shell);
    this.drops = [];
  }

  probeCurl(H, chain, handQ, palmLocal) {
    const [b1, b2] = chain; if (!b1 || !b2) return 1;
    const palmW = palmLocal.clone().applyQuaternion(handQ);
    const before = b2.getWorldPosition(V());
    const q0 = b1.quaternion.clone();
    b1.quaternion.multiply(_q.setFromAxisAngle(_x, 0.6)); b1.updateMatrixWorld(true);
    const after = b2.getWorldPosition(V());
    b1.quaternion.copy(q0); b1.updateMatrixWorld(true);
    // также подтянуть дальние фаланги: кончик пальца
    return after.sub(before).dot(palmW) > 0 ? 1 : -1;
  }
  // знак сведения пальцев: поворот указательного вокруг его Z должен приближать его кончик к среднему
  probeSpread(H) {
    const [a1, , a3] = H.fingers[0], m3 = H.fingers[1][2]; if (!a1 || !a3 || !m3) return 1;
    const mid = m3.getWorldPosition(V()), before = a3.getWorldPosition(V()).distanceTo(mid), q0 = a1.quaternion.clone();
    a1.quaternion.multiply(_q.setFromAxisAngle(_v.set(0, 0, 1), 0.2)); a1.updateMatrixWorld(true);
    const after = a3.getWorldPosition(V()).distanceTo(mid);
    a1.quaternion.copy(q0); a1.updateMatrixWorld(true);
    return after < before ? 1 : -1;
  }
  probeThumb(H, palmLocal) {
    const [t1, t2, t3] = H.thumb; if (!t1 || !t3) return { axis: V(1, 0, 0), sign: 1 };
    const handQ = H.hand.getWorldQuaternion(new THREE.Quaternion());
    // большой палец должен уходить к середине ладони (к среднему пальцу) и к ладони
    const mid = H.fingers[1][0].getWorldPosition(V());
    let best = null;
    for (const axis of [V(1, 0, 0), V(0, 0, 1)]) for (const sign of [1, -1]) {
      const q0 = t1.quaternion.clone();
      const before = t3.getWorldPosition(V()).distanceTo(mid);
      t1.quaternion.multiply(_q.setFromAxisAngle(axis, 0.5 * sign)); t1.updateMatrixWorld(true);
      const after = t3.getWorldPosition(V()).distanceTo(mid);
      t1.quaternion.copy(q0); t1.updateMatrixWorld(true);
      const gain = before - after;
      if (!best || gain > best.gain) best = { axis, sign, gain };
    }
    return best;
  }

  setCurl(H, curl, idx, thumb, spread, fc, fa, fr) {
    for (let f = 0; f < 4; f++) {
      // fc — свой сгиб каждого пальца (число или [фаланга 1, 2, 3] в радианах), fa — добавка к сгибу
      const seg = Array.isArray(fc?.[f]) ? fc[f] : null, c = (seg ? 0 : (fc?.[f] ?? (f === 0 ? idx : curl))) + (fa?.[f] || 0);
      const amt = [1.05, 1.25, 0.85];
      H.fingers[f].forEach((b, i) => { if (b) b.quaternion.copy(H.rest.get(b)).multiply(_q.setFromAxisAngle(_x, (seg ? seg[i] : c * amt[i]) * H.curlSign)); });
      // fr — поворот пальца вокруг своей оси (до сгиба): палец сгибается вбок, виден ребром (безымянный и мизинец в горсти)
      if (fr?.[f] && H.fingers[f][0]) { const b = H.fingers[f][0]; b.quaternion.copy(H.rest.get(b)).multiply(_q.setFromAxisAngle(_v.set(0, 1, 0), fr[f] * H.curlSign)).multiply(_q2.setFromAxisAngle(_x, (seg ? seg[0] : c * amt[0]) * H.curlSign)); }
      // сведение пальцев вместе (spread > 0): указательный к среднему, безымянный и мизинец — тоже к нему
      const b1 = H.fingers[f][0];
      // spread — число (все к среднему) или массив по пальцам [указательный, средний, безымянный, мизинец] (+ — к среднему, у среднего — к указательному)
      const sv = Array.isArray(spread) ? spread[f] * [1, -1, -1, -1][f] : (spread || 0) * [1, 0, -1, -1.6][f];
      if (sv && b1) b1.quaternion.multiply(_q.setFromAxisAngle(_v.set(0, 0, 1), sv * H.spreadSign));
    }
    const tc = thumb ?? Math.min(1, curl * 0.9);
    H.thumb.forEach((b, i) => { if (b) b.quaternion.copy(H.rest.get(b)).multiply(_q.setFromAxisAngle(H.thumbAxis.axis, tc * [0.35, 0.45, 0.4][i] * H.thumbAxis.sign)); });
  }

  // Большой палец кончиком в направлении dir (мир): поворот основания пальца
  aimThumb(H, dir, w = 1) {
    const [t1, , t3] = H.thumb; if (!t1 || !t3) return;
    t1.updateMatrixWorld(true);
    const p1 = t1.getWorldPosition(V()), cur = t3.getWorldPosition(V()).sub(p1).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(cur, V().copy(dir).normalize());
    if (w < 1) q.slerp(_tq.identity(), 1 - w);   // частично: плавный переход между хватом покоя и обычным
    const wq = t1.getWorldQuaternion(new THREE.Quaternion());
    const pq = t1.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    t1.quaternion.copy(pq.multiply(q.multiply(wq)));
    t1.updateMatrixWorld(true);
  }

  // Поставить кисть: ладонная точка p, направление к пальцам f, нормаль ладони n (всё в мире)
  placeHand(H, p, f, n, inset, pole) {
    // ориентация кисти
    const y = _v.copy(f).normalize();
    const z = _v2.copy(n).addScaledVector(y, -n.dot(y)).normalize();
    const x = _v3.crossVectors(y, z);
    _m.makeBasis(x, y, z);
    const ly = V(0, 1, 0), lz = H.palmLocal, lx = V().crossVectors(ly, lz);
    _m2.makeBasis(lx, ly, lz).transpose();
    _m.multiply(_m2);
    const qWorld = _qw.setFromRotationMatrix(_m);
    // запястье: от ладонной точки назад вдоль кисти и от ладони
    const wrist = V().copy(p).addScaledVector(y, -inset[0]).addScaledVector(z, -inset[1]);
    // плечо: базовый вынос вперёд/внутрь (как при изготовке к стрельбе), а если не дотягиваемся — ещё к цели
    // каждый кадр от позы привязки: иначе скрут плеча и предплечья накапливается и кисть «сужается»
    H.upper.position.copy(H.upperP); H.upper.quaternion.copy(H.upperQ); H.fore.quaternion.copy(H.foreQ);
    if (H.shoulder && !this.vr) {
      const parentInv = H.upper.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      const cq = this.group.parent ? this.group.parent.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
      H.upper.position.add(H.shoulder.clone().applyQuaternion(cq).applyQuaternion(parentInv).divide(H.upper.parent.getWorldScale(V())));
    }
    H.upper.updateMatrixWorld(true);
    const sh = H.upper.getWorldPosition(V());
    const la = H.upper.getWorldPosition(V()).distanceTo(H.fore.getWorldPosition(V())) + H.fore.getWorldPosition(V()).distanceTo(H.hand.getWorldPosition(V()));
    const dist = sh.distanceTo(wrist), over = dist - la * 0.96;
    if (over > 0) {
      // в VR рука обязана дотянуться до контроллера — плечо может уехать дальше
      const dirW = V().subVectors(wrist, sh).normalize().multiplyScalar(Math.min(over, this.vr ? 0.5 : 0.16));
      const parentInv = H.upper.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      const scl = H.upper.parent.getWorldScale(V());
      dirW.applyQuaternion(parentInv).divide(scl);
      H.upper.position.add(dirW); H.upper.updateMatrixWorld(true);
    }
    solveArm(H.upper, H.fore, H.hand, wrist, pole);
    // поворот кисти — абсолютный в мире
    H.hand.parent.getWorldQuaternion(_q).invert();
    H.hand.quaternion.copy(_q.multiply(qWorld));
    // скрут кисти вокруг оси предплечья (относительно позы привязки) переносим в предплечье:
    // так вращается настоящая рука, а запястье не перекручивается и не сужается
    const ax = _v.copy(H.hand.position).normalize();
    const D = _tq.copy(H.hand.quaternion).multiply(_tq2.copy(H.handQ).invert());
    const d = D.x * ax.x + D.y * ax.y + D.z * ax.z;
    const tw = _tq2.set(ax.x * d, ax.y * d, ax.z * d, D.w);
    if (tw.lengthSq() > 1e-10) {
      tw.normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
      H.fore.quaternion.multiply(_tq.identity().slerp(tw, TWIST));
      H.fore.updateMatrixWorld(true);
      H.hand.parent.getWorldQuaternion(_q).invert();
      H.hand.quaternion.copy(_q.multiply(qWorld));
    }
    H.hand.updateMatrixWorld(true);
  }

  // голые предплечья (для спортивных перчаток): трубка по костям от обреза перчатки к плечу, на обрезе — валик канта,
  // на правом запястье — часы, на левом — два браслета. Всё — сетки с весами ближайших вершин рук (двигаются вместе с ними)
  buildBare() {
    const arm = this.armMesh, sk = arm.skeleton, geo = arm.geometry;
    const P = geo.attributes.position, AG = geo.attributes.aGlove, SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight;
    const bind = arm.bindMatrix, binv = bind.clone().invert();
    const boneM = (b) => new THREE.Matrix4().copy(sk.boneInverses[sk.bones.indexOf(b)]).invert();
    const headOf = (b) => V().setFromMatrixPosition(boneM(b));
    const n = P.count, S = new Float32Array(n * 3), v = V();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(bind); S[i * 3] = v.x; S[i * 3 + 1] = v.y; S[i * 3 + 2] = v.z; }
    const out = { skin: [], gold: [], face: [], white: [] };   // [{pos, idx, col?, w: [si, sw] | null}]
    const skinTone = new THREE.Color('#e3b597'), rimFlag = [];
    for (const H of [this.R, this.L]) {
      if (!H.hand) continue;
      const wr = headOf(H.hand), el = headOf(H.fore), sh = headOf(H.upper), mid = headOf(H.fingers[1][0]);
      const L = mid.distanceTo(wr), ax = mid.clone().sub(wr).normalize();
      const back = H.palmLocal.clone().transformDirection(boneM(H.hand)).negate();
      const e2 = back.addScaledVector(ax, -back.dot(ax)).normalize(), e3 = V().crossVectors(ax, e2).normalize();
      // срез перчатки на обрезе: по углу — внешний радиус
      const NB = 48, prof = new Array(NB).fill(0), cut = wr.clone().addScaledVector(ax, GLOVE_CUT * L);
      const side = [];
      for (let i = 0; i < n; i++) { const dx = S[i * 3] - wr.x, dy = S[i * 3 + 1] - wr.y, dz = S[i * 3 + 2] - wr.z; if (dx * dx + dy * dy + dz * dz < 0.09 && Math.sign(S[i * 3]) === Math.sign(wr.x)) side.push(i); }
      const C0 = V(); let cn = 0;
      for (const i of side) { if (Math.abs(AG.getY(i) - GLOVE_CUT) < 0.02) { C0.add(v.set(S[i * 3], S[i * 3 + 1], S[i * 3 + 2])); cn++; } }
      C0.divideScalar(Math.max(1, cn)); C0.addScaledVector(ax, -C0.clone().sub(cut).dot(ax));
      for (const i of side) {
        if (Math.abs(AG.getY(i) - GLOVE_CUT) > 0.025) continue;
        const d = v.set(S[i * 3], S[i * 3 + 1], S[i * 3 + 2]).sub(C0); d.addScaledVector(ax, -d.dot(ax));
        const th = Math.atan2(d.dot(e3), d.dot(e2)), k = ((Math.round(th / (2 * Math.PI) * NB) % NB) + NB) % NB;
        prof[k] = Math.max(prof[k], d.length());
      }
      for (let it = 0; it < NB; it++) for (let k = 0; k < NB; k++) if (!prof[k]) prof[k] = prof[(k + 1) % NB] || prof[(k + NB - 1) % NB];
      const sm = prof.map((r, k) => (prof[(k + NB - 1) % NB] + 2 * r + prof[(k + 1) % NB]) / 4);
      const profAt = (th) => { const f = ((th / (2 * Math.PI)) * NB % NB + NB) % NB, k0 = Math.floor(f), t = f - k0; return sm[k0] * (1 - t) + sm[(k0 + 1) % NB] * t; };
      const wristR = sm.reduce((a, b) => a + b, 0) / NB;
      // кольцо трубки: центр, радиус от угла
      const NA = 40, ring = (c, r) => { const pts = []; for (let j = 0; j < NA; j++) { const th = j / NA * Math.PI * 2; pts.push(c.clone().addScaledVector(e2, Math.cos(th) * r(th)).addScaledVector(e3, Math.sin(th) * r(th))); } return pts; };
      const ell = (rf) => (th) => { const ry = rf * 0.9, rx = rf * 1.1; return 1 / Math.sqrt((Math.cos(th) / ry) ** 2 + (Math.sin(th) / rx) ** 2); };
      const rings = [], flags = [];
      // предплечье: от обреза к локтю, центр — от центра среза к локтю
      const s0 = cut.clone(), fl = el.distanceTo(s0);
      for (let k = 0; k <= 26; k++) {
        const u = k / 26, c = C0.clone().lerp(el, u);
        const rf = wristR * (0.93 + 0.5 * THREE.MathUtils.smoothstep(u, 0.0, 0.7) - 0.08 * THREE.MathUtils.smoothstep(u, 0.85, 1.0));
        const wP = 1 - THREE.MathUtils.smoothstep(u, 0.0, 0.2), E = ell(rf);
        rings.push(ring(c, (th) => profAt(th) * 0.97 * wP + E(th) * (1 - wP))); flags.push(0);
      }
      // плечо: от локтя к плечевому суставу (не до конца — дальше камера)
      for (let k = 1; k <= 8; k++) { const u = k / 8, c = el.clone().lerp(sh, u * 0.8); rings.push(ring(c, ell(wristR * 1.38 + wristR * 0.12 * u))); flags.push(0); }
      out.skin.push({ ...gridGeo(rings, true), rim: flags, side: H });
      // валик канта: тор вдоль края перчатки
      const rr = Math.max(0.004, wristR * 0.16), tor = [];
      for (let j = 0; j <= NA; j++) {
        const th = j / NA * Math.PI * 2, dir = e2.clone().multiplyScalar(Math.cos(th)).addScaledVector(e3, Math.sin(th));
        const c = C0.clone().addScaledVector(dir, profAt(th) + rr * 0.35).addScaledVector(ax, rr * 0.4), pts = [];
        for (let q = 0; q < 12; q++) { const ph = q / 12 * Math.PI * 2; pts.push(c.clone().addScaledVector(dir, Math.cos(ph) * rr).addScaledVector(ax, Math.sin(ph) * rr * 1.1)); }
        tor.push(pts);
      }
      out.skin.push({ ...gridGeo(tor, true, true), rimAll: true, side: H });
      // браслеты (левая) / часы (правая) — у запястья, чуть выше канта
      const at = (u) => C0.clone().lerp(el, u), rfAt = (u) => wristR * (0.93 + 0.5 * THREE.MathUtils.smoothstep(u, 0.0, 0.7));
      const bandSweep = (u, extra, tubeR, flat) => {
        const c = at(u), E = ell(rfAt(u)), wP = 1 - THREE.MathUtils.smoothstep(u, 0.0, 0.2), R = (th) => profAt(th) * 0.97 * wP + E(th) * (1 - wP), g = [];
        for (let j = 0; j <= NA; j++) {
          const th = j / NA * Math.PI * 2, dir = e2.clone().multiplyScalar(Math.cos(th)).addScaledVector(e3, Math.sin(th)), cc = c.clone().addScaledVector(dir, R(th) + extra), pts = [];
          for (let q = 0; q < 8; q++) { const ph = q / 8 * Math.PI * 2; pts.push(cc.clone().addScaledVector(dir, Math.cos(ph) * tubeR * (flat ? 0.45 : 1)).addScaledVector(ax, Math.sin(ph) * tubeR * (flat ? 2.2 : 1))); }
          g.push(pts);
        }
        return gridGeo(g, true, true);
      };
      if (H === this.L) {
        out.gold.push({ ...bandSweep(0.1, wristR * 0.1, wristR * 0.07), side: H });
        out.gold.push({ ...bandSweep(0.155, wristR * 0.1, wristR * 0.07), side: H });
      } else {
        const u = 0.14, c = at(u), E = ell(rfAt(u)), top = c.clone().addScaledVector(e2, E(0) + wristR * 0.02);
        out.gold.push({ ...bandSweep(u, wristR * 0.06, wristR * 0.09, true), side: H });
        // корпус: ось — наружу (e2)
        const M = new THREE.Matrix4().makeBasis(e3, e2, ax.clone().negate()).setPosition(top);
        const caseG = new THREE.CylinderGeometry(wristR * 0.55, wristR * 0.6, wristR * 0.3, 28).translate(0, wristR * 0.15, 0).applyMatrix4(M);
        const bez = new THREE.TorusGeometry(wristR * 0.52, wristR * 0.07, 8, 28).rotateX(Math.PI / 2).translate(0, wristR * 0.31, 0).applyMatrix4(M);
        const crown = new THREE.CylinderGeometry(wristR * 0.07, wristR * 0.07, wristR * 0.16, 10).rotateZ(Math.PI / 2).translate(wristR * 0.64, wristR * 0.15, 0).applyMatrix4(M);
        const pushA = new THREE.CylinderGeometry(wristR * 0.05, wristR * 0.05, wristR * 0.12, 8).rotateZ(Math.PI / 2).translate(wristR * 0.6, wristR * 0.15, wristR * 0.3).applyMatrix4(M);
        const pushB = new THREE.CylinderGeometry(wristR * 0.05, wristR * 0.05, wristR * 0.12, 8).rotateZ(Math.PI / 2).translate(wristR * 0.6, wristR * 0.15, -wristR * 0.3).applyMatrix4(M);
        for (const g of [caseG, bez, crown, pushA, pushB]) out.gold.push({ ...fromGeo(g), side: H, rigid: top });
        const face = new THREE.CircleGeometry(wristR * 0.47, 28).rotateX(-Math.PI / 2).translate(0, wristR * 0.305, 0).applyMatrix4(M);
        out.face.push({ ...fromGeo(face), side: H, rigid: top });
        const hand1 = new THREE.BoxGeometry(wristR * 0.03, wristR * 0.01, wristR * 0.36).translate(0, wristR * 0.315, wristR * 0.16).rotateY(0.9).applyMatrix4(M);
        const hand2 = new THREE.BoxGeometry(wristR * 0.035, wristR * 0.01, wristR * 0.26).translate(0, wristR * 0.318, wristR * 0.11).rotateY(-1.3).applyMatrix4(M);
        out.white.push({ ...fromGeo(hand1), side: H, rigid: top }, { ...fromGeo(hand2), side: H, rigid: top });
      }
    }
    // веса: от ближайшей вершины рук той же стороны (у жёстких деталей — одна точка на всю деталь)
    const nearest = (p) => { let bi = 0, bd = 1e9; for (let i = 0; i < n; i++) { if (Math.sign(S[i * 3]) !== Math.sign(p.x)) continue; const dx = S[i * 3] - p.x, dy = S[i * 3 + 1] - p.y, dz = S[i * 3 + 2] - p.z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; bi = i; } } return bi; };
    const mk = (list, mat, colorFn) => {
      if (!list.length) return null;
      let nv = 0, ni = 0; for (const g of list) { nv += g.pos.length / 3; ni += g.idx.length; }
      const pos = new Float32Array(nv * 3), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), idx = new Uint32Array(ni), col = colorFn ? new Float32Array(nv * 3) : null;
      let vo = 0, io = 0; const p = V();
      for (const g of list) {
        const cnt = g.pos.length / 3, rj = g.rigid ? nearest(g.rigid) : -1;
        for (let k = 0; k < cnt; k++) {
          p.fromArray(g.pos, k * 3); const j = rj >= 0 ? rj : nearest(p);
          for (let c = 0; c < 4; c++) { si[(vo + k) * 4 + c] = SI.getComponent(j, c); sw[(vo + k) * 4 + c] = SW.getComponent(j, c); }
          p.applyMatrix4(binv); p.toArray(pos, (vo + k) * 3);
          if (col) colorFn(g, k).toArray(col, (vo + k) * 3);
        }
        for (let k = 0; k < g.idx.length; k++) idx[io + k] = g.idx[k] + vo;
        vo += cnt; io += g.idx.length;
      }
      const G = new THREE.BufferGeometry();
      G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      if (col) G.setAttribute('color', new THREE.BufferAttribute(col, 3));
      G.setIndex(new THREE.BufferAttribute(idx, 1)); G.computeVertexNormals();
      const m = new THREE.SkinnedMesh(G, mat); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true;
      m.position.copy(arm.position); m.quaternion.copy(arm.quaternion); m.scale.copy(arm.scale);
      return m;
    };
    const skinMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
    const tone = skinTone.clone().convertSRGBToLinear();
    const skinColor = (g, k) => g.rimAll ? new THREE.Color(1, 1, 1) : tone.clone().multiplyScalar(0.92 + 0.16 * Math.abs(Math.sin(k * 12.9898) * 43758.5453 % 1));
    const group = new THREE.Group(); group.name = 'bare-arms';
    const meshes = [mk(out.skin, skinMat, skinColor), mk(out.gold, new THREE.MeshStandardMaterial({ color: 0xd9a845, metalness: 1, roughness: 0.28 })),
      mk(out.face, new THREE.MeshStandardMaterial({ color: 0x1c4a86, metalness: 0.2, roughness: 0.08, emissive: 0x0a1a33 })), mk(out.white, new THREE.MeshBasicMaterial({ color: 0xf2f2f2 }))].filter(Boolean);
    for (const m of meshes) { arm.parent.add(m); m.updateMatrixWorld(true); m.bind(sk, arm.bindMatrix); }
    // цвет валика — второй цвет перчаток (вершины валика помечены белым, их перекрашиваем)
    const skinMesh = meshes[0], cA = skinMesh.geometry.attributes.color, white = new Float32Array(cA.array);
    this.bare = { meshes, setRim: (c) => { for (let i = 0; i < cA.count; i++) if (white[i * 3] === 1 && white[i * 3 + 1] === 1) cA.setXYZ(i, c.r, c.g, c.b); cA.needsUpdate = true; } };
  }
  setBare(on, rimHex) {
    if (on && !this.bare && this.armMesh) this.buildBare();
    if (!this.bare) return;
    for (const m of this.bare.meshes) m.visible = on;
    if (on && rimHex) this.bare.setRim(new THREE.Color(rimHex));
  }
  // перчатки: рисунок в шейдере или 3D-модель, заранее подогнанная к кисти и привязанная к костям рук (scripts/glove-fit)
  setGloves(id) {
    setGloveUniforms(this.mat, id);
    const gd = GLOVES.find(g => g.id === id);
    this.setBare(gd?.style === 10, gd?.b);
    const want = gd?.model || null;
    if (this.gloveModel === want) return;
    this.gloveModel = want;
    if (this.glove3d) { this.glove3d.parent?.remove(this.glove3d); this.glove3d = null; }
    if (!want || !this.armMesh) return;
    loadGLTF(`assets/gloves/${want}.glb`, 1e6).then((gl) => {
      if (this.gloveModel !== want || !this.armMesh) return;
      let src = null; gl.scene.traverse((o) => { if (o.isMesh && !src) src = o; });
      const names = src.userData.bones || src.parent?.userData?.bones || [];
      const arm = this.armMesh, sk = arm.skeleton, map = names.map(n => Math.max(0, sk.bones.findIndex(b => b.name === n)));
      const geo = src.geometry.clone(), si = geo.attributes.skinIndex;
      const idx = new Uint16Array(si.count * 4);
      for (let i = 0; i < si.count; i++) for (let c = 0; c < 4; c++) idx[i * 4 + c] = map[si.getComponent(i, c)] ?? 0;
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
      const m = new THREE.SkinnedMesh(geo, src.material);
      m.name = 'glove3d'; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true;
      m.position.copy(arm.position); m.quaternion.copy(arm.quaternion); m.scale.copy(arm.scale);
      arm.parent.add(m); m.updateMatrixWorld(true);
      m.bind(sk, arm.bindMatrix);
      if (src.material.map) src.material.map.anisotropy = 4;
      this.glove3d = m;
    }).catch((e) => console.warn('перчатки', e));
  }

  dispose() { this.group.removeFromParent(); this.shell.removeFromParent(); for (const d of this.drops) d.o.removeFromParent(); }
}

// ---------------------------------------------------------------------------
// Контроллер анимаций оружия + постановка рук
// ---------------------------------------------------------------------------
// большой палец (сгиб к ладони): у пистолета оба пальца ложатся вдоль рамки, как в CS
const thumbOf = (t) => t.thumb ?? Math.min(1, t.curl * 0.9);
// бомба: [точка ладони, к пальцам, нормаль ладони, сгиб, указательный, вынос запястья] — в системе модели бомбы
export const C4_HANDS = {
  R: [[0.112, -0.012, 0.045], [-0.3, -0.45, -0.85], [-1, 0, 0], 0.75, 0.7, [0.07, 0.028]],
  L: [[-0.112, -0.012, 0.045], [0.3, -0.45, -0.85], [1, 0, 0], 0.75, 0.7, [0.07, 0.028]],
};
export const PL = { p: [-0.012, 0, 0.005], f: [0.5, 0.55, -0.68], n: [1, 0.05, 0], td: [-0.1, 0, -1] };   // левая рука на пистолете
export const PR = { f: [0, 0.55, -0.83], idx: 1.1, td: [-0.3, 0.1, -1] };   // правая рука: указательный в спусковой скобе, большой вдоль рамки
export const PT = [0, 0];   // сгиб больших пальцев на пистолете (направление задаёт td)
// USP-S (как в CounterFlame): пистолет лежит на двух кистях, обе ниже затвора — сзади видны курок и вся задняя часть рамки.
// p — сдвиг ладонной точки от метки (GripRight / GripLeft), f — к пальцам, n — нормаль ладони, td — большой палец (система оружия);
// arm — плечо и локоть (система камеры). Отладка — window.__ur / window.__ul / window.__garm
export const USPS_R = { p: [0, -0.045, 0], f: [0, 0.55, -0.83], n: [-1, 0, 0], curl: 0.9, idx: 1.1, inset: [0.07, 0.03], thumb: 0, td: [-0.3, 0.1, -1] };
// левый кулак на заднике затвора USP-S при доставании (подобран по кадрам 1.96–2.09 с видео): левее затвора, костяшки ряд вверх-вправо, большой палец за затвором
export const RACK_FIST = { dz: -0.01, off: [-0.07, -0.05, 0.03], f: [-0.15, 0.95, -0.3], n: [0.15, -0.05, -1], curl: 1.15, idx: 1.05, inset: [0.07, 0.03], thumb: 0.6, td: [0.35, 0.25, -1] };
export const USPS_L = { p: [-0.012, -0.045, 0.005], f: [0.5, 0.55, -0.68], n: [1, 0.05, 0], curl: 0.88, idx: 0.85, inset: [0.07, 0.032], thumb: 0, td: [-0.1, 0, -1] };
export class ViewAnim {
  static PT = PT; static PL = PL; static PR = PR;
  constructor(scene, camera, audio) {
    this.scene = scene; this.camera = camera; this.audio = audio;
    this.arms = assets.arms ? new ViewArms(scene) : null;
    if (this.arms) camera.add(this.arms.group);
    this.clip = null; this.t = 0; this.name = ''; this.onEvent = null;
    this.wm = null; this.info = null;
    this.out = { gun: [0, 0, 0, 0, 0, 0] };
    this.lhPrev = null;
  }

  // данные о модели: детали, точки на магазине и затворе (в их собственной системе)
  bind(wm) {
    if (this.wm === wm) return;
    this.wm = wm; this.info = null;
    if (!wm || wm.melee) { this.info = wm ? { melee: true } : null; return; }
    if (wm.c4) { this.info = { c4: true }; return; }   // бомба: руки держат брикет с боков (поза — в pose)
    const body = wm.inner.children[0];
    const gun = body.getObjectByName('Gun') || body;
    const M = {}; body.traverse((o) => { if (o.name.startsWith('M_')) M[o.name.slice(2)] = o; });
    wm.group.updateMatrixWorld(true);
    const P = wm.parts || {};
    const localBox = (o) => {
      if (!o) return null;
      const inv = o.matrixWorld.clone().invert(); const b = new THREE.Box3();
      o.traverse((c) => { if (c.isMesh && c.geometry) { c.geometry.computeBoundingBox(); const bb = c.geometry.boundingBox.clone().applyMatrix4(_m.multiplyMatrices(inv, c.matrixWorld)); b.union(bb); } });
      return b.isEmpty() ? null : b;
    };
    const magBox = localBox(P.Magazine?.o), slideBox = localBox(P.Slide?.o), boltBox = localBox(P.Bolt?.o);
    this.info = { gun, M, P, kind: wm.vkind || KIND[wm.id] || 'ar', magBox, slideBox, boltBox, gunQ: new THREE.Quaternion() };
  }

  play(name, opts = {}) {
    const wm = this.wm; if (!wm || !this.info || this.info.melee || this.info.c4) { this.clip = null; return 0; }
    const kind = this.info.kind;
    let c;
    if (name === 'reload') {
      if (isPistol(kind)) c = pistolReload(opts.empty);
      else if (kind === 'pump') c = shotgunReload(Math.max(1, opts.n || 1), opts.empty);
      else c = kind === 'ak' ? akReload() : rifleReload(kind, opts.empty);
      c.dur = c.dur || opts.dur;
    } else if (name === 'inspect') c = kind === 'ak' ? akInspect() : inspectClip(kind);
    else if (name === 'draw') c = drawClip(kind, opts);
    if (!c) return 0;
    // АК теперь в настоящем размере ближе к камере: смещения старых клипов уменьшаем, чтобы на экране движение было прежним
    if (kind === 'ak' && !c.real) for (const r of c.gun) { r[4] /= 1.45; r[5] /= 1.45; r[6] /= 1.45; }
    this.clip = c; this.name = name; this.t = 0; this.evI = 0; this.dropped = false;
    return c.dur;
  }
  stop(name) { if (!name || this.name === name) { this.clip = null; this.name = ''; } }
  // руки крепятся к камере (ПК) или к «телу» под головой (VR: поворот только по рыску)
  mount(obj, vr) { if (!this.arms) return; obj.add(this.arms.group); this.arms.vr = !!vr; this.arms.group.position.set(0, vr ? -0.08 : 0, vr ? 0.06 : 0); }
  setGloves(id) { this.arms?.setGloves(id); }
  get playing() { return this.clip ? this.name : ''; }
  // вес прежней (ближней) базы оружия в main.js: перезарядка и осмотр подобраны от неё — плавно 0→1 в начале клипа и 1→0 в конце;
  // доставание — сразу к базе покоя
  get clipW() {
    const c = this.clip; if (!c || this.name === 'draw') return 0;
    const t = Math.min(1, this.t), x = Math.min(1, t * c.dur / 0.25, (1 - t) * c.dur / 0.3);
    return x * x * (3 - 2 * x);
  }

  // dt — шаг; возвращает смещение позы оружия (для main.js) — до расстановки рук
  step(dt) {
    const o = this.out.gun; o.fill(0);
    const c = this.clip; if (!c) return o;
    this.t += dt / c.dur;
    const t = Math.min(1, this.t);
    (c.spline ? keyedCR : keyed)(c.gun, t, o);
    while (c.ev && this.evI < c.ev.length && c.ev[this.evI][0] <= t) { this.fire(c.ev[this.evI][1]); this.evI++; }
    if (this.t >= 1) { this.clip = null; this.name = ''; }
    return o;
  }

  fire(ev) {
    const a = this.audio;
    if (a?.foley) a.foley(ev);
    this.onEvent?.(ev);
  }

  // после того как оружие поставлено: детали из клипа и руки по IK
  // vr: { off: объект левого контроллера, twoHand: держит ли цевьё } — только в VR
  pose(dt, visible, vr) {
    const wm = this.wm, I = this.info, A = this.arms;
    if (A) A.group.visible = !!(visible && wm);
    this.updateDrops(dt);
    if (!wm || !I) return;
    const c = this.clip, t = c ? Math.min(1, this.t) : 0;
    // --- детали ---
    if (!I.melee && !I.c4) {
      const P = I.P, tmp = [0, 0, 0, 0, 0];
      if (P.Magazine && c?.mag) {
        keyed(c.mag, t, tmp);
        const m = P.Magazine;
        m.o.visible = tmp[4] > 0.5;
        // качание вокруг переднего верхнего края магазина
        const piv = I.magBox ? V(I.magBox.getCenter(_v).x, I.magBox.max.y, I.magBox.min.z) : V();
        const rq = _q.setFromAxisAngle(_x, tmp[3]);
        const p0 = piv.clone().applyQuaternion(m.q).add(m.p);
        m.o.quaternion.copy(m.q).multiply(rq);
        m.o.position.copy(p0).add(_v.set(tmp[0], tmp[1], tmp[2])).sub(piv.clone().applyQuaternion(m.o.quaternion));
        if (c.drop && !this.dropped && t >= c.drop) { this.dropped = true; this.dropMag(m.o); }
      }
      const part = (name, rows, fn) => { const p = P[name]; if (!p || !rows) return; keyed(rows, t, tmp); fn(p, tmp[0]); };
      if (c) {
        part('ChargingHandle', c.ch, (p, v) => { p.o.position.set(p.p.x, p.p.y, p.p.z + v); });
        // USP-S: затвор, курок, ствол с глушителем и рычаг задержки — вместе (c.catch — рычаг задержки 0..1)
        if (I.kind === 'usps') { if (c.slide) uspsMech(P, keyed(c.slide, t, tmp)[0], c.catch ? keyed(c.catch, t, [0])[0] : 0, 9); }
        else part('Slide', c.slide, (p, v) => { p.o.position.set(p.p.x, p.p.y, p.p.z + 0.024 * v); });
        part('Pump', c.pump, (p, v) => { p.o.position.set(p.p.x, p.p.y, p.p.z + 0.085 * v); });
        if (P.Bolt && (c.bolt || c.boltRot)) {
          const r = c.boltRot ? keyed(c.boltRot, t, [0])[0] : 0, s = c.bolt ? keyed(c.bolt, t, [0])[0] : 0;
          P.Bolt.o.position.set(P.Bolt.p.x, P.Bolt.p.y, P.Bolt.p.z + 0.1 * s);
          P.Bolt.o.quaternion.copy(P.Bolt.q).multiply(_q.setFromAxisAngle(_v.set(0, 0, 1), -1.1 * r));
        }
      }
    }
    wm.group.updateMatrixWorld(true);
    if (!A || !A.ok || !A.group.visible) { A && (A.shell.visible = false); return; }
    A.group.updateMatrixWorld(true);
    const cam = vr ? A.group.parent : this.camera;
    const poleR = cam.localToWorld(V(0.75, -0.9, 0.25)), poleL = cam.localToWorld(V(-0.75, -0.9, 0.1));
    // VR: свободная левая рука сжимает контроллер
    const offT = vr ? this.ctrlTarget(vr.off) : null;
    if (I.c4) { this.poseC4(wm, poleR, poleL, offT); A.shell.visible = false; return; }
    if (I.melee) {
      const k = wm.gripMarkerR;
      if (k) {
        const p = k.getWorldPosition(V()); const q = k.getWorldQuaternion(new THREE.Quaternion());
        if (wm.k?.handQ) q.multiply(wm.k.handQ);   // осмотр: кисть повёрнута относительно ножа
        if (window.__hroll) q.multiply(_qHI2.setFromAxisAngle(handDir(wm.k), window.__hroll));   // отладка: крен кисти вокруг оси пальцев
        if (window.__hyaw) q.multiply(_qHI2.setFromAxisAngle(V(0, 0.15, -1).normalize(), window.__hyaw));   // отладка: поворот кисти в плоскости ладони
        if (window.__hpitch) q.multiply(_qHI2.setFromAxisAngle(V().crossVectors(handDir(wm.k), V(0, 0.15, -1).normalize()).normalize(), window.__hpitch));   // отладка: наклон пальцев к камере / от неё
        // покой: кулак довёрнут вокруг оси кисти — лежит ровно, тыльной стороной вверх, костяшки по горизонтали, как в CS2; в анимациях поворот уходит с весом handW
        // (только на экране: в VR кисть повторяет контроллер)
        const hqi = vr ? null : window.__hqi ? _qHI.setFromEuler(_eHI.set(...window.__hqi)) : wm.k?.hqIdle;
        if (hqi && (wm.k?.handW ?? 1) > 0) q.multiply(_qHI2.identity().slerp(hqi, wm.k?.handW ?? 1));
        const fR = handDir(wm.k).applyQuaternion(q), nR = V(0, 0.15, -1).normalize().applyQuaternion(q);
        this._fR = fR; this._nR = nR;   // оси кисти — для сдвига кольца керамбита
        // осмотр: плечо правой руки вынесено вправо; в удержании рука согнута — плечо и локоть едут за запястьем
        // (запястье — как в placeHand: от точки хвата назад вдоль кисти и от ладони)
        const shR = A.R.shoulder, shW = window.__rsh ? 1 : (wm.k?.ringW ?? 0), shI = window.__rsh ? null : wm.k?.shIdle, hw = wm.k?.handW ?? 1;
        const dW = !vr && shW > 0 && (wm.k?.armBend ?? 0) > 0 ? cam.worldToLocal(V().copy(p).addScaledVector(fR, -0.068).addScaledVector(V().copy(nR).addScaledVector(fR, -nR.dot(fR)).normalize(), -0.03)).sub(V(...INSP_W)) : null;
        // в покое плечо правее (shIdle): предплечье идёт к кулаку справа, почти горизонтально
        if (shR && shI && hw > 0) A.R.shoulder = shR.clone().lerp(V(...shI), hw);
        if (shR && shW > 0) A.R.shoulder = A.R.shoulder.clone().lerp(window.__rsh ? V(...window.__rsh) : inspMix(INSP_SH0, INSP_SH, wm.k, dW), shW);
        // хват как у пистолетной рукояти: рукоять вдоль +X (к клинку), ладонь сбоку (справа), пальцы обхватывают снизу со стороны лезвия
        this.applyTarget(A.R, { p, f: fR, n: nR, curl: wm.k?.curl ?? 0.92, idx: window.__ridx ?? wm.k?.fIdx ?? (wm.k?.curl ?? 0.92) * (0.89 + ((wm.k?.idxIdle ?? 0.89) - 0.89) * (wm.k?.handW ?? 1)), inset: [0.068, 0.03], fa: window.__rfa || RIGHT_FA, spread: window.__rsp ?? wm.k?.fSpread, fc: window.__rfc ?? wm.k?.fCurls, fr: window.__rfr ?? wm.k?.fRoll,
          // большой палец под рукоятью: виден только его край (направление — в системе рукояти)
          ...(window.__rt || wm.k?.thumbDir ? { td: thumbAim(wm.k, window.__rt).applyQuaternion(q), tw: window.__rt ? 1 : Math.min(1, (wm.k.handW ?? 1) + (wm.k.thumbHW ?? 0)),
            thumb: window.__rt?.[1] ?? (wm.k.thumbCurl ?? 0.5) * (wm.k.handW ?? 1) + (wm.k.thumbK ?? Math.min(1, (wm.k?.curl ?? 0.92) * 0.9)) * (1 - (wm.k.handW ?? 1)) } : {}) }, vr ? poleR : cam.localToWorld(V(...(window.__rpole || inspPole(wm.k, dW)))));
        A.R.shoulder = shR;
      }
      // осмотр керамбита: кольцо надето на указательный палец — центр кольца (начало узла вращения) ставим на основную фалангу
      const kr = wm.k, f1 = A.R.fingers?.[0];
      if (kr?.ringW > 0 && kr.spin && f1?.[0] && f1[1]) {
        f1[1].updateWorldMatrix(true, false);
        // больше 1 — кольцо выше среднего сустава, на средней фаланге
        const ra = window.__ringAt ?? kr.ringAt ?? RING_AT, j = ra > 1 && f1[2] ? 1 : 0;
        const rp = f1[j].getWorldPosition(V()).lerp(f1[j + 1].getWorldPosition(V()), ra - j);
        // сдвиг кольца от оси пальца [вдоль пальцев, вбок к большому пальцу, от ладони], м: палец проходит у края кольца, отверстие видно сбоку
        const ro = window.__ro ?? kr.ringOfs;
        if (ro && this._fR) rp.addScaledVector(this._fR, ro[0]).addScaledVector(V().crossVectors(this._nR, this._fR).normalize(), ro[1]).addScaledVector(this._nR, ro[2]);
        kr.spin.position.lerp(kr.spin.parent.worldToLocal(rp), kr.ringW);
      }
      // левая рука для вида, как в CS2: лежит внизу слева тыльной стороной вверх, пальцы вместе вперёд-вправо, чуть покачивается
      // при ударе и осмотре (и в начале доставания) она быстро уходит вниз за экран, потом плавно возвращается снизу
      const kk = wm.k, hide = kk && (kk.attack >= 0 || kk.inspect >= 0 || kk.draw < 0.72);
      const LD = this.lhDrop = Math.min(1, Math.max(0, (this.lhDrop ?? 1) + (hide ? dt / 0.09 : -dt / 0.2)));
      const e = LD * LD * (3 - 2 * LD);
      const lh = window.__lh || LEFT_GUARD, bob = Math.sin(performance.now() / 1000 * 1.6) * 0.003;
      const bx = wm.bobX || 0, by = wm.bobY || 0;
      const lT = offT || this.camTarget([lh[0][0] + bx - 0.05 * e, lh[0][1] + bob + by - 0.3 * e, lh[0][2] + 0.06 * e], lh[1], lh[2], lh[3]);
      if (!offT && lh[4]) { lT.td = V(...lh[4]).normalize().applyQuaternion(this.camera.getWorldQuaternion(new THREE.Quaternion())); lT.thumb = lh[5] ?? 0.6; lT.spread = lh[6] || 0; lT.fc = lh[7]; }
      // локоть и плечо левой руки с ножом: предплечье полого уходит влево-вниз и продолжает линию кисти, как в CS2
      const shL = A.L.shoulder;
      if (!offT) A.L.shoulder = V(...(window.__lsh || LEFT_SH));
      this.applyTarget(A.L, lT, offT ? poleL : cam.localToWorld(V(...(window.__lpole || LEFT_POLE))));
      A.L.shoulder = shL;
      A.shell.visible = false;
      return;
    }
    const rhK = c ? keyedTarget(c.rh, t) : { a: 'grip', b: 'grip', u: 0 };
    let lhK = c ? keyedTarget(c.lh, t) : { a: 'grip', b: 'grip', u: 0 };
    // правая рука на болте после выстрела снайперки (болт двигает animateWeapon)
    let rhT = this.blend(this.targetR(rhK.a), this.targetR(rhK.b), rhK.u);
    if (I.kind === 'bolt' && !c && I.P.Bolt) {
      const ang = 2 * Math.acos(Math.min(1, Math.abs(I.P.Bolt.q.clone().invert().multiply(I.P.Bolt.o.quaternion).w)));
      const w = Math.min(1, ang / 0.5);
      if (w > 0.001) rhT = this.blend(rhT, this.targetR('bolt'), w);
    }
    const lhT = vr && !vr.twoHand ? offT : this.blend(this.targetL(lhK.a), this.targetL(lhK.b), lhK.u);
    // плечо и направление локтя у оружия (ARM: { L: { sh, pole }, R: {...} } в системе камеры), отладка — window.__garm
    // действует, пока кисть на хвате (с магазином, у кармана и т. п. — обычные плечо и локоть)
    // у некоторых целей своё плечо и локоть (левая кисть у рукоятки затвора — CH_POSE[…].arm)
    const arm = vr ? null : window.__garm || ARM[I.kind], shL0 = A.L.shoulder, shR0 = A.R.shoulder;
    const armOf = (side, name) => name === 'grip' ? arm?.[side] : vr || side !== 'L' ? null : OPEN_K[name] ? (window.__open || OPEN_L).arm
      : name === 'cradle' ? (window.__cradle || CRADLE_L[I.kind] || CRADLE_L.ak).arm : CH_POSE[name] ? (window['__' + name] || CH_POSE[name][I.kind])?.arm : null;
    const armSet = (H, side, k, sh0, pole0) => {
      const a = armOf(side, k.a), b = armOf(side, k.b), wa = a ? 1 - k.u : 0, wb = b ? k.u : 0;
      if (wa + wb <= 0) return pole0;
      const s0 = sh0 || V(), sh = s0.clone().multiplyScalar(1 - wa - wb), pl = pole0.clone().multiplyScalar(1 - wa - wb);
      for (const [x, w] of [[a, wa], [b, wb]]) if (w > 0) {
        sh.addScaledVector(x.sh ? V(...x.sh) : s0, w);
        pl.addScaledVector(x.pole ? cam.localToWorld(V(...x.pole)) : pole0, w);
      }
      H.shoulder = sh;
      return pl;
    };
    const pR = armSet(A.R, 'R', rhK, shR0, poleR), pL = armSet(A.L, 'L', lhK, shL0, poleL);
    // оружие в покое дальше от лица, чем база, под которую подобраны плечи (wm.vmShift, main.js): плечи едут вместе с ним
    const vs = !vr && wm.vmShift;
    if (vs) for (const H of [A.R, A.L]) H.shoulder = (H.shoulder || V()).clone().add(vs);
    this.applyTarget(A.R, rhT, pR);
    this.applyTarget(A.L, lhT, pL);
    A.L.shoulder = shL0; A.R.shoulder = shR0;
    this._dbg = { rhT, lhT };
    // гильза в левой руке
    const sh = c?.shell ? keyed(c.shell, t, [0])[0] > 0.5 : false;
    A.shell.visible = sh;
    if (sh) {
      const gq = I.gun.getWorldQuaternion(_q2);
      A.shell.quaternion.copy(gq).multiply(_q.setFromAxisAngle(_x, -Math.PI / 2 - 0.2));
      A.shell.position.copy(lhT.p).add(V(0.0, 0.012, -0.01).applyQuaternion(gq));
    }
  }

  // бомба в руках: ладони на боковых гранях брикета, пальцы уходят под него; при закладке правая кисть над клавиатурой
  // (wm.plant 0…1 — из bomb.js, wm.press — номер нажимаемой клавиши или -1)
  poseC4(wm, poleR, poleL, offT) {
    const g = wm.model, q = g.getWorldQuaternion(new THREE.Quaternion());
    const T = (p, f, n, curl, idx, inset) => ({ p: g.localToWorld(V(...p)), f: V(...f).normalize().applyQuaternion(q), n: V(...n).normalize().applyQuaternion(q), curl, idx: idx ?? curl, inset });
    const C = window.__c4h || C4_HANDS, pl = wm.plant || 0;
    let rT = T(...C.R), lT = offT || T(...C.L);   // в VR левая кисть — на своём контроллере
    if (pl > 0) {
      const key = wm.press >= 0 ? g.userData.keys[wm.press] : null;
      const kp = key ? key.position.clone() : V(0, 0.05, 0.02);
      const tap = this.blend(rT, T([kp.x + 0.004, kp.y + 0.032, kp.z + 0.058], [-0.1, -0.55, -1], [0, -1, 0.35], 1.25, 0.25, [0.07, 0.03]), pl);
      rT = tap; rT.idx = 0.25 + (1 - pl) * (C.R[3] - 0.25);
    }
    this.applyTarget(this.arms.R, rT, poleR);
    this.applyTarget(this.arms.L, lT, poleL);
  }

  applyTarget(H, T, pole) {
    this.arms.setCurl(H, T.curl, T.idx ?? T.curl, T.thumb, T.spread, T.fc, T.fa, T.fr);
    this.arms.placeHand(H, T.p, T.f, T.n, T.inset || [0.075, 0.032], pole);
    if (T.td && (T.tw ?? 1) > 0.001) this.arms.aimThumb(H, T.td, T.tw ?? 1);
  }

  blend(a, b, u) {
    if (u <= 0) return a; if (u >= 1) return b;
    return {
      p: a.p.clone().lerp(b.p, u), f: a.f.clone().lerp(b.f, u).normalize(), n: a.n.clone().lerp(b.n, u).normalize(),
      thumb: thumbOf(a) + (thumbOf(b) - thumbOf(a)) * u,
      td: a.td && b.td ? a.td.clone().lerp(b.td, u).normalize() : (u < 0.5 ? a.td : b.td),
      curl: a.curl + (b.curl - a.curl) * u, idx: (a.idx ?? a.curl) + ((b.idx ?? b.curl) - (a.idx ?? a.curl)) * u,
      inset: [(a.inset?.[0] ?? 0.075) * (1 - u) + (b.inset?.[0] ?? 0.075) * u, (a.inset?.[1] ?? 0.032) * (1 - u) + (b.inset?.[1] ?? 0.032) * u],
      // свой сгиб пальцев (сведение, сгиб по фалангам, поворот) — плавно к общему хвату другой цели
      spread: mixF(sprA(a.spread), sprA(b.spread), u), fc: mixF(a.fc, b.fc, u, a.curl, b.curl, a.idx, b.idx), fr: mixF(a.fr, b.fr, u),
    };
  }

  // цель в системе оружия (Godot: +X вправо, +Y вверх, -Z вперёд)
  gunTarget(p, f, n, curl, idx, inset, thumb, td) {
    const g = this.info.gun, q = g.getWorldQuaternion(new THREE.Quaternion());
    return { p: g.localToWorld(V(...p)), f: V(...f).normalize().applyQuaternion(q), n: V(...n).normalize().applyQuaternion(q), curl, idx, inset, thumb, td: td ? V(...td).normalize().applyQuaternion(q) : null };
  }
  // ладонь на контроллере (grip-пространство WebXR: -Z вдоль пальцев, ладонь левой руки смотрит в +X)
  ctrlTarget(o) {
    const q = o.getWorldQuaternion(new THREE.Quaternion());
    return { p: o.localToWorld(V(-0.01, -0.01, 0.03)), f: V(0, 0.35, -1).normalize().applyQuaternion(q), n: V(1, 0, 0).applyQuaternion(q), curl: 0.85, idx: 0.55, inset: [0.07, 0.03] };
  }
  camTarget(p, f, n, curl) {
    const q = this.camera.getWorldQuaternion(new THREE.Quaternion());
    return { p: this.camera.localToWorld(V(...p)), f: V(...f).normalize().applyQuaternion(q), n: V(...n).normalize().applyQuaternion(q), curl, idx: curl };
  }
  markerPos(name, fallback) {
    const m = this.info.M[name];
    if (!m) return fallback;
    const g = this.info.gun;
    return g.worldToLocal(m.getWorldPosition(V())).toArray();
  }
  partPos(name, local) {
    const p = this.info.P[name]; if (!p) return null;
    return this.info.gun.worldToLocal(p.o.localToWorld(V(...local))).toArray();
  }

  targetR(name) {
    const I = this.info;
    if (name === 'low') {
      // кисть ниже рукояти (за нижним краем экрана), пока автомат перевёрнут при перезарядке — в видео правой руки почти не видно
      const T = this.targetR('grip');
      T.p.add(V(0, -0.075, 0.02).applyQuaternion(this.camera.getWorldQuaternion(new THREE.Quaternion())));
      return T;
    }
    if (name === 'bolt' && I.P.Bolt && I.boltBox) {
      const b = I.boltBox;
      const p = this.info.gun.worldToLocal(I.P.Bolt.o.localToWorld(V(b.max.x - 0.006, b.getCenter(_v).y, b.max.z - 0.01)));
      return this.gunTarget(p.toArray(), [-0.25, 0.75, -0.6], [-0.75, -0.55, 0], 0.55, 0.5, [0.075, 0.02]);
    }
    const p = this.markerPos('GripRight', [0, -0.12, 0.1]);
    if (I.kind === 'usps') {
      const g = window.__ur || USPS_R, T = this.gunTarget([p[0] + g.p[0], p[1] + g.p[1], p[2] + g.p[2]], g.f, g.n, g.curl, g.idx, g.inset, g.thumb, g.td);
      T.fc = g.fc; T.spread = g.spread; T.fr = g.fr; return T;
    }
    if (isPistol(I.kind)) return this.gunTarget(p, PR.f, [-1, 0, 0], 0.9, PR.idx, [0.07, 0.03], PT[0], PR.td);
    const g = window.__rg || GRIP_R[I.kind];   // своя постановка правой кисти (отладка — window.__rg)
    const fw = g?.pFar && !this.arms?.vr ? this.wm?.vmFar || 0 : 0, pf = (i) => (g.p?.[i] || 0) + (fw ? g.pFar[i] * fw : 0);
    if (g) { const T = this.gunTarget([p[0] + pf(0), p[1] + pf(1), p[2] + pf(2)], g.f || [0, 0.62, -0.78], g.n || [-1, 0, -0.05], g.curl ?? 0.88, g.idx ?? 0.42, g.inset || [0.072, 0.03], g.thumb, g.td); T.fc = g.fc; T.spread = g.spread; return T; }
    return this.gunTarget(p, [0, 0.62, -0.78], [-1, 0, -0.05], 0.88, 0.42, [0.072, 0.03]);
  }

  targetL(name) {
    const I = this.info, kind = I.kind;
    const pump = I.P.Pump ? I.P.Pump.o.position.z - I.P.Pump.p.z : 0;
    switch (name) {
      case 'pocket': return this.camTarget([-0.22, -0.62, -0.12], [0.1, 1, -0.4], [1, 0, 0], 0.7);
      case 'open': case 'open2': case 'open3': case 'open4': {
        // кисть держит автомат: всё в системе оружия (OPEN_L), ключи OPEN_K — сгиб пальцев и малые сдвиги/повороты
        const o = window.__open || OPEN_L, d = (window.__openK || OPEN_K)[name] || {};
        const r = d.rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...d.rot)) : null;
        const dir = (v) => { const x = V(...v).normalize(); if (r) x.applyQuaternion(r); return x.toArray(); };
        const p = d.dp ? o.p.map((x, i) => x + d.dp[i]) : o.p;
        const T = this.gunTarget(p, dir(d.f || o.f), dir(d.n || o.n), d.curl ?? 0.3, d.idx ?? 0.25, d.inset || o.inset, d.thumb ?? o.thumb, dir(d.td || o.td));
        T.spread = d.spread ?? o.spread; T.fc = d.fc ?? o.fc;
        return T;
      }
      case 'cradle': {
        const c = window.__cradle || CRADLE_L[kind] || CRADLE_L.ak;
        const T = this.gunTarget(c.p, c.f, c.n, c.curl, c.idx, c.inset, c.thumb, c.td); T.spread = c.spread; T.fc = c.fc;
        return T;
      }
      case 'mag': case 'tap': {
        const m = I.P.Magazine, b = I.magBox;
        if (!m || !b) break;
        const tap = name === 'tap';
        const lp = tap ? V(b.getCenter(_v).x, b.min.y - 0.02, b.getCenter(_v3).z) : V(b.min.x - 0.005, b.min.y * 0.4 + b.max.y * 0.6, b.getCenter(_v2).z);
        const g = I.gun, pw = m.o.localToWorld(lp.clone());
        const qm = m.o.getWorldQuaternion(new THREE.Quaternion());
        const f = tap ? V(0.3, 0.2, -0.9) : V(0.15, 0.95, -0.25), n = tap ? V(0, 1, 0) : V(1, 0, 0);
        return { p: pw, f: f.normalize().applyQuaternion(qm), n: n.normalize().applyQuaternion(qm), curl: tap ? 0.25 : 0.72, idx: tap ? 0.2 : 0.65, inset: tap ? [0.07, 0.02] : [0.06, 0.028] };
      }
      case 'catch': {
        const b = I.magBox, m = I.P.Magazine;
        const p = m && b ? I.gun.worldToLocal(m.o.localToWorld(V(b.min.x - 0.012, b.max.y + 0.02, b.min.z + 0.01))).toArray() : [-0.03, -0.05, 0];
        return this.gunTarget(p, [0.2, 0.75, -0.6], [1, 0, 0], 0.2, 0.15, [0.07, 0.02]);
      }
      case 'ch': {
        const p = this.partPos('ChargingHandle', [0, 0, 0]) || this.markerPos('ChargingHandle', [0, -0.03, 0.04]);
        return this.gunTarget([p[0] - 0.015, p[1] + 0.03, p[2] + 0.03], [0.85, -0.15, -0.5], [0, -1, 0], 0.6, 0.55, [0.07, 0.025]);
      }
      case 'chR': {
        const p = this.markerPos('ChargingHandle', [0.04, -0.035, 0]);
        const d = I.P.ChargingHandle ? I.P.ChargingHandle.o.position.z - I.P.ChargingHandle.p.z : 0;
        // рука заходит снизу под ствольную коробку и пальцами цепляет рукоятку справа (тянет назад)
        return this.gunTarget([p[0] + 0.01, p[1] - 0.012, p[2] + d - 0.012], [0.75, 0.6, -0.1], [0.05, 0.15, 1], 0.7, 0.65, [0.065, 0.02]);
      }
      case 'chTop': case 'chOver': {
        // АК (как в видео): рука через верх ствольной коробки, кулак на рукоятке затвора (автомат при этом повёрнут правым боком вверх)
        const c = window['__' + name] || CH_POSE[name][kind] || CH_POSE[name].ak;
        const p = this.markerPos('ChargingHandle', [0.04, -0.035, 0]);
        const d = I.P.ChargingHandle ? I.P.ChargingHandle.o.position.z - I.P.ChargingHandle.p.z : 0;
        const T = this.gunTarget([p[0] + c.p[0], p[1] + c.p[1], p[2] + d + c.p[2]], c.f, c.n, c.curl, c.idx, c.inset, c.thumb, c.td);
        if (c.fc) T.fc = c.fc;
        return T;
      }
      case 'chL': {
        const p = this.markerPos('ChargingHandle', [-0.03, -0.05, -0.16]);
        const d = I.P.ChargingHandle ? I.P.ChargingHandle.o.position.z - I.P.ChargingHandle.p.z : 0;
        return this.gunTarget([p[0] - 0.012, p[1] + 0.005, p[2] + d], [0.35, 0.35, -0.85], [1, 0.1, 0], 0.6, 0.55, [0.07, 0.025]);
      }
      case 'rackFist': {
        // USP-S при доставании (как в видео): кулак тыльной стороной к камере, костяшки поперёк затвора, предплечье снизу —
        // кисть держит задник затвора и тянет его; точка — от затвора (едет с ним), направления — в системе камеры (отладка — window.__rf)
        const c = window.__rf || RACK_FIST, s = I.slideBox, sl = I.P.Slide;
        const pw = sl && s ? sl.o.localToWorld(V(s.getCenter(_v).x, s.max.y, s.max.z + c.dz)) : I.gun.localToWorld(V(0, 0, 0.02));
        const q = this.camera.getWorldQuaternion(new THREE.Quaternion());
        pw.add(V(...c.off).applyQuaternion(q));
        const T = { p: pw, f: V(...c.f).normalize().applyQuaternion(q), n: V(...c.n).normalize().applyQuaternion(q), curl: c.curl, idx: c.idx, inset: c.inset, thumb: c.thumb, td: c.td ? V(...c.td).normalize().applyQuaternion(q) : null };
        if (c.fc) T.fc = c.fc; if (c.spread != null) T.spread = c.spread;
        return T;
      }
      case 'slide': {
        const s = I.slideBox, sl = I.P.Slide;
        const p = sl && s ? I.gun.worldToLocal(sl.o.localToWorld(V(s.getCenter(_v).x, s.max.y, s.max.z - 0.03))).toArray() : [0, 0, 0.05];
        return this.gunTarget([p[0], p[1] + 0.012, p[2]], [0.9, -0.3, 0.25], [0, -1, 0], 0.62, 0.62, [0.07, 0.022]);
      }
      case 'port': case 'portIn': {
        const e = this.markerPos('Ejection', [0.015, -0.03, -0.04]);
        const pin = name === 'portIn' ? -0.035 : 0.02;
        return this.gunTarget([-0.005, e[1] - 0.05, e[2] + pin], [0.2, 0.55, -0.8], [0.1, 1, 0], 0.5, 0.35, [0.06, 0.03]);
      }
    }
    // опорная рука: цевьё/хват (у дробовика — едет с цевьём)
    const p = this.markerPos('GripLeft', [0, -0.07, -0.25]);
    p[2] += pump;
    if (kind === 'usps') {
      const g = window.__ul || USPS_L, T = this.gunTarget([p[0] + g.p[0], p[1] + g.p[1], p[2] + g.p[2]], g.f, g.n, g.curl, g.idx, g.inset, g.thumb, g.td);
      T.fc = g.fc; T.spread = g.spread; T.fr = g.fr; return T;
    }
    if (isPistol(kind)) { const L = PL; return this.gunTarget([p[0] + L.p[0], p[1] + L.p[1], p[2] + L.p[2]], L.f, L.n, 0.88, 0.85, [0.07, 0.032], PT[1], L.td); }
    // своя постановка кисти у оружия (GRIP_L), отладка — window.__lg
    const g = window.__lg || GRIP_L[kind];
    if (g) { const T = this.gunTarget([p[0] + g.p[0], p[1] + g.p[1], p[2] + g.p[2]], g.f, g.n, g.curl, g.idx, g.inset, g.thumb, g.td); T.spread = g.spread; T.fc = g.fc; T.fr = g.fr; return T; }
    return this.gunTarget(p, [0.72, 0.32, -0.62], [0.12, 1, 0.05], 0.78, 0.7, [0.07, 0.034]);
  }

  // старый магазин выпадает и падает (копия в мире)
  dropMag(o) {
    const c = o.clone(true); c.traverse((x) => x.layers.set(0)); // выпавший магазин — уже часть мира
    o.updateMatrixWorld(true);
    c.matrixAutoUpdate = true; c.visible = true;
    o.matrixWorld.decompose(c.position, c.quaternion, c.scale);
    this.scene.add(c);
    const g = this.info.gun.getWorldQuaternion(new THREE.Quaternion()), v = V(-0.25, -1.2, 0.1).applyQuaternion(g);
    // оружие рисуется отдельным проходом (свой угол обзора, в левой руке — зеркально): main.js переносит магазин
    // в мир так, чтобы на экране он остался там же и того же размера
    this.toWorld?.(c, v);
    this.arms?.drops.push({ o: c, v, w: V(Math.random() - 0.5, 0, 2.5), life: 1.4 });
  }
  updateDrops(dt) {
    const D = this.arms?.drops; if (!D) return;
    for (let i = D.length - 1; i >= 0; i--) {
      const d = D[i]; d.life -= dt; d.v.y -= 9.8 * dt;
      d.o.position.addScaledVector(d.v, dt);
      d.o.rotateX(d.w.z * dt); d.o.rotateZ(d.w.x * dt);
      if (d.life <= 0) { d.o.removeFromParent(); D.splice(i, 1); }
    }
  }
}
