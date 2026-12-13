// Arena XR — главный модуль: рендер, игровой цикл, VR, ввод, режимы игры.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { settings, saveSettings, storeSettings, onSettingsChange, IS_QUEST, IS_MOBILE } from './settings.js?v=202612131638';
import { TouchControls } from './touch.js?v=202612131638';
import { loadCoreAssets, setProgressHandler } from './assets.js?v=202612131638';
import { World, MAPS } from './world.js?v=202612131638';
import { Player } from './player.js?v=202612131638';
import { WEAPONS, WEAPON_ORDER, applyPistol, buildWeapon, disposeWeapon, updateScope, updateDot, validLoadout, weaponStats, animateWeapon } from './weapons.js?v=202612131638';
import { knifeName, knifeDraw, knifeInspect, knifeAttack, animateKnife, ATTACK_TIME, HIT_AT, KNIFE_POSE } from './knife.js?v=202612131638';
import { skinTime } from './skins.js?v=202612131638';
import { ViewAnim } from './viewarms.js?v=202612131638';
import { Avatar, viewer } from './avatar.js?v=202612131638';
import { Bot } from './bots.js?v=202612131638';
import { FX, Audio } from './fx.js?v=202612131638';
import { HUD } from './hud.js?v=202612131638';
import { Net } from './net.js?v=202612131638';
import { initUI, toast } from './ui.js?v=202612131638';

const $ = (id) => document.getElementById(id);
const canvas = $('c');
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _v1 = V(), _v2 = V(), _v3 = V(), _q1 = new THREE.Quaternion(), _m1 = new THREE.Matrix4();

// ================= Рендер =================
const renderer = new THREE.WebGLRenderer({ canvas, antialias: settings.msaa, powerPreference: 'high-performance' });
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
  const f = THREE.MathUtils.lerp(fitFov(VM_FOV), camera.fov, W.ads);
  if (Math.abs(vmCam.fov - f) > 0.01) vmCam.fov = f;
  vmCam.updateProjectionMatrix(); vmCam.updateMatrixWorld();
}
// точка на оружии (мир) → где её видно на экране в системе мировой камеры (для трассеров и вспышки)
function vmToWorld(v) {
  if (state.vr) return v;
  camera.worldToLocal(v);
  const tc = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), k = tc / Math.tan(THREE.MathUtils.degToRad(vmCam.fov) / 2);
  v.x *= HANDS.mir ? -k : k;   // в левой руке оружие нарисовано зеркально — и точка с той же стороны
  v.y = v.y * k - HANDS.dy * v.z * tc;   // при смене руки слой оружия сдвинут вниз — точка вместе с ним
  return camera.localToWorld(v);
}
// ---------- смена руки (как «Сменить руку» в CS2, по умолчанию H) ----------
// В левой руке слой оружия и рук рисуется зеркально по вертикальной оси экрана: все анимации ножей и оружия,
// хват и движения правой руки повторяет левая. Логика, IK и клипы остаются «правыми» — отражается только картинка
// этого прохода (проекция vmCam по X и обход граней). То, что от оружия рисуется в мире (трассеры, вспышка, лазер,
// фонарь, выпавший магазин), отражаем отдельно. При смене оружие с руками уходит вниз за кадр и поднимается в другой руке.
const HANDS = { mir: false, to: false, t: -1, dy: 0 }, HAND_T = 0.36;
function setHands(left, instant) {
  if (instant) { HANDS.mir = HANDS.to = left; HANDS.t = -1; HANDS.dy = 0; return; }
  if (left === HANDS.to) return;
  HANDS.to = left;
  if (HANDS.t < 0) HANDS.t = 0;
  else if (HANDS.t > HAND_T / 2) HANDS.t = HAND_T - HANDS.t;   // уже поднималось — снова вниз с той же высоты
}
setHands(settings.vmHand === 'left', true);
onSettingsChange((key) => { if (key === 'vmHand' || key === '*') setHands(settings.vmHand === 'left', true); });   // из настроек — сразу
function switchHands() {
  if (state.vr) return;
  settings.vmHand = settings.vmHand === 'left' ? 'right' : 'left';
  storeSettings(); setHands(settings.vmHand === 'left', false);
  const el = document.getElementById('set-vmHand'); if (el) el.value = settings.vmHand === 'left' ? '1' : '0';
  audio.foley('cloth');
}
function stepHands(dt) {
  const ov = window.__handsT;   // отладка автотестов: фаза перехода
  if (ov != null) HANDS.t = ov; else if (HANDS.t >= 0) HANDS.t += dt;
  if (HANDS.t < 0) return;
  const h = HAND_T / 2;
  if (HANDS.t >= h) HANDS.mir = HANDS.to;   // внизу, за кадром, — уже в другой руке
  if (HANDS.t >= HAND_T) { HANDS.t = -1; HANDS.dy = 0; return; }
  const u = HANDS.t < h ? HANDS.t / h : 1 - (HANDS.t - h) / h;
  HANDS.dy = -1.25 * u * u * (3 - 2 * u);   // сдвиг всего слоя вниз (доли полуэкрана)
}
const _rs = renderer.state, _rsSetMat = _rs.setMaterial;
let vmFlipped = 0;   // 1 — проекция сдвинута, 2 — ещё и отражена (со светом)
function vmFlip(on) {
  if (on) {
    if (!HANDS.mir && !HANDS.dy) return;
    const e = vmCam.projectionMatrix.elements;
    // зеркало: x в клипе с обратным знаком; грани при этом обходятся в другую сторону — меняем и лицевую сторону
    if (HANDS.mir) { e[0] = -e[0]; e[4] = -e[4]; e[8] = -e[8]; e[12] = -e[12]; _rs.setMaterial = (m, cw) => _rsSetMat.call(_rs, m, !cw); flipLights(true); }
    if (HANDS.dy) { e[1] += HANDS.dy * e[3]; e[5] += HANDS.dy * e[7]; e[9] += HANDS.dy * e[11]; e[13] += HANDS.dy * e[15]; }
    vmCam.projectionMatrixInverse.copy(vmCam.projectionMatrix).invert();
    vmFlipped = HANDS.mir ? 2 : 1;
  } else if (vmFlipped) {
    if (vmFlipped === 2) flipLights(false);
    _rs.setMaterial = _rsSetMat; vmCam.updateProjectionMatrix(); vmFlipped = 0;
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
// в системе камеры (x, y, z) → (x, y, z·tv/tc) — на экране то же место и тот же размер; плюс зеркало и сдвиг смены руки
function vmObjToWorld(o, vel) {
  if (state.vr) return;
  const tc = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), tv = Math.tan(THREE.MathUtils.degToRad(vmCam.fov) / 2);
  camera.worldToLocal(o.position);
  o.position.z *= tv / tc;
  o.position.y -= HANDS.dy * o.position.z * tc;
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

function applyPixelRatio() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * settings.renderScale);
  renderer.setSize(innerWidth, innerHeight);
  composer?.setPixelRatio(Math.min(devicePixelRatio, 2) * settings.renderScale);
  composer?.setSize(innerWidth, innerHeight);
}
applyPixelRatio();
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  arsenal.cam.aspect = innerWidth / innerHeight; arsenal.cam.updateProjectionMatrix();
  applyPixelRatio();
});

