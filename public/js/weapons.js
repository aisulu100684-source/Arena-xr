// Оружие: характеристики, сборка модели с обвесами и скином, рабочая оптика, стрельба.
import * as THREE from 'three';
import { assets } from './assets.js?v=202701011621';
import { makeSkinMaterial, makeTexturedSkinMaterial, makeArtMaterial, skinFits, SKIN_BY_ID } from './skins.js?v=202701011621';
import { DGL_SLIDE, DGL_CYC } from './deagle.js?v=202701011621';
import { buildKnife, KNIVES } from './knife.js?v=202701011621';
import { settings, IS_MOBILE } from './settings.js?v=202701011621';
import { attachCharm, CHARM_BY_ID } from './charms.js?v=202701011621';
import { GLOVE_IDS } from './charmat.js?v=202701011621';

export const WEAPON_ORDER = ['pistol', 'smg', 'ak', 'm4', 'shotgun', 'sniper', 'knife'];
export const PRIMARIES = ['ak', 'm4', 'sniper', 'smg', 'shotgun'];   // основное оружие: при себе только одно

// Модели — реалистичное оружие (CC0, см. CREDITS.md) в натуральную величину.
// hand — где у камеры находится рукоять (хват правой рукой) в положении «от бедра».
export const NADE_IDS = ['he', 'flash', 'smoke', 'molotov', 'incendiary', 'decoy'];
function nade(name, dmg = 0) { return { name, cls: 'Граната', nade: true, len: 0.12, att: 0.1, dmg, head: 1, rpm: 60, auto: false, mag: 0, reload: 0, pellets: 1, spread: [0, 0], recoil: 0, range: 0, mobility: 1.05, mounts: { optic: null, under: null }, hand: [0, 0, 0], slots: { optic: ['none'], muzzle: ['none'], under: ['none'], side: ['none'] } }; }
export const WEAPONS = {
  pistol: {
    name: 'Desert Eagle', cls: 'Пистолет', model: 'real/deagle', real: true, len: 0.27, att: 0.12,
    dmg: 53, head: 2.0, rpm: 267, auto: false, mag: 7, reload: 2.1, pellets: 1, spread: [0.022, 0.003], recoil: 2.6, range: 45, mobility: 1.0,
    mounts: { optic: [0.18, 0.5], under: [0.62, 0.88], sideUnder: true }, relief: 0.42,
    hand: [0.075, -0.15, -0.39], hipRot: [-0.03, -0.02, 0.02], slots: { optic: ['none', 'reddot'], muzzle: ['none', 'silencer-short'], under: ['none'], side: ['none', 'flashlight', 'laser'] },
  },
  smg: {
    name: 'MP5', cls: 'Пистолет-пулемёт', model: 'real/smg', real: true, len: 0.7, att: 0.165,
    dmg: 19, head: 1.8, rpm: 800, auto: true, mag: 30, reload: 1.9, pellets: 1, spread: [0.035, 0.006], recoil: 1.0, range: 35, mobility: 0.97,
    mounts: { optic: 'marker', under: 'marker' }, relief: 0.17,
    hand: [0.1192, -0.2295, -0.268], hipRot: [-0.036, -0.081, 0.11], slots: { optic: ['none', 'reddot', 'scope-1'], muzzle: ['none', 'silencer-short', 'silencer-long'], under: ['none', 'grip'], side: ['none', 'flashlight', 'laser'] },
  },
  ak: {
    name: 'AK-47', cls: 'Штурмовая винтовка', model: 'real/ak', real: true, len: 0.88, att: 0.165,
    // 4 попадания в любую часть тела, кроме головы (3×31 = 93 < 100, с глушителем 4×29.5 > 100), в голову — сразу насмерть (×4);
    // урон не падает с расстоянием
    dmg: 31, head: 4.0, noFalloff: true, rpm: 600, auto: true, mag: 30, reload: 2.3, pellets: 1, spread: [0.045, 0.004], recoil: 1.55, range: 70, mobility: 0.9,
    mounts: { optic: 'marker', under: 'marker' }, relief: 0.2,
    // у камеры как в CounterFlame: настоящий размер, в покое ~0.54 м от глаза — ствольная коробка не закрывает пол-экрана,
    // правая рука за кадром (подобрано по точкам кадра: мушка, целик, защёлка и задний край крышки ствольной коробки; вниз — смещение в main.js)
    hand: [0.1206, -0.1798, -0.3649], hipRot: [-0.0064, 0.0067, 0.1291],
    // прежняя база ближе к лицу: от неё идут перезарядка и осмотр (подобраны по видео), main.js плавно переводит к ней и обратно
    clipHand: [0.0952, -0.1626, -0.2286], clipRot: [-0.0244, -0.0639, -0.12],
    slots: { optic: ['none', 'reddot', 'scope-1', 'scope-2'], muzzle: ['none', 'silencer-short', 'silencer-long'], under: ['none', 'grip'], side: ['none', 'flashlight', 'laser'] },
  },
  m4: {
    name: 'M4A1', cls: 'Карабин', model: 'real/m4', real: true, len: 0.84, att: 0.165,
    dmg: 27, head: 2.0, rpm: 760, auto: true, mag: 30, reload: 2.1, pellets: 1, spread: [0.04, 0.003], recoil: 1.2, range: 75, mobility: 0.92,
    mounts: { optic: 'marker', under: 'marker' }, relief: 0.17,
    hand: [0.1628, -0.2003, -0.392], hipRot: [0.0145, -0.016, 0.03], slots: { optic: ['none', 'reddot', 'scope-1', 'scope-2', 'scope-3'], muzzle: ['none', 'silencer-short', 'silencer-long'], under: ['none', 'grip'], side: ['none', 'flashlight', 'laser'] },
  },
  shotgun: {
    name: 'M870', cls: 'Дробовик', model: 'real/shotgun', real: true, len: 1.03, att: 0.165,
    dmg: 14, head: 1.5, rpm: 70, auto: false, mag: 6, reload: 2.6, pellets: 9, spread: [0.075, 0.055], recoil: 3.2, range: 14, mobility: 0.93,
    mounts: { optic: [0.33, 0.47], under: 'marker' }, relief: 0.2,
    hand: [0.1229, -0.1965, -0.3002], hipRot: [-0.0334, -0.0577, 0.05], slots: { optic: ['none', 'reddot', 'scope-1'], muzzle: ['none'], under: ['none'], side: ['none', 'flashlight', 'laser'] },
  },
  sniper: {
    name: 'AWP', cls: 'Снайперская винтовка', model: 'real/awp', real: true, len: 1.18, att: 0.165,
    dmg: 115, head: 2.5, rpm: 41, auto: false, mag: 10, reload: 3.67, pellets: 1, spread: [0.09, 0.0006], recoil: 4.5, range: 200, mobility: 0.85,
    mounts: { optic: null, under: 'marker' }, relief: 0.2,
    // у бедра — как в CS2 (подобрано по кадрам: прицел над правым нижним углом, рукоять затвора видна справа)
    hand: [0.1059, -0.1801, -0.2416], hipRot: [-0.0289, -0.067, -0.0179], slots: { optic: ['builtin'], muzzle: ['none', 'silencer-long'], under: ['none', 'bipod'], side: ['none', 'laser'] },
  },
  knife: {
    name: 'Нож', cls: 'Нож', melee: true, len: 0.22, att: 0.1,
    dmg: 34, heavy: 65, backstab: 2.6, head: 1, rpm: 150, auto: true, mag: 0, reload: 0, pellets: 1, spread: [0, 0], recoil: 0, range: 1.9, mobility: 1.08,
    mounts: { optic: null, under: null },
    hand: [0.15, -0.14, -0.42], slots: { optic: ['none'], muzzle: ['none'], under: ['none'], side: ['none'] },
  },
  // бомба (режим «Закладка бомбы», 4-й слот у одного из террористов): не стреляет — с ней в руках закладывают на точке
  c4: {
    name: 'C4', cls: 'Бомба', bomb: true, len: 0.2, att: 0.1,
    dmg: 0, head: 1, rpm: 60, auto: false, mag: 0, reload: 0, pellets: 1, spread: [0, 0], recoil: 0, range: 0, mobility: 1.0,
    mounts: { optic: null, under: null }, hand: [0, 0, 0], slots: { optic: ['none'], muzzle: ['none'], under: ['none'], side: ['none'] },
  },
  // гранаты (слот 4): поведение — в nades.js, вид в руках — в nadeview.js
  he: nade('Осколочная граната', 98), flash: nade('Световая граната'), smoke: nade('Дымовая граната'), molotov: nade('Коктейль Молотова', 8), incendiary: nade('Зажигательная граната', 8), decoy: nade('Ложная граната', 5),
};

