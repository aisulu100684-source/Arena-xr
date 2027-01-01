// Деньги и магазин — общие для режимов «Закладка бомбы» (bomb.js) и «Каждый сам за себя» (класс FfaMode ниже).
import { WEAPONS, PISTOLS, wdef } from './weapons.js?v=202701011718';
import { NADE, NADE_MAX } from './nades.js?v=202701011718';
import { randomSkin } from './skins.js?v=202701011718';

export const ECON = { start: 800, max: 16000, win: 3250, winObj: 3500, lossBase: 1400, lossStep: 500, lossMax: 4, lossStart: 1, plant: 300, defuse: 300, plantedLoss: 600 };
const KILL_REWARD = { knife: 1500, shotgun: 900, smg: 600, sniper: 100 };   // остальное оружие — $300
export const killReward = (w) => KILL_REWARD[w] ?? 300;
export const DEF_PISTOL = { T: 'glock', CT: 'usp' };

// магазин (как меню закупки CS2): kind — куда идёт покупка; team — только для этой команды; mode — только в этом режиме
export const SHOP = [
  { cat: 'Пистолеты', items: [{ id: 'p-def', kind: 'pistol', price: 200, mode: 'bomb' }, { id: 'glock', kind: 'pistol', model: 'glock', price: 200, mode: 'ffa' }, { id: 'usp', kind: 'pistol', model: 'usp', price: 200, mode: 'ffa' }, { id: 'deagle', kind: 'pistol', model: 'deagle', price: 700 }] },
  { cat: 'Пистолет-пулемёт', items: [{ id: 'smg', kind: 'primary', price: 1500 }] },
  { cat: 'Тяжёлое', items: [{ id: 'shotgun', kind: 'primary', price: 1050 }] },
  { cat: 'Винтовки', items: [{ id: 'ak', kind: 'primary', price: 2700, team: 'T' }, { id: 'm4', kind: 'primary', price: 2900, team: 'CT' }, { id: 'sniper', kind: 'primary', price: 4750 }] },
  { cat: 'Снаряжение', items: [{ id: 'vest', kind: 'gear', price: 650, name: 'Бронежилет' }, { id: 'vesthelm', kind: 'gear', price: 1000, name: 'Бронежилет и шлем' }, { id: 'kit', kind: 'gear', price: 400, team: 'CT', mode: 'bomb', name: 'Набор сапёра' }] },
  { cat: 'Гранаты', items: ['flash', 'smoke', 'he', 'molotov', 'incendiary', 'decoy'].map((id) => ({ id, kind: 'nade', price: NADE[id].price, team: NADE[id].team })) },
];
const ITEMS = Object.fromEntries(SHOP.flatMap(c => c.items).map(i => [i.id, i]));

/** Кошелёк, снаряжение и окно магазина. Режим задаёт mode, canBuy(e), whyNot(), timeText(), defPistol(e). */
export class BuyMode {
  constructor(ctx) { this.ctx = ctx; this.active = false; this.buyOpen = false; }
  // ---------- слоты игрока: 1 основное (если куплено), 2 пистолет, 3 нож ----------
  slots() { return [this.ctx.me.inv?.primary || null, 'pistol', 'knife']; }

  // ---------- деньги и снаряжение ----------
  resetEnt(e) { e.inv = { primary: null, pistol: this.defPistol(e), nades: [] }; e.armor = 0; e.helmet = false; e.kit = false; }
  pay(e, amount) {
    const add = Math.min(amount, ECON.max - e.money);   // выше $16 000 деньги просто не прибавляются
    e.money += add;
    if (e.isMe) { this.ctx.hud.setMoney(e.money); if (add || !amount) this.ctx.hud.moneyFlash(add); }
  }
  payKill(killer, weapon) { this.pay(killer, killReward(weapon)); }
  // показать своё: пистолет нужной модели, деньги, броня; equip — что взять в руки
  syncMe(equip) {
    const c = this.ctx;
    c.setModePistol(c.me.inv.pistol);
    if (equip) c.equipId(equip, true); else c.refreshSlots();
    c.hud.setMoney(c.me.money); c.hud.setArmor(c.me.armor, c.me.helmet, c.me.kit);
  }

