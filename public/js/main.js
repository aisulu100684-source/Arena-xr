// Arena XR — главный модуль: рендер, игровой цикл, VR, ввод, режимы игры.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { settings, saveSettings, storeSettings, onSettingsChange, IS_QUEST, IS_MOBILE } from './settings.js?v=202701021118';
import { TouchControls } from './touch.js?v=202701021118';
import { loadCoreAssets, setProgressHandler } from './assets.js?v=202701021118';
import { World, MAPS } from './world.js?v=202701021118';
import { Player } from './player.js?v=202701021118';
import { WEAPONS, NADE_IDS, WEAPON_ORDER, applyPistol, buildWeapon, disposeWeapon, updateScope, updateDot, validLoadout, weaponStats, animateWeapon, armorDamage, wdef, setPistolModel, setKnifeModel, PRIMARIES, PISTOL_IDS } from './weapons.js?v=202701021118';
import { SpecView, FL } from './specview.js?v=202701021118';
import { knifeName, KNIFE_IDS, knifeDraw, knifeInspect, knifeAttack, animateKnife, ATTACK_TIME, HIT_AT, KNIFE_POSE } from './knife.js?v=202701021118';
import { skinTime, trimArt, setStatCount, SKIN_BY_ID } from './skins.js?v=202701021118';
import { FIRE_DEAGLE } from './deagle.js?v=202701021118';
import { ViewAnim } from './viewarms.js?v=202701021118';
import { Avatar, viewer, hitHeadBody } from './avatar.js?v=202701021118';
import { Bot } from './bots.js?v=202701021118';
import { NetTrack } from './nettrack.js?v=202701021118';
import { FX } from './fx.js?v=202701021118';
import { Audio } from './sound.js?v=202701021118';
import { HUD } from './hud.js?v=202701021118';
import { Net } from './net.js?v=202701021118';
import { initUI, toast } from './ui.js?v=202701021118';
import { BombMode, c4ViewModel } from './bomb.js?v=202701021118';
import { BombNet } from './bombnet.js?v=202701021118';
import { openTeamPick, cancelTeamPick, botRoster } from './teampick.js?v=202701021118';
import { FfaMode } from './shop.js?v=202701021118';
import { Drops } from './drops.js?v=202701021118';
import { Radar } from './radar.js?v=202701021118';
import { nadeViewModel, nadePlay, nadeStep, nadeLen, nadeMeta, nadeWarm } from './nadeview.js?v=202701021118';
import { NadeHand } from './nadehand.js?v=202701021118';
import { Nades, NADE, NADE_MAX } from './nades.js?v=202701021118';
import { Flames } from './nadefx.js?v=202701021118';

const $ = (id) => document.getElementById(id);
const canvas = $('c');
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _v1 = V(), _v2 = V(), _v3 = V(), _q1 = new THREE.Quaternion(), _m1 = new THREE.Matrix4();

// ================= Рендер =================
const renderer = new THREE.WebGLRenderer({ canvas, antialias: settings.msaa || IS_MOBILE, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = settings.shadows > 0;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(settings.fov, innerWidth / innerHeight, 0.03, settings.drawDist);
camera.rotation.order = 'YXZ';
const rig = new THREE.Group(); rig.add(camera); scene.add(rig);

const pmrem = new THREE.PMREMGenerator(renderer);
const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
// Свёрнутую игру телефон лишает видеопамяти. Обычные текстуры three.js загрузит снова сам, а отражения рисовались
// один раз при запуске — рисуем их заново и отдаём той же текстуре, на которую ссылаются все материалы (иначе оружие чёрное).
canvas.addEventListener('webglcontextrestored', () => {
  try {
    const fresh = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    Object.assign(renderer.properties.get(envMap), renderer.properties.get(fresh)); envMap.userData.live = fresh;
  } catch (e) { console.warn('отражения не восстановились', e); }
});

const world = new World(scene, renderer);
const fx = new FX(scene);
const audio = new Audio();
const hud = new HUD();
const player = new Player(world);
const net = new Net();

// постоянные источники света игрока (чтобы не перекомпилировать шейдеры)
const flashlight = new THREE.SpotLight(0xfff2dc, 0, 50, 0.36, 0.5, 1.5);
scene.add(flashlight, flashlight.target);
const laser = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 1, 4, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5),
  new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
const laserDot = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff3030, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
laserDot.scale.setScalar(0.03); laser.visible = laserDot.visible = false; scene.add(laser, laserDot);

// Оружие и руки от первого лица рисуются вторым проходом своей камерой с узким обзором (как viewmodel_fov в CS2):
// при широком обзоре мира ствол у самой камеры растягивается и уходит по диагонали.
// Сначала мир (слой 0), потом очистка глубины и оружие (слой VM_LAYER) — оно не проваливается в стены.
const VM_LAYER = 5, VM_FOV = 47;   // как viewmodel_fov 60 в CS (по горизонтали при 4:3)
const vmCam = new THREE.PerspectiveCamera(VM_FOV, innerWidth / innerHeight, 0.01, 20);
vmCam.layers.set(VM_LAYER);
function tagVM(o) { o.traverse((c) => { if (c.isLight) c.layers.enable(VM_LAYER); else if (!c.isCamera) c.layers.set(VM_LAYER); }); }
let vmLightsN = -1, vmLights = [];
function syncVM() {
  for (const c of camera.children) tagVM(c);
  if (vanim?.arms && vanim.arms.group.parent !== camera) tagVM(vanim.arms.group);
  if (vanim?.arms?.shell) tagVM(vanim.arms.shell);   // гильза дробовика в руке — тоже слой оружия (не проваливается в стены, отражается с руками)
  // свет мира должен освещать и оружие
  if (vmLightsN !== scene.children.length) { vmLightsN = scene.children.length; vmLights = []; scene.traverse((c) => { if (c.isLight) { c.layers.enable(VM_LAYER); vmLights.push(c); } }); }
  camera.updateMatrixWorld();
  camera.matrixWorld.decompose(vmCam.position, vmCam.quaternion, vmCam.scale);
  vmCam.aspect = camera.aspect;
  vmCam.layers.mask = scopedNow ? 0 : 1 << VM_LAYER;   // в полноэкранном прицеле оружие и руки не рисуем
  // нож-бабочка и AWP сверены с видео с телефона 20:9 по высоте кадра: на вытянутом экране обзор не сужаем, иначе они в 1.25 раза ближе, чем в видео
  const tall = curId() === 'sniper' || (curId() === 'knife' && (curCfg().model || 'butterfly') === 'butterfly');
  const f = THREE.MathUtils.lerp(tall ? VM_FOV : fitFov(VM_FOV), camera.fov, W.ads);
  if (Math.abs(vmCam.fov - f) > 0.01) vmCam.fov = f;
  vmCam.updateProjectionMatrix(); vmCam.updateMatrixWorld();
}
// брелок на оружии: после того как камера и оружие встали на место в этом кадре
let charmOn = null;
function updateCharm(wm, dt) {
  const c = wm.charm, on = c && wm.group.visible && pl.alive ? c : null;
  if (on !== charmOn) { charmOn = on; on?.reset(); }
  if (!on || !dt) return;
  if (state.vr) { wm.group.updateWorldMatrix(true, false); on.update(dt, wm.group, null, false, 0.8); } else on.update(dt, wm.group, camera, HANDS.mir);
}
// камера ПК по состоянию игрока. Вызывается перед выстрелом (пуля летит туда, куда смотрит прицел в этом кадре,
// с учётом последнего движения мыши) и перед отрисовкой
function syncDesktopCam() {
  if (!SV.e && bomb?.spec && !player.alive && bomb.specCam(rig, camera)) return;   // тот, за кем смотрели, погиб — со стороны
  const eyeY = pl.alive ? pl.eye : THREE.MathUtils.lerp(pl.eye, 0.35, 0.9);
  rig.position.copy(pl.pos); camera.position.set(0, eyeY, 0);
  // отдача (узор автомата) — отдельным смещением поверх прицела игрока: после очереди возвращается сама
  camera.rotation.set(THREE.MathUtils.clamp(pl.pitch + W.recP, -1.5, 1.5), pl.yaw + W.recY, pl.alive ? 0 : 0.5, 'YXZ');
  camera.updateWorldMatrix(true, false);
}
// точка на оружии (мир) → где её видно на экране в системе мировой камеры (для трассеров и вспышки)
function vmToWorld(v) {
  if (state.vr) return v;
  camera.worldToLocal(v);
  const k = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / Math.tan(THREE.MathUtils.degToRad(vmCam.fov) / 2);
  v.x *= HANDS.mir ? -k : k; v.y *= k;   // в левой руке оружие нарисовано зеркально — и точка с той же стороны
  return camera.localToWorld(v);
}
// ---------- смена руки (как «Сменить руку» в CS2, по умолчанию H) ----------
// В левой руке слой оружия и рук рисуется зеркально по вертикальной оси экрана: все анимации ножей и оружия,
// хват и движения правой руки повторяет левая. Логика, IK и клипы остаются «правыми» — отражается только картинка
// этого прохода (проекция vmCam по X и обход граней). То, что от оружия рисуется в мире (трассеры, вспышка, лазер,
// фонарь, выпавший магазин), отражаем отдельно. Смена руки — мгновенная, без анимации.
const HANDS = { mir: false };
function setHands(left) { HANDS.mir = !!left; }
setHands(settings.vmHand === 'left');
onSettingsChange((key) => { if (key === 'vmHand' || key === '*') setHands(settings.vmHand === 'left'); });
function switchHands() {
  if (state.vr) return;
  settings.vmHand = settings.vmHand === 'left' ? 'right' : 'left';
  storeSettings(); setHands(settings.vmHand === 'left');
  const el = document.getElementById('set-vmHand'); if (el) el.value = settings.vmHand === 'left' ? '1' : '0';
  audio.foley('cloth');
}
let _rs = null, _rsSetMat = null;   // состояние берём каждый раз заново: после возврата в свёрнутую игру three.js создаёт новое
let vmFlipped = false;
function vmFlip(on) {
  if (on) {
    if (!HANDS.mir) return;
    // зеркало: x в клипе с обратным знаком; грани при этом обходятся в другую сторону — меняем и лицевую сторону
    const e = vmCam.projectionMatrix.elements;
    e[0] = -e[0]; e[4] = -e[4]; e[8] = -e[8]; e[12] = -e[12];
    vmCam.projectionMatrixInverse.copy(vmCam.projectionMatrix).invert();
    _rs = renderer.state; _rsSetMat = _rs.setMaterial; _rs.setMaterial = (m, cw) => _rsSetMat.call(_rs, m, !cw);
    flipLights(true); vmFlipped = true;
  } else if (vmFlipped) {
    flipLights(false); _rs.setMaterial = _rsSetMat; vmCam.updateProjectionMatrix(); vmFlipped = false;
  }
}
// Оружие рисуется «правым» и отражается картинкой — значит и свет для него ставим зеркально (солнце, вспышка
// выстрела, фонарь): после отражения кадра оружие освещено с той же стороны, что и мир вокруг.
const _lv = new THREE.Vector3();
function flipLights(on) {
  for (const L of vmLights) {
    if (L.isHemisphereLight || L.isAmbientLight || !L.parent) continue;
    const u = L.userData, T = L.target;
    if (on) {
      (u._mp ||= new THREE.Vector3()).copy(L.position);
      L.position.copy(L.parent.worldToLocal(mirrorPt(L.getWorldPosition(_lv))));
      if (T) { (u._mt ||= new THREE.Vector3()).copy(T.position); T.getWorldPosition(_lv); mirrorPt(_lv); T.position.copy(T.parent ? T.parent.worldToLocal(_lv) : _lv); }
    } else {
      L.position.copy(u._mp); if (T) T.position.copy(u._mt);
    }
    L.updateMatrixWorld(); T?.updateMatrixWorld();
  }
}
// точка, направление и поворот в мире → отражённые относительно вертикальной плоскости взгляда
const _qMr = new THREE.Quaternion(), _qMrI = new THREE.Quaternion();
function mirrorPt(v) { camera.worldToLocal(v); v.x = -v.x; return camera.localToWorld(v); }
function mirrorDir(d) { camera.getWorldQuaternion(_qMr); _qMrI.copy(_qMr).invert(); d.applyQuaternion(_qMrI); d.x = -d.x; return d.applyQuaternion(_qMr); }
function mirrorQuat(q) { camera.getWorldQuaternion(_qMr); _qMrI.copy(_qMr).invert(); q.premultiply(_qMrI); q.set(q.x, -q.y, -q.z, q.w); return q.premultiply(_qMr); }
// предмет со слоя оружия (выпавший магазин) → в мир. Оружие нарисовано с более узким углом обзора, чем мир:
// в системе камеры (x, y, z) → (x, y, z·tv/tc) — на экране то же место и тот же размер; в левой руке — зеркально
function vmObjToWorld(o, vel) {
  if (state.vr) return;
  const tc = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), tv = Math.tan(THREE.MathUtils.degToRad(vmCam.fov) / 2);
  camera.worldToLocal(o.position);
  o.position.z *= tv / tc;
  if (HANDS.mir) o.position.x = -o.position.x;
  camera.localToWorld(o.position);
  if (HANDS.mir) { mirrorQuat(o.quaternion); mirrorDir(vel); }
}
// Своё оружие и руки отражают яркое студийное окружение (envMap). В тени (солнце закрыто арками и стенами)
// отражения приглушаем, иначе клинок и металл светятся белым на тёмной карте. Множитель плавно следует за тем,
// видно ли солнце из глаз; материалы меняем только на время прохода оружия и сразу возвращаем.
let vmEnvK = 1;
const _sunD = new THREE.Vector3(), _eye = new THREE.Vector3(), _vmMats = new Set();
function updateVmShade(dt) {
  if (window.__vmEnvK != null) { vmEnvK = window.__vmEnvK; return; }   // отладка автотестов
  if (!world.bvh || !world.sun) return;
  _sunD.copy(world.sun.position).sub(world.sun.target.position).normalize();
  const lit = !world.raycast(camera.getWorldPosition(_eye), _sunD, 150);
  vmEnvK += ((lit ? 1 : 0.35) - vmEnvK) * Math.min(1, dt * 4);
}
function vmEnv(on) {
  if (on) {
    if (vmEnvK > 0.995) return;
    const add = (o) => o.traverse((c) => { if (!c.isMesh || !c.visible) return; for (const m of Array.isArray(c.material) ? c.material : [c.material]) if (m && 'envMapIntensity' in m) _vmMats.add(m); });
    for (const c of camera.children) add(c);
    if (vanim?.arms) add(vanim.arms.group);
    for (const m of _vmMats) { m.userData.envBase = m.envMapIntensity; m.envMapIntensity *= vmEnvK; }
  } else {
    for (const m of _vmMats) m.envMapIntensity = m.userData.envBase;
    _vmMats.clear();
  }
}
function renderVM() {
  const bg = scene.background, au = renderer.autoClear, su = renderer.shadowMap.autoUpdate;
  scene.background = null; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
  renderer.clearDepth();
  vmEnv(true); vmFlip(true); renderer.render(scene, vmCam); vmFlip(false); vmEnv(false);
  scene.background = bg; renderer.autoClear = au; renderer.shadowMap.autoUpdate = su;
}
class VMPass extends RenderPass {
  render(r, w, readBuffer, dt, mask) {
    const bg = scene.background, su = r.shadowMap.autoUpdate;
    scene.background = null; r.shadowMap.autoUpdate = false;
    vmEnv(true); vmFlip(true); super.render(r, w, readBuffer, dt, mask); vmFlip(false); vmEnv(false);
    scene.background = bg; r.shadowMap.autoUpdate = su;
  }
}

let composer = null, bloomPass = null;
function ensureComposer() {
  if (composer) return composer;
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const vp = new VMPass(scene, vmCam); vp.clear = false; vp.clearDepth = true; composer.addPass(vp);
  bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.35, 0.45, 0.9);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  return composer;
}

// Автоподстройка чёткости: если телефон не успевает рисовать, картинка чуть уменьшается; не помогло — возвращаем как было
const auto = { k: 1, ms: [], base: 0, off: false, wait: 3, last: 0 };
function autoRes(t) {
  const ms = t - auto.last; auto.last = t; if (auto.off || state.vr || state.paused || document.hidden || ms > 200 || ms <= 0) return;   // рывок загрузки или свёрнутая игра — не в счёт
  if (auto.wait > 0) { auto.wait -= ms / 1000; return; }
  auto.ms.push(ms); if (auto.ms.length < 120) return;
  const m = auto.ms.sort((a, b) => a - b)[60]; auto.ms = [];
  if (auto.base) { if (m > auto.base * 0.93) { auto.k = Math.min(1, auto.k / 0.84); auto.base = 0; auto.off = true; applyPixelRatio(); return; } auto.base = 0; }   // стало не быстрее: дело не в разрешении (например, экономия заряда)
  if (m > 21 && auto.k > 0.62) { auto.base = m; auto.k *= 0.84; auto.wait = 1; applyPixelRatio(); }
}
function autoReset() { auto.off = false; auto.base = 0; auto.ms = []; auto.wait = 3; if (auto.k !== 1) { auto.k = 1; applyPixelRatio(); } }
function applyPixelRatio() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * settings.renderScale * auto.k);
  renderer.setSize(innerWidth, innerHeight);
  composer?.setPixelRatio(Math.min(devicePixelRatio, 2) * settings.renderScale * auto.k);
  composer?.setSize(innerWidth, innerHeight);
}
applyPixelRatio();
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  arsenal.cam.aspect = innerWidth / innerHeight; arsenal.cam.updateProjectionMatrix();
  applyPixelRatio();
});

// ================= Состояние =================
// чьими глазами смотрим: своими или (после гибели, режим бомбы) союзника — specview.js
let SV = null, pl = player;
const state = {
  running: false, paused: false, mode: null, vr: false, tab: 'play', mapReady: false,
  kills: 0, deaths: 0, lastDamage: 0, respawnT: 0, killerName: '', killer: null, dmgGiven: new Map(), dmgTaken: new Map(), regenAcc: 0,
};
function loadLoadout() { try { return validLoadout(JSON.parse(localStorage.getItem('arenaxr.loadout') || 'null')); } catch { return validLoadout(null); } }
// userLoadout — выбор игрока в арсенале (сохраняется); loadout — действующий: в режиме бомбы модель пистолета — купленная
let userLoadout = loadLoadout(), loadout = userLoadout, modePistol = null;
setStatCount(userLoadout.knife.st || 0);
applyPistol(loadout);
let gone = {};     // что выброшено там, где ничего не покупают: { primary, pistol } — до гибели
let gear = null;   // подобранное с земли { primary: { w, cfg }, pistol: { w, cfg } }: где оружие покупают — в me.inv.gear, иначе здесь (до гибели)
let bomb = null, ffa = null;   // режимы «Закладка бомбы» и «Каждый сам за себя» с покупкой оружия (создаются ниже)
const eco = () => bomb.active ? bomb : ffa.active ? ffa : null;   // режим, где оружие покупают
const bots = [];
const remotes = new Map();