// Бронежилет (режим «Закладка бомбы», как в CS2): попадание в тело при броне (или в голову при шлеме) отнимает у здоровья
// только долю урона (пробитие брони оружием), половина остального уходит в броню. Если брони не хватает — остаток идёт в здоровье.
// АК — 0.81, а не 0.775 как в CS2: у нашего АК 31 урона за пулю, и так он по-прежнему убивает 4 пулями в тело и в бронежилете.
const ARMOR_PEN = { ak: 0.81, m4: 0.75, sniper: 0.975, smg: 0.65, shotgun: 0.5, knife: 0.85, deagle: 0.93, usp: 0.5, glock: 0.47, m1911: 0.5, he: 0.58, decoy: 0.5 };
export function armorPen(id, model) { return id === 'pistol' ? (ARMOR_PEN[model] ?? 0.5) : (ARMOR_PEN[id] ?? 0.75); }
/** Урон здоровью с учётом брони сущности ent (armor 0..100, helmet); броня уменьшается. */
export function armorDamage(ent, dmg, head, id, model) {
  if (!(ent.armor > 0) || (head && !ent.helmet) || !id || id === 'fall' || id === 'c4' || id === 'molotov' || id === 'incendiary') return dmg;   // огонь броню не замечает

  let hp = dmg * armorPen(id, model), ar = (dmg - hp) * 0.5;
  if (ar > ent.armor) { ar = ent.armor; hp = dmg - ar * 2; }
  ent.armor = Math.max(0, ent.armor - ar);
  if (ent.armor < 0.5) { ent.armor = 0; ent.helmet = false; }
  return hp;
}

export const ATTACHMENTS = {
  optic: {
    none: { name: 'Механический', zoom: 1.3 },
    reddot: { name: 'Коллиматор', zoom: 1.45 },
    'scope-1': { name: 'Прицел 2x', zoom: 2, reticle: 1 },
    'scope-2': { name: 'Прицел 4x', zoom: 4, reticle: 2 },
    'scope-3': { name: 'Прицел 8x', zoom: 8, reticle: 3 },
    builtin: { name: 'Снайперский 6x', zoom: 6, reticle: 2 },
  },
  muzzle: {
    none: { name: 'Нет' },
    'silencer-short': { name: 'Глушитель', silenced: true, dmg: 0.95, recoil: 0.9 },
    'silencer-long': { name: 'Длинный глушитель', silenced: true, dmg: 1.0, recoil: 0.82, spread: 0.85, mobility: 0.97 },
  },
  under: {
    none: { name: 'Нет' },
    grip: { name: 'Тактическая рукоять', recoil: 0.75, spread: 0.9 },
    bipod: { name: 'Сошки', recoil: 0.7, mobility: 0.95 },
  },
  side: {
    none: { name: 'Нет' },
    flashlight: { name: 'Фонарь' },
    laser: { name: 'Лазерный целеуказатель', hip: 0.6 },
  },
};
export const SLOT_NAMES = { optic: 'Прицел', muzzle: 'Дуло', under: 'Подствольный', side: 'Тактический' };

// пистолет на выбор: у каждого своя модель и характеристики (остальное — из WEAPONS.pistol)
// USP-S — пистолет со встроенным глушителем (модель scripts/usps): свои хват у камеры, анимации (vkind) и обвесы без дульных
export const PISTOLS = {
  deagle: { name: 'Desert Eagle', model: 'real/deagle', len: 0.27, dmg: 53, rpm: 267, mag: 7, reload: 2.2, recoil: 2.6, spread: [0.022, 0.003], vkind: 'deagle',
    // покой — по кадру CS2: мушка, углы дульной части и задника затвора; хват, клипы и выстрел — deagle.js
    hand: [0.1947, -0.171, -0.5306], hipRot: [0.0167, 0.0701, -0.0082] },
  usp: { name: 'USP-S', model: 'real/usps', len: 0.354, dmg: 35, rpm: 352, mag: 12, reload: 2.2, recoil: 1.3, spread: [0.016, 0.0025], silenced: true, vkind: 'usps',
    // фонарь и лазер — под рамкой перед спусковой скобой (доли длины с глушителем), а не под глушителем
    mounts: { optic: null, under: [0.38, 0.52], sideUnder: true },
    // у камеры — как в CounterFlame (кадр покоя видео, подбор по целику, курку, задней грани затвора и концу глушителя):
    // пистолет дальше от лица, чем остальные, ствол почти прямо вперёд — на экране глушитель смотрит к прицелу вверх-влево
    hand: [0.1003, -0.1479, -0.5343], hipRot: [0.0409, 0.0676, -0.0045],
    slots: { optic: ['none'], muzzle: ['none'], under: ['none'], side: ['none', 'flashlight', 'laser'] } },
  // Glock-18: стартовый пистолет террористов (характеристики — как в CS2: 20 патронов, слабее USP-S, но быстрее)
  glock: { name: 'Glock-18', model: 'real/glock', len: 0.202, dmg: 30, rpm: 400, mag: 20, reload: 2.2, recoil: 1.15, spread: [0.019, 0.003], vkind: 'usps', magLean: 0.15,
    // хват, доставание, перезарядка и осмотр — те же, что у USP-S; метки рукояти поставлены так же относительно спуска и задника.
    // magLean — рукоять Glock наклонена сильнее: магазин выходит вдоль неё
    hand: [0.1003, -0.1479, -0.5343], hipRot: [0.0409, 0.0676, -0.0045] },
  m1911: { name: 'M1911', model: 'real/pistol', len: 0.22, dmg: 30, rpm: 400, mag: 7, reload: 1.35, recoil: 1.6, spread: [0.02, 0.003] },
};
export const PISTOL_IDS = Object.keys(PISTOLS);
// общие для всех пистолетов параметры (копия до выбора модели): свои ключи модели (хват, обвесы, глушитель) не «перетекают» к другой
const PISTOL_BASE = { ...WEAPONS.pistol };
/** Описание оружия с учётом выбранной модели пистолета. */
export function wdef(id, cfg) { return id === 'pistol' ? { ...PISTOL_BASE, ...(PISTOLS[cfg?.model] || PISTOLS.deagle) } : WEAPONS[id]; }
/** Свой пистолет: WEAPONS.pistol получает характеристики выбранной модели (магазин, перезарядка, имя в HUD). */
export function applyPistol(lo) {
  const P = WEAPONS.pistol;
  for (const k of Object.keys(P)) if (!(k in PISTOL_BASE)) delete P[k];
  Object.assign(P, PISTOL_BASE, PISTOLS[lo?.pistol?.model] || PISTOLS.deagle);
}

