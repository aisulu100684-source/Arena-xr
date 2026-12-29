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
// Разметка карты (точки, базы, зоны закупки, позиции и маршруты ботов) — в world.meta (см. maps/caravan.js).
import * as THREE from 'three';
import { WEAPONS, PISTOLS, wdef } from './weapons.js?v=202612291646';
import { randomSkin } from './skins.js?v=202612291646';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _v = V(), _w = V(), DOWN = V(0, -1, 0);
const pick = (a) => a[(Math.random() * a.length) | 0];
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const inBox = (p, b) => !!b && p.x >= b[0] && p.x <= b[2] && p.z >= b[1] && p.z <= b[3];
const mmss = (t) => { t = Math.max(0, Math.ceil(t)); return `${(t / 60) | 0}:${String(t % 60).padStart(2, '0')}`; };

export const ECON = { start: 800, max: 16000, win: 3250, winObj: 3500, lossBase: 1400, lossStep: 500, lossMax: 4, lossStart: 1, plant: 300, defuse: 300, plantedLoss: 600 };
const KILL_REWARD = { knife: 1500, shotgun: 900, smg: 600, sniper: 100 };   // остальное оружие — $300
export const killReward = (w) => KILL_REWARD[w] ?? 300;
const TM = { freeze: 10, buy: 20, round: 115, bomb: 40, end: 6, over: 10, plant: 3.2, defuse: 10, kit: 5 };
const WIN = 7, HALF = 6;
const DEF_PISTOL = { T: 'm1911', CT: 'usp' };
const TEAM_NAME = { T: 'Террористы', CT: 'Спецназ' };

// магазин (как меню закупки CS2): kind — куда идёт покупка; team — только для этой команды
export const SHOP = [
  { cat: 'Пистолеты', items: [{ id: 'p-def', kind: 'pistol', price: 200 }, { id: 'deagle', kind: 'pistol', model: 'deagle', price: 700 }] },
  { cat: 'Пистолет-пулемёт', items: [{ id: 'smg', kind: 'primary', price: 1500 }] },
  { cat: 'Тяжёлое', items: [{ id: 'shotgun', kind: 'primary', price: 1050 }] },
  { cat: 'Винтовки', items: [{ id: 'ak', kind: 'primary', price: 2700, team: 'T' }, { id: 'm4', kind: 'primary', price: 2900, team: 'CT' }, { id: 'sniper', kind: 'primary', price: 4750 }] },
  { cat: 'Снаряжение', items: [{ id: 'vest', kind: 'gear', price: 650, name: 'Бронежилет' }, { id: 'vesthelm', kind: 'gear', price: 1000, name: 'Бронежилет и шлем' }, { id: 'kit', kind: 'gear', price: 400, team: 'CT', name: 'Набор сапёра' }] },
];
const ITEMS = Object.fromEntries(SHOP.flatMap(c => c.items).map(i => [i.id, i]));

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
export class BombMode {
  // ctx: { scene, world, fx, audio, hud, player, me, bots, camera, W, settings, addBot(i, team, friend, diff), clearBots(),
  //        spawnMe(p, yaw), equipId(id, silent), curId(), setModePistol(model), refillAmmo(), resetScore(), listener(),
  //        unlock(), relock(), shake(k), isTouch }
  constructor(ctx) {
    this.ctx = ctx; this.active = false; this.ents = []; this.phase = 'off';
    this.bombPos = V(); this.specPos = V(); this.specYaw = 0; this.specPitch = 0;
    this.buyOpen = false; this.lockMove = false; this.plantT = 0; this.defT = 0;
    this.att = { name: 'Бомба', weaponId: 'c4', alive: false, pos: this.bombPos, cfg: {} };   // «убийца» при взрыве
  }
  get meta() { return this.ctx.world.meta; }
  get frozen() { return this.active && this.phase === 'freeze'; }
  get carrierMe() { return this.active && this.carrier === this.ctx.me; }

