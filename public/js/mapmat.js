// Материалы карт: фотографические текстуры + заранее просчитанный свет (scripts/maps/bake.py).
// Свет карты лежит в двух картинках: доля видимого солнца и рассеянный свет; у мелких деталей — прямо в вершинах.
import * as THREE from 'three';
import { loadTexture } from './assets.js?v=202701010755';
import { REV } from './maps/rev.js?v=202701010755';

const DIR = 'assets/maps/tex/';
// r — шероховатость, n — сила рельефа, two — двусторонний, flat — без повтора плитки, plain — без текстур
export const SPEC = {
  plasterA: { r: 0.94, wall: 'rubble' }, plasterB: { r: 0.94, wall: 'rubble' }, plasterC: { r: 0.96, wall: 'rubble' }, ash: { r: 0.92 }, trim: { r: 0.9 }, rubble: { r: 0.94 },
  pave: { r: 0.86, ground: 'sand' }, sand: { r: 0.97 }, wood: { r: 0.8 }, beam: { r: 0.85 }, crate: { r: 0.82 }, shutG: { r: 0.72 }, shutB: { r: 0.72 }, gate: { r: 0.74 }, gateW: { r: 0.8 },
  sack: { r: 1 }, bark: { r: 0.95 }, metal: { r: 0.62, m: 0.25 }, fabric: { r: 0.95, two: true }, rug: { r: 1, flat: true, bias: -1, nn: 'sack' }, sign: { r: 0.9, flat: true, alpha: true, bias: -2, nn: null },
  conc: { r: 0.88 }, concD: { r: 0.85 }, floor: { r: 0.7 }, plate: { r: 0.55, m: 0.55 }, sheet: { r: 0.5, m: 0.2 }, sheetG: { r: 0.5, m: 0.2 }, ply: { r: 0.8 }, steelB: { r: 0.5, m: 0.25 }, rubber: { r: 0.85 },
  props: { r: 0.72, flat: true, props: true }, plain: { plain: true, r: 0.8 }, leafy: { plain: true, r: 0.7, two: true }, cloth: { plain: true, r: 1, two: true }, flat: { plain: true, r: 0.75, two: true }, glow: { glow: true, plain: true }, dark: { plain: true, r: 1, bias: -1 }, glass: { plain: true, r: 0.12, bias: -1 }, water: { plain: true, r: 0.05 },
  // «Палаццо Спонза»: материалы исходной модели
  sp0: { r: 0.6, cut: true, two: true }, sp1: { r: 0.58 }, sp2: { r: 0.9, nn: null }, sp3: { r: 0.45, m: 0.5, cut: true, two: true }, sp4: { r: 1 }, sp5: { r: 0.8 }, sp6: { r: 0.83 }, sp7: { r: 0.78 }, sp8: { r: 0.72 }, sp9: { r: 0.62 }, sp10: { r: 0.65 }, sp11: { r: 0.6 }, sp12: { r: 0.65 },
  sp13: { r: 0.5, m: 0.5 }, sp14: { r: 0.94, two: true }, sp15: { r: 0.94, two: true }, sp16: { r: 0.94, two: true }, sp17: { r: 0.85, two: true }, sp18: { r: 0.85, two: true }, sp19: { r: 0.85, two: true }, sp20: { r: 0.45, m: 0.4, cut: true, two: true }, sp21: { r: 0.45, m: 0.5 }, sp22: { r: 0.5 }, sp23: { r: 0.8 }, sp24: { r: 0.75 },
};
const MAJOR = new Set(['plasterA', 'plasterB', 'plasterC', 'ash', 'trim', 'pave', 'sand', 'conc', 'floor', 'sp5', 'sp7', 'sp9']);   // в облегчённом наборе остаются в полном размере