  // ---------- магазин ----------
  itemName(it, e) {
    if (it.name) return it.name;
    if (it.kind === 'pistol') return PISTOLS[it.model || this.defPistol(e)].name;
    return WEAPONS[it.id].name;
  }
  sold(it, e) { return (!it.mode || it.mode === this.mode) && (!it.team || !e.team || it.team === e.team); }
  // цена с учётом того, что уже есть (null — уже есть или нельзя)
  priceOf(it, e) {
    if (!this.sold(it, e)) return null;
    if (it.kind === 'primary') return e.inv.primary === it.id ? null : it.price;
    if (it.kind === 'pistol') return e.inv.pistol === (it.model || this.defPistol(e)) ? null : it.price;
    if (it.kind === 'nade') return e.inv.nades.filter((x) => x === it.id).length >= NADE[it.id].max ? null : it.price;
    if (it.id === 'vest') return e.armor >= 100 ? null : it.price;
    if (it.id === 'vesthelm') return e.armor >= 100 && e.helmet ? null : e.armor >= 100 ? 350 : e.helmet ? 650 : it.price;
    if (it.id === 'kit') return e.kit ? null : it.price;
    return it.price;
  }
  // гранат при себе не больше четырёх
  full(it, e) { return it.kind === 'nade' && e.inv.nades.length >= NADE_MAX; }
  buy(id, e) {
    const it = ITEMS[id]; if (!it || !this.canBuy(e)) return false;
    const price = this.priceOf(it, e);
    if (price == null || e.money < price || this.full(it, e)) return false;
    e.money -= price;
    if (e.inv.gear) delete e.inv.gear[it.kind];   // купленное — со своим скином, а не с подобранным
    if (it.kind === 'primary') e.inv.primary = it.id;
    else if (it.kind === 'pistol') e.inv.pistol = it.model || this.defPistol(e);
    else if (it.kind === 'nade') e.inv.nades.push(it.id);
    else if (it.id === 'vest') e.armor = 100;
    else if (it.id === 'vesthelm') { e.armor = 100; e.helmet = true; }
    else if (it.id === 'kit') e.kit = true;
    if (e.isMe) {
      const c = this.ctx, gun = it.kind === 'primary' ? it.id : it.kind === 'pistol' ? 'pistol' : null;
      this.syncMe(null);
      if (gun) { c.W.ammo[gun] = WEAPONS[gun].mag; c.equipId(gun, true); }   // новое оружие — с полным магазином, остальное как было
      c.audio.buy();
      c.hud.moneyFlash(-price);
    }
    return true;
  }
  toggleBuy() { if (this.buyOpen) this.closeBuy(); else this.openBuy(); }
  openBuy() {
    const c = this.ctx;
    if (!this.active || this.buyOpen || this.vr) return;
    if (!this.canBuy(c.me)) { c.hud.message(c.me.alive ? this.whyNot() : 'Погибшие не покупают', 1.6); return; }
    this.ensureBuyUI();
    this.openT = performance.now(); this.buyOpen = true; this.ui.root.classList.remove('hidden');
    this.ui.root.querySelector('.buy-note').textContent = this.note;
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
    const root = document.createElement('div'); root.className = 'buy hidden';
    root.innerHTML = `<div class="buy-box"><div class="buy-head"><b>Магазин</b><span class="buy-money"></span><span class="buy-time"></span><button type="button" class="buy-close">Закрыть${this.ctx.isTouch ? '' : ' (B)'}</button></div>
      <div class="buy-cats"></div><p class="buy-note"></p></div>`;
    document.body.appendChild(root);
    root.addEventListener('click', (ev) => {
      if (ev.timeStamp < this.openT + 350) return;   // «хвост» того же касания, которым магазин открыли
      const b = ev.target.closest('[data-buy]');
      if (b) { this.buy(b.dataset.buy, this.ctx.me); this.renderBuy(true); return; }
      if (ev.target.closest('.buy-close') || ev.target === root) this.closeBuy();
    });
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    const q = (s) => root.querySelector(s);
    this.ui = { root, money: q('.buy-money'), time: q('.buy-time'), cats: q('.buy-cats') };
  }
  renderBuy(full) {
    const me = this.ctx.me, ui = this.ui; if (!ui) return;
    ui.money.textContent = '$' + me.money;
    ui.time.textContent = this.timeText();
    const key = me.money + '|' + JSON.stringify(me.inv) + me.armor + me.helmet + me.kit + me.team;
    if (!full && key === this._buyKey) return;
    this._buyKey = key;
    ui.cats.innerHTML = SHOP.map((cat) => {
      const items = cat.items.filter(it => this.sold(it, me));
      return items.length ? `<div class="buy-cat"><h4>${cat.cat}</h4>${items.map((it) => {
        const p = this.priceOf(it, me), owned = p == null, poor = !owned && (me.money < p || this.full(it, me));
        return `<button type="button" data-buy="${it.id}" class="buy-item${owned ? ' owned' : ''}${poor ? ' poor' : ''}" ${owned || poor ? 'disabled' : ''}>
          <span>${this.itemName(it, me)}</span><b>${owned ? 'есть' : '$' + p}</b></button>`;
      }).join('')}</div>` : '';
    }).join('');
  }
  // каждый кадр: закрыть окно, когда покупать уже нельзя; тележка у денег видна, только пока можно купить (как в CS2)
  buyTick() {
    const ok = !this.vr && this.canBuy(this.ctx.me);
    this.ctx.hud.canBuy(ok);
    if (this.buyOpen) { if (ok) this.renderBuy(); else this.closeBuy(false); }
  }
  // случайные гранаты, не больше n (боты и VR)
  someNades(e, n) { const L = ['he', 'flash', 'smoke', e.team === 'CT' ? 'incendiary' : 'molotov', 'decoy'], W = [3, 2.5, 2, 2.5, 0.4]; while (n-- > 0 && L.length) { let r = Math.random() * W.reduce((a, b) => a + b, 0), i = 0; while ((r -= W[i]) > 0 && i < L.length - 1) i++; this.buy(L[i], e); L.splice(i, 1); W.splice(i, 1); } }
  // бот берёт в руки то, что купил
  armBot(b) {
    const id = b.inv.primary || 'pistol', model = id === 'pistol' ? b.inv.pistol : undefined, wm = wdef(id, { model }).model;
    const skin = (b.skins ??= {})[wm] ??= randomSkin(id, wm);   // свой скин на каждый ствол на весь матч
    b.arm(id, { optic: id === 'sniper' ? 'builtin' : 'none', muzzle: 'none', under: 'none', side: 'none', skin, model });
  }
}

