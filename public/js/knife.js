// Нож-бабочка (балисонг): модель строится кодом, чтобы обе рукояти честно вращались
// вокруг своих осей — это нужно для раскрытия, «флипов» при осмотре и складывания.
// Ось X — вдоль клинка (как у моделей оружия), толщина — по Z.
import * as THREE from 'three';
import { assets } from './assets.js?v=202701021429';
import { KNIFE_CLIPS, stepKnife, warmKnife } from './knifeanim.js?v=202701021429';
import { bake, read, Inert } from './smooth.js?v=202701021429';
import { makeSkinMaterial, makeTexturedSkinMaterial, makeSagaMaterial, makeFinishMaterial, skinFits, SKIN_BY_ID } from './skins.js?v=202701021429';

const K = 8;            // геометрия в «дециметрах»: узоры скинов (по координатам) получают нужный масштаб
const PIV = 0.006;      // оси рукоятей: у обуха (+Y, безопасная) и у лезвия (−Y, «кусачая»)
const HL = 0.128;       // длина рукояти
const V2 = (x, y) => new THREE.Vector2(x * K, y * K);

// ---------- материалы ----------
let steelTex = null;
function brushedTexture() {
  if (steelTex) return steelTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 900; i++) { const y = Math.random() * 64, v = 150 + Math.random() * 90 | 0; g.fillStyle = `rgba(${v},${v},${v},0.35)`; g.fillRect(0, y, 256, 0.6 + Math.random()); }
  steelTex = new THREE.CanvasTexture(c); steelTex.wrapS = steelTex.wrapT = THREE.RepeatWrapping;
  return steelTex;
}
function bladeMaterial(skin, env) {
  const s = SKIN_BY_ID[skin];
  // на клинке — только «яркие» скины (как градиентные ножи); камуфляж клинок не красит
  if (s && s.type >= 5) return makeSkinMaterial(skin, 'main', null, env);
  return new THREE.MeshStandardMaterial({ color: 0xdfe3e8, metalness: 1, roughness: 0.24, roughnessMap: brushedTexture(), envMap: env, envMapIntensity: 1.3 });
}
function handleMaterial(skin, env) {
  if (!skin || skin === 'default') return new THREE.MeshStandardMaterial({ color: 0x2b2f35, metalness: 0.85, roughness: 0.38, envMap: env, envMapIntensity: 0.9 });
  return makeSkinMaterial(skin, 'main', new THREE.Color(0x222222), env);
}
const pinMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 1, roughness: 0.3 });

/** Материал детали нашей модели ножа (Blade, Handle, Inlay, Pin…) — заводской или со скином. */
function knifeMaterial(mesh, skin, env, half, st) {
  const src = mesh.material;
  if (skin === 'knife-saga' && src.name !== 'Pin') return makeSagaMaterial(mesh, env, { id: 'own', own: true });
  if (SKIN_BY_ID[skin]?.inlay) { const f = makeFinishMaterial(skin, src, env, half, st); if (f) return f; }
  else if (skin && src.name !== 'Pin') return makeTexturedSkinMaterial(skin, src, env);
  const m = src.clone(); m.envMap = env; m.envMapIntensity = 0.72; return m;
}
// ---------- геометрия ----------
function bladeGeometry() {
  const s = new THREE.Shape();
  s.moveTo(...V2(-0.006, -0.009).toArray());
  s.lineTo(...V2(0.004, -0.0125).toArray());          // рикассо
  s.lineTo(...V2(0.012, -0.0105).toArray());          // вырез под палец
  s.lineTo(...V2(0.062, -0.0115).toArray());          // режущая кромка
  s.quadraticCurveTo(...V2(0.098, -0.009).toArray(), ...V2(0.112, 0.0035).toArray()); // к острию
  s.lineTo(...V2(0.09, 0.0085).toArray());            // скос обуха (clip point)
  s.lineTo(...V2(0.03, 0.011).toArray());
  s.lineTo(...V2(0.004, 0.011).toArray());
  s.absarc(0, PIV * K, 0.0045 * K, Math.PI / 2, Math.PI * 1.5, false);
  s.absarc(0, -PIV * K, 0.0045 * K, Math.PI / 2, Math.PI * 1.25, false);
  for (const y of [PIV, -PIV]) { const h = new THREE.Path(); h.absarc(0, y * K, 0.0017 * K, 0, Math.PI * 2, true); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.0028 * K, bevelEnabled: true, bevelThickness: 0.0003 * K, bevelSize: 0.0003 * K, bevelSegments: 1, curveSegments: 16 });
  g.translate(0, 0, -0.0014 * K);
  // спуски: к кромке клинок сужается
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / K, y = p.getY(i) / K;
    if (x < 0.008) continue;
    const edge = x < 0.062 ? -0.0115 : THREE.MathUtils.lerp(-0.0115, 0.0035, (x - 0.062) / 0.05);
    const f = THREE.MathUtils.clamp((y - edge) / 0.008, 0.12, 1);
    p.setZ(i, p.getZ(i) * f);
  }
  g.computeVertexNormals();
  return g;
}

// рукоять-«швеллер»: две боковины с облегчающими прорезями + стенка снаружи
function handleGeometry(outerSign) {
  const parts = [];
  const plate = new THREE.Shape();
  // относительно своей оси: вместе рукояти закрывают полосу ±14 мм и в раскрытом, и в сложенном виде
  const yy0 = outerSign > 0 ? -0.0065 : -0.0075, yy1 = outerSign > 0 ? 0.0075 : 0.0065;
  // контур в системе оси (ось в 0,0), рукоять уходит в −X
  plate.moveTo(...V2(-HL, yy0 + 0.002).toArray());
  plate.lineTo(...V2(-HL, yy1 - 0.002).toArray());
  plate.quadraticCurveTo(...V2(-HL, yy1).toArray(), ...V2(-HL + 0.004, yy1).toArray());
  plate.lineTo(...V2(0.002, yy1).toArray());
  plate.absarc(0.002 * K, ((yy0 + yy1) / 2) * K, ((yy1 - yy0) / 2) * K, Math.PI / 2, -Math.PI / 2, true);
  plate.lineTo(...V2(-HL + 0.004, yy0).toArray());
  plate.quadraticCurveTo(...V2(-HL, yy0).toArray(), ...V2(-HL, yy0 + 0.002).toArray());
  // прорези
  const mid = (yy0 + yy1) / 2;
  for (let i = 0; i < 5; i++) {
    const x0 = -0.112 + i * 0.021, x1 = x0 + 0.015, r = 0.0026;
    const h = new THREE.Path();
    h.moveTo(...V2(x0 + r, mid - r).toArray()); h.lineTo(...V2(x1 - r, mid - r).toArray());
    h.absarc((x1 - r) * K, mid * K, r * K, -Math.PI / 2, Math.PI / 2, false);
    h.lineTo(...V2(x0 + r, mid + r).toArray());
    h.absarc((x0 + r) * K, mid * K, r * K, Math.PI / 2, Math.PI * 1.5, false);
    plate.holes.push(h);
  }
  const hole = new THREE.Path(); hole.absarc(0, 0, 0.0017 * K, 0, Math.PI * 2, true); plate.holes.push(hole);
  const opts = { depth: 0.0014 * K, bevelEnabled: true, bevelThickness: 0.00025 * K, bevelSize: 0.00025 * K, bevelSegments: 1, curveSegments: 10 };
  for (const z of [0.0021, -0.0021 - 0.0014]) { const g = new THREE.ExtrudeGeometry(plate, opts); g.translate(0, 0, z * K); parts.push(g); }
  // наружная стенка
  const wall = new THREE.BoxGeometry((HL - 0.006) * K, 0.0014 * K, 0.0056 * K);
  wall.translate((-HL / 2 - 0.001) * K, (outerSign > 0 ? yy1 - 0.0007 : yy0 + 0.0007) * K, 0);
  parts.push(wall.toNonIndexed());
  return parts.map(g => g.index ? g.toNonIndexed() : g);
}
function merge(geos) {
  // простое слияние неиндексированных геометрий (position + normal)
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const g of geos) { if (!g.attributes.normal) g.computeVertexNormals(); pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return m;
}
let GEO = null;
function geometries() {
  if (GEO) return GEO;
  const pin = new THREE.CylinderGeometry(0.0021 * K, 0.0021 * K, 0.0078 * K, 14); pin.rotateX(Math.PI / 2);
  const latch = new THREE.BoxGeometry(0.022 * K, 0.0016 * K, 0.0042 * K);
  GEO = { blade: bladeGeometry(), safe: merge(handleGeometry(1)), bite: merge(handleGeometry(-1)), pin, latch };
  return GEO;
}

