// Сенсорное управление для телефонов и планшетов.
// Левая половина экрана — плавающий джойстик (дотянуть до края вперёд = бег),
// правая — обзор пальцем. Кнопка огня тоже поворачивает камеру, пока палец на ней.

import { touchLayout } from './touchedit.js?v=202701011906';
import { NADE_IDS } from './weapons.js?v=202701011906';
import { ICONS } from './icons.js?v=202701011906';
const CART = '<svg viewBox="0 0 24 22.5" aria-hidden="true"><path d="M0 1.25H4.6L7.5 5.1H22.5L20.7 12.6H8" fill="none" stroke="#fff" stroke-width="2.45"/><path d="M7.2 14.8h14v2.45h-14z" fill="#fff"/><circle cx="9.9" cy="20.2" r="2.25" fill="#fff"/><circle cx="18.5" cy="20.2" r="2.25" fill="#fff"/></svg>';
const LOB = '<svg viewBox="0 0 24 24" width="27" height="27" aria-hidden="true"><path d="M3 19C5 8 13 5 19 13" fill="none" stroke="#fff" stroke-width="2.4" stroke-dasharray="3.4 2.4"/><circle cx="19" cy="16.5" r="3.6" fill="#fff"/></svg>';
const DROP = (() => { const [w, h, d] = ICONS.ak; return `<svg viewBox="0 0 ${w} ${h + 62}" aria-hidden="true"><path fill-rule="evenodd" fill="#fff" d="${d}"/><path fill="#fff" d="M94 68h12v9H94zM94 82h12v9H94zM86 97h28l-14 17z"/></svg>`; })();
const BTNS = [
  // id, подпись, класс позиции, режим: hold — пока держишь, toggle — переключатель, tap — одно нажатие
  ['fire', '', 'fire', 'hold'],
  ['fire2', '', 'fire2', 'hold'],
  ['ads', '◎', 'ads', 'toggle'],     // прицел — только у AWP; с ножом — сильный удар (держать)
  ['reload', 'R', 'reload', 'tap'],
  ['jump', '⤒', 'jump', 'hold'],
  ['crouch', '⤓', 'crouch', 'toggle'],
  ['next', '⇄', 'next', 'tap'],
  ['drop', DROP, 'drop', 'tap'],    // выбросить оружие из рук
  ['light', '🔦', 'light', 'tap'],
  ['hands', '🤚', 'hands', 'tap'],   // сменить руку (как H в CS2)
  ['pause', 'II', 'pause', 'tap'],
  ['use', '✋', 'use', 'hold'],      // заложить / обезвредить бомбу (режим «Закладка бомбы»), взять оружие с земли
  ['buy', CART, 'buy', 'tap'],      // магазин: тёмный круг с белой тележкой, виден только пока можно покупать
];
const STICK_R = 56;

