// Онлайн «Закладка бомбы»: те же правила, что в bomb.js, но только с игроками по сети — ботов нет.
// • Пока игрок один — ожидание (lobby): можно ходить, стрелять и покупать. Вошёл второй — разминка (warm) 30 с: у всех $16 000,
//   после гибели возвращаются через 3 с. Потом матч. Если во время матча остался один игрок — снова ожидание.
// • Раунды и бомбу ведёт один из игроков — ведущий (isHost). Он рассылает снимок матча (gs).
//   Если ведущий вышел или пропал, матч с того же места продолжает следующий по времени входа (номер эпохи ep растёт).
// • Здоровье, деньги и вещи каждый игрок считает сам и рассылает (pv); гибель — событие die.
// • Попадание — событие hit тому, в кого попали. rk — номер матча и раунда: сообщения прошлого раунда не учитываются.
// Сообщения идут через net.send({ t: 'ev', d, to }) — одинаково для сервера (server.js) и для P2P-комнат.
import { BombMode, TM, HALF } from './bomb.js?v=202701021347';
import { ECON, DEF_PISTOL } from './shop.js?v=202701021347';
import { WEAPON_LIMITS } from './net.js?v=202701021347';

export const TEAM_MAX = 5;
const WARM = 30;   // с, разминка перед матчем
const HOST_LOST = 4, QUIET = 6, AWAY = 15;   // с: нет вестей от ведущего — его сменят; молчит — не ждать его очереди; пропал — убрать из матча
const PRIM = ['smg', 'shotgun', 'ak', 'm4', 'sniper'], PIST = ['glock', 'usp', 'deagle'];
const other = (t) => t === 'T' ? 'CT' : 'T';
const num = (v, d = 0) => typeof v === 'number' && Number.isFinite(v) ? v : d;
const clamp = (v, a, b) => Math.max(a, Math.min(b, num(v, a)));
const r2 = (v) => Math.round(v * 100) / 100;
const isPos = (p, n) => Array.isArray(p) && p.length >= n && p.slice(0, n).every((v) => Number.isFinite(v) && Math.abs(v) < 5000);
const clock = () => performance.now() / 1000;

export class BombNet extends BombMode {
  // ctx сверх обычного: net, remotes (Map), order() — порядок входа игрока, deadMe(p) — ждать без тела,
  // onKill(killer, victim, w, head)
  constructor(ctx) { super(ctx); this.net = true; this.reset(); }
  reset() {
    this._host = false; this.ep = 0; this.hostId = null; this.gs = null; this.gsAt = -1e9; this.seen = new Map();
    this.entered = false; this.match = 0; this.round = 0; this.J = {}; this.jn = 0; this.askAt = 0; this.key = ''; this.pvKey = '';
    this.score = { T: 0, CT: 0 }; this.lossLv = { T: 1, CT: 1 }; this.sentAt = this.pvAt = 0; this.phase = 'wait'; this.t = 0; this.buyT = 0;
    this.bombState = null; this.carrier = null; this.defuser = null; this.ents = []; this.bornAt = clock();
  }
  get isHost() { return this._host; }
  get rk() { return this.match * 100 + this.round; }
  get frozen() { return this.active && (this.phase === 'freeze' || this.phase === 'wait'); }
  // ожидание и разминка: закупка где угодно, после гибели — сразу назад
  get warmup() { return this.active && (this.phase === 'lobby' || this.phase === 'warm'); }
  owns(e) { return e.isMe; }
  idOf(e) { return e.isMe ? this.ctx.net.id : e.id; }
  ent(id) { return id === this.ctx.net.id ? this.ctx.me : this.ctx.remotes.get(id) || null; }
  say(d, to) { this.ctx.net.send({ t: 'ev', d, to }); }
  pay(e, amount) { if (this.owns(e) && !this.warmup) super.pay(e, amount); }
  resetEnt(e) { if (this.owns(e)) super.resetEnt(e); }

