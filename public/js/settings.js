// Настройки графики и игры, пресеты качества, сохранение в localStorage.
export const IS_QUEST = /OculusBrowser|Quest|Pacific/i.test(navigator.userAgent);
// телефон/планшет: сенсорный экран без мыши (Quest сюда не попадает)
export const IS_MOBILE = !IS_QUEST && (navigator.maxTouchPoints > 0 || 'ontouchstart' in window) &&
  (matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent));
const DEFAULT_PRESET = IS_QUEST ? 'medium' : IS_MOBILE ? 'low' : 'high';

export const PRESETS = {
  low:    { renderScale: 0.8,  shadows: 0, shader: 0, textures: 0, aniso: 1,  msaa: false, bloom: false, drawDist: 70,  scopeRes: 256,  envMap: false, dynLights: false, foveation: 1,   particles: 0, decals: 20 },
  medium: { renderScale: 1.0,  shadows: 1, shader: 1, textures: 0, aniso: 4,  msaa: true,  bloom: false, drawDist: 130, scopeRes: 384,  envMap: false, dynLights: true,  foveation: 0.5, particles: 1, decals: 40 },
  high:   { renderScale: 1.0,  shadows: 2, shader: 2, textures: 1, aniso: 8,  msaa: true,  bloom: true,  drawDist: 220, scopeRes: 512,  envMap: true,  dynLights: true,  foveation: 0.3, particles: 2, decals: 70 },
  ultra:  { renderScale: 1.3,  shadows: 3, shader: 3, textures: 1, aniso: 16, msaa: true,  bloom: true,  drawDist: 400, scopeRes: 1024, envMap: true,  dynLights: true,  foveation: 0,   particles: 2, decals: 120 },
};

// Описание для экрана настроек
export const GRAPHICS_FIELDS = [
  { key: 'renderScale', name: 'Разрешение рендера', desc: 'Масштаб внутреннего разрешения (в VR — плотность пикселей)', type: 'range', min: 0.5, max: 1.5, step: 0.05, fmt: v => Math.round(v * 100) + '%' },
  { key: 'shader', name: 'Качество шейдеров', desc: 'Простое освещение → PBR с картами нормалей и отражениями', type: 'select', options: ['Низкое (Lambert)', 'Среднее (PBR без нормалей)', 'Высокое (полный PBR)', 'Ультра (PBR + отражения окружения)'] },
  { key: 'shadows', name: 'Тени', desc: 'Динамические тени от солнца', type: 'select', options: ['Выкл', 'Низкие (1024)', 'Высокие (2048)', 'Ультра (4096)'] },
  { key: 'textures', name: 'Качество текстур', desc: 'Мелкие детали стен и пола', type: 'select', options: ['Низкое (512px)', 'Высокое (1024px)'] },
  { key: 'aniso', name: 'Анизотропная фильтрация', desc: 'Чёткость текстур под углом', type: 'select', values: [1, 2, 4, 8, 16], options: ['Выкл', '2x', '4x', '8x', '16x'] },
  { key: 'msaa', name: 'Сглаживание MSAA', desc: 'Применяется после перезагрузки страницы', type: 'check' },
  { key: 'bloom', name: 'Пост-обработка (свечение)', desc: 'Bloom для вспышек и неона — только на ПК', type: 'check' },
  { key: 'envMap', name: 'Отражения на оружии ботов и игроков', desc: 'Своё оружие всегда с отражениями', type: 'check' },
  { key: 'dynLights', name: 'Динамический свет', desc: 'Вспышки выстрелов и фонари освещают сцену', type: 'check' },
  { key: 'particles', name: 'Частицы', desc: 'Искры, пыль, кровь', type: 'select', options: ['Минимум', 'Средне', 'Много'] },
  { key: 'decals', name: 'Следы от пуль', desc: 'Сколько следов хранится', type: 'range', min: 0, max: 150, step: 10, fmt: v => v },
  { key: 'drawDist', name: 'Дальность прорисовки', desc: 'Дистанция тумана и камеры', type: 'range', min: 40, max: 400, step: 10, fmt: v => v + ' м' },
  { key: 'scopeRes', name: 'Разрешение оптики', desc: 'Чёткость картинки в линзе прицела', type: 'select', values: [256, 384, 512, 1024], options: ['256', '384', '512', '1024'] },
  { key: 'foveation', name: 'Фовеальный рендеринг (VR)', desc: 'Меньше деталей по краям поля зрения — больше FPS', type: 'range', min: 0, max: 1, step: 0.1, fmt: v => Math.round(v * 100) + '%' },
];

