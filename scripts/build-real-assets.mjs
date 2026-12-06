// Собирает игровые модели из исходников .cache/real-src (см. fetch-real-assets.sh):
//  - оружие: убирает «мировые» копии и запасные магазины, поворачивает стволом по +X
//    (так устроен weapons.js), добавляет маркеры (M_Muzzle, M_OpticMount, M_GripLeft…),
//    вшивает PBR-текстуры 1024 px и сжимает геометрию meshopt;
//  - солдат: тело + дальний LOD, текстуры, анимации из Universal Animation Library.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, meshopt, mergeDocuments, resample, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = path.join(ROOT, '.cache/real-src');
const OUT_W = path.join(ROOT, 'public/assets/weapons/real');
const OUT_C = path.join(ROOT, 'public/assets/characters');
const TEX = Number(process.env.TEX || 1024);

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

async function jpeg(file, size = TEX, q = 84) {
  return sharp(file).resize(size, size, { fit: 'fill' }).jpeg({ quality: q, mozjpeg: true }).toBuffer();
}
async function tex(doc, name, file, size, q) {
  return doc.createTexture(name).setImage(await jpeg(file, size, q)).setMimeType('image/jpeg');
}
async function pbr(doc, mat, dir, base, { normal = true, size = TEX } = {}) {
  const orm = await tex(doc, base + '_orm', path.join(dir, base + '_orm.png'), size, 88);
  mat.setBaseColorTexture(await tex(doc, base + '_albedo', path.join(dir, base + '_albedo.png'), size, 86))
    .setMetallicRoughnessTexture(orm).setOcclusionTexture(orm)
    .setMetallicFactor(1).setRoughnessFactor(1).setBaseColorFactor([1, 1, 1, 1]);
  if (normal) mat.setNormalTexture(await tex(doc, base + '_normal', path.join(dir, base + '_normal.png'), size, 92));
}

// исходный id -> имя файла в игре
const WEAPONS = { pistol: 'pistol', pdw9: 'smg', ak47: 'ak', m4: 'm4', m870: 'shotgun', m40: 'sniper' };
const DROP = /^(World|WorldBody|WorldMagazine|MagazineSpare|RoundsSpare)$/;

