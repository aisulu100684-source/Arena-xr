// Загрузка моделей с прогрессом и кэшем.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const manager = new THREE.LoadingManager();
// На claude.ai страница не может запрашивать data:-ссылки (политика безопасности),
// а blob:-ссылки — может. Поэтому встроенные в glTF данные отдаём загрузчику как blob:.
const blobUrls = [];
// Версия сборки (подставляется при публикации): новые файлы моделей не смешиваются со старыми из кэша браузера.
const VER = document.querySelector('meta[name=arena-ver]')?.content || 'dev';
manager.setURLModifier((url) => {
  if (!url.startsWith('data:')) return (VER !== 'dev' && /^assets\/.*\.glb$/.test(url)) ? url + '?v=' + VER : url;
  const comma = url.indexOf(',');
  const meta = url.slice(5, comma), body = url.slice(comma + 1);
  let bytes;
  if (/;base64$/i.test(meta)) {
    const bin = atob(body); bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  } else bytes = new TextEncoder().encode(decodeURIComponent(body));
  const blobUrl = URL.createObjectURL(new Blob([bytes], { type: meta.split(';')[0] || 'application/octet-stream' }));
  blobUrls.push(blobUrl);
  return blobUrl;
});
let pending = 0;
function loadDone() { if (--pending === 0) { for (const u of blobUrls) URL.revokeObjectURL(u); blobUrls.length = 0; } }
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
  pending++;
  const p = new Promise((resolve, reject) => {
    const attempt = (n) => loader.load(url, (g) => { const e = progress.get(url); progress.set(url, [e[1], e[1]]); report(); loadDone(); resolve(g); },
      (ev) => { progress.set(url, [ev.loaded, ev.total || sizeHint]); report(); },
      (err) => {
        if (n < 2) { setTimeout(() => attempt(n + 1), 700 * (n + 1)); return; }
        cache.delete(url); progress.delete(url); report(); loadDone();
        const e = new Error(url.split('/').pop() + ': ' + ((err && (err.message || err.type)) || 'ошибка сети'));
        reject(e);
      });
    attempt(0);
  });
  cache.set(url, p);
  return p;
}

// реалистичные модели оружия (CC0) и обвесы
export const REAL_WEAPONS = ['deagle', 'usp', 'pistol', 'smg', 'ak', 'm4', 'shotgun', 'awp'];
export const WEAPON_FILES = ['scope-1', 'scope-2', 'scope-3', 'silencer-short', 'silencer-long', 'grip', 'flashlight', 'bipod'];

export const assets = { weapons: {}, soldier: null, arms: null, knives: {} };
export const KNIFE_FILES = ['karambit', 'combat', 'extrema', 'm9bayonet', 'stiletto', 'machete', 'huntsman', 'skeleton', 'kukri'];

export async function loadCoreAssets() {
  const ws = WEAPON_FILES.map(n => loadGLTF(`assets/weapons/${n}.glb`, 60e3).then(g => { assets.weapons[n] = g.scene; }));
  const rs = REAL_WEAPONS.map(n => loadGLTF(`assets/weapons/real/${n}.glb`, 0.9e6).then(g => { assets.weapons['real/' + n] = g.scene; }));
  const s = loadGLTF('assets/characters/soldier_real.glb', 3.9e6).then(g => { assets.soldier = g; });
  const arms = loadGLTF('assets/characters/arms_fp.glb', 0.65e6).then(g => { assets.arms = g; });
  const knives = KNIFE_FILES.map(n => loadGLTF(`assets/weapons/knives/${n}.glb`, 0.3e6).then(g => { assets.knives[n] = g; }));
  // оружие и солдаты обязательны; обвесы и руки — нет (без них игра всё равно запустится)
  await Promise.all([...rs, s]);
  const opt = await Promise.allSettled([...ws, arms, ...knives]);
  for (const r of opt) if (r.status === 'rejected') console.warn('необязательная модель не загрузилась', r.reason);
  return assets;
}
