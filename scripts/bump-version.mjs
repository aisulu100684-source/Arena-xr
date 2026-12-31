// Ставит метку версии на файлы игры (?v=...), чтобы после обновления сайта браузер
// не смешивал старые файлы из кэша с новыми. Запускать перед каждой публикацией:
//   node scripts/bump-version.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const d = new Date(), p = (n) => String(n).padStart(2, '0');
const V = process.argv[2] || `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
const edit = (f, fn) => { const s = readFileSync(f, 'utf8'), t = fn(s); if (t !== s) writeFileSync(f, t); };
// карты: сетка и её свет должны быть из одной сборки — у каждой карты своя метка по содержимому файлов
{ const M = 'public/assets/maps/', F = readdirSync(M), md = (L) => { const h = createHash('md5'); for (const f of L) h.update(readFileSync(f)); return h.digest('hex').slice(0, 8); }, R = {};
  for (const id of ['sponza', 'arena', 'sands', 'caravan']) R[id] = md(F.filter((f) => f === id + '.glb' || f === id + '-lite.glb' || f.startsWith(id + '-') && f.endsWith('.webp')).map((f) => M + f));
  R.tex = md([...F.filter((f) => f.startsWith('props')).map((f) => M + f), ...['tex/', 'tex/s/'].flatMap((d) => readdirSync(M + d).filter((f) => f.endsWith('.webp')).map((f) => M + d + f))]);
  edit('public/js/maps/rev.js', () => `// метки версий файлов карт (ставит scripts/bump-version.mjs)\nexport const REV = ${JSON.stringify(R)};\n`); }
for (const d of ['public/js/', 'public/js/maps/']) for (const n of readdirSync(d).filter(n => n.endsWith('.js'))) {
  edit(d + n, s => s.replace(/(from |import\()(['"])(\.\/[^'"?]+\.js)(\?v=[^'"]*)?\2/g, `$1$2$3?v=${V}$2`));
}
edit('public/index.html', s => s
  .replace(/(src="js\/main\.js|href="style\.css|src="config\.js)(\?v=[^"]*)?"/g, `$1?v=${V}"`)
  .replace(/(name="arena-ver" content=")[^"]*"/, `$1${V}"`));
console.log('version', V);
