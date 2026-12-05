// Переводит .glb в glTF-JSON (файл .json) с текстурами отдельными файлами .webp/.png
// и геометрией, встроенной как data:URI. Нужно для публикации на claude.ai,
// где отдаются только «веб»-типы файлов.
// Использование: node scripts/glb-to-gltf.mjs in.glb out.json
import fs from 'fs'; import path from 'path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const [inp, out] = process.argv.slice(2);
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(inp);
const base = path.basename(out, '.json');
doc.getRoot().listTextures().forEach((t, i) => t.setURI(`${base}_tex/${i}.${t.getMimeType() === 'image/png' ? 'png' : t.getMimeType() === 'image/jpeg' ? 'jpg' : 'webp'}`));
doc.getRoot().listBuffers().forEach((b, i) => b.setURI(`${base}_${i}.bin`));
const { json, resources } = await io.writeJSON(doc);
const dir = path.dirname(out);
for (const b of json.buffers || []) {
  if (!b.uri) continue;
  const data = resources[b.uri];
  b.uri = 'data:application/octet-stream;base64,' + Buffer.from(data).toString('base64');
}
for (const im of json.images || []) {
  const data = resources[im.uri];
  fs.mkdirSync(path.join(dir, path.dirname(im.uri)), { recursive: true });
  fs.writeFileSync(path.join(dir, im.uri), data);
}
fs.writeFileSync(out, JSON.stringify(json));
console.log(path.basename(out), (fs.statSync(out).size / 1e6).toFixed(2) + ' MB', (json.images || []).length + ' текстур');
