// Звук игры. Все записи лежат одним файлом assets/sounds/sfx.pack (сборка — scripts/sounds/build.py):
// [длина заголовка, uint32 LE][JSON { имя: [смещение, длина, громкость] }][mp3 подряд].
// «ak.0, ak.1, …» — варианты одного звука: каждый раз играет другой, поэтому очередь и шаги не звучат как заевшая пластинка.
import { settings } from './settings.js?v=202701021347';

const PACK = 'assets/sounds/sfx.pack?v=5';
// событие гранаты → [запись, громкость, с какого расстояния стихает, где уже не слышно, крутизна, «воздух»]
const NADE_SND = {
  throw: ['nade_throw', 0.4, 2, 25], bounce: ['nade_bounce', 0.55, 2.4, 35], bottle: ['nade_clink', 0.5, 2.4, 30], he: ['nade_he', 1, 12, 200, 0.7, 60], flash: ['nade_flash', 1, 9, 140, 0.8, 50],
  smoke_pop: ['nade_smoke', 0.8, 4, 60], smoke_hiss: ['nade_hiss', 0.4, 2.6, 30], glass: ['nade_glass', 0.9, 5, 70], inc: ['nade_inc', 0.9, 6, 80], ignite_big: ['nade_burn', 0.9, 5, 70], fire: ['nade_fire', 0.55, 3.2, 40], hiss: ['nade_out', 0.7, 3.5, 40], decoy_pop: ['nade_pop', 0.7, 5, 60],
};
// звуки, которые дал владелец игры (assets/sounds): попадание в голову и смерть. Шлем (hs_helmet) и урон от падения (fall_dmg)
// лежат там же — fall_dmg подключим, когда в игре появится урон от падения
const SAMPLES = { hsHit: 'hs_hit', hsKill: 'hs_kill', deathHead: 'death_head', death: 'death', hsHelmet: 'hs_helmet' };
// громкость звуков попадания в голову: сами файлы записаны на 8–14 дБ громче остальных (−2…−6 LUFS против −12…−16)
const HS_VOL = { hsHit: 0.28, hsKill: 0.3, hsHelmet: 0.22, deathHead: 0.55 };

// выстрел: имя записи, громкость, докуда слышно (ref — радиус полной громкости, м)
const SHOTS = {
  ak: ['ak', 0.8, 7], m4: ['m4', 0.76, 7], smg: ['smg', 0.62, 5], shotgun: ['shotgun', 0.9, 7], sniper: ['sniper', 1, 11],
  usp: ['usp', 0.72, 5.5], glock: ['glock', 0.66, 5.5], deagle: ['deagle', 0.92, 7], m1911: ['m1911', 0.74, 5.5],
  sil_usp: ['usps', 0.5, 2.6], sil_pistol: ['usps', 0.52, 2.6], sil_rifle: ['silrifle', 0.55, 3], sil_sniper: ['silrifle', 0.7, 3.4],
};
// звуки деталей оружия по событиям анимаций (viewarms.js): набор и высота (тяжёлое оружие — ниже)
const SETS = { ak: ['ak', 1], ar: ['ar', 1], hk: ['ar', 1.1], bolt: ['bolt', 1], pump: ['pump', 1], usps: ['pistol', 1], pistol: ['pistol', 1.05], deagle: ['pistol', 0.84] };
const PARTS = { magout: 0.34, magin: 0.4, rack: 0.34, forward: 0.38, shell: 0.4 };

const rnd = (a, b) => a + Math.random() * (b - a);

