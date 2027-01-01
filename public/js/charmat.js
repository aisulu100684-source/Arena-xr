// Материал реалистичного солдата (MakeHuman + снаряжение, CC0).
// Атлас хранит одежду в оттенках серого, а второй UV-канал — роль вершины
// (кожа, форма, перчатки, шлем…) и группу деталей (балаклава, гетра, лицо).
// Шейдер красит роли в цвета камуфляжа, прячет невыбранные детали и меняет тон кожи,
// поэтому из одной модели получается много разных бойцов.
import * as THREE from 'three';
import { IS_MOBILE } from './settings.js?v=202701011426';

export const ROLES = ['skin', 'uniform', 'gloves', 'pants', 'boots', 'mask', 'helmet', 'visor', 'vest', 'webbing', 'accent', 'eyes', 'metal'];
const TINTED = ['uniform', 'gloves', 'pants', 'boots', 'mask', 'helmet', 'vest', 'webbing', 'accent'];
const TINT_MASK = TINTED.reduce((m, r) => m | (1 << ROLES.indexOf(r)), 0);
const BALACLAVA = 1 << 1, GAITER = 1 << 2, LOWER_FACE = 1 << 3, UPPER_HEAD = 1 << 4;
const HIDE_VARIANTS = [BALACLAVA | LOWER_FACE, GAITER | LOWER_FACE | UPPER_HEAD, BALACLAVA | GAITER];
const HEAD_TONES = [[1, 1, 1], [0.42, 0.34, 0.29], [0.93, 0.85, 0.74], [0.98, 0.94, 0.9], [0.68, 0.56, 0.46]];
const HAIR = [[0.0055, 0.0048, 0.0042], [0.0095, 0.0068, 0.0048], [0.0137, 0.0077, 0.0042], [0.03, 0.017, 0.0085], [0.075, 0.05, 0.026]];

// Камуфляж: цвета ролей (линейные). Боты — тёмная форма с красными метками.
export const CAMOS = {
  desert: { uniform: [0.6, 0.53, 0.4], pants: [0.5, 0.45, 0.34], gloves: [0.24, 0.21, 0.17], boots: [0.46, 0.38, 0.28], mask: [0.5, 0.46, 0.36], helmet: [0.52, 0.46, 0.34], vest: [0.43, 0.375, 0.27], webbing: [0.34, 0.355, 0.265], accent: [0.16, 0.56, 1.0] },
  woodland: { uniform: [0.28, 0.32, 0.2], pants: [0.24, 0.27, 0.17], gloves: [0.12, 0.12, 0.1], boots: [0.2, 0.17, 0.13], mask: [0.25, 0.28, 0.19], helmet: [0.26, 0.3, 0.19], vest: [0.22, 0.25, 0.15], webbing: [0.19, 0.21, 0.13], accent: [0.2, 0.9, 0.3] },
  urban: { uniform: [0.42, 0.43, 0.45], pants: [0.33, 0.34, 0.36], gloves: [0.12, 0.12, 0.12], boots: [0.1, 0.1, 0.1], mask: [0.22, 0.22, 0.23], helmet: [0.3, 0.31, 0.32], vest: [0.2, 0.21, 0.22], webbing: [0.24, 0.25, 0.26], accent: [1.0, 0.75, 0.1] },
  navy: { uniform: [0.16, 0.2, 0.3], pants: [0.14, 0.17, 0.25], gloves: [0.08, 0.08, 0.09], boots: [0.07, 0.07, 0.07], mask: [0.12, 0.13, 0.17], helmet: [0.15, 0.18, 0.25], vest: [0.12, 0.14, 0.19], webbing: [0.14, 0.16, 0.21], accent: [0.2, 0.85, 1.0] },
  winter: { uniform: [0.78, 0.8, 0.82], pants: [0.7, 0.72, 0.74], gloves: [0.2, 0.2, 0.21], boots: [0.25, 0.25, 0.26], mask: [0.75, 0.76, 0.78], helmet: [0.74, 0.76, 0.78], vest: [0.55, 0.57, 0.6], webbing: [0.5, 0.52, 0.55], accent: [0.9, 0.2, 0.9] },
  // команды режима «Закладка бомбы»: террористы — песочно-коричневые с оранжевым, спецназ — тёмно-синий с голубым
  teamT: { uniform: [0.55, 0.45, 0.32], pants: [0.4, 0.33, 0.24], gloves: [0.2, 0.17, 0.13], boots: [0.3, 0.23, 0.16], mask: [0.36, 0.3, 0.22], helmet: [0.47, 0.39, 0.27], vest: [0.36, 0.3, 0.2], webbing: [0.3, 0.25, 0.17], accent: [1.0, 0.55, 0.1] },
  teamCT: { uniform: [0.2, 0.26, 0.38], pants: [0.16, 0.2, 0.3], gloves: [0.08, 0.08, 0.09], boots: [0.08, 0.08, 0.09], mask: [0.12, 0.14, 0.19], helmet: [0.17, 0.21, 0.3], vest: [0.13, 0.16, 0.22], webbing: [0.15, 0.18, 0.25], accent: [0.25, 0.7, 1.0] },
  enemy: { uniform: [0.42, 0.4, 0.37], pants: [0.36, 0.35, 0.33], gloves: [0.2, 0.2, 0.2], boots: [0.22, 0.2, 0.18], mask: [0.3, 0.3, 0.31], helmet: [0.36, 0.37, 0.35], vest: [0.28, 0.29, 0.27], webbing: [0.3, 0.31, 0.29], accent: [1.0, 0.24, 0.1] },
};
const PLAYER_CAMOS = ['desert', 'woodland', 'urban', 'navy', 'winter'];

