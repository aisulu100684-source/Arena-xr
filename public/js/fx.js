// Визуальные эффекты и процедурный звук (без внешних аудиофайлов).
import * as THREE from 'three';
import { settings } from './settings.js?v=202612301114';

function flashTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  // как в CF: маленькое бело-горячее ядро и бледный тёплый ореол (не оранжевая «звезда»)
  grd.addColorStop(0, 'rgba(255,255,250,1)'); grd.addColorStop(0.22, 'rgba(255,250,225,0.95)'); grd.addColorStop(0.5, 'rgba(255,225,170,0.35)'); grd.addColorStop(1, 'rgba(255,200,130,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(255,245,215,0.35)'; g.lineWidth = 4;
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// огненный клуб взрыва: плотное горячее ядро, рваный край (несколько пятен) — непрозрачный, виден и на светлых стенах
function boomTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 9; i++) {
    const a = Math.random() * 6.28, r = i ? 14 + Math.random() * 20 : 0, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, R = i ? 26 + Math.random() * 14 : 46;
    const grd = g.createRadialGradient(x, y, 0, x, y, R);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.55, 'rgba(255,255,255,0.85)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// язычок пламени у глушителя: жёлтое ядро, оранжевый рваный край
function emberTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  for (const [x, y, r, a] of [[32, 32, 24, 1], [44, 26, 14, 0.8], [21, 39, 13, 0.7], [36, 43, 11, 0.6]]) {
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(255,236,150,${a})`); grd.addColorStop(0.4, `rgba(255,205,95,${a * 0.9})`); grd.addColorStop(0.75, `rgba(250,160,60,${a * 0.45})`); grd.addColorStop(1, 'rgba(240,130,40,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'); const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.6)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c);
}
function holeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.95)'); grd.addColorStop(0.3, 'rgba(20,15,10,0.8)'); grd.addColorStop(0.6, 'rgba(40,30,20,0.3)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// клуб дыма/пыли: мягкое облако из нескольких пятен с мелким «зерном» (в CF дымок у дула зернистый), к краю — в ноль
function smokeTexture() {
  const S = 128, c = document.createElement('canvas'); c.width = S * 2; c.height = S;
  const g = c.getContext('2d');
  let seed = 9871; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 30; i++) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * 32, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, r = 11 + rnd() * 15;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,0.3)'); grd.addColorStop(0.7, 'rgba(255,255,255,0.16)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, S, S);
  }
  const im = g.getImageData(0, 0, S, S), px = im.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, r = Math.hypot(x - 63.5, y - 63.5) / 64, e = Math.max(0, 1 - Math.max(0, r - 0.5) / 0.45);
    px[i] = px[i + 1] = px[i + 2] = 255;
    px[i + 3] = Math.min(255, px[i + 3] * 1.5 * e * e * (0.82 + rnd() * 0.36));
  }
  g.putImageData(im, 0, 0);
  // рваные струйки: гребни искажённого шума (тонкие загнутые волокна), к краю — в ноль
  const G = 17, N1 = Array.from({ length: 3 }, () => Float32Array.from({ length: G * G }, rnd));
  const ns = (k, x, y) => { x = ((x % 16) + 16) % 16; y = ((y % 16) + 16) % 16; const i = x | 0, j = y | 0, u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), T = N1[k];
    return (T[j * G + i] * (1 - a) + T[j * G + i + 1] * a) * (1 - b) + (T[(j + 1) * G + i] * (1 - a) + T[(j + 1) * G + i + 1] * a) * b; };
  const iw = g.createImageData(S, S), pw = iw.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, X = x / 36, Y = y / 36, wx = X + 2.2 * (ns(0, X, Y) - 0.5), wy = Y + 2.2 * (ns(1, X, Y) - 0.5);
    const rg = 1 - Math.abs(ns(2, wx * 1.1, wy * 1.1) * 2 - 1), r2 = 1 - Math.abs(ns(0, wx * 2.3 + 5, wy * 2.3) * 2 - 1);
    const r = Math.hypot(x - 63.5, y - 63.5) / 64, e = Math.max(0, 1 - r / (0.72 + 0.26 * ns(1, X * 1.3 + 3, Y * 1.3)));
    pw[i] = pw[i + 1] = pw[i + 2] = 255;
    pw[i + 3] = 255 * Math.min(1, (0.2 + 0.7 * Math.pow(rg * rg * (3 - 2 * rg), 1.6) * (0.4 + 0.6 * r2)) * Math.min(1, e * 2.4));
  }
  g.putImageData(iw, S, 0);
  return new THREE.CanvasTexture(c);
}

// Дым и пыль — один вызов отрисовки на все клубы (инстансы-плашки, всегда лицом к камере), без света: цвет задан
// прямо (в CF дым и пыль тоже не освещаются). Каждый клуб: летит со скоростью v, тормозится (drag), всплывает (rise),
// растёт от s0 к s1 (за ts), появляется через dl, проявляется за fi, держит прозрачность до доли hold жизни и тает к концу.
class Smoke {
  constructor(scene, N = 160) {
    this.N = N; this.list = [];
    const g = this.geo = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aPar = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aPos); g.setAttribute('iPar', this.aPar);
    g.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, tint: { value: new THREE.Color(1, 0.97, 0.93) } }]),
      vertexShader: `attribute vec3 iPos; attribute vec4 iPar; varying vec2 vUv; varying vec2 vA;
        #include <fog_pars_vertex>
        void main() {
          float wsp = step(500.0, iPar.y);   // 1 — рваные струйки (правая половина атласа)
          vUv = vec2((uv.x + wsp) * 0.5, uv.y); vA = iPar.zw;
          vec4 mvPosition = modelViewMatrix * vec4(iPos, 1.0);
          // ближе к камере по лучу на полразмера (на экране то же место и размер): плашка не уходит под землю/в стену
          float d0 = max(-mvPosition.z, 1e-3), k = (d0 - min(iPar.x * 0.5, d0 * 0.5)) / d0;
          mvPosition.xyz *= k;
          float rot = iPar.y - 1000.0 * wsp, c = cos(rot), s = sin(rot); vec2 q = position.xy * iPar.x * k;
          mvPosition.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 tint; varying vec2 vUv; varying vec2 vA;
        #include <fog_pars_fragment>
        void main() {
          float a = texture2D(map, vUv).a * vA.x;
          if (a < 0.003) discard;
          gl_FragColor = vec4(tint * vA.y, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
      transparent: true, depthWrite: false, fog: true,
    });
    mat.uniforms.map.value = smokeTexture();
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.visible = false;
    scene.add(this.mesh);
  }
  add(x, y, z, vx, vy, vz, o) {
    if (this.list.length >= this.N) this.list.shift();
    this.list.push({ x, y, z, vx, vy, vz, t: -(o.dl || 0), rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * (o.vr ?? 1.5),
      s0: o.s0, s1: o.s1, ts: o.ts, a: o.a, fi: o.fi, life: o.life, hold: o.hold, drag: o.drag, rise: o.rise ?? 0, c: o.c ?? 0.8, d: 0, w: o.wisp ? 1000 : 0,
      lx: o.lift ? o.lift[0] : 0, ly: o.lift ? o.lift[1] : 0, lz: o.lift ? o.lift[2] : 0 });
  }
  clear() { this.list.length = 0; }
  update(dt, eye) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const q = L[i]; q.t += dt;
      if (q.t >= q.life) { L.splice(i, 1); continue; }
      if (q.t < 0) continue;   // ещё не появился (задержка dl)
      const k = Math.exp(-q.drag * dt);
      q.vx *= k; q.vz *= k; q.vy = q.vy * k + q.rise * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.rot += q.vr * dt;
    }
    // полупрозрачное рисуем от дальнего к ближнему
    if (eye && L.length > 1) { for (const q of L) q.d = (q.x - eye.x) ** 2 + (q.y - eye.y) ** 2 + (q.z - eye.z) ** 2; L.sort((a, b) => b.d - a.d); }
    const P = this.aPos.array, Q = this.aPar.array; let n = 0;
    for (const q of L) {
      if (q.t < 0) continue;
      const u = q.t / q.life, fi = Math.min(1, q.t / q.fi), w = u <= q.hold ? 0 : (u - q.hold) / (1 - q.hold);
      const a = q.a * fi * fi * (3 - 2 * fi) * (1 - w * w * (3 - 2 * w));
      const sz = q.s1 - (q.s1 - q.s0) * Math.exp(-q.t / q.ts);   // клуб растёт; lift — сдвиг от поверхности на долю размера
      P[n * 3] = q.x + q.lx * sz; P[n * 3 + 1] = q.y + q.ly * sz; P[n * 3 + 2] = q.z + q.lz * sz;
      Q[n * 4] = sz; Q[n * 4 + 1] = q.rot + q.w; Q[n * 4 + 2] = a; Q[n * 4 + 3] = q.c; n++;
    }
    this.geo.instanceCount = n; this.mesh.visible = n > 0;
    if (n) { this.aPos.needsUpdate = true; this.aPar.needsUpdate = true; }
  }
}