  // ---------- вход в матч ----------
  // состав для экрана выбора стороны: кто уже играет. Стороны — поровну: туда, где людей больше, войти нельзя
  roster() {
    const out = { T: [], CT: [], size: TEAM_MAX };
    if (this.fresh()) for (const [id, team] of this.gs.P) if (id !== this.ctx.net.id) out[team]?.push({ name: this.ctx.remotes.get(id)?.name || 'Игрок' });
    if (this.entered) { for (const k of ['T', 'CT']) out[k].full = this.warmup && k !== this.ctx.me.team && out[k].length >= TEAM_MAX ? 'мест нет' : ''; return out; }   // смена команды: при равных составах меняются двое
    for (const s of ['T', 'CT']) out[s].full = out[s].length >= TEAM_MAX ? 'мест нет' : out[s].length > out[other(s)].length ? 'здесь больше' : '';
    return out;
  }
  fresh() { return !!this.gs && clock() - this.gsAt < HOST_LOST; }
  start({ team, vr }) {
    const c = this.ctx;
    this.active = true; this.frameAt = clock(); this.vr = !!vr; this.want = this.picked = team;
    c.me.team = team; c.me.money = ECON.start; this.entered = false; this.ents = [];
    this.setup(); this.resetEnt(c.me); this.syncMe('pistol');
    for (const r of c.remotes.values()) this.hide(r);
    const [x, z] = this.meta.spawns[team][0]; c.deadMe(this.ground(x, z), this.meta.yaw[team]);
    // матч идёт — войти в него (даже если ведущий замолчал: update продолжит с того же места)
    if (this.gs && c.remotes.size) { const g = this.gs; this.gs = null; this.apply(g, this.hostId, true); this.gsAt = clock(); this.ask(); }
    // в комнате никого или все ещё выбирают сторону (ведущий шлёт снимок раз в секунду) — начать свой матч
    else if (!c.remotes.size || clock() - this.bornAt > 3) { this.gs = null; this.become(); }
    else { this.gsAt = clock(); this.ask(); c.hud.message('Подключение к матчу…', 3); }   // подождать вестей от ведущего; не будет — начать самому (update)
  }
  stop() {
    if (this.active) super.stop();
    this.reset();
  }
  ask() { this.askAt = clock(); this.picked = this.want; this.say({ k: 'in', team: this.want }); }
  hide(r) { r.alive = false; r.out = true; r.avatar.root.visible = false; }

