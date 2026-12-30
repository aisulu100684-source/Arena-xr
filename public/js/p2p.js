// «Общий сервер» без сервера: игроки соединяются напрямую по WebRTC,
// а находят друг друга через публичные Nostr-ретрансляторы (библиотека Trystero).
// Модуль даёт интерфейс комнат (presence/peers/join), а вся логика онлайна — в net.js.
import { joinRoom, getRelaySockets } from '../vendor/trystero/trystero.mjs';

const APP_ID = 'arena-xr-webxr-shooter-v1';
const RELAYS = 10;
function roomConfig() {
  // каждая вкладка — отдельный игрок; 10 ретрансляторов, чтобы поиск работал, даже если часть из них недоступна
  const cfg = { appId: APP_ID, identity: 'none', relayConfig: { redundancy: RELAYS, warnOnRelayFailure: false } };
  const c = window.ARENA_CONFIG || {};
  if (Array.isArray(c.relays) && c.relays.length) cfg.relayConfig = { urls: c.relays, redundancy: c.relays.length };
  if (Array.isArray(c.turn) && c.turn.length) cfg.turnConfig = c.turn;
  if (Array.isArray(c.ice)) cfg.rtcConfig = { iceServers: c.ice };
  return cfg;
}

class P2PRoom {
  constructor(name) {
    this.name = name;
    this.room = joinRoom(roomConfig(), name);
    this.state = this.room.makeUserState('p', {}, { maxBytes: 16384 });
    this.act = this.room.makeAction('ev'); this.dataSubs = new Set(); this.links = new Map(); this.fastSubs = new Set();
    this.act.onMessage((d, ctx) => { const id = ctx.userId ?? ctx.peerId; if (Array.isArray(d?.st)) { this.gotFast(id, d.st); return; } if (!this.closed && this.map.has(id)) for (const f of this.dataSubs) { try { f(id, d); } catch (e) { console.error(e); } } });
    this.map = new Map(); this.subs = new Set(); this.conn = new Set();
    this.pending = { joined: [], left: [], updated: [] }; this.snap = null; this.sched = false;
    this.mine = {}; this.selfId = null; this.closed = false;
    this.ready = this.room.getSelf().then((s) => { this.selfId = s.userId; this.put(s.userId, this.mine, true); });
    this.unsubs = [
      this.state.onChange((value, ctx) => {
        if (ctx.self || this.closed) return;
        if (ctx.removed || !value || typeof value !== 'object') this.drop(ctx.userId);
        else this.put(ctx.userId, value, false);
      }, { replay: true }),
      this.room.onUserLeave(({ userId }) => this.drop(userId)),
    ];
  }
  mk(id, presence) {
    const me = id === this.selfId;
    return Object.freeze({ peer: id, presence: Object.freeze({ ...presence }), sameTab: me, isMe: me, kind: 'viewer', guest: false, by: null, updatedAt: Date.now() });
  }
  put(id, presence, isSelf) {
    if (!isSelf && id === this.selfId) return;
    const had = this.map.has(id); const p = this.mk(id, presence);
    this.map.set(id, p); this.snap = null;
    (had ? this.pending.updated : this.pending.joined).push(p); this.flush();
  }
  drop(id) {
    const p = this.map.get(id); if (!p || id === this.selfId) return;
    this.map.delete(id); this.snap = null; this.pending.left.push(p); this.flush();
  }
  flush() {
    if (this.sched) return; this.sched = true;
    setTimeout(() => { // не requestAnimationFrame: в VR он у окна не вызывается
      this.sched = false; if (this.closed) return;
      const c = { peers: this.peers(), ...this.pending };
      this.pending = { joined: [], left: [], updated: [] };
      for (const f of this.subs) { try { f(c); } catch (e) { console.error(e); } }
    }, 16);
  }
  peers() { return this.snap || (this.snap = Object.freeze([...this.map.values()])); }
  async presence(patch) {
    await this.ready;
    const next = { ...this.mine };
    for (const [k, v] of Object.entries(patch)) { if (v === null) delete next[k]; else next[k] = v; }
    this.mine = next; this.put(this.selfId, next, true);
    await this.state.set(next);
  }
  onPeers(fn) {
    this.subs.add(fn);
    queueMicrotask(() => { if (!this.closed && this.subs.has(fn)) fn({ peers: this.peers(), joined: this.peers(), left: [], updated: [] }); });
    return () => this.subs.delete(fn);
  }
  // быстрые сообщения мимо presence: всем или одному игроку
  data(d, to) { if (!this.closed) this.act.send(d, to ? { target: to } : undefined)?.catch?.(() => { }); }
  onData(fn) { this.dataSubs.add(fn); return () => this.dataSubs.delete(fn); }
  // Движение: отдельный канал поверх того же соединения, без повторов и очереди — потерянный пакет не задерживает следующие.
  // Канал одинаково открывают обе стороны (negotiated); пока его нет или связь не прямая — обычным сообщением.
  fast(a) {
    if (this.closed) return;
    const slow = [], bin = new Float64Array(a), peers = this.room.getPeers();
    for (const [id, p] of Object.entries(peers)) {
      const pc = p.connection; let l = this.links.get(id);
      if (pc && l?.pc !== pc) {
        l = { pc, ch: null }; this.links.set(id, l);
        try {
          l.ch = pc.createDataChannel('move', { negotiated: true, id: 100, ordered: false, maxRetransmits: 0 });
          l.ch.binaryType = 'arraybuffer';
          l.ch.onmessage = (e) => { if (e.data instanceof ArrayBuffer && e.data.byteLength === 64) this.gotFast(p.userId, Array.from(new Float64Array(e.data))); };
        } catch { l.ch = null; }
      }
      if (pc && l.ch?.readyState === 'open') { if (l.ch.bufferedAmount < 2048) try { l.ch.send(bin); } catch { } }   // очередь копится — этот снимок пропустить
      else slow.push(id);
    }
    for (const id of this.links.keys()) if (!peers[id]) this.links.delete(id);
    if (slow.length) this.act.send({ st: a }, { target: slow })?.catch?.(() => { });
  }
  gotFast(id, a) { if (!this.closed && this.map.has(id)) for (const f of this.fastSubs) f(id, a); }
  onFast(fn) { this.fastSubs.add(fn); return () => this.fastSubs.delete(fn); }
  onConnection(fn) { queueMicrotask(() => fn(true)); return () => { }; }
  connected() { return true; }
  async leave() {
    if (this.closed) return; this.closed = true;
    for (const u of this.unsubs) { try { u(); } catch { } }
    this.subs.clear(); this.dataSubs.clear(); this.fastSubs.clear(); this.links.clear();
    try { await this.room.leave(); } catch { }
  }
}

/** Состояние связи: сколько ретрансляторов подключено и сколько игроков видно в лобби. */
export function p2pStatus() {
  let open = 0, total = 0;
  try { for (const ws of Object.values(getRelaySockets())) { total++; if (ws.readyState === 1) open++; } } catch { }
  return { open, total, peers: lobby ? lobby.peers().length - 1 : 0 };
}

let lobby = null;
/** Лобби (для списка комнат) и вход в игровую комнату. */
export function getP2PApi() {
  if (!lobby) {
    const l = new P2PRoom('lobby');
    const rooms = new Map();
    lobby = {
      presence: (p) => l.presence(p),
      peers: () => l.peers(),
      onPeers: (f) => l.onPeers(f),
      async join(name) {
        let r = rooms.get(name);
        if (!r || r.closed) { r = new P2PRoom('g.' + name); rooms.set(name, r); }
        await r.ready;
        return r;
      },
    };
  }
  return lobby;
}
