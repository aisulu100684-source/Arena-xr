// Экран наблюдения: сверху счёт и живые по командам, слева своя команда, снизу — за кем смотрим: здоровье, имя, значок, оружие, патроны.
import { ICONS as EMB } from './teamicons.js?v=202701020952';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MAN = '<svg viewBox="0 0 10 26"><circle cx="5" cy="3.1" r="3.1"/><path d="M1.2 9.2C1.2 7.9 2 7.2 3.2 7.2h3.6C8 7.2 8.8 7.9 8.8 9.2V17H7.5v9h-5v-9H1.2z"/></svg>';
const SHIELD = '<path d="M12 1.5c3 2 6.3 2.8 9.5 2.9v9.3c0 5.2-4 8.6-9.5 10.8C6.5 22.3 2.5 18.9 2.5 13.7V4.4C5.7 4.3 9 3.5 12 1.5z"/>';
const KIT = '<svg class="k" viewBox="0 0 24 24"><path d="M6.2 2.2C4.2 5 5 8.6 8 10.3l1.7 1L5 20.6c-.5 1 .1 1.8.9 2.1.9.4 1.7 0 2.1-.9L12 13.7l4 8.1c.4.9 1.2 1.3 2.1.9.8-.3 1.4-1.1.9-2.1l-4.7-9.3 1.7-1c3-1.7 3.8-5.3 1.8-8.1L14.7 7.6 12 9.3 9.3 7.6z"/></svg>';
const SKULL = '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 2C6.5 2 3 5.7 3 10.3c0 2.9 1.3 4.9 3.3 6.2V20c0 1 .7 1.7 1.7 1.7h8c1 0 1.7-.7 1.7-1.7v-3.5c2-1.3 3.3-3.3 3.3-6.2C21 5.7 17.5 2 12 2zM8.3 9a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6zm7.4 0a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6zM12 13.8l1.3 2.6h-2.6z"/></svg>';
const C4 = '<svg class="c" viewBox="0 0 120 84"><path fill-rule="evenodd" d="M4 22h20v56H4zM26 22h8v56h-8zM36 22h8v8h-8zM86 22h8v56h-8zM96 22h20v56H96zM36 32h48v36H36zM41 37v10h38V37zM61 5h10v14H61z"/></svg>';
// у каждого свой значок: у ботов — по имени, у игроков — по имени выбирается из тех же
const NAMES = Object.keys(EMB).filter((k) => /^[А-Я]/.test(k));
const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };
const look = new Map();
export function avatarOf(e) {
  const k = e.name; let a = look.get(k);
  if (!a) { const h = hash(k); look.set(k, a = `<svg viewBox="0 0 512 512" style="background:linear-gradient(160deg,hsl(${h % 360} 42% 46%),hsl(${(h + 30) % 360} 48% 27%))"><path transform="translate(77 77) scale(.7)" fill="#fff" fill-opacity=".92" d="${EMB[k] || EMB[NAMES[h % NAMES.length]]}"/></svg>`); }
  return a;
}
const set = (el, v) => { if (el._v !== v) { el._v = v; el.textContent = v; } };
const html = (el, v) => { if (el._v !== v) { el._v = v; el.innerHTML = v; } };