// Перчатки игрока (рисуются шейдером поверх ткани рук от первого лица, свои оригинальные расцветки).
// style: 10 — спортивные (a — основной, b — кант и манжета, c — сетчатая панель на тыле, d — ладонь), 11 — кожаные водительские (a — кожа, b — ремешок)
export const GLOVES = [
  { id: 'default', name: 'Стандартные', style: 0, css: 'radial-gradient(circle at 50% 35%,#3a3735 0 30%,#232120 75%)' },
  { id: 'miami', name: 'Спортивные · Майами', style: 10, a: '#d81f7c', b: '#22c3c6', c: '#8a9098', d: '#a8195f', css: 'linear-gradient(135deg,#d81f7c 0 45%,#22c3c6 45% 52%,#8a9098 52%)' },
  { id: 'night', name: 'Спортивные · Ночь', style: 10, a: '#1b1c1f', b: '#d3212d', c: '#4a4d53', d: '#26272a', css: 'linear-gradient(135deg,#1b1c1f 0 45%,#d3212d 45% 52%,#4a4d53 52%)' },
  { id: 'ocean', name: 'Спортивные · Океан', style: 10, a: '#1f3d78', b: '#eeeeee', c: '#7f95b8', d: '#1a2d55', css: 'linear-gradient(135deg,#1f3d78 0 45%,#eee 45% 52%,#7f95b8 52%)' },
  { id: 'sahara', name: 'Спортивные · Сахара', style: 10, a: '#b48f58', b: '#4c311a', c: '#8f7d5e', d: '#7a6041', css: 'linear-gradient(135deg,#b48f58 0 45%,#4c311a 45% 52%,#8f7d5e 52%)' },
  { id: 'toxic', name: 'Спортивные · Токсик', style: 10, a: '#2d3035', b: '#9ee22e', c: '#5d6269', d: '#202327', css: 'linear-gradient(135deg,#2d3035 0 45%,#9ee22e 45% 52%,#5d6269 52%)' },
  { id: 'cognac', name: 'Водительские · Коньяк', style: 11, a: '#7d4a25', b: '#3b2415', c: '#000000', d: '#000000', css: 'radial-gradient(circle,#3b2415 18%,transparent 20%) 0 0/7px 7px,#7d4a25' },
  { id: 'moto', name: 'Мото (3D)', style: 0, model: 'moto', css: 'radial-gradient(circle at 50% 40%,#555 0 22%,#111 24%)' },
  { id: 'tactical', name: 'Тактические (3D)', style: 0, model: 'tactical', css: 'radial-gradient(circle at 50% 35%,#3a3a3a 0 25%,#151515 27%)' },
  { id: 'noir', name: 'Водительские · Нуар', style: 11, a: '#1d1d20', b: '#6e1016', c: '#000000', d: '#000000', css: 'radial-gradient(circle,#6e1016 18%,transparent 20%) 0 0/7px 7px,#1d1d20' },
];
export const GLOVE_IDS = GLOVES.map(g => g.id);
// у голых рук перчатка обрезается здесь (доля длины кисти от запястья, «−» — к локтю)
export const GLOVE_CUT = -0.08;
const linHex = (h) => { const k = new THREE.Color(h); return new THREE.Vector3(k.r, k.g, k.b); };   // THREE.Color из hex уже переводит sRGB в линейный
/** Ставит перчатки в униформы материала (руки от первого лица). */
export function setGloveUniforms(mat, id) {
  const u = mat?.userData?.charUniforms; if (!u) return;
  const g = GLOVES.find(x => x.id === id) || GLOVES[0];
  u.uGlove.value.set(g.style, g.metal || 0, g.rough || 0, g.model ? 1 : g.style === 10 ? 2 : 0);   // w = 1: своя кисть скрыта, надета 3D-перчатка
  if (g.style) { u.uGlA.value.copy(linHex(g.a)); u.uGlB.value.copy(linHex(g.b)); u.uGlC.value.copy(linHex(g.c)); u.uGlD.value.copy(linHex(g.d)); }
}

