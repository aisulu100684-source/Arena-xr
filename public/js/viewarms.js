// Руки от первого лица и анимации оружия: доставание, перезарядка, осмотр.
// Руки — CC0-модель (перчатки, рукава, часы) на том же скелете, что и солдаты.
// Готовых свободных анимаций от первого лица для этих стволов нет, поэтому все клипы
// написаны здесь ключевыми кадрами, а руки ставятся на оружие через IK: кисть берёт
// настоящий магазин, рукоятку затвора, цевьё, затвор пистолета или болт винтовки.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { assets, loadGLTF } from './assets.js?v=202701020522';
import { makeSoldierMaterial, setGloveUniforms, setStdGloveTextures, GLOVES, GLOVE_CUT } from './charmat.js?v=202701020522';
import { solveArm } from './avatar.js?v=202701020522';
import { Inert } from './smooth.js?v=202701020522';
import { nadeHands, nadeAttach } from './nadeview.js?v=202701020522';
import { deagleDraw, deagleReload, deagleInspect, DGL_R, DGL_RS, DGL_L, DGL_HAND, DGL_PIV } from './deagle.js?v=202701020522';
import { IS_MOBILE } from './settings.js?v=202701020522';
import { uspsMech, deagleMech } from './weapons.js?v=202701020522';

const STD_VER = 1;   // версия файлов std_* стандартных перчаток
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
  knuckleShell(geo, id, Q, M, NB);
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
// Кулак как в CS2: тыл кисти и основания пальцев — одна гладкая поверхность. Верх накладок на костяшках срезается до неё, провалы между
// пальцами поднимаются (щель остаётся тонкой складкой). KSH — высота поверхности по длине кисти: [вдоль, c0, c1, c2], z = c0 + c1·a + c2·a²
const KSH = [[0.5, -0.142, 0.03, 1], [0.62, -0.124, 0.04, 0.8], [0.75, -0.108, 0.035, 0.62], [0.87, -0.09, 0.03, 0.48], [0.98, -0.066, 0.02, 0.5], [1.1, -0.052, 0.01, 0.38], [1.3, -0.05, 0.01, 0.18], [1.6, -0.045, 0.01, 0.12]];
const KDIP = 0.03, KFILL = 0.5;   // глубина мягких ложбинок между костяшками и насколько подняты щели
function knuckleShell(geo, id, Q, M, NB) {
  const AG = geo.attributes.aGlove, A2 = geo.attributes.aGlove2, pos = geo.attributes.position, n = pos.count, u = M.length, ss = THREE.MathUtils.smoothstep;
  // направление «от ладони к тылу» в координатах сетки — для каждой кисти своё: по вершинам (позиция ~ линейна по координатам кисти)
  for (const side of [-1, 1]) {
    const S = new Float64Array(16), rhs = [new Float64Array(4), new Float64Array(4), new Float64Array(4)], list = [];
    for (let i = 0; i < n; i++) {
      if (AG.getW(i) < 0.5 || Math.sign(pos.getX(i)) !== side) continue; list.push(i);
      const r = [AG.getX(i), AG.getY(i), AG.getZ(i), 1], P = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      for (let a = 0; a < 4; a++) { for (let b = 0; b < 4; b++) S[a * 4 + b] += r[a] * r[b]; for (let c = 0; c < 3; c++) rhs[c][a] += r[a] * P[c]; }
    }
    if (!list.length) continue;
    const inv = new THREE.Matrix4().fromArray(S).invert().elements, J = rhs.map(h => [0, 1, 2, 3].map(a => inv[a] * h[0] + inv[a + 4] * h[1] + inv[a + 8] * h[2] + inv[a + 12] * h[3]));
    const back = new THREE.Matrix4().set(...J[0], ...J[1], ...J[2], 0, 0, 0, 1), fwd = back.clone().invert(), v = V(), done = new Set();
    for (const i of list) {
      const j = id[i]; if (done.has(j)) continue; done.add(j);
      if (A2.getX(i) > 0.3) continue;
      v.set(Q[j * 3], Q[j * 3 + 1], Q[j * 3 + 2]).applyMatrix4(fwd);
      const a = v.x, b = v.y, w = ss(b, 0.5, 0.68); if (w <= 0 || b > 1.6) continue;
      let k = 1; while (k < KSH.length - 1 && KSH[k][0] < b) k++;
      const f = ss(b, KSH[k - 1][0], KSH[k][0]), c = [1, 2, 3].map(q => THREE.MathUtils.lerp(KSH[k - 1][q], KSH[k][q], f));
      const soft = ss(b, 0.72, 0.98), top = c[0] + c[1] * a + c[2] * a * a + KDIP * soft * (0.5 + 0.5 * Math.cos((a - 0.16) * Math.PI * 2 / 0.205)), mid = 0.05, t = (mid - v.z) / (mid - top);
      if (t <= 0) continue;
      const edge = 1 - ss(Math.abs(a + 0.035) / 0.415, 0.5, 0.95), fill = KFILL * edge * (1 - ss(b, 1.2, 1.55)), x = Math.min(1, t);
      const t2 = (t > 1 ? 1 + 0.05 * (t - 1) : x + ((1 - (1 - x) ** 3) - x) * fill);
      v.z = mid - (mid - top) * (t + (t2 - t) * w); v.applyMatrix4(back);
      Q[j * 3] = v.x; Q[j * 3 + 1] = v.y; Q[j * 3 + 2] = v.z;
    }
  }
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
// та же рука у остальных ножей — по кадрам CS2: ниже, костяшки вверх, пальцы расслабленно согнуты вперёд, большой отставлен вправо
const LEFT_KNIFE = [[-0.114, -0.18, -0.52], [0.42, 0.48, -0.77], [0.1, -0.86, -0.49], 0.05, [0.77, 0.2, -0.6], 0.3, 0.12, [[0.18, 0.58, 0.42], [0.36, 0.76, 0.5], [0.45, 0.85, 0.5], [0.54, 0.93, 0.5]]], LEFT_KNIFE_POLE = [-1.2, -0.9, 0.2];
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
// поворот оружия кватернионами [[t, x, y, z, w], ...] (поворот в системе камеры поверх покоя): тот же кубический Эрмит по компонентам
// с нормировкой — для больших поворотов (осмотр), где углы Эйлера вырождаются; знаки соседних ключей согласованы заранее
function keyedQ(rows, t, q) {
  const o = keyedCR(rows, t, _kq); const n = Math.hypot(o[0], o[1], o[2], o[3]) || 1;
  return q.set(o[0] / n, o[1] / n, o[2] / n, o[3] / n);
}
const _kq = [0, 0, 0, 1], _kp = [0, 0, 0];
// Цели руки [[t, 'имя'], ...] → { a, b, u }
// ключи без остановок: монотонный сплайн — проходит ключ с ходу, если движение идёт дальше в ту же сторону, и не перелетает удержания
function keyedM(rows, t, out) {
  const n = rows[0].length - 1, L = rows.length;
  if (t <= rows[0][0] || L < 2) { for (let i = 0; i < n; i++) out[i] = rows[0][i + 1]; return out; }
  if (t >= rows[L - 1][0]) { for (let i = 0; i < n; i++) out[i] = rows[L - 1][i + 1]; return out; }
  let r = 1; while (r < L - 1 && t > rows[r][0]) r++;
  const a = rows[r - 1], b = rows[r], h = Math.max(1e-4, b[0] - a[0]), u = (t - a[0]) / h, u2 = u * u, u3 = u2 * u;
  const tan = (k, i) => {
    if (k <= 0 || k >= L - 1) return 0;
    const h0 = Math.max(1e-4, rows[k][0] - rows[k - 1][0]), h1 = Math.max(1e-4, rows[k + 1][0] - rows[k][0]), d0 = (rows[k][i] - rows[k - 1][i]) / h0, d1 = (rows[k + 1][i] - rows[k][i]) / h1;
    if (d0 * d1 <= 0) return 0;
    const w0 = 2 * h1 + h0, w1 = h1 + 2 * h0; return (w0 + w1) / (w0 / d0 + w1 / d1);
  };
  for (let i = 1; i <= n; i++) out[i - 1] = (2 * u3 - 3 * u2 + 1) * a[i] + (u3 - 2 * u2 + u) * h * tan(r - 1, i) + (3 * u2 - 2 * u3) * b[i] + (u3 - u2) * h * tan(r, i);
  return out;
}
// поза оружия в клипе сглажена по времени (окно сужается к концам клипа): σ, с
const GUN_S = { draw: 0.022, reload: 0.03, inspect: 0.04, cycle: 0.018 }, G7 = [[-2, 0.135], [-1.333, 0.411], [-0.667, 0.801], [0, 1], [0.667, 0.801], [1.333, 0.411], [2, 0.135]];
const _g6 = [0, 0, 0, 0, 0, 0], _gq = new THREE.Quaternion(), _gst = new Float64Array(10), _gst0 = new Float64Array(10);
const gAng = () => false, gMax = (i) => i < 3 ? 6 : i < 6 ? 1.5 : 5;
// рука переходит между целями: веса целей, сглаженные по времени (у цели, где рука держится, вес 1)
const _bqa = new THREE.Quaternion(), _bqb = new THREE.Quaternion(), _bq = new THREE.Quaternion(), _bv = new THREE.Vector3(), _bm = new THREE.Matrix4(), _bx = new THREE.Vector3(), _by = new THREE.Vector3();
function handBasis(T, q) {   // поворот кисти по направлению пальцев f и нормали n
  _bx.crossVectors(T.f, T.n).normalize(); _by.crossVectors(T.n, _bx).normalize();
  return q.setFromRotationMatrix(_bm.makeBasis(_bx, _by, _bv.copy(T.n).normalize()));
}
function targetMix(rows, t, dur) {
  if (!rows) return [{ n: 'grip', w: 1 }];
  const out = [], s = Math.min(0.02 / dur, t / 2.2, (1 - t) / 2.2);
  const add = (n, w) => { if (w <= 0) return; const o = out.find((x) => x.n === n); if (o) o.w += w; else out.push({ n, w }); };
  let W = 0;
  for (const [x, g] of s > 1e-5 ? G7 : [[0, 1]]) { const k = keyedTarget(rows, t + x * s); add(k.a, g * (1 - k.u)); add(k.b, g * k.u); W += g; }
  for (const o of out) o.w /= W;
  return out;
}
function keyedTarget(rows, t) {
  if (t <= rows[0][0]) return { a: rows[0][1], b: rows[0][1], u: 0 };
  for (let r = 1; r < rows.length; r++) if (t <= rows[r][0]) { const a = rows[r - 1], b = rows[r]; return { a: a[1], b: b[1], u: sm((t - a[0]) / Math.max(1e-4, b[0] - a[0])) }; }
  const l = rows[rows.length - 1][1]; return { a: l, b: l, u: 0 };
}

// ---------------------------------------------------------------------------
// Клипы. Время нормировано 0..1 на длительность клипа.
// gun:  [t, наклон вверх, поворот влево, крен против часовой, x, y, z] — смещение оружия у камеры (рад, м)
// rot:  [t, x, y, z, w] — (необязательно) поворот оружия в системе камеры поверх покоя (кватернион), для больших поворотов
// mag:  [t, x, y, z, качание, видим] — магазин в системе оружия (+Z назад, -Y вниз)
// lh/rh: цели левой/правой руки; ch/slide/bolt/boltRot/pump — ход деталей; ev — звуки и события
// ---------------------------------------------------------------------------
const POCKET_MAG = [-0.16, -0.48, 0.18];
const REST = [0, 0, 0, 0, 0, 0];

// Клип в системе камеры: c.abs = { c: опорная точка оружия, rows: [[t, x, y, z, рыск, тангаж, крен] | [t, 'R'], ...] } —
// где стоит опорная точка и как повёрнуто оружие (порядок YXZ: рыск вокруг вертикали камеры, + — ствол влево; тангаж — ствол вверх;
// крен вокруг ствола, + — верх влево). 'R' — поза покоя, сдвиг от неё: [t, 'R', dx, dy, dz, рыск, тангаж, крен].
// Большие повороты идут кватернионами, поэтому осмотр не «кувыркается».
const _rx = new THREE.Quaternion();
function absTrack(c, wm) {
  const hr = wm.hipRot || [0, 0, 0], rq = new THREE.Quaternion().setFromEuler(new THREE.Euler(hr[0], 0.035 + hr[1], hr[2] - 0.03));
  const piv = V(...c.abs.c), rp = piv.clone().applyQuaternion(rq).add(wm.hip), e = new THREE.Euler(), pos = [], rot = []; let last = null;
  for (const r of c.abs.rows) {
    const rest = r[1] === 'R', v = rest ? [r[2] || 0, r[3] || 0, r[4] || 0, r[5] || 0, r[6] || 0, r[7] || 0] : r.slice(1);
    const q = new THREE.Quaternion().setFromEuler(e.set(v[4], v[3], v[5], 'YXZ')); if (rest) q.multiply(rq); else if (v[6]) q.multiply(_rx.setFromAxisAngle(_x, v[6]));   // v[6] — вращение на пальце вокруг оси скобы
   
    if (last && last.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); last = q;
    pos.push(rest ? [r[0], rp.x + v[0], rp.y + v[1], rp.z + v[2]] : [r[0], v[0], v[1], v[2]]); rot.push([r[0], q.x, q.y, q.z, q.w]);
  }
  return { pos, rot, piv, ri: rq.clone().invert(), hip: wm.hip.clone() };
}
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
    lh: [[0, 'grip'], [0.07, 'mag'], [0.21, 'mag'], [0.28, 'pocket'], [0.39, 'pocket'], [0.45, 'mag'], [0.552, 'mag'], [0.62, 'chOver'], [0.665, 'chTop'], [0.755, 'chTop'], [0.81, 'chOver'], [0.9, 'grip'], [1, 'grip']],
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
    lh: [[0, 'rackFist'], [k(2.14), 'rackFist'], [k(2.23), 'uspsLet'], [k(2.32), 'uspsOffD'], [k(2.36), 'uspsOffD'], [k(2.43), 'uspsUpD'], [k(2.53), 'grip'], [1, 'grip']],
    rh: [[0, 'grip'], [1, 'grip']],
    slide: [[0, 0], [k(1.97), 0], [k(2.05), 1], [k(2.09), 1], [k(2.115), 0], [1, 0]],
    ev: [[k(1.99), 'rack'], [k(2.115), 'forward'], [k(2.4), 'cloth']],
  };
  // пустой магазин: затвор стоит на задержке, передёргивать нечего
  if (empty) { c.slide = [[0, 1], [1, 1]]; c.ev = [[k(2.4), 'cloth']]; }
  return c;
}

