// Оружие: характеристики, сборка модели с обвесами и скином, рабочая оптика, стрельба.
import * as THREE from 'three';
import { assets } from './assets.js';
import { makeSkinMaterial } from './skins.js';
import { settings } from './settings.js';

export const WEAPON_ORDER = ['pistol', 'smg', 'ak', 'm4', 'shotgun', 'sniper'];

export const WEAPONS = {
  pistol: {
    name: 'P-9 «Гюрза»', cls: 'Пистолет', model: 'pistol-4', len: 0.21, att: 0.12,
    dmg: 28, head: 2.0, rpm: 420, auto: false, mag: 12, reload: 1.35, pellets: 1, spread: [0.022, 0.003], recoil: 1.6, range: 45, mobility: 1.0,
    mounts: { optic: [0.19, 0.44], under: [0.64, 0.89], sideUnder: true },
    hip: [0.13, -0.15, -0.36], slots: { optic: ['none', 'reddot'], muzzle: ['none', 'silencer-short'], under: ['none'], side: ['none', 'flashlight', 'laser'] },
  },
  smg: {
    name: 'MX-7 «Шершень»', cls: 'Пистолет-пулемёт', model: 'submachinegun-2', len: 0.6, att: 0.165,
    dmg: 19, head: 1.8, rpm: 850, auto: true, mag: 32, reload: 1.8, pellets: 1, spread: [0.035, 0.006], recoil: 1.0, range: 35, mobility: 0.97,
    mounts: { optic: [0.47, 0.67], under: [0.73, 0.9] },
    hip: [0.14, -0.18, -0.3], slots: { optic: ['none', 'reddot', 'scope-1'], muzzle: ['none', 'silencer-short', 'silencer-long'], under: ['none', 'grip'], side: ['none', 'flashlight', 'laser'] },
  },
  ak: {
    name: 'AKR «Вихрь»', cls: 'Штурмовая винтовка', model: 'assaultrifle-2', len: 0.88, att: 0.165,
    dmg: 31, head: 2.0, rpm: 600, auto: true, mag: 30, reload: 2.3, pellets: 1, spread: [0.045, 0.004], recoil: 1.55, range: 70, mobility: 0.9,
    mounts: { optic: [0.31, 0.5], under: [0.62, 0.74] },
    hip: [0.14, -0.19, -0.26], slots: { optic: ['none', 'reddot', 'scope-1', 'scope-2'], muzzle: ['none', 'silencer-short', 'silencer-long'], under: ['none', 'grip'], side: ['none', 'flashlight', 'laser'] },
  },
  m4: {
    name: 'M4-T «Сокол»', cls: 'Карабин', model: 'assaultrifle2-2', len: 0.84, att: 0.165,
    dmg: 27, head: 2.0, rpm: 760, auto: true, mag: 30, reload: 2.1, pellets: 1, spread: [0.04, 0.003], recoil: 1.2, range: 75, mobility: 0.92,
    mounts: { optic: [0.31, 0.41], under: [0.59, 0.72] },
    hip: [0.14, -0.19, -0.26], slots: { optic: ['none', 'reddot', 'scope-1', 'scope-2', 'scope-3'], muzzle: ['none', 'silencer-short', 'silencer-long'], under: ['none', 'grip'], side: ['none', 'flashlight', 'laser'] },
  },
  shotgun: {
    name: 'SG-12 «Молот»', cls: 'Дробовик', model: 'shotgun-shortstock', len: 0.8, att: 0.165,
    dmg: 14, head: 1.5, rpm: 75, auto: false, mag: 6, reload: 2.6, pellets: 9, spread: [0.075, 0.055], recoil: 3.2, range: 14, mobility: 0.93,
    mounts: { optic: [0.23, 0.42], under: [0.78, 0.88] },
    hip: [0.14, -0.18, -0.27], slots: { optic: ['none', 'reddot', 'scope-1'], muzzle: ['none'], under: ['none'], side: ['none', 'flashlight', 'laser'] },
  },
  sniper: {
    name: 'LR-50 «Гром»', cls: 'Снайперская винтовка', model: 'sniperrifle-4', len: 1.18, att: 0.165,
    dmg: 95, head: 2.5, rpm: 45, auto: false, mag: 5, reload: 2.9, pellets: 1, spread: [0.09, 0.0006], recoil: 4.5, range: 200, mobility: 0.85,
    mounts: { optic: null, under: [0.53, 0.62] },
    hip: [0.14, -0.2, -0.22], slots: { optic: ['builtin'], muzzle: ['none', 'silencer-long'], under: ['none', 'bipod'], side: ['none', 'laser'] },
  },
};

