// Процедурные скины оружия: узор считается в шейдере по координатам модели,
// поэтому работает на моделях без UV-развёртки и выглядит одинаково у всех игроков.
import * as THREE from 'three';

export const SKINS = [
  { id: 'default', name: 'Заводской', type: 0, css: 'linear-gradient(135deg,#2b2f33,#14171a)' },
  { id: 'forest', name: 'Лес', type: 1, c: ['#3f4a2a', '#5c6b3a', '#2a2f1e', '#7a7448'], css: 'radial-gradient(circle at 30% 30%,#5c6b3a 25%,transparent 26%),radial-gradient(circle at 70% 60%,#2a2f1e 22%,transparent 23%),#3f4a2a' },
  { id: 'desert', name: 'Пустыня', type: 1, c: ['#c2a878', '#a68a5b', '#e0cba0', '#7d6844'], css: 'radial-gradient(circle at 30% 40%,#a68a5b 25%,transparent 26%),radial-gradient(circle at 75% 65%,#7d6844 20%,transparent 21%),#c2a878' },
  { id: 'arctic', name: 'Арктика', type: 1, c: ['#e8eef2', '#b9c4cc', '#8e9aa3', '#ffffff'], css: 'radial-gradient(circle at 35% 35%,#b9c4cc 25%,transparent 26%),radial-gradient(circle at 70% 70%,#8e9aa3 18%,transparent 19%),#e8eef2' },
  { id: 'urban', name: 'Город', type: 1, c: ['#5a5f66', '#2f3338', '#8b9097', '#1c1e21'], css: 'radial-gradient(circle at 30% 30%,#2f3338 25%,transparent 26%),radial-gradient(circle at 70% 60%,#8b9097 20%,transparent 21%),#5a5f66' },
  { id: 'digital', name: 'Цифра', type: 2, c: ['#4d5a6b', '#2c3440', '#7d8ca0', '#1a1f26'], css: 'conic-gradient(#4d5a6b 25%,#2c3440 0 50%,#7d8ca0 0 75%,#1a1f26 0) 0 0/16px 16px' },
  { id: 'tiger', name: 'Тигр', type: 3, c: ['#e07a1f', '#111111', '#f2a65a', '#111111'], css: 'repeating-linear-gradient(60deg,#e07a1f 0 9px,#111 9px 14px)' },
  { id: 'carbon', name: 'Карбон', type: 4, c: ['#1b1d20', '#2e3237', '#101113', '#3a3f45'], css: 'repeating-linear-gradient(45deg,#1b1d20 0 4px,#2e3237 4px 8px)' },
  { id: 'gold', name: 'Золото', type: 5, c: ['#ffc94a', '#b8860b', '#ffe08a', '#7a5a10'], metal: 1, rough: 0.22, css: 'linear-gradient(135deg,#ffe08a,#c99a2e 45%,#7a5a10)' },
  { id: 'chrome', name: 'Хром', type: 5, c: ['#e6e9ec', '#9aa3ab', '#ffffff', '#5d6670'], metal: 1, rough: 0.06, css: 'linear-gradient(135deg,#fff,#9aa3ab 50%,#4a525a)' },
  { id: 'neon', name: 'Неон', type: 6, c: ['#0a0c14', '#00f0ff', '#ff2bd6', '#151a2c'], css: 'linear-gradient(135deg,#0a0c14 40%,#00f0ff 41% 45%,#0a0c14 46% 70%,#ff2bd6 71% 74%,#0a0c14 75%)' },
  { id: 'dragon', name: 'Дракон', type: 7, c: ['#5a0a0a', '#120404', '#ff3b1f', '#2a0606'], css: 'linear-gradient(135deg,#ff3b1f,#5a0a0a 40%,#120404)' },
  { id: 'galaxy', name: 'Галактика', type: 8, c: ['#0b0620', '#3b1a7a', '#ff5ad8', '#1a4dff'], css: 'radial-gradient(circle at 70% 30%,#ff5ad8 0 3px,transparent 4px),radial-gradient(circle at 30% 70%,#1a4dff,transparent 50%),#0b0620' },
  { id: 'lava', name: 'Лава', type: 9, c: ['#1a0d08', '#ff5a00', '#ffd000', '#2a120a'], css: 'radial-gradient(circle at 40% 50%,#ffd000,#ff5a00 30%,#1a0d08 60%)' },
  { id: 'ice', name: 'Лёд', type: 10, c: ['#bfe8ff', '#5fb4e8', '#ffffff', '#2a6fa0'], rough: 0.12, css: 'linear-gradient(135deg,#fff,#bfe8ff 40%,#5fb4e8 70%,#2a6fa0)' },
  { id: 'redline', name: 'Красная линия', type: 11, c: ['#151515', '#d61f2c', '#e9e9e9', '#0a0a0a'], css: 'linear-gradient(160deg,#151515 55%,#d61f2c 56% 62%,#151515 63%)' },
];
export const SKIN_BY_ID = Object.fromEntries(SKINS.map(s => [s.id, s]));