// ---------- модели ножей ----------
// file — готовая модель (assets/weapons/knives/*.glb, отцентрована, длина в метрах);
// rot — поворот модели, чтобы рукоять шла вдоль +X (к клинку), кромка вниз;
// grip — точка хвата в координатах модели; ring — кольцо керамбита (ось вращения на пальце);
// draw — анимация доставания.
export const KNIVES = {
  butterfly: { name: 'Нож-бабочка', asset: 'butterfly', draw: 'butterfly', drawDur: 0.62 },
  karambit: { name: 'Керамбит', file: 'karambit', rot: [-Math.PI / 2, 0, 0], pose: [-2.055, 1.279, -2.217, 0], hip: [0.022, -0.15, -0.362], roll: 1.55, spin0: -0.43, curl: 1.08, handF: [0.3, -0.95, 0], handRoll: 0.4, shIdle: [0.2, 0, -0.1], thumbDir: [0, -0.894, -0.447], thumbCurl: 0.5, idxIdle: 1.11, shiftIdle: [-0.0171, -0.0057, -0.0075], dist: 1.3, vofs: [0.035, 0.03, 0], size: 1.22, keys: { insp: [[0, -2.055, 1.279, -2.217, 0.022, -0.15, -0.362, 1.55, 0, 1.08], [0.1, 0.2012, -0.03, 2.2249, 0.0636, -0.0933, -0.4759, 0.8, -0.4838, 0.6065, [-0.168, 1.4269, -2.5548], 0.55, 0, null, 0.1, null, [1.2, 1.5, 1.6, 1.6], 0.3, null, null, 0], [0.19, 0.3177, -0.0934, 2.0943, 0.079, -0.0754, -0.4742, 0.8, -0.4838, 0.6065, [-1.1367, 1.4615, -1.5238], 0.45, 0, null, 0.1, null, [0.9, 1, 1.1, 1.1], 0.3, null, null, 0], [0.22, 0.6208, -0.5269, 1.758, 0.1118, -0.0535, -0.4621, 0.8, 1.087, 0.6065, [-2.0045, 1.0073, -0.8802], 0.4, 0, null, 0.1, null, [0.5, 0.3, 0.3, 0.35], 0.2, null, null, 0], [0.255, 0.6208, -0.5269, 1.758, 0.1179, -0.0474, -0.4621, 0.8, 2.5007, 0.6065, [-2.0045, 1.0073, -0.8802], 0.4, 0, null, 0.1, null, [0.5, 0.25, 0.25, 0.3], 0.2, null, null, 0.15], [0.357, 0.6208, -0.5269, 1.758, 0.1241, -0.0474, -0.4621, 0.8, 2.9719, 0.6065, [-2.0045, 1.0073, -0.8802], 0.4, 0, null, 0.1, null, [0.5, 0.25, 0.25, 0.3], 0.2, null, null, 0.55], [0.39, 0.6208, -0.5269, 1.758, 0.1241, -0.0505, -0.4621, 0.8, 3.6003, 0.6065, [-2.0045, 1.0073, -0.8802], 0.45, 0, null, 0.1, null, [0.55, 0.35, 0.35, 0.4], 0.25, null, null, 0.8], [0.425, 0.6208, -0.5269, 1.758, 0.121, -0.0597, -0.4621, 0.8, 4.2286, 0.6065, [-2.0045, 1.0073, -0.8802], 0.6, 0, null, 0.1, null, [0.8, 0.9, 0.9, 0.9], 0.35, null, null, 0.95], [0.455, 0.6208, -0.5269, 1.758, 0.121, -0.0689, -0.4621, 0.8, 4.6056, 0.6065, [-2.0045, 1.0073, -0.8802], 0.8, 0, null, 0.1, null, [1.25, 1.5, 1.55, 1.55], 0.5, null, null, 1], [0.52, 0.5635, -0.6022, 1.8554, 0.118, -0.0812, -0.4618, 0.8, 4.9569, 0.6065, [-1.8207, 0.9349, -0.9017], 0.8, 0, null, 0.105, null, [1.3, 1.55, 1.6, 1.65], 0.7, null, null, 1], [0.59, 0.4095, -0.9399, 2.2638, 0.1191, -0.0872, -0.4463, 0.8, 5.4339, 0.6065, [-1.2187, 0.6534, -0.8097], 0.3, 0, null, 0.125, null, [1.3, 1.55, 1.6, 1.65], 0.9, [0.785, -0.539, -0.071], null, 1], [0.68, 1.2534, -1.0871, -2.5309, 0.1231, -0.0482, -0.4157, 0.8, 6.1494, 0.6065, [-0.0658, 0.7549, -0.5879], 0.1, 0, null, 0.15, null, [1.3, 1.55, 1.6, 1.65], 1, [0.785, -0.539, -0.071], null, 1], [0.88, 1.2534, -1.0871, -2.5309, 0.1276, -0.0485, -0.4155, 0.8, 6.1494, 0.55, [-0.0658, 0.7549, -0.5879], 0.1, 0.012, [-0.0609, 0.0187, 0.0013], 0.15, null, [0.5, 0.85, 1.5, 1.6], 1.2, [0.74, -0.57, 0.12], [0, 0, 0, 0], 1, [0, -0.004, 0]], [1, 1.2534, -1.0871, -2.5332, 0.1269, -0.0479, -0.4155, 0.8, 6.1494, 0.5594, [-0.0658, 0.7549, -0.5879], 0.1, 0.012, [-0.0609, 0.0187, 0.0013], 0.15, null, [[0.08, 0.4, 0.3], [0.15, 0.5, 0.35], 1.1, 1.2], 1.45, [0.7, -0.6, 0.3], [0, 0, 0.014, 0.018], 1, [0, -0.008, 0]], [1.13, 1.2534, -1.0871, -2.5362, 0.126, -0.0472, -0.4155, 0.8, 6.1494, 0.5712, [-0.0658, 0.7549, -0.5879], 0.1, 0.012, [-0.0609, 0.0187, 0.0013], [0, 0.04, 0.08, 0.2], null, [[0.05, 0.35, 0.25], [0.12, 0.42, 0.3], [0.5, 0.916, 0.5], [0.6, 0.95, 0.5]], 1.7, [0.7, -0.6, 0.3], [0, 0, 0.2, 0.35], 1, [0, -0.012, 0]], [1.25, 1.2534, -1.0871, -2.5391, 0.1251, -0.0465, -0.4155, 0.8, 6.1494, 0.5829, [-0.0658, 0.7549, -0.5879], 0.1, 0.012, [-0.0609, 0.0187, 0.0013], [0, 0.04, 0.08, 0.2], null, [[0.05, 0.35, 0.25], [0.1, 0.4, 0.3], [0.5, 0.9, 0.5], [0.6, 0.95, 0.5]], 1.7, [0.7, -0.6, 0.3], [0, 0, 0.2, 0.35], 1, [0, -0.012, 0]], [1.35, 1.2534, -1.0871, -2.5421, 0.1242, -0.0457, -0.4155, 0.8, 6.1494, 0.5947, [-0.0658, 0.7549, -0.5879], 0.1, 0.012, [-0.0609, 0.0187, 0.0013], [0, 0.04, 0.08, 0.2], null, [[0.05, 0.35, 0.25], [0.1, 0.4, 0.3], [0.5, 0.9, 0.5], [0.6, 0.95, 0.5]], 1.7, [0.7, -0.6, 0.3], [0, 0, 0.2, 0.35], 1, [0, -0.012, 0]], [1.5, 1.2534, -1.0871, -2.545, 0.1234, -0.045, -0.4155, 0.8, 6.1494, 0.6065, [-0.0658, 0.7549, -0.5879], 0.1, 0.012, [-0.0609, 0.0187, 0.0013], [0, 0.04, 0.08, 0.2], null, [[0.05, 0.35, 0.25], [0.1, 0.4, 0.3], [0.5, 0.9, 0.5], [0.6, 0.95, 0.5]], 1.7, [0.7, -0.6, 0.3], [0, 0, 0.2, 0.35], 1, [0, -0.012, 0]], [1.9, 1.2534, -1.0871, -2.5459, 0.1228, -0.0433, -0.4155, 0.8, 6.1494, 0.6138, [-0.0658, 0.7549, -0.5879], 0.1, 0.012, [-0.0609, 0.0187, 0.0013], [0, 0.04, 0.08, 0.2], null, [[0.08, 0.38, 0.25], [0.12, 0.42, 0.3], [0.5, 0.916, 0.5], [0.6, 0.974, 0.5]], 1.7, [0.7, -0.6, 0.3], [0, 0, 0.2, 0.35], 1, [0, -0.012, 0]], [2.05, 1.2534, -1.0871, -2.5384, 0.1247, -0.0429, -0.4155, 0.8, 6.1494, 0.5894, [-0.0658, 0.7549, -0.5879], 0.1, 0.012, [-0.0609, 0.0187, 0.0013], [0, 0.04, 0.08, 0.2], null, [[0.05, 0.35, 0.25], [0.14, 0.44, 0.3], [0.5, 0.932, 0.5], [0.6, 0.95, 0.5]], 1.7, [0.7, -0.6, 0.3], [0, 0, 0.2, 0.35], 1, [0, -0.012, 0]], [2.18, 1.2534, -1.0871, -2.5319, 0.1263, -0.0426, -0.4155, 0.8, 6.1494, 0.5683, [-0.0658, 0.7549, -0.5879], 0.1, 0.012, [-0.0609, 0.0187, 0.0013], [0, 0.04, 0.08, 0.2], null, [[0.02, 0.32, 0.25], [0.1, 0.4, 0.3], [0.5, 0.9, 0.5], [0.6, 0.926, 0.5]], 1.7, [0.7, -0.6, 0.3], [0, 0, 0.2, 0.35], 1, [0, -0.012, 0]], [2.31, 1.2534, -1.0871, -2.5254, 0.128, -0.0422, -0.4155, 0.8, 6.1494, 0.5471, [-0.0658, 0.7549, -0.5879], 0.1, 0.012, [-0.0609, 0.0187, 0.0013], [0, 0.04, 0.08, 0.2], null, [[0.05, 0.35, 0.25], [0.07, 0.37, 0.3], [0.5, 0.876, 0.5], [0.6, 0.95, 0.5]], 1.7, [0.7, -0.6, 0.3], [0, 0, 0.2, 0.35], 1, [0, -0.012, 0]], [2.44, 1.2534, -1.0871, -2.5189, 0.1296, -0.0419, -0.4155, 0.8, 6.1494, 0.526, [-0.0658, 0.7549, -0.5879], 0.1, 0.012, [-0.0609, 0.0187, 0.0013], [0, 0.04, 0.08, 0.2], null, [[0.07, 0.37, 0.25], [0.1, 0.4, 0.3], [0.5, 0.9, 0.5], [0.6, 0.966, 0.5]], 1.7, [0.7, -0.6, 0.3], [0, 0, 0.2, 0.35], 1, [0, -0.012, 0]], [2.6, 1.2534, -1.0871, -2.5109, 0.1316, -0.0415, -0.4155, 0.8, 6.1494, 0.5, [-0.0658, 0.7549, -0.5879], 0.1, 0.012, [-0.0609, 0.0187, 0.0013], [0, 0.04, 0.08, 0.2], null, [[0.05, 0.35, 0.25], [0.12, 0.42, 0.3], [0.5, 0.916, 0.5], [0.6, 0.95, 0.5]], 1.7, [0.7, -0.6, 0.3], [0, 0, 0.2, 0.35], 1, [0, -0.012, 0]], [3.05, 1.2534, -1.0871, -2.5282, 0.1281, -0.0458, -0.4155, 0.8, 6.1494, 0.5433, [-0.0658, 0.7549, -0.5879], 0.1, 0.012, [-0.0609, 0.0187, 0.0013], [0, 0.04, 0.08, 0.2], null, [[0.05, 0.35, 0.25], [0.1, 0.4, 0.3], [0.5, 0.9, 0.5], [0.6, 0.95, 0.5]], 1.7, [0.7, -0.6, 0.3], [0, 0, 0.2, 0.35], 1, [0, -0.012, 0]], [3.2, 1.2534, -1.0871, -2.5282, 0.1281, -0.0458, -0.4155, 0.8, 6.1494, 0.5433, [-0.0658, 0.7549, -0.5879], 0.1, 0.012, [-0.0609, 0.0187, 0.0013], [0, 0.04, 0.08, 0.2], null, [[0.05, 0.35, 0.25], [0.1, 0.4, 0.3], [0.5, 0.9, 0.5], [0.6, 0.95, 0.5]], 1.7, [0.7, -0.6, 0.3], [0, 0, 0.2, 0.35], 1, [0, -0.012, 0]], [3.28, 0.6538, -1.0401, 3.0731, 0.1259, -0.0465, -0.4349, 0.8, 6.0894, 0.5546, [-0.3908, 0.7842, -0.7938], 0.19, 0.0096, [-0.0487, 0.015, 0.001], 0, null, [0.6, 0.75, 0.95, 1.05], 1.2, [0.76, -0.56, 0.1], [0, 0, 0.12, 0.2], 0.8, [0, -0.006, 0]], [3.37, 0.1762, -0.7189, 2.4645, 0.1226, -0.0475, -0.464, 0.8, 5.9994, 0.5716, [-0.8855, 0.9122, -1.072], 0.325, 0.006, [-0.0305, 0.0094, 0.0006], 0.05, null, [1.25, 1.45, 1.5, 1.5], 0.65, null, [0, 0, 0.225, 0.325], 0.3], [3.42, 0.2012, -0.03, 2.2249, 0.1108, -0.0578, -0.4913, 0.8, 5.8794, 0.6, [-0.168, 1.4269, -2.5548], 0.55, 0, null, 0.1, null, [1.25, 1.45, 1.5, 1.5], 0.3, null, null, 0.08], [3.5, 0.2012, -0.03, 2.2249, 0.1903, -0.0755, -0.5067, 0.8, 5.7994, 0.6, [-0.168, 1.4269, -2.5548], 0.55, 0, null, 0.1, null, [1.25, 1.45, 1.5, 1.5], 0.3, null, null, 0], [3.555, -0.552, 0.6651, 2.937, 0.2034, -0.0821, -0.5067, 0.8, 5.2339, 0.6, [-0.2496, 1.0654, -2.0597], 0.5309, 0, null, 0.1, null, [1.25, 1.45, 1.5, 1.5], 0.3, null, null, 0], [3.6, -1.8732, 0.2981, -2.0675, 0.2003, -0.1213, -0.4435, 0.8, 4.5427, 0.6, [-0.0239, 0.6478, -1.7225], 0.5075, 0, null, 0.1, null, [0.6, 0.7, 0.8, 0.9], 0.3, null, null, 0], [3.645, -2.0854, -0.0284, -1.8741, 0.1617, -0.1026, -0.3869, 0.8, 4.8569, 0.6, [0.0683, 0.5273, -1.612], 0.5, 0, null, 0.1, null, [0.3, 0.25, 0.3, 0.35], 1, null, null, 0], [3.676, -2.0854, -0.0284, -1.8741, 0.1569, -0.1055, -0.3869, 0.8, 5.1711, 0.6, [0.0683, 0.5273, -1.612], 0.5, 0, null, 0.1, null, [0.3, 0.25, 0.3, 0.35], 1, null, null, 0], [3.71, -2.0854, -0.0284, -1.8741, 0.1474, -0.1055, -0.3869, 0.8, 6.2078, 0.6, [0.0683, 0.5273, -1.612], 0.5, 0, null, 0.1, null, [0.3, 0.25, 0.3, 0.35], 1, null, null, 0], [3.744, -2.0854, -0.0284, -1.8741, 0.1409, -0.1085, -0.3869, 0.8, 6.5848, 0.6, [0.0683, 0.5273, -1.612], 0.5, 0, null, 0.1, null, [0.3, 0.25, 0.3, 0.35], 1, null, null, 0], [3.778, -2.0854, -0.0284, -1.8741, 0.1373, -0.1115, -0.3869, 0.8, 7.0874, 0.6, [0.0683, 0.5273, -1.612], 0.5, 0, null, 0.1, null, [0.3, 0.25, 0.3, 0.35], 1, null, null, 0], [3.812, -2.0854, -0.0284, -1.8741, 0.1421, -0.1127, -0.3869, 0.8, 7.6843, 0.6, [0.0683, 0.5273, -1.612], 0.5, 0, null, 0.1, null, [0.3, 0.25, 0.3, 0.35], 1, null, null, 0], [3.846, -2.0854, -0.0284, -1.8741, 0.1522, -0.1174, -0.3869, 0.8, 8.6268, 0.6, [0.0683, 0.5273, -1.612], 0.5, 0, null, 0.1, null, [0.3, 0.25, 0.3, 0.35], 1, null, null, 0], [3.88, -2.0854, -0.0284, -1.8741, 0.1752, -0.1277, -0.4331, 0.8, 9.5693, 0.6, [0.0683, 0.5273, -1.612], 0.5, 0, null, 0.1, null, [0.8, 0.9, 1, 1.1], 0.3, null, null, 0], [3.914, -2.0854, -0.0284, -1.8741, 0.1752, -0.1277, -0.4331, 0.8, 10.983, 0.6, [0.0683, 0.5273, -1.612], 0.5, 0, null, 0.1, null, [1.25, 1.45, 1.5, 1.5], 0.3, null, null, 0], [3.95, -2.0854, -0.0284, -1.8741, 0.1641, -0.1127, -0.4331, 0.8, 11.0772, 0.6, [0.0683, 0.5273, -1.612], 0.5, 0, null, 0.1, null, [1.25, 1.45, 1.5, 1.5], 0.3, null, null, 0], [4.03, -2.1457, 0.6249, -1.9972, 0.1334, -0.1424, -0.4356, 1.175, 11.6113, 0.84, [-0.0842, 0.2756, -0.7701], 0.665, 0, null, 0.05, null, [1.25, 1.45, 1.5, 1.5], 0.35, null, null, 0], [4.15, -2.055, 1.279, -2.217, 0.022, -0.15, -0.362, 1.55, 12.5664, 1.08]], draw: [[0, 2.465, 1.347, 0.292, 0.114, -0.367, -0.43, 0.8, -1.441, 0.45], [0.14, 2.465, 1.347, 0.292, 0.059, -0.087, -0.43, 0.8, -4.582, 0.45], [0.3, 2.465, 1.347, 0.292, 0.039, -0.057, -0.43, 0.8, -10.866, 0.45], [0.45, 2.465, 1.347, 0.292, 0.039, -0.047, -0.43, 0.8, -17.149, 0.5], [0.58, 2.465, 1.347, 0.292, 0.044, -0.137, -0.43, 0.8, -18.72, 0.7], [0.8, -2.055, 1.279, -2.217, 0.022, -0.15, -0.362, 1.55, -18.85, 1.08]] }, grip: [0.035, 0.022, 0], ring: [0.08, 0.014, 0], draw: 'ring', drawDur: 1.05, raw: true, shift: [0.031, -0.038, 0.019] },
  m9: { name: 'Боуи', file: 'bowie', own: true, rot: [0, 0, 0], grip: [-0.055, 0, 0], draw: 'toss', drawDur: 0.85 },
  extrema: { name: 'Нож Extrema Ratio', file: 'extrema', rot: [0, Math.PI, 0], grip: [0.095, -0.004, 0], draw: 'twirl', drawDur: 0.8 },
  bayonet: { name: 'Штык-нож M9', file: 'm9bayonet', rot: [0, Math.PI, 0.4], grip: [0.068, -0.025, 0], draw: 'twirl', drawDur: 0.9 },
  huntsman: { name: 'Охотничий нож', file: 'huntsman', rot: [0, Math.PI, 0], grip: [0.075, 0.006, 0], draw: 'toss', drawDur: 0.95 },
  skeleton: { name: 'Нож «Скелет»', file: 'skeleton', own: true, rot: [0, 0, 0], grip: [-0.05, 0, 0], draw: 'twirl', drawDur: 0.8 },
  kukri: { name: 'Кукри', file: 'kukri', own: true, rot: [0, 0, 0], grip: [-0.06, -0.012, 0], draw: 'sheath', drawDur: 0.8 },
  stiletto: { name: 'Стилет', file: 'stiletto', own: true, size: 0.94, rot: [0, 0, 0], grip: [-0.062, 0, 0], draw: 'flip', drawDur: 0.8 },   // клинок складывается (узел blade)
  nomad: { name: 'Номад', file: 'nomad', own: true, rot: [0, 0, 0], grip: [-0.052, -0.004, 0], draw: 'flip', drawDur: 0.8 },
  machete: { name: 'Мачете', file: 'machete', rot: [0, 0, 0], grip: [-0.17, -0.007, 0], draw: 'toss', drawDur: 1.0, mr: [0.35, 0.6] },
};
// Удары керамбита: нож сидит в кулаке ровно так же, как в покое, движется только кисть.
// [время, точка ладони (камера, м), куда смотрят пальцы, куда смотрит ладонь]; null — стойка покоя
const KHITS = {
  // справа налево: клинок идёт впереди кисти
  a1: [[0, null], [0.06, [0.275, -0.175, -0.53], [-0.12, 0.3, -0.95], [-0.15, -0.95, -0.28]], [0.095, [0.19, -0.115, -0.63], [-0.34, 0.26, -0.9], [-0.18, -0.95, -0.25]], [0.13, [0.05, -0.08, -0.68], [-0.58, 0.24, -0.78], [-0.24, -0.96, -0.14]], [0.18, [-0.095, -0.095, -0.64], [-0.68, 0.24, -0.69], [-0.16, -0.97, -0.18]],
    [0.25, [-0.14, -0.14, -0.59], [-0.7, 0.26, -0.67], [-0.16, -0.97, -0.18]], [0.4, [0.0, -0.205, -0.55], [-0.62, 0.3, -0.72], [-0.24, -0.95, -0.18]], [0.66, null]],
  // обратно, слева направо: зацеп наружу
  a2: [[0, null], [0.06, [-0.09, -0.145, -0.55], [-0.7, 0.26, -0.67], [-0.18, -0.96, -0.18]], [0.095, [-0.03, -0.095, -0.65], [-0.66, 0.24, -0.7], [-0.2, -0.96, -0.15]], [0.13, [0.075, -0.075, -0.68], [-0.5, 0.26, -0.82], [-0.06, -0.96, -0.28]], [0.18, [0.2, -0.085, -0.62], [-0.3, 0.3, -0.9], [0.02, -0.95, -0.32]],
    [0.25, [0.23, -0.12, -0.575], [-0.26, 0.32, -0.91], [-0.02, -0.94, -0.33]], [0.4, [0.19, -0.185, -0.545], [-0.4, 0.33, -0.85], [-0.15, -0.94, -0.3]], [0.66, null]],
  // тяжёлый: рука ныряет и бьёт снизу вверх крюком, ладонь разворачивается к себе
  heavy: [[0, null], [0.09, [0.15, -0.215, -0.52], [-0.42, 0.3, -0.86], [-0.5, -0.85, -0.15]], [0.16, [0.12, -0.145, -0.57], [-0.36, 0.6, -0.71], [-0.85, -0.5, 0.05]], [0.225, [0.07, -0.045, -0.66], [-0.16, 0.88, -0.44], [-0.5, 0.3, 0.8]], [0.3, [0.085, 0.01, -0.63], [-0.08, 0.99, -0.12], [-0.15, 0.1, 0.98]],
    [0.45, [0.095, 0.002, -0.62], [-0.06, 0.99, -0.14], [-0.12, 0.1, 0.98]], [0.6, [0.115, -0.065, -0.57], [-0.28, 0.75, -0.6], [-0.8, -0.1, 0.55]], [0.76, [0.128, -0.15, -0.545], [-0.45, 0.4, -0.8], [-0.45, -0.88, -0.1]], [0.95, null]],
};
const hitKeys = (kd, gripR, innerQ) => {
  if (kd.hitKeys) return kd.hitKeys;
  const V = (a) => new THREE.Vector3(...a), basis = (f, n) => { f.normalize(); n.addScaledVector(f, -n.dot(f)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(f, n), f, n)); };
  const hf = V(kd.handF).normalize(), inv = innerQ.clone().multiply(new THREE.Quaternion().setFromAxisAngle(hf.clone(), kd.handRoll || 0)).multiply(basis(hf, V([0, 0.15, -1]))).invert(), vo = V(kd.vofs || [0, 0, 0]), D = kd.dist || 1, out = {};
  for (const id in KHITS) {
    out[id] = KHITS[id].map(([t, p, f, n]) => {
      if (!p) return [t, kd.pose[0], kd.pose[1], kd.pose[2], ...kd.hip, kd.roll, 0, kd.curl];
      const q = basis(V(f), V(n)).multiply(inv), e = new THREE.Euler().setFromQuaternion(q), x = V(p).add(gripR).sub(vo).sub(gripR.clone().applyQuaternion(q)).divideScalar(D);
      return [t, e.x, e.y, e.z, x.x, x.y, x.z, kd.roll, 0, kd.curl];
    });
    out[id].grip = true;
  }
  return (kd.hitKeys = out);
};
export const KNIFE_IDS = Object.keys(KNIVES);
export const knifeName = (cfg) => (KNIVES[cfg?.model] || KNIVES.butterfly).name;