// ================= «Каждый сам за себя»: оружие покупают =================
// У всех $16 000: они тратятся на покупки, а после каждой гибели снова полные. Купленное игроком оружие остаётся и после гибели, броня — нет.
// Покупать можно где угодно, пока жив. Боты после гибели покупают всё заново.
export class FfaMode extends BuyMode {
  mode = 'ffa';
  note = 'Купленное оружие остаётся и после гибели, броню и гранаты нужно покупать заново. Деньги после гибели снова $16 000.';
  defPistol(e) { return e.isMe ? this.ctx.myPistol() : (e.pist ??= Math.random() < 0.5 ? 'glock' : 'usp'); }
  canBuy(e) { return this.active && e.alive; }
  whyNot() { return ''; }
  timeText() { return 'в любой момент'; }

  start({ vr }) {
    const c = this.ctx, me = c.me;
    this.active = true; this.vr = !!vr; me.team = null;
    for (const e of [me, ...c.bots]) { this.resetEnt(e); e.money = ECON.max; }
    c.hud.ecoMode(true);
    this.spawnMe();
  }
  stop() {
    if (!this.active) return;
    const c = this.ctx;
    this.closeBuy(true); this.active = false;
    c.me.inv = null; c.me.armor = 0; c.me.helmet = false;
    c.hud.ecoMode(false); c.setModePistol(null);
  }
  update() { if (this.active) this.buyTick(); }

  // игрок появился: оружие прежнее, деньги полные, брони нет
  spawnMe() {
    const me = this.ctx.me;
    me.money = ECON.max; me.armor = 0; me.helmet = false; me.inv.nades = [];
    if (this.vr) this.auto(me);   // меню в очках не открыть — закупка сама
    this.syncMe(me.inv.primary || 'pistol');
  }
  onKill(killer, victim, weapon) { if (killer !== victim) this.payKill(killer, weapon); }
  spawnBot(b) {
    this.resetEnt(b); b.money = ECON.max; this.auto(b); this.armBot(b);
  }
  // закупка ботов (кому винтовка, кому AWP, ПП или дробовик) и в VR — основное из арсенала
  auto(e) {
    const r = Math.random();
    if (!e.inv.primary) this.buy(e.isMe ? this.ctx.myPrimary() : r < 0.2 ? 'sniper' : r < 0.5 ? 'ak' : r < 0.8 ? 'm4' : r < 0.9 ? 'smg' : 'shotgun', e);
    this.buy('vesthelm', e); this.someNades(e, e.isMe ? 4 : Math.random() * 3 | 0);
  }
}