export function defaultLoadout() {
  return {
    pistol: { optic: 'none', muzzle: 'none', under: 'none', side: 'none', skin: 'default', charm: 'bomb', model: 'deagle' },
    smg: { optic: 'reddot', muzzle: 'none', under: 'grip', side: 'none', skin: 'digital', charm: 'duck' },
    ak: { optic: 'reddot', muzzle: 'none', under: 'none', side: 'none', skin: 'default', charm: 'chick' },
    m4: { optic: 'scope-2', muzzle: 'silencer-short', under: 'grip', side: 'none', skin: 'forest', charm: 'skull' },
    shotgun: { optic: 'none', muzzle: 'none', under: 'none', side: 'flashlight', skin: 'default', charm: 'bullet' },
    sniper: { optic: 'builtin', muzzle: 'none', under: 'none', side: 'none', skin: 'default', charm: 'cat' },
    knife: { optic: 'none', muzzle: 'none', under: 'none', side: 'none', skin: 'default', model: 'butterfly' },
  };
}
export function validLoadout(l) {
  const d = defaultLoadout(); const out = {};
  for (const w of WEAPON_ORDER) {
    out[w] = { ...d[w] };
    const src = l && l[w];
    if (!src) continue;
    if (w === 'pistol' && PISTOLS[src.model]) out[w].model = src.model;
    const sl = wdef(w, out[w]).slots;   // у пистолета обвесы — по выбранной модели
    for (const s of ['optic', 'muzzle', 'under', 'side']) if (sl[s].includes(src[s])) out[w][s] = src[s];
    if (Object.hasOwn(SKIN_BY_ID, src.skin)) out[w].skin = src.skin;
    if (w !== 'knife' && Object.hasOwn(CHARM_BY_ID, src.charm)) out[w].charm = src.charm;
    // у каждой модели пистолета и ножа запоминается свой скин
    if ((w === 'pistol' || w === 'knife') && src.skins && typeof src.skins === 'object') { const m = {}; for (const id of w === 'knife' ? Object.keys(KNIVES) : PISTOL_IDS) if (Object.hasOwn(SKIN_BY_ID, src.skins[id])) m[id] = src.skins[id]; out[w].skins = m; }
    if (w === 'knife') { if (src.st > 0) out[w].st = Math.min(999999, Math.floor(src.st)) || 0; if (Object.hasOwn(KNIVES, src.model)) out[w].model = src.model; if (!skinFits(SKIN_BY_ID[out[w].skin], w, out[w].model)) out[w].skin = 'default'; }
  }
  out.primary = l && PRIMARIES.includes(l.primary) ? l.primary : 'ak';
  out.gloves = l && GLOVE_IDS.includes(l.gloves) ? l.gloves : 'default';
  return out;
}

/** Меняет модель пистолета в cfg вместе с её скином (роспись чужой модели не подходит). */
export function setPistolModel(cfg, model) {
  const skins = { ...cfg.skins, [cfg.model]: cfg.skin }, s = SKIN_BY_ID[skins[model] ?? cfg.skin];
  return { ...cfg, skins, model, skin: s && skinFits(s, 'pistol', wdef('pistol', { model }).model) ? s.id : 'default' };
}

/** Меняет модель ножа: скин остаётся, а расписанный под одну модель (бабочку) ждёт, пока её снова возьмут. */
export function setKnifeModel(cfg, model) {
  const skins = { ...cfg.skins, [cfg.model]: cfg.skin }, own = SKIN_BY_ID[skins[model]], cur = SKIN_BY_ID[cfg.skin];
  const s = cur && cur.id !== 'default' && skinFits(cur, 'knife', model) ? cur : own?.model === model ? own : null;
  return { ...cfg, skins, model, skin: s ? s.id : 'default' };
}

// Итоговые характеристики с учётом обвесов
export function weaponStats(id, cfg) {
  const w = wdef(id, cfg);
  let dmg = 1, recoil = 1, spread = 1, mobility = 1, hip = 1;
  for (const s of ['muzzle', 'under', 'side']) {
    const a = ATTACHMENTS[s][cfg[s]] || {};
    dmg *= a.dmg || 1; recoil *= a.recoil || 1; spread *= a.spread || 1; mobility *= a.mobility || 1; hip *= a.hip || 1;
  }
  return {
    dmg: w.dmg * dmg, rpm: w.rpm, recoil: w.recoil * recoil, spreadHip: w.spread[0] * spread * hip, spreadAds: w.spread[1] * spread,
    mobility: w.mobility * mobility, zoom: ATTACHMENTS.optic[cfg.optic]?.zoom || 1.3, silenced: !!w.silenced || !!ATTACHMENTS.muzzle[cfg.muzzle]?.silenced,
    mag: w.mag, range: w.range, pellets: w.pellets, head: w.head,
  };
}

// ---------------- анализ геометрии моделей ----------------
const analysisCache = new Map();
function analyze(name) {
  if (analysisCache.has(name)) return analysisCache.get(name);
  const root = assets.weapons[name];
  root.updateMatrixWorld(true);
  const verts = [], glass = [], markers = {};
  const v = new THREE.Vector3();
  root.traverse((o) => {
    if (o.name.startsWith('M_') && !o.isMesh) markers[o.name.slice(2)] = o.getWorldPosition(new THREE.Vector3());
    if (!o.isMesh) return;
    const isGlass = /glass/i.test(o.name) || /glass/i.test(o.parent?.name || '');
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      (isGlass ? glass : verts).push(v.x, v.y, v.z);
    }
  });
  const box = new THREE.Box3();
  for (let i = 0; i < verts.length; i += 3) box.expandByPoint(v.set(verts[i], verts[i + 1], verts[i + 2]));
  for (let i = 0; i < glass.length; i += 3) box.expandByPoint(v.set(glass[i], glass[i + 1], glass[i + 2]));
  const L = box.max.x - box.min.x;
  const slab = (f0, f1, fn, init) => {
    const x0 = box.min.x + f0 * L, x1 = box.min.x + f1 * L; let r = init, zMax = 0;
    for (let i = 0; i < verts.length; i += 3) if (verts[i] >= x0 && verts[i] <= x1) { r = fn(r, verts[i + 1]); zMax = Math.max(zMax, Math.abs(verts[i + 2])); }
    return { x: (x0 + x1) / 2, y: r, z: zMax };
  };
  let my = 0, mz = 0, mn = 0;
  for (let i = 0; i < verts.length; i += 3) if (verts[i] > box.max.x - 0.02 * L) { my += verts[i + 1]; mz += verts[i + 2]; mn++; }
  const a = {
    box, L, verts, glass, markers,
    muzzle: new THREE.Vector3(box.max.x, mn ? my / mn : 0, mn ? mz / mn : 0),
    top: (f0, f1) => slab(f0, f1, Math.max, -Infinity),
    bottom: (f0, f1) => slab(f0, f1, Math.min, Infinity),
  };
  // окуляр (стекло со стороны стрелка)
  if (glass.length) {
    let gx0 = Infinity, gx1 = -Infinity;
    for (let i = 0; i < glass.length; i += 3) { gx0 = Math.min(gx0, glass[i]); gx1 = Math.max(gx1, glass[i]); }
    const mid = (gx0 + gx1) / 2; let cx = 0, cy = 0, cz = 0, n = 0;
    for (let i = 0; i < glass.length; i += 3) if (glass[i] < mid) { cx += glass[i]; cy += glass[i + 1]; cz += glass[i + 2]; n++; }
    const c = new THREE.Vector3(cx / n, cy / n, cz / n); let r = 0;
    for (let i = 0; i < glass.length; i += 3) if (glass[i] < mid) r = Math.max(r, Math.hypot(glass[i + 1] - c.y, glass[i + 2] - c.z));
    a.eyepiece = { center: c, radius: r, frontX: gx1 };
  }
  analysisCache.set(name, a);
  return a;
}

