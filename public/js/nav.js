// Навигация ботов: сетка точек на полу карты, связи между соседями (где можно пройти), поиск пути A*.
// Строится один раз при загрузке карты лучами по коллизиям (BVH), так что работает для любой карты.
import * as THREE from 'three';

const OFFS = [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]];
const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _t = new THREE.Vector3(), _push = new THREE.Vector3();

export class NavGrid {
  constructor(world, cfg = {}) {
    const step = this.step = cfg.step || 1.5, b = world.bounds, probes = cfg.probe || [1.6];
    this.world = world; this.x0 = b.min.x; this.z0 = b.min.z;
    this.nx = Math.ceil((b.max.x - b.min.x) / step); this.nz = Math.ceil((b.max.z - b.min.z) / step);
    let nodes = [];
    for (let iz = 0; iz < this.nz; iz++) for (let ix = 0; ix < this.nx; ix++) {
      const here = []; let bad = 0;
      // середина клетки, а если там места нет — чуть в сторону (узкие пандусы и проходы не совпадают с сеткой)
      for (const [ox, oz] of OFFS) for (const pr of probes) {
        if (ox + oz && !bad) break;
        const x = this.x0 + (ix + 0.5 + ox) * step, z = this.z0 + (iz + 0.5 + oz) * step;
        _a.set(x, b.min.y + pr, z);
        const hit = world.raycast(_a, DOWN, pr + 0.5);
        if (!hit || !hit.face || Math.abs(hit.face.normal.y) < 0.75) continue;
        const y = hit.point.y;
        if (here.some(n => Math.abs(n.y - y) < 0.5)) continue;
        // место для бота; на пандусе низ капсулы касается склона — приподнять на столько, насколько он крутой
        _t.set(x, y + 0.03 + 0.36 * (1 / Math.abs(hit.face.normal.y) - 1), z); world.collideCapsule(_t, 0.36, 1.7, _push);
        if (Math.hypot(_push.x, _push.z) > 0.03 || Math.abs(_push.y) > 0.06) { bad++; continue; }
        _a.set(x, y + 0.1, z); if (world.raycast(_a, UP, 1.65)) { bad++; continue; }     // потолок
        const n = { x, y, z, ix, iz, n: [], c: [] }; here.push(n); nodes.push(n);
      }
    }
    // связи с соседями (8 направлений)
    const col = new Map();
    nodes.forEach((n, k) => { n.k = k; const key = n.ix + n.iz * this.nx; (col.get(key) || col.set(key, []).get(key)).push(n); });
    for (const A of nodes) for (const [dx, dz] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
      const ix = A.ix + dx; if (ix < 0 || ix >= this.nx) continue;
      for (const B of col.get(ix + (A.iz + dz) * this.nx) || []) {
        if (Math.abs(B.y - A.y) > Math.max(0.7, 0.8 * Math.hypot(B.x - A.x, B.z - A.z)) || !this.passable(A, B)) continue;
        const c = Math.hypot(B.x - A.x, B.z - A.z) + Math.abs(B.y - A.y);
        A.n.push(B.k); A.c.push(c); B.n.push(A.k); B.c.push(c);
      }
    }
    // оставляем одну связную часть (крыши, ящики и закрытые полости отбрасываем)
    const comp = new Int32Array(nodes.length).fill(-1), size = []; let id = 0;
    for (let i = 0; i < nodes.length; i++) {
      if (comp[i] >= 0) continue;
      let cnt = 0; const st = [i]; comp[i] = id;
      while (st.length) { const k = st.pop(); cnt++; for (const m of nodes[k].n) if (comp[m] < 0) { comp[m] = id; st.push(m); } }
      size[id++] = cnt;
    }
    // главная часть — та, где появляются игроки (на «Палаццо» самая большая — земля под полом дворца)
    const hit = size.map(() => 0);
    for (const p of world.spawns || []) { let b = -1, bd = 1.5; nodes.forEach((n, i) => { const d = Math.hypot(n.x - p.x, n.z - p.z) + Math.abs(n.y - p.y) * 2; if (d < bd) { bd = d; b = comp[i]; } }); if (b >= 0) hit[b]++; }
    let best = 0; for (let i = 1; i < id; i++) if (hit[i] - hit[best] || size[i] - size[best]) { if (hit[i] > hit[best] || (hit[i] === hit[best] && size[i] > size[best])) best = i; }
    const keep = nodes.filter((_, i) => comp[i] === best), remap = new Map();
    keep.forEach((n, i) => remap.set(n.k, i));
    for (const n of keep) {
      const nn = [], cc = [];
      n.n.forEach((m, j) => { if (remap.has(m)) { nn.push(remap.get(m)); cc.push(n.c[j]); } });
      n.n = nn; n.c = cc;
    }
    keep.forEach((n, i) => { n.k = i; n.p = new THREE.Vector3(n.x, n.y, n.z); });
    this.nodes = nodes = keep;
    this.col = new Map();
    for (const n of nodes) { const key = n.ix + n.iz * this.nx; (this.col.get(key) || this.col.set(key, []).get(key)).push(n); }
    this.g = new Float32Array(nodes.length); this.f = new Float32Array(nodes.length); this.from = new Int32Array(nodes.length);
    // у стены идти «дороже»: путь проходит посередине прохода, а не трётся об угол
    for (const n of nodes) n.w = 1 + 0.14 * Math.max(0, 8 - n.n.length);
    this.heats = new Map();
    this.seen = new Uint32Array(nodes.length); this.closed = new Uint32Array(nodes.length); this.stamp = 0;
  }