// где у готовых моделей лезвие и рукоять, мм в плоскости ножа: кромка и верх спусков — от острия (для скина «Сага»)
const GUIDES = {
  karambit: { arc: true, edge: [[-94.5, -43], [-90, -32], [-83, -22], [-70, -9.5], [-60, -4], [-48, 1], [-35, 3.5], [-24, 4]], grind: [[-94, -40], [-90, -20], [-80, -1.5], [-66, 9], [-52, 14.5], [-40, 16.5], [-31, 13], [-26, 6]], handle: [[-37, 40], [-37, 30], [-43, 25], [-42, 20], [-35, 18.5], [-28, 14.5], [-23.5, 8], [-21.5, 0], [-14, -8], [100, -8], [100, 48], [0, 48]] },
  extrema: { edge: [[185, 4], [170.5, -10], [143, -12.4], [80, -13.4], [24, -13.4]], grind: [[183, 4], [170, 1.8], [143, 4], [60, 4.4], [30, 4.4], [24, -4]], handle: [[5, 45], [5, -35], [-160, -35], [-160, 45]] },
  m9bayonet: { edge: [[173, -19], [160, -26], [145, -29.6], [127, -30.6], [100, -27.4], [70, -22.6], [40, -18], [10, -13.2], [2, -12]], grind: [[170, -19], [140, -18], [112, -16], [84, -12], [45, -6], [8, 0], [2, -6]], handle: [[-11.5, 70], [-16.5, 20], [-19.5, -8], [-22, -40], [-170, -40], [-170, 70]] },
  huntsman: { edge: [[159, 17], [143, -7], [122, -14.5], [98, -20], [70, -23], [62, -16.5], [50, -15.2], [6, -15.8]], grind: [[155, 16], [140, 8], [120, 5], [60, 4.6], [10, 4.4], [6, -4]], handle: [[-3, 24], [-1.5, 0], [-3, -18], [-20, -45], [-160, -50], [-160, 40], [-20, 26]] },
  machete: { edge: [[338, -20], [300, -19], [270, -18], [100, -16], [-8, -14]], grind: [[334, -8], [318, 2], [280, 6], [150, 5], [0, 3], [-8, -6]], handle: [[-11.7, 40], [-11.7, -30], [-140, -30], [-140, 40]] },
};
function guideMatrix(kd, q, ks, g, gripLocal, model, mesh) {   // деталь -> плоскость ножа (у керамбита — плоскость самой модели)
  const m = new THREE.Matrix4(); for (let o = mesh; o && o !== model; o = o.parent) { o.updateMatrix(); m.premultiply(o.matrix); }
  if (!kd.raw) m.premultiply(new THREE.Matrix4().compose(gripLocal.clone().sub(g), q, new THREE.Vector3(ks, ks, ks)));
  return m;
}
function buildModelKnife(kd, cfg, opts, stats, src) {
  const env = opts.envMap || null;
  const group = new THREE.Group(); group.name = 'weapon-knife';
  const inner = new THREE.Group(); inner.rotation.y = Math.PI / 2; group.add(inner);
  const hold = new THREE.Group(); inner.add(hold);
  const gripLocal = new THREE.Vector3(-0.065, 0.0, 0);
  // модель: поворот в систему ножа и сдвиг, чтобы точка хвата легла в ладонь
  const model = src.scene.clone(true);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...kd.rot));
  model.quaternion.copy(q);
  const ks = kd.size || 1; model.scale.setScalar(ks);   // масштаб модели ножа (керамбит в CS2 крупнее)
  const g = new THREE.Vector3(...kd.grip).applyQuaternion(q).multiplyScalar(ks);
  model.position.copy(gripLocal).sub(g);
  const skin = cfg.skin && cfg.skin !== 'default' ? cfg.skin : null;
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    let m = o.material;
    if (kd.own) { o.material = knifeMaterial(o, skin, env); return; }
    const mo = kd.mats?.[m.name];
    if (kd.dark) m = new THREE.MeshStandardMaterial({ color: 0x34383e, metalness: 0.85, roughness: 0.32, roughnessMap: brushedTexture() });
    else if (mo) m = new THREE.MeshStandardMaterial({ color: mo[0], metalness: mo[1], roughness: mo[2], roughnessMap: mo[1] > 0.5 ? brushedTexture() : null });
    else if (kd.raw) m = m.clone();
    else if (kd.mr) { m = m.clone(); m.metalness = kd.mr[0]; m.roughness = kd.mr[1]; }
    else { m = m.clone(); m.metalness = Math.max(m.metalness, 0.55); m.roughness = Math.min(m.roughness, 0.45); }
    m.envMap = env; m.envMapIntensity = 1.1;
    o.material = skin === 'knife-saga' ? makeSagaMaterial(Object.assign(o, { material: m }), env, { id: kd.file, guide: GUIDES[kd.file] }, guideMatrix(kd, q, ks, g, gripLocal, model, o)) : skin ? makeTexturedSkinMaterial(skin, m, env) : m;
  });
  const fb = kd.draw === 'flip' && model.getObjectByName('blade'), fold = fb ? (u) => { fb.rotation.z = -Math.PI * u; } : null;   // стилет: клинок складывается в рукоять, 0 — раскрыт
  // вращение при доставании: вокруг кольца (керамбит) или вокруг точки хвата
  const spin = new THREE.Group(); hold.add(spin);
  const piv = kd.ring ? new THREE.Vector3(...kd.ring).applyQuaternion(q).multiplyScalar(ks).add(model.position) : gripLocal.clone();
  spin.position.copy(piv); model.position.sub(piv); spin.add(model);
  if (kd.shift) spin.position.add(new THREE.Vector3(...kd.shift));   // керамбит: кольцо надето на указательный палец
  // острие: самая дальняя от ладони вершина
  group.updateMatrixWorld(true);
  const holdInv = hold.matrixWorld.clone().invert();
  let best = -1; const tipPos = new THREE.Vector3(), v = new THREE.Vector3();
  model.traverse((o) => {
    if (!o.isMesh) return;
    const pa = o.geometry.attributes.position, mtx = new THREE.Matrix4().multiplyMatrices(holdInv, o.matrixWorld);
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i).applyMatrix4(mtx);
      const d = v.distanceToSquared(gripLocal);
      if (d > best) { best = d; tipPos.copy(v); }
    }
  });
  const tip = new THREE.Object3D(); tip.position.copy(tipPos).sub(spin.position); spin.add(tip);
  const mk = (x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); inner.add(o); return o; };
  inner.updateMatrix();
  const gripR = gripLocal.clone().applyMatrix4(inner.matrix);
  return {
    id: 'knife', cfg, group, inner, scale: 1, melee: true, scope: null, dot: null, stats, zoom: 1,
    muzzle: tip, tip, sight: mk(0.03, 0.03, 0), sightInfo: { iron: true, r: 0 }, fore: null, ammoAnchor: mk(-0.05, 0.03, -0.02),
    gripR, hip: new THREE.Vector3(...(kd.hip || [0.14, -0.13, -0.36])).multiplyScalar(kd.dist || 1).sub(gripR).add(new THREE.Vector3(...(kd.vofs || [0, 0, 0]))),   // vofs — сдвиг всей руки на экране (и в покое, и в анимациях)
    gripMarkerR: mk(gripLocal.x, gripLocal.y, 0), gripMarkerL: null,
    k: { hold, spin, fold, keys: kd.keys ? { ...kd.keys, ...hitKeys(kd, gripR, inner.quaternion) } : null, spin0: kd.spin0 || 0, curl0: kd.curl ?? null, handF: kd.handF || null, hqIdle: kd.handRoll ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...(kd.handF || [0.55, -0.83, 0])).normalize(), kd.handRoll) : null, shIdle: kd.shIdle || null, hip0: (kd.hip || [0.14, -0.13, -0.36]).map(v => v * (kd.dist || 1)), dist: kd.dist || 1, thumbDir: kd.thumbDir || null, thumbCurl: kd.thumbCurl, idxIdle: kd.idxIdle, spinBase: spin.position.clone(), shiftIdle: kd.shiftIdle ? new THREE.Vector3(...kd.shiftIdle) : null, roll: kd.roll || 0, spinAxis: kd.ring ? new THREE.Vector3(0, 0, 1).applyQuaternion(q) : null, pose: kd.pose, type: kd.draw, drawDur: kd.drawDur, bladePivot: null, bitePivot: null, ts: 0, tb: 0, t: 10, draw: opts.lite ? 1 : 0, inspect: -1, attack: -1, heavy: false, ent: null },
    parts: null, anim: { fire: 9, reload: 0 },
  };
}