function partOf(name) {
  if (/glass/i.test(name)) return 'glass';
  if (/^black$|^darkmetal$|maindark|^grey$/i.test(name)) return 'accent';
  return 'main';
}

// Клонирует модель и назначает материалы скина.
// У реалистичных моделей скин рисуется поверх их PBR-текстур (нормали и износ сохраняются).
const SKINNABLE = /^(Weapon|Cover|Scope)(\.\d+)?$/;   // Blender добавляет .001 к одинаковым именам
function cloneSkinned(name, skin, envMap, half = false) {
  const src = assets.weapons[name];
  const obj = src.clone(true);
  // авторский скин: роспись только на своей модели, обвесы и чужие модели остаются заводскими
  const art = SKIN_BY_ID[skin]?.art === name, srcMeshes = [];
  if (SKIN_BY_ID[skin]?.art) {
    if (art) { src.traverse((o) => { if (o.isMesh) srcMeshes.push(o); }); src.updateMatrixWorld(true); }
    else skin = 'default';
  }
  let mi = 0;
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    if (art) { const am = makeArtMaterial(skin, name, srcMeshes[mi++], envMap, half); if (am) { o.material = am; return; } }
    if (o.material.map) { // текстурированная модель
      o.material = SKINNABLE.test(o.material.name) ? makeTexturedSkinMaterial(skin, o.material, envMap) : texturedPlain(o.material, envMap);
      return;
    }
    const nodeName = o.name || o.parent?.name || '';
    const part = partOf(nodeName) === 'glass' || /glass/i.test(o.parent?.name || '') ? 'glass' : partOf(nodeName);
    o.material = makeSkinMaterial(skin, part, o.material.color, envMap);
  });
  return obj;
}
const plainCache = new Map();
function texturedPlain(m, envMap) {
  const k = m.uuid + (envMap ? 1 : 0);
  if (!plainCache.has(k)) { const c = m.clone(); c.envMap = envMap; c.envMapIntensity = 0.8; plainCache.set(k, c); }
  return plainCache.get(k);
}

// ---------------- шейдеры оптики ----------------
const LENS_VS = `varying vec2 vUv; varying vec3 vWorld; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const LENS_FS = `
uniform sampler2D tScope; uniform int reticle; uniform vec3 lensCenter, lensAxis, lensRight, lensUp; uniform float lensRadius; uniform float uActive;
varying vec2 vUv; varying vec3 vWorld;
float line(float d, float w){ return 1.0 - smoothstep(w, w + fwidth(d)*1.5, abs(d)); }
void main(){
  vec2 p = vUv*2.0-1.0;
  vec3 toEye = cameraPosition - lensCenter;
  float behind = dot(toEye, -lensAxis);
  vec3 lateral = toEye + lensAxis*behind;
  vec2 off = vec2(dot(lateral, lensRight), dot(lateral, lensUp)) / max(lensRadius*3.5, 1e-4);
  float farK = clamp((behind-0.06)/0.5, 0.0, 1.0);
  vec2 uv = vUv + off*0.12;
  vec3 col = texture2D(tScope, uv).rgb;
  // тень окуляра: при смещении глаза картинка закрывается чёрным кольцом
  float edge = length(p + off*1.4) + farK*0.55;
  float vig = smoothstep(1.0, 0.82, edge);
  col *= vig * uActive;
  vec2 q = (uv-0.5)*2.0; vec3 ret = vec3(0.0); float rm = 0.0;
  if(reticle==1){ // дуплекс
    float thin = max(line(q.x,0.006)*step(abs(q.y),1.0), line(q.y,0.006));
    float thick = max(line(q.x,0.03)*step(0.35,abs(q.y)), line(q.y,0.03)*step(0.35,abs(q.x)));
    rm = max(thin,thick);
  } else if(reticle==2){ // мил-дот
    rm = max(line(q.x,0.005), line(q.y,0.005));
    for(int i=1;i<=4;i++){ float s = float(i)*0.16; rm = max(rm, 1.0-smoothstep(0.012,0.02,length(q-vec2(s,0.0)))); rm = max(rm, 1.0-smoothstep(0.012,0.02,length(q+vec2(s,0.0)))); rm = max(rm, 1.0-smoothstep(0.012,0.02,length(q-vec2(0.0,s)))); rm = max(rm, 1.0-smoothstep(0.012,0.02,length(q+vec2(0.0,s)))); }
  } else { // тонкий крест с красной точкой
    rm = max(line(q.x,0.004)*step(0.06,abs(q.y)), line(q.y,0.004)*step(0.06,abs(q.x)));
    float dotm = 1.0-smoothstep(0.012,0.02,length(q)); ret = vec3(1.0,0.1,0.05)*dotm*3.0;
  }
  col = mix(col, vec3(0.0), rm*vig) + ret*vig;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const DOT_FS = `
uniform vec3 axis; uniform vec3 dotColor; uniform float size;
varying vec2 vUv; varying vec3 vWorld;
void main(){
  vec3 vd = normalize(vWorld - cameraPosition);
  float ang = acos(clamp(dot(vd, axis), -1.0, 1.0));
  float core = 1.0 - smoothstep(size*0.6, size, ang);
  float glow = (1.0 - smoothstep(size, size*3.5, ang)) * 0.35;
  vec2 e = abs(vUv-0.5)*2.0; float frame = smoothstep(0.92, 1.0, max(e.x,e.y));
  vec3 c = dotColor * (core*2.5 + glow) + vec3(0.25,0.35,0.3)*0.06;
  gl_FragColor = vec4(c, clamp(core + glow + 0.07, 0.0, 1.0));
}`;

// ---------------- сборка модели ----------------
// AWP: задняя муфта затвора в модели слита с коробкой — отделяем её (несвязный кусок сетки), чтобы она уходила назад вместе с
// рукоятью, и добавляем стебель затвора, который при этом открывается
const _awpCut = new WeakMap();   // геометрия -> { rest, cut } (общая для всех копий)
const _rodGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.1, 18).rotateX(Math.PI / 2);
const _rodMat = new THREE.MeshStandardMaterial({ color: 0x8d9094, metalness: 0.9, roughness: 0.32 });
function cutLoose(geo, m, want) {
  const P = geo.attributes.position, I = geo.index, n = P.count, par = Array.from({ length: n }, (_, i) => i), at = new Map(), v = new THREE.Vector3();
  const f = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  const V = [];
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(m); V.push(v.clone());
    const k = `${Math.round(v.x * 1e4)},${Math.round(v.y * 1e4)},${Math.round(v.z * 1e4)}`;
    if (at.has(k)) par[f(i)] = f(at.get(k)); else at.set(k, i);
  }
  const N = I ? I.count : n, ix = (i) => (I ? I.getX(i) : i);
  for (let i = 0; i < N; i += 3) { const a = f(ix(i)); par[f(ix(i + 1))] = a; par[f(ix(i + 2))] = f(a); }
  const box = new Map();
  for (let i = 0; i < n; i++) { const r = f(i); if (!box.has(r)) box.set(r, new THREE.Box3()); box.get(r).expandByPoint(V[i]); }
  const cut = [], rest = [];
  for (let i = 0; i < N; i += 3) (want(box.get(f(ix(i)))) ? cut : rest).push(ix(i), ix(i + 1), ix(i + 2));
  if (!cut.length || !rest.length) return null;
  const mk = (idx) => { const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(idx); g.boundingSphere = geo.boundingSphere?.clone() ?? null; return g; };
  return { cut: mk(cut), rest: mk(rest) };
}
function awpShroud(body, parts) {
  const B = parts.Bolt; if (!B) return;
  body.updateMatrixWorld(true);
  const host = B.o.parent, inv = host.matrixWorld.clone().invert(), found = [];
  // куски у задней стенки коробки: муфта и указатель взвода
  const want = (b) => b.min.z > -0.1 && b.max.z < -0.0405 && b.max.z > -0.0445 && b.min.y > -0.0615 && b.max.y < -0.0395 && b.max.x - b.min.x < 0.03;
  body.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    for (let q = o; q; q = q.parent) if (q === B.o) return;
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    if (!_awpCut.has(o.geometry)) _awpCut.set(o.geometry, cutLoose(o.geometry, m, want));
    const c = _awpCut.get(o.geometry); if (c) found.push([o, m, c]);
  });
  if (!found.length) return;
  const g = new THREE.Group(); g.name = 'Shroud';
  for (const [o, m, c] of found) { o.geometry = c.rest; const k = new THREE.Mesh(c.cut, o.material); k.castShadow = o.castShadow; k.applyMatrix4(m); g.add(k); }
  const rod = new THREE.Mesh(_rodGeo, _rodMat); rod.position.set(0, -0.0495, -0.142); g.add(rod);
  host.add(g);
  parts.Shroud = { o: g, p: g.position.clone(), q: g.quaternion.clone() };
}

