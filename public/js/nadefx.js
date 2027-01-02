// Картинка гранат: клубы (дымовая, огненный шар, копоть) с объёмным светом, пламя по полу, свечение и следы на земле.
// Клубы — один вызов отрисовки: плашки с картой нормалей «цветной капусты», сортированы от дальних к ближним.
import * as THREE from 'three';
import { settings } from './settings.js?v=202701021429';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rng = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
// бесшовный шум
function noise2(G, R) {
  const T = Float32Array.from({ length: G * G }, R);
  return (x, y) => { x = ((x % G) + G) % G; y = ((y % G) + G) % G; const i = x | 0, j = y | 0, u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), i1 = (i + 1) % G, j1 = (j + 1) % G;
    return (T[j * G + i] * (1 - a) + T[j * G + i1] * a) * (1 - b) + (T[j1 * G + i] * (1 - a) + T[j1 * G + i1] * a) * b; };
}
// атлас 2×2: нормаль (rg), высота (b), плотность (a) — куча шаров разного размера, как клубы настоящего дыма
function puffAtlas(S = 160) {
  const d = new Uint8Array(S * 2 * S * 2 * 4), R = rng(77), H = new Float32Array(S * S);
  for (let k = 0; k < 4; k++) {
    const B = [[0, 0, 0, 0.5]]; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + R() * 0.4, r = 0.3 + R() * 0.16; B.push([Math.cos(a) * r, Math.sin(a) * r, R() * 0.12, 0.2 + R() * 0.17]); }
    for (let i = 0; i < 46; i++) { const a = R() * 6.283, r = Math.sqrt(R()) * 0.62; B.push([Math.cos(a) * r, Math.sin(a) * r, 0.42 * (1 - r), 0.09 + R() * 0.13]); }
    const n1 = noise2(8, R), n2 = noise2(16, R), n3 = noise2(32, R);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S, w = (n1(u * 8, v * 8) - 0.5) * 0.09 + (n2(u * 16, v * 16) - 0.5) * 0.05, X = (u * 2 - 1) * 1.02 + w, Y = (v * 2 - 1) * 1.02 + (n1(v * 8 + 3, u * 8) - 0.5) * 0.09;
      let h = 0; for (const b of B) { const q = b[3] * b[3] - (X - b[0]) ** 2 - (Y - b[1]) ** 2; if (q > 0) { const z = b[2] + Math.sqrt(q); h = h > z ? h + Math.max(0, 0.05 - (h - z)) * 0.5 : z + Math.max(0, 0.05 - (z - h)) * 0.5; } }
      H[y * S + x] = h > 0 ? h + (n2(u * 16, v * 16) - 0.5) * 0.05 + (n3(u * 32, v * 32) - 0.5) * 0.035 : 0;
    }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const g = (a, b) => H[Math.max(0, Math.min(S - 1, b)) * S + Math.max(0, Math.min(S - 1, a))], h = g(x, y), st = S / 4;
      let nx = -(g(x + 1, y) - g(x - 1, y)) * st * 0.75, ny = -(g(x, y + 1) - g(x, y - 1)) * st * 0.75; const l = Math.hypot(nx, ny, 1), e = Math.max(0, Math.min(1, (1 - Math.hypot(x / S * 2 - 1, y / S * 2 - 1)) * 9));
      const o = ((k >> 1) * S + y) * S * 2 * 4 + ((k & 1) * S + x) * 4, a = Math.max(0, Math.min(1, h * 2.1)); d[o] = (nx / l * 0.5 + 0.5) * 255; d[o + 1] = (ny / l * 0.5 + 0.5) * 255; d[o + 2] = Math.min(1, h) * 255; d[o + 3] = Math.pow(a, 1.25) * e * 255;
    }
  }
  const t = new THREE.DataTexture(d, S * 2, S * 2, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
function noiseTex(S = 128) {
  const d = new Uint8Array(S * S * 4), R = rng(31), L = [4, 8, 16, 32].map((g) => [g, noise2(g, R), noise2(g, R)]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let a = 0, b = 0, w = 0.55; for (const [g, p, q] of L) { a += p(x / S * g, y / S * g) * w; b += q(x / S * g, y / S * g) * w; w *= 0.5; } const o = (y * S + x) * 4; d[o] = a * 250; d[o + 1] = b * 250; d[o + 2] = 0; d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const quad = (N, at) => {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [k, n] of at) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(N * n), n).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; return g;
};
// цвет пламени: красный → оранжевый → бело-жёлтый
const RAMP = 'vec3 ramp(float t){ return vec3(1.0,0.11,0.01)*smoothstep(0.0,0.3,t)*1.1 + vec3(0.95,0.34,0.03)*smoothstep(0.2,0.62,t)*1.6 + vec3(0.6,0.55,0.26)*smoothstep(0.52,1.0,t)*2.4; }';
const TAIL = '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>';

/** Клубы. Элемент списка: { x,y,z, s размер, rot, a плотность 0..1, c яркость, heat накал 0..1, o [x,y,z] — наружу от центра облака } */
class Clouds {
  constructor(scene, N) {
    this.N = N; this.list = []; this.ord = [];
    const g = this.geo = quad(N, [['iPos', 4], ['iPar', 4], ['iOut', 4], ['iFl', 2]]);
    this.mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, sun: { value: V(0, 1, 0) }, sunC: { value: new THREE.Color(1, 0.95, 0.86) }, skyC: { value: new THREE.Color(0.62, 0.66, 0.72) }, gndC: { value: new THREE.Color(0.36, 0.34, 0.31) } }]),
      vertexShader: `attribute vec4 iPos, iPar, iOut; attribute vec2 iFl; varying vec2 vUv, vFl; varying vec4 vP; varying vec3 vO; varying vec3 vR, vU, vF; varying float vN;
        #include <fog_pars_vertex>
        void main(){ float v = floor(iOut.w); vUv = (uv + vec2(mod(v, 2.0), floor(v * 0.5))) * 0.5; vFl.y = iFl.y; vP = iPar; vO = iOut.xyz;
          vec4 mvPosition = viewMatrix * vec4(iPos.xyz, 1.0); float s = iPos.w, d0 = max(-mvPosition.z, 1e-3), k = (d0 - min(s * 0.3, d0 * 0.4)) / d0; mvPosition.xyz *= k;
          float c = cos(iPar.x), q = sin(iPar.x); vec2 p = position.xy * s * k; vec2 e = vec2(c * p.x - q * p.y, q * p.x + c * p.y); mvPosition.xy += e;
          vFl.x = iPos.y + (e.x * viewMatrix[1][0] + e.y * viewMatrix[1][1]) / k - iFl.x;
          vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vF = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
          vR = X * c + Y * q; vU = Y * c - X * q; vN = smoothstep(0.25, 1.1, d0); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 sun, sunC, skyC, gndC; varying vec2 vUv, vFl; varying vec4 vP; varying vec3 vO, vR, vU, vF; varying float vN;
        #include <fog_pars_fragment>
        ${RAMP}
        void main(){ vec4 t = texture2D(map, vUv); float e = 1.0 - vP.y, a = smoothstep(e * 0.92, e * 0.92 + 0.3, t.a) * min(1.0, vP.y * 1.6) * vN * smoothstep(0.0, 0.3, vFl.x); if (a < 0.004) discard;
          vec2 q = t.xy * 2.0 - 1.0; vec3 n = normalize(vR * q.x + vU * q.y + vF * 0.55 + vO * 1.1);
          float l = max(0.0, dot(n, sun) * 0.7 + 0.3), h = n.y * 0.5 + 0.5; vec3 c = (mix(gndC, skyC, h) * (0.72 + 0.4 * t.z) + sunC * l * l * 0.62) * vP.z * mix(vec3(1.0), vec3(1.06, 0.83, 0.6), vFl.y);
          float heat = vP.w; if (heat > 0.001) { vec3 f = ramp(clamp(heat * (0.35 + 1.0 * t.z) , 0.0, 1.0)); c = mix(c, f * 1.5, smoothstep(0.06, 0.45, heat * (0.35 + t.z))); }
          gl_FragColor = vec4(c, a);
          ${TAIL}
        }`, transparent: true, depthWrite: false, fog: true });
    this.mat.uniforms.map.value = puffAtlas();
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false; scene.add(this.mesh);
  }
  draw(eye, sets) {
    const L = this.ord; L.length = 0; for (const s of sets) for (const p of s) if (p.a > 0.01 && p.s > 0.01) { p.dq = (p.x - eye.x) ** 2 + (p.y - eye.y) ** 2 + (p.z - eye.z) ** 2; L.push(p); }
    L.sort((a, b) => b.dq - a.dq); const n = Math.min(L.length, this.N), off = L.length - n, at = this.geo.attributes, P = at.iPos.array, Q = at.iPar.array, O = at.iOut.array, Fl = at.iFl.array;
    for (let i = 0; i < n; i++) { const p = L[off + i], j = i * 4; P[j] = p.x; P[j + 1] = p.y; P[j + 2] = p.z; P[j + 3] = p.s; Q[j] = p.rot; Q[j + 1] = p.a; Q[j + 2] = p.c; Q[j + 3] = p.heat || 0; O[j] = p.o?.[0] || 0; O[j + 1] = p.o?.[1] || 0; O[j + 2] = p.o?.[2] || 0; O[j + 3] = p.v + 0.5; Fl[i * 2] = p.fy ?? -1e4; Fl[i * 2 + 1] = p.w || 0; }
    this.geo.instanceCount = n; this.mesh.visible = n > 0; if (n) for (const k of ['iPos', 'iPar', 'iOut', 'iFl']) { at[k].clearUpdateRanges(); at[k].addUpdateRange(0, n * at[k].itemSize); at[k].needsUpdate = true; }
  }
}
/** Языки пламени: плашки, повёрнутые к камере вокруг вертикали; форму делает бегущий вверх шум. { x,y,z основание, w ширина, h высота, k сила 0..1, seed } */
class Flames {
  constructor(scene, N, layer) {
    this.N = N; const g = this.geo = quad(N, [['iPos', 4], ['iPar', 4]]);
    this.mat = new THREE.ShaderMaterial({ uniforms: { map: { value: Flames.tex ||= noiseTex() }, time: { value: 0 } },
      vertexShader: `attribute vec4 iPos, iPar; varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = iPar.yzw; vec3 c = (modelMatrix * vec4(iPos.xyz, 1.0)).xyz; vec3 v = cameraPosition - c; vec3 f = normalize(vec3(v.x, v.y * 0.1, v.z)); vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f)); vec3 u = cross(f, r);
        vec3 p = c + r * position.x * iPos.w + u * (position.y + 0.42) * iPar.x; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform sampler2D map; uniform float time; varying vec2 vUv; varying vec3 vP; ${RAMP}
        float N(float v){ return clamp((v - 0.5) * 1.9 + 0.5, 0.0, 1.0); }
        void main(){ float y = vUv.y, sd = vP.y, sp = 0.9 + 0.25 * fract(sd * 7.0); float n1 = N(texture2D(map, vec2(vUv.x * 0.5 + sd, y * 0.4 - time * 0.62 * sp)).r), n2 = N(texture2D(map, vec2(vUv.x * 1.15 - sd * 3.0, y * 0.75 - time * 1.25 * sp)).g);
          float x = (vUv.x - 0.5) * 2.0 + (n1 - 0.5) * 0.95 * y, win = 1.0 - smoothstep(0.35, 0.98, abs(x)); float tg = N(texture2D(map, vec2(x * 0.55 + sd * 5.0, time * 0.3 + sd)).r);
          float h = win * (0.3 + 0.72 * tg), v = 1.0 - y / max(h, 0.02); float t = clamp(v * 1.15 + (n2 - 0.52) * (0.75 + y) + (n1 - 0.5) * 0.35, 0.0, 1.0) * smoothstep(0.0, 0.22, v + 0.3) * win; t = clamp(t * vP.x - (1.0 - vP.x) * 0.45, 0.0, 1.0) * smoothstep(0.0, 0.13, y) * (1.0 - smoothstep(0.86, 1.0, y));
          if (t < 0.02) discard; vec3 c = ramp(0.1 + t * t * 0.28 + t * 0.36) * 0.95 * vP.z; float a = smoothstep(0.02, 0.45, t) * 0.94; gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * a, a * 0.93); }`,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.visible = false; if (layer) this.mesh.layers.set(layer); scene?.add(this.mesh);
  }
  draw(t, L, eye) {
    this.mat.uniforms.time.value = t % 1000; if (eye && L.length > 1) { for (const p of L) p.d = (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2; L.sort((a, b) => b.d - a.d); }
    const n = Math.min(this.N, L.length), P = this.geo.attributes.iPos, Q = this.geo.attributes.iPar;
    for (let i = 0; i < n; i++) { const p = L[i], j = i * 4; P.array[j] = p.x; P.array[j + 1] = p.y; P.array[j + 2] = p.z; P.array[j + 3] = p.w; Q.array[j] = p.h; Q.array[j + 1] = p.k; Q.array[j + 2] = p.seed; Q.array[j + 3] = p.b ?? 1; }
    this.geo.instanceCount = n; this.mesh.visible = n > 0; if (n) { P.needsUpdate = true; Q.needsUpdate = true; }
  }
}
// пятна на полу: свечение огня (складывается) и копоть (затемняет)
class Spots {
  constructor(scene, N, glow) {
    this.N = N; this.L = []; const g = this.geo = quad(N, [['iPos', 4], ['iNor', 4]]);
    this.mat = new THREE.ShaderMaterial({ uniforms: { map: { value: Flames.tex ||= noiseTex() }, time: { value: 0 } }, vertexShader: `attribute vec4 iPos, iNor; varying vec2 vUv; varying float vK; varying vec2 vW; void main(){ vUv = uv * 2.0 - 1.0; vK = iNor.w; vec3 n = iNor.xyz, r = normalize(cross(n, abs(n.z) < 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0))), u = cross(r, n); vec3 p = iPos.xyz + (r * position.x + u * position.y) * iPos.w + n * 0.012; vW = p.xz; vec4 mv = viewMatrix * vec4(p, 1.0); mv.xyz *= 0.9985; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: glow ? `uniform sampler2D map; uniform float time; varying vec2 vUv, vW; varying float vK; void main(){ float r = length(vUv), n = texture2D(map, vW * 0.35 + vec2(0.0, time * 0.25)).r; float a = pow(max(0.0, 1.0 - r), 1.6) * vK * (0.55 + n * 0.9); gl_FragColor = vec4(vec3(1.0, 0.36, 0.06) * a * 0.62, 1.0); }`
        : `uniform sampler2D map; varying vec2 vUv, vW; varying float vK; void main(){ float r = length(vUv), n = texture2D(map, vW * 0.6).r * 0.6 + texture2D(map, vW * 2.3).g * 0.4; float a = smoothstep(1.0, 0.25, r + (n - 0.5) * 0.9) * vK; if (a < 0.01) discard; gl_FragColor = vec4(0.012, 0.01, 0.008, a); }`,
      transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = glow ? 1 : 0; this.mesh.visible = false; scene.add(this.mesh);
  }
  draw(t, L) {
    this.mat.uniforms.time.value = t % 1000; const n = Math.min(this.N, L.length), P = this.geo.attributes.iPos, Q = this.geo.attributes.iNor;
    for (let i = 0; i < n; i++) { const p = L[i], j = i * 4; P.array[j] = p.x; P.array[j + 1] = p.y; P.array[j + 2] = p.z; P.array[j + 3] = p.r * 2; Q.array[j] = p.n.x; Q.array[j + 1] = p.n.y; Q.array[j + 2] = p.n.z; Q.array[j + 3] = p.k; }
    this.geo.instanceCount = n; this.mesh.visible = n > 0; if (n) { P.needsUpdate = true; Q.needsUpdate = true; }
  }
}
const R = Math.random, sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class NadeFX {
  constructor(scene, fx, world) {
    this.scene = scene; this.fx = fx; this.world = world; this.t = 0;
    this.clouds = new Clouds(scene, 900); this.flames = new Flames(scene, 320); this.glow = new Spots(scene, 220, true); this.burn = new Spots(scene, 160, false);
    this.puffs = []; this.scorch = []; this.F = []; this.G = []; this.B = [];
    // серая пелена, когда камера внутри дыма: рисуется до рук, поэтому руки видны
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShaderMaterial({ uniforms: { k: { value: 0 }, c: { value: new THREE.Color(0.6, 0.61, 0.62) }, map: { value: Flames.tex }, time: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float k, time; uniform vec3 c; uniform sampler2D map; varying vec2 vUv; void main(){ float n = texture2D(map, vUv * 0.9 + vec2(time * 0.012, -time * 0.02)).r * 0.6 + texture2D(map, vUv * 2.2 - vec2(time * 0.02, time * 0.01)).g * 0.4; gl_FragColor = vec4(c * (0.8 + 0.42 * n), k * min(1.0, 0.9 + 0.2 * n));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', transparent: true, depthTest: false, depthWrite: false }));
    this.veil.position.z = -0.3; this.veil.renderOrder = 50; this.veil.frustumCulled = false; this.veil.visible = false;
  }
  get lo() { return settings.particles === 0 || settings.preset === 'low'; }
  clear() { this.puffs.length = 0; this.scorch.length = 0; }
  puff(o) { if (this.puffs.length > 260) this.puffs.shift(); this.puffs.push({ t: -(o.dl || 0), v: R() * 4 | 0, rot: R() * 6.28, vr: (R() - 0.5) * 0.8, vx: 0, vy: 0, vz: 0, drag: 2, rise: 0, heat0: 0, hl: 0.3, c: 0.8, hold: 0.3, fi: 0.05, a: 0, s: 0, ...o }); }
  spot(x, y, z, n, r, k, life) { this.scorch.push({ x, y, z, n, r, k0: k, k, t: 0, life }); if (this.scorch.length > 40) this.scorch.shift(); }

  // осколочная: вспышка, огненный шар с копотью, земля кольцом, искры, след на полу
  he(p, n) {
    const fy = n ? p.y - 0.02 : undefined;
    const lo = this.lo, N = lo ? 9 : 18, fx = this.fx;
    for (let i = 0; i < N; i++) { const a = R() * 6.28, e = R() * 1.3 - 0.15, v = 3.5 + R() * 6.5, c = Math.cos(e); this.puff({ x: p.x, y: p.y + 0.15, z: p.z, vx: Math.cos(a) * c * v, vy: Math.sin(e) * v + 1.2, vz: Math.sin(a) * c * v, drag: 5.5, rise: 1.1, s0: 0.35, s1: 1.5 + R() * 1.1, ts: 0.16, life: 1.3 + R() * 1.1, hold: 0.25, k: 0.95, heat0: 1.15, hl: 0.1 + R() * 0.1, c: 0.1 + R() * 0.09, c1: 0.2, w: 1, fy }); }
    for (let i = 0, M = lo ? 7 : 14; i < M; i++) { const a = i / M * 6.28 + R() * 0.3, v = 6 + R() * 5; this.puff({ x: p.x, y: p.y + 0.1, z: p.z, vx: Math.cos(a) * v, vy: 0.7 + R(), vz: Math.sin(a) * v, drag: 4, rise: 0.15, s0: 0.3, s1: 1.2 + R() * 0.9, ts: 0.3, life: 1.6 + R() * 1.2, hold: 0.12, k: 0.45, c: 0.55, c1: 0.62, w: 1, fy }); }
    for (let i = 0; i < (lo ? 4 : 9); i++) fx.impact(V(p.x + (R() - 0.5) * 0.4, p.y + 0.2, p.z + (R() - 0.5) * 0.4), V(R() - 0.5, 0.5 + R(), R() - 0.5).normalize(), 'spark');
    this.flash(p, 5.5, 0.16, 0xffb870); if (n) this.spot(p.x, p.y, p.z, n, 1.15, 0.6, 30);
    this.light(p, 22, 60, 0.35);
  }
  // световая: белый шар и редкий дымок
  bang(p) { this.flash(p, 9, 0.2, 0xffffff); this.flash(p, 3, 0.28, 0xfff4e0); for (let i = 0; i < 6; i++) this.puff({ x: p.x, y: p.y + 0.1, z: p.z, vx: (R() - 0.5) * 3, vy: 0.5 + R() * 1.5, vz: (R() - 0.5) * 3, drag: 3, rise: 0.4, s0: 0.2, s1: 0.8 + R() * 0.4, ts: 0.25, life: 1.5 + R(), k: 0.4, c: 0.85 }); for (let i = 0; i < 5; i++) this.fx.impact(V(p.x, p.y + 0.15, p.z), V(R() - 0.5, 0.3 + R(), R() - 0.5).normalize(), 'spark'); this.light(p, 20, 120, 0.25); }
  pop(p) { this.flash(p, 1.6, 0.1, 0xffc080); for (let i = 0; i < 5; i++) this.puff({ x: p.x, y: p.y + 0.1, z: p.z, vx: (R() - 0.5) * 3, vy: 1 + R(), vz: (R() - 0.5) * 3, drag: 4, rise: 0.4, s0: 0.15, s1: 0.7, ts: 0.2, life: 1 + R() * 0.5, k: 0.5, heat0: 0.7, hl: 0.06, c: 0.4 }); }
  // бутылка разбилась или банка вспыхнула: огненный клуб вверх и чёрный дым
  burst(p, big) { const fy = big ? undefined : p.y - 0.02; const N = this.lo ? 6 : big ? 16 : 11; for (let i = 0; i < N; i++) { const a = R() * 6.28, v = 1.5 + R() * 4; this.puff({ x: p.x, y: p.y + 0.15, z: p.z, vx: Math.cos(a) * v, vy: 1 + R() * 3.5, vz: Math.sin(a) * v, drag: 4, rise: 1.6, s0: 0.3, s1: 1.2 + R() * 0.9, ts: 0.2, life: 1.1 + R() * 0.8, k: 0.9, heat0: 1.1, hl: 0.24 + R() * 0.16, c: 0.1, c1: 0.16, w: 0.3, fy }); } this.flash(p, 4, 0.16, 0xffa040); this.light(p, 14, 30, 0.3); }
  flash(p, s, life, col) { const g = new THREE.Sprite(this.fx.glowMat.clone()); g.material.color.setHex(col); g.position.set(p.x, p.y + 0.25, p.z); g.userData = { life, max: life, s0: s * 0.55, s1: s, vy: 0, glow: true }; g.scale.setScalar(s * 0.55); this.scene.add(g); this.fx.booms.push(g); }
  light(p, d, k, t) { if (settings.dynLights) this.L = { p: V(p.x, p.y + 0.6, p.z), d, k, t, T: t, c: 0xffb060 }; }

  /** smokes, fires — облака и очаги из nades.js; trails — гранаты в полёте с огнём. */
  update(dt, eye, smokes, fires, trails) {
    this.t += dt; const U = this.clouds.mat.uniforms; if (this.world.sunDir) U.sun.value.copy(this.world.sunDir);
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]; p.t += dt; if (p.t >= p.life) { this.puffs.splice(i, 1); continue; } if (p.t < 0) { p.a = 0; continue; }
      const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k + p.rise * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      const u = p.t / p.life; p.s = p.s1 - (p.s1 - p.s0) * Math.exp(-p.t / p.ts) + p.t * 0.25; p.a = p.k * sm(0, p.fi, p.t + 0.02) * (1 - sm(p.hold, 1, u)); p.heat = p.heat0 * Math.exp(-p.t / p.hl); if (p.c1) p.c += (p.c1 - p.c) * Math.min(1, dt * 1.2);
    }
    const sets = [this.puffs]; for (const s of smokes) if (!s.hide) sets.push(s.P); for (const f of fires) sets.push(f.S);
    this.clouds.draw(eye, sets);
    const F = this.F, G = this.G, B = this.B; F.length = G.length = B.length = 0; let li = null, ld = 1e9;
    for (const f of fires) { for (const c of f.C) { if (c.k > 0.02) { for (const q of c.fl) { F.push(q); } G.push(c.gl); } if (c.bk > 0.02) B.push(c.bu); } const d = f.p.distanceToSquared(eye); if (f.k > 0.05 && d < ld) { ld = d; li = f; } }
    for (const q of trails) F.push(q);
    for (let i = this.scorch.length - 1; i >= 0; i--) { const s = this.scorch[i]; s.t += dt; if (s.t > s.life) { this.scorch.splice(i, 1); continue; } s.k = s.k0 * (1 - sm(0.8, 1, s.t / s.life)); B.push(s); }
    this.flames.draw(this.t, F, eye); this.glow.draw(this.t, G); this.burn.draw(this.t, B);
    // свет: общий с вспышками выстрелов источник (лишний источник замедлил бы всю карту)
    const fx = this.fx, l = fx.flashLight;
    if (!(fx.boomLife > 0) && !(fx.flashLife > 0)) {
      if (this.L) { const q = this.L; q.t -= dt; l.position.copy(q.p); l.distance = q.d; l.intensity = q.t > 0 ? q.k * (q.t / q.T) ** 2 : 0; if (q.t <= 0) { this.L = null; l.distance = 6; } this.lit = true; }
      else if (li && settings.dynLights && ld < 900) { l.position.set(li.p.x, li.p.y + 0.9, li.p.z); l.distance = 11; l.intensity = li.k * (13 + 3 * Math.sin(this.t * 17) + 2.5 * Math.sin(this.t * 29 + 1)); this.lit = true; }
      else if (this.lit) { l.intensity = 0; l.distance = 6; this.lit = false; }
    }
  }
  setVeil(k) { const m = this.veil; m.visible = k > 0.01; m.material.uniforms.k.value = k; m.material.uniforms.time.value = this.t; }
}
export { Flames };