// USP-S: перезарядка (как в видео CounterFlame). Обычная (25.50–27.68 с): пистолет поднимается левым боком к камере, магазин выскальзывает
// вниз-влево, новый входит снизу, левая ладонь уходит из-под рукояти вверх, накрывает затвор сверху, пистолет встаёт глушителем вверх,
// затвор передёргивают и возвращают хват. Пустая (17.85–20.0 с): затвор на задержке, новый магазин с хлопком ладони, задержку снимает
// большой палец правой руки. Позы — подбор по кадрам, повороты — кватернионы (rot).
function uspsReload(empty) {
  if (empty) {
    const T0 = 17.85, D = 2.15, k = (t) => +((t - T0) / D).toFixed(4);
    return {
      real: true, spline: true, dur: D, ...USPS_RELOAD_E,
      lh: [[0, 'grip'], [k(17.86), 'grip'], [k(18.03), 'pocket'], [k(18.44), 'pocket'], [k(18.56), 'uspsMag'], [k(18.83), 'uspsMag'], [k(18.91), 'uspsCup'], [k(19.35), 'uspsCup'], [k(19.62), 'grip'], [1, 'grip']],
      rh: [[0, 'grip'], [k(17.88), 'grip'], [k(18.05), 'gripS'], [k(19.2), 'gripS'], [k(19.55), 'grip'], [1, 'grip']],
      mag: [[0, 0, 0, 0, 0, 1], [k(18.04), 0, 0, 0, 0, 1], [k(18.075), ...uspsMagOut(0.022), 0, 1], [k(18.11), ...uspsMagOut(0.075), 0, 1], [k(18.14), ...uspsMagOut(0.14), 0, 1], [k(18.145), ...uspsMagOut(0.3), 0, 0],
        [k(18.46), ...uspsMagOut(0.34), 0, 0], [k(18.47), ...uspsMagOut(0.33), 0, 1], [k(18.58), ...uspsMagOut(0.125), 0, 1], [k(18.66), ...uspsMagOut(0.07), 0, 1], [k(18.74), ...uspsMagOut(0.012), 0, 1], [k(18.8), ...uspsMagOut(0.01), 0, 1], [k(18.825), 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, 1]],
      drop: k(18.142),
      slide: [[0, 1], [k(19.24), 1], [k(19.265), 0], [1, 0]], catch: [[0, 1], [k(19.225), 1], [k(19.245), 0], [1, 0]],
      ev: [[k(18.05), 'magout'], [k(18.4), 'cloth'], [k(18.82), 'magin'], [k(19.255), 'forward'], [k(19.6), 'cloth']],
    };
  }
  const T0 = 25.5, D = 2.18, k = (t) => +((t - T0) / D).toFixed(4);
  return {
    real: true, spline: true, dur: D, ...USPS_RELOAD_N,
    lh: [[0, 'grip'], [k(25.635), 'grip'], [k(25.78), 'pocket'], [k(26.12), 'pocket'], [k(26.27), 'uspsMag'], [k(26.44), 'uspsMag'], [k(26.52), 'uspsLow'], [k(26.61), 'uspsUp'], [k(26.71), 'uspsRack'], [k(26.82), 'uspsRack'], [k(26.92), 'uspsRackT'], [k(27.12), 'uspsRackT'],
      [k(27.2), 'uspsOff'], [k(27.225), 'uspsOff'], [k(27.29), 'uspsUp'], [k(27.4), 'grip'], [1, 'grip']],
    rh: [[0, 'grip'], [k(25.58), 'grip'], [k(25.78), 'gripS'], [k(27.15), 'gripS'], [k(27.42), 'grip'], [1, 'grip']],
    mag: [[0, 0, 0, 0, 0, 1], [k(25.81), 0, 0, 0, 0, 1], [k(25.852), ...uspsMagOut(0.02), 0, 1], [k(25.885), ...uspsMagOut(0.055), 0, 1], [k(25.919), ...uspsMagOut(0.115), 0, 1], [k(25.953), ...uspsMagOut(0.165), 0, 1], [k(25.958), ...uspsMagOut(0.3), 0, 0],
      [k(26.16), ...uspsMagOut(0.36), 0, 0], [k(26.165), ...uspsMagOut(0.34), 0, 1], [k(26.258), ...uspsMagOut(0.13), 0, 1], [k(26.326), ...uspsMagOut(0.095), 0, 1], [k(26.394), ...uspsMagOut(0.03), 0, 1], [k(26.425), 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, 1]],
    drop: k(25.955),
    slide: [[0, 0], [k(26.95), 0], [k(26.987), 0.2], [k(27.02), 0.6], [k(27.055), 0.94], [k(27.09), 1], [k(27.16), 1], [k(27.183), 0], [1, 0]],
    ev: [[k(25.82), 'magout'], [k(26.1), 'cloth'], [k(26.42), 'magin'], [k(26.62), 'cloth'], [k(27.0), 'rack'], [k(27.175), 'forward'], [k(27.4), 'cloth']],
  };
}
// магазин вынут на d метров вдоль рукояти (система оружия: рукоять наклонена низом назад)
const uspsMagOut = (d) => [0, +(-0.985 * d).toFixed(4), +(0.17 * d).toFixed(4)];
const USPS_RELOAD_N = {
  gun: [
    [0, 0, 0, 0, 0, 0, 0], [0.0344, 0, 0, 0, 0.0029, 0.0054, -0.0075], [0.0688, 0, 0, 0, -0.0104, 0.0189, 0.0191], [0.0956, 0, 0, 0, 0.0081, 0.0443, 0.0401], [0.1223, 0, 0, 0, 0.0512, 0.0754, 0.0437],
    [0.1606, 0, 0, 0, 0.105, 0.1023, 0.0227], [0.1835, 0, 0, 0, 0.1299, 0.1077, 0.0241], [0.2179, 0, 0, 0, 0.1605, 0.1045, 0.0338], [0.2523, 0, 0, 0, 0.1774, 0.0989, 0.0353], [0.2943, 0, 0, 0, 0.1656, 0.0902, 0.0265],
    [0.3364, 0, 0, 0, 0.1456, 0.0809, 0.0083], [0.3708, 0, 0, 0, 0.1331, 0.0809, 0.0151], [0.3899, 0, 0, 0, 0.1274, 0.0763, 0.0188], [0.409, 0, 0, 0, 0.1173, 0.0644, 0.0126], [0.432, 0, 0, 0, 0.098, 0.0516, 0.0026],
    [0.4549, 0, 0, 0, 0.0896, 0.0509, -0.0067], [0.4817, 0, 0, 0, 0.0925, 0.0556, -0.0111], [0.5046, 0, 0, 0, 0.0921, 0.0546, 0.0157], [0.5199, 0, 0, 0, 0.0875, 0.0484, 0.0524], [0.539, 0, 0, 0, 0.0829, 0.0373, 0.0931],
    [0.5696, 0, 0, 0, 0.0774, 0.0164, 0.1214], [0.6078, 0, 0, 0, 0.0611, 0.0009, 0.1364], [0.6422, 0, 0, 0, 0.0574, -0.0008, 0.1234], [0.6728, 0, 0, 0, 0.0569, 0.0062, 0.1142], [0.6957, 0, 0, 0, 0.059, 0.0028, 0.1142],
    [0.7301, 0, 0, 0, 0.0625, -0.0107, 0.1184], [0.7492, 0, 0, 0, 0.0639, -0.0066, 0.1107], [0.7645, 0, 0, 0, 0.0648, 0.0034, 0.1011], [0.776, 0, 0, 0, 0.0635, 0.0075, 0.1012], [0.7836, 0, 0, 0, 0.0591, 0.0161, 0.1043],
    [0.7913, 0, 0, 0, 0.0513, 0.034, 0.1039], [0.7989, 0, 0, 0, 0.042, 0.0565, 0.0983], [0.8066, 0, 0, 0, 0.0359, 0.0676, 0.0917], [0.818, 0, 0, 0, 0.0357, 0.0559, 0.0813], [0.8257, 0, 0, 0, 0.04, 0.0384, 0.0703],
    [0.8372, 0, 0, 0, 0.0468, 0.0188, 0.0431], [0.8524, 0, 0, 0, 0.0467, 0.0081, 0.0044], [0.883, 0, 0, 0, 0.0296, -0.0085, -0.0389], [0.8983, 0, 0, 0, 0.0197, -0.0149, -0.0426], [0.9136, 0, 0, 0, 0.0089, -0.0184, -0.0347],
    [0.9327, 0, 0, 0, 0.0025, -0.0173, -0.0262], [0.9557, 0, 0, 0, -0.0057, -0.0112, 0.0158], [0.9709, 0, 0, 0, -0.0091, -0.006, 0.0347], [0.9824, 0, 0, 0, -0.0084, -0.0029, 0.0339], [0.9901, 0, 0, 0, -0.0054, -0.0013, 0.0225],
    [0.9939, 0, 0, 0, -0.003, -0.0006, 0.0127], [1, 0, 0, 0, 0, 0, 0]],
  rot: [
    [0, 0, -0, 0, 1], [0.0306, -0.0115, 0.0093, 0.0094, 0.9998], [0.0535, -0.0182, 0.0009, -0.0106, 0.9998], [0.0688, -0.0224, -0.0013, -0.035, 0.9991], [0.0956, -0.0261, 0.0381, -0.0646, 0.9968],
    [0.1261, -0.0274, 0.1297, -0.1433, 0.9808], [0.1491, -0.0199, 0.1833, -0.2203, 0.9578], [0.1644, -0.0026, 0.2095, -0.2572, 0.9434], [0.1911, 0.0325, 0.2444, -0.2916, 0.9242], [0.2179, 0.0556, 0.2547, -0.3103, 0.9142],
    [0.237, 0.0735, 0.2377, -0.3009, 0.9206], [0.2676, 0.0749, 0.2274, -0.293, 0.9257], [0.3364, 0.0251, 0.2304, -0.254, 0.939], [0.3823, 0.0446, 0.2036, -0.2424, 0.9475], [0.409, 0.0249, 0.1646, -0.2209, 0.961],
    [0.4396, -0.0071, 0.1337, -0.1773, 0.975], [0.4817, 0.0404, 0.1111, -0.1563, 0.9806], [0.5084, 0.0538, 0.0781, -0.1484, 0.9844], [0.5199, 0.0743, 0.0602, -0.1402, 0.9855], [0.5352, 0.1181, 0.0335, -0.1181, 0.9854],
    [0.5505, 0.1601, 0.0169, -0.0999, 0.9819], [0.5696, 0.213, -0.006, -0.051, 0.9757], [0.5963, 0.2625, -0.0282, -0.0023, 0.9645], [0.6231, 0.2926, -0.0355, 0.0108, 0.9555], [0.6498, 0.3044, -0.0383, 0.0128, 0.9517],
    [0.6804, 0.3034, -0.0505, 0.044, 0.9505], [0.711, 0.3288, -0.0437, 0.0684, 0.9409], [0.7531, 0.4098, -0.0458, 0.0932, 0.9063], [0.7722, 0.4711, -0.0444, 0.1208, 0.8726], [0.7798, 0.4799, -0.043, 0.1283, 0.8669],
    [0.7913, 0.4457, -0.0427, 0.1232, 0.8856], [0.7989, 0.3995, -0.045, 0.1136, 0.9085], [0.8066, 0.3614, -0.042, 0.1004, 0.926], [0.818, 0.335, -0.023, 0.0766, 0.9388], [0.8295, 0.3167, 0.0047, 0.0526, 0.947],
    [0.8486, 0.232, 0.0338, 0.0125, 0.972], [0.8716, 0.1018, 0.0334, -0.0429, 0.9933], [0.8868, 0.0244, 0.0146, -0.0646, 0.9975], [0.9021, -0.0253, -0.0093, -0.0693, 0.9972], [0.9174, -0.0408, -0.019, -0.0715, 0.9964],
    [0.9289, -0.047, -0.0166, -0.0588, 0.997], [0.9442, -0.0411, -0.0203, -0.0396, 0.9982], [0.9748, -0.0124, -0.0202, -0.0262, 0.9994], [0.9862, -0.0026, -0.01, -0.0142, 0.9998], [0.9939, 0.0002, 0.0013, 0.0019, 1],
    [1, 0, 0, 0, 1]],
};
const USPS_RELOAD_E = {
  gun: [
    [0, 0, 0, 0, 0, 0, 0], [0.0078, 0, 0, 0, 0.0001, -0.0021, 0.016], [0.0194, 0, 0, 0, 0.0004, -0.0009, 0.0439], [0.0349, 0, 0, 0, 0.0033, 0.0084, 0.0878], [0.0543, 0, 0, 0, 0.0148, 0.0289, 0.1363],
    [0.0698, 0, 0, 0, 0.029, 0.0486, 0.1519], [0.0891, 0, 0, 0, 0.0479, 0.0549, 0.14], [0.1047, 0, 0, 0, 0.0566, 0.0391, 0.1149], [0.1202, 0, 0, 0, 0.0513, 0.0219, 0.0964], [0.1357, 0, 0, 0, 0.0377, 0.0212, 0.0955],
    [0.1589, 0, 0, 0, 0.0306, 0.0409, 0.1144], [0.1899, 0, 0, 0, 0.0471, 0.057, 0.1458], [0.2209, 0, 0, 0, 0.0677, 0.0559, 0.1629], [0.2558, 0, 0, 0, 0.0835, 0.0534, 0.1638], [0.2985, 0, 0, 0, 0.0845, 0.0515, 0.1618],
    [0.3217, 0, 0, 0, 0.0903, 0.0453, 0.1335], [0.345, 0, 0, 0, 0.0997, 0.0378, 0.0749], [0.3643, 0, 0, 0, 0.1038, 0.0324, 0.0233], [0.3837, 0, 0, 0, 0.1092, 0.029, -0.0175], [0.4031, 0, 0, 0, 0.1196, 0.0216, -0.0644],
    [0.4264, 0, 0, 0, 0.1249, 0.0044, -0.1429], [0.4457, 0, 0, 0, 0.1076, -0.0132, -0.1857], [0.4574, 0, 0, 0, 0.094, -0.0143, -0.1799], [0.4651, 0, 0, 0, 0.0866, -0.0085, -0.1599], [0.4806, 0, 0, 0, 0.0749, 0.01, -0.0991],
    [0.4961, 0, 0, 0, 0.0669, 0.0228, -0.0407], [0.5116, 0, 0, 0, 0.0639, 0.0267, -0.0051], [0.5349, 0, 0, 0, 0.0594, 0.0268, 0.0189], [0.5581, 0, 0, 0, 0.0519, 0.0273, 0.0377], [0.5891, 0, 0, 0, 0.0546, 0.0238, 0.0301],
    [0.6124, 0, 0, 0, 0.0616, 0.0196, 0.0224], [0.6318, 0, 0, 0, 0.064, 0.0182, 0.032], [0.655, 0, 0, 0, 0.0554, 0.018, 0.0479], [0.6783, 0, 0, 0, 0.0363, 0.0202, 0.0345], [0.7054, 0, 0, 0, 0.0356, 0.0184, 0.0139],
    [0.7209, 0, 0, 0, 0.0429, 0.0182, 0.0168], [0.7442, 0, 0, 0, 0.0488, 0.0179, 0.0352], [0.7946, 0, 0, 0, 0.0468, 0.0045, 0.0323], [0.8256, 0, 0, 0, 0.0402, -0.005, 0.0179], [0.8605, 0, 0, 0, 0.028, -0.0131, 0.0146],
    [0.8915, 0, 0, 0, 0.0174, -0.0159, 0.0187], [0.9147, 0, 0, 0, 0.0084, -0.0108, 0.0248], [0.938, 0, 0, 0, 0.0026, -0.0058, 0.0197], [0.9651, 0, 0, 0, -0.0034, 0.0006, 0.0181], [1, 0, 0, 0, 0, 0, 0]],
  rot: [
    [0, -0, -0, 0, 1], [0.0155, 0.0056, -0.0202, 0.0091, 0.9997], [0.0426, 0.0615, -0.0599, 0.0034, 0.9963], [0.0581, 0.1074, -0.0839, -0.0403, 0.9898], [0.0698, 0.1391, -0.0936, -0.0657, 0.9836],
    [0.0775, 0.1634, -0.0926, -0.0776, 0.9791], [0.0891, 0.2103, -0.0779, -0.0959, 0.9698], [0.1008, 0.2509, -0.051, -0.0965, 0.9618], [0.1163, 0.2693, 0.0024, -0.0806, 0.9597], [0.1279, 0.2494, 0.0332, -0.0784, 0.9646],
    [0.1434, 0.1995, 0.0337, -0.1098, 0.9731], [0.155, 0.1735, 0.0224, -0.152, 0.9728], [0.1667, 0.1671, 0.0152, -0.1844, 0.9684], [0.186, 0.1889, 0.018, -0.2082, 0.9595], [0.2093, 0.2307, 0.0278, -0.2155, 0.9485],
    [0.2403, 0.2875, 0.0644, -0.2326, 0.9269], [0.2674, 0.3023, 0.0883, -0.2596, 0.9129], [0.3023, 0.2938, 0.0975, -0.2853, 0.9071], [0.3411, 0.2783, 0.1201, -0.2769, 0.9118], [0.3566, 0.2717, 0.1193, -0.271, 0.9157],
    [0.3798, 0.2664, 0.0979, -0.2659, 0.9212], [0.407, 0.2721, 0.0939, -0.2648, 0.9203], [0.4302, 0.245, 0.0859, -0.2677, 0.9279], [0.4535, 0.1923, 0.0696, -0.2644, 0.9425], [0.4651, 0.1403, 0.0791, -0.2471, 0.9555],
    [0.4729, 0.1129, 0.0794, -0.2268, 0.9641], [0.4845, 0.1006, 0.0596, -0.1861, 0.9755], [0.5039, 0.1397, 0.0296, -0.138, 0.9801], [0.5194, 0.1628, 0.0245, -0.1236, 0.9786], [0.5349, 0.171, 0.0159, -0.1157, 0.9783],
    [0.562, 0.1619, 0.0116, -0.1104, 0.9806], [0.5814, 0.147, 0.0199, -0.1157, 0.9821], [0.6279, 0.1165, 0.0145, -0.1321, 0.9843], [0.6473, 0.1055, 0.0015, -0.1027, 0.9891], [0.6589, 0.0887, -0.0113, -0.0694, 0.9936],
    [0.6705, 0.039, -0.0187, -0.0307, 0.9986], [0.6822, 0.0044, -0.0202, -0.0099, 0.9997], [0.6938, 0.0053, -0.0222, -0.0119, 0.9997], [0.7093, 0.0308, -0.0365, -0.0314, 0.9984], [0.7248, 0.0537, -0.0489, -0.0679, 0.995],
    [0.7442, 0.0548, -0.0535, -0.0907, 0.9929], [0.7868, 0.0292, -0.0574, -0.0546, 0.9964], [0.8295, -0.0054, -0.0403, -0.0217, 0.9989], [0.8527, -0.0206, -0.0394, -0.009, 0.999], [0.8837, -0.0208, -0.0351, -0.0022, 0.9992],
    [0.9302, -0.0008, -0.0114, 0.0046, 0.9999], [0.9535, 0.0019, -0.0039, 0.0122, 0.9999], [1, 0, 0, 0, 1]],
};

