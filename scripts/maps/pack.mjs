// промежуточные массивы pack.py → GLB с EXT_meshopt_compression: node pack.mjs <вход без расширения> <выход.glb>
import fs from 'fs'; import { createRequire } from 'module';
const { MeshoptEncoder: E } = await import(process.env.MESHOPT || createRequire(import.meta.url).resolve('meshoptimizer')); await E.ready;
const [,, inp, out] = process.argv, J = JSON.parse(fs.readFileSync(inp + '.json')), B = fs.readFileSync(inp + '.bin');
const views = [], acc = [], bufs = []; let off = 0, raw = 0;
const view = (data, count, stride, mode, filter) => { const enc = mode === 'TRIANGLES' ? E.encodeIndexBuffer(data, count, stride) : E.encodeVertexBufferLevel(data, count, stride, 2, 0)   /* версия 0 — её знает декодер игры */; const b = Buffer.from(enc), p = (4 - b.length % 4) % 4; bufs.push(b, Buffer.alloc(p));
  views.push({ buffer: 1, byteOffset: raw, byteLength: count * stride, ...(mode === 'TRIANGLES' ? {} : { byteStride: stride }), extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: off, byteLength: b.length, byteStride: stride, count, mode } } }); off += b.length + p; raw += count * stride; raw += (4 - raw % 4) % 4; return views.length - 1; };
const meshes = [], nodes = [], mats = [], mi = {};
for (const m of J.meshes) {
  const idx0 = new Uint32Array(B.buffer, B.byteOffset + m.idx, m.ni).slice(), [remap, n] = E.reorderMesh(idx0, true, true);
  const re = (o, s) => { const a = new Uint8Array(n * s); for (let k = 0; k < m.n; k++) if (remap[k] !== 0xffffffff) a.set(B.subarray(o + k * s, o + k * s + s), remap[k] * s); return a; };
  const attr = (o, s, componentType, type, normalized, name, ext) => { const a = re(o, s); acc.push({ bufferView: view(a, n, s, 'ATTRIBUTES'), componentType, count: n, type, ...(normalized ? { normalized } : {}), ...(ext ? ext(a) : {}) }); return acc.length - 1; };
  const at = { POSITION: attr(m.pos, 8, 5122, 'VEC3', true, '', (a) => { const q = new Int16Array(a.buffer), lo = [32767, 32767, 32767], hi = [-32767, -32767, -32767]; for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) { const v = q[k * 4 + c];   /* по стандарту — целые, не нормированные */ lo[c] = Math.min(lo[c], v); hi[c] = Math.max(hi[c], v); } return { min: lo, max: hi }; }) };
  if (m.mode !== 3) { at.NORMAL = attr(m.nor, 4, 5120, 'VEC3', true); at.TEXCOORD_0 = attr(m.uv, 4, 5122, 'VEC2', false); at._T = attr(m.tint, 4, 5121, 'VEC4', true); }
  if (m.mode === 0) at._U = attr(m.uv2, 4, 5123, 'VEC2', true); if (m.mode === 1) at._L = attr(m.light, 4, 5121, 'VEC4', true);
  const small = n < 65536, ib = small ? new Uint16Array(idx0) : idx0; acc.push({ bufferView: view(new Uint8Array(ib.buffer), m.ni, small ? 2 : 4, 'TRIANGLES'), componentType: small ? 5123 : 5125, count: m.ni, type: 'SCALAR' });
  if (!(m.mat in mi)) { mi[m.mat] = mats.length; mats.push({ name: m.mat }); }
  meshes.push({ primitives: [{ attributes: at, indices: acc.length - 1, material: mi[m.mat] }] }); nodes.push({ mesh: meshes.length - 1, scale: [m.scale, m.scale, m.scale], extras: { mode: m.mode, cast: m.cast } });
}
const json = { asset: { version: '2.0', generator: 'arena-xr maps' }, extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: nodes.map((_, k) => k), extras: { giMax: J.giMax } }], nodes, meshes, materials: mats, accessors: acc, bufferViews: views,
  buffers: [{ byteLength: off }, { byteLength: raw, extensions: { EXT_meshopt_compression: { fallback: true } } }] };
const pad = (b, c) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4, c)]), j = pad(Buffer.from(JSON.stringify(json)), 32), d = Buffer.concat(bufs), h = Buffer.alloc(12), c1 = Buffer.alloc(8), c2 = Buffer.alloc(8);
h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + j.length + 8 + d.length, 8); c1.writeUInt32LE(j.length, 0); c1.write('JSON', 4); c2.writeUInt32LE(d.length, 0); c2.write('BIN\0', 4);
fs.writeFileSync(out, Buffer.concat([h, c1, j, c2, d])); console.log(out, ((20 + j.length + d.length) / 1e6).toFixed(2), 'МБ');