const _sn = new THREE.Vector3(), _st = new THREE.Vector3(), _sb = new THREE.Vector3();
const rr = (a) => (Math.random() * 2 - 1) * a;

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.tracers = []; this.flashes = []; this.decals = []; this.sparks = [];
    this.tracerGeo = new THREE.CylinderGeometry(0.006, 0.006, 1, 5, 1, true); this.tracerGeo.rotateX(Math.PI / 2); this.tracerGeo.translate(0, 0, 0.5);
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.flashMat = new THREE.SpriteMaterial({ map: flashTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
    // язычки пламени и искры у глушителя (четыре готовых поворота — без копий материала на каждый выстрел)
    const et = emberTexture();
    this.emberMats = [0.3, 1.7, 3.4, 5.1].map((r) => new THREE.SpriteMaterial({ map: et, rotation: r, depthWrite: false, transparent: true, toneMapped: false }));
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xff7a4a, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
    this.holeMat = new THREE.MeshBasicMaterial({ map: holeTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    this.holeGeo = new THREE.PlaneGeometry(0.07, 0.07);
    this.flashLight = new THREE.PointLight(0xffb060, 0, 6, 2); scene.add(this.flashLight);
    // частицы
    const N = 400;
    this.pGeo = new THREE.BufferGeometry();
    this.pPos = new Float32Array(N * 3); this.pCol = new Float32Array(N * 3);
    this.pGeo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    this.pGeo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.pVel = new Float32Array(N * 3); this.pLife = new Float32Array(N); this.pN = N; this.pHead = 0;
    this.points = new THREE.Points(this.pGeo, new THREE.PointsMaterial({ size: 0.03, map: dotTexture(), alphaTest: 0.05, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.points.frustumCulled = false; scene.add(this.points);
    this.pPos.fill(-9999);
    this.smoke = new Smoke(scene); this._dustN = 0;
    this.booms = []; this.boomLife = 0;
    this.boomMat = new THREE.SpriteMaterial({ map: boomTexture(), color: 0xffd080, depthWrite: false, transparent: true, toneMapped: false, fog: false });
    this.glowMat = new THREE.SpriteMaterial({ map: this.flashMat.map, color: 0xffb060, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
  }

  // взрыв бомбы: огненный шар из ярких пятен, вспышка света, искры и столб тёмного дыма, который медленно всплывает
  explosion(pos) {
    // огненные клубы: горячие (бело-жёлтые) в центре, быстро растут, темнеют до оранжево-красного и всплывают
    for (let i = 0; i < 11; i++) {
      const s = new THREE.Sprite(this.boomMat.clone());
      const a = Math.random() * 6.28, r = i ? 0.6 + Math.random() * 1.6 : 0;
      s.position.set(pos.x + Math.cos(a) * r, pos.y + 0.5 + Math.random() * (i ? 2.6 : 0.8), pos.z + Math.sin(a) * r);
      s.material.rotation = Math.random() * 6;
      const life = 0.55 + Math.random() * 0.45;
      s.userData = { life, max: life, s0: 1 + Math.random(), s1: 4.5 + Math.random() * 3.5, vy: 1.2 + Math.random() * 2.2, dl: i ? Math.random() * 0.12 : 0 };
      s.scale.setScalar(s.userData.s0); s.visible = !s.userData.dl;
      this.scene.add(s); this.booms.push(s);
    }
    // вспышка-ореол (свечение поверх всего)
    const gl = new THREE.Sprite(this.glowMat.clone());
    gl.position.set(pos.x, pos.y + 1.2, pos.z);
    gl.userData = { life: 0.3, max: 0.3, s0: 7, s1: 15, vy: 0, glow: true };
    gl.scale.setScalar(7); this.scene.add(gl); this.booms.push(gl);
    const S = this.smoke, lo = settings.particles === 0, n = lo ? 10 : 22;
    // тёмный дым — столб и клубы
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, v = 1 + Math.random() * 3;
      S.add(pos.x + rr(1.4), pos.y + 0.5 + Math.random() * 2.2, pos.z + rr(1.4), Math.cos(a) * v, 2 + Math.random() * 4.5, Math.sin(a) * v,
        { s0: 1.4, s1: 5 + Math.random() * 4, ts: 0.6, a: 0.62 + Math.random() * 0.2, fi: 0.1, dl: 0.12 + Math.random() * 0.35, life: 4.5 + Math.random() * 3, hold: 0.3, drag: 1.2, rise: 0.7, c: 0.045 + Math.random() * 0.06, vr: 0.4 });
    }
    // пылевое кольцо по земле
    for (let i = 0, m = lo ? 8 : 16; i < m; i++) {
      const a = i / m * 6.28 + rr(0.2), v = 7 + Math.random() * 5;
      S.add(pos.x, pos.y + 0.2, pos.z, Math.cos(a) * v, 0.4 + Math.random() * 0.8, Math.sin(a) * v,
        { s0: 0.8, s1: 3.5 + Math.random() * 2, ts: 0.5, a: 0.32 + Math.random() * 0.12, fi: 0.04, life: 2.5 + Math.random() * 1.5, hold: 0.25, drag: 2.2, rise: 0.25, c: 0.42 + Math.random() * 0.1, vr: 0.5 });
    }
    for (let k = 0; k < 10; k++) this.impact(pos.clone().add(new THREE.Vector3(rr(0.5), 0.3, rr(0.5))), new THREE.Vector3(rr(1), 0.8 + Math.random(), rr(1)).normalize(), 'spark');
    if (settings.dynLights) { this.flashLight.position.set(pos.x, pos.y + 2, pos.z); this.flashLight.distance = 45; this.flashLight.intensity = 90; this.boomLife = 0.7; }
  }

  tracer(from, to, color) {
    const len = from.distanceTo(to); if (len < 0.3) return;
    const m = new THREE.Mesh(this.tracerGeo, color ? this.tracerMat.clone() : this.tracerMat);
    if (color) m.material.color.set(color);
    m.position.copy(from); m.lookAt(to); m.scale.set(1, 1, len);
    m.userData.life = 0.07; m.userData.len = len;
    this.scene.add(m); this.tracers.push(m);
  }

  muzzleFlash(pos, dir, silenced) {
    if (silenced) return this.silencedPuff(pos, dir);
    const s = new THREE.Sprite(this.flashMat);
    s.position.copy(pos).addScaledVector(dir, 0.04);
    const k = 0.08 + Math.random() * 0.06; s.scale.set(k, k, k); s.material.rotation = Math.random() * 6;
    s.userData.life = 0.05; this.scene.add(s); this.flashes.push(s);
    if (settings.dynLights) { this.flashLight.position.copy(pos); this.flashLight.intensity = 1.6; this.flashLife = 0.05; }
    this.muzzleSmoke(pos, dir);
  }

  // выстрел с глушителем (видео CF, USP-S): 3–4 маленьких оранжевых язычка перед дулом на два кадра, пара тонких искр
  // и рваный белый дымок, который расходится и тает за ~0.2 с (сильнее — не на каждом выстреле)
  silencedPuff(pos, dir) {
    const S = this.smoke, lo = settings.particles === 0;
    const t = _st.set(0, 1, 0).cross(dir).normalize(), b = _sb.crossVectors(dir, t);
    const add = (o, life, vx, vy, vz) => { o.userData.life = life; o.userData.v = [vx, vy, vz]; this.scene.add(o); this.flashes.push(o); };
    for (let i = 0, n = lo ? 2 : 3 + (Math.random() < 0.5 ? 1 : 0); i < n; i++) {
      const s = new THREE.Sprite(this.emberMats[(Math.random() * this.emberMats.length) | 0]);
      const a = Math.random() * 6.28, r = 0.02 + Math.random() * 0.055, u = Math.cos(a) * r, w = Math.sin(a) * r, f = 0.1 + Math.random() * 0.16;
      s.position.set(pos.x + dir.x * f + t.x * u + b.x * w, pos.y + dir.y * f + t.y * u + b.y * w, pos.z + dir.z * f + t.z * u + b.z * w);
      const k = 0.038 + Math.random() * 0.026; s.scale.set(k * 1.25, k, 1);
      const v = 9; add(s, 0.034 + Math.random() * 0.012, (t.x * u + b.x * w) * v, (t.y * u + b.y * w) * v + 0.5, (t.z * u + b.z * w) * v);
    }
    for (let i = 0, n = lo ? 0 : 1 + (Math.random() * 2.4 | 0); i < n; i++) {
      const m = new THREE.Mesh(this.tracerGeo, this.sparkMat), a = Math.random() * 6.28, sp = 1.2 + Math.random() * 2.2, c = Math.cos(a) * sp, d = Math.sin(a) * sp, fw = 0.8 + Math.random() * 1.6;
      const vx = dir.x * fw + t.x * c + b.x * d, vy = dir.y * fw + t.y * c + b.y * d, vz = dir.z * fw + t.z * c + b.z * d;
      m.position.set(pos.x + dir.x * 0.05 + vx * 0.012, pos.y + dir.y * 0.05 + vy * 0.012, pos.z + dir.z * 0.05 + vz * 0.012);
      m.lookAt(m.position.x + vx, m.position.y + vy, m.position.z + vz); m.scale.set(0.14, 0.14, 0.02 + Math.random() * 0.045);
      add(m, 0.035 + Math.random() * 0.05, vx, vy, vz);
    }
    const dense = Math.random() < 0.55 ? 1 : 0.5;
    for (let i = 0, n = lo ? 1 : 3; i < n; i++) {
      const f = 0.09 + i * 0.05, v = 0.7 + i * 0.35;
      S.add(pos.x + dir.x * f + rr(0.02), pos.y + dir.y * f + rr(0.02), pos.z + dir.z * f + rr(0.02),
        dir.x * v + t.x * rr(0.35) + b.x * rr(0.3), dir.y * v + t.y * rr(0.35) + b.y * rr(0.3) + 0.08, dir.z * v + t.z * rr(0.35) + b.z * rr(0.3),
        { s0: 0.09, s1: 0.23 + Math.random() * 0.08, ts: 0.06, a: (0.5 - i * 0.08) * dense, dl: 0.012, fi: 0.022, life: 0.2 + Math.random() * 0.07, hold: 0.15, drag: 7, rise: 0.25, c: 0.95, vr: 1.2, wisp: true });
    }
  }

  // дымок у дула (видео CF): в кадре выстрела и 2–3 кадра после у мушки белый клуб, уходит вперёд по стволу и вверх
  // и тает за ~0.07–0.1 с; вокруг — слабая зернистая дымка ещё ~0.1 с
  muzzleSmoke(pos, dir) {
    const S = this.smoke, lo = settings.particles === 0, x = pos.x + dir.x * 0.05, y = pos.y + dir.y * 0.05, z = pos.z + dir.z * 0.05;
    const dense = Math.random() < 0.5;   // в CF плотный белый клуб — не на каждом выстреле
    S.add(x, y, z, dir.x * 1.6 + rr(0.15), dir.y * 1.6 + 0.2 + rr(0.1), dir.z * 1.6 + rr(0.15),
      { s0: 0.05, s1: 0.14, ts: 0.03, a: dense ? 0.35 + Math.random() * 0.2 : 0.14, fi: 0.008, life: 0.07, hold: 0.25, drag: 9, rise: 0.6, c: 0.95, vr: 4 });
    for (let i = lo ? 1 : 0; i < 2; i++) {
      const v = 0.7 + i * 0.6;
      S.add(x + rr(0.015), y + rr(0.015), z + rr(0.015), dir.x * v + rr(0.15), dir.y * v + 0.35 + rr(0.1), dir.z * v + rr(0.15),
        { s0: 0.12, s1: 0.4, ts: 0.05, a: 0.085, fi: 0.012, life: 0.13, hold: 0.2, drag: 5, rise: 0.8, c: 0.82, vr: 2 });
    }
  }

  // пыль от пули (видео CF: камера вниз ~45°, пуля в землю за ~2.3 м; подогнано по кадрам — высота, ширина, яркость):
  // к 0.02–0.05 с — бледное пятнышко, с ~0.05 с растёт столб — к 0.12 с ~0.35 м шириной и ~0.8 м вверх, к 0.22 с
  // его верх ещё всплывает, и к 0.25 с столб тает; остаётся низкая дымка, её сносит вбок, к ~0.5–0.6 с пропадает.
  // В стену — тот же клуб по нормали, но короче. Дробь — меньше клубов (не больше ~6 за кадр).
  dust(point, normal, k = 1) {
    if (++this._dustN > 6) return;
    if (this._dustN > 2) k *= 0.6;
    const S = this.smoke, lo = settings.particles === 0;
    const n = _sn.copy(normal).normalize(), sp = 0.55 + 0.45 * Math.max(0, n.y);
    const t = _st.set(1, 0, 0); if (Math.abs(n.x) > 0.9) t.set(0, 0, 1); t.cross(n).normalize(); const b = _sb.crossVectors(n, t);
    const at = (h, j) => [point.x + n.x * h + t.x * rr(j) + b.x * rr(j), point.y + n.y * h + t.y * rr(j) + b.y * rr(j), point.z + n.z * h + t.z * rr(j) + b.z * rr(j)];
    const L3 = (f) => [n.x * f, n.y * f, n.z * f];
    let p = at(0.01, 0.01);
    S.add(p[0], p[1], p[2], n.x * 0.4, n.y * 0.4, n.z * 0.4, { lift: L3(0.3), s0: 0.08 * k, s1: 0.2 * k, ts: 0.05, a: 0.24, fi: 0.03, life: 0.1, hold: 0.3, drag: 6, c: 0.9 });
    // [скорость по нормали, размер от, до, прозрачность, жизнь, доля удержания, торможение, всплытие]
    const col = lo ? [[3.5, 0.2, 1.3, 0.17, 0.26, 0.25, 10, 2]] :
      [[1.2, 0.2, 0.75, 0.1, 0.22, 0.2, 8, 0.5], [3.5, 0.2, 1.2, 0.13, 0.25, 0.25, 10, 2], [6.5, 0.18, 1.2, 0.13, 0.27, 0.3, 13, 4]];
    for (const [v0, s0, s1, a, life, hold, drag, rise] of col) {
      p = at(0.01, 0.03); const v = v0 * sp * k;
      S.add(p[0], p[1], p[2], n.x * v + rr(0.3) * k, n.y * v + v0 * 0.08 * k, n.z * v + rr(0.3) * k,
        { lift: L3(0.3), s0: s0 * k, s1: s1 * k, ts: 0.25, a, dl: 0.05, fi: 0.05, life, hold, drag, rise: rise * k, c: 0.78 + rr(0.06) });
    }
    // остаток облака: широкая бледная дымка, её сносит вбок
    p = at(0.02, 0.04); const wa = Math.random() * 6.28, wv = 0.35 + Math.random() * 0.25, wc = Math.cos(wa) * wv, ws = Math.sin(wa) * wv;
    S.add(p[0], p[1], p[2], n.x * 0.15 * k + t.x * wc + b.x * ws, n.y * 0.15 * k + t.y * wc + b.y * ws, n.z * 0.15 * k + t.z * wc + b.z * ws,
      { lift: L3(0.12), s0: 0.5 * k, s1: 1.25 * k, ts: 0.4, a: 0.12, dl: 0.09, fi: 0.1, life: 0.6, hold: 0.25, drag: 1.2, c: 0.76 });
  }

  impact(point, normal, kind = 'wall') {
    const count = [3, 8, 14][settings.particles] || 4;
    const col = kind === 'blood' ? [0.7, 0.02, 0.02] : [1.0, 0.75, 0.35];
    if (kind === 'spark') {   // искры взрыва: много, быстро и далеко
      for (let i = 0; i < count * 3; i++) {
        const j = this.pHead; this.pHead = (this.pHead + 1) % this.pN;
        this.pPos[j * 3] = point.x; this.pPos[j * 3 + 1] = point.y; this.pPos[j * 3 + 2] = point.z;
        const sp = 6 + Math.random() * 10;
        this.pVel[j * 3] = (normal.x + rr(1.2)) * sp; this.pVel[j * 3 + 1] = (normal.y + Math.random()) * sp; this.pVel[j * 3 + 2] = (normal.z + rr(1.2)) * sp;
        this.pCol[j * 3] = 1; this.pCol[j * 3 + 1] = 0.6; this.pCol[j * 3 + 2] = 0.2;
        this.pLife[j] = 0.5 + Math.random() * 0.8;
      }
      return;
    }
    for (let i = 0; i < count; i++) {
      const j = this.pHead; this.pHead = (this.pHead + 1) % this.pN;
      this.pPos[j * 3] = point.x; this.pPos[j * 3 + 1] = point.y; this.pPos[j * 3 + 2] = point.z;
      const sp = kind === 'blood' ? 1.2 : 3;
      this.pVel[j * 3] = (normal.x + (Math.random() - 0.5) * 1.4) * sp;
      this.pVel[j * 3 + 1] = (normal.y + Math.random() * 0.8) * sp;
      this.pVel[j * 3 + 2] = (normal.z + (Math.random() - 0.5) * 1.4) * sp;
      this.pCol[j * 3] = col[0]; this.pCol[j * 3 + 1] = col[1]; this.pCol[j * 3 + 2] = col[2];
      this.pLife[j] = 0.25 + Math.random() * 0.3;
    }
    if (kind === 'wall' && settings.decals > 0) {
      const d = new THREE.Mesh(this.holeGeo, this.holeMat);
      d.position.copy(point).addScaledVector(normal, 0.004);
      d.lookAt(point.clone().add(normal)); d.rotateZ(Math.random() * 6);
      this.scene.add(d); this.decals.push(d);
      while (this.decals.length > settings.decals) this.scene.remove(this.decals.shift());
    }
  }

  clearDecals() { for (const d of this.decals) this.scene.remove(d); this.decals = []; this.smoke.clear(); }

  update(dt, eye) {
    this._dustN = 0; this.smoke.update(dt, eye);
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i]; t.userData.life -= dt;
      t.material.opacity = Math.max(0, t.userData.life / 0.07) * 0.85;
      if (t.userData.life <= 0) { this.scene.remove(t); if (t.material !== this.tracerMat) t.material.dispose(); this.tracers.splice(i, 1); }
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i], v = f.userData.v; f.userData.life -= dt;
      if (v) { f.position.x += v[0] * dt; f.position.y += v[1] * dt; f.position.z += v[2] * dt; }
      if (f.userData.life <= 0) { this.scene.remove(f); this.flashes.splice(i, 1); }
    }
    if (this.boomLife > 0) {
      this.boomLife -= dt; const k = Math.max(0, this.boomLife / 0.7);
      this.flashLight.intensity = 90 * k * k;
      if (this.boomLife <= 0) { this.flashLight.distance = 6; this.flashLight.intensity = 0; }
    } else if (this.flashLife > 0) { this.flashLife -= dt; this.flashLight.intensity = this.flashLife > 0 ? 1.6 * this.flashLife / 0.05 : 0; }
    for (let i = this.booms.length - 1; i >= 0; i--) {
      const b = this.booms[i], u = b.userData;
      if (u.dl > 0) { u.dl -= dt; if (u.dl > 0) continue; b.visible = true; }
      u.life -= dt;
      if (u.life <= 0) { this.scene.remove(b); b.material.dispose(); this.booms.splice(i, 1); continue; }
      const f = 1 - u.life / u.max;
      b.scale.setScalar(u.s0 + (u.s1 - u.s0) * (1 - (1 - f) * (1 - f)));
      b.position.y += u.vy * dt;
      if (u.glow) { b.material.opacity = (1 - f) * (1 - f); continue; }
      // горячий бело-жёлтый → оранжевый → тёмно-красный, к концу тает
      b.material.opacity = Math.min(1, (1 - f) * 1.6) * (f < 0.08 ? f / 0.08 : 1);
      b.material.color.setRGB(1 - 0.35 * f * f, Math.max(0.18, 0.8 - 1.1 * f), Math.max(0.04, 0.4 - 0.9 * f));
    }
    let any = false;
    for (let j = 0; j < this.pN; j++) {
      if (this.pLife[j] <= 0) continue;
      any = true; this.pLife[j] -= dt;
      if (this.pLife[j] <= 0) { this.pPos[j * 3 + 1] = -9999; continue; }
      this.pVel[j * 3 + 1] -= 9.8 * dt;
      this.pPos[j * 3] += this.pVel[j * 3] * dt; this.pPos[j * 3 + 1] += this.pVel[j * 3 + 1] * dt; this.pPos[j * 3 + 2] += this.pVel[j * 3 + 2] * dt;
    }
    if (any || this._wasAny) { this.pGeo.attributes.position.needsUpdate = true; this.pGeo.attributes.color.needsUpdate = true; }
    this._wasAny = any;
  }
}

// ---------------- Звук ----------------
const SOUND_PROFILES = {
  pistol: { f: 1800, len: 0.18, gain: 0.8, body: 160 },
  smg: { f: 2400, len: 0.12, gain: 0.6, body: 200 },
  ak: { f: 1400, len: 0.22, gain: 0.9, body: 110 },
  m4: { f: 1700, len: 0.2, gain: 0.85, body: 130 },
  shotgun: { f: 900, len: 0.35, gain: 1.0, body: 70 },
  sniper: { f: 1100, len: 0.55, gain: 1.0, body: 60 },
};

// звуки из файлов (assets/sounds): попадание в голову и смерть. Шлем (hs_helmet) и урон от падения (fall_dmg)
// лежат там же — подключим, когда в игре появятся шлем и урон от падения
const SAMPLES = { hsHit: 'hs_hit', hsKill: 'hs_kill', deathHead: 'death_head', death: 'death', hsHelmet: 'hs_helmet' };

// громкость звуков попадания в голову: сами файлы записаны на 8–14 дБ громче остальных (−2…−6 LUFS против −12…−16),
// поэтому здесь они приглушены примерно до уровня выстрела
const HS_VOL = { hsHit: 0.28, hsKill: 0.3, hsHelmet: 0.22, deathHead: 0.55, click: 0.13 };

export class Audio {
  constructor() { this.ctx = null; this.listener = null; this.buf = {}; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = settings.volume; this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 0.6; this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch { this.ctx = null; return; }
    // файлы грузим сразу (они маленькие), чтобы звук смерти не опаздывал
    for (const [k, f] of Object.entries(SAMPLES)) {
      fetch(`assets/sounds/${f}.mp3`).then((r) => r.arrayBuffer()).then((a) => this.ctx.decodeAudioData(a)).then((b) => { this.buf[k] = b; }).catch(() => {});
    }
  }
  sample(name, vol = 1) {
    const b = this.buf[name]; if (!this.ctx || !b) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = b; g.gain.value = vol; s.connect(g).connect(this.master); s.start();
  }
  headshot(name) { this.sample(name, HS_VOL[name]); }
  // в меня попали: в голову (не насмерть) — звук попадания в голову, в тело — прежний короткий удар
  hurtBy(head) { if (head && this.buf.hsHit) this.headshot('hsHit'); else this.hurt(); }
  // моя смерть: в голову — death5 + «попадание в голову 2», иначе — обычный звук смерти
  myDeath(head) { if (head) { this.headshot('deathHead'); this.headshot('hsKill'); } else this.sample('death', 0.9); }
  setVolume(v) { if (this.master) this.master.gain.value = v; }

  // источник звука в мире: панорама и затухание с расстоянием относительно слушателя {pos, quat}
  panner(pos, listener, ref = 2, roll = 1.1) {
    const pan = this.ctx.createPanner();
    pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = ref; pan.rolloffFactor = roll;
    const rel = pos.clone().sub(listener.pos).applyQuaternion(listener.quat.clone().invert());
    if (pan.positionX) { pan.positionX.value = rel.x; pan.positionY.value = rel.y; pan.positionZ.value = rel.z; } else pan.setPosition(rel.x, rel.y, rel.z);
    pan.connect(this.master); return pan;
  }
  // тон (писк бомбы, клавиши): pos/listener — из точки мира, иначе у самого игрока
  tone(freq, vol = 0.2, len = 0.08, pos = null, listener = null, type = 'square') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(pos && listener ? this.panner(pos, listener, 3, 0.9) : this.master); o.start(t); o.stop(t + len + 0.02);
  }
  // взрыв бомбы: долгий низкий гул шума и удар
  boom(pos, listener) {
    if (!this.ctx || !this.noise) return;
    const t = this.ctx.currentTime, dest = pos && listener ? this.panner(pos, listener, 8, 0.6) : this.master;
    const src = this.ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(1800, t); lp.frequency.exponentialRampToValueAtTime(120, t + 2.2);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(1.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 2.6);
    src.connect(lp).connect(g).connect(dest); src.start(t); src.stop(t + 2.7);
    const o = this.ctx.createOscillator(), og = this.ctx.createGain();
    o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.9);
    og.gain.setValueAtTime(1.4, t); og.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    o.connect(og).connect(dest); o.start(t); o.stop(t + 1.2);
  }

  // pos — мировая позиция (null = свой выстрел), listener — {pos, quat}
  shot(weapon, silenced, pos, listener) {
    if (!this.ctx) return;
    const p = SOUND_PROFILES[weapon] || SOUND_PROFILES.ak;
    const t = this.ctx.currentTime;
    const out = this.ctx.createGain();
    const dest = pos && listener ? this.panner(pos, listener) : this.master;
    out.connect(dest);
    const src = this.ctx.createBufferSource(); src.buffer = this.noise;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass';
    const len = silenced ? p.len * 0.5 : p.len;
    lp.frequency.setValueAtTime(silenced ? 900 : p.f * 2.2, t); lp.frequency.exponentialRampToValueAtTime(silenced ? 300 : 400, t + len);
    const g = silenced ? p.gain * 0.25 : p.gain;
    out.gain.setValueAtTime(g, t); out.gain.exponentialRampToValueAtTime(0.001, t + len);
    src.connect(lp).connect(out); src.start(t); src.stop(t + len + 0.05);
    // «удар» низких частот
    const osc = this.ctx.createOscillator(); const og = this.ctx.createGain();
    osc.frequency.setValueAtTime(p.body * (silenced ? 1.6 : 1), t); osc.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    og.gain.setValueAtTime(silenced ? 0.25 : 0.7, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(og).connect(out); osc.start(t); osc.stop(t + 0.2);
  }
  click(freq = 1200, vol = 0.25, len = 0.04) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime; const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(freq, t); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + len + 0.02);
  }
  reload(dur) { this.click(700, 0.2); setTimeout(() => this.click(500, 0.25), dur * 450); setTimeout(() => this.click(1400, 0.3), dur * 900); }
  hit(head) { this.click(head ? 2400 : 1600, head ? HS_VOL.click : 0.22, 0.05); }
  hurt() { this.click(180, 0.35, 0.12); }
  empty() { this.click(2000, 0.15, 0.02); }
  // свист ножа: шум через полосовой фильтр с «пролётом» частоты
  swing(heavy) {
    if (!this.ctx || !this.noise) return;
    const t = this.ctx.currentTime, len = heavy ? 0.32 : 0.2;
    const src = this.ctx.createBufferSource(); src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.5;
    f.frequency.setValueAtTime(heavy ? 500 : 900, t); f.frequency.exponentialRampToValueAtTime(heavy ? 2200 : 3800, t + len * 0.6);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + len * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(this.master); src.start(t); src.stop(t + len + 0.05);
  }
  // короткий шумовой всплеск через фильтр (металл, шорох)
  noiseBurst(f, q, len, vol, type = 'bandpass') {
    if (!this.ctx || !this.noise) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(); src.buffer = this.noise;
    const fl = this.ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(fl).connect(g).connect(this.master); src.start(t, Math.random() * 0.4); src.stop(t + len + 0.02);
  }
  // звуки перезарядки и осмотра (события клипов из viewarms.js)
  foley(kind) {
    switch (kind) {
      case 'magout': this.noiseBurst(2600, 3, 0.05, 0.28); this.click(820, 0.14, 0.025); break;
      case 'magin': this.noiseBurst(1300, 2, 0.07, 0.32); this.click(1500, 0.22, 0.02); this.click(240, 0.3, 0.06); break;
      case 'tap': this.noiseBurst(450, 1.4, 0.06, 0.3); break;
      case 'cloth': this.noiseBurst(1100, 0.6, 0.2, 0.07, 'lowpass'); break;
      case 'rack': this.noiseBurst(3200, 2, 0.1, 0.22); this.click(1100, 0.16, 0.025); break;
      case 'forward': this.click(1800, 0.26, 0.02); this.noiseBurst(1900, 2.5, 0.06, 0.26); this.click(320, 0.24, 0.05); break;
      case 'shell': this.click(1300, 0.2, 0.02); this.noiseBurst(700, 2, 0.06, 0.22); break;
    }
  }
  // раскрытие/флип балисонга — пара металлических щелчков
  flip(one) { this.click(3200, 0.08, 0.015); if (one) this.click(2600, 0.08, 0.02); else setTimeout(() => this.click(2600, 0.1, 0.02), 180); }
  stab() { this.click(240, 0.3, 0.06); this.click(900, 0.12, 0.03); }
}