// Чувствительность: 1.0 = 0.126° поворота на пиксель мыши. В CS2 — 0.022° × sensitivity,
// поэтому «как в CS2» = значение CS2 × 0.1745.
export const CS2_FACTOR = 0.022 / (0.0022 * 180 / Math.PI);
export const SENS_FIELDS = [
  { key: 'sens', name: 'Чувствительность мыши', desc: 'Можно ввести точное число справа', type: 'range', min: 0.05, max: 5, step: 0.01, num: true, fmt: v => (+v).toFixed(2) },
  { key: 'cs2', name: 'Как в CS2', desc: 'Введите свою чувствительность из CS2 — пересчитаем', type: 'cs2' },
  { key: 'adsSens', name: 'Чувствительность в прицеле', desc: 'Множитель при прицеливании (дополнительно делится на кратность оптики)', type: 'range', min: 0.1, max: 2, step: 0.01, num: true, fmt: v => (+v).toFixed(2) },
  { key: 'touchSens', name: 'Чувствительность касания (телефон)', desc: 'Скорость поворота камеры пальцем', type: 'range', min: 0.2, max: 4, step: 0.05, num: true, fmt: v => (+v).toFixed(2) },
  { key: 'invertY', name: 'Инверсия по вертикали', type: 'check' },
  { key: 'turnSpeed', name: 'Скорость плавного поворота (VR)', desc: 'Для режима «Плавный» в VR', type: 'range', min: 45, max: 360, step: 5, num: true, fmt: v => v + '°/с' },
];
export const GAME_FIELDS = [
  { key: 'fov', name: 'Поле зрения (ПК)', type: 'range', min: 60, max: 110, step: 1, fmt: v => v + '°' },
  // как в CS2: «Предпочитаемая рука» и клавиша «Сменить руку» (по умолчанию H)
  { key: 'vmHand', name: 'Рука оружия', desc: 'Как в CS2: в левой руке все движения и анимации оружия и ножей зеркальные', type: 'select', values: ['right', 'left'], options: ['Правая', 'Левая'] },
  { key: 'keyHands', name: 'Клавиша «Сменить руку»', desc: 'Нажмите на кнопку, затем на нужную клавишу (Esc — отмена). В CS2 по умолчанию H', type: 'key' },
  { key: 'volume', name: 'Громкость', type: 'range', min: 0, max: 1, step: 0.05, fmt: v => Math.round(v * 100) + '%' },
  { key: 'xrRate', name: 'Частота кадров VR', type: 'select', values: [72, 90, 120], options: ['72 Гц', '90 Гц', '120 Гц'] },
  { key: 'turn', name: 'Поворот в VR', type: 'select', values: ['snap', 'smooth'], options: ['Рывками (snap)', 'Плавный'] },
  { key: 'snapAngle', name: 'Угол поворота рывком', type: 'range', min: 15, max: 90, step: 15, fmt: v => v + '°' },
  { key: 'gunAngle', name: 'Наклон оружия в руке (VR)', type: 'range', min: -40, max: 20, step: 1, fmt: v => v + '°' },
  { key: 'leftHanded', name: 'Левша (VR)', type: 'check' },
  { key: 'showFps', name: 'Показывать FPS', type: 'check' },
];

const DEFAULT_GAME = { fov: 78, sens: 1, touchSens: 1, adsSens: 0.7, invertY: false, turnSpeed: 140, volume: 0.7, xrRate: 90, turn: 'snap', snapAngle: 30, gunAngle: -12, leftHanded: false, vmHand: 'right', keyHands: 'KeyH', tl: null, showFps: false, name: '' };

function load() {
  try { return JSON.parse(localStorage.getItem('arenaxr.settings') || 'null'); } catch { return null; }
}

export const settings = (() => {
  const saved = load();
  const preset = saved?.preset || DEFAULT_PRESET;
  return Object.assign({ preset }, PRESETS[preset], DEFAULT_GAME, saved || {});
})();

const listeners = new Set();
export function onSettingsChange(fn) { listeners.add(fn); }

// подпись клавиши по KeyboardEvent.code: KeyH → H, Digit8 → 8, Numpad5 → Num 5
const KEY_NAMES = { Space: 'Пробел', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', IntlBackslash: '\\',
  ShiftLeft: 'Shift', ShiftRight: 'Правый Shift', ControlLeft: 'Ctrl', ControlRight: 'Правый Ctrl', AltLeft: 'Alt', AltRight: 'Правый Alt', MetaLeft: 'Cmd', MetaRight: 'Cmd', CapsLock: 'Caps Lock',
  Enter: 'Enter', Backspace: 'Backspace', Tab: 'Tab', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Insert: 'Insert', Delete: 'Delete', Home: 'Home', End: 'End', PageUp: 'PgUp', PageDown: 'PgDn' };
export function keyName(code) {
  if (!code) return '—';
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad/.test(code)) return 'Num ' + code.slice(6);
  return code;
}
// клавиши, которые уже заняты в игре (переназначать на них смену руки нельзя)
export const RESERVED_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'KeyL', 'KeyQ', 'KeyC', 'Space', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'Tab', 'Escape',
  'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7']);

// только сохранить, без оповещения слушателей (быстрая смена руки клавишей посреди боя)
export function storeSettings() {
  try { localStorage.setItem('arenaxr.settings', JSON.stringify(settings)); } catch { /* приватный режим */ }
}

export function saveSettings(changedKey) {
  try { localStorage.setItem('arenaxr.settings', JSON.stringify(settings)); } catch { /* приватный режим */ }
  for (const fn of listeners) fn(changedKey);
}

export function applyPreset(name) {
  Object.assign(settings, PRESETS[name], { preset: name });
  saveSettings('*');
}

export function resetSettings() {
  try { localStorage.removeItem('arenaxr.settings'); } catch { }
  const preset = DEFAULT_PRESET;
  for (const k of Object.keys(settings)) delete settings[k];
  Object.assign(settings, { preset }, PRESETS[preset], DEFAULT_GAME);
  saveSettings('*');
}