// ---------- сборка ----------
export function buildKnife(id, cfg, opts, stats) {
  const kd = KNIVES[cfg.model] || KNIVES.butterfly;
  if (cfg.skin && !skinFits(SKIN_BY_ID[cfg.skin] || {}, 'knife', cfg.model)) cfg = { ...cfg, skin: 'default' };   // роспись другой модели
  const src = kd.file && assets.knives?.[kd.file];
  if (src) return buildModelKnife(kd, cfg, opts, stats, src);
  const env = opts.envMap || null, lib = assets.knives?.[kd.asset]?.scene, skin = cfg.skin && cfg.skin !== 'default' ? cfg.skin : null;
  const group = new THREE.Group(); group.name = 'weapon-knife';
  const inner = new THREE.Group(); inner.rotation.y = Math.PI / 2; group.add(inner);
  const hold = new THREE.Group(); inner.add(hold);              // система ладони: держим безопасную рукоять
  const part = (name, parent) => {
    const o = lib?.getObjectByName(name)?.clone(true); if (!o) return;
    o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.material = knifeMaterial(m, skin, env, !!opts.lite && !opts.hires, opts.lite && !opts.hires ? cfg.st || 0 : 'me'); } }); parent.add(o); return o;
  };
  const safe = new THREE.Group(); safe.position.set(0, PIV, 0); hold.add(safe); part('safe', safe);
  const bladePivot = new THREE.Group(); bladePivot.position.set(0, PIV, 0); hold.add(bladePivot);
  const blade = part('blade', bladePivot); if (blade) blade.position.set(0, -PIV, 0);
  const bitePivot = new THREE.Group(); bitePivot.position.set(0, -2 * PIV, 0); bladePivot.add(bitePivot); part('bite', bitePivot);
  const tip = new THREE.Object3D(); tip.position.set(0.121, -PIV + 0.0095, 0); bladePivot.add(tip);

  const mk = (x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); inner.add(o); return o; };
  const gripLocal = new THREE.Vector3(-0.065, 0.0, 0);
  inner.updateMatrix();
  const gripR = gripLocal.clone().applyMatrix4(inner.matrix);
  const out = {
    id, cfg, group, inner, scale: 1, melee: true, scope: null, dot: null, stats, zoom: 1,
    muzzle: tip, tip, sight: mk(0.03, 0.03, 0), sightInfo: { iron: true, r: 0 }, fore: null, ammoAnchor: mk(-0.05, 0.03, -0.02),
    gripR, hip: new THREE.Vector3(0.14, -0.13, -0.36).sub(gripR), gripMarkerR: mk(gripLocal.x, gripLocal.y, 0), gripMarkerL: null,
    k: { hold, bladePivot, bitePivot, type: 'butterfly', drawDur: 0.62, ts: 0, tb: 0, t: 10, draw: 0, inspect: -1, attack: -1, heavy: false, ent: null },
    parts: null, anim: { fire: 9, reload: 0 },
  };
  setOpen(out, opts.lite ? 0 : 1);
  return out;
}

