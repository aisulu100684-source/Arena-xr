// Сеть для онлайн-режима. Два транспорта с одинаковым интерфейсом:
//  • WebSocket к server.js (когда игра запущена через npm start или на хостинге);
//  • P2P-комнаты (p2p.js, например на GitHub Pages): сервера там нет,
//    поэтому игроки обмениваются состоянием через presence, а каждый игрок сам
//    проверяет и засчитывает попадания по себе (те же лимиты, что и на сервере).

export const WEAPON_LIMITS = {
  pistol: { max: 53 * 2.0, rpm: 420, pellets: 1 },
  smg: { max: 19 * 1.8, rpm: 850, pellets: 1 },
  ak: { max: 31 * 4.0, rpm: 600, pellets: 1 },   // в голову — насмерть с одного выстрела
  m4: { max: 27 * 2.0, rpm: 760, pellets: 1 },
  shotgun: { max: 14 * 1.5, rpm: 75, pellets: 9 },
  sniper: { max: 115 * 2.5, rpm: 45, pellets: 1 },
  knife: { max: 180, rpm: 150, pellets: 1 },
  he: { max: 98, rpm: 60, pellets: 1 }, molotov: { max: 8, rpm: 300, pellets: 1 }, incendiary: { max: 8, rpm: 300, pellets: 1 }, decoy: { max: 5, rpm: 60, pellets: 1 },   // гранаты
};
const SLOT_KEYS = ['optic', 'muzzle', 'under', 'side', 'skin', 'model', 'charm'];
// карты, на которых можно играть онлайн (неизвестное имя — Спонза)
const mapKey = (m) => ['arena', 'caravan', 'sands'].includes(m) ? m : 'sponza';
const MAX_PLAYERS = 16, MAX_BOMB = 10;   // закладка бомбы — до 5 на 5
const modeKey = (m) => m === 'bomb' ? 'bomb' : 'ffa';