// ================= Оружие игрока =================
let vanim = null;   // руки от первого лица и анимации оружия (создаётся после загрузки моделей)
const W = { reloadDur: 1, idx: 2, prevIdx: 0, prevId: null, c4: false, c4m: null, nade: null, nadeM: {}, inspectT: -1, melee: null, tipPrev: null, models: {}, ammo: {}, reloadT: 0, nextShot: 0, ads: 0, kick: 0, kickRot: 0, kickYaw: 0, fireT: -1, fireK: 0, burstN: 0, lastShotT: -9, recDelay: 0.1, recP: 0, recY: 0, recTP: 0, recTY: 0, driftX: 0, driftY: 0, light: true, shootT: 0, twoHand: false, bob: 0, step: 0, mvS: 0, hb: 0, airS: 0, air1: 0, airT: 0, swY: 0, swP: 0, lookY: null, lookP: null, triggerHeld: false, lastTrigger: false };
for (const w of WEAPON_ORDER) W.ammo[w] = WEAPONS[w].mag;
// в 4-м слоте режима бомбы — бомба (W.c4): у неё своя модель и нет обвесов
const C4CFG = { optic: 'none', muzzle: 'none', under: 'none', side: 'none', skin: 'default' };
const curId = () => SV?.e ? SV.id : W.c4 ? 'c4' : W.nade || WEAPON_ORDER[W.idx];
const curCfg = () => SV?.e ? SV.cfg || C4CFG : W.c4 || W.nade ? C4CFG : loadout[curId()];
const special = () => SV?.e ? SV.special : W.c4 || !!W.nade;   // в руках бомба или граната: нет ни патронов, ни обвесов
const NO_ROT = [0, 0, 0], HR_B = [0, 0, 0];
// Поле зрения задано для экрана 16:9. На вытянутых экранах (телефон 20:9) сохраняем ширину обзора,
// а не высоту — иначе по горизонтали выходит 120°+ и оружие по краям растягивается и выглядит кривым.
function fitFov(v) {
  const a = camera.aspect, base = 16 / 9;
  if (a <= base) return v;
  const h = Math.tan(THREE.MathUtils.degToRad(v) / 2) * base;
  return THREE.MathUtils.radToDeg(2 * Math.atan(h / a));
}
const NO_POSE = [0, 0, 0, 0, 0, 0];
// ---------- отдача автоматов (снято с видео CounterFlame, кадр 2400x1080) ----------
// Масштабы кадра: оружие рисует vmCam — 1 рад ≈ 1552 px; мир — камера игрока (обзор 78°, как в CF: облака у верхнего
// края при подъёме прицела уезжают на 153 px против 134 px в центре — так и выходит при f ≈ 834 px).
// Клип выстрела у бедра (видео с одиночными, 8.39–8.93 с; подогнано по мушке, целику, газовой трубке и левой кисти):
// сдвиг оружия в системе камеры (мм) и поворот вокруг его собственных осей (градусы, XYZ), шаг 1/60 с.
// В кадре выстрела оружие подаётся чуть вперёд-вверх, за 0.13 с отъезжает к камере (~6.5 см) и вправо (~1 см),
// проворачиваясь по часовой (~4°), к 0.2 с опускается и к 0.5 с плавно возвращается.
// В очереди (видео 1, 0–3 с) этот же клип начинается заново с каждым выстрелом — так и в видео.
const FIRE_CLIP = {
  x: [0.9, 4.8, 6.6, 7.2, 8.3, 10.0, 11.3, 11.9, 12.2, 11.5, 10.2, 8.5, 7.3, 5.0, 2.3, 1.1, 0.7, 1.1, 1.1, 0.6, 0.2, -0.4, -1.0, -1.7, -2.6, -3.0, -2.7, -2.2, -1.7, -1.1, -0.5, -0.2, 0],
  y: [2.3, 1.8, 2.0, 3.1, 4.2, 6.3, 8.1, 7.2, 5.4, 3.6, 2.0, -0.1, -1.9, -1.5, -1.0, -0.7, -0.8, -1.1, -1.2, -0.9, -0.6, -0.2, 0.3, 0.9, 1.6, 1.7, 1.5, 1.3, 0.9, 0.5, 0.1, 0.05, 0],
  z: [-14.7, -3.1, 9.9, 23.6, 35.3, 50.9, 61.3, 63.9, 65.1, 63.5, 64.3, 55.7, 50.7, 48.7, 48.0, 45.4, 39.0, 31.2, 25.4, 24.2, 22.4, 21.5, 20.9, 21.6, 23.7, 23.6, 19.9, 16.7, 12.0, 8.4, 4.3, 1.5, 0],
  rx: [0.30, 0.37, 0.43, 0.48, 0.48, 0.42, 0.32, 0.17, 0.00, -0.19, -0.40, -0.60, -0.73, -0.76, -0.74, -0.68, -0.60, -0.50, -0.42, -0.35, -0.30, -0.25, -0.20, -0.15, -0.12, -0.10, -0.09, -0.08, -0.07, -0.05, -0.02, 0, 0],
  ry: [-0.06, -0.04, -0.01, 0.05, 0.13, 0.22, 0.30, 0.38, 0.42, 0.39, 0.30, 0.17, 0.05, -0.05, -0.10, -0.12, -0.11, -0.08, -0.06, -0.06, -0.08, -0.10, -0.14, -0.17, -0.21, -0.22, -0.21, -0.19, -0.15, -0.11, -0.06, -0.03, 0],
  rz: [-0.56, -1.19, -1.62, -1.82, -2.17, -3.01, -3.63, -3.84, -3.91, -3.93, -3.82, -3.45, -3.30, -2.94, -2.39, -1.91, -1.55, -1.39, -1.16, -0.79, -0.47, -0.49, -0.50, -0.37, -0.23, -0.27, -0.32, -0.21, -0.03, 0.07, 0.07, 0, 0],
};
// USP-S (видео с одиночными и быстрыми выстрелами, 11.30–11.70 с; поза решена по точкам корпуса, глушителя и целика с точностью
// 1–2 px): в кадре выстрела пистолет подскакивает, к 0.08 с задирает ствол на ~9.5° с креном, к 0.14 с приподнят целиком, к 0.2 с на месте
// и чуть проседает. В частой стрельбе клип начинается заново с каждым патроном — без сглаживания, как в видео.
const FIRE_USPS = {
  x: [0.26, 1.1, 1.66, 2.78, 5.01, 5.77, 4.15, 3.02, 2.97, 2.84, 2.4, 1.54, 0.74, 0.37, 0.13, 0, -0.05, -0.02, 0, 0, 0, 0, 0, 0, 0, 0],
  y: [1.98, 3.01, 0.84, 0.75, -0.14, 1.29, 6.85, 10.15, 11.44, 11.45, 9.24, 6.27, 2.95, 0.17, -1.58, -2.6, -2.96, -2.73, -2.4, -2.07, -1.6, -1.13, -0.76, -0.42, -0.14, 0],
  z: [-0.39, -1.16, 0.15, 1.51, 0.36, 1.25, 5.8, 7.76, 5.01, 2.24, 0.61, -0.2, -0.46, 0.02, 0.07, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  rx: [0.53, 2.84, 5.42, 7.48, 9.05, 9.36, 8.01, 6.67, 5.55, 4.18, 2.72, 1.16, -0.04, -0.37, -0.36, -0.23, -0.15, -0.06, 0, 0.02, 0.02, 0, 0, 0, 0, 0],
  ry: [0.04, 0.22, 0.42, 0.62, 1.12, 1.38, 0.86, 0.59, 0.48, 0.35, 0.22, 0.09, -0.01, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  rz: [0.11, 0.1, -0.27, -0.87, -1.8, -2.26, -1.56, -0.56, 0.08, 0.45, 0.54, 0.55, 0.49, 0.31, 0.16, 0.04, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};
const FIRE_DT = 1 / 60, fireEnd = (c) => (c.x.length - 1) * FIRE_DT, D2R = Math.PI / 180;
const _qF = new THREE.Quaternion(), _eF = new THREE.Euler();
function fireClip(g, C, t, a) {
  const f = Math.min(t / FIRE_DT, C.x.length - 1.0001), i = Math.floor(f), u = f - i;
  const c = (k) => { const v = C[k]; return (v[i] + (v[i + 1] - v[i]) * u) * a; };
  g.position.x += c('x') * 0.001; g.position.y += c('y') * 0.001; g.position.z += c('z') * 0.001;
  g.quaternion.multiply(_qF.setFromEuler(_eF.set(c('rx') * D2R, c('ry') * D2R, c('rz') * D2R, 'XYZ')));
}
// Узор отдачи камеры в очереди (видео 1, 30 выстрелов за 2.93 с): куда ушёл прицел вверх и влево после N-го выстрела
// (замер перед следующим), px кадра в центре экрана (угол = atan(px / 834)). Первые ~8 выстрелов он поднимается
// (~9.7°), дальше ходит влево-вправо (~±2.3°); одиночный выстрел — рывок 0.4° вверх.
const CAM_F = 540 / (Math.tan(39 * D2R) * 16 / 9 / (2400 / 1080));   // ≈ 833.6 px: мировая камера на 2400x1080 при обзоре 78°
const REC_P = [5.8, 18.5, 38.6, 58.8, 81.0, 99.3, 111.9, 120.6, 122.0, 123.5, 126.1, 128.6, 129.8, 130.3, 131.0, 134.0, 138.5, 140.6, 141.5, 141.7, 141.9, 142.3, 143.0, 143.4, 143.8, 143.9];
const REC_Y = [0, 0, 1, 3.6, 10, 16.2, 21.1, 11.6, -1.2, -14.6, -18, -27.7, -32.2, -33.8, -22.9, -8.2, 6.4, 20.2, 29.4, 32.8, 32, 30, 31.8, 32.3, 33.1, 23, 5.4, -14.7, -25.6, -26.3];
function recPat(n) {
  if (n <= 0) return [0, 0];
  const p = REC_P[Math.min(n, REC_P.length) - 1];
  while (n > REC_Y.length) n -= 16;   // дальше 30 патронов — то же покачивание (стык без скачка)
  return [Math.atan(p / CAM_F), Math.atan(REC_Y[n - 1] / CAM_F)];
}
const FOREARM = new THREE.Vector3(-0.45, 0.4, -0.8).normalize(), _xK = new THREE.Vector3(1, 0, 0), _zK = new THREE.Vector3(0, 0, 1), _qK = new THREE.Quaternion();
// Движение оружия от первого лица (замерено по видео): на ходу оно уходит вправо-вниз и качается «восьмёркой»
// (вбок — раз за два шага, вверх-вниз — на каждый шаг), в прыжке приподнимается вправо-вверх, при повороте камеры
// отстаёт — сдвигается против поворота и пружинит обратно. Всё — малыми поворотами вокруг камеры: в видео ствол,
// коробка и левая кисть сдвигаются на экране одинаково. Углы взяты по кадру 2400x1080 (1 рад ≈ 1552 px).
// ---------- гильзы у камеры (как в видео: через ~0.07 с после выстрела из окна вправо-вверх, за край экрана за ~4 кадра) ----------
const BRASS = { geo: null, mat: null, live: [], pend: [] };
const _bq = new THREE.Quaternion(), _bv = new THREE.Vector3();
function queueBrass(wm, id, now = false) {
  if (state.vr || ((id === 'sniper' || id === 'shotgun') && !now)) return;   // у дробовика и снайперки гильза выходит при передёргивании
  if (wm.ej === undefined) wm.ej = wm.group.getObjectByName('M_Ejection') || null;
  if (wm.ej) BRASS.pend.push({ t: now ? 0 : wm.vkind === 'usps' ? 0.058 : wm.vkind === 'deagle' ? 0.045 : 0.065, ej: wm.ej, sg: id === 'shotgun' });
}
// стреляная гильза дробовика: красный пластик и латунное донце
function shellMesh() {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0052, 0.03, 14).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xa3201c, metalness: 0.05, roughness: 0.5 }));
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0058, 0.009, 14).rotateX(Math.PI / 2), BRASS.mat); c.position.z = 0.0135; m.add(c);
  return m;
}
function updBrass(dt) {
  for (let i = BRASS.pend.length - 1; i >= 0; i--) {
    const p = BRASS.pend[i]; p.t -= dt; if (p.t > 0) continue;
    BRASS.pend.splice(i, 1);
    if (!p.ej.parent) continue;
    if (!BRASS.geo) {
      // гильза вдоль Z; на экране — как в видео (там она мельче, чем была бы настоящая у самого окна), лакированная сталь оливкового цвета
      BRASS.geo = new THREE.CylinderGeometry(0.0025, 0.0031, 0.0215, 10, 1); BRASS.geo.rotateX(Math.PI / 2);
      BRASS.mat = new THREE.MeshStandardMaterial({ color: 0xb5a465, metalness: 0.7, roughness: 0.35 });
    }
    let b = BRASS.live.find((x) => x.life <= 0 && x.sg === !!p.sg);
    if (!b) { b = { sg: !!p.sg, m: p.sg ? shellMesh() : new THREE.Mesh(BRASS.geo, BRASS.mat), v: new THREE.Vector3(), w: new THREE.Vector3(), life: 0 }; b.m.traverse((o) => { o.layers.set(VM_LAYER); o.frustumCulled = false; }); BRASS.live.push(b); }
    camera.add(b.m); b.m.visible = true;
    p.ej.updateWorldMatrix(true, false);
    b.m.position.copy(camera.worldToLocal(p.ej.getWorldPosition(_bv)));
    // поперёк оружия (дном к окну), скорость в системе камеры: вправо, вверх и чуть назад
    p.ej.getWorldQuaternion(_bq); b.m.quaternion.copy(camera.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(_bq)).multiply(new THREE.Quaternion().setFromAxisAngle(_bv.set(0, 1, 0), Math.PI / 2));
    const r = () => Math.random() * 2 - 1;
    b.v.set(2.1 + 0.3 * r(), 1.15 + 0.3 * r(), 0.35 + 0.35 * r());
    b.w.set(4 * r(), 22 + 6 * r(), 8 * r());
    b.life = 0.45;
  }
  for (const b of BRASS.live) {
    if (b.life <= 0) continue;
    b.life -= dt;
    if (b.life <= 0) { b.m.visible = false; b.m.removeFromParent(); continue; }
    b.v.y -= 9.8 * dt;
    b.m.position.addScaledVector(b.v, dt);
    const a = b.w.length() * dt; if (a > 0) b.m.quaternion.premultiply(_bq.setFromAxisAngle(_bv.copy(b.w).normalize(), a));
  }
}

