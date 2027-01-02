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
import { BuyMode, ECON, DEF_PISTOL } from './shop.js?v=202701020628';
import { teamBots } from './teampick.js?v=202701020628';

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
    this.defuser = null; this.defT = 0; this.plantT = 0; this.fetcher = null; this.noPick = null; this.call = null;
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
  planBots() {
    const c = this.ctx, M = this.meta;
    const ts = c.bots.filter(b => b.team === 'T'), cts = c.bots.filter(b => b.team === 'CT');
    const site = this.tSite, R = M.routes[site];
    ts.forEach((b, i) => {
      const via = R[(i + (Math.random() < 0.5 ? 1 : 0)) % R.length];
      const spots = this.navIn(M.sites[site].box);
      b.bm = { via: this.ground(via[0], via[1]), stage: 'via', spot: spots.length ? pick(spots).clone() : this.ground(...M.sites[site].c) };
    });
    const order = shuffle(['A', 'B']).concat(['mid']).concat(shuffle(['A', 'B', 'A', 'B', 'A', 'B', 'mid']));
    const used = { A: 0, B: 0, mid: 0 };
    cts.forEach((b, i) => { const s = order[i % order.length]; b.bm = { hold: this.holdOf(s, used[s]++), site: s }; });
  }
  holdOf(site, i) {
    const H = this.meta.hold[site], h = H[i % H.length];
    return { pos: this.ground(h[0] + (Math.random() - 0.5) * 0.8, h[1] + (Math.random() - 0.5) * 0.8), look: V(h[2], 1.4, h[3]) };
  }
  // идти к точке по сетке навигации; null — уже на месте
  go(b, p, walk) {
    if (!b.goal || b.goal.distanceToSquared(p) > 0.04) b.goTo(p);
    if (b.stuckT > 1.6) { b.goTo(p); b.stuckT = 0; }
    const wp = b.steer();
    return wp ? { move: wp, walk } : null;
  }
  botPlan(b, dt) {
    if (!this.active || !b.team) return null;
    if (this.phase === 'freeze') return { frozen: true };
    if (this.phase === 'end' || this.phase === 'over') return b.target ? null : { look: null };
    const B = b.bm || (b.bm = {});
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
      if (b.team === 'CT' && this.phase === 'live' && !this.call) this.call = this.siteNear(b.target.pos, 22);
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
    return m ? { ...m, flee: true } : null;
  }
  planT(b, B) {
    const M = this.meta;
    if (this.bombState === 'planted') {
      // после закладки — держать подходы к бомбе
      if (!B.post) {
        const eye = V(), bp = _w.copy(this.bombPos).setY(this.bombPos.y + 0.4);
        const L = shuffle(this.navNear(this.bombPos, 4, 13));
        const p = L.find(q => this.ctx.world.visible(eye.set(q.x, q.y + 1.5, q.z), bp)) || L[0] || this.bombPos;
        const en = M.entries[this.site]; const e = pick(en);
        B.post = { pos: p.clone(), look: V(e[0], 1.4, e[1]) };
      }
      return this.go(b, B.post.pos) || { look: B.post.look };
    }
    if (this.bombState === 'dropped') {
      // ближайший к бомбе бот идёт её подобрать
      if (!this.fetcher || !this.fetcher.alive || this.fetcher.team !== 'T') {
        let best = null, bd = Infinity;
        for (const e of this.ctx.bots) if (e.alive && e.team === 'T') { const d = e.pos.distanceTo(this.bombPos); if (d < bd) { bd = d; best = e; } }
        this.fetcher = best;
      }
      if (this.fetcher === b) return this.go(b, this.bombPos) || { look: this.bombPos };
    }
    // к точке: через свой проход, потом на место (носитель — к месту закладки)
    if (B.stage === 'via' && B.via) { const m = this.go(b, B.via); if (m) return m; B.stage = 'site'; }
    if (this.carrier === b) {
      if (!B.plantSpot) { const S = M.sites[this.tSite]; const q = pick(S.plant); B.plantSpot = this.ground(q[0], q[1]); }
      const m = this.go(b, B.plantSpot); if (m && b.pos.distanceTo(B.plantSpot) > 0.7) return m;
      if (this.siteAt(b.pos) && b.onGround) { B.act = 'plant'; b.plantT = 0; return { busy: true }; }
      B.plantSpot = null; return m;
    }
    if (!B.spot) B.spot = this.ground(...M.sites[this.tSite].c);
    if (!B.look) { const e = pick(M.entries[this.tSite]); B.look = V(e[0], 1.4, e[1]); }
    return this.go(b, B.spot) || { look: B.look };
  }
  planCT(b, B) {
    if (this.bombState === 'planted') {
      // самый близкий к бомбе разминирует, остальные прикрывают
      let best = null, bd = Infinity;
      for (const e of this.ctx.bots) if (e.alive && e.team === 'CT') { const d = e.pos.distanceTo(this.bombPos); if (d < bd) { bd = d; best = e; } }
      if (best === b && (!this.defuser || this.defuser === b)) {
        const m = this.go(b, this.bombPos);
        if (!this.nearBomb(b)) return m || { move: this.bombPos };
        B.act = 'defuse'; return { busy: true, look: this.bombPos };
      }
      if (!B.cover) { const L = this.navNear(this.bombPos, 3, 9); B.cover = (L.length ? pick(L) : this.bombPos).clone(); }
      return this.go(b, B.cover) || { look: this.bombPos };
    }
    // своя позиция; если союзник видел террористов у точки — перейти туда
    if (this.call && B.site !== this.call && !B.rotated) { B.rotated = true; B.site = this.call; B.hold = this.holdOf(this.call, (Math.random() * 4) | 0); }
    if (!B.hold) B.hold = this.holdOf('mid', 0);
    return this.go(b, B.hold.pos) || { look: B.hold.look };
  }
}