// ================= Состояние =================
const state = {
  running: false, paused: false, mode: null, vr: false, tab: 'play', mapReady: false,
  kills: 0, deaths: 0, lastDamage: 0, respawnT: 0, killerName: '', killer: null, dmgGiven: new Map(), dmgTaken: new Map(), regenAcc: 0,
};
function loadLoadout() { try { return validLoadout(JSON.parse(localStorage.getItem('arenaxr.loadout') || 'null')); } catch { return validLoadout(null); } }
let loadout = loadLoadout();
applyPistol(loadout);
const bots = [];
const remotes = new Map();

// ================= Оружие игрока =================
let vanim = null;   // руки от первого лица и анимации оружия (создаётся после загрузки моделей)
const W = { reloadDur: 1, idx: 2, prevIdx: 0, inspectT: -1, melee: null, tipPrev: null, models: {}, ammo: {}, reloadT: 0, nextShot: 0, ads: 0, kick: 0, kickRot: 0, kickYaw: 0, jx: 0, jy: 0, jvx: 0, jvy: 0, light: true, shootT: 0, twoHand: false, bob: 0, step: 0, mvS: 0, hb: 0, airS: 0, air1: 0, airT: 0, swY: 0, swP: 0, lookY: null, lookP: null, triggerHeld: false, lastTrigger: false };
for (const w of WEAPON_ORDER) W.ammo[w] = WEAPONS[w].mag;
const curId = () => WEAPON_ORDER[W.idx];
const curCfg = () => loadout[curId()];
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
const FOREARM = new THREE.Vector3(-0.45, 0.4, -0.8).normalize(), _xK = new THREE.Vector3(1, 0, 0), _zK = new THREE.Vector3(0, 0, 1), _qK = new THREE.Quaternion();
// Движение оружия от первого лица (замерено по видео): на ходу оно уходит вправо-вниз и качается «восьмёркой»
// (вбок — раз за два шага, вверх-вниз — на каждый шаг), в прыжке приподнимается вправо-вверх, при повороте камеры
// отстаёт — сдвигается против поворота и пружинит обратно. Всё — малыми поворотами вокруг камеры: в видео ствол,
// коробка и левая кисть сдвигаются на экране одинаково. Углы взяты по кадру 2400x1080 (1 рад ≈ 1552 px).
// ---------- гильзы у камеры (как в видео: через ~0.07 с после выстрела из окна вправо-вверх, за край экрана за ~4 кадра) ----------
const BRASS = { geo: null, mat: null, live: [], pend: [] };
const _bq = new THREE.Quaternion(), _bv = new THREE.Vector3();
function queueBrass(wm, id) {
  if (state.vr || id === 'shotgun' || id === 'sniper') return;   // у дробовика и снайперки гильза выходит при передёргивании
  if (wm.ej === undefined) wm.ej = wm.group.getObjectByName('M_Ejection') || null;
  if (wm.ej) BRASS.pend.push({ t: 0.065, ej: wm.ej });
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
    let b = BRASS.live.find((x) => x.life <= 0);
    if (!b) { b = { m: new THREE.Mesh(BRASS.geo, BRASS.mat), v: new THREE.Vector3(), w: new THREE.Vector3(), life: 0 }; b.m.layers.set(VM_LAYER); b.m.frustumCulled = false; BRASS.live.push(b); }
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
  W.airT = player.onGround ? 0 : W.airT + dt;
  const air0 = !player.onGround && (player.vel.y > 0.5 || W.airT > 0.08);
  // ходьба: в видео смещение набирается за ~0.25 с (разгон игрока + сглаживание) и уходит за ~0.3 с после остановки
  W.mvS += (Math.min(1, player.moving / RUN_AK) * (air0 ? 0 : 1) - W.mvS) * k(14);
  // прыжок: в видео оружие уходит вверх-вправо за ~0.07 с после отрыва, а после приземления плавно (два звена по 0.17 с) возвращается за ~0.6 с
  if (air0) { W.air1 += (1 - W.air1) * k(15); W.airS += (1 - W.airS) * k(15); }
  else { W.air1 -= W.air1 * k(6); W.airS += (W.air1 - W.airS) * k(6); }
  // скорость поворота камеры → отставание; скачок больше 0.6 рад за кадр (возрождение, телепорт) не раскачивает
  let dy = player.yaw - (W.lookY ?? player.yaw);
  const dp = player.pitch - (W.lookP ?? player.pitch);
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  W.lookY = player.yaw; W.lookP = player.pitch;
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
  const yaw = (sy - 0.0277 * mv - 0.0097 * air - (0.00515 * c1 + 0.00193 * c2) * mv) * a;
  const pit = (sp - 0.0148 * mv + 0.0103 * air - (0.00064 * Math.cos(th - 0.35) + 0.00245 * c2) * mv) * a;
  _qM.setFromEuler(_eM.set(pit, yaw, 0, 'YXZ'));
  g.position.applyQuaternion(_qM); g.quaternion.premultiply(_qM);
}
// снайперка с встроенной оптикой на ПК/телефоне: прицел во весь экран, как в CS2
const isFullScope = (wm) => !state.vr && !!wm.scope && curId() === 'sniper';
let scopedNow = false;
function setScoped(on) { if (on !== scopedNow) { scopedNow = on; document.body.classList.toggle('scoped', on); } }
function curModel() {
  const id = curId();
  if (!W.models[id]) W.models[id] = buildWeapon(id, loadout[id], { envMap, scopeRes: settings.scopeRes });   // своё оружие всегда с отражениями: без них металл чёрный
  return W.models[id];
}
function rebuildWeapons() {
  for (const k of Object.keys(W.models)) { disposeWeapon(W.models[k]); delete W.models[k]; }
  if (state.running) equip(W.idx, true);
}
function gunParent() { return state.vr ? (xr.gunCtrl || camera) : camera; }
function equip(i, silent) {
  const prev = W.models[curId()];
  prev?.group.removeFromParent();
  const ni = (i + WEAPON_ORDER.length) % WEAPON_ORDER.length;
  if (ni !== W.idx) W.prevIdx = W.idx;
  W.idx = ni;
  const wm = curModel();
  // убрать из рук все остальные модели (на случай, если какая-то осталась прикреплена)
  for (const k of Object.keys(W.models)) if (W.models[k] !== wm) W.models[k].group.removeFromParent();
  gunParent().add(wm.group);
  wm.group.position.copy(wm.hip);
  W.reloadT = 0; W.nextShot = performance.now() / 1000 + 0.35; W.kick = 0.12; W.inspectT = -1; W.melee = null;
  wm.anim.fire = 9; wm.anim.reload = 0;
  if (vanim) {
    vanim.bind(wm); vanim.stop();
    // у клипа доставания может быть своя готовность (АК передёргивает затвор — стрелять можно, когда автомат почти в покое)
    if (!state.vr) { const d = vanim.play('draw'), r = vanim.clip?.ready; if (r) W.nextShot = Math.max(W.nextShot, performance.now() / 1000 + d * r); }
  }
  if (wm.melee) { knifeDraw(wm); if (!silent) setTimeout(() => audio.flip(), 120); }
  hud.setWeapon(curId(), curCfg(), W.idx); hud.setAmmo(W.ammo[curId()], WEAPONS[curId()].mag, false);
  if (state.vr) hud.attachGunAmmo(wm);
  if (!silent) audio.click(900, 0.15);
}
function setLoadout(lo) {
  loadout = validLoadout(lo);
  applyPistol(loadout); W.ammo.pistol = Math.min(W.ammo.pistol ?? WEAPONS.pistol.mag, WEAPONS.pistol.mag);
  try { localStorage.setItem('arenaxr.loadout', JSON.stringify(loadout)); } catch { }
  rebuildWeapons();
  vanim?.setGloves(loadout.gloves);
  if (net.connected) net.send({ t: 'loadout', loadout });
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
  inp.fire = btn(g, 0); inp.firePressed = edge('fire', inp.fire);
  inp.reload = edge('reload', btn(g, 4));
  inp.next = edge('next', btn(g, 5));
  const [gx] = axes(g);
  inp.turn = dz(gx);
  return inp;
}

