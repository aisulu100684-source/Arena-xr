// Загрузка моделей с прогрессом и кэшем.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const manager = new THREE.LoadingManager();
// Версия сборки (подставляется при публикации): новые файлы моделей не смешиваются со старыми из кэша браузера.
const VER = document.querySelector('meta[name=arena-ver]')?.content || 'dev';
manager.setURLModifier((url) => ((VER !== 'dev' && /^assets\/.*\.glb$/.test(url)) ? url + '?v=' + VER : url));
const loader = new GLTFLoader(manager);
loader.setMeshoptDecoder(MeshoptDecoder);

const cache = new Map();
const progress = new Map(); // url -> [loaded, total]
let onProgress = () => { };
export function setProgressHandler(fn) { onProgress = fn; }

function report() {
  let l = 0, t = 0;
  for (const [a, b] of progress.values()) { l += a; t += b || a || 1; }
  onProgress(t ? l / t : 1, l, t);
}

// Загрузка с повторами: при сбое сети пробуем ещё 2 раза
export function loadGLTF(url, sizeHint = 1e6) {
  if (cache.has(url)) return cache.get(url);
  progress.set(url, [0, sizeHint]);
  const p = new Promise((resolve, reject) => {
    const attempt = (n) => loader.load(url, (g) => { const e = progress.get(url); progress.set(url, [e[1], e[1]]); report(); resolve(g); },
      (ev) => { progress.set(url, [ev.loaded, ev.total || sizeHint]); report(); },
      (err) => {
        if (n < 2) { setTimeout(() => attempt(n + 1), 700 * (n + 1)); return; }
        cache.delete(url); progress.delete(url); report();
        const e = new Error(url.split('/').pop() + ': ' + ((err && (err.message || err.type)) || 'ошибка сети'));
        reject(e);
      });
    attempt(0);
  });
  cache.set(url, p);
  return p;
}

// файл больше не нужен (сменили карту) — память телефона не бесконечная
export function dropGLTF(url) { cache.delete(url); progress.delete(url); }

// Картинка-текстура: с тем же прогрессом и повторами
const texLoader = new THREE.TextureLoader();
export function loadTexture(url, sizeHint = 2e5) {
  progress.set(url, [0, sizeHint]);
  return new Promise((resolve, reject) => {
    const attempt = (n) => texLoader.load(VER !== 'dev' && !url.includes('?') ? url + '?v=' + VER : url, (t) => { progress.set(url, [sizeHint, sizeHint]); report(); resolve(t); }, undefined,
      () => { if (n < 2) { setTimeout(() => attempt(n + 1), 700 * (n + 1)); return; } progress.delete(url); report(); reject(new Error(url.split('/').pop() + ': ошибка сети')); });
    attempt(0);
  });
}

// реалистичные модели оружия (CC0) и обвесы
export const REAL_WEAPONS = ['deagle', 'usps', 'glock', 'pistol', 'smg', 'ak', 'm4', 'shotgun', 'awp'];
export const WEAPON_FILES = ['scope-1', 'scope-2', 'scope-3', 'silencer-short', 'silencer-long', 'grip', 'flashlight', 'bipod'];

export const assets = { weapons: {}, soldier: null, arms: null, knives: {}, charms: null };
export const KNIFE_FILES = ['butterfly', 'nomad', 'karambit', 'bowie', 'extrema', 'm9bayonet', 'stiletto', 'machete', 'huntsman', 'skeleton', 'kukri'];

export async function loadCoreAssets() {
  const ws = WEAPON_FILES.map(n => loadGLTF(`assets/weapons/${n}.glb`, 60e3).then(g => { assets.weapons[n] = g.scene; }));
  const rs = REAL_WEAPONS.map(n => loadGLTF(`assets/weapons/real/${n}.glb`, 0.9e6).then(g => { assets.weapons['real/' + n] = g.scene; }));
  const s = loadGLTF('assets/characters/soldier_real.glb', 3.9e6).then(g => { assets.soldier = g; });
  const arms = loadGLTF('assets/characters/arms_fp.glb', 0.65e6).then(g => { assets.arms = g; });
  const knives = KNIFE_FILES.map(n => loadGLTF(`assets/weapons/knives/${n}.glb`, 0.3e6).then(g => { assets.knives[n] = g; }));
  const charms = loadGLTF('assets/charms/charms.glb', 0.74e6).then(g => { assets.charms = g.scene; });
  // оружие и солдаты обязательны; обвесы и руки — нет (без них игра всё равно запустится)
  await Promise.all([...rs, s]);
  const opt = await Promise.allSettled([...ws, arms, charms, ...knives]);
  for (const r of opt) if (r.status === 'rejected') console.warn('необязательная модель не загрузилась', r.reason);
  return assets;
}
