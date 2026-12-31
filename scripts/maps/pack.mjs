// промежуточные массивы pack.py → GLB с EXT_meshopt_compression: node pack.mjs <вход без расширения> <выход.glb>
import fs from 'fs'; import { createRequire } from 'module';
const { MeshoptEncoder: E, MeshoptSimplifier: S } = await import(process.env.MESHOPT || createRequire(import.meta.url).resolve('meshoptimizer')); await E.ready; await S.ready;
// облегчённая сборка: сетка в трёх видах — близко, средне, далеко (погрешность в метрах); цвет, свет и нормали тоже сохраняются
const ERR = (process.env.ERR || '0.005,0.02,0.05').split(',').map(Number);
function lods(m, B) {
  const all = new Uint32Array(B.buffer, B.byteOffset + m.idx, m.ni + m.leaf), base = all.slice(0, m.ni), out = [], LF = all.subarray(m.ni);
  const P = new Float32Array(m.n * 3), q = new Int16Array(B.buffer, B.byteOffset + m.pos, m.n * 4), nr = new Int8Array(B.buffer, B.byteOffset + m.nor, m.n * 4), tn = B.subarray(m.tint, m.tint + m.n * 4), uv = new Int16Array(B.buffer, B.byteOffset + m.uv, m.n * 2), lt = m.light ? B.subarray(m.light, m.light + m.n * 4) : null, u2 = m.uv2 ? new Uint16Array(B.buffer, B.byteOffset + m.uv2, m.n * 2) : null, K = 13, A = new Float32Array(m.n * K);
  for (let k = 0; k < m.n; k++) { for (let c = 0; c < 3; c++) { P[k * 3 + c] = q[k * 4 + c] / 32767 * m.scale; A[k * K + c] = nr[k * 4 + c] / 127; } for (let c = 0; c < 4; c++) { A[k * K + 3 + c] = tn[k * 4 + c] / 255; if (lt) A[k * K + 7 + c] = lt[k * 4 + c] / 255; } if (u2) { A[k * K + 7] = u2[k * 2] / 65535 * 100; A[k * K + 8] = u2[k * 2 + 1] / 65535 * 100; } A[k * K + 11] = uv[k * 2] / 1024; A[k * K + 12] = uv[k * 2 + 1] / 1024; }
  const flat = m.mat === 'flat' || m.mat === 'glow';
  ERR.forEach((e, i) => { let r = base; const w = e * 1, l = u2 ? 1 : e * 5; if (base.length && m.mode !== 2) r = S.simplifyWithAttributes(base, P, 3, A, K, [w, w, w, e * 4, e * 4, e * 4, e * 4, l, l, u2 ? 0 : l, u2 ? 0 : l, flat ? 0 : .3, flat ? 0 : .3], null, 0, e, ['ErrorAbsolute', ...(i && !u2 ? ['Prune'] : [])])[0];
    const a = new Uint32Array(r.length + LF.length); a.set(r); a.set(LF, r.length); out.push(i && a.length > out[i - 1].length * 0.88 ? out[i - 1] : a); });   // почти не упростилось — тот же вид, файл меньше
  if (m.mode === 2) { out.length = 1; } else if (u2) out.length = 1;   // стены и так из больших граней
  return out;
}
const [,, inp, out] = process.argv, J = JSON.parse(fs.readFileSync(inp + '.json')), B = fs.readFileSync(inp + '.bin');
const views = [], acc = [], bufs = []; let off = 0, raw = 0;
const view = (data, count, stride, mode, filter) => { const enc = mode === 'TRIANGLES' ? E.encodeIndexBuffer(data, count, stride) : E.encodeVertexBufferLevel(data, count, stride, 2, 0)   /* версия 0 — её знает декодер игры */; const b = Buffer.from(enc), p = (4 - b.length % 4) % 4; bufs.push(b, Buffer.alloc(p));
  views.push({ buffer: 1, byteOffset: raw, byteLength: count * stride, ...(mode === 'TRIANGLES' ? {} : { byteStride: stride }), extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: off, byteLength: b.length, byteStride: stride, count, mode } } }); off += b.length + p; raw += count * stride; raw += (4 - raw % 4) % 4; return views.length - 1; };