export const skinTime = { value: 0 };

const NOISE = /* glsl */`
varying vec3 vSkinPos;
uniform float uSkinTime;
uniform vec3 uC0, uC1, uC2, uC3;
uniform float uSkinScale;
float sk_hash(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float sk_noise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(sk_hash(i+vec3(0,0,0)),sk_hash(i+vec3(1,0,0)),f.x),mix(sk_hash(i+vec3(0,1,0)),sk_hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(sk_hash(i+vec3(0,0,1)),sk_hash(i+vec3(1,0,1)),f.x),mix(sk_hash(i+vec3(0,1,1)),sk_hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float sk_fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*sk_noise(p); p*=2.03; a*=0.5; } return s; }
`;

// Возвращает цвет, шероховатость, металличность и свечение для типа узора
const PATTERN = /* glsl */`
  vec3 sp = vSkinPos * uSkinScale;
  vec3 skCol = diffuseColor.rgb; float skRough = -1.0; float skMetal = -1.0; vec3 skEmit = vec3(0.0);
  #if SKIN_TYPE == 1
    float n1 = sk_fbm(sp*1.3), n2 = sk_fbm(sp*1.3+17.0), n3 = sk_fbm(sp*2.1+41.0);
    skCol = uC0; if(n1>0.52) skCol=uC1; if(n2>0.56) skCol=uC2; if(n3>0.62) skCol=uC3; skRough=0.75;
  #elif SKIN_TYPE == 2
    vec3 q = floor(sp*6.0)/6.0; float d1 = sk_fbm(q*1.5), d2 = sk_fbm(q*1.5+9.0);
    skCol = uC0; if(d1>0.5) skCol=uC1; if(d2>0.55) skCol=uC2; if(d1>0.62&&d2<0.45) skCol=uC3; skRough=0.7;
  #elif SKIN_TYPE == 3
    float t = sin(sp.x*5.0 + sk_fbm(sp*1.7)*6.0 + sp.y*1.5);
    skCol = mix(uC0, uC2, sk_noise(sp*3.0)*0.4); if(t>0.55) skCol=uC1; skRough=0.6;
  #elif SKIN_TYPE == 4
    vec2 g = floor(sp.xy*28.0); float w = mod(g.x+g.y,2.0);
    float stripe = fract((w>0.5? sp.x: sp.y)*28.0);
    skCol = mix(uC0, uC1, w) * (0.75+0.35*smoothstep(0.0,0.5,stripe)*smoothstep(1.0,0.5,stripe)); skRough=0.35; skMetal=0.2;
  #elif SKIN_TYPE == 5
    float b = sk_fbm(sp*2.0); skCol = mix(uC1, uC0, 0.55+0.45*b); skRough = METAL_ROUGH; skMetal = 1.0;
  #elif SKIN_TYPE == 6
    skCol = uC0; float l1 = abs(fract(sp.x*1.2 + sp.y*0.6 - uSkinTime*0.25)-0.5); float l2 = abs(fract(sp.x*0.7 - sp.y*1.1 + uSkinTime*0.15)-0.5);
    skEmit = uC1*smoothstep(0.035,0.0,l1)*3.0 + uC2*smoothstep(0.03,0.0,l2)*3.0; skRough=0.35; skMetal=0.6;
  #elif SKIN_TYPE == 7
    float sc = sk_fbm(sp*3.0); vec2 cell = fract(sp.xy*4.0+vec2(0.0, floor(sp.x*4.0)*0.5))-0.5; float scale = smoothstep(0.42,0.5,length(cell));
    skCol = mix(uC0, uC1, sc) * (1.0-0.6*scale); skEmit = uC2*pow(sk_fbm(sp*1.5+uSkinTime*0.2),3.0)*1.6*(1.0-scale); skRough=0.4; skMetal=0.5;
  #elif SKIN_TYPE == 8
    float neb = sk_fbm(sp*1.2+vec3(0,0,uSkinTime*0.05)); skCol = mix(uC0, uC1, neb); skCol = mix(skCol, uC3, smoothstep(0.55,0.8,sk_fbm(sp*2.3+5.0))*0.6);
    float star = step(0.985, sk_hash(floor(sp*40.0))); skEmit = uC2*star*(0.6+0.4*sin(uSkinTime*3.0+sp.x*40.0))*2.5 + skCol*0.15; skRough=0.3; skMetal=0.3;
  #elif SKIN_TYPE == 9
    float cr = sk_fbm(sp*2.2 + vec3(0.0, uSkinTime*0.12, 0.0)); float crack = smoothstep(0.47,0.5,cr)*smoothstep(0.56,0.5,cr);
    skCol = mix(uC0, uC3, sk_noise(sp*5.0)); skEmit = mix(uC1, uC2, crack) * crack * 4.0; skRough=0.85;
  #elif SKIN_TYPE == 10
    float fr = sk_fbm(sp*2.5); skCol = mix(uC3, uC0, fr); skCol = mix(skCol, uC2, smoothstep(0.62,0.75,sk_fbm(sp*6.0))); skRough = 0.12; skMetal = 0.1; skEmit = uC1*0.08;
  #elif SKIN_TYPE == 11
    skCol = uC0; float band = abs(sp.y*1.0 + sp.x*0.25 - 0.35); if(band<0.06) skCol = uC1; if(band<0.015) skCol=uC2; skRough=0.45; skMetal=0.3;
  #endif
`;

