// Процедурные скины оружия: узор считается в шейдере по координатам модели,
// поэтому работает на моделях без UV-развёртки и выглядит одинаково у всех игроков.
import * as THREE from 'three';
import { IS_MOBILE } from './settings.js?v=202612311756';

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
  // --- авторские скины: расписаны под конкретную модель (scripts/skins, картинки в assets/skins) ---
  { id: 'ak-firebird', name: 'Жар-птица', art: 'real/ak', bump: 1.0 },
  { id: 'ak-kintsugi', name: 'Кинцуги', art: 'real/ak', bump: 1.0 },
  { id: 'm4-typhoon', name: 'Тайфун', art: 'real/m4', bump: 0.8 },
  { id: 'm4-circuit', name: 'Микросхема', art: 'real/m4', bump: 1.0, glow: 1.6 },
  { id: 'awp-aurora', name: 'Северное сияние', art: 'real/awp', bump: 0.6, glow: 0.35 },
  { id: 'awp-koi', name: 'Карпы кои', art: 'real/awp', bump: 0.8 },
  { id: 'ak-luna', name: 'Лунная царица', art: 'real/ak', bump: 0.7, full: true },
  { id: 'awp-fjord', name: 'Фьорд', art: 'real/awp', bump: 1.3, full: true },
  { id: 'deagle-scroll', name: 'Золотая вязь', art: 'real/deagle', bump: 1.4 },
  { id: 'deagle-canyon', name: 'Каньон', art: 'real/deagle', bump: 1.2 },
  { id: 'usp-city', name: 'Ночной город', art: 'real/usps', bump: 0.5, glow: 1.5 },
  { id: 'usp-sakura', name: 'Сакура', art: 'real/usps', bump: 0.8 },
  { id: 'm1911-deco', name: 'Ар-деко', art: 'real/pistol', bump: 1.2 },
  { id: 'm1911-malachite', name: 'Малахит', art: 'real/pistol', bump: 0.8 },
  { id: 'mp5-arcade', name: 'Аркада', art: 'real/smg', bump: 0.7 },
  { id: 'mp5-viper', name: 'Гадюка', art: 'real/smg', bump: 1.4 },
  { id: 'm870-khokhloma', name: 'Хохлома', art: 'real/shotgun', bump: 0.6 },
  { id: 'm870-raider', name: 'Рейдер', art: 'real/shotgun', bump: 1.0 },
  { id: 'knife-amber', name: 'Янтарь', only: 'knife', type: 12, c: ['#7a2a04', '#ff9a1f', '#ffe08a', '#2a0d02'], rough: 0.08, css: 'radial-gradient(circle at 35% 35%,#ffe08a,#ff9a1f 35%,#7a2a04 75%,#2a0d02)' },
  { id: 'knife-damask', name: 'Полночный дамаск', only: 'knife', type: 13, c: ['#10131f', '#6f7fd8', '#d9e2f5', '#8a3fb0'], rough: 0.25, css: 'repeating-radial-gradient(ellipse at 20% 120%,#10131f 0 4px,#6f7fd8 5px 6px,#10131f 7px 11px,#8a3fb0 12px 13px)' },
  // --- покрытия ножа-бабочки: клинок и крючок в краске, рукоять остаётся стальной, вставки — глянец цвета inlay (scripts/skins/butterfly.py) ---
  { id: 'bfly-sunset', name: 'Закат', inlay: '#d8195f' },
  { id: 'bfly-ruby', name: 'Рубин', inlay: '#a00418' },
  { id: 'bfly-sapphire', name: 'Сапфир', inlay: '#0b2fc0' },
  { id: 'bfly-emerald', name: 'Изумруд', inlay: '#047a4c' },
  { id: 'bfly-matter', name: 'Тёмная материя', inlay: '#32145c', irid: 0.55 },
  { id: 'bfly-gamma', name: 'Гамма-волна', inlay: '#00f972', lit: 0.36 },
  { id: 'bfly-gamma-st', name: 'Гамма-волна', art0: 'bfly-gamma', inlay: '#00f972', lit: 0.36, st: true },   // со счётчиком убийств на клинке
  { id: 'bfly-liquid', name: 'Лава и лёд', inlay: '#c9210e' },
  { id: 'bfly-tiger', name: 'Тигровый глаз', inlay: '#c47a08' },
  { id: 'bfly-web', name: 'Алая паутина', inlay: '#7d0a10' },
  { id: 'bfly-temper', name: 'Закалка', inlay: '#2b45b8', irid: 0.25 },
  { id: 'bfly-mech', name: 'Механизм', inlay: '#8b929a', knurl: 1 },
  { id: 'knife-saga', name: 'Сага', only: 'knife', type: 14, c: ['#d2a04a', '#17281b', '#8a4a1a', '#2c1407'], css: 'url(assets/skins/knife-saga_t.webp) center/cover' },
];
for (const s of SKINS) if (s.inlay) { s.only = 'knife'; s.model = 'butterfly'; s.type = 0; s.css = `url(assets/skins/${s.id}_t.webp) center/cover`; if (s.st) s.label = 'СтатТрек ' + s.name; }
for (const s of SKINS) if (s.art) { s.type = 0; s.css = `url(assets/skins/${s.id}_t.webp) center/cover`; }
/** Скины, которые подходят оружию: общие + расписанные под его модель (model — 'real/ak' и т.п.). */
export const skinFits = (s, id, model) => (s.art ? s.art === model : s.only ? s.only === id && (!s.model || s.model === (model || 'butterfly')) : true);
export const skinsFor = (id, model) => [...SKINS.filter(s => (s.art || s.only) && skinFits(s, id, model)), ...SKINS.filter(s => !s.art && !s.only)];
export const SKIN_BY_ID = Object.fromEntries(SKINS.map(s => [s.id, s]));
// Редкость скинов — цвета как в CS2; у ножа любой скин «золотой» со звездой.
export const RARITY = {
  stock: { name: 'Заводской', color: '#aeb6c0' }, consumer: { name: 'Ширпотреб', color: '#b0c3d9' }, industrial: { name: 'Промышленное', color: '#5e98d9' },
  milspec: { name: 'Армейское', color: '#5a78ff' }, restricted: { name: 'Запрещённое', color: '#9a63ff' }, classified: { name: 'Засекреченное', color: '#e24cf0' },
  covert: { name: 'Тайное', color: '#f25555' }, st: { name: 'СтатТрек ★', color: '#f07a35' }, knife: { name: 'Нож ★', color: '#e4ae39' },
};
const RAR = {
  consumer: 'forest desert urban arctic', industrial: 'digital carbon', milspec: 'tiger ice m870-raider', restricted: 'redline chrome m4-typhoon deagle-canyon m1911-deco mp5-viper',
  classified: 'neon lava ak-kintsugi m4-circuit awp-aurora usp-sakura m1911-malachite mp5-arcade m870-khokhloma', covert: 'dragon galaxy gold ak-firebird ak-luna awp-fjord awp-koi deagle-scroll usp-city',
};
for (const [r, l] of Object.entries(RAR)) for (const id of l.split(' ')) SKIN_BY_ID[id].rar = r;
/** Редкость скина на этом оружии: { name, color }. */
export const rarityOf = (skin, weapon) => { const s = SKIN_BY_ID[skin]; return RARITY[!s || s.id === 'default' ? 'stock' : s.st ? 'st' : weapon === 'knife' ? 'knife' : s.rar || 'milspec']; };
/** Случайный скин для бота: через раз — авторский для этой модели. */
export function randomSkin(id, model) {
  const own = SKINS.filter(s => (s.art || s.only) && skinFits(s, id, model)), any = SKINS.filter(s => !s.art && !s.only);
  const from = own.length && Math.random() < 0.5 ? own : any;
  return from[(Math.random() * from.length) | 0].id;
}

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
  #elif SKIN_TYPE == 12
    // янтарь: глубина (узор «под» поверхностью смещён взглядом), прожилки мёда, пузырьки и золотые искры
    vec3 vd = normalize(vViewPosition); vec3 dp = sp * 0.9 + vd * 0.10;
    float am = sk_fbm(dp*1.6 + 2.0*sk_fbm(dp*0.9)); float vein = abs(sk_fbm(dp*2.3+7.0)-0.5);
    skCol = mix(uC3, uC0, smoothstep(0.25,0.45,am)); skCol = mix(skCol, uC1, smoothstep(0.42,0.62,am)); skCol = mix(skCol, uC2, smoothstep(0.045,0.0,vein)*0.75);
    vec3 bq = dp*9.0; vec3 bi = floor(bq); float bh = sk_hash(bi); float bub = step(0.965,bh)*smoothstep(0.30,0.22,length(fract(bq)-0.5)); skCol = mix(skCol, uC2, bub*0.6);
    float spk = step(0.988, sk_hash(floor(sp*55.0))); skCol += uC2*spk*0.5;
    skEmit = skCol * (0.10 + 0.22*smoothstep(0.45,0.65,am)); skRough = 0.09; skMetal = 0.15;
  #elif SKIN_TYPE == 13
    // дамаск: слоистая сталь волнами, протравленные слои темнее; цвет побежалости вдоль клинка
    float wv = sk_fbm(sp*vec3(0.8,1.3,0.8))*9.0 + sp.y*5.0 + sin(sp.x*2.2)*0.8; float lay = 0.5+0.5*sin(wv*6.2831);
    float ln = smoothstep(0.35,0.75,lay); float hue = 0.5+0.5*sin(sp.x*1.3 + sk_noise(sp*1.1)*2.5);
    vec3 heat = mix(uC1, uC3, hue); skCol = mix(uC0, mix(heat, uC2, 0.35*lay), ln); skRough = mix(0.5, 0.2, ln); skMetal = 1.0;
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
      uC2: { value: cols[2].multiplyScalar(darken) }, uC3: { value: cols[3].multiplyScalar(darken) }, uSkinScale: { value: skin.only ? 2.4 : 1.0 },   // у ножей узор мельче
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
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += skEmit;')
        .replace('#include <opaque_fragment>', (skin.type < 5 || skin.type === 10 || skin.type === 12 ? SOFT_LIGHT : '') + '#include <opaque_fragment>');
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
  if (skin.type === 0 && src.userData.steel) { mat.color.fromArray(src.userData.steel); mat.envMapIntensity = 0.7; }   // Desert Eagle: заводская сталь темнее, как в CS2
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
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += skEmit;')
        .replace('#include <opaque_fragment>', (skin.type < 5 || skin.type === 10 || skin.type === 12 ? SOFT_LIGHT : '') + '#include <opaque_fragment>');
    };
    mat.customProgramCacheKey = () => 'tskin' + skin.type + (skin.rough ?? 0.2) + (hasMap ? 'm' : 'o');
  }
  mat.userData.skinId = skin.id;
  texCache.set(key, mat);
  return mat;
}

