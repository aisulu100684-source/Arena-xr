// Аватар другого игрока или бота: реалистичный солдат (CC0), анимации ходьбы/бега во все стороны,
// руки держат оружие через IK, корпус наклоняется по направлению взгляда, хитбоксы, ник.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { assets } from './assets.js?v=202701020739';
import { buildWeapon, disposeWeapon, WEAPONS, NADE_IDS } from './weapons.js?v=202701020739';
import { buildNade } from './nademodels.js?v=202701020739';
import { makeSoldierMaterial, makeSoldierDepthMaterial, hashStr, setSoldierCamo } from './charmat.js?v=202701020739';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _seg = new THREE.Line3(), _cp = new THREE.Vector3(), _rp = new THREE.Vector3();
const _sa = new THREE.Vector3(), _sb = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _m = new THREE.Matrix4();
const HEIGHT = 1.8;
const LOCO = {
  stand: { idle: 'Idle', slow: ['Walk', 'WalkBack', 'WalkLeft', 'WalkRight'], fast: ['Run', 'RunBack', 'RunLeft', 'RunRight'], slowV: 1.5, fastV: 4.2 },
  crouch: { idle: 'CrouchIdle', slow: ['CrouchWalk', 'CrouchBack', 'CrouchLeft', 'CrouchRight'], fast: ['CrouchWalk', 'CrouchBack', 'CrouchLeft', 'CrouchRight'], slowV: 1.3, fastV: 2 },
};

/** Позиция камеры (для переключения детализации); main.js обновляет каждый кадр. */
export const viewer = { pos: new THREE.Vector3(), lodDist: 14 };

function makeNameTag(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = 'bold 30px Segoe UI, Roboto, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(250, g.measureText(text).width + 24);
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.roundRect((256 - w) / 2, 10, w, 44, 10); g.fill();
  g.fillStyle = color; g.fillText(text, 128, 33);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true }));
  sp.scale.set(0.8, 0.2, 1);
  return sp;
}

// поворачивает кость так, чтобы направление «кость → точка child» смотрело в worldDir
export function aimBone(bone, childWorld, targetWorld) {
  bone.getWorldPosition(_v);
  const from = _v2.subVectors(childWorld, _v).normalize(), to = _v3.subVectors(targetWorld, _v).normalize();
  if (from.lengthSq() < 1e-8 || to.lengthSq() < 1e-8) return;
  _q.setFromUnitVectors(from, to);
  bone.getWorldQuaternion(_q2);
  bone.parent.getWorldQuaternion(_q3).invert();
  bone.quaternion.copy(_q3.multiply(_q.multiply(_q2)));
  bone.updateMatrixWorld(true);
}
const _S = new THREE.Vector3(), _E = new THREE.Vector3(), _H = new THREE.Vector3(), _T = new THREE.Vector3(), _P = new THREE.Vector3(), _E2 = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3();
// двухзвенный IK: плечо → локоть → кисть к точке target, локоть тянется к pole
export function solveArm(upper, fore, hand, target, pole) {
  upper.getWorldPosition(_S); fore.getWorldPosition(_E); hand.getWorldPosition(_H);
  const a = _S.distanceTo(_E), b = _E.distanceTo(_H);
  _T.copy(target);
  _d.subVectors(_T, _S); let dist = _d.length();
  const maxD = (a + b) * 0.999; if (dist > maxD) { _d.multiplyScalar(maxD / dist); dist = maxD; _T.copy(_S).add(_d); }
  _d.normalize();
  _n.subVectors(pole, _S); _n.addScaledVector(_d, -_n.dot(_d)).normalize();
  const cosA = THREE.MathUtils.clamp((a * a + dist * dist - b * b) / (2 * a * Math.max(dist, 1e-4)), -1, 1);
  _E2.copy(_S).addScaledVector(_d, a * cosA).addScaledVector(_n, a * Math.sqrt(1 - cosA * cosA));
  aimBone(upper, _E, _E2);
  hand.getWorldPosition(_H);
  aimBone(fore, _H, _T);
}

