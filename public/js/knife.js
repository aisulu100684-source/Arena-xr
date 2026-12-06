// Нож-бабочка (балисонг): модель строится кодом, чтобы обе рукояти честно вращались
// вокруг своих осей — это нужно для раскрытия, «флипов» при осмотре и складывания.
// Ось X — вдоль клинка (как у моделей оружия), толщина — по Z.
import * as THREE from 'three';
import { makeSkinMaterial, SKIN_BY_ID } from './skins.js?v=202612060932';

const K = 8;            // геометрия в «дециметрах»: узоры скинов (по координатам) получают нужный масштаб
const PIV = 0.0065;     // оси рукоятей: у обуха (+Y, безопасная) и у лезвия (−Y, «кусачая»)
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

// ---------- сборка ----------
export function buildKnife(id, cfg, opts, stats) {
  const G = geometries(), env = opts.envMap || null;
  const hm = handleMaterial(cfg.skin, env), bm = bladeMaterial(cfg.skin, env);
  const group = new THREE.Group(); group.name = 'weapon-knife';
  const inner = new THREE.Group(); inner.rotation.y = Math.PI / 2; group.add(inner);
  const hold = new THREE.Group(); inner.add(hold);              // система ладони: держим безопасную рукоять
  const scaled = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.scale.setScalar(1 / K); m.castShadow = true; return m; };
  const safe = new THREE.Group(); safe.position.set(0, PIV, 0); hold.add(safe);
  safe.add(scaled(G.safe, hm), scaled(G.pin, pinMat));
  const bladePivot = new THREE.Group(); bladePivot.position.set(0, PIV, 0); hold.add(bladePivot);
  const blade = scaled(G.blade, bm); blade.position.set(0, -PIV, 0); bladePivot.add(blade);
  const bitePivot = new THREE.Group(); bitePivot.position.set(0, -2 * PIV, 0); bladePivot.add(bitePivot);
  bitePivot.add(scaled(G.bite, hm), scaled(G.pin, pinMat));
  const latch = scaled(G.latch, pinMat); latch.position.set(-HL + 0.011, -0.0068, 0); bitePivot.add(latch);
  const tip = new THREE.Object3D(); tip.position.set(0.112, -PIV + 0.0035, 0); bladePivot.add(tip);

  const mk = (x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); inner.add(o); return o; };
  const gripLocal = new THREE.Vector3(-0.065, 0.0, 0);
  inner.updateMatrix();
  const gripR = gripLocal.clone().applyMatrix4(inner.matrix);
  const out = {
    id, cfg, group, inner, scale: 1, melee: true, scope: null, dot: null, stats, zoom: 1,
    muzzle: tip, tip, sight: mk(0.03, 0.03, 0), sightInfo: { iron: true, r: 0 }, fore: null, ammoAnchor: mk(-0.05, 0.03, -0.02),
    gripR, hip: new THREE.Vector3(0.115, -0.125, -0.33).sub(gripR), gripMarkerR: mk(gripLocal.x, gripLocal.y, 0), gripMarkerL: null,
    k: { hold, bladePivot, bitePivot, ts: 0, tb: 0, t: 10, draw: 0, inspect: -1, attack: -1, heavy: false, ent: null },
    parts: null, anim: { fire: 9, reload: 0 },
  };
  setOpen(out, opts.lite ? 0 : 1);
  return out;
}

// ---------- анимации ----------
const ease = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const seg = (t, a, b) => ease((t - a) / (b - a));
function setOpen(km, closed) { km.k.ts = Math.PI * closed; km.k.tb = Math.PI * closed; apply(km); }
function apply(km) {
  const k = km.k;
  k.bladePivot.rotation.z = k.ts; k.bitePivot.rotation.z = k.tb;
}

