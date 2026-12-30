// Онлайн «Закладка бомбы»: те же правила, что в bomb.js, но с игроками по сети; пустые места занимают боты.
// • Раунды, бомбу и ботов ведёт один из игроков — ведущий (isHost). Он рассылает снимок матча (gs) и положение ботов (bt).
//   Если ведущий вышел или пропал, матч с того же места продолжает следующий по времени входа (номер эпохи ep растёт).
// • Здоровье, деньги и вещи каждый игрок считает сам и рассылает (pv); гибель — событие die. Ботов считает ведущий.
// • Попадание — событие hit тому, кто считает цель. rk — номер матча и раунда: сообщения прошлого раунда не учитываются.
// Сообщения идут через net.send({ t: 'ev', d, to }) — одинаково для сервера (server.js) и для P2P-комнат.
import { BombMode, TM } from './bomb.js?v=202612301354';
import { ECON, DEF_PISTOL } from './shop.js?v=202612301354';
import { teamBots } from './teampick.js?v=202612301354';
import { BOT_NAMES } from './bots.js?v=202612301354';
import { WEAPON_LIMITS } from './net.js?v=202612301354';

export const TEAM_MAX = 5;
const HOST_LOST = 4, AWAY = 6;   // с: нет вестей от ведущего — его сменят; нет вестей от игрока — его место займёт бот
const PRIM = ['smg', 'shotgun', 'ak', 'm4', 'sniper'], PIST = ['glock', 'usp', 'deagle'];
const other = (t) => t === 'T' ? 'CT' : 'T';
const num = (v, d = 0) => typeof v === 'number' && Number.isFinite(v) ? v : d;
const clamp = (v, a, b) => Math.max(a, Math.min(b, num(v, a)));
const r2 = (v) => Math.round(v * 100) / 100;
const isPos = (p, n) => Array.isArray(p) && p.length >= n && p.slice(0, n).every((v) => Number.isFinite(v) && Math.abs(v) < 5000);
const clock = () => performance.now() / 1000;

export class BombNet extends BombMode {
  // ctx сверх обычного: net, remotes (Map), order() — порядок входа игрока, deadMe(p) — ждать без тела,
  // onKill(killer, victim, w, head), botShot(o, e, w, s), dropBot(b)
  constructor(ctx) { super(ctx); this.net = true; this.reset(); }
  reset() {
    this._host = false; this.ep = 0; this.hostId = null; this.gs = null; this.gsAt = -1e9; this.seen = new Map();
    this.entered = false; this.match = 0; this.round = 0; this.J = {}; this.jn = 0; this.askAt = 0; this.key = ''; this.pvKey = '';
    this.score = { T: 0, CT: 0 }; this.lossLv = { T: 1, CT: 1 }; this.sentAt = this.pvAt = this.btAt = 0; this.phase = 'wait'; this.t = 0; this.buyT = 0;
    this.bombState = null; this.carrier = null; this.defuser = null; this.ents = []; this.bornAt = clock();
  }
  get isHost() { return this._host; }
  get rk() { return this.match * 100 + this.round; }
  get frozen() { return this.active && (this.phase === 'freeze' || this.phase === 'wait'); }
  owns(e) { return e.isMe || (e.isBot && this._host); }
  idOf(e) { return e.isMe ? this.ctx.net.id : e.id; }
  ent(id) { return id === this.ctx.net.id ? this.ctx.me : this.ctx.remotes.get(id) || this.ctx.bots.find((b) => b.id === id) || null; }
  say(d, to) { this.ctx.net.send({ t: 'ev', d, to }); }
  pay(e, amount) { if (this.owns(e)) super.pay(e, amount); }
  resetEnt(e) { if (this.owns(e)) super.resetEnt(e); }

  // ---------- вход в матч ----------
  // состав для экрана выбора стороны: кто уже играет (my — выбранная сторона)
  roster(my, size) {
    const bot = (i) => ({ name: BOT_NAMES[i % BOT_NAMES.length], bot: true }), g = this.fresh() ? this.gs : null, out = { T: [], CT: [], size };
    if (!g) { const t = teamBots(size * 2 - 1, my); for (const s of ['T', 'CT']) out[s] = t[s].map(bot); return out; }
    for (const [id, team] of g.P) if (id !== this.ctx.net.id) out[team]?.push({ name: this.ctx.remotes.get(id)?.name || 'Игрок' });
    for (const s of ['T', 'CT']) {
      out[s].full = out[s].length >= TEAM_MAX;
      const bots = g.B.filter((b) => b[1] === s).map((b) => bot(b[0])); if (my === s) bots.pop();   // игрок встаёт на место бота
      out[s].push(...bots);
    }
    out.size = Math.max(out.T.length + (my === 'T'), out.CT.length + (my === 'CT'));
    return out;
  }
  fresh() { return !!this.gs && clock() - this.gsAt < HOST_LOST; }
  start({ team, size, diff, vr }) {
    const c = this.ctx;
    this.active = true; this.frameAt = clock(); this.vr = !!vr; this.want = team; this.size = size; this.diff = diff;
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
    if (this.active) { super.stop(); this.ctx.clearBots(); }
    this.reset();
  }
  ask() { this.askAt = clock(); this.say({ k: 'in', team: this.want }); }
  hide(r) { r.alive = false; r.out = true; r.avatar.root.visible = false; }

