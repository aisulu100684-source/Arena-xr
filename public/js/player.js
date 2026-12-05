// Локальный игрок: движение с коллизиями (капсула), ПК и VR.
// В VR физическое перемещение по комнате тоже не даёт пройти сквозь стену: «риг» сдвигается обратно.
import * as THREE from 'three';

const _wish = new THREE.Vector3(), _push = new THREE.Vector3(), _d = new THREE.Vector3(), _head = new THREE.Vector3(), _old = new THREE.Vector3();
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion();

export class Player {
  constructor(world) {
    this.world = world;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0; this.onGround = false;
    this.radius = 0.32; this.standH = 1.78; this.crouchH = 1.15; this.height = 1.78;
    this.eye = 1.62; this.crouching = false; this.moving = 0;
    this.hp = 100; this.alive = true;
  }

  spawn(p, yaw = Math.random() * Math.PI * 2) {
    this.pos.copy(p); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0; this.hp = 100; this.alive = true;
  }

  // Горизонтальное/вертикальное перемещение с подшагами и скольжением вдоль стен
  move(disp) {
    const steps = Math.min(12, Math.max(1, Math.ceil(disp.length() / (this.radius * 0.45))));
    _d.copy(disp).divideScalar(steps);
    let ground = false;
    for (let i = 0; i < steps; i++) {
      this.pos.add(_d);
      if (this.world.collideCapsule(this.pos, this.radius, this.height, _push)) ground = true;
      if (_push.lengthSq() > 1e-10) {
        _push.normalize();
        const v = this.vel.dot(_push); if (v < 0) this.vel.addScaledVector(_push, -v);
        const dv = _d.dot(_push); if (dv < 0) _d.addScaledVector(_push, -dv);
      }
    }
    return ground;
  }

  physics(dt, wishX, wishZ, jump) {
    const accel = this.onGround ? 13 : 2.5;
    const k = 1 - Math.exp(-accel * dt);
    this.vel.x += (wishX - this.vel.x) * k;
    this.vel.z += (wishZ - this.vel.z) * k;
    this.vel.y -= 22 * dt;
    if (jump && this.onGround) { this.vel.y = 7.0; this.onGround = false; }
    _wish.copy(this.vel).multiplyScalar(dt);
    this.onGround = this.move(_wish);
    if (this.onGround && this.vel.y < 0) this.vel.y = -0.5;
    this.moving = Math.hypot(this.vel.x, this.vel.z) / 6.5;
  }

  // input: {mx, my (−1..1), sprint, crouch, jump}; speedMul — с учётом оружия и прицеливания
  updateDesktop(dt, input, speedMul) {
    // приседание: проверяем, есть ли место встать
    const wantCrouch = !!input.crouch;
    if (!wantCrouch && this.crouching) {
      _old.copy(this.pos); this.world.collideCapsule(_old, this.radius, this.standH, _push);
      if (_push.y >= -0.01 && _push.lengthSq() < 0.0004) this.crouching = false;
    } else this.crouching = wantCrouch;
    this.height = this.crouching ? this.crouchH : this.standH;
    const targetEye = this.crouching ? 1.02 : 1.62;
    this.eye += (targetEye - this.eye) * (1 - Math.exp(-14 * dt));

    let speed = (input.sprint && !this.crouching && input.my > 0 ? 6.6 : 4.4) * speedMul;
    if (this.crouching) speed = 2.3 * speedMul;
    const len = Math.hypot(input.mx, input.my) || 1;
    const fx = input.mx / Math.max(1, len), fz = input.my / Math.max(1, len);
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = (fx * cos - fz * sin) * speed, wz = (-fx * sin - fz * cos) * speed;
    this.physics(dt, wx, wz, input.jump && !this.crouching);
  }

  // VR: rig — группа с камерой; camera — XR-камера
  updateXR(dt, input, rig, camera, speedMul) {
    // 1) физическое перемещение головы по комнате
    camera.getWorldPosition(_head);
    const localEye = THREE.MathUtils.clamp(_head.y - rig.position.y, 0.5, 2.2);
    this.eye = localEye; this.crouching = localEye < 1.25;
    this.height = Math.max(0.9, Math.min(this.standH, localEye + 0.12));
    _d.set(_head.x - this.pos.x, 0, _head.z - this.pos.z);
    if (_d.lengthSq() > 1e-8) {
      const tx = _head.x, tz = _head.z;
      const saveVel = this.vel.clone();
      this.move(_d);
      this.vel.copy(saveVel);
      // если стена не пустила — сдвигаем весь риг обратно
      rig.position.x += this.pos.x - tx; rig.position.z += this.pos.z - tz;
    }
    // 2) поворот головы для направления движения
    camera.getWorldQuaternion(_q); _e.setFromQuaternion(_q, 'YXZ');
    this.yaw = _e.y; this.pitch = _e.x;
    const speed = (input.sprint ? 6.2 : 4.0) * speedMul * (this.crouching ? 0.6 : 1);
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = (input.mx * cos - input.my * sin) * speed, wz = (-input.mx * sin - input.my * cos) * speed;
    _old.copy(this.pos);
    this.physics(dt, wx, wz, input.jump);
    rig.position.x += this.pos.x - _old.x; rig.position.z += this.pos.z - _old.z;
    rig.position.y = this.pos.y;
  }

  eyePos(out) { return out.set(this.pos.x, this.pos.y + this.eye, this.pos.z); }
}
