// Боты для одиночной игры: ходят по карте, ищут врагов в прямой видимости и стреляют.
import * as THREE from 'three';
import { Avatar } from './avatar.js?v=202612301354';
import { WEAPONS, weaponStats, wdef, armorDamage } from './weapons.js?v=202612301354';
import { randomSkin } from './skins.js?v=202612301354';

export const BOT_NAMES = ['Гром', 'Сокол', 'Кобра', 'Волк', 'Тень', 'Ястреб', 'Барс', 'Рысь', 'Шторм', 'Призрак', 'Медведь', 'Комар'];
const DIFF = [
  { react: 0.9, err: 0.075, fire: 0.55, view: 40, head: 0.05, speed: 0.8 },
  { react: 0.6, err: 0.045, fire: 0.75, view: 55, head: 0.12, speed: 0.92 },
  { react: 0.4, err: 0.028, fire: 0.9, view: 70, head: 0.2, speed: 1.0 },
  { react: 0.25, err: 0.017, fire: 1.0, view: 90, head: 0.3, speed: 1.08 },
];
const BOT_WEAPONS = ['ak', 'm4', 'smg', 'shotgun', 'pistol', 'ak', 'm4', 'sniper'];
const _push = new THREE.Vector3(), _d = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _dir = new THREE.Vector3(), _c = new THREE.Vector3(), _p = new THREE.Vector3();

export class Bot {
  // opts.team — команда в режиме «Закладка бомбы» ('T' | 'CT'), opts.friend — союзник игрока (имя видно, своего цвета)
  constructor(game, idx, diff, opts = {}) {
    this.game = game; this.world = game.world;
    this.id = 'bot' + idx; this.name = BOT_NAMES[idx % BOT_NAMES.length]; this.isBot = true;
    this.d = DIFF[diff] || DIFF[1];
    this.team = opts.team || null;
    this.avatar = new Avatar(game.scene, {
      name: this.name, bot: true, envMap: game.envMap,
      camo: this.team ? (this.team === 'T' ? 'teamT' : 'teamCT') : null,
      tagColor: this.team ? (this.team === 'T' ? '#ffc27a' : '#8cc8ff') : null,
    });
    if (this.team && !opts.friend) this.avatar.hideTag = true;
    this.avatar.root.visible = false;   // до первого появления бота не видно (иначе все стоят в центре карты)
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0; this.hp = 100; this.alive = false; this.kills = 0; this.deaths = 0;
    this.armor = 0; this.helmet = false;
    this.respawnT = 0.5 + idx * 0.3; this.onGround = false; this.radius = 0.32; this.height = 1.75;
    this.pickWeapon();
  }

  pickWeapon() {
    const id = BOT_WEAPONS[(Math.random() * BOT_WEAPONS.length) | 0];
    const w = WEAPONS[id];
    const pick = (arr) => arr[(Math.random() * arr.length) | 0];
    this.arm(id, { optic: pick(w.slots.optic), muzzle: pick(w.slots.muzzle), under: pick(w.slots.under), side: 'none', skin: randomSkin(id, w.model) });
  }
  // взять оружие (в режиме бомбы — купленное); у пистолета модель — в cfg.model
  arm(id, cfg) {
    this.weaponId = id; this.cfg = cfg; this.wd = wdef(id, cfg);
    this.stats = weaponStats(id, cfg);
    this.ammo = this.stats.mag; this.reloadT = 0; this.nextShot = 0;
    this.avatar.setWeapon(id, cfg);
  }

  spawn() {
    const avoid = this.game.allEntities().filter(e => e !== this && e.alive).map(e => e.pos);
    this.spawnAt(this.world.randomSpawn(avoid), Math.random() * Math.PI * 2);
    if (!this.game.botArm?.(this)) this.pickWeapon();   // «каждый сам за себя»: бот покупает оружие на свои деньги
  }
  // появиться в точке (режим бомбы: в начале раунда на базе своей команды)
  spawnAt(p, yaw) {
    this.pos.copy(p); this.vel.set(0, 0, 0);
    this.hp = 100; this.alive = true; this.target = null; this.seenT = 0; this.path = null; this.goal = null; this.lastSeen = null;
    this.yaw = yaw; this.pitch = 0; this.spawnT = performance.now(); this.stuckT = 0;
    this.avatar.root.visible = true; this.avatar.respawn();
  }
  die() {
    this.hp = Math.min(this.hp, 0); this.alive = false; this.deaths++; this.respawnT = 3.5; this.avatar.die();
    this.game.onDeath?.(this);
  }