export function hashStr(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

const VERT_DECL = /* glsl */`
#ifndef USE_UV1
attribute vec2 uv1;
#endif
uniform int uHideParts;
varying float vRole;
attribute vec4 aGlove;
varying vec4 vGlove;
attribute vec3 aGlove2;
varying vec3 vGlove2;
attribute vec3 aFlat;
attribute vec3 aFlatN;
uniform vec4 uGloveV;
`;
const VERT_HIDE = /* glsl */`
vRole = floor(clamp(uv1.x * 16.0, 0.0, 15.0));
vGlove = aGlove; vGlove2 = aGlove2;
{ int grp = int(clamp(uv1.y * 16.0, 0.0, 15.0)); if (((uHideParts >> grp) & 1) != 0) transformed = vec3(0.0); }
`;

function patchVertex(sh, u) {
  sh.uniforms.uHideParts = u.uHideParts;
  sh.uniforms.uGloveV = u.uGlove;
  sh.vertexShader = VERT_DECL + sh.vertexShader
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif (abs(uGloveV.w - 1.0) > 0.5) objectNormal = normalize(objectNormal + aFlatN);')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (abs(uGloveV.w - 1.0) > 0.5) transformed += aFlat;')   // все перчатки, кроме 3D: кисть без бугров на костяшках, как в CS2
    .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + VERT_HIDE);
}