export class TouchControls {
  // cb: { look(dx, dy), reload(), next(), light(), hands(), pause(), tap() — касание карточки оружия, wheel(open, take), wheelMove(dx, dy, dead), buy() }
  constructor(cb) {
    this.cb = cb;
    this.mx = 0; this.my = 0; this.sprint = false;
    this.fire = false; this.ads = false; this.jump = false; this.crouch = false; this.use = false;
    this.active = false;
    this.touches = new Map(); // identifier → {kind, x, y, ox, oy, btn}
    document.documentElement.classList.add('touch');

    const root = this.root = document.createElement('div');
    root.id = 'touch'; root.className = 'hidden';
    root.innerHTML = `<div id="t-look"></div><div id="t-move"></div>
      <div id="t-stick" class="hidden"><i></i></div>
      ${BTNS.map(([id, label, cls]) => `<button type="button" class="t-btn t-${cls}" data-b="${id}" aria-label="${id}">${label}</button>`).join('')}`;
    document.body.appendChild(root);
    this.stick = root.querySelector('#t-stick'); this.knob = this.stick.firstElementChild;
    this.btn = {};
    for (const el of root.querySelectorAll('.t-btn')) this.btn[el.dataset.b] = el;

    this.layout = touchLayout(this.btn);   // своя раскладка кнопок (Настройки → «Кнопки на экране»)
    const opt = { passive: false };
    root.addEventListener('touchstart', (e) => this._start(e), opt);
    root.addEventListener('touchmove', (e) => this._move(e), opt);
    root.addEventListener('touchend', (e) => this._end(e), opt);
    root.addEventListener('touchcancel', (e) => this._end(e), opt);
    root.addEventListener('contextmenu', (e) => e.preventDefault());

    // карточка оружия: касание — перезарядка или осмотр; удержать — колесо, вести палец к нужному и отпустить
    // карточка гранат: касание — достать, ещё раз — следующая; удержать — колесо только из гранат
    for (const [card, nade] of [[document.getElementById('wcard'), false], [document.getElementById('ncard'), true]]) { let w = null;
    const find = (e) => [...e.changedTouches].find(t => t.identifier === w?.id);
    card?.addEventListener('touchstart', (e) => {
      if (!this.active) return;
      e.preventDefault();
      if (w) return; const t = e.changedTouches[0];
      w = { id: t.identifier, x: t.clientX, y: t.clientY, t0: e.timeStamp, open: false }; w.T = setTimeout(() => { w.open = !!this.cb.wheel?.(true, false, nade); }, 180);
    }, opt);
    card?.addEventListener('touchmove', (e) => {
      const t = find(e); if (!t) return; e.preventDefault();
      const dx = t.clientX - w.x, dy = t.clientY - w.y;
      if (Math.hypot(dx, dy) > 16) w.moved = true;
      if (!w.open && w.moved) { clearTimeout(w.T); w.open = !!this.cb.wheel?.(true, false, nade); }
      if (w.open) this.cb.wheelMove?.(dx, dy, 16);
    }, opt);
    const up = (e) => { if (!find(e)) return; e.preventDefault(); clearTimeout(w.T); const ok = e.type === 'touchend', tap = ok && !w.moved && e.timeStamp - w.t0 < 230;   // время касания, а не таймера: в просевшем кадре колесо могло успеть открыться
      if (w.open) this.cb.wheel?.(false, ok && !tap); if (tap || (ok && !w.open)) nade ? this.cb.nade?.() : this.cb.tap?.(); w = null; };
    card?.addEventListener('touchend', up, opt); card?.addEventListener('touchcancel', up, opt); }
    document.getElementById('pick')?.addEventListener('touchstart', (e) => { if (!this.active) return; e.preventDefault(); this.cb.take?.(); }, opt);
    // жесты браузера (масштаб двумя пальцами, двойной тап) в игре не нужны
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    this.rotate = document.getElementById('rotate-hint');
  }

  setActive(on) {
    if (on === this.active) return;
    this.active = on;
    this.root.classList.toggle('hidden', !on);
    document.documentElement.classList.toggle('touch-play', on);
    if (!on) this.reset();
  }
  // режим игры: в «Закладке бомбы» видна кнопка «действие»
  setMode(mode) { this.root.classList.toggle('bm', mode === 'bomb'); if (mode !== 'bomb') this.use = false; }


  reset() {
    this.touches.clear();
    this.mx = this.my = 0; this.sprint = false;
    this.fire = false; this.jump = false; this.use = false;
    this.stick.classList.add('hidden');
    for (const b of Object.values(this.btn)) b.classList.remove('down');
  }
  // оружие в руках: прицел есть только у AWP, с ножом та же кнопка — сильный удар; при смене оружия прицел снимается
  setWeapon(id) {
    const nade = NADE_IDS.includes(id); this.stab = id === 'knife' || nade; this.unscope();   // граната: огонь — бросок, эта кнопка — бросок снизу (обе — средний)
    if (nade) this.btn.ads.innerHTML = LOB; else this.btn.ads.textContent = this.stab ? '🗡' : '◎';
    this.btn.ads.classList.toggle('hidden', id !== 'sniper' && !this.stab); this.btn.drop.classList.toggle('no', id === 'knife');
  }
  unscope() { this.ads = false; this.btn.ads.classList.remove('on'); }
  // прицел и присед сбрасываются при смерти/выходе
  clearToggles() { this.unscope(); this.crouch = false; this.btn.crouch.classList.remove('on'); }