const clean = (s, n) => String(s ?? '').replace(/[<>&"'`\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '').trim().slice(0, n);
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
function sanitizeLoadout(l) {
  const out = {};
  if (!l || typeof l !== 'object') return out;
  if (typeof l.gloves === 'string') out.gloves = clean(l.gloves, 20);
  for (const w of Object.keys(WEAPON_LIMITS)) {
    const src = l[w]; if (!src || typeof src !== 'object') continue;
    out[w] = {};
    for (const k of SLOT_KEYS) if (typeof src[k] === 'string') out[w][k] = clean(src[k], 20);
    if (w === 'knife' && src.st > 0) out[w].st = Math.min(999999, Math.floor(src.st)) || 0;   // счётчик убийств на ноже
  }
  return out;
}
function sanitizeSt(s) {
  if (!Array.isArray(s) || (s.length !== 7 && s.length !== 8)) return null;   // 8-е — время отправителя, мс
  const a = s.map(v => num(v, NaN));
  if (!a.every(Number.isFinite) || a.slice(0, 3).some(v => Math.abs(v) > 5000)) return null;
  return a;
}
const r3 = (v) => Math.round(v * 1000) / 1000;

/** Адрес игрового сервера: из настроек игрока, из config.js или тот же сайт. */
export function serverSetting() {
  let s = '';
  try { s = localStorage.getItem('arenaxr.server') || ''; } catch { }
  return s || window.ARENA_CONFIG?.server || '';
}
export function setServerSetting(v) { try { localStorage.setItem('arenaxr.server', String(v || '').trim()); } catch { } }
export function serverBase() {
  let s = serverSetting().trim().replace(/\/+$/, '');
  if (!s) return location.origin;
  if (!/^(https?|wss?):\/\//i.test(s)) s = (location.protocol === 'https:' ? 'https://' : 'http://') + s;
  return s.replace(/^ws/i, 'http');
}

let p2pApi, p2pMod = null;
/** Для индикатора в меню: null, если режим не P2P или модуль ещё не загружен. */
export function netStatus() { return p2pMod ? p2pMod.p2pStatus() : null; }
function getP2P() {
  if (!p2pApi) p2pApi = import('./p2p.js?v=202701020952').then(m => { p2pMod = m; return m.getP2PApi(); }).catch((e) => { console.error(e); p2pApi = null; return null; });
  return p2pApi;
}
// Какой онлайн использовать: свой сервер (server.js) или общий P2P-сервер.
let modeCache = null;
export function resetNetMode() { modeCache = null; }
export function netMode() {
  if (serverSetting()) return Promise.resolve('ws');
  if (/(^|\.)github\.io$/.test(location.hostname)) return Promise.resolve('p2p');
  if (!modeCache) modeCache = fetch('api/rooms', { cache: 'no-store' })
    .then(r => (r.ok && (r.headers.get('content-type') || '').includes('json') ? 'ws' : 'p2p'))
    .catch(() => 'p2p');
  return modeCache;
}
// Имя P2P-комнаты: латиница, цифры, точка, дефис.
function roomKey(name) {
  const ascii = name.toLowerCase().replace(/[^a-z0-9_-]+/g, '');
  let h = 2166136261; for (const ch of name) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return ('arena.' + (ascii || 'r').slice(0, 24) + '.' + h.toString(36)).slice(0, 48);
}

export class Net {
  constructor() { this.ws = null; this.handlers = {}; this.id = null; this.ping = 0; this.connected = false; this.room = null; }
  on(type, fn) { this.handlers[type] = fn; }
  emit(type, msg) { this.handlers[type]?.(msg); }

  async connect(opts) {
    const mode = await netMode();
    if (mode === 'ws') return this.connectWS(opts);
    return this.connectRoom(opts);
  }

  connectWS({ name, room, map, mode, loadout }) {
    return new Promise((resolve, reject) => {
      const base = serverBase();
      if (location.protocol === 'https:' && base.startsWith('http:')) { reject(new Error('Сайт открыт по HTTPS, поэтому адрес сервера тоже должен начинаться с https://')); return; }
      const url = base.replace(/^http/i, 'ws') + '/ws';
      let ws;
      try { ws = new WebSocket(url); } catch (e) { reject(new Error('WebSocket недоступен')); return; }
      this.ws = ws;
      const timer = setTimeout(() => { ws.close(); reject(new Error('Сервер не отвечает')); }, 7000);
      ws.onopen = () => { this.connected = true; this.send({ t: 'join', name, room, map, mode, loadout }); };
      ws.onerror = () => { clearTimeout(timer); reject(new Error(serverSetting() ? 'Не удалось подключиться к серверу ' + base + '. Проверьте адрес; бесплатный сервер на Render просыпается до минуты — попробуйте ещё раз.' : 'Сервер для онлайна не указан. Впишите адрес сервера (например, https://arena-xr.onrender.com) в поле «Сервер».')); };
      ws.onclose = () => { this.connected = false; this.emit('close'); };
      ws.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        if (m.t === 'welcome') { clearTimeout(timer); this.id = m.id; resolve(m); }
        else if (m.t === 'error') { clearTimeout(timer); reject(new Error(m.msg)); ws.close(); }
        else if (m.t === 'pong') this.ping = Math.round(performance.now() - m.c);
        this.emit(m.t, m);
      };
      this.pingTimer = setInterval(() => this.send({ t: 'ping', c: performance.now() }), 2000);
    });
  }

  async connectRoom({ name, room, map, mode, loadout }) {
    const api = await getP2P();
    if (!api) throw new Error('Не удалось запустить онлайн: обновите страницу и попробуйте ещё раз.');
    const t = new RoomTransport(this, api);
    this.room = t;
    try { return await t.join({ name, room, map, mode, loadout }); }
    catch (e) { t.close(); this.room = null; throw e; }
  }

  send(obj) {
    if (this.room) { this.room.send(obj); return; }
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj));
  }
  close() {
    clearInterval(this.pingTimer); this.handlers.close = null;
    this.ws?.close(); this.ws = null;
    this.room?.close(); this.room = null;
    this.connected = false; this.id = null;
  }
}