// opts: { envMap, lite (для чужих аватаров: без оптики/света), scopeRes }
export function buildWeapon(id, cfg, opts = {}) {
  const w = wdef(id, cfg);
  if (w.melee) { const k = buildKnife(id, cfg, opts, weaponStats(id, cfg)); if (!opts.envMap) noEnvFix(k.group); return k; }
  const a = analyze(w.model);
  const M = a.markers;
  const s = w.real ? 1 : w.len / a.L;   // единицы модели -> метры (реалистичные модели уже в метрах)
  const frac = (x) => (x - a.box.min.x) / a.L;
  const A = w.att / s;            // масштаб обвесов в единицах оружия
  const group = new THREE.Group(); group.name = 'weapon-' + id;
  const inner = new THREE.Group();
  inner.rotation.y = Math.PI / 2;  // +X модели -> -Z (вперёд)
  inner.scale.setScalar(s);
  group.add(inner);
  const env = opts.envMap || null;
  const body = cloneSkinned(w.model, cfg.skin, env, !opts.hires && (!!opts.lite || IS_MOBILE));
  inner.add(body);
  // детали, которые двигаются при выстреле и перезарядке
  const parts = {};
  body.traverse((o) => {
    if (/^(Slide|BoltCarrier|Bolt|Pump|Magazine|ChargingHandle|Trigger|Hammer|Barrel|Silencer|SlideCatch|Round|MagRounds)$/.test(o.name) && !parts[o.name]) parts[o.name] = { o, p: o.position.clone(), q: o.quaternion.clone() };
    if (o.name === 'RearSight' && cfg.optic !== 'none') o.visible = false;   // откидной целик убираем под оптику
    if (o.name === 'OpticRail') o.visible = cfg.optic !== 'none' && cfg.optic !== 'builtin';
  });

  if (id === 'sniper' && !opts.lite) awpShroud(body, parts);

  const out = { id, cfg, group, inner, scale: s, scope: null, dot: null, light: null, laser: null, stats: weaponStats(id, cfg), vkind: w.vkind || null, magLean: w.magLean || 0 };
  const mk = (x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); inner.add(o); return o; };

  // --- дуло ---
  if (M.Muzzle) a.muzzle.copy(M.Muzzle);
  let muzzleX = a.muzzle.x;
  if (cfg.muzzle !== 'none' && !w.silenced && assets.weapons[cfg.muzzle]) {   // встроенный глушитель — без дульного обвеса
    const m = cloneSkinned(cfg.muzzle, cfg.skin === 'default' ? 'default' : cfg.skin, env);
    m.scale.setScalar(A); m.position.set(a.muzzle.x - 0.02 * a.L, a.muzzle.y, a.muzzle.z);
    inner.add(m);
    const mb = new THREE.Box3().setFromObject(assets.weapons[cfg.muzzle]);
    muzzleX = a.muzzle.x - 0.02 * a.L + mb.max.x * A;
  }
  out.muzzle = mk(muzzleX + 0.01 / s, a.muzzle.y, a.muzzle.z);
  out.parts = parts; out.anim = { fire: 9, reload: 0 };

  // --- прицел ---
  let sight;
  let om = w.mounts.optic;
  if (om === 'marker') om = M.OpticMount ? [frac(M.OpticMount.x) - 0.04 / a.L, frac(M.OpticMount.x) + 0.04 / a.L] : null;
  if (w.real && cfg.optic === 'none' && M.GripRight) {
    // у реалистичных моделей линия механического прицела — ось X (y = 0)
    sight = { pos: new THREE.Vector3(M.GripRight.x, 0, 0), r: 0, iron: true };
  } else if (cfg.optic === 'builtin' && a.eyepiece) {
    sight = { pos: a.eyepiece.center.clone(), r: a.eyepiece.radius, lensX: a.eyepiece.center.x, units: 1 };
  } else if (om) {
    const t = a.top(om[0], om[1]);
    if (w.mounts.optic === 'marker' && M.OpticMount) { t.x = M.OpticMount.x; t.y = M.OpticMount.y; }
    // райзер: линия прицеливания должна проходить над целиком/мушкой впереди
    if (cfg.optic !== 'none') {
      const front = a.top(om[1], 0.985);
      const sightH = cfg.optic === 'reddot' ? 0.03 / s : (analyze(cfg.optic).eyepiece?.center.y || 0.2) * A;
      const rise = Math.max(0, front.y + 0.006 / s - (t.y + sightH));
      if (rise > 0.002 / s) {
        const riser = new THREE.Mesh(new THREE.BoxGeometry((om[1] - om[0]) * a.L * 0.8, rise, 0.022 / s), makeSkinMaterial(cfg.skin, 'accent', new THREE.Color(0x151515), env));
        riser.position.set(t.x, t.y + rise / 2, 0); inner.add(riser);
        t.y += rise;
      }
    }
    if (cfg.optic === 'reddot') {
      const u = 1 / s; // метры -> единицы
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.045 * u, 0.012 * u, 0.028 * u), makeSkinMaterial(cfg.skin, 'accent', new THREE.Color(0x111111), env));
      base.position.set(t.x, t.y + 0.006 * u, 0); inner.add(base);
      const frameMat = makeSkinMaterial(cfg.skin, 'main', new THREE.Color(0x1a1a1a), env);
      const hood = new THREE.Group(); hood.position.set(t.x + 0.008 * u, t.y + 0.03 * u, 0); inner.add(hood);
      for (const [yy, zz, hh, ww] of [[0.019, 0, 0.006, 0.034], [-0.019, 0, 0.006, 0.034], [0, 0.016, 0.038, 0.004], [0, -0.016, 0.038, 0.004]]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.012 * u, hh * u, ww * u), frameMat); b.position.set(0, yy * u, zz * u); hood.add(b);
      }
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.01 * u, 0.02 * u, 0.006 * u), frameMat); post.position.set(t.x - 0.012 * u, t.y + 0.016 * u, 0.016 * u); inner.add(post);
      if (!opts.lite) {
        const glassMat = new THREE.ShaderMaterial({
          vertexShader: LENS_VS, fragmentShader: DOT_FS, transparent: true, depthWrite: false,
          uniforms: { axis: { value: new THREE.Vector3(0, 0, -1) }, dotColor: { value: new THREE.Color(1, 0.08, 0.05) }, size: { value: 0.0032 } },
        });
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.03 * u, 0.034 * u), glassMat);
        glass.rotation.y = -Math.PI / 2; glass.renderOrder = 5; hood.add(glass);
        out.dot = glass;
      }
      sight = { pos: new THREE.Vector3(t.x, t.y + 0.03 * u, 0), r: 0.016 * u, dot: true };
    } else if (cfg.optic.startsWith('scope') && assets.weapons[cfg.optic]) {
      const sc = cloneSkinned(cfg.optic, cfg.skin, env);
      sc.scale.setScalar(A); sc.position.set(t.x, t.y, 0); inner.add(sc);
      const sa = analyze(cfg.optic);
      const e = sa.eyepiece;
      sight = { pos: new THREE.Vector3(t.x + e.center.x * A, t.y + e.center.y * A, e.center.z * A), r: e.radius * A, lensX: t.x + e.center.x * A };
    } else {
      sight = { pos: new THREE.Vector3(t.x, t.y + 0.004 / s, 0), r: 0, iron: true };
    }
  } else {
    sight = { pos: new THREE.Vector3(0.3 * a.L + a.box.min.x, a.box.max.y, 0), r: 0, iron: true };
  }
  out.sight = mk(sight.pos.x, sight.pos.y, sight.pos.z);
  out.sightInfo = sight;
  out.zoom = ATTACHMENTS.optic[cfg.optic]?.zoom || 1.3;

  // линза оптики с картинкой из второй камеры
  if (sight.lensX !== undefined && sight.r > 0) {
    const reticle = ATTACHMENTS.optic[cfg.optic]?.reticle || 2;
    let lensMat;
    if (!opts.lite) {
      lensMat = new THREE.ShaderMaterial({
        vertexShader: LENS_VS, fragmentShader: LENS_FS,
        uniforms: {
          tScope: { value: null }, reticle: { value: reticle }, lensCenter: { value: new THREE.Vector3() }, lensAxis: { value: new THREE.Vector3() },
          lensRight: { value: new THREE.Vector3() }, lensUp: { value: new THREE.Vector3() }, lensRadius: { value: sight.r * s }, uActive: { value: 1 },
        },
      });
    } else lensMat = new THREE.MeshStandardMaterial({ color: 0x0a1822, roughness: 0.05, metalness: 0.9 });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(sight.r * 1.02, 40), lensMat);
    lens.position.set(sight.lensX - 0.006 / s, sight.pos.y, sight.pos.z);
    lens.rotation.y = -Math.PI / 2;
    lens.renderOrder = 3;
    inner.add(lens);
    if (!opts.lite) {
      const res = opts.scopeRes || 512;
      const rt = new THREE.WebGLRenderTarget(res, res, { type: THREE.HalfFloatType, samples: settings.msaa ? 4 : 0 });
      const cam = new THREE.PerspectiveCamera(10, 1, 0.05, settings.drawDist);
      lensMat.uniforms.tScope.value = rt.texture;
      out.scope = { lens, rt, cam, zoom: out.zoom, radiusM: sight.r * s, mat: lensMat };
    }
  }

  // --- подствольный ---
  let um = w.mounts.under;
  if (um === 'marker') um = M.GripLeft ? [frac(M.GripLeft.x) - 0.045 / a.L, frac(M.GripLeft.x) + 0.045 / a.L] : null;
  let fore = null;
  if (um) {
    const b = a.bottom(um[0], um[1]);
    fore = M.GripLeft ? new THREE.Vector3(M.GripLeft.x, M.GripLeft.y, 0) : new THREE.Vector3(b.x, b.y, 0);
    if (cfg.under !== 'none' && assets.weapons[cfg.under]) {
      const u = cloneSkinned(cfg.under, cfg.skin, env);
      u.scale.setScalar(A);
      const ub = new THREE.Box3().setFromObject(assets.weapons[cfg.under]);
      u.position.set(b.x, b.y - ub.max.y * A + 0.01 / s, 0);
      inner.add(u);
      if (cfg.under === 'grip') fore.set(b.x, b.y - (ub.max.y - ub.min.y) * 0.45 * A, 0);
    }
  }
  out.fore = fore ? mk(fore.x, fore.y, fore.z) : null;

  // --- тактический (фонарь / лазер) ---
  if (cfg.side !== 'none' && um) {
    const b = a.bottom(um[0], um[1]), tp = a.top(um[0], um[1]);
    const side = new THREE.Group();
    if (w.mounts.sideUnder) { side.position.set(b.x + 0.05 * a.L, b.y - 0.012 / s, 0); }
    else { side.position.set(b.x + 0.07 * a.L, (b.y + tp.y) / 2, b.z + 0.012 / s); side.rotation.x = Math.PI / 2; }
    inner.add(side);
    let tipX;
    if (cfg.side === 'flashlight') {
      const f = cloneSkinned('flashlight', cfg.skin, env); f.scale.setScalar(A); side.add(f); tipX = 0.28 * A;
      // сам источник света один на сцену (main.js) — здесь только точки крепления
      const la = new THREE.Object3D(); la.position.set(tipX, 0.08 * A, 0);
      const lt = new THREE.Object3D(); lt.position.set(tipX + 10 / s, 0.08 * A, 0);
      side.add(la, lt); out.lightAnchor = la; out.lightTarget = lt;
    } else {
      const u = 1 / s;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.05 * u, 0.018 * u, 0.02 * u), makeSkinMaterial(cfg.skin, 'accent', new THREE.Color(0x151515), env));
      box.position.set(0.0, 0.0, 0); side.add(box);
      const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.004 * u, 0.004 * u, 0.004 * u, 10), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
      emitter.rotation.z = Math.PI / 2; emitter.position.set(0.026 * u, 0, 0); side.add(emitter);
      tipX = 0.03 * u;
      out.laserOrigin = new THREE.Object3D(); out.laserOrigin.position.set(tipX, 0, 0); side.add(out.laserOrigin);
    }
  }

  // анкер для индикатора патронов в VR
  out.ammoAnchor = mk(a.box.min.x + 0.35 * a.L, a.box.max.y * 0.6, -(a.box.max.z + 0.01 / s));
  // рукоять (правая рука) в системе группы — по ней ставим оружие в руку / у камеры
  inner.updateMatrix();
  out.gripR = M.GripRight ? M.GripRight.clone().applyMatrix4(inner.matrix) : new THREE.Vector3(0, -0.04, 0.05);
  // vmScale — масштаб оружия у камеры на ПК (от бедра; при прицеливании и в VR — 1)
  out.vmScale = w.vmScale || 1;
  out.hip = new THREE.Vector3(...(w.hand || w.hip)).sub(M.GripRight ? out.gripR.clone().multiplyScalar(out.vmScale) : new THREE.Vector3());
  out.gripMarkerL = M.GripLeft ? mk(M.GripLeft.x, M.GripLeft.y, M.GripLeft.z) : out.fore;
  out.gripMarkerR = M.GripRight ? mk(M.GripRight.x, M.GripRight.y, M.GripRight.z) : null;
  out.hipRot = w.hipRot || null;
  out.hipClip = w.clipHand ? new THREE.Vector3(...w.clipHand).sub(M.GripRight ? out.gripR.clone().multiplyScalar(out.vmScale) : new THREE.Vector3()) : null;
  out.hipRotClip = w.clipRot || w.hipRot || null;

  group.traverse((o) => { if (o.isMesh) { o.castShadow = !opts.lite || true; } });
  if (!env) noEnvFix(group);
  out.charm = attachCharm(out, id, cfg, env, !!opts.lite && !opts.hires);
  return out;
}