const _qM = new THREE.Quaternion(), _eM = new THREE.Euler();
// обычный бег с АК (4.4 м/с × мобильность 0.9) в долях player.moving: в видео это и есть «ходьба» со смещением и покачиванием во всю силу
const RUN_AK = 4.4 * 0.9 / 6.5;
function vmMotion(g, dt) {
  const k = (r) => 1 - Math.exp(-dt * r);
  // в воздухе — после прыжка сразу, при сходе с края через 0.08 с (на ступеньках не дёргается)
  W.airT = pl.onGround ? 0 : W.airT + dt;
  const air0 = !pl.onGround && (pl.vel.y > 0.5 || W.airT > 0.08);
  // ходьба: в видео смещение набирается за ~0.25 с (разгон игрока + сглаживание) и уходит за ~0.3 с после остановки
  W.mvS += (Math.min(1, pl.moving / RUN_AK) * (air0 ? 0 : 1) - W.mvS) * k(14);
  // прыжок: в видео оружие уходит вверх-вправо за ~0.07 с после отрыва, а после приземления плавно (два звена по 0.17 с) возвращается за ~0.6 с
  if (air0) { W.air1 += (1 - W.air1) * k(15); W.airS += (1 - W.airS) * k(15); }
  else { W.air1 -= W.air1 * k(6); W.airS += (W.air1 - W.airS) * k(6); }
  // скорость поворота камеры → отставание; скачок больше 0.6 рад за кадр (возрождение, телепорт) не раскачивает
  let dy = pl.yaw - (W.lookY ?? pl.yaw);
  const dp = pl.pitch - (W.lookP ?? pl.pitch);
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  W.lookY = pl.yaw; W.lookP = pl.pitch;
  // в видео сдвиг оружия на экране ≈ 0.0144 с × скорость, с которой мир едет по экрану
  const ks = 0.0144 * Math.tan(vmCam.fov * Math.PI / 360) / Math.tan(camera.fov * Math.PI / 360);
  const ok = dt > 1e-4 && Math.abs(dy) < 0.6 && Math.abs(dp) < 0.6;
  // в левой руке картинка зеркальная — отставание по рыску считаем с обратным знаком, чтобы на экране оно было как прежде
  const tY = ok ? THREE.MathUtils.clamp(-dy / dt * ks * (HANDS.mir ? -1 : 1), -0.075, 0.075) : 0, tP = ok ? THREE.MathUtils.clamp(-dp / dt * ks, -0.05, 0.05) : 0;
  W.swY += (tY - W.swY) * k(12); W.swP += (tP - W.swP) * k(12);
  let mv = W.mvS, air = W.airS, th = W.step, sy = W.swY, sp = W.swP;
  const ov = window.__vmOv;   // отладка автотестов: {bob, mv, air, sy, sp}
  if (ov) { mv = ov.mv ?? mv; air = ov.air ?? air; th = ov.bob ?? th; sy = ov.sy ?? 0; sp = ov.sp ?? 0; }
  const a = 1 - W.ads * 0.85;
  // шаг (видео 3, 3.8–6.7 с): «восьмёрка» — вбок 8 px с периодом двух шагов + по диагонали вправо-вниз 3×3.8 px на каждый шаг
  const c1 = Math.cos(th), c2 = Math.cos(2 * th - 1.31);
  const hipA = 1 - W.ads;   // уход оружия в очереди (вправо 21 px, вверх 33 px) — только у бедра
  const yaw = (sy - 0.0277 * mv - 0.0097 * air - (0.00515 * c1 + 0.00193 * c2) * mv) * a - 0.0135 * W.driftX * hipA;
  const pit = (sp - 0.0148 * mv + 0.0103 * air - (0.00064 * Math.cos(th - 0.35) + 0.00245 * c2) * mv) * a + 0.0213 * W.driftY * hipA;
  _qM.setFromEuler(_eM.set(pit, yaw, 0, 'YXZ'));
  g.position.applyQuaternion(_qM); g.quaternion.premultiply(_qM);
}
// снайперка с встроенной оптикой на ПК/телефоне: прицел во весь экран, как в CS2
const isFullScope = (wm) => !state.vr && !!wm.scope && curId() === 'sniper';
let scopedNow = false;
function setScoped(on) { if (on !== scopedNow) { audio.zoom(on); scopedNow = on; document.body.classList.toggle('scoped', on); } }
function curModel() {
  if (SV?.e) return SV.gun;
  if (W.c4) return W.c4m || (W.c4m = c4ViewModel());
  if (W.nade) return W.nadeM[W.nade] || (W.nadeM[W.nade] = nadeViewModel(W.nade));
  const id = curId();
  if (!W.models[id]) W.models[id] = buildWeapon(id, loadout[id], { envMap, scopeRes: settings.scopeRes });   // своё оружие всегда с отражениями: без них металл чёрный
  return W.models[id];
}
function rebuildWeapons() {
  for (const k of Object.keys(W.models)) { disposeWeapon(W.models[k]); delete W.models[k]; }
  if (state.running) equipId(curId(), true);
}
function gunParent() { return state.vr ? (xr.gunCtrl || camera) : camera; }
// При себе только: 1 основное, 2 пистолет, 3 нож (и 4 бомба — в режиме закладки, слоты там ведёт bomb.js)
// 4 — гранаты (которая в руках или была последней), 5 — бомба
const myNades = () => me.inv ? me.inv.nades || [] : W.nades;
const slots = () => { const l = eco()?.slots() || [gone.primary ? null : loadout.primary, gone.pistol ? null : 'pistol', 'knife'], n = myNades(), g = n.includes(W.nade) ? W.nade : n.includes(W.nadeL) ? W.nadeL : n[0] || null; return [l[0], l[1], l[2], g, l[3] || null]; };
const nadeKinds = () => NADE_IDS.filter((x) => myNades().includes(x));
// всё, что при себе: четыре места колеса оружия (основное, пистолет, нож, бомба), дальше — гранаты, у них своя карточка
const items = () => { const s = slots(); return [s[0], s[1], s[2], s[4], ...nadeKinds()]; };
// колесо / «следующее оружие» — только по своим слотам
// nades — колёсико мыши листает и гранаты, кнопка на телефоне — только оружие
function cycleWeapon(dir, nades) {
  const s = slots(), l = [s[0], s[1], s[2], ...(nades ? nadeKinds() : []), s[4]].filter(Boolean), i = l.indexOf(curId()); equipId(l[((i < 0 ? 0 : i + dir) + l.length) % l.length]);
}
// Колесо выбора оружия (телефон — удержать карточку, ПК — зажать колесо мыши): куда ведёт палец или мышь, тот слот и выбран
const wheel = { on: false, sel: -1, x: 0, y: 0 };
function openWheel(on, take, nade) {
  if (on && (!state.running || state.paused || !player.alive || state.menuOpen || (nade && !nadeKinds().length))) return false;
  if (on) hud.nadeWheel = !!nade;
  const i = wheel.sel; wheel.on = on; wheel.sel = -1; wheel.x = wheel.y = 0; hud.wheel(on);
  if (!on && take && i >= 0 && player.alive && !state.paused) { const id = items()[i]; if (id === curId()) inspect(); else if (id) equipId(id); }
  return on;
}
function moveWheel(dx, dy, dead) {
  if (!wheel.on) return;
  if (Math.hypot(dx, dy) >= dead) { const i = hud.wheelAt(Math.atan2(dy, dx)); if (items()[i]) wheel.sel = i; }
  hud.wheel(true, wheel.sel);
}
// слот i в руки; то же самое оружие ещё раз — осмотр (даже с неполным магазином)
function selectSlot(i) {
  let id = slots()[i]; if (!id || !player.alive) return;
  if (i === 3 && W.nade) { const k = nadeKinds(); id = k[(k.indexOf(W.nade) + 1) % k.length] || id; }   // 4 ещё раз — следующая граната
  if (id === curId()) inspect(); else equipId(id);
}
function refreshSlots() { const cur = curId(), s = slots(), n = myNades(); hud.setSlots(items().map(id => ({ id, cfg: loadout[id], on: !!id && id === cur, sel: id === s[3], key: WEAPONS[id]?.nade ? 4 : s.indexOf(id) + 1, n: n.filter((x) => x === id).length }))); }
// касание карточки оружия: не хватает патронов — перезарядка, магазин полный (или в руках нож) — осмотр
function tapWeapon() { const w = WEAPONS[curId()]; if (!w.melee && !w.bomb && !w.nade && W.ammo[curId()] < w.mag) startReload(); else inspect(); }
/** Клавиша X — другое оружие в слот i: следующее основное, следующая модель пистолета или ножа. Где оружие покупают — нельзя. */
function swapSlot(i) {
  if (!state.running || state.paused || !player.alive || eco() || i < 0 || i > 2 || !slots()[i]) return;
  const next = (l, v) => l[(l.indexOf(v) + 1) % l.length], held = slots().indexOf(curId()) === i, back = W.prevId;
  if (i === 0) userLoadout.primary = next(PRIMARIES, userLoadout.primary);
  else {
    const id = slots()[i], old = W.models[id];
    if (i === 1) userLoadout.pistol = setPistolModel(userLoadout.pistol, next(PISTOL_IDS, userLoadout.pistol.model)); else userLoadout.knife = setKnifeModel(userLoadout.knife, next(KNIFE_IDS, userLoadout.knife.model));
    if (old) { old.group.removeFromParent(); disposeWeapon(old); delete W.models[id]; }
  }
  loadout = effLoadout(); applyPistol(loadout); W.ammo.pistol = Math.min(W.ammo.pistol, WEAPONS.pistol.mag);
  equipId(slots()[i]); if (held) W.prevId = back;   // Q по-прежнему возвращает к другому слоту
  saveLoadout();
}
function saveLoadout() {
  try { localStorage.setItem('arenaxr.loadout', JSON.stringify(userLoadout)); } catch { }
  if (net.connected) net.send({ t: 'loadout', loadout: userLoadout });
}
function equipId(id, silent) {
  SV.sync(null); pl = player;
  const prev = W.c4 ? W.c4m : W.nade ? W.nadeM[W.nade] : W.models[curId()];
  prev?.group.removeFromParent();
  const prevId = curId();
  W.c4 = id === 'c4'; W.nade = WEAPONS[id]?.nade ? id : null; if (W.nade) W.nadeL = id;
  if (!special()) W.idx = Math.max(0, WEAPON_ORDER.indexOf(id));
  if (curId() !== prevId) W.prevId = prevId;
  const wm = curModel();
  // убрать из рук все остальные модели (на случай, если какая-то осталась прикреплена)
  for (const k of Object.keys(W.models)) if (W.models[k] !== wm) W.models[k].group.removeFromParent();
  if (W.c4m && W.c4m !== wm) W.c4m.group.removeFromParent();
  for (const k of Object.keys(W.nadeM)) if (W.nadeM[k] !== wm) W.nadeM[k].group.removeFromParent();
  gunParent().add(wm.group);
  wm.group.position.copy(wm.hip);
  W.reloadT = 0; W.nextShot = performance.now() / 1000 + 0.35; W.kick = 0.12; W.inspectT = -1; W.melee = null;
  W.fireT = -1; W.burstN = 0; W.lastShotT = -9;
  W.ads = 0; rightDown = false; touch?.setWeapon(curId());   // сменил оружие — прицел сразу снят
  wm.anim.fire = 9; wm.anim.reload = 0;
  if (vanim) {
    vanim.bind(wm); vanim.stop();
    // у клипа доставания может быть своя готовность (АК передёргивает затвор — стрелять можно, когда автомат почти в покое)
    if (!state.vr && !wm.c4 && !wm.nade) {
      const d = vanim.play('draw', { empty: !wm.melee && W.ammo[id] === 0 }), r = vanim.clip?.ready;
      if (r) W.nextShot = Math.max(W.nextShot, performance.now() / 1000 + d * r);
      if ((wm.vkind || id === 'sniper') && vanim.clip) W.kick = 0;   // USP-S: клип доставания по видео сам ведёт пистолет от края экрана — без толчка
    }
  }
  if (wm.c4) wm.drawT = 0;
  if (wm.nade) nadeHand.equip(wm);
  if (wm.melee) { knifeDraw(wm); if (!silent && (state.vr || wm.k.keys)) setTimeout(() => audio.flip(), 120); }   // на экране ПК щелчки ставит анимация (k.clicks)
  hud.setWeapon(curId(), curCfg()); hud.setAmmo(special() ? 0 : W.ammo[curId()], special() ? -1 : WEAPONS[curId()].mag, false);
  refreshSlots();
  if (state.vr) hud.attachGunAmmo(wm);
  if (!silent) audio.draw(wm.c4 ? 'c4' : curId(), curId());
}
function effLoadout() {
  const g = me.inv ? me.inv.gear : gear; if (!modePistol && !g) return userLoadout;
  const lo = { ...userLoadout };
  if (modePistol) lo.pistol = setPistolModel(userLoadout.pistol, modePistol);
  if (g?.pistol) lo.pistol = g.pistol.cfg;   // подобранное — со своим скином
  if (g?.primary) { lo.primary = g.primary.w; lo[lo.primary] = g.primary.cfg; }
  return lo;
}
// действующее снаряжение сменилось: модели, которые построены по-старому, собрать заново; остальным игрокам — новый вид
function syncLoadout() {
  loadout = effLoadout(); applyPistol(loadout);
  for (const id of [...PRIMARIES, 'pistol']) {
    const old = W.models[id]; if (!old || JSON.stringify(old.cfg) === JSON.stringify(loadout[id])) continue;
    const held = !!old.group.parent && !special() && curId() === id && state.running;
    old.group.removeFromParent(); disposeWeapon(old); delete W.models[id];
    if (held) equipId(id, true);
  }
  if (net.connected) { const k = JSON.stringify(loadout); if (k !== W.sentLo) { W.sentLo = k; net.send({ t: 'loadout', loadout }); } }
}
// ---------- гранаты в руках (nadehand.js) ----------
const nadeHand = new NadeHand({ W, player, camera, curModel, state, audio, now: () => performance.now() / 1000, throwIt: (id, kind, o) => { if (!SV.e) nades?.throwMine(id, kind, o); }, after: () => SV.e ? 0 : equipId(slots().includes(W.prevId) && !WEAPONS[W.prevId]?.nade ? W.prevId : slots().find((x) => x && !WEAPONS[x]?.nade)) });
const DEF_NADES = ['he', 'flash', 'smoke', 'molotov'];   // онлайн «каждый за себя»: там ничего не покупают — набор на каждую жизнь
W.nades = []; let nades = null;
SV = new SpecView({
  W, nadeHand, audio, vanim: () => vanim, bomb: () => bomb, attach: (wm) => camera.add(wm.group), build: () => ({ envMap, scopeRes: settings.scopeRes }),
  special: (id) => id === 'c4' ? W.c4m || (W.c4m = c4ViewModel()) : W.nadeM[id] || (W.nadeM[id] = nadeViewModel(id)),
  clearBlind: () => blind(0), gloves: (id) => vanim?.setGloves(id || loadout.gloves), sound: (id) => audio.draw(id, id),
});
// ---------- оружие на земле (drops.js) ----------
// сам выбросил то, что в руках (G, кнопка): бомбу, оружие или гранату; в руки — лучшее из оставшегося
function dropHeld() {
  if (!state.running || state.paused || !player.alive || state.menuOpen) return;
  const id = curId(), g = me.inv ? me.inv.gear : gear;
  if (W.c4) { if (bomb.active) bomb.dropBomb(); return; }
  if (W.nade) { if (nadeHand.busy || nadeHand.primed) return; throwGun(id); const l = myNades(); l.splice(l.lastIndexOf(id), 1); if (slots()[3] && l.includes(id)) { refreshSlots(); return; } }
  else if (id === 'pistol' || PRIMARIES.includes(id)) {
    const k = id === 'pistol' ? 'pistol' : 'primary'; throwGun(id);
    if (me.inv) me.inv[k] = null; else gone[k] = true;
    if (g) delete g[k];
  } else return;
  const s = slots(); equipId(s[0] || s[1] || s[2]); syncLoadout(); refreshSlots();
}
function throwGun(id) {
  const d = V(); camera.getWorldPosition(_v1); camera.getWorldDirection(d);
  const h = world.raycast(_v1, d, 0.6), p = _v1.clone().addScaledVector(d, h ? Math.max(0, h.distance - 0.15) : 0.45); p.y -= 0.15;
  drops.put({ w: id, mine: true, cfg: loadout[id] || {}, ammo: W.ammo[id], yaw: player.yaw, pos: p, vel: d.multiplyScalar(4.2).add(_v2.set(0, 1.8, 0)) }, true);
}
function takeDrop(d) {
  hud.notice('Вы подобрали', d.w, d.cfg); audio.buy();
  if (WEAPONS[d.w].nade) { drops.take(d); myNades().push(d.w); refreshSlots(); return; }
  const i = d.w === 'pistol' ? 1 : 0, cur = slots()[i];
  if (cur) throwGun(cur);
  drops.take(d);
  const g = me.inv ? (me.inv.gear ??= {}) : (gear ??= {});
  g[i ? 'pistol' : 'primary'] = { w: d.w, cfg: d.cfg }; if (!me.inv) delete gone[i ? 'pistol' : 'primary'];
  if (me.inv) { if (i) me.inv.pistol = modePistol = d.cfg.model; else me.inv.primary = d.w; }
  syncLoadout(); W.ammo[d.w] = Math.min(d.ammo, WEAPONS[d.w].mag);
  equipId(d.w);
}
function setLoadout(lo) {
  userLoadout = validLoadout(lo); loadout = effLoadout(); setStatCount(userLoadout.knife.st || 0);
  applyPistol(loadout); W.ammo.pistol = Math.min(W.ammo.pistol ?? WEAPONS.pistol.mag, WEAPONS.pistol.mag);
  // в арсенале выбрали другое основное — в руках уже оно
  if (!eco() && !special() && PRIMARIES.includes(curId()) && curId() !== loadout.primary) { W.models[curId()]?.group.removeFromParent(); W.idx = WEAPON_ORDER.indexOf(loadout.primary); }
  rebuildWeapons();
  vanim?.setGloves(loadout.gloves);
  saveLoadout();
}
// режим бомбы: пистолет — купленный (Glock-18 у T, USP-S у CT, Desert Eagle); null — снова свой из арсенала
function setModePistol(model) {
  model = model || null;
  const same = model === modePistol; modePistol = model;
  syncLoadout();
  if (!same) W.ammo.pistol = WEAPONS.pistol.mag;
}
function refillAmmo() {
  for (const w of WEAPON_ORDER) W.ammo[w] = WEAPONS[w].mag;
  W.reloadT = 0; vanim?.stop('reload');
  if (!special()) hud.setAmmo(W.ammo[curId()], WEAPONS[curId()].mag, false);
}

// ================= VR =================
const xr = { ctrls: [], grips: [], gunCtrl: null, offCtrl: null, offGrip: null, prevButtons: {}, snapReady: true, session: null };
const ctrlFactory = new XRControllerModelFactory();
// «тело» для рук в VR: под головой, поворачивается только по рыску
const vrBody = new THREE.Object3D(); rig.add(vrBody);
const vrArmsOn = () => !!(state.vr && vanim?.arms && xr.offGrip && !settings.leftHanded);
for (let i = 0; i < 2; i++) {
  const c = renderer.xr.getController(i), g = renderer.xr.getControllerGrip(i);
  rig.add(c, g); xr.ctrls.push(c); xr.grips.push(g);
  try { const model = ctrlFactory.createControllerModel(g); g.add(model); g.userData.model = model; } catch { }
  c.addEventListener('connected', (e) => { c.userData.hand = e.data.handedness; g.userData.hand = e.data.handedness; c.userData.source = e.data; assignHands(); });
  c.addEventListener('disconnected', () => { c.userData.hand = null; c.userData.source = null; assignHands(); });
}
function assignHands() {
  const gunHand = settings.leftHanded ? 'left' : 'right';
  const gi = xr.ctrls.findIndex(c => c.userData.hand === gunHand);
  const oi = xr.ctrls.findIndex(c => c.userData.hand && c.userData.hand !== gunHand);
  xr.gunCtrl = gi >= 0 ? xr.ctrls[gi] : null;
  xr.offCtrl = oi >= 0 ? xr.ctrls[oi] : null;
  xr.offGrip = oi >= 0 ? xr.grips[oi] : null;
  syncCtrlModels();
  if (state.vr && state.running) {
    const wm = curModel(); gunParent().add(wm.group);
    if (xr.offGrip) hud.initVR(camera, xr.offGrip);
  }
}

// модели контроллеров: в руке с оружием не нужна; если видны руки — не нужна и во второй
function syncCtrlModels() {
  const gi = xr.ctrls.indexOf(xr.gunCtrl), arms = vrArmsOn();
  xr.grips.forEach((g, i) => { if (g.userData.model) g.userData.model.visible = i !== gi && !arms; });
}
async function enterVR() {
  if (!navigator.xr) throw new Error('WebXR недоступен в этом браузере');
  const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
  renderer.xr.setFramebufferScaleFactor(settings.renderScale);
  await renderer.xr.setSession(session);
  renderer.xr.setFoveation(settings.foveation);
  try { if (session.supportedFrameRates?.includes(settings.xrRate)) await session.updateTargetFrameRate(settings.xrRate); } catch { }
  xr.session = session;
  state.vr = true;
  session.addEventListener('end', onXREnd);
  // переносим риг под игрока, обнуляем повороты камеры ПК
  camera.rotation.set(0, 0, 0); camera.position.set(0, 0, 0);
  rig.rotation.set(0, player.yaw, 0);
  rig.position.copy(player.pos);
  hud.initVR(camera, xr.offGrip || xr.grips[0]);
  hud.setVRVisible(true);
  const wm = curModel(); gunParent().add(wm.group); hud.attachGunAmmo(wm);
  vanim?.mount(vrBody, true); syncCtrlModels();
  hud.show(false);
}
function onXREnd() {
  xr.session = null; state.vr = false;
  rig.rotation.set(0, 0, 0);
  camera.position.set(0, player.eye, 0);
  hud.setVRVisible(false);
  const wm = curModel(); camera.add(wm.group);
  vanim?.mount(camera, false); syncCtrlModels();
  if (state.running) pause(true);
}

// перемещает риг так, чтобы голова оказалась над точкой p
function placeRig(p, yaw) {
  rig.rotation.y = yaw;
  rig.updateMatrixWorld(true);
  camera.getWorldPosition(_v1);
  rig.position.x += p.x - _v1.x; rig.position.z += p.z - _v1.z; rig.position.y = p.y;
}

function haptic(ctrl, power, ms) {
  const gp = ctrl?.userData.source?.gamepad;
  gp?.hapticActuators?.[0]?.pulse?.(power, ms);
}

function readXRInput() {
  const inp = { mx: 0, my: 0, sprint: false, jump: false, fire: false, firePressed: false, reload: false, next: false, light: false, grab: false, turn: 0 };
  const btn = (ctrl, i) => !!ctrl?.userData.source?.gamepad?.buttons[i]?.pressed;
  const edge = (key, v) => { const was = xr.prevButtons[key]; xr.prevButtons[key] = v; return v && !was; };
  const axes = (ctrl) => { const a = ctrl?.userData.source?.gamepad?.axes || []; return [a[2] ?? a[0] ?? 0, a[3] ?? a[1] ?? 0]; };
  const g = xr.gunCtrl, o = xr.offCtrl;
  const [ox, oy] = axes(o); const dz = (v) => Math.abs(v) < 0.15 ? 0 : v;
  inp.mx = dz(ox); inp.my = -dz(oy);
  inp.sprint = btn(o, 3);
  inp.jump = edge('jump', btn(o, 4));
  inp.light = edge('light', btn(o, 5));
  inp.grab = btn(o, 1);
  inp.use = btn(o, 0);   // режим бомбы: левый курок — заложить или обезвредить
  inp.fire = btn(g, 0); inp.firePressed = edge('fire', inp.fire);
  inp.reload = edge('reload', btn(g, 4));
  inp.next = edge('next', btn(g, 5));
  const [gx, gy] = axes(g);
  inp.turn = dz(gx);
  inp.swap = edge('swap', gy < -0.75 && Math.abs(gx) < 0.5);   // стик вверх — другое оружие в этот слот
  return inp;
}

// ================= Ввод ПК =================
const dbg = {}; const keys = new Set(); let mouseDown = false, rightDown = false, locked = false;
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  keys.add(e.code);
  if (!state.running || state.paused) return;
  if (e.code === 'Tab') { e.preventDefault(); }
  if (e.repeat) return;
  // 1 основное, 2 пистолет, 3 нож, 4 гранаты (ещё раз — следующая), 5 бомба; Q — предыдущее оружие
  if (/^Digit[1-9]$/.test(e.code)) { const n = +e.code.slice(5); if (eco()?.buyOpen) { eco().keyBuy(n); return; } if (n < 6) selectSlot(n - 1); }
  if (e.code === 'KeyQ' && W.prevId && player.alive && slots().includes(W.prevId)) equipId(W.prevId);
  if (e.code === 'KeyX') swapSlot(slots().indexOf(curId()));   // другое оружие в тот же слот (где оружие не покупают)
  if (e.code === 'KeyB') eco()?.toggleBuy();
  if (e.code === 'Escape') eco()?.closeBuy();
  if (e.code === 'KeyG') dropHeld();
  if (e.code === 'KeyE' && !e.repeat && drops.near && !(bomb.active && bomb.act)) W.takeQ = true;   // короткое нажатие не теряется и при низкой частоте кадров
  if (e.code === 'KeyR') startReload();
  if (e.code === 'KeyF') inspect();
  if (e.code === 'KeyL') toggleLight();
  if (e.code === settings.keyHands && !e.repeat) switchHands();   // смена руки (клавиша — в настройках, по умолчанию H)
});
addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('mousedown', (e) => {
  audio.ensure();
  if (!state.running || state.paused || state.vr) return;
  if (!locked) { lockPointer(); return; }
  if (bomb.active && !player.alive && (e.button === 0 || e.button === 2)) bomb.specNext(e.button ? -1 : 1);   // наблюдение: следующий или предыдущий союзник
  if (e.button === 0) mouseDown = true;
  if (e.button === 2) rightDown = true;
  if (e.button === 1) { e.preventDefault(); openWheel(true); }   // зажать колесо мыши — выбор оружия
});
addEventListener('mouseup', (e) => { if (e.button === 1 && wheel.on) openWheel(false, true); if (e.button === 0) mouseDown = false; if (e.button === 2) rightDown = false; });
addEventListener('contextmenu', (e) => { if (state.running) e.preventDefault(); });
addEventListener('mousemove', (e) => {
  if (!locked || !state.running || state.paused || !player.alive) return;
  if (wheel.on) {
    wheel.x += e.movementX; wheel.y += e.movementY; const r = Math.hypot(wheel.x, wheel.y); if (r > 60) { wheel.x *= 60 / r; wheel.y *= 60 / r; }
    moveWheel(wheel.x, wheel.y, 22); return;
  }
  turnView(e.movementX, e.movementY, 0.0022 * settings.sens);
});
function turnView(dx, dy, base) {
  const zoom = 1 + (curModel().zoom - 1) * W.ads;
  const s = base * (W.ads > 0.5 ? settings.adsSens / Math.sqrt(zoom) : 1);
  player.yaw -= dx * s;
  player.pitch = THREE.MathUtils.clamp(player.pitch - dy * s * (settings.invertY ? -1 : 1), -1.5, 1.5);
}
// ================= Сенсорное управление (телефон) =================
const touch = IS_MOBILE || /[?&]touch/.test(location.search) ? new TouchControls({
  look: (dx, dy) => { if (state.running && !state.paused && player.alive) turnView(dx, dy, 0.005 * (settings.touchSens ?? 1)); },
  reload: () => startReload(),
  tap: () => { if (state.running && !state.paused && player.alive) tapWeapon(); },
  wheel: (on, take, nade) => openWheel(on, take, nade),
  nade: () => selectSlot(3),
  wheelMove: (dx, dy, dead) => moveWheel(dx, dy, dead),
  light: () => toggleLight(),
  drop: () => dropHeld(),
  take: () => { W.takeQ = true; },
  watch: (x) => { if (!bomb.active || player.alive || !state.running || state.paused || !bomb.spec) return false; bomb.specNext(x < 0.5 ? -1 : 1); return true; },   // наблюдение: справа — следующий, слева — предыдущий
  hands: () => { if (state.running && !state.paused && player.alive) switchHands(); },
  pause: () => pause(false),
  buy: () => { if (state.running && !state.paused) eco()?.toggleBuy(); },
}) : null;
document.addEventListener('visibilitychange', () => { if (touch && document.hidden && state.running && !state.paused && !state.vr) pause(false); });
addEventListener('wheel', (e) => { if (state.running && !state.paused && locked) cycleWeapon(e.deltaY > 0 ? 1 : -1, true); });
function lockPointer() {
  if (touch) { touch.enterFullscreen(); return; } // на телефоне вместо захвата мыши — полный экран
  try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch { }
}
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  // открыт магазин (режим бомбы) — мышь отпущена нарочно, это не пауза
  hud.clickToPlay(state.running && !locked && !state.paused && !state.vr && !state.menuOpen);
  if (!locked && state.running && !state.paused && !state.vr && !state.menuOpen) pause(false);
});

