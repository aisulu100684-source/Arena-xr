// Карта: загрузка, варианты качества материалов, коллизии (BVH), точки появления, свет и небо.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { loadGLTF, dropGLTF } from './assets.js?v=202701020952';
import { settings } from './settings.js?v=202701020952';
import { NavGrid } from './nav.js?v=202701020952';
import { MapMats, SPEC } from './mapmat.js?v=202701020952';
import { REV } from './maps/rev.js?v=202701020952';
import { META as SANDS } from './maps/meta-sands.js?v=202701020952';
import { META as CARAVAN } from './maps/meta-caravan.js?v=202701020952';

export const MAPS = {
  sponza: {
    name: 'Палаццо Спонза', desc: 'Детализированный дворец Crytek: арки, колонны, занавеси, внутренний двор',
    baked: true, lite: true, size: 3e6,
    probe: [2.2], skyTop: 0x5e95d6, skyHorizon: 0xdfe4ea, fog: 0xcfd6de,
    sun: { dir: [0.25, 1, 0.12], color: 0xfff0dc, intensity: 4.6 }, hemi: [0xdfe4ee, 0x9a8466, 1.2],
    exclude: () => false, nav: { step: 1, probe: [2.2] },
  },
  arena: {
    name: 'Тренировочная арена', desc: 'Промзона: башня, лестницы, мосты и укрытия. Самая лёгкая карта',
    baked: true, lite: true, size: 1.5e6,
    probe: [1.6, 4.2], skyTop: 0x3b6fb5, skyHorizon: 0xd6dee6, fog: 0xc6d0da,
    sun: { dir: [0.5, 0.75, 0.3], color: 0xfff4e4, intensity: 3.6 }, hemi: [0xdfe4ee, 0x8a8d92, 1.2],
    exclude: () => false, connect: false, nav: { step: 1, probe: [1.6, 4.2] },
  },
  sands: {
    name: 'Пески', desc: 'Пустынный город для закладки бомбы: длинная улица с воротами, площадь с балконом, крытые ходы и двор B',
    baked: true, lite: true, meta: SANDS, size: 3e6,
    probe: [1.6, 3.2], skyTop: 0x3f7ccb, skyHorizon: 0xeadfc6, fog: 0xd6cdbd,
    sun: { dir: [0.62, 0.86, 0.42], color: 0xfff0dc, intensity: 3.9 }, hemi: [0xdfe4ee, 0xc09a66, 1.2],
    exclude: () => false, nav: { step: 1.5, probe: [1.6, 3.4] }, bomb: true, env: 0.16,
  },
  caravan: {
    name: 'Караван-сарай', desc: 'Своя пустынная карта для закладки бомбы: двор A, рынок B, галерея, площадь с колодцем',
    baked: true, lite: true, meta: CARAVAN, size: 3e6,
    probe: [1.6, 3.2], skyTop: 0x4a7fc1, skyHorizon: 0xe8dcc4, fog: 0xd8cfc0,
    sun: { dir: [0.45, 0.8, 0.35], color: 0xffeed8, intensity: 3.9 }, hemi: [0xdfe4ee, 0xc09a66, 1.2],
    exclude: () => false, nav: { step: 1.5, probe: [1.6, 3.2] }, bomb: true, env: 0.16,
  },
};

const _box = new THREE.Box3(), _seg = new THREE.Line3(), _tri = new THREE.Vector3(), _cap = new THREE.Vector3(), _dir = new THREE.Vector3();
const _ray = new THREE.Ray(), _v = new THREE.Vector3(), _eye = new THREE.Vector3();
// построенная карта больше не нужна — освобождаем геометрию, материалы и текстуры
function disposeTree(root) {
  const mats = new Set();
  root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); mats.add(o.userData.origMat || o.material); } });
  for (const m of mats) m.dispose();
  for (const t of root.userData.textures || []) t.dispose();
}