  // ---------- ведущий ----------
  become() {
    const c = this.ctx, now = clock();
    this._host = true; this.hostId = c.net.id; this.ep++; this.key = '';
    if (!this.match) { this.entered = true; this.ents = [c.me]; this.startLobby(); return; }
    if (!this.entered) this.admit(c.me, this.want);
    for (const e of this.ents) if (!e.isMe) this.seen.set(e.id, now);
    this.noPick = null;
    if (this.bombState === 'carried' && !this.carrier) this.placeBomb({}, this.bombPos, 0);   // бомба была у вышедшего ведущего
  }
  stepDown() { this._host = false; }
  // ожидание → (двое) разминка → матч; остался один — снова ожидание
  flow() {
    const n = this.ents.length;
    if (this.phase === 'lobby') { this.t = 0; if (n > 1) { this.phase = 'warm'; this.t = WARM; this.warmFx(); } }
    else if (n < 2) this.startLobby();
    else if (this.phase === 'warm' && this.t <= 0) this.startMatch();
  }
  startLobby() {
    const c = this.ctx, me = c.me, left = this.phase !== 'wait';
    this.match++; this.round = 0; this.phase = 'lobby'; this.t = this.buyT = this.bombT = 0;
    this.score = { T: 0, CT: 0 }; this.lossLv = { T: ECON.lossStart, CT: ECON.lossStart };
    this.bombState = null; this.carrier = this.defuser = this.planter = this.saver = this.site = this.noPick = null; this.defT = this.plantT = 0; this.lockMove = false;
    this.obj.c4.visible = this.obj.glow.visible = this.obj.marker.visible = false;
    this.closeBuy(); this.J = {}; this.sp = {};
    this.resetEnt(me); me.money = ECON.max; c.resetScore();
    const at = this.spot(me.team); this.sp[c.net.id] = at;
    c.spawnMe(this.ground(at[0], at[2], at[1] + 1), at[3]); this.roundFx();
    if (left) c.hud.message('Соперники вышли — ждём игроков', 3);
  }
  // случайное место на базе команды: [x, y, z, поворот]
  spot(team) {
    const L = this.meta.spawns[team], [x, z] = L[(Math.random() * L.length) | 0], p = this.ground(x, z);
    return [r2(p.x), r2(p.y), r2(p.z), this.meta.yaw[team]];
  }
  warmFx() { this.ctx.audio.tone(880, 0.15, 0.14); }
  startMatch() { this.match++; super.startMatch(); }
  // разминка: вернуться после гибели — оружие остаётся, деньги снова полные (вызывает main.js, когда вышло время)
  warmSpawn() {
    const c = this.ctx, me = c.me; if (!this.entered) return;
    me.money = ECON.max; me.armor = 0; me.helmet = false;
    this.reAt = this.spot(me.team); this.reT = clock();
    c.spawnMe(this.ground(this.reAt[0], this.reAt[2], this.reAt[1] + 1), this.reAt[3]);
    if (this.vr) this.autoBuy(me);
    me.inv.pistol ||= this.defPistol(me); this.freshBuys(me);
    c.refillAmmo(); this.syncMe(this.best(me)); this.spec = null;
  }
  // очередь в ведущие: кто раньше вошёл в комнату
  rank() {
    const c = this.ctx, my = c.order(c.net.id), now = clock(); let n = 0;
    for (const e of this.ents) if (!e.isMe && e.id !== this.hostId && now - (this.seen.get(e.id) ?? -1e9) < QUIET && c.order(e.id) < my) n++;
    return n;
  }
  // перед раундом: если игроки вышли и сторон не поровну, вошедшие последними переходят к соперникам
  fillTeams() {
    const c = this.ctx, moved = [];
    this.ents = this.ents.filter((e) => e.isMe || c.remotes.has(e.id));
    for (;;) {
      const T = this.ents.filter((e) => e.team === 'T'), CT = this.ents.filter((e) => e.team === 'CT'), d = T.length - CT.length;
      if (Math.abs(d) < 2) break;
      const S = d > 0 ? T : CT, e = S.filter((x) => !x.chose).pop() || S.pop(); e.team = other(e.team); this.resetEnt(e); moved.push(e);
    }
    for (const e of this.ents) e.chose = false;   // кто сам выбрал сторону, остаётся на ней
    if (moved.length) for (const e of this.ents) this.look(e);
    if (moved.includes(c.me)) this.movedMsg();
  }
  movedMsg() { this.ctx.hud.message(`Команды уравняли — теперь вы за ${this.ctx.me.team === 'T' ? 'террористов' : 'спецназ'}`, 3.5); }
  // игрок вошёл: в ожидании, на разминке и в заморозке — сразу на базу, посреди раунда — ждёт следующего
  admit(r, team, sure) {
    const L = (s) => this.ents.filter((e) => e.team === s);
    if (!sure && (L(team).length > L(other(team)).length || L(team).length >= TEAM_MAX)) team = other(team);
    if (L(team).length >= TEAM_MAX) return;
    const mates = L(team), avg = mates.reduce((a, e) => a + (e.money || 0), 0) / (mates.length || 1), now = this.warmup || this.phase === 'freeze';
    const j = { n: ++this.jn, al: +now, m: this.warmup ? ECON.max : Math.max(ECON.start, Math.round(avg / 50) * 50), at: now ? this.spot(team) : null };
    r.team = team; this.ents.push(r);
    const id = this.idOf(r); this.J[id] = j; this.seen.set(id, clock());
    if (r.isMe) this.enter(j);
    else { r.kills = r.deaths = 0; r.money = j.m; r.armor = 0; r.inv = { primary: null, pistol: DEF_PISTOL[team] }; this.place(r, j.al, j.at); this.look(r); }
    this.key = '';
  }
  // смена команды: у остальных — просьба ведущему. На разминке — свободно (перед матчем составы уравняются).
  // В матче — туда, где игроков не больше; иначе просьба ждёт минуту, пока кто-нибудь оттуда не захочет обратно, и двое меняются местами
  changeTeam(team) {
    const me = this.ctx.me; if (!this.entered || me.team === team) return;
    this.want = this.picked = team; this.closeBuy(true);
    if (!this.roomIn(me, team)) this.ctx.hud.notice('Ждём игрока, который поменяется с вами');
    if (this._host) this.moveTo(me, team); else this.say({ k: 'in', team }, this.hostId);
  }
  evenBots() { }
  roomIn(r, team) { const n = (s) => this.ents.filter((e) => e !== r && e.team === s).length; return n(team) < TEAM_MAX && (this.warmup || n(team) <= n(other(team))); }
  moveTo(r, team) {
    if (r.team === team) { this.key = ''; return; }
    const W = this.wish ||= new Map(), L = [[r, team]];
    if (!this.roomIn(r, team)) {
      const q = this.ents.find((e) => e.team === team && clock() - (W.get(this.idOf(e)) ?? -99) < 60);
      if (!q) { if (!this.warmup) W.set(this.idOf(r), clock()); this.key = ''; return; }
      L.push([q, r.team]);
    }
    for (const [e] of L) {
      if (this.carrier === e) super.dropBomb(e, false);
      if (this.defuser === e) { this.defuser = null; this.defT = 0; }
      W.delete(this.idOf(e));
    }
    this.ents = this.ents.filter((e) => !L.some(([q]) => q === e));
    for (const [e, t] of L) { this.admit(e, t, true); e.chose = true; }
    if (this.phase === 'freeze' && this.bombState === 'dropped') this.giveBomb();
    for (const e of this.ents) this.look(e);
  }
  // игрок вышел или пропал со связи: до следующего раунда команда играет без него
  remove(e) {
    if (this.carrier === e) { this.carrier = e; super.dropBomb(e, false); }
    if (this.defuser === e) { this.defuser = null; this.defT = 0; }
    this.ents = this.ents.filter((x) => x !== e); delete this.J[e.id]; this.hide(e); this.key = '';
  }
  onLeave(r) {
    this.seen.delete(r.id);
    if (this.active && this._host && this.ents.includes(r)) this.remove(r);
    else this.ents = this.ents.filter((e) => e !== r);
    if (this.carrier === r) { this.carrier = null; this.bombPos.copy(r.pos); }
    if (this.defuser === r) this.defuser = null;
    if (this.spec === r) this.spec = null;
    if (r.id === this.hostId) { this.gsAt = Math.min(this.gsAt, clock() - HOST_LOST); }
  }
  place(r, alive, at) {
    r.spawnAt(at ? { x: at[0], y: at[1], z: at[2] } : r.pos, at ? at[3] : r.yaw);
    if (!alive) { r.alive = false; r.hp = 0; r.avatar.die(); r.avatar.root.visible = false; }
  }
  snapshot() {
    const c = this.ctx, id = (e) => e ? this.idOf(e) : null, bp = this.bombPos;
    return {
      k: 'gs', ep: this.ep, m: this.match, r: this.round, ph: this.phase, sc: [this.score.T, this.score.CT], lv: [this.lossLv.T, this.lossLv.CT],
      bs: this.bombState, bp: [r2(bp.x), r2(bp.y), r2(bp.z), r2(this.obj.c4.rotation.y)], ca: id(this.carrier), si: this.site, pl: id(this.planter), sv: id(this.saver), de: id(this.defuser),
      en: this.phase === 'end' || this.phase === 'over' ? [this.end.win, this.end.why, this.end.loss, +this.end.planted] : null,
      P: this.ents.map((e) => [id(e), e.team]), sp: this.sp, J: this.J,
    };
  }
  broadcast(now) {
    const g = this.snapshot(), key = JSON.stringify(g);
    if (key !== this.key || now - this.sentAt > 1) {
      this.key = key; this.sentAt = now;
      g.t = r2(this.t); g.bt = r2(this.buyT); g.bb = r2(this.bombT); g.dt = r2(this.defT);
      g.sp = Object.fromEntries(Object.entries(g.sp || {}).map(([i, a]) => [i, a.map(r2)]));
      this.say(g);
    }
  }

