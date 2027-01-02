// Наблюдение из глаз другого игрока (после гибели в «Закладке бомбы»): его взгляд, его оружие в руках и всё, что он с ним делает —
// выстрелы, перезарядка, прицел, осмотр, нож, гранаты, бомба. Само оружие рисует main.js тем же путём, что и своё:
// пока есть e, curId/curCfg/curModel и «чьими глазами» (p) берутся отсюда.
import * as THREE from 'three';
import { WEAPONS, wdef, weaponStats, buildWeapon, disposeWeapon } from './weapons.js?v=202701021118';
import { knifeDraw, knifeInspect, knifeAttack } from './knife.js?v=202701021118';
import { nadeLen, nadeMeta } from './nadeview.js?v=202701021118';

// что игрок сообщает о себе в флагах состояния (сверх «жив, присел, стреляет»): main.js, отправка 'st'
export const FL = { reload: 8, air: 16, ads: 32, insp: 64, c4: 128, plant: 256, heavy: 512, atk: 10, ammo: 13 };   // atk — номер удара ножом (3 бита), ammo — патроны (8 бит)
const V = () => new THREE.Vector3(), OMEGA = 17;   // OMEGA — насколько плавно камера идёт за взглядом бота
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const MAX_MODELS = 8;

export class SpecView {
  // ctx: { W, nadeHand, vanim(), bomb(), audio, attach(wm), build(), clearBlind(), gloves(id), sound(id) }
  constructor(ctx) {
    this.ctx = ctx; this.e = null; this.id = ''; this.cfg = null; this.models = new Map();
    this.p = { alive: true, pos: V(), vel: V(), yaw: 0, pitch: 0, eye: 1.62, onGround: true, moving: 0, crouching: false };
    this.ads = false; this.empty = false; this.ammo = 0; this.mag = 0;
  }
  get special() { return this.id === 'c4' || !!WEAPONS[this.id]?.nade; }
  // ---------- что у него в руках ----------
  held(e) {
    const b = this.ctx.bomb();
    if (e.isBot) {
      const n = e.avatar.weaponId; if (WEAPONS[n]?.nade) return n;
      return b.carrier === e && e.bm?.act === 'plant' ? 'c4' : e.weaponId;
    }
    return e.flags & FL.c4 ? 'c4' : e.weaponId;
  }
  model(id, cfg) {
    const key = id + JSON.stringify(cfg, (k, v) => (k === 'skins' ? undefined : v)), M = this.models;
    let m = M.get(key); M.delete(key); m ||= buildWeapon(id, cfg, this.ctx.build());
    M.set(key, m);
    if (M.size > MAX_MODELS) for (const [k, x] of M) if (x !== m && x !== this.gun) { disposeWeapon(x); M.delete(k); break; }
    return m;
  }
  // собрать оружие союзников заранее (пока на экране смерть), чтобы переключение не дёргалось; по одному за вызов
  warm(list) {
    for (const e of list) {
      const id = e.weaponId; if (!e.alive || !e.cfg || !WEAPONS[id] || WEAPONS[id].nade || WEAPONS[id].bomb) continue;
      const n = this.models.size; this.model(id, e.cfg); if (this.models.size !== n) return;
    }
  }
  // ---------- за кем ----------
  sync(e) {
    if (e !== this.e) { if (this.e) this.end(); if (e) this.begin(e); }
    else if (e) { const id = this.keep > 0 ? this.id : this.held(e); if (id !== this.id || (!this.special && this.cfg !== e.cfg)) this.take(id, e, true); }
  }
  begin(e) {
    const p = this.p; this.e = e;
    p.pos.copy(e.pos); p.yaw = e.yaw; p.pitch = e.pitch || 0; p.eye = (e.isBot ? e.crouch : e.flags & 2) ? 1.02 : 1.62; p.vel.set(0, 0, 0); p.moving = 0; p.onGround = true;
    this.y = e.pos.y; this.vy = this.vp = 0; this.keep = 0; this.plantT = 0;
    this.re = this.insp = false; this.adsT = 0; this.atk = this.atkOf(e);
    this.ctx.clearBlind(); this.ctx.gloves(e.loadout?.gloves || 'default');
    this.take(this.held(e), e, false);
  }
  end() {
    const e = this.e; if (!e) return;
    this.gun?.group.removeFromParent(); this.gun = null; this.e = null; this.id = '';
    if (!e.out) e.avatar.root.visible = true;
    const W = this.ctx.W; this.calm(); W.ads = 0; this.ctx.vanim()?.stop(); this.ctx.clearBlind(); this.ctx.gloves(null);
  }
  clear() { this.end(); for (const m of this.models.values()) disposeWeapon(m); this.models.clear(); }
  calm() { const W = this.ctx.W; W.kick = W.kickRot = W.recP = W.recY = W.recTP = W.recTY = W.driftX = W.driftY = W.swY = W.swP = 0; W.fireT = W.inspectT = -1; W.burstN = 0; W.lastShotT = -9; W.lookY = W.lookP = undefined; }
  // взять в руки: draw — он сменил оружие у нас на глазах (доставание видно и слышно), иначе просто уже держит
  take(id, e, draw) {
    const { W, nadeHand } = this.ctx, va = this.ctx.vanim(), old = this.gun;
    const sp = WEAPONS[id]?.nade || id === 'c4';
    this.id = id; this.cfg = sp ? null : e.cfg; this.wd = sp ? WEAPONS[id] : wdef(id, e.cfg); this.stats = sp ? null : weaponStats(id, e.cfg);
    this.gun = null; const wm = sp ? this.ctx.special(id) : this.model(id, e.cfg); this.gun = wm;
    if (old && old !== wm) old.group.removeFromParent();
    this.ctx.attach(wm); wm.group.position.copy(wm.hip);
    if (!draw) this.calm(); W.fireT = W.inspectT = -1; W.ads = 0; W.kick = 0; W.hb = 0; this.re = false; this.ads = false;
    wm.anim.fire = 9; wm.anim.reload = 0;
    if (va) { va.bind(wm); va.stop(); if (draw && !wm.melee && !sp) va.play('draw', { empty: this.ammoOf(e) === 0 }); }
    if (wm.c4) wm.drawT = draw ? 0 : 1;
    if (wm.nade) {
      nadeHand.equip(wm); this.thr = null;
      if (e.isBot) { nadeHand.go('hold', 'hold'); this.thr = Math.max(0, 0.5 - nadeMeta(id, 'throw').rel); this.keep = 9; } else if (!draw) nadeHand.go('idle', 'idle');
    }
    if (wm.melee) { knifeDraw(wm); if (!draw) wm.k.draw = 1; }
    if (draw) this.ctx.sound(id, e.cfg);
  }
  atkOf(e) { return e.isBot ? 0 : (e.flags >> FL.atk) & 7; }
  ammoOf(e) { return e.isBot ? e.ammo : (e.flags >> FL.ammo) & 255; }