function toggleLight() { W.light = !W.light; audio.click(); }
// осмотр оружия (F): нож делает флипы, остальное оружие поворачивается боком
function inspect() {
  const wm = curModel();
  if (wm.nade) { if (player.alive) { rightDown = false; nadeHand.inspect(); } return; }
  if (W.reloadT > 0 || !player.alive || wm.c4 || vanim?.playing === 'cycle' || (!wm.melee && vanim?.playing === 'draw')) return;   // сначала достать и дослать патрон
  rightDown = false; touch?.unscope();
  if (wm.melee) { knifeInspect(wm); if (state.vr || wm.k.keys) { setTimeout(() => audio.flip(), 400); setTimeout(() => audio.flip(), 1100); } }
  else if (!state.vr && vanim) vanim.play('inspect');
  else W.inspectT = 0;
}

// ================= Сущности =================
const me = {
  id: 'me', isMe: true, get name() { return settings.name || 'Вы'; }, get pos() { return player.pos; }, get alive() { return player.alive; },
  get moving() { return player.moving; }, get crouching() { return player.crouching; }, kills: 0, deaths: 0,
  get yaw() { return player.yaw; }, get hp() { return player.hp; }, get weaponId() { return curId(); }, get cfg() { return curCfg(); },
  // режим бомбы: команда, деньги, броня, шлем, набор сапёра, купленное оружие
  team: null, money: 0, armor: 0, helmet: false, kit: false, inv: null,
  chest(out) { return out.set(player.pos.x, player.pos.y + player.eye - 0.45, player.pos.z); },
  // свои временные векторы: раньше здесь портились общие _v1/_v2, и у ботов трассер, вспышка и звук выстрела
  // оказывались у самого игрока
  hitTest(o, d, max) {
    if (!player.alive) return null;
    player.eyePos(_meH);
    return hitHeadBody(o, d, max, _meH, 0.17, _meA.set(player.pos.x, player.pos.y + 0.3, player.pos.z), _meB.set(player.pos.x, player.pos.y + player.eye - 0.22, player.pos.z), 0.3);
  },
  takeDamage(dmg, attacker, head, wid) {
    if (!player.alive || performance.now() - state.spawnTime < 1200) return false;
    const helm = !!(head && me.helmet && me.armor > 0);
    const vest = me.armor > 0;
    if (vest) dmg = armorDamage(me, dmg, head, wid || attacker?.weaponId, attacker?.cfg?.model);   // бронежилет (режим бомбы)
    addDmg(state.dmgTaken, attacker, Math.min(dmg, Math.max(0, player.hp)));
    player.hp -= dmg; state.lastDamage = performance.now();
    hud.setHP(player.hp); hud.damage(dmg);
    if (player.hp > 0) { if (helm && audio.buf.hsHelmet) audio.headshot('hsHelmet'); else audio.hurtBy(head, vest); }   // насмерть — свой звук в die()
    if (state.vr) { haptic(xr.gunCtrl, 0.8, 80); haptic(xr.offCtrl, 0.8, 80); }
    if (player.hp <= 0) { die({ name: attacker?.name || '???', ent: attacker, weapon: wid || attacker?.weaponId, cfg: attacker?.cfg, head }); return true; }
    return false;
  },
};
const _meH = new THREE.Vector3(), _meA = new THREE.Vector3(), _meB = new THREE.Vector3();

class Remote {
  constructor(p) {
    this.id = p.id; this.name = p.name; this.loadout = validLoadout(p.loadout); this.alive = p.alive; this.hp = p.hp;
    this.kills = p.kills || 0; this.deaths = p.deaths || 0; this.since = p.since ?? 0;
    this.avatar = new Avatar(scene, { name: p.name, envMap: settings.envMap ? envMap : null });
    this.pos = V(); this.yaw = 0; this.pitch = 0; this.track = new NetTrack(); this.moving = 0; this.flags = 1; this.w = 2;
    if (p.st) this.push(p.st, performance.now());
    if (!this.alive) this.avatar.die();
  }
  push(st, now) { this.track.push(st, now); }
  update(dt, now) {
    const s = this.track.sample(now);
    if (s && this.alive) {
      if (s.dt > 0) this.moving += (Math.min(1.6, Math.hypot(s.x - this.pos.x, s.z - this.pos.z) / s.dt / 6) - this.moving) * Math.min(1, s.dt * 8);
      this.pos.set(s.x, s.y, s.z); this.yaw = s.yaw; this.pitch = s.pitch; this.w = s.w; this.flags = s.f;
    }
    const wid = this.weaponId;
    this.avatar.setWeapon(wid, this.cfg);
    this.avatar.update(dt, { pos: this.pos, yaw: this.yaw, pitch: this.pitch, moving: this.moving, shooting: !!(this.flags & 4), crouch: !!(this.flags & 2) });
  }
  get weaponId() { return WEAPON_ORDER[this.w] || NADE_IDS[this.w - WEAPON_ORDER.length] || 'ak'; }
  // обвесы и скин текущего оружия; в «Закладке бомбы» модель пистолета — купленная
  get cfg() {
    const wid = this.weaponId, c = this.loadout[wid], m = wid === 'pistol' && this.inv?.pistol;
    if (!m || c.model === m) return c;
    return (this.pistols ??= {})[m] ??= validLoadout({ pistol: { ...c, model: m, skin: undefined } }).pistol;
  }
  // появиться в точке (начало раунда)
  spawnAt(p, yaw) {
    this.pos.set(p.x, p.y, p.z); this.yaw = yaw; this.track.clear(); this.alive = true; this.hp = 100; this.out = false;
    this.avatar.root.visible = true; this.avatar.respawn();
  }
  chest(out) { return out.set(this.pos.x, this.pos.y + 1.15, this.pos.z); }
  hitTest(o, d, max) { return this.alive ? this.avatar.hitTest(o, d, max) : null; }
  dispose() { this.avatar.dispose(); }
}

const game = {
  scene, world, envMap,
  allEntities() { return [me, ...bots, ...remotes.values()]; },
  // режим бомбы: гибель бота (уронить бомбу) и задачи ботов
  onDeath(e) { bomb?.onDeath(e); drops.fromDead(e); },
  botArm(b) { if (!ffa?.active) return false; ffa.spawnBot(b); return true; },
  botPlan(b, dt, now) { return bomb?.active ? bomb.botPlan(b, dt, now) : null; },
  // громкий звук: боты рядом слышат, откуда он (своих не проверяют)
  noise(p, r, src) { for (const b of bots) { if (b === src || !b.alive || (b.team && b.team === src?.team)) continue; const d = b.pos.distanceTo(p); if (d < r) b.hear(p, d, true); } },
  botFire(bot, origin, dir, err) {
    game.noise(bot.pos, bot.stats.silenced ? 16 : 55, bot); radar.shot(bot);
    const n = bot.stats.pellets;
    const ends = [], mz = bot.muzzle(V());   // своя точка дула: общий _v2 мог испортиться при проверке попаданий
    for (let i = 0; i < n; i++) {
      const d = spreadDir(dir, err + (n > 1 ? WEAPONS.shotgun.spread[1] : 0));
      const res = resolveShot(origin, d, 250, bot);
      ends.push(res.point.clone());
      if (res.entity) {
        const dmg = (WEAPONS[bot.weaponId]?.noFalloff ? bot.stats.dmg : falloff(bot.stats.dmg, res.dist, bot.stats.range)) * (res.head ? bot.stats.head : 1);
        if (res.entity.isMe) { me.takeDamage(dmg, bot, res.head, bot.weaponId); fx.impact(res.point, d.clone().negate(), 'blood'); }
        else if (res.entity.isBot) { const killed = res.entity.takeDamage(dmg, bot, res.head, bot.weaponId); fx.impact(res.point, d.clone().negate(), 'blood'); if (killed) onKill(bot, res.entity, bot.weaponId, res.head); }
      } else if (res.normal) { fx.impact(res.point, res.normal, 'wall'); fx.dust(res.point, res.normal); if (!i) audio.impact(res.point, listenerPose()); }
    }
    for (const e of ends) nades.bullet(mz, e);
    if (bot === SV.e && specShot(ends)) return;
    for (const e of ends) fx.tracer(mz, e);
    fx.muzzleFlash(mz, dir, bot.stats.silenced);
    const ear = listenerPose(); audio.shot(bot.weaponId, bot.stats.silenced, mz, ear, bot.cfg?.model); audio.whiz(mz, ends[0], ear);
  },
};
const modeCtx = {
  scene, world, fx, audio, hud, player, me, bots, camera, W, settings, isTouch: !!touch,
  addBot: (i, team, friend, diff) => bots.push(new Bot(game, i, diff, { team, friend })),
  clearBots: () => { for (const b of bots) b.dispose(); bots.length = 0; },
  spawnMe: (p, yaw) => respawn(p, yaw), throwGun: (id) => throwGun(id), equipId, curId, cfgOf: (id) => loadout[id], pistolCfg: (m) => setPistolModel(userLoadout.pistol, m), setModePistol, refillAmmo, refreshSlots, myPrimary: () => userLoadout.primary, myPistol: () => userLoadout.pistol.model === 'glock' ? 'glock' : 'usp', listener: () => listenerPose(),
  resetScore: () => { state.kills = state.deaths = 0; me.kills = me.deaths = 0; hud.setKD(0, 0); },
  specPlant: () => SV.plantT, specId: () => SV.e ? SV.id : '',
  specOn: () => !player.alive && state.respawnT <= 0 && !state.vr,
  unlock: () => { state.menuOpen = true; mouseDown = rightDown = false; hud.clickToPlay(false); if (document.pointerLockElement) document.exitPointerLock(); },
  relock: (lock) => {
    state.menuOpen = false;
    if (!lock || state.paused || !state.running || state.vr) return;
    lockPointer();
    setTimeout(() => { if (!locked && !touch && state.running && !state.paused && !state.vr && !state.menuOpen) hud.clickToPlay(true); }, 400);
  },
  // без тела: ждать входа в матч или следующего раунда
  deadMe: (p, yaw) => {
    if (p) player.spawn(p, yaw);
    player.alive = false; player.hp = 0; state.respawnT = 0; state.specStarted = true; state.killer = { name: '', weapon: '' };
    W.reloadT = 0; mouseDown = false; vanim?.stop(); hud.deathPanel(null); hud.deathRed(false); hud.setHP(0);
  },
  shake: (k) => { W.recTP += (0.02 + Math.random() * 0.03) * k; W.recTY += (Math.random() - 0.5) * 0.05 * k; },
};
hud.onBoard = () => { W.sbOn = !W.sbOn; };   // таблица счёта на телефоне
hud.onPick = (e) => { if (bomb.active && !player.alive) bomb.specTo(e); };
bomb = new BombMode(modeCtx); ffa = new FfaMode(modeCtx);
// онлайн «Закладка бомбы» (bombnet.js): на время матча заменяет собой bomb
const bombLocal = bomb, bombNet = new BombNet({
  ...modeCtx, net, remotes, onKill,
  order: (id) => (id === net.id ? state.netInfo?.since : remotes.get(id)?.since) * 1 || Infinity,   // о ком ещё не знаем — в конец очереди
});

// оружие на земле: падает с погибших, можно подобрать
const sayRk = (d) => net.send({ t: 'ev', d: bomb.net ? { ...d, rk: bomb.rk } : d });
const drops = new Drops({
  scene, world, audio, me, bots, W, net, say: sayRk, envMap: () => settings.envMap ? envMap : null, listener: () => listenerPose(),
  rounds: () => bomb.active, primaryOf: () => slots()[0] || slots()[1], cfgOf: (id) => loadout[id], slotFree: (w) => { if (WEAPONS[w].nade) { const l = myNades(); return l.length < NADE_MAX && l.filter((x) => x === w).length < NADE[w].max; } return !slots()[w === 'pistol' ? 1 : 0]; },
  eye: (o) => camera.getWorldPosition(o), dir: (o) => camera.getWorldDirection(o), takeMine: takeDrop, armBot: (b) => eco()?.armBot(b),
});
// гранаты в мире (nades.js)
nades = new Nades({
  scene, camera, world, fx, audio, hud, me, bots, net, say: sayRk, ents: () => game.allEntities(), listener: () => listenerPose(), online: () => net.connected && state.mode === 'online',
  remove: (id) => { const l = myNades(), i = l.indexOf(id); if (i >= 0) l.splice(i, 1); refreshSlots(); if (me.inv && eco()?.buyOpen) eco().renderBuy(); },
  ally: (a, b) => a !== b && !!a.team && a.team === b.team, cfg: () => ({ primary: slots()[0], pistol: loadout.pistol.model }),
  sees: () => pl.alive, shake: modeCtx.shake, blind: (k, hold, fade) => blind(k, hold, fade),
  hurt: (e, dmg, src, w) => {
    if (e.isMe) {
      if (state.mode === 'online' && !bomb.net) { if (performance.now() - state.spawnTime > 1500) net.send({ t: 'self', dmg: Math.round(dmg * 10) / 10, w }); }
      else me.takeDamage(dmg, src, false, w);
      return;
    }
    if (src === me) { addDmg(state.dmgGiven, e, Math.min(dmg, Math.max(0, e.hp ?? dmg))); hud.hit(false); if (w === 'he') audio.hit(false); }
    if (bomb.net) bomb.hit(me, e, dmg, false, w);
    else if (e instanceof Remote) net.send({ t: 'hit', target: e.id, dmg: Math.round(dmg * 10) / 10, head: false, w });
    else if (e.isBot && e.takeDamage(dmg, src, false, w)) { if (e === src) hud.kill(e.name, e.name, w, false, false); else onKill(src, e, w, false); }
  },
});
// радар: своих видно всегда, врагов — пока их видишь ты или союзник (дым мешает) и когда они стреляют
const radar = new Radar({
  me: { get pos() { return pl.pos; }, get alive() { return pl.alive; }, get team() { return SV.e?.team || me.team; } },
  world, ents: () => game.allEntities().filter((e) => e !== me && e !== SV.e && !e.out), yaw: () => pl.yaw, eye: () => camera.getWorldPosition(_v1), smoke: (a, b) => !!nades.blocks(a, b),
  bomb: () => { if (!bomb.active) return null; const T = (SV.e?.team || me.team) === 'T', s = bomb.bombState; return { carrier: T && s === 'carried' ? bomb.carrier : null, pos: T && (s === 'dropped' || s === 'planted') ? bomb.bombPos : null, hot: s === 'planted' }; },
});
// вспышка: белый экран и застывший кадр, который медленно гаснет (в очках — белая плоскость перед глазами)
const flashQ = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); flashQ.position.z = -0.25; flashQ.renderOrder = 999; flashQ.visible = false; camera.add(flashQ);
// огонь на фитиле «Молотова» и на зажигалке — в слое рук
let vmFl = null; const _fl = [];
function nadeFlames(wm, now) {
  const on = wm.nade && wm.light && wm.group.visible && pl.alive, v = on && wm.v; _fl.length = 0;
  if (on && (v.fire > 0.01 || v.lf > 0.01 || wm.pinOut)) {
    const add = (o, k, w, h, n) => { o.updateWorldMatrix(true, false); o.getWorldPosition(_v1); for (let i = 0; i < n; i++) _fl.push({ x: _v1.x + Math.sin(now * 7 + i * 2) * 0.003, y: _v1.y - h * 0.06, z: _v1.z, w: w * (1 - i * 0.18), h: h * (1 - i * 0.12) * (0.55 + 0.45 * k), k, seed: 0.13 + i * 0.31, b: 0.95 }); };
    const f = Math.max(v.fire, wm.pinOut ? 1 : 0); if (f > 0.01 && wm.model.visible) add(wm.model.userData.tip, f, 0.085, 0.15, 3);
    if (v.lf > 0.01 && wm.light.visible) add(wm.light.userData.tip, v.lf, 0.026, 0.055, 1);
  }
  if (_fl.length || vmFl?.mesh.visible) { vmFl ||= new Flames(scene, 8, VM_LAYER); vmFl.draw(now, _fl); }
}
const bl = { t: 0, hold: 0, fade: 1, k: 0 };
function blind(k, hold, fade) { if (!k) { bl.k = 0; hud.flash(0); flashQ.visible = false; return; } const left = bl.k ? Math.max(0, bl.hold - bl.t) : 0; bl.t = 0; bl.k = Math.max(k, left ? bl.k : 0); bl.hold = Math.max(hold, left); bl.fade = fade; bl.snap = true; }
function blindTick(dt) { if (!bl.k) return; bl.t += dt; const u = bl.t < bl.hold ? 1 : 1 - (bl.t - bl.hold) / bl.fade, a = Math.min(1, 0.35 + bl.k) * Math.pow(Math.max(0, u), 1.25); if (u <= 0) { blind(0); return; } hud.flash(state.vr ? 0 : a, Math.min(1, u * 1.15)); flashQ.visible = !!state.vr; flashQ.material.opacity = a; }
// новый раунд или матч — на земле пусто
function groundTick(dt, use) {
  const rk = bomb.active ? (bomb.match || 0) * 100 + bomb.round : 0;
  if (rk !== W.rk) { W.rk = rk; drops.clear(); nades.clear(); }
  const q = W.takeQ; W.takeQ = false; drops.update(dt, use || q);
  const d = drops.near, cur = d && !WEAPONS[d.w].nade ? slots()[d.w === 'pistol' ? 1 : 0] : null;
  hud.pick(d, d && (cur ? 'Заменит ' + WEAPONS[cur].name : 'Подобрать'));
}

// Шаги, прыжок и приземление — свои, ботов и сетевых игроков. Присевший идёт бесшумно (как в CS2).
const STEP = { d: 0, vy: 0, air: 0, who: new WeakMap() };
function stepSounds(dt) {
  if (dt <= 0) return;
  const surf = world.id === 'caravan' ? 'sand' : 'stone';
  let ear = null;   // положение ушей — только когда есть что играть
  const walk = (o, speed, own, pos) => {
    if (!(speed > 1.6)) { o.d = Math.min(o.d, 0.8); return; }   // и пока скорость не известна (бот только появился)
    o.d += speed * dt; const len = speed > 5 ? 2 : 1.65;
    if (o.d < len) return;
    o.d %= len; audio.step(surf, Math.min(1, 0.35 + speed / 9), pos, own ? null : ear ??= listenerPose());
  };
  if (player.alive) {
    if (player.onGround) {
      if (STEP.air > 0.12 && STEP.vy < -4) { audio.land(surf, Math.min(1, -STEP.vy / 11)); STEP.d = 0; }
      STEP.air = 0; if (!player.crouching) walk(STEP, player.moving * 6.5, true, null);
    } else { if (STEP.air === 0 && player.vel.y > 5) audio.jump(); STEP.air += dt; STEP.vy = player.vel.y; }
  }
  const others = (e, speed, quiet) => {
    if (!e.alive || quiet) return;
    let o = STEP.who.get(e); if (!o) STEP.who.set(e, o = { d: 0 });
    walk(o, speed, false, e.pos);
  };
  for (const b of bots) others(b, b.moving * 6.5, !b.onGround);
  for (const r of remotes.values()) others(r, r.moving * 6, !!(r.flags & 2));
}
const wmKind = (wm) => wm.vkind || { ak: 'ak', m4: 'ar', smg: 'hk', sniper: 'bolt', shotgun: 'pump' }[wm.id] || 'pistol';
function listenerPose() { const p = V(), q = new THREE.Quaternion(); camera.getWorldPosition(p); camera.getWorldQuaternion(q); return { pos: p, quat: q }; }