const VERT_HEAD = `
attribute vec4 _t; varying vec4 vTint; varying vec3 vWPos;
#ifdef LM_TEX
attribute vec2 _u; varying vec2 vLm;
#endif
#ifdef LM_VTX
attribute vec4 _l; varying vec4 vLight;
#endif
`;
const FRAG_HEAD = `
varying vec4 vTint; varying vec3 vWPos; uniform sampler2D macroMap; uniform float giMax; uniform vec3 farLight;
#ifdef LM_TEX
varying vec2 vLm; uniform sampler2D sunMap, giMap;
#endif
#ifdef LM_VTX
varying vec4 vLight;
#endif
#if MIX > 0
uniform sampler2D map2, normalMap2; float gMix; vec2 uv2w, dx2, dy2;
#endif
float bSun; vec3 bGi;
`;
const COLOR = `
#ifdef LM_TEX
  bSun = texture2D( sunMap, vLm ).r; bGi = texture2D( giMap, vLm ).rgb; bGi *= bGi * giMax;
  #ifdef LITE
  bSun *= 1.25;
  #endif
#elif defined( LM_VTX )
  bSun = vLight.a; bGi = vLight.rgb * vLight.rgb * giMax;
#else
  bSun = 1.0; bGi = farLight;
#endif
#if MIX == 1   /* песок на плитах: сначала засыпает швы */
  uv2w = vWPos.xz * vec2( 0.27, -0.27 ); vec4 g2 = texture2D( map2, uv2w ); dx2 = dFdx( uv2w ); dy2 = dFdy( uv2w );
  gMix = smoothstep( 0.42, 0.58, vTint.a + ( dot( g2.rgb, vec3( 0.7 ) ) - dot( diffuseColor.rgb, vec3( 0.9 ) ) ) * 0.55 );
  diffuseColor.rgb = mix( diffuseColor.rgb, g2.rgb, gMix );
#elif MIX == 2   /* облезлая штукатурка: под ней каменная кладка, край скола темнее */
  uv2w = vMapUv * 1.7; { float n = texture2D( macroMap, vMapUv * 0.61 ).r * 0.75 + texture2D( macroMap, vMapUv * 2.3 + 0.37 ).r * 0.25, f = vTint.a + ( n - 0.5 ) * 1.35 + ( dot( diffuseColor.rgb, vec3( 0.33 ) ) - 0.4 ) * 0.25;
  gMix = smoothstep( 0.60, 0.625, f ); float rim = smoothstep( 0.60, 0.615, f ) * ( 1.0 - smoothstep( 0.625, 0.72, f ) );
  #ifdef LITE   /* целая штукатурка — кладку под ней не читаем */
  dx2 = dFdx( uv2w ); dy2 = dFdy( uv2w ); diffuseColor.rgb *= 1.0 + 0.12 * smoothstep( 0.53, 0.6, f );
  if ( gMix > 0.0 ) diffuseColor.rgb = mix( diffuseColor.rgb, textureGrad( map2, uv2w, dx2, dy2 ).rgb * ( 0.92 - 0.42 * rim ), gMix ); }
  #else
  diffuseColor.rgb = mix( diffuseColor.rgb * ( 1.0 + 0.12 * smoothstep( 0.53, 0.6, f ) ), texture2D( map2, uv2w ).rgb * ( 0.92 - 0.42 * rim ), gMix ); }
  #endif
#endif
#if defined( LITE ) && ( defined( LM_TEX ) || defined( LM_VTX ) )   /* пятна уже вложены в свет и в цвет вершин (scripts/maps/lite.py) */
  diffuseColor.rgb *= vTint.rgb * LITE;
#else
  vec3 mP = vWPos * 0.043; vec3 mV = texture2D( macroMap, mP.xz + mP.y ).rgb; float mW = texture2D( macroMap, mP.zy * 3.1 + mP.x * 2.3 ).r;
  #ifndef LITE
  #define LITE 1.25
  #endif
  diffuseColor.rgb *= vTint.rgb * LITE * ( 0.80 + 0.26 * mV.r + 0.14 * mW );
#endif
`;
const NORMAL2 = `
#if MIX > 0 && defined( LITE_ON )
  if ( gMix > 0.004 ) { vec3 n2 = textureGrad( normalMap2, uv2w, dx2, dy2 ).xyz * 2.0 - 1.0; normal = normalize( mix( normal, normalize( tbn * n2 ), gMix ) ); }
#elif MIX > 0
  { vec3 n2 = texture2D( normalMap2, uv2w ).xyz * 2.0 - 1.0; normal = normalize( mix( normal, normalize( tbn * n2 ), gMix ) ); }
#endif
`;
// солнце — с просчитанной тенью; рассеянный свет — готовый, рельеф чуть подсвечен сверху, чтобы в тени стены не были плоскими
function patchLights(src) {
  return src.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= bSun;')
    .replace(/#if \( NUM_HEMI_LIGHTS > 0 \)[\s\S]*?#pragma unroll_loop_end\s*#endif/, `
      { vec3 upV = normalize( ( viewMatrix * vec4( 0.25, 1.0, 0.2, 0.0 ) ).xyz ); float a = dot( geometryNormal, upV ), b = dot( nonPerturbedNormal, upV );
        irradiance = bGi * clamp( ( 1.25 + a ) / ( 1.25 + b ), 0.55, 1.6 ); }`);
}
let LIGHTS = null, MAPS = null;
export function patch(mat, o, U) {
  mat.defines = { ...(mat.defines || {}), ...(o.mode === 0 ? { LM_TEX: 1 } : o.mode === 1 ? { LM_VTX: 1 } : {}), MIX: o.mix || 0, ...(o.lite ? { LITE: o.lite.toFixed(3), LITE_ON: 1 } : {}) };
  mat.onBeforeCompile = (s) => {
    LIGHTS ||= patchLights(THREE.ShaderChunk.lights_fragment_begin);
    MAPS ||= THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '') + `
      #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
        radiance *= clamp( dot( bGi, vec3( 0.33 ) ) * 0.75 + bSun * 0.25, 0.0, 1.2 );
      #endif\n`;
    Object.assign(s.uniforms, U, o.extra || {});
    s.vertexShader = VERT_HEAD + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vTint = _t; vWPos = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
      #ifdef LM_TEX
        vLm = _u;
      #endif
      #ifdef LM_VTX
        vLight = _l;
      #endif`);
    s.fragmentShader = FRAG_HEAD + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + COLOR)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + NORMAL2)
      .replace('#include <lights_fragment_begin>', LIGHTS).replace('#include <lights_fragment_maps>', MAPS);
  };
  mat.customProgramCacheKey = () => 'map' + o.mode + 'x' + (o.mix || 0) + (o.lite ? 'l' + o.lite : '');
  return mat;
}