  // ---------- кадр ----------
  step(dt) {
    const e = this.e; if (!e) return;
    const p = this.p, b = this.ctx.bomb(), f = e.isBot ? (e.crouch ? 2 : 0) : e.flags, { W, nadeHand } = this.ctx, va = this.ctx.vanim(), wm = this.gun;
    e.avatar.root.visible = false;   // своё тело из глаз не видно
    if (dt <= 0) return;
    // взгляд: у игрока по сети он уже плавный, у бота — мягко вдогонку (бот поворачивается рывками)
    if (e.isBot) {
      // точное решение пружины без качания: не раскачивается и при редких кадрах
      const ex = Math.exp(-OMEGA * dt), s = (x, v, d) => { const j = (v - OMEGA * d) * dt; return [x + d + (j - d) * ex, (v - OMEGA * j) * ex]; };
      [p.yaw, this.vy] = s(p.yaw, this.vy, wrap(e.yaw - p.yaw)); [p.pitch, this.vp] = s(p.pitch, this.vp, e.pitch - p.pitch);
    } else { p.yaw = e.yaw; p.pitch = e.pitch; }
    // ступеньки — плавно, настоящий прыжок и перенос — сразу
    const dy = e.pos.y - this.y; p.vel.y = e.isBot ? e.vel.y : dy / dt;
    p.onGround = e.isBot ? e.onGround : !(f & FL.air); this.y = Math.abs(dy) > 0.7 || !p.onGround ? e.pos.y : this.y + dy * (1 - Math.exp(-dt * 20));
    p.pos.set(e.pos.x, this.y, e.pos.z);
    p.crouching = !!(f & 2); p.eye += ((p.crouching ? 1.02 : 1.62) - p.eye) * (1 - Math.exp(-14 * dt));
    const mv = (e.moving || 0) * (e.isBot ? 1 : 6 / 6.5); p.moving += (mv - p.moving) * (1 - Math.exp(-dt * 16));

    // патроны и перезарядка
    this.ammo = this.ammoOf(e); this.mag = this.stats?.mag || 0; this.empty = !this.special && this.id !== 'knife' && this.ammo === 0;
    const re = e.isBot ? e.reloadT > 0 : !!(f & FL.reload);
    if (re && !this.re && !this.special && !wm.melee) this.reload(e);
    this.re = re && !this.special; if (!this.re && va?.playing === 'reload' && !e.isBot && this.ammo > 0 && this.ammo < this.mag) va.stop('reload');   // прервал (дробовик)
    // прицел: боты сами в него не смотрят — с AWP «прикладываются», когда видят врага
    if (e.isBot) this.adsT = e.target?.alive && e.seenT > 0.12 ? 1.2 : Math.max(0, (this.adsT || 0) - dt);   // враг скрылся — ещё чуть-чуть смотрит в прицел
    this.ads = this.id === 'sniper' && !re && (e.isBot ? this.adsT > 0 : !!(f & FL.ads));
    // осмотр и нож
    const insp = !!(f & FL.insp) && !wm.nade; if (insp && !this.insp && !re) { if (wm.melee) knifeInspect(wm); else if (va) va.play('inspect'); } this.insp = insp;
    const at = this.atkOf(e); if (at !== this.atk) { this.atk = at; if (wm.melee) { const hv = !!(f & FL.heavy); knifeAttack(wm, hv); this.ctx.audio.swing(hv); } }
    // гранаты: у игрока — те же кнопки, у бота — замах и бросок
    if (wm.nade) {
      if (!e.isBot) nadeHand.input(!!(f & FL.reload), !!(f & FL.ads));
      else if (this.thr != null && (this.thr -= dt) <= 0) { this.thr = null; nadeHand.kind = 'throw'; nadeHand.go('throw', 'throw'); this.keep = Math.min(0.75, nadeLen(this.id, 'throw')); }
    }
    if (this.keep > 0 && this.keep < 9) this.keep -= dt;
    // закладка: набор кода на бомбе
    const pl = e.isBot ? e.bm?.act === 'plant' && b.carrier === e : !!(f & FL.plant); this.plantT = !pl ? 0 : e.isBot ? e.plantT : this.plantT + dt;
  }
  reload(e) {
    const va = this.ctx.vanim(), d = this.wd; if (!va) return;
    va.play('reload', { empty: this.ammo === 0, n: Math.max(1, d.mag - this.ammo), dur: d.reload });
  }
}