  // wid — чем попали (для брони в режиме бомбы); lastHelmet — пуля попала в шлем (звук попадания в шлем)
  takeDamage(dmg, attacker, head, wid) {
    if (!this.alive) return false;
    if (performance.now() - this.spawnT < 1200) return false;
    this.lastHelmet = !!(head && this.helmet && this.armor > 0);
    if (this.armor > 0) dmg = armorDamage(this, dmg, head, wid || attacker?.weaponId, attacker?.cfg?.model);
    this.hp -= dmg; this.avatar.hitReact();
    if (attacker && attacker !== this && attacker.alive) {
      // в ответ на попадание бот целится только если реально видит стрелка; иначе идёт проверить, откуда стреляли
      if (this.visibleAim(attacker, _p)) { this.target = attacker; this.seenT = Math.max(this.seenT, this.d.react * 0.6); }
      else if (!this.target) this.goTo(attacker.pos.clone().add(_p.set((Math.random() - 0.5) * 4, 0, (Math.random() - 0.5) * 4)));
    }
    if (this.hp <= 0) { this.die(); return true; }
    return false;
  }

  findTarget() {
    let best = null, bestD = this.d.view;
    this.eye(_a);
    for (const e of this.game.allEntities()) {
      if (e === this || !e.alive || (this.team && e.team === this.team)) continue;
      const dist = e.pos.distanceTo(this.pos);
      if (dist > bestD) continue;
      // поле зрения 200° (сзади видят только вблизи)
      _d.subVectors(e.pos, this.pos); _d.y = 0; _d.normalize();
      const fwd = Math.cos(this.yaw) * -_d.z - Math.sin(this.yaw) * _d.x;
      if (fwd < -0.2 && dist > 3) continue;
      if (!this.visibleAim(e, _b)) continue;
      best = e; bestD = dist;
    }
    return best;
  }

  // Видна ли цель: лучи из глаз в голову, грудь, пояс и колени. Нужно минимум 2 видимые точки,
  // чтобы бот не «видел» сквозь щели. Возвращает видимую точку для прицеливания (или null).
  visibleAim(e, out) {
    this.eye(_a); e.chest(_c);
    const base = e.pos.y, ch = _c.y - base, hs = [ch, ch + 0.42, ch * 0.62, 0.45];
    let n = 0, first = -1; this.headVis = false;
    for (let i = 0; i < 4; i++) {
      _p.set(e.pos.x, base + hs[i], e.pos.z);
      if (this.world.visible(_a, _p)) { n++; if (first < 0) first = i; if (i === 1) this.headVis = true; }
    }
    if (n < 2) return null;
    this.aimH = hs[first];
    return out.set(e.pos.x, base + hs[first], e.pos.z);
  }

  // идти к точке: путь по сетке навигации (если она есть на карте) или напрямую
  goTo(p) {
    this.goal = p.clone();
    this.path = this.world.nav?.path(this.pos, p) || [p.clone()];
    this.pathI = 0; this.stuckT = 0;
  }
  // текущая точка пути (пройденные пропускаем); null — пришли
  steer() {
    const P = this.path; if (!P) return null;
    while (this.pathI < P.length) {
      const q = P[this.pathI];
      if (Math.hypot(q.x - this.pos.x, q.z - this.pos.z) > (this.pathI === P.length - 1 ? 0.6 : 0.9)) break;
      this.pathI++;
    }
    return this.pathI < P.length ? P[this.pathI] : null;
  }

  eye(out) { return out.set(this.pos.x, this.pos.y + 1.55, this.pos.z); }
  chest(out) { return out.set(this.pos.x, this.pos.y + 1.15, this.pos.z); }

  // сетевой матч: бота ведёт другой игрок — здесь только плавно показываем присланное положение
  netUpdate(dt) {
    const s = sampleNet(this.net, performance.now());
    if (s && this.alive) {
      this.moving = (this.moving || 0) + (Math.min(1.5, Math.hypot(s.x - this.pos.x, s.z - this.pos.z) / Math.max(dt, 1e-3) / 6.5) - (this.moving || 0)) * Math.min(1, dt * 8);
      this.pos.set(s.x, s.y, s.z); this.yaw = s.yaw; this.pitch = s.pitch;
    }
    this.avatar.update(dt, { pos: this.pos, yaw: this.yaw, pitch: this.alive ? this.pitch : 0, moving: this.moving, shooting: !!(s && s.f & 4) });
  }