// ================= Ввод ПК =================
const dbg = {}; const keys = new Set(); let mouseDown = false, rightDown = false, locked = false;
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  keys.add(e.code);
  if (!state.running || state.paused) return;
  if (e.code === 'Tab') { e.preventDefault(); }
  if (/^Digit[1-7]$/.test(e.code)) equip(+e.code.slice(5) - 1);
  if (e.code === 'KeyQ') equip(W.prevIdx);                 // быстрое переключение на предыдущее оружие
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
  if (e.button === 0) mouseDown = true;
  if (e.button === 2) rightDown = true;
});
addEventListener('mouseup', (e) => { if (e.button === 0) mouseDown = false; if (e.button === 2) rightDown = false; });
addEventListener('contextmenu', (e) => { if (state.running) e.preventDefault(); });
addEventListener('mousemove', (e) => {
  if (!locked || !state.running || state.paused || !player.alive) return;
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
  next: () => equip(W.idx + 1),
  inspect: () => inspect(),
  light: () => toggleLight(),
  hands: () => { if (state.running && !state.paused && player.alive) switchHands(); },
  pause: () => pause(false),
  equip: (i) => equip(i),
}) : null;
document.addEventListener('visibilitychange', () => { if (touch && document.hidden && state.running && !state.paused && !state.vr) pause(false); });
addEventListener('wheel', (e) => { if (state.running && !state.paused && locked) equip(W.idx + (e.deltaY > 0 ? 1 : -1)); });
function lockPointer() {
  if (touch) { touch.enterFullscreen(); return; } // на телефоне вместо захвата мыши — полный экран
  try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch { }
}
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  hud.clickToPlay(state.running && !locked && !state.paused && !state.vr);
  if (!locked && state.running && !state.paused && !state.vr) pause(false);
});

function toggleLight() { W.light = !W.light; audio.click(1500, 0.12, 0.02); }
// осмотр оружия (F): нож делает флипы, остальное оружие поворачивается боком
function inspect() {
  const wm = curModel();
  if (W.reloadT > 0 || !player.alive) return;
  if (wm.melee) { knifeInspect(wm); setTimeout(() => audio.flip(), 400); setTimeout(() => audio.flip(), 1100); }
  else if (!state.vr && vanim) vanim.play('inspect');
  else W.inspectT = 0;
}

// ================= Сущности =================
const me = {
  id: 'me', isMe: true, get name() { return settings.name || 'Вы'; }, get pos() { return player.pos; }, get alive() { return player.alive; },
  get moving() { return player.moving; }, kills: 0, deaths: 0,
  chest(out) { return out.set(player.pos.x, player.pos.y + player.eye - 0.45, player.pos.z); },
  hitTest(o, d, max) {
    if (!player.alive) return null;
    player.eyePos(_v3);
    const th = raySphereLocal(o, d, _v3, 0.17);
    let best = th !== null && th < max ? { dist: th, head: true } : null;
    const ray = new THREE.Ray(o, d);
    const a = _v1.set(player.pos.x, player.pos.y + 0.3, player.pos.z), b = _v2.set(player.pos.x, player.pos.y + player.eye - 0.22, player.pos.z);
    const pr = V(), pc = V();
    const dsq = ray.distanceSqToSegment(a, b, pr, pc);
    if (dsq < 0.3 * 0.3) { const t = pr.distanceTo(o) - Math.sqrt(0.09 - dsq); if (t >= 0 && t < max && (!best || t < best.dist)) best = { dist: t, head: false }; }
    return best;
  },
  takeDamage(dmg, attacker, head) {
    if (!player.alive || performance.now() - state.spawnTime < 1200) return false;
    addDmg(state.dmgTaken, attacker, Math.min(dmg, Math.max(0, player.hp)));
    player.hp -= dmg; state.lastDamage = performance.now();
    hud.setHP(player.hp); hud.damage(dmg); audio.hurt();
    if (state.vr) { haptic(xr.gunCtrl, 0.8, 80); haptic(xr.offCtrl, 0.8, 80); }
    if (player.hp <= 0) { die({ name: attacker?.name || '???', ent: attacker, weapon: attacker?.weaponId, cfg: attacker?.cfg, head }); return true; }
    return false;
  },
};
function raySphereLocal(o, d, c, r) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z, cc = ox * ox + oy * oy + oz * oz - r * r, h = b * b - cc;
  if (h < 0) return null; const t = -b - Math.sqrt(h); return t >= 0 ? t : null;
}