export const ATTACHMENTS = {
  optic: {
    none: { name: 'Механический', zoom: 1.3 },
    reddot: { name: 'Коллиматор', zoom: 1.45 },
    'scope-1': { name: 'Прицел 2x', zoom: 2, reticle: 1 },
    'scope-2': { name: 'Прицел 4x', zoom: 4, reticle: 2 },
    'scope-3': { name: 'Прицел 8x', zoom: 8, reticle: 3 },
    builtin: { name: 'Снайперский 6x', zoom: 6, reticle: 2 },
  },
  muzzle: {
    none: { name: 'Нет' },
    'silencer-short': { name: 'Глушитель', silenced: true, dmg: 0.95, recoil: 0.9 },
    'silencer-long': { name: 'Длинный глушитель', silenced: true, dmg: 1.0, recoil: 0.82, spread: 0.85, mobility: 0.97 },
  },
  under: {
    none: { name: 'Нет' },
    grip: { name: 'Тактическая рукоять', recoil: 0.75, spread: 0.9 },
    bipod: { name: 'Сошки', recoil: 0.7, mobility: 0.95 },
  },
  side: {
    none: { name: 'Нет' },
    flashlight: { name: 'Фонарь' },
    laser: { name: 'Лазерный целеуказатель', hip: 0.6 },
  },
};
export const SLOT_NAMES = { optic: 'Прицел', muzzle: 'Дуло', under: 'Подствольный', side: 'Тактический' };

export function defaultLoadout() {
  return {
    pistol: { optic: 'none', muzzle: 'none', under: 'none', side: 'none', skin: 'default' },
    smg: { optic: 'reddot', muzzle: 'none', under: 'grip', side: 'none', skin: 'digital' },
    ak: { optic: 'reddot', muzzle: 'none', under: 'none', side: 'none', skin: 'default' },
    m4: { optic: 'scope-2', muzzle: 'silencer-short', under: 'grip', side: 'none', skin: 'forest' },
    shotgun: { optic: 'none', muzzle: 'none', under: 'none', side: 'flashlight', skin: 'default' },
    sniper: { optic: 'builtin', muzzle: 'none', under: 'bipod', side: 'none', skin: 'arctic' },
  };
}
export function validLoadout(l) {
  const d = defaultLoadout(); const out = {};
  for (const w of WEAPON_ORDER) {
    out[w] = { ...d[w] };
    const src = l && l[w];
    if (!src) continue;
    for (const s of ['optic', 'muzzle', 'under', 'side']) if (WEAPONS[w].slots[s].includes(src[s])) out[w][s] = src[s];
    if (typeof src.skin === 'string') out[w].skin = src.skin;
  }
  return out;
}

// Итоговые характеристики с учётом обвесов
export function weaponStats(id, cfg) {
  const w = WEAPONS[id];
  let dmg = 1, recoil = 1, spread = 1, mobility = 1, hip = 1;
  for (const s of ['muzzle', 'under', 'side']) {
    const a = ATTACHMENTS[s][cfg[s]] || {};
    dmg *= a.dmg || 1; recoil *= a.recoil || 1; spread *= a.spread || 1; mobility *= a.mobility || 1; hip *= a.hip || 1;
  }
  return {
    dmg: w.dmg * dmg, rpm: w.rpm, recoil: w.recoil * recoil, spreadHip: w.spread[0] * spread * hip, spreadAds: w.spread[1] * spread,
    mobility: w.mobility * mobility, zoom: ATTACHMENTS.optic[cfg.optic]?.zoom || 1.3, silenced: !!ATTACHMENTS.muzzle[cfg.muzzle]?.silenced,
    mag: w.mag, range: w.range, pellets: w.pellets, head: w.head,
  };
}