// Без карты окружения металл отражает «пустоту» и выглядит чёрным (нож, пистолет на низких
// настройках, телефоне и Quest). Таким материалам снижаем металличность — деталь снова видна.
function noEnvFix(group) {
  group.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m?.isMeshStandardMaterial || m.envMap || m.userData.noEnvFix) continue;
      m.userData.noEnvFix = true;
      if (m.metalness > 0.3) { m.metalness = 0.3 + (m.metalness - 0.3) * 0.25; m.roughness = Math.max(m.roughness, 0.35); m.needsUpdate = true; }
    }
  });
}

export function disposeWeapon(wm) {
  if (!wm) return;
  wm.scope?.rt.dispose();
  wm.group.removeFromParent();
}

// Рендер картинки в линзу прицела. eye — мировая позиция глаза.
const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _ax = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
// mirror — оружие в левой руке (слой оружия рисуется зеркально): картинку в линзе тоже рисуем зеркально, чтобы на экране мир был прямым
export function updateScope(wm, renderer, scene, eye, hideList, mirror = false) {
  const sc = wm.scope; if (!sc) return;
  sc.lens.getWorldPosition(_p);
  wm.group.getWorldQuaternion(_q);
  _ax.set(0, 0, -1).applyQuaternion(_q); _r.set(1, 0, 0).applyQuaternion(_q); _u.set(0, 1, 0).applyQuaternion(_q);
  const u = sc.mat.uniforms;
  u.lensCenter.value.copy(_p); u.lensAxis.value.copy(_ax); u.lensRight.value.copy(_r); u.lensUp.value.copy(_u);
  const dist = THREE.MathUtils.clamp(eye.distanceTo(_p), 0.06, 0.14);
  const lensAng = 2 * Math.atan(sc.radiusM / dist);
  sc.cam.fov = THREE.MathUtils.radToDeg(lensAng) / sc.zoom;
  sc.cam.far = Math.max(settings.drawDist, 240);
  sc.cam.position.copy(_p).addScaledVector(_ax, 0.02);
  sc.cam.quaternion.copy(_q);
  sc.cam.updateProjectionMatrix();
  sc.cam.updateMatrixWorld();
  // далеко от глаза — линзу не рендерим (экономия)
  const near = eye.distanceTo(_p) < 0.6;
  u.uActive.value = near ? 1 : 0.15;
  if (!near) return;
  const xr = renderer.xr.enabled, prevRT = renderer.getRenderTarget(), shadowAuto = renderer.shadowMap.autoUpdate;
  renderer.xr.enabled = false; renderer.shadowMap.autoUpdate = false;
  for (const o of hideList) o.visible = false;
  const st = renderer.state, setMat = st.setMaterial;
  if (mirror) {
    const e = sc.cam.projectionMatrix.elements; e[0] = -e[0]; e[4] = -e[4]; e[8] = -e[8]; e[12] = -e[12];
    sc.cam.projectionMatrixInverse.copy(sc.cam.projectionMatrix).invert();
    st.setMaterial = (m, cw) => setMat.call(st, m, !cw);   // при отражении грани обходятся в другую сторону
  }
  renderer.setRenderTarget(sc.rt);
  renderer.clear();
  renderer.render(scene, sc.cam);
  renderer.setRenderTarget(prevRT);
  if (mirror) st.setMaterial = setMat;
  for (const o of hideList) o.visible = true;
  renderer.xr.enabled = xr; renderer.shadowMap.autoUpdate = shadowAuto;
}