/** opts: { seed, bot, camo } — свой материал на каждого бойца (разные цвета, одна программа шейдера). */
/** Сменить расцветку уже созданного материала солдата (смена сторон в режиме бомбы). */
export function setSoldierCamo(mat, id) {
  const camo = CAMOS[id], u = mat?.userData.charUniforms; if (!camo || !u) return;
  ROLES.forEach((r, i) => { const c = camo[r] || [1, 1, 1], k = new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace); u.uPal.value[i].set(k.r, k.g, k.b); });
}
export function makeSoldierMaterial(src, opts = {}) {
  const seed = opts.seed >>> 0 || 1;
  const camo = CAMOS[opts.camo] || CAMOS[opts.bot ? 'enemy' : PLAYER_CAMOS[seed % PLAYER_CAMOS.length]];
  // цвета заданы в sRGB (как в исходном шейдере с source_color) — переводим в линейные
  const lin = (c) => { const k = new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace); return new THREE.Vector3(k.r, k.g, k.b); };
  const pal = ROLES.map(r => lin(camo[r] || [1, 1, 1]));
  while (pal.length < 16) pal.push(new THREE.Vector3(1, 1, 1));
  const face = HEAD_TONES[(seed >>> 3) % HEAD_TONES.length];
  const u = {
    uPal: { value: pal }, uTint: { value: TINT_MASK }, uHideParts: { value: HIDE_VARIANTS[(seed >>> 7) % 3] },
    uSkinTone: { value: new THREE.Vector3(...face) }, uHair: { value: new THREE.Vector3(...HAIR[(seed >>> 11) % HAIR.length]) },
    uVariant: { value: (seed % 997) / 997 }, uFlash: { value: 0 },
    uSun: { value: 1 }, uArms: { value: 0 }, uGlove: { value: new THREE.Vector4(0, 0, 0, 0) }, uGlA: { value: new THREE.Vector3() }, uGlB: { value: new THREE.Vector3() }, uGlC: { value: new THREE.Vector3() }, uGlD: { value: new THREE.Vector3() },
  };
  const m = src.clone();
  m.userData.charUniforms = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    patchVertex(sh, u);
    sh.fragmentShader = /* glsl */`
uniform vec3 uPal[16]; uniform int uTint; uniform vec3 uSkinTone, uHair; uniform float uVariant, uFlash;
uniform float uArms, uSun; uniform vec4 uGlove; uniform vec3 uGlA, uGlB, uGlC, uGlD;
varying vec4 vGlove;
varying vec3 vGlove2;
varying float vRole;
float ch_hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
// рельеф по высоте h (в метрах) без текстуры: как bumpMap three.js, но производные берутся от процедурной высоты
#define CH_CUT ${GLOVE_CUT.toFixed(3)}
#define CH_MESH ${IS_MOBILE ? '18.0' : '32.0'}   // ячеек сетки на ширину ладони: на телефоне крупнее, чтобы не мельче пикселя
vec3 ch_bump(vec3 surf_pos, vec3 surf_norm, float h, float faceDir) {
  vec3 sx = dFdx(surf_pos), sy = dFdy(surf_pos), R1 = cross(sy, surf_norm), R2 = cross(surf_norm, sx);
  float det = dot(sx, R1) * faceDir;
  vec2 dh = vec2(dFdx(h), dFdy(h));
  vec3 g = sign(det) * (dh.x * R1 + dh.y * R2);
  float gl = length(g), gm = abs(det) * 0.8;   // уступ в один пиксель — не круче ~40°, иначе нормаль «стреляет» искрой
  if (gl > gm) g *= gm / gl;
  return normalize(abs(det) * surf_norm - g);
}
// шаг рисунка на один пиксель (по худшему направлению): мелкий узор на небольшом экране гаснет до среднего цвета, а не рябит
float ch_fp(vec2 p){ return sqrt(max(dot(dFdx(p), dFdx(p)), dot(dFdy(p), dFdy(p)))); }
float ch_aa(float f){ return 1.0 - smoothstep(${IS_MOBILE ? '0.1, 0.23' : '0.22, 0.55'}, f); }
float ch_aaH(float f){ return 1.0 - smoothstep(${IS_MOBILE ? '0.045, 0.1' : '0.2, 0.5'}, f); }   // рельеф гаснет раньше цвета: из него получаются блёстки
// расстояние до рёбер треугольной сетки (0 на ребре, ~0.33 в центре ячейки)
float ch_tri(vec2 p) {
  vec2 q = vec2(p.x + p.y * 0.57735, p.y * 1.1547), f = fract(q);
  return (f.x + f.y < 1.0) ? min(min(f.x, f.y), 1.0 - f.x - f.y) : min(min(1.0 - f.x, 1.0 - f.y), f.x + f.y - 1.0);
}
float ch_noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(ch_hash(i), ch_hash(i+vec2(1,0)), f.x), mix(ch_hash(i+vec2(0,1)), ch_hash(i+vec2(1,1)), f.x), f.y); }
// объёмный шум по координатам кисти
float ch_h3(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float ch_n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(ch_h3(i), ch_h3(i+vec3(1,0,0)), f.x), mix(ch_h3(i+vec3(0,1,0)), ch_h3(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(ch_h3(i+vec3(0,0,1)), ch_h3(i+vec3(1,0,1)), f.x), mix(ch_h3(i+vec3(0,1,1)), ch_h3(i+vec3(1,1,1)), f.x), f.y), f.z); }
` + sh.fragmentShader
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= uSun;').replace('irradiance += getHemisphereLightIrradiance', 'irradiance += ( uArms > 0.5 ? 1.0 : mix( 1.35, 1.5, uSun ) ) * getHemisphereLightIrradiance'))
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
  int role = int(vRole + 0.5);
  bool chSkin = role == 0;
  vec3 chOrm = texture2D(metalnessMap, vMetalnessMapUv).rgb;
  if (((uTint >> role) & 1) != 0) {
    float wear = ch_noise(vMapUv * 24.0 + uVariant * 5.3);
    diffuseColor.rgb = uPal[role] * diffuseColor.rgb * 2.0 * (0.92 + 0.16 * wear);
  } else if (chSkin) {
    diffuseColor.rgb *= uSkinTone;
    float hair = clamp(chOrm.b, 0.0, 1.0);
    float strand = clamp(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / 0.0085, 0.5, 1.6);
    diffuseColor.rgb = mix(diffuseColor.rgb, uHair * strand, hair);
  }
  float glOn = 0.0, glPad = 0.0, glH = 0.0, glRough = -1.0;
  if (uArms > 0.5 && (role == 7 || role == 9 || role == 12)) discard;   // руки от первого лица: без квадратных часов-«панельки» на запястье
  // режимы перчаток — только у рук от первого лица (у ботов нет aGlove: там по умолчанию w = 1)
  if (uArms > 0.5 && uGlove.w > 0.5 && uGlove.w < 1.5 && vGlove.w > 0.5) discard;
  if (uArms > 0.5 && uGlove.w > 1.5 && (vGlove.y < CH_CUT || role != 2)) discard;
  if (uArms > 0.5 && role == 2 && uGlove.x < 0.5) {
    // стандартные перчатки рук: тёмная кожа. Координаты — на кисти (поперёк, вдоль, ладонь/тыл), шум объёмный — без швов и растяжений.
    // Тыл: три прошитых рубчика между пястными костями, мелкие заломы у запястья и костяшек; пальцы: складки на сгибах, боковой шов; край подшит, манжета — резинка
    glOn = 1.0;
    vec3 g3 = vGlove.xyz; float a = g3.x, b = g3.y, z = g3.z;
    float fw = max(fwidth(a), fwidth(b)) + 1e-5, fz = fwidth(z) + 1e-5, back = 1.0 - smoothstep(0.0, 0.07, z), th = smoothstep(0.25, 0.55, vGlove2.x), fing = smoothstep(0.96, 1.06, b) * (1.0 - th);
    float mot = ch_n3(g3 * 6.0), warp = ch_n3(g3 * 4.0 + 7.0);
    float gr1 = ch_n3(g3 * 75.0), gr2 = ch_n3(g3 * 150.0), gF = ch_aaH(fw * 75.0), gF2 = ch_aaH(fw * 150.0);
    float grain = (gr1 - 0.5) * gF + (gr2 - 0.5) * 0.6 * gF2;
    // заломы: гребни шума, вытянутые поперёк кисти
    float f1 = 1.0 - abs(2.0 * ch_n3(vec3(a * 3.5 + warp * 1.5, b * 15.0 + warp * 5.0, z * 5.0)) - 1.0), f2 = 1.0 - abs(2.0 * ch_n3(vec3(a * 9.0, b * 26.0 - warp * 6.0, z * 11.0) + 3.0) - 1.0);
    float fm = mix(0.28, 1.0, max(max(1.0 - smoothstep(0.05, 0.42, b), smoothstep(0.66, 0.86, b) * (1.0 - smoothstep(1.02, 1.12, b))), th * 0.8));
    float crease = (pow(f1, 5.0) + 0.45 * pow(f2, 5.0) * ch_aa(fw * 26.0)) * fm, crH = (pow(f1, 4.0) + 0.3 * pow(f2, 4.0) * ch_aaH(fw * 26.0)) * fm;
    vec3 col = vec3(0.040, 0.0335, 0.0300) * (0.78 + 0.44 * mot) * (1.0 + 0.5 * grain) * (1.0 - 0.34 * min(crease, 1.0));
    float h = grain * 0.0001 - crH * 0.00022 + (mot - 0.5) * 0.0005, rough = 0.5 + 0.16 * (1.0 - mot) + 0.15 * crease;
    float dash = smoothstep(0.3, 0.42, abs(fract(b * 30.0) - 0.5) * 2.0), dashA = ch_aa(fw * 30.0);
    // рубчики на тыле и щели между пальцами — продолжение друг друга
    for (int k = 0; k < 3; k++) {
      float aK = k == 0 ? 0.155 : k == 1 ? -0.045 : -0.25, d = abs(a - aK * (0.5 + 0.5 * clamp(b, 0.0, 1.0)));
      float on = smoothstep(0.3, 0.34, b) * (1.0 - smoothstep(0.83, 0.88, b)) * back * (1.0 - th);
      float rb = (1.0 - smoothstep(0.004, 0.0125 + fw, d)) * on, gv = (1.0 - smoothstep(0.004, 0.011 + fw, abs(d - 0.018))) * on;
      float st = (1.0 - smoothstep(0.0025, 0.0045 + fw, d)) * on * mix(0.45, dash, dashA);
      col *= 1.0 - 0.5 * gv; col = mix(col, col * 1.35, rb); col = mix(col, vec3(0.16, 0.14, 0.12), st * 0.55);
      h += rb * 0.00045 - gv * 0.0002;
      float gap = (1.0 - smoothstep(0.0, 0.03 + fw, abs(a - aK))) * fing * back; col *= 1.0 - 0.62 * gap; h -= gap * 0.0002;
    }
    // складки на сгибах пальцев
    float jd = min(abs(b - 1.4 - 0.05 * a), abs(b - 1.655 - 0.05 * a)), jn = (1.0 - smoothstep(0.003, 0.012 + fw, jd)) + 0.6 * (1.0 - smoothstep(0.002, 0.009 + fw, abs(jd - 0.026))); jn *= fing;
    col *= 1.0 - 0.42 * min(jn, 1.0); h -= jn * 0.0002;
    // боковой шов пальцев
    float sd = abs(z - 0.055), sm = (1.0 - smoothstep(0.003, 0.006 + fz, sd)) * fing, ss2 = (1.0 - smoothstep(0.003, 0.0055 + fz, abs(sd - 0.016))) * fing * mix(0.45, dash, dashA);
    col *= 1.0 - 0.5 * sm; col = mix(col, vec3(0.15, 0.13, 0.115), ss2 * 0.45); h -= sm * 0.0002;
    // подшитый край и резинка манжеты
    float hemU = (b + 0.045) / 0.045, hem = (1.0 - smoothstep(0.86, 1.0, abs(hemU))), knit = 1.0 - smoothstep(-0.095, -0.088, b);
    float hs = (1.0 - smoothstep(0.0035, 0.006 + fw, abs(abs(b + 0.045) - 0.027))) * mix(0.45, smoothstep(0.3, 0.42, abs(fract(atan(z - 0.05, a) * 9.0) - 0.5) * 2.0), dashA);
    col = mix(col, col * 1.12, hem); col = mix(col, vec3(0.16, 0.14, 0.12), hs * 0.6); h += hem * 0.0007;
    col *= 1.0 - 0.55 * (1.0 - smoothstep(0.0, 0.016, abs(b + 0.0945))) ;
    float phi = atan(z - 0.05, a) * 13.0, rib = 0.5 + 0.5 * cos(phi * 2.0), rA = ch_aa(fwidth(phi) * 0.35); rib = mix(0.5, rib, rA);
    col = mix(col, vec3(0.042, 0.041, 0.042) * (0.45 + 0.9 * rib) * (0.9 + 0.2 * gr1), knit); h = mix(h, rib * 0.0006 * rA, knit); rough = mix(rough, 0.9, knit);
    diffuseColor.rgb = col; glRough = rough; glH = h;
  }
  if (role == 2 && uGlove.x > 0.5) {
    // свои перчатки: рисунок строится по координатам на кисти (vGlove: поперёк, вдоль, ладонь/тыл) — панели, канты, строчка, ткань и рельеф
    glOn = 1.0;
    int gs = int(uGlove.x + 0.5);
    vec2 uv = vMapUv;
    vec3 Lw = vec3(0.2126, 0.7152, 0.0722);
    float L = dot(texture2D(map, uv).rgb, Lw), Lb = dot(textureLod(map, uv, 5.0).rgb, Lw);
    float det = clamp(L / max(Lb, 0.02), 0.6, 1.4);
    float cuff = max(max(step(uv.y, 0.37) * step(0.27, uv.y) * step(uv.x, 0.28), step(0.2, uv.x) * step(uv.x, 0.29) * step(0.14, uv.y) * step(uv.y, 0.25)),
                     step(0.88, uv.y) * step(0.4, uv.x) * step(uv.x, 0.7));
    float onHand = vGlove.w, a = vGlove.x, b = vGlove.y;
    cuff *= max(1.0 - step(0.5, onHand), step(b, -0.02));
    bool palm = vGlove.z > 0.0;
    vec2 hp = vec2(a, b);
    float fw = max(fwidth(a), fwidth(b)) + 1e-5;
    float fingers = smoothstep(0.97, 1.03, b);
    float stitchDash = step(0.45, fract((a * 0.7 + b) * 70.0));
    vec3 col = uGlA; float h = 0.0, rough = 0.8;
    if (gs >= 98) {
      col = gs == 98 ? vGlove.w * vec3(fract(a * 2.0), fract(b), step(0.0, vGlove.z)) + step(0.9, fract(b * 4.0)) * vGlove.w
                     : vec3(uv.x, uv.y, 0.15) + step(0.93, max(fract(uv.x * 20.0), fract(uv.y * 20.0)));
      cuff = 0.0;
    } else if (gs == 10) {
      // спортивные как на фото: тыл — сетчатая панель (со стороны мизинца, по костяшкам и основаниям пальцев) с бирюзовыми прорезями, кантом и полосой;
      // со стороны большого пальца — розовая полоса с трапецией; большой палец тёмный с розовым кончиком; ладонь тёмно-розовая, у большого пальца — чёрная вставка;
      // на запястье — валик канта и розовая лямка с перфорацией и значком
      cuff = 0.0;
      float fp = ch_fp(hp), aaA = ch_aa(fp * 15.0), embAw = 0.1 + fp * ${IS_MOBILE ? '9.0' : '0.0'};
      float embR = smoothstep(0.025, embAw, ch_tri(hp * 15.0)), embA = mix(0.75, embR, aaA), embH = mix(0.75, ${IS_MOBILE ? 'smoothstep(0.0, 0.1 + fp * 50.0, ch_tri(hp * 15.0))' : 'embR'}, ch_aaH(fp * 15.0));
      float thumbW = smoothstep(0.3, 0.6, vGlove2.x), tipW = smoothstep(0.35, 0.7, vGlove2.y);
      float grainD = ch_noise(hp * 160.0) * 0.6 + ch_noise(hp * 330.0) * 0.4, aaG = ch_aa(fp * 160.0);
      vec3 dark = vec3(0.03, 0.03, 0.034) * (0.8 + 0.4 * mix(0.5, grainD, aaG));
      col = uGlA * (0.84 + 0.16 * embA); h += embH * 0.55; rough = 0.34;
      float e1 = ((0.02 - 0.55 * (b - 0.1)) + a) / 1.14;   // диагональ: у запястья панель со стороны мизинца, к костяшкам — на всю ширину
      if (!palm) {
        float sdP = max(max(e1, -a - 0.5), max(b - 1.32, CH_CUT + 0.08 - b));
        float inP = 1.0 - smoothstep(-fw, fw, sdP);
        float td = ch_tri(hp * CH_MESH), tfw = min(fp * CH_MESH * 0.75, 0.12) + 1e-4, aa = ch_aa(fp * CH_MESH), aaH = ch_aaH(fp * CH_MESH);
        float edge = 1.0 - smoothstep(0.035 - tfw, 0.035 + tfw, td), cellC = smoothstep(0.15 - tfw, 0.15 + tfw, td);
        vec3 meshCol = uGlC * mix(0.80, (0.9 + 0.4 * edge) * (1.0 - 0.6 * cellC), aa);
        col = mix(col, meshCol, inP); h += inP * (aaH * (edge * 0.4 - cellC * 0.7) - 0.3); rough = mix(rough, 0.5, inP);
        // длинные тонкие бирюзовые полоски вдоль пальцев (как на фото)
        float sdS = 1e3;
        for (int k = 0; k < 4; k++) {
          float aK = k == 0 ? 0.25 : k == 1 ? 0.04 : k == 2 ? -0.14 : -0.33;
          float aL = aK * (0.4 + 0.6 * clamp(b, 0.0, 1.0));
          float sg = min(max(0.34 - b, b - 0.9), max(1.04 - b, b - 1.62)) * 0.5;
          sdS = min(sdS, max(abs(a - aL) - 0.0065, sg));
        }
        float slotOn = inP * (1.0 - smoothstep(-0.05, -0.035, sdP));
        float slot = (1.0 - smoothstep(-fw, fw, sdS)) * slotOn, slotRim = (1.0 - smoothstep(0.004 - fw, 0.004 + fw, abs(sdS))) * slotOn * (1.0 - slot);
        col = mix(col, uGlC * 0.45, slotRim * 0.6); col = mix(col, uGlB * 0.95, slot);
        h += -0.5 * slot - 0.25 * slotRim; rough = mix(rough, 0.4, slot);
        // широкая бирюзовая полоса-кант по краю панели
        float pd = abs(sdP + 0.004), pipe = 1.0 - smoothstep(0.024 - fw, 0.024 + fw, pd);
        col = mix(col, uGlB * (0.8 + 0.3 * (1.0 - pd / 0.024)), pipe);
        h += pipe * sqrt(max(0.0, 1.0 - (pd / 0.024) * (pd / 0.024))) * 1.6; rough = mix(rough, 0.35, pipe);
        float st = (1.0 - smoothstep(0.002, 0.002 + fw, abs(sdP + 0.036))) * stitchDash * aa;
        col = mix(col, vec3(0.85), st * 0.4); h += st * 0.3;
        // трапеция на розовой полосе (контур и вставка внутри)
        float aLo = 0.55 * (b - 0.1) - 0.02 + 0.06;
        float sdT = max(max(aLo - a, a - 0.39), max(b - 0.62, 0.2 - b));
        float sdT2 = max(max(aLo + 0.045 - a, a - 0.345), max(b - 0.55, 0.28 - b));
        float trO = 1.0 - smoothstep(0.012 - fw, 0.012 + fw, abs(sdT)), trI = 1.0 - smoothstep(-fw, fw, sdT2), trIn = 1.0 - smoothstep(-fw, fw, sdT);
        col = mix(col, uGlA * 0.8, trIn); col = mix(col, uGlB, max(trO, trI)); h += trO * 0.9 + trI * 0.5 - trIn * 0.2; rough = mix(rough, 0.38, max(trO, trI));
        // сгибы фаланг
        float fg = (1.0 - smoothstep(0.004, 0.004 + fw * 1.5, abs(b - 1.45))) + (1.0 - smoothstep(0.004, 0.004 + fw * 1.5, abs(b - 1.72)));
        fg *= 0.0;
      } else {
        float grain = ch_noise(hp * 140.0) * 0.6 + ch_noise(hp * 310.0) * 0.4, aa = ch_aa(fp * 140.0);
        col = mix(uGlD, uGlA * 0.9, fingers) * (0.9 + 0.2 * mix(0.5, grain, aa)); h += (grain - 0.5) * 0.3 * ch_aaH(fp * 140.0); rough = 0.6;
        float web = smoothstep(0.1 - fw, 0.14 + fw, a) * smoothstep(0.55, 0.62, b) * (1.0 - smoothstep(0.92, 0.98, b));   // чёрная вставка только в развилке большого и указательного
        col = mix(col, dark, web); h -= web * 0.2; rough = mix(rough, 0.75, web);
      }
      // большой палец розовый (как на фото), чёрная вставка — только перепонка у его основания
      float thP = smoothstep(0.5, 0.75, vGlove2.x), webT = smoothstep(0.15, 0.22, vGlove2.x) * (1.0 - thP) * smoothstep(0.58, 0.66, b);   // только в развилке у указательного, без пятна на основании
      col = mix(col, uGlA * (0.84 + 0.16 * embA), thP); rough = mix(rough, 0.34, thP);
      col = mix(col, dark, webT); rough = mix(rough, 0.75, webT);
      // чёрная полоса вокруг средней фаланги большого пальца, кончик розовый
      float thB = smoothstep(0.45, 0.7, vGlove2.z) * (1.0 - smoothstep(0.25, 0.5, vGlove2.y));
      col = mix(col, dark, thB); rough = mix(rough, 0.75, thB);
      // валик на конце перчатки
      float ub = (b - CH_CUT) / 0.075, band = step(0.0, ub) * (1.0 - smoothstep(0.95, 1.0, ub));
      col = mix(col, uGlB * (0.75 + 0.35 * sin(clamp(ub, 0.0, 1.0) * 3.14159)), band); h += band * sin(clamp(ub, 0.0, 1.0) * 3.14159) * 2.0; rough = mix(rough, 0.4, band);
      // лямка со стороны мизинца: перфорация и значок
      float phi = atan(vGlove.z, -a), tx = (phi - 0.35) / 0.42, ty = (b - CH_CUT - 0.02) / 0.26;
      float tab = (1.0 - smoothstep(0.92, 1.0, abs(tx))) * step(0.0, ty) * (1.0 - smoothstep(0.96, 1.0, ty));
      if (tab > 0.0) {
        vec2 dc = vec2(tx * 7.0, ty * 9.0), dg = fract(dc) - 0.5;
        float dots = (1.0 - smoothstep(0.22, 0.3, length(dg))) * step(abs(tx), 0.72) * step(0.42, ty) * step(ty, 0.93);
        float logo = (1.0 - smoothstep(0.03, 0.05, abs((ty - 0.12) - 0.32 * abs(tx)))) * step(abs(tx), 0.45) * step(0.06, ty) * step(ty, 0.32);
        vec3 tc = uGlA * 0.95 * (1.0 - 0.75 * dots);
        tc = mix(tc, vec3(0.92), logo);
        col = mix(col, tc, tab); h += tab * (0.7 - dots * 0.6); rough = mix(rough, 0.55, tab);
      }
    } else if (gs == 11) {
      // водительские: гладкая кожа, перфорация на пальцах, ремешок на запястье со строчкой, шов по костяшкам
      float grain = ch_noise(hp * 120.0) * 0.6 + ch_noise(hp * 280.0) * 0.4, fp = ch_fp(hp), aa = ch_aa(fp * 120.0); grain = mix(0.5, grain, aa);
      col = (palm ? uGlA * 0.82 : uGlA) * (0.93 + 0.14 * grain);
      h += (grain - 0.5) * 0.2 * ch_aaH(fp * 120.0); rough = 0.42 + 0.12 * grain;
      if (!palm) {
        vec2 pc = fract(hp * 30.0) - 0.5; float dd = length(pc), dfw = fwidth(dd) * 1.5 + 1e-4;
        float zone = smoothstep(1.1, 1.14, b) * (1.0 - smoothstep(1.78, 1.82, b));
        float holes = (1.0 - smoothstep(0.16, 0.16 + dfw, dd)) * zone * onHand * ch_aa(fp * 30.0);
        col *= 1.0 - 0.85 * holes; h -= holes * 0.9 * ch_aaH(fp * 30.0);
        float sb = abs(b - 0.09) - 0.065, strap = (1.0 - smoothstep(-fw, fw, sb)) * onHand * step(-0.05, a);
        col = mix(col, uGlB * (0.93 + 0.14 * grain), strap); h += strap * 0.9; rough = mix(rough, 0.5, strap);
        float st = (1.0 - smoothstep(0.0022, 0.0022 + fw, abs(sb + 0.015))) * stitchDash * strap;
        float kn = (1.0 - smoothstep(0.003, 0.003 + fw, abs(b - 1.0))) * onHand;
        float knSt = (1.0 - smoothstep(0.0022, 0.0022 + fw, abs(b - 0.97))) * stitchDash * onHand;
        col = mix(col, vec3(0.75, 0.7, 0.62), (st + knSt) * 0.6); col *= 1.0 - 0.35 * kn; h += (st + knSt) * 0.3 - kn * 0.8;
      }
    }
    if (gs < 98 && gs != 10 && onHand < 0.5) col = uGlA;
    col = mix(col, uGlB * det, cuff); h += cuff * (det - 1.0) * 1.2;
    diffuseColor.rgb = col;
    glH = h * 0.0006 * (1.0 - ${IS_MOBILE ? '0.92' : '0.0'} * smoothstep(0.004, 0.0068, ch_fp(hp)));   // на маленьком экране валики и канты — цветом, без рельефа в 2–3 пикселя glRough = mix(rough, 0.8, cuff);
  }`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  if (chSkin) metalnessFactor = 0.0;\n  if (glOn > 0.5) metalnessFactor = 0.0;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  if (glOn > 0.5 && glRough >= 0.0) roughnessFactor = glRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  if (glOn > 0.5 && (uGlove.x < 0.5 || uGlove.x > 9.5 && uGlove.x < 10.5)) normal = nonPerturbedNormal;\n  if (glOn > 0.5 && uGlove.x > 10.5) normal = normalize(mix(normal, nonPerturbedNormal, 0.8));\n  if (glOn > 0.5) {\n    normal = ch_bump(-vViewPosition, normal, glH, faceDirection);\n    vec3 nx = dFdx(normal), ny = dFdy(normal);   // где рельеф мельче пикселя — блик шире и слабее, без искр\n    roughnessFactor = sqrt(min(1.0, roughnessFactor * roughnessFactor + min(0.5, 0.8 * (dot(nx, nx) + dot(ny, ny)))));\n  }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(1.0, 0.15, 0.1) * uFlash;');
  };
  m.customProgramCacheKey = () => 'soldier-v18';
  return m;
}

/** Материал тени: прячет те же детали, чтобы их тень не торчала. */
export function makeSoldierDepthMaterial(mat) {
  const u = mat.userData.charUniforms;
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = (sh) => patchVertex(sh, u);
  d.customProgramCacheKey = () => 'soldier-depth-v1';
  return d;
}