// ---------------- анализ геометрии моделей ----------------
const analysisCache = new Map();
function analyze(name) {
  if (analysisCache.has(name)) return analysisCache.get(name);
  const root = assets.weapons[name];
  root.updateMatrixWorld(true);
  const verts = [], glass = [];
  const v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const isGlass = /glass/i.test(o.name) || /glass/i.test(o.parent?.name || '');
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      (isGlass ? glass : verts).push(v.x, v.y, v.z);
    }
  });
  const box = new THREE.Box3();
  for (let i = 0; i < verts.length; i += 3) box.expandByPoint(v.set(verts[i], verts[i + 1], verts[i + 2]));
  for (let i = 0; i < glass.length; i += 3) box.expandByPoint(v.set(glass[i], glass[i + 1], glass[i + 2]));
  const L = box.max.x - box.min.x;
  const slab = (f0, f1, fn, init) => {
    const x0 = box.min.x + f0 * L, x1 = box.min.x + f1 * L; let r = init, zMax = 0;
    for (let i = 0; i < verts.length; i += 3) if (verts[i] >= x0 && verts[i] <= x1) { r = fn(r, verts[i + 1]); zMax = Math.max(zMax, Math.abs(verts[i + 2])); }
    return { x: (x0 + x1) / 2, y: r, z: zMax };
  };
  let my = 0, mz = 0, mn = 0;
  for (let i = 0; i < verts.length; i += 3) if (verts[i] > box.max.x - 0.02 * L) { my += verts[i + 1]; mz += verts[i + 2]; mn++; }
  const a = {
    box, L, verts, glass,
    muzzle: new THREE.Vector3(box.max.x, mn ? my / mn : 0, mn ? mz / mn : 0),
    top: (f0, f1) => slab(f0, f1, Math.max, -Infinity),
    bottom: (f0, f1) => slab(f0, f1, Math.min, Infinity),
  };
  // окуляр (стекло со стороны стрелка)
  if (glass.length) {
    let gx0 = Infinity, gx1 = -Infinity;
    for (let i = 0; i < glass.length; i += 3) { gx0 = Math.min(gx0, glass[i]); gx1 = Math.max(gx1, glass[i]); }
    const mid = (gx0 + gx1) / 2; let cx = 0, cy = 0, cz = 0, n = 0;
    for (let i = 0; i < glass.length; i += 3) if (glass[i] < mid) { cx += glass[i]; cy += glass[i + 1]; cz += glass[i + 2]; n++; }
    const c = new THREE.Vector3(cx / n, cy / n, cz / n); let r = 0;
    for (let i = 0; i < glass.length; i += 3) if (glass[i] < mid) r = Math.max(r, Math.hypot(glass[i + 1] - c.y, glass[i + 2] - c.z));
    a.eyepiece = { center: c, radius: r, frontX: gx1 };
  }
  analysisCache.set(name, a);
  return a;
}

function partOf(name) {
  if (/glass/i.test(name)) return 'glass';
  if (/^black$|^darkmetal$|maindark|^grey$/i.test(name)) return 'accent';
  return 'main';
}

// Клонирует модель и назначает материалы скина
function cloneSkinned(name, skin, envMap) {
  const src = assets.weapons[name];
  const obj = src.clone(true);
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const nodeName = o.name || o.parent?.name || '';
    const part = partOf(nodeName) === 'glass' || /glass/i.test(o.parent?.name || '') ? 'glass' : partOf(nodeName);
    o.material = makeSkinMaterial(skin, part, o.material.color, envMap);
    o.castShadow = true;
  });
  return obj;
}