// что у нас в руках и что мы с этим делаем — для наблюдающих (specview.js)
function specFlags() {
  const wm = curModel(), n = !!wm.nade, k = wm.melee ? wm.k : null;
  return (n ? nadeHand.b & 1 && FL.reload : W.reloadT > 0 && FL.reload) | (n ? nadeHand.b & 2 && FL.ads : W.ads > 0.5 && FL.ads) | (player.onGround ? 0 : FL.air)
    | ((k ? k.inspect >= 0 : vanim?.playing === 'inspect') && FL.insp) | (W.c4 && FL.c4) | (bomb.active && bomb.act === 'plant' && FL.plant)
    | (W.atkH && FL.heavy) | ((W.atkN || 0) << FL.atk) | ((special() || k ? 0 : Math.min(255, W.ammo[curId()])) << FL.ammo);
}
// направление, отклонённое от dir на (x, y) радиан: вправо и вверх (по горизонту)
function offsetDir(dir, x, y) {
  const up = Math.abs(dir.y) > 0.9 ? _v3.set(1, 0, 0) : _v3.set(0, 1, 0);
  const right = V().crossVectors(dir, up).normalize(); const up2 = V().crossVectors(right, dir).normalize();
  return dir.clone().addScaledVector(right, x).addScaledVector(up2, y).normalize();
}
// случайный разброс — только у ботов (их ошибка прицеливания)
function spreadDir(dir, amount) {
  if (amount <= 0) return dir.clone();
  const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * amount;
  return offsetDir(dir, Math.cos(a) * r, Math.sin(a) * r);
}
// постоянный узор дроби: одна дробина в центр, остальные — на двух кольцах (половина радиуса и полный), без случайности
function patternDir(dir, r, i, n) {
  if (i === 0 || r <= 0) return dir.clone();
  const m = n - 1, inner = m >> 1, k = i - 1, inR = k < inner;
  const cnt = inR ? inner : m - inner, j = inR ? k : k - inner;
  const a = (j / cnt) * Math.PI * 2 + (inR ? Math.PI / cnt : 0), rr = inR ? r * 0.5 : r;
  return offsetDir(dir, Math.cos(a) * rr, Math.sin(a) * rr);
}
function falloff(dmg, dist, range) { return dist <= range ? dmg : dmg * Math.max(0.45, 1 - (dist - range) / (range * 2)); }

function resolveShot(origin, dir, maxDist, shooter) {
  const wall = world.raycast(origin, dir, maxDist);
  const best = { dist: wall ? wall.distance : maxDist, normal: wall ? wall.face.normal.clone() : null, entity: null, head: false };
  if (best.normal && best.normal.dot(dir) > 0) best.normal.negate();
  for (const e of game.allEntities()) {
    if (e === shooter || !e.alive || (shooter?.team && e.team === shooter.team)) continue;   // своих (режим бомбы) пуля не задевает
    const h = e.hitTest(origin, dir, best.dist);
    if (h && h.dist < best.dist) { best.dist = h.dist; best.entity = e; best.head = h.head; best.normal = null; }
  }
  best.point = origin.clone().addScaledVector(dir, best.dist);
  return best;
}

// ================= Стрельба игрока =================
function startReload() {
  const id = curId();
  if (WEAPONS[id].melee || WEAPONS[id].bomb || WEAPONS[id].nade || W.reloadT > 0 || W.ammo[id] >= WEAPONS[id].mag || !player.alive) return;
  if (vanim?.playing === 'cycle') { W.reloadQ = id; return; }   // AWP: сначала затвор, потом перезарядка
  const w = WEAPONS[id];
  let dur = w.reload;
  // на ПК — анимация с руками (у дробовика длина зависит от числа патронов); в VR — простой наклон
  const d = !state.vr && vanim ? vanim.play('reload', { empty: W.ammo[id] === 0, n: w.mag - W.ammo[id], dur }) : 0;
  if (d) dur = d - 0.02; else audio.reload(dur, wmKind(curModel()));   // чуть раньше конца клипа — патроны уже на месте, затвор после пустой перезарядки не мигнёт на задержке
  W.reloadT = W.reloadDur = dur;
  hud.setAmmo(W.ammo[id], w.mag, true);
}

function fire(now, heavy = false, pressed = true) {   // pressed — кнопку только что нажали (а не держат)
  const id = curId(), w = WEAPONS[id], wm = curModel(), st = wm.stats;
  if (w.bomb || w.nade) return;   // с бомбой в руках ЛКМ — закладка (bomb.js)
  if (w.melee) return meleeAttack(now, heavy);
  // перезарядку дробовика можно прервать новым нажатием, если заряжен хоть один патрон (удержание её не прерывает)
  if (pressed && W.reloadT > 0 && id === 'shotgun' && W.ammo[id] > 0 && now >= W.nextShot && player.alive) { W.reloadT = 0; vanim?.stop('reload'); hud.setAmmo(W.ammo[id], w.mag, false); }
  if (W.reloadT > 0 || now < W.nextShot || !player.alive) return;
  W.inspectT = -1; wm.anim.fire = 0; vanim?.stop('inspect');
  if (W.ammo[id] <= 0) { audio.empty(); W.nextShot = now + 0.25; startReload(); return; }
  // в очереди следующий выстрел — от срока прошлого, а не от кадра: ровно 600 выстр/мин при любом FPS (30 патронов за 2.9 с, как в видео)
  W.ammo[id]--; W.nextShot = (now - W.nextShot < 0.05 ? W.nextShot : now) + 60 / w.rpm; W.shootT = 0.35;
  if (bots.length) game.noise(player.pos, st.silenced ? 16 : 55, me);
  hud.setAmmo(W.ammo[id], w.mag, false);
  // откуда и куда летит пуля: ровно в центр прицела — по камере этого кадра (раньше бралась камера прошлого кадра,
  // и при быстром повороте мыши пуля уходила вбок), без случайного разброса; у дробовика — постоянный узор дроби
  const origin = V(), dir = V();
  if (!state.vr) syncDesktopCam();
  vmToWorld(wm.muzzle.getWorldPosition(_v2));
  if (state.vr) {
    wm.sight.getWorldPosition(origin);
    wm.group.getWorldQuaternion(_q1); dir.set(0, 0, -1).applyQuaternion(_q1);
  } else {
    camera.getWorldPosition(origin); camera.getWorldDirection(dir);
  }
  const spread = w.pellets > 1 ? THREE.MathUtils.lerp(st.spreadHip, st.spreadAds, state.vr ? 1 : W.ads) : 0;
  const ends = []; let hitAny = false, headAny = false, helmAny = false; const hits = new Map();
  for (let i = 0; i < w.pellets; i++) {
    const d = w.pellets > 1 ? patternDir(dir, spread, i, w.pellets) : dir.clone();
    const res = resolveShot(origin, d, 300, me);
    ends.push(res.point);
    if (res.entity) {
      const dmg = (w.noFalloff ? st.dmg : falloff(st.dmg, res.dist, st.range)) * (res.head ? w.head : 1);
      const h = hits.get(res.entity) || { dmg: 0, head: false, point: res.point }; h.dmg += dmg; h.head ||= res.head; hits.set(res.entity, h);
      fx.impact(res.point, d.clone().negate(), 'blood');
      hitAny = true; headAny ||= res.head;
    } else if (res.normal) { fx.impact(res.point, res.normal, 'wall'); fx.dust(res.point, res.normal); if (ends.length === 1) audio.impact(res.point, listenerPose()); }
  }
  for (const [e, h] of hits) {
    if (bomb.net) {
      addDmg(state.dmgGiven, e, Math.min(h.dmg, Math.max(0, e.hp ?? h.dmg)));
      helmAny ||= !!(h.head && e.helmet && e.armor > 0);
      bomb.hit(me, e, h.dmg, h.head, id);
    } else if (state.mode === 'online') {
      if (e instanceof Remote) addDmg(state.dmgGiven, e, Math.min(h.dmg, Math.max(0, e.hp ?? h.dmg)));
      if (e instanceof Remote) net.send({ t: 'hit', target: e.id, dmg: Math.round(h.dmg * 10) / 10, head: h.head, w: id });
    } else if (e.isBot) {
      addDmg(state.dmgGiven, e, Math.min(h.dmg, Math.max(0, e.hp ?? h.dmg)));
      if (e.takeDamage(h.dmg, me, h.head, id)) onKill(me, e, id, h.head);
      helmAny ||= !!e.lastHelmet;
    }
    hud.showHitAt(h.point, scene);
  }
  for (const e of ends) nades.bullet(origin, e);
  if (hitAny) { hud.hit(headAny); audio.hit(headAny); if (helmAny && audio.buf.hsHelmet) audio.headshot('hsHelmet'); }   // в шлем — «звон»
  if (wm.vkind !== 'usps' || !st.silenced) for (const e of ends) fx.tracer(_v2, e);   // у USP-S с глушителем следа пули не видно (как в видео)
  wm.group.getWorldQuaternion(_q1); _v3.set(0, 0, -1).applyQuaternion(_q1);
  if (HANDS.mir && !state.vr) mirrorDir(_v3);
  fx.muzzleFlash(_v2, _v3, st.silenced);
  queueBrass(wm, id);
  audio.shot(id, st.silenced, null, null, curCfg().model);
  if (net.connected) net.send({ t: 'shot', o: r3(_v2), e: ends.flatMap(r3), w: id, s: st.silenced });
  recoil(id, w, wm, st, now);
}
// отдача камеры и клип выстрела; cam — насколько дёргается камера (у игрока по сети отдача уже во взгляде)
function recoil(id, w, wm, st, now, cam = 1) {
  const crouchBipod = curCfg().under === 'bipod' && pl.crouching ? 0.6 : 1;
  const rec = st.recoil * crouchBipod;
  if (state.vr) { W.kick += 0.02 * rec; W.kickRot += 0.05 * rec; haptic(xr.gunCtrl, Math.min(1, 0.3 + rec * 0.15), 30 + rec * 10); if (W.twoHand) haptic(xr.offCtrl, 0.3, 30); }
  else {
    const adsK = (W.ads > 0.5 ? 0.7 : 1) * cam;
    if (w.auto) {
      // автоматы — как в CounterFlame: камера идёт по узору очереди и сама возвращается после неё (см. updateGame),
      // оружие у бедра проигрывает клип выстрела заново с каждым патроном; узор и клип — по силе отдачи (у АК ×1)
      const k = rec / WEAPONS.ak.recoil;
      W.burstN = now - W.lastShotT > 0.3 ? 1 : W.burstN + 1; W.lastShotT = now; W.recDelay = 60 / w.rpm + 0.012;
      const p1 = recPat(W.burstN), p0 = recPat(W.burstN - 1);
      const dp = (p1[0] - p0[0]) * k * adsK, dy = (p1[1] - p0[1]) * k * adsK;
      W.recTP += dp; W.recTY += dy;
      const inst = W.burstN === 1 ? 1 : 0.4;   // первый выстрел — рывок сразу целиком; в очереди ~40% сразу, остальное камера «доползает» (как в видео)
      W.recP += dp * inst; W.recY += dy * inst;
      W.fireT = 0; W.fireK = THREE.MathUtils.clamp(k, 0.5, 1.2);
      W.kick += 0.018 * rec * W.ads; W.kickRot += 0.035 * rec * W.ads;   // в прицеле — прежний толчок назад
    } else if (wm.vkind === 'usps') {
      // USP-S, как в видео: камера вздрагивает на ~0.55° и возвращается сама, пистолет проигрывает свой клип выстрела
      const k = rec / 1.3, dp = 0.0096 * k * adsK;
      W.burstN = 1; W.lastShotT = now; W.recDelay = 0.06;
      W.recTP += dp; W.recP += dp * 0.6;
      W.fireT = 0; W.fireK = 1;
      W.kick += 0.018 * rec * W.ads; W.kickRot += 0.035 * rec * W.ads;
    } else if (wm.vkind === 'deagle') {
      // Desert Eagle, как в CS2: камеру сильно подбрасывает и она возвращается сама, пистолет проигрывает свой клип выстрела
      const dp = 0.0125 * rec * adsK;
      W.burstN = 1; W.lastShotT = now; W.recDelay = 0.09;
      W.recTP += dp; W.recP += dp * 0.7;
      W.fireT = 0; W.fireK = 1;
      W.kick += 0.018 * rec * W.ads; W.kickRot += 0.035 * rec * W.ads;
    } else if (id === 'sniper' && vanim) {
      // AWP, как в CS2: камеру подбрасывает и она возвращается сама; винтовка проигрывает клип отдачи и передёргивания затвора
      const dp = rec * 0.011 * adsK;
      W.burstN = 1; W.lastShotT = now; W.recDelay = 0.12;
      W.recTP += dp; W.recP += dp * 0.6;
      vanim.play('cycle');
    } else if (id === 'shotgun' && vanim) {
      // дробовик, как Nova в CS2: сильный подскок, камера возвращается сама; ружьё проигрывает отдачу и передёргивание цевья
      const dp = rec * 0.012 * adsK;
      W.burstN = 1; W.lastShotT = now; W.recDelay = 0.1;
      W.recTP += dp; W.recP += dp * 0.7;
      vanim.play('cycle');
    } else {
      if (!SV.e) player.pitch += rec * 0.011 * adsK; else if (cam) { W.recTP += rec * 0.011 * adsK; W.recP += rec * 0.006 * adsK; W.lastShotT = now; W.recDelay = 0.06; }   // ствол уводит только вверх (без случайного увода вбок)
      W.kick += 0.018 * rec; W.kickRot += 0.035 * rec;
    }
  }
}
const r3 = (v) => [Math.round(v.x * 100) / 100, Math.round(v.y * 100) / 100, Math.round(v.z * 100) / 100];

// выстрел того, чьими глазами смотрим: вспышка и след — от ствола в кадре, звук — как у своего оружия
function specShot(ends, dir) {
  const wm = SV.gun, now = performance.now() / 1000, st = wm.stats, v = V(), d = V();
  if (wm.nade || wm.c4 || wm.melee) return false;
  wm.anim.fire = 0; vanim?.stop('inspect'); vmToWorld(wm.muzzle.getWorldPosition(v));
  if (wm.vkind !== 'usps' || !st.silenced) for (const e of ends) fx.tracer(v, e);
  wm.group.getWorldQuaternion(_q1); d.set(0, 0, -1).applyQuaternion(_q1); if (HANDS.mir) mirrorDir(d);
  fx.muzzleFlash(v, d, st.silenced); queueBrass(wm, SV.id); audio.shot(SV.id, st.silenced, null, null, SV.cfg?.model);
  recoil(SV.id, SV.wd, wm, st, now, SV.e.isBot ? 1 : 0);
  return true;
}

// ---------- нож ----------
function meleeAttack(now, heavy) {
  const wm = curModel();
  if (now < W.nextShot || !player.alive) return;
  W.nextShot = now + (heavy ? ATTACK_TIME.heavy : ATTACK_TIME.light);
  W.shootT = 0.35;
  if (state.vr) return;
  knifeAttack(wm, heavy); audio.swing(heavy); W.atkN = ((W.atkN || 0) + 1) & 7; W.atkH = heavy;
  W.melee = { at: now + (heavy ? HIT_AT.heavy : HIT_AT.light), heavy };
}
// удар по направлению взгляда: несколько лучей веером, чтобы взмах был «широким»
const _up = new THREE.Vector3(0, 1, 0);
function resolveMelee(heavy) {
  const w = WEAPONS.knife, origin = V(), dir = V();
  if (!state.vr) syncDesktopCam();   // удар туда, куда смотрит прицел в этом кадре
  camera.getWorldPosition(origin); camera.getWorldDirection(dir);
  const fan = heavy ? [0, 0.07, -0.07] : [0, 0.13, -0.13, 0.26, -0.26];
  let best = null, wall = null;
  for (const a of fan) {
    const d = dir.clone().applyAxisAngle(_up, a);
    const res = resolveShot(origin, d, w.range, me);
    if (res.entity && (!best || res.dist < best.dist)) best = { ...res, d };
    else if (!res.entity && res.normal && a === 0) wall = { ...res, d };
  }
  if (best) meleeHit(best.entity, heavy ? w.heavy : w.dmg, best.head, best.point, best.d, origin);
  else if (wall) { fx.impact(wall.point, wall.normal, 'wall'); audio.knifeWall(); }
}
function meleeHit(e, dmg, head, point, dir, origin) {
  const w = WEAPONS.knife;
  // удар в спину: жертва смотрит от нас
  const ey = e.yaw ?? 0;
  const fx_ = -Math.sin(ey), fz_ = -Math.cos(ey);
  const tx = e.pos.x - origin.x, tz = e.pos.z - origin.z, tl = Math.hypot(tx, tz) || 1;
  const back = (fx_ * tx + fz_ * tz) / tl > 0.4;
  if (back) dmg *= w.backstab;
  if (head) dmg *= w.head;
  dmg = Math.min(dmg, 180);
  if (bomb.net) { addDmg(state.dmgGiven, e, Math.min(dmg, Math.max(0, e.hp))); bomb.hit(me, e, dmg, head, 'knife'); }
  else if (state.mode === 'online') { if (e instanceof Remote) net.send({ t: 'hit', target: e.id, dmg: Math.round(dmg * 10) / 10, head, w: 'knife' }); }
  else if (e.isBot) { addDmg(state.dmgGiven, e, Math.min(dmg, Math.max(0, e.hp))); if (e.takeDamage(dmg, me, head, 'knife')) onKill(me, e, 'knife', head); }
  fx.impact(point, dir.clone().negate(), 'blood');
  hud.showHitAt(point, scene); hud.hit(head || back); audio.stab();
  if (state.vr) haptic(xr.gunCtrl, 1, 60);
}
// VR: удар засчитывается, когда кончик ножа быстро проходит через противника
function vrMelee(dt, wm, now) {
  const tip = wm.tip.getWorldPosition(V());
  const prev = W.tipPrev; W.tipPrev = tip.clone();
  if (!prev || dt <= 0) return;
  const speed = tip.distanceTo(prev) / dt;
  if (speed < 1.6 || now < W.nextShot || !player.alive) return;
  for (const e of game.allEntities()) {
    if (e === me || !e.alive || (me.team && e.team === me.team)) continue;
    const p = e.pos;
    const seg = new THREE.Line3(V(p.x, p.y + 0.3, p.z), V(p.x, p.y + 1.45, p.z));
    // быстрый взмах за кадр пролетает далеко — проверяем весь путь кончика, а не только конец
    let near = 9, head = false;
    for (let k = 0; k <= 4; k++) {
      const q = V().lerpVectors(prev, tip, k / 4);
      near = Math.min(near, seg.closestPointToPoint(q, true, V()).distanceTo(q));
      if (e.avatar && e.avatar.headPos(V()).distanceTo(q) < 0.18) head = true;
    }
    if (head || near < 0.35) {
      W.nextShot = now + 0.45;
      const dir = tip.clone().sub(prev).normalize();
      audio.swing(speed > 4.5);
      meleeHit(e, speed > 4.5 ? WEAPONS.knife.heavy : WEAPONS.knife.dmg, head, tip, dir, prev);
      break;
    }
  }
}

// VR: курок — укол ножом туда, куда направлено лезвие (если до противника дотянуться)
function vrStab(wm, now) {
  if (now < W.nextShot || !player.alive) return;
  W.nextShot = now + 0.45; W.shootT = 0.3;
  const origin = wm.group.localToWorld(wm.gripR.clone()), dir = V(0, 0, -1).transformDirection(wm.group.matrixWorld);
  audio.swing(false); haptic(xr.gunCtrl, 0.5, 30);
  W.stabT = 0.18;
  const res = resolveShot(origin, dir, 1.25, me);
  if (res.entity) meleeHit(res.entity, WEAPONS.knife.dmg, res.head, res.point, dir, origin);
  else if (res.normal) { fx.impact(res.point, res.normal, 'wall'); audio.knifeWall(); }
}

