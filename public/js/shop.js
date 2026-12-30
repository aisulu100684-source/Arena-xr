// Деньги и магазин — общие для режимов «Закладка бомбы» (bomb.js) и «Каждый сам за себя» (класс FfaMode ниже).
import { WEAPONS, PISTOLS, wdef } from './weapons.js?v=202612301234';
import { randomSkin } from './skins.js?v=202612301234';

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
];
const ITEMS = Object.fromEntries(SHOP.flatMap(c => c.items).map(i => [i.id, i]));

/** Кошелёк, снаряжение и окно магазина. Режим задаёт mode, canBuy(e), whyNot(), timeText(), defPistol(e). */
export class BuyMode {
  constructor(ctx) { this.ctx = ctx; this.active = false; this.buyOpen = false; }
  // ---------- слоты игрока: 1 основное (если куплено), 2 пистолет, 3 нож ----------
  slots() { return [this.ctx.me.inv?.primary || null, 'pistol', 'knife']; }

  // ---------- деньги и снаряжение ----------
  resetEnt(e) { e.inv = { primary: null, pistol: this.defPistol(e) }; e.armor = 0; e.helmet = false; e.kit = false; }
  pay(e, amount) {
    e.money = Math.min(ECON.max, e.money + amount);
    if (e.isMe) { this.ctx.hud.setMoney(e.money); this.ctx.hud.moneyFlash(amount); }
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
    if (it.id === 'vest') return e.armor >= 100 ? null : it.price;
    if (it.id === 'vesthelm') return e.armor >= 100 && e.helmet ? null : e.armor >= 100 ? 350 : e.helmet ? 650 : it.price;
    if (it.id === 'kit') return e.kit ? null : it.price;
    return it.price;
  }
  buy(id, e) {
    const it = ITEMS[id]; if (!it || !this.canBuy(e)) return false;
    const price = this.priceOf(it, e);
    if (price == null || e.money < price) return false;
    e.money -= price;
    if (it.kind === 'primary') e.inv.primary = it.id;
    else if (it.kind === 'pistol') e.inv.pistol = it.model || this.defPistol(e);
    else if (it.id === 'vest') e.armor = 100;
    else if (it.id === 'vesthelm') { e.armor = 100; e.helmet = true; }
    else if (it.id === 'kit') e.kit = true;
    if (e.isMe) {
      const c = this.ctx, gun = it.kind === 'primary' ? it.id : it.kind === 'pistol' ? 'pistol' : null;
      this.syncMe(null);
      if (gun) { c.W.ammo[gun] = WEAPONS[gun].mag; c.equipId(gun, true); }   // новое оружие — с полным магазином, остальное как было
      c.audio.tone(1300, 0.12, 0.05); setTimeout(() => c.audio.tone(1700, 0.12, 0.06), 70);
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
        const p = this.priceOf(it, me), owned = p == null, poor = !owned && me.money < p;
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
  // бот берёт в руки то, что купил
  armBot(b) {
    const id = b.inv.primary || 'pistol', model = id === 'pistol' ? b.inv.pistol : undefined, wm = wdef(id, { model }).model;
    const skin = (b.skins ??= {})[wm] ??= randomSkin(id, wm);   // свой скин на каждый ствол на весь матч
    b.arm(id, { optic: id === 'sniper' ? 'builtin' : 'none', muzzle: 'none', under: 'none', side: 'none', skin, model });
  }
}

// ================= «Каждый сам за себя»: оружие покупают =================
// Деньги выбирают в меню (cash): $16 000 — после гибели снова полные; $800 — как в CS2: копить за убийства, после гибели дают $1400.
// Купленное игроком оружие остаётся и после гибели, броня — нет. Покупать можно где угодно, пока жив.
// Боты с $800 после гибели теряют всё, с $16 000 каждый раз покупают заново.
export class FfaMode extends BuyMode {
  mode = 'ffa';
  get note() {
    return 'Купленное оружие остаётся и после гибели, броню нужно покупать заново. ' + (this.rich ? 'Деньги после гибели снова $16 000.'
      : 'После гибели дают $1400, за убийства — $300, из ПП $600, из дробовика $900, ножом $1500, из AWP $100.');
  }
  defPistol(e) { return e.isMe ? this.ctx.myPistol() : (e.pist ??= Math.random() < 0.5 ? 'glock' : 'usp'); }
  canBuy(e) { return this.active && e.alive; }
  whyNot() { return ''; }
  timeText() { return 'в любой момент'; }

  start({ vr, cash = ECON.max }) {
    const c = this.ctx, me = c.me;
    this.cash = cash; this.rich = cash >= ECON.max;
    this.active = true; this.vr = !!vr; this.fallen = false; me.team = null;
    for (const e of [me, ...c.bots]) { this.resetEnt(e); e.money = cash; e.lives = 0; }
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

  // деньги после гибели: полные или выплата $1400 (упал сам — без выплаты)
  refund(e, fallen) { if (this.rich) { if (e.money < this.cash) this.pay(e, this.cash - e.money); } else if (!fallen) this.pay(e, ECON.lossBase); }
  // игрок появился: оружие прежнее, брони нет
  spawnMe() {
    const me = this.ctx.me;
    if (me.lives++ > 0) { me.armor = 0; me.helmet = false; this.refund(me, this.fallen); }
    if (this.vr) this.auto(me);   // меню в очках не открыть — закупка сама
    this.syncMe(me.inv.primary || 'pistol');
  }
  onDeath(info) { this.fallen = !info?.ent; }   // упал сам — без выплаты, иначе прыжки в пропасть давали бы деньги
  onKill(killer, victim, weapon) { if (killer !== victim) this.payKill(killer, weapon); }
  spawnBot(b) {
    if (b.lives++ > 0) { this.resetEnt(b); this.refund(b); }
    this.auto(b); this.armBot(b);
  }
  // закупка ботов и в VR: винтовка, если хватает; иначе ПП или дробовик, Desert Eagle — или копят дальше
  auto(e) {
    const r = Math.random(), $ = e.money, b = (id) => this.buy(id, e), P = e.inv.primary;
    if (e.isMe && this.rich) { if (!P) b(this.ctx.myPrimary()); }   // в очках — основное из арсенала
    else if (['ak', 'm4', 'sniper'].includes(P)) { /* лучше уже не купить */ }
    else if (e.isBot && this.rich && r > 0.8) b(r > 0.9 ? 'smg' : 'shotgun');   // чтобы не у всех были винтовки
    else if ($ >= 4750 && r < 0.25) b('sniper');
    else if ($ >= 2900) b(Math.random() < 0.5 ? 'ak' : 'm4');
    else if (P) { /* копит на винтовку */ }
    else if ($ >= 1500 && r < 0.45) b(r < 0.28 ? 'smg' : 'shotgun');
    else if ($ >= 700 && r < 0.55) b('deagle');
    else if (e.isBot && r > 0.7) return;   // копит на винтовку
    if (e.money >= 1000) b('vesthelm'); else b('vest');
  }
}