  // полный экран и альбомная ориентация — только из обработчика нажатия
  enterFullscreen() {
    const el = document.documentElement;
    try {
      if (!document.fullscreenElement && el.requestFullscreen) {
        const p = el.requestFullscreen({ navigationUI: 'hide' });
        p?.then(() => screen.orientation?.lock?.('landscape').catch(() => { })).catch(() => { });
      } else screen.orientation?.lock?.('landscape').catch(() => { });
    } catch { }
  }

  _start(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const el = t.target.closest?.('[data-b]') || document.elementFromPoint(t.clientX, t.clientY)?.closest?.('#touch [data-b]');
      const rec = { kind: 'look', x: t.clientX, y: t.clientY, ox: t.clientX, oy: t.clientY, btn: null };
      if (el) {
        const id = el.dataset.b; rec.kind = 'btn'; rec.btn = id;
        const mode = BTNS.find(b => b[0] === id)[3];
        el.classList.add('down');
        if (id === 'fire' || id === 'fire2') this.fire = true;
        else if (id === 'jump') this.jump = true;
        else if (id === 'use') this.use = true;
        else if (id === 'ads' && this.stab) this.ads = true;
        else if (mode === 'toggle') { this[id] = !this[id]; el.classList.toggle('on', this[id]); }
        else this.cb[id]?.();
      } else if (t.clientX < innerWidth * 0.4 && !this._stickId()) {
        rec.kind = 'stick';
        this.stick.classList.remove('hidden');
        this.stick.style.transform = `translate(${t.clientX}px,${t.clientY}px)`;
        this.knob.style.transform = 'translate(0px,0px)';
      }
      this.touches.set(t.identifier, rec);
    }
  }
  _stickId() { for (const r of this.touches.values()) if (r.kind === 'stick') return true; return false; }

  _move(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const r = this.touches.get(t.identifier); if (!r) continue;
      const dx = t.clientX - r.x, dy = t.clientY - r.y;
      r.x = t.clientX; r.y = t.clientY;
      if (r.kind === 'stick') {
        let vx = r.x - r.ox, vy = r.y - r.oy;
        const len = Math.hypot(vx, vy);
        // палец ушёл далеко — база едет за ним
        if (len > STICK_R * 1.6) { const k = (len - STICK_R * 1.6) / len; r.ox += vx * k; r.oy += vy * k; vx = r.x - r.ox; vy = r.y - r.oy; this.stick.style.transform = `translate(${r.ox}px,${r.oy}px)`; }
        const l2 = Math.hypot(vx, vy), c = Math.min(1, l2 / STICK_R);
        const nx = l2 ? vx / l2 : 0, ny = l2 ? vy / l2 : 0;
        const dead = c < 0.12 ? 0 : (c - 0.12) / 0.88;
        this.mx = nx * dead; this.my = -ny * dead;
        this.sprint = l2 > STICK_R * 1.15 && -ny > 0.7;
        this.knob.style.transform = `translate(${nx * Math.min(l2, STICK_R)}px,${ny * Math.min(l2, STICK_R)}px)`;
        this.stick.classList.toggle('run', this.sprint);
      } else if (r.kind === 'look' || r.btn === 'fire') {
        if (dx || dy) this.cb.look?.(dx, dy);
      }
    }
  }

  _end(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const r = this.touches.get(t.identifier); if (!r) continue;
      this.touches.delete(t.identifier);
      if (r.kind === 'stick') { this.mx = this.my = 0; this.sprint = false; this.stick.classList.add('hidden'); this.stick.classList.remove('run'); }
      if (r.kind === 'btn') {
        const still = [...this.touches.values()].some(o => o.btn === r.btn);
        if (!still) this.btn[r.btn].classList.remove('down');
        if (r.btn === 'fire' || r.btn === 'fire2') this.fire = [...this.touches.values()].some(o => o.btn === 'fire' || o.btn === 'fire2');
        if (r.btn === 'jump' && !still) this.jump = false;
        if (r.btn === 'ads' && this.stab && !still) this.ads = false;
        if (r.btn === 'use' && !still) this.use = false;
      }
    }
  }
}