class Remote {
  constructor(p) {
    this.id = p.id; this.name = p.name; this.loadout = validLoadout(p.loadout); this.alive = p.alive; this.hp = p.hp;
    this.kills = p.kills || 0; this.deaths = p.deaths || 0;
    this.avatar = new Avatar(scene, { name: p.name, envMap: settings.envMap ? envMap : null });
    this.pos = V(); this.yaw = 0; this.pitch = 0; this.buf = []; this.moving = 0; this.flags = 1; this.w = 2;
    if (p.st) this.push(p.st, performance.now());
    if (!this.alive) this.avatar.die();
  }
  push(st, t) { this.buf.push({ t, x: st[0], y: st[1], z: st[2], yaw: st[3], pitch: st[4], w: st[5] | 0, f: st[6] | 0 }); if (this.buf.length > 30) this.buf.shift(); }
  update(dt, now) {
    const rt = now - 110; const b = this.buf;
    if (b.length) {
      let i = b.length - 1; while (i > 0 && b[i - 1].t > rt) i--;
      const s1 = b[i], s0 = b[Math.max(0, i - 1)];
      const k = s1.t === s0.t ? 1 : THREE.MathUtils.clamp((rt - s0.t) / (s1.t - s0.t), 0, 1);
      const nx = s0.x + (s1.x - s0.x) * k, ny = s0.y + (s1.y - s0.y) * k, nz = s0.z + (s1.z - s0.z) * k;
      const sp = Math.hypot(nx - this.pos.x, nz - this.pos.z) / Math.max(dt, 1e-3);
      this.moving += ((sp / 6) - this.moving) * Math.min(1, dt * 8);
      this.pos.set(nx, ny, nz);
      let dy = s1.yaw - s0.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      this.yaw = s0.yaw + dy * k; this.pitch = s0.pitch + (s1.pitch - s0.pitch) * k;
      this.w = s1.w; this.flags = s1.f;
    }
    const wid = WEAPON_ORDER[this.w] || 'ak';
    this.avatar.setWeapon(wid, this.loadout[wid]);
    this.avatar.update(dt, { pos: this.pos, yaw: this.yaw, pitch: this.pitch, moving: this.moving, shooting: !!(this.flags & 4), crouch: !!(this.flags & 2) });
  }
  chest(out) { return out.set(this.pos.x, this.pos.y + 1.15, this.pos.z); }
  hitTest(o, d, max) { return this.alive ? this.avatar.hitTest(o, d, max) : null; }
  dispose() { this.avatar.dispose(); }
}

const game = {
  scene, world, envMap,
  allEntities() { return [me, ...bots, ...remotes.values()]; },
  botFire(bot, origin, dir, err) {
    const n = bot.stats.pellets;
    const ends = [];
    bot.muzzle(_v2);
    for (let i = 0; i < n; i++) {
      const d = spreadDir(dir, err + (n > 1 ? WEAPONS.shotgun.spread[1] : 0));
      const res = resolveShot(origin, d, 250, bot);
      ends.push(res.point.clone());
      if (res.entity) {
        const dmg = falloff(bot.stats.dmg, res.dist, bot.stats.range) * (res.head ? bot.stats.head : 1);
        if (res.entity.isMe) { me.takeDamage(dmg, bot, res.head); fx.impact(res.point, d.clone().negate(), 'blood'); }
        else if (res.entity.isBot) { const killed = res.entity.takeDamage(dmg, bot, res.head); fx.impact(res.point, d.clone().negate(), 'blood'); if (killed) onKill(bot, res.entity, bot.weaponId, res.head); }
      } else if (res.normal) fx.impact(res.point, res.normal, 'wall');
    }
    for (const e of ends) fx.tracer(_v2, e);
    fx.muzzleFlash(_v2, dir, bot.stats.silenced);
    audio.shot(bot.weaponId, bot.stats.silenced, _v2.clone(), listenerPose());
  },
};

function listenerPose() { const p = V(), q = new THREE.Quaternion(); camera.getWorldPosition(p); camera.getWorldQuaternion(q); return { pos: p, quat: q }; }

function spreadDir(dir, amount) {
  if (amount <= 0) return dir.clone();
  const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * amount;
  const up = Math.abs(dir.y) > 0.9 ? _v3.set(1, 0, 0) : _v3.set(0, 1, 0);
  const right = V().crossVectors(dir, up).normalize(); const up2 = V().crossVectors(right, dir).normalize();
  return dir.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up2, Math.sin(a) * r).normalize();
}
function falloff(dmg, dist, range) { return dist <= range ? dmg : dmg * Math.max(0.45, 1 - (dist - range) / (range * 2)); }

function resolveShot(origin, dir, maxDist, shooter) {
  const wall = world.raycast(origin, dir, maxDist);
  const best = { dist: wall ? wall.distance : maxDist, normal: wall ? wall.face.normal.clone() : null, entity: null, head: false };
  if (best.normal && best.normal.dot(dir) > 0) best.normal.negate();
  for (const e of game.allEntities()) {
    if (e === shooter || !e.alive) continue;
    const h = e.hitTest(origin, dir, best.dist);
    if (h && h.dist < best.dist) { best.dist = h.dist; best.entity = e; best.head = h.head; best.normal = null; }
  }
  best.point = origin.clone().addScaledVector(dir, best.dist);
  return best;
}

// ================= Стрельба игрока =================
function startReload() {
  const id = curId();
  if (WEAPONS[id].melee || W.reloadT > 0 || W.ammo[id] >= WEAPONS[id].mag || !player.alive) return;
  const w = WEAPONS[id];
  let dur = w.reload;
  // на ПК — анимация с руками (у дробовика длина зависит от числа патронов); в VR — простой наклон
  const d = !state.vr && vanim ? vanim.play('reload', { empty: W.ammo[id] === 0, n: w.mag - W.ammo[id], dur }) : 0;
  if (d) dur = d; else audio.reload(dur);
  W.reloadT = W.reloadDur = dur;
  hud.setAmmo(W.ammo[id], w.mag, true);
}