export class Audio {
  constructor() {
    this.ctx = null; this.buf = {}; this.sfx = {}; this.last = {}; this.stepSide = 0;
    this.pack = this.load(PACK);   // качаем сразу, раскодируем после первого касания (раньше браузер не даёт)
  }
  load(url) {
    const get = () => fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); });
    return get().catch(() => new Promise((ok) => setTimeout(ok, 1500)).then(get)).catch(() => null);
  }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = settings.volume; this.master.connect(this.ctx.destination);
      // ограничитель: перестрелка из многих стволов не хрипит, а одиночный выстрел проходит нетронутым
      const lim = this.ctx.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 4; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.12;
      const trim = this.ctx.createGain(); trim.gain.value = 0.74;   // компрессор сам поднимает уровень — возвращаем обратно
      this.bus = this.ctx.createGain(); this.bus.connect(lim).connect(trim).connect(this.master);
    } catch { this.ctx = null; return; }
    for (const [k, f] of Object.entries(SAMPLES)) this.load(`assets/sounds/${f}.mp3`).then((a) => a && this.ctx.decodeAudioData(a)).then((b) => { if (b) this.buf[k] = b; }).catch(() => {});
    this.pack.then((a) => a && this.unpack(a));
  }
  async unpack(a) {
    const n = new DataView(a).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(a, 4, n)));
    await Promise.all(Object.entries(head).map(async ([name, [o, len, vol]]) => {
      try {
        const b = await this.ctx.decodeAudioData(a.slice(4 + n + o, 4 + n + o + len));
        // mp3 добавляет в начало ~23 мс почти тишины — пропускаем их, чтобы звук не опаздывал за картинкой
        const d = b.getChannelData(0); let p = 0; for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
        const m = b.sampleRate * 0.023; let i = 0; while (i < m && Math.abs(d[i]) < p * 0.1) i++;
        (this.sfx[name.split('.')[0]] ??= []).push({ b, vol, off: Math.max(0, i / b.sampleRate - 0.0008) });
      } catch { /* один битый звук не ломает остальные */ }
    }));
    this.ready = true; this.pack = null;
  }
  setVolume(v) { if (this.master) this.master.gain.value = v; }

  // источник звука в мире: панорама и затухание с расстоянием относительно слушателя {pos, quat}; вдали пропадают высокие
  panner(pos, listener, ref = 2, roll = 1.1, air = 0) {
    const pan = this.ctx.createPanner();
    pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = ref; pan.rolloffFactor = roll;
    const rel = pos.clone().sub(listener.pos).applyQuaternion(listener.quat.clone().invert());
    if (pan.positionX) { pan.positionX.value = rel.x; pan.positionY.value = rel.y; pan.positionZ.value = rel.z; } else pan.setPosition(rel.x, rel.y, rel.z);
    pan.connect(this.bus);
    if (!air) return pan;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.3; lp.frequency.value = Math.max(700, 19000 * Math.exp(-rel.length() / air));
    lp.connect(pan); return lp;
  }
  // запись по имени: vol, rate — высота, at — задержка (с), pos/listener — точка мира (нет — у самого игрока)
  play(name, { vol = 1, rate = 1, vary = 0.02, at = 0, pos = null, listener = null, ref = 2, roll = 1.1, air = 0 } = {}) {
    const g = this.sfx[name]; if (!this.ctx || !g) return null;
    let i = Math.random() * g.length | 0; if (g.length > 1 && i === this.last[name]) i = (i + 1) % g.length; this.last[name] = i;
    const s = this.ctx.createBufferSource(), v = this.ctx.createGain();
    s.buffer = g[i].b; s.playbackRate.value = rate * rnd(1 - vary, 1 + vary); v.gain.value = vol * g[i].vol;
    s.connect(v).connect(pos && listener ? this.panner(pos, listener, ref, roll, air) : this.bus);
    s.start(at ? this.ctx.currentTime + at : 0, g[i].off); return s;
  }
  sample(name, vol = 1) {
    const b = this.buf[name]; if (!this.ctx || !b) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = b; g.gain.value = vol; s.connect(g).connect(this.bus); s.start();
  }

  // ---------- стрельба ----------
  // pos — мировая позиция (null = свой выстрел), listener — {pos, quat}; model — модель пистолета
  shot(id, silenced, pos, listener, model) {
    const key = id === 'pistol' ? (SHOTS[model] ? model : 'm1911') : id;
    const p = silenced ? SHOTS['sil_' + (id === 'pistol' ? (model === 'usp' ? 'usp' : 'pistol') : id === 'sniper' ? 'sniper' : 'rifle')] : SHOTS[key] || SHOTS.ak;
    if (!pos) this.play(p[0], { vol: p[1] });
    else this.play(p[0], { vol: p[1], pos, listener, ref: p[2], roll: 0.9, air: 26 });
  }
  // пуля ударила в стену
  impact(pos, listener) {
    const d = pos.distanceTo(listener.pos); if (d > 32) return;
    this.play('imp', { vol: 0.5, vary: 0.08, pos, listener, ref: 2.5, roll: 1, air: 30 });
    if (Math.random() < 0.18) this.play('ric', { vol: 0.3, vary: 0.1, pos, listener, ref: 3, roll: 1, air: 40 });
  }
  // чужая пуля прошла рядом с головой (o → e — её путь)
  whiz(o, e, listener) {
    const d = e.clone().sub(o), L = d.length(); if (L < 3) return; d.divideScalar(L);
    const t = listener.pos.clone().sub(o).dot(d); if (t < 2 || t > L + 0.5) return;
    const p = o.clone().addScaledVector(d, t), near = p.distanceTo(listener.pos);
    if (near < 1.8) this.play('whiz', { vol: 0.6 * (1 - near / 2.4), vary: 0.08, pos: p, listener, ref: 1.5, roll: 0.6 });
  }
  empty() { this.play('dry', { vol: 0.34 }); }
  zoom(on) { this.play('zoom', { vol: 0.3, rate: on ? 1 : 0.9 }); }
  // достать оружие
  draw(id) { const k = id === 'knife' ? 'draw_knife' : id === 'pistol' || id === 'c4' ? 'draw_pistol' : 'draw_rifle'; this.play(k, { vol: 0.42 }); }

  // граната в мире: своя запись, громкость и дальность у каждого события
  nadeAt(name, pos, listener, k = 1) {
    const p = NADE_SND[name]; if (!p || !this.ctx) return; const d = pos.distanceTo(listener.pos); if (d > p[3]) return;
    this.play(p[0], { vol: p[1] * k, vary: 0.04, pos, listener, ref: p[2], roll: p[4] ?? 1, air: p[5] ?? 30 });
  }
  // звон в ушах после вспышки: тонкий свист, остальное на это время глуше
  ring(k) {
    if (!this.ctx) return; const t = this.ctx.currentTime, L = 1.2 + 3.2 * k, c = this.ctx;
    for (const [f, v] of [[3150, 0.05], [4730, 0.02], [6300, 0.008]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * k, t + 0.03); g.gain.setTargetAtTime(0, t + L * 0.25, L * 0.24); o.connect(g).connect(this.master); o.start(t); o.stop(t + L * 1.6); }
    const b = this.bus.gain; b.cancelScheduledValues(t); b.setValueAtTime(1, t + 0.12); b.linearRampToValueAtTime(1 - 0.75 * k, t + 0.3); b.setValueAtTime(1 - 0.75 * k, t + L * 0.35); b.linearRampToValueAtTime(1, t + L);
  }
  nade(name, id) { const k = this.sfx['nade_' + name + '_' + id] ? 'nade_' + name + '_' + id : 'nade_' + name; if (this.sfx[k]) this.play(k, { vol: 0.5 }); }

  // ---------- попадания ----------
  headshot(name) { this.sample(name, HS_VOL[name]); }
  // я попал: глухой удар по телу, в голову — короткий хруст (тише выстрела)
  hit(head) { this.play(head ? 'hit_head' : 'hurt', { vol: 0.34, vary: 0.05 }); }
  // пуля попала в меня: по телу — яркий плотный удар, в бронежилет — чуть глуше
  hurt(armor) { this.play(armor ? 'hurt_armor' : 'hurt', { vol: 0.75, vary: 0.04 }); }
  // в меня попали: в голову (не насмерть) — звук попадания в голову, в тело — удар
  hurtBy(head, armor) { if (head && this.buf.hsHit) this.headshot('hsHit'); else this.hurt(armor); }
  // моя смерть: в голову — death5 + «попадание в голову 2», иначе — обычный звук смерти
  myDeath(head) { if (head) { this.headshot('deathHead'); this.headshot('hsKill'); } else this.sample('death', 0.9); }

  // ---------- перезарядка, осмотр (события клипов из viewarms.js) ----------
  foley(ev, kind) {
    if (ev === 'cloth') { this.play('cloth', { vol: 0.2, vary: 0.08 }); return; }
    if (ev === 'tap') { this.play('tap', { vol: 0.4, vary: 0.05 }); return; }
    const v = PARTS[ev]; if (!v) return;
    const [set, rate] = SETS[kind] || SETS.ar, name = `${set}_${ev}`;
    this.play(this.sfx[name] ? name : `ar_${ev}`, { vol: v, rate });
  }
  // перезарядка без анимации рук (VR)
  reload(dur, kind) { this.foley('magout', kind); setTimeout(() => this.foley('magin', kind), dur * 550); setTimeout(() => this.foley('forward', kind), dur * 900); }

  // ---------- нож ----------
  swing(heavy) { this.play(heavy ? 'swing_heavy' : 'swing', { vol: heavy ? 0.5 : 0.42, vary: 0.05 }); }
  stab() { this.play('stab', { vol: 0.6, vary: 0.05 }); }
  knifeWall() { this.play('knife_wall', { vol: 0.45, vary: 0.05 }); }
  // щелчок балисонга; без one — раскрытие целиком (два щелчка)
  flip(one) { this.play('flip', { vol: 0.34, vary: 0.05 }); if (!one) this.play('flip', { vol: 0.38, vary: 0.05, at: 0.18 }); }

  // оружие упало на землю
  clatter(light, k, pos, listener) { this.play(this.sfx.wpn_drop ? 'wpn_drop' : 'tap', { vol: 0.7 * k, rate: light ? 1.2 : 1, vary: 0.06, pos, listener, ref: 2.4, roll: 1.2, air: 25 }); }

  // ---------- шаги ----------
  // k — сила (бег 1, шаг тише); pos нет — свои шаги
  step(surf, k, pos, listener) {
    if (pos && pos.distanceTo(listener.pos) > 26) return;
    this.play('step_' + surf, pos ? { vol: 0.62 * k, vary: 0.06, pos, listener, ref: 4.5, roll: 1.5, air: 22 } : { vol: 0.24 * k, vary: 0.06 });
  }
  jump(pos, listener) { this.play('cloth', { vol: pos ? 0.3 : 0.16, pos, listener }); }
  land(surf, k, pos, listener) {
    if (pos && pos.distanceTo(listener.pos) > 26) return;
    this.play('land', pos ? { vol: 0.8 * k, vary: 0.05, pos, listener, ref: 2.2, roll: 1.4, air: 18 } : { vol: 0.42 * k, vary: 0.05 });
  }

  // ---------- бомба и магазин ----------
  c4(what, pos, listener, vol = 0.5, rate = 1) { this.play('c4_' + what, { vol, rate, vary: what === 'key' ? 0.06 : 0, pos, listener, ref: 9, roll: 0.8, air: 45 }); }
  boom(pos, listener) { this.play('c4_boom', { vol: 1, vary: 0, pos, listener, ref: 16, roll: 0.6, air: 70 }); }
  buy() { this.play('buy', { vol: 0.45 }); }
  click() { this.play('tick', { vol: 0.3 }); }
  // тон (сигналы начала и конца раунда): pos/listener — из точки мира, иначе у самого игрока
  tone(freq, vol = 0.2, len = 0.08, pos = null, listener = null, type = 'square') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(pos && listener ? this.panner(pos, listener, 3, 0.9) : this.bus); o.start(t); o.stop(t + len + 0.02);
  }
}
