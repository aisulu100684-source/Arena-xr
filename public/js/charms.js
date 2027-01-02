// Брелоки на оружии: фигурка на кольце висит на петле с левого бока ствола и раскачивается сама.
// Физика — двойной маятник: кольцо и фигурка на шарнирах, тяжесть, отскок от бока оружия, вращение вокруг оси.
import * as THREE from 'three';
import { assets } from './assets.js?v=202701020522';

export const CHARMS = [
  { id: 'none', name: 'Без брелока' },
  { id: 'chick', name: 'Курочка' }, { id: 'duck', name: 'Уточка' }, { id: 'cat', name: 'Чёрный кот' }, { id: 'snowman', name: 'Снеговик' }, { id: 'bomb', name: 'Бомбочка' },
  { id: 'skull', name: 'Черепок' }, { id: 'dice', name: 'Кубик удачи' }, { id: 'bullet', name: 'Золотой патрон' }, { id: 'heart', name: 'Рубиновое сердце' }, { id: 'crystal', name: 'Кристалл' },
];
export const CHARM_BY_ID = Object.fromEntries(CHARMS.map(c => [c.id, c]));
export const charmArt = (id) => `assets/charms/${id}.webp`;

// место петли на модели (метры, ствол по -Z): [x бока, y, z, y нижнего края рядом — ниже него брелок может уйти под оружие]
const MOUNTS = {
  ak: [-0.0178, -0.046, -0.035, -0.078], m4: [-0.0129, -0.058, -0.1, -0.13], smg: [-0.021, -0.07, 0, -0.115], shotgun: [-0.0148, -0.012, -0.147, -0.055], sniper: [-0.0143, -0.075, -0.2, -0.108],
  deagle: [-0.0161, -0.036, -0.19, -0.056], usp: [-0.0111, -0.041, -0.142, -0.046], glock: [-0.014, -0.041, -0.128, -0.046],
};
export const mountOf = (id, cfg) => MOUNTS[id === 'pistol' ? cfg.model || 'deagle' : id];

const SCALE = 1.12, RING = 0.0086, LOOP = 0.00053, OUT = 0.0036;   // размер фигурок; длина кольца; зазор ушка в кольце; вынос петли от бока
const G = 8.5, STEP = 1 / 240, VMAX = 1.05, CAM_K = 0.3;            // тяжесть; шаг расчёта; предел скорости фигурки, м/с; какую долю рывка камеры чувствует брелок

