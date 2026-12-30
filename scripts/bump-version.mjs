// Ставит метку версии на файлы игры (?v=...), чтобы после обновления сайта браузер
// не смешивал старые файлы из кэша с новыми. Запускать перед каждой публикацией:
//   node scripts/bump-version.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const d = new Date(), p = (n) => String(n).padStart(2, '0');
const V = process.argv[2] || `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
const edit = (f, fn) => { const s = readFileSync(f, 'utf8'), t = fn(s); if (t !== s) writeFileSync(f, t); };
for (const d of ['public/js/', 'public/js/maps/']) for (const n of readdirSync(d).filter(n => n.endsWith('.js'))) {
  edit(d + n, s => s.replace(/(from |import\()(['"])(\.\/[^'"?]+\.js)(\?v=[^'"]*)?\2/g, `$1$2$3?v=${V}$2`));
}
edit('public/index.html', s => s
  .replace(/(src="js\/main\.js|href="style\.css|src="config\.js)(\?v=[^"]*)?"/g, `$1?v=${V}"`)
  .replace(/(name="arena-ver" content=")[^"]*"/, `$1${V}"`));
console.log('version', V);