const meshes = [], nodes = [], mats = [], mi = {}, st = [0, 0, 0];
for (const m of J.meshes) {
  let idx0, remap, n, lod = null;
  if (m.leaf !== undefined) {   // у каждого вида свой порядок треугольников, точки общие
    const L = lods(m, B); let tot = 0; lod = []; remap = new Uint32Array(m.n).fill(0xffffffff); n = 0; idx0 = new Uint32Array([...new Set(L)].reduce((a, b) => a + b.length, 0)); m.ni = idx0.length;
    for (let i = 0; i < L.length; i++) { const a = L[i]; if (i && a === L[i - 1]) { lod.push(lod[i - 1]); continue; } if (a.length) { const [rm] = E.reorderMesh(a, true, true), inv = new Uint32Array(m.n); rm.forEach((v, k) => { if (v !== 0xffffffff) inv[v] = k; }); a.forEach((v, k) => { const o = inv[v]; if (remap[o] === 0xffffffff) remap[o] = n++; idx0[tot + k] = remap[o]; }); } lod.push([tot, a.length]); tot += a.length; }
    st[0] += L[0].length / 3; st[1] += (L[1] || L[0]).length / 3; st[2] += (L[2] || L[1] || L[0]).length / 3;
  } else { idx0 = new Uint32Array(B.buffer, B.byteOffset + m.idx, m.ni).slice(); [remap, n] = E.reorderMesh(idx0, true, true); }
  const re = (o, s) => { const a = new Uint8Array(n * s); for (let k = 0; k < m.n; k++) if (remap[k] !== 0xffffffff) a.set(B.subarray(o + k * s, o + k * s + s), remap[k] * s); return a; };
  const attr = (o, s, componentType, type, normalized, name, ext) => { const a = re(o, s); acc.push({ bufferView: view(a, n, s, 'ATTRIBUTES'), componentType, count: n, type, ...(normalized ? { normalized } : {}), ...(ext ? ext(a) : {}) }); return acc.length - 1; };
  const at = { POSITION: attr(m.pos, 8, 5122, 'VEC3', true, '', (a) => { const q = new Int16Array(a.buffer), lo = [32767, 32767, 32767], hi = [-32767, -32767, -32767]; for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) { const v = q[k * 4 + c];   /* по стандарту — целые, не нормированные */ lo[c] = Math.min(lo[c], v); hi[c] = Math.max(hi[c], v); } return { min: lo, max: hi }; }) };
  if (m.mode !== 3) { at.NORMAL = attr(m.nor, 4, 5120, 'VEC3', true); at.TEXCOORD_0 = attr(m.uv, 4, 5122, 'VEC2', false); at._T = attr(m.tint, 4, 5121, 'VEC4', true); }
  if (m.mode === 0) at._U = attr(m.uv2, 4, 5123, 'VEC2', true); if (m.mode === 1) at._L = attr(m.light, 4, 5121, 'VEC4', true);
  const small = n < 65536, ib = small ? new Uint16Array(idx0) : idx0; acc.push({ bufferView: view(new Uint8Array(ib.buffer), m.ni, small ? 2 : 4, 'TRIANGLES'), componentType: small ? 5123 : 5125, count: m.ni, type: 'SCALAR' });
  if (!(m.mat in mi)) { mi[m.mat] = mats.length; mats.push({ name: m.mat }); }
  meshes.push({ primitives: [{ attributes: at, indices: acc.length - 1, material: mi[m.mat] }] }); nodes.push({ mesh: meshes.length - 1, scale: [m.scale, m.scale, m.scale], extras: { mode: m.mode, cast: m.cast, ...(lod ? { lod } : {}) } });
}
const json = { asset: { version: '2.0', generator: 'arena-xr maps' }, extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: nodes.map((_, k) => k), extras: { giMax: J.giMax, ...J.extras } }], nodes, meshes, materials: mats, accessors: acc, bufferViews: views,
  buffers: [{ byteLength: off }, { byteLength: raw, extensions: { EXT_meshopt_compression: { fallback: true } } }] };
const pad = (b, c) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4, c)]), j = pad(Buffer.from(JSON.stringify(json)), 32), d = Buffer.concat(bufs), h = Buffer.alloc(12), c1 = Buffer.alloc(8), c2 = Buffer.alloc(8);
h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + j.length + 8 + d.length, 8); c1.writeUInt32LE(j.length, 0); c1.write('JSON', 4); c2.writeUInt32LE(d.length, 0); c2.write('BIN\0', 4);
fs.writeFileSync(out, Buffer.concat([h, c1, j, c2, d])); console.log(out, ((20 + j.length + d.length) / 1e6).toFixed(2), 'МБ'); if (st[0]) console.log('треугольников: близко', st[0], 'средне', st[1], 'далеко', st[2]);