export function updateDot(wm) {
  if (!wm.dot) return;
  wm.group.getWorldQuaternion(_q);
  wm.dot.material.uniforms.axis.value.set(0, 0, -1).applyQuaternion(_q);
}

// ---------- движение деталей: затвор, цевьё помпы, магазин ----------
const _rq = new THREE.Quaternion(), _ax2 = new THREE.Vector3();
const ease = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const pulse = (t, up, down) => t < 0 ? 0 : t < up ? t / up : Math.max(0, 1 - (t - up) / down);
// USP-S: ход деталей от положения затвора sl (0 — закрыт, 1 — 3 см назад) и рычага задержки up (0..1)
const USPS_CYC = [0, 0.08, 0.36, 0.66, 0.9, 0.95, 0.85, 0.55, 0.15, 0];   // положение затвора после выстрела, шаг 0.017 с
export const USPS_SLIDE = 0.03, USPS_COCK = 0.9;
export function uspsMech(P, sl, up, t) {
  const S = P.Slide, H = P.Hammer, B = P.Barrel, C = P.SlideCatch, T = P.Trigger;
  const d = USPS_SLIDE * sl;
  if (S) { S.o.position.set(S.p.x, S.p.y, S.p.z + d); S.o.quaternion.copy(S.q); }
  if (B) {
    const tilt = Math.min(1, Math.max(0, (d - 0.003) / 0.006));
    B.o.position.set(B.p.x, B.p.y, B.p.z + Math.min(d, 0.003));
    B.o.quaternion.copy(B.q).multiply(_rq.setFromAxisAngle(_ax2.set(1, 0, 0), 0.011 * tilt * tilt * (3 - 2 * tilt)));
  }
  // курок: в покое поднят (как в CounterFlame — высокий красный курок над рамкой); затвор, уходя назад, отводит его (на первых 2 см хода)
  if (H) H.o.quaternion.copy(H.q).multiply(_rq.setFromAxisAngle(_ax2.set(1, 0, 0), USPS_COCK * ease(d / 0.02)));
  if (C) C.o.quaternion.copy(C.q).multiply(_rq.setFromAxisAngle(_ax2.set(1, 0, 0), -0.07 * up));
  if (T) T.o.quaternion.copy(T.q).multiply(_rq.setFromAxisAngle(_ax2.set(1, 0, 0), 0.25 * pulse(t, 0.02, 0.08)));
}
// Desert Eagle: ствол неподвижен, затвор уходит назад и толкает взведённый курок ниже
export function deagleMech(P, sl, t) {
  const S = P.Slide, H = P.Hammer, T = P.Trigger;
  if (S) { S.o.position.set(S.p.x, S.p.y, S.p.z + DGL_SLIDE * sl); S.o.quaternion.copy(S.q); }
  if (H) H.o.quaternion.copy(H.q).multiply(_rq.setFromAxisAngle(_ax2.set(1, 0, 0), 0.55 * ease(sl / 0.5)));
  if (T) T.o.quaternion.copy(T.q).multiply(_rq.setFromAxisAngle(_ax2.set(1, 0, 0), 0.25 * pulse(t, 0.02, 0.08)));
}
/** wm.anim.fire — секунды после выстрела; wm.anim.reload — прогресс перезарядки 0..1 (0 — нет). */
export function animateWeapon(wm, dt) {
  if (wm.melee) return;
  const P = wm.parts; if (!P) return;
  const A = wm.anim; A.fire += dt;
  const t = A.fire, k = A.reload;
  const set = (name, dz, dy = 0, rotAxis = null, ang = 0) => {
    const p = P[name]; if (!p) return;
    p.o.position.set(p.p.x, p.p.y + dy, p.p.z + dz);    // +Z — назад (система модели)
    if (rotAxis) p.o.quaternion.copy(p.q).multiply(_rq.setFromAxisAngle(_ax2.set(...rotAxis), ang)); else p.o.quaternion.copy(p.q);
  };
  const id = wm.id;
  let back = pulse(t, 0.025, 0.07);
  if (wm.vkind === 'usps') {
    // USP-S: курок взведён (после досылания патрона так и стоит), затвор откатывается на 3 см и толкает курок дальше;
    // ствол с глушителем — первые 3 мм вместе с затвором, дальше казённик опускается (ствол чуть наклоняется вокруг дульной части).
    // После последнего патрона (A.empty) затвор на задержке: рычаг задержки поднят, патронника не видно, в магазине пусто.
    // При перезарядке и осмотре затвор и рычаг задержки двигает клип (viewarms.pose — тем же uspsMech).
    // Ход при выстреле — из видео: назад к 0.077 с, в передок к 0.14 с; после последнего патрона доходит до задержки и встаёт.
    const f = Math.min(t / 0.017, USPS_CYC.length - 1.001), i = Math.floor(f), cyc = t < 0.15 ? USPS_CYC[i] + (USPS_CYC[i + 1] - USPS_CYC[i]) * (f - i) : 0;
    const sl = A.empty ? (t < 0.075 ? cyc : 1) : cyc;
    uspsMech(P, sl, A.empty ? 1 : 0, t);
    P.Round && (P.Round.o.visible = !A.empty);
    P.MagRounds && (P.MagRounds.o.visible = A.rounds ?? !A.empty);
    return;
  }
  if (wm.vkind === 'deagle') {
    // затвор: полный ход за 0.05 с, в передок к 0.13 с; после последнего патрона остаётся на задержке. Клипы двигают детали сами (viewarms.pose)
    const f = Math.min(t * 60, DGL_CYC.length - 1.001), i = Math.floor(f), cyc = t < 0.14 ? DGL_CYC[i] + (DGL_CYC[i + 1] - DGL_CYC[i]) * (f - i) : 0;
    deagleMech(P, A.empty && t > 0.05 ? 1 : cyc, t);
    if (P.MagRounds) P.MagRounds.o.visible = !A.empty || k > 0.5;
  } else if (id === 'pistol') {
    const lock = k > 0 && k < 0.85 ? 1 : 0;                       // при перезарядке затвор на задержке
    set('Slide', 0.024 * Math.max(back, lock * (1 - ease((k - 0.75) / 0.1))));
    set('Hammer', 0, 0, [1, 0, 0], -0.5 * back);
  } else if (id === 'smg' || id === 'm4') {
    set('BoltCarrier', 0.05 * back);
    const ch = k > 0.82 && k < 0.98 ? pulse(k - 0.82, 0.06, 0.1) : 0;  // взвод в конце перезарядки
    set('ChargingHandle', (id === 'm4' ? 0.06 : 0.07) * ch);
  } else if (id === 'ak') {
    const ch = k > 0.82 && k < 0.98 ? pulse(k - 0.82, 0.06, 0.1) : 0;
    set('ChargingHandle', 0.1 * Math.max(back, ch));
  } else if (id === 'shotgun') {
    const pump = pulse(t - 0.18, 0.16, 0.18);                    // передёргивание цевья после выстрела
    set('Pump', 0.085 * pump);
  } else if (id === 'sniper') {
    // болт: поворот вверх → назад → вперёд → вниз (в VR; на ПК поверх — клип передёргивания из viewarms.js)
    const c = t - 0.3; const lift = c < 0 ? 0 : c < 0.12 ? c / 0.12 : c < 0.62 ? 1 : Math.max(0, 1 - (c - 0.62) / 0.12);
    const slide = pulse(c - 0.12, 0.2, 0.3);
    const rk = k > 0 ? (k < 0.1 ? k / 0.1 : k < 0.9 ? 1 : (1 - k) / 0.1) : 0;
    set('Bolt', 0.1 * Math.max(slide, rk), 0, [0, 0, 1], 0.8 * Math.max(lift, rk));   // + — рукоять вверх
    set('Shroud', 0.1 * Math.max(slide, rk));
  }
  if (wm.vkind !== 'deagle') set('Trigger', 0, 0, [1, 0, 0], 0.25 * pulse(t, 0.02, 0.08));
  // магазин: вниз и прочь → новый снизу → защёлкнуть
  if (P.Magazine) {
    let dy = 0, vis = true;
    if (k > 0) {
      if (k < 0.25) dy = -0.32 * ease(k / 0.25) ** 2;
      else if (k < 0.5) { dy = -0.4; vis = false; }
      else if (k < 0.75) dy = -0.25 * (1 - ease((k - 0.5) / 0.25));
    }
    set('Magazine', 0, id === 'shotgun' ? 0 : dy);
    P.Magazine.o.visible = vis;
  }
}