const cache = new Map();

// part: 'main' — основная поверхность, 'accent' — тёмные детали, 'glass' — стекло (не красим)
export function makeSkinMaterial(skinId, part, baseColor, envMap) {
  const skin = SKIN_BY_ID[skinId] || SKINS[0];
  const key = skin.id + '|' + part + '|' + (baseColor ? baseColor.getHexString() : '') + '|' + (envMap ? 1 : 0);
  if (cache.has(key)) return cache.get(key);
  let mat;
  if (part === 'glass') {
    mat = new THREE.MeshStandardMaterial({ color: 0x0a1520, roughness: 0.05, metalness: 0.9, envMap, envMapIntensity: 1.2 });
  } else if (skin.type === 0 || part === 'accent' && skin.type !== 5) {
    // заводской вид: усиливаем исходный цвет, иначе модели слишком чёрные
    const c = baseColor ? baseColor.clone() : new THREE.Color(0x222222);
    const hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, hsl.s, Math.min(0.5, hsl.l * 2.2 + 0.035));
    mat = new THREE.MeshStandardMaterial({ color: c, roughness: part === 'accent' ? 0.55 : 0.42, metalness: part === 'accent' ? 0.35 : 0.65, envMap, envMapIntensity: 0.6 });
  } else {
    mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: skin.rough ?? 0.5, metalness: skin.metal ?? 0.2, envMap, envMapIntensity: skin.type === 5 ? 1.4 : 0.6 });
    const cols = skin.c.map(h => new THREE.Color(h));
    const darken = part === 'accent' ? 0.45 : 1;
    const uniforms = {
      uSkinTime: skinTime, uC0: { value: cols[0].multiplyScalar(darken) }, uC1: { value: cols[1].multiplyScalar(darken) },
      uC2: { value: cols[2].multiplyScalar(darken) }, uC3: { value: cols[3].multiplyScalar(darken) }, uSkinScale: { value: 1.0 },
    };
    mat.userData.skinUniforms = uniforms;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.defines = sh.defines || {};
      sh.defines.SKIN_TYPE = skin.type;
      sh.defines.METAL_ROUGH = (skin.rough ?? 0.2).toFixed(3);
      sh.vertexShader = 'varying vec3 vSkinPos;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkinPos = position;');
      sh.fragmentShader = NOISE + sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + PATTERN + '\n diffuseColor.rgb = skCol;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n if(skRough>=0.0) roughnessFactor = skRough;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n if(skMetal>=0.0) metalnessFactor = skMetal;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += skEmit;');
    };
    mat.customProgramCacheKey = () => 'skin' + skin.type + (skin.rough ?? 0.2);
  }
  mat.userData.skinId = skin.id;
  cache.set(key, mat);
  return mat;
}