async function buildWeapon(src, dst) {
  const dir = path.join(SRC, 'weapons', src);
  const doc = await io.read(path.join(dir, src + '.glb'));
  const root = doc.getRoot(); const scene = root.getDefaultScene() || root.listScenes()[0];
  const meta = JSON.parse(fs.readFileSync(path.join(dir, src + '.json'), 'utf8'));

  for (const n of root.listNodes()) if (DROP.test(n.getName())) { for (const c of n.listChildren()) c.dispose(); n.dispose(); }

  // материалы
  for (const m of root.listMaterials()) {
    const nm = m.getName();
    if (nm === 'Weapon') await pbr(doc, m, dir, src);
    else if (nm === 'Cover') await pbr(doc, m, dir, src + '_cover');
    else if (nm === 'Scope') await pbr(doc, m, dir, src + '_scope', { size: 512 });
    else if (nm === 'Cartridge') await pbr(doc, m, path.join(SRC, 'weapons/shared'), 'cartridge', { normal: false, size: 256 });
    else if (nm === 'Lens') m.setBaseColorFactor([0.02, 0.05, 0.08, 1]).setMetallicFactor(0.9).setRoughnessFactor(0.05);
    else if (nm === 'Glow') m.setBaseColorFactor([0.3, 1, 0.4, 1]).setEmissiveFactor([0.35, 1, 0.45]).setMetallicFactor(0).setRoughnessFactor(0.5);
  }
  // примитивы со стеклом — в отдельный узел Glass (weapons.js ищет окуляр по имени)
  for (const n of root.listNodes()) {
    const mesh = n.getMesh(); if (!mesh) continue;
    const glass = mesh.listPrimitives().filter(p => p.getMaterial()?.getName() === 'Lens');
    if (!glass.length || glass.length === mesh.listPrimitives().length) { if (glass.length) n.setName(n.getName() + '_Glass'); continue; }
    const gm = doc.createMesh(n.getName() + '_Glass');
    for (const p of glass) { mesh.removePrimitive(p); gm.addPrimitive(p); }
    n.addChild(doc.createNode('Glass').setMesh(gm));
  }
  // всё под общий узел, повернутый стволом по +X: исходник смотрит в −Z (Godot)
  const gun = doc.createNode('Gun').setRotation([0, -Math.SQRT1_2, 0, Math.SQRT1_2]);
  for (const c of scene.listChildren()) { scene.removeChild(c); gun.addChild(c); }
  scene.addChild(gun);
  for (const [k, v] of Object.entries(meta.markers || {})) gun.addChild(doc.createNode('M_' + k).setTranslation(v));

  await doc.transform(prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  fs.mkdirSync(OUT_W, { recursive: true });
  const out = path.join(OUT_W, dst + '.glb');
  await io.write(out, doc);
  console.log('оружие', dst, (fs.statSync(out).size / 1024).toFixed(0) + ' KB');
}

// ---------- солдат ----------
const CLIPS = {
  ual1: { Idle_Loop: 'Idle', Walk_Loop: 'Walk', Jog_Fwd_Loop: 'Run', Sprint_Loop: 'Sprint', Crouch_Idle_Loop: 'CrouchIdle', Crouch_Fwd_Loop: 'CrouchWalk', Jump_Loop: 'Jump' },
  gait: { Walk_B: 'WalkBack', Walk_L: 'WalkLeft', Walk_R: 'WalkRight', Jog_B: 'RunBack', Jog_L: 'RunLeft', Jog_R: 'RunRight', Crouch_B: 'CrouchBack', Crouch_L: 'CrouchLeft', Crouch_R: 'CrouchRight' },
};
async function buildSoldier() {
  const dir = path.join(SRC, 'characters/soldier');
  const doc = await io.read(path.join(dir, 'soldier.glb'));
  const root = doc.getRoot();
  for (const m of root.listMaterials()) await pbr(doc, m, dir, 'soldier');
  const byName = new Map(root.listNodes().map(n => [n.getName(), n]));

  for (const [file, map] of Object.entries(CLIPS)) {
    const adoc = await io.read(path.join(SRC, 'characters/animations', file + '.glb'));
    for (const a of adoc.getRoot().listAnimations()) if (!map[a.getName()]) a.dispose();
    for (const a of adoc.getRoot().listAnimations()) a.setName(map[a.getName()]);
    const before = new Set(root.listAnimations());
    mergeDocuments(doc, adoc);
    for (const a of root.listAnimations()) {
      if (before.has(a)) continue;
      for (const ch of a.listChannels()) {
        const nm = ch.getTargetNode()?.getName();
        // корневое смещение не нужно: персонажа двигает сеть
        if (nm === 'root' && ch.getTargetPath() === 'translation') { ch.getSampler()?.dispose(); ch.dispose(); continue; }
        const t = byName.get(nm);
        if (!t || ch.getTargetPath() === 'scale') { ch.getSampler()?.dispose(); ch.dispose(); continue; }
        ch.setTargetNode(t);
      }
    }
  }
  // лишние сцены/узлы из анимационных файлов
  const main = root.getDefaultScene() || root.listScenes()[0];
  for (const s of root.listScenes()) if (s !== main) { for (const c of s.listChildren()) c.dispose(); s.dispose(); }
  for (const sk of root.listSkins()) if (!main.listChildren().some(function has(n) { return n.getSkin() === sk || n.listChildren().some(has); })) sk.dispose();
  await doc.transform(unpartition(), resample(), prune({ keepLeaves: true, keepAttributes: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const out = path.join(OUT_C, 'soldier_real.glb');
  await io.write(out, doc);
  console.log('солдат', (fs.statSync(out).size / 1024).toFixed(0) + ' KB', root.listAnimations().map(a => a.getName()).join(','));
}

// Руки от первого лица (тот же скелет, что у солдата): перчатки, рукава, часы.
async function buildArms() {
  const dir = path.join(SRC, 'characters/arms');
  const doc = await io.read(path.join(dir, 'arms.glb'));
  for (const m of doc.getRoot().listMaterials()) await pbr(doc, m, dir, 'arms');
  await doc.transform(prune({ keepLeaves: true, keepAttributes: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const out = path.join(OUT_C, 'arms_fp.glb');
  await io.write(out, doc);
  console.log('руки', (fs.statSync(out).size / 1024).toFixed(0) + ' KB');
}

const only = process.argv[2];
for (const [s, d] of Object.entries(WEAPONS)) if (!only || only === d || only === 'weapons') await buildWeapon(s, d);
if (!only || only === 'soldier') await buildSoldier();
if (!only || only === 'arms') await buildArms();
