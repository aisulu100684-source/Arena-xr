// Режим «Закладка бомбы» с ботами — по правилам соревновательного режима CS2 (упрощённо).
// • Команды: террористы (T) и спецназ (CT). Перед раундом 10 с заморозки (можно только покупать), закупка ещё 20 с после неё
//   на своей базе, раунд 1:55. Погибшие ждут следующего раунда и смотрят за союзниками.
// • Бомба одна на всех террористов — в 4-м слоте у случайного T. Закладка 3.2 с только на точке A или B, взрыв через 40 с;
//   разминирование 10 с (с набором сапёра 5 с). Погибший носитель роняет бомбу, террорист подбирает её, пройдя рядом (G — бросить).
// • Деньги как в CS2: старт $800, максимум $16 000. Победа $3250 (взрыв или разминирование — $3500). Поражение подряд:
//   $1400 → $1900 → $2400 → $2900 → $3400; в начале половины счётчик поражений уже 1 (проигрыш пистолетного раунда — $1900),
//   победа уменьшает его на 1. Закладка и разминирование +$300 тому, кто сделал; если бомбу заложили, а раунд проиграли,
//   каждому террористу ещё +$600; террористы, выжившие в раунде, проигранном по времени без закладки, ничего не получают.
//   За убийство: нож $1500, дробовик $900, пистолет-пулемёт $600, винтовки и пистолеты $300, AWP $100.
// • Матч до 7 побед, после 6-го раунда смена сторон (деньги, оружие и броня — с нуля). Выжившие оставляют оружие и броню.
// Разметка карты (точки, базы, зоны закупки, позиции и маршруты ботов) — в world.meta (см. maps/meta-caravan.js).
import * as THREE from 'three';
import { BuyMode, ECON, DEF_PISTOL } from './shop.js?v=202701021429';
import { teamBots } from './teampick.js?v=202701021429';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _v = V(), _w = V(), DOWN = V(0, -1, 0);
const pick = (a) => a[(Math.random() * a.length) | 0];
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const inBox = (p, b) => !!b && p.x >= b[0] && p.x <= b[2] && p.z >= b[1] && p.z <= b[3];
const mmss = (t) => { t = Math.max(0, Math.ceil(t)); return `${(t / 60) | 0}:${String(t % 60).padStart(2, '0')}`; };

export const TM = { freeze: 10, buy: 20, round: 115, bomb: 40, end: 6, over: 10, plant: 3.2, defuse: 10, kit: 5 };
export const WIN = 7, HALF = 6;
const TEAM_NAME = { T: 'Террористы', CT: 'Спецназ' };

// ---------------- модель бомбы (своя, из простых форм): три брикета в ленте, блок с клавиатурой и экраном, провода ----------------
let MATS = null;
function c4Mats() {
  if (MATS) return MATS;
  MATS = {
    clay: new THREE.MeshStandardMaterial({ color: 0xc8b38a, roughness: 0.85 }),
    wrap: new THREE.MeshStandardMaterial({ color: 0x8f8f7a, roughness: 0.6 }),
    tape: new THREE.MeshStandardMaterial({ color: 0x26282b, roughness: 0.5 }),
    box: new THREE.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.45, metalness: 0.4 }),
    key: new THREE.MeshStandardMaterial({ color: 0xaab1b7, roughness: 0.45, metalness: 0.2 }),
    wires: [0xc0262a, 0xd8b21c, 0x2a62c8].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 })),
  };
  return MATS;
}
function lcdTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 40;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const draw = (n) => {
    const g = c.getContext('2d');
    g.fillStyle = '#132a17'; g.fillRect(0, 0, 128, 40);
    g.fillStyle = '#8dff8a'; g.font = 'bold 28px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('*'.repeat(Math.max(0, Math.min(7, n))).padEnd(7, '_'), 64, 22);
    t.needsUpdate = true;
  };
  draw(0);
  return { t, draw };
}
export function buildC4() {
  const M = c4Mats(), g = new THREE.Group();
  const bw = 0.064, bh = 0.046, bl = 0.19;
  for (let i = -1; i <= 1; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bl), i ? M.clay : M.wrap); b.position.x = i * (bw + 0.002); g.add(b);
  }
  for (const z of [-0.064, 0.064]) { const t = new THREE.Mesh(new THREE.BoxGeometry(bw * 3 + 0.014, bh + 0.006, 0.018), M.tape); t.position.z = z; g.add(t); }
  const top = bh / 2;
  const kp = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.024, 0.104), M.box); kp.position.set(0, top + 0.012, 0.008); g.add(kp);
  const keys = [], kg = new THREE.BoxGeometry(0.021, 0.006, 0.013);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    const k = new THREE.Mesh(kg, M.key); k.position.set((c - 1) * 0.027, top + 0.027, 0.0 + r * 0.0165); g.add(k); keys.push(k);
  }
  const lcd = lcdTexture();
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.085, 0.026), new THREE.MeshBasicMaterial({ map: lcd.t, toneMapped: false }));
  scr.rotation.x = -Math.PI / 2; scr.position.set(-0.008, top + 0.0245, -0.03); g.add(scr);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 10, 8), new THREE.MeshBasicMaterial({ color: 0x400808, toneMapped: false }));
  led.position.set(0.05, top + 0.026, -0.03); g.add(led);
  // провода от блока к брикетам
  const wires = [[-0.066, -0.02, 0.07], [0.066, 0.0, 0.07], [0.0, 0.03, 0.08]];
  wires.forEach(([x, z, z2], i) => {
    const cv = new THREE.CatmullRomCurve3([V(x * 0.8, top + 0.012, z), V(x * 1.05, top + 0.03, (z + z2) / 2), V(x, top + 0.004, z2)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(cv, 10, 0.0028, 6, false), M.wires[i]));
  });
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  g.userData = { keys, lcd, led, h: bh / 2 };
  return g;
}
function disposeC4(g) {
  g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (!Object.values(c4Mats()).flat().includes(o.material)) { o.material.map?.dispose(); o.material.dispose(); } } });
}
// метка бомбы для своей команды (видна сквозь стены)
function markerSprite() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); g.roundRect(14, 8, 100, 48, 12); g.fill();
  g.strokeStyle = '#ff9a2e'; g.lineWidth = 4; g.stroke();
  g.fillStyle = '#ffb04a'; g.font = 'bold 30px Segoe UI, Roboto, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('C4', 64, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, depthWrite: false, transparent: true, toneMapped: false }));
  s.renderOrder = 990; s.scale.set(0.5, 0.25, 1); s.visible = false;
  return s;
}

// поза бомбы в руках: x, y, z (м от камеры), наклон, поворот, крен
const C4_POSE = [0.035, -0.168, -0.47, 0.8, -0.12, 0.04];
// вид бомбы от первого лица (объект вроде модели оружия для main.js)
export function c4ViewModel() {
  const group = new THREE.Group(), model = buildC4();
  group.add(model);
  const ammoAnchor = new THREE.Object3D(); ammoAnchor.position.set(0.08, 0.03, 0); group.add(ammoAnchor);
  return {
    id: 'c4', c4: true, group, model, ammoAnchor, hip: V(0.035, -0.168, -0.47), zoom: 1, anim: { fire: 9, reload: 0 },
    sightInfo: { iron: false, dot: false, r: 0 },
    stats: { dmg: 0, rpm: 60, recoil: 0, spreadHip: 0, spreadAds: 0, mobility: 1, zoom: 1, silenced: false, mag: 0, range: 0, pellets: 1, head: 1 },
  };
}

// ================================= режим =================================
export class BombMode extends BuyMode {
  mode = 'bomb';
  // ctx: { scene, world, fx, audio, hud, player, me, bots, camera, W, settings, addBot(i, team, friend, diff), clearBots(),
  //        spawnMe(p, yaw), equipId(id, silent), curId(), setModePistol(model), refillAmmo(), resetScore(), listener(),
  //        unlock(), relock(), shake(k), isTouch }
  constructor(ctx) {
    super(ctx); this.ents = []; this.phase = 'off';
    this.bombPos = V(); this.specPos = V(); this.specYaw = 0; this.specPitch = 0;
    this.lockMove = false; this.plantT = 0; this.defT = 0;
    this.att = { name: 'Бомба', weaponId: 'c4', alive: false, pos: this.bombPos, cfg: {} };   // «убийца» при взрыве
  }
  get meta() { return this.ctx.world.meta; }
  get frozen() { return this.active && this.phase === 'freeze'; }
  get isHost() { return true; }   // решения о раундах и бомбе принимаются здесь
  get carrierMe() { return this.active && this.carrier === this.ctx.me; }

