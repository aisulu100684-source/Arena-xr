// Материал реалистичного солдата (MakeHuman + снаряжение, CC0).
// Атлас хранит одежду в оттенках серого, а второй UV-канал — роль вершины
// (кожа, форма, перчатки, шлем…) и группу деталей (балаклава, гетра, лицо).
// Шейдер красит роли в цвета камуфляжа, прячет невыбранные детали и меняет тон кожи,
// поэтому из одной модели получается много разных бойцов.
import * as THREE from 'three';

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

// Перчатки игрока: у каждого вида свой покрой (рельеф n — общий), у каждой пары — свой цвет; g — вид (вкладка в арсенале); всё запечено в assets/gloves (scripts/gloves).
// bare — надеты на голые руки (часы, браслеты), b — цвет канта у запястья.
export const GLOVES = [
  { id: 'default', g: 'Стандартные', name: 'Стандартные', n: 'std' },
  { id: 'miami', g: 'Спортивные', name: 'Майами', n: 'sport', bare: 1, b: '#e6e2da' },
  { id: 'sahara', g: 'Спортивные', name: 'Сахара', n: 'sport', bare: 1, b: '#4c311a' },
  { id: 'ocean', g: 'Спортивные', name: 'Океан', n: 'sport', bare: 1, b: '#dfe3e6' },
  { id: 'maze', g: 'Спортивные', name: 'Лабиринт', n: 'sport', bare: 1, b: '#d9d3ca' },
  { id: 'volt', g: 'Спортивные', name: 'Контур', n: 'sport', bare: 1, b: '#d5d9dd' },
  { id: 'chest', g: 'Спортивные', name: 'Шкатулка', n: 'sport', bare: 1, b: '#1d1c22' },
  { id: 'frog', g: 'Спортивные', name: 'Древолаз', n: 'sport', bare: 1, b: '#7a1f1a' },
  { id: 'signal', g: 'Спортивные', name: 'Сигнал', n: 'sport', bare: 1, b: '#e0a81c' },
  { id: 'ruby', g: 'Спортивные', name: 'Рубин', n: 'sport', bare: 1, b: '#dcd3cc' },
  { id: 'shemagh', g: 'Спортивные', name: 'Арафатка', n: 'sport', bare: 1, b: '#1e1c1e' },
  { id: 'forest', g: 'Спортивные', name: 'Охота', n: 'sport', bare: 1, b: '#1b1a18' },
  { id: 'midnight', g: 'Спортивные', name: 'Полночь', n: 'sport', bare: 1, b: '#0d0d0f' },
  { id: 'blaze', g: 'Спортивные', name: 'Пламя', n: 'sport', bare: 1, b: '#141110' },
  { id: 'cream', g: 'Спортивные', name: 'Крем', n: 'sport', bare: 1, b: '#6b4630' },
  { id: 'frosty', g: 'Спортивные', name: 'Иней', n: 'sport', bare: 1, b: '#eaf3f8' },
  { id: 'occult', g: 'Спортивные', name: 'Тайные знаки', n: 'sport', bare: 1, b: '#17121e' },
  { id: 'racer', g: 'Спортивные', name: 'Гонщик', n: 'sport', bare: 1, b: '#1b1c20' },
  { id: 'ultra', g: 'Спортивные', name: 'Ультрафиолет', n: 'sport', bare: 1, b: '#1c0f3c' },
  { id: 'beads', g: 'Спортивные', name: 'Бисер', n: 'sport', bare: 1, b: '#2a2244' },
  { id: 'night', g: 'Спортивные', name: 'Ночь', n: 'sport', bare: 1, b: '#2a2b2f' },
  { id: 'toxic', g: 'Спортивные', name: 'Токсик', n: 'sport', bare: 1, b: '#25282c' },
  { id: 'tactical', g: 'Специалист', name: 'Олива', n: 'spec' },
  { id: 'spec-web', g: 'Специалист', name: 'Паутина', n: 'spec' },
  { id: 'spec-kimono', g: 'Специалист', name: 'Кимоно', n: 'spec' },
  { id: 'spec-base', g: 'Специалист', name: 'Орбита', n: 'spec' },
  { id: 'spec-sunset', g: 'Специалист', name: 'Закат', n: 'spec-foil' },
  { id: 'spec-ranger', g: 'Специалист', name: 'Егерь', n: 'spec' },
  { id: 'spec-net', g: 'Специалист', name: 'Багровая сеть', n: 'spec' },
  { id: 'spec-slope', g: 'Специалист', name: 'Склон', n: 'spec' },
  { id: 'spec-marble', g: 'Специалист', name: 'Мрамор', n: 'spec-foil' },
  { id: 'spec-tiger', g: 'Специалист', name: 'Тигр', n: 'spec' },
  { id: 'spec-captain', g: 'Специалист', name: 'Капитан', n: 'spec' },
  { id: 'spec-agent', g: 'Специалист', name: 'Агент', n: 'spec' },
  { id: 'spec-wave', g: 'Специалист', name: 'Волна', n: 'spec' },
  { id: 'spec-tag', g: 'Специалист', name: 'Граффити', n: 'spec' },
  { id: 'spec-choco', g: 'Специалист', name: 'Шоколад', n: 'spec-quilt' },
  { id: 'spec-cloud', g: 'Специалист', name: 'Облака', n: 'spec' },
  { id: 'spec-lime', g: 'Специалист', name: 'Лайм', n: 'spec' },
  { id: 'spec-pillow', g: 'Специалист', name: 'Подушка', n: 'spec-quilt' },
  { id: 'spec-sun', g: 'Специалист', name: 'Рассвет', n: 'spec' },
  { id: 'spec-amber', g: 'Специалист', name: 'Янтарь', n: 'spec' },
  { id: 'spec-violet', g: 'Специалист', name: 'Фиалка', n: 'spec' },
  { id: 'cognac', g: 'Водительские', name: 'Коньяк', n: 'driver-tweed' },
  { id: 'noir', g: 'Водительские', name: 'Нуар', n: 'driver-weave' },
  { id: 'emerald', g: 'Водительские', name: 'Изумруд', n: 'driver-quilt' },
  { id: 'moto', g: 'Мото', name: 'Графит', n: 'moto' },
  { id: 'moto-ice', g: 'Мото', name: 'Лёд', n: 'moto' },
  { id: 'moto-lava', g: 'Мото', name: 'Лава', n: 'moto' },
  { id: 'wrap-leather', g: 'Бинты', name: 'Кожа', n: 'wrap' },
  { id: 'wrap-linen', g: 'Бинты', name: 'Лён', n: 'wrap' },
  { id: 'wrap-ash', g: 'Бинты', name: 'Пепел', n: 'wrap' },
  { id: 'hound-bronze', g: 'Ищейка', name: 'Бронза', n: 'hound' },
  { id: 'hound-steel', g: 'Ищейка', name: 'Сталь', n: 'hound' },
  { id: 'hydra-jade', g: 'Гидра', name: 'Нефрит', n: 'hydra' },
  { id: 'hydra-ocean', g: 'Гидра', name: 'Прибой', n: 'hydra' },
];
export const GLOVE_VER = 2;   // версия файлов в assets/gloves
export const gloveArt = (id) => `assets/gloves/ic_${id}.webp?v=${GLOVE_VER}`;
export const GLOVE_IDS = GLOVES.map(g => g.id);
// у голых рук перчатка обрезается здесь (доля длины кисти от запястья, «−» — к локтю)
export const GLOVE_CUT = -0.2;
// заглушки на время загрузки: ровная тёмно-серая кожа
const px1 = (...c) => { const t = new THREE.DataTexture(new Uint8Array(c), 1, 1); t.needsUpdate = true; return t; };
const STD_N = px1(128, 128, 155, 255), STD_C = px1(14, 15, 17, 255);
/** Текстуры перчаток: n — нормаль (x, y) и шероховатость (у своих — ещё металл, ниже 0,43), c — цвет. */
export function setGloveTextures(mat, id, n, c) {
  const u = mat?.userData?.charUniforms; if (!u) return; const g = GLOVES.find(x => x.id === id) || GLOVES[0];
  u.uStdN.value = n; u.uStdC.value = c; u.uGlove.value.set(0, g.n === 'std' ? 0 : 1, 0, g.bare ? 2 : 0);   // w = 2: рукава нет, перчатка обрезана у запястья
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
attribute vec3 aFlat;
attribute vec3 aFlatN;
attribute vec2 aGUV;
varying vec2 vGUV;
`;
const VERT_HIDE = /* glsl */`
vRole = floor(clamp(uv1.x * 16.0, 0.0, 15.0));
vGlove = aGlove; vGUV = aGUV;
{ int grp = int(clamp(uv1.y * 16.0, 0.0, 15.0)); if (((uHideParts >> grp) & 1) != 0) transformed = vec3(0.0); }
`;

function patchVertex(sh, u) {
  sh.uniforms.uHideParts = u.uHideParts;
  sh.vertexShader = VERT_DECL + sh.vertexShader
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(objectNormal + aFlatN);')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += aFlat;')   // перчатки: кисть без бугров на костяшках, как в CS2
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
    uStdN: { value: STD_N }, uStdC: { value: STD_C },
    uSun: { value: 1 }, uArms: { value: 0 }, uGlove: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
  const m = src.clone();
  m.userData.charUniforms = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    patchVertex(sh, u);
    sh.fragmentShader = /* glsl */`
uniform vec3 uPal[16]; uniform int uTint; uniform vec3 uSkinTone, uHair; uniform float uVariant, uFlash;
uniform float uArms, uSun; uniform vec4 uGlove;
varying vec4 vGlove;
varying vec2 vGUV;
uniform sampler2D uStdN, uStdC;
varying float vRole;
float ch_hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
// рельеф по высоте h (в метрах) без текстуры: как bumpMap three.js, но производные берутся от процедурной высоты
#define CH_CUT ${GLOVE_CUT.toFixed(3)}
// нормаль из текстуры по производным развёртки
vec3 ch_map(vec3 p, vec3 N, vec2 uv, vec2 m, float fd) {
  vec3 q0 = dFdx(p), q1 = dFdy(p); vec2 s0 = dFdx(uv), s1 = dFdy(uv); vec3 a = cross(q1, N), b = cross(N, q0);
  vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B)), k = d == 0.0 ? 0.0 : inversesqrt(d);
  return normalize(T * (m.x * k * fd) + B * (m.y * k * fd) + N * sqrt(max(0.04, 1.0 - dot(m, m))));
}
float ch_noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(ch_hash(i), ch_hash(i+vec2(1,0)), f.x), mix(ch_hash(i+vec2(0,1)), ch_hash(i+vec2(1,1)), f.x), f.y); }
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
  vec3 gStd = vec3(0.5, 0.5, 0.6); float glOn = 0.0, glMetal = 0.0, glRough = -1.0;
  if (uArms > 0.5 && (role == 7 || role == 9 || role == 12)) discard;   // руки от первого лица: без квадратных часов-«панельки» на запястье
  // перчатки — только у рук от первого лица: запечённые текстуры (assets/gloves, scripts/gloves)
  if (uArms > 0.5 && uGlove.w > 1.5 && (vGlove.y < CH_CUT || role != 2)) discard;
  if (uArms > 0.5 && role == 2) {
    glOn = 1.0; gStd = texture2D(uStdN, vGUV).rgb;
    diffuseColor.rgb = texture2D(uStdC, vGUV).rgb; glRough = gStd.b;
    if (uGlove.y > 0.5) { glMetal = 1.0 - smoothstep(0.40, 0.46, gStd.b); glRough = mix(max(0.05, (gStd.b - 0.46) / 0.54), gStd.b * 2.0, glMetal); }
  }`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  if (chSkin) metalnessFactor = 0.0;\n  if (glOn > 0.5) metalnessFactor = glMetal;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  if (glOn > 0.5 && glRough >= 0.0) roughnessFactor = glRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  if (glOn > 0.5) {\n    normal = ch_map(-vViewPosition, nonPerturbedNormal, vGUV, gStd.xy * 2.0 - 1.0, faceDirection);\n    vec3 nx = dFdx(normal), ny = dFdy(normal);   // где рельеф мельче пикселя — блик шире и слабее, без искр\n    roughnessFactor = sqrt(min(1.0, roughnessFactor * roughnessFactor + min(0.5, 0.8 * (dot(nx, nx) + dot(ny, ny)))));\n  }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(1.0, 0.15, 0.1) * uFlash;');
  };
  m.customProgramCacheKey = () => 'soldier-v20';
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