  // ---------- ведущий ----------
  become() {
    const c = this.ctx, me = c.me, now = clock();
    this._host = true; this.hostId = c.net.id; this.ep++; this.key = '';
    for (const b of c.bots) { b.net = null; b.goal = b.path = null; b.vel.set(0, 0, 0); }
    if (!this.entered) {
      if (!this.round) { this.entered = true; this.ents = [me]; this.startMatch(); return; }
      this.admit(me, this.want);
    }
    for (const e of this.ents) if (!e.isBot && !e.isMe) this.seen.set(e.id, now);
    this.fetcher = null; this.noPick = null; this.tSite = this.site || (Math.random() < 0.5 ? 'A' : 'B');
    if (this.bombState === 'carried' && !this.carrier) this.placeBomb({}, this.bombPos, 0);   // бомба была у вышедшего ведущего
    this.planBots();
    for (const b of c.bots) if (b.team === 'T') b.bm.stage = 'site';
  }
  stepDown() { this._host = false; for (const b of this.ctx.bots) b.net = []; }
  startMatch() { this.match++; super.startMatch(); }
  // очередь в ведущие: кто раньше вошёл в комнату
  rank() {
    const c = this.ctx, my = c.order(c.net.id), now = clock(); let n = 0;
    for (const e of this.ents) if (!e.isBot && !e.isMe && e.id !== this.hostId && now - (this.seen.get(e.id) ?? -1e9) < AWAY && c.order(e.id) < my) n++;
    return n;
  }
  addBot(team) {
    const c = this.ctx, used = new Set(c.bots.map((b) => b.id)); let i = 0; while (used.has('bot' + i)) i++;
    return this.mkBot(i, team);
  }
  mkBot(i, team) {
    const c = this.ctx; c.addBot(i, team, team === c.me.team, this.diff);
    const b = c.bots[c.bots.length - 1]; b.idx = i; b.kills = b.deaths = 0; b.money = ECON.start; b.net = this._host ? null : [];
    b.inv = { primary: null, pistol: DEF_PISTOL[team] }; b.alive = false;
    return b;
  }
  // перед раундом: команды поровну, пустые места — ботам
  fillTeams() {
    if (!this._host) return;
    const c = this.ctx, me = c.me;
    this.ents = this.ents.filter((e) => e.isMe || e.isBot || c.remotes.has(e.id));
    if (!c.bots.length && this.ents.length === 1 && this.round === 1) {   // самое начало: те же боты, что на экране выбора
      const t = teamBots(this.size * 2 - 1, me.team);
      for (const s of ['T', 'CT']) for (const i of t[s]) this.ents.push(this.mkBot(i, s));
      return;
    }
    const people = (s) => this.ents.filter((e) => !e.isBot && e.team === s).length, n = Math.max(this.size, people('T'), people('CT'));
    for (const s of ['T', 'CT']) {
      let need = n - people(s); const have = c.bots.filter((b) => b.team === s);
      while (have.length > need) { const b = have.pop(); this.ents.splice(this.ents.indexOf(b), 1); c.dropBot(b); }
      const avg = have.length ? have.reduce((a, b) => a + b.money, 0) / have.length : ECON.start;
      for (need -= have.length; need > 0; need--) { const b = this.addBot(s); b.money = Math.round(avg / 50) * 50; this.ents.push(b); }
    }
  }
  // игрок вошёл посреди матча: занимает место бота — с его деньгами, оружием и там, где тот стоит
  admit(r, team) {
    const c = this.ctx, people = (s) => this.ents.filter((e) => !e.isBot && e.team === s).length;
    if (people(team) >= TEAM_MAX) team = other(team);
    if (people(team) >= TEAM_MAX) return;
    const L = c.bots.filter((b) => b.team === team), b = L.find((x) => x.alive && x !== this.carrier) || L.find((x) => x.alive) || L[0];
    const warm = this.phase === 'freeze', j = { n: ++this.jn, al: 0, m: ECON.start, p: null, s: DEF_PISTOL[team], a: 0, h: 0, ki: 0, at: null };
    if (b) {
      Object.assign(j, { m: b.money, p: b.inv.primary, s: b.inv.pistol, a: b.armor, h: +b.helmet, ki: +b.kit });
      if (b.alive) { j.al = 1; j.at = [r2(b.pos.x), r2(b.pos.y + 0.05), r2(b.pos.z), r2(b.yaw)]; }
      if (this.defuser === b) { this.defuser = null; this.defT = 0; }
      if (this.carrier === b) this.carrier = r;
      if (this.fetcher === b) this.fetcher = null;
      this.ents.splice(this.ents.indexOf(b), 1); c.dropBot(b);
    } else if (warm) {
      const [x, z] = this.meta.spawns[team][(Math.random() * 10) | 0], p = this.ground(x, z); j.al = 1; j.at = [r2(p.x), r2(p.y), r2(p.z), this.meta.yaw[team]];
    }
    r.team = team; this.ents.push(r);
    const id = this.idOf(r); this.J[id] = j; this.seen.set(id, clock());
    if (r.isMe) this.enter(j); else { r.kills = r.deaths = 0; r.money = j.m; r.armor = j.a; r.inv = { primary: j.p, pistol: j.s }; this.place(r, j.al, j.at); this.look(r); }
    this.key = '';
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
      k: 'gs', ep: this.ep, m: this.match, r: this.round, ph: this.phase, sz: this.size, df: this.diff, sc: [this.score.T, this.score.CT], lv: [this.lossLv.T, this.lossLv.CT],
      bs: this.bombState, bp: [r2(bp.x), r2(bp.y), r2(bp.z), r2(this.obj.c4.rotation.y)], ca: id(this.carrier), si: this.site, pl: id(this.planter), sv: id(this.saver), de: id(this.defuser),
      en: this.phase === 'end' || this.phase === 'over' ? [this.end.win, this.end.why, this.end.loss, +this.end.planted] : null,
      P: this.ents.filter((e) => !e.isBot).map((e) => [id(e), e.team]), sp: this.sp, J: this.J,
      B: c.bots.map((b) => [b.idx, b.team, b.money, b.armor, +b.helmet, +b.kit, b.inv.primary, b.inv.pistol, b.kills || 0, b.deaths || 0]),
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
    if (now - this.btAt > 0.066) {
      this.btAt = now;
      this.say({ k: 'bt', rk: this.rk, b: this.ctx.bots.map((b) => [b.idx, r2(b.pos.x), r2(b.pos.y), r2(b.pos.z), r2(b.yaw), r2(b.pitch), Math.ceil(b.hp), (b.alive ? 1 : 0) | (b.target && b.alive ? 4 : 0)]) });
    }
  }

