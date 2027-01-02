// Arena XR — сервер: раздаёт сайт и держит онлайн-комнаты через WebSocket.
// Запуск:  npm start            -> http://localhost:3000
//          npm run start:https  -> https://<IP-компьютера>:3443 (для Meta Quest в локальной сети)
'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');

const PORT = +process.env.PORT || 3000;
const HTTPS_PORT = +process.env.HTTPS_PORT || 3443;
const USE_HTTPS = process.argv.includes('--https') || process.env.HTTPS === '1';
const PUBLIC = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8'
};

// ---------- Оружие: лимиты для проверки попаданий на сервере ----------
const WEAPON_LIMITS = {
  pistol: { max: 53 * 2.0, rpm: 420, pellets: 1 },
  smg: { max: 19 * 1.8, rpm: 850, pellets: 1 },
  ak: { max: 31 * 4.0, rpm: 600, pellets: 1 },   // в голову — насмерть с одного выстрела
  m4: { max: 27 * 2.0, rpm: 760, pellets: 1 },
  shotgun: { max: 14 * 1.5, rpm: 75, pellets: 9 },
  sniper: { max: 115 * 2.5, rpm: 45, pellets: 1 },
  knife: { max: 180, rpm: 150, pellets: 1 },
  he: { max: 98, rpm: 60, pellets: 1 }, molotov: { max: 8, rpm: 300, pellets: 1 }, incendiary: { max: 8, rpm: 300, pellets: 1 }, decoy: { max: 5, rpm: 60, pellets: 1 },   // гранаты
};

// ---------- Комнаты ----------
const rooms = new Map(); // name -> {name, map, players: Map}
let nextId = 1;

// комнаты с одним именем, но разными режимами — разные комнаты
function getRoom(name, map, mode) {
  mode = mode === 'bomb' ? 'bomb' : 'ffa'; const key = name + '|' + mode;
  let r = rooms.get(key);
  if (!r) {
    r = { name, key, mode, max: mode === 'bomb' ? 10 : 16, map: mode === 'bomb' ? (map === 'caravan' ? 'caravan' : 'sands') : ['arena', 'caravan', 'sands'].includes(map) ? map : 'sponza', players: new Map(), created: Date.now() };
    rooms.set(key, r);
  }
  return r;
}