// Набор материалов одной карты. hq — полный размер текстур, q — качество шейдера (0 — Lambert, иначе PBR), lite — облегчённая сборка (число — предел оттенка в вершинах)
export class MapMats {
  constructor(id, hq, giMax, lite = 0) { this.lite = lite; this.id = id; this.hq = hq; this.tex = new Map(); this.cache = new Map(); this.U = { sunMap: { value: null }, giMap: { value: null }, macroMap: { value: null }, giMax: { value: giMax }, farLight: { value: new THREE.Color(1, 1, 1) } }; }
  async get(url, o = {}) {
    if (!this.tex.has(url)) this.tex.set(url, loadTexture(url.includes('?') ? url : `${url}?v=${REV.tex}`, o.size || 2e5).then((t) => {
      if (o.color) t.colorSpace = THREE.SRGBColorSpace; if (!o.flat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (o.raw) t.flipY = false; else if (!o.world) t.repeat.setScalar(1 / 1024);
      if (o.red) t.format = THREE.RedFormat; t.needsUpdate = true; return t;
    }));
    return this.tex.get(url);
  }
  // загрузить всё, что нужно материалам names
  async load(names) {
    const s = this.lite ? '-l' : this.hq ? '' : '-s', M = 'assets/maps/' + this.id, jobs = [];
    jobs.push(this.get(`${M}-sun${s}.webp?v=${REV[this.id] || 0}`, { raw: true, red: true, flat: true }).then((t) => { this.U.sunMap.value = t; }), this.get(`${M}-gi${s}.webp?v=${REV[this.id] || 0}`, { raw: true, flat: true }).then((t) => { this.U.giMap.value = t; }), this.get(DIR + 'macro.webp', { world: true, size: 2e4 }).then((t) => { this.U.macroMap.value = t; }));
    this.set = {};
    for (const n of names) {
      const S = SPEC[n] || {}, e = this.set[n] = {}; if (S.plain) continue;
      const p = S.props ? 'assets/maps/props' : null, big = this.hq || MAJOR.has(n), f = (k) => p ? `${p}${k}${big ? '' : '-s'}.webp` : `${DIR}${this.hq || (big && !k) ? '' : 's/'}${n}${k}.webp`;
      jobs.push(this.get(f(''), { color: true, flat: S.flat }).then((t) => { e.map = t; }));
      if (S.nn !== null) jobs.push(this.get(S.nn ? `${DIR}s/${S.nn}_n.webp` : f('_n'), { flat: S.flat && !S.nn }).then((t) => { e.normalMap = t; }));
      if (S.ground || S.wall) { const g = S.ground || S.wall; jobs.push(this.get(`${DIR}${g}.webp`, { color: true }).then((t) => { e.map2 = t; }), this.get(`${DIR}${this.hq ? '' : 's/'}${g}_n.webp`).then((t) => { e.normal2 = t; })); }
    }
    await Promise.all(jobs);
  }
  material(name, mode, q) {
    const k = `${name}|${mode}|${q ? 1 : 0}`; let m = this.cache.get(k); if (m) return m;
    const S = SPEC[name] || {}, t = this.set[name] || {}, o = { map: t.map || null, normalMap: t.normalMap || null, side: S.two ? THREE.DoubleSide : THREE.FrontSide, transparent: !!S.alpha };
    if (S.glow) { m = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.5, 0.62) }); m.name = name; this.cache.set(k, m); return m; }
    if (S.cut) o.alphaTest = 0.45; if (S.alpha) o.depthWrite = false; if (S.bias) { o.polygonOffset = true; o.polygonOffsetFactor = o.polygonOffsetUnits = S.bias; }
    if (t.normalMap) o.normalScale = new THREE.Vector2(S.n || 1, S.n || 1);
    m = q ? new THREE.MeshStandardMaterial({ ...o, roughness: S.r ?? 0.9, metalness: S.m || 0 }) : new THREE.MeshLambertMaterial(o);
    m.name = name; this.cache.set(k, patch(m, { mode, mix: S.ground ? 1 : S.wall ? 2 : 0, lite: this.lite, extra: t.map2 ? { map2: { value: t.map2 }, normalMap2: { value: t.normal2 } } : null }, this.U)); return m;
  }
  textures() { return Promise.all([...this.tex.values()]); }
  dispose() { for (const m of this.cache.values()) m.dispose(); for (const p of this.tex.values()) p.then((t) => t.dispose()).catch(() => { }); }
}