function fire(now, heavy = false) {
  const id = curId(), w = WEAPONS[id], wm = curModel(), st = wm.stats;
  if (w.melee) return meleeAttack(now, heavy);
  // дробовик можно прервать выстрелом, если уже заряжен хоть один патрон
  if (W.reloadT > 0 && id === 'shotgun' && W.ammo[id] > 0 && now >= W.nextShot && player.alive) { W.reloadT = 0; vanim?.stop('reload'); hud.setAmmo(W.ammo[id], w.mag, false); }
  if (W.reloadT > 0 || now < W.nextShot || !player.alive) return;
  W.inspectT = -1; wm.anim.fire = 0; vanim?.stop('inspect');
  if (W.ammo[id] <= 0) { audio.empty(); W.nextShot = now + 0.25; startReload(); return; }
  W.ammo[id]--; W.nextShot = now + 60 / w.rpm; W.shootT = 0.35;
  hud.setAmmo(W.ammo[id], w.mag, false);
  // откуда и куда летит пуля
  const origin = V(), dir = V();
  vmToWorld(wm.muzzle.getWorldPosition(_v2));
  let spread;
  if (state.vr) {
    wm.sight.getWorldPosition(origin);
    wm.group.getWorldQuaternion(_q1); dir.set(0, 0, -1).applyQuaternion(_q1);
    spread = st.spreadAds * 1.4 + (W.twoHand ? 0 : st.spreadAds * 1.5);
  } else {
    camera.getWorldPosition(origin); camera.getWorldDirection(dir);
    spread = THREE.MathUtils.lerp(st.spreadHip, st.spreadAds, W.ads) * (1 + player.moving * 1.2) * (player.crouching ? 0.75 : 1) * (player.onGround ? 1 : 2);
    if (w.pellets > 1) spread = Math.max(spread, w.spread[1]);
  }
  const ends = []; let hitAny = false, headAny = false; const hits = new Map();
  for (let i = 0; i < w.pellets; i++) {
    const d = spreadDir(dir, spread);
    const res = resolveShot(origin, d, 300, me);
    ends.push(res.point);
    if (res.entity) {
      const dmg = falloff(st.dmg, res.dist, st.range) * (res.head ? w.head : 1);
      const h = hits.get(res.entity) || { dmg: 0, head: false, point: res.point }; h.dmg += dmg; h.head ||= res.head; hits.set(res.entity, h);
      fx.impact(res.point, d.clone().negate(), 'blood');
      hitAny = true; headAny ||= res.head;
    } else if (res.normal) fx.impact(res.point, res.normal, 'wall');
  }
  for (const [e, h] of hits) {
    if (state.mode === 'online') {
      if (e instanceof Remote) addDmg(state.dmgGiven, e, Math.min(h.dmg, Math.max(0, e.hp ?? h.dmg)));
      if (e instanceof Remote) net.send({ t: 'hit', target: e.id, dmg: Math.round(h.dmg * 10) / 10, head: h.head, w: id });
    } else if (e.isBot) {
      addDmg(state.dmgGiven, e, Math.min(h.dmg, Math.max(0, e.hp ?? h.dmg)));
      if (e.takeDamage(h.dmg, me, h.head)) onKill(me, e, id, h.head);
    }
    hud.showHitAt(h.point, scene);
  }
  if (hitAny) { hud.hit(headAny); audio.hit(headAny); }
  for (const e of ends) fx.tracer(_v2, e);
  wm.group.getWorldQuaternion(_q1); _v3.set(0, 0, -1).applyQuaternion(_q1);
  if (HANDS.mir && !state.vr) mirrorDir(_v3);
  fx.muzzleFlash(_v2, _v3, st.silenced);
  queueBrass(wm, id);
  audio.shot(id, st.silenced, null, null);
  if (net.connected) net.send({ t: 'shot', o: r3(_v2), e: ends.flatMap(r3), w: id, s: st.silenced });
  // отдача
  const crouchBipod = curCfg().under === 'bipod' && player.crouching ? 0.6 : 1;
  const rec = st.recoil * crouchBipod;
  if (state.vr) { W.kick += 0.02 * rec; W.kickRot += 0.05 * rec; haptic(xr.gunCtrl, Math.min(1, 0.3 + rec * 0.15), 30 + rec * 10); if (W.twoHand) haptic(xr.offCtrl, 0.3, 30); }
  else {
    player.pitch += rec * 0.011 * (W.ads > 0.5 ? 0.7 : 1); player.yaw += (Math.random() - 0.5) * rec * 0.006;
    // автоматы у бедра — как в видео: ствол не задирается и не бьёт назад, оружие резко дёргается влево и чуть вверх (пружина ниже);
    // в прицеле и у остального оружия — прежний толчок назад с подъёмом ствола
    const hipJ = w.auto ? 1 - W.ads : 0;
    W.kick += 0.018 * rec * (1 - hipJ); W.kickRot += 0.035 * rec * (1 - hipJ);
    W.jx -= 0.00665 * rec * hipJ; W.jy += 0.00135 * rec * hipJ;
  }
}
const r3 = (v) => [Math.round(v.x * 100) / 100, Math.round(v.y * 100) / 100, Math.round(v.z * 100) / 100];

// ---------- нож ----------
function meleeAttack(now, heavy) {
  const wm = curModel();
  if (now < W.nextShot || !player.alive) return;
  W.nextShot = now + (heavy ? ATTACK_TIME.heavy : ATTACK_TIME.light);
  W.shootT = 0.35;
  if (state.vr) return;
  knifeAttack(wm, heavy); audio.swing(heavy);
  W.melee = { at: now + (heavy ? HIT_AT.heavy : HIT_AT.light), heavy };
}
// удар по направлению взгляда: несколько лучей веером, чтобы взмах был «широким»
const _up = new THREE.Vector3(0, 1, 0);
function resolveMelee(heavy) {
  const w = WEAPONS.knife, origin = V(), dir = V();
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
  else if (wall) { fx.impact(wall.point, wall.normal, 'wall'); audio.click(2800, 0.15, 0.03); }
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
  if (state.mode === 'online') { if (e instanceof Remote) net.send({ t: 'hit', target: e.id, dmg: Math.round(dmg * 10) / 10, head, w: 'knife' }); }
  else if (e.isBot) { addDmg(state.dmgGiven, e, Math.min(dmg, Math.max(0, e.hp))); if (e.takeDamage(dmg, me, head)) onKill(me, e, 'knife', head); }
  fx.impact(point, dir.clone().negate(), 'blood');
  hud.showHitAt(point, scene); hud.hit(head || back); audio.stab();
  if (back && !state.vr) hud.message('Удар в спину!', 0.8);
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
    if (e === me || !e.alive) continue;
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
  else if (res.normal) { fx.impact(res.point, res.normal, 'wall'); audio.click(2800, 0.15, 0.03); }
}

function onKill(killer, victim, weapon, head) {
  killer.kills = (killer.kills || 0) + 1;
  if (killer === me) { state.kills++; hud.setKD(state.kills, state.deaths); hud.message(head ? 'Убийство в голову!' : 'Убийство', 1.2); }
  hud.kill(killer.name, victim.name, weapon, head, killer === me || victim === me);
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
  hud.setKD(state.kills, state.deaths);
  W.reloadT = 0; mouseDown = false; vanim?.stop();
  if (state.mode !== 'online') hud.kill(info.name, me.name, info.weapon || '', !!info.head, true);
  const e = info.ent, k = e ? (e.id ?? e.name) : null;
  const w = WEAPONS[info.weapon];
  hud.deathPanel({
    name: info.name, head: !!info.head, hp: e && e !== me ? e.hp : null,
    weaponName: info.weapon === 'fall' ? 'Падение' : w ? (w.melee ? knifeName(info.cfg) : `${w.name} · ${w.cls}`) : '',
    dist: e?.pos && e !== me ? e.pos.distanceTo(player.pos) : null,
    given: k != null ? state.dmgGiven.get(k) : null, taken: k != null ? state.dmgTaken.get(k) : null,
  });
}

function respawn() {
  hud.deathPanel(null); state.killer = null; state.dmgGiven.clear(); state.dmgTaken.clear();
  const avoid = game.allEntities().filter(e => e !== me && e.alive).map(e => e.pos);
  const p = world.randomSpawn(avoid);
  player.spawn(p, Math.random() * Math.PI * 2);
  state.spawnTime = performance.now();
  touch?.clearToggles();
  for (const w of WEAPON_ORDER) W.ammo[w] = WEAPONS[w].mag;
  hud.setHP(100); hud.setAmmo(W.ammo[curId()], WEAPONS[curId()].mag, false);
  if (state.vr) placeRig(p, rig.rotation.y);
  if (state.mode === 'online') net.send({ t: 'respawn', p: r3(p) });
}