function send(ws, obj) { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); }
function broadcast(room, obj, exceptId) {
  const s = JSON.stringify(obj);
  for (const p of room.players.values()) if (p.id !== exceptId && p.ws.readyState === 1) p.ws.send(s);
}
function publicPlayer(p) {
  return { id: p.id, since: p.id, name: p.name, hp: p.hp, alive: p.alive, kills: p.kills, deaths: p.deaths, loadout: p.loadout, st: p.st };
}
function clean(str, n) { return String(str || '').replace(/[<>&"'`]/g, '').trim().slice(0, n); }

function handleConnection(ws) {
  let me = null, room = null;
  ws.on('message', (data) => {
    let m; try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'join' && !me) {
      const roomName = clean(m.room, 24) || 'main';
      room = getRoom(roomName, m.map, m.mode);
      if (room.players.size >= room.max) { send(ws, { t: 'error', msg: `Комната заполнена (${room.max} игроков)` }); return; }
      me = {
        id: nextId++, ws, name: clean(m.name, 16) || 'Игрок', hp: 100, alive: true, kills: 0, deaths: 0,
        loadout: sanitizeLoadout(m.loadout), st: [0, 0, 0, 0, 0, 0, 0], lastHit: 0, dmgWindow: [], spawnAt: Date.now()
      };
      room.players.set(me.id, me);
      send(ws, { t: 'welcome', id: me.id, room: room.name, map: room.map, mode: room.mode, since: me.id, players: [...room.players.values()].filter(p => p !== me).map(publicPlayer) });
      broadcast(room, { t: 'join', p: publicPlayer(me) }, me.id);
      console.log(`[${room.name}] + ${me.name} (#${me.id}), игроков: ${room.players.size}`);
      return;
    }
    if (!me) return;
    switch (m.t) {
      case 'st': // состояние игрока: [x,y,z,yaw,pitch,weaponIndex,flags,время отправителя]
        if (Array.isArray(m.s) && (m.s.length === 7 || m.s.length === 8) && m.s.every(Number.isFinite)) me.st = m.s.map(v => Math.round(v * 1000) / 1000);
        break;
      case 'loadout':
        me.loadout = sanitizeLoadout(m.loadout);
        broadcast(room, { t: 'loadout', id: me.id, loadout: me.loadout }, me.id);
        break;
      case 'shot': // для трассеров и звука у остальных
        if (me.alive && Array.isArray(m.o) && Array.isArray(m.e)) broadcast(room, { t: 'shot', id: me.id, o: m.o.slice(0, 3), e: m.e.slice(0, 27), w: clean(m.w, 10), s: !!m.s }, me.id);
        break;
      case 'ev': { // закладка бомбы, оружие на земле, гранаты: события пересылаем как есть, правила считают сами игроки
        if (!m.d || typeof m.d !== 'object') break;
        const out = { t: 'ev', id: me.id, d: m.d };
        if (m.to != null) { const p = room.players.get(m.to); if (p) send(p.ws, out); } else broadcast(room, out, me.id);
        break;
      }
      case 'hit': {
        const target = room.players.get(m.target);
        const lim = WEAPON_LIMITS[m.w];
        if (!target || !lim || !me.alive || !target.alive || target === me) break;
        if (Date.now() - target.spawnAt < 1500) break; // защита после возрождения
        let dmg = Math.min(+m.dmg || 0, lim.max);
        if (!(dmg > 0)) break;
        // простая защита от читов: ограничение урона в секунду
        const now = Date.now();
        me.dmgWindow = me.dmgWindow.filter(t => now - t.t < 1000);
        const perSec = me.dmgWindow.reduce((a, b) => a + b.d, 0);
        const cap = lim.max * lim.pellets * (lim.rpm / 60 + 1) * 1.3;
        if (perSec + dmg > cap) break;
        me.dmgWindow.push({ t: now, d: dmg });
        target.hp = Math.max(0, target.hp - dmg);
        broadcast(room, { t: 'dmg', target: target.id, by: me.id, hp: target.hp, head: !!m.head });
        if (target.hp <= 0) {
          target.alive = false; target.deaths++; me.kills++;
          broadcast(room, { t: 'kill', killer: me.id, victim: target.id, w: m.w, head: !!m.head, kills: me.kills, deaths: target.deaths });
        }
        break;
      }
      case 'respawn':
        if (!me.alive) {
          me.alive = true; me.hp = 100; me.spawnAt = Date.now();
          if (Array.isArray(m.p)) me.st = [m.p[0], m.p[1], m.p[2], 0, 0, me.st[5], 1];
          broadcast(room, { t: 'respawn', id: me.id, hp: 100 });
        }
        break;
      case 'regen':
        if (me.alive && me.hp < 100) { me.hp = Math.min(100, me.hp + Math.min(10, +m.v || 0)); broadcast(room, { t: 'hp', id: me.id, hp: me.hp }); }
        break;
      case 'self': // своя граната: урон себе
        if (me.alive && WEAPON_LIMITS[m.w] && +m.dmg > 0) {
          me.hp = Math.max(0, me.hp - Math.min(+m.dmg, WEAPON_LIMITS[m.w].max)); broadcast(room, { t: 'dmg', target: me.id, by: me.id, hp: me.hp, head: false });
          if (me.hp <= 0) { me.alive = false; me.deaths++; broadcast(room, { t: 'kill', killer: me.id, victim: me.id, w: m.w, head: false, kills: me.kills, deaths: me.deaths }); }
        }
        break;
      case 'fall': // падение за карту
        if (me.alive) { me.alive = false; me.hp = 0; me.deaths++; broadcast(room, { t: 'kill', killer: me.id, victim: me.id, w: 'fall', head: false, kills: me.kills, deaths: me.deaths }); }
        break;
      case 'chat':
        broadcast(room, { t: 'chat', id: me.id, msg: clean(m.msg, 120) });
        break;
      case 'ping': send(ws, { t: 'pong', c: m.c }); break;
    }
  });
  ws.on('close', () => {
    if (me && room) {
      room.players.delete(me.id);
      broadcast(room, { t: 'leave', id: me.id });
      console.log(`[${room.name}] - ${me.name}, игроков: ${room.players.size}`);
      if (room.players.size === 0) rooms.delete(room.key);
    }
  });
}

const SLOT_KEYS = ['optic', 'muzzle', 'under', 'side', 'skin', 'model', 'charm'];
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

// рассылка состояний 20 раз в секунду
setInterval(() => {
  for (const room of rooms.values()) {
    if (room.players.size < 2) continue;
    const arr = [];
    for (const p of room.players.values()) arr.push([p.id, ...p.st]);
    broadcast(room, { t: 's', p: arr });
  }
}, 50);

// ---------- HTTP ----------
function handler(req, res) {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/api/rooms') {
    // список комнат может запрашивать сайт с другого адреса (например, GitHub Pages)
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify([...rooms.values()].map(r => ({ name: r.name, map: r.map, mode: r.mode, players: r.players.size }))));
    return;
  }
  let file = path.normalize(path.join(PUBLIC, url));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); res.end(); return; }
  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()) file = path.join(file, 'index.html');
    fs.readFile(file, (err2, data) => {
      if (err2) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Не найдено'); return; }
      const ext = path.extname(file).toLowerCase();
      const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
      headers['Cache-Control'] = /\/assets\//.test(file) ? 'public, max-age=86400' : 'no-cache';
      res.writeHead(200, headers);
      res.end(data);
    });
  });
}