  // ---------- кадр ----------
  update(dt, inp) {
    if (!this.active) return;
    const now = clock(), gap = now - this.frameAt; this.frameAt = now;
    // игра замирала у нас самих (загрузка, свёрнутая вкладка): письма ещё в очереди — не считать это молчанием других
    if (gap > 0.4) { this.gsAt += gap; for (const [id, t] of this.seen) this.seen.set(id, t + gap); }
    if (this._host) {
      this.kitCheck(now, dt); this.flow();
      super.update(dt, inp);
      this.broadcast(now);
    } else {
      this.t = Math.max(0, this.t - dt); if (this.buyT > 0) this.buyT -= dt;
      if (this.bombState === 'planted') { this.bombT = Math.max(0, this.bombT - dt); this.beep(dt); }
      if (this.defuser && !this.defuser.isMe) this.defT += dt;
      this.bombTick(dt);
      this.playerAct(dt, inp);
      this.buyTick(); this.specUpdate(dt); this.hudTick();
      if (!this.entered && now - this.askAt > 1) this.ask();
      if (now - this.gsAt > HOST_LOST + this.rank() * 1.5) { this.become(); return; }
    }
    this.report(now);
  }
  // своё состояние остальным: сразу при изменении и раз в секунду
  report(now) {
    const c = this.ctx, me = c.me; if (!this.entered || !me.inv) return;
    const pv = { k: 'pv', rk: this.rk, al: +me.alive, hp: Math.ceil(me.hp), m: me.money, a: Math.ceil(me.armor), h: +me.helmet, ki: +me.kit, p: me.inv.primary, s: me.inv.pistol, kl: me.kills || 0, d: me.deaths || 0 };
    if (this.reAt && now - this.reT < 1) pv.at = this.reAt;   // вернулся на разминке — где появился
    const key = JSON.stringify(pv);
    if ((key === this.pvKey || now - this.pvAt < 0.05) && now - this.pvAt < 1) return;
    this.pvKey = key; this.pvAt = now; this.say(pv);
  }
  // ведущий: пропавшие игроки и разминирование, которое ведёт другой игрок
  kitCheck(now, dt) {
    for (const e of this.ents.slice()) if (!e.isMe && now - (this.seen.get(e.id) ?? now) > AWAY) this.remove(e);
    const d = this.defuser;
    if (!d || d.isMe) return;
    if (this.bombState !== 'planted' || !d.alive || !this.nearBomb(d) || now - this.defAt > 2) { this.defuser = null; this.defT = 0; return; }
    this.defT += dt;
    if (this.defT >= (d.kit ? TM.kit : TM.defuse)) this.defuse(d);
  }