// ---------------- Транспорт «P2P-комнаты» (p2p.js) ----------------
// Каждый игрок публикует в presence своё состояние целиком:
//   n имя, since время входа, mp карта, lo обвесы, st [x,y,z,yaw,pitch,оружие,флаги],
//   (само движение — отдельным быстрым каналом, fast(); в presence st попадает раз в секунду — для тех, кто только вошёл)
//   hp, al (жив), k/d (счёт), sp (время возрождения),
//   sh последние выстрелы [{q,o,e,w,s}], hi попадания [[q, цель, урон, голова, оружие]],
//   kb последняя смерть {q, by, w, h}.
class RoomTransport {
  constructor(net, api, waitMs = 5000) {
    this.net = net; this.api = api; this.waitMs = waitMs; this.g = null; this.unsubs = [];
    this.known = new Map(); // peer -> {p: последний presence, shotQ, hitQ, kbQ}
    this.me = null; this.dirty = new Set(); this.q = 1; this.dmgIn = new Map();
  }

  async join({ name, room, map, mode, loadout }) {
    mode = modeKey(mode); this.max = mode === 'bomb' ? MAX_BOMB : MAX_PLAYERS;
    const display = clean(room, 24) || 'main';
    let g;
    try { g = await this.api.join(roomKey(display + '|' + mapKey(map) + (mode === 'bomb' ? '|bomb' : ''))); }
    catch { throw new Error('Не удалось войти в комнату. Попробуйте ещё раз.'); }
    this.g = g;
    // ждём, пока станет известно, кто уже в комнате
    await new Promise((res) => {
      const start = Date.now();
      let t = setTimeout(res, this.waitMs);
      const u = g.onPeers((c) => {
        if (!c.peers.some(p => !p.sameTab && typeof p.presence?.n === 'string')) return;
        clearTimeout(t); t = setTimeout(res, Math.min(700, Math.max(0, this.waitMs - (Date.now() - start))));
      });
      this.unsubs.push(u);
    });
    const others = g.peers().filter(p => !p.sameTab && p.presence && typeof p.presence.n === 'string');
    if (others.length >= this.max) throw new Error(`Комната заполнена (${this.max} игроков)`);
    const first = others.slice().sort((a, b) => num(a.presence.since, 9e15) - num(b.presence.since, 9e15))[0];
    const mapId = first ? mapKey(first.presence.mp) : mapKey(map);
    const mePeer = g.peers().find(p => p.sameTab);
    this.net.id = mePeer?.peer || 'me';
    this.me = { n: clean(name, 16) || 'Игрок', since: Date.now(), mp: mapId, lo: sanitizeLoadout(loadout), st: [0, 0, 0, 0, 0, 0, 0], hp: 100, al: true, k: 0, d: 0, sp: Date.now(), sh: [], hi: [], kb: null };
    await g.presence({ ...this.me }).catch(() => {});
    // все, кто уже в комнате, — без «повтора» их старых выстрелов и попаданий
    const players = [];
    for (const p of others) {
      this.track(p);
      players.push(this.publicPlayer(p));
    }
    this.unsubs.push(g.onPeers((c) => this.onPeers(c), () => this.lost()));
    this.unsubs.push(g.onConnection((ok) => {
      clearTimeout(this.dropT);
      if (!ok) this.dropT = setTimeout(() => this.lost(), 8000);
    }, () => this.lost()));
    this.unsubs.push(g.onData((id, d) => this.net.emit('ev', { t: 'ev', id, d })));   // события режима «Закладка бомбы»
    this.unsubs.push(g.onFast((id, a) => {
      const k = this.known.get(id), st = k && sanitizeSt(a); if (!st) return;
      k.fastAt = performance.now(); this.net.emit('s', { t: 's', p: [[id, ...st]] });
    }));
    this.flushT = setInterval(() => this.flush(), 40);
    this.trimT = setInterval(() => this.trim(), 250);
    // в общем лобби — чтобы другие видели комнату в списке
    this.api.presence({ arena: { room: display, map: mapId, mode } }).catch(() => {});
    this.net.connected = true;
    return { id: this.net.id, room: display, map: mapId, mode, since: this.me.since, players };
  }

