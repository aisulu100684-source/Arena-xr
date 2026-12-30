// Сенсорное управление для телефонов и планшетов.
// Левая половина экрана — плавающий джойстик (дотянуть до края вперёд = бег),
// правая — обзор пальцем. Кнопка огня тоже поворачивает камеру, пока палец на ней.

const BTNS = [
  // id, подпись, класс позиции, режим: hold — пока держишь, toggle — переключатель, tap — одно нажатие
  ['fire', '', 'fire', 'hold'],
  ['fire2', '', 'fire2', 'hold'],
  ['ads', '◎', 'ads', 'toggle'],
  ['reload', 'R', 'reload', 'tap'],
  ['jump', '⤒', 'jump', 'hold'],
  ['crouch', '⤓', 'crouch', 'toggle'],
  ['next', '⇄', 'next', 'tap'],
  ['inspect', '👁', 'inspect', 'tap'],
  ['light', '🔦', 'light', 'tap'],
  ['hands', '🤚', 'hands', 'tap'],   // сменить руку (как H в CS2)
  ['pause', 'II', 'pause', 'tap'],
  ['use', '✋', 'use', 'hold'],      // заложить / обезвредить бомбу (режим «Закладка бомбы»)
  ['buy', '$', 'buy', 'tap'],        // магазин
];
const STICK_R = 56;

export class TouchControls {
  // cb: { look(dx, dy), reload(), next(), inspect(), light(), hands(), pause(), equip(i), swap(i), buy() }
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

    const opt = { passive: false };
    root.addEventListener('touchstart', (e) => this._start(e), opt);
    root.addEventListener('touchmove', (e) => this._move(e), opt);
    root.addEventListener('touchend', (e) => this._end(e), opt);
    root.addEventListener('touchcancel', (e) => this._end(e), opt);
    root.addEventListener('contextmenu', (e) => e.preventDefault());

    // смена оружия касанием по полоске оружия в HUD
    const bar = document.getElementById('weapon-bar');
    bar?.addEventListener('touchstart', (e) => {
      const el = e.target.closest('div[data-i]');
      if (!el || !this.active) return;
      const sw = e.target.closest('[data-sw]');   // ↺ на карточке — другое оружие в этот слот
      e.preventDefault(); if (sw) this.cb.swap?.(+sw.dataset.sw); else this.cb.equip?.(+el.dataset.i);
    }, opt);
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
  // режим игры: в «Закладке бомбы» видны кнопки «действие» и «магазин»
  setMode(mode) { this.root.classList.toggle('bm', mode === 'bomb'); if (mode !== 'bomb') this.use = false; }

  reset() {
    this.touches.clear();
    this.mx = this.my = 0; this.sprint = false;
    this.fire = false; this.jump = false; this.use = false;
    this.stick.classList.add('hidden');
    for (const b of Object.values(this.btn)) b.classList.remove('down');
  }
  // прицел и присед сбрасываются при смерти/выходе
  clearToggles() { this.ads = false; this.crouch = false; this.btn.ads.classList.remove('on'); this.btn.crouch.classList.remove('on'); }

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
        if (r.btn === 'use' && !still) this.use = false;
      }
    }
  }
}
