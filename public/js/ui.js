// Меню: вкладки, выбор карты, арсенал (обвесы и скины), настройки.
import { CHARMS, charmArt } from './charms.js?v=202701021317';
import { settings, saveSettings, applyPreset, resetSettings, GRAPHICS_FIELDS, GAME_FIELDS, SENS_FIELDS, CS2_FACTOR, PRESETS, keyName, RESERVED_KEYS } from './settings.js?v=202701021317';
import { WEAPONS, WEAPON_ORDER, ATTACHMENTS, SLOT_NAMES, PISTOLS, PISTOL_IDS, PRIMARIES, weaponStats, wdef, setPistolModel, setKnifeModel } from './weapons.js?v=202701021317';
import { KNIVES, KNIFE_IDS } from './knife.js?v=202701021317';
import { skinsFor, rarityOf } from './skins.js?v=202701021317';
import { GLOVES, gloveArt } from './charmat.js?v=202701021317';
import { MAPS } from './world.js?v=202701021317';
import { fetchRooms, serverSetting, setServerSetting, resetNetMode, netStatus } from './net.js?v=202701021317';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function toast(text, ms = 2600) {
  const t = $('toast'); t.textContent = text; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

export function initUI(app) {
  // ---------- вкладки ----------
  const tabs = [...document.querySelectorAll('#tabs button')];
  let roomsTimer = 0;
  function openTab(name) {
    tabs.forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('hidden', t.id !== 'tab-' + name));
    $('menu').classList.toggle('arsenal', name === 'arsenal'); $('menu').classList.toggle('notab', !name);
    app.state.tab = name;
    if (name === 'online') refreshRooms();
    clearInterval(roomsTimer);
    if (name === 'online') roomsTimer = setInterval(() => { if (!app.state.running && !$('menu').classList.contains('hidden')) refreshRooms(); }, 3000);
    if (name === 'arsenal') renderArsenal();
  }
  tabs.forEach(b => b.addEventListener('click', () => openTab(b.dataset.tab)));
  app.openTab = openTab;

  // ---------- карты ----------
  const mapOpts = Object.entries(MAPS).map(([id, m]) => `<option value="${id}">${esc(m.name)}</option>`).join('');
  $('bots-map').innerHTML = mapOpts; $('online-map').innerHTML = mapOpts;
  const savedMap = settings.lastMap && MAPS[settings.lastMap] ? settings.lastMap : 'sponza';
  $('bots-map').value = savedMap; $('online-map').value = savedMap;
  function renderMapCards() {
    $('map-cards').innerHTML = Object.entries(MAPS).map(([id, m]) =>
      `<div class="card ${$('bots-map').value === id ? 'on' : ''}" data-map="${id}" tabindex="0"><b>${esc(m.name)}</b><small>${esc(m.desc)}</small></div>`).join('');
  }
  renderMapCards();
  const syncCards = () => { const bomb = $('bots-mode').value === 'bomb'; for (const c of $('map-cards').querySelectorAll('.card')) c.classList.toggle('off', bomb && !MAPS[c.dataset.map].bomb); };
  $('map-cards').addEventListener('click', (e) => {
    const c = e.target.closest('.card'); if (!c || c.classList.contains('off')) return;
    $('bots-map').value = c.dataset.map; $('bots-map').dispatchEvent(new Event('change'));
  });
  $('bots-map').addEventListener('change', () => { renderMapCards(); syncCards(); settings.lastMap = $('bots-map').value; saveSettings('lastMap'); app.selectMap($('bots-map').value); });
  // режим: «каждый сам за себя» или «закладка бомбы» (только на картах с точками закладки)
  const bombMaps = Object.keys(MAPS).filter(id => MAPS[id].bomb);
  let dmMap = MAPS[settings.lastMap] ? settings.lastMap : savedMap;
  function syncMode() {
    const bomb = $('bots-mode').value === 'bomb';
    $('bots-n-label').textContent = bomb ? 'Ботов всего (делятся на команды)' : 'Количество ботов';
    $('mode-note').textContent = bomb
      ? 'Террористы закладывают бомбу на точке A или B, спецназ защищает и обезвреживает. Раунды, деньги и магазин (B), до 7 побед, смена сторон после 6 раунда. Карты — «Пески» и «Караван-сарай».'
      : 'Все против всех, возрождение после смерти. Оружие покупайте в магазине, после гибели оно остаётся у вас. Денег $16 000, после гибели они снова полные.';
    for (const o of $('bots-map').options) o.disabled = bomb && !MAPS[o.value].bomb;
    for (const c of $('map-cards').querySelectorAll('.card')) c.classList.toggle('off', bomb && !MAPS[c.dataset.map].bomb);
    if (bomb && !MAPS[$('bots-map').value].bomb && bombMaps.length) {
      dmMap = $('bots-map').value;
      $('bots-map').value = bombMaps[0]; $('bots-map').dispatchEvent(new Event('change'));
    } else if (!bomb && dmMap && $('bots-map').value !== dmMap && MAPS[dmMap] && !MAPS[dmMap].bomb && $('bots-map').dataset.auto === '1') {
      $('bots-map').value = dmMap; $('bots-map').dispatchEvent(new Event('change'));
    }
    $('bots-map').dataset.auto = bomb ? '1' : '';
  }
  $('bots-mode').value = settings.botMode === 'bomb' && bombMaps.length ? 'bomb' : 'bots';
  $('bots-mode').addEventListener('change', () => { settings.botMode = $('bots-mode').value; saveSettings('botMode'); syncMode(); });
  $('bots-n').value = settings.bots ?? 5; $('bots-n-out').textContent = $('bots-n').value;
  $('bots-diff').value = settings.botDiff ?? 1;
  $('bots-n').addEventListener('input', () => { $('bots-n-out').textContent = $('bots-n').value; settings.bots = +$('bots-n').value; saveSettings('bots'); });
  $('bots-diff').addEventListener('change', () => { settings.botDiff = +$('bots-diff').value; saveSettings('botDiff'); });

  syncMode();
  document.querySelectorAll('.go').forEach(b => b.addEventListener('click', () =>
    app.startGame(b.dataset.mode === 'bots' ? $('bots-mode').value : b.dataset.mode, b.dataset.vr === '1')));

  // ---------- онлайн ----------
  $('server').value = serverSetting();
  $('server').addEventListener('change', () => { setServerSetting($('server').value); resetNetMode(); refreshRooms(); });
  $('nick').value = settings.name || '';
  $('nick').addEventListener('change', () => { settings.name = $('nick').value.trim().slice(0, 16); saveSettings('name'); });
  // режим новой комнаты: у «Закладки бомбы» — своя карта
  function syncOnline() {
    const bomb = $('online-mode').value === 'bomb', M = $('online-map');
    for (const o of M.options) o.disabled = bomb && !MAPS[o.value].bomb;
    if (bomb && !MAPS[M.value].bomb) M.value = bombMaps[0];
  }
  $('online-mode').value = settings.onlineMode === 'bomb' && bombMaps.length ? 'bomb' : 'ffa';
  $('online-mode').addEventListener('change', () => { settings.onlineMode = $('online-mode').value; saveSettings('onlineMode'); syncOnline(); });
  syncOnline();
  async function refreshRooms() {
    const list = await fetchRooms();
    const el = $('rooms');
    const ns = netStatus();
    if (ns) $('p2p-status').textContent = ns.total === 0 ? 'Общий сервер: подключение…'
      : ns.open === 0 ? 'Общий сервер: нет связи с сетью поиска игроков. Проверьте интернет или попробуйте другую сеть (например, раздачу с телефона).'
      : `Общий сервер: связь есть (${ns.open} из ${ns.total} узлов). Сейчас на сайте ещё игроков: ${Math.max(0, ns.peers)}.`;
    if (list === null) { el.innerHTML = '<p class="muted">Сервер не найден. Укажите адрес игрового сервера в поле «Сервер» (или запустите игру через npm start).</p>'; return; }
    if (!list.length) { el.innerHTML = '<p class="muted">Нет открытых комнат — создайте свою.</p>'; return; }
    el.innerHTML = list.map(r => `<div class="room" data-room="${esc(r.name)}" data-map="${MAPS[r.map] ? r.map : 'sponza'}" data-mode="${r.mode === 'bomb' ? 'bomb' : 'ffa'}"><span>${esc(r.name)}</span><span class="muted">${r.mode === 'bomb' ? 'Закладка бомбы · ' : ''}${esc(MAPS[r.map]?.name || r.map)} · ${r.players}/${r.mode === 'bomb' ? 10 : 16}</span></div>`).join('');
  }
  $('rooms-refresh').addEventListener('click', refreshRooms);
  $('rooms').addEventListener('click', (e) => { const r = e.target.closest('.room'); if (!r) return; $('room').value = r.dataset.room; $('online-mode').value = r.dataset.mode; if (r.dataset.map) $('online-map').value = r.dataset.map; syncOnline(); });
  $('btn-connect').addEventListener('click', async () => {
    settings.name = $('nick').value.trim().slice(0, 16); saveSettings('name');
    $('btn-connect').disabled = true; $('net-status').textContent = 'Подключение…'; $('online-go').classList.add('hidden');
    try {
      const info = await app.connectOnline({ name: settings.name || 'Игрок', room: $('room').value.trim() || 'main', map: $('online-map').value, mode: $('online-mode').value });
      $('net-status').textContent = `Комната «${info.room}», ${info.mode === 'bomb' ? 'закладка бомбы' : 'каждый сам за себя'}, карта: ${MAPS[info.map]?.name}. Игроков в комнате: ${info.players.length + 1}.`;
      $('online-go').classList.remove('hidden');
    } catch (err) {
      $('net-status').textContent = err.message || String(err);
    }
    $('btn-connect').disabled = false;
  });

  // ---------- пауза ----------
  $('btn-resume').addEventListener('click', () => app.resume(false));
  $('btn-resume-vr').addEventListener('click', () => app.resume(true));
  $('btn-team').addEventListener('click', () => app.changeTeam());
  $('btn-leave').addEventListener('click', () => app.leave());

  // ---------- арсенал ----------
  let current = app.state.arsenalWeapon || 'ak';
  let gloveKind = null;   // открытый вид перчаток
  function renderArsenal() {
    const lo = app.getLoadout();
    $('weapon-tabs').innerHTML = WEAPON_ORDER.map(w => `<button data-w="${w}" class="${w === current ? 'on' : ''}">${esc(WEAPONS[w].cls)}${w === lo.primary ? ' ✓' : ''}</button>`).join('');
    const cfg = lo[current], w = wdef(current, cfg);
    const st = weaponStats(current, cfg);
    const bars = [
      ['Урон', st.dmg * st.pellets / 130, Math.round(st.dmg) + (st.pellets > 1 ? '×' + st.pellets : '')],
      ['Скорострельность', st.rpm / 900, st.rpm],
      ['Контроль отдачи', 1 - st.recoil / 5, Math.round((1 - st.recoil / 5) * 100)],
      // пули летят точно в прицел; у дробовика точность — по размеру узора дроби
      ['Точность', st.pellets > 1 ? 1 - Math.min(1, st.spreadHip / 0.09) : 1, st.pellets > 1 ? Math.round((1 - Math.min(1, st.spreadHip / 0.09)) * 100) : 100],
      ['Мобильность', st.mobility, Math.round(st.mobility * 100)],
      ...(cfg.optic === 'builtin' ? [['Кратность', st.zoom / 8, st.zoom + 'x']] : []),
    ];
    const wname = w.melee ? (KNIVES[cfg.model] || KNIVES.butterfly).name : w.name;
    $('stats').innerHTML = `<div class="muted" style="margin-bottom:4px"><b style="color:var(--ink)">${esc(wname)}</b> · ${esc(w.cls)} · магазин ${w.mag}</div>` +
      bars.map(([n, v, t]) => `<div class="stat"><span>${n}</span><div class="bar"><i style="width:${Math.round(Math.max(0.03, Math.min(1, v)) * 100)}%"></i></div><span>${t}</span></div>`).join('');
    // при себе только одно основное оружие — здесь его выбирают
    if (PRIMARIES.includes(current)) $('stats').insertAdjacentHTML('beforeend', `<button id="take-primary" class="${lo.primary === current ? 'on' : ''}" ${lo.primary === current ? 'disabled' : ''}>${lo.primary === current ? '✓ Основное оружие — берёте в бой' : 'Взять как основное оружие'}</button>`);
    // у ножа вместо обвесов — выбор модели
    if (w.melee) $('slots').innerHTML = `<div class="slot"><div class="slot-name">Нож</div><div class="chips">` +
      KNIFE_IDS.map(k => `<button data-knife="${k}" class="${(cfg.model || 'butterfly') === k ? 'on' : ''}">${esc(KNIVES[k].name)}</button>`).join('') + '</div></div>';
    else $('slots').innerHTML = (current === 'pistol' ? `<div class="slot"><div class="slot-name">Модель</div><div class="chips">` +
      PISTOL_IDS.map(k => `<button data-pistol="${k}" class="${(cfg.model || 'deagle') === k ? 'on' : ''}">${esc(PISTOLS[k].name)}</button>`).join('') + '</div></div>' : '') +
      ['optic', 'muzzle', 'under', 'side'].map(s => {
      const opts = w.slots[s]; if (opts.length < 2) return '';   // выбирать не из чего
      return `<div class="slot"><div class="slot-name">${SLOT_NAMES[s]}</div><div class="chips">` +
        opts.map(o => `<button data-slot="${s}" data-v="${o}" class="${cfg[s] === o ? 'on' : ''}">${esc(ATTACHMENTS[s][o].name)}</button>`).join('') + '</div></div>';
    }).join('');
    if (!w.melee) $('slots').insertAdjacentHTML('beforeend', `<div class="slot"><div class="slot-name">Брелок</div><div class="charms">` +
      CHARMS.map(c => `<button data-charm="${c.id}" class="${(cfg.charm || 'none') === c.id ? 'on' : ''}" title="${esc(c.name)}"><i${c.id === 'none' ? '' : ` style="background-image:url(${charmArt(c.id)})"`}></i><span>${esc(c.name)}</span></button>`).join('') + '</div></div>');
    // перчатки — общие для всех оружий
    const glove = GLOVES.find(g => g.id === lo.gloves) || GLOVES[0], kinds = [...new Set(GLOVES.map(g => g.g))], kind = gloveKind || glove.g;
    $('slots').insertAdjacentHTML('beforeend', `<div class="slot"><div class="slot-name">Перчатки</div><div class="chips">` +
      kinds.map(k => `<button data-glovekind="${k}" class="${k === kind ? 'on' : ''}">${esc(k)}</button>`).join('') + '</div><div class="charms gloves">' +
      GLOVES.filter(g => g.g === kind).map(g => `<button data-glove="${g.id}" class="${g === glove ? 'on' : ''}" title="${esc(g.name)}"><i style="background-image:url(${gloveArt(g.id)})"></i><span>${esc(g.name)}</span></button>`).join('') + '</div></div>');
    const skinBtn = (s) => `<button class="skin ${s.art || s.only ? 'own' : ''} ${cfg.skin === s.id ? 'on' : ''}" data-skin="${s.id}" style="--r:${rarityOf(s.id, current).color}" title="${esc(rarityOf(s.id, current).name)}"><i style="background:${s.css}"></i><span>${esc(s.label || s.name)}</span></button>`;
    // сверху — авторские скины этого оружия, ниже общие
    const fit = skinsFor(current, w.melee ? cfg.model : w.model), own = fit.filter(s => s.art || s.only);
    $('skins').innerHTML = `<div class="own-skins">${own.map(skinBtn).join('')}</div>` + fit.filter(s => !own.includes(s)).map(skinBtn).join('');
    app.previewWeapon(current);
  }
  $('weapon-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; current = b.dataset.w; app.state.arsenalWeapon = current; renderArsenal(); });
  $('stats').addEventListener('click', (e) => { if (!e.target.closest('#take-primary')) return; const lo = app.getLoadout(); lo.primary = current; app.setLoadout(lo); renderArsenal(); });
  $('slots').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.glovekind) { gloveKind = b.dataset.glovekind; renderArsenal(); return; }
    const lo = app.getLoadout();
    if (b.dataset.charm) { lo[current].charm = b.dataset.charm; app.showSide?.(); } else if (b.dataset.glove) lo.gloves = b.dataset.glove; else if (b.dataset.knife) lo.knife = setKnifeModel(lo.knife, b.dataset.knife); else if (b.dataset.pistol) lo.pistol = setPistolModel(lo.pistol, b.dataset.pistol); else lo[current][b.dataset.slot] = b.dataset.v;
    app.setLoadout(lo); renderArsenal();
  });
  $('skins').addEventListener('click', (e) => {
    const b = e.target.closest('.skin'); if (!b) return;
    const lo = app.getLoadout(); lo[current].skin = b.dataset.skin; app.setLoadout(lo); renderArsenal();
  });
  app.renderArsenal = renderArsenal;

  // ---------- настройки ----------
  function fieldHTML(f) {
    const v = settings[f.key];
    let ctl;
    if (f.type === 'cs2') ctl = `<input type="number" class="num" id="set-cs2" min="0.01" max="30" step="0.01" value="${(settings.sens / CS2_FACTOR).toFixed(2)}">`;
    else if (f.type === 'range') ctl = `<span class="rng"><input type="range" id="set-${f.key}" min="${f.min}" max="${f.max}" step="${f.step}" value="${v}">${f.num ? `<input type="number" class="num" id="num-${f.key}" min="${f.min}" max="${f.max}" step="${f.step}" value="${v}">` : ''}</span>`;
    else if (f.type === 'check') ctl = `<input type="checkbox" class="chk" id="set-${f.key}" ${v ? 'checked' : ''}>`;
    else if (f.type === 'key') ctl = `<button type="button" class="keycap" id="set-${f.key}">${esc(keyName(v))}</button>`;
    else {
      const vals = f.values || f.options.map((_, i) => i);
      ctl = `<select id="set-${f.key}">${f.options.map((o, i) => `<option value="${i}" ${vals[i] === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    }
    const out = f.type === 'range' && !f.num ? ` <output id="out-${f.key}">${f.fmt(v)}</output>` : '';
    return `<div class="set"><div><div class="n">${esc(f.name)}${out}</div>${f.desc ? `<div class="d">${esc(f.desc)}</div>` : ''}</div>${ctl}</div>`;
  }
  function renderSettings() {
    $('settings-list').innerHTML = GRAPHICS_FIELDS.map(fieldHTML).join('');
    $('settings-game').innerHTML = GAME_FIELDS.map(fieldHTML).join('');
    $('settings-sens').innerHTML = SENS_FIELDS.map(fieldHTML).join('');
    document.querySelectorAll('#presets button').forEach(b => b.classList.toggle('on', b.dataset.p === settings.preset));
    $('preset-hint').textContent = settings.preset === 'custom' ? 'Свои настройки' : `Пресет: ${({ low: 'низкие — для максимального FPS', medium: 'средние — рекомендуется для Quest 3', high: 'высокие — для ПК', ultra: 'ультра — для мощных видеокарт' })[settings.preset]}`;
  }
  renderSettings();
  // показать новое значение во всех полях (слайдер, число, «как в CS2», быстрый слайдер в паузе)
  function syncSens() {
    for (const f of SENS_FIELDS) {
      if (f.type !== 'range') continue;
      const r = $('set-' + f.key), n = $('num-' + f.key);
      if (r && document.activeElement !== r) r.value = settings[f.key];
      if (n && document.activeElement !== n) n.value = settings[f.key];
    }
    const c = $('set-cs2'); if (c && document.activeElement !== c) c.value = (settings.sens / CS2_FACTOR).toFixed(2);
    const q = $('quick-sens'); if (q && document.activeElement !== q) q.value = settings.sens;
    const qo = $('quick-sens-out'); if (qo) qo.textContent = settings.sens.toFixed(2);
  }
  app.syncSens = syncSens;
  function bindFields(fields) {
    for (const f of fields) {
      if (f.type === 'cs2') {
        $('set-cs2')?.addEventListener('input', (e) => { const c = +e.target.value; if (c > 0) { settings.sens = Math.min(5, Math.max(0.05, Math.round(c * CS2_FACTOR * 1000) / 1000)); saveSettings('sens'); syncSens(); } });
        continue;
      }
      if (f.type === 'key') { bindKey(f); continue; }
      const num = $('num-' + f.key);
      if (num) num.addEventListener('input', () => {
        const v = +num.value; if (!(v >= f.min && v <= f.max)) return;
        settings[f.key] = v; saveSettings(f.key); syncSens();
      });
      const el = $('set-' + f.key); if (!el) continue;
      el.addEventListener(f.type === 'range' ? 'input' : 'change', () => {
        let v;
        if (f.type === 'range') { v = +el.value; const o = $('out-' + f.key); if (o) o.textContent = f.fmt(v); }
        else if (f.type === 'check') v = el.checked;
        else { const vals = f.values || f.options.map((_, i) => i); v = vals[+el.value]; }
        settings[f.key] = v;
        if (GRAPHICS_FIELDS.includes(f)) { settings.preset = 'custom'; document.querySelectorAll('#presets button').forEach(b => b.classList.remove('on')); $('preset-hint').textContent = 'Свои настройки'; }
        saveSettings(f.key);
        if (SENS_FIELDS.includes(f)) syncSens();
        if (f.key === 'msaa') toast('Сглаживание применится после перезагрузки страницы');

      });
    }
  }
  // назначение клавиши: нажать на кнопку, затем на клавишу (Esc или щелчок мимо — отмена)
  let keyWait = null;
  function bindKey(f) {
    const el = $('set-' + f.key); if (!el) return;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (keyWait) keyWait.cancel();
      el.textContent = 'Нажмите клавишу…'; el.classList.add('wait');
      const done = () => { removeEventListener('keydown', onKey, true); removeEventListener('mousedown', onOut, true); el.classList.remove('wait'); el.textContent = keyName(settings[f.key]); keyWait = null; };
      const onKey = (k) => {
        k.preventDefault(); k.stopImmediatePropagation();
        if (k.code === 'Escape') return done();
        if (RESERVED_KEYS.has(k.code)) { toast(`Клавиша ${keyName(k.code)} уже занята в игре — выберите другую`); return; }
        settings[f.key] = k.code; saveSettings(f.key); done();
        toast(`«${f.name.replace(/^Клавиша\s*/, '').replace(/[«»]/g, '')}» — ${keyName(k.code)}`);
      };
      const onOut = (m) => { if (m.target !== el) done(); };
      addEventListener('keydown', onKey, true); addEventListener('mousedown', onOut, true);
      keyWait = { cancel: done };
    });
  }
  function rebindAll() { renderSettings(); bindFields(GRAPHICS_FIELDS); bindFields(SENS_FIELDS); bindFields(GAME_FIELDS); syncSens(); }
  // быстрый слайдер чувствительности в меню паузы
  $('quick-sens').addEventListener('input', (e) => { settings.sens = +e.target.value; saveSettings('sens'); syncSens(); });
  rebindAll();
  document.querySelectorAll('#presets button').forEach(b => b.addEventListener('click', () => {
    const prevMsaa = settings.msaa;
    applyPreset(b.dataset.p); rebindAll();
    if (prevMsaa !== PRESETS[b.dataset.p].msaa) toast('Сглаживание применится после перезагрузки страницы');
  }));
  $('btn-touch-edit').addEventListener('click', () => app.editTouch?.());
  $('btn-reset-settings').addEventListener('click', () => { resetSettings(); rebindAll(); toast('Настройки сброшены'); });
}