  track(p) {
    const pr = p.presence;
    const shotQ = Math.max(0, ...(Array.isArray(pr.sh) ? pr.sh.map(s => num(s?.q)) : [0]));
    const hitQ = Math.max(0, ...(Array.isArray(pr.hi) ? pr.hi.map(h => num(h?.[0])) : [0]));
    this.known.set(p.peer, { p: pr, shotQ, hitQ, kbQ: num(pr.kb?.q) });
  }
  publicPlayer(p) {
    const pr = p.presence;
    return { id: p.peer, since: num(pr.since, 9e15), name: clean(pr.n, 16) || 'Игрок', hp: Math.max(0, Math.min(100, num(pr.hp, 100))), alive: pr.al !== false, kills: num(pr.k) | 0, deaths: num(pr.d) | 0, loadout: sanitizeLoadout(pr.lo), st: sanitizeSt(pr.st) };
  }

  onPeers(change) {
    const now = performance.now();
    const states = [];
    for (const p of change.left) {
      if (p.sameTab || !this.known.has(p.peer)) continue;
      this.known.delete(p.peer); this.dmgIn.delete(p.peer);
      this.net.emit('leave', { t: 'leave', id: p.peer });
    }
    for (const p of [...change.joined, ...change.updated]) {
      if (p.sameTab || !p.presence || typeof p.presence.n !== 'string') continue;
      const pr = p.presence;
      let k = this.known.get(p.peer);
      if (!k) {
        if (this.known.size >= this.max - 1) continue;
        this.track(p);
        this.net.emit('join', { t: 'join', p: this.publicPlayer(p) });
        continue;
      }
      const prev = k.p; k.p = pr;
      if (pr === prev) continue;
      const st = sanitizeSt(pr.st);
      if (st && pr.st !== prev.st && !(now - k.fastAt < 3000)) states.push([p.peer, ...st]);
      if (pr.lo !== prev.lo) this.net.emit('loadout', { t: 'loadout', id: p.peer, loadout: sanitizeLoadout(pr.lo) });
      // выстрелы (трассеры и звук)
      if (Array.isArray(pr.sh)) for (const s of pr.sh) {
        const q = num(s?.q); if (q <= k.shotQ) continue; k.shotQ = q;
        if (!Array.isArray(s.o) || !Array.isArray(s.e)) continue;
        const o = s.o.slice(0, 3).map(v => num(v)), e = s.e.slice(0, 27).map(v => num(v));
        if (e.length >= 3) this.net.emit('shot', { t: 'shot', id: p.peer, o, e, w: clean(s.w, 10), s: !!s.s });
      }
      // попадания по мне
      if (Array.isArray(pr.hi)) for (const h of pr.hi) {
        if (!Array.isArray(h)) continue;
        const q = num(h[0]); if (q <= k.hitQ) continue; k.hitQ = q;
        if (h[1] === this.net.id) this.takeHit(p.peer, num(h[2]), !!h[3], clean(h[4], 10), pr);
      }
      // здоровье других (для реакции на попадание)
      const hp = Math.max(0, Math.min(100, num(pr.hp, 100)));
      if (hp < num(prev.hp, 100)) this.net.emit('dmg', { t: 'dmg', target: p.peer, hp });
      // смерть
      const kb = pr.kb;
      if (kb && num(kb.q) > k.kbQ && pr.al === false) {
        k.kbQ = num(kb.q);
        const killer = typeof kb.by === 'string' ? kb.by : p.peer;
        const w = clean(kb.w, 10);
        let kills;
        if (killer === this.net.id && killer !== p.peer) { this.me.k++; this.mark('k'); kills = this.me.k; }
        else kills = (num(this.known.get(killer)?.p?.k) | 0) + (killer === p.peer ? 0 : 1);
        this.net.emit('kill', { t: 'kill', killer, victim: p.peer, w, head: !!kb.h, kills, deaths: num(pr.d) | 0 });
      }
      if (pr.al !== false && prev.al === false) this.net.emit('respawn', { t: 'respawn', id: p.peer, hp: 100 });
      if (pr.k !== prev.k || pr.d !== prev.d) this.net.emit('score', { t: 'score', id: p.peer, kills: num(pr.k) | 0, deaths: num(pr.d) | 0 });
    }
    if (states.length) this.net.emit('s', { t: 's', p: states });
  }