let parts = null;   // имя -> { geo, com, back }
function charmParts() {
  if (parts || !assets.charms) return parts;
  parts = {};
  assets.charms.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position; let y = 0, back = 0;
    for (let i = 0; i < p.count; i++) { y += p.getY(i); back = Math.min(back, p.getZ(i)); }
    parts[o.name] = { geo: o.geometry, k: o.scale.x, com: Math.max(0.006, -y / p.count * o.scale.x), back: -back * o.scale.x };
  });
  return parts;
}
// один материал на все фигурки: цвет, шероховатость, металл и свечение лежат в вершинах
const mats = new Map();
function charmMaterial(env) {
  const key = env ? env.uuid : ''; if (mats.has(key)) return mats.get(key);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMap: env || null, metalness: 0, color: 0xa8a8a8, envMapIntensity: 0.9 }); m.name = 'charm';
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec3 _rm; varying vec3 vRM;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = _rm;');
    s.fragmentShader = 'varying vec3 vRM;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;')
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vRM.y * ${env ? '1.0' : '0.35'};`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * max(vRM.z - 0.03, 0.0) * 2.2;');
  };
  m.customProgramCacheKey = () => 'charm1' + (env ? 'e' : '');
  mats.set(key, m); return m;
}

const _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _c = new THREE.Matrix4(), _ci = new THREE.Matrix4(), _b = new THREE.Matrix4();
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), _ac = new THREE.Vector3(), _d = new THREE.Vector3(), _d2 = new THREE.Vector3(), _dv = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _o = new THREE.Vector3(), _up = new THREE.Vector3(), _fw = new THREE.Vector3(), _t = new THREE.Vector3();

export class Charm {
  constructor(id, mount, env, lite) {
    const P = charmParts(), f = P[id]; this.id = id; this.mount = mount; this.lite = lite;
    this.root = new THREE.Group(); this.root.name = 'charm';
    const mat = charmMaterial(env), mk = (p) => { const m = new THREE.Mesh(p.geo, mat); m.matrixAutoUpdate = false; m.receiveShadow = !lite; m.frustumCulled = lite; this.root.add(m); return m; };
    this.lug = mk(P.lug); this.ring = mk(P.ring); this.body = mk(f);
    this.k = f.k * SCALE; this.L1 = RING * SCALE; this.L2 = (LOOP + f.com) * SCALE; this.R2 = f.back * SCALE * 0.92; this.R1 = 0.0012;
    // петля: осью наружу от бока оружия (бок смотрит в -X)
    this.lug.matrix.compose(_p.set(mount[0] - OUT, mount[1], mount[2]), _q.setFromAxisAngle(_y.set(0, 1, 0), -Math.PI / 2), _s.setScalar(P.lug.k * SCALE));
    this.p1 = new THREE.Vector3(); this.p2 = new THREE.Vector3(); this.v1 = new THREE.Vector3(); this.v2 = new THREE.Vector3(); this.o1 = new THREE.Vector3(); this.o2 = new THREE.Vector3();
    this.a0 = new THREE.Vector3(); this.c0 = new THREE.Vector3(); this.z = new THREE.Vector3(-1, 0, 0); this.tw = 0; this.tv = 0; this.fresh = true; this.acc = 0; this.vA = new THREE.Vector3();
    this.reset(); this.place(_m.identity());
  }
  /** Повис спокойно (оружие только достали или возродился). */
  reset() { this.fresh = true; }

  /** group — оружие; cam — камера, к которой оно прикреплено (null — в руке VR или у другого игрока); mir — рисуется зеркально (левая рука). */
  update(dt, group, cam = null, mir = false, k = CAM_K) {
    _m.copy(group.matrixWorld);
    // от лица игрока: движение ствола относительно камеры брелок чувствует целиком, а повороты и бег — частью
    if (cam) {
      _ci.copy(cam.matrixWorld).invert(); _m.premultiply(_ci); _ac.set(this.mount[0] - OUT, this.mount[1], this.mount[2]).applyMatrix4(_m);
      cam.matrixWorld.decompose(_p, _q, _s);
      if (mir) { _p.x = -_p.x; _q.set(_q.x, -_q.y, -_q.z, _q.w); }   // зеркальный слой: считаем в отражённом мире, где оружие не отражено
      _qc.copy(_q); _c.compose(_p, _q, _s); _m.premultiply(_c);
    }
    _m.decompose(_p, _q, _s); const s = _s.x; _p.set(0, 0, 0);
    _a.set(this.mount[0] - OUT, this.mount[1], this.mount[2]).applyMatrix4(_m);
    _x.set(1, 0, 0).applyQuaternion(_q); _y.set(0, 1, 0).applyQuaternion(_q); _fw.set(0, 0, -1).applyQuaternion(_q);
    const L1 = this.L1 * s, L2 = this.L2 * s, rest = dt > 0.25;
    if (this.fresh || rest) {
      this.fresh = false; this.p1.set(0, -L1, 0); this.p2.set(0, -L1 - L2, 0); this.v1.set(0, 0, 0); this.v2.set(0, 0, 0); this.tw = this.tv = 0; this.acc = 0;
      this.a0.copy(_a); if (cam) this.c0.copy(_ac); this.z.copy(_x).negate(); this.vA.set(0, 0, 0); this.settle(s, L1, L2); dt = 0;
    }
    if (dt > 0) {
      // рывок точки подвеса за кадр -> толчок фигурке в обратную сторону
      _dv.subVectors(_a, this.a0); let full = 0;
      if (cam) { _d.subVectors(_ac, this.c0).applyQuaternion(_qc); full = 1; _dv.sub(_d); this.c0.copy(_ac); }
      this.a0.copy(_a); if (_dv.lengthSq() > 4) _dv.set(0, 0, 0);   // телепорт
      _dv.multiplyScalar(k / dt); if (full) _dv.addScaledVector(_d, 1 / dt);
      _d2.subVectors(this.vA, _dv); this.vA.copy(_dv);
      if (_d2.length() > 1.6) _d2.setLength(1.6);
      this.acc = Math.min(this.acc + dt, 0.05); const n = Math.floor(this.acc / STEP); this.acc -= n * STEP;
      if (!n) this.vA.add(_d2);   // шага в этом кадре нет — толчок дождётся следующего
      else { _d2.divideScalar(n); for (let i = 0; i < n; i++) this.step(s, L1, L2); }
    }
    this.place(_mi.copy(_m).invert(), s);
  }
  settle(s, L1, L2) { _d2.set(0, 0, 0); for (let i = 0; i < 150; i++) this.step(s, L1, L2, 0.94); this.v1.set(0, 0, 0); this.v2.set(0, 0, 0); this.tw = this.tv = 0; }

  // один шаг: _d2 — толчок от движения подвеса, _x/_y — оси оружия в мире
  step(s, L1, L2, drag = 0.9955) {
    const { p1, p2, v1, v2, o1, o2 } = this, h = STEP;
    v1.add(_d2); v2.add(_d2); v1.y -= G * h; v2.y -= G * h; v1.multiplyScalar(drag * 0.985); v2.multiplyScalar(drag);
    const sp = v2.length(); if (sp > VMAX) v2.multiplyScalar(VMAX / sp); if (v1.length() > VMAX) v1.setLength(VMAX);
    // фигурка крутится вокруг своей оси: толчки вдоль ствола закручивают, кольцо возвращает лицом наружу
    this.tv += (-this.tw * 90 - this.tv * 2.6) * h + _d2.dot(_fw) * 9 + v2.dot(_fw) * 14 * h; this.tw = THREE.MathUtils.clamp(this.tw + this.tv * h, -1.5, 1.5);
    o1.copy(p1); o2.copy(p2); p1.addScaledVector(v1, h); p2.addScaledVector(v2, h);
    let hit = false;
    for (let k = 0; k < 6; k++) {
      _t.subVectors(p2, p1); let l = _t.length() || 1e-6, e = (l - L2) / l; p1.addScaledVector(_t, e * 0.8); p2.addScaledVector(_t, -e * 0.2);
      l = p1.length() || 1e-6; p1.multiplyScalar(L1 / l);
      hit = this.wall(p2, this.R2 * s, s) || hit; this.wall(p1, this.R1 * s, s);
    }
    v1.subVectors(p1, o1).divideScalar(h);
    _t.subVectors(p2, o2).divideScalar(h);
    if (hit) { const vn = v2.dot(_x); _t.multiplyScalar(0.994); if (vn > 0.12) _t.addScaledVector(_x, -vn * 0.32); this.tv *= 0.985; }   // стук о бок: лёгкий отскок и трение
    v2.copy(_t);
  }
  // бок и низ оружия рядом с петлёй: внутрь нельзя, выталкиваем по кратчайшему пути
  wall(p, r, s) {
    const X = p.dot(_x) - OUT * s + r, Y = this.mount[3] * s - (this.mount[1] * s + p.dot(_y)) - r;   // X > 0 — зашёл в бок, Y < 0 — выше нижнего края
    if (X <= 0 || Y >= 0) return false;
    if (X < -Y || X < r * 1.5) p.addScaledVector(_x, -X); else p.addScaledVector(_y, Y);
    return true;
  }
  place(inv, s = 1) {
    // кольцо: верх на петле, плоскостью вдоль бока; фигурка: ушко на низу кольца, лицом наружу
    const set = (mesh, from, up, twist, k, off) => {
      _o.copy(_x).negate(); _z.copy(_o).addScaledVector(up, -_o.dot(up)); const l = _z.length();
      if (l < 0.35) { _t.copy(this.z).addScaledVector(up, -this.z.dot(up)).normalize(); _z.lerp(_t, 1 - l / 0.35); }
      _z.normalize(); if (mesh === this.body) this.z.copy(_z);
      if (twist) _z.applyAxisAngle(up, twist);
      _t.crossVectors(up, _z); _b.makeBasis(_t, up, _z); _q.setFromRotationMatrix(_b);
      _p.copy(from).addScaledVector(up, -off * s).add(_a); mesh.matrix.compose(_p, _q, _s.setScalar(k * s)).premultiply(inv); mesh.matrixWorldNeedsUpdate = true;
    };
    if (this.fresh) { _x.set(1, 0, 0); _a.set(this.mount[0] - OUT, this.mount[1], this.mount[2]); this.p1.set(0, -this.L1, 0); this.p2.set(0, -this.L1 - this.L2, 0); }
    set(this.ring, _d.set(0, 0, 0), _up.copy(this.p1).negate().normalize(), this.tw * 0.35, this.ringK ||= charmParts().ring.k * SCALE, RING * SCALE / 2);
    set(this.body, this.p1, _up.subVectors(this.p1, this.p2).normalize(), this.tw, this.k, LOOP * SCALE);
  }
}

/** Вешает брелок из cfg на собранное оружие. */
export function attachCharm(wm, id, cfg, env, lite) {
  const m = mountOf(id, cfg); if (!m || !cfg.charm || cfg.charm === 'none' || !charmParts()?.[cfg.charm]) return null;
  const c = new Charm(cfg.charm, m, env, lite); wm.group.add(c.root); return c;
}