function attachWS(server) {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });
  wss.on('connection', handleConnection);
}

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  return out;
}

const httpServer = http.createServer(handler);
attachWS(httpServer);
httpServer.listen(PORT, () => {
  console.log(`\n  Arena XR запущен:  http://localhost:${PORT}`);
  if (!USE_HTTPS) console.log('  Для Meta Quest в локальной сети запустите:  npm run start:https');
});

if (USE_HTTPS) {
  const certDir = path.join(__dirname, '.cert');
  const keyFile = path.join(certDir, 'key.pem'), certFile = path.join(certDir, 'cert.pem');
  (async () => {
    if (!fs.existsSync(keyFile) || !fs.existsSync(certFile)) {
      const selfsigned = require('selfsigned');
      const ips = lanAddresses();
      const attrs = [{ name: 'commonName', value: 'arena-xr.local' }];
      const opts = {
        days: 825, keySize: 2048, algorithm: 'sha256',
        extensions: [{ name: 'subjectAltName', altNames: [{ type: 2, value: 'localhost' }, ...ips.map(ip => ({ type: 7, ip }))] }]
      };
      let pems = selfsigned.generate(attrs, opts);
      if (pems && typeof pems.then === 'function') pems = await pems;
      fs.mkdirSync(certDir, { recursive: true });
      fs.writeFileSync(keyFile, pems.private); fs.writeFileSync(certFile, pems.cert);
    }
    const httpsServer = https.createServer({ key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) }, handler);
    attachWS(httpsServer);
    httpsServer.listen(HTTPS_PORT, () => {
      console.log(`  HTTPS (для Quest):  https://localhost:${HTTPS_PORT}`);
      for (const ip of lanAddresses()) console.log(`                      https://${ip}:${HTTPS_PORT}`);
      console.log('  В браузере Quest откройте адрес выше и нажмите «Дополнительно → Перейти на сайт».\n');
    });
  })().catch(e => console.error('Не удалось запустить HTTPS:', e));
}
