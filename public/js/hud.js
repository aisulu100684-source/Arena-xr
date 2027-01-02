// HUD: DOM-интерфейс для ПК и 3D-панели для VR.
import * as THREE from 'three';
import { WEAPONS, ATTACHMENTS, PISTOLS } from './weapons.js?v=202701020628';
import { knifeName } from './knife.js?v=202701020628';
import { SKIN_BY_ID, rarityOf } from './skins.js?v=202701020628';
import { ICONS } from './icons.js?v=202701020628';
import { SpecHud } from './spechud.js?v=202701020628';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

class CanvasPanel {
  constructor(w, h, pxW, pxH) {
    this.c = document.createElement('canvas'); this.c.width = pxW; this.c.height = pxH;
    this.g = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    this.mesh.renderOrder = 1000; this.key = '';
  }
  draw(key, fn) { if (key === this.key) return; this.key = key; this.g.clearRect(0, 0, this.c.width, this.c.height); fn(this.g, this.c.width, this.c.height); this.tex.needsUpdate = true; }
}

export class HUD {
  constructor() {
    this.feed = []; this.msgT = 0; this.hitT = 0; this.dmgT = 0;
    this.vr = null;
  }
  show(on) { $('hud').classList.toggle('hidden', !on); }

  setHP(hp) {
    $('hp-num').textContent = Math.max(0, Math.round(hp));
    const f = $('hp-fill'); f.style.width = Math.max(0, hp) + '%';
    f.style.background = hp > 60 ? 'var(--green)' : hp > 30 ? '#ffc94a' : 'var(--red)';
    this.hp = hp;
  }
  // max < 0 — патронов нет совсем (бомба)
  setAmmo(n, max, reloading) {
    $('ammo-num').textContent = max < 0 ? '' : max === 0 ? '∞' : reloading ? '…' : n; $('ammo-max').textContent = max <= 0 ? '' : '/' + max;
    this.ammo = n; this.ammoMax = max; this.reloading = reloading;
    // ↺ на карточке: не хватает хоть одного патрона; во время перезарядки крутится
    const c = $('wcard').classList; c.toggle('low', max > 0 && (n < max || !!reloading)); c.toggle('rld', !!reloading);
  }
  setWeapon(id, cfg) {
    const wname = WEAPONS[id].melee ? knifeName(cfg) : WEAPONS[id].name;
    $('weapon-name').textContent = wname;
    const att = ['optic', 'muzzle', 'under', 'side'].map(s => cfg[s] && cfg[s] !== 'none' ? ATTACHMENTS[s][cfg[s]]?.name : null).filter(Boolean);
    $('att-line').textContent = att.join(' · ');
    $('ammo-box').classList.toggle('noammo', !!(WEAPONS[id].melee || WEAPONS[id].bomb || WEAPONS[id].nade));   // у ножа и бомбы патронов нет
    this.weaponName = wname;
  }
  setKD(k, d) { $('kd').textContent = `Убийства ${k} · Смерти ${d}`; this.k = k; this.d = d; }
  setPing(p) { $('ping').textContent = p ? `Пинг ${p} мс` : ''; }
  setFps(f) { $('fps').textContent = f ? `${f} FPS` : ''; }
  crosshair(spreadPx, ads) {
    const ch = $('crosshair'); ch.classList.toggle('ads', ads);
    const s = Math.max(4, spreadPx);
    const [a, b, c, d] = ch.children;
    a.style.top = (-s - 9) + 'px'; b.style.top = s + 'px'; c.style.left = (-s - 9) + 'px'; d.style.left = s + 'px';
  }
  hit(head) {
    const h = $('hitmarker'); h.classList.toggle('head', head); h.classList.add('show');
    clearTimeout(this._hm); this._hm = setTimeout(() => h.classList.remove('show'), 90);
    this.hitT = 0.15; this.hitHead = head;
  }
  damage(amount) { this.dmgT = Math.min(1, this.dmgT + amount / 40); }
  // при смерти экран красный до возрождения
  deathRed(on) { this.dead = !!on; $('death-red')?.classList.toggle('on', this.dead); }
  message(text, time = 2) { $('center-msg').textContent = text; this.msgT = time; this.msg = text; }
  // weapon — id оружия или уже готовое описание { name } (пистолет конкретной модели)
  kill(killer, victim, weapon, head, mine) {
    const wd = typeof weapon === 'object' ? weapon : WEAPONS[weapon];
    const wn = weapon === 'fall' ? 'упал' : (wd?.melee ? 'нож' : wd?.name || weapon || '?');
    const text = killer === victim ? `${victim} — ${wn}` : `${killer} [${wn}${head ? ' • в голову' : ''}] ${victim}`;
    this.feed.unshift({ text, mine, head, t: 5 });
    this.feed = this.feed.slice(0, 5);
    this.renderFeed();
  }
  // экран смерти как в CS2: кто убил, чем, в голову ли, дистанция, его здоровье и урон друг другу
  deathPanel(d) {
    if (!d) { $('death-panel').classList.add('hidden'); return; }
    const hits = (x) => x && x.d > 0 ? `${Math.round(x.d)} урона · ${x.n} ${x.n === 1 ? 'попадание' : x.n < 5 ? 'попадания' : 'попаданий'}` : '0 урона';
    $('dp-name').textContent = d.name;
    $('dp-hp').textContent = d.hp != null ? `${Math.max(0, Math.round(d.hp))} HP` : '';
    $('dp-wname').textContent = d.weaponName || '';
    $('dp-hs').classList.toggle('hidden', !d.head);
    $('dp-dist').textContent = d.dist != null ? `${d.dist.toFixed(1)} м` : '';
    $('dp-given').textContent = hits(d.given);
    $('dp-taken').textContent = hits(d.taken);
    $('death-panel').classList.remove('hidden');
  }
  deathTimer(sec) { $('dp-timer').textContent = sec > 0 ? `Возрождение через ${sec}…` : ''; }

