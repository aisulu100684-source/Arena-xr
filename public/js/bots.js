// Боты для одиночной игры. Устроены как живой игрок: есть взгляд (мышь), ноги и память.
//  • взгляд — «мышь» с разгоном и ошибкой; пуля летит ровно туда, куда смотрит ствол, а не сама в цель;
//  • глаза и уши — видят перед собой, слышат выстрелы и шаги, помнят, где пропал противник, и держат этот угол;
//  • ноги — идут по сетке путей (nav.js) независимо от взгляда, к стенам не жмутся, в бою шагают только туда, где свободно;
//  • маршруты каждый раз разные: у каждого похода свой «вкус», натоптанные места обходят.
import * as THREE from 'three';
import { Avatar } from './avatar.js?v=202701020952';
import { WEAPONS, weaponStats, wdef, armorDamage } from './weapons.js?v=202701020952';
import { CHARMS } from './charms.js?v=202701020952';
import { randomSkin } from './skins.js?v=202701020952';

export const BOT_NAMES = ['Гром', 'Сокол', 'Кобра', 'Волк', 'Тень', 'Ястреб', 'Барс', 'Рысь', 'Шторм', 'Призрак', 'Медведь', 'Комар'];
// react — реакция (с), turn — резвость мыши, err — ошибка прицела (рад), lead — как ведёт бегущего, ctl — контроль отдачи,
// tol — насколько точно навести перед выстрелом, pause — пауза между очередями, head — как часто целится в голову
const DIFF = [
  { react: 0.85, turn: 5.5, err: 0.052, lead: 0.35, ctl: 0.15, tol: 2.0, pause: 1.9, view: 45, head: 0.05, speed: 0.86 },
  { react: 0.52, turn: 8, err: 0.028, lead: 0.6, ctl: 0.4, tol: 1.6, pause: 1.35, view: 65, head: 0.14, speed: 0.94 },
  { react: 0.34, turn: 11, err: 0.02, lead: 0.8, ctl: 0.65, tol: 1.3, pause: 1, view: 85, head: 0.26, speed: 1 },
  { react: 0.21, turn: 15, err: 0.011, lead: 0.92, ctl: 0.85, tol: 1.1, pause: 0.8, view: 110, head: 0.4, speed: 1.05 },
];
const RUN = 4.3, rnd = (a, b) => a + Math.random() * (b - a), clamp = THREE.MathUtils.clamp;
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2;   // ≈ нормальное, разброс 1
const secs = () => performance.now() / 1000;
const BOT_WEAPONS = ['ak', 'm4', 'smg', 'shotgun', 'pistol', 'ak', 'm4', 'sniper'];
const _push = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Vector3(), _d = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _dir = new THREE.Vector3(), _c = new THREE.Vector3(), _p = new THREE.Vector3();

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
    this.aggr = 0.25 + Math.random() * 0.6;      // характер: кто-то лезет вперёд, кто-то терпеливо держит угол
    this.been = new Map();                       // где уже был (участок → время)
    this.reset();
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
    this.charm ??= Math.random() < 0.7 ? CHARMS[1 + (Math.random() * (CHARMS.length - 1) | 0)].id : 'none';   // у бота свой любимый брелок
    cfg = { ...cfg, charm: this.charm };
    this.weaponId = id; this.cfg = cfg; this.wd = wdef(id, cfg);
    this.stats = weaponStats(id, cfg);
    this.ammo = this.stats.mag; this.reloadT = 0; this.nextShot = 0;
    this.avatar.setWeapon(id, cfg);
  }

  spawn() {
    const avoid = this.game.allEntities().filter(e => e !== this && e.alive).map(e => e.pos);
    let p; for (let i = 0; i < 8; i++) { p = this.world.randomSpawn(avoid); const n = this.world.nav?.nearest(p); if (!n || n.p.distanceTo(p) < 1.5) break; }   // не на крыше и не в закутке, откуда нет дороги
    this.spawnAt(p, Math.random() * Math.PI * 2); this.yaw = [0, 1, 2, 3, 4, 5].map((i) => i * Math.PI / 3).sort((a, b) => this.free(b) - this.free(a))[0];
    if (!this.game.botArm?.(this)) this.pickWeapon();   // «каждый сам за себя»: бот покупает оружие на свои деньги
  }
  // появиться в точке (режим бомбы: в начале раунда на базе своей команды)
  spawnAt(p, yaw) {
    this.pos.copy(p); this.vel.set(0, 0, 0);
    this.hp = 100; this.alive = true; this.spawnT = performance.now();
    this.yaw = yaw; this.pitch = 0; this.reset();
    this.avatar.root.visible = true; this.avatar.respawn();
  }
  // всё, что помнит и делает, — с чистого листа
  reset() {
    this.target = null; this.vis = false; this.seenT = 0; this.lastSeen = null; this.mem = null; this.heard = null; this.intel = null; this.blindT = 0;
    this.path = null; this.goal = null; this.pathI = 0; this.task = null; this.stuckT = 0; this.stuckN = 0; this.sideT = 0;
    this.yawV = this.pitchV = this.errX = this.errY = 0; this.crouch = false; this.burst = 0; this.mvT = 0; this.mv = null; this.coverP = null; this.coverT = 0;
    this.gd = null; this.glT = 0; this.gl = null; this.look = null; this.throwT = 0; this.hurtT = -9; this.holdT = this.restT = 0; this.seed = (Math.random() * 1e9) | 0;
  }
  die() {
    this.hp = Math.min(this.hp, 0); this.alive = false; this.deaths++; this.respawnT = 3.5; this.crouch = false; this.avatar.die();
    this.world.nav?.warm(this.team, this.pos, 7, 0.9);   // здесь убивают — свои пойдут другим путём
    this.game.onDeath?.(this);
  }

  // wid — чем попали (для брони в режиме бомбы); lastHelmet — пуля попала в шлем (звук попадания в шлем)
  takeDamage(dmg, attacker, head, wid) {
    if (!this.alive) return false;
    if (performance.now() - this.spawnT < 1200) return false;
    this.lastHelmet = !!(head && this.helmet && this.armor > 0);
    if (this.armor > 0) dmg = armorDamage(this, dmg, head, wid || attacker?.weaponId, attacker?.cfg?.model);
    this.hp -= dmg; this.avatar.hitReact();
    if (attacker && attacker !== this && attacker.alive && this.hp > 0) {
      const now = secs(); this.hurtT = now; this.errX += gauss() * 0.03; this.pitchV += 0.5;   // попадание сбивает прицел
      if (this.target !== attacker && !(this.target && this.vis)) {
        // чувствует, с какой стороны стреляли, и разворачивается туда (место — примерно)
        const d = attacker.pos.distanceTo(this.pos) * 0.1;
        this.remember(_p.set(attacker.pos.x + gauss() * d, attacker.pos.y, attacker.pos.z + gauss() * d), now, attacker, 1.6);
        this.thinkT = Math.min(this.thinkT || 0, 0.1);
      }
    }
    if (this.hp <= 0) { this.die(); return true; }
    return false;
  }

  // ---------- глаза, уши, память ----------
  foe(e) { return e !== this && e.alive && !(this.team && e.team === this.team); }
  remember(p, now, e, hold) {
    this.mem = { p: p.clone(), t: now, e }; this.lastSeen = this.mem.p.clone(); this.holdT = now + hold; this.gd = null; this.task = null;
  }
  // услышал выстрел или шаги: место — примерно, тем хуже, чем дальше
  hear(p, dist, loud) {
    if (!this.alive || this.vis) return; const now = secs();
    if (this.heard && now - this.heard.t < 0.9 && this.heard.d < dist) return;
    const e = dist * (loud ? 0.12 : 0.08); this.heard = { p: new THREE.Vector3(p.x + gauss() * e, p.y, p.z + gauss() * e), t: now, d: dist, loud };
  }
  // на что стоит смотреть: где пропал противник, откуда шум, что передали свои
  focus(now) {
    if (this.mem && now - this.mem.t < 5) return this.mem.p;
    if (this.heard && now - this.heard.t < (this.heard.loud ? 2.2 : 3) && this.heard.d < 30) return this.heard.p;
    if (this.intel && now - this.intel.t < 3 && this.intel.p.distanceTo(this.pos) < 24) return this.intel.p;
    return null;
  }
  // угол от взгляда до точки
  off(p) { return Math.abs(wrap(Math.atan2(-(p.x - this.pos.x), -(p.z - this.pos.z)) - this.yaw)); }

  think(now) {
    const blind = now < (this.blindT || 0), cur = this.target?.alive && this.foe(this.target) ? this.target : null;
    if (this.target && !cur) { this.target = null; this.vis = false; this.mem = null; this.restT = now + rnd(0.3, 0.9); this.gd = null; }   // убит: осматривается, нет ли ещё
    let see = false, curS = Infinity;
    // своего противника не теряет из-за того, что тот вышел из поля зрения, — доворачивается за ним
    if (cur && !blind && this.visibleAim(cur, _b)) { see = true; this.headOk = this.headVis; curS = cur.pos.distanceTo(this.pos); }
    let best = null, bs = curS * 0.55, step = null;
    for (const e of this.game.allEntities()) {
      if (e === cur || !this.foe(e)) continue;
      const dist = e.pos.distanceTo(this.pos);
      const v = e.isMe ? (e.crouching ? 0 : e.moving * 6.5) : e.moving * 6.5;
      if (v > 2.9 && dist < 13 && (!step || dist < step.d)) step = { p: e.pos, d: dist };
      if (blind || dist > this.d.view) continue;
      // поле зрения: перед собой ±65°, краем глаза — только близко
      const a = this.off(e.pos); if (a > 1.15 && !(a < 1.7 && dist < 9) && dist > 1.8) continue;
      const s = dist * (1 + a * 0.5); if (s >= bs || !this.visibleAim(e, _b)) continue;
      best = e; bs = s; this.headOk = this.headVis;
    }
    if (best) this.engage(best, now);
    else {
      if (cur && see) this.vis = true;
      else if (this.vis) { this.vis = false; this.lostT = now; }
      if (cur && !see && now - (this.lostT ?? now) > 0.4) this.lose(cur, now);
    }
    if (this.target && this.vis) {
      this.mem = null; this.lastSeen = this.target.pos.clone();
      if (this.team) for (const m of this.game.allEntities()) if (m.isBot && m !== this && m.alive && m.team === this.team) m.intel = { p: this.lastSeen, t: now };
    } else if (!this.target && step && !(this.mem && now - this.mem.t < 1)) this.hear(step.p, step.d, false);
  }
  engage(e, now) {
    const a = this.off(e.pos), m = this.mem, exp = m && now - m.t < 3 && m.p.distanceTo(e.pos) < 5;   // ждал его здесь
    this.target = e; this.vis = true; this.seenT = 0; this.mem = null; this.task = null; this.gd = null;
    this.reactT = this.d.react * rnd(0.8, 1.25) * (exp ? 0.65 : 1) * (a < 0.3 ? 0.8 : a > 1 ? 1.25 : 1);
    this.errX = gauss() * this.d.err * 1.5; this.errY = gauss() * this.d.err * 0.8; this.burst = 0; this.mvT = 0; this.coverT = 0; this.coverP = null; this.ta = null; this.tv?.set(0, 0, 0);
    this.goHead = Math.random() < this.d.head;
  }
  // противник скрылся: запомнить, куда он шёл, и держать этот угол
  lose(e, now) {
    const v = this.tv || _q.set(0, 0, 0); _p.set(this.lastSeen.x + v.x * 0.35, this.lastSeen.y, this.lastSeen.z + v.z * 0.35);
    this.target = null; this.vis = false; this.coverP = null; this.remember(_p, now, e, rnd(0.9, 2.6) * (1.3 - this.aggr * 0.6));
  }

  // Видна ли цель: лучи из глаз в голову, грудь, пояс и колени. Нужно минимум 2 видимые точки,
  // чтобы бот не «видел» сквозь щели. Возвращает видимую точку для прицеливания (или null).
  visibleAim(e, out) {
    this.eye(_a); e.chest(_c);
    if (this.world.smoke?.(_a, _c)) return null;   // за дымом не видно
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

  // ---------- взгляд ----------
  // мышь: разгон, ограниченная скорость и лёгкий перелёт; vy — с какой скоростью уходит сама цель
  mouse(yaw, pitch, w, dt, vy = 0) {
    const n = Math.max(1, Math.ceil(dt * w / 0.35)), h = dt / n, cap = w * 1.5;
    for (let i = 0; i < n; i++) {
      this.yawV += (w * w * wrap(yaw - this.yaw) - 1.7 * w * (this.yawV - vy)) * h; this.yawV = clamp(this.yawV, -cap, cap);
      this.pitchV += (w * w * (pitch - this.pitch) - 1.8 * w * this.pitchV) * h; this.pitchV = clamp(this.pitchV, -cap, cap);
      this.yaw += this.yawV * h; this.pitch += this.pitchV * h;
    }
    this.yaw = wrap(this.yaw); this.pitch = clamp(this.pitch, -1.3, 1.3);
  }
  // смотреть в точку пространства
  lookPt(p, dt, w = 6) {
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, l = Math.hypot(dx, dz); if (l < 0.05) return this.mouse(this.yaw, 0, w, dt);
    this.mouse(this.open(Math.atan2(-dx, -dz), secs()), clamp(Math.atan2(p.y - this.pos.y - this.eyeH, Math.max(l, 1.5)), -0.7, 0.7), w, dt);
  }
  // повернуться к точке (при закладке — взгляд вниз: pitch)
  lookAt(p, dt, pitch) { const dx = p.x - this.pos.x, dz = p.z - this.pos.z; this.mouse(dx * dx + dz * dz > 1e-4 ? Math.atan2(-dx, -dz) : this.yaw, pitch, 5, dt); }
  free(yaw) { this.eye(_w); _q.set(-Math.sin(yaw), 0, -Math.cos(yaw)); const h = this.world.raycast(_w, _q, 40); return h ? h.distance : 40; }

  // если в ту сторону стена в упор — смотреть на её край, откуда может выйти противник, а не в кирпичи
  open(yaw, now) {
    if (now > (this.opT || 0) || Math.abs(wrap(yaw - this.opY)) > 0.25) {
      this.opT = now + 0.25; this.opY = yaw; this.opD = 0; const r0 = this.free(yaw); this.opR = r0;
      if (r0 < 2.6) for (let a = 0.3; a < 2.2; a += 0.3) { const l = this.free(yaw + a), q = this.free(yaw - a); if (Math.max(l, q) > Math.max(3.2, r0 * 1.6)) { this.opD = l > q ? a : -a; break; } }
    }
    return yaw + this.opD;
  }

  // стоит на позиции: держит главный угол, время от времени проверяет другие проходы; в стену не смотрит
  guard(dt, now, look) {
    const key = look ? `${look.x | 0},${look.z | 0}` : '';
    if (!this.gd || this.gd.key !== key || this.gd.at.distanceToSquared(this.pos) > 2.5) {
      const L = []; for (let i = 0; i < 12; i++) { const y = i * Math.PI / 6 + 0.13; L.push([y, this.free(y)]); }
      let base = look ? Math.atan2(-(look.x - this.pos.x), -(look.z - this.pos.z)) : null;
      if (base === null || this.free(base) < 3) { const far = L.slice().sort((a, b) => b[1] - a[1]).slice(0, 3); base = base === null ? far[(Math.random() * far.length) | 0][0] : L.slice().sort((a, b) => Math.abs(wrap(a[0] - base)) - Math.abs(wrap(b[0] - base))).find((q) => q[1] > 5)?.[0] ?? far[0][0]; }
      this.gd = { key, at: this.pos.clone(), base, alt: L.filter((q) => q[1] > 7 && Math.abs(wrap(q[0] - base)) > 0.5).map((q) => q[0]), yaw: base, t: now + rnd(1.5, 4), jig: now + rnd(3, 7), dir: 0 };
    }
    const g = this.gd;
    if (now > g.t) { g.side = !g.side && g.alt.length > 0 && Math.random() < 0.65; g.yaw = g.side ? g.alt[(Math.random() * g.alt.length) | 0] : g.base + rnd(-0.12, 0.12); g.t = now + (g.side ? rnd(0.5, 1.2) : rnd(1.6, 4.5)); }
    this.mouse(g.yaw + Math.sin(now * 0.7 + this.aggr * 9) * 0.03, 0, 6, dt);
    // переминается: шаг в сторону и обратно — стоять столбом опасно
    if (now > g.jig) { if (!g.dir) { const s = Math.random() < 0.5 ? 1 : -1; g.dir = this.canStep(Math.cos(g.base) * s, -Math.sin(g.base) * s, 0.8) ? s : this.canStep(-Math.cos(g.base) * s, Math.sin(g.base) * s, 0.8) ? -s : 0; g.n = 2; } else { g.dir = -g.dir; g.n--; } if (!g.n || !g.dir) { g.dir = 0; g.jig = now + rnd(3, 8); } else g.jig = now + 0.28; }
    if (g.dir) { const k = RUN * 0.5; this.wishX = Math.cos(g.base) * g.dir * k; this.wishZ = -Math.sin(g.base) * g.dir * k; }
  }

  // взгляд на ходу: вперёд по маршруту, на подходе к повороту — за угол, по пути заглядывает в боковые проходы
  lookWalk(dt, now, wp) {
    const f = this.focus(now);
    if (f && !(this.mem && now - this.mem.t > 2.5 && f.distanceTo(this.pos) < 2)) { _w.set(f.x, f.y + 1.4, f.z); return this.lookPt(_w, dt, this.mem ? this.d.turn * 0.8 : 6); }
    if (now > (this.lkT || 0) || !this.look) {
      this.lkT = now + 0.16; const P = this.path, L = this.look ||= new THREE.Vector3(); this.eye(_a);
      L.copy(wp); let i = this.pathI;
      if (P) for (; i < P.length - 1 && i < this.pathI + 4; i++) { _b.copy(P[i + 1]).y += 1.45; if (_b.distanceTo(_a) > 16 || !this.world.visible(_a, _b)) break; L.copy(P[i + 1]); }
      const n = P?.[i + 1], d = Math.hypot(L.x - this.pos.x, L.z - this.pos.z);
      if (n && d < 5) { _d.subVectors(n, L).setY(0); const l = _d.length(); if (l > 0.1) L.addScaledVector(_d, Math.min(1.6, l) / l * (1 - d / 5)); }   // заранее наводится на угол
      else if (!n && d < 1.5) { _d.subVectors(L, this.pos).setY(0); if (_d.lengthSq() > 0.01) L.addScaledVector(_d.normalize(), 5); }
      L.y += 1.45;
      if (now > this.glT) {
        this.glT = now + rnd(1.3, 3.2); this.gl = null; const mv = Math.atan2(-(wp.x - this.pos.x), -(wp.z - this.pos.z)); let bl = 7;
        for (let k = 0; k < 4; k++) { const y = mv + (Math.random() < 0.5 ? -1 : 1) * rnd(0.6, Math.random() < 0.12 ? 3 : 1.9), r = this.free(y); if (r > bl) { bl = r; this.gl = { y, t: now + rnd(0.3, 0.7) }; } }
      }
    }
    if (this.gl && now < this.gl.t) return this.mouse(this.gl.y, 0, 7, dt);
    this.lookPt(this.look, dt, 6);
  }

  // ---------- ноги ----------
  // идти к точке: путь по сетке навигации (если она есть на карте) или напрямую; каждый раз немного другой
  goTo(p, o = {}) {
    const g = p.clone(), nav = this.world.nav;
    if (o.fresh) this.seed = (Math.random() * 1e9) | 0;
    this.goal = g; this.path = nav?.path(this.pos, g, { seed: this.seed, heat: this.team, mark: o.again ? 0 : 0.3, avoid: o.avoid }) || [g.clone()];
    this.pathI = 0; this.stuckT = 0; this.stT = secs();
  }
  // текущая точка пути (пройденные пропускаем); null — пришли
  steer() {
    const now = secs(); if (!this.path) return null;
    if (now - (this.stT || 0) > 0.5 && this.goal) this.goTo(this.goal, { again: true });   // отвлекался на бой — путь с нового места
    this.stT = now; const P = this.path;
    while (this.pathI < P.length) {
      const q = P[this.pathI]; if (Math.hypot(q.x - this.pos.x, q.z - this.pos.z) > (this.pathI === P.length - 1 ? 0.5 : 0.45)) break;
      this.pathI++;
    }
    // дальше уже можно напрямую — не доходит до самой точки (плавный поворот)
    if (now > (this.cutT || 0) && this.pathI < P.length - 1) { this.cutT = now + 0.2; if (this.world.nav?.walk(this.pos, P[this.pathI + 1], 0.5)) this.pathI++; }
    return this.pathI < P.length ? P[this.pathI] : null;
  }
  // можно ли шагнуть в эту сторону: нет стены (у колен и у груди) и под ногами пол
  canStep(dx, dz, L = 0.9) {
    const w = this.world; _q.set(dx, 0, dz);
    for (const h of [0.45, 1.25]) { _w.set(this.pos.x, this.pos.y + h, this.pos.z); if (w.raycast(_w, _q, L + this.radius)) return false; }
    _w.set(this.pos.x + dx * L, this.pos.y + 0.6, this.pos.z + dz * L); const f = w.raycast(_w, DOWN, 1.5);
    return !!f && f.distance < 1.3;
  }
  move(dx, dz, sp) { this.wishX = dx * sp; this.wishZ = dz * sp; }
  walkTo(wp, k) {
    _d.subVectors(wp, this.pos); const l = Math.hypot(_d.x, _d.z); if (l < 0.01) return;
    const last = this.path && this.pathI >= this.path.length - 1, v = this.speed() * k * (last ? Math.min(1, l / 0.5 + 0.35) : 1); this.move(_d.x / l, _d.z / l, v);
  }
  speed() { return RUN * this.d.speed * this.stats.mobility * (this.crouch ? 0.45 : 1); }
  // упёрся: низкое — перепрыгнуть, иначе отойти в свободную сторону и построить другой путь
  unstick(now) {
    this.stuckT = 0; if (now - (this.stuckAt || 0) > 6) this.stuckN = 0; this.stuckAt = now; this.stuckN++;
    const l = Math.hypot(this.wishX, this.wishZ) || 1, x = this.wishX / l, z = this.wishZ / l;
    _w.set(this.pos.x, this.pos.y + 0.35, this.pos.z); _q.set(x, 0, z); const low = this.world.raycast(_w, _q, 0.9);
    _w.y = this.pos.y + 1.15; if (low && this.onGround && this.stuckN < 3 && !this.world.raycast(_w, _q, 1.4)) { this.vel.y = 6.5; return; }
    let best = null, bs = -9; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.random(), dx = Math.cos(a), dz = Math.sin(a), s = dx * x + dz * z + Math.random() * 0.8; if (s > bs && this.canStep(dx, dz, 0.9)) { bs = s; best = [dx, dz]; } }
    if (best) { this.side = best; this.sideT = now + 0.35; }
    this.mv = null; this.mvT = 0; this.coverP = null;
    if (this.stuckN > 2) this.task = null;
    if (this.goal) this.goTo(this.goal, { fresh: true });
  }

  get eyeH() { return this.crouch ? 1.12 : 1.55; }
  eye(out) { return out.set(this.pos.x, this.pos.y + this.eyeH, this.pos.z); }
  chest(out) { return out.set(this.pos.x, this.pos.y + (this.crouch ? 0.82 : 1.15), this.pos.z); }

  // ---------- кадр ----------
  update(dt, now) {
    if (!this.alive) {
      // в режиме бомбы погибшие ждут следующего раунда
      if (!this.team) { this.respawnT -= dt; if (this.respawnT <= 0) this.spawn(); }
      this.avatar.update(dt, { pos: this.pos, yaw: this.yaw, pitch: 0, moving: 0 });
      return;
    }
    // восприятие (не каждый кадр)
    this.thinkT = (this.thinkT || 0) - dt;
    if (this.thinkT <= 0) { this.thinkT = 0.1 + Math.random() * 0.06; this.think(now); }
    this.wishX = this.wishZ = 0; this.fired = false;
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.ammo = this.stats.mag; }
    // режим бомбы: задача от «мозга» команды (frozen — заморозка перед раундом, busy — закладывает/разминирует,
    // move — точка пути, look — куда смотреть на позиции); в бою стрельба важнее задачи
    const plan = (this.game.botPlan ? this.game.botPlan(this, dt, now) : null) || (this.team && !this.target ? { look: null } : null);
    if (plan && (plan.frozen || plan.busy)) { this.crouch = !!plan.busy; if (plan.look) this.lookAt(plan.look, dt, plan.busy ? -0.6 : 0); }
    else if (this.target) this.fight(dt, now, plan);
    else this.calm(dt, now, plan);
    // замах гранатой: смотрит туда, куда бросает
    if (this.throwT > 0) { this.throwT -= dt; this.mouse(this.throwY, this.throwP, 14, dt); }
    this.legs(dt, now, plan);
    this.avatar.update(dt, { pos: this.pos, yaw: this.yaw, pitch: this.pitch, moving: this.moving * 1.5, shooting: this.fired, crouch: this.crouch });
  }

  // ---------- бой ----------
  fight(dt, now, plan) {
    const e = this.target, D = this.d; e.chest(_c);
    // скорость цели — по её смещению
    const ta = this.ta; if (ta && dt > 0) { this.tv ||= new THREE.Vector3(); _q.set((e.pos.x - ta.x) / dt, 0, (e.pos.z - ta.z) / dt); if (_q.lengthSq() < 150) this.tv.lerp(_q, Math.min(1, dt * 9)); } (this.ta ||= new THREE.Vector3()).copy(e.pos);
    this.eye(_a); const p = this.vis ? e.pos : this.lastSeen || e.pos, head = this.goHead && this.headOk;
    const dx = p.x - _a.x, dz = p.z - _a.z, h2 = dx * dx + dz * dz, flat = Math.sqrt(h2) || 0.01, dy = p.y + (head ? _c.y - e.pos.y + 0.42 : this.aimH ?? 1.15) - _a.y, dist = Math.hypot(flat, dy);
    if (this.vis) this.seenT += dt;
    // ошибка прицела плавает; чем дольше ведёт цель, тем она меньше
    const run = Math.hypot(this.tv?.x || 0, this.tv?.z || 0), sg = D.err * (0.85 + Math.min(dist, 45) / 200) * (1 + 1.6 * Math.exp(-this.seenT * 1.3)) * (run > 2 ? 1.2 : run < 0.5 ? 0.7 : 1), q = Math.sqrt(2 * dt / 0.4);
    this.errX += -this.errX * dt / 0.4 + gauss() * sg * q; this.errY += -this.errY * dt / 0.4 + gauss() * sg * 0.55 * q;
    const wantY = Math.atan2(-dx, -dz) + this.errX, wantP = Math.atan2(dy, flat) + this.errY;
    const rx = (this.vis ? this.tv?.x || 0 : 0) - this.vel.x, rz = (this.vis ? this.tv?.z || 0 : 0) - this.vel.z;
    // до реакции — только замечает; дальше наводится
    if (this.seenT > this.reactT * 0.45 || !this.vis) this.mouse(wantY, wantP, D.turn, dt, (rx * dz - dx * rz) / Math.max(h2, 1) * D.lead);
    else this.mouse(this.yaw, this.pitch, D.turn, dt);
    this.fightMove(dt, now, dist, dx / flat, dz / flat, plan);
    // спуск: только когда ствол наведён, цель видна и свой не на линии огня
    if (this.reloadT > 0 || !this.vis || this.seenT < this.reactT || this.throwT > 0) return;
    if (this.ammo <= 0) { this.reloadT = this.wd.reload * 1.15; this.coverT = 0; return; }
    if (now < this.nextShot) return;
    const miss = Math.hypot(wrap(wantY - this.yaw) * Math.cos(this.pitch), wantP - this.pitch), sniper = this.weaponId === 'sniper', v = Math.hypot(this.vel.x, this.vel.z);
    if (miss > Math.atan((head ? 0.13 : 0.24) / dist) * D.tol + 0.008) return;
    if (v > 1.5 && dist > (this.wd.auto ? 10 : 8) && this.weaponId !== 'shotgun' && !this.coverP && !plan?.flee) return;   // на ходу издалека не стреляет — сначала остановится
    if (sniper && (v > 0.5 || this.seenT < 0.35)) return;
    if (!this.world.visible(_a, _b.set(_a.x + dx, _a.y + dy, _a.z + dz))) { this.nextShot = now + 0.08; this.thinkT = 0; return; }   // цель могла уйти за стену
    if (this.mateInWay(dist)) { this.nextShot = now + 0.15; this.mvT = Math.min(this.mvT, 0.05); this.mv = 'go'; return; }
    this.shoot(now, dist, v);
  }
  // пуля летит туда, куда смотрит ствол в этот момент
  shoot(now, dist, v) {
    const st = this.stats, w = this.weaponId, D = this.d;
    if (this.burst <= 0) this.burst = this.wd.auto ? Math.ceil(dist < 8 ? rnd(8, 16) : dist < 17 ? rnd(4, 9) : dist < 32 ? rnd(2, 5) : rnd(1, 3)) : 1;
    this.ammo--; this.burst--; this.fired = true;
    const gap = 60 / st.rpm;
    this.nextShot = now + (this.burst > 0 ? gap : this.wd.auto ? gap + rnd(0.16, 0.34) * D.pause * (1 + dist / 60) : w === 'sniper' || w === 'shotgun' ? gap * 1.05 + rnd(0, 0.15) * D.pause : gap * 1.1 + rnd(0.03, 0.12) * D.pause * (1 + dist / 25));
    this.goHead = this.goHead ? Math.random() < 0.8 : this.burst <= 0 && Math.random() < D.head;
    const cp = Math.cos(this.pitch), err = (w === 'sniper' ? (this.seenT > 0.35 && v < 0.6 ? 0.0008 : 0.06) : st.spreadAds + Math.min(1, v / RUN) * st.spreadHip * 0.8 * (this.crouch ? 0.8 : 1));
    _dir.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    this.eye(_a); this.game.botFire(this, _a, _dir, err);
    // отдача уводит ствол; чем опытнее бот, тем лучше держит
    const k = st.recoil * 0.011 * (1 - D.ctl * 0.8); this.pitch += k * rnd(0.7, 1.2); this.yaw += k * gauss() * 0.45;
  }
  mateInWay(dist) {
    if (!this.team) return false; const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    for (const m of this.game.allEntities()) { if (m === this || !m.alive || m.team !== this.team) continue; const x = m.pos.x - this.pos.x, z = m.pos.z - this.pos.z, t = x * fx + z * fz; if (t > 0.3 && t < dist && Math.abs(x * fz - z * fx) < 0.42 && Math.abs(m.pos.y - this.pos.y) < 1.2) return true; }
    return false;
  }

  // ноги в бою: отстрелял очередь — шаг в сторону; перезаряжается или ранен — за укрытие. fx, fz — направление на противника
  fightMove(dt, now, dist, fx, fz, plan) {
    const sp = this.speed(), w = this.weaponId, sniper = w === 'sniper', shotty = w === 'shotgun';
    if (plan?.flee && plan.move) { this.crouch = false; return this.walkTo(plan.move, 1); }   // уходит от взрыва, продолжая стрелять
    const dry = this.reloadT > 0.5 || this.ammo <= 0, hurt = this.hp < 38 && now - this.hurtT < 1.5 && this.aggr < 0.6;
    if ((dry || hurt) && !this.coverP && now > this.coverT && dist > 3.5) {
      this.coverT = now + 1.4; this.target.chest(_c); _c.y += 0.4; const c = this.world.nav?.cover(this.pos, _c, 7);
      if (c) { this.coverP = c.p; this.cvT = now + 2.6; this.goTo(c.p); }
    }
    if (this.coverP) {
      const wp = now < this.cvT ? this.steer() : null;
      if (wp && (dry || hurt)) { this.crouch = false; return this.walkTo(wp, 1); }
      this.coverP = null;
    }
    this.mvT -= dt; this.chk = (this.chk || 0) - dt;
    if (this.mvT <= 0) {
      const close = dist < 7 || (dist < 12 && (shotty || w === 'smg'));
      if (sniper) { this.mv = this.mv === 'stop' && this.nextShot > now + 0.5 ? 'go' : 'stop'; this.mvT = this.mv === 'go' ? rnd(0.35, 0.7) : rnd(0.5, 1); }
      else if (close || dry) { this.mv = 'go'; this.mvT = rnd(0.25, 0.7); }
      else if (this.mv === 'stop' && this.burst <= 0) { this.mv = 'go'; this.mvT = rnd(0.22, 0.55); }
      else { this.mv = 'stop'; this.mvT = rnd(0.45, 0.9) * (1 + dist / 50); }
      this.crouch = this.mv === 'stop' && !sniper && dist > 12 && Math.random() < 0.28;
      if (this.mv === 'go') {
        const s = Math.random() < 0.72 ? -(this.sd || (Math.random() < 0.5 ? 1 : -1)) : (this.sd || 1), fwd = dist > this.stats.range * 0.9 || (shotty && dist > 7) ? 1 : dist < 3.5 && !shotty ? -0.6 : rnd(-0.25, 0.3) * (1 + this.aggr);
        this.sd = s; this.fw = fwd; this.chk = 0;
      }
    }
    if (this.mv !== 'go') return;
    if (this.chk <= 0) {
      // шаг только туда, где не стена и не обрыв
      this.chk = 0.12; const go = (s, f) => { const x = -fz * s + fx * f, z = fx * s + fz * f, l = Math.hypot(x, z) || 1; return this.canStep(x / l, z / l, 0.75) ? [x / l, z / l] : null; };
      const d = go(this.sd, this.fw); this.stp = d;
      if (!d) { this.stp = go(-this.sd, this.fw) || go(-this.sd, 0) || go(0, -1) || go(0, 1); if (this.stp) { this.sd = -this.sd; } }
    }
    if (this.stp) this.move(this.stp[0], this.stp[1], sp * 0.95);
  }

  // ---------- противника не видно ----------
  calm(dt, now, plan) {
    const m = this.mem; if (m && now - m.t > 7) this.mem = null;
    // перезарядка, когда рядом спокойно
    if (this.reloadT <= 0 && this.ammo < this.stats.mag * (this.weaponId === 'sniper' ? 0.35 : 0.6) && (!m || now - m.t > 1.1 || this.ammo <= this.stats.mag * 0.15)) this.reloadT = this.wd.reload * 1.1;
    const blind = now < (this.blindT || 0);
    if (plan?.flee) { this.crouch = false; this.walkTo(plan.move, 1); return this.lookWalk(dt, now, plan.move); }
    if (blind) {   // ослеплён: отходит назад и в сторону
      if (now > (this.blT || 0)) { this.blT = now + 0.4; const s = Math.random() < 0.5 ? 1 : -1, x = Math.sin(this.yaw) + Math.cos(this.yaw) * s * 0.7, z = Math.cos(this.yaw) - Math.sin(this.yaw) * s * 0.7, l = Math.hypot(x, z); this.blD = this.canStep(x / l, z / l) ? [x / l, z / l] : null; }
      if (this.blD) this.move(this.blD[0], this.blD[1], this.speed() * 0.8); return this.mouse(this.yaw + Math.sin(now * 5) * 0.1, 0.1, 5, dt);
    }
    // только что потерял из виду: держит угол, где он скрылся, а не отворачивается
    if (m && now < this.holdT && !plan?.urgent) {
      _w.set(m.p.x, m.p.y + 1.35, m.p.z); this.lookPt(_w, dt, this.d.turn * 0.9);
      if (this.reloadT > 0 || this.hp < 40) {
        if (!this.coverP && now > this.coverT) { this.coverT = now + 2; _c.set(m.p.x, m.p.y + 1.5, m.p.z); const c = this.world.nav?.cover(this.pos, _c, 6); if (c) { this.coverP = c.p; this.goTo(c.p); } }
        if (this.coverP) { const wp = this.steer(); if (wp) this.walkTo(wp, 1); else this.coverP = null; }
      } else {
        // сдвигается вбок, чтобы не ждать там, где его видели последний раз
        if (now > (this.pkT || 0)) { this.pkT = now + rnd(0.3, 0.9); const s = Math.random() < 0.5 ? 1 : -1, l = Math.hypot(m.p.x - this.pos.x, m.p.z - this.pos.z) || 1, x = -(m.p.z - this.pos.z) / l * s, z = (m.p.x - this.pos.x) / l * s; this.pk = Math.random() < 0.55 && this.canStep(x, z, 0.8) ? [x, z] : null; }
        if (this.pk && this.canStep(this.pk[0], this.pk[1], 0.5)) this.move(this.pk[0], this.pk[1], this.speed() * 0.5);
      }
      return;
    }
    this.coverP = null;
    if (now < this.restT && !plan?.urgent) return this.guard(dt, now, null);
    // подержал угол — решает: дожимать, или заняться своим делом
    if (m && !this.task && m.t !== this.decT) {
      this.decT = m.t; const d = m.p.distanceTo(this.pos);
      if (!plan?.urgent && this.hp > 35 && d < (plan ? 15 : 30) && Math.random() < 0.25 + this.aggr * 0.6) { this.task = { k: 'chase', until: now + (plan ? 4 : 8) }; this.goTo(m.p, { fresh: Math.random() < 0.4 }); }
      else if (!plan) this.task = this.pick(now, m.p);
    }
    const T = this.task;
    if (T?.k === 'chase' && now < T.until && !plan?.urgent) {
      const wp = this.steer(); if (wp) { this.crouch = false; const near = m && m.p.distanceTo(this.pos) < 9; this.walkTo(wp, near ? 0.62 : 1); return this.lookWalk(dt, now, wp); }
      this.mem = null; this.task = { k: 'hold', until: now + rnd(0.8, 2) };   // пришёл — никого: осмотреться
    }
    if (plan) {
      if (this.task?.k === 'hold' && now < this.task.until && !plan.urgent) return this.guard(dt, now, null);
      this.task = null;
      if (plan.move) { this.crouch = false; this.walkTo(plan.move, plan.walk ? 0.55 : 1); this.lookWalk(dt, now, plan.move); }
      else { const f = this.focus(now); if (f && this.sees(f, now)) { _w.set(f.x, f.y + 1.35, f.z); this.lookPt(_w, dt, 7); } else this.guard(dt, now, plan.look); if (!this.gd) return; if (this.gd.cr === undefined) this.gd.cr = Math.random() < 0.3; this.crouch = this.gd.cr && !this.gd.dir; }
      return;
    }
    this.roam(dt, now);
  }
  // есть ли смысл смотреть туда: не в упор ли стена
  sees(f, now) { if (now > (this.fsT || 0)) { this.fsT = now + 0.3; this.eye(_a); _q.set(f.x - _a.x, 0, f.z - _a.z); const l = _q.length() || 1, h = this.world.raycast(_a, _q.divideScalar(l), l); this.fsOk = !h || h.distance > Math.min(4, l * 0.6); } return this.fsOk; }

  // «каждый сам за себя»: обходит карту, идёт на шум, иногда держит угол
  roam(dt, now) {
    const z = `${this.pos.x / 6 | 0},${this.pos.z / 6 | 0}`; this.been.set(z, now);
    let T = this.task; if (!T || (T.k === 'hold' && now > T.until) || T.k === 'chase') T = this.task = this.pick(now);
    // шум неподалёку — пойти проверить
    const h = this.heard; if (h && h.t !== this.hrT && T.k === 'go') { this.hrT = h.t; if (this.hp > 45 && h.d < 40 && Math.random() < this.aggr * 0.45) { T = this.task = { k: 'go', loud: true }; this.goTo(h.p, { fresh: true }); } }
    if (T.k === 'hold') {
      const f = this.focus(now); if (f && this.sees(f, now)) { _w.set(f.x, f.y + 1.35, f.z); this.lookPt(_w, dt, 7); } else this.guard(dt, now, null);
      this.crouch = !!T.cr && !this.gd?.dir; return;
    }
    const wp = this.steer(); this.crouch = false;
    if (!wp) { this.task = Math.random() < 0.34 - this.aggr * 0.2 ? { k: 'hold', until: now + rnd(2, 6.5), cr: Math.random() < 0.3 } : Math.random() < 0.3 ? { k: 'hold', until: now + rnd(0.4, 1.1) } : this.pick(now); return; }
    // рядом кто-то ходит — крадётся
    const quiet = h && !h.loud && now - h.t < 2.5 && h.d < 11; this.walkTo(wp, quiet ? 0.6 : 1); this.lookWalk(dt, now, wp);
  }
  // куда пойти дальше: подальше, туда, где давно не был и где не натоптано; с хорошим обзором — интереснее
  pick(now, avoid) {
    const nav = this.world.nav;
    if (!nav) { this.goTo(this.world.spawns[(Math.random() * this.world.spawns.length) | 0]); return { k: 'go' }; }
    const heat = nav.heat(this.team), span = Math.min(45, Math.max(nav.nx, nav.nz) * nav.step * 0.5); let best = null, bs = -1e9;
    for (let i = 0; i < 16; i++) {
      const n = nav.nodes[(Math.random() * nav.nodes.length) | 0], d = Math.hypot(n.x - this.pos.x, n.z - this.pos.z); if (d < span * 0.25) continue;
      const t = this.been.get(`${n.x / 6 | 0},${n.z / 6 | 0}`); nav.sight(n);
      const s = Math.random() * 0.9 - (t ? 1.6 * Math.exp(-(now - t) / 70) : 0) - Math.min(1.2, heat[n.k] * 0.6) - Math.abs(d - span * 0.7) / span * 0.6 + (n.far > 14 ? 0.25 : 0) + (n.near > 1 && n.near < 7 ? 0.25 : 0) - (avoid && Math.hypot(n.x - avoid.x, n.z - avoid.z) < 10 ? 0.8 : 0);
      if (s > bs) { bs = s; best = n; }
    }
    this.goTo((best || nav.nodes[(Math.random() * nav.nodes.length) | 0]).p, { fresh: true, avoid }); return { k: 'go' };
  }

  // ---------- физика ----------
  legs(dt, now, plan) {
    const still = plan && (plan.frozen || plan.busy);
    if (!still) {
      if (now < this.sideT && this.side) this.move(this.side[0], this.side[1], this.speed() * 0.8);
      // разойтись с другими ботами, а не толкаться в проходе
      for (const m of this.game.allEntities()) {
        if (m === this || !m.alive || !m.isBot) continue; const x = this.pos.x - m.pos.x, z = this.pos.z - m.pos.z, d = Math.hypot(x, z); if (d > 1 || d < 1e-3 || Math.abs(m.pos.y - this.pos.y) > 1.2) continue;
        const k = (1 - d) * 3.2; this.wishX += (x / d - z / d * 0.7) * k; this.wishZ += (z / d + x / d * 0.7) * k;
      }
    }
    // огонь: из него выбегает, в чужой не заходит
    const fire = this.world.hot?.(this.pos, 0.7);
    if (fire && !still) { _d.subVectors(this.pos, fire.p); _d.y = 0; const sp = this.speed(), l = _d.length(); if (l > 1e-3) _d.divideScalar(l); else _d.set(1, 0, 0); if (l < 2.9) { this.wishX = _d.x * sp; this.wishZ = _d.z * sp; } else { const w = this.wishX * _d.x + this.wishZ * _d.z; if (w < 0) { this.wishX -= _d.x * w; this.wishZ -= _d.z * w; } } }
    const k = 1 - Math.exp(-(this.onGround ? 11 : 2) * dt);
    this.vel.x += (this.wishX - this.vel.x) * k; this.vel.z += (this.wishZ - this.vel.z) * k; this.vel.y -= 22 * dt;
    const bx = this.pos.x, bz = this.pos.z;
    _d.copy(this.vel).multiplyScalar(dt);
    const steps = Math.max(1, Math.ceil(_d.length() / 0.14)); _d.divideScalar(steps);
    this.onGround = false;
    for (let i = 0; i < steps; i++) {
      this.pos.add(_d);
      if (this.world.collideCapsule(this.pos, this.radius, this.height, _push)) this.onGround = true;
      if (_push.lengthSq() > 1e-10) { _push.normalize(); const v = this.vel.dot(_push); if (v < 0) this.vel.addScaledVector(_push, -v); }
    }
    // застревание
    const want = Math.hypot(this.wishX, this.wishZ), moved = Math.hypot(this.pos.x - bx, this.pos.z - bz) / Math.max(dt, 1e-3);
    if (dt > 0) { if (want > 1 && moved < want * 0.22) { this.stuckT += dt; if (this.stuckT > 0.35) this.unstick(now); } else this.stuckT = Math.max(0, this.stuckT - dt * 2); }
    if (this.pos.y < this.world.killY) { this.die(); this.respawnT = 2; }
    this.moving = Math.hypot(this.vel.x, this.vel.z) / 6.5;
  }

  hitTest(o, d, max) { return this.avatar.hitTest(o, d, max); }
  muzzle(out) { return this.avatar.muzzlePos(out); }
  dispose() { this.avatar.dispose(); }
}

const DOWN = new THREE.Vector3(0, -1, 0);
function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
