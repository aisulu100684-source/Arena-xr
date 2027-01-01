// Гранаты в руках от первого лица: у каждой свои доставание, удержание, подготовка (чека или зажигалка), броски и два осмотра, как в CS2.
// Всё в системе камеры (X вправо, Y вверх, −Z вперёд, метры). Ведёт кисть: точка ладони p, направление пальцев f, нормаль ладони n.
// Граната лежит в кисти (g — сдвиг и поворот в осях кисти: X — к большому пальцу, Y — к пальцам, Z — от ладони) либо летит (toss) из руки в руку.
import * as THREE from 'three';
import { buildNade, buildLighter } from './nademodels.js?v=202701011718';
import { bake, read, Inert } from './smooth.js?v=202701011718';
import { GRIPS, SHAPES, HOOK, CLIPS } from './nadeclips.js?v=202701011718';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
// каналы: правая кисть 0–26, граната в ней 27–33, левая кисть 34–60, прочее 61–66
const N = 67, GO = 27, LO = 34, MI = 61;   // прочее: чека вынута, вес «палец в кольце», крышка зажигалки, огонь на тряпке, огонь зажигалки, левая рука видна
const _m = new THREE.Matrix4(), _a = V(), _b = V(), _c = V(), _q = Q(), _q1 = Q(), _q2 = Q();
const basis = (f, n, out) => { _b.set(...f).normalize(); _c.set(...n).addScaledVector(_b, -_c.set(...n).dot(_b)).normalize(); _a.crossVectors(_b, _c); return out.setFromRotationMatrix(_m.makeBasis(_a, _b, _c)); };
const eul = (r, out) => out.setFromEuler(new THREE.Euler(r[0], r[1], r[2], 'XYZ'));