// ---------- анимации ----------
const _qRoll = new THREE.Quaternion(), _xAxis = new THREE.Vector3(1, 0, 0);
const ease = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const seg = (t, a, b) => ease((t - a) / (b - a));
function setOpen(km, closed) { km.k.ts = Math.PI * closed; km.k.tb = Math.PI * closed; apply(km); }
function apply(km) {
  const k = km.k;
  if (!k.bladePivot) return;
  k.bladePivot.rotation.z = k.ts; k.bitePivot.rotation.z = k.tb;
}

export function knifeDraw(km) { km.k.draw = 0; km.k.inspect = -1; km.k.attack = -1; }
export function knifeInspect(km) { if (km.k.attack < 0) { km.k.inspect = 0; } }
export function knifeAttack(km, heavy) {
  const k = km.k; k.attack = 0; k.heavy = heavy; k.inspect = -1; k.draw = 1;   // удар обрывает доставание: после удара рука не возвращается к нему
  if (!heavy) k.alt = !k.alt;
}
export const KNIFE_POSE = [0.45, 0.55, 0.35, -1.2];
export const ATTACK_TIME = { light: 0.42, heavy: 0.95 };
export const HIT_AT = { light: 0.12, heavy: 0.22 };

// анимация по ключевым кадрам (снята с видео): [время, поворот группы X,Y,Z, кисть x,y,z, поворот ножа вокруг рукояти, оборот на пальце]
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _ea = new THREE.Euler(), _eb = new THREE.Euler(), _qh = new THREE.Quaternion(), _qh2 = new THREE.Quaternion();
const NOROT = [0, 0, 0], _palmN = new THREE.Vector3(0, 0.15, -1).normalize(), _vo = new THREE.Vector3(), _vs = new THREE.Vector3(), _vs2 = new THREE.Vector3(), _vt = new THREE.Vector3(), _vt2 = new THREE.Vector3();
const lerp = (a, b, u) => a + (b - a) * u;
const _fc = [0, 0, 0, 0], _fr = [0, 0, 0, 0], _sp = [0, 0, 0, 0], _ro = [0, 0, 0];
const spreadOf = (v, f) => (Array.isArray(v) ? v[f] : v * [1, 0, 1, 1.6][f]);   // сведение пальца: число → как в setCurl
const segOf = (v) => (Array.isArray(v) ? v : [v * 1.05, v * 1.25, v * 0.85]);   // как в setCurl
const fingerCurl = (r, f) => r[16]?.[f] ?? (f === 0 ? (r[15] ?? (r[9] ?? 0.92) * 0.89) : (r[9] ?? 0.92));
function keyedPose(K, t) {
  let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1], u = ease((t - a[0]) / (b[0] - a[0]));
  _qa.setFromEuler(_ea.set(a[1], a[2], a[3])).slerp(_qb.setFromEuler(_eb.set(b[1], b[2], b[3])), u);
  const w = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));   // оборот на пальце — равномерно, без остановок на ключах
  // поворот кисти относительно ножа (a[10] — эйлер в системе хвата; нож при этом остаётся на месте) и сгиб большого пальца (a[11])
  const hq = a[10] || b[10] ? _qh.setFromEuler(_ea.set(...(a[10] || NOROT))).slerp(_qh2.setFromEuler(_eb.set(...(b[10] || NOROT))), u) : null;
  const th = a[11] != null || b[11] != null ? lerp(a[11] ?? 0.83, b[11] ?? 0.83, u) : null;
  const ho = lerp(a[12] ?? 0, b[12] ?? 0, u);   // сдвиг ножа от ладони (к камере, когда ладонь к ней), м
  // a[13] — сдвиг ножа вдоль ладони (в системе хвата), м: рукоять под пальцы, большой палец сбоку
  const hs = a[13] || b[13] ? _vs.fromArray(a[13] || NOROT).lerp(_vs2.fromArray(b[13] || NOROT), u) : null;
  // a[14] — сведение пальцев вместе (рад): число — все к среднему; массив [указательный, средний, безымянный, мизинец] — каждый свой
  // (+ — к среднему, у среднего + — к указательному)
  const spA = a[14] ?? 0, spB = b[14] ?? 0;
  const sp = Array.isArray(spA) || Array.isArray(spB) ? _sp.map((_, f) => lerp(spreadOf(spA, f), spreadOf(spB, f), u)) : lerp(spA, spB, u);
  // a[15] — свой сгиб указательного (он продет в кольцо и держит нож, пока остальные пальцы раскрыты)
  const ix = a[15] != null || b[15] != null ? lerp(a[15] ?? (a[9] ?? 0.92) * 0.89, b[15] ?? (b[9] ?? 0.92) * 0.89, u) : null;
  // a[16] — сгиб каждого пальца [указательный, средний, безымянный, мизинец]: пальцы сжимаются и разжимаются по очереди
  // сгиб может быть по фалангам [1, 2, 3] (рад) — тогда смешиваем по фалангам
  const fc = a[16] || b[16] ? _fc.map((_, f) => {
    const va = fingerCurl(a, f), vb = fingerCurl(b, f);
    if (!Array.isArray(va) && !Array.isArray(vb)) return lerp(va, vb, u);
    const A = segOf(va), B = segOf(vb); return A.map((x, i) => lerp(x, B[i], u));
  }) : null;
  // a[17] — где кольцо на указательном (0 — у ладони, 1 — средний сустав); a[18] — куда смотрит большой палец (система хвата)
  const ra = lerp(a[17] ?? 0.4, b[17] ?? 0.4, u);
  const tdw = lerp(a[18] ? 1 : 0, b[18] ? 1 : 0, u);
  const td = tdw > 0 ? _vt.fromArray(a[18] || b[18]).lerp(_vt2.fromArray(b[18] || a[18]), u).normalize() : null;
  // a[19] — поворот пальцев вокруг своей оси [указательный, средний, безымянный, мизинец]
  const fr = a[19] || b[19] ? _fr.map((_, f) => lerp(a[19]?.[f] ?? 0, b[19]?.[f] ?? 0, u)) : null;
  // a[20] — рука согнута (локоть внизу у камеры, видно только начало предплечья): 0 — вытянута, 1 — согнута (viewarms)
  const ab = lerp(a[20] ?? 0, b[20] ?? 0, u);
  // a[21] — сдвиг кольца от оси указательного [вдоль пальцев, вбок к большому пальцу, от ладони], м (viewarms)
  const ro = a[21] || b[21] ? _ro.map((_, i) => lerp(a[21]?.[i] ?? 0, b[21]?.[i] ?? 0, u)) : null;
  return { q: _qa, x: lerp(a[4], b[4], u), y: lerp(a[5], b[5], u), z: lerp(a[6], b[6], u), roll: lerp(a[7], b[7], u), spin: lerp(a[8], b[8], w), curl: lerp(a[9] ?? 0.92, b[9] ?? 0.92, u), hq, th, ho, hs, sp, ix, fc, ra, td, tdw, fr, ab, ro };
}
// в позе покоя нож сдвинут в кулаке так, чтобы кольцо было надето на указательный палец (вес — как у хвата покоя)
function placeSpin(k) { if (k.shiftIdle) k.spin.position.copy(k.spinBase).addScaledVector(k.shiftIdle, k.handW ?? 1); }
// поза ключей → 49 чисел (пропуски заполнены тем, чем их и так заменяет viewarms): сглаживаем и смешиваем все суставы сразу
const KN = 49, _kp = new Float64Array(KN), _kp0 = new Float64Array(KN), _kq = new THREE.Quaternion(), _khq = new THREE.Quaternion(), _khs = new THREE.Vector3(), _ktd = new THREE.Vector3();
const handWAt = (k, K, t) => {   // хват покоя (handF) плавно уходит после первого ключа и возвращается к последнему, если они — поза покоя
  if (K.grip) return 1;   // удар: хват не меняется
  const n = K.length, P = k.pose, isIdle = (r) => P && Math.abs(r[1] - P[0]) + Math.abs(r[2] - P[1]) + Math.abs(r[3] - P[2]) < 1e-3;
  return isIdle(K[0]) && t < K[1][0] ? 1 - ease(t / K[1][0]) : isIdle(K[n - 1]) && t > K[n - 2][0] ? ease((t - K[n - 2][0]) / (K[n - 1][0] - K[n - 2][0])) : 0;
};
function flatPose(k, K, t, o) {
  const s = keyedPose(K, t), q = s.q, h = s.hq, ix = s.ix ?? s.curl * (0.89 + ((k.idxIdle ?? 0.89) - 0.89) * handWAt(k, K, t));
  o[0] = q.x; o[1] = q.y; o[2] = q.z; o[3] = q.w; o[4] = s.x; o[5] = s.y; o[6] = s.z; o[7] = s.roll; o[8] = s.spin; o[9] = s.curl;
  o[10] = h ? h.x : 0; o[11] = h ? h.y : 0; o[12] = h ? h.z : 0; o[13] = h ? h.w : 1;
  o[14] = s.th ?? Math.min(1, s.curl * 0.9); o[15] = s.ho;
  o[16] = s.hs ? s.hs.x : 0; o[17] = s.hs ? s.hs.y : 0; o[18] = s.hs ? s.hs.z : 0;
  for (let f = 0; f < 4; f++) {
    o[19 + f] = spreadOf(s.sp, f); const c = segOf(s.fc ? s.fc[f] : f === 0 ? ix : s.curl); o[24 + f * 3] = c[0]; o[25 + f * 3] = c[1]; o[26 + f * 3] = c[2]; o[41 + f] = s.fr ? s.fr[f] : 0;
  }
  o[23] = ix; o[36] = s.ra; o[37] = s.td ? s.td.x * s.tdw : 0; o[38] = s.td ? s.td.y * s.tdw : 0; o[39] = s.td ? s.td.z * s.tdw : 0; o[40] = s.tdw; o[45] = s.ab;
  for (let i = 0; i < 3; i++) o[46 + i] = s.ro ? s.ro[i] : 0;
  return o;
}
const KLAG = (i) => i < 4 ? 0.01 : i < 10 ? 0 : i >= 24 && i < 36 ? 0.006 + 0.008 * Math.floor((i - 24) / 3) : i >= 41 && i < 45 ? 0.006 + 0.008 * (i - 41) : 0;
function trackOf(k, K) {
  if (K.bk) return K.bk;
  const S = K === k.keys.insp ? 0.04 : K === k.keys.draw ? 0.026 : 0.012, L = S < 0.02 ? 0.35 : 1, D = K[K.length - 1][0], pv = new Float64Array(KN);
  let first = true;
  return (K.bk = bake((t, o) => {   // знак кватернионов — без скачков от ключа к ключу
    flatPose(k, K, t, o);
    if (!first) for (const q of [0, 10]) if (o[q] * pv[q] + o[q + 1] * pv[q + 1] + o[q + 2] * pv[q + 2] + o[q + 3] * pv[q + 3] < 0) for (let i = q; i < q + 4; i++) o[i] = -o[i];
    first = false; pv.set(o);
  }, D, KN, () => S, (i) => KLAG(i) * L));
}
const kAng = (i) => i === 8, kVmax = (i) => i < 4 ? 9 : i < 7 ? 1.6 : i === 8 ? 14 : i < 14 ? 8 : i < 19 && i > 14 ? 0.3 : i >= 46 ? 0.2 : 8;
function animateKeyed(km, K, t, dt = 0) {
  const k = km.k, H = k.hip0, T = trackOf(k, K), o = read(T, t, _kp), kind = K === k.keys.insp ? 14 : K === k.keys.draw ? 18 : 27;
  // плавный переход из предыдущей позы (удар из удара или из осмотра) — с той скоростью, с какой рука шла
  const cut = K !== k.kRows || t < k.kT - 1e-4, I = k.inert || (k.inert = new Inert(KN, kAng, [0, 10], kVmax));
  if (!k.kRows || (cut && K === k.keys.draw)) I.reset();
  k.kRows = K; k.kT = t;
  I.step(o, dt, cut, kind, cut ? read(T, Math.max(0, t - dt), _kp0) : o);
  const tw = Math.max(0, Math.min(1, o[40])), s = { q: _kq.set(o[0], o[1], o[2], o[3]).normalize(), x: o[4], y: o[5], z: o[6], roll: o[7], spin: o[8], curl: o[9], hq: _khq.set(o[10], o[11], o[12], o[13]).normalize(), th: o[14], ho: o[15],
    hs: _khs.set(o[16], o[17], o[18]), sp: [o[19], o[20], o[21], o[22]], ix: o[23], fc: [0, 1, 2, 3].map((f) => [o[24 + f * 3], o[25 + f * 3], o[26 + f * 3]]), ra: o[36],
    td: tw > 1e-3 ? _ktd.set(o[37], o[38], o[39]).normalize() : null, tdw: tw, fr: [o[41], o[42], o[43], o[44]], ab: o[45], ro: [o[46], o[47], o[48]] };
  k.lastOk = true;
  k.ts = 0; k.tb = 0; k.curl = s.curl; k.handQ = s.hq; k.thumbK = s.th; k.handOff = s.ho; k.fSpread = s.sp; k.fIdx = s.ix; k.fCurls = s.fc; k.ringAt = s.ra; k.thumbH = s.td; k.thumbHW = s.tdw; k.fRoll = s.fr; k.armBend = s.ab; k.ringOfs = s.ro;
  // веса хвата покоя и кольца тоже не прыгают при смене клипа
  const hw = handWAt(k, K, t), rw = K === k.keys.insp ? 1 - hw : 0;
  if (cut) { k.hwO = I.ok > 1 ? (k.handL ?? hw) - hw : 0; k.rwO = I.ok > 1 ? (k.ringL ?? rw) - rw : 0; k.cutT = 0; } else k.cutT += dt;
  const fd = (1 + kind * k.cutT) * Math.exp(-kind * k.cutT);
  k.handW = k.handL = hw + k.hwO * fd;
  // осмотр: кольцо всё время надето на указательный палец (нож вращается вокруг него) — нож подтягивается к пальцу в viewarms
  k.ringW = k.ringL = rw + k.rwO * fd;
  k.spin.quaternion.setFromAxisAngle(k.spinAxis, s.spin + k.spin0).premultiply(_qRoll.setFromAxisAngle(_xAxis, s.roll));
  k.hold.rotation.set(0, 0, 0);
  placeSpin(k);
  // осмотр: нож лежит на ладони — сдвинут от неё по нормали ладони (кисть повёрнута на hq)
  if (s.ho && s.hq) k.spin.position.addScaledVector(_vo.copy(_palmN).applyQuaternion(s.hq), s.ho);
  if (s.hs) k.spin.position.add(s.hs);
  const D = k.dist;   // все позиции ключей отодвигаются от камеры (меньше руки, то же место на экране)
  return { px: s.x * D - H[0], py: s.y * D - H[1], pz: s.z * D - H[2], q: s.q, rx: 0, ry: 0, rz: 0, roll: 0, tilt: 0, twist: 0 };
}