// нож со счётчиком: убийство им прибавляется к числу на клинке и запоминается
function statKill(weapon) {
  const k = userLoadout.knife; if (weapon !== 'knife' || !SKIN_BY_ID[k.skin]?.st) return;
  k.st = Math.min(999999, (k.st || 0) + 1); setStatCount(k.st); saveLoadout();
}
function onKill(killer, victim, weapon, head) {
  killer.kills = (killer.kills || 0) + 1;
  eco()?.onKill(killer, victim, weapon);   // деньги за убийство
  if (killer === me) { state.kills++; hud.setKD(state.kills, state.deaths); if (victim !== me) statKill(weapon); }
  hud.kill(killer.name, victim.name, weapon === 'pistol' && killer !== me && killer.cfg?.model ? wdef('pistol', killer.cfg) : weapon, head, killer === me || victim === me);
}

// урон по каждому противнику за жизнь — для экрана смерти
function addDmg(map, ent, d) {
  if (!ent || !(d > 0)) return;
  const k = ent.id ?? ent.name, r = map.get(k) || { d: 0, n: 0 };
  r.d += d; r.n++; map.set(k, r);
}
function die(info) {
  if (!player.alive) return;
  if (typeof info === 'string') info = { name: info };
  player.alive = false; state.deaths++; me.deaths = state.deaths;
  state.respawnT = 3; state.killerName = info.name; state.killer = info;
  audio.myDeath(!!info.head); hud.deathRed(true);   // в голову — death5 + «попадание в голову 2», иначе — обычный звук смерти
  hud.setKD(state.kills, state.deaths);
  W.reloadT = 0; mouseDown = false; vanim?.stop(); SV.warmT = 0.6;
  if (W.nade && nadeHand.primed) { camera.getWorldPosition(_v1); nades.throwMine(W.nade, 'lob', { from: _v1.clone(), pos: _v1.clone().setY(_v1.y - 0.3), vel: V(0, 0.5, 0) }); nadeHand.st = ''; }   // чека выдернута — граната падает под ноги
  drops.fromDead(me);
  bomb.onDeath(me, info);   // режим бомбы: уронить бомбу, прервать закладку
  // бот, убивший игрока, тоже получает счёт и деньги (в сетевом матче у других игроков — их собственные)
  if ((state.mode !== 'online' || bomb.net) && info.ent && info.ent !== me && info.ent.pos && info.weapon !== 'c4') { info.ent.kills = (info.ent.kills || 0) + 1; eco()?.onKill(info.ent, me, info.weapon); }
  // пистолет у каждого свой (у ботов — по команде): имя берём из модели убийцы, а не из своего снаряжения
  const w = info.weapon === 'pistol' && info.cfg?.model ? wdef('pistol', info.cfg) : WEAPONS[info.weapon];
  if (state.mode !== 'online' || bomb.net) hud.kill(info.name, me.name, info.weapon === 'pistol' ? w : info.weapon || '', !!info.head, true);
  const e = info.ent, k = e ? (e.id ?? e.name) : null;
  hud.deathPanel({
    name: info.name, head: !!info.head, hp: e && e !== me ? e.hp : null,
    weaponName: info.weapon === 'fall' ? 'Падение' : w ? (w.melee ? knifeName(info.cfg) : `${w.name} · ${w.cls}`) : '',
    dist: e?.pos && e !== me ? e.pos.distanceTo(player.pos) : null,
    given: k != null ? state.dmgGiven.get(k) : null, taken: k != null ? state.dmgTaken.get(k) : null,
  });
}

// p, yaw — где появиться (режим бомбы: на базе команды в начале раунда); без них — случайная точка подальше от врагов
function respawn(p0, yaw0) {
  SV.sync(null); pl = player;
  hud.deathPanel(null); hud.deathRed(false); state.killer = null; state.dmgGiven.clear(); state.dmgTaken.clear(); state.specStarted = false;
  const avoid = game.allEntities().filter(e => e !== me && e.alive).map(e => e.pos);
  const p = p0 || world.randomSpawn(avoid);
  player.spawn(p, yaw0 ?? Math.random() * Math.PI * 2);
  state.spawnTime = performance.now();
  W.reloadT = 0; vanim?.stop('reload');
  W.recP = W.recY = W.recTP = W.recTY = 0; W.fireT = -1; W.burstN = 0; W.driftX = W.driftY = 0;
  touch?.clearToggles();
  gone = {}; if (gear) { gear = null; syncLoadout(); if (!slots().includes(curId())) equipId(loadout.primary, true); }   // подобранное — только до гибели
  if (!me.inv) W.nades = DEF_NADES.slice();
  if (W.nade) equipId(loadout.primary, true);
  for (const w of WEAPON_ORDER) W.ammo[w] = WEAPONS[w].mag;
  hud.setHP(100); if (!special()) hud.setAmmo(W.ammo[curId()], WEAPONS[curId()].mag, false);
  if (state.vr) placeRig(p, yaw0 ?? rig.rotation.y);
  if (state.mode === 'online' && !bomb.net) net.send({ t: 'respawn', p: r3(p) });
}

// ================= Онлайн =================
// выстрел другого игрока или бота, которого ведёт другой игрок: трассеры, попадания в стены, вспышка, звук
function remoteShot(oa, ea, w, s, model, who) {
  const o = V().fromArray(oa), ear = listenerPose(), mine = !!who && who === SV.e;
  // след и, если пуля легла в стену/пол, — дырка, искры и пыль по настоящей нормали поверхности
  // (конец пули в игроке или в небе — без дырки и пыли: раньше они висели на телах и в воздухе)
  for (let i = 0; i + 2 < ea.length; i += 3) {
    const e = V().fromArray(ea, i); if (!mine) fx.tracer(o, e); nades.bullet(o, e);
    const dd = e.clone().sub(o), L = dd.length(); if (L < 0.05) continue; dd.divideScalar(L);
    const h = world.bvh ? world.raycast(o, dd, L + 0.1) : null;
    if (h && h.distance > L - 0.15) { const nn = h.face.normal.clone(); if (nn.dot(dd) > 0) nn.negate(); fx.impact(e, nn, 'wall'); fx.dust(e, nn); if (!i) audio.impact(e, ear); }
  }
  if (mine) { const L = []; for (let i = 0; i + 2 < ea.length; i += 3) L.push(V().fromArray(ea, i)); if (specShot(L)) return; }
  fx.muzzleFlash(o, V().fromArray(ea, 0).sub(o).normalize(), s);
  audio.shot(w, s, o, ear, model); if (ea.length > 2) audio.whiz(o, V().fromArray(ea), ear);
}
function setupNet() {
  net.on('ev', (m) => {
    const d = m.d, k = d && typeof d === 'object' ? d.k : '';
    if (k === 'wd' || k === 'wt') { if (state.mode === 'online' && state.running && remotes.has(m.id) && (!bomb.net || d.rk === bomb.rk)) drops.recv(d); return; }
    if (k === 'ng' || k === 'nx') { const r = remotes.get(m.id); if (r && state.mode === 'online' && state.running && (!bomb.net || d.rk === bomb.rk)) nades.recv(r, d); return; }
    if (state.netInfo?.mode === 'bomb') bombNet.recv(m.id, d);
  });
  net.on('join', (m) => { if (!remotes.has(m.p.id)) { addRemote(m.p); hud.message(`${m.p.name} вошёл в игру`, 2); } });
  net.on('leave', (m) => { const r = remotes.get(m.id); if (r) { hud.message(`${r.name} вышел`, 2); bombNet.onLeave(r); r.dispose(); remotes.delete(m.id); } });
  net.on('s', (m) => { const now = performance.now(); for (const a of m.p) { if (a[0] === net.id) continue; remotes.get(a[0])?.push(a.slice(1), now); } });
  net.on('loadout', (m) => { const r = remotes.get(m.id); if (r) { r.loadout = validLoadout(m.loadout); r.pistols = null; } });
  net.on('shot', (m) => {
    const r = remotes.get(m.id); if (!r) return;
    radar.shot(r); remoteShot(m.o, m.e, m.w, m.s, r.cfg?.model, r);
    r.flags |= 4;
  });
  net.on('dmg', (m) => {
    if (m.target === net.id) { const d = player.hp - m.hp; const att = remotes.get(m.by); if (att) addDmg(state.dmgTaken, att, Math.max(0, d)); player.hp = m.hp; state.lastDamage = performance.now(); hud.setHP(m.hp); hud.damage(d); if (m.hp > 0) audio.hurtBy(m.head); if (state.vr) { haptic(xr.gunCtrl, 0.8, 80); haptic(xr.offCtrl, 0.8, 80); } }
    else { const r = remotes.get(m.target); if (r) { r.hp = m.hp; r.avatar.hitReact(); } }
  });
  net.on('hp', (m) => { if (m.id === net.id) { player.hp = m.hp; hud.setHP(m.hp); } });
  net.on('kill', (m) => {
    const name = (id) => id === net.id ? me.name : remotes.get(id)?.name || '???';
    const killer = m.killer === net.id ? me : remotes.get(m.killer), victim = m.victim === net.id ? me : remotes.get(m.victim);
    if (killer && m.killer !== m.victim) { killer.kills = m.kills; if (killer === me) { state.kills = m.kills; hud.setKD(state.kills, state.deaths); statKill(m.w); } }
    if (victim) { victim.deaths = m.deaths; if (victim === me) { state.deaths = m.deaths - 1; die({ name: name(m.killer), ent: killer, weapon: m.w, cfg: killer?.cfg, head: m.head }); } else { victim.alive = false; victim.avatar.die(); } }
    hud.kill(name(m.killer), name(m.victim), m.w, m.head, m.killer === net.id || m.victim === net.id);
  });
  net.on('score', (m) => { const r = remotes.get(m.id); if (r) { r.kills = m.kills; r.deaths = m.deaths; } });
  net.on('respawn', (m) => { const r = remotes.get(m.id); if (r) { r.alive = true; r.hp = 100; r.avatar.respawn(); r.track.clear(); } });
  net.on('close', () => { if (state.picking) { cancelTeamPick(); toast('Соединение с сервером потеряно'); $('online-go').classList.add('hidden'); } if (state.mode === 'online' && state.running) { toast('Соединение с сервером потеряно'); leave(); } });
}
setupNet();

// в «Закладке бомбы» игрока не видно, пока он не вошёл в матч
function addRemote(p) { const r = new Remote(p); remotes.set(p.id, r); if (state.netInfo?.mode === 'bomb') bombNet.hide(r); }
async function connectOnline({ name, room, map, mode }) {
  if (state.running) leave();   // карта сменится — прежний матч на ней продолжать нельзя
  net.close(); clearRemotes(); bombNet.reset(); state.netInfo = null;
  const info = await net.connect({ name, room, map, mode, loadout: userLoadout });
  setupNet();
  state.netInfo = info;
  await selectMap(info.map);
  if (!state.mapReady) throw new Error('карта не загрузилась, нажмите «Повторить»');
  for (const p of info.players) if (!remotes.has(p.id)) addRemote(p);
  return info;
}
function clearRemotes() { for (const r of remotes.values()) r.dispose(); remotes.clear(); }

// ================= Запуск/пауза =================
const pickCam = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
// закладка бомбы: сначала экран выбора стороны, за ним видна карта
function pickTeam(vr, online) {
  const v = world.meta.pick;
  pickCam.position.fromArray(v.pos); pickCam.lookAt(...v.look);
  state.picking = true; $('menu').classList.add('hidden');
  if (!vr) touch?.enterFullscreen();
  openTeamPick({
    mapName: MAPS[state.mapId]?.name || '', me: settings.name || 'Вы', live: online,
    roster: online ? () => bombNet.roster() : (my) => botRoster(settings.bots ?? 5, my),
    onPick: (team) => { state.picking = false; startGame(online ? 'online' : 'bomb', vr, team); },
    onCancel: () => { state.picking = false; $('menu').classList.remove('hidden'); },
  });
}
// «Сменить команду» из паузы: своя команда или «Отмена» — просто назад в игру; сменить можно не чаще раза в 10 с
const TEAM_WAIT = 10;
function changeTeam() {
  if (!bomb.active || state.vr) return;
  const online = !!bomb.net, v = world.meta.pick, back = () => { state.picking = false; if (state.running) resume(false); };
  pickCam.position.fromArray(v.pos); pickCam.lookAt(...v.look);
  state.picking = true; $('menu').classList.add('hidden');
  openTeamPick({
    mapName: MAPS[state.mapId]?.name || '', me: settings.name || 'Вы', live: online, cur: () => me.team,
    roster: () => bomb.roster(),
    wait: () => Math.ceil(TEAM_WAIT - (performance.now() - (W.teamT || -1e9)) / 1000),
    onPick: (team) => { back(); if (team !== me.team && bomb.active) { W.teamT = performance.now(); bomb.changeTeam(team); } },
    onCancel: back,
  });
}
function startGame(mode, vr, team) {
  audio.ensure();
  if (!state.mapReady) { toast('Карта ещё загружается…'); return; }
  if (mode === 'online' && !net.connected) { toast('Сначала подключитесь к комнате'); return; }
  const netBomb = mode === 'online' && state.netInfo?.mode === 'bomb';
  if ((mode === 'bomb' || netBomb) && !world.meta?.sites) { toast('Для закладки бомбы нужна карта «Пески» или «Караван-сарай»'); return; }
  if ((mode === 'bomb' || netBomb) && !team) { pickTeam(vr, netBomb); return; }
  let xrPromise = null;
  if (vr) xrPromise = enterVR(); // строго в обработчике клика
  bomb.stop(); ffa.stop(); bomb = netBomb ? bombNet : bombLocal;
  state.mode = mode; state.running = true; state.paused = false; state.menuOpen = false;
  state.kills = 0; state.deaths = 0; me.kills = 0; me.deaths = 0;
  fx.clearDecals(); drops.clear(); nades.clear(); gear = null; gone = {}; W.sentLo = ''; W.nades = []; W.nadeL = null;
  for (const b of bots) b.dispose(); bots.length = 0;
  SV.clear(); pl = player; curModel().group.removeFromParent(); W.c4 = false; W.nade = null;
  touch?.setMode(netBomb ? 'bomb' : mode);
  if (mode === 'bots') {
    clearRemotes(); net.close();
    for (let i = 0; i < (settings.bots ?? 5); i++) bots.push(new Bot(game, i, settings.botDiff ?? 1));
  }
  if (mode === 'bomb') {
    // команды, раунды, деньги и бомба — в bomb.js (он же расставляет всех по базам и выдаёт оружие)
    clearRemotes(); net.close();
    bomb.start({ team, n: settings.bots ?? 5, diff: settings.botDiff ?? 1, vr });
  } else if (netBomb) {
    hud.setKD(0, 0); W.prevId = null;
    bomb.start({ team, vr });
  } else {
    respawn();
    hud.setKD(0, 0); hud.setHP(100);
    W.prevId = null; equipId(slots().includes(curId()) ? curId() : loadout.primary, true);
    if (mode === 'bots') ffa.start({ vr });   // деньги, пистолет и нож, остальное — в магазине
    W.prevId = null;
  }
  $('menu').classList.add('hidden'); $('pause-box').classList.add('hidden');
  hud.show(!vr);
  if (!vr) lockPointer();
  if (xrPromise) xrPromise.catch((err) => { toast('Не удалось войти в VR: ' + err.message); state.vr = false; hud.show(true); lockPointer(); });
}

function pause(fromXR) {
  state.paused = true; mouseDown = false; rightDown = false; openWheel(false);
  eco()?.closeBuy(true);
  app.syncSens?.();
  // во время матча выбора карты и режима нет: на телефоне экран гаснет, игра встаёт на паузу, и случайное касание меняло карту под игроками
  $('menu').classList.add('inmatch'); app.openTab('');
  $('menu').classList.remove('hidden'); $('pause-box').classList.remove('hidden');
  $('btn-resume-vr').classList.toggle('hidden', !state.xrSupported); $('btn-team').classList.toggle('hidden', !bomb.active || state.vr);
  hud.show(false);
  if (document.pointerLockElement) document.exitPointerLock();
  if (fromXR) toast('Вы вышли из VR. Нажмите «Вернуться в VR», чтобы продолжить.');
}
function resume(vr) {
  state.paused = false;
  $('menu').classList.add('hidden'); $('pause-box').classList.add('hidden');
  if (vr) { enterVR().catch((err) => { toast('VR: ' + err.message); pause(false); }); hud.show(false); }
  else { hud.show(true); lockPointer(); }
}
function leave() {
  if (state.picking) cancelTeamPick();
  $('menu').classList.remove('inmatch'); app.openTab(state.mode === 'online' ? 'online' : 'play');
  state.running = false; state.paused = false; hud.deathPanel(null);
  if (xr.session) xr.session.end();
  SV.clear(); pl = player;
  curModel().group.removeFromParent();
  bomb.stop(); ffa.stop(); bomb = bombLocal; W.c4 = false; W.nade = null; state.menuOpen = false; touch?.setMode(null);
  for (const b of bots) b.dispose(); bots.length = 0;
  clearRemotes(); drops.clear(); nades.clear(); gear = null; gone = {}; syncLoadout();
  if (state.mode === 'online') { net.close(); state.mapReady = state.mapId === world.id; $('online-go').classList.add('hidden'); $('net-status').textContent = ''; }
  state.mode = null;
  curModel().group.removeFromParent();
  flashlight.intensity = 0; laser.visible = laserDot.visible = false;
  $('pause-box').classList.add('hidden'); $('menu').classList.remove('hidden');
  hud.show(false);
  if (document.pointerLockElement) document.exitPointerLock();
  selectMap($('bots-map').value);
}