// USP-S: осмотр (как в видео CounterFlame, 3.05–9.38 с): левая рука уходит вниз, правая поворачивает пистолет левым боком к камере и держит;
// потом доворот задником к камере, кувырок глушителем вверх правым боком, возврат через задник и покой (с лёгким провалом вниз).
// Позы — подбор по каждому кадру; повороты больше 90°, поэтому дорожка rot — кватернионы.
function uspsInspect() {
  const T0 = 3.05, D = 6.33, k = (t) => +((t - T0) / D).toFixed(4);
  return {
    real: true, spline: true, dur: D, ...USPS_INSPECT,
    lh: [[0, 'grip'], [k(3.08), 'grip'], [k(3.3), 'pocket'], [k(9.0), 'pocket'], [k(9.2), 'grip'], [1, 'grip']],
    rh: [[0, 'grip'], [k(3.08), 'grip'], [k(3.26), 'gripS'], [k(3.38), 'gripS'], [k(3.54), 'gripO'], [k(6.14), 'gripO'], [k(6.46), 'gripS'], [k(8.95), 'gripS'], [k(9.2), 'grip'], [1, 'grip']],
    ev: [[k(3.12), 'cloth'], [k(6.5), 'cloth'], [k(7.45), 'cloth'], [k(8.3), 'cloth'], [k(9.05), 'cloth']],
  };
}
const USPS_INSPECT = {
  gun: [
    [0, 0, 0, 0, 0, 0, 0], [0.0053, 0, 0, 0, 0.0086, 0.006, -0.0112], [0.0105, 0, 0, 0, 0.0259, 0.0212, -0.0369], [0.0171, 0, 0, 0, 0.0342, 0.0361, -0.0391], [0.0237, 0, 0, 0, 0.0453, 0.0565, -0.0294],
    [0.0329, 0, 0, 0, 0.069, 0.086, -0.0139], [0.0421, 0, 0, 0, 0.0801, 0.1053, 0.0245], [0.0553, 0, 0, 0, 0.0758, 0.1165, 0.0905], [0.0724, 0, 0, 0, 0.1023, 0.1198, 0.0742], [0.079, 0, 0, 0, 0.1115, 0.1185, 0.0672],
    [0.0895, 0, 0, 0, 0.1222, 0.1152, 0.0627], [0.1198, 0, 0, 0, 0.1437, 0.0987, 0.0491], [0.1672, 0, 0, 0, 0.1605, 0.0854, 0.0279], [0.2054, 0, 0, 0, 0.1591, 0.0841, 0.0321], [0.2593, 0, 0, 0, 0.1562, 0.0845, 0.0355],
    [0.3923, 0, 0, 0, 0.1591, 0.0853, 0.0282], [0.4674, 0, 0, 0, 0.1588, 0.0851, 0.0282], [0.5266, 0, 0, 0, 0.1575, 0.0867, 0.0198], [0.545, 0, 0, 0, 0.1508, 0.0953, 0.0326], [0.5569, 0, 0, 0, 0.1416, 0.107, 0.048],
    [0.5766, 0, 0, 0, 0.1317, 0.119, 0.0576], [0.599, 0, 0, 0, 0.1196, 0.1289, 0.068], [0.6266, 0, 0, 0, 0.1243, 0.1295, 0.0681], [0.6464, 0, 0, 0, 0.1278, 0.1276, 0.0684], [0.6675, 0, 0, 0, 0.1372, 0.1256, 0.0387],
    [0.6819, 0, 0, 0, 0.1269, 0.1198, 0.022], [0.6912, 0, 0, 0, 0.1082, 0.1123, 0.0199], [0.6991, 0, 0, 0, 0.0859, 0.1018, 0.0275], [0.7056, 0, 0, 0, 0.0632, 0.0889, 0.0396], [0.7135, 0, 0, 0, 0.044, 0.0718, 0.0434],
    [0.7241, 0, 0, 0, 0.0255, 0.0367, 0.0303], [0.7333, 0, 0, 0, 0.0182, -0.0017, 0.0062], [0.7385, 0, 0, 0, 0.0101, -0.0193, 0.0112], [0.7464, 0, 0, 0, -0.004, -0.0282, 0.0359], [0.7583, 0, 0, 0, -0.0069, -0.0303, 0.0443],
    [0.7675, 0, 0, 0, -0.0114, -0.022, 0.064], [0.7715, 0, 0, 0, -0.0117, -0.022, 0.0647], [0.778, 0, 0, 0, -0.0084, -0.0272, 0.0512], [0.7833, 0, 0, 0, -0.0075, -0.0277, 0.0475], [0.7938, 0, 0, 0, -0.0124, -0.0189, 0.0683],
    [0.8136, 0, 0, 0, -0.0117, -0.0138, 0.0754], [0.8189, 0, 0, 0, -0.0091, -0.0121, 0.0702], [0.8228, 0, 0, 0, -0.0035, -0.0114, 0.0537], [0.8281, 0, 0, 0, 0.0093, -0.0098, 0.0182], [0.8346, 0, 0, 0, 0.0255, 0.0014, -0.0106],
    [0.8399, 0, 0, 0, 0.0367, 0.0201, -0.0078], [0.8439, 0, 0, 0, 0.0448, 0.0355, 0.0048], [0.8531, 0, 0, 0, 0.0683, 0.0598, 0.0327], [0.8597, 0, 0, 0, 0.0991, 0.066, 0.0228], [0.8649, 0, 0, 0, 0.1265, 0.0668, 0.0011],
    [0.8702, 0, 0, 0, 0.1447, 0.0667, -0.0151], [0.8807, 0, 0, 0, 0.1556, 0.0667, -0.0213], [0.8913, 0, 0, 0, 0.165, 0.064, -0.0306], [0.9031, 0, 0, 0, 0.1705, 0.0601, -0.0289], [0.911, 0, 0, 0, 0.1764, 0.0569, -0.0355],
    [0.9189, 0, 0, 0, 0.1775, 0.0545, -0.0393], [0.9255, 0, 0, 0, 0.1826, 0.0466, -0.0582], [0.9321, 0, 0, 0, 0.1846, 0.0259, -0.0839], [0.9347, 0, 0, 0, 0.1802, 0.0155, -0.088], [0.9426, 0, 0, 0, 0.1526, -0.0146, -0.0828],
    [0.9466, 0, 0, 0, 0.1387, -0.0329, -0.0861], [0.9505, 0, 0, 0, 0.1196, -0.0453, -0.0818], [0.9545, 0, 0, 0, 0.0931, -0.0473, -0.0629], [0.9584, 0, 0, 0, 0.0635, -0.042, -0.0337], [0.9623, 0, 0, 0, 0.0399, -0.0364, -0.0157],
    [0.965, 0, 0, 0, 0.0291, -0.033, -0.0148], [0.9716, 0, 0, 0, 0.0128, -0.0207, -0.0252], [0.9781, 0, 0, 0, 0.0076, -0.0086, -0.0309], [0.9834, 0, 0, 0, 0.0087, -0.0049, -0.0361], [0.9887, 0, 0, 0, 0.0077, -0.0032, -0.0265],
    [1, 0, 0, 0, 0, 0, 0]],
  rot: [
    [0, 0, 0, 0, 1], [0.0039, -0.0002, 0.0092, -0.0064, 0.9999], [0.0066, 0.0019, 0.0282, -0.0088, 0.9996], [0.0105, 0.0108, 0.0608, -0.0286, 0.9977], [0.0145, 0.0236, 0.0811, -0.0352, 0.9958],
    [0.0197, 0.0457, 0.1194, -0.0316, 0.9913], [0.025, 0.0585, 0.1691, -0.0534, 0.9824], [0.0329, 0.0572, 0.2809, -0.1322, 0.9489], [0.0421, 0.0342, 0.3633, -0.1984, 0.9097], [0.0461, 0.0407, 0.3854, -0.1954, 0.9009],
    [0.0513, 0.0789, 0.3902, -0.1485, 0.9053], [0.0553, 0.0922, 0.4016, -0.1402, 0.9003], [0.0606, 0.0852, 0.4348, -0.1698, 0.8802], [0.0711, 0.0735, 0.4998, -0.224, 0.8335], [0.0803, 0.0805, 0.5297, -0.2379, 0.8102],
    [0.0948, 0.0871, 0.5442, -0.2513, 0.7957], [0.108, 0.0958, 0.5436, -0.2608, 0.792], [0.1158, 0.0993, 0.537, -0.2705, 0.7929], [0.1343, 0.1021, 0.5227, -0.2683, 0.8028], [0.1567, 0.0988, 0.5062, -0.2737, 0.8118],
    [0.2067, 0.0814, 0.4845, -0.2775, 0.8256], [0.2554, 0.0768, 0.4813, -0.2701, 0.8304], [0.3278, 0.0761, 0.4844, -0.2723, 0.8279], [0.391, 0.089, 0.4852, -0.2601, 0.83], [0.4555, 0.0918, 0.4836, -0.2517, 0.8333],
    [0.5055, 0.089, 0.4928, -0.2568, 0.8266], [0.5279, 0.0783, 0.4828, -0.2562, 0.8338], [0.5305, 0.0753, 0.4823, -0.2587, 0.8336], [0.5332, 0.0678, 0.4878, -0.2708, 0.8271], [0.5371, 0.0647, 0.4838, -0.2705, 0.8298],
    [0.545, 0.0641, 0.4649, -0.2547, 0.8455], [0.5516, 0.0701, 0.4331, -0.2223, 0.8707], [0.5569, 0.0769, 0.4131, -0.1966, 0.8859], [0.5621, 0.0848, 0.4023, -0.1723, 0.8952], [0.5674, 0.0941, 0.3867, -0.1448, 0.9059],
    [0.5779, 0.0917, 0.36, -0.1214, 0.9205], [0.5872, 0.0959, 0.3336, -0.0811, 0.9343], [0.5951, 0.0935, 0.3139, -0.064, 0.9427], [0.6214, 0.0921, 0.2949, -0.0747, 0.9481], [0.6319, 0.0972, 0.2957, -0.0709, 0.9477],
    [0.6424, 0.1022, 0.2906, -0.0678, 0.9489], [0.649, 0.0944, 0.2952, -0.0874, 0.9467], [0.6609, 0.0754, 0.3161, -0.1193, 0.9382], [0.6754, 0.0908, 0.3125, -0.0537, 0.944], [0.6859, 0.1354, 0.2873, 0.0793, 0.9449],
    [0.6912, 0.1462, 0.2625, 0.1276, 0.9452], [0.6964, 0.1531, 0.2373, 0.1647, 0.945], [0.7004, 0.1686, 0.2065, 0.2256, 0.937], [0.7056, 0.1856, 0.1553, 0.3147, 0.9178], [0.7135, 0.1938, 0.1139, 0.3599, 0.9055],
    [0.7201, 0.2164, 0.0542, 0.4395, 0.8701], [0.7267, 0.253, -0.0026, 0.4771, 0.8417], [0.7293, 0.2739, -0.0326, 0.5027, 0.8193], [0.732, 0.294, -0.0722, 0.5418, 0.7841], [0.7346, 0.3092, -0.1184, 0.5883, 0.7377],
    [0.7372, 0.3142, -0.161, 0.6261, 0.6952], [0.7399, 0.3103, -0.193, 0.6444, 0.6717], [0.7438, 0.3035, -0.2286, 0.6489, 0.6592], [0.753, 0.3164, -0.2811, 0.649, 0.6322], [0.7583, 0.3336, -0.2821, 0.6261, 0.6459],
    [0.7609, 0.3393, -0.2752, 0.6081, 0.6629], [0.7662, 0.3311, -0.2642, 0.5916, 0.686], [0.7715, 0.3277, -0.2702, 0.5997, 0.6782], [0.782, 0.3521, -0.3008, 0.6204, 0.6329], [0.7886, 0.3424, -0.2825, 0.6038, 0.6621],
    [0.7938, 0.3364, -0.2745, 0.5984, 0.6733], [0.8123, 0.3391, -0.2623, 0.5835, 0.6898], [0.8202, 0.3368, -0.2575, 0.5788, 0.6966], [0.8241, 0.3476, -0.254, 0.5651, 0.7039], [0.8294, 0.3712, -0.2445, 0.5327, 0.7202],
    [0.8346, 0.3643, -0.2252, 0.5089, 0.7467], [0.8386, 0.3465, -0.1927, 0.4632, 0.7927], [0.8452, 0.3002, -0.1252, 0.3375, 0.8833], [0.8518, 0.2624, -0.0772, 0.2246, 0.9353], [0.8583, 0.2418, -0.0247, 0.1038, 0.9644],
    [0.8636, 0.2309, 0.034, -0.0177, 0.9722], [0.8676, 0.2171, 0.0717, -0.1025, 0.9681], [0.8715, 0.2009, 0.0932, -0.1577, 0.9623], [0.882, 0.168, 0.1222, -0.2398, 0.9483], [0.8926, 0.1564, 0.1431, -0.2755, 0.9376],
    [0.9005, 0.1484, 0.1508, -0.2999, 0.9302], [0.9044, 0.1417, 0.1571, -0.3281, 0.9206], [0.911, 0.1315, 0.1737, -0.3812, 0.8984], [0.9242, 0.1442, 0.1813, -0.3832, 0.8941], [0.9294, 0.1564, 0.2006, -0.3896, 0.8851],
    [0.9321, 0.168, 0.2103, -0.3821, 0.8841], [0.9347, 0.1803, 0.2056, -0.354, 0.8944], [0.9387, 0.1938, 0.1715, -0.281, 0.9242], [0.9413, 0.1949, 0.1612, -0.258, 0.9324], [0.9479, 0.1715, 0.1602, -0.2837, 0.9298],
    [0.9518, 0.1497, 0.1394, -0.2569, 0.9445], [0.9558, 0.1088, 0.0916, -0.1886, 0.9717], [0.9597, 0.0699, 0.0538, -0.1239, 0.9884], [0.965, 0.0319, 0.0321, -0.062, 0.9971], [0.9689, 0.0086, 0.0305, -0.0319, 0.999],
    [0.9729, -0.0083, 0.0245, -0.0207, 0.9995], [0.9781, -0.0096, 0.0154, -0.0336, 0.9993], [0.9847, -0.006, 0.0145, -0.0449, 0.9989], [0.9913, -0.0013, 0.0084, -0.0271, 0.9996], [1, 0, 0, 0, 1]],
};

// ---------------------------------------------------------------------------
// AWP — как в CS2: позы подобраны по кадрам роликов (точки прицела, ствола, сошек, приклада), движение между ними — своё.
// gun: [сек, наклон, поворот, крен, x, y, z]; время переводится в доли клипа (awpK)
const awpK = (dur, rows) => rows.map((r) => [+(r[0] / dur).toFixed(4), ...r.slice(1)]);
// выстрел от бедра — по видео пользователя (18.0–19.3 с): рывок назад и вверх → правая рука приходит снизу и берёт рукоять → рукоять вверх,
// затвор до упора на себя, гильза → вперёд, рукоять вниз → рука уходит вниз и возвращается на рукоятку
const AWP_CYCLE = 1.42;
const AWP_PULL = [0.0482, 0.0325, 0.0998, 0.0339, 0.0084, -0.0005];
function awpCycle() {
  const D = AWP_CYCLE, K = (r) => awpK(D, r);
  return {
    dur: D, spline: true, real: true,
    gun: K([[0, ...REST], [0.03, 0.0345, 0.0245, 0.0955, 0.0092, -0.0006, 0.0305], [0.06, 0.0463, 0.0291, 0.0934, 0.0133, -0.0001, 0.0685], [0.09, 0.0719, 0.0319, 0.09, 0.0156, 0.0058, 0.0758], [0.13, 0.1026, 0.0294, 0.0853, 0.0127, 0.0125, 0.0687], [0.18, 0.1247, 0.0299, 0.0781, 0.0132, 0.0158, 0.0433], [0.24, 0.1013, 0.0288, 0.0688, 0.0112, 0.0194, 0.0215], [0.31, 0.0697, 0.0289, 0.0643, 0.0125, 0.0194, 0.0115], [0.38, 0.0488, 0.0281, 0.0781, 0.01, 0.0165, 0.0134], [0.45, 0.0313, 0.0276, 0.0937, 0.0083, 0.0127, 0.0098], [0.52, -0.002, 0.0201, 0.054, 0.005, 0.0077, 0.007], [0.6, -0.0186, 0.0117, 0.0755, -0.0031, 0.0072, 0.0097], [0.66, -0.0127, 0.0017, 0.0734, -0.0077, 0.0025, 0.0243], [0.72, 0.0163, 0.0025, 0.0994, -0.0095, 0.0016, 0.0444], [0.78, 0.0647, 0.004, 0.1247, -0.01, 0.0097, 0.0561], [0.85, 0.0931, 0.0041, 0.1202, -0.0108, 0.0135, 0.0686], [0.9, 0.0861, 0.003, 0.1125, -0.0085, 0.0129, 0.0596], [0.95, 0.0378, -0.005, 0.0953, -0.0059, 0.0111, 0.0496], [1, 0.0219, -0.0074, 0.0852, -0.0042, 0.0081, 0.0419], [1.05, 0.0073, -0.0096, 0.0316, 0, 0.0021, 0.0199], [1.1, -0.0072, -0.0055, 0.0039, 0.0039, 0.0003, 0.0027], [1.16, -0.0079, 0.0005, 0.0001, 0.0057, -0.001, -0.0044], [1.25, -0.003, 0, 0, 0.002, 0, -0.002], [1.42, ...REST]]),
    lh: [[0, 'grip'], [1, 'grip']],
    rh: K([[0, 'grip'], [0.08, 'grip'], [0.22, 'gripX'], [0.36, 'boltL'], [0.52, 'boltO'], [0.59, 'bolt'], [1.0, 'bolt'], [1.07, 'boltO'], [1.18, 'boltL'], [1.28, 'gripX'], [1.41, 'grip'], [1.42, 'grip']]),
    boltRot: K([[0, 0], [0.57, 0], [0.64, 1], [0.965, 1], [1.03, 0], [1.42, 0]]),
    bolt: K([[0, 0], [0.64, 0], [0.683, 0.32], [0.716, 0.58], [0.749, 0.79], [0.79, 0.88], [0.86, 0.88], [0.885, 0.8], [0.912, 0.56], [0.949, 0.14], [0.97, 0], [1.42, 0]]),
    ev: K([[0.58, 'shell'], [0.68, 'rack'], [0.75, 'eject'], [0.95, 'forward']]),
  };
}
// осмотр: винтовка уходит от лица и поворачивается левым боком к камере, приклад справа — держится почти неподвижно и возвращается
const AWP_BASE = [0.0248, 0.0177, 0.0175, 0.0261, 0.0074, -0.0644];   // осмотр и перезарядка сняты с кадров от прежней стойки: её разница с нынешней
const awpB = (r, k = 1) => r.map((v, i) => i ? +(v + AWP_BASE[i - 1] * k).toFixed(4) : v);
const AWP_SIDE = [-0.2645, 0.6575, -0.1591, -0.0207, 0.0115, -0.2839];
function awpInspect() {
  const D = 3.9, K = (r) => awpK(D, r);
  return {
    dur: D, spline: true, real: true,
    gun: K([[0, ...REST], [0.1, 0.02, -0.02, 0.02, 0, -0.004, 0.006], awpB([0.36, -0.14, 0.4, 0.05, -0.012, -0.012, -0.19], 0.6), awpB([0.62, -0.275, 0.68, -0.17, -0.022, 0.014, -0.29]),
      awpB([0.8, ...AWP_SIDE]), awpB([1.7, -0.258, 0.668, -0.153, -0.0207, 0.0125, -0.284]), awpB([2.7, -0.267, 0.65, -0.163, -0.021, 0.0105, -0.283]), awpB([3.0, ...AWP_SIDE]),
      awpB([3.28, -0.13, 0.33, 0.02, -0.012, -0.006, -0.15], 0.5), [3.58, 0.012, -0.012, -0.012, 0.001, 0.003, 0.004], [3.9, ...REST]]),
    lh: [[0, 'grip'], [1, 'grip']], rh: K([[0, 'grip'], [0.12, 'grip'], [0.6, 'gripT'], [3.05, 'gripT'], [3.45, 'grip'], [3.9, 'grip']]),
    ev: K([[0.12, 'cloth'], [3.05, 'cloth']]),
  };
}
// перезарядка: ствол вверх-влево, винтовка боком; левая рука уносит магазин вниз-влево, приносит новый, хлопок по донцу; затвор на себя и вперёд
const AWP_RAISE = [0.2923, 0.2524, -0.1562, 0.0495, 0.0098, -0.0109];
function awpReload(dur) {
  const D = 3.67, K = (r) => awpK(D, r), A = awpB([0, ...AWP_RAISE]).slice(1), off = (o) => A.map((v, i) => v + (o[i] || 0));
  return {
    dur: dur || D, spline: true, real: true,
    gun: K([[0, ...REST], [0.12, -0.02, 0.01, 0.02, 0, -0.006, 0.004], [0.46, ...off([0.02, 0.01, -0.02])], [0.62, ...A], [0.76, ...off([-0.022, 0, 0.02, 0, -0.006])], [0.95, ...off([0.01, 0.02, -0.05, 0.002, 0.004])],
      [1.45, ...off([-0.003, 0.03, -0.1, -0.004, -0.004, 0.01])], [1.7, ...A], [1.8, ...off([0.03, 0, -0.01, 0, 0.007])], [1.93, ...A], [2.02, ...off([0.035, 0.004, -0.015, 0, 0.009])], [2.16, ...off([-0.02, -0.03, 0.03])],
      [2.45, 0.02, 0.05, 0.02, 0.012, -0.002, -0.05], [2.62, -0.01, 0.016, 0, 0.004, -0.002, -0.066], [2.76, ...AWP_PULL], [2.84, 0.05, 0.033, 0.104, 0.035, 0.009, 0.004],
      [2.98, 0, 0.018, 0.02, 0.008, -0.002, -0.058], [3.1, -0.018, 0.012, -0.012, 0.002, -0.004, -0.045], [3.34, -0.004, 0.003, 0, 0.001, -0.001, -0.01], [3.67, ...REST]]),
    lh: K([[0, 'grip'], [0.16, 'grip'], [0.29, 'gripY'], [0.42, 'magO'], [0.54, 'mag'], [1.74, 'mag'], [1.86, 'magO'], [1.99, 'tap'], [2.06, 'tap'], [2.15, 'magO'], [2.3, 'gripY'], [2.44, 'grip'], [3.67, 'grip']]),
    rh: K([[0, 'grip'], [0.1, 'grip'], [0.5, 'gripB'], [2.12, 'gripB'], [2.26, 'gripX'], [2.36, 'boltL'], [2.48, 'boltO'], [2.59, 'bolt'], [3.06, 'bolt'], [3.13, 'boltO'], [3.24, 'boltL'], [3.35, 'gripX'], [3.48, 'grip'], [3.67, 'grip']]),
    mag: K([[0, 0, 0, 0, 0, 1], [0.56, 0, 0, 0, 0, 1], [0.7, 0, -0.045, 0, 0, 1], [0.84, -0.045, -0.1, 0.012, 0.1, 1], [1.05, -0.2, -0.5, 0.16, 0.35, 1], [1.12, -0.2, -0.5, 0.16, 0.35, 1],
      [1.36, -0.05, -0.085, 0.012, 0.08, 1], [1.5, -0.036, -0.068, 0.006, 0.05, 1], [1.64, -0.003, -0.05, 0, 0.01, 1], [1.74, 0, -0.012, 0, 0, 1], [1.99, 0, -0.012, 0, 0, 1], [2.02, 0, 0, 0, 0, 1], [3.67, 0, 0, 0, 0, 1]]),
    boltRot: K([[0, 0], [2.56, 0], [2.65, 1], [2.99, 1], [3.09, 0], [3.67, 0]]),
    bolt: K([[0, 0], [2.65, 0], [2.78, 0.8], [2.85, 0.8], [2.98, 0], [3.67, 0]]),
    ev: K([[0.58, 'magout'], [1.0, 'cloth'], [1.72, 'magin'], [2.01, 'tap'], [2.6, 'rack'], [2.96, 'forward']]),
  };
}
// доставание — по видео пользователя (30 кадр/с, три доставания наложены друг на друга: снимок каждые 0.011 с). Правая рука сразу на рукояти:
// винтовка влетает снизу → рукоять вверх, затвор на себя (винтовка у лица) → вперёд, рукоять вниз → рука уходит вниз на рукоятку.
// Стрелять и смотреть в прицел можно через 1.43 с после смены оружия (в видео 1.43–1.48 с)
const AWP_DRAW = 1.43;
function awpDraw() {
  const D = AWP_DRAW, K = (r) => awpK(D, r);
  return {
    dur: D, ready: 1, spline: true, real: true,
    gun: K([[0, -0.36, -0.1, 0.1, -0.028, -0.25, -0.035],[0.07, -0.34, -0.085, 0.11, -0.024, -0.175, -0.034],[0.115, -0.31, -0.07, 0.12, -0.0205, -0.106, -0.032],[0.15, -0.2729, -0.0596, 0.12, -0.0193, -0.0647, -0.0313],[0.18, -0.2132, -0.0427, 0.1504, -0.012, -0.0401, -0.0209],[0.21, -0.1714, -0.0189, 0.1798, -0.0025, -0.023, -0.021],[0.25, -0.111, -0.0014, 0.2225, 0.0046, -0.0043, -0.0127],[0.29, -0.0839, 0.0004, 0.2242, 0.0065, 0.0094, 0.0035],[0.33, -0.0344, 0.0121, 0.2408, 0.0101, 0.0151, 0.0138],[0.37, 0.0148, 0.0064, 0.1787, 0.0077, 0.0126, 0.0315],[0.41, 0.069, 0.0125, 0.1929, 0.0085, 0.005, 0.0418],[0.45, 0.0969, 0.0047, 0.163, 0.0072, -0.002, 0.0528],[0.49, 0.1168, 0.0031, 0.148, 0.0065, -0.0075, 0.0601],[0.53, 0.1191, 0.0038, 0.1454, 0.0071, -0.0122, 0.0618],[0.57, 0.1167, 0.0074, 0.1481, 0.0086, -0.0144, 0.0591],[0.61, 0.1112, 0.0045, 0.0964, 0.0118, -0.0172, 0.0412],[0.65, 0.1022, 0.0048, 0.074, 0.0115, -0.0164, 0.0302],[0.69, 0.0913, 0.0044, 0.06, 0.0102, -0.0148, 0.0249],[0.73, 0.0707, 0.0034, 0.0304, 0.0115, -0.0145, 0.0123],[0.77, 0.0479, 0.0027, 0.0118, 0.012, -0.0131, 0.0031],[0.81, 0.0237, 0, -0.0136, 0.0106, -0.011, -0.0007],[0.86, -0.0068, 0.002, -0.0287, 0.0117, -0.0061, -0.0187],[0.91, -0.0339, 0.003, -0.0454, 0.0089, -0.0008, -0.0237],[0.96, -0.0455, 0.0043, -0.04, 0.0075, 0.0003, -0.0275],[1.02, -0.0364, 0.0012, -0.0295, 0.0037, 0.0013, -0.0197],[1.1, -0.0133, -0.0005, -0.0123, 0.0009, 0.0007, -0.0068], [1.2, ...REST], [D, ...REST]]),
    lh: [[0, 'grip'], [1, 'grip']],
    rh: K([[0, 'bolt'], [0.82, 'bolt'], [0.9, 'boltO'], [1.03, 'boltL'], [1.14, 'gripX'], [1.28, 'grip'], [D, 'grip']]),
    boltRot: K([[0, 0], [0.25, 0], [0.34, 1], [0.775, 1], [0.87, 0], [D, 0]]),
    bolt: K([[0, 0], [0.34, 0], [0.375, 0.07], [0.418, 0.43], [0.453, 0.66], [0.5, 0.85], [0.55, 0.88], [0.6, 0.83], [0.65, 0.58], [0.685, 0.37], [0.724, 0.14], [0.765, 0], [D, 0]]),
    ev: K([[0.02, 'cloth'], [0.3, 'shell'], [0.44, 'rack'], [0.75, 'forward']]),
  };
}