  // Проверка попадания по мне — те же правила, что у сервера.
  takeHit(from, dmg, head, w, shooter) {
    const me = this.me, lim = WEAPON_LIMITS[w];
    if (!me.al || !lim || shooter.al === false) return;
    if (Date.now() - me.sp < 1500) return; // защита после возрождения
    dmg = Math.min(dmg, lim.max);
    if (!(dmg > 0)) return;
    const now = Date.now();
    const win = (this.dmgIn.get(from) || []).filter(t => now - t.t < 1000);
    const cap = lim.max * lim.pellets * (lim.rpm / 60 + 1) * 1.3;
    if (win.reduce((a, b) => a + b.d, 0) + dmg > cap) return;
    win.push({ t: now, d: dmg }); this.dmgIn.set(from, win);
    me.hp = Math.max(0, Math.round((me.hp - dmg) * 10) / 10); this.mark('hp');
    this.net.emit('dmg', { t: 'dmg', target: this.net.id, by: from, hp: me.hp, head });
    if (me.hp <= 0) {
      me.al = false; me.d++; me.kb = { q: this.q++, by: from, w, h: head };
      this.mark('al', 'd', 'kb');
      const kills = (num(shooter.k) | 0) + 1;
      this.net.emit('kill', { t: 'kill', killer: from, victim: this.net.id, w, head, kills, deaths: me.d });
    }
  }

  send(m) {
    const me = this.me; if (!me) return;
    switch (m.t) {
      case 'ev': this.g?.data(m.d, m.to); break;
      case 'st': { const s = sanitizeSt(m.s); if (!s) break;
        me.st = s.slice(0, 7).map(r3); this.g?.fast(s);
        if (!(Date.now() - this.stAt < 1000)) { this.stAt = Date.now(); this.mark('st'); }
        break; }
      case 'loadout': me.lo = sanitizeLoadout(m.loadout); this.mark('lo'); break;
      case 'shot':
        if (!me.al) break;
        me.sh = [...me.sh.filter(s => Date.now() - s.at < 400).slice(-3), { q: this.q++, at: Date.now(), o: m.o.slice(0, 3), e: m.e.slice(0, 27), w: clean(m.w, 10), s: !!m.s }];
        this.mark('sh'); break;
      case 'hit':
        if (!me.al || typeof m.target !== 'string') break;
        me.hi = [...me.hi.filter(h => Date.now() - h[5] < 1500).slice(-11), [this.q++, m.target, Math.round(num(m.dmg) * 10) / 10, m.head ? 1 : 0, clean(m.w, 10), Date.now()]];
        this.mark('hi'); break;
      case 'respawn':
        if (!me.al) {
          me.al = true; me.hp = 100; me.sp = Date.now();
          if (Array.isArray(m.p)) me.st = [num(m.p[0]), num(m.p[1]), num(m.p[2]), 0, 0, me.st[5], 1];
          this.mark('al', 'hp', 'sp', 'st');
        }
        break;
      case 'regen':
        if (me.al && me.hp < 100) { me.hp = Math.min(100, me.hp + Math.min(10, num(m.v))); this.mark('hp'); this.net.emit('hp', { t: 'hp', id: this.net.id, hp: me.hp }); }
        break;
      case 'self': {   // своя граната: урон себе
        const lim = WEAPON_LIMITS[m.w]; if (!me.al || !lim || !(m.dmg > 0)) break;
        me.hp = Math.max(0, Math.round((me.hp - Math.min(m.dmg, lim.max)) * 10) / 10); this.mark('hp'); this.net.emit('dmg', { t: 'dmg', target: this.net.id, by: this.net.id, hp: me.hp, head: false });
        if (me.hp > 0) break;
        me.al = false; me.d++; me.kb = { q: this.q++, by: this.net.id, w: m.w, h: false }; this.mark('al', 'd', 'kb');
        this.net.emit('kill', { t: 'kill', killer: this.net.id, victim: this.net.id, w: m.w, head: false, kills: me.k, deaths: me.d });
        break;
      }
      case 'fall':
        if (me.al) {
          me.al = false; me.hp = 0; me.d++; me.kb = { q: this.q++, by: this.net.id, w: 'fall', h: false };
          this.mark('al', 'hp', 'd', 'kb');
          this.net.emit('kill', { t: 'kill', killer: this.net.id, victim: this.net.id, w: 'fall', head: false, kills: me.k, deaths: me.d });
        }
        break;
    }
  }