// ================= Игровой цикл =================
const look = new THREE.Euler(0, 0, 0, 'YXZ');
// real — длина кадра и на паузе: сетевой матч с бомбой в это время продолжается
function updateGame(dt, now, real = dt) {
  let id = curId(), w = WEAPONS[id], wm = curModel();
  let st = wm.stats;
  // --- ввод ---
  let inp;
  if (state.vr) {
    inp = readXRInput();
    // после смены оружия весь остаток кадра работает уже с новой моделью
    if (wheel.on && (!player.alive || state.menuOpen)) openWheel(false);
    if (inp.swap) { swapSlot(slots().indexOf(curId())); id = curId(); w = WEAPONS[id]; wm = curModel(); st = wm.stats; }
    if (inp.next) { cycleWeapon(1, true); id = curId(); w = WEAPONS[id]; wm = curModel(); st = wm.stats; }
    if (inp.reload) startReload();
    if (inp.light) toggleLight();
    // поворот
    if (settings.turn === 'snap') {
      if (Math.abs(inp.turn) > 0.7 && xr.snapReady) { turnRig(-Math.sign(inp.turn) * THREE.MathUtils.degToRad(settings.snapAngle)); xr.snapReady = false; }
      if (Math.abs(inp.turn) < 0.3) xr.snapReady = true;
    } else if (inp.turn) turnRig(-inp.turn * THREE.MathUtils.degToRad(settings.turnSpeed || 140) * dt);
  } else {
    inp = {
      mx: (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0), my: (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0),
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'), crouch: keys.has('ControlLeft') || keys.has('KeyC'), jump: keys.has('Space'),
      fire: (mouseDown && locked) || !!dbg.fire, ads: (rightDown && locked) || !!dbg.ads,
    };
    if (touch) {
      if (touch.mx || touch.my) { inp.mx = touch.mx; inp.my = touch.my; }
      inp.sprint ||= touch.sprint; inp.crouch ||= touch.crouch; inp.jump ||= touch.jump;
      inp.fire ||= touch.fire; inp.ads ||= touch.ads;
    }
  }
  // режим бомбы: раунды, закладка («огонь» с бомбой в руках) и разминирование («огонь» или E у бомбы); в заморозке и при закладке стоять на месте
  if (bomb.active) {
    if (!state.vr) inp.use = keys.has('KeyE');
    if (bomb.net) bomb.update(real, state.paused ? {} : inp); else bomb.update(state.paused ? 0 : dt, inp);
    if (bomb.frozen || bomb.lockMove) { inp.mx = inp.my = 0; inp.jump = false; inp.sprint = false; }
    if (bomb.frozen) inp.fire = false;
    if (!inp.fire) W.defOff = false; else if (bomb.act === 'defuse') W.defOff = true;   // разминируя, не стреляют — и потом тоже, пока кнопку не отпустят
    if (W.defOff) inp.fire = false;
    SV.sync(!state.vr && !player.alive && bomb.spec?.alive ? bomb.spec : null); pl = SV.e ? SV.p : player;
    id = curId(); w = WEAPONS[id]; wm = curModel(); st = wm.stats;   // оружие могло смениться (закладка, подбор, наблюдение)
    SV.step(state.paused ? 0 : dt); if (SV.e) hud.specAmmo(SV.ammo, SV.mag);
  }
  ffa.update();
  { // взять оружие с земли: E или касание плашки; пока закладывают или разминируют — нет
    const use = !state.vr && keys.has('KeyE'), was = curId();
    groundTick(state.paused ? 0 : dt, use && !W.lastUse && !(bomb.active && bomb.act)); W.lastUse = use;
    if (curId() !== was) { id = curId(); w = WEAPONS[id]; wm = curModel(); st = wm.stats; }
  }
  // --- движение ---
  const speedMul = st.mobility * (W.ads > 0.5 ? 0.6 : 1);
  if (player.alive) {
    if (state.vr) player.updateXR(dt, inp, rig, camera, speedMul);
    else player.updateDesktop(dt, inp, speedMul);
  }
  if (player.alive && player.pos.y < world.killY) {
    if (state.mode === 'online' && !bomb.net) { net.send({ t: 'fall' }); player.alive = false; state.respawnT = 3; state.killerName = 'гравитация'; audio.myDeath(false); hud.deathRed(true); }
    else die({ name: 'гравитация', weapon: 'fall' });
  }
  // --- смерть / возрождение ---
  if (!player.alive) {
    state.respawnT -= dt;
    if (bomb.active && !state.vr && !SV.e && state.respawnT > 0 && (SV.warmT -= dt) < 0) { SV.warmT = 0.25; SV.warm(bomb.specList()); }   // оружие союзников — заранее
    hud.deathTimer(bomb.active && !bomb.warmup ? 0 : Math.max(0, Math.ceil(state.respawnT)));
    if (!state.killer) { state.killer = { name: state.killerName, weapon: 'fall' }; hud.deathPanel({ name: state.killerName, weaponName: 'Падение' }); }
    // камера поворачивается к убийце (как в CS2)
    const ke = state.killer?.ent;
    if (ke && ke !== me && ke.pos && !state.vr) {
      const dx = ke.pos.x - player.pos.x, dz = ke.pos.z - player.pos.z, dy = ke.pos.y + 1.2 - (player.pos.y + 0.35);
      const ty = Math.atan2(-dx, -dz), tp = Math.atan2(dy, Math.hypot(dx, dz));
      let dyaw = ty - player.yaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      const a = 1 - Math.exp(-dt * 4);
      player.yaw += dyaw * a; player.pitch += (tp - player.pitch) * a;
    }
    if (state.respawnT <= 0) {
      // режим бомбы: ждём следующего раунда и смотрим за союзниками
      if (!bomb.active) { respawn(); if (ffa.active) { ffa.spawnMe(); id = curId(); w = WEAPONS[id]; wm = curModel(); st = wm.stats; } }
      else if (bomb.warmup) bomb.warmSpawn();
      else if (!state.specStarted) { state.specStarted = true; hud.deathPanel(null); hud.deathRed(false); }
    }
  } else if (!bomb.active && performance.now() - state.lastDamage > 5000 && player.hp < 100) {
    if (state.mode === 'online') { state.regenAcc += dt; if (state.regenAcc > 0.5) { state.regenAcc = 0; net.send({ t: 'regen', v: 6 }); } }
    else { player.hp = Math.min(100, player.hp + 12 * dt); hud.setHP(player.hp); }
  }
  // --- перезарядка ---
  if (W.reloadT > 0 && !dbg.freeze) { W.reloadT -= dt; if (W.reloadT <= 0) { W.ammo[id] = w.mag; hud.setAmmo(w.mag, w.mag, false); } }
  // --- прицеливание и стрельба ---
  // AWP: выстрел из прицела его не снимает. Навести заново нельзя, только пока передёргивается затвор после выстрела от бедра и пока винтовку достают
  const cyc = !state.vr && vanim?.playing === 'cycle' ? vanim.t * vanim.clip.dur : -1, bolting = id === 'sniper' && ((cyc > 0.07 && cyc < 1.2 && W.ads < 0.5) || (!state.vr && vanim?.playing === 'draw'));
  if (W.reloadQ && cyc < 0) { const q = W.reloadQ; W.reloadQ = null; if (q === id) startReload(); }
  const adsTarget = SV.e ? +(SV.ads && !bolting) : state.vr || id !== 'sniper' || bolting ? 0 : (inp.ads && player.alive && W.reloadT <= 0 ? 1 : 0);
  if (adsTarget) { W.inspectT = -1; vanim?.stop('inspect'); }
  W.ads += (adsTarget - W.ads) * (1 - Math.exp(-dt * 12 * (st.mobility + 0.1)));
  if (player.alive) {
    if (w.bomb) W.holdOff = inp.fire; else if (w.nade) { nadeHand.input(W.holdOff ? false : inp.fire, inp.ads); if (!inp.fire) W.holdOff = false; if (curId() !== id) { id = curId(); w = WEAPONS[id]; wm = curModel(); st = wm.stats; } } else if (!inp.fire) W.holdOff = false;   // заложил бомбу с зажатой кнопкой — оружие не стреляет, пока её не отпустят
    const pressed = state.vr ? inp.firePressed : (inp.fire && !W.lastTrigger);
    if (w.melee) {
      if (!state.vr) { if (inp.ads) fire(now, true); else if (inp.fire && !W.holdOff) fire(now, false); }
      else if (inp.firePressed) vrStab(wm, now);
      if (W.melee && now >= W.melee.at) { resolveMelee(W.melee.heavy); W.melee = null; }
    } else if (inp.fire && !W.holdOff) fire(now, false, pressed);   // любое оружие стреляет, пока кнопка зажата, — в своём темпе
    W.lastTrigger = inp.fire;
  }
  W.shootT = Math.max(0, W.shootT - dt);
  // в VR магазин и затвор двигает animateWeapon, на ПК — клипы перезарядки с руками
  wm.anim.reload = W.reloadT > 0 && (state.vr || !vanim) ? 1 - W.reloadT / W.reloadDur : 0;
  wm.anim.empty = SV.e ? SV.empty : !w.melee && !w.bomb && !w.nade && W.ammo[id] === 0;   // USP-S: после последнего патрона затвор на задержке
  animateWeapon(wm, dt);
  // --- камера и оружие ---
  W.kick *= Math.exp(-dt * 14); W.kickRot *= Math.exp(-dt * 12);
  updBrass(dt);
  // отдача камеры (видео 1): к цели узора камера подтягивается за ~0.035 с; когда стрельба кончилась (следующий выстрел
  // очереди уже не пришёл в срок), цель возвращается к нулю — не быстрее 0.26 рад/с (~217 px/с на экране, как в CF), у нуля плавно
  // (одиночный рывок уходит за ~0.35 с, после очереди прицел приходит обратно за ~1 с)
  if (now - W.lastShotT > W.recDelay) {
    const m = Math.hypot(W.recTP, W.recTY);
    if (m > 1e-7) { const nm = Math.max(0, m - Math.min(m / 0.14 + 0.0037, 0.26) * dt); W.recTP *= nm / m; W.recTY *= nm / m; }
  }
  const kr = 1 - Math.exp(-dt / 0.035);
  W.recP += (W.recTP - W.recP) * kr; W.recY += (W.recTY - W.recY) * kr;
  // в очереди оружие за первые ~7–10 выстрелов уходит вправо-вверх (в видео 21 и 33 px) и держится там, пока стреляют
  const burst = now - W.lastShotT < 0.12 ? Math.max(0, W.burstN - 1) : -1;
  const dxT = burst < 0 ? 0 : THREE.MathUtils.smoothstep(burst / 6.5, 0, 1) * W.fireK, dyT = burst < 0 ? 0 : (1 - Math.exp(-burst / 5)) * W.fireK;
  const kd = 1 - Math.exp(-dt / (burst < 0 ? 0.12 : 0.05));
  W.driftX += (dxT - W.driftX) * kd; W.driftY += (dyT - W.driftY) * kd;
  if (!state.vr) {
    syncDesktopCam();
    const zoom = 1 + ((wm.sightInfo.iron || wm.sightInfo.dot || isFullScope(wm) ? wm.zoom : 1.25) - 1) * W.ads;
    const fov = fitFov(settings.fov) / zoom;
    if (Math.abs(camera.fov - fov) > 0.01 || camera.far !== world.viewDist()) { camera.fov = fov; camera.far = world.viewDist(); camera.updateProjectionMatrix(); }
    // положение оружия: от бедра -> к прицелу
    W.bob += dt * (pl.onGround ? pl.moving * 9.5 : 0);   // фаза шага ножа
    if (wm.nade) { W.step += dt * (pl.onGround ? Math.min(1.25, pl.moving / RUN_AK) * 9.74 : 0); nadeHand.view(dbg.freeze ? 0 : dt); vmMotion(wm.group, dt); wm.group.visible = pl.alive; vanim?.pose(dt, pl.alive); hud.crosshair(5, false); }
    else if (wm.c4) {
      // бомба в руках (режим бомбы): поза в bomb.js, кисти на брикете — viewarms.poseC4
      bomb.poseView(wm, dt, { moving: pl.moving, bob: W.bob, alive: pl.alive, plantT: SV.e ? SV.plantT : null });
      vanim?.pose(dt, pl.alive);
      hud.crosshair(5, false);
    } else {
    // фаза шага огнестрела: в видео «восьмёрка» 0.645 с (два шага) на обычном беге с АК; быстрее бег — чаще шаги
    W.step += dt * (pl.onGround ? Math.min(1.25, pl.moving / RUN_AK) * 9.74 : 0);
    // АК: в покое дальше от лица (как в CounterFlame), перезарядка и осмотр — от прежней ближней базы; clipW плавно переводит между ними
    W.hb += ((wm.hipClip && vanim ? vanim.clipW : 0) - W.hb) * (1 - Math.exp(-dt * 14));
    const hb = wm.hipClip ? W.hb : 0;
    const hip = _v1.copy(wm.hip);
    if (hb > 0) hip.lerp(wm.hipClip, hb);
    const js = wm.hipClip ? hip.z / wm.hipClip.z : 1;   // сдвиги ниже подобраны в пикселях от ближней базы: дальше — во столько же раз больше
    // руки едут вместе с базой: плечи сдвигаются на столько же (в прицеле — как раньше)
    if (wm.hipClip) { wm.vmShift = (wm.vmShift || V()).subVectors(hip, wm.hipClip).multiplyScalar(1 - W.ads); wm.vmFar = (1 - hb) * (1 - W.ads); }
    wm.inner.updateMatrix();
    const sight = _v2.copy(wm.sight.position).applyMatrix4(wm.inner.matrix);
    const si = wm.sightInfo;
    const relief = si.iron ? 0.3 : si.dot ? 0.2 : Math.max(0.065, (si.r * wm.scale) / Math.tan(THREE.MathUtils.degToRad(9.5)));
    const adsPos = _v3.set(-sight.x, -sight.y, -relief - sight.z);
    const g = wm.group;
    g.position.lerpVectors(hip, adsPos, W.ads);
    g.scale.setScalar(1 + ((wm.vmScale || 1) - 1) * (1 - W.ads));   // у бедра — крупнее (как в видео), в прицеле — настоящий размер
    // нож — прежнее покачивание (левая рука для вида повторяет его); огнестрел качается как в видео — в vmMotion ниже
    const bobA = wm.melee ? (1 - W.ads * 0.9) * Math.min(1, pl.moving) : 0;
    wm.bobX = Math.sin(W.bob) * 0.012 * bobA; wm.bobY = Math.abs(Math.cos(W.bob)) * 0.012 * bobA;
    g.position.x += wm.bobX; g.position.y += wm.bobY;
    // взгляд вниз: оружие у бедра опускается и уходит чуть влево (в видео, где смотрят в пол, оно ниже и левее, чем при взгляде прямо)
    const dn = wm.melee ? 0 : THREE.MathUtils.clamp(-pl.pitch / 0.6, 0, 1) * (1 - W.ads);
    g.position.x -= 0.0070 * dn * js; g.position.y -= 0.0074 * dn * js; g.position.z += 0.0054 * dn * js;
    g.position.z += W.kick;
    // клип (доставание, перезарядка, осмотр): смещение и поворот оружия; руки ставятся ниже по IK
    const o = vanim ? vanim.step(dbg.freeze ? 0 : dt) : NO_POSE;
    // от бедра ствол чуть смотрит к прицелу — видно бок оружия (как во вьюмоделях шутеров)
    const hr0 = wm.hipRot || NO_ROT, hr = hb > 0 ? HR_B.map((_, i) => hr0[i] + (wm.hipRotClip[i] - hr0[i]) * hb) : hr0, ha = 1 - W.ads;   // наклон оружия у бедра (у пистолета — чтобы затвор не прятался за руками)
    g.rotation.set(W.kickRot + o[0] + hr[0] * ha, o[1] + ((vanim?.arms ? 0.035 : 0.075) + hr[1]) * ha + 0.0068 * dn, o[2] + (hr[2] - 0.03) * ha);
    if (vanim?.qOn) g.quaternion.premultiply(vanim.q);   // большие повороты клипа (осмотр USP-S) — кватернионом, вокруг осей камеры
    g.position.x += o[3]; g.position.y += o[4]; g.position.z += o[5];
    if (W.inspectT >= 0 && !vanim) {   // осмотр: повернуть боком, показать скин, вернуть
      W.inspectT += dt; const t = W.inspectT;
      const k = Math.sin(Math.min(1, t / 2.2) * Math.PI);
      g.rotation.y += 0.95 * k; g.rotation.z += 0.35 * k * Math.sin(t * 2.4); g.rotation.x += 0.15 * k;
      g.position.x -= 0.06 * k; g.position.y += 0.03 * k;
      if (t > 2.2) W.inspectT = -1;
    }
    // клип выстрела автомата у бедра (в прицеле — прежний толчок)
    if (W.fireT >= 0) {
      const a = W.fireK * (1 - W.ads), C = wm.vkind === 'usps' ? FIRE_USPS : wm.vkind === 'deagle' ? FIRE_DEAGLE : FIRE_CLIP;
      if (a > 0.001 && !wm.melee) fireClip(g, C, W.fireT, a);
      if (!dbg.freeze) W.fireT += dt;
      if (W.fireT > fireEnd(C)) W.fireT = -1;
    }
    if (!wm.melee) vmMotion(g, dt);
    if (wm.melee) {
      const o = animateKnife(wm, dt, true);
      if (wm.k.clicks) { wm.k.clicks = 0; if (pl.alive) audio.flip(true); }
      g.position.x += o.px; g.position.y += o.py; g.position.z += o.pz;
      if (o.q) g.quaternion.copy(o.q); else g.rotation.set(o.rx, o.ry, o.rz);
      // поворот кисти при осмотре — вокруг предплечья (от локтя справа снизу к кисти) и наклон
      if (o.roll) g.quaternion.premultiply(_qK.setFromAxisAngle(FOREARM, o.roll));
      if (o.tilt) g.quaternion.premultiply(_qK.setFromAxisAngle(_xK, o.tilt));
      if (o.twist) g.quaternion.premultiply(_qK.setFromAxisAngle(_zK, o.twist));
    }
    g.visible = pl.alive;
    vanim?.pose(dt, pl.alive);
    hud.crosshair(w.pellets > 1 ? THREE.MathUtils.lerp(st.spreadHip, st.spreadAds, W.ads) * innerHeight * 0.7 : 5, curId() === 'sniper' || (W.ads > 0.6 && !si.iron));   // у AWP без оптики прицела нет, как в CS;   // пули без разброса — прицел не расходится
    }
  } else {
    updateVRGun(dt, inp, wm);
    // руки: правая на рукояти, левая на цевье (хват двумя руками) или на своём контроллере
    vrBody.position.copy(camera.position);
    _e1.setFromQuaternion(camera.quaternion, 'YXZ'); vrBody.rotation.set(0, _e1.y, 0);
    vrBody.updateMatrixWorld(true);
    const armsOn = vrArmsOn();
    vanim?.pose(dt, armsOn && player.alive, armsOn ? { off: xr.offGrip, twoHand: W.twoHand } : null);
  }
  updateDot(wm); nadeFlames(wm, now);
  // --- фонарь и лазер ---
  const cfg = curCfg();
  if (cfg.side === 'flashlight' && W.light && wm.lightAnchor && player.alive) {
    wm.lightAnchor.getWorldPosition(flashlight.position); wm.lightTarget.getWorldPosition(flashlight.target.position);
    if (HANDS.mir && !state.vr) { mirrorPt(flashlight.position); mirrorPt(flashlight.target.position); }
    flashlight.intensity = 45;
  } else flashlight.intensity = 0;
  if (cfg.side === 'laser' && W.light && wm.laserOrigin && player.alive) {
    vmToWorld(wm.laserOrigin.getWorldPosition(_v1)); wm.group.getWorldQuaternion(_q1); if (HANDS.mir && !state.vr) mirrorQuat(_q1); _v2.set(0, 0, -1).applyQuaternion(_q1);
    const res = resolveShot(_v1, _v2, 120, me);
    laser.position.copy(_v1); laser.quaternion.copy(_q1); laser.scale.set(1, 1, res.dist);
    laserDot.position.copy(res.point).addScaledVector(_v2, -0.01); laserDot.scale.setScalar(0.012 + res.dist * 0.004);
    laser.visible = laserDot.visible = true;
  } else laser.visible = laserDot.visible = false;
  // --- другие ---
  for (const b of bots) { b.update(dt, now); if (!bomb.active || (bomb.phase !== 'freeze' && bomb.phase !== 'over')) nades.botThink(b, dt); }
  nades.update(state.mode === 'online' ? real : dt); blindTick(state.mode === 'online' ? real : dt);
  const pnow = performance.now();
  for (const r of remotes.values()) r.update(dt, pnow);
  stepSounds(dt);
  // --- сеть ---
  if (net.connected) {
    state.netT = (state.netT || 0) - real;   // и на паузе: иначе игрок у остальных «зависает» на бегу
    if (state.netT <= 0) {
      state.netT = Math.max(0, state.netT + 0.033);
      const flags = (player.alive ? 1 : 0) | (player.crouching ? 2 : 0) | (W.shootT > 0 ? 4 : 0) | (player.alive ? specFlags() : 0);   // остальное — тем, кто смотрит нашими глазами
      net.send({ t: 'st', s: [player.pos.x, player.pos.y, player.pos.z, player.yaw + W.recY, player.pitch + W.recP, W.nade ? WEAPON_ORDER.length + NADE_IDS.indexOf(W.nade) : W.idx, flags, pnow] });
    }
    hud.setPing(net.ping);
  } else hud.setPing(0);
  // --- счёт ---
  if (player.alive) W.sbOn = false;
  const showSb = (keys.has('Tab') || !!W.sbOn) && !state.vr;
  if (bomb.active) { if (showSb || hud._sbShown) bomb.board(showSb); }   // режим бомбы: по командам, с деньгами своих
  else if (showSb || hud._sbShown) hud.scoreboard(showSb, game.allEntities().map(e => ({ name: e.name, kills: e.kills || 0, deaths: e.deaths || 0, me: e === me })));
  hud._sbShown = showSb;
}

function turnRig(angle) {
  camera.getWorldPosition(_v1);
  rig.position.sub(_v1).applyAxisAngle(_v2.set(0, 1, 0), angle).add(_v1);
  rig.rotation.y += angle;
}

// VR: оружие в руке, хват двумя руками
const _base = new THREE.Quaternion(), _fwd = V(), _e1 = new THREE.Euler();
function updateVRGun(dt, inp, wm) {
  if (wm !== curModel()) return;   // устаревшая модель — не прикреплять обратно
  const g = wm.group;
  if (g.parent !== gunParent()) gunParent().add(g);
  g.visible = player.alive; g.scale.setScalar(1);
  if (wm.nade) return nadeHand.vr(dt, inp, wm);
  if (wm.c4) { g.position.set(0, -0.03, -0.07); g.rotation.set(-0.5, 0, 0); return; }   // бомба в руке контроллера
  // базовое положение в руке: рукоять модели — в ладони контроллера
  _base.setFromEuler(_e1.set(THREE.MathUtils.degToRad(settings.gunAngle), 0, 0));
  g.quaternion.copy(_base);
  g.position.copy(wm.gripR).applyQuaternion(g.quaternion).negate().add(_v1.set(0, -0.02, 0.05));
  if (wm.melee) {
    // нож в VR тоже раскрывается/крутится (но поворот кисти задаёт сам контроллер)
    animateKnife(wm, dt); wm.k.hold.rotation.x -= (wm.k.pose || KNIFE_POSE)[3];
    if (W.stabT > 0) { W.stabT -= dt; g.position.z -= Math.sin(Math.max(0, W.stabT) / 0.18 * Math.PI) * 0.12; }
    vrMelee(dt, wm, performance.now() / 1000); return;
  }
  twoHandGrip(inp, wm, g);
  g.position.z += W.kick; g.rotateX(W.kickRot);
  if (W.reloadT > 0) g.rotateZ(0.6);
}