// ---------------------------------------------------------------------------
// MP5, M4 и дробовик — как в CS2: позы оружия решены по кадрам роликов (мушка, целик, магазин, спусковая скоба), движение между ними — своё.
// Строки abs — [сек, ...] (время переводится в доли клипа), опорная точка — у спускового крючка.
const secK = (dur, rows) => rows.map((r) => [+(r[0] / dur).toFixed(4), ...r.slice(1)]);
const HK_C = [0, -0.09, 0.05], AR_C = [0, -0.08, -0.03], PUMP_C = [0, -0.04, 0];
const plus = (a, d) => a.map((v, i) => v + (d[i] || 0));
// Осмотр АК — как в CS2: позы оружия решены по кадрам (мушка, целик, крышка, магазин), движение между ними — своё.
// Обычный: левый бок (цевьё лежит на ладони, автомат медленно приподнимается) → перекат через ствол вверх → правый бок, левая рука на магазине.
// Редкий: ствол уходит вверх, левая рука отпускает цевьё, раскрытой ладонью замирает у магазина и хлопает по нему.
const AK_C = [0, -0.08, 0.12], AK_A0 = [-0.012, -0.096, -0.442, 1.187, 0.152, -0.288], AK_A = [0.078, -0.056, -0.401, 1.019, 0.18, -0.153];
const AK_B = [0.043, -0.082, -0.46, -0.953, 0.193, 0.535], AK_UP = [0.022, -0.074, -0.488, 1.112, 0.474, -0.686];
const akIn = [[0, 'R'], [0.1, 'R', 0.002, -0.006, 0.006, -0.03, -0.02, 0.02], [0.32, 0.07, -0.108, -0.47, 0.6, 0.02, -0.02], [0.56, ...plus(AK_A0, [0.004, 0.002, 0, 0.05, 0.01, -0.03])], [0.8, ...AK_A0]];
function akInspect(rare) {
  if (rare) {
    const D = 4.5, K = (r) => secK(D, r);
    return {
      dur: D, abs: { c: AK_C, rows: K([...akIn, [1.25, ...plus(AK_A0, [0.03, 0.013, 0.013, -0.05, 0.01, 0.045])], [1.5, ...plus(AK_A0, [0.034, 0.006, 0.014, -0.05, 0.05, -0.05])], [1.86, ...plus(AK_UP, [-0.004, 0.004, 0, 0.02, 0.04, -0.05])], [2.1, ...AK_UP],
        [2.72, ...plus(AK_UP, [0.004, 0.004, 0.006, -0.02, 0.012, 0.03])], [2.82, ...plus(AK_UP, [0.004, 0.005, 0.006, -0.02, 0.014, 0.03])], [2.88, ...plus(AK_UP, [0.022, 0.017, 0.012, -0.05, 0.07, 0.075])], [3.02, ...plus(AK_UP, [0.008, 0.0, 0.004, -0.01, -0.012, 0.02])], [3.2, ...plus(AK_UP, [0.006, 0.004, 0.006, -0.03, 0, 0.03])],
        [3.58, 0.075, -0.095, -0.44, 0.62, 0.2, -0.24], [3.92, 'R', -0.006, 0.004, -0.012, 0.05, 0.02, -0.03], [4.18, 'R', 0, -0.002, 0.002, -0.006, -0.004, 0.004], [D, 'R']]) },
      lh: K([[0, 'grip'], [0.08, 'grip'], [0.34, 'cradle'], [1.42, 'cradle'], [1.68, 'akPalmO'], [1.98, 'akPalm'], [2.3, 'akPalm2'], [2.62, 'akPalm'], [2.72, 'akPalmB'], [2.87, 'akMag'], [3.12, 'akMag'], [3.3, 'akMagO'], [3.66, 'grip'], [D, 'grip']]),
      rh: [[0, 'grip'], [1, 'grip']], ev: K([[0.12, 'cloth'], [1.5, 'cloth'], [2.86, 'tap'], [3.3, 'cloth']]),
    };
  }
  const D = 4.9, K = (r) => secK(D, r);
  return {
    dur: D, abs: { c: AK_C, rows: K([...akIn, [1.3, ...plus(AK_A0, [0.042, 0.018, 0.018, -0.075, 0.012, 0.06])], [1.95, ...AK_A], [2.14, ...plus(AK_A, [0.002, -0.002, 0.004, 0.01, 0, 0.01])], [2.4, 0.076, -0.052, -0.41, 0.5, 0.3, 0.1], [2.62, 0.07, -0.058, -0.43, -0.32, 0.31, 0.4],
      [2.86, ...plus(AK_B, [0, 0.003, 0, -0.045, 0.012, 0.03])], [3.1, ...AK_B], [3.55, ...plus(AK_B, [-0.004, 0.004, 0.006, 0.025, 0.012, -0.02])], [3.98, ...plus(AK_B, [-0.006, 0.006, 0.01, 0.03, 0.018, -0.035])],
      [4.24, 0.075, -0.1, -0.45, -0.5, 0.1, 0.24], [4.5, 'R', -0.004, -0.006, -0.006, -0.05, -0.02, 0.03], [4.7, 'R', 0, 0.002, 0.001, 0.005, 0.005, -0.004], [D, 'R']]) },
    lh: K([[0, 'grip'], [0.08, 'grip'], [0.34, 'cradle'], [2.12, 'cradle'], [2.42, 'akMagO'], [2.72, 'akMag'], [3.96, 'akMag'], [4.16, 'akMagO'], [4.46, 'grip'], [D, 'grip']]),
    rh: [[0, 'grip'], [1, 'grip']], ev: K([[0.12, 'cloth'], [2.16, 'cloth'], [2.72, 'tap'], [4.02, 'cloth']]),
  };
}