export function knifeDraw(km) { km.k.draw = 0; km.k.inspect = -1; km.k.attack = -1; }
export function knifeInspect(km) { if (km.k.attack < 0) { km.k.inspect = 0; } }
export function knifeAttack(km, heavy) { km.k.attack = 0; km.k.heavy = heavy; km.k.inspect = -1; }
export const ATTACK_TIME = { light: 0.42, heavy: 0.95 };
export const HIT_AT = { light: 0.12, heavy: 0.22 };

/** Обновляет позу ножа на экране ПК. Возвращает смещение/поворот группы (добавляются к положению у бедра). */
export function animateKnife(km, dt) {
  const k = km.k, h = k.hold;
  k.t += dt;
  // базовая поза: клинок чуть вверх и повёрнут плашмя к камере, как держат нож в шутерах
  let ts = 0, tb = 0, rx = -0.75, ry = 0.12, rz = 0.22, px = 0, py = 0, pz = 0;
  // раскрытие при доставании: клинок с «кусачей» рукоятью делают полный оборот вокруг оси
  if (k.draw < 1) {
    k.draw = Math.min(1, k.draw + dt / 0.62);
    const d = k.draw;
    ts = Math.PI * (1 - seg(d, 0.05, 0.55));
    tb = Math.PI * (1 - seg(d, 0.3, 0.95));
    rx += -0.9 * (1 - seg(d, 0.2, 1)); py += -0.06 * (1 - seg(d, 0, 0.7));
  }
  // осмотр (F): «флипы» — рукоять крутится вокруг клинка, нож закрывается/открывается, прокрутка в пальцах
  if (k.inspect >= 0) {
    k.inspect += dt; const t = k.inspect;
    const lift = seg(t, 0, 0.35) * (1 - seg(t, 2.35, 2.7));
    rx += -0.5 * lift; ry += 0.45 * lift; px += -0.05 * lift; py += 0.05 * lift; pz += 0.04 * lift;
    tb += Math.PI * 2 * seg(t, 0.35, 0.8) + Math.PI * 2 * seg(t, 0.85, 1.3);                     // два оборота рукояти
    ts += Math.PI * (seg(t, 0.55, 0.85) - seg(t, 1.05, 1.35));                                     // складывание и раскрытие
    rx += Math.PI * 2 * seg(t, 1.45, 2.05);                                                        // прокрутка вокруг рукояти
    rz += 0.5 * Math.sin(Math.PI * seg(t, 2.05, 2.4));
    if (t > 2.7) k.inspect = -1;
  }
  // удары: лёгкий — взмах справа налево, тяжёлый — укол вперёд
  if (k.attack >= 0) {
    k.attack += dt; const t = k.attack;
    if (!k.heavy) {
      const sw = seg(t, 0, 0.14), back = seg(t, 0.18, ATTACK_TIME.light);
      ry += 1.1 * (1 - back) * (0.9 - 1.8 * sw); rz += -0.6 * (1 - back) * sw; px += -0.12 * (1 - back) * sw; pz += -0.08 * (1 - back) * sw;
      if (t > ATTACK_TIME.light) k.attack = -1;
    } else {
      const wind = seg(t, 0, 0.16), thrust = seg(t, 0.16, 0.24), back = seg(t, 0.4, ATTACK_TIME.heavy);
      pz += (0.06 * wind - 0.26 * thrust) * (1 - back); rx += (0.2 * wind - 0.35 * thrust) * (1 - back); py += 0.03 * thrust * (1 - back);
      ry += 0.12 * (1 - back) * thrust;
      if (t > ATTACK_TIME.heavy) k.attack = -1;
    }
  }
  // лёгкое покачивание
  rz += Math.sin(k.t * 1.3) * 0.015; py += Math.sin(k.t * 2.1) * 0.002;
  k.ts = ts; k.tb = tb; apply(km);
  // повороты вокруг рукояти (ось X системы ножа)
  h.rotation.set(rx, 0, 0);     // рукоять лежит на оси X — поворот идёт вокруг неё
  return { px, py, pz, rx: 0.18, ry, rz };
}
