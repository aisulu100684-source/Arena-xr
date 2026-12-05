// Аватар другого игрока или бота: анимированный солдат, оружие со скином, хитбоксы, ник.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { assets } from './assets.js';
import { buildWeapon, disposeWeapon, WEAPONS } from './weapons.js';

const TOON_GUNS = ['AK', 'GrenadeLauncher', 'Knife_1', 'Knife_2', 'Pistol', 'Revolver', 'Revolver_Small', 'RocketLauncher', 'ShortCannon', 'Shotgun', 'Shovel', 'SMG', 'Sniper', 'Sniper_2'];
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _seg = new THREE.Line3(), _cp = new THREE.Vector3(), _rp = new THREE.Vector3();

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

export class Avatar {
  constructor(scene, { name = 'Игрок', bot = false, envMap = null } = {}) {
    this.scene = scene; this.envMap = envMap;
    const src = bot ? assets.enemy : assets.soldier;
    this.root = new THREE.Group();
    this.model = SkeletonUtils.clone(src.scene);
    const box = new THREE.Box3().setFromObject(this.model);
    const h = box.max.y - box.min.y;
    this.model.scale.setScalar(1.8 / h);
    this.model.position.y = -box.min.y * (1.8 / h);
    this.root.add(this.model);
    this.bones = {};
    this.model.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (o.isMesh || o.isSkinnedMesh) { o.castShadow = true; o.frustumCulled = false; }
      if (TOON_GUNS.includes(o.name)) { o.visible = false; if (o.name === 'AK') this.gunSlot = o; }
    });
    this.hand = this.gunSlot?.parent || this.bones['Index1.R'] || this.bones['LowerArm.R'];
    this.spine = this.bones['Torso'] || this.bones['Abdomen'];
    this.head = this.bones['Head'];

    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const clip of src.animations) this.actions[clip.name] = this.mixer.clipAction(clip);
    if (this.actions.Death) { this.actions.Death.setLoop(THREE.LoopOnce); this.actions.Death.clampWhenFinished = true; }
    if (this.actions.HitReact) { this.actions.HitReact.setLoop(THREE.LoopOnce); }
    this.current = null; this.play('Idle');

    this.tag = makeNameTag(name, bot ? '#ff9b9b' : '#ffffff');
    this.tag.position.y = 2.1; this.root.add(this.tag);
    this.weapon = null; this.weaponId = null;
    scene.add(this.root);
    this.alive = true; this.pitch = 0;
  }

  play(name, fade = 0.18) {
    const a = this.actions[name]; if (!a || this.current === a) return;
    a.reset().fadeIn(fade).play();
    if (this.current) this.current.fadeOut(fade);
    this.current = a;
  }

  hitReact() {
    const a = this.actions.HitReact; if (!a || !this.alive) return;
    a.reset(); a.setEffectiveWeight(0.6); a.play();
  }

  setWeapon(id, cfg) {
    const key = id + JSON.stringify(cfg);
    if (this.weaponKey === key) return;
    this.weaponKey = key;
    disposeWeapon(this.weapon);
    this.weapon = buildWeapon(id, cfg, { lite: true, envMap: this.envMap });
    this.weaponId = id;
    // крепим к кисти так, чтобы рукоять была в ладони, а ствол смотрел вперёд по направлению взгляда
    this.root.add(this.weapon.group);
  }

  setName(name) {
    this.root.remove(this.tag); this.tag.material.map.dispose();
    this.tag = makeNameTag(name, '#ffffff'); this.tag.position.y = 2.1; this.root.add(this.tag);
  }

  // state: pos (у ног), yaw, pitch, moving, shooting, crouch
  update(dt, st) {
    this.root.position.copy(st.pos);
    this.root.rotation.y = st.yaw + Math.PI;
    this.pitch = st.pitch;
    if (this.alive) {
      if (st.moving > 0.5) this.play(st.shooting ? 'Run_Shoot' : 'Run_Gun');
      else if (st.moving > 0.05) this.play(st.shooting ? 'Walk_Shoot' : 'Walk');
      else this.play(st.shooting ? 'Idle_Shoot' : 'Idle');
    }
    this.mixer.update(dt);
    if (this.spine && this.alive) this.spine.rotation.x += -this.pitch * 0.6;
    this.model.position.y = (st.crouch ? -0.35 : 0) + this.baseY();
    // оружие: в правой руке на уровне груди, направлено по взгляду
    if (this.weapon) {
      const g = this.weapon.group;
      g.visible = this.alive;
      if (this.alive) {
        const crouchY = st.crouch ? -0.35 : 0;
        g.position.set(-0.18, 1.32 + crouchY - this.pitch * 0.1, 0.32);
        g.rotation.set(-this.pitch, Math.PI, 0, 'YXZ');
      }
    }
  }

  baseY() { return this._baseY ?? (this._baseY = this.model.position.y); }

  die() {
    if (!this.alive) return;
    this.alive = false; this.play('Death', 0.1);
  }
  respawn() { this.alive = true; this.play('Idle', 0.05); }

  // Позиции для хитбоксов
  headPos(out) {
    if (this.head) { this.head.getWorldPosition(out); out.y += 0.12; }
    else out.copy(this.root.position).y += 1.65;
    return out;
  }
  chestPos(out) { return out.copy(this.root.position).setY(this.root.position.y + 1.15); }
  muzzlePos(out) {
    if (this.weapon) return this.weapon.muzzle.getWorldPosition(out);
    return out.copy(this.root.position).setY(this.root.position.y + 1.4);
  }

  // Пересечение луча с хитбоксами: голова — сфера, тело — капсула
  hitTest(origin, dir, maxDist) {
    if (!this.alive) return null;
    const crouch = this.model.position.y < this.baseY() - 0.1 ? 0.35 : 0;
    // голова
    this.headPos(_v);
    let best = null;
    const tHead = raySphere(origin, dir, _v, 0.16);
    if (tHead !== null && tHead < maxDist) best = { dist: tHead, head: true };
    // тело
    const p = this.root.position;
    _seg.start.set(p.x, p.y + 0.3, p.z); _seg.end.set(p.x, p.y + 1.42 - crouch, p.z);
    const tBody = rayCapsule(origin, dir, _seg, 0.27, maxDist);
    if (tBody !== null && (!best || tBody < best.dist - 0.02)) best = { dist: tBody, head: false };
    return best;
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

function rayCapsule(o, d, seg, r, maxDist) {
  // приближение: ищем ближайшие точки луча и отрезка
  const ray = new THREE.Ray(o, d);
  const distSq = ray.distanceSqToSegment(seg.start, seg.end, _rp, _cp);
  if (distSq > r * r) return null;
  const t = _rp.distanceTo(o) - Math.sqrt(Math.max(0, r * r - distSq));
  return t >= 0 && t < maxDist ? t : null;
}

export { WEAPONS };