// ---------------- шейдеры оптики ----------------
const LENS_VS = `varying vec2 vUv; varying vec3 vWorld; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const LENS_FS = `
uniform sampler2D tScope; uniform int reticle; uniform vec3 lensCenter, lensAxis, lensRight, lensUp; uniform float lensRadius; uniform float uActive;
varying vec2 vUv; varying vec3 vWorld;
float line(float d, float w){ return 1.0 - smoothstep(w, w + fwidth(d)*1.5, abs(d)); }
void main(){
  vec2 p = vUv*2.0-1.0;
  vec3 toEye = cameraPosition - lensCenter;
  float behind = dot(toEye, -lensAxis);
  vec3 lateral = toEye + lensAxis*behind;
  vec2 off = vec2(dot(lateral, lensRight), dot(lateral, lensUp)) / max(lensRadius*3.5, 1e-4);
  float farK = clamp((behind-0.06)/0.5, 0.0, 1.0);
  vec2 uv = vUv + off*0.12;
  vec3 col = texture2D(tScope, uv).rgb;
  // тень окуляра: при смещении глаза картинка закрывается чёрным кольцом
  float edge = length(p + off*1.4) + farK*0.55;
  float vig = smoothstep(1.0, 0.82, edge);
  col *= vig * uActive;
  vec2 q = (uv-0.5)*2.0; vec3 ret = vec3(0.0); float rm = 0.0;
  if(reticle==1){ // дуплекс
    float thin = max(line(q.x,0.006)*step(abs(q.y),1.0), line(q.y,0.006));
    float thick = max(line(q.x,0.03)*step(0.35,abs(q.y)), line(q.y,0.03)*step(0.35,abs(q.x)));
    rm = max(thin,thick);
  } else if(reticle==2){ // мил-дот
    rm = max(line(q.x,0.005), line(q.y,0.005));
    for(int i=1;i<=4;i++){ float s = float(i)*0.16; rm = max(rm, 1.0-smoothstep(0.012,0.02,length(q-vec2(s,0.0)))); rm = max(rm, 1.0-smoothstep(0.012,0.02,length(q+vec2(s,0.0)))); rm = max(rm, 1.0-smoothstep(0.012,0.02,length(q-vec2(0.0,s)))); rm = max(rm, 1.0-smoothstep(0.012,0.02,length(q+vec2(0.0,s)))); }
  } else { // тонкий крест с красной точкой
    rm = max(line(q.x,0.004)*step(0.06,abs(q.y)), line(q.y,0.004)*step(0.06,abs(q.x)));
    float dotm = 1.0-smoothstep(0.012,0.02,length(q)); ret = vec3(1.0,0.1,0.05)*dotm*3.0;
  }
  col = mix(col, vec3(0.0), rm*vig) + ret*vig;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const DOT_FS = `
uniform vec3 axis; uniform vec3 dotColor; uniform float size;
varying vec2 vUv; varying vec3 vWorld;
void main(){
  vec3 vd = normalize(vWorld - cameraPosition);
  float ang = acos(clamp(dot(vd, axis), -1.0, 1.0));
  float core = 1.0 - smoothstep(size*0.6, size, ang);
  float glow = (1.0 - smoothstep(size, size*3.5, ang)) * 0.35;
  vec2 e = abs(vUv-0.5)*2.0; float frame = smoothstep(0.92, 1.0, max(e.x,e.y));
  vec3 c = dotColor * (core*2.5 + glow) + vec3(0.25,0.35,0.3)*0.06;
  gl_FragColor = vec4(c, clamp(core + glow + 0.07, 0.0, 1.0));
}`;

// ---------------- сборка модели ----------------
// opts: { envMap, lite (для чужих аватаров: без оптики/света), scopeRes }
export function buildWeapon(id, cfg, opts = {}) {
  const w = WEAPONS[id];
  const a = analyze(w.model);
  const s = w.len / a.L;          // единицы модели -> метры
  const A = w.att / s;            // масштаб обвесов в единицах оружия
  const group = new THREE.Group(); group.name = 'weapon-' + id;
  const inner = new THREE.Group();
  inner.rotation.y = Math.PI / 2;  // +X модели -> -Z (вперёд)
  inner.scale.setScalar(s);
  group.add(inner);
  const env = opts.envMap || null;
  inner.add(cloneSkinned(w.model, cfg.skin, env));

  const out = { id, cfg, group, inner, scale: s, scope: null, dot: null, light: null, laser: null, stats: weaponStats(id, cfg) };
  const mk = (x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); inner.add(o); return o; };

  // --- дуло ---
  let muzzleX = a.muzzle.x;
  if (cfg.muzzle !== 'none' && assets.weapons[cfg.muzzle]) {
    const m = cloneSkinned(cfg.muzzle, cfg.skin === 'default' ? 'default' : cfg.skin, env);
    m.scale.setScalar(A); m.position.set(a.muzzle.x - 0.02 * a.L, a.muzzle.y, a.muzzle.z);
    inner.add(m);
    const mb = new THREE.Box3().setFromObject(assets.weapons[cfg.muzzle]);
    muzzleX = a.muzzle.x - 0.02 * a.L + mb.max.x * A;
  }
  out.muzzle = mk(muzzleX + 0.01 / s, a.muzzle.y, a.muzzle.z);

  // --- прицел ---
  let sight;
  const om = w.mounts.optic;
  if (cfg.optic === 'builtin' && a.eyepiece) {
    sight = { pos: a.eyepiece.center.clone(), r: a.eyepiece.radius, lensX: a.eyepiece.center.x, units: 1 };
  } else if (om) {
    const t = a.top(om[0], om[1]);
    // райзер: линия прицеливания должна проходить над целиком/мушкой впереди
    if (cfg.optic !== 'none') {
      const front = a.top(om[1], 0.985);
      const sightH = cfg.optic === 'reddot' ? 0.03 / s : (analyze(cfg.optic).eyepiece?.center.y || 0.2) * A;
      const rise = Math.max(0, front.y + 0.006 / s - (t.y + sightH));
      if (rise > 0.002 / s) {
        const riser = new THREE.Mesh(new THREE.BoxGeometry((om[1] - om[0]) * a.L * 0.8, rise, 0.022 / s), makeSkinMaterial(cfg.skin, 'accent', new THREE.Color(0x151515), env));
        riser.position.set(t.x, t.y + rise / 2, 0); inner.add(riser);
        t.y += rise;
      }
    }
    if (cfg.optic === 'reddot') {
      const u = 1 / s; // метры -> единицы
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.045 * u, 0.012 * u, 0.028 * u), makeSkinMaterial(cfg.skin, 'accent', new THREE.Color(0x111111), env));
      base.position.set(t.x, t.y + 0.006 * u, 0); inner.add(base);
      const frameMat = makeSkinMaterial(cfg.skin, 'main', new THREE.Color(0x1a1a1a), env);
      const hood = new THREE.Group(); hood.position.set(t.x + 0.008 * u, t.y + 0.03 * u, 0); inner.add(hood);
      for (const [yy, zz, hh, ww] of [[0.019, 0, 0.006, 0.034], [-0.019, 0, 0.006, 0.034], [0, 0.016, 0.038, 0.004], [0, -0.016, 0.038, 0.004]]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.012 * u, hh * u, ww * u), frameMat); b.position.set(0, yy * u, zz * u); hood.add(b);
      }
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.01 * u, 0.02 * u, 0.006 * u), frameMat); post.position.set(t.x - 0.012 * u, t.y + 0.016 * u, 0.016 * u); inner.add(post);
      if (!opts.lite) {
        const glassMat = new THREE.ShaderMaterial({
          vertexShader: LENS_VS, fragmentShader: DOT_FS, transparent: true, depthWrite: false,
          uniforms: { axis: { value: new THREE.Vector3(0, 0, -1) }, dotColor: { value: new THREE.Color(1, 0.08, 0.05) }, size: { value: 0.0032 } },
        });
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.03 * u, 0.034 * u), glassMat);
        glass.rotation.y = -Math.PI / 2; glass.renderOrder = 5; hood.add(glass);
        out.dot = glass;
      }
      sight = { pos: new THREE.Vector3(t.x, t.y + 0.03 * u, 0), r: 0.016 * u, dot: true };
    } else if (cfg.optic.startsWith('scope') && assets.weapons[cfg.optic]) {
      const sc = cloneSkinned(cfg.optic, cfg.skin, env);
      sc.scale.setScalar(A); sc.position.set(t.x, t.y, 0); inner.add(sc);
      const sa = analyze(cfg.optic);
      const e = sa.eyepiece;
      sight = { pos: new THREE.Vector3(t.x + e.center.x * A, t.y + e.center.y * A, e.center.z * A), r: e.radius * A, lensX: t.x + e.center.x * A };
    } else {
      sight = { pos: new THREE.Vector3(t.x, t.y + 0.004 / s, 0), r: 0, iron: true };
    }
  } else {
    sight = { pos: new THREE.Vector3(0.3 * a.L + a.box.min.x, a.box.max.y, 0), r: 0, iron: true };
  }
  out.sight = mk(sight.pos.x, sight.pos.y, sight.pos.z);
  out.sightInfo = sight;
  out.zoom = ATTACHMENTS.optic[cfg.optic]?.zoom || 1.3;

  // линза оптики с картинкой из второй камеры
  if (sight.lensX !== undefined && sight.r > 0) {
    const reticle = ATTACHMENTS.optic[cfg.optic]?.reticle || 2;
    let lensMat;
    if (!opts.lite) {
      lensMat = new THREE.ShaderMaterial({
        vertexShader: LENS_VS, fragmentShader: LENS_FS,
        uniforms: {
          tScope: { value: null }, reticle: { value: reticle }, lensCenter: { value: new THREE.Vector3() }, lensAxis: { value: new THREE.Vector3() },
          lensRight: { value: new THREE.Vector3() }, lensUp: { value: new THREE.Vector3() }, lensRadius: { value: sight.r * s }, uActive: { value: 1 },
        },
      });
    } else lensMat = new THREE.MeshStandardMaterial({ color: 0x0a1822, roughness: 0.05, metalness: 0.9 });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(sight.r * 1.02, 40), lensMat);
    lens.position.set(sight.lensX - 0.006 / s, sight.pos.y, sight.pos.z);
    lens.rotation.y = -Math.PI / 2;
    lens.renderOrder = 3;
    inner.add(lens);
    if (!opts.lite) {
      const res = opts.scopeRes || 512;
      const rt = new THREE.WebGLRenderTarget(res, res, { type: THREE.HalfFloatType, samples: settings.msaa ? 4 : 0 });
      const cam = new THREE.PerspectiveCamera(10, 1, 0.05, settings.drawDist);
      lensMat.uniforms.tScope.value = rt.texture;
      out.scope = { lens, rt, cam, zoom: out.zoom, radiusM: sight.r * s, mat: lensMat };
    }
  }

  // --- подствольный ---
  const um = w.mounts.under;
  let fore = null;
  if (um) {
    const b = a.bottom(um[0], um[1]);
    fore = new THREE.Vector3(b.x, b.y, 0);
    if (cfg.under !== 'none' && assets.weapons[cfg.under]) {
      const u = cloneSkinned(cfg.under, cfg.skin, env);
      u.scale.setScalar(A);
      const ub = new THREE.Box3().setFromObject(assets.weapons[cfg.under]);
      u.position.set(b.x, b.y - ub.max.y * A + 0.01 / s, 0);
      inner.add(u);
      if (cfg.under === 'grip') fore.set(b.x, b.y - (ub.max.y - ub.min.y) * 0.45 * A, 0);
    }
  }
  out.fore = fore ? mk(fore.x, fore.y, fore.z) : null;

  // --- тактический (фонарь / лазер) ---
  if (cfg.side !== 'none' && um) {
    const b = a.bottom(um[0], um[1]), tp = a.top(um[0], um[1]);
    const side = new THREE.Group();
    if (w.mounts.sideUnder) { side.position.set(b.x + 0.05 * a.L, b.y - 0.012 / s, 0); }
    else { side.position.set(b.x + 0.07 * a.L, (b.y + tp.y) / 2, b.z + 0.012 / s); side.rotation.x = Math.PI / 2; }
    inner.add(side);
    let tipX;
    if (cfg.side === 'flashlight') {
      const f = cloneSkinned('flashlight', cfg.skin, env); f.scale.setScalar(A); side.add(f); tipX = 0.28 * A;
      // сам источник света один на сцену (main.js) — здесь только точки крепления
      const la = new THREE.Object3D(); la.position.set(tipX, 0.08 * A, 0);
      const lt = new THREE.Object3D(); lt.position.set(tipX + 10 / s, 0.08 * A, 0);
      side.add(la, lt); out.lightAnchor = la; out.lightTarget = lt;
    } else {
      const u = 1 / s;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.05 * u, 0.018 * u, 0.02 * u), makeSkinMaterial(cfg.skin, 'accent', new THREE.Color(0x151515), env));
      box.position.set(0.0, 0.0, 0); side.add(box);
      const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.004 * u, 0.004 * u, 0.004 * u, 10), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
      emitter.rotation.z = Math.PI / 2; emitter.position.set(0.026 * u, 0, 0); side.add(emitter);
      tipX = 0.03 * u;
      out.laserOrigin = new THREE.Object3D(); out.laserOrigin.position.set(tipX, 0, 0); side.add(out.laserOrigin);
    }
  }

  // анкер для индикатора патронов в VR
  out.ammoAnchor = mk(a.box.min.x + 0.35 * a.L, a.box.max.y * 0.6, -(a.box.max.z + 0.01 / s));

  group.traverse((o) => { if (o.isMesh) { o.castShadow = !opts.lite || true; } });
  return out;
}