  // ---------- действия игрока: у ведущего — сразу, у остальных — просьба ведущему ----------
  playerAct(dt, inp) {
    const me = this.ctx.me, was = this.defuser === me;
    super.playerAct(dt, inp);
    if (this._host) return;
    const is = this.defuser === me, now = clock();
    if (is && (!was || now - this.defSay > 0.7)) { this.defSay = now; this.say({ k: 'def', rk: this.rk, on: 1 }, this.hostId); }
    else if (was && !is) this.say({ k: 'def', rk: this.rk, on: 0 }, this.hostId);
  }
  plant(e) {
    if (this._host) return super.plant(e);
    const now = clock(); if (now - (this.plSay || 0) < 0.5) return; this.plSay = now;
    const p = e.pos; this.say({ k: 'plant', rk: this.rk, p: [r2(p.x), r2(p.y), r2(p.z)] }, this.hostId);
  }
  defuse(e) { if (this._host) super.defuse(e); }   // остальным придёт снимок матча
  placeBomb(e, p, yaw) {
    if (this._host) return super.placeBomb(e, p, yaw);
    if (e.isMe && e.alive) this.say({ k: 'drop', rk: this.rk, p: [r2(p.x), r2(p.y), r2(p.z)], y: r2(yaw) }, this.hostId);
  }

  // ---------- магазин и табло ----------
  canBuy(e) { return this.warmup ? e.alive && this.entered : super.canBuy(e); }
  zone(e) { return this.warmup ? null : super.zone(e); }
  timeLeft() { return this.warmup ? null : super.timeLeft(); }
  topNote() { return this.phase === 'lobby' ? 'Ожидание игроков' : this.phase === 'warm' ? 'Разминка' : ''; }