// мягкая тень под ногами: без неё на слабых настройках солдат будто висит в воздухе
let _blob = null;
function blobShadow() {
  if (!_blob) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 3, 32, 32, 31);
    r.addColorStop(0, 'rgba(0,0,0,0.62)'); r.addColorStop(0.45, 'rgba(0,0,0,0.34)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    _blob = { geo: new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2), mat: new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) };
  }
  const m = new THREE.Mesh(_blob.geo, _blob.mat); m.position.y = 0.025; m.renderOrder = 1; return m;
}

// граната в правой руке у бойца (левая свободна)
function heldNade(id) {
  const group = new THREE.Group(), m = buildNade(id, true), at = (y) => { const o = new THREE.Object3D(); o.position.y = y; group.add(o); return o; }; m.scale.setScalar(1.15); m.rotation.y = -0.8; group.add(m);
  return { group, gripR: new THREE.Vector3(0, -0.02, 0), gripMarkerR: at(-0.02), muzzle: at(0.1) };
}
export class Avatar {
  constructor(scene, { name = 'Игрок', bot = false, envMap = null, camo = null, tagColor = null } = {}) {
    this.scene = scene; this.envMap = envMap; this.bot = bot; this.name = name;
    const src = assets.soldier;
    this.root = new THREE.Group();
    this.model = SkeletonUtils.clone(src.scene);
    // размеры модели известны (рамку скинированной сетки до первой позы считать нельзя)
    const k = HEIGHT / 1.865;
    this.model.scale.setScalar(k);
    this.model.position.y = 0.022 * k;
    this.root.add(this.model);
    this.bones = {};
    this.seed = hashStr((bot ? 'bot:' : '') + name);
    let mat = null;
    this.model.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (o.isSkinnedMesh) {
        if (!mat) mat = makeSoldierMaterial(o.material, { seed: this.seed, bot, camo });
        o.material = mat; o.customDepthMaterial = makeSoldierDepthMaterial(mat);
        o.castShadow = true; o.frustumCulled = false;
        if (o.name === 'BodyFar') this.far = o; else this.near = o;
      }
    });
    this.mat = mat;
    // three.js убирает из имён узлов точки и двоеточия — ищем так же
    const bn = (n) => this.bones[THREE.PropertyBinding.sanitizeNodeName(n)];
    this.bone = bn;
    this.spine = [bn('DEF-spine.001'), bn('DEF-spine.002'), bn('DEF-spine.003')].filter(Boolean);
    this.head = bn('DEF-head'); this.neck = bn('DEF-neck');
    this.armR = [bn('DEF-upper_arm.R'), bn('DEF-forearm.R'), bn('DEF-hand.R'), bn('DEF-f_middle.01.R')];
    this.armL = [bn('DEF-upper_arm.L'), bn('DEF-forearm.L'), bn('DEF-hand.L'), bn('DEF-f_middle.01.L')];

    this.blob = blobShadow(); this.root.add(this.blob);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const clip of src.animations) this.actions[clip.name] = this.mixer.clipAction(clip);
    this.current = null; this.play('Idle');

    this.tag = makeNameTag(name, tagColor || (bot ? '#ff9b9b' : '#ffffff'));
    this.tag.position.y = 2.1; this.root.add(this.tag);
    // оружие держится в «прицельной» системе: точка у правого плеча, наклон по взгляду
    this.aim = new THREE.Group(); this.aim.position.set(-0.14, 1.42, 0.02); this.root.add(this.aim);
    this.weapon = null; this.weaponId = null;
    scene.add(this.root);
    this.alive = true; this.pitch = 0; this.crouch = false; this.deathT = 0; this.hitT = 0; this.shootT = 0;
    this.vel = new THREE.Vector3(); this.lastPos = null;
  }

  play(name, fade = 0.2, speed = 1) {
    const a = this.actions[name]; if (!a) return;
    a.timeScale = speed;
    if (this.current === a) return;
    a.reset().fadeIn(fade).play();
    if (this.current) this.current.fadeOut(fade);
    this.current = a;
  }

  hitReact() { if (this.alive) this.hitT = 0.25; }

  setWeapon(id, cfg) {
    const key = id + JSON.stringify(cfg);
    if (this.weaponKey === key) return;
    this.weaponKey = key;
    disposeWeapon(this.weapon);
    this.weapon = NADE_IDS.includes(id) ? heldNade(id) : buildWeapon(id, cfg, { lite: true, envMap: this.envMap });
    this.weaponId = id;
    const g = this.weapon.group;
    // ствол по +Z — туда смотрит модель; нож — остриём вперёд и чуть вверх, как в боевой стойке
    const pistol = id === 'pistol' || NADE_IDS.includes(id), knife = id === 'knife';
    g.rotation.set(knife ? -0.35 : 0, Math.PI, knife ? 0.25 : 0);
    if (knife) g.scale.setScalar(1.3); // иначе издалека нож не разглядеть
    // рукоять — в точку правой кисти относительно плеча
    const hand = knife ? new THREE.Vector3(0.03, -0.24, 0.42) : pistol ? new THREE.Vector3(0.1, -0.08, 0.42) : new THREE.Vector3(0.03, -0.1, 0.17); // приклад в плечо, оружие на уровне щеки
    g.updateMatrix();
    const gr = this.weapon.gripR.clone().applyMatrix4(g.matrix).sub(g.position);
    g.position.copy(hand).sub(gr);
    this.aim.add(g);
  }

  // команда в режиме бомбы: расцветка формы и цвет имени над головой
  setTeamLook(camo, tagColor) {
    setSoldierCamo(this.mat, camo);
    this.root.remove(this.tag); this.tag.material.map.dispose();
    this.tag = makeNameTag(this.name ?? '', tagColor); this.tag.position.y = 2.1; this.root.add(this.tag);
  }
  setName(name) {
    this.name = name;
    this.root.remove(this.tag); this.tag.material.map.dispose();
    this.tag = makeNameTag(name, '#ffffff'); this.tag.position.y = 2.1; this.root.add(this.tag);
  }

  // state: pos (у ног), yaw, pitch, moving, shooting, crouch
  update(dt, st) {
    // скорость считаем по смещению — так работают и боты, и игроки по сети
    if (this.lastPos && dt > 0) {
      _v.subVectors(st.pos, this.lastPos).divideScalar(dt); _v.y = 0;
      if (_v.lengthSq() > 400) _v.set(0, 0, 0); // телепорт/возрождение
      this.vel.lerp(_v, Math.min(1, dt * 10));
    }
    this.lastPos = (this.lastPos || new THREE.Vector3()).copy(st.pos);
    this.root.position.copy(st.pos);
    this.root.rotation.y = st.yaw + Math.PI;
    this.pitch = st.pitch || 0; this.crouch = !!st.crouch; this.rest = st.rest || null;   // rest — оружие опущено наискось поперёк груди [вниз, влево, высота, вперёд, вбок]
    if (st.shooting) this.shootT = 0.12;
    this.shootT = Math.max(0, this.shootT - dt);

    // в тени дома солдат темнее: луч к солнцу от груди, раз в ~0,1 с
    if (viewer.inSun && (this._sunT = (this._sunT ?? Math.random() * 0.1) - dt) <= 0) { this._sunT = 0.1; this._sun = viewer.inSun(_v.copy(st.pos).setY(st.pos.y + 1.2)) ? 1 : 0; }
    { const u = this.mat?.userData.charUniforms?.uSun; if (u) u.value += ((this._sun ?? 1) - u.value) * Math.min(1, dt * 9); }
    if (this.alive) this.locomotion(st);
    this.mixer.update(dt);
    // детализация: близко — подробная модель, далеко — облегчённая
    if (this.far && this.near) {
      const far = this.root.position.distanceTo(viewer.pos) > viewer.lodDist;
      this.far.visible = far; this.near.visible = !far;
    }
    if (this.alive) {
      this.model.rotation.set(0, 0, 0);
      this.upperBody(dt);
    } else this.deathPose(dt);
    if (this.weapon) this.weapon.group.visible = this.alive;
    const ch = this.weapon?.charm;   // брелок качается только у тех, кто рядом
    if (ch) { const near = this.alive && this.root.position.distanceTo(viewer.pos) < 11; if (near && !ch.root.visible) ch.reset(); ch.root.visible = near; if (near) { this.weapon.group.updateWorldMatrix(true, false); ch.update(dt, this.weapon.group); } }
    this.blob.visible = this.alive && !viewer.shadows;
    this.tag.position.y = this.crouch ? 1.65 : 2.1;
    this.tag.visible = this.alive && !this.hideTag;   // в режиме бомбы имена видны только у своих
  }

  locomotion(st) {
    const L = this.crouch ? LOCO.crouch : LOCO.stand;
    const sp = this.vel.length();
    if (sp < 0.35) { this.play(L.idle, 0.25); return; }
    // направление движения относительно взгляда: вперёд / назад / влево / вправо
    const fx = -Math.sin(st.yaw), fz = -Math.cos(st.yaw);
    const fwd = (this.vel.x * fx + this.vel.z * fz) / sp, right = (this.vel.x * -fz + this.vel.z * fx) / sp;
    const dir = Math.abs(fwd) >= Math.abs(right) * 0.8 ? (fwd > 0 ? 0 : 1) : (right > 0 ? 3 : 2);
    const fast = sp > (L.slowV + L.fastV) / 2;
    this.play((fast ? L.fast : L.slow)[dir], 0.22, THREE.MathUtils.clamp(sp / (fast ? L.fastV : L.slowV), 0.6, 1.5));
  }

  upperBody(dt) {
    this.root.updateMatrixWorld(true);
    // наклон корпуса и головы по взгляду (вокруг оси «вправо» персонажа)
    const right = _v.set(1, 0, 0).applyQuaternion(this.root.quaternion);
    this.hitT = Math.max(0, this.hitT - dt);
    const jolt = this.hitT > 0 ? Math.sin((this.hitT / 0.25) * Math.PI) * 0.25 : 0;
    const tilt = -this.pitch * 0.22 - jolt * 0.3;
    for (const b of this.spine) {
      _q.setFromAxisAngle(right, tilt);
      b.getWorldQuaternion(_q2); b.parent.getWorldQuaternion(_q3).invert();
      b.quaternion.copy(_q3.multiply(_q.multiply(_q2)));
      b.updateMatrixWorld(true);
    }
    if (this.head) {
      _q.setFromAxisAngle(right, -this.pitch * 0.3);
      this.head.getWorldQuaternion(_q2); this.head.parent.getWorldQuaternion(_q3).invert();
      this.head.quaternion.copy(_q3.multiply(_q.multiply(_q2)));
      this.head.updateMatrixWorld(true);
    }
    // оружие: наклон по взгляду + небольшая отдача
    this.aim.position.y = this.crouch ? 0.98 : 1.42;
    this.aim.rotation.set(-this.pitch + this.shootT * 0.4, 0, 0);
    if (this.rest) { const [p, y, h, z, x] = this.rest; this.aim.position.set(x, h, z); this.aim.rotation.set(p, y, 0, 'YXZ'); }
    this.aim.updateMatrixWorld(true);
    if (!this.weapon) return;
    // руки к рукоятям оружия
    const W = this.weapon;
    if (W.gripMarkerR && this.armR[0]) {
      const target = W.gripMarkerR.getWorldPosition(new THREE.Vector3());
      const pole = new THREE.Vector3(-0.45, -0.5, -0.25).applyMatrix4(this.root.matrixWorld);
      solveArm(this.armR[0], this.armR[1], this.armR[2], target, pole);
      // кисть: пальцы вниз-вперёд вдоль рукояти
      this.orientHand(this.armR[2], this.armR[3], this.weaponId === 'knife' ? new THREE.Vector3(0.35, -1, 0.15) : new THREE.Vector3(0, -0.8, 0.6));
    }
    if (W.gripMarkerL && this.armL[0]) {
      const target = W.gripMarkerL.getWorldPosition(new THREE.Vector3());
      const pole = new THREE.Vector3(0.35, -0.6, 0).applyMatrix4(this.root.matrixWorld);
      solveArm(this.armL[0], this.armL[1], this.armL[2], target, pole);
      this.orientHand(this.armL[2], this.armL[3], new THREE.Vector3(-0.3, 0.1, 1));
    }
  }

  // направляет кисть (кость → средний палец) по направлению dir в системе прицела
  orientHand(hand, finger, dir) {
    if (!hand || !finger) return;
    const d = dir.clone().normalize().applyQuaternion(this.aim.getWorldQuaternion(_q3.clone()));
    const fw = finger.getWorldPosition(new THREE.Vector3());
    const hw = hand.getWorldPosition(new THREE.Vector3());
    aimBone(hand, fw, hw.add(d));
  }

  deathPose(dt) {
    this.deathT += dt;
    const t = Math.min(1, this.deathT / 0.55), e = t * t * (3 - 2 * t);
    // падение назад или вбок, с подгибающимися коленями (Crouch-поза)
    this.model.rotation.set(-this.deathDir.x * e * 1.45, 0, this.deathDir.z * e * 1.45);
  }

  die() {
    if (!this.alive) return;
    this.alive = false; this.deathT = 0;
    this.deathDir = Math.random() < 0.6 ? { x: 1, z: 0 } : { x: 0.25, z: Math.random() < 0.5 ? 1 : -1 };
    this.play('CrouchIdle', 0.35);
  }
  respawn() { this.alive = true; this.deathT = 0; this.model.rotation.set(0, 0, 0); this.lastPos = null; this.vel.set(0, 0, 0); this.play('Idle', 0.05); }

  // Позиции для хитбоксов
  headPos(out) {
    if (this.head) { this.head.getWorldPosition(out); out.y += 0.1; }
    else out.copy(this.root.position).y += 1.65;
    return out;
  }
  chestPos(out) { return out.copy(this.root.position).setY(this.root.position.y + (this.crouch ? 0.85 : 1.15)); }
  muzzlePos(out) {
    if (this.weapon) return this.weapon.muzzle.getWorldPosition(out);
    return out.copy(this.root.position).setY(this.root.position.y + 1.4);
  }

  // Пересечение луча с хитбоксами: голова — сфера, тело — капсула
  hitTest(origin, dir, maxDist) {
    if (!this.alive) return null;
    const crouch = this.crouch ? 0.4 : 0;
    this.headPos(_v);
    const p = this.root.position;
    return hitHeadBody(origin, dir, maxDist, _v, 0.15, _sa.set(p.x, p.y + 0.3, p.z), _sb.set(p.x, p.y + 1.42 - crouch, p.z), 0.26);
  }

  dispose() {
    disposeWeapon(this.weapon);
    this.scene.remove(this.root);
    this.mixer.stopAllAction();
    this.tag.material.map.dispose();
  }
}

