// Рисует авторские скины: node scripts/skins/build.mjs [id ...]
// Нужны запущенный сервер (npm start, порт 3000) и Playwright с Chromium.
// Результат — public/assets/skins/<id>.webp (цвет), <id>_m.webp (шероховатость/металл/рельеф) и <id>_t.webp (миниатюра для арсенала).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const dir = path.dirname(new URL(import.meta.url).pathname), out = path.join(dir, '../../public/assets/skins'), url = process.env.URL || 'http://localhost:3000/';
const { chromium } = createRequire(import.meta.url)(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
const only = process.argv.slice(2), src = ['kit', 'ak', 'm4', 'awp', 'norse', 'empress', 'deagle', 'usp', 'm1911', 'mp5', 'm870'].map(f => fs.readFileSync(path.join(dir, f + '.js'), 'utf8')).join('\n');
fs.mkdirSync(out, { recursive: true });
// что показать на миниатюре: центр и ширина кадра в долях длины модели (0 — дуло)
const VIEW = { ak: ['ak', null, 0.56, 0.62], m4: ['m4', null, 0.56, 0.62], awp: ['sniper', null, 0.7, 0.62], deagle: ['pistol', 'deagle', 0.52, 1], usp: ['pistol', 'usp', 0.62, 0.78], m1911: ['pistol', 'm1911', 0.52, 1], mp5: ['smg', null, 0.46, 0.66], m870: ['shotgun', null, 0.72, 0.6] };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await b.newPage({ viewport: { width: 1280, height: 720 } }); pg.setDefaultTimeout(180000);
pg.on('pageerror', e => console.log('ошибка страницы:', e.message));
await pg.exposeFunction('__save', (name, data) => fs.writeFileSync(path.join(out, name), Buffer.from(data.split(',')[1], 'base64')));
await pg.route('**/skin-lab.html', r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset=utf-8><base href="/"><script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.min.js","three/addons/":"./vendor/three/addons/","three-mesh-bvh":"./vendor/three-mesh-bvh/index.module.js"}}</script><body>` }));
await pg.goto(url + 'skin-lab.html');
const ids = await pg.evaluate(async ([code, only]) => {
  const main = await (await fetch('js/main.js', { cache: 'no-store' })).text(), v = '?v=' + main.match(/skins\.js\?v=(\d+)/)[1];
  window.THREE = await import('three'); window.A = await import('/js/assets.js' + v); window.K = await import('/js/skins.js' + v); window.WP = await import('/js/weapons.js' + v);
  window.ART = new Function('const ART = {};\n' + code + '\nreturn ART;')();
  return Object.keys(ART).filter(i => !only.length || only.includes(i));
}, [src, only]);
for (const id of process.env.THUMBS ? [] : ids) {   // THUMBS=1 — только миниатюры
  const t = Date.now();
  await pg.evaluate(async (id) => {
    const { art, mask } = ART[id]();
    await __save(id + '.webp', art.toDataURL('image/webp', 0.92)); await __save(id + '_m.webp', mask.toDataURL('image/webp', 0.88));
  }, id);
  console.log(id, Date.now() - t, 'мс');
}
await pg.evaluate(async () => { await A.loadCoreAssets(); });
for (const id of ids) await pg.evaluate(async ([id, [wid, model, cx, wide]]) => {
  const R = window.R ??= new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(528, 240); R.toneMapping = THREE.ACESFilmicToneMapping;
  if (!window.ENV) { const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js'); window.ENV = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture; }
  const g = WP.buildWeapon(wid, { optic: wid === 'sniper' ? 'builtin' : 'none', muzzle: 'none', under: 'none', side: 'none', skin: id, model }, { envMap: ENV, lite: true, hires: true }).group;
  const tx = K.artTextures(id); while (tx.art.image.width < 2 || tx.mask.image.width < 2) await new Promise(r => setTimeout(r, 50));
  const s = new THREE.Scene(); s.background = new THREE.Color('#232b36'); s.environment = ENV; s.add(g);
  const k = new THREE.DirectionalLight(0xffffff, 2.2); k.position.set(-2, 3, 1.5); s.add(k, new THREE.HemisphereLight(0xbcd0ff, 0x221a14, 0.8));
  const box = new THREE.Box3().setFromObject(g), L = box.max.z - box.min.z, z = box.min.z + L * cx, w = L * wide / 2, h = w * 240 / 528, y = wid === 'pistol' ? box.max.y - h * 0.9 : (box.max.y + box.min.y) / 2;
  const c = new THREE.OrthographicCamera(-w, w, h, -h, 0.01, 10); c.position.set(-3, y, z); c.lookAt(0, y, z); R.render(s, c);
  const o = document.createElement('canvas'); o.width = 264; o.height = 120; const q = o.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(R.domElement, 0, 0, 264, 120);
  await __save(id + '_t.webp', o.toDataURL('image/webp', 0.88));
}, [id, VIEW[id.split('-')[0]]]);
await b.close();