// ================= Онлайн =================
function setupNet() {
  net.on('join', (m) => { if (!remotes.has(m.p.id)) { remotes.set(m.p.id, new Remote(m.p)); hud.message(`${m.p.name} вошёл в игру`, 2); } });
  net.on('leave', (m) => { const r = remotes.get(m.id); if (r) { hud.message(`${r.name} вышел`, 2); r.dispose(); remotes.delete(m.id); } });
  net.on('s', (m) => { const now = performance.now(); for (const a of m.p) { if (a[0] === net.id) continue; remotes.get(a[0])?.push(a.slice(1), now); } });
  net.on('loadout', (m) => { const r = remotes.get(m.id); if (r) r.loadout = validLoadout(m.loadout); });
  net.on('shot', (m) => {
    const r = remotes.get(m.id); if (!r) return;
    const o = V().fromArray(m.o);
    for (let i = 0; i + 2 < m.e.length; i += 3) { const e = V().fromArray(m.e, i); fx.tracer(o, e); fx.impact(e, o.clone().sub(e).normalize(), 'wall'); }
    fx.muzzleFlash(o, V().fromArray(m.e, 0).sub(o).normalize(), m.s);
    audio.shot(m.w, m.s, o, listenerPose());
    r.flags |= 4;
  });
  net.on('dmg', (m) => {
    if (m.target === net.id) { const d = player.hp - m.hp; const att = remotes.get(m.by); if (att) addDmg(state.dmgTaken, att, Math.max(0, d)); player.hp = m.hp; state.lastDamage = performance.now(); hud.setHP(m.hp); hud.damage(d); audio.hurt(); if (state.vr) { haptic(xr.gunCtrl, 0.8, 80); haptic(xr.offCtrl, 0.8, 80); } }
    else { const r = remotes.get(m.target); if (r) { r.hp = m.hp; r.avatar.hitReact(); } }
  });
  net.on('hp', (m) => { if (m.id === net.id) { player.hp = m.hp; hud.setHP(m.hp); } });
  net.on('kill', (m) => {
    const name = (id) => id === net.id ? me.name : remotes.get(id)?.name || '???';
    const killer = m.killer === net.id ? me : remotes.get(m.killer), victim = m.victim === net.id ? me : remotes.get(m.victim);
    if (killer && m.killer !== m.victim) { killer.kills = m.kills; if (killer === me) { state.kills = m.kills; hud.setKD(state.kills, state.deaths); hud.message(m.head ? 'Убийство в голову!' : 'Убийство', 1.2); } }
    if (victim) { victim.deaths = m.deaths; if (victim === me) { state.deaths = m.deaths - 1; die({ name: name(m.killer), ent: killer, weapon: m.w, cfg: killer?.cfg, head: m.head }); } else { victim.alive = false; victim.avatar.die(); } }
    hud.kill(name(m.killer), name(m.victim), m.w, m.head, m.killer === net.id || m.victim === net.id);
  });
  net.on('score', (m) => { const r = remotes.get(m.id); if (r) { r.kills = m.kills; r.deaths = m.deaths; } });
  net.on('respawn', (m) => { const r = remotes.get(m.id); if (r) { r.alive = true; r.hp = 100; r.avatar.respawn(); r.buf.length = 0; } });
  net.on('close', () => { if (state.mode === 'online' && state.running) { toast('Соединение с сервером потеряно'); leave(); } });
}
setupNet();

async function connectOnline({ name, room, map }) {
  net.close(); clearRemotes();
  const info = await net.connect({ name, room, map, loadout });
  setupNet();
  state.netInfo = info;
  await selectMap(info.map);
  if (!state.mapReady) throw new Error('карта не загрузилась, нажмите «Повторить»');
  for (const p of info.players) remotes.set(p.id, new Remote(p));
  return info;
}
function clearRemotes() { for (const r of remotes.values()) r.dispose(); remotes.clear(); }

// ================= Запуск/пауза =================
function startGame(mode, vr) {
  audio.ensure();
  if (!state.mapReady) { toast('Карта ещё загружается…'); return; }
  if (mode === 'online' && !net.connected) { toast('Сначала подключитесь к комнате'); return; }
  let xrPromise = null;
  if (vr) xrPromise = enterVR(); // строго в обработчике клика
  state.mode = mode; state.running = true; state.paused = false;
  state.kills = 0; state.deaths = 0; me.kills = 0; me.deaths = 0;
  fx.clearDecals();
  for (const b of bots) b.dispose(); bots.length = 0;
  if (mode === 'bots') {
    clearRemotes(); net.close();
    for (let i = 0; i < (settings.bots ?? 5); i++) bots.push(new Bot(game, i, settings.botDiff ?? 1));
  }
  respawn();
  hud.setKD(0, 0); hud.setHP(100);
  equip(W.idx, true);
  $('menu').classList.add('hidden'); $('pause-box').classList.add('hidden');
  hud.show(!vr);
  hud.message(mode === 'bots' ? 'Уничтожьте ботов!' : 'Онлайн-матч: каждый сам за себя', 2.5);
  if (!vr) lockPointer();
  if (xrPromise) xrPromise.catch((err) => { toast('Не удалось войти в VR: ' + err.message); state.vr = false; hud.show(true); lockPointer(); });
}