// ---------- «Сага» (только ножи): золотой клинок с плетёнкой вдоль лезвия, тёмно-зелёная рукоять, накладки под янтарное дерево ----------
// Своим моделям положение на спуске (0 — кромка, 1 — линия спусков) записано в uv1; для остальных ножей карта считается здесь
// из guide: edge — кромка, grind — верх узора, handle — контур рукояти (мм в плоскости ножа, от острия).
const guides = new Map();
function guideTexture(id, g) {
  if (guides.has(id)) return guides.get(id);
  const W = 512, H = 160, xs = [...g.edge, ...g.grind, ...g.handle].map(p => p[0]), ys = [...g.edge, ...g.grind, ...g.handle].map(p => p[1]);
  const x0 = Math.min(...xs) - 4, x1 = Math.max(...xs) + 4, y0 = Math.min(...ys) - 4, y1 = Math.max(...ys) + 4, d = new Float32Array(W * H * 4);
  const near = (P, x, y) => { let b = 1e9, bs = 0, s = 0; for (let i = 0; i + 1 < P.length; i++) { const [ax, ay] = P[i], ex = P[i + 1][0] - ax, ey = P[i + 1][1] - ay, l = Math.hypot(ex, ey), t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (l * l))), q = Math.hypot(x - ax - ex * t, y - ay - ey * t); if (q < b) { b = q; bs = s + l * t; } s += l; } return [b, bs]; };
  const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  const band = [...g.edge, ...[...g.grind].reverse()];
  for (let j = 0, o = 0; j < H; j++) for (let i = 0; i < W; i++, o += 4) {
    const x = x0 + (i + 0.5) / W * (x1 - x0), y = y0 + (j + 0.5) / H * (y1 - y0), [e, s] = near(g.edge, x, y), [q] = near(g.grind, x, y);
    d[o] = inside(g.handle, x, y) ? 1 : 0; d[o + 1] = inside(band, x, y) ? e / (e + q + 1e-6) : e < 1.2 && e < q ? 0 : 1 + Math.min(q, 8) / 8; d[o + 2] = (g.arc ? s : x) / 1000; d[o + 3] = 1;
  }
  const half = new Uint16Array(d.length); for (let i = 0; i < d.length; i++) half[i] = THREE.DataUtils.toHalfFloat(d[i]);
  const t = new THREE.DataTexture(half, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  const r = { t, box: new THREE.Vector4(x0 / 1000, y0 / 1000, 1000 / (x1 - x0), 1000 / (y1 - y0)) }; guides.set(id, r); return r;
}
let knotTex = null;
const sagaMats = new Map();
/** Материал «Саги» для детали ножа: knife — { id, guide, own }, m — матрица детали в плоскость ножа (для чужих моделей). */
export function makeSagaMaterial(mesh, envMap, knife, m) {
  const src = mesh.material, key = [knife.id, mesh.geometry.uuid, src.uuid, envMap ? 1 : 0].join('|');
  if (sagaMats.has(key)) return sagaMats.get(key);
  if (!knotTex) { knotTex = new THREE.TextureLoader().load('assets/skins/knot.webp' + (VER !== 'dev' ? '?v=' + VER : '')); knotTex.wrapS = THREE.RepeatWrapping; knotTex.anisotropy = 8; }
  const own = !!knife.own, mat = own ? src.clone() : new THREE.MeshStandardMaterial({ normalMap: src.normalMap, normalScale: src.normalScale?.clone(), aoMap: src.aoMap, map: src.map, side: src.side });
  mat.name = src.name; mat.color.set(0xffffff); mat.metalness = mat.roughness = 1; mat.envMap = envMap; mat.envMapIntensity = 0.95;
  const c = SKIN_BY_ID['knife-saga'].c.map(h => new THREE.Color(h)), role = src.name === 'Blade' ? 0 : /^(Inlay|Cord)$/.test(src.name) ? 2 : 1;
  const g = own ? null : guideTexture(knife.id, knife.guide);
  const uniforms = { uKnot: { value: knotTex }, uC0: { value: c[0] }, uC1: { value: c[1] }, uC2: { value: c[2] }, uC3: { value: c[3] }, uKM: { value: m || new THREE.Matrix4() }, uGuide: { value: g?.t || null }, uGBox: { value: g?.box || new THREE.Vector4() } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms); sh.defines = { ...(sh.defines || {}), KROLE: role, ...(own ? { KOWN: 1 } : {}) };
    sh.vertexShader = 'uniform mat4 uKM; varying vec3 vKP; varying float vKQ;\n#ifdef KOWN\n attribute vec2 uv1;\n#endif\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vKP = (uKM * vec4(position, 1.0)).xyz; vKQ = 0.0;
  #ifdef KOWN
    vKQ = uv1.x * 3.0 - 1.0;
  #endif`);
    sh.fragmentShader = 'uniform sampler2D uKnot, uGuide; uniform vec4 uGBox; varying vec3 vKP; varying float vKQ;\n' + NOISE.replace('varying vec3 vSkinPos;', '').replace('uniform float uSkinTime;', '').replace('uniform float uSkinScale;', '') + `
vec3 kBump(vec3 pos, vec3 n, vec2 dH, float fd){ vec3 sx = dFdx(pos), sy = dFdy(pos), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1) * fd; vec3 g = sign(det) * (dH.x * r1 + dH.y * r2); return normalize(abs(det) * n - g); }
` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  float kRole = float(KROLE), kQ = vKQ, kS = vKP.x; vec3 kP = vKP * 100.0;
  #ifndef KOWN
    { vec4 gd = texture2D(uGuide, (vKP.xy - uGBox.xy) * uGBox.zw); kRole = step(0.5, gd.r); kQ = gd.g; kS = gd.b; }
  #endif
  vec2 kT = vec2(kS / 0.021, clamp((kQ - 0.13) / 0.80, 0.0, 1.0)); vec4 kn = texture2D(uKnot, kT, ${IS_MOBILE ? '0.0' : '-0.8'}); vec2 kDH = vec2(0.0);   // на телефоне — без завышения резкости: иначе плетёнка рябит
  float kAA = max(fwidth(kQ), 0.004), kBand = smoothstep(0.12 - kAA, 0.12 + kAA, kQ) * (1.0 - smoothstep(0.94 - kAA, 0.94 + kAA, kQ));
  float kLine = smoothstep(0.022 + kAA, 0.022, abs(kQ - 0.10)) + smoothstep(0.022 + kAA, 0.022, abs(kQ - 0.965));   // канавки по краям полосы
  float kN = sk_fbm(kP * vec3(0.5, 1.2, 1.0)), kFw = 1.0 - smoothstep(0.15, 0.5, fwidth(kP.x * 70.0)), kF = mix(0.5, sk_noise(kP * vec3(70.0, 2.0, 3.0)), kFw), kF2 = sk_noise(kP * vec3(11.0, 0.7, 1.0));   // kF, kF2 — шлифовка поперёк клинка: мелкая (на телефоне гаснет) и широкая
  float kG = max(kQ - 1.0, 0.0) * 8.0;   // мм от линии спусков к обуху
  vec3 kC; float kR, kM;
  float kSrc = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  if (kRole < 0.5) {
    vec3 gold = uC0 * (0.94 + 0.12 * kN) * (0.93 + 0.14 * kF) * (0.94 + 0.12 * kF2); gold = mix(gold, gold * vec3(0.80, 0.70, 0.52), smoothstep(0.5, 6.5, kG) * 0.55);   // к обуху — темнее и теплее
    vec3 strand = mix(gold, vec3(1.0, 0.82, 0.46), 0.6 * kn.r), deep = mix(uC3, uC0, 0.05); float kEng = (1.0 - smoothstep(0.10, 0.10 + 0.10 + fwidth(kG), abs(kG - 0.95))) * step(0.001, kG);   // гравированная линия вдоль спусков
    kC = mix(gold, mix(deep, strand, kn.g), kBand); kC = mix(kC, uC3, clamp(kLine, 0.0, 1.0) * 0.75); kC = mix(kC, uC3, kEng * 0.7);
    kC = mix(kC, vec3(1.0, 0.93, 0.76), 1.0 - smoothstep(0.03, 0.08, max(kQ, 0.0)));                       // подвод кромки светлее
    kR = mix(0.20 + 0.07 * kN + 0.10 * kF2 + 0.06 * kF, mix(0.62, 0.24, kn.g), kBand); kR = mix(kR, 0.12, 1.0 - smoothstep(0.03, 0.08, max(kQ, 0.0))); kM = mix(1.0, mix(0.75, 1.0, kn.g), kBand); kDH = (vec2(texture2D(uKnot, kT + dFdx(kT)).r, texture2D(uKnot, kT + dFdy(kT)).r) - texture2D(uKnot, kT).r) * kBand * ${IS_MOBILE ? '0.0' : '0.00032'};
  } else if (kRole < 1.5) {
    float sp = sk_fbm(kP * 3.0 + 9.0); kC = uC1 * (0.86 + 0.28 * kN);
    kR = 0.44 + 0.16 * (sp - 0.5); kM = 0.25;
    #ifdef KOWN
      float wr = texture2D(metalnessMap, vMetalnessMapUv).b; wr = smoothstep(0.80, 0.98, wr); kC = mix(kC, uC0 * (0.80 + 0.22 * kF2) * clamp(0.35 + kSrc * 2.6, 0.45, 1.08), wr); kR = mix(kR, 0.24 + 0.10 * kF2, wr); kM = mix(kM, 1.0, wr);   // стёртые рёбра и больстеры — латунь
    #else
      kC *= clamp(0.55 + kSrc * 4.0, 0.6, 1.25);
    #endif
  } else {
    float w1 = sk_fbm(kP * vec3(0.55, 1.6, 0.8) + 3.0), w2 = sin((kP.y * 2.6 + w1 * 13.0 + kP.x * 0.35) * 2.4) * 0.5 + 0.5, vn = smoothstep(0.05, 0.0, abs(sk_fbm(kP * vec3(0.9, 2.2, 1.0)) - 0.47));
    kC = mix(uC2 * 0.55, uC2 * 1.25, 0.25 + 0.55 * w2 * kN * 1.6); kC = mix(kC, uC3, vn * 0.35); kR = 0.24 + 0.14 * w1; kM = 0.0;   // лакированное дерево
    #ifdef KOWN
      kC *= clamp(0.45 + kSrc * 4.5, 0.45, 1.15);
    #endif
  }
  diffuseColor.rgb = kC;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kM;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = kBump(-vViewPosition, normal, kDH, faceDirection);')
      .replace('#include <opaque_fragment>', SOFT_LIGHT + '#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'saga4' + role + (own ? 'o' : 'g');
  mat.userData.skinId = 'knife-saga'; sagaMats.set(key, mat); return mat;
}

// ---------- покрытия ножа-бабочки ----------
// какую часть клинка занимает картинка, метры в координатах модели [x0, y0, ширина, высота]
const FINISH_BOX = [-0.015, -0.0245, 0.138, 0.042];
const finishMats = new Map();
/** Материал детали ножа-бабочки с покрытием: Blade — рисунок (кромка голая), Inlay — цветной глянец. Для остальных деталей — null. */
export function makeFinishMaterial(skinId, src, envMap, half, st = null) {
  const blade = src.name === 'Blade', skin = SKIN_BY_ID[skinId]; if (!blade && src.name !== 'Inlay') return null;
  if (!skin.st || !blade) st = null; else if (st === null) st = 0;
  const key = [skinId, src.uuid, envMap ? 1 : 0, half ? 1 : 0, st ?? ''].join('|'); if (finishMats.has(key)) return finishMats.get(key);
  const mat = src.clone(); mat.envMap = envMap; mat.envMapIntensity = blade ? 1.15 : 1.0; if (!blade) mat.normalScale.multiplyScalar(0.25);
  const uniforms = { uFin: { value: blade ? finishTexture(skin.art0 || skinId, half) : null }, uCnt: { value: st === null ? null : countTexture(st) }, uLit: { value: skin.lit || 0 }, uBox: { value: new THREE.Vector4(...FINISH_BOX) }, uInlay: { value: new THREE.Color(skin.inlay) }, uIrid: { value: skin.irid || 0 } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms); sh.defines = { ...(sh.defines || {}), ...(blade ? { FBLADE: 1 } : {}), ...(skin.knurl ? { FKNURL: 1 } : {}), ...(st === null ? {} : { FSTAT: 1 }) };
    sh.vertexShader = 'varying vec3 vFP; varying float vFQ;\n#ifdef FBLADE\n attribute vec2 uv1;\n#endif\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vFP = position; vFQ = 0.0;
  #ifdef FBLADE
    vFQ = uv1.x * 3.0 - 1.0;
  #endif`);
    sh.fragmentShader = 'uniform sampler2D uFin, uCnt; uniform float uLit; uniform vec4 uBox; uniform vec3 uInlay; uniform float uIrid; varying vec3 vFP; varying float vFQ;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  const vec3 LW = vec3(0.2126, 0.7152, 0.0722); float fR, fM; vec3 fE = vec3(0.0);
  float fNV = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
  #ifdef FBLADE
    vec4 fa = texture2D(uFin, (vFP.xy - uBox.xy) / uBox.zw);
    float fd = (dot(diffuseColor.rgb, LW) + 0.03) / (dot(texture2D(map, vMapUv, 5.0).rgb, LW) + 0.03);   // шлифовка и царапины самой стали
    vec3 fc = fa.rgb * clamp(mix(1.0, fd, 0.45), 0.6, 1.3);
    float fs = vFP.x * 26.0 + vFP.y * 40.0 + (1.0 - fNV) * 5.0; vec3 fi = 0.5 + 0.5 * cos(fs + vec3(0.0, 2.1, 4.2));   // перелив при повороте
    fc = mix(fc, fc * (0.55 + 1.3 * fi) + fi * 0.035, uIrid);
    float fw = max(fwidth(vFQ), 0.004), bare = 1.0 - smoothstep(0.045 - fw, 0.045 + fw, vFQ);                 // заточенная кромка — без краски
    diffuseColor.rgb = mix(fc, vec3(0.80, 0.82, 0.85), bare); fR = mix(mix(0.62, 0.24, smoothstep(0.4, 1.0, fa.a)), 0.16, bare); fM = mix(mix(0.55, 0.92, fa.a), 1.0, bare); fE = fc * (0.05 + uLit * 0.8) * (1.0 - bare);
    #ifdef FSTAT
      // число убийств выбито на спуске у рукояти, с той стороны, что видна в руке
      vec2 cq = 1.0 - (vFP.xy - vec2(0.0262, -0.0052)) / vec2(0.0312, 0.0078);   // перевёрнуто: нож в руке лежит кромкой вверх
      float cin = step(0.0, vFP.z) * step(0.0, min(cq.x, cq.y)) * step(max(cq.x, cq.y), 1.0), ce = texture2D(uCnt, cq).r * cin, cs = max(texture2D(uCnt, cq + vec2(0.0, 0.055)).r, texture2D(uCnt, cq + vec2(-0.014, 0.0)).r) * cin * (1.0 - ce);
      diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.95), cs * 0.75), vec3(0.012, 0.022, 0.034), ce); fR = mix(fR, 0.55, ce); fM = mix(fM, 0.2, ce); fE *= 1.0 - ce;
    #endif
  #else
    #ifdef FKNURL
      vec2 kq = vec2(vFP.x + vFP.y, vFP.x - vFP.y) * 900.0, ka = abs(fract(kq) - 0.5); float kf = clamp(1.4 - 1.6 * max(fwidth(kq.x), fwidth(kq.y)), 0.0, 1.0), kn = mix(0.45, smoothstep(0.10, 0.34, min(ka.x, ka.y)), kf);
      diffuseColor.rgb = uInlay * mix(1.0, 0.22, kn); fR = 0.34; fM = 0.95;                                      // насечка ромбом
    #else
      diffuseColor.rgb = uInlay * (0.55 + 0.75 * pow(1.0 - fNV, 1.5)); fR = 0.15; fM = 0.62; fE = uInlay * (0.03 + uLit);
    #endif
  #endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fM;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += fE;')
      // яркий блик не должен стирать рисунок: ограничиваем не цвет, а во сколько раз свет сделал краску ярче; поверх — слабый белый отблеск
      .replace('#include <opaque_fragment>', `{ vec3 lc = outgoingLight - totalEmissiveRadiance; float base = dot(diffuseColor.rgb, LW) + 0.012, k = dot(lc, LW) / base, o = max(k - 0.8, 0.0), k2 = k - o + o / (1.0 + o / 0.75);
    outgoingLight = totalEmissiveRadiance + mix(lc, diffuseColor.rgb * dot(lc, LW) / base, 0.6 * smoothstep(1.0, 3.0, k)) * k2 / max(k, 1e-4) + 0.10 * smoothstep(3.0, 30.0, k); }
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'finish3' + (blade ? st === null ? 'b' : 's' : 'i') + (skin.knurl || 0);
  mat.userData.skinId = skinId; finishMats.set(key, mat); return mat;
}
// счётчик: своя цифра меняется на ходу ('me'), у чужих ножей — та, что пришла с их набором
const countTex = new Map();
const DIGITS = { 0: '0,0 1,0 1,2 0,2 0,0', 1: '.25,.35 .6,0 .6,2', 2: '0,0 1,0 1,.95 0,1.05 0,2 1,2', 3: '0,0 1,0 .45,.9 1,1.1 1,2 0,2', 4: '.65,2 .65,0 0,1.35 1,1.35', 5: '1,0 0,0 0,.95 1,.95 1,2 0,2', 6: '1,0 0,.5 0,2 1,2 1,1 0,1', 7: '0,0 1,0 .35,2', 8: '0,1 0,0 1,0 1,1 0,1 0,2 1,2 1,1', 9: '1,1 0,1 0,0 1,0 1,1.5 0,2' };
function drawCount(t, n) {
  const c = t.image, x = c.getContext('2d'), s = String(n); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = '#fff'; x.lineWidth = 9; x.lineJoin = 'miter'; x.lineCap = 'butt'; const w = 27, h = 38, step = Math.min(42, 232 / s.length), k = Math.min(1, step / 42), x0 = 246 - (s.length - 1) * step - w * k;   // последняя цифра — у рукояти
  [...s].forEach((d, i) => { x.beginPath(); DIGITS[d].split(' ').forEach((p, j) => { const [a, b] = p.split(',').map(Number); x[j ? 'lineTo' : 'moveTo'](x0 + i * step + a * w * k, 13 + b * h / 2); }); x.stroke(); });
  t.needsUpdate = true;
}
function countTexture(n) {
  if (!countTex.has(n)) { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const t = new THREE.CanvasTexture(c); t.anisotropy = 8; countTex.set(n, t); drawCount(t, n === 'me' ? myCount : n); }
  return countTex.get(n);
}
let myCount = 0;
/** Число убийств на своём ноже. */
export function setStatCount(n) { if (n === myCount) return; myCount = n; if (countTex.has('me')) drawCount(countTex.get('me'), n); }
const finishTex = new Map();
function finishTexture(id, half) {
  const k = id + (half ? '|h' : ''); if (!finishTex.has(k)) finishTex.set(k, artTexture(`assets/skins/${id}.webp`, true, half)); return finishTex.get(k);
}

// ---------- авторские скины: рисунок проецируется на модель сбоку ----------
// <id>.webp — цвет (альфа: где нанесена краска), <id>_m.webp — R шероховатость (0 — светится), G металл, B рельеф.
// Пока картинки грузятся (или не загрузились), виден заводской вид.
const VER = document.querySelector('meta[name=arena-ver]')?.content || 'dev';
const artCache = new Map();
function artTexture(url, srgb, half) {
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = half ? 2 : 8;
  const im = new Image();
  im.onload = () => {
    const k = half ? 0.5 : 1, cv = document.createElement('canvas'); cv.width = im.width * k; cv.height = im.height * k;
    cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
    t.dispose(); t.image = cv; t.needsUpdate = true;
  };
  im.src = url + (VER !== 'dev' ? '?v=' + VER : '');
  return t;
}
/** Текстуры скина; half — вдвое меньше (оружие в руках других игроков). */
export function artTextures(id, half = false) {
  const k = id + (half ? '|h' : '');
  if (!artCache.has(k)) artCache.set(k, { art: artTexture(`assets/skins/${id}.webp`, true, half), mask: artTexture(`assets/skins/${id}_m.webp`, false, half) });
  return artCache.get(k);
}
/** Освобождает видеопамять полноразмерных росписей, кроме keep (картинка остаётся и при показе загрузится снова). */
export function trimArt(keep) {
  for (const [k, t] of artCache) if (!k.endsWith('|h') && !keep.includes(k)) { t.art.dispose(); t.mask.dispose(); }
}
// мелкие механические детали и прицел остаются заводскими
const NO_ART = /^(Trigger|Hammer|Rounds?|MagRounds|BoltCarrier|Bolt|ChargingHandle|MagRelease|Selector|Safety|Barrel|RearSight|OpticRail|SlideCatch|SlideStop|BoltStop|SightGlow|Glass)(_\d+)?$/;
const ART_MATS = { 'real/awp': /^Weapon\.00[58]$/ };
// какую часть модели занимает рисунок, метры [x0, y0, x1, y1] в координатах модели (+X — дуло): ствол не красится — весь размер картинки идёт на роспись
export const ART_BOX = {
  'real/ak': [-0.4514, -0.2417, 0.184, 0.0062], 'real/m4': [-0.2481, -0.2509, 0.366, 0.0052], 'real/awp': [-0.2095, -0.1885, 0.4475, -0.0505],
  'real/deagle': [-0.0521, -0.1514, 0.2179, 0.0023], 'real/usps': [-0.026, -0.145, 0.3278, 0.0022], 'real/pistol': [-0.0392, -0.1486, 0.1784, 0],
  'real/smg': [-0.4106, -0.2851, 0.235, -0.011], 'real/shotgun': [-0.3852, -0.2038, 0.42, 0],
};
// скины с full: true красят оружие целиком (ствол, прицел, магазин…), рисунок занимает больший прямоугольник.
// Детали, которые сбоку закрывают друг друга, берут рисунок из свободного места: off — сдвиг в долях картинки;
// up: 1 — рисунок продолжается через верх (над боком должно быть нарисовано продолжение), иначе отражается;
// cyl — круглая деталь: рисунок наматывается вокруг оси [высота оси, где в картинке середина (доля), половина высоты полосы (доля), предельный радиус].
const FULL = {
  'real/ak': { box: [-0.4514, -0.2417, 0.4295, 0.0062], up: 1, skip: /^Cartridge$/, parts: { OpticRail: { off: [1470 / 4096, 0] } } },
  'real/awp': { box: [-0.2583, -0.1885, 0.9225, 0.0345], skip: /^(Lens|Weapon\.002)$/, parts: {
  Scope: { cyl: [0, 1 - 120 / 774, 97 / 774, 0.0285] }, Weapon: { cyl: [-0.0535, 1 - 680 / 774, 60 / 774, 1], off: [2425 / 4096, 0] }, 'Weapon.001': { off: [0, 400 / 774] }, 'Weapon.008': { off: [700 / 4096, 470 / 774] }, 'Weapon.006': { off: [-2400 / 4096, 225 / 774], wrap: 0.25 }, 'Weapon.007': { off: [-2100 / 4096, 200 / 774] } } } };
// Светлая краска под ярким солнцем не должна «гореть» и давать ореол: яркость выше 0.4 плавно сжимается к 0.8 (свечение неона не трогаем).
const SOFT_LIGHT = `{ vec3 lc = outgoingLight - totalEmissiveRadiance; float lm = max(lc.r, max(lc.g, lc.b)), ov = max(lm - 0.4, 0.0);
    outgoingLight = totalEmissiveRadiance + lc * ((lm - ov + ov / (1.0 + ov / 0.4)) / max(lm, 1e-4)); }\n`;
const artMats = new Map();
/** Материал росписи для детали mesh модели name или null, если деталь не красится. */
export function makeArtMaterial(skinId, name, mesh, envMap, half) {
  const skin = SKIN_BY_ID[skinId], src = mesh.material;
  const full = skin.full && FULL[name], part = full?.parts[mesh.name] || full?.parts[src.name] || {};
  if (full ? full.skip.test(src.name) : NO_ART.test(mesh.name) || !(ART_MATS[name] || /^(Weapon|Cover)(\.\d+)?$/).test(src.name)) return null;
  const key = [skinId, mesh.uuid, envMap ? 1 : 0, half ? 1 : 0].join('|');
  if (artMats.has(key)) return artMats.get(key);
  const [x0, y0, x1, y1] = full ? full.box : ART_BOX[name], L = x1 - x0, H = y1 - y0, tx = artTextures(skinId, half);
  // положение вершины в модели -> координаты рисунка: дуло слева, приклад справа
  const m = new THREE.Matrix4().set(-1 / L, 0, 0, x1 / L, 0, 1 / H, 0, -y0 / H, 0, 0, 1, 0, 0, 0, 0, 1).multiply(mesh.matrixWorld);
  // поперёк модели: середина и половина толщины детали — чтобы завернуть рисунок с бока на верх, низ и торцы
  const bb = (mesh.geometry.boundingBox || (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox)).clone().applyMatrix4(mesh.matrixWorld);
  const wrap = new THREE.Vector4((bb.min.z + bb.max.z) / 2, (bb.max.z - bb.min.z) / 2, (part.wrap ?? 1) / L, (part.wrap ?? 1) / H);
  const mat = src.clone(); mat.envMap = envMap; mat.envMapIntensity = 0.9;
  const uniforms = { uArt: { value: tx.art }, uArtM: { value: tx.mask }, uArtMat: { value: m }, uArtRot: { value: new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld) }, uArtWrap: { value: wrap }, uArtBump: { value: skin.bump ?? 1 }, uArtGlow: { value: skin.glow ?? 0 },
    uArtUp: { value: full?.up ?? -1 }, uArtOff: { value: new THREE.Vector2(...(part.off || [0, 0])) }, uArtCyl: { value: new THREE.Vector4(...(part.cyl || [0, 0, 0, 0])) }, uArtBox: { value: new THREE.Vector2(H, y0) } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = 'uniform mat4 uArtMat; uniform mat3 uArtRot;\nvarying vec3 vArtP, vArtN; varying float vArtZ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vArtP = (uArtMat * vec4(position, 1.0)).xyz; vArtZ = vArtP.z; vArtN = uArtRot * normal;');
    sh.fragmentShader = `uniform sampler2D uArt, uArtM; uniform float uArtBump, uArtGlow, uArtUp; uniform vec4 uArtWrap, uArtCyl; uniform vec2 uArtOff, uArtBox; varying vec3 vArtP, vArtN; varying float vArtZ;
vec3 artBump(vec3 pos, vec3 n, vec2 dH, float fd){ vec3 sx = normalize(dFdx(pos)), sy = normalize(dFdy(pos)); vec3 r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1) * fd; vec3 g = sign(det) * (dH.x * r1 + dH.y * r2); return normalize(abs(det) * n - g); }
` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  vec3 artN = normalize(vArtN);
  // на гранях, смотрящих вверх/вниз и вперёд/назад, проекция сбоку дала бы полосы: продолжаем рисунок от края бока к середине
  vec2 artW = smoothstep(vec2(0.6), vec2(0.85), abs(artN.yx)) * sign(artN.yx) * max(0.0, uArtWrap.y - abs(vArtZ - uArtWrap.x));
  vec2 vArt = vArtP.xy + vec2(artW.y * uArtWrap.z, artW.x * (artW.x > 0.0 ? uArtUp : -1.0) * uArtWrap.w);
  vArt += uArtOff;
  vec2 artQ = vec2(vArtP.y * uArtBox.x + uArtBox.y - uArtCyl.x, abs(vArtZ));   // круглые детали: угол вокруг оси вместо высоты
  if (uArtCyl.z > 0.0 && length(artQ) < uArtCyl.w) vArt = vec2(uArtOff.x > 0.0 ? min(vArtP.x, uArtOff.x) : vArtP.x, uArtCyl.y + atan(artQ.x, artQ.y) * 0.63662 * uArtCyl.z);
  vec4 artC = texture2D(uArt, vArt); artC.a *= texture2D(uArt, vArtP.xy + uArtOff).a; vec3 artM = texture2D(uArtM, vArt).rgb;
  artC.a *= step(0.0, vArt.x) * step(vArt.x, 1.0);
  const vec3 LW = vec3(0.2126, 0.7152, 0.0722);
  float artL = dot(diffuseColor.rgb, LW), artB = dot(texture2D(map, vMapUv, 5.0).rgb, LW);
  float artD = (artL + 0.02) / (artB + 0.02);                         // мелкие детали и потёртости исходной текстуры
  float artK = artC.a * (1.0 - 0.75 * smoothstep(1.9, 3.2, artD));   // на сколах краски нет
  float artG = uArtGlow * artK * (1.0 - smoothstep(0.02, 0.10, artM.r));
  diffuseColor.rgb = mix(diffuseColor.rgb, artC.rgb * clamp(mix(1.0, artD, 0.55), 0.5, 1.25), artK);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, clamp(max(artM.r, 0.1) + (roughnessFactor - 0.5) * 0.18, 0.08, 1.0), artK);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = mix(metalnessFactor, artM.g, artK);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec2 ax = dFdx(vArt), ay = dFdy(vArt); float h0 = artM.b;
    vec2 dH = vec2(texture2D(uArtM, vArt + ax).b - h0, texture2D(uArtM, vArt + ay).b - h0) * uArtBump * artK;
    normal = artBump(-vViewPosition, normal, dH, faceDirection); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += artC.rgb * artG;')
      .replace('#include <opaque_fragment>', SOFT_LIGHT + '#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'art';
  mat.userData.skinId = skinId;
  artMats.set(key, mat);
  return mat;
}