  update(dt, now) {
    if (this.net) return this.netUpdate(dt);
    if (!this.alive) {
      // в режиме бомбы погибшие ждут следующего раунда
      if (!this.team) { this.respawnT -= dt; if (this.respawnT <= 0) this.spawn(); }
      this.avatar.update(dt, { pos: this.pos, yaw: this.yaw, pitch: 0, moving: 0 });
      return;
    }
    // восприятие (не каждый кадр)
    this.thinkT = (this.thinkT || 0) - dt;
    if (this.thinkT <= 0) {
      this.thinkT = 0.15 + Math.random() * 0.1;
      const t = this.findTarget();
      if (t !== this.target) { this.target = t; this.seenT = 0; }
      if (t) this.lastSeen = t.pos.clone();
    }
    let wishX = 0, wishZ = 0, shooting = false;
    const sp = 3.6 * this.d.speed * this.stats.mobility;
    // режим бомбы: задача от «мозга» команды (frozen — заморозка перед раундом, busy — закладывает/разминирует,
    // move — точка пути, look — куда смотреть на позиции); в бою стрельба важнее задачи
    const plan = this.game.botPlan ? this.game.botPlan(this, dt, now) : null;
    if (plan && (plan.frozen || plan.busy)) {
      if (plan.look) this.lookAt(plan.look, dt, plan.busy ? -0.6 : 0);
      if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.ammo = this.stats.mag; }
    } else if (this.target && this.target.alive) {
      this.seenT += dt;
      this.eye(_a);
      _b.set(this.target.pos.x, this.target.pos.y + (this.aimH ?? 1.15), this.target.pos.z);
      if (this.headVis && Math.random() < this.d.head) { this.target.chest(_c); _b.y = _c.y + 0.42; }
      _dir.subVectors(_b, _a);
      const dist = _dir.length();
      const wantYaw = Math.atan2(-_dir.x, -_dir.z), wantPitch = Math.asin(THREE.MathUtils.clamp(_dir.y / dist, -1, 1));
      this.yaw = lerpAngle(this.yaw, wantYaw, 1 - Math.exp(-8 * dt));
      this.pitch += (wantPitch - this.pitch) * (1 - Math.exp(-8 * dt));
      // стрейф
      this.strafeT = (this.strafeT || 0) - dt;
      if (this.strafeT <= 0) { this.strafeT = 0.6 + Math.random() * 1.2; this.strafe = Math.random() < 0.5 ? -1 : 1; if (Math.random() < 0.3) this.strafe = 0; }
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      const approach = dist > this.stats.range * 0.9 ? 1 : dist < 5 ? -0.5 : 0;
      wishX = (rx * this.strafe * 0.7 - Math.sin(this.yaw) * approach) * sp;
      wishZ = (rz * this.strafe * 0.7 - Math.cos(this.yaw) * approach) * sp;
      // режим бомбы: уходит от взрыва — бежит к точке, продолжая стрелять
      if (plan?.flee && plan.move) { _d.subVectors(plan.move, this.pos); _d.y = 0; const l = _d.length(); if (l > 0.01) { wishX = _d.x / l * sp; wishZ = _d.z / l * sp; } }
      // стрельба
      if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.ammo = this.stats.mag; }
      else if (this.seenT > this.d.react && now >= this.nextShot) {
        // перед выстрелом ещё раз проверяем прямую видимость: цель могла уйти за стену
        if (!this.world.visible(_a, _b)) { this.nextShot = now + 0.12; this.thinkT = 0; }
        else if (this.ammo <= 0) { this.reloadT = this.wd.reload * 1.2; }
        else {
          shooting = true; this.ammo--;
          const interval = 60 / this.stats.rpm / this.d.fire;
          const burst = this.wd.auto ? 1 : 1.6;
          this.nextShot = now + interval * burst + (this.wd.auto && Math.random() < 0.12 ? 0.35 : 0);
          const err = this.d.err * (1 + Math.min(dist, 40) / 40) * (this.target.moving > 0.3 ? 1.4 : 1);
          this.game.botFire(this, _a, _dir.normalize(), err);
        }
      }
    } else if (plan) {
      // задача режима бомбы: идти по пути или держать позицию, глядя на проход
      if (plan.move) {
        _d.subVectors(plan.move, this.pos); _d.y = 0;
        const l = _d.length();
        if (l > 0.01) {
          _d.divideScalar(l);
          this.yaw = lerpAngle(this.yaw, Math.atan2(-_d.x, -_d.z), 1 - Math.exp(-6 * dt));
          const k = (plan.walk ? 0.55 : 1) * Math.min(1, l / 0.4 + 0.3);
          wishX = -Math.sin(this.yaw) * sp * k; wishZ = -Math.cos(this.yaw) * sp * k;
        }
        this.pitch *= 0.9;
      } else if (plan.look) this.lookAt(plan.look, dt, 0);
      if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.ammo = this.stats.mag; }
      else if (this.ammo < this.stats.mag * 0.5) this.reloadT = this.wd.reload;
    } else {
      // патрулирование: к месту, где видели противника, или в случайную точку карты (по сетке навигации)
      let wp = this.steer();
      if (!wp || this.stuckT > 1.6) {
        const nav = this.world.nav;
        this.goTo(this.lastSeen && Math.random() < 0.6 ? this.lastSeen : nav ? nav.random() : this.world.spawns[(Math.random() * this.world.spawns.length) | 0]);
        this.lastSeen = null; wp = this.steer() || this.goal;
      }
      _d.subVectors(wp, this.pos); _d.y = 0;
      const l = _d.length();
      if (l > 0.01) {
        _d.divideScalar(l);
        const wantYaw = Math.atan2(-_d.x, -_d.z);
        this.yaw = lerpAngle(this.yaw, wantYaw, 1 - Math.exp(-5 * dt));
        wishX = -Math.sin(this.yaw) * sp; wishZ = -Math.cos(this.yaw) * sp;
      }
      this.pitch *= 0.9;
      if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.ammo = this.stats.mag; }
      else if (this.ammo < this.stats.mag * 0.5) this.reloadT = this.wd.reload;
    }
    // физика
    const k = 1 - Math.exp(-(this.onGround ? 10 : 2) * dt);
    this.vel.x += (wishX - this.vel.x) * k; this.vel.z += (wishZ - this.vel.z) * k; this.vel.y -= 22 * dt;
    const before = this.pos.clone();
    _d.copy(this.vel).multiplyScalar(dt);
    const steps = Math.max(1, Math.ceil(_d.length() / 0.14)); _d.divideScalar(steps);
    this.onGround = false;
    for (let i = 0; i < steps; i++) {
      this.pos.add(_d);
      if (this.world.collideCapsule(this.pos, this.radius, this.height, _push)) this.onGround = true;
      if (_push.lengthSq() > 1e-10) { _push.normalize(); const v = this.vel.dot(_push); if (v < 0) this.vel.addScaledVector(_push, -v); }
    }
    // застревание — прыжок и новая цель
    const moved = Math.hypot(this.pos.x - before.x, this.pos.z - before.z) / Math.max(dt, 1e-3);
    if (Math.hypot(wishX, wishZ) > 1 && moved < 0.4) { this.stuckT = (this.stuckT || 0) + dt; if (this.onGround && this.stuckT > 0.5) this.vel.y = 6.5; }
    else this.stuckT = Math.max(0, (this.stuckT || 0) - dt);
    if (this.pos.y < this.world.killY) { this.die(); this.respawnT = 2; }
    this.moving = Math.hypot(this.vel.x, this.vel.z) / 6.5;
    this.avatar.update(dt, { pos: this.pos, yaw: this.yaw, pitch: this.pitch, moving: this.moving * 1.5, shooting: shooting || (this.target && this.seenT > this.d.react) });
  }

  // повернуться к точке (на позиции, при закладке — взгляд вниз: pitch)
  lookAt(p, dt, pitch) {
    _d.subVectors(p, this.pos); _d.y = 0;
    if (_d.lengthSq() > 1e-4) this.yaw = lerpAngle(this.yaw, Math.atan2(-_d.x, -_d.z), 1 - Math.exp(-4 * dt));
    this.pitch += (pitch - this.pitch) * (1 - Math.exp(-6 * dt));
  }
  hitTest(o, d, max) { return this.avatar.hitTest(o, d, max); }
  muzzle(out) { return this.avatar.muzzlePos(out); }
  dispose() { this.avatar.dispose(); }
}

// положение по сети с задержкой 110 мс: между двумя последними снимками ({ t, x, y, z, yaw, pitch, w, f })
export function sampleNet(b, now) {
  if (!b.length) return null;
  const rt = now - 110; let i = b.length - 1; while (i > 0 && b[i - 1].t > rt) i--;
  const s1 = b[i], s0 = b[Math.max(0, i - 1)], k = s1.t === s0.t ? 1 : Math.max(0, Math.min(1, (rt - s0.t) / (s1.t - s0.t))), m = (n) => s0[n] + (s1[n] - s0[n]) * k;
  return { x: m('x'), y: m('y'), z: m('z'), yaw: lerpAngle(s0.yaw, s1.yaw, k), pitch: m('pitch'), w: s1.w, f: s1.f };
}

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