export function raySphere(o, d, c, r) {
  _v2.subVectors(o, c);
  const b = _v2.dot(d), cc = _v2.dot(_v2) - r * r, h = b * b - cc;
  if (h < 0) return null;
  const t = -b - Math.sqrt(h);
  return t >= 0 ? t : null;
}

// Попадание: голова (сфера) или тело (вертикальная капсула от ног до плеч). Верхняя полусфера капсулы по высоте
// заходит на голову, а выше шеи тела нет: раньше выстрел в центр головы засчитывался как в тело. Теперь вход в капсулу
// выше шеи — не тело: это голова, если луч её задел, иначе промах; луч сверху вниз попадает в тело там,
// где внутри капсулы опускается ниже шеи.
export function hitHeadBody(o, d, maxDist, headC, headR, segA, segB, bodyR) {
  let best = null;
  const tHead = raySphere(o, d, headC, headR);
  if (tHead !== null && tHead < maxDist) best = { dist: tHead, head: true };
  _seg.start.copy(segA); _seg.end.copy(segB);
  let tBody = rayCapsule(o, d, _seg, bodyR, maxDist);
  const neckY = headC.y - headR * 0.8;
  if (tBody !== null && o.y + d.y * tBody >= neckY) {
    tBody = null;
    if (d.y < -1e-4) {
      const tn = (neckY - o.y) / d.y, x = o.x + d.x * tn - segA.x, z = o.z + d.z * tn - segA.z;
      if (tn > 0 && tn < maxDist && x * x + z * z < bodyR * bodyR) tBody = tn;
    }
  }
  if (tBody !== null && (!best || tBody < best.dist - 0.02)) best = { dist: tBody, head: false };
  return best;
}
function rayCapsule(o, d, seg, r, maxDist) {
  const ray = new THREE.Ray(o, d);
  const distSq = ray.distanceSqToSegment(seg.start, seg.end, _rp, _cp);
  if (distSq > r * r) return null;
  const t = _rp.distanceTo(o) - Math.sqrt(Math.max(0, r * r - distSq));
  return t >= 0 && t < maxDist ? t : null;
}

export { WEAPONS };