  // ---------- запуск / остановка ----------
  start({ team, n, diff, vr }) {
    const c = this.ctx, me = c.me;
    this.active = true; this.vr = !!vr;
    const my = team === 'T' || team === 'CT' ? team : (Math.random() < 0.5 ? 'T' : 'CT'), other = my === 'T' ? 'CT' : 'T';
    const nMine = Math.floor(n / 2), nOther = n - nMine;
    me.team = my;
    c.clearBots();
    let i = 0;
    for (let k = 0; k < nMine; k++) c.addBot(i++, my, true, diff);
    for (let k = 0; k < nOther; k++) c.addBot(i++, other, false, diff);
    this.ents = [me, ...c.bots];
    if (!this.obj) {
      this.obj = { c4: buildC4(), marker: markerSprite() };
      this.obj.c4.scale.setScalar(1.15); this.obj.c4.visible = false;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff2a1a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, map: c.fx.flashMat.map }));
      glow.scale.setScalar(0.25); glow.position.set(0.05, 0.08, -0.03); glow.visible = false; this.obj.c4.add(glow); this.obj.glow = glow;
    }
    c.scene.add(this.obj.c4, this.obj.marker);
    this.navCache = {};
    c.hud.bombMode(true);
    this.startMatch();
  }
  stop() {
    if (!this.active) return;
    const c = this.ctx;
    this.active = false; this.phase = 'off';
    this.closeBuy(true); this.carrier = null; this.bombState = null;
    if (this.obj) { this.obj.c4.removeFromParent(); this.obj.marker.removeFromParent(); this.obj.c4.visible = false; }
    c.hud.bombMode(false); c.hud.progress(null);
    for (const e of this.ents) { e.team = null; e.bm = null; }
    this.ents = []; this.lockMove = false;
    c.setModePistol(null);
  }

  // ---------- матч и раунды ----------
  startMatch() {
    this.score = { T: 0, CT: 0 }; this.round = 0; this.lossLv = { T: ECON.lossStart, CT: ECON.lossStart };
    for (const e of this.ents) { this.resetEnt(e); e.money = ECON.start; e.kills = 0; e.deaths = 0; }
    this.ctx.resetScore();
    this.newRound();
  }
  resetEnt(e) { e.inv = { primary: null, pistol: DEF_PISTOL[e.team] }; e.armor = 0; e.helmet = false; e.kit = false; }
  swapSides() {
    const c = this.ctx;
    for (const e of this.ents) {
      e.team = e.team === 'T' ? 'CT' : 'T'; this.resetEnt(e); e.money = ECON.start;
      if (e.isBot) e.avatar.setTeamLook(e.team === 'T' ? 'teamT' : 'teamCT', e.team === 'T' ? '#ffc27a' : '#8cc8ff');
    }
    [this.score.T, this.score.CT] = [this.score.CT, this.score.T];
    this.lossLv = { T: ECON.lossStart, CT: ECON.lossStart };
    c.hud.message(`Смена сторон! Теперь вы за ${c.me.team === 'T' ? 'террористов' : 'спецназ'}`, 4);
  }
  newRound() {
    const c = this.ctx, me = c.me;
    if (this.round === HALF) this.swapSides();
    else for (const e of this.ents) if (!e.alive && this.round > 0) this.resetEnt(e);   // погибшие теряют оружие и броню
    this.round++;
    this.closeBuy();
    // по местам: каждый на свою базу
    const sp = { T: shuffle(this.meta.spawns.T.slice()), CT: shuffle(this.meta.spawns.CT.slice()) };
    for (const e of this.ents) {
      const [x, z] = sp[e.team].pop() || this.meta.spawns[e.team][0];
      const p = this.ground(x, z), yaw = this.meta.yaw[e.team] + (Math.random() - 0.5) * 0.25;
      if (e.isMe) c.spawnMe(p, yaw); else { e.spawnAt(p, yaw); e.bm = null; e.plantT = 0; }
    }
    // бомба — случайному террористу
    this.bombState = 'carried'; this.carrier = pick(this.ents.filter(e => e.team === 'T')); this.site = null;
    this.defuser = null; this.defT = 0; this.plantT = 0; this.fetcher = null; this.noPick = null; this.call = null;
    this.obj.c4.visible = false; this.obj.glow.visible = false; this.obj.marker.visible = false;
    this.phase = 'freeze'; this.t = TM.freeze; this.buyT = TM.freeze + TM.buy; this.bombT = 0;
    this.tSite = Math.random() < 0.5 ? 'A' : 'B';
    for (const b of c.bots) { this.botBuy(b); this.armBot(b); }
    if (this.vr) this.autoBuy(me);
    this.syncMe(me.inv.primary || 'pistol');
    this.planBots();
    this.spec = null;
    c.hud.banner(null);
    c.hud.message(`Раунд ${this.round} · ${me.team === 'T' ? 'вы за террористов' : 'вы за спецназ'}${this.carrier === me ? ' · бомба у вас (4)' : ''}`, 3.5);
    c.audio.tone(660, 0.15, 0.12); setTimeout(() => c.audio.tone(880, 0.15, 0.14), 140);
  }
  // своё оружие после покупки/появления: пистолет нужной модели, полные магазины, взять в руки
  syncMe(equip) {
    const c = this.ctx;
    c.setModePistol(c.me.inv.pistol);
    c.refillAmmo();
    if (equip) c.equipId(equip, true); else this.refreshSlots();
    c.hud.setMoney(c.me.money); c.hud.setArmor(c.me.armor, c.me.helmet, c.me.kit);
  }

  endRound(win, why) {
    const c = this.ctx, me = c.me, lose = win === 'T' ? 'CT' : 'T';
    this.phase = 'end'; this.t = TM.end;
    this.score[win]++;
    const winMoney = why === 'bomb' || why === 'defuse' ? ECON.winObj : ECON.win;
    const lv = this.lossLv[lose], lossMoney = ECON.lossBase + ECON.lossStep * Math.min(lv, ECON.lossMax);
    this.lossLv[lose] = Math.min(lv + 1, ECON.lossMax); this.lossLv[win] = Math.max(0, this.lossLv[win] - 1);
    const planted = this.bombState === 'planted' || this.bombState === 'exploded' || this.bombState === 'defused';
    for (const e of this.ents) {
      if (e.team === win) this.pay(e, winMoney, 'победа в раунде');
      else if (why === 'time' && e.team === 'T' && e.alive) this.pay(e, 0, 'выжили, но не заложили бомбу');
      else this.pay(e, lossMoney + (e.team === 'T' && planted ? ECON.plantedLoss : 0), planted && e.team === 'T' ? 'поражение (бомба заложена)' : 'поражение');
    }
    this.defuser = null; this.defT = 0; this.plantT = 0; this.lockMove = false;
    const sub = { elim: 'Все противники уничтожены', time: 'Время вышло — бомба не заложена', bomb: 'Бомба взорвалась', defuse: 'Бомба обезврежена' }[why];
    const mine = me.team === win;
    if (this.score[win] >= WIN) {
      this.phase = 'over'; this.t = TM.over;
      const my = this.score[me.team], their = this.score[me.team === 'T' ? 'CT' : 'T'];
      c.hud.banner(mine ? 'Победа в матче!' : 'Поражение в матче', `${TEAM_NAME[win]}: ${sub.toLowerCase()} · счёт ${my}:${their} · новый матч через ${TM.over} с`, mine ? 'win' : 'lose');
    } else c.hud.banner(win === 'T' ? 'Террористы победили' : 'Спецназ победил', sub + (this.round === HALF ? ' · дальше смена сторон' : ''), mine ? 'win' : 'lose');
    const f = mine ? [523, 659, 784] : [392, 330, 262];
    f.forEach((x, i) => setTimeout(() => c.audio.tone(x, 0.16, 0.22, null, null, 'triangle'), i * 160));
    this.closeBuy();
  }
  pay(e, amount, why) {
    e.money = Math.min(ECON.max, e.money + amount);
    if (e.isMe) { this.ctx.hud.setMoney(e.money); this.ctx.hud.moneyFlash(amount, why); }
  }

  // ---------- кадр ----------
  // inp: { use — E / кнопка «действие», fire — ЛКМ (с бомбой в руках — закладка) }
  update(dt, inp) {
    if (!this.active) return;
    const c = this.ctx;
    this.t -= dt; if (this.buyT > 0) this.buyT -= dt;
    if (this.phase === 'freeze' && this.t <= 0) {
      this.phase = 'live'; this.t = TM.round;
      c.hud.message('Вперёд!', 1.2); c.audio.tone(990, 0.16, 0.18, null, null, 'triangle');
    }
    if (this.bombState === 'planted') { this.bombT -= dt; this.beep(dt); if (this.bombT <= 0) this.explode(); }
    if ((this.phase === 'end' || this.phase === 'over') && this.t <= 0) { if (this.phase === 'over') this.startMatch(); else this.newRound(); return; }
    this.bombTick(dt);
    this.playerAct(dt, inp);
    this.checkEnd();
    if (this.buyOpen && !this.canBuy(c.me)) this.closeBuy(false);
    else if (this.buyOpen) this.renderBuy();
    this.specUpdate(dt);
    this.hudTick();
  }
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
    if (e.isMe) { c.hud.message('Вы подобрали бомбу (4)', 2); c.audio.tone(1200, 0.12, 0.05); this.refreshSlots(); }
    else if (c.me.team === 'T') c.hud.message(`${e.name} подобрал бомбу`, 2);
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
    this.bombPos.copy(p); this.bombState = 'dropped'; this.carrier = null;
    this.showC4(p, yaw + 0.6);
    this.noPick = { e, t: 1.5 };
    if (e.isMe) {
      if (c.W.c4) c.equipId(c.me.inv.primary || 'pistol');
      this.refreshSlots();
    }
    if (c.me.team === 'T' && this.phase !== 'end') c.hud.message(e.isMe ? 'Вы бросили бомбу' : 'Бомба упала!', 1.8);
  }
  onDeath(e) {
    if (!this.active) return;
    if (this.carrier === e) this.dropBomb(e, false);
    if (this.defuser === e) { this.defuser = null; this.defT = 0; }
    if (e.isMe) { this.plantT = 0; this.lockMove = false; this.closeBuy(); this.ctx.hud.progress(null); }
  }
  onKill(killer, victim, weapon) {
    if (!this.active || !killer?.team || !victim?.team || killer.team === victim.team) return;
    this.pay(killer, killReward(weapon), `убийство (${WEAPONS[weapon]?.melee ? 'нож' : WEAPONS[weapon]?.name || weapon})`);
  }
  plant(e) {
    const c = this.ctx, site = this.siteAt(e.pos);
    if (!site || this.carrier !== e || this.phase !== 'live') return;
    this.bombState = 'planted'; this.site = site; this.carrier = null; this.planter = e;
    this.bombPos.copy(e.pos);
    const g = c.world.raycast(_v.set(e.pos.x, e.pos.y + 0.6, e.pos.z), DOWN, 5); if (g) this.bombPos.y = g.point.y;
    this.showC4(this.bombPos, (e.isMe ? c.player.yaw : e.yaw) + Math.PI);
    this.bombT = TM.bomb; this.phase = 'planted'; this.beepT = 0; this.plantT = 0; if (e.isBot) e.plantT = 0;
    this.pay(e, ECON.plant, 'закладка бомбы');
    c.hud.message(`Бомба заложена на точке ${site}!`, 3);
    c.audio.tone(1500, 0.25, 0.1, this.bombPos, c.listener()); setTimeout(() => c.audio.tone(1500, 0.25, 0.1, this.bombPos, c.listener()), 160);
    if (e.isMe) { c.equipId(c.me.inv.primary || 'pistol'); this.lockMove = false; }
    this.refreshSlots();
    // боты спецназа: самый близкий идёт разминировать, остальные — прикрывать
    for (const b of c.bots) if (b.bm) { b.bm.post = null; b.bm.cover = null; }
  }
  defuse(e) {
    const c = this.ctx;
    this.bombState = 'defused'; this.defuser = null; this.defT = 0;
    this.obj.glow.visible = false; this.obj.c4.userData.lcd.draw(0);
    this.pay(e, ECON.defuse, 'разминирование');
    c.hud.message(e.isMe ? 'Вы обезвредили бомбу!' : `${e.name} обезвредил бомбу`, 2.5);
    c.audio.tone(700, 0.2, 0.15); setTimeout(() => c.audio.tone(500, 0.2, 0.25), 150);
    if (e.isMe) this.lockMove = false;
    if (this.phase === 'planted') this.endRound('CT', 'defuse');
  }
  explode() {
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
      if (dmg < 1) continue;
      const killed = e.isMe ? me.takeDamage(dmg, this.att, false, 'c4') : e.takeDamage(dmg, this.att, false, 'c4');
      if (killed && !e.isMe) c.hud.kill('C4', e.name, 'c4', false, false);
    }
    if (this.phase === 'planted') this.endRound('T', 'bomb');
  }
  // писк бомбы: сначала раз в секунду, к концу всё чаще; мигает красный огонёк
  beep(dt) {
    this.beepT -= dt; this.ledT = (this.ledT || 0) - dt;
    const led = this.obj.c4.userData.led, on = this.ledT > 0;
    led.material.color.setHex(on ? 0xff3020 : 0x400808); this.obj.glow.visible = on && this.obj.c4.visible;
    if (this.beepT > 0) return;
    const r = Math.max(0, this.bombT) / TM.bomb;
    this.beepT = 0.1 + 0.9 * Math.pow(r, 1.5); this.ledT = Math.min(0.12, this.beepT * 0.5);
    this.ctx.audio.tone(this.bombT < 2 ? 3100 : 2600, 0.55, 0.075, this.bombPos, this.ctx.listener(), 'sine');
  }
  bombTick(dt) {
    const c = this.ctx, me = c.me, o = this.obj;
    if (this.noPick) { this.noPick.t -= dt; if (this.noPick.t <= 0) this.noPick = null; }
    if (this.bombState === 'dropped') {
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
    if (me.alive && !this.frozen && (this.phase === 'live' || this.phase === 'planted')) {
      if (this.carrier === me && this.phase === 'live') {
        const want = (c.W.c4 && inp.fire) || inp.use;
        if (want && this.siteAt(me.pos) && c.player.onGround) act = 'plant';
        else if (want && !this.siteAt(me.pos) && !this._warnT) { c.hud.message('Бомбу можно заложить только на точке A или B', 1.6); this._warnT = 1.6; }
      } else if (me.team === 'CT' && this.bombState === 'planted' && inp.use && this.nearBomb(me) && (!this.defuser || this.defuser === me)) act = 'defuse';
    }
    if (this._warnT) this._warnT = Math.max(0, this._warnT - dt);
    if (act === 'plant') {
      if (!c.W.c4) c.equipId('c4', true);
      const k = Math.floor(this.plantT / 0.42); this.plantT += dt;
      if (Math.floor(this.plantT / 0.42) !== k) c.audio.tone(1700 + Math.random() * 500, 0.12, 0.05);
      if (this.plantT >= TM.plant) this.plant(me);
    } else this.plantT = 0;
    if (act === 'defuse') {
      if (this.defuser !== me) { this.defuser = me; this.defT = 0; c.audio.tone(900, 0.15, 0.05); c.hud.message(me.kit ? 'Разминирование с набором: 5 с' : 'Разминирование: 10 с (с набором сапёра — 5 с)', 1.5); }
      this.defT += dt;
      if (this.defT >= (me.kit ? TM.kit : TM.defuse)) this.defuse(me);
    } else if (this.defuser === me) { this.defuser = null; this.defT = 0; }
    this.lockMove = !!act && this.bombState !== 'defused' && this.phase !== 'end';
    this.act = act;
  }
  nearBomb(e) { return Math.hypot(e.pos.x - this.bombPos.x, e.pos.z - this.bombPos.z) < 1.5 && Math.abs(e.pos.y - this.bombPos.y) < 1.6; }

  // ---------- слоты оружия игрока (1 основное, 2 пистолет, 3 нож, 4 бомба) ----------
  slots() { const me = this.ctx.me; return [me.inv?.primary || null, 'pistol', 'knife', this.carrier === me ? 'c4' : null]; }
  keySlot(n) {
    const id = this.slots()[n - 1], c = this.ctx;
    if (id && c.me.alive && id !== c.curId()) c.equipId(id);
  }
  cycle(dir) {
    const c = this.ctx, list = this.slots().filter(Boolean);
    const i = list.indexOf(c.curId());
    c.equipId(list[((i < 0 ? 0 : i + dir) % list.length + list.length) % list.length]);
  }
  refreshSlots() {
    if (!this.active) return;
    const c = this.ctx, me = c.me, cur = c.curId(), s = this.slots();
    const name = (id) => id === 'pistol' ? (PISTOLS[me.inv.pistol]?.name || 'Пистолет') : id === 'knife' ? 'Нож' : id === 'c4' ? 'C4' : WEAPONS[id]?.name;
    c.hud.setSlots(s.map((id, i) => ({ key: i + 1, id, name: id ? name(id) : (i === 0 ? 'Основное' : ''), on: !!id && id === cur, empty: !id, hide: i === 3 && !id })));
  }

  // ---------- магазин ----------
  canBuy(e) {
    return this.active && e.alive && (this.phase === 'freeze' || (this.phase === 'live' && this.buyT > 0)) && inBox(e.pos, this.meta.buy[e.team]);
  }
  itemName(it, e) {
    if (it.name) return it.name;
    if (it.kind === 'pistol') return PISTOLS[it.model || DEF_PISTOL[e.team]].name;
    return WEAPONS[it.id].name;
  }
  // цена с учётом того, что уже есть (null — уже есть или нельзя этой команде)
  priceOf(it, e) {
    if (it.team && it.team !== e.team) return null;
    if (it.kind === 'primary') return e.inv.primary === it.id ? null : it.price;
    if (it.kind === 'pistol') return e.inv.pistol === (it.model || DEF_PISTOL[e.team]) ? null : it.price;
    if (it.id === 'vest') return e.armor >= 100 ? null : it.price;
    if (it.id === 'vesthelm') return e.armor >= 100 && e.helmet ? null : e.armor >= 100 ? 350 : e.helmet ? 650 : it.price;
    if (it.id === 'kit') return e.kit ? null : it.price;
    return it.price;
  }
  buy(it, e) {
    if (!it || !this.canBuy(e)) return false;
    const price = this.priceOf(it, e);
    if (price == null || e.money < price) return false;
    e.money -= price;
    if (it.kind === 'primary') e.inv.primary = it.id;
    else if (it.kind === 'pistol') e.inv.pistol = it.model || DEF_PISTOL[e.team];
    else if (it.id === 'vest') e.armor = 100;
    else if (it.id === 'vesthelm') { e.armor = 100; e.helmet = true; }
    else if (it.id === 'kit') e.kit = true;
    if (e.isMe) {
      const c = this.ctx;
      this.syncMe(it.kind === 'primary' ? it.id : it.kind === 'pistol' ? 'pistol' : null);
      c.audio.tone(1300, 0.12, 0.05); setTimeout(() => c.audio.tone(1700, 0.12, 0.06), 70);
      c.hud.moneyFlash(-price, this.itemName(it, e));
    }
    return true;
  }
  toggleBuy() { if (this.buyOpen) this.closeBuy(); else this.openBuy(); }
  openBuy() {
    const c = this.ctx;
    if (!this.active || this.buyOpen) return;
    if (this.vr) return;
    if (!this.canBuy(c.me)) { c.hud.message(!c.me.alive ? 'Погибшие не покупают' : this.buyT <= 0 || this.phase === 'planted' || this.phase === 'end' ? 'Время закупки вышло' : 'Покупать можно только на своей базе', 1.6); return; }
    this.ensureBuyUI();
    this.buyOpen = true; this.ui.root.classList.remove('hidden');
    this.renderBuy(true);
    c.unlock();
  }
  // silent — закрыть без возврата к игре (пауза, смерть, конец раунда); иначе снова захватить мышь
  closeBuy(silent) {
    if (!this.buyOpen) return;
    this.buyOpen = false; this.ui?.root.classList.add('hidden');
    this.ctx.relock(!silent);
  }
  ensureBuyUI() {
    if (this.ui) return;
    const root = document.createElement('div'); root.id = 'buy'; root.className = 'hidden';
    root.innerHTML = `<div class="buy-box"><div class="buy-head"><b>Магазин</b><span id="buy-money"></span><span id="buy-time"></span><button type="button" id="buy-close">Закрыть${this.ctx.isTouch ? '' : ' (B)'}</button></div>
      <div id="buy-cats"></div><p class="buy-note">Купленное остаётся, если вы выжили в раунде. Новое основное оружие заменяет прежнее.</p></div>`;
    document.body.appendChild(root);
    root.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-buy]');
      if (b) { this.buy(ITEMS[b.dataset.buy], this.ctx.me); this.renderBuy(true); return; }
      if (ev.target.id === 'buy-close' || ev.target === root) this.closeBuy();
    });
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.ui = { root, money: root.querySelector('#buy-money'), time: root.querySelector('#buy-time'), cats: root.querySelector('#buy-cats') };
  }
  renderBuy(full) {
    const me = this.ctx.me, ui = this.ui; if (!ui) return;
    ui.money.textContent = '$' + me.money;
    ui.time.textContent = 'осталось ' + Math.max(0, Math.ceil(this.buyT)) + ' с';
    const key = me.money + '|' + JSON.stringify(me.inv) + me.armor + me.helmet + me.kit + me.team;
    if (!full && key === this._buyKey) return;
    this._buyKey = key;
    ui.cats.innerHTML = SHOP.map((cat) => {
      const items = cat.items.filter(it => !it.team || it.team === me.team);
      return `<div class="buy-cat"><h4>${cat.cat}</h4>${items.map((it) => {
        const p = this.priceOf(it, me), owned = p == null, poor = !owned && me.money < p;
        return `<button type="button" data-buy="${it.id}" class="buy-item${owned ? ' owned' : ''}${poor ? ' poor' : ''}" ${owned || poor ? 'disabled' : ''}>
          <span>${this.itemName(it, me)}</span><b>${owned ? 'есть' : '$' + p}</b></button>`;
      }).join('')}</div>`;
    }).join('');
  }
  // VR: закупка сама (меню в очках не открыть) — как у ботов, но всегда лучшее по деньгам
  autoBuy(e) {
    const T = e.team === 'T', pistolRound = this.round === 1 || this.round === HALF + 1;
    const b = (id) => this.buy(ITEMS[id], e);
    if (pistolRound) { b('vest'); return; }
    if (!e.inv.primary) {
      if (e.money >= (T ? 2700 : 2900) + 1000) b(T ? 'ak' : 'm4');
      else if (e.money >= 2150) b('smg');
    }
    if (e.money >= 1000 || (e.armor >= 100 && e.money >= 350)) b('vesthelm'); else b('vest');
    if (!T && e.money >= 400) b('kit');
    if (e.isMe) this.ctx.hud.message('Автозакупка: ' + [e.inv.primary ? WEAPONS[e.inv.primary].name : PISTOLS[e.inv.pistol].name, e.armor ? (e.helmet ? 'броня и шлем' : 'броня') : null, e.kit ? 'набор сапёра' : null].filter(Boolean).join(', '), 3);
  }
  // закупка ботов: пистолетный раунд — броня или пистолет; дальше винтовка, если хватает с бронёй, иначе «форс» или экономия
  botBuy(b) {
    const T = b.team === 'T', buy = (id) => this.buy(ITEMS[id], b), r = Math.random();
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
  }
  armBot(b) {
    const id = b.inv.primary || 'pistol', model = id === 'pistol' ? b.inv.pistol : undefined, wm = wdef(id, { model }).model;
    const skin = (b.skins ??= {})[wm] ??= randomSkin(id, wm);   // свой скин на каждый ствол на весь матч
    b.arm(id, { optic: id === 'sniper' ? 'builtin' : 'none', muzzle: 'none', under: 'none', side: 'none', skin, model });
  }

  // вид бомбы от первого лица: внизу перед камерой, клавиатурой к себе; при закладке опускается и «набирается код»
  poseView(wm, dt, k) {
    const g = wm.group, U = wm.model.userData, p = this.act === 'plant' ? Math.min(1, this.plantT / TM.plant) : 0;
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

  // ---------- наблюдение после смерти (ПК): камера за плечом союзника, ЛКМ — следующий ----------
  specList() {
    const me = this.ctx.me, mates = this.ents.filter(e => !e.isMe && e.alive && e.team === me.team);
    return mates.length ? mates : this.ents.filter(e => !e.isMe && e.alive);
  }
  specNext() { const L = this.specList(); if (!L.length) return; this.spec = L[(L.indexOf(this.spec) + 1) % L.length]; this.specSnap = true; }
  specUpdate(dt) {
    const c = this.ctx;
    if (c.me.alive || !c.specOn()) { this.spec = null; return; }
    const L = this.specList();
    if (!L.includes(this.spec)) { this.spec = L[0] || null; this.specSnap = true; }
    const t = this.spec; if (!t) return;
    const head = V(t.pos.x, t.pos.y + 1.62, t.pos.z), back = V(Math.sin(t.yaw), 0, Math.cos(t.yaw));
    const want = _v.copy(back).multiplyScalar(2.3).add(head); want.y += 0.35;
    const dir = want.clone().sub(head), L0 = dir.length(); dir.divideScalar(L0);
    const h = c.world.raycast(head, dir, L0 + 0.3);
    if (h) want.copy(head).addScaledVector(dir, Math.max(0.3, h.distance - 0.3));
    if (this.specSnap) { this.specPos.copy(want); this.specSnap = false; } else this.specPos.lerp(want, 1 - Math.exp(-dt * 10));
    const look = V(-Math.sin(t.yaw), 0, -Math.cos(t.yaw)).multiplyScalar(6).add(head).sub(this.specPos);
    this.specYaw = Math.atan2(-look.x, -look.z); this.specPitch = Math.atan2(look.y, Math.hypot(look.x, look.z));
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
    const time = this.phase === 'freeze' ? this.t : this.phase === 'live' ? this.t : this.phase === 'planted' ? -1 : 0;
    hud.roundTop({ ct: this.score.CT, t: this.score.T, ctAlive: ca, tAlive: ta, time: time < 0 ? '' : mmss(time), bomb: this.bombState === 'planted', freeze: this.phase === 'freeze', my: me.team, round: this.round });
    hud.setArmor(me.armor, me.helmet, me.kit);
    // полоса действия
    if (this.act === 'plant') hud.progress('Закладка бомбы…', this.plantT / TM.plant);
    else if (this.act === 'defuse') hud.progress(me.kit ? 'Разминирование (набор сапёра)…' : 'Разминирование…', this.defT / (me.kit ? TM.kit : TM.defuse));
    else hud.progress(null);
    // подсказки
    const touch = c.isTouch, vr = this.vr;
    const useKey = vr ? 'левый курок' : touch ? '✋' : 'E';
    let hint = '';
    if (!me.alive) hint = '';
    else if (this.canBuy(me) && !vr) hint = touch ? 'Магазин — кнопка $' : 'B — магазин';
    if (me.alive && this.carrier === me && this.phase === 'live') hint = this.siteAt(me.pos) ? `Точка ${this.siteAt(me.pos)}: держите ${vr ? 'курок с бомбой в руке' : touch ? 'огонь с бомбой (4)' : 'ЛКМ с бомбой (4)'} или ${useKey} — заложить` : (hint ? hint + ' · ' : '') + `Бомба у вас (4) — несите на точку A или B${vr || touch ? '' : ' · G — бросить'}`;
    if (me.alive && me.team === 'CT' && this.bombState === 'planted' && this.nearBomb(me) && this.act !== 'defuse') hint = `Держите ${useKey} — обезвредить бомбу`;
    hud.hint(hint);
    // наблюдение
    if (!me.alive) {
      const s = this.spec;
      hud.spec(s ? `Наблюдение: ${s.name} · ${Math.max(0, Math.round(s.hp))} HP${vr || touch ? '' : ' · ЛКМ — следующий'}` : c.specOn() ? 'Ждите следующего раунда' : '');
    } else hud.spec('');
  }
  board(show) {
    const c = this.ctx, me = c.me;
    if (!show) { c.hud.teamBoard(false); return; }
    const rows = this.ents.map(e => ({ name: e.name, team: e.team, kills: e.kills || 0, deaths: e.deaths || 0, money: e.team === me.team ? e.money : null, alive: e.alive, me: e.isMe, bomb: e === this.carrier && e.team === me.team }));
    c.hud.teamBoard(true, rows, { T: this.score.T, CT: this.score.CT, round: this.round, my: me.team });
  }
  deadText(respawnT) { return respawnT > 0 ? 'Вы погибли — до конца раунда смотрите за союзниками' : ''; }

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
        if (Math.floor(b.plantT / 0.42) !== k) this.ctx.audio.tone(1700 + Math.random() * 500, 0.1, 0.05, b.pos, this.ctx.listener());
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