  // можно ли пройти от A к B: лучи на высоте колен (с запасом на ширину тела) и груди, под серединой — пол
  passable(A, B, lat = 0.3) {
    const w = this.world, dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz) || 1, px = -dz / L * lat, pz = dx / L * lat;
    for (const [h, o] of [[0.5, 0], [1.25, 0], [0.5, 1], [0.5, -1]]) {
      _a.set(A.x + px * o, A.y + h, A.z + pz * o); _b.set(B.x + px * o, B.y + h, B.z + pz * o);
      if (!w.visible(_a, _b)) return false;
    }
    _a.set((A.x + B.x) / 2, Math.max(A.y, B.y) + 0.6, (A.z + B.z) / 2);
    const g = w.raycast(_a, DOWN, 1.6);
    return !!g && Math.abs(g.point.y - (A.y + B.y) / 2) < 0.45;
  }

  // ближайшая точка сетки, до которой видно (иначе — просто ближайшая)
  nearest(p) {
    const ix = Math.floor((p.x - this.x0) / this.step), iz = Math.floor((p.z - this.z0) / this.step);
    let best = null, bestD = Infinity;
    for (let r = 0; r <= 3 && !best; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        for (const n of this.col.get(ix + dx + (iz + dz) * this.nx) || []) {
          const d = Math.hypot(n.x - p.x, n.z - p.z) + Math.abs(n.y - p.y) * 2;
          if (d >= bestD) continue;
          _a.set(p.x, p.y + 0.5, p.z); _b.set(n.x, n.y + 0.5, n.z);
          if (Math.abs(n.y - p.y) > 1.3 || !this.world.visible(_a, _b)) continue;
          best = n; bestD = d;
        }
      }
    }
    if (!best) for (const n of this.nodes) { const d = n.p.distanceToSquared(p); if (d < bestD) { bestD = d; best = n; } }
    return best;
  }

  // «натоптанность»: где команда недавно ходила или где погибали свои — туда идут реже (сама остывает)
  heat(team) {
    const k = team || '-', t = performance.now() / 1000; let h = this.heats.get(k);
    if (!h) this.heats.set(k, h = { v: new Float32Array(this.nodes.length), t });
    if (t - h.t > 2) { const q = Math.exp(-(t - h.t) / 30); h.t = t; for (let i = 0; i < h.v.length; i++) h.v[i] *= q; }
    return h.v;
  }
  warm(team, p, r, k) { const v = this.heat(team); for (const n of this.nodes) { const d = Math.hypot(n.x - p.x, n.z - p.z); if (d < r && Math.abs(n.y - p.y) < 2.5) v[n.k] += k * (1 - d / r); } }
  // насколько далеко видно из точки по 12 направлениям (на уровне глаз); считается один раз, когда понадобилось
  sight(n) {
    if (n.s) return n.s;
    const s = n.s = new Float32Array(12); _a.set(n.x, n.y + 1.5, n.z); n.far = n.near = 0;
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6; _b.set(-Math.sin(a), 0, -Math.cos(a));   // i — поворот взгляда (yaw) по 30°
      const h = this.world.raycast(_a, _b, 60); s[i] = h ? h.distance : 60;
      if (s[i] < 2.2) n.near++; if (s[i] > n.far) n.far = s[i];
    }
    return s;
  }
  // укрытие рядом: ближайшая точка, которую не видно из глаз противника; дальше maxR не уходит
  cover(from, eye, maxR = 8) {
    const s = this.nearest(from); if (!s) return null;
    const st = ++this.stamp, q = [s.k]; this.seen[s.k] = st; this.g[s.k] = 0; let rays = 0, best = null, bs = Infinity;
    for (let i = 0; i < q.length && rays < 26; i++) {
      const A = this.nodes[q[i]], d = this.g[A.k];
      if (d > 0.5) {
        rays++; _b.set(A.x, A.y + 1.3, A.z);
        if (!this.world.visible(eye, _b)) { const k = d + Math.random() * 2 - (Math.hypot(A.x - eye.x, A.z - eye.z) - Math.hypot(from.x - eye.x, from.z - eye.z)) * 0.5; if (k < bs) { bs = k; best = A; } if (d > (best ? 5 : maxR)) break; }
      }
      for (let j = 0; j < A.n.length; j++) { const m = A.n[j], g = d + A.c[j]; if (this.seen[m] === st || g > maxR) continue; this.seen[m] = st; this.g[m] = g; q.push(m); }
    }
    return best;
  }

  // путь от точки до точки: список точек (без начальной), сглаженный — лишние повороты убраны.
  // o.seed — «вкус» этого похода (разные проходы кажутся то короче, то длиннее, поэтому маршруты разные),
  // o.heat — натоптанность (команда), o.avoid — точка, мимо которой лучше не ходить
  path(from, to, o = {}) {
    const seed = o.seed | 0, amp = o.amp ?? 1.5, heat = o.heat !== undefined ? this.heat(o.heat) : null, av = o.avoid;
    const zone = new Map(), K = this.nx;
    const mul = (n) => {
      let m = n.w;
      if (seed) { const z = ((n.ix / 5) | 0) + ((n.iz / 5) | 0) * K; let v = zone.get(z); if (v === undefined) { let h = Math.imul(z ^ seed, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; v = ((h >>> 0) % 1000) / 1000; v *= v * amp; zone.set(z, v); } m += v; }
      if (heat) m += Math.min(2.5, heat[n.k]);
      if (av) { const d = Math.hypot(n.x - av.x, n.z - av.z); if (d < 9) m += 2.5 * (1 - d / 9); }
      return m;
    };
    const s = this.nearest(from), e = this.nearest(to);
    if (!s || !e) return null;
    const st = ++this.stamp, N = this.nodes, g = this.g, f = this.f, prev = this.from, seen = this.seen, closed = this.closed;
    const heap = [s.k]; g[s.k] = 0; f[s.k] = s.p.distanceTo(e.p); prev[s.k] = -1; seen[s.k] = st;
    const push = (k) => { heap.push(k); let i = heap.length - 1; while (i > 0) { const pi = (i - 1) >> 1; if (f[heap[pi]] <= f[k]) break; heap[i] = heap[pi]; i = pi; } heap[i] = k; };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) { let i = 0; const n = heap.length; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && f[heap[c + 1]] < f[heap[c]]) c++; if (f[heap[c]] >= f[last]) break; heap[i] = heap[c]; i = c; } heap[i] = last; }
      return top;
    };
    let found = false;
    while (heap.length) {
      const k = pop();
      if (closed[k] === st) continue;
      closed[k] = st;
      if (k === e.k) { found = true; break; }
      const A = N[k];
      for (let j = 0; j < A.n.length; j++) {
        const m = A.n[j]; if (closed[m] === st) continue;
        const ng = g[k] + A.c[j] * mul(N[m]);
        if (seen[m] === st && ng >= g[m]) continue;
        seen[m] = st; g[m] = ng; prev[m] = k; f[m] = ng + N[m].p.distanceTo(e.p); push(m);
      }
    }
    if (!found) return null;
    const pts = []; for (let k = e.k; k >= 0; k = prev[k]) { pts.push(N[k].p); if (heat && o.mark) heat[k] += o.mark; }
    pts.reverse();
    if (to.distanceTo(e.p) < 3 && this.walk(e.p, to, 0.3)) pts.push(to.clone());
    return this.smooth(from, pts);
  }

  // убираем промежуточные точки, если от текущей до дальней можно пройти напрямую
  smooth(from, pts) {
    const out = []; let cur = from.clone(), i = -1;
    while (i < pts.length - 1) {
      let j = Math.min(pts.length - 1, i + 9);
      while (j > i + 1 && !this.walk(cur, pts[j], 0.52)) j--;
      cur = pts[j]; out.push(cur.clone()); i = j;
    }
    return out;
  }

  // прямой проход: лучи у колен (по краям тела) и у груди, пол под каждыми полутора метрами
  walk(a, b, lat = 0.34) {
    const w = this.world, dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
    if (L < 0.05) return true;
    if (Math.abs(b.y - a.y) > 0.7 + L * 0.35) return false;
    const px = -dz / L * lat, pz = dx / L * lat;
    for (const [h, o] of [[0.55, 1], [0.55, -1], [1.3, 0]]) {
      _a.set(a.x + px * o, a.y + h, a.z + pz * o); _b.set(b.x + px * o, b.y + h, b.z + pz * o);
      if (!w.visible(_a, _b)) return false;
    }
    const n = Math.floor(L / 1.5);
    for (let k = 1; k <= n; k++) {
      const t = k / (n + 1); _a.set(a.x + dx * t, Math.max(a.y, b.y) + 0.6, a.z + dz * t);
      const g = w.raycast(_a, DOWN, 1.8);
      if (!g || Math.abs(g.point.y - (a.y + (b.y - a.y) * t)) > 0.5) return false;
    }
    return true;
  }

  // случайная точка сетки (для патрулирования)
  random() { return this.nodes[(Math.random() * this.nodes.length) | 0].p; }
}