// строка ключа → числа; чего в строке нет, берётся из прошлой
function flat(id, rows) {
  const S = { R: {}, L: {}, g: null, pin: 0, ring: 0, lid: 0, fire: 0, lf: 0, lv: 1 }, out = [];
  for (const r of rows) {
    Object.assign(S.R, r.R); Object.assign(S.L, r.L); if (r.g) S.g = r.g; for (const k of ['pin', 'ring', 'lid', 'fire', 'lf', 'lv']) if (r[k] !== undefined) S[k] = r[k];
    const o = new Float64Array(N), G = GRIPS[id];
    const hand = (H, at, side) => {
      const sh = H.h && typeof H.h === 'object' ? H.h : SHAPES[H.h] || G[H.h] || G.grip; let i = at;
      for (const v of H.p) o[i++] = v; basis(H.f, H.n, _q).toArray(o, i); i += 4; _a.set(...H.e).normalize(); o[i++] = _a.x; o[i++] = _a.y; o[i++] = _a.z;
      for (const f of sh.fc) for (const v of f) o[i++] = v; o[i++] = sh.sp || 0; o[i++] = sh.th ?? 0.5; _a.set(...(sh.td || [0.6, 0.7, 0.4])).normalize(); o[i++] = _a.x * side; o[i++] = _a.y; o[i++] = _a.z;
    };
    hand(S.R, 0, 1); hand(S.L, LO, -1);
    const g = S.g || G.grip.g; o[GO] = g[0]; o[GO + 1] = g[1]; o[GO + 2] = g[2]; eul([g[3], g[4], g[5]], _q).toArray(o, GO + 3);
    o[MI] = S.pin; o[MI + 1] = S.ring; o[MI + 2] = S.lid; o[MI + 3] = S.fire; o[MI + 4] = S.lf; o[MI + 5] = S.lv;
    out.push([r.t, o, !!r.stop]);
  }
  for (let i = 1; i < out.length; i++) for (const q of [3, GO + 3, LO + 3]) { const a = out[i - 1][1], b = out[i][1]; if (a[q] * b[q] + a[q + 1] * b[q + 1] + a[q + 2] * b[q + 2] + a[q + 3] * b[q + 3] < 0) for (let k = q; k < q + 4; k++) b[k] = -b[k]; }
  return out;
}
// кубическая кривая через ключи; stop — в этом ключе движение замирает
function curve(K) {
  const n = K.length, T = K.map((k) => k[0]), D = K.map(() => new Float64Array(N));
  for (let i = 1; i < n - 1; i++) if (!K[i][2]) for (let c = 0; c < N; c++) {
    const a = (K[i][1][c] - K[i - 1][1][c]) / (T[i] - T[i - 1]), b = (K[i + 1][1][c] - K[i][1][c]) / (T[i + 1] - T[i]);
    if (a * b > 0) { const w = T[i] - T[i - 1], u = T[i + 1] - T[i]; D[i][c] = (3 * (w + u)) / ((2 * u + w) / a + (u + 2 * w) / b); }   // без перелётов
  }
  return (t, o) => {
    let i = 0; while (i < n - 2 && t >= T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = Math.max(0, Math.min(1, (t - T[i]) / h)), u2 = u * u, u3 = u2 * u, A = K[i][1], B = K[i + 1][1], a = D[i], b = D[i + 1];
    for (let c = 0; c < N; c++) o[c] = A[c] * (2 * u3 - 3 * u2 + 1) + a[c] * h * (u3 - 2 * u2 + u) + B[c] * (3 * u2 - 2 * u3) + b[c] * h * (u3 - u2);
  };
}
const SIG = { draw: 0.03, insp: 0.045, rare: 0.038, pull: 0.024, throw: 0.014, lob: 0.016, mid: 0.015, idle: 0 };
// ведёт предплечье, за ним кисть, потом пальцы от указательного к мизинцу
const lag = (i) => { const k = i >= LO && i < MI ? i - LO : i; return i >= MI || (i >= GO && i < LO) ? 0 : k < 3 ? 0 : k < 7 ? 0.01 : k < 10 ? 0 : k < 22 ? 0.01 + 0.008 * Math.floor((k - 10) / 3) : 0.01; };
const tracks = {};
function track(id, name) {
  const key = id + '.' + name; if (tracks[key]) return tracks[key];
  const C = CLIPS[id][name], rows = C.rows || C, F = flat(id, rows), D = F[F.length - 1][0];
  if (F.length === 1) { const d = F[0][1]; return (tracks[key] = { C, D: 0, at: (t, o) => { o.set(d); return o; } }); }
  const S = C.sig ?? SIG[name] ?? 0.03, B = bake(curve(F), D, N, (i) => i >= MI ? 0.006 : S, (i) => lag(i) * (S < 0.02 ? 0.4 : 1));
  return (tracks[key] = { C, D, at: (t, o) => read(B, t, o) });
}
export function clearTracks() { for (const k of Object.keys(tracks)) delete tracks[k]; }   // отладка
if (typeof window !== 'undefined') window.__nv = { hands: (w, c) => nadeHands(w, c), GRIPS, SHAPES, HOOK, CLIPS, clearTracks, nadePlay: (w, n) => nadePlay(w, n), nadeLen: (i, n) => nadeLen(i, n) };
const VMAX = (i) => (i % 34) < 3 ? 2 : (i % 34) < 7 ? 10 : 9;

/** Вид гранаты в руках (вместо модели оружия). */
export function nadeViewModel(id) {
  const group = new THREE.Group(), model = buildNade(id), light = id === 'molotov' ? buildLighter() : null, U = model.userData;
  group.add(model); if (light) group.add(light);
  const ammoAnchor = new THREE.Object3D(); ammoAnchor.position.set(0.06, 0, -0.3); group.add(ammoAnchor);
  return {
    id, nade: true, group, model, light, ammoAnchor, hip: V(), zoom: 1, anim: { fire: 9, reload: 0 }, sightInfo: { iron: false, dot: false, r: 0 },
    stats: { dmg: 0, rpm: 60, recoil: 0, spreadHip: 0, spreadAds: 0, mobility: 1.0, zoom: 1, silenced: false, mag: 0, range: 0, pellets: 1, head: 1 },
    pin0: U.pin ? { p: U.pin.position.clone(), q: U.pin.quaternion.clone() } : null,
    v: { clip: 'draw', t: 0, T: 0, s: new Float64Array(N), s0: new Float64Array(N), inert: new Inert(N, () => false, [3, GO + 3, LO + 3], VMAX), snd: [] },
  };
}
export function nadeWarm(id) { for (const n of Object.keys(CLIPS[id])) track(id, n); }
export function nadePlay(wm, name) { const v = wm.v; v.next = name; }
export const nadeLen = (id, name) => track(id, name).D;
export const nadeMeta = (id, name) => CLIPS[id][name];

const handPose = (s, at, p, q) => { p.set(s[at], s[at + 1], s[at + 2]); q.set(s[at + 3], s[at + 4], s[at + 5], s[at + 6]).normalize(); };
// поза гранаты в камере, когда она в кисти
function inHand(s, p, q) { handPose(s, 0, _a, _q1); p.set(s[GO], s[GO + 1], s[GO + 2]).applyQuaternion(_q1).add(_a); q.set(s[GO + 3], s[GO + 4], s[GO + 5], s[GO + 6]).normalize().premultiply(_q1); }
const _h = new Float64Array(N), _tp0 = V(), _tp1 = V(), _tq0 = Q(), _tq1 = Q();

/** Шаг анимации: выбирает кадр клипа и ставит гранату; руки — в ViewAnim.poseNade. */
export function nadeStep(wm, dt) {
  const v = wm.v; let cut = false;
  if (v.next) { v.clip = v.next; v.next = null; v.t = 0; cut = true; v.ev = 0; } else v.t += dt;
  let T = track(wm.id, v.clip);
  if (v.t >= T.D && T.C.then) { v.t -= T.D; v.clip = T.C.then; T = track(wm.id, v.clip); v.ev = 0; if (T.D) v.t %= T.D; else v.t = 0; }
  v.T += dt; const t = Math.min(v.t, T.D), s = T.at(t, v.s);
  while (T.C.ev && v.ev < T.C.ev.length && T.C.ev[v.ev][0] <= t) v.snd.push(T.C.ev[v.ev++][1]);
  if (cut && v.clip === 'draw') v.inert.reset();
  v.inert.step(s, dt, cut, v.clip === 'throw' || v.clip === 'lob' || v.clip === 'mid' ? 30 : v.clip === 'pull' ? 24 : 16, cut ? T.at(0, v.s0) : s);
  // живая рука: дыхание
  const br = v.T; s[1] += Math.sin(br * 2.1) * 0.0016; s[0] += Math.sin(br * 1.05) * 0.0008; s[LO + 1] += Math.sin(br * 2.1 + 0.5) * 0.0014;
  for (let f = 0; f < 4; f++) s[11 + f * 3] += 0.012 * Math.sin(br * 1.27 - f * 0.55);
  // граната: в кисти или в полёте между двумя её положениями
  const g = wm.model, tt = T.C.toss?.find((x) => t > x.t0 && t < x.t1);
  if (tt) {
    inHand(T.at(tt.t0, _h), _tp0, _tq0); inHand(T.at(tt.t1, _h), _tp1, _tq1);
    const u = (t - tt.t0) / (tt.t1 - tt.t0);
    g.position.lerpVectors(_tp0, _tp1, u); g.position.y += 4 * tt.h * u * (1 - u);
    _q.copy(_tq0).slerp(_tq1, u); g.quaternion.setFromAxisAngle(_a.set(...tt.ax).normalize(), 2 * Math.PI * tt.n * u).multiply(_q);
  } else inHand(s, g.position, g.quaternion);
  const L = T.C.rel; g.visible = !(L != null && t >= L) && v.clip !== 'empty';
  wm.group.position.set(0, 0, 0); wm.group.rotation.set(0, 0, 0);   // шаг, прыжок и отставание от взгляда добавит vmMotion
  // чека, крышка зажигалки, огонь
  const U = g.userData; v.pin = s[MI]; v.ring = s[MI + 1]; v.fire = Math.max(0, s[MI + 3]); v.lf = Math.max(0, s[MI + 4]); v.lv = s[MI + 5];
  if (U.pin && v.pin < 0.5) { U.pin.position.copy(wm.pin0.p); U.pin.quaternion.copy(wm.pin0.q); U.pin.visible = true; if (U.pin.parent !== U.fuse) U.fuse.add(U.pin); }
  if (wm.light) wm.light.userData.lid.rotation.z = -2.15 * Math.max(0, Math.min(1, s[MI + 2]));
  return v;
}

/** Цели рук для ViewAnim: мировые точка, направления, сгибы пальцев. */
export function nadeHands(wm, cam, vr) {
  const v = wm.v, s = v.s, g = wm.group, gq = g.getWorldQuaternion(Q()), cq = cam.getWorldQuaternion(Q());
  const T = (at, left) => {
    const p = V(), q = Q(); handPose(s, at, p, q);
    if (left && v.ring > 0.001 && wm.model.userData.pin) {   // указательный палец — в кольце: кисть идёт за кольцом
      const c = wm.model.userData.fuse.localToWorld(wm.pin0.p.clone()); g.worldToLocal(c).sub(_a.set(...HOOK.at).applyQuaternion(q)); p.lerp(c, Math.min(1, v.ring));
    }
    if (left) v.lp = (v.lp || V()).copy(p), v.lq = (v.lq || Q()).copy(q);
    const wq = gq.clone().multiply(q), i = at + 10, fc = [0, 1, 2, 3].map((f) => [s[i + f * 3], s[i + f * 3 + 1], s[i + f * 3 + 2]]);
    return { p: g.localToWorld(p), f: V(0, 1, 0).applyQuaternion(wq), n: V(0, 0, 1).applyQuaternion(wq), curl: 1, inset: [0.068, 0.03], fc, spread: s[i + 12], thumb: Math.max(0, s[i + 13]), td: V(s[i + 14], s[i + 15], s[i + 16]).normalize().applyQuaternion(wq), e: vr ? undefined : V(s[at + 7], s[at + 8], s[at + 9]).normalize().applyQuaternion(cq) };
  };
  return { R: T(0), L: T(LO, true) };
}
/** После рук: чека на пальце левой кисти, зажигалка в ней. */
export function nadeAttach(wm) {
  const v = wm.v, U = wm.model.userData;
  if (U.pin && v.pin >= 0.5 && v.lp) {
    if (U.pin.parent !== wm.group) wm.group.add(U.pin);
    U.pin.position.set(...HOOK.at).applyQuaternion(v.lq).add(v.lp); U.pin.quaternion.copy(v.lq).multiply(eul(HOOK.pin, _q)); U.pin.visible = v.clip !== 'hold' || v.lv > 0.5;
  }
  if (wm.light && v.lp) { const L = GRIPS.molotov.lighter; wm.light.position.set(...L.p).applyQuaternion(v.lq).add(v.lp); wm.light.quaternion.copy(v.lq).multiply(eul(L.r, _q)); }
}