  // ---------- запуск / остановка ----------
  start({ team: my, n, diff, vr }) {
    const c = this.ctx, me = c.me;
    this.active = true; this.vr = !!vr;
    me.team = my;
    c.clearBots();
    const t = teamBots(n, my);
    for (const s of ['T', 'CT']) for (const i of t[s]) c.addBot(i, s, s === my, diff);
    this.ents = [me, ...c.bots];
    this.setup();
    this.startMatch();
  }
  // предметы на карте и HUD режима
  setup() {
    const c = this.ctx;
    if (!this.obj) {
      this.obj = { c4: buildC4(), marker: markerSprite() };
      this.obj.c4.scale.setScalar(1.15); this.obj.c4.visible = false;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff2a1a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, map: c.fx.flashMat.map }));
      glow.scale.setScalar(0.25); glow.position.set(0.05, 0.08, -0.03); glow.visible = false; this.obj.c4.add(glow); this.obj.glow = glow;
    }
    c.scene.add(this.obj.c4, this.obj.marker);
    this.navCache = {};
    c.hud.bombMode(true); c.hud.ecoMode(true);
  }
  // чьи здоровье, деньги и вещи считаем здесь (в сетевом матче — bombnet.js — у каждого игрока свои)
  owns() { return true; }
  // форма и имя по команде
  look(e) {
    if (e.isMe) return;
    e.avatar.setTeamLook(e.team === 'T' ? 'teamT' : 'teamCT', e.team === 'T' ? '#ffc27a' : '#8cc8ff');
    e.avatar.hideTag = e.team !== this.ctx.me.team;
  }
  stop() {
    if (!this.active) return;
    const c = this.ctx;
    this.active = false; this.phase = 'off';
    this.closeBuy(true); this.carrier = null; this.bombState = null;
    if (this.obj) { this.obj.c4.removeFromParent(); this.obj.marker.removeFromParent(); this.obj.c4.visible = false; }
    c.hud.bombMode(false); c.hud.ecoMode(false); c.hud.progress(null);
    for (const e of this.ents) { e.team = null; e.bm = null; }
    this.ents = []; this.lockMove = false;
    c.me.inv = null; c.me.armor = 0; c.me.helmet = false; c.setModePistol(null);
  }

  // ---------- матч и раунды ----------
  startMatch() {
    this.score = { T: 0, CT: 0 }; this.round = 0; this.lossLv = { T: ECON.lossStart, CT: ECON.lossStart };
    for (const e of this.ents) { this.resetEnt(e); e.money = ECON.start; e.kills = 0; e.deaths = 0; }
    this.ctx.resetScore();
    this.newRound();
  }
  defPistol(e) { return DEF_PISTOL[e.team]; }
  swapSides() {
    const c = this.ctx;
    for (const e of this.ents) {
      e.team = e.team === 'T' ? 'CT' : 'T'; this.resetEnt(e); e.money = ECON.start;
    }
    for (const e of this.ents) this.look(e);
    [this.score.T, this.score.CT] = [this.score.CT, this.score.T];
    this.lossLv = { T: ECON.lossStart, CT: ECON.lossStart };
    c.hud.message('Смена сторон', 3);
  }
  // ---------- смена команды игроком ----------
  // кто в командах сейчас (без самого игрока)
  roster() {
    const L = (s) => this.ents.filter((e) => e.team === s && !e.isMe).map((e) => ({ name: e.name, bot: true }));
    return { T: L('T'), CT: L('CT'), size: Math.floor(this.ctx.bots.length / 2) + 1 };
  }
  // деньги и оружие — с нуля; в заморозке — сразу на базу, посреди раунда — ждать следующего (счёт остаётся)
  changeTeam(team) {
    const c = this.ctx, me = c.me; if (!this.active || me.team === team) return;
    const now = this.phase === 'freeze';
    if (this.carrier === me) this.dropBomb(me, false);
    if (this.defuser === me) { this.defuser = null; this.defT = 0; }
    this.plantT = 0; this.lockMove = false; this.closeBuy(true);
    me.team = team; this.resetEnt(me); me.money = ECON.start; this.prev = this.set = null;
    for (const e of this.ents) this.look(e);
    if (now) {
      this.evenBots(true);
      this.enterBase(me);
      if (!this.ents.some((e) => e === this.carrier)) this.giveBomb();
      this.roundFx();
    } else { this.syncMe('pistol'); c.deadMe(null); }
  }
  // лишний бот (при нечётном числе) — всегда против игрока
  evenBots(now) {
    const B = this.ctx.bots, my = this.ctx.me.team, L = B.filter((e) => e.team === my); if (L.length <= B.length >> 1) return;
    const b = L.filter((e) => e !== this.carrier).pop() || L[0];
    if (this.carrier === b) this.dropBomb(b, false);
    b.team = my === 'T' ? 'CT' : 'T'; this.resetEnt(b); b.money = ECON.start; this.look(b);
    if (now) { this.enterBase(b); this.botBuy(b); this.armBot(b); this.planBots(); }
  }
  // место на своей базе, где никто не стоит
  enterBase(e) {
    const L = shuffle(this.meta.spawns[e.team].slice()), q = L.find(([x, z]) => !this.ents.some((o) => o !== e && o.alive && Math.hypot(o.pos.x - x, o.pos.z - z) < 1.1)) || L[0];
    const p = this.ground(q[0], q[1]), yaw = this.meta.yaw[e.team];
    if (e.isMe) this.ctx.spawnMe(p, yaw); else { e.spawnAt(p, yaw); e.bm = null; e.plantT = 0; }
  }
  // в заморозке бомба не лежит на земле: её получает кто-то из террористов
  giveBomb() { const t = this.ents.filter((e) => e.team === 'T' && e.alive); if (t.length) { this.bombState = 'carried'; this.carrier = pick(t); this.obj.c4.visible = false; this.noPick = null; this.ctx.refreshSlots(); } }
  newRound() {
    const c = this.ctx;
    if (this.round === HALF) this.swapSides();
    else for (const e of this.ents) if (!e.alive && this.round > 0) this.resetEnt(e);   // погибшие теряют оружие и броню
    this.round++;
    this.evenBots(); this.fillTeams();
    this.closeBuy();
    // по местам: каждый на свою базу
    this.sp = {};
    const sp = { T: shuffle(this.meta.spawns.T.slice()), CT: shuffle(this.meta.spawns.CT.slice()) };
    for (const e of this.ents) {
      const [x, z] = sp[e.team].pop() || this.meta.spawns[e.team][0];
      const p = this.ground(x, z), yaw = this.meta.yaw[e.team] + (Math.random() - 0.5) * 0.25;
      this.sp[this.idOf(e)] = [p.x, p.y, p.z, yaw];
      if (e.isMe) c.spawnMe(p, yaw); else { e.spawnAt(p, yaw); e.bm = null; e.plantT = 0; }
    }
    // бомба — случайному террористу
    this.bombState = 'carried'; this.carrier = pick(this.ents.filter(e => e.team === 'T')); this.site = null;
    this.defuser = null; this.defT = 0; this.plantT = 0; this.fetcher = null; this.noPick = null; this.call = null; this.flip = false;
    this.obj.c4.visible = false; this.obj.glow.visible = false; this.obj.marker.visible = false;
    this.phase = 'freeze'; this.t = TM.freeze; this.buyT = TM.freeze + TM.buy; this.bombT = 0;
    this.tSite = Math.random() < 0.5 ? 'A' : 'B';
    for (const b of c.bots) { this.botBuy(b); this.armBot(b); }
    this.planBots();
    this.roundFx();
  }
  fillTeams() { }
  idOf(e) { return e.id; }
  // начало раунда у самого игрока
  roundFx() {
    const c = this.ctx, me = c.me;
    me.inv.pistol ||= this.defPistol(me); this.freshBuys(me);
    if (this.vr) this.autoBuy(me);
    c.refillAmmo();
    this.syncMe(this.best(me));
    this.spec = null;
    c.hud.banner(null);
    c.audio.tone(660, 0.15, 0.12); setTimeout(() => c.audio.tone(880, 0.15, 0.14), 140);
  }
  endRound(win, why) {
    const lose = win === 'T' ? 'CT' : 'T';
    this.phase = 'end'; this.t = TM.end;
    this.score[win]++;
    const lv = this.lossLv[lose];
    this.lossLv[lose] = Math.min(lv + 1, ECON.lossMax); this.lossLv[win] = Math.max(0, this.lossLv[win] - 1);
    const planted = this.bombState === 'planted' || this.bombState === 'exploded' || this.bombState === 'defused';
    if (this.score[win] >= WIN) { this.phase = 'over'; this.t = TM.over; }
    this.end = { win, why, loss: ECON.lossBase + ECON.lossStep * Math.min(lv, ECON.lossMax), planted };
    for (const e of this.ents) this.payEnd(e);
    this.endFx();
  }
  payEnd(e) {
    const { win, why, loss, planted } = this.end;
    if (e.team === win) this.pay(e, why === 'bomb' || why === 'defuse' ? ECON.winObj : ECON.win);
    else if (why === 'time' && e.team === 'T' && e.alive) this.pay(e, 0);   // выжили, но не заложили бомбу
    else this.pay(e, loss + (e.team === 'T' && planted ? ECON.plantedLoss : 0));
  }
  endFx() {
    const c = this.ctx, me = c.me, { win, why } = this.end, mine = me.team === win;
    this.defuser = null; this.defT = 0; this.plantT = 0; this.lockMove = false;
    const sub = { elim: 'Все противники уничтожены', time: 'Время вышло — бомба не заложена', bomb: 'Бомба взорвалась', defuse: 'Бомба обезврежена' }[why];
    if (this.phase === 'over') {
      const my = this.score[me.team], their = this.score[me.team === 'T' ? 'CT' : 'T'];
      c.hud.banner(mine ? 'Победа в матче!' : 'Поражение в матче', `${TEAM_NAME[win]}: ${sub.toLowerCase()} · счёт ${my}:${their} · новый матч через ${TM.over} с`, mine ? 'win' : 'lose');
    } else c.hud.banner(win === 'T' ? 'Террористы победили' : 'Спецназ победил', sub + (this.round === HALF ? ' · дальше смена сторон' : ''), mine ? 'win' : 'lose');
    const f = mine ? [523, 659, 784] : [392, 330, 262];
    f.forEach((x, i) => setTimeout(() => c.audio.tone(x, 0.16, 0.22, null, null, 'triangle'), i * 160));
    this.closeBuy();
  }
  // ---------- кадр ----------
  // inp: { use — E / кнопка «действие», fire — ЛКМ (с бомбой в руках — закладка) }
  update(dt, inp) {
    if (!this.active) return;
    this.t -= dt; if (this.buyT > 0) this.buyT -= dt;
    if (this.phase === 'freeze' && this.t <= 0) {
      this.phase = 'live'; this.t = TM.round; this.liveFx();
    }
    if (this.bombState === 'planted') { this.bombT -= dt; this.beep(dt); if (this.bombT <= 0) this.explode(); }
    if ((this.phase === 'end' || this.phase === 'over') && this.t <= 0) { if (this.phase === 'over') this.startMatch(); else this.newRound(); return; }
    this.bombTick(dt);
    this.playerAct(dt, inp);
    this.checkEnd();
    this.buyTick();
    this.specUpdate(dt);
    this.hudTick();
  }
  liveFx() { this.ctx.audio.tone(990, 0.16, 0.18, null, null, 'triangle'); }
  checkEnd() {
    if (this.phase !== 'live' && this.phase !== 'planted') return;
    let ta = 0, ca = 0;
    for (const e of this.ents) if (e.alive) { if (e.team === 'T') ta++; else ca++; }
    if (ca === 0) return this.endRound('T', 'elim');
    if (this.phase === 'live') {
      if (ta === 0) return this.endRound('CT', 'elim');
      if (this.t <= 0) return this.endRound('CT', 'time');
    }
  }

  // ---------- бомба ----------
  siteAt(p) { const S = this.meta.sites; return inBox(p, S.A.box) ? 'A' : inBox(p, S.B.box) ? 'B' : null; }
  siteNear(p, r) { for (const s of ['A', 'B']) { const c = this.meta.sites[s].c; if (Math.hypot(p.x - c[0], p.z - c[1]) < r) return s; } return null; }
  ground(x, z, y = 3) {
    const h = this.ctx.world.raycast(_v.set(x, y, z), DOWN, 40);
    return V(x, h ? h.point.y : 0, z);
  }
  showC4(p, yaw) {
    const o = this.obj.c4;
    o.position.set(p.x, p.y + o.userData.h * o.scale.y, p.z); o.rotation.set(0, yaw, 0); o.visible = true;
    o.userData.lcd.draw(this.bombState === 'planted' ? 7 : 0);
  }
  pickup(e) {
    const c = this.ctx;
    this.carrier = e; this.bombState = 'carried'; this.obj.c4.visible = false; this.fetcher = null;
    if (e.isMe) { c.audio.buy(); this.ctx.refreshSlots(); }
  }
  // бросить бомбу (G) или уронить при гибели
  dropBomb(e = this.ctx.me, thrown = true) {
    const c = this.ctx;
    if (!this.active || this.carrier !== e || this.bombState !== 'carried') return;
    const p = e.pos.clone(), yaw = e.isMe ? c.player.yaw : e.yaw;
    if (thrown && e.alive) {
      const eye = _w.set(e.pos.x, e.pos.y + 1.2, e.pos.z), d = _v.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      const h = c.world.raycast(eye, d, 1.6);
      p.addScaledVector(d, h ? Math.max(0, h.distance - 0.35) : 1.4);
    }
    const g = c.world.raycast(_v.set(p.x, e.pos.y + 1.0, p.z), DOWN, 30);
    p.y = g ? g.point.y : e.pos.y;
    this.placeBomb(e, p, yaw + 0.6);
  }
  placeBomb(e, p, yaw) {
    this.bombPos.copy(p); this.bombState = 'dropped'; this.carrier = null;
    this.showC4(p, yaw);
    this.noPick = { e, t: 1.5 };
    if (e.isMe) this.bombGone();
  }
  // у игрока больше нет бомбы: убрать её из рук и из слота
  bombGone() {
    const c = this.ctx;
    if (c.W.c4) c.equipId(this.best(c.me));
    c.refreshSlots();
  }
  onDeath(e) {
    if (!this.active) return;
    if (this.carrier === e) this.dropBomb(e, false);
    if (e.team === 'T' && this.phase === 'live') this.tLost = (this.tLost || 0) + 1;
    if (this.defuser === e) { this.defuser = null; this.defT = 0; }
    if (e.isMe) { this.plantT = 0; this.lockMove = false; this.closeBuy(); this.ctx.hud.progress(null); }
  }
  onKill(killer, victim, weapon) {
    if (!this.active || !killer?.team || !victim?.team || killer.team === victim.team) return;
    this.payKill(killer, weapon);
  }
  plant(e) {
    const c = this.ctx, site = this.siteAt(e.pos);
    if (!site || this.carrier !== e || this.phase !== 'live') return;
    this.bombPos.copy(e.pos);
    const g = c.world.raycast(_v.set(e.pos.x, e.pos.y + 0.6, e.pos.z), DOWN, 5); if (g) this.bombPos.y = g.point.y;
    this.site = site; this.planter = e; this.bombT = TM.bomb; this.phase = 'planted';
    if (e.isBot) e.plantT = 0;
    this.pay(e, ECON.plant);
    this.plantFx((e.isMe ? c.player.yaw : e.yaw) + Math.PI);
    // боты спецназа: самый близкий идёт разминировать, остальные — прикрывать
    for (const b of c.bots) if (b.bm) { b.bm.post = null; b.bm.cover = null; }
  }
  plantFx(yaw) {
    const c = this.ctx, wasMe = this.carrier === c.me;
    this.bombState = 'planted'; this.carrier = null; this.beepT = 0; this.plantT = 0;
    this.showC4(this.bombPos, yaw);
    c.hud.message(`Бомба заложена на точке ${this.site}!`, 3);
    c.audio.c4('arm', this.bombPos, c.listener(), 1.1);
    if (wasMe) { this.lockMove = false; this.bombGone(); } else c.refreshSlots();
  }
  defuse(e) {
    this.pay(e, ECON.defuse); this.saver = e;
    this.defuseFx();
    if (this.phase === 'planted') this.endRound('CT', 'defuse');
  }
  defuseFx() {
    const c = this.ctx;
    if (this.defuser === c.me) this.lockMove = false;
    this.bombState = 'defused'; this.defuser = null; this.defT = 0;
    this.obj.glow.visible = false; this.obj.c4.userData.lcd.draw(0);
    c.audio.c4('off', this.bombPos, c.listener(), 1.1);
  }
  explode() {
    this.blast();
    if (this.phase === 'planted') this.endRound('T', 'bomb');
  }
  blast() {
    const c = this.ctx, me = c.me;
    this.bombState = 'exploded'; this.obj.c4.visible = false; this.obj.marker.visible = false;
    this.defuser = null; this.defT = 0;
    const p = _w.copy(this.bombPos); p.y += 0.3;
    c.fx.explosion(p); c.audio.boom(p, c.listener());
    // урон всем в радиусе (сквозь стены, как в CS): 500 в центре, спадает по гауссиане (σ = 13 м; насмерть ближе ~23 м)
    for (const e of this.ents) {
      if (!e.alive) continue;
      const d = e.pos.distanceTo(this.bombPos), dmg = 500 * Math.exp(-(d * d) / (2 * 13 * 13));
      if (e.isMe) c.shake(Math.min(1, 30 / Math.max(5, d)));
      if (dmg < 1 || !this.owns(e)) continue;
      const killed = e.isMe ? me.takeDamage(dmg, this.att, false, 'c4') : e.takeDamage(dmg, this.att, false, 'c4');
      if (killed && !e.isMe) { c.hud.kill('C4', e.name, 'c4', false, false); this.tellDeath(e, 'c4', 'c4', false); }
    }
  }
  tellDeath() { }   // сетевой матч: сообщить остальным
  // писк бомбы: сначала раз в секунду, к концу всё чаще; мигает красный огонёк
  beep(dt) {
    this.beepT -= dt; this.ledT = (this.ledT || 0) - dt;
    const led = this.obj.c4.userData.led, on = this.ledT > 0;
    led.material.color.setHex(on ? 0xff3020 : 0x400808); this.obj.glow.visible = on && this.obj.c4.visible;
    if (this.beepT > 0) return;
    const r = Math.max(0, this.bombT) / TM.bomb;
    this.beepT = 0.1 + 0.9 * Math.pow(r, 1.5); this.ledT = Math.min(0.12, this.beepT * 0.5);
    this.ctx.audio.c4('beep', this.bombPos, this.ctx.listener(), 1.1, this.bombT < 2 ? 1.18 : 1);
  }
  bombTick(dt) {
    const c = this.ctx, me = c.me, o = this.obj;
    if (this.noPick) { this.noPick.t -= dt; if (this.noPick.t <= 0) this.noPick = null; }
    if (this.bombState === 'dropped' && this.isHost) {
      for (const e of this.ents) {
        if (!e.alive || e.team !== 'T' || (this.noPick && this.noPick.e === e)) continue;
        if (Math.hypot(e.pos.x - this.bombPos.x, e.pos.z - this.bombPos.z) < 0.9 && Math.abs(e.pos.y - this.bombPos.y) < 1.6) { this.pickup(e); break; }
      }
    }
    // метка для своих террористов: где лежит бомба или у кого из союзников она
    let mp = null;
    if (me.team === 'T') {
      if (this.bombState === 'dropped' || this.bombState === 'planted') mp = _w.copy(this.bombPos).setY(this.bombPos.y + 0.55);
      else if (this.bombState === 'carried' && this.carrier && !this.carrier.isMe && this.carrier.alive) mp = _w.copy(this.carrier.pos).setY(this.carrier.pos.y + 2.45);
    }
    o.marker.visible = !!mp;
    if (mp) {
      o.marker.position.copy(mp);
      const d = c.camera.getWorldPosition(_v).distanceTo(mp);
      o.marker.scale.set(0.22 + d * 0.028, 0.11 + d * 0.014, 1);
    }
  }

  // ---------- действия игрока: закладка и разминирование ----------
  playerAct(dt, inp) {
    const c = this.ctx, me = c.me;
    let act = null;
    // «огонь», нажатый у бомбы, — разминирование (держать), а не выстрел; если в прицеле враг — всё-таки выстрел
    const press = inp.fire && !this._fire; this._fire = !!inp.fire;
    if (!inp.fire) this.defHold = false;
    else if (press) this.defHold = !this.vr && me.alive && me.team === 'CT' && this.bombState === 'planted' && this.nearBomb(me) && !this.foeInSight();
    if (me.alive && !this.frozen && (this.phase === 'live' || this.phase === 'planted')) {
      if (this.carrier === me && this.phase === 'live') {
        const want = (c.W.c4 && inp.fire) || (this.vr && inp.use);   // бомбу надо достать самому (в VR — левый курок)
        if (want && this.siteAt(me.pos) && c.player.onGround) act = 'plant';
        else if (want && !this.siteAt(me.pos) && !this._warnT) { c.hud.message('Бомбу можно заложить только на точке A или B', 1.6); this._warnT = 1.6; }
      } else if (me.team === 'CT' && this.bombState === 'planted' && (inp.use || this.defHold) && this.nearBomb(me) && (!this.defuser || this.defuser === me)) act = 'defuse';
    }
    if (this._warnT) this._warnT = Math.max(0, this._warnT - dt);
    if (act === 'plant') {
      if (!c.W.c4) c.equipId('c4', true);
      const k = Math.floor(this.plantT / 0.42); this.plantT += dt;
      if (Math.floor(this.plantT / 0.42) !== k) c.audio.c4('key');
      if (this.plantT >= TM.plant) this.plant(me);
    } else this.plantT = 0;
    if (act === 'defuse') {
      if (this.defuser !== me) { this.defuser = me; this.defT = 0; c.audio.c4('disarm'); }
      this.defT += dt;
      if (this.defT >= (me.kit ? TM.kit : TM.defuse)) this.defuse(me);
    } else if (this.defuser === me) { this.defuser = null; this.defT = 0; }
    this.lockMove = !!act && this.bombState !== 'defused' && this.phase !== 'end';
    this.act = act;
  }
  foeInSight() {
    const c = this.ctx, eye = c.camera.getWorldPosition(new THREE.Vector3()), dir = c.camera.getWorldDirection(new THREE.Vector3()), t = new THREE.Vector3();
    return this.ents.some((e) => e.alive && e.team !== c.me.team && [1.1, 1.6].some((h) => {
      t.set(e.pos.x, e.pos.y + h, e.pos.z); const d = t.distanceTo(eye); if (t.clone().sub(eye).dot(dir) / d < Math.cos(Math.max(0.14, Math.atan(0.5 / d)))) return false;
      return c.world.visible(eye, t);
    }));
  }
  nearBomb(e) { return Math.hypot(e.pos.x - this.bombPos.x, e.pos.z - this.bombPos.z) < 1.5 && Math.abs(e.pos.y - this.bombPos.y) < 1.6; }

  // ---------- слоты оружия игрока (1 основное, 2 пистолет, 3 нож, 4 бомба) ----------
  slots() { return [...super.slots(), this.carrier === this.ctx.me ? 'c4' : null]; }
  // ---------- магазин ----------
  canBuy(e) {
    return !!this.zone(e);
  }
  zone(e) { return this.active && e.alive && (this.phase === 'freeze' || (this.phase === 'live' && this.buyT > 0)) ? inBox(e.pos, this.meta.buy[e.team]) : null; }
  timeLeft() { return Math.max(0, Math.ceil(this.buyT)); }
  nextMin() { const e = this.ctx.me; return Math.min(ECON.max, e.money + ECON.lossBase + ECON.lossStep * Math.min(this.lossLv[e.team], ECON.lossMax)); }
  auto(e) { this.autoBuy(e); }
  // VR: закупка сама (меню в очках не открыть) — как у ботов, но всегда лучшее по деньгам
  autoBuy(e) {
    const T = e.team === 'T', pistolRound = this.round === 1 || this.round === HALF + 1;
    const b = (id) => this.buy(id, e);
    if (pistolRound) { b('vest'); return; }
    if (!e.inv.primary) {
      if (e.money >= (T ? 2700 : 2900) + 1000) b(T ? 'ak' : 'm4');
      else if (e.money >= 2150) b('smg');
    }
    if (e.money >= 1000 || (e.armor >= 100 && e.money >= 350)) b('vesthelm'); else b('vest');
    if (!T && e.money >= 400) b('kit');
    this.someNades(e, 4);
  }
  // закупка ботов: пистолетный раунд — броня или пистолет; дальше винтовка, если хватает с бронёй, иначе «форс» или экономия
  botBuy(b) {
    const T = b.team === 'T', buy = (id) => this.buy(id, b), r = Math.random();
    if (this.round === 1 || this.round === HALF + 1) {
      if (r < 0.45) buy('vest'); else if (r < 0.75) buy('deagle'); else if (!T && r < 0.9) buy('kit');
      return;
    }
    if (!b.inv.primary) {
      if (b.money >= 4750 + 1000 && r < 0.22) buy('sniper');
      else if (b.money >= (T ? 2700 : 2900) + 650) buy(T ? 'ak' : 'm4');
      else if (b.money >= 2700 && r < 0.6) buy(r < 0.35 ? 'smg' : 'shotgun');
      else if (b.money >= 1600 && r < 0.3) buy('deagle');
    }
    if (b.inv.primary) { if (b.money >= 1000 || (b.armor >= 100 && b.money >= 350)) buy('vesthelm'); else if (b.armor < 100) buy('vest'); }
    if (!T && b.inv.primary && !b.kit && b.money >= 400 && Math.random() < 0.7) buy('kit');
    if (b.inv.primary && b.money >= 300) this.someNades(b, 1 + (Math.random() * 3 | 0));
  }
  // вид бомбы от первого лица: внизу перед камерой, клавиатурой к себе; при закладке опускается и «набирается код»
  poseView(wm, dt, k) {
    const g = wm.group, U = wm.model.userData, p = k.plantT != null ? Math.min(1, k.plantT / TM.plant) : this.act === 'plant' ? Math.min(1, this.plantT / TM.plant) : 0;   // k.plantT — закладывает тот, за кем смотрим
    wm.drawT = Math.min(1, (wm.drawT ?? 1) + dt / 0.35); const e = (1 - wm.drawT) ** 2;
    wm.pl = Math.max(0, Math.min(1, (wm.pl || 0) + (p > 0 ? 1 : -1) * dt / 0.3)); const pl = wm.pl * wm.pl * (3 - 2 * wm.pl);
    const mv = Math.min(1, k.moving / 0.6) * (1 - pl);
    const P = window.__c4p || C4_POSE;
    // закладка: бомба чуть ниже и ближе, клавиатурой к камере, правая кисть набирает код
    g.position.set(P[0] - 0.02 * pl + Math.sin(k.bob) * 0.007 * mv, P[1] - 0.22 * e + 0.018 * pl + Math.abs(Math.cos(k.bob)) * 0.006 * mv, P[2] + 0.03 * pl);
    g.rotation.set(P[3] + 0.28 * pl + 0.7 * e, P[4] + 0.1 * pl, P[5], 'XYZ');
    g.scale.setScalar(1);
    const n = p > 0 ? Math.min(7, Math.floor(p * 8)) : 0;
    if (n !== U.n) { U.n = n; U.lcd.draw(n); }
    const pressed = p > 0 && (p * 8) % 1 < 0.45 ? (n * 7 + 3) % U.keys.length : -1;
    U.keys.forEach((key, i) => { key.position.y = (U.ky ??= key.position.y) - (i === pressed ? 0.003 : 0); });
    wm.plant = pl; wm.press = p > 0 ? (n * 7 + 3) % U.keys.length : -1;   // для рук (viewarms.poseC4): кисть над клавиатурой
    U.led.material.color.setHex(((performance.now() / 500) | 0) % 2 ? 0xff2a1a : 0x400808);
    g.visible = k.alive;
  }

  // ---------- наблюдение после смерти: глазами союзника (specview.js); когда он гибнет — секунду со стороны, потом следующий ----------
  specList() {
    const me = this.ctx.me, mates = this.ents.filter(e => !e.isMe && e.alive && e.team === me.team);
    return mates.length ? mates : this.ents.filter(e => !e.isMe && e.alive);
  }
  specTo(e) { if (!e || !e.alive) return; this.spec = e; this.specHold = 0; }
  specNext(d = 1) { const L = this.specList(), i = L.indexOf(this.spec); if (L.length) this.specTo(L[i < 0 ? 0 : (i + d + L.length) % L.length]); }
  specUpdate(dt) {
    const c = this.ctx, s = this.spec;
    if (c.me.alive || !c.specOn()) { this.spec = null; return; }
    const L = this.specList();
    if (s?.alive && L.includes(s)) {   // откуда отъезжать, если его убьют
      this.specHold = 1.5; this.specPos.set(s.pos.x, s.pos.y + 1.62, s.pos.z); this.specYaw = s.yaw; this.specPitch = s.pitch || 0; return;
    }
    if (!s || !this.ents.includes(s) || s.alive || (this.specHold -= dt) <= 0) { if (L.length || !s) this.spec = L[0] || null; return; }
    const head = V(s.pos.x, s.pos.y + 0.9, s.pos.z), want = _v.set(Math.sin(s.yaw), 0, Math.cos(s.yaw)).multiplyScalar(2.1).add(head); want.y += 1.1;
    const dir = want.clone().sub(head), L0 = dir.length(); dir.divideScalar(L0);
    const h = c.world.raycast(head, dir, L0 + 0.3); if (h) want.copy(head).addScaledVector(dir, Math.max(0.3, h.distance - 0.3));
    const k = 1 - Math.exp(-dt * 6); this.specPos.lerp(want, k);
    const look = head.sub(this.specPos), d = Math.hypot(look.x, look.z); if (d < 0.4) return;
    const dy = Math.atan2(-look.x, -look.z) - this.specYaw; this.specYaw += Math.atan2(Math.sin(dy), Math.cos(dy)) * k; this.specPitch += (Math.atan2(look.y, d) - this.specPitch) * k;
  }
  specCam(rig, camera) {
    if (!this.spec) return false;
    rig.position.copy(this.specPos); camera.position.set(0, 0, 0);
    camera.rotation.set(this.specPitch, this.specYaw, 0, 'YXZ'); camera.updateWorldMatrix(true, false);
    return true;
  }

  // ---------- HUD ----------
  hudTick() {
    const c = this.ctx, me = c.me, hud = c.hud;
    let ta = 0, ca = 0; for (const e of this.ents) if (e.alive) { if (e.team === 'T') ta++; else ca++; }
    const time = this.phase === 'freeze' ? this.t : this.phase === 'live' ? this.t : this.phase === 'planted' || this.phase === 'lobby' ? -1 : this.phase === 'warm' ? this.t : 0;
    hud.roundTop({ ct: this.score.CT, t: this.score.T, ctAlive: ca, tAlive: ta, time: time < 0 ? '' : mmss(time), bomb: this.bombState === 'planted', freeze: this.phase === 'freeze', my: me.team, round: this.round, note: this.topNote() });
    hud.setArmor(me.armor, me.helmet, me.kit);
    // полоса действия — своя или того, за кем смотрим
    const s = me.alive ? null : this.spec, pt = s?.alive ? (s.isBot ? (s.bm?.act === 'plant' && this.carrier === s ? s.plantT : 0) : c.specPlant?.() || 0) : 0, d = this.act === 'defuse' ? me : s?.alive && this.defuser === s ? s : null;
    if (this.act === 'plant' || pt > 0) hud.progress('Закладка бомбы…', (pt || this.plantT) / TM.plant);
    else if (d) hud.progress(d.kit ? 'Разминирование (набор сапёра)…' : 'Разминирование…', this.defT / (d.kit ? TM.kit : TM.defuse));
    else hud.progress(null);
    // значок бомбы у того, кто её несёт; на точке A/B мигает — здесь можно закладывать
    hud.carry(me.alive && this.carrier === me && this.bombState === 'carried' ? (this.phase === 'live' && this.siteAt(me.pos) ? 2 : 1) : 0);
    // убийства за раунд: запомнить, сколько было в начале
    const rk = (this.match || 0) * 100 + this.round; if (rk !== this.k0rk) { this.k0rk = rk; for (const e of this.ents) e.k0 = e.kills || 0; }
    // наблюдение
    hud.spec(s ? {
      e: s, id: c.specId?.(), hp: Math.max(0, Math.round(s.hp)), armor: Math.round(s.armor || 0), helm: !!s.helmet, kit: !!s.kit, kills: (s.kills || 0) - (s.k0 ?? s.kills ?? 0),
      mates: this.ents.filter(e => e.team === s.team).sort((a, b) => (a.isMe ? -1 : 0) - (b.isMe ? -1 : 0)), ct: this.ents.filter(e => e.team === 'CT'), t: this.ents.filter(e => e.team === 'T'),
      score: this.score, time: this.bombState === 'planted' ? 'C4' : time < 0 ? '' : mmss(time), hot: this.bombState === 'planted', round: this.round, max: WIN * 2 - 1, carrier: this.bombState === 'carried' ? this.carrier : null,
    } : null);
  }
  topNote() { return ''; }   // надпись под счётом (сетевой матч: ожидание, разминка)
  board(show) {
    const c = this.ctx, me = c.me;
    if (!show) { c.hud.teamBoard(false); return; }
    const rows = this.ents.map(e => ({ name: e.name, team: e.team, kills: e.kills || 0, deaths: e.deaths || 0, money: e.team === me.team ? e.money : null, alive: e.alive, me: e.isMe, bomb: e === this.carrier && e.team === me.team }));
    c.hud.teamBoard(true, rows, { T: this.score.T, CT: this.score.CT, round: this.round, my: me.team, note: this.topNote() });
  }

  // ================= мозг ботов =================
  navIn(box) {
    const key = box.join(','); if (this.navCache[key]) return this.navCache[key];
    const nav = this.ctx.world.nav, L = nav ? nav.nodes.filter(n => inBox(n.p, box)).map(n => n.p) : [];
    return (this.navCache[key] = L);
  }
  navNear(p, r0, r1) { const nav = this.ctx.world.nav; return nav ? nav.nodes.filter(n => { const d = Math.hypot(n.x - p.x, n.z - p.z); return d >= r0 && d <= r1 && Math.abs(n.y - p.y) < 3; }).map(n => n.p) : []; }
  // план на раунд. Террористы: рывок на точку, заход с двух сторон, «разойтись по карте и зайти вместе» или обман —
  // шумят у одной точки, а идут на другую. Спецназ: каждый раз другая расстановка, кто-то выходит вперёд посмотреть
  planBots() {
    const c = this.ctx, M = this.meta, W = (o) => { let r = Math.random() * Object.values(o).reduce((a, b) => a + b, 0); for (const k in o) if ((r -= o[k]) <= 0) return k; return Object.keys(o)[0]; };
    const ts = shuffle(c.bots.filter(b => b.team === 'T')), cts = shuffle(c.bots.filter(b => b.team === 'CT'));
    // одну и ту же точку много раундов подряд не берут
    const P = this.past ||= []; if (P.length > 1 && P[0] === this.tSite && P[1] === this.tSite && Math.random() < 0.75) this.tSite = this.tSite === 'A' ? 'B' : 'A';
    P.unshift(this.tSite); P.length = Math.min(P.length, 2);
    const site = this.tSite, oth = site === 'A' ? 'B' : 'A', R = M.routes[site], n = ts.length;
    this.strat = W({ rush: 0.9, split: 1.3, spread: 1.6, fake: n > 2 ? 0.8 : 0 });
    this.execT = { rush: 0, split: 16, spread: 20 + Math.random() * 24, fake: 24 + Math.random() * 12 }[this.strat]; this.exec = this.strat === 'rush'; this.tLost = 0;
    const main = (Math.random() * R.length) | 0;
    ts.forEach((b, i) => {
      let s = site, v = this.strat === 'rush' ? main : this.strat === 'split' ? i % R.length : (Math.random() * R.length) | 0;
      if (this.strat === 'fake' && i < Math.max(1, n * 0.3 | 0) && this.carrier !== b) s = oth;
      if (this.strat === 'spread' && i % 3 === 1 && this.carrier !== b) s = oth;
      const r = M.routes[s], q = r[v % r.length];
      b.bm = { stage: 'via', home: s, via: this.near(q[0], q[1], 4), slow: this.carrier === b ? 2.2 : Math.random() * 1.4, lag: Math.random() * 2.5 };
    });
    // спецназ: сколько на A, B и в середине; бывает, что на точке стоит почти вся команда
    const k = cts.length, form = W({ even: 3, stackA: 0.7, stackB: 0.7, mid: 0.9 }), L = [];
    for (let i = 0; i < k; i++) L.push(form === 'even' ? ['A', 'B', i < 3 && Math.random() < 0.6 ? 'mid' : 'A', 'B', 'A'][i % 5] : form === 'mid' ? ['mid', 'A', 'B', 'mid', 'A'][i % 5] : [form[5], form[5], form[5] === 'A' ? 'B' : 'A', form[5], 'mid'][i % 5]);
    cts.forEach((b, i) => {
      const s = L[i]; b.bm = { site: s, anchor: s !== 'mid' && !cts.some((o, j) => j < i && o.bm.site === s && o.bm.anchor), moveT: 14 + Math.random() * 16, lag: 0.5 + Math.random() * 2.5 };
      b.bm.hold = this.holdOf(s, b);
      // выйти вперёд: занять проход пораньше, потом вернуться на точку
      if (!b.bm.anchor && Math.random() < 0.15 + b.aggr * 0.35) { const r = pick(M.routes[s === 'mid' ? pick(['A', 'B']) : s]); b.bm.push = { p: this.near(r[0], r[1], 5), until: 10 + Math.random() * 14 }; }
    });
  }
  // случайная точка сетки рядом с заданным местом: не всем в один пиксель
  near(x, z, r) { const g = this.ground(x, z), L = this.navNear(g, 0, r); return (L.length ? pick(L) : g).clone(); }
  // позиции обороны точки: заданные для карты и найденные самим — угол, откуда виден вход
  spotsOf(site) {
    const key = 'sp' + site; if (this.navCache[key]) return this.navCache[key];
    const M = this.meta, nav = this.ctx.world.nav, L = (M.hold[site] || []).map((h) => ({ pos: this.ground(h[0], h[1]), look: V(h[2], 1.4, h[3]), w: 0.5 }));
    if (nav) {
      const c = site === 'mid' ? M.hold.mid[0] : M.sites[site].c, E = site === 'mid' ? M.hold.mid.map((h) => [h[2], h[3]]) : M.entries[site], a = V(), b = V(), cen = this.ground(c[0], c[1]);
      for (const p of shuffle(this.navNear(cen, 2, site === 'mid' ? 9 : 15))) {
        if (L.length > 15) break;
        const n = nav.nodes.find((q) => q.p === p); nav.sight(n); if (n.near < 2 || n.near > 8 || L.some((q) => q.pos.distanceTo(p) < 2.2)) continue;
        for (const e of shuffle(E.slice())) { const g = this.ground(e[0], e[1]), d = g.distanceTo(p); if (d < 6 || d > 30 || !this.ctx.world.visible(a.set(p.x, p.y + 1.5, p.z), b.set(g.x, g.y + 1.3, g.z))) continue; L.push({ pos: p.clone(), look: V(g.x, g.y + 1.4, g.z), w: 0 }); break; }
      }
    }
    return (this.navCache[key] = L);
  }
  // свободная позиция: не там, где уже стоит свой, и не та же, что в прошлый раз
  holdOf(site, b) {
    const L = this.spotsOf(site), mates = this.ctx.bots.filter((o) => o !== b && o.team === 'CT' && o.alive && o.bm?.hold), last = b.lastHold; let best = L[0], bs = -1e9;
    for (const q of L) {
      let s = Math.random() * 1.6 + q.w; for (const m of mates) { const d = m.bm.hold.pos.distanceTo(q.pos); if (d < 5) s -= 2.5 - d * 0.4; else if (m.bm.site === site && m.bm.hold.look.distanceTo(q.look) < 1) s -= 0.5; }
      if (last && last.distanceTo(q.pos) < 3) s -= 1.3;
      if (s > bs) { bs = s; best = q; }
    }
    b.lastHold = best.pos; return best;
  }
  // места на точке и вокруг неё, разнесённые между своими; need — обязательно видеть эту точку
  spread(b, c, r0, r1, key, need) {
    const L = shuffle(this.navNear(c, r0, r1).slice()), M = this.ctx.bots.filter((o) => o !== b && o.alive && o.team === b.team && o.bm?.[key]), nav = this.ctx.world.nav, a = V(), t = need && V(need.x, need.y + 0.4, need.z); let best = null, bs = -1e9, n = 0;
    for (const p of L) {
      if (++n > 24) break; let s = Math.random();
      for (const m of M) { const d = m.bm[key].distanceTo(p); if (d < 5) s -= 1.5 - d * 0.25; }
      const q = nav.nodes.find((x) => x.p === p); nav.sight(q); if (q.near > 1 && q.near < 8) s += 0.6;
      if (t && !this.ctx.world.visible(a.set(p.x, p.y + 1.5, p.z), t)) s -= 2;
      if (s > bs) { bs = s; best = p; }
    }
    return (best || c).clone();
  }
  lookTo(site, b) { const E = this.meta.entries[site]; b.eN = ((b.eN ?? ((Math.random() * 9) | 0)) + 1); const e = E[b.eN % E.length]; return this.ground(e[0], e[1]).setY(1.4); }
  // идти к точке по сетке навигации; null — уже на месте
  go(b, p, walk) {
    const B = b.bm, d = Math.hypot(p.x - b.pos.x, p.z - b.pos.z);
    if (B.at && B.at.distanceToSquared(p) < 0.04 && d < 1.5) return null;   // пришёл: шаг в сторону на позиции — не повод идти заново
    if (!b.goal || b.goal.distanceToSquared(p) > 0.04) b.goTo(p, { fresh: true });
    const wp = b.steer(); if (wp) { B.at = null; return { move: wp, walk }; }
    if (d < 1.6) { B.at = p.clone(); return null; }
    b.goTo(p, { fresh: true }); const q = b.steer(); if (q) return { move: q, walk }; B.at = p.clone(); return null;
  }
  botPlan(b, dt) {
    if (!this.active || !b.team) return null;
    if (this.phase === 'freeze') return { frozen: true };
    if (this.phase === 'end' || this.phase === 'over') return b.target ? null : { look: null };
    const B = b.bm || (b.bm = { stage: 'site', site: 'mid', lag: 1, moveT: 15 }); this.dtB = dt;
    // закладка: прерывается, если появился противник, а до конца ещё далеко
    if (B.act === 'plant') {
      if (this.carrier !== b || this.phase !== 'live') B.act = null;
      else if (b.target && b.target.alive && b.plantT < TM.plant - 0.8) { B.act = null; b.plantT = 0; }
      else {
        const k = Math.floor(b.plantT / 0.42); b.plantT += dt;
        if (Math.floor(b.plantT / 0.42) !== k) this.ctx.audio.c4('key', b.pos, this.ctx.listener());
        if (b.plantT >= TM.plant) { this.plant(b); B.act = null; } else return { busy: true, look: V(b.pos.x - Math.sin(b.yaw), 0, b.pos.z - Math.cos(b.yaw)) };
      }
    }
    if (B.act === 'defuse') {
      const need = b.kit ? TM.kit : TM.defuse;
      if (this.bombState !== 'planted' || (this.defuser && this.defuser !== b) || !this.nearBomb(b)) { B.act = null; if (this.defuser === b) { this.defuser = null; this.defT = 0; } }
      else if ((b.target && b.target.alive && need - this.defT > 1.2) || need - this.defT > this.bombT + 0.05) { B.act = null; this.defuser = null; this.defT = 0; }   // бой или уже не успеть
      else {
        this.defuser = b; this.defT += dt;
        if (this.defT >= need) { this.defuse(b); B.act = null; return null; }
        return { busy: true, look: this.bombPos };
      }
    }
    const run = this.escape(b, B);   // бомба вот-вот взорвётся — уходить (даже в бою)
    if (run) return run;
    if (b.target && b.target.alive) {
      // спецназ сообщает своим, где видел террористов — остальные подтягиваются к этой точке
      if (b.team === 'CT' && this.phase === 'live') { const s = this.siteNear(b.target.pos, 22); if (s && (!this.call || (s !== this.call && this.t < this.callT - 12))) { this.call = s; this.callT = this.t; for (const o of this.ctx.bots) if (o.bm) { o.bm.rotated = false; o.bm.rotT = null; } } }
      return null;   // бой — в bots.js
    }
    return b.team === 'T' ? this.planT(b, B) : this.planCT(b, B);
  }
  // кто не разминирует (или уже не успеет) — уходит из радиуса взрыва (насмерть ближе ~23 м)
  escape(b, B) {
    if (this.bombState !== 'planted' || B.act === 'defuse') { B.flee = null; return null; }
    const bp = this.bombPos, d = Math.hypot(b.pos.x - bp.x, b.pos.z - bp.z);
    let must;
    if (b.team === 'T') must = this.bombT < 11;
    else {
      const def = this.defuser, left = def ? (def.kit ? TM.kit : TM.defuse) - this.defT : Infinity;
      must = left > this.bombT && this.bombT < (b.kit ? TM.kit : TM.defuse) + d / 4 + 0.6;
    }
    if (!must || d > 34) { B.flee = null; return null; }
    if (!B.flee) {
      const nav = this.ctx.world.nav; let best = null, bd = Infinity;
      if (nav) for (const n of nav.nodes) {
        const dn = Math.hypot(n.x - bp.x, n.z - bp.z); if (dn < 36 || dn > 60) continue;
        const db = Math.hypot(n.x - b.pos.x, n.z - b.pos.z); if (db < bd) { bd = db; best = n.p; }
      }
      B.flee = best ? best.clone() : this.ground(...this.meta.spawns[b.team][0]);
    }
    const m = this.go(b, B.flee);
    return m ? { ...m, flee: true, urgent: true } : null;
  }
  // на сколько террористов живых больше
  lead() { let d = 0; for (const e of this.ents) if (e.alive) d += e.team === 'T' ? 1 : -1; return d; }
  planT(b, B) {
    const M = this.meta, el = TM.round - this.t, me = this.ctx.me;
    if (this.bombState === 'planted') {
      // после закладки — держать подходы к бомбе с разных сторон, иногда менять место
      if (!B.post || ((B.postT -= this.dtB) < 0 && !b.mem)) { B.post = this.spread(b, this.bombPos, 4, 16, 'post', this.bombPos); B.postT = 9 + Math.random() * 12; B.plook = this.lookTo(this.site, b); }
      const near = b.pos.distanceTo(B.post) < 8 && b.pos.distanceTo(this.bombPos) < 20, m = this.go(b, B.post, near); if (m) return { ...m, urgent: !near };
      // слышно, что разминируют, — идти мешать
      if (this.defuser && this.defT > 0.6 && !this.ctx.world.visible(V(b.pos.x, b.pos.y + 1.5, b.pos.z), V(this.bombPos.x, this.bombPos.y + 0.9, this.bombPos.z))) { B.post = this.spread(b, this.bombPos, 2, 8, 'post', this.bombPos); b.mem = null; }
      return { look: B.plook };
    }
    if (this.bombState === 'dropped') {
      // ближайший к бомбе бот идёт её подобрать, остальные прикрывают
      if (!this.fetcher || !this.fetcher.alive || this.fetcher.team !== 'T') {
        let best = null, bd = Infinity;
        for (const e of this.ctx.bots) if (e.alive && e.team === 'T') { const d = e.pos.distanceTo(this.bombPos); if (d < bd) { bd = d; best = e; } }
        this.fetcher = best;
      }
      if (this.fetcher === b) return this.go(b, this.bombPos) || { move: this.bombPos, look: this.bombPos };
    }
    // бомба у игрока: идёт он к другой точке — команда за ним
    if (this.carrier === me && me.alive) { const s = this.siteNear(me.pos, 20); if (s && s !== this.tSite) { this.tSite = s; this.exec = true; for (const o of this.ctx.bots) if (o.team === 'T' && o.bm) { o.bm.stage = 'site'; o.bm.spot = null; } } }
    // пора заходить: по времени, когда собрались, или если уже завязался бой у точки
    if (!this.exec) {
      const grp = this.ctx.bots.filter((o) => o.alive && o.team === 'T' && o.bm?.home === this.tSite), ready = grp.filter((o) => o.bm.stage !== 'via').length;
      if ((el > this.execT && ready >= grp.length * 0.6) || el > this.execT + 14 || this.t < 58 || this.lead() > 1) { this.exec = true; this.execAt = this.t; }
    }
    // потеряли двоих, а до точки не дошли — попробовать другую
    if (this.tLost >= 2 && !this.flip && this.t > 50 && this.carrier?.isBot && !this.siteNear(this.carrier.pos, 15)) { this.flip = true; if (Math.random() < 0.55) { this.tSite = this.tSite === 'A' ? 'B' : 'A'; for (const o of this.ctx.bots) if (o.team === 'T' && o.bm) { o.bm.stage = 'site'; o.bm.spot = null; o.bm.plantSpot = null; } } }
    if (B.stage === 'via') {
      if (el < B.slow) return { look: null };   // выходят с базы не строем
      const m = this.go(b, B.via, !this.exec && el > 9 && b.pos.distanceTo(B.via) < 9); if (m) return m;
      B.stage = 'wait'; B.look = this.lookTo(B.home, b); B.repo = 6 + Math.random() * 7;
      if (this.strat !== 'rush' && Math.random() < 0.7) b.nadeAt = { p: B.look.clone().setY(0), ids: ['flash', 'smoke', 'molotov', 'incendiary', 'he'] };
    }
    if (B.stage === 'wait') {
      if (!this.exec) {
        // ждёт своих у прохода: держит угол, изредка меняет место
        if ((B.repo -= this.dtB) < 0) { B.repo = 7 + Math.random() * 8; B.via = this.spread(b, B.via, 2, 7, 'via'); B.look = this.lookTo(B.home, b); }
        return this.go(b, B.via, true) || { look: B.look };
      }
      if ((B.lag -= this.dtB) > (this.carrier === b ? -1.5 : 0)) return { look: B.look };
      B.stage = 'site';
    }
    const S = M.sites[this.tSite], low = this.t < 42;
    if (this.carrier === b) {
      if (!B.plantSpot) { const q = pick(S.plant); B.plantSpot = this.ground(q[0], q[1]); }
      const m = this.go(b, B.plantSpot); if (m && b.pos.distanceTo(B.plantSpot) > 0.7) return { ...m, urgent: low };
      if (this.siteAt(b.pos) && b.onGround) { if (b.mem && !low && b.focus(performance.now() / 1000)) return { look: b.mem.p }; B.act = 'plant'; b.plantT = 0; return { busy: true }; }
      B.plantSpot = null; return m || { look: null };
    }
    if (!B.spot) { B.spot = this.spread(b, this.ground(...S.c), 0, 11, 'spot'); B.look = this.lookTo(this.tSite, b); B.repo = 10 + Math.random() * 8; }
    const m = this.go(b, B.spot, b.pos.distanceTo(B.spot) < 7 && !low); if (m) return m;
    if ((B.repo -= this.dtB) < 0) B.spot = null;
    return { look: B.look };
  }
  planCT(b, B) {
    const el = TM.round - this.t;
    if (this.bombState === 'planted') {
      // самый близкий к бомбе разминирует, остальные прикрывают
      let best = null, bd = Infinity, n = 0;
      for (const e of this.ctx.bots) if (e.alive && e.team === 'CT') { n++; const d = e.pos.distanceTo(this.bombPos); if (d < bd) { bd = d; best = e; } }
      const d = b.pos.distanceTo(this.bombPos), need = b.kit ? TM.kit : TM.defuse;
      // подтягиваются вместе: первый ждёт у точки отставших, пока есть время
      if (!B.in && d < 19 && d > 7) { const late = this.ctx.bots.some((o) => o !== b && o.alive && o.team === 'CT' && !o.bm?.in && o.pos.distanceTo(this.bombPos) > 21 && o.pos.distanceTo(this.bombPos) < 55); B.wait = (B.wait ?? 6) - this.dtB; if (late && n > 1 && B.wait > 0 && this.bombT > need + 11) { if (!b.nadeAt && !B.naded) { B.naded = true; b.nadeAt = { p: this.bombPos.clone(), ids: ['flash', 'he', 'smoke'] }; } return { look: this.bombPos }; } B.in = true; }
      const rush = this.bombT < need + 9;
      if (best === b && (!this.defuser || this.defuser === b)) {
        const m = this.go(b, this.bombPos, !rush && d < 9);
        if (!this.nearBomb(b)) return { ...(m || { move: this.bombPos }), urgent: rush };
        // сначала проверить, что рядом никого, потом разминировать
        if (!rush && b.mem && performance.now() / 1000 - b.mem.t < 2.5) return { look: b.mem.p };
        B.act = 'defuse'; return { busy: true, look: this.bombPos };
      }
      if (!B.cover || ((B.covT -= this.dtB) < 0)) { B.cover = this.spread(b, this.bombPos, 3, 11, 'cover'); B.covT = 6 + Math.random() * 7; B.clook = this.lookTo(this.site, b); }
      return this.go(b, B.cover, d < 9) || { look: B.clook };
    }
    // союзник видел террористов у точки — часть команды переходит туда (один остаётся на своей)
    if (this.call && B.site !== this.call && !B.rotated) {
      B.rotT = (B.rotT ?? B.lag + (B.anchor ? 6 : 0)) - this.dtB;
      if (B.rotT < 0) { B.rotated = true; B.push = null; if (!B.anchor || Math.random() < 0.5) { B.site = this.call; B.hold = this.holdOf(this.call, b); } }
    }
    // выход вперёд
    if (B.push) { if (el > B.push.until || b.hp < 60) B.push = null; else return this.go(b, B.push.p, el > 8 && b.pos.distanceTo(B.push.p) < 8) || { look: null }; }
    // время от времени меняет позицию: её уже могли запомнить
    if ((B.moveT -= this.dtB) < 0 && !b.mem && el > 8) { B.moveT = 13 + Math.random() * 18; if (!B.anchor && !this.call && Math.random() < 0.3) B.site = pick(['A', 'B', 'mid']); B.hold = this.holdOf(B.site, b); }
    if (!B.hold) { B.site ||= 'mid'; B.hold = this.holdOf(B.site, b); }
    return this.go(b, B.hold.pos, b.pos.distanceTo(B.hold.pos) < 5 && el > 20) || { look: B.hold.look };
  }
}