const HK_SLAP = [0.169, -0.106, -0.41, 0.3, 0.25, -0.1];   // ствол вверх-влево, рукоятка затвора открыта для удара ладонью
const HK_LOAD = [0.135, -0.085, -0.4, 0.36, 0.36, -0.12], AR_LOAD = [0.135, -0.075, -0.42, 0.4, 0.4, -0.12];
// доставание MP5: рукоятка стоит на задержке — левая ладонь бьёт по ней сверху («HK slap»), затвор уходит вперёд
function hkDraw() {
  const D = 1.12, K = (r) => secK(D, r), S = HK_SLAP;
  return {
    dur: D, ready: 0.92, abs: { c: HK_C, rows: K([[0, 'R', 0.05, -0.2, 0.03, 0.25, -0.55, 0.35], [0.14, ...plus(S, [-0.01, -0.06, 0.01, 0, -0.16, 0.12])], [0.3, ...plus(S, [0, 0.004, 0, 0.02, 0.03])], [0.46, ...S],
      [0.55, ...plus(S, [0.004, -0.02, 0.006, -0.03, -0.1, -0.05])], [0.64, ...plus(S, [0.002, 0.004, 0, 0.01, 0.02, 0.02])], [0.86, 'R', 0, 0.004, -0.004, 0.02, 0.015, 0.01], [0.98, 'R', 0, -0.002, 0.002, -0.004, -0.004], [D, 'R']]) },
    lh: K([[0, 'pocket'], [0.08, 'pocket'], [0.3, 'hkUp'], [0.45, 'hkUp2'], [0.54, 'hkSlap'], [0.58, 'hkSlap'], [0.67, 'hkLow'], [0.86, 'grip'], [D, 'grip']]), rh: [[0, 'grip'], [1, 'grip']],
    ch: K([[0, 0.07], [0.53, 0.07], [0.57, 0], [D, 0]]), chUp: K([[0, 1], [0.51, 1], [0.54, 0], [D, 0]]), ev: K([[0.04, 'cloth'], [0.54, 'tap'], [0.56, 'forward']]),
  };
}
// осмотр MP5: левым боком к камере (рука отпускает цевьё), медленно задирает ствол, потом правым боком вверх — магазин смотрит вправо
const HK_A = [0.118, -0.118, -0.68, 1.4, 0.0, 0.0], HK_A2 = [0.15, -0.093, -0.63, 1.24, 0.19, -0.04], HK_B = [0.1, -0.09, -0.542, -0.0565, 0.546, 1.497];
function hkInspect() {
  const D = 5.1, K = (r) => secK(D, r);
  return {
    dur: D, abs: { c: HK_C, rows: K([[0, 'R'], [0.1, 'R', 0.002, -0.006, 0.006, -0.03, -0.02, 0.02], [0.3, 0.12, -0.115, -0.56, 0.85, -0.02, 0.05], [0.52, ...plus(HK_A, [0.004, 0.004, 0, 0.05, 0.015])], [0.78, ...HK_A], [1.4, ...plus(HK_A, [0.006, 0.004, 0.006, -0.03, 0.03, -0.01])],
      [2.3, ...HK_A2], [2.55, ...plus(HK_A2, [0.002, 0.004, 0.004, -0.05, 0.03, 0.05])], [2.78, 0.125, -0.092, -0.585, 0.6, 0.42, 0.8], [3.02, ...plus(HK_B, [0, 0.004, 0, 0, 0.03, 0.05])], [3.25, ...HK_B], [4.1, ...plus(HK_B, [-0.006, 0.006, 0.012, -0.05, 0.03, -0.06])],
      [4.36, 0.11, -0.1, -0.46, 0.04, 0.33, 0.85], [4.66, 'R', 0, 0.006, -0.004, 0.02, 0.025, 0.02], [4.86, 'R', 0, -0.002, 0.002, 0, -0.005], [D, 'R']]) },
    lh: K([[0, 'grip'], [0.1, 'grip'], [0.36, 'hkOff'], [0.5, 'pocket'], [4.2, 'pocket'], [4.6, 'grip'], [D, 'grip']]), rh: [[0, 'grip'], [1, 'grip']],
    ev: K([[0.12, 'cloth'], [2.55, 'cloth'], [4.25, 'cloth'], [4.6, 'tap']]),
  };
}
// перезарядка с магазином (MP5 и M4): ствол вверх-влево, рука уносит магазин вниз-влево, приносит новый, хлопок по донцу;
// после пустого MP5 — рукоятку сперва ставят на задержку, в конце бьют по ней ладонью, у M4 — нажимают кнопку затворной задержки
function magReload(kind, empty) {
  const hk = kind === 'hk', D = hk ? (empty ? 3.0 : 2.45) : (empty ? 2.75 : 2.4), K = (r) => secK(D, r), L = hk ? HK_LOAD : AR_LOAD, C = hk ? HK_C : AR_C, o = hk && empty ? 0.3 : 0;
  const rows = [[0, 'R'], [0.1, 'R', 0, -0.006, 0.004, 0, -0.02, 0.02], [0.36, ...plus(L, [0, 0.006, 0, 0.02, 0.03, 0.02])], [0.52, ...L]];
  if (o) rows.push([0.68, ...plus(L, [0.002, -0.002, 0.012, 0, -0.02])]);
  rows.push([0.62 + o, ...plus(L, [0.002, -0.006, 0.002, 0, -0.03, 0.03])], [0.8 + o, ...plus(L, [-0.002, 0.005, 0, 0.015, 0.02, -0.03])], [1.25 + o, ...plus(L, [0, 0, 0.004, 0.03, -0.01, -0.07])], [1.52 + o, ...L],
    [1.6 + o, ...plus(L, [0, 0.009, 0, 0, 0.035])], [1.68 + o, ...plus(L, [0, 0.001, 0, 0, 0.004])], [1.77 + o, ...plus(L, [0, 0.012, 0, 0.005, 0.045, -0.02])], [1.88 + o, ...plus(L, [0, -0.002, 0, 0, -0.01])]);
  const lh = [[0, 'grip'], [0.12, 'grip']], ev = [[0.08, 'cloth']]; let ch, chUp;
  if (o) { lh.push([0.3, 'hkPull'], [0.62, 'hkPull'], [0.68, 'hkOff']); ch = [[0, 0], [0.34, 0], [0.52, 0.07], [2.55, 0.07], [2.59, 0]]; chUp = [[0, 0], [0.52, 0], [0.6, 1], [2.53, 1], [2.56, 0]]; ev.push([0.42, 'rack']); }
  lh.push([0.44 + o, 'mag'], [0.92 + o, 'mag'], [1.04 + o, 'pocket'], [1.14 + o, 'pocket'], [1.26 + o, 'mag'], [1.63 + o, 'mag'], [1.7 + o, 'magLow'], [1.76 + o, 'tap'], [1.8 + o, 'tap']);
  ev.push([0.58 + o, 'magout'], [1.02 + o, 'cloth'], [1.6 + o, 'magin'], [1.76 + o, 'tap']);
  if (o) {   // удар по рукоятке
    rows.push([2.3, ...HK_SLAP], [2.48, ...plus(HK_SLAP, [0, 0.003, 0, 0.01, 0.015])], [2.57, ...plus(HK_SLAP, [0.004, -0.02, 0.006, -0.03, -0.1, -0.05])], [2.65, ...plus(HK_SLAP, [0.002, 0.003, 0, 0.01, 0.01, 0.02])], [2.84, 'R', 0, 0.004, -0.003, 0.015, 0.012, 0.01]);
    lh.push([2.32, 'hkUp'], [2.48, 'hkUp2'], [2.56, 'hkSlap'], [2.6, 'hkSlap'], [2.68, 'hkLow'], [2.85, 'grip']); ev.push([2.56, 'tap'], [2.58, 'forward']);
  } else if (!hk && empty) {
    rows.push([2.06, ...plus(L, [0, -0.002, 0, 0, 0, -0.06])], [2.13, ...plus(L, [0.006, -0.002, 0.002, 0.03, -0.01, 0.02])], [2.22, ...L], [2.52, 'R', 0, 0.004, -0.003, 0.015, 0.012, 0.01]);
    lh.push([2.04, 'arCatch'], [2.14, 'arCatch'], [2.24, 'magLow'], [2.5, 'grip']); ev.push([2.1, 'forward']);
  } else { rows.push([D - 0.24, 'R', 0, 0.004, -0.003, 0.015, 0.012, 0.01]); lh.push([1.92 + o, 'magLow'], [D - 0.22, 'grip']); }
  rows.push([D, 'R']); lh.push([D, 'grip']);
  return {
    dur: D, abs: { c: C, rows: K(rows) }, lh: K(lh), rh: [[0, 'grip'], [1, 'grip']], ev: K(ev), ...(ch ? { ch: K([...ch, [D, 0]]), chUp: K([...chUp, [D, 0]]) } : {}),
    mag: K([[0, 0, 0, 0, 0, 1], [0.52 + o, 0, 0, 0, 0, 1], [0.62 + o, 0, -0.018, 0.003, hk ? -0.16 : 0, 1], [0.74 + o, -0.02, -0.11, 0.03, hk ? -0.3 : 0.05, 1], [0.98 + o, -0.2, -0.5, 0.16, 0.2, 1], [1.16 + o, -0.2, -0.5, 0.16, 0.2, 1],
      [1.38 + o, -0.012, -0.1, 0.01, hk ? -0.26 : 0.06, 1], [1.5 + o, 0, -0.04, 0.002, hk ? -0.12 : 0.02, 1], [1.6 + o, 0, -0.004, 0, 0, 1], [1.76 + o, 0, -0.004, 0, 0, 1], [1.79 + o, 0, 0, 0, 0, 1], [D, 0, 0, 0, 0, 1]]),
  };
}
// осмотр M4: левым боком (рука отпускает цевьё), затем ближе и ствол круто вверх — раскрытая левая кисть рядом с магазином
const AR_A = [0.055, -0.1, -0.6, 0.98, 0.12, -0.06], AR_B = [0.131, -0.04, -0.4, 0.42, 0.47, -0.16];
function arInspect() {
  const D = 5.2, K = (r) => secK(D, r);
  return {
    dur: D, abs: { c: AR_C, rows: K([[0, 'R'], [0.1, 'R', 0.002, -0.006, 0.006, -0.03, -0.02, 0.02], [0.32, 0.09, -0.105, -0.5, 0.6, 0.06, 0.02], [0.54, ...plus(AR_A, [0.002, 0.004, 0, 0.04, 0.02])], [0.8, ...AR_A], [1.6, ...plus(AR_A, [0.004, 0.004, 0.004, -0.03, 0.03, -0.01])], [2.4, ...plus(AR_A, [0.002, 0, 0.01, 0.02, -0.02, 0.01])],
      [2.65, 0.09, -0.08, -0.52, 0.78, 0.26, -0.1], [2.98, ...plus(AR_B, [0, 0.005, 0, -0.02, 0.03])], [3.25, ...AR_B], [4.15, ...plus(AR_B, [-0.004, 0.004, 0.006, 0.05, -0.03, -0.03])], [4.45, 0.13, -0.075, -0.4, 0.2, 0.24, -0.04], [4.72, 'R', 0, 0.005, -0.004, 0.015, 0.02, 0.01], [4.95, 'R', 0, -0.002, 0.002, 0, -0.005], [D, 'R']]) },
    lh: K([[0, 'grip'], [0.1, 'grip'], [0.36, 'hkOff'], [0.5, 'pocket'], [2.6, 'pocket'], [3.0, 'arOpen'], [3.6, 'arOpen2'], [4.1, 'arOpen'], [4.3, 'hkOff'], [4.66, 'grip'], [D, 'grip']]), rh: [[0, 'grip'], [1, 'grip']],
    ev: K([[0.12, 'cloth'], [2.6, 'cloth'], [4.3, 'cloth'], [4.66, 'tap']]),
  };
}
function arDraw() {
  const D = 1.05, K = (r) => secK(D, r), S = [0.13, -0.085, -0.5, 0.3, 0.17, 0.06];
  return {
    dur: D, ready: 0.88, abs: { c: AR_C, rows: K([[0, 'R', 0.05, -0.2, 0.03, 0.25, -0.55, 0.35], [0.14, ...plus(S, [-0.01, -0.06, 0.01, 0, -0.16, 0.1])], [0.3, ...S], [0.42, ...plus(S, [0, -0.002, 0.016, 0, -0.02])], [0.5, ...plus(S, [0, 0.002, -0.008, 0, 0.01])], [0.78, 'R', 0, 0.004, -0.004, 0.02, 0.015, 0.01], [0.92, 'R', 0, -0.002, 0.002, -0.004, -0.004], [D, 'R']]) },
    lh: K([[0, 'pocket'], [0.06, 'pocket'], [0.28, 'arCh'], [0.44, 'arCh'], [0.53, 'chAway'], [0.8, 'grip'], [D, 'grip']]), rh: [[0, 'grip'], [1, 'grip']],
    ch: K([[0, 0], [0.3, 0], [0.42, 0.055], [0.45, 0.055], [0.49, 0], [D, 0]]), ev: K([[0.04, 'cloth'], [0.38, 'rack'], [0.48, 'forward']]),
  };
}
// дробовик: выстрел — резкий подскок, затем цевьё на себя (ствол уходит вверх-влево с креном) и вперёд
function pumpCycle() {
  const D = 0.84, K = (r) => secK(D, r);
  return {
    dur: D, abs: { c: PUMP_C, rows: K([[0, 'R'], [0.03, 'R', 0.002, 0.01, 0.062, 0.01, 0.085, -0.03], [0.09, 'R', 0.003, 0.016, 0.036, 0.015, 0.1, -0.02], [0.18, 'R', 0, 0.004, 0.006, 0.04, 0.045, 0.06], [0.27, 'R', -0.006, -0.002, 0, 0.09, 0.05, 0.17],
      [0.38, 'R', -0.004, -0.01, 0.03, 0.1, 0.085, 0.22], [0.44, 'R', -0.004, -0.009, 0.024, 0.1, 0.08, 0.22], [0.54, 'R', -0.004, 0, -0.018, 0.075, 0.03, 0.15], [0.68, 'R', 0, 0.002, -0.004, 0.015, -0.006, 0.02], [D, 'R']]) },
    lh: [[0, 'grip'], [1, 'grip']], rh: [[0, 'grip'], [1, 'grip']],
    pump: K([[0, 0], [0.25, 0], [0.38, 1], [0.43, 1], [0.54, 0], [D, 0]]), ev: K([[0.3, 'rack'], [0.36, 'eject'], [0.52, 'forward']]),
  };
}
function pumpDraw() {
  const D = 1.0, K = (r) => secK(D, r);
  return {
    dur: D, ready: 0.82, abs: { c: PUMP_C, rows: K([[0, 'R', 0.05, -0.22, 0.03, 0.2, -0.5, 0.35], [0.16, 'R', 0.006, -0.05, -0.005, 0.14, 0.04, 0.26], [0.3, 'R', -0.004, 0.008, -0.01, 0.13, 0.12, 0.2], [0.43, 'R', -0.004, -0.004, 0.026, 0.13, 0.15, 0.22], [0.48, 'R', -0.004, -0.004, 0.02, 0.13, 0.145, 0.22],
      [0.59, 'R', -0.004, 0.004, -0.02, 0.09, 0.07, 0.14], [0.78, 'R', 0, 0.003, -0.002, 0.01, 0.004, 0.01], [D, 'R']]) },
    lh: K([[0, 'pocket'], [0.04, 'pocket'], [0.24, 'grip'], [D, 'grip']]), rh: [[0, 'grip'], [1, 'grip']],
    pump: K([[0, 0], [0.3, 0], [0.43, 1], [0.48, 1], [0.59, 0], [D, 0]]), ev: K([[0.03, 'cloth'], [0.36, 'rack'], [0.57, 'forward']]),
  };
}
// осмотр дробовика: левым боком к камере (кисть снизу, большой палец на ближнем боку), перекат верхом к камере и дальше — видно окно выброса, цевьё сверху
const SG_A = [0.115, -0.105, -0.7, 1.08, -0.04, 0.08], SG_T = [0.1, -0.12, -0.62, 0.95, -0.06, 0.95], SG_B = [0.105, -0.135, -0.53, 0.84, 0.03, 2.0];
function pumpInspect() {
  const D = 5.4, K = (r) => secK(D, r);
  return {
    dur: D, abs: { c: PUMP_C, rows: K([[0, 'R'], [0.1, 'R', 0.002, -0.006, 0.006, -0.03, -0.02, 0.02], [0.34, 0.12, -0.115, -0.58, 0.55, -0.03, 0.06], [0.58, ...plus(SG_A, [0.002, 0.004, 0, 0.05, 0.015])], [0.85, ...SG_A], [1.9, ...plus(SG_A, [0.004, 0.003, 0.012, -0.05, 0.02, 0.04])],
      [2.25, ...plus(SG_T, [0, 0.003, 0, 0.02, 0.01, -0.12])], [2.6, ...SG_T], [2.85, ...plus(SG_T, [0, 0, 0.02, -0.02, 0.02, 0.3])], [3.15, ...plus(SG_B, [0, 0.003, 0, 0, 0.01, 0.05])], [3.4, ...SG_B], [4.35, ...plus(SG_B, [-0.003, 0.004, 0.012, -0.05, 0.02, -0.08])],
      [4.62, 0.115, -0.125, -0.48, 0.35, 0, 0.9], [4.92, 'R', 0, 0.005, -0.004, 0.015, 0.015, 0.03], [5.12, 'R', 0, -0.002, 0.002, 0, -0.004], [D, 'R']]) },
    lh: K([[0, 'grip'], [0.12, 'grip'], [0.52, 'sgA'], [1.95, 'sgA'], [2.5, 'sgT'], [2.7, 'sgT'], [3.15, 'sgB'], [4.35, 'sgB'], [4.85, 'grip'], [D, 'grip']]), rh: [[0, 'grip'], [1, 'grip']],
    ev: K([[0.14, 'cloth'], [2.0, 'cloth'], [2.8, 'cloth'], [4.45, 'cloth'], [4.88, 'tap']]),
  };
}
// перезарядка дробовика: ружьё боком, низ коробки к левой руке; патроны по одному снизу в окно, каждый досылается большим пальцем; после пустого — цевьё
function pumpReload(n, empty) {
  const lead = 0.5, per = 0.47, tail = empty ? 0.8 : 0.42, D = lead + per * n + tail, K = (r) => secK(D, r), S = [0.16, -0.085, -0.47, 0.5, 0.2, -0.3];
  const rows = [[0, 'R'], [0.1, 'R', 0, -0.006, 0.004, 0, -0.02, 0.02], [0.36, ...plus(S, [0, 0.005, 0, 0.02, 0.02, -0.03])], [lead, ...S]], lh = [[0, 'grip'], [0.12, 'grip'], [0.4, 'sgShell']], shell = [[0, 0]], ev = [[0.08, 'cloth']];
  for (let i = 0; i < n; i++) {
    const s = lead + per * i, j = i % 2 ? 1 : -1;
    lh.push([s + 0.02, 'sgShell'], [s + 0.2, 'sgPort'], [s + 0.3, 'sgPortIn'], [s + 0.34, 'sgPortIn']);
    shell.push([s, 0], [s + 0.01, 1], [s + 0.29, 1], [s + 0.3, 0]);
    rows.push([s + 0.2, ...plus(S, [0, -0.002, 0, 0, -0.008])], [s + 0.3, ...plus(S, [0.001 * j, 0.008, -0.005, 0.006 * j, 0.024, 0.012 * j])], [s + 0.42, ...S]);
    if (i < n - 1) lh.push([s + per, 'sgShell']);
    ev.push([s + 0.29, 'shell']);
  }
  const e = lead + per * n; lh.push([e + 0.16, 'grip']);
  if (empty) {
    rows.push([e + 0.14, 'R', -0.004, 0.002, -0.004, 0.11, 0.06, 0.12], [e + 0.32, 'R', -0.004, -0.006, 0.028, 0.12, 0.1, 0.21], [e + 0.37, 'R', -0.004, -0.006, 0.022, 0.12, 0.095, 0.21], [e + 0.48, 'R', -0.004, 0.002, -0.018, 0.08, 0.04, 0.13], [e + 0.63, 'R', 0, 0.002, -0.003, 0.012, -0.004, 0.015]);
    ev.push([e + 0.25, 'rack'], [e + 0.46, 'forward']);
  } else rows.push([e + 0.24, 'R', 0, 0.004, -0.003, 0.015, 0.012, 0.01]);
  rows.push([D, 'R']); lh.push([D, 'grip']); shell.push([D, 0]);
  return { dur: D, abs: { c: PUMP_C, rows: K(rows) }, lh: K(lh), rh: [[0, 'grip'], [1, 'grip']], shell: K(shell), ev: K(ev), ...(empty ? { pump: K([[0, 0], [e + 0.18, 0], [e + 0.32, 1], [e + 0.37, 1], [e + 0.48, 0], [D, 0]]) } : {}) };
}
// левая кисть этих клипов. g — точка в системе оружия (или part — деталь, mag — низ магазина), off — сдвиг в системе камеры;
// f, n, td — направления: cam — в системе камеры, иначе в системе оружия; cp — точка сразу в системе камеры; arm — плечо и локоть (камера)
const LOW_ARM = { sh: [0.08, -0.12, -0.22], pole: [-0.35, -1.5, -0.6] };
const LH = {
  // редкий осмотр АК: ладонь раскрыта к камере слева от магазина (в системе камеры), пальцы чуть шевелятся, замах перед хлопком
  akPalmO: { cam: true, cp: [-0.17, -0.105, -0.57], f: [0.35, 0.75, -0.55], n: [0.45, 0.35, 0.82], td: [-0.2, 0.95, 0.25], curl: 0.3, thumb: 0.6, spread: [-0.04, 0, 0.03, 0.06], inset: [0.07, 0.02], fc: [[0.2, 0.35, 0.2], [0.3, 0.4, 0.25], [0.35, 0.45, 0.25], [0.4, 0.5, 0.3]] },
  akPalm: { cam: true, cp: [-0.276, -0.13, -0.58], f: [0.3, 0.93, -0.2], n: [0.3, 0.1, 0.95], td: [-0.2, 0.95, 0.25], curl: 0.3, thumb: 0.6, spread: [-0.04, 0, 0.03, 0.06], inset: [0.07, 0.02], fc: [[0.15, 0.3, 0.2], [0.28, 0.4, 0.25], [0.35, 0.45, 0.25], [0.42, 0.5, 0.3]] },
  akPalm2: { cam: true, cp: [-0.27, -0.125, -0.58], f: [0.34, 0.92, -0.18], n: [0.34, 0.08, 0.94], td: [-0.2, 0.95, 0.25], curl: 0.3, thumb: 0.6, spread: [-0.04, 0, 0.03, 0.06], inset: [0.07, 0.02], fc: [[0.25, 0.4, 0.25], [0.45, 0.55, 0.3], [0.55, 0.65, 0.35], [0.6, 0.7, 0.4]] },
  akPalmB: { cam: true, cp: [-0.29, -0.15, -0.55], f: [0.45, 0.86, -0.25], n: [0.6, 0.15, 0.78], td: [-0.2, 0.95, 0.25], curl: 0.2, thumb: 0.5, spread: [-0.04, 0, 0.03, 0.06], inset: [0.07, 0.02], fc: [[0.1, 0.25, 0.15], [0.12, 0.25, 0.15], [0.16, 0.3, 0.2], [0.2, 0.3, 0.2]] },
  hkUp: { cp: [0.005, 0.012, -0.44], cam: 1, f: [0.12, 0.97, -0.2], n: [0.35, -0.12, -0.93], td: [0.9, 0.4, -0.1], thumb: 0.15, fc: [[0.05, 0.12, 0.08], [0.02, 0.1, 0.08], [0.05, 0.14, 0.1], [0.12, 0.2, 0.12]], inset: [0.085, 0.02] },
  hkUp2: { cp: [0.0, 0.04, -0.43], cam: 1, f: [0.05, 0.99, 0.08], n: [0.35, 0.03, -0.93], td: [0.9, 0.4, -0.1], thumb: 0.15, fc: [[0.02, 0.1, 0.06], [0, 0.08, 0.06], [0.02, 0.1, 0.08], [0.08, 0.16, 0.1]], inset: [0.085, 0.02] },
  hkSlap: { g: [-0.036, -0.036, -0.15], cam: 1, f: [0.5, 0.45, -0.74], n: [0.45, -0.88, -0.15], td: [0.7, 0.4, 0.6], thumb: 0.2, fc: [[0.12, 0.2, 0.12], [0.1, 0.2, 0.12], [0.12, 0.22, 0.14], [0.18, 0.25, 0.15]], inset: [0.085, 0.022] },
  hkLow: { g: [-0.05, -0.12, -0.14], cam: 1, f: [0.45, 0.4, -0.8], n: [0.75, 0.2, 0.5], thumb: 0.3, curl: 0.45, idx: 0.4, inset: [0.075, 0.032] },
  hkOff: { g: [-0.06, -0.17, -0.12], cam: 1, f: [0.3, 0.7, -0.65], n: [0.85, 0.4, 0.2], thumb: 0.3, curl: 0.5, idx: 0.45, inset: [0.075, 0.032] },
  hkPull: { part: 'ChargingHandle', p: [-0.016, 0.006, -0.012], f: [0.55, 0.5, -0.67], n: [0.62, -0.1, 0.78], td: [0.5, 0.6, -0.4], thumb: 0.6, curl: 0.75, idx: 0.7, inset: [0.1, 0.026] },
  magLow: { mag: 1, off: [-0.03, -0.075, 0.02], cam: 1, f: [0.35, 0.75, -0.55], n: [0.4, 0.85, -0.3], thumb: 0.3, curl: 0.35, idx: 0.3, inset: [0.08, 0.025] },
  arCh: { part: 'ChargingHandle', p: [-0.004, 0.006, 0.03], cam: 1, f: [0.68, 0.5, -0.54], n: [0.42, -0.72, -0.55], td: [0.75, -0.35, -0.3], thumb: 0.55, fc: [[0.75, 1.0, 0.6], [0.95, 1.15, 0.7], [1.15, 1.25, 0.8], [1.25, 1.3, 0.8]], inset: [0.098, 0.028], arm: LOW_ARM },
  arCatch: { g: [-0.03, -0.085, -0.03], cam: 1, f: [0.3, 0.72, -0.62], n: [0.93, -0.1, 0.33], td: [0.35, 0.75, 0.5], thumb: 0.2, fc: [[0.15, 0.25, 0.15], [0.2, 0.3, 0.2], [0.28, 0.35, 0.22], [0.35, 0.4, 0.25]], inset: [0.075, 0.024], arm: LOW_ARM },
  chAway: { cam: 1, part: 'ChargingHandle', p: [-0.06, 0.0, 0.03], f: [0.75, 0.35, -0.55], n: [0.45, -0.6, -0.6], thumb: 0.3, curl: 0.6, idx: 0.5, inset: [0.085, 0.028], arm: LOW_ARM },
  arOpen: { cp: [0.0, -0.105, -0.46], cam: 1, f: [-0.05, 0.96, -0.25], n: [0.93, 0.02, -0.3], td: [0.45, 0.85, 0.25], thumb: 0.1, fc: [[0.15, 0.25, 0.15], [0.25, 0.35, 0.2], [0.35, 0.42, 0.25], [0.45, 0.45, 0.28]], inset: [0.08, 0.02], arm: LOW_ARM },
  arOpen2: { cp: [0.003, -0.1, -0.455], cam: 1, f: [0.0, 0.97, -0.24], n: [0.93, 0.05, -0.28], td: [0.4, 0.88, 0.25], thumb: 0.05, fc: [[0.08, 0.18, 0.1], [0.16, 0.28, 0.16], [0.28, 0.38, 0.22], [0.4, 0.42, 0.26]], inset: [0.08, 0.02], arm: LOW_ARM },
  sgA: { pump: 1, g: [0, -0.07, -0.33], cam: 1, off: [0, -0.012, 0.004], f: [0.05, 0.62, -0.78], n: [0, 0.82, 0.57], td: [-0.12, 0.97, 0.2], thumb: 0.12, curl: 0.75, idx: 0.7, inset: [0.075, 0.034], arm: LOW_ARM },
  sgT: { pump: 1, g: [-0.02, -0.045, -0.33], cam: 1, off: [0, -0.02, 0.004], f: [0.05, 0.62, -0.78], n: [0, 0.82, 0.57], td: [-0.12, 0.97, 0.2], thumb: 0.12, curl: 0.7, idx: 0.65, inset: [0.075, 0.034], arm: LOW_ARM },
  sgB: { pump: 1, g: [0.02, -0.03, -0.33], cam: 1, off: [0, -0.02, 0.004], f: [0.1, 0.66, -0.75], n: [0.02, 0.8, 0.6], td: [-0.5, 0.85, 0.15], thumb: 0.15, curl: 0.6, idx: 0.5, inset: [0.075, 0.034], arm: LOW_ARM },
  sgShell: { g: [-0.03, -0.27, 0.0], cam: 1, f: [0.35, 0.72, -0.6], n: [0.45, 0.7, 0.5], td: [0.3, 0.9, 0.1], thumb: 0.45, curl: 0.62, idx: 0.5, inset: [0.095, 0.03], arm: LOW_ARM },
  sgPort: { g: [-0.004, -0.098, -0.015], f: [0.12, 0.45, -0.88], n: [0.25, 0.93, 0.28], td: [0.2, 0.75, -0.6], thumb: 0.3, curl: 0.6, idx: 0.42, inset: [0.098, 0.03], arm: LOW_ARM },
  sgPortIn: { g: [-0.004, -0.086, -0.055], f: [0.12, 0.45, -0.88], n: [0.25, 0.93, 0.28], td: [0.2, 0.75, -0.6], thumb: 0.15, curl: 0.62, idx: 0.45, inset: [0.098, 0.03], arm: LOW_ARM },
};

