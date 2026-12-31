// Собирает карту (sands | caravan | arena) и пишет геометрию для расчёта света: node dump.mjs <карта> <папка>
import fs from 'fs';
const [,, name, out] = process.argv;
const { build } = await import(`./${name}.mjs`);
const r = build();   // { parts: [{ gb, mat, collide, cast, vis, far }], models: [...], eyes: [[x,y,z]], lamps, cfg }
// готовые предметы (props.json/.bin) ставим на места; вокруг твёрдых — невидимая коробка для столкновений
import { Parts, ONE } from './kit.mjs'; import * as THREE from '../../public/vendor/three/build/three.module.min.js';
if (r.models?.length) {
  const D = new URL('.', import.meta.url).pathname, J = JSON.parse(fs.readFileSync(D + 'props.json')), B = fs.readFileSync(D + 'props.bin'), Q = new Parts(), gb = Q.gb({ name: 'props', vtx: true }, false), hid = Q.gb({ name: 'trim' }, true, false, false), v = new THREE.Vector3(), box = new THREE.BoxGeometry(1, 1, 1);
  for (const m of r.models) {
    const p = J[m.name]; if (!p) throw new Error('нет предмета ' + m.name); const M4 = new THREE.Matrix4().fromArray(m.m), nm = new THREE.Matrix3().getNormalMatrix(M4), base = gb.count, [o, n] = p.v, [io, ni] = p.i, t = m.tint;
    for (let k = 0; k < n; k++) { const a = o + k * 14; v.set(B.readInt16LE(a) / 5000, B.readInt16LE(a + 2) / 5000, B.readInt16LE(a + 4) / 5000).applyMatrix4(M4); const x = v.x, y = v.y, z = v.z; v.set(B.readInt8(a + 6), B.readInt8(a + 7), B.readInt8(a + 8)).applyMatrix3(nm).normalize(); gb.v(x, y, z, v.x, v.y, v.z, B.readUInt16LE(a + 10) / 65535, B.readUInt16LE(a + 12) / 65535, t); }
    for (let k = 0; k < ni; k++) gb.i.push(base + B.readUInt16LE(io + k * 2));
    if (m.solid) hid.add(box, M4.clone().multiply(new THREE.Matrix4().makeTranslation(0, p.size[1] / 2, 0)).multiply(new THREE.Matrix4().makeScale(p.size[0] * m.solid, p.size[1], p.size[2] * m.solid)), ONE);
  }
  r.parts.push(...Q.m.values());
}
const buf = []; let off = 0; const put = (A, arr) => { const b = Buffer.from(new A(arr).buffer); buf.push(b); const o = off; off += b.length; return [o, arr.length]; };
const parts = r.parts.filter((p) => p.gb.i.length).map((p) => ({ mat: p.mat.name, vtx: !!p.mat.vtx, collide: p.collide, cast: p.cast, vis: p.vis, far: !!p.far,
  p: put(Float32Array, p.gb.p), n: put(Float32Array, p.gb.n), u: put(Float32Array, p.gb.u), c: put(Float32Array, p.gb.c), i: put(Uint32Array, p.gb.i) }));
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(`${out}/${name}.bin`, Buffer.concat(buf)); fs.writeFileSync(`${out}/${name}.json`, JSON.stringify({ parts, models: r.models || [], eyes: r.eyes, lamps: r.lamps || [], cfg: r.cfg || {} }));
console.log(name, 'частей', parts.length, 'треугольников', parts.reduce((s, p) => s + p.i[1] / 3, 0), 'моделей', (r.models || []).length);