// Хват двумя руками: оружие направлено от правой руки к левой (как настоящая винтовка).
// Включается сам, когда левая рука подносится к цевью, или кнопкой хвата рядом с ним;
// отпускается, когда левую руку убрали (или отпустили кнопку хвата).
const _gL = new THREE.Vector3(), _gH = new THREE.Vector3(), _gA = new THREE.Vector3(), _gU = new THREE.Vector3(), _gD = new THREE.Vector3(), _gW = new THREE.Vector3();
const _gM1 = new THREE.Matrix4(), _gM2 = new THREE.Matrix4(), _gQ = new THREE.Quaternion();
function twoHandGrip(inp, wm, g) {
  const ctrl = xr.gunCtrl, off = xr.offGrip;
  if (!ctrl || !off || !wm.fore || W.reloadT > 0 || !player.alive) { W.twoHand = false; return; }
  wm.inner.updateMatrix();
  _gA.copy(wm.fore.position).applyMatrix4(wm.inner.matrix).sub(wm.gripR);   // рукоять -> цевьё (в оружии)
  const foreLen = _gA.length();
  if (foreLen < 0.1) { W.twoHand = false; return; }   // пистолет: держится одной рукой
  _gA.divideScalar(foreLen);
  ctrl.updateMatrixWorld(true);
  off.getWorldPosition(_gL);
  _gH.set(0, -0.02, 0.05).applyMatrix4(ctrl.matrixWorld);                    // точка рукояти в ладони
  const dist = _gL.distanceTo(_gH);
  _gD.subVectors(_gL, _gH).divideScalar(dist || 1);
  // куда смотрит ствол при обычном хвате одной рукой
  ctrl.getWorldQuaternion(_gQ);
  const baseFwd = _gW.copy(_gA).applyQuaternion(_base).applyQuaternion(_gQ);
  const ahead = _gD.dot(baseFwd);
  if (!W.twoHand) {
    g.updateMatrixWorld(true);
    const dFore = wm.fore.getWorldPosition(_v2).distanceTo(_gL);
    if ((inp.grab && dFore < 0.25) || dFore < 0.12) { W.twoHand = true; W.twoAuto = !inp.grab; haptic(xr.offCtrl, 0.4, 30); }
  } else {
    if (inp.grab) W.twoAuto = false;
    const keep = inp.grab ? dist < foreLen + 0.4 : (Math.abs(dist - foreLen) < 0.2 && ahead > 0.5);
    if (!keep || (!inp.grab && !W.twoAuto)) { W.twoHand = false; W.twoAuto = false; }
  }
  if (!W.twoHand) return;
  // верх оружия — по верху контроллера правой руки
  _gU.set(0, 1, 0).applyQuaternion(_base).applyQuaternion(_gQ);
  _gU.addScaledVector(_gD, -_gU.dot(_gD)).normalize();
  const gu = _v3.set(0, 1, 0).addScaledVector(_gA, -_gA.y).normalize();
  _gM1.makeBasis(_gD, _gU, _v1.crossVectors(_gD, _gU));
  _gM2.makeBasis(_gA, gu, _v2.crossVectors(_gA, gu)).transpose();
  const qWorld = new THREE.Quaternion().setFromRotationMatrix(_gM1.multiply(_gM2));
  g.quaternion.copy(_gQ.invert()).multiply(qWorld);
  // рукоять остаётся в ладони
  const pW = _v1.copy(wm.gripR).applyQuaternion(qWorld).negate().add(_gH);
  g.position.copy(ctrl.worldToLocal(pW));
}


// ================= Арсенал (превью в меню) =================
const arsenal = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.01, 50), model: null, id: null, rotY: -0.6, rotX: 0.1, drag: null };
{
  const s = arsenal.scene;
  s.background = new THREE.Color(0x0d1014);
  s.environment = envMap;
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2, 3, 2);
  const rim = new THREE.DirectionalLight(0xff9a3c, 2.0); rim.position.set(-3, 1, -2);
  s.add(key, rim, new THREE.HemisphereLight(0xbcd0ff, 0x221a14, 0.8));
  const bg = document.createElement('canvas'); bg.width = 16; bg.height = 256; const bgc = bg.getContext('2d');
  const grd = bgc.createLinearGradient(0, 0, 0, 256); grd.addColorStop(0, '#1a2230'); grd.addColorStop(0.6, '#0f1319'); grd.addColorStop(1, '#090b0e');
  bgc.fillStyle = grd; bgc.fillRect(0, 0, 16, 256);
  s.background = new THREE.CanvasTexture(bg); s.background.colorSpace = THREE.SRGBColorSpace;
  arsenal.cam.position.set(0, 0.12, 1.6);
}
function previewWeapon(id) {
  if (!state.assetsReady) { state.arsenalWeapon = id; return; }
  if (arsenal.model) { arsenal.model.group.removeFromParent(); disposeWeapon(arsenal.model); }
  arsenal.id = id;
  if (WEAPONS[id].melee) arsenal.rotY = -Math.PI / 2 - 0.45;   // нож сразу показываем боком — видно рисунок
  arsenal.model = buildWeapon(id, userLoadout[id], { lite: true, hires: true, envMap });
  trimArt([...WEAPON_ORDER.map(w => userLoadout[w].skin), ...WEAPON_ORDER.map(w => loadout[w].skin)]);
  arsenal.pivot?.removeFromParent();
  arsenal.pivot = new THREE.Group(); arsenal.scene.add(arsenal.pivot);
  const g = arsenal.model.group;
  arsenal.pivot.add(g);
  const box = new THREE.Box3().setFromObject(g); const c = box.getCenter(V());
  g.position.sub(c);
  arsenal.len = Math.max(box.max.z - box.min.z, WEAPONS[id].melee ? 0.16 : 0.3);
}
canvas.addEventListener('pointerdown', (e) => { if (!state.running) { arsenal.drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); } });
canvas.addEventListener('pointermove', (e) => { if (arsenal.drag) { arsenal.rotY += (e.clientX - arsenal.drag.x) * 0.01; arsenal.rotX = THREE.MathUtils.clamp(arsenal.rotX + (e.clientY - arsenal.drag.y) * 0.006, -0.8, 0.8); arsenal.drag = { x: e.clientX, y: e.clientY }; } });
canvas.addEventListener('pointerup', () => { arsenal.drag = null; });

function renderArsenal(dt) {
  if (!state.assetsReady) { renderer.setClearColor(0x0d1014); renderer.clear(); return; }
  if (!arsenal.model) previewWeapon(state.arsenalWeapon || 'ak');
  const ch = arsenal.model.charm;
  arsenal.zoomT = Math.max(0, (arsenal.zoomT || 0) - dt); arsenal.zoom = THREE.MathUtils.damp(arsenal.zoom || 0, ch && arsenal.zoomT > 0 ? 1 : 0, 5, dt);
  if (!arsenal.drag) arsenal.rotY += dt * 0.35 * (1 - arsenal.zoom);
  arsenal.pivot.rotation.set(arsenal.rotX, arsenal.rotY, 0);
  // свободная от панелей область экрана
  const side = $('side').getBoundingClientRect(), panel = $('panel').getBoundingClientRect();
  let x0 = side.right, x1 = innerWidth;
  if (innerWidth > 760) { if (state.tab === 'arsenal') x1 = panel.left; else if (innerWidth - panel.right > 320) x0 = panel.right; }
  else { x0 = 0; x1 = innerWidth; }
  const cx = ((x0 + x1) / 2) / innerWidth * 2 - 1;
  const freeW = (x1 - x0) / innerWidth;
  const tanH = Math.tan(THREE.MathUtils.degToRad(arsenal.cam.fov / 2));
  const dist = Math.max(arsenal.len / (1.65 * Math.max(0.17, freeW) * tanH * arsenal.cam.aspect), arsenal.len * 0.55 / tanH) * (1 - arsenal.zoom * (1 - Math.min(1, 0.2 / arsenal.len)));
  arsenal.cam.position.set(0, dist * 0.12, dist); arsenal.cam.lookAt(0, 0, 0);
  const halfW = Math.tan(THREE.MathUtils.degToRad(arsenal.cam.fov / 2)) * dist * arsenal.cam.aspect;
  arsenal.pivot.position.set(cx * halfW, 0, 0);
  if (ch) {
    if (arsenal.zoom > 0.001) arsenal.pivot.position.addScaledVector(_v1.set(ch.mount[0], ch.mount[1] - 0.018, ch.mount[2]).add(arsenal.model.group.position).applyEuler(arsenal.pivot.rotation), -arsenal.zoom);
    arsenal.pivot.updateMatrixWorld(true); ch.update(dt, arsenal.model.group, null, false, 0);
    if (arsenal.kick) { arsenal.kick = false; ch.v2.set(0.75, 0, 0.3); ch.tv = 9; }
  }
  renderer.render(arsenal.scene, arsenal.cam);
}

// ================= Настройки =================
let lastEnvFlag = settings.envMap, lastScopeRes = settings.scopeRes, lastShadowOn = settings.shadows > 0;
function applyGraphics(key) {
  applyPixelRatio();
  const shadowOn = settings.shadows > 0;
  if (shadowOn !== lastShadowOn) {
    renderer.shadowMap.enabled = shadowOn; lastShadowOn = shadowOn;
    scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.needsUpdate = true); });
  }
  world.applyQuality(envMap);
  camera.far = world.viewDist(); camera.fov = fitFov(settings.fov); camera.updateProjectionMatrix();
  audio.setVolume(settings.volume);
  if (settings.envMap !== lastEnvFlag || settings.scopeRes !== lastScopeRes) { lastEnvFlag = settings.envMap; lastScopeRes = settings.scopeRes; rebuildWeapons(); }
  if (state.vr) renderer.xr.setFoveation(settings.foveation);
  if (key === 'leftHanded') assignHands();
  if (state.mapReady) world.swapVisual();   // другое качество карты — подменяем картинку на ходу
}
onSettingsChange(applyGraphics);

// ================= Загрузка =================
function setLoading(on, text) {
  $('load').classList.toggle('hidden', !on);
  if (text) $('load-txt').textContent = text;
}
setProgressHandler((f, l) => { $('load-bar').firstElementChild.style.width = Math.round(f * 100) + '%'; $('load-txt').textContent = `Загрузка… ${(l / 1048576).toFixed(1)} МБ`; });

// Почему кнопки неактивны — пишем прямо под ними (чтобы было понятно и в очках)
function goBlockReason(vr) {
  if (state.assetsError) return 'Модели не загрузились (' + state.assetsError + '). Нажмите «Повторить» слева или обновите страницу.';
  if (!state.assetsReady) return 'Загружаются оружие и персонажи…';
  if (state.mapError) return 'Карта не загрузилась (' + state.mapError + '). Нажмите «Повторить» или выберите другую карту.';
  if (!state.mapReady) return 'Загружается карта…';
  if (vr && !state.xrSupported) {
    if (!window.isSecureContext) return 'VR недоступен: сайт открыт не по HTTPS. Откройте https://aisulu100684-source.github.io/Arena-xr/';
    if (!navigator.xr) return IS_QUEST ? 'VR недоступен: браузер не дал доступ к WebXR. Откройте сайт в стандартном браузере Quest (не во встроенном окне приложения).' : 'VR: откройте сайт в браузере Meta Quest 3.';
    return IS_QUEST ? 'Браузер Quest сообщил, что VR недоступен. Закройте вкладку, откройте сайт заново и разрешите доступ к VR, если браузер спросит.' : 'VR-гарнитура не найдена. Откройте сайт в браузере Meta Quest 3.';
  }
  return '';
}
function updateGoButtons() {
  if (touch) document.querySelectorAll('.go[data-vr="0"]').forEach(b => { b.textContent = b.dataset.mode === 'bots' ? 'Играть' : 'Войти'; });
  document.querySelectorAll('.go').forEach(b => {
    const why = goBlockReason(b.dataset.vr === '1');
    b.disabled = !!why;
    b.title = why;
  });
  const why = goBlockReason(!touch && (IS_QUEST || state.xrSupported));
  document.querySelectorAll('.go-why').forEach(p => { p.textContent = why; });
}

let mapToken = 0;
async function selectMap(id) {
  const token = ++mapToken;
  state.mapReady = false; state.mapId = id; updateGoButtons();
  setLoading(true, 'Загрузка карты…');
  $('load-retry').classList.add('hidden');
  let err = null;
  // до 3 попыток: при сбое сети повторяем, а потом берём облегчённую версию карты
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await world.load(id, attempt >= 1 ? 0 : undefined);
      if (token !== mapToken) return;
      state.mapReady = true; err = null; autoReset();
      world.applyQuality(envMap);
      try { renderer.compile(scene, camera); } catch (e) { console.warn(e); }
      break;
    } catch (e) {
      err = e; console.error('map load', attempt, e);
      if (token !== mapToken) return;
      setLoading(true, 'Повторная загрузка карты…');
      await new Promise(r => setTimeout(r, 800 * (attempt + 1)));
      if (token !== mapToken) return;   // за время ожидания выбрали другую карту — её и оставляем
    }
  }
  if (token !== mapToken) return;
  state.mapError = err ? ((err.message || err.type) || String(err)) : '';
  if (err) {
    const msg = state.mapError;
    toast('Ошибка загрузки карты: ' + msg, 8000);
    setLoading(true, 'Карта не загрузилась: ' + msg);
    $('load-retry').classList.remove('hidden');
  } else setLoading(false);
  if (state.assetsError) { setLoading(true, 'Модели не загрузились: ' + state.assetsError); $('load-retry').classList.remove('hidden'); }
  updateGoButtons();
}
$('load-retry').onclick = () => { if (!state.assetsReady) location.reload(); else selectMap(state.mapId || $('bots-map').value); };

// ================= Главный цикл =================
const clock = new THREE.Clock();
let fpsN = 0, fpsT = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const now = performance.now() / 1000;
  skinTime.value += dt;
  touch?.setActive(state.running && !state.paused && !state.vr);
  fpsN++; fpsT += dt; if (fpsT >= 1) { hud.setFps(settings.showFps ? fpsN : 0); fpsN = 0; fpsT = 0; }
  if (state.running) {
    autoRes(now * 1000); viewer.inSun ||= (p) => world.inSun(p); viewer.shadows = settings.shadows > 0;
    camera.getWorldPosition(viewer.pos); viewer.lodDist = settings.shader >= 2 ? 18 : 9;
    // dbg.steps — автотесты: несколько шагов игры за кадр (медленный программный рендер)
    if (!state.paused || state.mode === 'online') for (let i = 0, n = dbg.steps || 1; i < n; i++) updateGame(state.paused ? 0 : dt, now, dt);
    fx.update(dt, viewer.pos); hud.update(dt); if (!state.vr && !state.paused) radar.update(dt);
    { const f = bomb.active && bomb.frozen && !state.vr && !state.picking; if (f !== W.frz) { W.frz = f; document.body.classList.toggle('frz', f); } }   // перед раундом цвета приглушены
    world.sky.position.copy(rig.position); world.followShadow(rig.position); world.cullDetails(rig.position, dbg.cam || camera);
    const wm = curModel();
    setScoped(pl.alive && isFullScope(wm) && W.ads > 0.85);
    if (wm.scope && pl.alive && !isFullScope(wm) && (state.vr || W.ads > 0.3)) {
      camera.getWorldPosition(_v1);
      updateScope(wm, renderer, scene, _v1, [wm.group, laser, laserDot, ...(hud.vr ? [hud.vr.head.mesh, hud.vr.vign] : [])], HANDS.mir && !state.vr);
    }
    if (renderer.xr.isPresenting) camera.layers.enable(VM_LAYER); else { camera.layers.disable(VM_LAYER); syncVM(); updateVmShade(dt); }
    updateCharm(wm, state.paused && state.mode !== 'online' ? 0 : dt);
    if (state.picking) { pickCam.aspect = innerWidth / innerHeight; pickCam.updateProjectionMatrix(); world.sky.position.copy(pickCam.position); world.cullDetails(pickCam.position, pickCam); renderer.render(scene, pickCam); }
    else if (dbg.cam) { renderer.render(scene, dbg.cam); if (dbg.vm) renderVM(); }  // отладочная камера автотестов
    else if (renderer.xr.isPresenting) renderer.render(scene, camera);   // в VR оружие в настоящих руках — обычный проход
    else if (settings.bloom) { ensureComposer(); bloomPass.enabled = true; composer.render(); }
    else { renderer.render(scene, camera); renderVM(); }
    if (!state.vr && me.inv && !state.paused) eco()?.drawShop(dt, renderer, envMap);
    if (bl.snap) { bl.snap = false; if (!state.vr) hud.flashShot(renderer.domElement); }
  } else {
    setScoped(false);
    if (state.picking) {
      pickCam.aspect = innerWidth / innerHeight; pickCam.updateProjectionMatrix();
      world.sky.position.copy(pickCam.position); world.cullDetails(pickCam.position, pickCam); renderer.render(scene, pickCam);
    } else renderArsenal(dt);
  }
});

// ================= Старт =================
const app = {
  editTouch: () => { if (touch) { touch.enterFullscreen(); touch.layout.open(); } },
  state, startGame, resume, leave, changeTeam, connectOnline, previewWeapon,
  selectMap: (id) => { if (!state.running) selectMap(id); },   // идёт матч — новую карту загрузит выход из него
  getLoadout: () => JSON.parse(JSON.stringify(userLoadout)), setLoadout,
  showSide: () => { arsenal.rotY = Math.PI / 2 - 0.35; arsenal.rotX = 0; arsenal.zoomT = 3.2; arsenal.kick = true; },   // выбрали брелок — показать его вблизи
};
initUI(app);
state.arsenalWeapon = 'ak';

(async () => {
  setLoading(true, 'Загрузка оружия и персонажей…');
  // проверка VR
  try { state.xrSupported = !!navigator.xr && await navigator.xr.isSessionSupported('immersive-vr'); } catch { state.xrSupported = false; }
  $('xr-status').textContent = touch && !state.xrSupported ? 'Режим телефона: сенсорное управление' : state.xrSupported ? 'VR-гарнитура доступна ✓' : (IS_QUEST ? 'Откройте сайт по HTTPS, чтобы включить VR' : 'Режим ПК (VR: откройте сайт в браузере Meta Quest 3)');
  if (!window.isSecureContext) $('xr-status').textContent += ' — для VR нужен HTTPS';
  try {
    await loadCoreAssets();
    state.assetsReady = true; state.assetsError = '';
    vanim = new ViewAnim(scene, camera, audio);
    vanim.toWorld = vmObjToWorld;
    vanim.setGloves(loadout.gloves);
    vanim.onEvent = (ev) => {
      // дробовик: патрон за патроном
      const id = curId();
      if (ev === 'eject') queueBrass(curModel(), id, true);   // AWP: гильза вылетает, когда затвор отведён
      if (ev === 'shell' && id === 'shotgun' && W.reloadT > 0) { W.ammo[id] = Math.min(WEAPONS[id].mag, W.ammo[id] + 1); hud.setAmmo(W.ammo[id], WEAPONS[id].mag, true); }
    };
    previewWeapon(state.arsenalWeapon);
  } catch (e) {
    console.error(e); state.assetsError = e.message || String(e);
    toast('Ошибка загрузки моделей: ' + state.assetsError, 8000);
    $('load-retry').classList.remove('hidden');
  }
  updateGoButtons();
  await selectMap($('bots-map').value);
  updateGoButtons();
})();

// для отладки и автотестов
window.__arena = { radar, get SV() { return SV; }, nadeHand, get nades() { return nades; }, drops, auto, autoRes, setModePistol, audio, get gun() { return curModel(); }, get bomb() { return bomb; }, bombNet, get ffa() { return ffa; }, touch, me, equipId, setHands, switchHands, get hands() { return HANDS; }, startReload, dbgVanim: () => vanim, get vmEnvK() { return vmEnvK; }, get dbgFreeze() { return dbg.freeze; }, set dbgFreeze(v) { dbg.freeze = v; }, arsenal, dbg, setLoadout, state, player, world, bots, remotes, W, camera, renderer, scene, game, settings, fire, swapSlot, slots, curId, curModel, net, touch, loadoutNow: () => JSON.parse(JSON.stringify(loadout)), vmCam };