function drawClip(kind, opts = {}) {
  if (kind === 'hk') return hkDraw();
  if (kind === 'ar') return arDraw();
  if (kind === 'pump') return pumpDraw();
  if (kind === 'bolt') return awpDraw();
  if (kind === 'ak') return akDraw();
  if (kind === 'usps') return uspsDraw(opts.empty);
  if (kind === 'deagle') return deagleDraw(opts.empty);
  const c = {
    dur: isPistol(kind) ? 0.45 : 0.6,
    gun: [[0, -0.9, 0.35, 0.5, 0.05, -0.22, 0.06], [0.55, 0.06, -0.02, -0.04, 0, 0.004, 0], [0.8, -0.015, 0, 0.01, 0, -0.002, 0], [1, ...REST]],
    lh: [[0, 'grip'], [1, 'grip']], rh: [[0, 'grip'], [1, 'grip']], ev: [],
  };
  return c;
}

const KIND = { pistol: 'pistol', smg: 'hk', ak: 'ak', m4: 'ar', shotgun: 'pump', sniper: 'bolt' };
// пистолеты: у USP-S (vkind 'usps') свои клипы, хват кистей — пистолетный
const isPistol = (k) => k === 'pistol' || k === 'usps' || k === 'deagle';
// постановка левой кисти на цевье: { p: сдвиг от метки, f, n, curl, idx, inset, thumb, td, spread, fc, fr } (система оружия)
const GRIP_L = {
  // АК: кисть снизу-слева под нижним цевьём, пальцы обхватывают его справа (не лежат сверху и не торчат за ствольной коробкой),
  // тыльная сторона кисти к камере и закрывает низ цевья, запястье ниже-левее, предплечье уходит вниз-влево — как в видео 1 (2.9 с);
  // подобрано по контуру перчатки и предплечья в кадре видео (совпадение 0.62 против 0.54 у прежнего хвата)
  ak: { p: [0.0077, -0.0171, -0.0505], f: [0.5325, 0.1647, -0.8303], n: [-0.549, 0.8138, -0.1906], curl: 0.9, idx: 0.85, inset: [0.07, 0.034], thumb: 0.15, td: [0.2579, 0.527, -0.8098] },
  // AWP (как в CS2): как на фото пользователя: ладонь под цевьём сразу за сошками, большой палец прижат к левому борту, запястье и предплечье уходят вниз-влево
  bolt: { p: [-0.0165, -0.0193, 0.016], f: [0.3995, 0.1949, -0.8958], n: [0.4532, 0.8898, 0.0539], curl: 0.98, idx: 0.98, inset: [0.07, 0.034], thumb: 1.0419, td: [0.3841, 0.4589, -0.8012], fc: [[1.4903, 1.3181, 0.8416], [-0.1966, 0.9889, 0.6733], [0.1482, 1.2889, 1.2559], [0.9568, 0.9366, 1.1605]], spread: [-0.1825, -0.1226, -0.0012, 0.1191] },   // пальцы лежат на цевье, не заходя внутрь
  // MP5 и дробовик (как в CS2): кисть снизу-слева под цевьём, тыльной стороной к камере, пальцы уходят под него; подобрано по расстоянию до модели — не заходит внутрь
  hk: { p: [-0.0217, -0.0032, 0.0018], f: [0.3159, 0.3547, -0.88], n: [0.5813, 0.8134, -0.0198], curl: 0.9, idx: 0.9, inset: [0.07, 0.034], thumb: 0, td: [0.3514, 0.4327, -0.8302], fc: [[1.3872, 1.1124, 0.859], [-0.25, 0.7871, 0.9866], [0.5484, 0.8274, 1.1256], [1.1838, 0.8612, 1.3]], spread: [-0.0289, 0.0171, -0.0332, 0.0714] },
  ar: { p: [-0.0275, -0.0208, 0.0244], f: [0.4502, 0.2069, -0.8686], n: [0.6045, 0.7943, -0.0611], curl: 0.9, idx: 0.9, inset: [0.07, 0.034], thumb: 0, td: [0.3141, 0.4585, -0.8313], fc: [[1.5, 1.1355, 0], [0.1164, 0.6292, 0.14], [0.6772, 0.5986, 0.2451], [1.2031, 0.6423, 0.3125]], spread: [-0.0646, -0.1494, -0.0314, 0.0099] },
  pump: { p: [-0.0207, -0.0183, -0.0021], f: [0.3394, 0.3168, -0.8857], n: [0.585, 0.8008, -0.1286], curl: 0.9, idx: 0.9, inset: [0.07, 0.034], thumb: 0, td: [0.2908, 0.4876, -0.8232], fc: [[1.3504, 0.9031, 1.1157], [0.0298, 0, 0.986], [0.5686, 0.6616, 0.8949], [1.1942, 0.9165, 0.8422]], spread: [-0.1757, -0.2155, -0.0304, 0.1782] },
};
// правая кисть на пистолетной рукояти: { p, f, n, curl, idx, inset, thumb, td, fc }
const AWP_MAG = { p: [-0.0156, -0.0269, -0.013], f: [0.5933, 0.4912, -0.6378], n: [0.6546, 0.2316, 0.7196], curl: 0.6, idx: 0.6, inset: [0.085, 0.03], thumb: 0.1364, td: [0.9246, 0.3057, -0.2272], fc: [[-0.0243, 0.8816, 1.2644], [0.618, 1.2905, 1.267], [1.0836, 1.2418, 1.1302], [0.9657, 1.2232, 1.0675]], spread: [0.1971, -0.0283, 0.1926, 0.0003] };   // левая кисть держит магазин AWP снизу-слева (от середины нижнего края)
const BOLT_RT = {   // AWP: другие постановки правой кисти у рукояти; ни одна не заходит внутрь винтовки
  gripT: { p: [0.0089, -0.019, -0.001], f: [0.0258, 0.1425, -0.9895], n: [-0.9817, -0.0459, -0.1851], curl: 0.95, idx: 1, inset: [0.07, 0.03], thumb: 0.7043, td: [-0.8241, 0.206, -0.5277], fc: [[1.0954, 0.9711, 0.6851], [1.1864, 1.273, 0.4754], [0.8754, 1.75, 1.2808], [1.2926, 1.3205, 0.7612]], spread: [0.0317, 0.0181, -0.0006, -0.0356] },   // осмотр: большой палец сквозь отверстие лежит на левом боку
  gripB: { p: [0.014, -0.0181, -0.002], f: [0.0855, 0.1562, -0.984], n: [-0.9542, -0.1476, -0.2601], curl: 0.95, idx: 1, inset: [0.07, 0.03], thumb: 0.6468, td: [-0.7808, 0.2754, -0.5609], fc: [[0.9258, 1.0386, 0.687], [1.0193, 1.3658, 0.4936], [0.739, 1.6973, 1.0188], [1.4212, 1.3963, 0.651]], spread: [0.0263, -0.001, -0.0007, -0.036] },   // перезарядка
  // путь к затвору: gripX — кисть отошла вправо, большой палец вышел из отверстия; gripZ — палец повёрнут вперёд, можно брать рукоять
  gripX: { p: [0.108, -0.024, 0.003], f: [0.05, 0.2, -0.98], n: [-0.98, -0.04, -0.18], thumb: 0, td: [-1, 0.1, -0.2], fc: [[0.4, 0.5, 0.35], [0.45, 0.6, 0.4], [0.45, 0.6, 0.4], [0.45, 0.6, 0.4]] },
  gripZ: { p: [0.12, -0.005, 0], f: [-0.05, 0.5, -0.86], n: [-0.98, -0.06, -0.18], thumb: 0.2, td: [0.05, 0.7, -0.7], fc: [[0.4, 0.5, 0.35], [0.45, 0.55, 0.38], [0.45, 0.55, 0.38], [0.45, 0.55, 0.38]] },
};
// левая кисть AWP в пути: раскрытая под цевьём (gripY) и у магазина (magO) — обходит ложу снизу
const AWP_LOFF = { p: [-0.0165, -0.0743, 0.016], f: [0.3995, 0.1949, -0.8958], n: [0.4532, 0.8898, 0.0539], curl: 0.98, idx: 0.98, inset: [0.07, 0.034], thumb: 1.0419, td: [0.3841, 0.4589, -0.8012], fc: [[1.4903, 1.3181, 0.8416], [-0.1966, 0.9889, 0.6733], [0.1482, 1.2889, 1.2559], [0.9568, 0.9366, 1.1605]], spread: [-0.1825, -0.1226, -0.0012, 0.1191] };
const AWP_MAGO = { p: [-0.0506, -0.0819, -0.013], f: [0.5933, 0.4912, -0.6378], n: [0.6546, 0.2316, 0.7196], curl: 0.6, idx: 0.6, inset: [0.085, 0.03], thumb: 0.1364, td: [0.9246, 0.3057, -0.2272], fc: [[-0.0146, 0.529, 0.7586], [0.3708, 0.7743, 0.7602], [0.6502, 0.7451, 0.6781], [0.5794, 0.7339, 0.6405]], spread: [0.1971, -0.0283, 0.1926, 0.0003] };
// кисть у рукояти затвора — как в видео: большой палец сверху поперёк рукояти, указательный обхватывает её сзади, предплечье снизу справа.
// BOLT_RO — раскрылась (тянется к рукояти или отпускает её), BOLT_RL — ушла вниз вправо, за край экрана
const BOLT_RO = { p: [0.052, -0.034, 0.03], f: [-0.5, 0.45, -0.74], n: [-0.7434, -0.6153, 0.1282], curl: 0.45, idx: 0.4, inset: [0.1, 0.035], thumb: 0.15, td: [-0.6, 0.75, -0.3], fc: [[0.55, 0.75, 0.45], [0.7, 0.8, 0.5], [0.85, 0.9, 0.5], [0.95, 0.95, 0.5]] };
const BOLT_RL = { ...BOLT_RO, thumb: 0.5, td: [-0.85, 0, -0.5], p: [0.085, -0.115, 0.05], f: [-0.62, 0.2, -0.76], n: [-0.45, -0.88, 0.14], fc: [[0.4, 0.5, 0.35], [0.5, 0.6, 0.4], [0.55, 0.65, 0.4], [0.6, 0.65, 0.4]] };
const BOLT_R = { p: [0.041, -0.03, 0.03], f: [-0.5, 0.45, -0.74], n: [-0.7434, -0.6153, 0.1282], curl: 1, idx: 0.9, inset: [0.1, 0.035], thumb: 0.7, td: [-0.8, 0.35, -0.45], fc: [[1.05, 1.35, 0.6], [1.25, 1.4, 0.8], [1.3, 1.4, 0.8], [1.35, 1.4, 0.8]] };
const GRIP_R = {
  // АК (как в CS2): кулак на рукоятке — указательный на спуске, остальные обхватывают её спереди и лежат на левой щёчке,
  // большой палец поперёк них; подобрано по расстоянию до модели — ни один палец не заходит внутрь
  ak: { p: [0.0124, -0.0046, 0.0245], f: [-0.1576, 0.0823, -0.9841], n: [-0.985, 0.1395, 0.1013], curl: 0.95, idx: 0.9, inset: [0.07, 0.03], thumb: 0.9797, td: [-0.9807, -0.1127, -0.1599], fc: [[0.8467, 0.9161, 0.7741], [1.2591, 0.9886, 0.8435], [1.3874, 0.9304, 0.8795], [1.5, 0.8899, 1.0004]], spread: [0.0371, -0.0005, 0.0068, 0.0115] },
  // AWP: кисть справа на рукояти под прикладом, слева видна только подушечка указательного в спусковой скобе
  bolt: { p: [0.0086, -0.0184, -0.0011], f: [0.0246, 0.1659, -0.9858], n: [-0.9819, -0.0414, -0.1849], curl: 0.95, idx: 1, inset: [0.07, 0.03], thumb: 0.7032, td: [-0.8416, 0.0865, -0.5332], fc: [[1.0959, 0.9715, 0.6849], [1.1614, 1.2748, 0.4755], [0.8776, 1.75, 1.276], [1.2925, 1.325, 0.7626]], spread: [0.0318, 0.0226, -0.0005, -0.0357] },   // большой палец — в отверстии приклада
  // дробовик: ладонь справа на шейке приклада, большой палец лежит поперёк неё сверху — самая заметная часть хвата в CS2
  pump: { p: [0.0365, 0.0448, -0.0426], f: [-0.1656, -0.4875, -0.8573], n: [-0.8715, -0.49, -0.0169], curl: 1, idx: 0.75, inset: [0.07, 0.03], thumb: 1.1792, td: [-0.8219, 0.0982, -0.5612], fc: [[1.0691, 0.9366, 0.7134], [1.0616, 0.9357, 0.7652], [1.2535, 1.1196, 1.0422], [1.1922, 0.876, 0.9718]], spread: [0.0039, 0.0027, -0.0318, 0.0136] },
  hk: { p: [0.0116, -0.0104, 0.0098], f: [0.0875, 0.199, -0.9761], n: [-0.9949, -0.0385, -0.0934], curl: 0.95, idx: 0.9, inset: [0.07, 0.03], thumb: 0.2672, td: [-0.4434, 0.5265, -0.7254], fc: [[0.7501, 0.7592, 1.1697], [0.7565, 0.8804, 1.1056], [0.9856, 1.0755, 1.209], [1.5, 0.9752, 0.878]], spread: [0.0149, 0.0044, -0.0016, -0.0507] },
  ar: { p: [0.0101, -0.0049, 0.0016], f: [0.0653, 0.282, -0.9572], n: [-0.9979, 0.0343, -0.0543], curl: 0.95, idx: 0.9, inset: [0.07, 0.03], thumb: 0.55, td: [-0.5, -0.05, -0.86], fc: [[0.25, 0.75, 0.6], [0.5268, 0.9861, 0.7395], [0.7809, 1.1945, 0.788], [1.0477, 1.4204, 0.8267]], spread: [0.0014, -0.0011, 0, 0.0025] },
};
// плечо (смещение от позы привязки) и точка, куда смотрит локоть (pole), в системе камеры
const ARM = {
  // АК: локоть внизу слева — предплечье уходит из-под кисти вниз-влево, как в видео
  ak: { L: { sh: [0.04, -0.1013, -0.2525], pole: [-0.45, -1.309, -0.703] } },
  hk: { L: { sh: [0.04, -0.1, -0.25], pole: [-0.45, -1.3, -0.7] } },
  pump: { L: { sh: [0.04, -0.1, -0.25], pole: [-0.45, -1.3, -0.7] } },
  ar: { L: { sh: [0.04, -0.1, -0.25], pole: [-0.45, -1.3, -0.7] } },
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
// осмотр АК, левый бок (как в CS2): цевьё лежит на полураскрытой кисти у его заднего края — ладонь вверх и к камере, пальцы уходят под цевьё,
// большой палец вверх-вперёд к стволу; p, f, n, td — в системе оружия, пальцы не заходят в цевьё; arm — плечо и локоть в системе камеры:
// локоть левее — предплечье уходит из-под кисти вниз-влево, а не столбом вниз (отладка — window.__cradle)
const CRADLE_L = { ak: { p: [-0.0221, -0.076, -0.0949], f: [0.605, 0.0209, -0.796], n: [-0.1172, 0.9924, -0.0375], curl: 0.6, idx: 0.55, spread: [0.0449, 0.0011, -0.0202, -0.0298], thumb: 0.95, td: [-0.3, 0.4, -0.86], inset: [0.07, 0.034], fc: [[0.5315, 0.3711, 0.3813], [0.7135, 0.5117, 0.4196], [0.9045, 0.6344, 0.4822], [1.1322, 0.7721, 0.5867]],
  arm: { sh: [0.04, -0.1013, -0.2525], pole: [-1.2, -1.0, -0.2] } } };
// осмотр АК: левая кисть на магазине (akMag), на пути к нему (akMagO) — в системе оружия, от метки левой руки
const AK_MAG = { p: [-0.0183, -0.131, 0.116], f: [0.4703, 0.218, -0.8552], n: [0.8589, 0.1183, 0.4982], curl: 1, idx: 1, inset: [0.07, 0.03], thumb: 0.3058, td: [0.5804, 0.736, -0.3485], fc: [[1.0117, 1.3527, 1.0507], [0.9354, 1.4002, 1.1051], [0.8541, 1.391, 1.0333], [0.9601, 1.4186, 1.0498]], spread: [0, 0, 0, 0.0011] };
const AK_MAGO = { ...AK_MAG, p: [-0.06, -0.155, 0.1], thumb: 0.05, fc: [[0.3, 0.5, 0.3], [0.35, 0.5, 0.35], [0.4, 0.55, 0.35], [0.45, 0.6, 0.4]] };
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
  placeHand(H, p, f, n, inset, pole, e) {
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
    if (e) {   // предплечье задано направлением e (от запястья к локтю): локоть и плечо ставятся под него, плечо — назад от локтя
      const S = H.upper.getWorldPosition(V()), E = H.fore.getWorldPosition(V()), W = H.hand.getWorldPosition(V()), Lu = S.distanceTo(E), Lf = E.distanceTo(W);
      const cq = this.group.parent ? this.group.parent.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
      const el = wrist.clone().addScaledVector(e, Lf), up = V(0.12, 0.3, 0.95).normalize().applyQuaternion(cq);
      H.upper.position.copy(H.upper.parent.worldToLocal(el.clone().addScaledVector(up, Lu))); H.upper.updateMatrixWorld(true);
      pole = el.clone().addScaledVector(el.clone().sub(wrist).addScaledVector(up, -Lu).normalize(), 0.5);
    }
    const sh = H.upper.getWorldPosition(V());
    const la = H.upper.getWorldPosition(V()).distanceTo(H.fore.getWorldPosition(V())) + H.fore.getWorldPosition(V()).distanceTo(H.hand.getWorldPosition(V()));
    const dist = sh.distanceTo(wrist), over = dist - la * 0.96;
    if (over > 0) {
      // в VR рука обязана дотянуться до контроллера — плечо может уехать дальше
      const dirW = V().subVectors(wrist, sh).normalize().multiplyScalar(Math.min(over, this.vr ? 0.5 : this.far ? 0.4 : 0.16));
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
  // стандартные перчатки: складки из расчёта ткани — часть в форме (смещения вершин std.bin), мелочь в текстурах
  loadStd() {
    if (this.std || !this.armMesh) return; this.std = {};
    const geo = this.armMesh.geometry, tl = new THREE.TextureLoader(), s = IS_MOBILE ? '_s' : '', A = 'assets/gloves/', V_ = '?v=' + STD_VER;
    const tex = (n, srgb) => tl.loadAsync(A + n + s + '.webp' + V_).then((t) => { t.flipY = false; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; });
    Promise.all([fetch(A + 'std.bin' + V_).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)), tex('std_n'), tex('std_c', true)]).then(([b, n, c]) => {
      const [total, m] = new Uint32Array(b, 0, 2), P = geo.attributes.position, N = geo.attributes.normal; if (total !== P.count) throw new Error('другая модель рук');
      const id = new Uint16Array(b, 8, m), rest = new DataView(b, 8 + m * 2), G = new Float32Array(total * 2);
      const F = this.std.old = [geo.attributes.aFlat, geo.attributes.aFlatN], f = F[0].array.slice(), fn = F[1].array.slice();
      for (let i = 0; i < m; i++) {
        const v = id[i], g = (o, c_) => rest.getInt16((o * m + i * 3 + c_) * 2, true);
        for (let k = 0; k < 3; k++) { f[v * 3 + k] += g(0, k) * 0.5e-6; fn[v * 3 + k] = g(3, k) / 32767 - N.getComponent(v, k); }
        for (let k = 0; k < 2; k++) G[v * 2 + k] = rest.getUint16((6 * m + i * 2 + k) * 2, true) / 65535;
      }
      geo.setAttribute('aGUV', new THREE.BufferAttribute(G, 2)); this.std.now = [new THREE.BufferAttribute(f, 3), new THREE.BufferAttribute(fn, 3)];
      setStdGloveTextures(this.mat, n, c); this.stdShape();
    }).catch((e) => { this.std = null; console.warn('стандартные перчатки', e); });
  }
  stdShape() {
    const s = this.std; if (!s?.now) return; const a = this.stdOn ? s.now : s.old, g = this.armMesh.geometry;
    if (g.attributes.aFlat !== a[0]) { g.setAttribute('aFlat', a[0]); g.setAttribute('aFlatN', a[1]); }
  }
  // перчатки: рисунок в шейдере или 3D-модель, заранее подогнанная к кисти и привязанная к костям рук (scripts/glove-fit)
  setGloves(id) {
    setGloveUniforms(this.mat, id);
    this.stdOn = id === 'default' || !GLOVES.some(g => g.id === id); this.stdShape(); if (this.stdOn) this.loadStd();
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
export const USPS_R = { p: [0.0055, -0.0195, 0.028], f: [0.5, 0.15, -0.84], n: [-0.85, -0.05, -0.52], curl: 0.95, idx: 1.0, inset: [0.064, 0.03], thumb: 0.12, td: [-0.115, 0.08, -1], fc: [[0.9, 1.3, 1.1], 0.95, 0.95, 0.95], spread: [0, 0, 0.08, 0.13] };
// осмотр и перезарядка, вид сбоку: gripS — плотный хват (кисть высоко под затвором, большой палец вперёд вдоль рамки, указательный в скобе,
// три пальца огибают рукоять спереди); gripO — хват ослаблен: большой палец вверх вдоль задника, три пальца выпрямлены вперёд
export const USPS_RS = { p: [0.008, -0.015, 0.012], f: [0.35, 0.3, -0.85], n: [-0.88, 0, -0.48], curl: 0.95, idx: 0.85, inset: [0.07, 0.03], thumb: 0.1, td: [-0.3, 0.22, -1], fc: [[1.0, 0.9, 0.5], 0.95, 0.95, 0.95], spread: [0.08, 0, 0.08, 0.13] };
export const USPS_RO = { p: [0.003, -0.008, -0.01], f: [0.4, -0.07, -0.9], n: [-0.8, 0, -0.6], curl: 0.5, idx: 0.75, inset: [0.07, 0.03], thumb: 0.3, td: [-0.35, 1, -1.05], fc: [[1.0, 0.85, 0.5], [0.88, 0.32, 0.22], [0.88, 0.32, 0.22], [0.92, 0.32, 0.22]], spread: [0.12, 0, 0.12, 0.19] };
// левый кулак на заднике затвора USP-S при доставании (подобран по кадрам 1.96–2.09 с видео): левее затвора, костяшки ряд вверх-вправо, большой палец за затвором
export const RACK_FIST = { dz: -0.01, off: [-0.07, -0.05, 0.03], f: [-0.15, 0.95, -0.3], n: [0.15, -0.05, -1], curl: 1.15, idx: 1.05, inset: [0.07, 0.03], thumb: 0.6, td: [0.35, 0.25, -1] };
// левая кисть при перезарядке USP-S (отладка — window.__ulh): uspsMag — система магазина (от середины донца), uspsRack — от верха задника затвора
// (сдвиг и направления в системе камеры, едет с затвором), остальные — система камеры
export const USPS_HAND = {
  uspsMag: { p: [-0.004, -0.062, 0.012], f: [0.55, 0.05, -0.83], n: [0.25, 0.95, 0.1], curl: 0.5, idx: 0.45, inset: [0.05, 0.03], thumb: 0.15, td: [-0.35, 1, -0.2] },
  uspsCup: { p: [-0.018, -0.105, 0.016], f: [0.5, 0.45, -0.74], n: [0.95, 0.3, 0], curl: 0.85, idx: 0.8, inset: [0.07, 0.032], thumb: 0.05, td: [-0.15, 0.7, -0.7] },
  uspsLow: { p: [0.045, -0.165, -0.42], f: [0.35, 0.2, -0.9], n: [0.45, 0.85, 0.1], curl: 0.5, idx: 0.4, inset: [0.06, 0.03], thumb: 0.05, td: [-0.6, 0.75, -0.3] },
  uspsUp: { p: [0.052, -0.155, -0.43], f: [0.25, 0.6, -0.76], n: [0.95, -0.1, -0.25], curl: 0.5, idx: 0.4, inset: [0.06, 0.03], thumb: 0, td: [0.1, 1, 0] },
  uspsRack: { dz: -0.01, off: [-0.054, -0.02, 0.038], f: [-0.06, 0.88, -0.5], n: [0.18, -0.4, -0.9], curl: 1.15, idx: 0.95, inset: [0.07, 0.03], thumb: 0.35, td: [0.8, 0.4, -0.6] },
  uspsRackT: { dz: -0.01, off: [-0.054, -0.02, 0.038], f: [-0.06, 0.88, -0.5], n: [0.18, -0.4, -0.9], curl: 1.15, idx: 0.95, inset: [0.07, 0.03], thumb: 1, td: [0.2, 0.75, -0.8] },   // большой палец прижат к затвору
  uspsOff: { p: [0.098, -0.115, -0.44], f: [-0.05, 0.95, -0.3], n: [0.15, -0.1, -1], curl: 1.05, idx: 0.12, inset: [0.07, 0.03], thumb: 0.5, td: [0.35, 0.25, -1] },
  // доставание: кулак отпустил затвор и ушёл вниз, раскрылся слева от пистолета, ладонь подходит к рукояти
  uspsLet: { p: [0.155, -0.178, -0.44], f: [-0.05, 0.95, -0.3], n: [0.15, -0.1, -1], curl: 1.1, idx: 0.8, inset: [0.07, 0.03], thumb: 0.5, td: [0.35, 0.25, -1] },
  uspsOffD: { p: [0.068, -0.158, -0.48], f: [-0.02, 0.95, -0.3], n: [0.35, -0.1, -0.95], curl: 0.8, idx: 0.1, inset: [0.07, 0.03], thumb: 0.9, td: [0.2, 0.75, -0.8] },
  uspsUpD: { p: [0.07, -0.16, -0.5], f: [0.15, 0.75, -0.65], n: [0.97, -0.1, -0.2], curl: 0.3, idx: 0.25, inset: [0.06, 0.03], thumb: 0, td: [0.1, 1, 0] },
};
export const USPS_L = { p: [-0.0225, -0.036, 0.036], f: [0.45, 0.45, -0.78], n: [1, 0.05, 0], curl: 0.9, idx: 0.88, inset: [0.07, 0.032], thumb: 0.2, td: [0.35, 0, -1] };
export class ViewAnim {
  static PT = PT; static PL = PL; static PR = PR;
  constructor(scene, camera, audio) {
    this.scene = scene; this.camera = camera; this.audio = audio;
    this.arms = assets.arms ? new ViewArms(scene) : null;
    if (this.arms) camera.add(this.arms.group);
    this.clip = null; this.t = 0; this.name = ''; this.onEvent = null;
    this.wm = null; this.info = null;
    this.out = { gun: [0, 0, 0, 0, 0, 0] };
    this.q = new THREE.Quaternion(); this.qOn = false;   // поворот из клипа (c.rot) поверх Эйлеровых смещений — main.js домножает слева
    this.lhPrev = null;
  }

  // данные о модели: детали, точки на магазине и затворе (в их собственной системе)
  bind(wm) {
    if (this.wm === wm) return;
    this.wm = wm; this.info = null; this.inert?.reset(); this.lastH = this.cutHands = null; this.pc = null;
    if (!wm || wm.melee) { this.info = wm ? { melee: true } : null; return; }
    if (wm.nade) { this.info = { nade: true }; return; }
    if (wm.c4) { this.info = { c4: true }; return; }   // бомба: руки держат брикет с боков (поза — в pose)
    const body = wm.inner.children[0];
    const gun = body.getObjectByName('Gun') || body;
    const M = {}; body.traverse((o) => { if (o.name.startsWith('M_')) M[o.name.slice(2)] = o; });
    this.far = false;
    wm.group.updateMatrixWorld(true);
    const P = wm.parts || {};
    const localBox = (o) => {
      if (!o) return null;
      const inv = o.matrixWorld.clone().invert(); const b = new THREE.Box3();
      o.traverse((c) => { if (c.isMesh && c.geometry) { c.geometry.computeBoundingBox(); const bb = c.geometry.boundingBox.clone().applyMatrix4(_m.multiplyMatrices(inv, c.matrixWorld)); b.union(bb); } });
      return b.isEmpty() ? null : b;
    };
    const magBox = localBox(P.Magazine?.o), slideBox = localBox(P.Slide?.o), boltBox = localBox(P.Bolt?.o);
    this.info = { wmg: wm.group, gun, M, P, kind: wm.vkind || KIND[wm.id] || 'ar', magBox, slideBox, boltBox, gunQ: new THREE.Quaternion() };
  }

  play(name, opts = {}) {
    const wm = this.wm; if (!wm || !this.info || this.info.melee || this.info.c4 || this.info.nade) { this.clip = null; return 0; }
    const kind = this.info.kind;
    let c;
    if (name === 'reload') {
      if (kind === 'usps') c = uspsReload(opts.empty);
      else if (kind === 'deagle') c = deagleReload(opts.empty);
      else if (isPistol(kind)) c = pistolReload(opts.empty);
      else if (kind === 'pump') c = pumpReload(Math.max(1, opts.n || 1), opts.empty);
      else c = kind === 'ak' ? akReload() : kind === 'bolt' ? awpReload(opts.dur) : magReload(kind, opts.empty);
      c.dur = c.dur || opts.dur || 2;
    } else if (name === 'inspect') c = kind === 'ak' ? akInspect(window.__rare ?? Math.random() < 0.2) : kind === 'usps' ? uspsInspect() : kind === 'deagle' ? deagleInspect(window.__rare ?? Math.random() < 0.2) : kind === 'bolt' ? awpInspect() : kind === 'hk' ? hkInspect() : kind === 'ar' ? arInspect() : kind === 'pump' ? pumpInspect() : inspectClip(kind);
    else if (name === 'cycle') c = kind === 'bolt' ? awpCycle() : kind === 'pump' ? pumpCycle() : null;
    else if (name === 'draw') c = drawClip(kind, opts);
    if (!c) return 0;
    // АК теперь в настоящем размере ближе к камере: смещения старых клипов уменьшаем, чтобы на экране движение было прежним
    if (kind === 'ak' && !c.real && c.gun) for (const r of c.gun) { r[4] /= 1.45; r[5] /= 1.45; r[6] /= 1.45; }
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
    const c = this.clip; if (!c || c.abs || this.name === 'draw') return 0;   // клип в системе камеры (abs) считается от базы покоя
    const t = Math.min(1, this.t), x = Math.min(1, t * c.dur / 0.25, (1 - t) * c.dur / 0.3);
    return x * x * (3 - 2 * x);
  }

  // поза оружия в момент t клипа: [поворот x, y, z, сдвиг x, y, z, кватернион] → o (10 чисел)
  gunRaw(c, t, o) {
    o.fill(0); o[9] = 1; const g = _g6.fill(0), q = _gq.identity();
    if (c.gun) (c.spline ? keyedCR : keyedM)(c.gun, t, g);
    if (c.rot) keyedQ(c.rot, t, q);
    if (c.abs) {   // поза в системе камеры → сдвиг и поворот поверх покоя
      const A = c.absT || (c.absT = absTrack(c, this.wm)), p = keyedCR(A.pos, t, _kp); keyedQ(A.rot, t, q);
      _v.copy(A.piv).applyQuaternion(q); g[3] = p[0] - _v.x - A.hip.x; g[4] = p[1] - _v.y - A.hip.y; g[5] = p[2] - _v.z - A.hip.z;
      q.multiply(A.ri);
    }
    for (let i = 0; i < 6; i++) o[i] = g[i];
    o[6] = q.x; o[7] = q.y; o[8] = q.z; o[9] = q.w; return o;
  }
  gunAt(c, t, o) {
    const s = Math.min((GUN_S[this.name] || 0.025) / c.dur, t / 2.2, (1 - t) / 2.2);
    if (s < 1e-5) return this.gunRaw(c, t, o);
    const r = this.gr || (this.gr = new Float64Array(10)), a = this.ga || (this.ga = new Float64Array(10)); a.fill(0); let W = 0;
    for (const [x, g] of G7) {
      this.gunRaw(c, t + x * s, r); const sg = W && a[6] * r[6] + a[7] * r[7] + a[8] * r[8] + a[9] * r[9] < 0 ? -1 : 1;
      for (let i = 0; i < 10; i++) a[i] += g * r[i] * (i > 5 ? sg : 1); W += g;
    }
    for (let i = 0; i < 10; i++) o[i] = a[i] / W;
    return o;
  }

  // dt — шаг; возвращает смещение позы оружия (для main.js) — до расстановки рук
  step(dt) {
    const o = this.out.gun, S = _gst; this.qOn = false;
    const c = this.clip;
    if (c) this.t += dt / c.dur;
    const t = c ? Math.min(1, this.t) : 0;
    if (c) this.gunAt(c, t, S); else { S.fill(0); S[9] = 1; }
    // клип сменился или прерван (выстрел во время осмотра, прицел): оружие доходит до новой позы плавно, с набранной скоростью
    const I = this.inert || (this.inert = new Inert(10, gAng, [6], gMax)), cut = c !== this.pc;
    if (cut && c && this.name === 'draw') I.reset();
    if (cut) this.cutHands = this.pc && I.ok > 0 && this.lastH ? { t: 0, L: this.lastH.L, R: this.lastH.R } : null;
    this.pc = c;
    I.step(S, dt, cut, this.name === 'cycle' ? 34 : 24, cut && c ? this.gunAt(c, Math.max(0, t - dt / c.dur), _gst0) : S);
    for (let i = 0; i < 6; i++) o[i] = S[i];
    if (Math.abs(S[6]) + Math.abs(S[7]) + Math.abs(S[8]) > 1e-6) { this.q.set(S[6], S[7], S[8], S[9]).normalize(); this.qOn = true; }
    if (!c) return o;
    while (c.ev && this.evI < c.ev.length && c.ev[this.evI][0] <= t) { this.fire(c.ev[this.evI][1]); this.evI++; }
    if (this.t >= 1) { this.clip = this.pc = null; this.name = ''; }
    return o;
  }

  fire(ev) {
    const a = this.audio;
    if (a?.foley) a.foley(ev, this.info?.kind);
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
    if (!I.melee && !I.c4 && !I.nade) {
      const P = I.P, tmp = [0, 0, 0, 0, 0];
      const magKey = (o, rows) => {
        const m = P.Magazine, ml = wm.magLean; keyed(rows, t, tmp);
        if (ml) { const y = tmp[1], z = tmp[2], cs = Math.cos(ml), sn = Math.sin(ml); tmp[1] = y * cs + z * sn; tmp[2] = z * cs - y * sn; }
        o.visible = tmp[4] > 0.5;
        // качание вокруг переднего верхнего края магазина
        const piv = I.magBox ? V(I.magBox.getCenter(_v).x, I.magBox.max.y, I.magBox.min.z) : V();
        const p0 = piv.clone().applyQuaternion(m.q).add(m.p);
        o.quaternion.copy(m.q).multiply(_q.setFromAxisAngle(_x, tmp[3]));
        o.position.copy(p0).add(_v.set(tmp[0], tmp[1], tmp[2])).sub(piv.clone().applyQuaternion(o.quaternion));
      };
      // второй магазин (перезарядка Desert Eagle: старый и новый в одной руке) — копия первого, видна только в клипе
      if (P.Magazine && c?.mag2 && !wm.mag2) { wm.mag2 = P.Magazine.o.clone(true); wm.mag2.name = 'Magazine2'; P.Magazine.o.parent.add(wm.mag2); wm.mag2.traverse((x) => { if (x.name === 'MagRounds') x.visible = true; }); }
      if (P.Magazine && c?.mag) {
        const m = P.Magazine; magKey(m.o, c.mag);
        if (c.drop && !this.dropped && t >= c.drop) { this.dropped = true; this.dropMag(m.o); }
      }
      if (wm.mag2) { if (c?.mag2) magKey(wm.mag2, c.mag2); else wm.mag2.visible = false; }
      const part = (name, rows, fn) => { const p = P[name]; if (!p || !rows) return; keyed(rows, t, tmp); fn(p, tmp[0]); };
      if (c) {
        part('ChargingHandle', c.ch, (p, v) => { p.o.position.set(p.p.x, p.p.y, p.p.z + v); });
        // MP5: рукоятка, отведённая назад, поворачивается вверх в вырез и стоит на задержке (c.chUp 0..1)
        if (c.chUp && P.ChargingHandle) P.ChargingHandle.o.quaternion.copy(P.ChargingHandle.q).multiply(_q.setFromAxisAngle(_v.set(0, 0, 1), -0.7 * keyed(c.chUp, t, tmp)[0]));
        // USP-S: затвор, курок, ствол с глушителем и рычаг задержки — вместе (c.catch — рычаг задержки 0..1)
        if (I.kind === 'usps') { if (c.slide) uspsMech(P, keyed(c.slide, t, tmp)[0], c.catch ? keyed(c.catch, t, [0])[0] : 0, 9); }
        else if (I.kind === 'deagle') { if (c.slide) deagleMech(P, keyed(c.slide, t, tmp)[0], 9); }
        else part('Slide', c.slide, (p, v) => { p.o.position.set(p.p.x, p.p.y, p.p.z + 0.024 * v); });
        part('Pump', c.pump, (p, v) => { p.o.position.set(p.p.x, p.p.y, p.p.z + 0.085 * v); });
        if (P.Bolt && (c.bolt || c.boltRot)) {
          const r = c.boltRot ? keyed(c.boltRot, t, [0])[0] : 0, s = c.bolt ? keyed(c.bolt, t, [0])[0] : 0;
          P.Bolt.o.position.set(P.Bolt.p.x, P.Bolt.p.y, P.Bolt.p.z + 0.1 * s);
          if (P.Shroud) P.Shroud.o.position.z = P.Shroud.p.z + 0.1 * s;
          P.Bolt.o.quaternion.copy(P.Bolt.q).multiply(_q.setFromAxisAngle(_v.set(0, 0, 1), 0.8 * r));
        }
      }
    }
    this.far = false;
    wm.group.updateMatrixWorld(true);
    if (!A || !A.ok || !A.group.visible) { A && (A.shell.visible = false); return; }
    A.group.updateMatrixWorld(true);
    const cam = vr ? A.group.parent : this.camera;
    const poleR = cam.localToWorld(V(0.75, -0.9, 0.25)), poleL = cam.localToWorld(V(-0.75, -0.9, 0.1));
    // VR: свободная левая рука сжимает контроллер
    const offT = vr ? this.ctrlTarget(vr.off) : null;
    if (I.nade) { this.poseNade(wm, poleR, poleL, offT, vr); A.shell.visible = false; return; }
    if (I.c4) { this.poseC4(wm, poleR, poleL, offT); A.shell.visible = false; return; }
    if (I.melee) {
      const k = wm.gripMarkerR;
      const hk = !vr && wm.k?.hk2 ? wm.k.hk : null;
      if (hk) {   // ножи с анимацией от кисти (knifeanim.js): поза кисти готова, предплечье уходит от запястья по hk.e
        const g = wm.group, q = g.getWorldQuaternion(new THREE.Quaternion()), d = (v) => v.clone().applyQuaternion(q);
        this.applyTarget(A.R, { p: g.localToWorld(hk.p.clone()), f: d(hk.f), n: d(hk.n), curl: 1, inset: [0.068, 0.03], fc: window.__rfc ?? hk.fc, thumb: hk.thumb, td: d(hk.td), spread: hk.spread,
          e: hk.e.clone().applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())) }, poleR);
      } else if (k) {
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
      const kk = wm.k, hide = kk && (hk ? kk.lhShow < 0.5 : kk.attack >= 0 || kk.inspect >= 0 || kk.draw < 0.72);
const lw = hide ? (hk && kk.inspect >= 0 && kk.attack < 0 ? 11 : 26) : 13, lt = hide ? 1 : 0;   // пружина без перелёта
      let LD = this.lhDrop ?? 1, lv = this.lhV || 0;
      for (let n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; n > 0; n--) { lv += (lw * lw * (lt - LD) - 2 * lw * lv) * h; LD += lv * h; }
      this.lhDrop = LD; this.lhV = lv;
      const e = LD;
      const lh = window.__lh || (hk ? LEFT_KNIFE : LEFT_GUARD), bob = Math.sin(performance.now() / 1000 * 1.6) * 0.003;
      const bx = wm.bobX || 0, by = wm.bobY || 0;
      const lT = offT || this.camTarget([lh[0][0] + bx - 0.05 * e, lh[0][1] + bob + by - 0.3 * e, lh[0][2] + 0.06 * e], lh[1], lh[2], lh[3]);
      if (!offT && lh[4]) { lT.td = V(...lh[4]).normalize().applyQuaternion(this.camera.getWorldQuaternion(new THREE.Quaternion())); lT.thumb = lh[5] ?? 0.6; lT.spread = lh[6] || 0; lT.fc = lh[7]; }
      // локоть и плечо левой руки с ножом: предплечье полого уходит влево-вниз и продолжает линию кисти, как в CS2
      const shL = A.L.shoulder;
      if (!offT) A.L.shoulder = V(...(window.__lsh || LEFT_SH));
      this.applyTarget(A.L, lT, offT ? poleL : cam.localToWorld(V(...(window.__lpole || (hk ? LEFT_KNIFE_POLE : LEFT_POLE)))));
      A.L.shoulder = shL;
      A.shell.visible = false;
      return;
    }
    const rhK = targetMix(c?.rh, t, c?.dur), lhK = targetMix(c?.lh, t, c?.dur);
    const mix = (K, fn) => { let T = fn(K[0].n), W = K[0].w; for (let i = 1; i < K.length; i++) { W += K[i].w; T = this.blend(T, fn(K[i].n), K[i].w / W); } return T; };
    let rhT = mix(rhK, (n) => this.targetR(n));
    // правая рука на болте после выстрела снайперки (болт двигает animateWeapon)
    if (I.kind === 'bolt' && !c && I.P.Bolt && vr) {   // на ПК затвор и руку ведёт клип (awpCycle)
      const ang = 2 * Math.acos(Math.min(1, Math.abs(I.P.Bolt.q.clone().invert().multiply(I.P.Bolt.o.quaternion).w)));
      const w = Math.min(1, ang / 0.5);
      if (w > 0.001) rhT = this.blend(rhT, this.targetR('bolt'), w);
    }
    let lhT = vr && !vr.twoHand ? offT : mix(lhK, (n) => this.targetL(n));
    if (!vr) {   // прерванный клип: кисти идут к новым целям от того места на оружии, где были
      const CH = this.cutHands, gq = I.gun.getWorldQuaternion(new THREE.Quaternion()), gi = gq.clone().invert();
      if (CH) {
        CH.t += dt; const u = Math.min(1, CH.t / 0.2), w = u * u * u * (u * (6 * u - 15) + 10);
        const wld = (T) => ({ ...T, p: I.gun.localToWorld(T.p.clone()), f: T.f.clone().applyQuaternion(gq), n: T.n.clone().applyQuaternion(gq), td: T.td ? T.td.clone().applyQuaternion(gq) : null });
        rhT = this.blend(wld(CH.R), rhT, w); lhT = this.blend(wld(CH.L), lhT, w);
        if (u >= 1) this.cutHands = null;
      }
      const loc = (T) => ({ ...T, p: I.gun.worldToLocal(T.p.clone()), f: T.f.clone().applyQuaternion(gi), n: T.n.clone().applyQuaternion(gi), td: T.td ? T.td.clone().applyQuaternion(gi) : null });
      this.lastH = { L: loc(lhT), R: loc(rhT) };
    }
    // плечо и направление локтя у оружия (ARM: { L: { sh, pole }, R: {...} } в системе камеры), отладка — window.__garm
    // действует, пока кисть на хвате (с магазином, у кармана и т. п. — обычные плечо и локоть)
    // у некоторых целей своё плечо и локоть (левая кисть у рукоятки затвора — CH_POSE[…].arm)
    const arm = vr ? null : window.__garm || ARM[I.kind], shL0 = A.L.shoulder, shR0 = A.R.shoulder;
    this.far = !vr && !!c?.abs;   // осмотр и перезарядка с выносом оружия вперёд: плечо идёт следом, чтобы кисть не отрывалась от рукояти
    const armOf = (side, name) => name === 'grip' ? arm?.[side] : vr || side !== 'L' ? null : LH[name] ? (window['__lh_' + name] || LH[name]).arm : OPEN_K[name] ? (window.__open || OPEN_L).arm
      : name === 'cradle' ? (window.__cradle || CRADLE_L[I.kind] || CRADLE_L.ak).arm : CH_POSE[name] ? (window['__' + name] || CH_POSE[name][I.kind])?.arm : null;
    const armSet = (H, side, k, sh0, pole0) => {
      const L = k.map((x) => [armOf(side, x.n), x.w]).filter((x) => x[0]), wa = L.reduce((v, x) => v + x[1], 0);
      if (wa <= 0) return pole0;
      const s0 = sh0 || V(), sh = s0.clone().multiplyScalar(1 - wa), pl = pole0.clone().multiplyScalar(1 - wa);
      for (const [x, w] of L) {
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
  // граната: обе кисти ведёт nadeview.js; в VR правая держит гранату на контроллере
  poseNade(wm, poleR, poleL, offT, vr) {
    const T = nadeHands(wm, vr ? wm.group : this.camera, !!vr);
    this.applyTarget(this.arms.R, T.R, poleR); this.applyTarget(this.arms.L, offT || T.L, poleL);
    if (!vr) nadeAttach(wm);
  }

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
    this.arms.placeHand(H, T.p, T.f, T.n, T.inset || [0.075, 0.032], pole, T.e);
    if (T.td && (T.tw ?? 1) > 0.001) this.arms.aimThumb(H, T.td, T.tw ?? 1);
  }

  blend(a, b, u) {
    if (u <= 0) return a; if (u >= 1) return b;
    // поворот кисти — по дуге (кватернионом): при почти противоположных направлениях смесь векторов проскакивала бы рывком
    const qa = handBasis(a, _bqa), qb = handBasis(b, _bqb), q = _bq.copy(qa).slerp(qb, u), ia = qa.invert(), ib = qb.invert();
    const turn = (x, y) => x.clone().applyQuaternion(ia).lerp(_bv.copy(y).applyQuaternion(ib), u).normalize().applyQuaternion(q);
    const f = turn(a.f, b.f), n = turn(a.n, b.n);
    return {
      p: a.p.clone().lerp(b.p, u), f, n,
      thumb: thumbOf(a) + (thumbOf(b) - thumbOf(a)) * u,
      td: a.td && b.td ? turn(a.td, b.td) : (u < 0.5 ? a.td : b.td),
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
  // центр детали в мире (по её вершинам)
  partCenter(name) {
    const o = this.info.P[name].o, c = this.info.pc || (this.info.pc = {});
    if (!c[name]) { const b = new THREE.Box3(), inv = o.matrixWorld.clone().invert(), v = V(); o.traverse((m) => { if (!m.isMesh) return; const a = m.geometry.attributes.position, M = inv.clone().multiply(m.matrixWorld); for (let i = 0; i < a.count; i++) b.expandByPoint(v.fromBufferAttribute(a, i).applyMatrix4(M)); }); c[name] = b.getCenter(V()); }
    return o.localToWorld(c[name].clone());
  }
  partPos(name, local) {
    const p = this.info.P[name]; if (!p) return null;
    return this.info.gun.worldToLocal(p.o.localToWorld(V(...local))).toArray();
  }

  // хват рукояти: постановка кисти g от метки p (система оружия)
  gripTarget(g, p) {
    const T = this.gunTarget([p[0] + g.p[0], p[1] + g.p[1], p[2] + g.p[2]], g.f, g.n, g.curl, g.idx, g.inset, g.thumb, g.td);
    T.fc = g.fc; T.spread = g.spread; T.fr = g.fr; return T;
  }
  // редкий осмотр Desert Eagle: кисть неподвижна у камеры, указательный продет в скобу (точка — от середины скобы)
  spinTarget() {
    const c = (window.__dh || DGL_HAND).dglSpin, q = this.camera.getWorldQuaternion(new THREE.Quaternion()), d = (v) => V(...v).normalize().applyQuaternion(q);
    return { p: this.info.gun.localToWorld(V(...DGL_PIV)).add(V(...c.off).applyQuaternion(q)), f: d(c.f), n: d(c.n), td: d(c.td), curl: c.curl, idx: c.idx, inset: c.inset, thumb: c.thumb, fc: c.fc, spread: c.spread };
  }

  targetR(name) {
    const I = this.info;
    if (name === 'low') {
      // кисть ниже рукояти (за нижним краем экрана), пока автомат перевёрнут при перезарядке — в видео правой руки почти не видно
      const T = this.targetR('grip');
      T.p.add(V(0, -0.075, 0.02).applyQuaternion(this.camera.getWorldQuaternion(new THREE.Quaternion())));
      return T;
    }
    if ((name === 'bolt' || name === 'boltO' || name === 'boltL') && I.P.Bolt && I.boltBox) {
      const b = I.boltBox;
      const p = this.info.gun.worldToLocal(I.P.Bolt.o.localToWorld(V(b.max.x - 0.006, b.getCenter(_v).y, b.max.z - 0.01)));
      // шарик рукояти между большим и указательным: ладонь справа от винтовки смотрит на неё, тыльная сторона вправо
      const g = name === 'boltO' ? window.__bo || BOLT_RO : name === 'boltL' ? window.__bl || BOLT_RL : window.__bt || BOLT_R, T = this.gunTarget([p.x + g.p[0], p.y + g.p[1], p.z + g.p[2]], g.f, g.n, g.curl, g.idx, g.inset, g.thumb, g.td);
      T.fc = g.fc; T.spread = g.spread; return T;
    }
    const p = this.markerPos('GripRight', [0, -0.12, 0.1]);
    if (I.kind === 'deagle') {
      if (name === 'dglSpin') return this.spinTarget();
      return this.gripTarget(name === 'gripS' ? window.__drs || DGL_RS : window.__dr || DGL_R, p);
    }
    if (I.kind === 'usps') {
      const g = name === 'gripS' ? window.__urs || USPS_RS : name === 'gripO' ? window.__uro || USPS_RO : window.__ur || USPS_R, T = this.gunTarget([p[0] + g.p[0], p[1] + g.p[1], p[2] + g.p[2]], g.f, g.n, g.curl, g.idx, g.inset, g.thumb, g.td);
      T.fc = g.fc; T.spread = g.spread; T.fr = g.fr; return T;
    }
    if (isPistol(I.kind)) return this.gunTarget(p, PR.f, [-1, 0, 0], 0.9, PR.idx, [0.07, 0.03], PT[0], PR.td);
    const g = BOLT_RT[name] ? { ...GRIP_R[I.kind], ...(window['__' + name] || BOLT_RT[name]) } : window.__rg || GRIP_R[I.kind];   // своя постановка правой кисти (отладка — window.__rg)
    const fw = g?.pFar && !this.arms?.vr ? this.wm?.vmFar || 0 : 0, pf = (i) => (g.p?.[i] || 0) + (fw ? g.pFar[i] * fw : 0);
    if (g) { const T = this.gunTarget([p[0] + pf(0), p[1] + pf(1), p[2] + pf(2)], g.f || [0, 0.62, -0.78], g.n || [-1, 0, -0.05], g.curl ?? 0.88, g.idx ?? 0.42, g.inset || [0.072, 0.03], g.thumb, g.td); T.fc = g.fc; T.spread = g.spread; return T; }
    return this.gunTarget(p, [0, 0.62, -0.78], [-1, 0, -0.05], 0.88, 0.42, [0.072, 0.03]);
  }

  targetL(name) {
    const I = this.info, kind = I.kind;
    const pump = I.P.Pump ? I.P.Pump.o.position.z - I.P.Pump.p.z : 0;
    const h = window['__lh_' + name] || LH[name];
    if (h) {
      const cq = this.camera.getWorldQuaternion(new THREE.Quaternion()), gq = I.gun.getWorldQuaternion(new THREE.Quaternion()), dq = h.cam ? cq : gq, d = (v) => V(...v).normalize().applyQuaternion(dq);
      let p;
      if (h.cp) p = this.camera.localToWorld(V(...h.cp));
      else if (h.mag && I.magBox) p = I.P.Magazine.o.localToWorld(V(I.magBox.getCenter(_v).x, I.magBox.min.y, I.magBox.getCenter(_v3).z));
      else if (h.part && I.P[h.part]) p = this.partCenter(h.part).add(V(...(h.p || [0, 0, 0])).applyQuaternion(gq));
      else { const g = h.g || [0, -0.1, -0.1]; p = I.wmg.localToWorld(V(g[0], g[1], g[2] + (h.pump ? pump : 0))); }
      if (h.off) p.add(V(...h.off).applyQuaternion(cq));
      return { p, f: d(h.f), n: d(h.n), td: h.td ? d(h.td) : null, curl: h.curl ?? 0.3, idx: h.idx ?? h.curl ?? 0.3, inset: h.inset, thumb: h.thumb, fc: h.fc, spread: h.spread };
    }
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
      case 'mag': case 'magO': case 'tap': {
        const m = I.P.Magazine, b = I.magBox;
        if (!m || !b) break;
        const tap = name === 'tap';
        if (kind === 'bolt' && !tap) {
          const h = name === 'magO' ? window.__amo || AWP_MAGO : window.__am || AWP_MAG, q = m.o.getWorldQuaternion(new THREE.Quaternion()), c = b.getCenter(_v);
          const d = (v) => V(...v).normalize().applyQuaternion(q);
          return { p: m.o.localToWorld(V(c.x + h.p[0], b.min.y + h.p[1], c.z + h.p[2])), f: d(h.f), n: d(h.n), curl: h.curl, idx: h.idx, inset: h.inset, thumb: h.thumb, td: d(h.td), fc: h.fc, spread: h.spread };
        }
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
      case 'dglOff': case 'uspsLow': case 'uspsUp': case 'uspsOff': case 'uspsLet': case 'uspsOffD': case 'uspsUpD': {
        // USP-S, перезарядка: свободная левая кисть у камеры (ладонь ушла из-под магазина; раскрытая ладонь слева; соскользнула с затвора)
        const c = (window.__ulh || USPS_HAND)[name] || (window.__dh || DGL_HAND)[name], T = this.camTarget(c.p, c.f, c.n, c.curl);
        const q = this.camera.getWorldQuaternion(new THREE.Quaternion());
        T.idx = c.idx ?? c.curl; if (c.inset) T.inset = c.inset; if (c.thumb != null) T.thumb = c.thumb; if (c.fc) T.fc = c.fc; if (c.spread != null) T.spread = c.spread;
        if (c.td) T.td = V(...c.td).normalize().applyQuaternion(q);
        return T;
      }
      case 'uspsCup': {
        // после вставки магазина ладонь подхватывает рукоять снизу-слева (система оружия, от метки GripLeft)
        const c = (window.__ulh || USPS_HAND).uspsCup, p = this.markerPos('GripLeft', [0, -0.07, 0]);
        return this.gunTarget([p[0] + c.p[0], p[1] + c.p[1], p[2] + c.p[2]], c.f, c.n, c.curl, c.idx, c.inset, c.thumb, c.td);
      }
      case 'dglNew': case 'dglOld': case 'dglPush': {
        const m = name !== 'dglOld' && this.wm.mag2 || I.P.Magazine?.o, b = I.magBox, c = (window.__dh || DGL_HAND)[name];
        if (!m || !b) break;
        m.updateWorldMatrix(true, false);
        const qm = m.getWorldQuaternion(new THREE.Quaternion()), d = (v) => V(...v).normalize().applyQuaternion(qm);
        return { p: m.localToWorld(V(b.getCenter(_v).x + c.p[0], b.min.y + c.p[1], b.getCenter(_v3).z + c.p[2])), f: d(c.f), n: d(c.n), td: d(c.td), curl: c.curl, idx: c.idx, inset: c.inset, thumb: c.thumb, fc: c.fc, spread: c.spread };
      }
      case 'uspsMag': {
        // ладонь под донцем магазина, вверх, большой палец слева-спереди (едет с магазином)
        const m = I.P.Magazine, b = I.magBox, c = (window.__ulh || USPS_HAND).uspsMag;
        if (!m || !b) break;
        const pw = m.o.localToWorld(V(b.getCenter(_v).x + c.p[0], b.min.y + c.p[1], b.getCenter(_v3).z + c.p[2]));
        const qm = m.o.getWorldQuaternion(new THREE.Quaternion());
        const T = { p: pw, f: V(...c.f).normalize().applyQuaternion(qm), n: V(...c.n).normalize().applyQuaternion(qm), curl: c.curl, idx: c.idx, inset: c.inset, thumb: c.thumb, td: V(...c.td).normalize().applyQuaternion(qm) };
        return T;
      }
      case 'dglRack': case 'rackFist': case 'uspsRack': case 'uspsRackT': {
        // USP-S при доставании (как в видео): кулак тыльной стороной к камере, костяшки поперёк затвора, предплечье снизу —
        // кисть держит задник затвора и тянет его; точка — от затвора (едет с ним), направления — в системе камеры (отладка — window.__rf)
        const c = name === 'dglRack' ? (window.__dh || DGL_HAND).dglRack : name !== 'rackFist' ? (window.__ulh || USPS_HAND)[name] : window.__rf || RACK_FIST, s = I.slideBox, sl = I.P.Slide;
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
    if (kind === 'deagle') return this.gripTarget(window.__dl || DGL_L, p);
    if (kind === 'usps') {
      const g = window.__ul || USPS_L, T = this.gunTarget([p[0] + g.p[0], p[1] + g.p[1], p[2] + g.p[2]], g.f, g.n, g.curl, g.idx, g.inset, g.thumb, g.td);
      T.fc = g.fc; T.spread = g.spread; T.fr = g.fr; return T;
    }
    if (isPistol(kind)) { const L = PL; return this.gunTarget([p[0] + L.p[0], p[1] + L.p[1], p[2] + L.p[2]], L.f, L.n, 0.88, 0.85, [0.07, 0.032], PT[1], L.td); }
    // своя постановка кисти у оружия (GRIP_L), отладка — window.__lg
    const g = name === 'akMag' ? window.__akm || AK_MAG : name === 'akMagO' ? window.__ako || AK_MAGO : name === 'gripY' ? window.__gripY || AWP_LOFF : window.__lg || GRIP_L[kind];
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