function pause(fromXR) {
  state.paused = true; mouseDown = false; rightDown = false;
  app.syncSens?.();
  $('menu').classList.remove('hidden'); $('pause-box').classList.remove('hidden');
  $('btn-resume-vr').classList.toggle('hidden', !state.xrSupported);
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
  state.running = false; state.paused = false; hud.deathPanel(null);
  if (xr.session) xr.session.end();
  for (const b of bots) b.dispose(); bots.length = 0;
  clearRemotes();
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
function updateGame(dt, now) {
  let id = curId(), w = WEAPONS[id], wm = curModel();
  let st = wm.stats;
  // --- ввод ---
  let inp;
  if (state.vr) {
    inp = readXRInput();
    // после смены оружия весь остаток кадра работает уже с новой моделью
    if (inp.next) { equip(W.idx + 1); id = curId(); w = WEAPONS[id]; wm = curModel(); st = wm.stats; }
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
  // --- движение ---
  const speedMul = st.mobility * (W.ads > 0.5 ? 0.6 : 1);
  if (player.alive) {
    if (state.vr) player.updateXR(dt, inp, rig, camera, speedMul);
    else player.updateDesktop(dt, inp, speedMul);
  }
  if (player.alive && player.pos.y < world.killY) {
    if (state.mode === 'online') { net.send({ t: 'fall' }); player.alive = false; state.respawnT = 3; state.killerName = 'гравитация'; }
    else die('гравитация');
  }
  // --- смерть / возрождение ---
  if (!player.alive) {
    state.respawnT -= dt;
    hud.deathTimer(Math.max(0, Math.ceil(state.respawnT)));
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
    if (state.respawnT <= 0) respawn();
  } else if (performance.now() - state.lastDamage > 5000 && player.hp < 100) {
    if (state.mode === 'online') { state.regenAcc += dt; if (state.regenAcc > 0.5) { state.regenAcc = 0; net.send({ t: 'regen', v: 6 }); } }
    else { player.hp = Math.min(100, player.hp + 12 * dt); hud.setHP(player.hp); }
  }
  // --- перезарядка ---
  if (W.reloadT > 0 && !dbg.freeze) { W.reloadT -= dt; if (W.reloadT <= 0) { W.ammo[id] = w.mag; hud.setAmmo(w.mag, w.mag, false); } }
  // --- прицеливание и стрельба ---
  const adsTarget = state.vr || w.melee ? 0 : (inp.ads && player.alive && W.reloadT <= 0 ? 1 : 0);
  if (adsTarget) { W.inspectT = -1; vanim?.stop('inspect'); }
  W.ads += (adsTarget - W.ads) * (1 - Math.exp(-dt * 12 * (st.mobility + 0.1)));
  if (player.alive) {
    const pressed = state.vr ? inp.firePressed : (inp.fire && !W.lastTrigger);
    if (w.melee) {
      if (!state.vr) { if (inp.ads) fire(now, true); else if (inp.fire) fire(now, false); }
      else if (inp.firePressed) vrStab(wm, now);
      if (W.melee && now >= W.melee.at) { resolveMelee(W.melee.heavy); W.melee = null; }
    } else if (inp.fire && (w.auto || pressed)) fire(now);
    W.lastTrigger = inp.fire;
  }
  W.shootT = Math.max(0, W.shootT - dt);
  // в VR магазин и затвор двигает animateWeapon, на ПК — клипы перезарядки с руками
  wm.anim.reload = W.reloadT > 0 && (state.vr || !vanim) ? 1 - W.reloadT / W.reloadDur : 0;
  animateWeapon(wm, dt);
  // --- камера и оружие ---
  W.kick *= Math.exp(-dt * 14); W.kickRot *= Math.exp(-dt * 12);
  updBrass(dt);
  // рывок от выстрела: пружина ω≈34 рад/с, ζ≈0.5 — в видео возврат за ~0.07 с с лёгким перелётом вправо
  for (let n = Math.min(30, Math.ceil(dt / 0.008)), h = dt / Math.max(1, n), i = 0; i < n; i++) {
    W.jvx += (-1129 * W.jx - 33.6 * W.jvx) * h; W.jx += W.jvx * h;
    W.jvy += (-1129 * W.jy - 33.6 * W.jvy) * h; W.jy += W.jvy * h;
  }
  if (!state.vr) {
    const eyeY = player.alive ? player.eye : THREE.MathUtils.lerp(player.eye, 0.35, 0.9);
    rig.position.copy(player.pos); camera.position.set(0, eyeY, 0);
    camera.rotation.set(player.pitch, player.yaw, player.alive ? 0 : 0.5, 'YXZ');
    const zoom = 1 + ((wm.sightInfo.iron || wm.sightInfo.dot || isFullScope(wm) ? wm.zoom : 1.25) - 1) * W.ads;
    const fov = fitFov(settings.fov) / zoom;
    if (Math.abs(camera.fov - fov) > 0.01 || camera.far !== settings.drawDist) { camera.fov = fov; camera.far = settings.drawDist; camera.updateProjectionMatrix(); }
    // положение оружия: от бедра -> к прицелу
    W.bob += dt * (player.onGround ? player.moving * 9.5 : 0);   // фаза шага ножа
    // фаза шага огнестрела: в видео «восьмёрка» 0.645 с (два шага) на обычном беге с АК; быстрее бег — чаще шаги
    W.step += dt * (player.onGround ? Math.min(1.25, player.moving / RUN_AK) * 9.74 : 0);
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
    const bobA = wm.melee ? (1 - W.ads * 0.9) * Math.min(1, player.moving) : 0;
    wm.bobX = Math.sin(W.bob) * 0.012 * bobA; wm.bobY = Math.abs(Math.cos(W.bob)) * 0.012 * bobA;
    g.position.x += wm.bobX; g.position.y += wm.bobY;
    // взгляд вниз: оружие у бедра опускается и уходит чуть влево (в видео, где смотрят в пол, оно ниже и левее, чем при взгляде прямо)
    const dn = wm.melee ? 0 : THREE.MathUtils.clamp(-player.pitch / 0.6, 0, 1) * (1 - W.ads);
    g.position.x -= 0.0070 * dn * js; g.position.y -= 0.0074 * dn * js; g.position.z += 0.0054 * dn * js;
    g.position.z += W.kick; g.position.x += W.jx * js; g.position.y += W.jy * js;
    // клип (доставание, перезарядка, осмотр): смещение и поворот оружия; руки ставятся ниже по IK
    const o = vanim ? vanim.step(dbg.freeze ? 0 : dt) : NO_POSE;
    // от бедра ствол чуть смотрит к прицелу — видно бок оружия (как во вьюмоделях шутеров)
    const hr0 = wm.hipRot || NO_ROT, hr = hb > 0 ? HR_B.map((_, i) => hr0[i] + (wm.hipRotClip[i] - hr0[i]) * hb) : hr0, ha = 1 - W.ads;   // наклон оружия у бедра (у пистолета — чтобы затвор не прятался за руками)
    g.rotation.set(W.kickRot + o[0] + hr[0] * ha, o[1] + ((vanim?.arms ? 0.035 : 0.075) + hr[1]) * ha + 0.0068 * dn, o[2] + (hr[2] - 0.03) * ha);
    g.position.x += o[3]; g.position.y += o[4]; g.position.z += o[5];
    if (W.inspectT >= 0 && !vanim) {   // осмотр: повернуть боком, показать скин, вернуть
      W.inspectT += dt; const t = W.inspectT;
      const k = Math.sin(Math.min(1, t / 2.2) * Math.PI);
      g.rotation.y += 0.95 * k; g.rotation.z += 0.35 * k * Math.sin(t * 2.4); g.rotation.x += 0.15 * k;
      g.position.x -= 0.06 * k; g.position.y += 0.03 * k;
      if (t > 2.2) W.inspectT = -1;
    }
    if (!wm.melee) vmMotion(g, dt);
    if (wm.melee) {
      const o = animateKnife(wm, dt);
      g.position.x += o.px; g.position.y += o.py; g.position.z += o.pz;
      if (o.q) g.quaternion.copy(o.q); else g.rotation.set(o.rx, o.ry, o.rz);
      // поворот кисти при осмотре — вокруг предплечья (от локтя справа снизу к кисти) и наклон
      if (o.roll) g.quaternion.premultiply(_qK.setFromAxisAngle(FOREARM, o.roll));
      if (o.tilt) g.quaternion.premultiply(_qK.setFromAxisAngle(_xK, o.tilt));
      if (o.twist) g.quaternion.premultiply(_qK.setFromAxisAngle(_zK, o.twist));
    }
    g.visible = player.alive;
    vanim?.pose(dt, player.alive);
    hud.crosshair(THREE.MathUtils.lerp(st.spreadHip, st.spreadAds, W.ads) * (1 + player.moving) * innerHeight * 0.7, W.ads > 0.6 && !si.iron);
  } else {
    updateVRGun(dt, inp, wm);
    // руки: правая на рукояти, левая на цевье (хват двумя руками) или на своём контроллере
    vrBody.position.copy(camera.position);
    _e1.setFromQuaternion(camera.quaternion, 'YXZ'); vrBody.rotation.set(0, _e1.y, 0);
    vrBody.updateMatrixWorld(true);
    const armsOn = vrArmsOn();
    vanim?.pose(dt, armsOn && player.alive, armsOn ? { off: xr.offGrip, twoHand: W.twoHand } : null);
  }
  updateDot(wm);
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
  for (const b of bots) b.update(dt, now);
  const pnow = performance.now();
  for (const r of remotes.values()) r.update(dt, pnow);
  // --- сеть ---
  if (net.connected) {
    state.netT = (state.netT || 0) - dt;
    if (state.netT <= 0) {
      state.netT = 0.05;
      const flags = (player.alive ? 1 : 0) | (player.crouching ? 2 : 0) | (W.shootT > 0 ? 4 : 0);
      net.send({ t: 'st', s: [player.pos.x, player.pos.y, player.pos.z, player.yaw, player.pitch, W.idx, flags] });
    }
    hud.setPing(net.ping);
  } else hud.setPing(0);
  // --- счёт ---
  const showSb = keys.has('Tab') && !state.vr;
  if (showSb || hud._sbShown) hud.scoreboard(showSb, game.allEntities().map(e => ({ name: e.name, kills: e.kills || 0, deaths: e.deaths || 0, me: e === me })));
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
  arsenal.model = buildWeapon(id, loadout[id], { lite: true, envMap });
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
  if (!arsenal.drag) arsenal.rotY += dt * 0.35;
  arsenal.pivot.rotation.set(arsenal.rotX, arsenal.rotY, 0);
  // свободная от панелей область экрана
  const side = $('side').getBoundingClientRect(), panel = $('panel').getBoundingClientRect();
  let x0 = side.right, x1 = innerWidth;
  if (innerWidth > 760) { if (state.tab === 'arsenal') x1 = panel.left; else if (innerWidth - panel.right > 320) x0 = panel.right; }
  else { x0 = 0; x1 = innerWidth; }
  const cx = ((x0 + x1) / 2) / innerWidth * 2 - 1;
  const freeW = (x1 - x0) / innerWidth;
  const tanH = Math.tan(THREE.MathUtils.degToRad(arsenal.cam.fov / 2));
  const dist = Math.max(arsenal.len / (1.15 * Math.max(0.3, freeW) * tanH * arsenal.cam.aspect), arsenal.len * 0.55 / tanH);
  arsenal.cam.position.set(0, dist * 0.12, dist); arsenal.cam.lookAt(0, 0, 0);
  const halfW = Math.tan(THREE.MathUtils.degToRad(arsenal.cam.fov / 2)) * dist * arsenal.cam.aspect;
  arsenal.pivot.position.set(cx * halfW, 0, 0);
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
  camera.far = settings.drawDist; camera.fov = fitFov(settings.fov); camera.updateProjectionMatrix();
  audio.setVolume(settings.volume);
  if (settings.envMap !== lastEnvFlag || settings.scopeRes !== lastScopeRes) { lastEnvFlag = settings.envMap; lastScopeRes = settings.scopeRes; rebuildWeapons(); }
  if (state.vr) renderer.xr.setFoveation(settings.foveation);
  if (key === 'leftHanded') assignHands();
  if (key === 'textures' && !state.running) { state.mapReady = false; selectMap(state.mapId || 'sponza'); }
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
      state.mapReady = true; err = null;
      world.applyQuality(envMap);
      try { renderer.compile(scene, camera); } catch (e) { console.warn(e); }
      break;
    } catch (e) {
      err = e; console.error('map load', attempt, e);
      if (token !== mapToken) return;
      setLoading(true, 'Повторная загрузка карты…');
      await new Promise(r => setTimeout(r, 800 * (attempt + 1)));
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
    camera.getWorldPosition(viewer.pos); viewer.lodDist = settings.shader >= 2 ? 18 : 9;
    if (!state.paused || state.mode === 'online') updateGame(state.paused ? 0 : dt, now);
    fx.update(dt); hud.update(dt);
    world.sky.position.copy(rig.position);
    const wm = curModel();
    setScoped(player.alive && isFullScope(wm) && W.ads > 0.85);
    if (wm.scope && player.alive && !isFullScope(wm) && (state.vr || W.ads > 0.3)) {
      camera.getWorldPosition(_v1);
      updateScope(wm, renderer, scene, _v1, [wm.group, laser, laserDot, ...(hud.vr ? [hud.vr.head.mesh, hud.vr.vign] : [])], HANDS.mir && !state.vr);
    }
    if (renderer.xr.isPresenting) camera.layers.enable(VM_LAYER); else { camera.layers.disable(VM_LAYER); stepHands(dt); syncVM(); updateVmShade(dt); }
    if (dbg.cam) { renderer.render(scene, dbg.cam); if (dbg.vm) renderVM(); }  // отладочная камера автотестов
    else if (renderer.xr.isPresenting) renderer.render(scene, camera);   // в VR оружие в настоящих руках — обычный проход
    else if (settings.bloom) { ensureComposer(); bloomPass.enabled = true; composer.render(); }
    else { renderer.render(scene, camera); renderVM(); }
  } else {
    setScoped(false);
    renderArsenal(dt);
  }
});

// ================= Старт =================
const app = {
  state, startGame, resume, leave, connectOnline, selectMap, previewWeapon,
  getLoadout: () => JSON.parse(JSON.stringify(loadout)), setLoadout,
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
window.__arena = { setHands, switchHands, get hands() { return HANDS; }, startReload, dbgVanim: () => vanim, get vmEnvK() { return vmEnvK; }, get dbgFreeze() { return dbg.freeze; }, set dbgFreeze(v) { dbg.freeze = v; }, arsenal, dbg, setLoadout, state, player, world, bots, remotes, W, camera, renderer, scene, game, settings, fire, equip, curModel, net, touch, loadoutNow: () => JSON.parse(JSON.stringify(loadout)), vmCam };