export class SpecHud {
  constructor(pick) {
    const r = this.root = $('sp'); this.on = false; this.pick = pick;
    r.innerHTML = `<div class="sp-top"><div class="sp-t ct"><span>Спецназ</span><p></p></div><b class="ct"></b><div class="sp-time"><b></b><span></span></div><b class="t"></b><div class="sp-t t"><p></p><span>Террористы</span></div></div>
<div class="sp-list"></div>
<div class="sp-bot"><div class="sp-hp"><svg viewBox="0 0 24 26">${SHIELD}<text x="12" y="16.5"></text></svg><b></b><i><u></u></i></div>
<div class="sp-card"><b class="sp-name"></b><em class="sp-kill">${SKULL}<b></b></em><div class="sp-ava"></div><p><b></b><i></i></p></div>
<div class="sp-ammo"><b></b><i><u></u></i></div></div>
<button type="button" class="sp-board" aria-label="Счёт"><svg viewBox="0 0 24 18"><path d="M0 0h6v4.5H0zM7.5 0h7.5v4.5H7.5zM16.5 0H24v4.5h-7.5zM0 6.7h6v4.6H0zM7.5 6.7h7.5v4.6H7.5zM16.5 6.7H24v4.6h-7.5zM0 13.5h6V18H0zM7.5 13.5h7.5V18H7.5zM16.5 13.5H24V18h-7.5z"/></svg></button>`;
    const q = (s) => r.querySelector(s);
    this.el = { ctN: q('.sp-top>b.ct'), tN: q('.sp-top>b.t'), ctM: q('.sp-t.ct p'), tM: q('.sp-t.t p'), time: q('.sp-time b'), rnd: q('.sp-time span'), list: q('.sp-list'), shield: q('.sp-hp svg'), arm: q('.sp-hp text'), hp: q('.sp-hp b'), hpF: q('.sp-hp u'),
      card: q('.sp-card'), name: q('.sp-name'), kill: q('.sp-kill'), killN: q('.sp-kill b'), ava: q('.sp-ava'), gun: q('.sp-card p b'), skin: q('.sp-card p i'), ammo: q('.sp-ammo'), ammoN: q('.sp-ammo b'), ammoF: q('.sp-ammo u') };
    this.rows = [];
    const hit = (e) => { const b = e.target.closest?.('[data-i]'); const m = b && this.mates?.[b.dataset.i]; if (m && !m.isMe) { e.preventDefault(); e.stopPropagation(); this.pick?.(m); } };
    q('.sp-board').addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); this.onBoard?.(); }, { passive: false });
    this.el.list.addEventListener('touchstart', hit, { passive: false }); this.el.list.addEventListener('mousedown', hit);
  }
  // d — см. hudTick в bomb.js; gun — { name, skin, col } того, что в руках
  show(d, gun) {
    const E = this.el;
    if (!d !== !this.on) { this.on = !!d; document.body.classList.toggle('spec', this.on); }
    if (!d) return;
    const men = (L) => L.slice().sort((a, b) => a.alive - b.alive).map((e) => e.alive);
    set(E.ctN, d.score.CT); set(E.tN, d.score.T);
    html(E.ctM, men(d.ct).map((v) => `<i${v ? ' class="on"' : ''}>${MAN}</i>`).join('')); html(E.tM, men(d.t).reverse().map((v) => `<i${v ? ' class="on"' : ''}>${MAN}</i>`).join(''));
    set(E.time, d.time); E.time.classList.toggle('hot', d.hot); set(E.rnd, d.round > 0 ? `Раунд ${d.round}/${d.max}` : '');
    // своя команда
    this.mates = d.mates; const n = d.mates.length, key = d.mates.map((e) => e.name).join('|');
    if (key !== this.key) {
      this.key = key; E.list.style.setProperty('--n', n); E.list.innerHTML = d.mates.map((e, i) => `<div data-i="${i}"><div class="a">${avatarOf(e)}<svg class="x" viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19"/></svg></div><i><u></u></i><span><svg class="s" viewBox="0 0 24 26">${SHIELD}</svg>${KIT}${C4}</span></div>`).join('');
      this.rows = [...E.list.children].map((el) => ({ el, f: el.querySelector('u'), k: '' }));
    }
    d.mates.forEach((e, i) => {
      const r = this.rows[i], hp = e.alive ? Math.max(0, Math.round(e.hp)) : 0, c = (e.alive ? '' : 'dead ') + (e === d.e ? 'me ' : '') + (e.armor > 0 ? 'ar ' : '') + (e.kit ? 'kit ' : '') + (d.carrier === e ? 'bomb' : ''), k = hp + c;
      if (k !== r.k) { r.k = k; r.el.className = c; r.f.style.width = hp + '%'; }
    });
    // за кем смотрим
    set(E.hp, d.hp); E.hpF.style.width = d.hp + '%'; E.shield.classList.toggle('no', !(d.armor > 0)); set(E.arm, d.armor > 0 ? d.armor : '');
    E.card.className = 'sp-card ' + d.e.team; set(E.name, d.e.name); html(E.ava, avatarOf(d.e)); E.kill.classList.toggle('on', d.kills > 0); set(E.killN, d.kills);
    if (gun) { set(E.gun, gun.name); set(E.skin, gun.skin || ''); E.skin.style.color = gun.col; }
  }
  ammo(n, mag) { const E = this.el, on = mag > 0; E.ammo.classList.toggle('no', !on); if (on) { set(E.ammoN, n); E.ammoF.style.width = Math.min(100, n / mag * 100).toFixed(0) + '%'; } }
}