export class World {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer;
    this.root = null; this.bvh = null; this.spawns = []; this.id = null;
    this.matVariants = new Map();
    this.group = new THREE.Group(); scene.add(this.group);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03;
    this.group.add(this.hemi, this.sun, this.sun.target);

    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { map: { value: null }, useMap: { value: 0 }, top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `uniform vec3 top, horizon, sunDir; uniform sampler2D map; uniform float useMap; varying vec3 vDir;
        void main(){ float h = clamp(vDir.y,0.0,1.0); vec3 c = mix(horizon, top, pow(h,0.55));
          if(vDir.y<0.0) c = mix(horizon, horizon*0.55, clamp(-vDir.y*3.0,0.0,1.0));
          float s = max(dot(normalize(vDir), normalize(sunDir)),0.0); c += vec3(1.0,0.9,0.7)*(pow(s,600.0)*4.0 + pow(s,12.0)*0.25);
          if(useMap>0.5){ vec3 d = normalize(vDir); float el = asin(clamp(d.y,-1.0,1.0))/1.5707963; vec2 uv = vec2(atan(d.z,d.x)/6.2831853+0.5, 1.0-clamp(el,0.004,0.998));
            vec2 dx = dFdx(uv), dy = dFdy(uv); dx.x -= floor(dx.x+0.5); dy.x -= floor(dy.x+0.5); c = textureGrad(map, uv, dx, dy).rgb*2.4;
            c = mix(c, horizon, smoothstep(0.09,-0.005,d.y)*0.8); float s2 = max(dot(d,normalize(sunDir)),0.0); c += vec3(1.0,0.93,0.8)*(smoothstep(0.99993,0.99997,s2)*18.0+pow(s2,900.0)*1.2+pow(s2,40.0)*0.10); }
          gl_FragColor = vec4(c,1.0);
          if(useMap>0.5){
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          } }`
    }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -1;
    this.group.add(this.sky);
  }

  // на самых слабых настройках — облегчённая сборка: та же картинка, но меньше работы видеочипу (scripts/maps/lite.py)
  wantLite() { return !settings.textures && !settings.shader; }
  wantKey(id) { return id + (settings.textures ? 1 : 0) + (MAPS[id]?.lite && this.wantLite() ? 'l' : ''); }

  // сменили качество: подменить только картинку карты, столкновения и точки появления те же
  async swapVisual() {
    const id = this.id, key = id && this.wantKey(id); if (!this.mats || !key || key === this.key || this.swapping === key) return;
    const tok = this.loadTok; this.swapping = key;
    try {
      const made = await this.loadBaked(id, this.cfg, settings.textures ? 1 : 0, !!this.cfg.lite && this.wantLite());
      if (tok !== this.loadTok || this.wantKey(id) !== key) { made.mats.dispose(); return; }
      this.setRoot(made); this.key = key; const u = this.sky.material.uniforms; u.map.value = made.mats.sky; this.applyQuality(this.envTex);
    } catch (e) { console.warn('карта в новом качестве не загрузилась', e); } finally { if (this.swapping === key) this.swapping = null; }
    if (tok === this.loadTok && this.wantKey(id) !== this.key && this.wantKey(id) !== key) this.swapVisual();
  }

  setRoot(made) {
    if (this.root && this.root !== made.root) { this.group.remove(this.root); if (this.root.userData.built) disposeTree(this.root); else { this.root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); if (this.url) dropGLTF(this.url); } }
    if (this.mats && this.mats !== made.mats) this.mats.dispose();
    this.mats = made.mats || null; this.url = made.url || null; this.root = made.root; this.group.add(this.root); this.root.updateMatrixWorld(true);
    this.details = null; this._cx = null; this.lite = null; this.sky.renderOrder = -1;
    if (!this.mats) return;
    if (this.mats.lite) { this.setupLite(); return; }
    this.details = []; this.root.traverse((o) => { if (o.isMesh && o.userData.mode === 1) { const s = new THREE.Box3().setFromObject(o).getBoundingSphere(new THREE.Sphere()); this.details.push([o, s.center, s.radius]); } });
  }

  // облегчённая сборка: списки видимого по клеткам и три вида каждой сетки
  setupLite() {
    const L = [], v = this.root.userData.pvs, bin = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); this.root.traverse((o) => { if (o.isMesh && !o.userData.collider) L.push(o); });
    this.lite = { size: v.size, lo: v.lo, dim: v.dim, row: Math.ceil(v.n / 8), tab: new Uint16Array(bin(v.tab).buffer), sets: bin(v.sets), at: -2, L: L.map((o) => ({ o, i: this.root.children.indexOf(o.parent === this.root ? o : o.parent), lod: o.userData.lod || o.parent.userData.lod, box: new THREE.Box3().setFromObject(o), far: o.userData.mode === 2, small: o.userData.mode === 1, see: true, alpha: !!SPEC[o.userData.name]?.alpha, cut: !!SPEC[o.userData.name]?.cut })) };
    this.sky.renderOrder = 900;   // небо — последним: только там, где ничего нет
  }
  cullLite(p, cam) {
    const T = this.lite, c = (k, v) => Math.floor(v / T.size[k]) - T.lo[k], x = c(0, p.x), y = c(1, p.y), z = c(2, p.z), [dx, dy, dz] = T.dim;
    const cell = x < 0 || y < 0 || z < 0 || x >= dx || y >= dy || z >= dz ? 0 : T.tab[(x * dy + y) * dz + z];   // 0 — место без списка: рисуем всё
    if (cell !== T.at) { T.at = cell; const o = (cell - 1) * T.row; for (const e of T.L) e.see = !cell || !!(T.sets[o + (e.i >> 3)] >> (e.i & 7) & 1); T.x = null; }
    const zoom = cam ? Math.tan(cam.fov * Math.PI / 360) / 0.75 : 1; if (T.x !== null && Math.abs(p.x - T.x) + Math.abs(p.y - T.y) + Math.abs(p.z - T.z) < 0.7 && Math.abs(zoom - T.zoom) < 0.02) return;
    T.x = p.x; T.y = p.y; T.z = p.z; T.zoom = zoom;
    for (const e of T.L) {
      const d = e.far ? 200 : e.box.distanceToPoint(p); e.o.visible = e.see && (!e.small || d < 55); if (!e.o.visible) continue;
      const k = Math.min(d * zoom < 9 ? 0 : d * zoom < 24 ? 1 : 2, e.lod.length - 1); if (e.k !== k) { e.k = k; e.o.geometry.setDrawRange(e.lod[k][0], e.lod[k][1]); }
      e.o.renderOrder = e.alpha ? 0 : (e.cut ? 400 : 10) + Math.min(d, 199);   // от ближнего к дальнему: закрытое ближним не закрашивается дважды
    }
  }

  async load(id, forceTex) {
    const cfg = MAPS[id] || MAPS.sponza;
    const tex = forceTex ?? (settings.textures ? 1 : 0), lite = !!cfg.lite && forceTex === undefined && this.wantLite();
    const key = id + tex + (lite ? 'l' : '');
    const tok = this.loadTok = (this.loadTok || 0) + 1;
    if (this.key === key) return;
    // карта из файла (glTF) или построенная кодом (своя карта: план, дома, текстуры на canvas)
    const made = cfg.baked ? await this.loadBaked(id, cfg, tex, lite) : cfg.build ? await cfg.build(tex) : { root: (await loadGLTF(cfg.files[tex], cfg.sizes[tex])).scene, meta: null };
    // пока грузилась эта карта, игрок выбрал другую — опоздавшая загрузка не должна подменить новую
    if (tok !== this.loadTok) { made.mats?.dispose(); if (made.root.userData.built) disposeTree(made.root); return; }
    this.id = id; this.key = key; this.cfg = cfg; this.meta = made.meta;
    this.setRoot(made);
    for (const v of this.matVariants.values()) for (const m of Object.values(v)) m.dispose();
    this.matVariants.clear();
    this.root.traverse((o) => {
      if (!o.isMesh || this.mats) return;
      o.castShadow = true; o.receiveShadow = true;
      o.userData.origMat = o.userData.origMat || o.material;
      const m = o.userData.origMat;
      if (m.alphaTest > 0) { m.alphaToCoverage = true; }
    });
    // границы карты — без дальнего фона (домов за стенами)
    this.bounds = new THREE.Box3(); this.root.traverse((o) => { if (o.isMesh && !o.userData.backdrop && (!this.mats || o.userData.collider)) this.bounds.expandByObject(o, false); });
    this.center = this.bounds.getCenter(new THREE.Vector3());
    this.size = this.bounds.getSize(new THREE.Vector3());
    this.killY = this.bounds.min.y - 15;
    this.buildCollider(cfg);
    this.buildSpawns(cfg);
    this.nav = cfg.nav ? new NavGrid(this, cfg.nav) : null;   // сетка для ботов (на картах, где она есть)
    this.setupLights(cfg);
    this.applyQuality();
  }

  // готовая карта: геометрия и просчитанный свет (scripts/maps), фотографические материалы
  async loadBaked(id, cfg, hq, lite) {
    const url = `assets/maps/${id}${lite ? '-lite' : ''}.glb?v=${REV[id] || 0}`, g = await loadGLTF(url, cfg.size || 3e6), root = g.scene, names = new Set();
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.userData.mode ??= o.parent?.userData.mode; if (!o.userData.name) o.userData.name = o.material.name;
      const m = o.userData.mode; o.userData.backdrop = m === 2; o.userData.collider = m === 3; if (m === 3) o.visible = false; else names.add(o.userData.name);
    });
    const mats = new MapMats(id, !!hq, root.userData.giMax || 2, lite ? root.userData.tint : 0);
    const [, sky] = await Promise.all([mats.load([...names]), mats.get(`assets/maps/${cfg.sky || id}-sky${hq ? '' : '-s'}.webp?v=${REV[id] || 0}`, { raw: true, flat: true, color: true })]);
    mats.sky = sky; sky.wrapS = THREE.RepeatWrapping; sky.flipY = false;
    return { root, meta: cfg.meta || null, mats, url };
  }

  buildCollider(cfg) {
    const parts = []; let total = 0;
    this.root.traverse((o) => {
      if (!o.isMesh || (this.mats ? !o.userData.collider : cfg.exclude(o))) return;
      const g = o.geometry, idx = g.index, count = idx ? idx.count : g.attributes.position.count;
      parts.push({ o, pos: g.attributes.position, idx, count }); total += count;
    });
    const arr = new Float32Array(total * 3); let off = 0;
    for (const { o, pos, idx, count } of parts) {
      for (let i = 0; i < count; i++) {
        _v.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(o.matrixWorld);
        arr[off++] = _v.x; arr[off++] = _v.y; arr[off++] = _v.z;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.bvh = new MeshBVH(geo, { maxLeafTris: 8 });
    this.colliderGeo = geo;
  }

  // Капсула игрока: pos — точка у ног. Выталкивает капсулу из стен/пола. Возвращает true, если стоим на земле.
  collideCapsule(pos, radius, height, outPush) {
    _seg.start.set(pos.x, pos.y + radius, pos.z);
    _seg.end.set(pos.x, pos.y + Math.max(radius, height - radius), pos.z);
    let ground = false;
    for (let iter = 0; iter < 4; iter++) {
      _box.makeEmpty(); _box.expandByPoint(_seg.start); _box.expandByPoint(_seg.end);
      _box.min.addScalar(-radius); _box.max.addScalar(radius);
      let any = false;
      this.bvh.shapecast({
        intersectsBounds: (b) => b.intersectsBox(_box),
        intersectsTriangle: (tri) => {
          const d = tri.closestPointToSegment(_seg, _tri, _cap);
          if (d < radius) {
            if (d < 1e-5) { tri.getNormal(_dir); if (_dir.y < 0 && Math.abs(_dir.y) > 0.5) _dir.negate(); }
            else _dir.subVectors(_cap, _tri).divideScalar(d);
            const depth = radius - d;
            _seg.start.addScaledVector(_dir, depth); _seg.end.addScaledVector(_dir, depth);
            if (_dir.y > 0.5) ground = true;
            any = true;
          }
        },
      });
      if (!any) break;
    }
    const nx = _seg.start.x, ny = _seg.start.y - radius, nz = _seg.start.z;
    if (outPush) outPush.set(nx - pos.x, ny - pos.y, nz - pos.z);
    pos.set(nx, ny, nz);
    return ground;
  }

  raycast(origin, dir, far = 1000) {
    _ray.origin.copy(origin); _ray.direction.copy(dir);
    const hit = this.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, far);
    return hit && hit.distance <= far ? hit : null;
  }

  // Есть ли прямая видимость между точками
  visible(a, b) {
    _dir.subVectors(b, a); const d = _dir.length(); _dir.divideScalar(d);
    return !this.raycast(a, _dir, d - 0.05);
  }

  buildSpawns(cfg) {
    const b = this.bounds, step = Math.max(1.2, Math.min(this.size.x, this.size.z) / 26);
    const pts = []; const down = new THREE.Vector3(0, -1, 0), up = new THREE.Vector3(0, 1, 0);
    const o = new THREE.Vector3(), t = new THREE.Vector3(), push = new THREE.Vector3();
    for (let x = b.min.x + step / 2; x < b.max.x; x += step) {
      for (let z = b.min.z + step / 2; z < b.max.z; z += step) {
        for (const pr of cfg.probe) {
          o.set(x, b.min.y + pr, z);
          const hit = this.raycast(o, down, pr + 0.5);
          if (!hit || !hit.face || Math.abs(hit.face.normal.y) < 0.8) continue;
          const p = hit.point.clone();
          o.copy(p).y += 0.05;
          if (this.raycast(o, up, 2.1)) continue;
          t.copy(p).y += 0.02;
          this.collideCapsule(t, 0.5, 1.75, push);
          if (push.lengthSq() > 0.02 * 0.02) continue;
          if (pts.some(q => Math.abs(q.y - p.y) < 0.6 && Math.hypot(q.x - p.x, q.z - p.z) < step * 0.7)) continue;
          pts.push(p);
        }
      }
    }
    // связность: соседние точки соединены, если между ними можно пройти.
    // Оставляем область, достижимую из центра карты (отбрасываем закрытые полости и крыши).
    const n = cfg.connect === false ? 0 : pts.length, comp = new Int32Array(n).fill(-1);
    const a = new THREE.Vector3(), c = new THREE.Vector3();
    const linked = (p, q) => {
      if (Math.abs(p.y - q.y) > 0.9 || Math.hypot(p.x - q.x, p.z - q.z) > step * 1.55) return false;
      for (const h of [0.5, 1.3]) { a.copy(p).y += h; c.copy(q).y += h; if (!this.visible(a, c)) return false; }
      return true;
    };
    const sizes = [];
    for (let i = 0; i < n; i++) {
      if (comp[i] >= 0) continue;
      const id = sizes.length; let size = 0; const stack = [i]; comp[i] = id;
      while (stack.length) {
        const k = stack.pop(); size++;
        for (let j = 0; j < n; j++) if (comp[j] < 0 && linked(pts[k], pts[j])) { comp[j] = id; stack.push(j); }
      }
      sizes.push(size);
    }
    let start = 0, bestD = Infinity;
    for (let i = 0; i < n; i++) { const d = Math.hypot(pts[i].x - this.center.x, pts[i].z - this.center.z) + Math.abs(pts[i].y - this.bounds.min.y) * 0.5; if (d < bestD) { bestD = d; start = i; } }
    let keep = n ? comp[start] : -1;
    const largest = sizes.indexOf(Math.max(...sizes, 0));
    if (keep < 0 || sizes[keep] < n * 0.2) keep = largest;
    if (cfg.connect === false) keep = -2;
    const reach = keep === -2 ? pts : pts.filter((_, i) => comp[i] === keep);
    this.spawns = reach.length ? reach : (pts.length ? pts : [this.center.clone()]);
  }

  randomSpawn(avoid = []) {
    let best = null, bestScore = -Infinity;
    for (let i = 0; i < 12; i++) {
      const p = this.spawns[(Math.random() * this.spawns.length) | 0];
      let score = Math.random() * 4;
      for (const a of avoid) {
        const d = p.distanceTo(a); score += Math.min(d, 25); if (d < 2.5) score -= 500;   // точка занята — не ставим одного в другого
        _v.copy(p).y += 1.6; const av = a.clone(); av.y += 1.6;
        if (d < 30 && this.visible(_v, av)) score -= 15;
      }
      if (score > bestScore) { bestScore = score; best = p; }
    }
    return best.clone();
  }

  setupLights(cfg) {
    this.hemi.color.set(cfg.hemi[0]); this.hemi.groundColor.set(cfg.hemi[1]); this.hemi.intensity = cfg.hemi[2];
    this.sun.color.set(cfg.sun.color); this.sun.intensity = cfg.sun.intensity;
    const dir = new THREE.Vector3(...cfg.sun.dir).normalize();
    const r = Math.max(this.size.x, this.size.z) * 0.62 + 2;
    this.sun.position.copy(this.center).addScaledVector(dir, r * 2);
    this.sun.target.position.copy(this.center);
    const sc = this.sun.shadow.camera;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 0.5; sc.far = r * 4; sc.updateProjectionMatrix();
    this.sky.material.uniforms.top.value.set(cfg.skyTop);
    this.sky.material.uniforms.horizon.value.set(cfg.skyHorizon);
    this.sunDir = dir.clone();
    const u = this.sky.material.uniforms; u.sunDir.value.copy(dir); u.map.value = this.mats?.sky || null; u.useMap.value = this.mats ? 1 : 0;
    this.scene.fog = new THREE.Fog(cfg.fog, 30, 200);
    this.scene.background = new THREE.Color(cfg.skyHorizon);
  }

  variant(orig, q) {
    if (q >= 2) return orig;
    let v = this.matVariants.get(orig);
    if (!v) { v = {}; this.matVariants.set(orig, v); }
    if (!v[q]) {
      const common = { map: orig.map, color: orig.color, alphaTest: orig.alphaTest, transparent: orig.transparent, opacity: orig.opacity, side: orig.side, alphaToCoverage: orig.alphaToCoverage,
        vertexColors: orig.vertexColors, depthWrite: orig.depthWrite, polygonOffset: orig.polygonOffset, polygonOffsetFactor: orig.polygonOffsetFactor, polygonOffsetUnits: orig.polygonOffsetUnits };
      v[q] = q === 0 ? new THREE.MeshLambertMaterial(common)
        : new THREE.MeshStandardMaterial({ ...common, roughness: Math.max(0.6, orig.roughness), metalness: Math.min(orig.metalness, 0.1) });
    }
    return v[q];
  }

  // освещена ли точка солнцем
  inSun(p) { return !this.bvh || !this.sunDir || !this.raycast(p, this.sunDir, 90); }

  // тень от солнца на готовых картах — только от игроков и ботов: кадр теней идёт за игроком и поэтому чёткий
  followShadow(p) {
    if (!this.mats || !this.sun.castShadow) return;
    const r = 26, sc = this.sun.shadow.camera, st = 2; const x = Math.round(p.x / st) * st, y = Math.round(p.y / st) * st, z = Math.round(p.z / st) * st;
    if (sc.right !== r) { sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = 120; sc.updateProjectionMatrix(); }
    this.sun.target.position.set(x, y, z); this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 60);
  }

  // на открытых готовых картах видно всю улицу до конца даже на слабых настройках: дальние дома недорогие
  viewDist() { return this.mats ? Math.max(settings.drawDist, 260) : settings.drawDist; }
  // мелочь (ставни, провода, предметы) далеко не рисуем: на слабых настройках — от 55 м
  cullDetails(p, cam) {
    if (this.lite) return this.cullLite(cam ? cam.getWorldPosition(_eye) : p, cam);
    if (!this.details || (this._cx === (p.x | 0) && this._cz === (p.z | 0) && this._cq === settings.shader)) return;
    this._cx = p.x | 0; this._cz = p.z | 0; this._cq = settings.shader; const D = settings.shader ? 95 : 55;
    for (const [o, c, r] of this.details) o.visible = Math.hypot(c.x - p.x, c.z - p.z) - r < D;
  }

  applyQuality(envTexture) {
    if (envTexture) this.envTex = envTexture;
    if (!this.root) return;
    const q = settings.shader;
    const aniso = Math.min(settings.aniso, this.renderer.capabilities.getMaxAnisotropy());
    if (this.mats) {
      this.root.traverse((o) => { if (!o.isMesh || o.userData.collider) return; o.material = this.mats.material(o.userData.name, o.userData.mode, q); o.castShadow = false; o.receiveShadow = settings.shadows > 0; });
      const an = Math.min(Math.max(settings.aniso, 4), this.renderer.capabilities.getMaxAnisotropy());
      this.mats.textures().then((L) => { for (const t of L) if (t.anisotropy !== an && t.wrapS === THREE.RepeatWrapping) { t.anisotropy = an; t.needsUpdate = true; } });
      this.mats.U.farLight.value.copy(this.sun.color).multiplyScalar(0.25).add(new THREE.Color(this.cfg.farLight ?? 0x9fb0c8));
    } else this.root.traverse((o) => {
      if (!o.isMesh) return;
      const orig = o.userData.origMat;
      o.material = this.variant(orig, q);
      for (const t of [orig.map, orig.normalMap, orig.metalnessMap, orig.roughnessMap]) {
        if (t && t.anisotropy !== aniso) { t.anisotropy = aniso; t.needsUpdate = true; }
      }
      if (q === 3) orig.envMapIntensity = 0.45;
      o.castShadow = settings.shadows > 0 && !o.userData.noCast; o.receiveShadow = settings.shadows > 0;
    });
    const sizes = [0, 1024, 2048, 4096];
    const want = sizes[settings.shadows] || 0;
    this.sun.castShadow = want > 0;
    if (want && this.sun.shadow.mapSize.x !== want) {
      this.sun.shadow.mapSize.set(want, want);
      if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    }
    this.scene.environment = q === 3 && envTexture ? envTexture : null;
    this.scene.environmentIntensity = this.cfg.env ?? 1;   // на открытых солнечных картах студийный свет слабее — иначе всё белое
    const vd = this.viewDist();
    if (this.scene.fog) { this.scene.fog.near = this.mats ? 35 : vd * 0.3; this.scene.fog.far = this.mats ? 420 : vd; }
    this.sky.scale.setScalar(vd * 0.9);
  }
}