export function disposeWeapon(wm) {
  if (!wm) return;
  wm.scope?.rt.dispose();
  wm.group.removeFromParent();
}

// Рендер картинки в линзу прицела. eye — мировая позиция глаза.
const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _ax = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
export function updateScope(wm, renderer, scene, eye, hideList) {
  const sc = wm.scope; if (!sc) return;
  sc.lens.getWorldPosition(_p);
  wm.group.getWorldQuaternion(_q);
  _ax.set(0, 0, -1).applyQuaternion(_q); _r.set(1, 0, 0).applyQuaternion(_q); _u.set(0, 1, 0).applyQuaternion(_q);
  const u = sc.mat.uniforms;
  u.lensCenter.value.copy(_p); u.lensAxis.value.copy(_ax); u.lensRight.value.copy(_r); u.lensUp.value.copy(_u);
  const dist = THREE.MathUtils.clamp(eye.distanceTo(_p), 0.06, 0.14);
  const lensAng = 2 * Math.atan(sc.radiusM / dist);
  sc.cam.fov = THREE.MathUtils.radToDeg(lensAng) / sc.zoom;
  sc.cam.far = settings.drawDist;
  sc.cam.position.copy(_p).addScaledVector(_ax, 0.02);
  sc.cam.quaternion.copy(_q);
  sc.cam.updateProjectionMatrix();
  sc.cam.updateMatrixWorld();
  // далеко от глаза — линзу не рендерим (экономия)
  const near = eye.distanceTo(_p) < 0.6;
  u.uActive.value = near ? 1 : 0.15;
  if (!near) return;
  const xr = renderer.xr.enabled, prevRT = renderer.getRenderTarget(), shadowAuto = renderer.shadowMap.autoUpdate;
  renderer.xr.enabled = false; renderer.shadowMap.autoUpdate = false;
  for (const o of hideList) o.visible = false;
  renderer.setRenderTarget(sc.rt);
  renderer.clear();
  renderer.render(scene, sc.cam);
  renderer.setRenderTarget(prevRT);
  for (const o of hideList) o.visible = true;
  renderer.xr.enabled = xr; renderer.shadowMap.autoUpdate = shadowAuto;
}

export function updateDot(wm) {
  if (!wm.dot) return;
  wm.group.getWorldQuaternion(_q);
  wm.dot.material.uniforms.axis.value.set(0, 0, -1).applyQuaternion(_q);
}
