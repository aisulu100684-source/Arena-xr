// Экран выбора стороны в режиме «Закладка бомбы»: слева террористы, справа спецназ, на фоне — карта.
import { ICONS } from './teamicons.js?v=202701020739';
import { BOT_NAMES } from './bots.js?v=202701020739';

const svg = (inner, cls = '') => `<svg class="${cls}" viewBox="0 0 512 512" aria-hidden="true">${inner}</svg>`;
const path = (d, tf = '') => `<path d="${d}"${tf ? ` transform="${tf}"` : ''}/>`;
const STAR = 'M256 0l33 100h105l-85 62 33 100-86-62-86 62 33-100-85-62h105z';
const EMBLEM = {
  T: svg(path(ICONS.sabres, 'translate(46 122) scale(.82)') + path(STAR, 'translate(64 0) scale(.75)'), 'tp-emblem'),
  CT: svg(path(ICONS.laurels) + path(ICONS.shield, 'translate(143 120) scale(.44)'), 'tp-emblem'),
};
const TITLE = { T: 'Террористы', CT: 'Спецназ' };
// шрифт заголовков — заранее: с запасным, более широким, «Террористы» не помещаются в свою половину
for (const f of ["800 20px 'Sofia XC'", "700 20px 'Sofia SC'"]) document.fonts?.load(f, 'ТерCT').catch(() => { });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Кто за кого: поровну ботов в обеих командах и место для игрока; лишний бот идёт против игрока.
// Номера ботов те же, что в игре (bomb.js), — имена на экране и в матче совпадают.
export function teamBots(n, my) {
  const k = Math.floor(n / 2), seq = (a, len) => Array.from({ length: len }, (_, i) => a + i), t = { T: seq(0, k), CT: seq(k, k) };
  if (n % 2 && my) t[my === 'T' ? 'CT' : 'T'].push(n - 1);
  return t;
}

// состав для игры с ботами
export function botRoster(n, my) {
  const t = teamBots(n, my), L = (s) => t[s].map((i) => ({ name: BOT_NAMES[i % BOT_NAMES.length], bot: true }));
  return { T: L('T'), CT: L('CT'), size: Math.floor(n / 2) + 1 };
}

let root = null, timer = 0, liveT = 0;
export function cancelTeamPick() { cancel?.(); }
export function closeTeamPick() { clearTimeout(timer); clearInterval(liveT); removeEventListener('keydown', onKey, true); root?.remove(); root = null; }
let cancel = null;
function onKey(e) { if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel?.(); } }

// roster(my) — кто в командах ({ T: [{ name, bot }], CT, size }; full — почему в команду нельзя); live — состав меняется, обновлять (онлайн);
// cur() — команда, в которой игрок уже играет (смена из паузы), wait() — сколько секунд ещё нельзя менять
export function openTeamPick({ mapName, me, roster, live, cur, wait, onPick, onCancel }) {
  closeTeamPick();
  root = document.createElement('div'); root.id = 'team-pick';
  const row = (icon, name, cls = '') => `<li class="${cls}"><i>${icon ? svg(path(icon)) : '?'}</i><span>${esc(name)}</span></li>`;
  const fill = (my) => {
    const t = roster(my);
    root.style.setProperty('--rows', t.size);
    for (const s of ['T', 'CT']) {
      const el = root.querySelector(`[data-team=${s}]`), rows = t[s].map((p) => row(p.bot ? ICONS[p.name] : ICONS.me, p.name));
      const mine = (my || cur?.()) === s; if (mine) rows.unshift(row(ICONS.me, me, 'me'));
      const n = `Игроков: ${rows.length} из ${t.size}` + (t[s].full && !my && !mine ? ' · ' + t[s].full : '');
      while (rows.length < t.size) rows.push(row('', '', 'free'));
      const html = rows.join(''); if (el.dataset.h !== html) { el.dataset.h = html; el.querySelector('ul').innerHTML = html; }
      el.querySelector('.tp-n').textContent = n;
      el.disabled = !my && !mine && !!t[s].full;
      el.classList.toggle('on', mine);
    }
    return t;
  };
  const side = (s) => `<button type="button" class="tp-side" data-team="${s}"><span class="tp-col">${EMBLEM[s]}<b>${TITLE[s]}</b><span class="tp-n"></span><em>Вы в команде</em><ul></ul></span></button>`;
  root.innerHTML = side('T') + side('CT') + `<div class="tp-bar"><div class="tp-map">${svg(path(ICONS.bomb))}<b>Закладка бомбы</b><span>${esc(mapName)}</span></div>
    <button type="button" class="tp-btn tp-cancel"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11"/><path d="M8 8l8 8M16 8l-8 8"/></svg>Отмена</button>
    <button type="button" class="tp-btn tp-auto"><svg viewBox="0 0 24 24" class="ln"><path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1M21 2.5v5h-5"/></svg>Выбрать за меня</button></div>
    <div class="tp-warn"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M12 2L23 21.5H1zM11 9h2l-.3 6h-1.4zM11 16.6h2v2h-2z"/></svg><span></span></div>`;
  fill(null);
  if (live) liveT = setInterval(() => fill(null), 500);
  cancel = () => { if (root?.classList.contains('done')) return; closeTeamPick(); onCancel(); };
  const warn = (n) => {
    const w = root.querySelector('.tp-warn'); w.lastElementChild.textContent = `Сменить команду можно через ${n} сек.`; w.classList.add('on');
    clearTimeout(timer); timer = setTimeout(() => w.classList.remove('on'), 1800);
  };
  const choose = (my) => {
    if (root.classList.contains('done')) return;
    if (cur && my === cur()) { cancel(); return; }   // уже в этой команде — ничего не меняется
    const left = wait?.() || 0; if (left > 0) { warn(left); return; }
    root.classList.add('done'); clearInterval(liveT); fill(my); removeEventListener('keydown', onKey, true);
    onPick(my);   // матч запускаем прямо в нажатии: иначе браузер не даст захватить мышь или войти в VR
    timer = setTimeout(() => { root?.classList.add('out'); timer = setTimeout(closeTeamPick, 260); }, 750);   // показать, в какой команде игрок
  };
  root.querySelectorAll('.tp-side').forEach((b) => b.addEventListener('click', () => choose(b.dataset.team)));
  root.querySelector('.tp-auto').addEventListener('click', () => {
    // туда, где меньше людей; поровну — случайно
    const t = roster(null), n = (s) => t[s].filter((p) => !p.bot).length, d = n('T') - n('CT');
    if (cur) { const my = cur(), o = my === 'T' ? 'CT' : 'T'; choose(!t[o].full && n(o) < n(my) && Math.random() < 0.5 ? o : my); return; }
    choose(d < 0 || (d === 0 && Math.random() < 0.5) ? 'T' : 'CT');
  });
  root.querySelector('.tp-cancel').addEventListener('click', () => cancel());
  addEventListener('keydown', onKey, true);
  document.body.append(root);
}
