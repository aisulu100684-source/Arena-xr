// Раскладка кнопок на телефоне: где стоит, размер, прозрачность, скрыта ли. Хранится в settings.tl: { кнопка: { x, y, r, b, s, o, off, w, h } }.
// x, y — отступ от ближнего края (r — от правого, b — от нижнего) без выреза экрана: на другом экране кнопка остаётся у своего края.
import { settings, saveSettings, onSettingsChange } from './settings.js?v=202701020952';
import { ICONS } from './icons.js?v=202701020952';

const $ = (id) => document.getElementById(id);
const HUD = { wcard: 'wcard', ncard: 'ncard', hp: 'hud-bottom', cash: 'bm-cash', radar: 'radar' }, GROWS = new Set(['hp', 'cash']);   // у этих ширина меняется — держатся углом, а не серединой
const KEEP = new Set(['pause', 'fire']);   // без паузы и огня не остаться
const lim = (v, a, b) => Math.max(a, Math.min(b, v));

export function touchLayout(btns) {
  const els = { ...btns }; for (const k in HUD) { const e = $(HUD[k]); if (e) els[k] = e; }
  const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;inset:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'; document.body.appendChild(probe);
  const inset = () => { const c = getComputedStyle(probe); return { l: parseFloat(c.paddingLeft) || 0, r: parseFloat(c.paddingRight) || 0, t: parseFloat(c.paddingTop) || 0, b: parseFloat(c.paddingBottom) || 0 }; };
  let L = settings.tl || {}, ed = null;

  const axis = (a, size, far, v, A, B) => `clamp(${(a * size).toFixed(1)}px, ${far ? `calc(100% - env(safe-area-inset-${B}) - ${v}px)` : `calc(env(safe-area-inset-${A}) + ${v}px)`}, calc(100% - ${((1 - a) * size).toFixed(1)}px))`;
  function put(k) {
    const el = els[k], e = L[k], S = el.style; el.classList.toggle('tl-off', !!e?.off);
    if (!e) { for (const p of ['position', 'left', 'top', 'right', 'bottom', 'transform', 'transformOrigin', 'opacity']) S[p] = ''; return; }
    const g = GROWS.has(k), ax = g ? +e.r : 0.5, ay = g ? +e.b : 0.5;
    S.position = 'fixed'; S.right = S.bottom = 'auto'; S.left = axis(ax, e.w * e.s, e.r, e.x, 'left', 'right'); S.top = axis(ay, e.h * e.s, e.b, e.y, 'top', 'bottom');
    S.transformOrigin = `${ax * 100}% ${ay * 100}%`; S.transform = `translate(${-ax * 100}%,${-ay * 100}%) scale(${e.s})`; S.opacity = e.o < 1 ? e.o : '';
  }
  const apply = () => { for (const k in els) put(k); };
  apply(); onSettingsChange((key) => { if (!ed && (key === '*' || key === 'tl')) { L = settings.tl || {}; apply(); } });

  // поставить так, чтобы левый верхний угол оказался в (x, y)
  function set(k, x, y, more) {
    const el = els[k], o = L[k] || { s: 1, o: 1 }, e = { ...o, ...more, w: el.offsetWidth, h: el.offsetHeight }, W = innerWidth, H = innerHeight, i = inset(), w = e.w * e.s, h = e.h * e.s, g = GROWS.has(k);
    x = lim(x, 0, W - w); y = lim(y, 0, H - h); e.r = x + w / 2 > W / 2; e.b = y + h / 2 > H / 2;
    const px = x + (g ? +e.r : 0.5) * w, py = y + (g ? +e.b : 0.5) * h; e.x = +(e.r ? W - i.r - px : px - i.l).toFixed(1); e.y = +(e.b ? H - i.b - py : py - i.t).toFixed(1);
    // карточка гранат висит под карточкой оружия: сдвинули одну — вторая остаётся на месте
    const pair = k === 'wcard' ? 'ncard' : ''; if (pair && !L[pair]) { const q = els[pair].getBoundingClientRect(); set(pair, q.left, q.top); }
    L[k] = e; put(k);
  }

  function open() {
    if (ed) return; L = { ...L }; const html = document.documentElement, was = html.classList.contains('touch-play'); html.classList.add('touch-play', 'tl-edit');
    // до первого боя карточки пустые — показываем силуэты
    const art = (id) => { const [w, h, d] = ICONS[id]; return [`0 0 ${w} ${h}`, d]; }; { const s = els.wcard?.querySelector('svg'); if (s && !s.hasAttribute('viewBox')) { const [v, d] = art('ak'); s.setAttribute('viewBox', v); s.firstElementChild.setAttribute('d', d); els.wcard.querySelector('p i').textContent = ''; } }
    { const b = els.ncard?.firstElementChild; if (b && !b.firstChild) { const [v, d] = art('he'); b.innerHTML = `<svg viewBox="${v}" aria-hidden="true"><path fill-rule="evenodd" d="${d}"/></svg>`; } }
    ed = document.createElement('div'); ed.id = 'tl-ed';
    ed.innerHTML = `<i id="tl-sel"></i><div id="tl-bar"><label>Размер<input type="range" id="tl-s" min="0.6" max="2" step="0.02"></label><label>Прозрачность<input type="range" id="tl-o" min="0" max="0.85" step="0.01"></label>
      <div><button type="button" id="tl-hide" aria-label="Скрыть кнопку"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12c4-7.5 16-7.5 20 0-4 7.5-16 7.5-20 0z"/><circle cx="12" cy="12" r="3.2"/><path class="x" d="M4 3l16 18"/></svg></button><button type="button" id="tl-reset">Сбросить</button><button type="button" id="tl-no">Отмена</button><button type="button" id="tl-ok" class="primary">Готово</button></div></div>`;
    document.body.appendChild(ed);
    const bar = $('tl-bar'), ring = $('tl-sel'), s = $('tl-s'), o = $('tl-o'), hide = $('tl-hide'); let sel = 'fire', drag = null;
    const mark = () => {
      const q = els[sel].getBoundingClientRect(), e = L[sel]; ring.style.cssText = `left:${q.left - 4}px;top:${q.top - 4}px;width:${q.width + 8}px;height:${q.height + 8}px;border-radius:${(btns[sel] && sel !== 'pause') || sel === 'radar' ? '50%' : '12px'}`;
      s.value = e?.s ?? 1; o.value = 1 - (e?.o ?? 1); hide.disabled = KEEP.has(sel); hide.classList.toggle('on', !!e?.off);
    };
    const change = (more, mid) => { const q = els[sel].getBoundingClientRect(), k = more.s ? more.s / (L[sel]?.s ?? 1) : 1; set(sel, q.left + q.width * (1 - k) / 2, q.top + q.height * (1 - k) / 2, more); mark(); };   // размер растёт из середины
    s.oninput = () => change({ s: +s.value }); o.oninput = () => change({ o: +(1 - o.value).toFixed(2) }); hide.onclick = () => change({ off: !L[sel]?.off });
    $('tl-reset').onclick = () => { L = {}; apply(); mark(); };
    const close = (save) => { removeEventListener('resize', mark); ed.remove(); ed = null; html.classList.remove('tl-edit'); if (!was) html.classList.remove('touch-play'); if (save) { settings.tl = Object.keys(L).length ? L : null; saveSettings('tl'); } L = settings.tl || {}; apply(); };
    $('tl-no').onclick = () => close(false); $('tl-ok').onclick = () => close(true);
    const pick = (x, y) => { let b = null, bd = 1e9; for (const k in els) { const q = els[k].getBoundingClientRect(); if (!q.width || x < q.left - 8 || x > q.right + 8 || y < q.top - 8 || y > q.bottom + 8) continue; const d = Math.hypot((x - q.left - q.width / 2) / q.width, (y - q.top - q.height / 2) / q.height); if (d < bd) { bd = d; b = k; } } return b; };
    ed.addEventListener('pointerdown', (e) => {
      if (drag || e.target.closest('button,input')) return; e.preventDefault();
      const own = e.target.closest('#tl-bar'), k = own ? null : pick(e.clientX, e.clientY); if (!own && !k) return;
      const q = (own ? bar : els[k]).getBoundingClientRect(); drag = { id: e.pointerId, k, x: e.clientX, y: e.clientY, dx: e.clientX - q.left, dy: e.clientY - q.top, go: false }; ed.setPointerCapture(e.pointerId); if (k) { sel = k; mark(); }
    });
    ed.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return; if (!drag.go && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return; drag.go = true;   // касание только выбирает
      const x = e.clientX - drag.dx, y = e.clientY - drag.dy;
      if (drag.k) { bar.classList.add('dim'); set(drag.k, x, y); mark(); } else { const q = bar.getBoundingClientRect(); bar.style.left = lim(x, 0, innerWidth - q.width) + 'px'; bar.style.top = lim(y, 0, innerHeight - q.height) + 'px'; bar.style.bottom = 'auto'; bar.style.transform = 'none'; }
    });
    const end = (e) => { if (drag?.id !== e.pointerId) return; drag = null; bar.classList.remove('dim'); }; ed.addEventListener('pointerup', end); ed.addEventListener('pointercancel', end);
    addEventListener('resize', mark); mark();
  }
  return { open, get editing() { return !!ed; } };
}