  mark(...f) { for (const x of f) this.dirty.add(x); }
  trim() { // убираем старые выстрелы/попадания, чтобы presence оставался маленьким
    const me = this.me; if (!me) return; const now = Date.now();
    const sh = me.sh.filter(s => now - s.at < 400), hi = me.hi.filter(h => now - h[5] < 1500);
    if (sh.length !== me.sh.length) { me.sh = sh; this.mark('sh'); }
    if (hi.length !== me.hi.length) { me.hi = hi; this.mark('hi'); }
  }
  flush() {
    if (!this.g || !this.dirty.size) return;
    const patch = {};
    for (const f of this.dirty) {
      if (f === 'sh') patch.sh = this.me.sh.map(({ at, ...s }) => s);
      else if (f === 'hi') patch.hi = this.me.hi.map(h => h.slice(0, 5));
      else patch[f] = this.me[f];
    }
    this.dirty.clear();
    this.g.presence(patch).catch(() => {});
  }
  lost() { if (this.closed) return; this.net.connected = false; this.net.emit('close'); }
  close() {
    this.closed = true;
    clearInterval(this.flushT); clearInterval(this.trimT); clearTimeout(this.dropT);
    for (const u of this.unsubs) { try { u(); } catch { } }
    this.unsubs = [];
    this.g?.leave().catch(() => {}); this.g = null;
    this.api.presence({ arena: null }).catch(() => {});
    this.net.connected = false;
  }
}

/** Список открытых комнат: с сервера или из общего P2P-лобби. null — онлайн недоступен. */
export async function fetchRooms() {
  const mode = await netMode();
  if (mode !== 'ws') {
    const api = await getP2P();
    if (!api) return null;
    const rooms = new Map();
    for (const p of api.peers()) {
      const a = p.presence?.arena; if (!a || typeof a !== 'object') continue;
      const name = clean(a.room, 24); if (!name) continue;
      const map = mapKey(a.map), mode = modeKey(a.mode), key = name + '|' + map + '|' + mode;
      const r = rooms.get(key) || { name, map, mode, players: 0 };
      r.players++; rooms.set(key, r);
    }
    return [...rooms.values()];
  }
  try { const r = await fetch(serverBase() + '/api/rooms', { cache: 'no-store' }); if (!r.ok) return null; const j = await r.json(); return Array.isArray(j) ? j : null; }
  catch { return null; }
}
