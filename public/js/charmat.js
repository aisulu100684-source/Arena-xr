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
  enemy: { uniform: [0.42, 0.4, 0.37], pants: [0.36, 0.35, 0.33], gloves: [0.2, 0.2, 0.2], boots: [0.22, 0.2, 0.18], mask: [0.3, 0.3, 0.31], helmet: [0.36, 0.37, 0.35], vest: [0.28, 0.29, 0.27], webbing: [0.3, 0.31, 0.29], accent: [1.0, 0.24, 0.1] },
};
const PLAYER_CAMOS = ['desert', 'woodland', 'urban', 'navy', 'winter'];

// Перчатки игрока (рисуются шейдером поверх ткани рук от первого лица, свои оригинальные расцветки).
// style: 1 — две краски диагональными полосами, 2 — тигровые полосы, 3 — пятнистый камуфляж, 4 — сетка линий, 5 — металл, 6 — карбоновое плетение
// a — основной цвет, b — второй цвет (полосы, манжета), c — накладки на костяшках
export const GLOVES = [
  { id: 'default', name: 'Стандартные', style: 0, css: 'repeating-conic-gradient(#5a5a5c 0 25%,#3c3c3e 0 50%) 0 0/8px 8px' },
  { id: 'neon', name: 'Неон', style: 1, a: '#e0218a', b: '#1ec8c8', c: '#3a3a44', css: 'linear-gradient(135deg,#e0218a 0 40%,#1ec8c8 40% 55%,#e0218a 55% 75%,#1ec8c8 75%)' },
  { id: 'tiger', name: 'Тигр', style: 2, a: '#e07a1f', b: '#141414', c: '#1c1c1c', css: 'repeating-linear-gradient(60deg,#e07a1f 0 8px,#141414 8px 12px)' },
  { id: 'jungle', name: 'Джунгли', style: 3, a: '#4f5e30', b: '#26301a', c: '#7c7650', css: 'radial-gradient(circle at 30% 30%,#26301a 25%,transparent 26%),radial-gradient(circle at 70% 65%,#7c7650 20%,transparent 21%),#4f5e30' },
  { id: 'arctic', name: 'Арктика', style: 3, a: '#e6edf2', b: '#9aabb8', c: '#5d6c78', css: 'radial-gradient(circle at 30% 30%,#9aabb8 25%,transparent 26%),radial-gradient(circle at 70% 65%,#5d6c78 18%,transparent 19%),#e6edf2' },
  { id: 'crimson', name: 'Багровая сетка', style: 4, a: '#161616', b: '#c0141e', c: '#0c0c0c', css: 'linear-gradient(45deg,transparent 46%,#c0141e 47% 53%,transparent 54%) 0 0/10px 10px,linear-gradient(-45deg,transparent 46%,#c0141e 47% 53%,transparent 54%) 0 0/10px 10px,#161616' },
  { id: 'cobalt', name: 'Кобальт', style: 1, a: '#1d3f9a', b: '#f2f2f2', c: '#151a2a', css: 'linear-gradient(135deg,#1d3f9a 0 45%,#f2f2f2 45% 55%,#1d3f9a 55%)' },
  { id: 'gold', name: 'Золото', style: 5, a: '#d9a93c', b: '#8a6414', c: '#1a1a1a', metal: 1, rough: 0.32, css: 'linear-gradient(135deg,#ffe08a,#c99a2e 45%,#7a5a10)' },
  { id: 'carbon', name: 'Карбон', style: 6, a: '#1c1e21', b: '#3a3f46', c: '#0e0f11', css: 'repeating-linear-gradient(45deg,#1c1e21 0 4px,#3a3f46 4px 8px)' },
];
export const GLOVE_IDS = GLOVES.map(g => g.id);
const linHex = (h) => { const k = new THREE.Color(h); return new THREE.Vector3(k.r, k.g, k.b); };   // THREE.Color из hex уже переводит sRGB в линейный
/** Ставит перчатки в униформы материала (руки от первого лица). */
export function setGloveUniforms(mat, id) {
  const u = mat?.userData?.charUniforms; if (!u) return;
  const g = GLOVES.find(x => x.id === id) || GLOVES[0];
  u.uGlove.value.set(g.style, g.metal || 0, g.rough || 0, 0);
  if (g.style) { u.uGlA.value.copy(linHex(g.a)); u.uGlB.value.copy(linHex(g.b)); u.uGlC.value.copy(linHex(g.c)); }
}