  // ---------- кадр ----------
  update(dt, inp) {
    if (!this.active) return;
    const now = clock(), gap = now - this.frameAt; this.frameAt = now;
    // игра замирала у нас самих (загрузка, свёрнутая вкладка): письма ещё в очереди — не считать это молчанием других
    if (gap > 0.4) { this.gsAt += gap; for (const [id, t] of this.seen) this.seen.set(id, t + gap); }
    if (this._host) {
      this.kitCheck(now, dt);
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
    const key = JSON.stringify(pv);
    if ((key === this.pvKey || now - this.pvAt < 0.05) && now - this.pvAt < 1) return;
    this.pvKey = key; this.pvAt = now; this.say(pv);
  }
  // ведущий: пропавшие игроки и разминирование, которое ведёт другой игрок
  kitCheck(now, dt) {
    for (const e of this.ents.slice()) if (!e.isMe && !e.isBot && now - (this.seen.get(e.id) ?? now) > AWAY) this.remove(e);
    const d = this.defuser;
    if (!d || d.isMe || d.isBot) return;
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

  // ---------- попадания и гибель ----------
  hit(by, e, dmg, head, w) {
    if (e.isBot && this._host) { if (e.takeDamage(dmg, by, head, w)) this.ctx.onKill(by, e, w, head); }
    else this.say({ k: 'hit', rk: this.rk, to: this.idOf(e), by: this.idOf(by), d: Math.round(dmg * 10) / 10, h: +!!head, w }, e.isBot ? this.hostId : e.id);
  }
  botShot(b, o, ends, w, s) { if (this._host) this.say({ k: 'bs', o: o.map(r2), e: ends.map(r2), w, s: +!!s }); }
  onKill(killer, victim, weapon, head) {
    super.onKill(killer, victim, weapon);
    if (this._host && victim.isBot) this.tellDeath(victim, this.idOf(killer), weapon, head);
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
      if (this.ents.includes(r)) this.key = ''; else this.admit(r, d.team);
      return;
    }
    if (d.k === 'bt') { if (from === this.hostId && !this._host && d.rk === this.rk) this.onBots(d.b); return; }
    if (d.k === 'bs') { if (from === this.hostId && !this._host && isPos(d.o, 3) && Array.isArray(d.e) && isPos(d.e, 3)) this.ctx.botShot(d.o, d.e.slice(0, 27).map((v) => num(v)), PRIM.includes(d.w) ? d.w : 'pistol', !!d.s); return; }
    if (d.k === 'pv') return this.onPv(r, d);
    if (d.rk !== this.rk || !this.ents.includes(r)) return;
    switch (d.k) {
      case 'hit': {
        const e = this.ent(d.to), by = this.ent(d.by), lim = WEAPON_LIMITS[d.w];
        if (!e || !by || !lim || !this.owns(e) || !e.alive || by.team === e.team || (by !== r && !(by.isBot && from === this.hostId))) return;
        const dmg = clamp(d.d, 0, lim.max * lim.pellets); if (!(dmg > 0)) return;
        if (e.takeDamage(dmg, by, !!d.h, d.w) && e.isBot) this.ctx.onKill(by, e, d.w, !!d.h);
        break;
      }
      case 'die': {
        const v = this.ent(d.v); if (!v || (v !== r && !(v.isBot && from === this.hostId)) || this.owns(v)) return;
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
    const inv = { primary: PRIM.includes(d.p) ? d.p : null, pistol: PIST.includes(d.s) ? d.s : 'usp' };
    r.inv = inv; r.money = clamp(d.m, 0, ECON.max); r.armor = clamp(d.a, 0, 100); r.helmet = !!d.h; r.kit = !!d.ki; r.kills = clamp(d.kl, 0, 999); r.deaths = clamp(d.d, 0, 999);
    if (d.rk !== this.rk || !this.ents.includes(r)) return;
    const hp = clamp(d.hp, 0, 100); if (r.alive && hp < r.hp) r.avatar.hitReact();
    if (!d.al) this.fell(r); else r.hp = hp;
  }
  onBots(L) {
    if (!Array.isArray(L)) return; const now = performance.now();
    for (const a of L) {
      if (!isPos(a, 8)) continue; const b = this.ctx.bots.find((x) => x.idx === a[0]); if (!b || !b.net) continue;
      const alive = !!(a[7] & 1), hp = clamp(a[6], 0, 100);
      if (alive && !b.alive) { b.spawnAt(b.pos.set(a[1], a[2], a[3]), a[4]); b.net.length = 0; } else if (!alive && b.alive) this.fell(b);
      if (alive) { if (hp < b.hp) b.avatar.hitReact(); b.hp = hp; }
      b.net.push({ t: now, x: a[1], y: a[2], z: a[3], yaw: a[4], pitch: a[5], w: 0, f: a[7] }); if (b.net.length > 30) b.net.shift();
    }
  }
  // снимок матча от ведущего
  onGs(from, g) {
    const c = this.ctx, now = clock();
    if (!(g.ep >= 0) || !Array.isArray(g.P) || !Array.isArray(g.B) || !Array.isArray(g.sc) || !Array.isArray(g.lv) || !isPos(g.bp, 4)) return;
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
    this.gs = g; this.size = clamp(g.sz, 1, TEAM_MAX) | 0; this.diff = clamp(g.df, 0, 3) | 0;
    const newMatch = g.m !== this.match, newRound = newMatch || g.r !== this.round, wasIn = this.entered;
    // состав: люди и боты
    const mine = g.P.find((p) => p[0] === myId), ents = [];
    if (mine) { me.wasTeam = me.team; me.team = mine[1] === 'T' ? 'T' : 'CT'; this.want = me.team; ents.push(me); }
    const L = new Map(g.B.filter((b) => Array.isArray(b) && b[0] >= 0 && b[0] < 24).map((b) => [b[0], b]));
    for (const b of c.bots.slice()) if (!L.has(b.idx)) c.dropBot(b);
    for (const [i, a] of L) {
      const team = a[1] === 'T' ? 'T' : 'CT', b = c.bots.find((x) => x.idx === i) || this.mkBot(i, team);
      b.team = team; b.money = num(a[2]); b.armor = num(a[3]); b.helmet = !!a[4]; b.kit = !!a[5]; b.kills = num(a[8]); b.deaths = num(a[9]);
      b.inv = { primary: PRIM.includes(a[6]) ? a[6] : null, pistol: PIST.includes(a[7]) ? a[7] : 'usp' };
      const k = b.inv.primary + b.inv.pistol; if (b.armKey !== k) { b.armKey = k; this.armBot(b); }
      ents.push(b);
    }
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
      for (const r of inGame) { const s = this.sp[r.id]; this.place(r, isPos(s, 4), s); }
      for (const b of c.bots) b.net.length = 0;
    }
    // сам игрок: вошёл в матч, новый раунд или место отдали боту (пропадал со связи)
    if (!mine) { if (wasIn) { this.entered = false; this.askAt = 0; if (me.alive) c.deadMe(null); } }
    else if (!wasIn) this.enter(this.J[myId]);
    else if (newRound) {
      const s = this.sp[myId];
      if (newMatch || me.wasTeam !== me.team) { this.resetEnt(me); me.money = ECON.start; } else if (!me.alive) this.resetEnt(me);
      if (newMatch) c.resetScore(); else if (me.wasTeam !== me.team) c.hud.message('Смена сторон', 3);
      if (isPos(s, 4)) c.spawnMe(this.ground(s[0], s[2], s[1] + 1), s[3]); else c.deadMe(null);
      this.roundFx();
    }
    this.syncBomb(g, prev, newRound || !wasIn);
    if (this.phase === 'live' && ph === 'freeze') this.liveFx();
    if (g.en && ph !== this.phase && Array.isArray(g.en)) {
      this.end = { win: g.en[0] === 'T' ? 'T' : 'CT', why: ['elim', 'time', 'bomb', 'defuse'].includes(g.en[1]) ? g.en[1] : 'elim', loss: clamp(g.en[2], 0, 3400), planted: !!g.en[3] };
      if (this.entered && wasIn) this.payEnd(me);
      this.endFx();
    }
  }
  // вход в идущий матч: место, деньги и вещи — от бота, которого сменили
  enter(j) {
    const c = this.ctx, me = c.me; this.entered = true; j ||= { al: 0, m: ECON.start };
    this.resetEnt(me); me.money = clamp(j.m, 0, ECON.max); me.armor = clamp(j.a, 0, 100); me.helmet = !!j.h; me.kit = !!j.ki;
    me.inv = { primary: PRIM.includes(j.p) ? j.p : null, pistol: PIST.includes(j.s) ? j.s : DEF_PISTOL[me.team] };
    c.resetScore();
    if (j.al && isPos(j.at, 4)) { c.spawnMe(this.ground(j.at[0], j.at[2], j.at[1] + 1), j.at[3]); this.roundFx(); }
    else { this.syncMe(null); c.deadMe(null); c.hud.message('Вы вступите в игру в следующем раунде', 4); }
  }
  // бомба: сравнить с тем, что было, и показать перемену
  syncBomb(g, prev, fresh) {
    const c = this.ctx, me = c.me, was = fresh ? null : this.bombState, had = this.carrier === me, ca = this.ent(g.ca), de = this.ent(g.de);
    const at = () => this.bombPos.set(g.bp[0], g.bp[1], g.bp[2]);
    if (g.bs === 'carried') {
      this.bombState = 'carried'; this.obj.c4.visible = false;
      if (this.carrier !== ca || fresh) { this.carrier = ca; if (ca === me && was) c.audio.tone(1200, 0.12, 0.05); if (had && ca !== me) this.bombGone(); else c.refreshSlots(); }
    } else if (g.bs === 'dropped') {
      at(); this.carrier = null; this.bombState = 'dropped'; this.showC4(this.bombPos, g.bp[3]); if (had) this.bombGone();
    } else if (g.bs === 'planted') {
      at(); if (was !== 'planted') { this.plantFx(g.bp[3]); if (!fresh && this.planter === me) this.pay(me, ECON.plant); }
    } else if (g.bs === 'defused') {
      if (was !== 'defused') { at(); this.carrier = null; if (was) this.defuseFx(); else { this.bombState = 'defused'; this.showC4(this.bombPos, g.bp[3]); } if (!fresh && this.saver === me) this.pay(me, ECON.defuse); }
    } else if (g.bs === 'exploded') {
      if (was !== 'exploded') { at(); this.carrier = null; if (was) this.blast(); else this.bombState = 'exploded'; }
    }
    // кто разминирует: свою попытку ведущий подтверждает с задержкой — не сбрасывать её сразу
    if (this.bombState === 'planted' && !(this.defuser === me && !de && clock() - (this.defSay || 0) < 1)) {
      if (de !== this.defuser) { this.defuser = de; this.defT = de ? num(g.dt) : 0; }
    }
  }
}