  // ---------- попадания и гибель ----------
  hit(by, e, dmg, head, w) {
    this.say({ k: 'hit', rk: this.rk, d: Math.round(dmg * 10) / 10, h: +!!head, w }, e.id);
  }
  onDeath(e, info) {
    if (e.isMe && this.active && this.entered) this.tellDeath(e, info?.weapon === 'c4' ? 'c4' : info?.ent && info.ent !== e ? this.idOf(info.ent) : 'fall', info?.weapon, info?.head);
    super.onDeath(e);
  }
  dropBomb(e, thrown) { if (this._host || (thrown !== false && this.phase !== 'end')) super.dropBomb(e, thrown); }
  tellDeath(e, by, w, head) { this.say({ k: 'die', rk: this.rk, v: this.idOf(e), by, w: w || '', h: +!!head }); }

  // ---------- приём ----------
  recv(from, d) {
    if (!d || typeof d !== 'object') return;
    if (d.k === 'gs') return this.onGs(from, d);
    const r = this.ctx.remotes.get(from);
    if (!r || !this.active) return;
    this.seen.set(from, clock());
    if (d.k === 'in') {
      if (!this._host || (d.team !== 'T' && d.team !== 'CT')) return;
      if (!this.ents.includes(r)) this.admit(r, d.team); else this.moveTo(r, d.team);
      return;
    }
    if (d.k === 'pv') return this.onPv(r, d);
    if (d.rk !== this.rk || !this.ents.includes(r)) return;
    switch (d.k) {
      case 'hit': {
        const me = this.ctx.me, lim = WEAPON_LIMITS[d.w];
        if (!lim || !me.alive || r.team === me.team) return;
        const dmg = clamp(d.d, 0, lim.max * lim.pellets); if (dmg > 0) me.takeDamage(dmg, r, !!d.h, d.w);
        break;
      }
      case 'die': {
        const v = r;
        const by = this.ent(d.by), w = WEAPON_LIMITS[d.w] ? d.w : d.by === 'c4' ? 'c4' : 'fall';
        this.fell(v);
        if (by && by !== v) this.ctx.onKill(by, v, w, !!d.h); else this.ctx.hud.kill(d.by === 'c4' ? 'Бомба' : v.name, v.name, w, false, false);
        break;
      }
      case 'plant':
        if (this._host && isPos(d.p, 3) && this.carrier === r && r.alive) { if (Math.hypot(d.p[0] - r.pos.x, d.p[2] - r.pos.z) < 3) r.pos.set(d.p[0], d.p[1], d.p[2]); this.plant(r); }
        break;
      case 'drop':
        if (this._host && isPos(d.p, 3) && this.carrier === r && this.bombState === 'carried' && Math.hypot(d.p[0] - r.pos.x, d.p[2] - r.pos.z) < 10) this.placeBomb(r, { x: d.p[0], y: d.p[1], z: d.p[2] }, num(d.y));
        break;
      case 'def':
        if (!this._host) break;
        this.defAt = clock();
        if (!d.on) { if (this.defuser === r) { this.defuser = null; this.defT = 0; } }
        else if (!this.defuser && this.bombState === 'planted' && r.team === 'CT' && r.alive && this.nearBomb(r)) { this.defuser = r; this.defT = 0; }
        break;
    }
  }
  fell(v) { if (!v.alive && !v.avatar.alive) return; v.alive = false; v.hp = 0; v.avatar.die(); super.onDeath(v); }
  onPv(r, d) {
    const inv = { primary: PRIM.includes(d.p) ? d.p : null, pistol: PIST.includes(d.s) ? d.s : null };
    r.inv = inv; r.money = clamp(d.m, 0, ECON.max); r.armor = clamp(d.a, 0, 100); r.helmet = !!d.h; r.kit = !!d.ki; r.kills = clamp(d.kl, 0, 999); r.deaths = clamp(d.d, 0, 999);
    if (d.rk !== this.rk || !this.ents.includes(r)) return;
    const hp = clamp(d.hp, 0, 100); if (r.alive && hp < r.hp) r.avatar.hitReact();
    if (!d.al) this.fell(r);
    else { if (!r.alive && this.warmup) this.place(r, 1, isPos(d.at, 4) ? d.at : null); r.hp = hp; }
  }
  // снимок матча от ведущего
  onGs(from, g) {
    const c = this.ctx, now = clock();
    if (!(g.ep >= 0) || !Array.isArray(g.P) || !Array.isArray(g.sc) || !Array.isArray(g.lv) || !isPos(g.bp, 4)) return;
    // два ведущих сразу: остаётся тот, кто подхватил матч позже (больше эпоха), при равенстве — кто раньше вошёл в комнату
    if (from !== this.hostId && (this._host || this.fresh())) {
      const mine = this._host ? this.ep : this.gs?.ep ?? -1, h = this.hostId;
      if (g.ep < mine) return;
      if (g.ep === mine) {   // …а до того — чей матч ушёл дальше
        const far = num(g.m) * 100 + num(g.r) - (this._host ? this.rk : this.gs.m * 100 + this.gs.r);
        if (far < 0 || (far === 0 && !(c.order(from) < c.order(h)))) return;
      }
    }
    if (this._host) this.stepDown();
    this.hostId = from; this.ep = g.ep; this.gsAt = now; this.seen.set(from, now);
    if (this.active) this.apply(g, from, false); else this.gs = g;
  }
  apply(g, from, first) {
    const c = this.ctx, me = c.me, prev = this.gs, myId = c.net.id;
    this.gs = g;
    const newMatch = g.m !== this.match, newRound = newMatch || g.r !== this.round, wasIn = this.entered;
    const mine = g.P.find((p) => p[0] === myId), ents = [];
    if (mine) { me.wasTeam = me.team; me.team = mine[1] === 'T' ? 'T' : 'CT'; this.want = me.team; ents.push(me); }
    const inGame = new Set();
    for (const [id, team] of g.P) {
      if (id === myId) continue; const r = c.remotes.get(id); if (!r) continue;
      r.team = team === 'T' ? 'T' : 'CT'; ents.push(r); inGame.add(r);
      r.money ??= ECON.start; r.armor ??= 0; r.kills ??= 0; r.deaths ??= 0;   // точные придут от самого игрока (pv)
      const j = g.J?.[id];
      if (!newRound && (r.out !== false || (j && r.jn !== j.n))) this.place(r, j ? j.al : 1, j?.at);
      if (j) r.jn = j.n;
    }
    for (const r of c.remotes.values()) if (!inGame.has(r) && r.out !== true) this.hide(r);
    this.ents = ents;
    const lk = me.team + '|' + ents.map((e) => (e.isMe ? '' : e.id + e.team)).join();
    if (lk !== this.lookKey) { this.lookKey = lk; for (const e of ents) this.look(e); }
    // счёт и время
    this.score = { T: num(g.sc[0]), CT: num(g.sc[1]) }; this.lossLv = { T: num(g.lv[0]), CT: num(g.lv[1]) };
    this.match = num(g.m); this.round = num(g.r); this.sp = g.sp || {}; this.J = g.J || {}; this.jn = Math.max(this.jn, ...Object.values(this.J).map((j) => num(j?.n)));
    const ph = this.phase, sync = (a, b) => Math.abs(a - b) > 0.25 || newRound || g.ph !== ph ? num(b) : a;
    this.t = sync(this.t, g.t); this.buyT = sync(this.buyT, g.bt); this.bombT = sync(this.bombT || 0, g.bb); this.phase = String(g.ph);
    this.site = g.si === 'A' || g.si === 'B' ? g.si : null; this.planter = this.ent(g.pl); this.saver = this.ent(g.sv);
    if (newRound) {
      this.defuser = null; this.defT = 0; this.plantT = 0; this.lockMove = false; this.closeBuy();
      this.obj.glow.visible = this.obj.c4.visible = this.obj.marker.visible = false;
      for (const r of inGame) { const s = this.sp[r.id] || (this.J[r.id]?.al && this.J[r.id].at); this.place(r, isPos(s, 4), s); }
    }
    // сам игрок: вошёл в матч, новый раунд или место отдали (пропадал со связи)
    if (!mine) { if (wasIn) { this.entered = false; this.askAt = 0; if (me.alive) c.deadMe(null); } }
    else if (!wasIn || (!newRound && this.J[myId] && this.J[myId].n !== this.myN)) this.enter(this.J[myId]);   // вошёл или сменил команду
    else if (newRound) {
      const s = this.sp[myId];
      const swap = me.wasTeam !== me.team, half = g.r === HALF + 1;
      if (newMatch || (swap && half)) { this.resetEnt(me); me.money = this.warmup ? ECON.max : ECON.start; } else if (swap || !me.alive) this.resetEnt(me);
      if (newMatch) c.resetScore();
      if (swap) { if (half) c.hud.message('Смена сторон', 3); else this.movedMsg(); }
      if (isPos(s, 4)) c.spawnMe(this.ground(s[0], s[2], s[1] + 1), s[3]); else c.deadMe(null);
      this.roundFx();
    }
    this.syncBomb(g, prev, newRound || !wasIn);
    if (this.phase === 'live' && ph === 'freeze') this.liveFx();
    if (this.phase === 'warm' && ph === 'lobby') this.warmFx();
    if (g.en && ph !== this.phase && Array.isArray(g.en)) {
      this.end = { win: g.en[0] === 'T' ? 'T' : 'CT', why: ['elim', 'time', 'bomb', 'defuse'].includes(g.en[1]) ? g.en[1] : 'elim', loss: clamp(g.en[2], 0, 3400), planted: !!g.en[3] };
      if (this.entered && wasIn) this.payEnd(me);
      this.endFx();
    }
  }
  // вход в матч
  enter(j) {
    const c = this.ctx, me = c.me, was = this.entered; this.entered = true; this.myN = j?.n; j ||= { al: 0, m: ECON.start };
    this.resetEnt(me); me.money = clamp(j.m, 0, ECON.max);
    if (!was) c.resetScore();
    if (j.al && isPos(j.at, 4)) { c.spawnMe(this.ground(j.at[0], j.at[2], j.at[1] + 1), j.at[3]); this.roundFx(); }
    else { this.syncMe(null); c.deadMe(null); c.hud.message('Вы вступите в игру в следующем раунде', 4); }
    if (this.picked !== me.team) { this.picked = me.team; this.movedMsg(); }
  }
  // бомба: сравнить с тем, что было, и показать перемену
  syncBomb(g, prev, fresh) {
    const c = this.ctx, me = c.me, was = fresh ? null : this.bombState, had = this.carrier === me, ca = this.ent(g.ca), de = this.ent(g.de);
    const at = () => this.bombPos.set(g.bp[0], g.bp[1], g.bp[2]);
    if (g.bs === 'carried') {
      this.bombState = 'carried'; this.obj.c4.visible = false;
      if (this.carrier !== ca || fresh) { this.carrier = ca; if (ca === me && was) c.audio.buy(); if (had && ca !== me) this.bombGone(); else c.refreshSlots(); }
    } else if (g.bs === 'dropped') {
      at(); this.carrier = null; this.bombState = 'dropped'; this.showC4(this.bombPos, g.bp[3]); if (had) this.bombGone();
    } else if (g.bs === 'planted') {
      at(); if (was !== 'planted') { this.plantFx(g.bp[3]); if (!fresh && this.planter === me) this.pay(me, ECON.plant); }
    } else if (g.bs === 'defused') {
      if (was !== 'defused') { at(); this.carrier = null; if (was) this.defuseFx(); else { this.bombState = 'defused'; this.showC4(this.bombPos, g.bp[3]); } if (!fresh && this.saver === me) this.pay(me, ECON.defuse); }
    } else if (g.bs === 'exploded') {
      if (was !== 'exploded') { at(); this.carrier = null; if (was) this.blast(); else this.bombState = 'exploded'; }
    } else { this.bombState = this.carrier = null; this.obj.c4.visible = false; if (had) this.bombGone(); }   // ожидание, разминка
    // кто разминирует: свою попытку ведущий подтверждает с задержкой — не сбрасывать её сразу
    if (this.bombState === 'planted' && !(this.defuser === me && !de && clock() - (this.defSay || 0) < 1)) {
      if (de !== this.defuser) { this.defuser = de; this.defT = de ? num(g.dt) : 0; }
    }
  }
}