/** Обновляет позу ножа на экране ПК. Возвращает смещение/поворот группы (добавляются к положению у бедра). */
export function animateKnife(km, dt, screen = false) {
  const k = km.k, h = k.hold;
  if (k.tscale !== undefined) dt *= k.tscale;   // отладка: замедление анимации
  k.t += dt;
  // на экране ПК — анимации, как в CS2, где ведёт кисть (knifeanim.js); керамбит — свои ключи ниже, VR — прежняя поза
  const C = screen && !k.keys && KNIFE_CLIPS[km.cfg.model || 'butterfly'];
  k.hk2 = !!C;
  if (screen && !k.warm) {   // дорожки остальных клипов — заранее, по одной, чтобы первый осмотр не подтормозил
    k.warm = true;
    if (C) warmKnife(C);
    else if (k.keys) Object.values(k.keys).filter((K) => Array.isArray(K) && Array.isArray(K[0]) && !K.bk).forEach((K, i) => setTimeout(() => trackOf(k, K), 30 * (i + 1)));
  }
  if (C) {
    const o = stepKnife(km, C, dt);
    h.rotation.set(0, 0, 0);
    // размер ножа в руке и место хвата — как в CS2 (vs, go в knifeanim.js): масштаб вокруг ладони, go > 0 — ладонь ближе к торцу рукояти
    const vs = C.vs || 1; h.scale.setScalar(vs); h.position.set(-0.065 * (1 - vs) + (C.go || 0), C.gy || 0, 0);
    if (k.spin) k.spin.rotation.set(0, 0, 0);
    if (k.fold) k.fold(k.bl); apply(km);
    return o;
  }
  if (k.fold) k.fold(0);
  h.scale.setScalar(1); h.position.set(0, 0, 0);
  // ножи с ключевыми кадрами (керамбит): доставание и осмотр как в CS2, покой — своя поза
  k.curl = k.curl0;   // сжатие кулака в покое (null — обычное)
  k.handW = k.handL = 1; k.ringL = 0; k.lastOk = false; k.handQ = null; k.thumbK = null; k.handOff = 0; k.fSpread = 0; k.fIdx = null; k.fCurls = null; k.ringW = 0; k.ringAt = null; k.thumbH = null; k.thumbHW = 0; k.fRoll = null; k.armBend = 0; k.ringOfs = null;
  if (k.keys) {
    if (k.draw < 1 && k.keys.draw) {
      k.draw = Math.min(1, k.draw + dt / k.keys.draw[k.keys.draw.length - 1][0]);
      return animateKeyed(km, k.keys.draw, k.draw * k.keys.draw[k.keys.draw.length - 1][0], dt);
    }
    // удары как в CS2: лёгкие чередуются (справа налево и обратно), тяжёлый — рука ныряет и вскидывается вверх
    const AK = k.attack >= 0 ? k.keys[k.heavy ? 'heavy' : k.alt ? 'a1' : 'a2'] : null;
    if (AK) {
      k.attack += dt; const T = AK[AK.length - 1][0];
      if (k.attack < T) return animateKeyed(km, AK, k.attack, dt);
      k.attack = -1;
    }
    if (k.inspect >= 0 && k.attack < 0 && k.keys.insp) {
      k.inspect += dt; const T = k.keys.insp[k.keys.insp.length - 1][0];
      if (k.inspect < T) return animateKeyed(km, k.keys.insp, k.inspect, dt);
      k.inspect = -1;
    }
  }
  // базовая поза: клинок чуть вверх и повёрнут плашмя к камере, как держат нож в шутерах
  const P = k.pose || KNIFE_POSE;   // [наклон группы, рыскание, крен, поворот вокруг рукояти]
  let ts = 0, tb = 0, rx = P[3], ry = P[1], rz = P[2], px = 0, py = 0, pz = 0;
  // раскрытие при доставании: клинок с «кусачей» рукоятью делают полный оборот вокруг оси
  let spin = 0, roll = 0, tilt = 0, twist = 0;
  if (k.draw < 1) {
    k.draw = Math.min(1, k.draw + dt / (k.drawDur || 0.62));
    const d = k.draw;
    // как в CS2: нож выходит снизу справа с наклоном и доводится в стойку, пока идёт трюк
    const rise = 1 - seg(d, 0, 0.42), settle = Math.sin(Math.PI * seg(d, 0.35, 1));
    py += -0.2 * rise * rise + 0.012 * settle; px += 0.05 * rise; pz += 0.04 * rise;
    rz += -0.55 * rise; ry += -0.35 * rise;
    if (k.type === 'butterfly') {
      ts = Math.PI * (1 - seg(d, 0.05, 0.55));
      tb = Math.PI * (1 - seg(d, 0.3, 0.95));
      rx += -0.9 * (1 - seg(d, 0.2, 1)); py += -0.06 * (1 - seg(d, 0, 0.7));
    } else if (k.type === 'ring') {
      // керамбит как в CS2: рука выходит снизу справа поднятой (пальцы вверх), нож висит на указательном
      // пальце и делает три оборота через кольцо, потом кисть опускается в хват
      const up = 1 - seg(d, 0.62, 0.95);
      spin = -Math.PI * 6 * (1 - seg(d, 0.04, 0.68));
      tilt += 1.2 * up; twist += -1.5 * up;
      px += 0.09 * up - 0.05 * rise; py += 0.11 * up + 0.1 * rise; pz += -0.01 * up;
    } else if (k.type === 'toss') {
      // подбрасывает и ловит — оборот клинка через голову
      spin = Math.PI * 2 * seg(d, 0.3, 0.8);
      py += 0.1 * Math.sin(Math.PI * seg(d, 0.28, 0.82));
      pz += -0.03 * Math.sin(Math.PI * seg(d, 0.28, 0.82));
    } else if (k.type === 'flip') {
      // выкидной клинок (стилет): клинок выбрасывается из рукояти щелчком, потом прокрутка в пальцах
      spin = Math.PI * (1 - seg(d, 0.32, 0.46));
      rx += -Math.PI * 2 * seg(d, 0.55, 0.9);
    } else {
      // прокрутка вдоль рукояти при доставании снизу
      rx += -Math.PI * 4 * (1 - seg(d, 0.05, 0.8));
      py += -0.08 * (1 - seg(d, 0, 0.6)); ry += 0.3 * (1 - seg(d, 0.3, 1));
    }
  }
  // осмотр (F) как в CS2: кисть подносит нож ближе к центру, поворачивает его плашмя к себе,
  // потом другой стороной и обухом вверх, у каждого ножа свой трюк в середине
  if (k.inspect >= 0 && k.type === 'ring') {
    // осмотр керамбита (CS2): оборот на пальце, кисть встаёт вертикально тыльной стороной к себе
    // (кольцо сверху, клинок вниз), держит, снова прокрут на пальце и возврат в хват
    k.inspect += dt; const t = k.inspect;
    const up = seg(t, 0.25, 0.7) * (1 - seg(t, 3.0, 3.5));
    spin += -Math.PI * 2 * seg(t, 0, 0.45) - Math.PI * 4 * seg(t, 2.85, 3.45);
    tilt += 1.25 * up + 0.08 * Math.sin(t * 1.7) * up; twist += -1.45 * up + 0.1 * Math.sin(Math.PI * seg(t, 0.7, 2.8)) * up;
    px += 0.07 * up; py += 0.125 * up + 0.02 * Math.sin(Math.PI * seg(t, 2.8, 3.5)); pz += 0.05 * up;
    if (t > 3.6) k.inspect = -1;
  } else if (k.inspect >= 0) {
    k.inspect += dt; const t = k.inspect;
    const lift = seg(t, 0, 0.4) * (1 - seg(t, 2.3, 2.75));
    px += -0.06 * lift; py += 0.045 * lift; pz += 0.03 * lift;
    roll = 1.15 * seg(t, 0.15, 0.6) - 1.9 * seg(t, 1.45, 1.95) + 0.75 * seg(t, 2.25, 2.75);
    tilt = 0.25 * Math.sin(Math.PI * seg(t, 1.45, 2.3));
    if (k.type === 'butterfly') {
      tb += Math.PI * 2 * seg(t, 0.6, 0.95) + Math.PI * 2 * seg(t, 1.0, 1.35);                    // рукоять «бабочкой» два оборота
      ts += Math.PI * (seg(t, 0.75, 0.95) - seg(t, 1.15, 1.35));                                    // сложить и раскрыть
    } else if (k.type === 'ring') {
      spin += -Math.PI * 2 * seg(t, 0.6, 1.0) - Math.PI * 2 * seg(t, 1.0, 1.4);                     // два оборота на пальце в кольце
    } else if (k.type === 'toss') {
      spin += Math.PI * 2 * seg(t, 0.75, 1.3); py += 0.06 * Math.sin(Math.PI * seg(t, 0.72, 1.33)); // подбросить и поймать
    } else if (k.type === 'flip') {
      spin += Math.PI * (seg(t, 0.7, 0.82) - seg(t, 1.15, 1.27));                                   // сложить и выкинуть клинок
    } else {
      rx += Math.PI * 2 * seg(t, 0.65, 1.35);                                                       // прокрутка в пальцах
    }
    if (t > 2.75) k.inspect = -1;
  }
  // удары: лёгкий — взмах справа налево, тяжёлый — укол вперёд
  if (k.attack >= 0) {
    k.attack += dt; const t = k.attack;
    if (!k.heavy) {
      const sw = seg(t, 0, 0.14), back = seg(t, 0.18, ATTACK_TIME.light), dir = k.alt ? -1 : 1;
      // лёгкие удары чередуются: справа налево и обратно (как в CS2)
      ry += dir * 1.1 * (1 - back) * (0.9 - 1.8 * sw); rz += -0.6 * (1 - back) * sw; px += dir * -0.12 * (1 - back) * (sw - 0.5) - 0.02 * (1 - back); pz += -0.08 * (1 - back) * sw;
      if (t > ATTACK_TIME.light) k.attack = -1;
    } else {
      const wind = seg(t, 0, 0.16), thrust = seg(t, 0.16, 0.24), back = seg(t, 0.4, ATTACK_TIME.heavy);
      if (k.type === 'ring') {
        // тяжёлый удар керамбитом: кисть вскидывается вверх-вправо и рубит вниз вперёд
        py += (0.22 * wind - 0.26 * thrust) * (1 - back); px += (0.06 * wind - 0.08 * thrust) * (1 - back); pz += (0.03 * wind - 0.16 * thrust) * (1 - back);
        tilt += (0.5 * wind - 0.9 * thrust) * (1 - back); twist += 0.5 * (wind - thrust) * (1 - back);
      } else {
        pz += (0.06 * wind - 0.26 * thrust) * (1 - back); rx += (0.2 * wind - 0.35 * thrust) * (1 - back); py += 0.03 * thrust * (1 - back);
        ry += 0.12 * (1 - back) * thrust;
      }
      if (t > ATTACK_TIME.heavy) k.attack = -1;
    }
  }
  // лёгкое покачивание
  rz += Math.sin(k.t * 1.3) * 0.015; py += Math.sin(k.t * 2.1) * 0.002;
  k.ts = ts; k.tb = tb; apply(km);
  if (k.spin) {
    placeSpin(k);
    if (k.spinAxis) k.spin.quaternion.setFromAxisAngle(k.spinAxis, spin + k.spin0); else k.spin.rotation.z = spin;
    if (k.roll) k.spin.quaternion.premultiply(_qRoll.setFromAxisAngle(_xAxis, k.roll));   // поворот вокруг рукояти через кольцо
  }
  // повороты вокруг рукояти (ось X системы ножа)
  h.rotation.set(rx, 0, 0);     // рукоять лежит на оси X — поворот идёт вокруг неё
  return { px, py, pz, rx: P[0], ry, rz, roll, tilt, twist };
}