  // ---------- режим «Закладка бомбы» ----------
  bombMode(on) {
    document.body.classList.toggle('bm', !!on); this.bm = !!on; this._top = ''; this._ar = ''; this._board = '';
    if (!on) { this.banner(null); this.progress(null); this.carry(0); this.spec(null); this.teamBoard(false); }
  }
  // деньги, тележка магазина и броня — в обоих режимах с покупками
  ecoMode(on) { document.body.classList.toggle('eco', !!on); this.eco = !!on; this._ar = ''; $('bm-money-fx').className = ''; $('bm-cash').dataset.my = ''; this.canBuy(false); }
  canBuy(on) { if (on !== this._cb) { this._cb = on; $('bm-cash').classList.toggle('can', on); document.body.classList.toggle('canbuy', on); } }
  setMoney(m) { $('bm-money').textContent = '$' + Math.round(m); this.money = m; }
  moneyFlash(d) {
    const el = $('bm-money-fx');
    el.textContent = `${d >= 0 ? '+' : '−'}$${Math.abs(Math.round(d))}`;
    el.className = 'show ' + (d > 0 ? 'plus' : d < 0 ? 'minus' : 'zero');
    clearTimeout(this._mf); this._mf = setTimeout(() => { el.className = ''; }, 2800);
  }
  setArmor(a, helmet, kit) {
    const k = `${Math.round(a)}|${helmet}|${kit}`; if (k === this._ar) return; this._ar = k;
    $('armor-num').textContent = Math.round(a);
    $('armor-box').classList.toggle('none', !(a > 0)); $('armor-box').classList.toggle('helm', !!helmet);
    $('kit-ind').classList.toggle('hidden', !kit);
    this.armor = a; this.helmet = helmet;
  }
  // счёт, время раунда (после закладки — значок бомбы), живые в командах
  roundTop(d) {
    const k = JSON.stringify(d); if (k === this._top) return; this._top = k;
    $('bm-ct').textContent = d.ct; $('bm-t').textContent = d.t;
    $('bm-ct-alive').textContent = d.ctAlive; $('bm-t-alive').textContent = d.tAlive;
    const tm = $('bm-time'); tm.textContent = d.bomb ? 'C4' : d.time; tm.className = d.bomb ? 'bomb' : d.freeze ? 'freeze' : '';
    $('bm-note').textContent = d.note || '';
    $('bm-top').dataset.my = $('bm-cash').dataset.my = d.my || '';
    this.round = d;
  }
  progress(label, f) {
    const el = $('bm-prog');
    if (!label) { if (this.prog) { el.classList.add('hidden'); this.prog = null; } return; }
    if (!this.prog) el.classList.remove('hidden');
    if (this.prog?.label !== label) $('bm-prog-label').textContent = label;
    $('bm-prog-fill').style.width = (Math.min(1, f) * 100).toFixed(1) + '%';
    this.prog = { label, f };
  }
  banner(title, sub, cls) {
    const el = $('bm-banner');
    if (!title) { el.classList.add('hidden'); this.ban = null; return; }
    $('bm-banner-title').textContent = title; $('bm-banner-sub').textContent = sub || ''; el.className = cls || '';
    this.ban = { title, sub };
  }
  // бомба у игрока: 0 — нет, 1 — несёт, 2 — стоит на точке (значок мигает)
  carry(n) { if (n === this._cr) return; this._cr = n; $('c4-ind').setAttribute('class', n ? (n > 1 ? 'on site' : 'on') : ''); }
  // наблюдение: d — за кем смотрим и команды (bomb.js); onPick — выбрали союзника в списке
  spec(d) {
    if (!d && !this.sp?.on) return; if (!this.sp) { this.sp = new SpecHud((e) => this.onPick?.(e)); this.sp.onBoard = () => this.onBoard?.(); }
    const e = d?.e, id = d && (d.id || e.weaponId), c = (d && d.cfg) || e?.cfg || {};
    this.sp.show(d, d && (id === 'knife' ? { name: knifeName(c), skin: SKIN_BY_ID[c.skin] && c.skin !== 'default' ? SKIN_BY_ID[c.skin].name : '', col: rarityOf(c.skin, id).color } : id === 'c4' ? { name: WEAPONS.c4.name, skin: '', col: '#fff' } : this.label(id, c)));
  }
  specAmmo(n, mag) { this.sp?.ammo(n, mag); }
  // что это за вещь: название, скин, цвет редкости, силуэт
  label(id, c = {}) {
    if (WEAPONS[id].nade) return { name: WEAPONS[id].name, skin: '', col: '#c9d1d9', icon: ICONS[id] };
    const name = id === 'pistol' ? PISTOLS[c.model]?.name || WEAPONS.pistol.name : WEAPONS[id].name, s = SKIN_BY_ID[c.skin];
    return { name, skin: s && s.id !== 'default' ? s.name : '', col: rarityOf(c.skin, id).color, icon: ICONS[id === 'pistol' ? c.model || 'deagle' : id] || ICONS.ak };
  }
  // Строка-уведомление: вспыхивает белой полосой, показывает текст 3 с и гаснет
  notice(text, id, cfg) {
    const el = $('notice'), l = id && this.label(id, cfg);
    el.innerHTML = `<span>${esc(text)}${l ? ': ' + esc(l.name) + (l.skin ? ` <i style="color:${l.col}">| ${esc(l.skin)}</i>` : '') : ''}</span>`;
    el.className = ''; void el.offsetWidth; el.className = 'on' + (this.round?.my === 'T' && this.bm ? ' T' : '');
  }
  // Плашка «взять с земли»: силуэт, название | скин, что будет
  pick(d, what) {
    const key = d ? d.id + what : ''; if (key === this._pick) return; this._pick = key;
    const el = $('pick'); el.classList.toggle('on', !!d); if (!d) return;
    const l = this.label(d.w, d.cfg), [w, h, p] = l.icon, v = el.querySelector('svg'); v.setAttribute('viewBox', `0 0 ${w} ${h}`); v.firstElementChild.setAttribute('d', p);
    el.style.setProperty('--r', l.col); el.querySelector('b').textContent = l.name; el.querySelector('em').textContent = l.skin; el.querySelector('p i').textContent = l.skin ? '|' : ''; el.querySelector('small').textContent = what;
  }
  // Оружие в руках — карточка: сверху «оружие | скин» (скин цветом редкости), в середине силуэт, снизу полоса цвета редкости.
  // Остальные слоты — в колесе (wheel). list: [{ id, cfg, on }] — основное, пистолет, нож, бомба, дальше виды гранат (у них своя карточка и своё колесо)
  setSlots(list) {
    this.slotList = list.map((s) => {
      if (!s.id) return null;
      if (WEAPONS[s.id].nade) return { id: s.id, on: s.on, bomb: true, key: s.key, name: WEAPONS[s.id].name, col: '#c9d1d9', skin: s.n > 1 ? '×' + s.n : '', icon: ICONS[s.id] };
      const knife = s.id === 'knife', bomb = s.id === 'c4', c = s.cfg || {}, stock = !c.skin || c.skin === 'default';
      return { on: s.on, key: s.key, bomb, knife, name: knife && SKIN_BY_ID[c.skin]?.st ? '★ СтатТрек' : (knife && !stock ? '★ ' : '') + (knife ? stock ? knifeName(c) : knifeName(c).replace(/^Нож[- ]/, '') : WEAPONS[s.id].name), col: bomb ? '#ffb04a' : rarityOf(c.skin, s.id).color, skin: bomb ? 'Бомба' : SKIN_BY_ID[c.skin]?.name || 'Заводской',
        icon: ICONS[knife ? c.model || 'butterfly' : s.id === 'pistol' ? c.model || 'deagle' : s.id] || ICONS.ak };
    });
    this.nadeCard(list);
    const i = this.slotList.findIndex(s => s?.on), s = this.slotList[i], el = $('wcard'); if (!s) return;
    const key = [i, s.name, s.skin].join('|'); if (key === this._card) return;
    const first = !this._card; this._card = key;
    // старый силуэт гаснет, новый проявляется — по 0.1 с
    const put = () => {
      const [w, h, d] = s.icon, svg = el.querySelector('svg');
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.firstElementChild.setAttribute('d', d);
      el.querySelector('b').textContent = s.name; el.querySelector('em').textContent = s.skin; el.querySelector('p i').textContent = s.skin ? '|' : ''; el.querySelector('kbd').textContent = s.key;
      el.style.setProperty('--r', s.col); el.classList.toggle('c4', s.bomb); el.classList.toggle('kn', s.knife); el.classList.remove('off');
      // длинное название скина не обрезаем, а уменьшаем строку
      const p = el.querySelector('p'), em = el.querySelector('em'); p.style.fontSize = ''; const over = em.scrollWidth - em.clientWidth, W = p.clientWidth - parseFloat(getComputedStyle(p).paddingRight);
      if (over > 0 && W > 0) p.style.fontSize = (parseFloat(getComputedStyle(p).fontSize) * Math.max(0.7, W / (W + over + 3))).toFixed(2) + 'px';
    };
    clearTimeout(this._cardT); if (first) put(); else { el.classList.add('off'); this._cardT = setTimeout(put, 100); }
  }
  // Карточка гранат: крупно — та, что в руках или достанется первой, под ней мелко все, что при себе
  nadeCard(list) {
    const L = list.slice(4), s = L.find(x => x.sel) || L[0], el = $('ncard'), key = s ? s.id + '|' + s.on + '|' + L.map(x => x.id + x.n).join() : '';
    if (key === this._nc) return; this._nc = key; el.classList.toggle('none', !s); if (!s) return;
    const ic = (id) => { const [w, h, d] = ICONS[id]; return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><path fill-rule="evenodd" d="${d}"/></svg>`; };
    el.classList.toggle('on', s.on); el.firstElementChild.innerHTML = ic(s.id);
    el.children[1].innerHTML = L.map(x => `<i class="${x === s ? 'on' : ''}">${ic(x.id)}</i>`.repeat(x.n)).join('');
  }
  // Колесо выбора: справа пистолет, снизу основное, слева нож, сверху бомба; колесо гранат — поровну на каждый вид. sel — что под пальцем (или -1)
  wheelSecs() {
    const P = Math.PI; if (!this.nadeWheel) return [[1, 0, P / 4], [0, P / 2, P / 4], [2, P, P / 4], [3, -P / 2, P / 4]];
    // у каждой гранаты своё место, есть она или нет: сверху огонь, справа дым, снизу осколочная, слева вспышка (ложная — между ними, если куплена)
    const at = (...ids) => { const i = this.slotList.findIndex((s, k) => k > 3 && s && ids.includes(s.id)); return i < 0 ? -9 : i; };
    const L = [[at('molotov', 'incendiary'), 'INC'], [at('smoke'), 'SMOKE'], [at('he'), 'HE']]; if (at('decoy') > 0) L.push([at('decoy'), 'DECOY']); L.push([at('flash'), 'FLASH']);
    return L.map(([i, t], k) => [i, -P / 2 + 2 * P * k / L.length, P / L.length, t]);
  }
  wheelAt(a) { let b = -1, bd = 9; for (const [i, c, q] of this.wheelSecs()) { const d = Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c))); if (d <= q + 1e-6 && d < bd) { bd = d; b = i; } } return b; }
  wheel(open, sel = -1) {
    const el = $('wheel'), key = open ? sel : null; if (key === this._wheel) return; this._wheel = key;
    el.classList.toggle('on', !!open); if (!open) return;
    const pt = (r, a) => (r * Math.cos(a)).toFixed(3) + ' ' + (r * Math.sin(a)).toFixed(3), IN = 12.7;
    el.innerHTML = this.wheelSecs().map(([i, a, q, t]) => {
      const s = this.slotList?.[i], on = i === sel && s, R = on ? 31 : 30.2, g = 0.12, da = g / R, db = g / IN;
      let o = `<path class="${on ? 'sel' : s ? 'full' : ''}" d="M${pt(R, a - q + da)}A${R} ${R} 0 0 1 ${pt(R, a + q - da)}L${pt(IN, a + q - db)}A${IN} ${IN} 0 0 0 ${pt(IN, a - q + db)}z"/>`;
      if (on) o += `<path class="arc" d="M${pt(IN, a - q)}A${IN} ${IN} 0 0 1 ${pt(IN, a + q)}"/>`;
      if (s) { const [w, h, d] = s.icon, k = Math.min((i > 2 ? 11 : i ? 13.6 : 15.5) / w, (i > 3 ? 8.2 : i > 2 ? 11 : 8) / h) * (on ? 1.05 : 1); o += `<path class="ic" fill-rule="evenodd" transform="translate(${(21.6 * Math.cos(a) - w * k / 2).toFixed(2)} ${(21.6 * Math.sin(a) - h * k / 2 - (t ? 1.5 : 0)).toFixed(2)}) scale(${k.toFixed(4)})" d="${d}"/>`; }
      if (t) o += `<text class="${s ? '' : 'no'}" x="${(21.6 * Math.cos(a)).toFixed(2)}" y="${(21.6 * Math.sin(a) + 5.4).toFixed(2)}">${t}</text>`;
      return o;
    }).join('');
  }
  // вспышка: a — сила белого, g — насколько виден застывший кадр
  flash(a, g = 0) { const el = $('flash'); el.style.visibility = a > 0.003 ? 'visible' : 'hidden'; el.style.opacity = a; if (a) el.firstElementChild.style.opacity = (1 - g) * 0.55; }
  flashShot(src) { const c = $('flash').firstElementChild; c.width = 480; c.height = Math.max(1, Math.round(480 * src.height / src.width)); try { c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); } catch { } }
  teamBoard(show, rows, info) {
    const el = $('bm-board');
    if (!show) { el.classList.add('hidden'); this._board = ''; return; }
    const sect = (team) => `<div class="bmb-team ${team}"><h4><span>${team === 'CT' ? 'Спецназ' : 'Террористы'}</span><b>${info[team]}</b></h4><table>
      <tr><th>Игрок</th><th>Деньги</th><th>У</th><th>С</th></tr>${rows.filter(r => r.team === team).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)
      .map(r => `<tr class="${r.me ? 'me' : ''}${r.alive ? '' : ' dead'}"><td>${esc(r.name)}${r.bomb ? ' <i class="c4">C4</i>' : ''}</td><td>${r.money != null ? '$' + r.money : ''}</td><td>${r.kills}</td><td>${r.deaths}</td></tr>`).join('')}</table></div>`;
    const html = `<div class="bmb-round">${info.note || 'Раунд ' + info.round} · первая команда, выигравшая 7 раундов, побеждает</div>` + sect(info.my === 'T' ? 'T' : 'CT') + sect(info.my === 'T' ? 'CT' : 'T');
    if (html !== this._board) { this._board = html; el.innerHTML = html; }
    el.classList.remove('hidden');
  }
  renderFeed() { $('killfeed').innerHTML = this.feed.map(f => `<div class="${f.mine ? 'me' : ''} ${f.head ? 'hs' : ''}">${esc(f.text)}</div>`).join(''); }
  scoreboard(show, rows) {
    $('scoreboard').classList.toggle('hidden', !show);
    if (show) $('sb-body').innerHTML = rows.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)
      .map(r => `<tr class="${r.me ? 'me' : ''}"><td>${esc(r.name)}</td><td>${r.kills}</td><td>${r.deaths}</td></tr>`).join('');
    this.rows = rows;
  }
  clickToPlay(on) { $('click-to-play').classList.toggle('hidden', !on); }

  update(dt) {
    if (this.msgT > 0) { this.msgT -= dt; if (this.msgT <= 0) { $('center-msg').textContent = ''; this.msg = ''; } }
    let changed = false;
    for (const f of this.feed) { f.t -= dt; }
    const before = this.feed.length; this.feed = this.feed.filter(f => f.t > 0); if (before !== this.feed.length) { changed = true; }
    if (changed) this.renderFeed();
    this.dmgT = Math.max(0, this.dmgT - dt * 0.8);
    $('vignette').style.opacity = this.dmgT.toFixed(2);
    if (this.hitT > 0) this.hitT -= dt;
    if (this.vr) this.updateVR(dt);
  }

  // ---------- VR ----------
  initVR(camera, leftGrip) {
    if (this.vr) return;
    const head = new CanvasPanel(0.62, 0.31, 768, 384);
    head.mesh.position.set(0, 0.05, -0.9); camera.add(head.mesh);
    const wrist = new CanvasPanel(0.11, 0.07, 352, 224);
    wrist.mesh.position.set(0.0, 0.035, 0.06); wrist.mesh.rotation.set(-Math.PI / 2.4, 0, 0);
    leftGrip.add(wrist.mesh);
    const vign = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), new THREE.MeshBasicMaterial({ color: 0xaa0000, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    vign.renderOrder = 999; camera.add(vign);
    const gunAmmo = new CanvasPanel(0.07, 0.035, 224, 112);
    const hitX = new THREE.Sprite(new THREE.SpriteMaterial({ map: xTexture(), depthTest: false, transparent: true, toneMapped: false }));
    hitX.scale.set(0.12, 0.12, 1); hitX.renderOrder = 1001; hitX.visible = false;
    this.vr = { head, wrist, vign, gunAmmo, hitX, camera };
  }
  attachGunAmmo(wm) {
    if (!this.vr) return;
    const m = this.vr.gunAmmo.mesh; m.removeFromParent();
    wm.group.add(m);
    wm.ammoAnchor.getWorldPosition(m.position); wm.group.worldToLocal(m.position);
    m.rotation.set(0, -Math.PI / 2, 0); m.rotateX(-0.5);
    this.vr.gunAmmo.key = '';
  }
  showHitAt(point, scene) {
    if (!this.vr) return;
    const s = this.vr.hitX; if (!s.parent) scene.add(s);
    s.position.copy(point); s.visible = true; s.material.color.set(this.hitHead ? 0xff3030 : 0xffffff);
    const d = point.distanceTo(this.vr.camera.getWorldPosition(new THREE.Vector3()));
    s.scale.setScalar(0.03 * d + 0.03);
  }
  setVRVisible(on) { if (!this.vr) return; this.vr.head.mesh.visible = on; this.vr.wrist.mesh.visible = on; this.vr.vign.visible = on; }

  updateVR() {
    const v = this.vr;
    v.vign.material.opacity = Math.max(this.dmgT * 0.5, this.dead ? 0.6 : 0);
    if (this.hitT <= 0) v.hitX.visible = false;
    const feed = this.feed.slice(0, 3).map(f => f.text).join('|');
    const msg = this.msg || (this.ban ? this.ban.title : '') || (this.prog ? `${this.prog.label} ${Math.round(this.prog.f * 100)}%` : '');
    const show = msg || feed;
    v.head.mesh.visible = !!show && v.wrist.mesh.visible;
    v.head.draw(msg + '#' + feed, (g, W, H) => {
      g.textAlign = 'center'; g.textBaseline = 'middle';
      if (msg) {
        g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.roundRect(40, H * 0.55 - 40, W - 80, 80, 16); g.fill();
        g.fillStyle = '#fff'; g.font = 'bold 44px Segoe UI, Roboto, sans-serif'; g.fillText(msg, W / 2, H * 0.55);
      }
      g.font = '26px Segoe UI, Roboto, sans-serif'; g.textAlign = 'right';
      this.feed.slice(0, 3).forEach((f, i) => {
        const tw = g.measureText(f.text).width + 20;
        g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(W - tw - 10, 10 + i * 40, tw, 34);
        g.fillStyle = f.head ? '#ffb35c' : '#fff'; g.fillText(f.text, W - 20, 27 + i * 40);
      });
    });
    const hp = Math.max(0, Math.round(this.hp ?? 100));
    const r = this.bm && this.round ? this.round : null;
    v.wrist.draw(`${hp}|${this.k}|${this.d}|${this.weaponName}|${r ? this._top : ''}${this.eco ? this.money + this._ar : ''}${this._cr || 0}`, (g, W, H) => {
      g.fillStyle = 'rgba(10,13,17,0.85)'; g.beginPath(); g.roundRect(0, 0, W, H, 22); g.fill();
      g.fillStyle = hp > 60 ? '#5fe08a' : hp > 30 ? '#ffc94a' : '#ff4040';
      g.font = 'bold 76px Segoe UI, Roboto, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText('✚ ' + hp, 22, 66);
      g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(22, 116, W - 44, 12);
      g.fillStyle = hp > 60 ? '#5fe08a' : hp > 30 ? '#ffc94a' : '#ff4040'; g.fillRect(22, 116, (W - 44) * hp / 100, 12);
      g.fillStyle = '#e9edf2'; g.font = '30px Segoe UI, Roboto, sans-serif';
      if (r) {
        g.fillText(`$${this.money ?? 0}  ${r.bomb ? 'C4!' : r.time || 'ожидание'}  CT ${r.ct}:${r.t} T`, 22, 160);
        if (this._cr) { const [w, h, d] = ICONS.c4, k = 52 / w; g.save(); g.translate(W - 22 - w * k, 184); g.scale(k, k); g.fillStyle = this._cr > 1 ? '#ff4b3a' : '#ffb04a'; g.fill(new Path2D(d), 'evenodd'); g.restore(); }
      } else g.fillText(this.eco ? `$${this.money ?? 0}  У ${this.k ?? 0}  С ${this.d ?? 0}` : `Убийства ${this.k ?? 0}  Смерти ${this.d ?? 0}`, 22, 160);
      if (this.eco && this.armor > 0) { g.textAlign = 'right'; g.fillText(`🛡${Math.round(this.armor)}`, W - 22, 66); g.textAlign = 'left'; }
      g.fillStyle = '#8d97a5'; g.font = '24px Segoe UI, Roboto, sans-serif'; g.fillText(this.weaponName || '', 22, 198);
    });
    v.gunAmmo.draw(`${this.ammo}|${this.ammoMax}|${this.reloading}`, (g, W, H) => {
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); g.roundRect(0, 0, W, H, 14); g.fill();
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = this.reloading ? '#ffb35c' : (this.ammo <= Math.ceil((this.ammoMax || 1) * 0.25) ? '#ff4040' : '#fff');
      g.font = 'bold 64px Segoe UI, Roboto, sans-serif';
      g.fillText(this.reloading ? 'ПЕРЕЗАР.' : `${this.ammo}/${this.ammoMax}`, W / 2, H / 2 + 4);
    });
  }
}

function xTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.strokeStyle = '#fff'; g.lineWidth = 6; g.lineCap = 'round';
  for (const [a, b, cc, d] of [[12, 12, 26, 26], [52, 12, 38, 26], [12, 52, 26, 38], [52, 52, 38, 38]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(cc, d); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
