// Деньги и магазин — общие для режимов «Закладка бомбы» (bomb.js) и «Каждый сам за себя» (класс FfaMode ниже).
import { WEAPONS, PISTOLS, wdef } from './weapons.js?v=202701021317';
import { NADE, NADE_MAX } from './nades.js?v=202701021317';
import { randomSkin } from './skins.js?v=202701021317';
import { ICONS } from './icons.js?v=202701021317';
import { ShopDoll } from './shopdoll.js?v=202701021317';

export const ECON = { start: 800, max: 16000, win: 3250, winObj: 3500, lossBase: 1400, lossStep: 500, lossMax: 4, lossStart: 1, plant: 300, defuse: 300, plantedLoss: 600 };
const KILL_REWARD = { knife: 1500, shotgun: 900, smg: 600, sniper: 100 };   // остальное оружие — $300
export const killReward = (w) => KILL_REWARD[w] ?? 300;
export const DEF_PISTOL = { T: 'glock', CT: 'usp' };

// магазин: kind — куда идёт покупка; team — только для этой команды; mode — только в этом режиме
export const SHOP = [
  { cat: 'Пистолеты', items: [{ id: 'p-def', kind: 'pistol', price: 200, mode: 'bomb' }, { id: 'glock', kind: 'pistol', model: 'glock', price: 200, mode: 'ffa' }, { id: 'usp', kind: 'pistol', model: 'usp', price: 200, mode: 'ffa' }, { id: 'deagle', kind: 'pistol', model: 'deagle', price: 700 }] },
  { cat: 'Промежуточное', items: [{ id: 'shotgun', kind: 'primary', price: 1050 }, { id: 'smg', kind: 'primary', price: 1500 }] },
  { cat: 'Винтовки', items: [{ id: 'ak', kind: 'primary', price: 2700, team: 'T' }, { id: 'm4', kind: 'primary', price: 2900, team: 'CT' }, { id: 'sniper', kind: 'primary', price: 4750 }] },
  { cat: 'Гранаты', items: ['flash', 'smoke', 'he', 'molotov', 'incendiary', 'decoy'].map((id) => ({ id, kind: 'nade', price: NADE[id].price, team: NADE[id].team })) },
  { cat: 'Снаряжение', items: [{ id: 'vest', kind: 'gear', price: 650, name: 'Бронежилет' }, { id: 'vesthelm', kind: 'gear', price: 1000, name: 'Бронежилет и шлем' }, { id: 'kit', kind: 'gear', price: 400, team: 'CT', mode: 'bomb', name: 'Набор сапёра' }] },
];
const ITEMS = Object.fromEntries(SHOP.flatMap(c => c.items).map(i => [i.id, i]));
// что написать про вещь: строки описания и сложность (звёзды)
const ABOUT = {
  glock: [['20 патронов в магазине', 'Хорош вблизи и на бегу'], 1],
  usp: [['С глушителем: выстрел едва слышно', 'Точный, но магазин всего на 12'], 2],
  deagle: [['Попадание в голову — сразу насмерть', 'Сильная отдача, 7 патронов'], 4],
  shotgun: [['Огромный урон в упор', 'Издалека почти бесполезен'], 2],
  smg: [['Слабая отдача, удобно стрелять на ходу', 'За убийство платят вдвое больше'], 1],
  ak: [['Попадание в голову — сразу насмерть', 'Очередь сильно уводит вверх'], 3],
  m4: [['Точная, с мягкой отдачей', 'Хороша на любой дистанции'], 2],
  sniper: [['Попадание в тело — насмерть', 'После каждого выстрела — затвор'], 4],
  flash: [['Ослепляет всех, кто её видит', 'Отвернитесь перед вспышкой'], 2],
  smoke: [['Закрывает обзор дымом', 'Тушит огонь'], 3],
  he: [['Взрыв ранит всех рядом', 'Бросайте туда, где прячутся'], 2],
  molotov: [['Поджигает землю на несколько секунд', 'Выгоняет из укрытия'], 3],
  incendiary: [['Поджигает землю на несколько секунд', 'Перекрывает проход'], 3],
  decoy: [['Изображает стрельбу вашего оружия'], 2],
  vest: [['Защищает тело от пуль и взрывов'], 0],
  vesthelm: [['Защищает тело и голову'], 0],
  kit: [['Бомба обезвреживается вдвое быстрее'], 0],
};
const svg = (id) => { const [w, h, d] = ICONS[id] || ICONS.ak; return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><path fill-rule="evenodd" d="${d}"/></svg>`; };
const BACK = '<svg class="ret" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4L3.5 8.5 8 13M4 8.5h10.5a5.5 5.5 0 0 1 0 11H6" fill="none" stroke-width="2.4"/></svg>';
const SHORT = { flash: 'Световая', smoke: 'Дымовая', he: 'Осколочная', molotov: 'Молотов', incendiary: 'Зажигательная', decoy: 'Ложная', vesthelm: 'Жилет и шлем' };
const GEAR = {
  vest: '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M11 3l5 4q4 3 8 0l5-4 3 2v8q0 5 4 6v15q-7 4-16 4T4 34V19q4-1 4-6V5z"/></svg>',
  vesthelm: '<svg viewBox="0 0 66 40" aria-hidden="true"><path d="M11 3l5 4q4 3 8 0l5-4 3 2v8q0 5 4 6v15q-7 4-16 4T4 34V19q4-1 4-6V5zM40 27V19q0-12 12-12t12 12v9h-5l-2-5H46l-1 9q-5 0-5-5z"/></svg>',
  kit: '<svg viewBox="0 0 44 40" aria-hidden="true"><path fill-rule="evenodd" d="M12 3q4 0 4 5 0 3 3 8l3 4 3-4q3-5 3-8 0-5 4-5 5 8-5 19l-2 3q9 2 9 8 0 5-5 5t-6-5l-1-5-1 5q-1 5-6 5t-5-5q0-6 9-8l-2-3Q7 11 12 3zM15 31q-2 1-2 3t2 1 1-4zm14 0q2 1 2 3t-2 1-1-4z"/></svg>',
};
let doll = null;
const p2 = (n) => String(n).padStart(2, '0');

/** Кошелёк, снаряжение и окно магазина. Режим задаёт mode, canBuy(e), timeLeft(), auto(e), defPistol(e). */
export class BuyMode {
  constructor(ctx) { this.ctx = ctx; this.active = false; this.buyOpen = false; }
  // ---------- слоты игрока: 1 основное (если куплено), 2 пистолет, 3 нож ----------
  slots() { const i = this.ctx.me.inv; return [i?.primary || null, !i || i.pistol ? 'pistol' : null, 'knife']; }
  // лучшее из того, что при себе (пистолет можно и выбросить)
  best(e) { return e.inv?.primary || (e.inv?.pistol ? 'pistol' : 'knife'); }

  // ---------- деньги и снаряжение ----------
  resetEnt(e) { e.inv = { primary: null, pistol: this.defPistol(e), nades: [], buys: [], cnt: {} }; e.armor = 0; e.helmet = false; e.kit = false; }
  pay(e, amount) {
    const add = Math.min(amount, ECON.max - e.money);   // выше $16 000 деньги просто не прибавляются
    e.money += add;
    if (e.isMe) { this.ctx.hud.setMoney(e.money); if (add || !amount) this.ctx.hud.moneyFlash(add); }
  }
  payKill(killer, weapon) { this.pay(killer, killReward(weapon)); }
  // показать своё: пистолет нужной модели, деньги, броня; equip — что взять в руки
  syncMe(equip) {
    const c = this.ctx;
    if (c.me.inv.pistol) c.setModePistol(c.me.inv.pistol);
    if (equip) c.equipId(equip, true); else c.refreshSlots();
    c.hud.setMoney(c.me.money); c.hud.setArmor(c.me.armor, c.me.helmet, c.me.kit);
  }

  // ---------- магазин ----------
  itemName(it, e) {
    if (it.name) return it.name;
    if (it.kind === 'pistol') return PISTOLS[it.model || this.defPistol(e)].name;
    return WEAPONS[it.id].name;
  }
  sold(it, e) { return (!it.mode || it.mode === this.mode) && (!it.team || (e.team ? it.team === e.team : it.id !== 'incendiary')); }
  iconOf(it, e) { return it.kind === 'pistol' ? it.model || this.defPistol(e) : it.id; }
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
  // гранат при себе не больше четырёх; за один раунд каждого вида — не больше, чем можно унести
  full(it, e) { return it.kind === 'nade' && (e.inv.nades.length >= NADE_MAX || (this.mode === 'bomb' && (e.inv.cnt?.[it.id] || 0) >= NADE[it.id].max)); }
  buy(id, e) {
    const it = ITEMS[id]; if (!it || !this.sold(it, e) || !this.canBuy(e)) return false;
    const price = this.priceOf(it, e);
    if (price == null || e.money < price || this.full(it, e)) return false;
    const c = this.ctx, inv = e.inv, was = { armor: e.armor, helmet: e.helmet };
    // место занято — прежнее оружие остаётся на земле
    if (e.isMe && !this.vr) { if (it.kind === 'primary' && inv.primary) c.throwGun(inv.primary); else if (it.kind === 'pistol' && inv.pistol) c.throwGun('pistol'); }
    e.money -= price;
    if (inv.gear) delete inv.gear[it.kind];   // купленное — со своим скином, а не с подобранным
    if (it.kind === 'primary') inv.primary = it.id;
    else if (it.kind === 'pistol') inv.pistol = it.model || this.defPistol(e);
    else if (it.kind === 'nade') { inv.nades.push(it.id); (inv.cnt ??= {})[it.id] = (inv.cnt[it.id] || 0) + 1; }
    else if (it.id === 'vest') e.armor = 100;
    else if (it.id === 'vesthelm') { e.armor = 100; e.helmet = true; }
    else if (it.id === 'kit') e.kit = true;
    (inv.buys ??= []).push({ id: it.id, p: price, was });
    if (e.isMe) {
      (this.set ??= []).push(it.id);
      const gun = it.kind === 'primary' ? it.id : it.kind === 'pistol' ? 'pistol' : null;
      this.syncMe(null);
      if (gun) { c.W.ammo[gun] = WEAPONS[gun].mag; c.equipId(gun, true); }   // новое оружие — с полным магазином, остальное как было
      c.audio.buy();
      c.hud.moneyFlash(-price);
    }
    return true;
  }
  // ---------- возврат ----------
  // вернуть можно купленное в этом раунде, пока им не пользовались: не стреляли, не бросали, не выкидывали
  checkBuys() {
    const e = this.ctx.me, inv = e.inv, B = inv?.buys; if (!B?.length) return;
    const A = this.ctx.W.ammo, left = {};
    for (const n of inv.nades) left[n] = (left[n] || 0) + 1;
    const ok = (b) => {
      const it = ITEMS[b.id];
      if (it.kind === 'primary') return inv.primary === it.id && !inv.gear?.primary && A[it.id] === WEAPONS[it.id].mag;
      if (it.kind === 'pistol') return inv.pistol === (it.model || this.defPistol(e)) && !inv.gear?.pistol && A.pistol === WEAPONS.pistol.mag;
      if (it.kind === 'nade') return (left[it.id] = (left[it.id] || 0) - 1) >= 0;
      return it.id === 'kit' ? e.kit : e.armor >= 100 && (it.id === 'vest' || e.helmet);
    };
    const n = B.length; inv.buys = B.filter(ok); if (inv.buys.length !== n) this._buyKey = '';
  }
  // покупка, которую вернёт касание карточки
  refundOf(id, e) { const B = e.inv.buys || []; if (id === 'vest' && B.some((b) => b.id === 'vesthelm')) return null; return B.findLast((b) => b.id === id) || null; }
  refund(id, quiet) {
    const c = this.ctx, e = c.me, inv = e.inv, it = ITEMS[id]; if (!it || !this.canBuy(e)) return false;
    this.checkBuys(); const b = this.refundOf(id, e); if (!b) return false;
    inv.buys.splice(inv.buys.indexOf(b), 1); { const i = this.set?.lastIndexOf(id) ?? -1; if (i >= 0) this.set.splice(i, 1); }
    const add = Math.min(b.p, ECON.max - e.money); e.money += add;
    const cur = c.curId(); let lost = false;
    if (it.kind === 'primary') { inv.primary = null; lost = cur === it.id; }
    else if (it.kind === 'pistol') { inv.pistol = null; lost = cur === 'pistol'; }
    else if (it.kind === 'nade') { inv.nades.splice(inv.nades.lastIndexOf(id), 1); inv.cnt[id]--; lost = cur === id && !inv.nades.includes(id); }
    else if (it.id === 'kit') e.kit = false;
    else { e.armor = b.was.armor; e.helmet = b.was.helmet; }
    this.syncMe(lost ? this.best(e) : null);
    if (!quiet) c.audio.buy();
    c.hud.moneyFlash(add);
    return true;
  }
  refundAll() { const e = this.ctx.me; let n = 0; for (const id of (e.inv.buys || []).map((b) => b.id).reverse()) n += this.refund(id, n > 0); return n; }
  // новый раунд (или жизнь): прошлые покупки уже не вернуть, но можно повторить
  freshBuys(e) {
    if (!e.inv) return; e.inv.buys = []; e.inv.cnt = {}; for (const n of e.inv.nades) e.inv.cnt[n] = (e.inv.cnt[n] || 0) + 1;
    if (e.isMe) { if (this.set?.length) this.prev = this.set; this.set = []; }
  }
  // «Купить предыдущее»: всё, чего из прошлого набора сейчас нет и на что хватает денег
  prevList(e) { const have = {}; return (this.prev || []).filter((id) => { const it = ITEMS[id], p = this.priceOf(it, e); if (it.kind === 'nade') { have[id] = (have[id] || 0) + 1; return have[id] > e.inv.nades.filter((x) => x === id).length && !this.full(it, e); } return p != null; }); }
  buyPrev() { const e = this.ctx.me; for (const id of this.prevList(e)) this.buy(id, e); }
  toggleBuy() { if (this.buyOpen) this.closeBuy(); else this.openBuy(); }
  openBuy() {
    const c = this.ctx;
    if (!this.active || this.buyOpen || this.vr) return;
    if (!this.canBuy(c.me)) { if (!c.me.alive) c.hud.message('Погибшие не покупают', 1.6); return; }
    this.ensureBuyUI(); clearTimeout(this._hideT);
    this.openT = performance.now(); this.buyOpen = true; this.col = -1; this.show = this.press = null; this.info(null); this.warn(null);
    this.ui.root.classList.remove('hidden'); void this.ui.root.offsetWidth; this.ui.root.classList.add('on'); document.body.classList.add('shopping');
    this.shown = c.me.money; this.renderBuy(true);
    c.unlock();
  }
  // silent — закрыть без возврата к игре (пауза, смерть, конец раунда); иначе снова захватить мышь
  closeBuy(silent) {
    if (!this.buyOpen) return;
    this.buyOpen = false; document.body.classList.remove('shopping');
    const r = this.ui?.root; if (r) { r.classList.remove('on'); clearTimeout(this._hideT); this._hideT = setTimeout(() => r.classList.add('hidden'), silent ? 0 : 180); }
    this.ctx.relock(!silent);
  }
  ensureBuyUI() {
    if (this.ui) return;
    const root = document.createElement('div'); root.className = 'shop hidden';
    root.innerHTML = `<div class="sh-box"><div class="sh-warn"></div><div class="sh-time"><span>Оставшееся для покупки время: <b></b></span><span>Минимум в следующем раунде: <b></b></span></div><div class="sh-cats"></div></div>
      <button type="button" class="sh-close"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11"/><path d="M8 8l8 8M16 8l-8 8"/></svg>Назад</button>
      <div class="sh-info"></div><div class="sh-have"></div>
      <div class="sh-bar"><b class="sh-money"></b><button type="button" data-do="back">Вернуть всё <i></i></button><button type="button" data-do="prev">Купить предыдущее</button><button type="button" data-do="auto">Автозакупка</button></div>`;
    document.body.appendChild(root);
    root.addEventListener('click', (ev) => {
      if (!this.buyOpen || ev.timeStamp < this.openT + 350) return;   // «хвост» того же касания, которым магазин открыли
      const b = ev.target.closest('[data-buy]'), d = ev.target.closest('[data-do]')?.dataset.do;
      if (b) { if (!ev.detail) this.tapItem(b.dataset.buy); }   // с клавиатуры; палец и мышь — ниже
      else if (d === 'back') this.refundAll(); else if (d === 'prev') this.buyPrev(); else if (d === 'auto') this.autoMe();
      else if (ev.target.closest('.sh-close')) this.closeBuy();
      if (this.buyOpen) this.renderBuy();
    });
    if (!this.ctx.isTouch) root.addEventListener('pointerover', (ev) => { const b = ev.target.closest('[data-buy]'); if (b) this.info(b.dataset.buy); });
    // карточка: прижал — видно описание, и боец берёт эту вещь в руки; отпустил на ней же — купил, увёл палец в сторону — нет
    const hit = (ev) => document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('[data-buy]')?.dataset.buy || null;
    const press = (id) => { if (id === this.press) return; this.press = id; for (const b of this.ui.cats.querySelectorAll('[data-buy]')) b.classList.toggle('press', b.dataset.buy === id); };
    let held = null, pid = -1;
    root.addEventListener('pointerdown', (ev) => {
      if (!this.buyOpen || held || ev.button > 0) return; const b = ev.target.closest('[data-buy]'); if (!b) return;
      if (b.hasPointerCapture?.(ev.pointerId)) b.releasePointerCapture(ev.pointerId);
      held = b.dataset.buy; pid = ev.pointerId; this.info(held); press(held);
    });
    root.addEventListener('pointermove', (ev) => { if (held && ev.pointerId === pid) press(hit(ev) === held ? held : null); });
    const up = (ev) => {
      if (!held || ev.pointerId !== pid) return; const id = held; held = null; press(null);
      if (ev.type === 'pointerup' && this.buyOpen && hit(ev) === id) { this.tapItem(id); if (this.buyOpen) this.renderBuy(); }
    };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    const q = (s) => root.querySelector(s);
    this.ui = { root, money: q('.sh-money'), time: q('.sh-time'), cats: q('.sh-cats'), info: q('.sh-info'), have: q('.sh-have'), warn: q('.sh-warn'), back: q('[data-do=back]'), prev: q('[data-do=prev]') };
  }
  // касание карточки: купить; купленное сейчас — вернуть; нельзя — цена вспыхивает красным
  tapItem(id) {
    const me = this.ctx.me, it = ITEMS[id]; this.info(id);
    const n = it.kind === 'nade' ? me.inv.nades.filter((x) => x === id).length : 0, can = this.priceOf(it, me) != null;
    if (!can && this.refundOf(id, me)) { this.refund(id); this.warn(null); return; }
    if (this.buy(id, me)) { this.warn(null); return; }
    const el = this.ui.cats.querySelector(`[data-buy="${id}"]`); if (el) { el.classList.remove('no'); void el.offsetWidth; el.classList.add('no'); }
    if (it.kind === 'nade' && (this.full(it, me) || (!can && n))) this.warn('Больше нельзя купить это в текущем раунде');
  }
  warn(t) { const w = this.ui?.warn; if (!w) return; clearTimeout(this._warn); w.classList.toggle('on', !!t); if (t) { w.textContent = t; this._warn = setTimeout(() => w.classList.remove('on'), 2200); } }
  info(id) {
    const el = this.ui.info, it = ITEMS[id]; el.classList.toggle('on', !!it); if (!it) return;
    const me = this.ctx.me, k = this.iconOf(it, me), [L, n] = ABOUT[k] || [[], 0], gun = it.kind === 'primary' || it.kind === 'pistol';
    if (gun) this.show = it.kind === 'pistol' ? { id: 'pistol', model: it.model || this.defPistol(me) } : { id: it.id };   // гранаты и снаряжение боец не показывает
    el.innerHTML = `<b>${this.itemName(it, me)}</b><ul>${L.map((t) => `<li>${t}</li>`).join('')}${n ? `<li class="hard"><em>Сложность:</em> <i class="s${n}">${'★'.repeat(n)}</i></li>` : ''}</ul>${gun ? `<p>Награда за убийство: $${killReward(it.kind === 'pistol' ? 'pistol' : it.id)}</p>` : ''}`;
  }
  // цифра: сначала колонка, потом вещь в ней
  keyBuy(n) {
    if (!this.buyOpen) return; const C = this.ui.cats.children;
    if (this.col < 0) { if (C[n - 1]) this.col = n - 1; } else { const b = C[this.col].querySelectorAll('[data-buy]')[n - 1]; if (b) this.tapItem(b.dataset.buy); this.col = -1; }
    this.renderBuy(true);
  }
  // «Минимум в следующем раунде» — только там, где есть раунды
  nextMin() { return null; }
  // стоит ли игрок в зоне закупки, пока идёт её время; null — зоны нет или время вышло
  zone() { return null; }
  renderBuy(full) {
    const me = this.ctx.me, ui = this.ui; if (!ui) return;
    const t = this.timeLeft(), m = this.nextMin(); ui.time.classList.toggle('on', t != null);
    if (t != null) { const [a, b] = ui.time.querySelectorAll('b'), s = `${p2(t / 60 | 0)}:${p2(t % 60)}`; if (a.textContent !== s) a.textContent = s; b.textContent = m == null ? '' : '$' + m; }
    const key = me.money + '|' + JSON.stringify(me.inv) + me.armor + me.helmet + me.kit + me.team + this.prev;
    if (!full && key === this._buyKey) return;
    this._buyKey = key;
    ui.cats.innerHTML = SHOP.map((cat) => [cat, cat.items.filter((it) => this.sold(it, me))]).filter(([, l]) => l.length).map(([cat, items], ci) =>
      `<div class="sh-cat${ci === this.col ? ' on' : ''}"><h4><i>${ci + 1}</i>${cat.cat}</h4>${items.map((it, i) => {
        const p = this.priceOf(it, me), n = it.kind === 'nade' ? me.inv.nades.filter((x) => x === it.id).length : 0, own = p == null || n > 0, ret = own && this.refundOf(it.id, me), off = p == null || me.money < p || this.full(it, me);
        return `<button type="button" data-buy="${it.id}" class="${it.id === this.press ? 'press ' : ''}${it.kind === 'gear' ? 'gr ' : ''}${own ? 'own ' : ''}${off ? 'off' : ''}"><i>${i + 1}</i><span>${SHORT[it.id] || this.itemName(it, me)}</span>${it.kind === 'gear' ? GEAR[it.id] : svg(this.iconOf(it, me))}${ret ? BACK : ''}<b>$${p ?? it.price}</b></button>`;
      }).join('')}</div>`).join('');
    const sum = (me.inv.buys || []).reduce((a, b) => a + b.p, 0);
    ui.back.disabled = !sum; ui.back.querySelector('i').textContent = sum ? '+$' + sum : '';
    ui.prev.disabled = !this.prevList(me).length;
    // что при себе: основное, пистолет, гранаты и нож
    const inv = me.inv; ui.have.innerHTML = (inv.primary ? svg(inv.primary) : '') + (inv.pistol ? svg(inv.pistol) : '') + `<p>${inv.nades.map(svg).join('')}${svg(this.ctx.cfgOf('knife')?.model || 'butterfly')}</p>`;
  }
  // деньги в магазине не перескакивают, а быстро отсчитываются
  drawShop(dt, renderer, env) {
    this.k = Math.max(0, Math.min(1, (this.k || 0) + (this.buyOpen ? 1 : -1) * dt / 0.18));
    if (!this.k) return;
    const m = this.ctx.me.money; this.shown = Math.abs(m - this.shown) < 1 ? m : this.shown + (m - this.shown) * (1 - Math.exp(-dt * 9)) + Math.sign(m - this.shown) * Math.min(Math.abs(m - this.shown), dt * 300);
    const s = '$' + Math.round(this.shown); if (this.ui.money.textContent !== s) this.ui.money.textContent = s;
    const c = this.ctx, h = c.curId(), q = this.show, id = q ? q.id : h === 'c4' ? this.best(c.me) : h;
    (doll ||= new ShopDoll(env)).draw(dt, renderer, this.k, { team: c.me.team, id, cfg: (q?.model ? c.pistolCfg(q.model) : c.cfgOf(id)) || {} });
  }
  // каждый кадр: закрыть окно, когда покупать уже нельзя; тележка у денег видна, только пока можно купить (как в CS2)
  buyTick() {
    const ok = !this.vr && this.canBuy(this.ctx.me);
    this.ctx.hud.canBuy(ok);
    const z = this.vr ? null : this.zone(this.ctx.me);   // null — сейчас не покупают вовсе
    if (z === false && this._zone) this.ctx.hud.notice('Вы покинули зону закупки');
    this._zone = z;
    this.checkBuys();
    if (this.buyOpen) { if (ok) this.renderBuy(); else this.closeBuy(false); }
  }
  autoMe() { const e = this.ctx.me; if (!e.inv.pistol) this.buy(SHOP[0].items.find((i) => this.sold(i, e) && (i.model || this.defPistol(e)) === this.defPistol(e)).id, e); this.auto(e); }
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
  defPistol(e) { return e.isMe ? this.ctx.myPistol() : (e.pist ??= Math.random() < 0.5 ? 'glock' : 'usp'); }
  canBuy(e) { return this.active && e.alive; }
  timeLeft() { return null; }

  start({ vr }) {
    const c = this.ctx, me = c.me;
    this.active = true; this.vr = !!vr; me.team = null; this.prev = this.set = null;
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
    me.money = ECON.max; me.armor = 0; me.helmet = false; me.inv.nades = []; me.inv.pistol ||= this.defPistol(me); this.freshBuys(me);
    if (this.vr) this.auto(me);   // меню в очках не открыть — закупка сама
    this.syncMe(this.best(me));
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
