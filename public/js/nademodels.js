// Модели гранат: осколочная, световая, дымовая, «коктейль Молотова», зажигательная и ложная. Всё построено кодом, картинки рисуются на холсте.
// Ось гранаты — Y (запал сверху), центр корпуса — в начале координат, размеры — метры. Скоба — со стороны +X, кольцо чеки — со стороны −X.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V2 = (x, y) => new THREE.Vector2(x, y);
const rng = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion();

// ---------- краска ----------
function canvas(w, h, fn, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
// пятна, грязь по кромкам, потёртости до металла
function wear(g, w, h, seed, { edge = [], scr = 60, dirt = 0.35, metal = '190,188,180' } = {}) {
  const R = rng(seed);
  for (let i = 0; i < 260; i++) { const x = R() * w, y = R() * h, r = 6 + R() * 46; const q = g.createRadialGradient(x, y, 0, x, y, r), a = R() * 0.07; q.addColorStop(0, `rgba(${R() < 0.55 ? '0,0,0' : '255,250,235'},${a})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  for (const y of edge) {   // у кромок: тёмная грязь и сбитая краска
    const q = g.createLinearGradient(0, y - h * 0.05, 0, y + h * 0.05); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.5, `rgba(12,10,6,${dirt})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, y - h * 0.05, w, h * 0.1);
    for (let i = 0; i < 70; i++) { const x = R() * w, l = 2 + R() * R() * 26; g.fillStyle = `rgba(${metal},${0.25 + R() * 0.5})`; g.beginPath(); g.ellipse(x, y + (R() - 0.5) * 6, l / 2, 0.8 + R() * 2.2, 0, 0, 7); g.fill(); }
  }
  g.lineCap = 'round';
  for (let i = 0; i < scr; i++) { const x = R() * w, y = R() * h, a = (R() - 0.5) * 1.2 + (R() < 0.3 ? 1.5 : 0), l = 4 + R() * R() * 70; g.strokeStyle = R() < 0.7 ? `rgba(${metal},${0.1 + R() * 0.35})` : 'rgba(0,0,0,.25)'; g.lineWidth = 0.5 + R() * 1.1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
}
let BUMP = null;
const bump = () => BUMP || (BUMP = canvas(256, 256, (g, w, h) => { const d = g.createImageData(w, h), R = rng(5); for (let i = 0; i < w * h; i++) { const v = 128 + (R() - 0.5) * 70; d.data.set([v, v, v, 255], i * 4); } g.putImageData(d, 0, 0); g.globalAlpha = 0.5; g.filter = 'blur(1px)'; g.drawImage(g.canvas, 0, 0); }, false));
const std = (o) => new THREE.MeshStandardMaterial(o);
const paint = (map, o = {}) => std({ map, roughness: 0.52, metalness: 0.28, bumpMap: bump(), bumpScale: 0.35, ...o });
const font = (g, px, w = 800) => { g.font = `${w} ${px}px "Arial Narrow", "Roboto Condensed", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; };

let M = null;
function mats() {
  if (M) return M;
  const steel = std({ color: 0x8d8f90, metalness: 0.9, roughness: 0.34 }), dark = paint(canvas(128, 128, (g, w, h) => { g.fillStyle = '#34382f'; g.fillRect(0, 0, w, h); wear(g, w, h, 11, { scr: 46, edge: [4, 124] }); }), { metalness: 0.5, roughness: 0.46 });
  M = {
    steel, dark, black: std({ color: 0x14150f, roughness: 0.8, metalness: 0.2 }), ring: std({ color: 0x6a6c6b, metalness: 0.92, roughness: 0.3 }),
    lever: paint(canvas(256, 64, (g, w, h) => { g.fillStyle = '#3b4034'; g.fillRect(0, 0, w, h); wear(g, w, h, 21, { scr: 60, edge: [2, 62] }); }), { metalness: 0.45, roughness: 0.44 }),
    he: paint(canvas(1024, 512, (g, w, h) => {
      g.fillStyle = '#4a4f26'; g.fillRect(0, 0, w, h); const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(0,0,0,.22)'); q.addColorStop(0.4, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
      g.fillStyle = '#d6b91e'; g.fillRect(0, h * 0.5, w, h * 0.085); g.fillStyle = 'rgba(255,240,140,.25)'; g.fillRect(0, h * 0.505, w, 4);
      wear(g, w, h, 3, { edge: [h * 0.495], dirt: 0.25, scr: 110, metal: '168,164,132' });
      font(g, 24); g.fillStyle = 'rgba(214,185,30,.8)'; for (const x of [0.25, 0.75]) { g.fillText('FRAG  M-7', w * x, h * 0.32); font(g, 15); g.fillText('DELAY  LOT 0427', w * x, h * 0.37); font(g, 24); }
    }), { roughness: 0.48 }),
    smoke: paint(canvas(1024, 512, (g, w, h) => {
      g.fillStyle = '#3c4038'; g.fillRect(0, 0, w, h); g.fillStyle = '#a9aea8'; g.fillRect(0, h * 0.33, w, h * 0.25);
      font(g, 74, 900); g.fillStyle = '#2b2e29'; for (const x of [0.2, 0.7]) g.fillText('SMOKE', w * x, h * 0.465);
      font(g, 34); g.fillStyle = '#b8bcb2'; for (const x of [0.2, 0.7]) { g.fillText('M-210', w * x, h * 0.2); font(g, 18); g.fillText('WHITE · 18 SEC', w * x, h * 0.68); g.fillText('LOT 1182 · DO NOT HOLD', w * x, h * 0.73); font(g, 34); }
      wear(g, w, h, 7, { edge: [8, h * 0.33, h * 0.58, h - 8], scr: 120 });
    })),
    inc: paint(canvas(1024, 512, (g, w, h) => {
      g.fillStyle = '#a81512'; g.fillRect(0, 0, w, h);
      for (const x of [0.18, 0.68]) {   // чёрный треугольник с пламенем
        g.save(); g.translate(w * x, h * 0.58); g.scale(1.1, 1.1); g.fillStyle = '#16110f'; g.beginPath(); g.moveTo(0, -88); g.lineTo(92, 74); g.lineTo(-92, 74); g.closePath(); g.fill(); g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = '#16110f'; g.stroke();
        g.fillStyle = '#b3201a'; g.beginPath(); g.moveTo(-6, -46); g.bezierCurveTo(6, -18, 34, -6, 32, 24); g.bezierCurveTo(31, 48, 14, 60, 0, 60); g.bezierCurveTo(-18, 60, -33, 46, -32, 22); g.bezierCurveTo(-31, 6, -20, 0, -18, -12); g.bezierCurveTo(-12, -4, -10, 2, -8, 8); g.bezierCurveTo(0, -8, -2, -28, -6, -46); g.fill();
        g.fillStyle = '#16110f'; g.beginPath(); g.moveTo(3, 14); g.bezierCurveTo(8, 26, 18, 30, 15, 44); g.bezierCurveTo(12, 54, -10, 56, -13, 42); g.bezierCurveTo(-14, 32, 0, 28, 3, 14); g.fill(); g.restore();
        font(g, 76, 900); g.fillStyle = '#1b1210'; g.fillText('14', w * (x + 0.23), h * 0.3); font(g, 26); g.fillText('INCENDIARY', w * (x + 0.23), h * 0.45); font(g, 18); g.fillText('TH-3  LOT 0905', w * (x + 0.23), h * 0.51);
      }
      wear(g, w, h, 9, { edge: [8, h - 8], scr: 130, metal: '205,196,190' });
    }), { roughness: 0.44 }),
    flashTube: paint(canvas(512, 256, (g, w, h) => { g.fillStyle = '#464b40'; g.fillRect(0, 0, w, h); g.fillStyle = '#9fb9ae'; g.fillRect(0, h * 0.34, w, h * 0.32); wear(g, w, h, 13, { edge: [6, h * 0.34, h * 0.66, h - 6], scr: 90 }); })),
    flashHex: paint(canvas(512, 128, (g, w, h) => { g.fillStyle = '#3d4237'; g.fillRect(0, 0, w, h); font(g, 21); g.fillStyle = 'rgba(190,196,180,.85)'; for (let i = 0; i < 6; i++) g.fillText(['M84', 'STUN', 'LOT 31', 'M84', 'FLASH', '2-09'][i], w * (i + 0.5) / 6, h * 0.5); wear(g, w, h, 15, { edge: [6, h - 6], scr: 60 }); })),
    decoyTube: paint(canvas(512, 256, (g, w, h) => { g.fillStyle = '#9c7a45'; g.fillRect(0, 0, w, h); g.fillStyle = '#b01c22'; g.fillRect(0, h * 0.34, w, h * 0.32); font(g, 36, 900); g.fillStyle = '#ecd9c8'; for (const x of [0.25, 0.75]) g.fillText('DECOY', w * x, h * 0.5); wear(g, w, h, 17, { edge: [6, h * 0.34, h * 0.66, h - 6], scr: 90, metal: '222,206,170' }); })),
    decoyHex: paint(canvas(512, 128, (g, w, h) => { g.fillStyle = '#a4834c'; g.fillRect(0, 0, w, h); font(g, 21); g.fillStyle = 'rgba(70,48,20,.85)'; for (let i = 0; i < 6; i++) g.fillText(['D-5', 'SOUND', 'LOT 12', 'D-5', 'DECOY', '7-14'][i], w * (i + 0.5) / 6, h * 0.5); wear(g, w, h, 19, { edge: [6, h - 6], scr: 60, metal: '224,208,172' }); })),
    glass: new THREE.MeshStandardMaterial({ color: 0x2e5f12, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.66, side: THREE.FrontSide, envMapIntensity: 1.5 }),
    glassIn: new THREE.MeshStandardMaterial({ color: 0x1c3d08, roughness: 0.2, transparent: true, opacity: 0.75, side: THREE.BackSide }),
    fuel: new THREE.MeshStandardMaterial({ color: 0x4c5a12, roughness: 0.15, transparent: true, opacity: 0.82 }),
    label: std({ map: canvas(512, 512, (g, w, h) => {
      g.fillStyle = '#d9ceb0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#6d2a22'; g.lineWidth = 6; g.strokeRect(22, 22, w - 44, h - 44); g.lineWidth = 2; g.strokeRect(34, 34, w - 68, h - 68);
      g.strokeStyle = '#5a4a38'; g.lineWidth = 2; const R = rng(4);   // дом на холме и виноградник
      g.fillStyle = '#8d7f63'; g.beginPath(); g.moveTo(70, 300); g.quadraticCurveTo(200, 225, 300, 262); g.quadraticCurveTo(390, 225, 442, 300); g.closePath(); g.fill();
      g.fillStyle = '#5e4c3a'; g.fillRect(212, 196, 92, 60); g.beginPath(); g.moveTo(200, 198); g.lineTo(258, 160); g.lineTo(316, 198); g.fill(); g.fillRect(306, 170, 26, 86); g.fillStyle = '#d9ceb0'; for (const x of [226, 250, 274]) g.fillRect(x, 212, 11, 17);
      for (let i = 0; i < 34; i++) { g.beginPath(); g.moveTo(80 + i * 10.6, 300 - Math.sin(i / 33 * 3.1) * 26); g.lineTo(70 + i * 11.4, 306); g.stroke(); }
      g.textAlign = 'center'; g.fillStyle = '#4a1c18'; g.font = 'italic 700 58px Georgia, serif'; g.fillText('Château Nord', w / 2, 112); g.fillStyle = '#3c3126'; g.font = '700 30px Georgia, serif'; g.fillText('VIN DE TABLE', w / 2, 358); g.font = 'italic 24px Georgia, serif'; g.fillText('mis en bouteille 1998', w / 2, 398); g.font = '20px Georgia, serif'; g.fillText('75 cl   ·   12 % vol.', w / 2, 440);
      for (let i = 0; i < 46; i++) { const x = R() * w, y = R() * h, r = 14 + R() * 70, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(96,70,30,${R() * 0.13})`); q.addColorStop(1, 'rgba(96,70,30,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }
    }), roughness: 0.86, side: THREE.DoubleSide }),
    rag: std({ map: canvas(256, 256, (g, w, h) => { g.fillStyle = '#cfc5b0'; g.fillRect(0, 0, w, h); const R = rng(8); for (let i = 0; i < 256; i += 2) { g.fillStyle = `rgba(80,66,44,${0.05 + R() * 0.09})`; g.fillRect(i, 0, 1, h); g.fillRect(0, i, w, 1); } for (let i = 0; i < 40; i++) { const x = R() * w, y = R() * h, r = 10 + R() * 50, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(84,66,36,${R() * 0.25})`); q.addColorStop(1, 'rgba(84,66,36,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); } }), roughness: 0.95, side: THREE.DoubleSide }),
    lighter: std({ color: 0xc9ccd0, metalness: 0.7, roughness: 0.3 }), lighterIn: std({ color: 0x77736a, metalness: 0.9, roughness: 0.4 }),
  };
  return M;
}

// ---------- формы ----------
const lathe = (pts, n) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => V2(Math.max(r, 1e-5), y)), n); return g; };
// развёртка по высоте: v от низа к верху корпуса [y0, y1]
function uvY(g, y0, y1) { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setY(i, (p.getY(i) - y0) / (y1 - y0)); return g; }
// банка с закатанными краями
function can(r, h, n) {
  const H = h / 2, e = 0.0022, P = [[0, -H + 0.003], [r - 0.006, -H + 0.003], [r - 0.004, -H], [r + e * 0.4, -H], [r + e, -H + 0.0014], [r + e, -H + 0.0032], [r, -H + 0.0048], [r, -H + 0.0052], [r, H - 0.0052], [r, H - 0.0048], [r + e, H - 0.0032], [r + e, H - 0.0014], [r + e * 0.4, H], [r - 0.003, H], [r - 0.0045, H - 0.0035], [r - 0.011, H - 0.0035], [r - 0.014, H - 0.001], [0, H - 0.001]];
  const g = lathe(P.flatMap((p, i) => i && i < P.length - 1 && P[i - 1] ? [p] : [p]), n); return uvY(g, -H, H);
}
// шестигранник с фасками: грани плоские
function hex(r, h, c) {
  const H = h / 2, g = lathe([[0, -H], [r - c, -H], [r, -H + c], [r, H - c], [r - c, H], [0, H]], 6).toNonIndexed(); g.computeVertexNormals(); g.rotateY(Math.PI / 6); return g;
}
// труба с рядами круглых отверстий: вокруг каждого — веер от круга к краям ячейки, внутри — стенка
function perfTube(r, h, rows, cols, hr, th, seg) {
  const pos = [], uv = [], nor = [], idx = [], cw = 2 * Math.PI / cols, ch = h / rows;
  const put = (a, y, rr, nx, ny, nz) => { pos.push(Math.sin(a) * rr, y, Math.cos(a) * rr); uv.push(a / (2 * Math.PI), y / h + 0.5); nor.push(nx, ny, nz); return pos.length / 3 - 1; };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const ca = (i + (j % 2) * 0.5) * cw, cy = (j + 0.5) * ch - h / 2, K = 4, base = pos.length / 3;
    for (let k = 0; k <= K; k++) for (let s = 0; s <= seg; s++) {
      const t = s / seg * 2 * Math.PI, c = Math.cos(t), q = Math.sin(t), m = Math.max(Math.abs(c), Math.abs(q)), ex = c / m * cw / 2, ey = q / m * ch / 2, ix = c * hr / r, iy = q * hr, u = Math.pow(k / K, 1.3), a = ca + ix + (ex - ix) * u, y = cy + iy + (ey - iy) * u, rr = r - (k ? 0 : 0.0005);
      put(a, y, rr, Math.sin(a), 0, Math.cos(a));
    }
    for (let k = 0; k < K; k++) for (let s = 0; s < seg; s++) { const a = base + k * (seg + 1) + s, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const wb = pos.length / 3;   // стенка отверстия
    for (let k = 0; k < 2; k++) for (let s = 0; s <= seg; s++) { const t = s / seg * 2 * Math.PI, c = Math.cos(t), q = Math.sin(t), a = ca + c * hr / r; put(a, cy + q * hr, r - 0.0005 - k * th, -c * Math.cos(a), -q, c * Math.sin(a)); }
    for (let s = 0; s < seg; s++) { const a = wb + s, b = a + seg + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
// полоса металла по ломаной в плоскости XY, ширина вдоль Z, загнутые края — жёлоб
function strip(P, w, t, lip = 0.0022) {
  const c = new THREE.CatmullRomCurve3(P.map(([x, y]) => V(x, y, 0)), false, 'centripetal'), n = 26, pos = [], uv = [], idx = [], S = [[-w / 2, lip], [-w / 2 + 0.0008, 0.0002], [-w / 4, 0], [w / 4, 0], [w / 2 - 0.0008, 0.0002], [w / 2, lip]], R = S.length * 2;
  for (let i = 0; i <= n; i++) {
    const u = i / n, p = c.getPoint(u), d = c.getTangent(u), nx = -d.y, ny = d.x, taper = u > 0.9 ? 1 - (u - 0.9) * 3.5 : 1;
    for (let k = 0; k < R; k++) { const o = k < S.length, [z, l] = o ? S[k] : S[R - 1 - k], off = (o ? t : 0) - l * (u < 0.12 ? u / 0.12 : 1); pos.push(p.x + nx * off, p.y + ny * off, z * taper); uv.push(u, k / R); }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < R; k++) { const a = i * R + k, b = i * R + (k + 1) % R; idx.push(a, b, a + R, b, b + R, a + R); }
  for (const i of [0, n]) for (let k = 1; k < R - 1; k++) idx.push(i * R, i * R + k + (i ? 0 : 1), i * R + k + (i ? 1 : 0));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}
function box(w, h, d, b = 0.0012) {   // коробка с фасками
  const s = new THREE.Shape(), x = w / 2 - b, y = h / 2 - b; s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelThickness: b, bevelSize: b, bevelSegments: 2 }); g.translate(0, 0, -(d - 2 * b) / 2); return g;
}
const mesh = (g, m, p, r) => { const o = new THREE.Mesh(g, m); if (p) o.position.set(...p); if (r) o.rotation.set(...r); return o; };

/** Запал: головка, боёк, скоба по точкам lv (от запала вниз вдоль корпуса) и кольцо с чекой. y — верх корпуса. */
function fuse(root, y, lv, { ringR = 0.0125, tilt = 0.35, s = 1 } = {}) {
  const m = mats(), f = new THREE.Group(); f.position.y = y; root.add(f);
  f.add(mesh(lathe([[0, 0], [0.0112 * s, 0], [0.0112 * s, 0.003], [0.0092 * s, 0.0042], [0.0092 * s, 0.009], [0.0104 * s, 0.01], [0.0104 * s, 0.0125], [0, 0.0125]], 24), m.dark));
  f.add(mesh(box(0.0185 * s, 0.017, 0.0132 * s), m.dark, [0.0006, 0.0205, 0]));
  f.add(mesh(new THREE.CylinderGeometry(0.0021, 0.0021, 0.0168 * s, 10), m.steel, [0.0065 * s, 0.0245, 0], [Math.PI / 2, 0, 0]));   // ось скобы
  f.add(mesh(new THREE.CylinderGeometry(0.0034, 0.0038, 0.003, 12), m.steel, [-0.0035, 0.0296, 0]));
  const lever = new THREE.Group(); lever.add(mesh(strip(lv.map(([a, b]) => [a, b - y]), 0.0125 * s, 0.0011), m.lever)); f.add(lever);
  // чека: прямая шпилька через запал и кольцо; начало узла — центр кольца
  const pin = new THREE.Group(); pin.position.set(-0.0095 * s - ringR * 0.86, 0.0178 - ringR * 0.2, 0.0032); pin.rotation.set(tilt, 0, 0.18);
  pin.add(mesh(new THREE.TorusGeometry(ringR, 0.00095, 8, 40), m.ring), mesh(new THREE.TorusGeometry(ringR, 0.00095, 8, 20, Math.PI * 0.8), m.ring, [0, 0, 0.0018], [0, 0, 1]));
  const rod = mesh(new THREE.CylinderGeometry(0.0009, 0.0009, 0.021 * s, 8), m.steel, [ringR + 0.0095 * s, ringR * 0.16, 0], [0, 0, Math.PI / 2]); pin.add(rod, mesh(new THREE.TorusGeometry(0.0023, 0.0008, 6, 14), m.steel, [ringR + 0.0004, 0, 0], [Math.PI / 2, 0, 0]));
  f.add(pin);
  return { lever, pin, fuse: f };
}

// Бутылка: профиль, жидкость, этикетка, тряпка в горлышке
function bottle(root, lo) {
  const m = mats(), n = lo ? 20 : 44, y0 = -0.085, P = [[0, y0 + 0.006], [0.02, y0 + 0.003], [0.031, y0], [0.0345, y0 + 0.003], [0.036, y0 + 0.01], [0.036, y0 + 0.022], [0.036, y0 + 0.05], [0.036, y0 + 0.1], [0.036, y0 + 0.14], [0.0352, y0 + 0.152], [0.031, y0 + 0.17], [0.0228, y0 + 0.188], [0.0165, y0 + 0.204], [0.0145, y0 + 0.222], [0.0137, y0 + 0.262], [0.0137, y0 + 0.272], [0.0166, y0 + 0.2735], [0.0168, y0 + 0.281], [0.0152, y0 + 0.2835], [0.0118, y0 + 0.2835], [0.0112, y0 + 0.27]];
  const c = new THREE.CatmullRomCurve3(P.map(([x, y]) => V(x, y)), false, 'centripetal'), L = (k) => c.getPoints(lo ? 40 : 90).map((p) => [Math.max(0, p.x - k), p.y]);
  const back = mesh(lathe(L(0.0004), n), m.glassIn), liq = mesh(lathe([[0, y0 + 0.006], [0.0315, y0 + 0.006], [0.0335, y0 + 0.012], [0.0335, y0 + 0.138], [0.0325, y0 + 0.149], [0, y0 + 0.149]], n), m.fuel), out = mesh(lathe(L(0), n), m.glass);
  back.renderOrder = 1; liq.renderOrder = 2; out.renderOrder = 4; root.add(back, liq, out);
  const lb = new THREE.CylinderGeometry(0.0367, 0.0367, 0.09, lo ? 14 : 30, 1, true, -1.25, 2.5); root.add(mesh(lb, m.label, [0, y0 + 0.072, 0])); root.children.at(-1).renderOrder = 5;
  // тряпка: пучок из горлышка, перегибается и свисает вдоль горлышка (сторона −X), край рваный
  const U = lo ? 10 : 22, W = lo ? 8 : 16, g = new THREE.PlaneGeometry(1, 1, W, U), p = g.attributes.position, R = rng(12), rag = new THREE.Group(), jag = Array.from({ length: W + 1 }, () => R() * 0.1);
  const sp = new THREE.CatmullRomCurve3([V(0, 0.24), V(0, 0.27), V(-0.001, 0.292), V(-0.008, 0.313), V(-0.021, 0.318), V(-0.031, 0.303), V(-0.0335, 0.278), V(-0.033, 0.25), V(-0.037, 0.225)].map((q) => q.add(V(0, y0))));
  for (let j = 0; j <= U; j++) for (let i = 0; i <= W; i++) {
    const k = j * (W + 1) + i, v = Math.min(1, j / U * (1 - jag[i] * (j / U) ** 3)), x = i / W * 2 - 1, q = sp.getPoint(v), d = sp.getTangent(v), nx = d.y, ny = -d.x, w = v < 0.22 ? 0.0085 : 0.0085 + (0.021 - 0.0085) * Math.min(1, (v - 0.22) / 0.45), fold = Math.cos(x * 5.2 + v * 2.4) * (0.0048 - 0.001 * v) + Math.sin(x * 2.3 - v * 3) * 0.0022, up = v < 0.25 ? 1 - v / 0.25 : 0;
    const a = x * 2.9; p.setXYZ(k, q.x + nx * (fold * (1 - up)) + Math.sin(a) * 0.0085 * up, q.y + ny * (fold * (1 - up)), x * w * (1 - up) + Math.cos(a) * 0.0085 * up);
  }
  g.computeVertexNormals(); rag.add(mesh(g, m.rag)); rag.children[0].renderOrder = 3;
  rag.add(mesh(lathe([[0, y0 + 0.235], [0.0105, y0 + 0.24], [0.011, y0 + 0.282], [0.0095, y0 + 0.294], [0, y0 + 0.298]], 14), m.rag)); root.add(rag);
  const tip = new THREE.Object3D(); tip.position.set(-0.036, y0 + 0.235, 0); root.add(tip);
  for (const o of root.children) { o.scale.multiplyScalar(0.8); o.position.multiplyScalar(0.8); }   // бутылка 0,5 л: 23 см с горлышком
  return { tip, rag };
}

/** Граната вида id. lo — упрощённая (в мире и в руках других игроков). Возвращает узел; в userData: lever, pin, tip, h (половина высоты), r. */
export function buildNade(id, lo = false) {
  const m = mats(), root = new THREE.Group(), n = lo ? 20 : 56; root.name = 'nade-' + id; let U = {};
  if (id === 'he') {
    const g = new THREE.SphereGeometry(0.0325, n, lo ? 14 : 40); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), e = Math.exp(-((y / 0.0011) ** 2)) * 0.0007; const r = Math.hypot(p.getX(i), p.getZ(i)) || 1; p.setXYZ(i, p.getX(i) * (1 + e / r), y * 1.03, p.getZ(i) * (1 + e / r)); }   // шов по экватору
    g.computeVertexNormals(); root.add(mesh(g, m.he)); root.add(mesh(lathe([[0.0125, 0], [0.0125, 0.0035], [0.0105, 0.005], [0, 0.005]], 24), m.dark, [0, 0.0313, 0]));
    U = { ...fuse(root, 0.0345, [[-0.007, 0.0655], [0.004, 0.066], [0.0125, 0.0635], [0.0195, 0.054], [0.0275, 0.0385], [0.0352, 0.019], [0.0375, 0.001], [0.0362, -0.015]]), h: 0.034, r: 0.0335 };
  } else if (id === 'flash' || id === 'decoy') {
    const f = id === 'flash', T = f ? m.flashTube : m.decoyTube, Hx = f ? m.flashHex : m.decoyHex;
    root.add(mesh(perfTube(0.0182, 0.074, 4, 6, 0.0054, 0.0024, lo ? 8 : 24), T), mesh(new THREE.CylinderGeometry(0.0128, 0.0128, 0.074, 20), m.black));
    root.add(mesh(hex(0.0236, 0.0215, 0.0022), Hx, [0, -0.0465, 0]), mesh(hex(0.0236, 0.0165, 0.0022), Hx, [0, 0.0445, 0]));
    root.add(mesh(lathe([[0.0186, 0], [0.0202, 0.001], [0.0202, 0.003], [0.0186, 0.004]], n), Hx, [0, -0.0358, 0]), mesh(lathe([[0.0186, 0], [0.0202, 0.001], [0.0202, 0.003], [0.0186, 0.004]], n), Hx, [0, 0.0325, 0]));
    U = { ...fuse(root, 0.0528, [[-0.007, 0.0838], [0.005, 0.0842], [0.0145, 0.081], [0.0225, 0.072], [0.0262, 0.056], [0.0268, 0.03], [0.0268, 0.002], [0.0262, -0.022], [0.0295, -0.03]], { ringR: 0.0142 }), h: 0.058, r: 0.0225 };
  } else if (id === 'smoke' || id === 'incendiary') {
    const s = id === 'smoke', r = s ? 0.0292 : 0.0312, h = s ? 0.118 : 0.112, H = h / 2;
    root.add(mesh(can(r, h, n), s ? m.smoke : m.inc));
    if (s) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.5; root.add(mesh(new THREE.CylinderGeometry(0.0026, 0.0026, 0.0006, 12), m.black, [Math.sin(a) * r * 0.66, H - 0.0032, Math.cos(a) * r * 0.66])); }   // отверстия для дыма
    for (const y of [-H * 0.55, H * 0.72]) root.add(mesh(lathe([[r - 0.0002, -0.0011], [r + 0.0007, 0], [r - 0.0002, 0.0011]], n), s ? m.smoke : m.inc, [0, y, 0]));
    U = { ...fuse(root, H - 0.001, [[-0.008, H + 0.032], [0.006, H + 0.0325], [0.019, H + 0.0285], [0.0285, H + 0.017], [r + 0.0042, H - 0.002], [r + 0.0052, H - 0.03], [r + 0.0052, H - 0.06], [r + 0.0044, H - 0.084]], { ringR: 0.0145, s: 1.12 }), h: H, r };
  } else { U = { ...bottle(root, lo), h: 0.068, r: 0.029 }; }
  root.traverse((o) => { if (o.isMesh) { o.castShadow = !o.material.transparent; o.receiveShadow = true; } });
  root.userData = { ...U, id }; return root;
}

// Зажигалка для «коктейля»: корпус, крышка на петле, фитиль
export function buildLighter() {
  const m = mats(), root = new THREE.Group(), lid = new THREE.Group();
  root.add(mesh(box(0.0365, 0.036, 0.0125, 0.0022), m.lighter), mesh(box(0.031, 0.011, 0.0095, 0.001), m.lighterIn, [0, 0.022, 0]), mesh(new THREE.CylinderGeometry(0.0036, 0.0036, 0.0055, 16), m.steel, [-0.0085, 0.0295, 0], [Math.PI / 2, 0, 0]), mesh(new THREE.CylinderGeometry(0.0012, 0.0014, 0.006, 8), m.rag, [0.002, 0.029, 0]));
  for (const x of [0.0095, -0.0038]) root.add(mesh(box(0.0012, 0.013, 0.0085, 0.0004), m.lighterIn, [x, 0.0335, 0]));
  lid.position.set(0.0175, 0.019, 0); lid.add(mesh(box(0.0365, 0.019, 0.0125, 0.0022), m.lighter, [-0.0175, 0.0105, 0])); root.add(lid);
  const tip = new THREE.Object3D(); tip.position.set(0.002, 0.034, 0); root.add(tip);
  root.userData = { lid, tip }; return root;
}