// Скин поверх текстурированной (реалистичной) модели: узор считается по UV-развёртке,
// а яркость исходной текстуры даёт потёртости и детали; нормали и AO остаются.
const texCache = new Map();
export function makeTexturedSkinMaterial(skinId, src, envMap) {
  const skin = SKIN_BY_ID[skinId] || SKINS[0];
  const key = skin.id + '|' + src.uuid + '|' + (envMap ? 1 : 0);
  if (texCache.has(key)) return texCache.get(key);
  const mat = src.clone();
  mat.envMap = envMap; mat.envMapIntensity = skin.type === 5 ? 1.4 : 0.8;
  if (skin.type !== 0) {
    const cols = skin.c.map(h => new THREE.Color(h));
    const uniforms = {
      uSkinTime: skinTime, uC0: { value: cols[0] }, uC1: { value: cols[1] }, uC2: { value: cols[2] }, uC3: { value: cols[3] }, uSkinScale: { value: 5.0 },
    };
    mat.userData.skinUniforms = uniforms;
    // у моделей без карты цвета (керамбит, стилет) нет vMapUv — узор по координатам модели,
    // иначе шейдер не собирается и нож становится невидимым
    const hasMap = !!src.map;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.defines = sh.defines || {};
      sh.defines.SKIN_TYPE = skin.type;
      sh.defines.METAL_ROUGH = (skin.rough ?? 0.2).toFixed(3);
      if (!hasMap) sh.vertexShader = 'varying vec3 vSkinObj;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSkinObj = position * 7.0;');
      sh.fragmentShader = (hasMap ? '' : 'varying vec3 vSkinObj;\n') + NOISE.replace('varying vec3 vSkinPos;', '') + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
  vec3 vSkinPos = ${hasMap ? 'vec3(vMapUv, 0.37)' : 'vSkinObj'};
  float skLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
` + PATTERN + `
  diffuseColor.rgb = skCol * clamp(0.5 + skLum * 2.6, 0.45, 1.35);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, skRough >= 0.0 ? skRough : 0.55, 0.7);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = skMetal >= 0.0 ? skMetal : metalnessFactor * 0.25;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += skEmit;');
    };
    mat.customProgramCacheKey = () => 'tskin' + skin.type + (skin.rough ?? 0.2) + (hasMap ? 'm' : 'o');
  }
  mat.userData.skinId = skin.id;
  texCache.set(key, mat);
  return mat;
}