export function hashStr(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

const VERT_DECL = /* glsl */`
#ifndef USE_UV1
attribute vec2 uv1;
#endif
uniform int uHideParts;
varying float vRole;
`;
const VERT_HIDE = /* glsl */`
vRole = floor(clamp(uv1.x * 16.0, 0.0, 15.0));
{ int grp = int(clamp(uv1.y * 16.0, 0.0, 15.0)); if (((uHideParts >> grp) & 1) != 0) transformed = vec3(0.0); }
`;

function patchVertex(sh, u) {
  sh.uniforms.uHideParts = u.uHideParts;
  sh.vertexShader = VERT_DECL + sh.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + VERT_HIDE);
}

/** opts: { seed, bot, camo } — свой материал на каждого бойца (разные цвета, одна программа шейдера). */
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
    uGlove: { value: new THREE.Vector4() }, uGlA: { value: new THREE.Vector3() }, uGlB: { value: new THREE.Vector3() }, uGlC: { value: new THREE.Vector3() },
  };
  const m = src.clone();
  m.userData.charUniforms = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    patchVertex(sh, u);
    sh.fragmentShader = /* glsl */`
uniform vec3 uPal[16]; uniform int uTint; uniform vec3 uSkinTone, uHair; uniform float uVariant, uFlash;
uniform vec4 uGlove; uniform vec3 uGlA, uGlB, uGlC;
varying float vRole;
float ch_hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float ch_noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(ch_hash(i), ch_hash(i+vec2(1,0)), f.x), mix(ch_hash(i+vec2(0,1)), ch_hash(i+vec2(1,1)), f.x), f.y); }
` + sh.fragmentShader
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
  float glOn = 0.0, glPad = 0.0;
  if (role == 2 && uGlove.x > 0.5) {
    // свои перчатки: узор по UV рук, а клетка ткани, швы и накладки берутся из исходной текстуры как рельеф
    glOn = 1.0;
    int gs = int(uGlove.x + 0.5);
    vec2 uv = vMapUv;
    vec3 Lw = vec3(0.2126, 0.7152, 0.0722);
    float L = dot(texture2D(map, uv).rgb, Lw), Lb = dot(textureLod(map, uv, 5.0).rgb, Lw);
    float det = clamp(L / max(Lb, 0.02), 0.55, 1.45);
    glPad = 1.0 - smoothstep(0.06, 0.1, Lb);
    float cuff = max(max(step(uv.y, 0.37) * step(0.27, uv.y) * step(uv.x, 0.28), step(0.2, uv.x) * step(uv.x, 0.29) * step(0.14, uv.y) * step(uv.y, 0.25)),
                     step(0.88, uv.y) * step(0.4, uv.x) * step(uv.x, 0.7));
    float n = ch_noise(uv * 9.0 + 3.1) * 0.65 + ch_noise(uv * 23.0) * 0.35;
    vec3 col = uGlA; float m = 0.0;
    if (gs == 1) { float d = fract((uv.x - uv.y) * 6.0 + n * 0.25); m = smoothstep(0.55, 0.58, d) * (1.0 - smoothstep(0.8, 0.83, d)); }
    else if (gs == 2) { m = smoothstep(0.6, 0.66, sin(uv.y * 55.0 + uv.x * 18.0 + n * 7.0) * 0.5 + 0.5); }
    else if (gs == 3) { m = smoothstep(0.52, 0.56, n); col = mix(uGlA, uGlC, smoothstep(0.66, 0.7, ch_noise(uv * 13.0 + 7.7))); }
    else if (gs == 4) { vec2 g = abs(fract(vec2(uv.x + uv.y, uv.x - uv.y) * 22.0) - 0.5); m = 1.0 - smoothstep(0.035, 0.07, min(g.x, g.y)); }
    else if (gs == 5) { m = 0.0; }
    else if (gs == 6) { vec2 c = floor(uv * 140.0); float w = mod(c.x + c.y, 4.0) < 2.0 ? 1.0 : 0.0; m = w * 0.8; det = 1.0; }
    col = mix(col, uGlB, m);
    col = mix(col, gs == 3 ? uGlB : uGlC, glPad);
    col = mix(col, gs == 1 ? uGlB : uGlA * 0.55 + uGlB * 0.45, cuff);
    diffuseColor.rgb = col * mix(1.0, det, gs == 5 ? 0.3 : 0.42);
  }`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  if (chSkin) metalnessFactor = 0.0;\n  if (glOn > 0.5) metalnessFactor = uGlove.y * (1.0 - glPad);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  if (glOn > 0.5 && uGlove.z > 0.0) roughnessFactor = mix(uGlove.z, 0.8, glPad);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(1.0, 0.15, 0.1) * uFlash;');
  };
  m.customProgramCacheKey = () => 'soldier-v2';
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
