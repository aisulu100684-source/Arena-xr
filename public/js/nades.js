// Гранаты в мире: полёт с отскоками, взрыв, вспышка, дым (обтекает стены), огонь по полу, ложная стрельба; урон, боты, сеть.
// Время и размеры — как в CS2: дым 18 с, «Молотов» 7 с, зажигательная 5,5 с, ложная 15 с; радиусы пересчитаны в метры (1 юнит = 1,905 см).
import * as THREE from 'three';
import { buildNade } from './nademodels.js?v=202701020952';
import { NadeFX } from './nadefx.js?v=202701020952';
import { WEAPONS, NADE_IDS } from './weapons.js?v=202701020952';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), R = Math.random;
const _a = V(), _b = V(), _c = V(), _n = V(), _q = Q(), DOWN = V(0, -1, 0), UP = V(0, 1, 0);
export const NADE = { he: { max: 1, price: 300 }, flash: { max: 2, price: 200 }, smoke: { max: 1, price: 300 }, molotov: { max: 1, price: 400, team: 'T' }, incendiary: { max: 1, price: 500, team: 'CT' }, decoy: { max: 1, price: 50 } };
export const NADE_MAX = 4;
const G = 6.1, STEP = 1 / 90, RAD = 0.045, FUSE = 1.5, AIR = 2, HE_R = 7.3, HE_DMG = 98, SMOKE_T = 18, SMOKE_R = 2.75, FIRE_R = 2.85, FIRE_T = { molotov: 7, incendiary: 5.5 }, FIRE_DPS = 40, DECOY_T = 15;
const r2 = (v) => Math.round(v * 100) / 100, sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const nums = (a, n, lim) => Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v) && Math.abs(v) < lim);
const isFire = (id) => id === 'molotov' || id === 'incendiary';

// шаг полёта: сила тяжести и отскок (скорость после удара ×0,45, как в CS); hit(n, v) — удар; возвращает true, если встала
export function flyStep(w, o, dt, hit) {
  o.v.y -= G * dt; const L = o.v.length() * dt; if (L < 1e-7) return false;
  _a.copy(o.v).normalize(); const h = w.raycast(o.p, _a, L + RAD);
  if (!h) { o.p.addScaledVector(o.v, dt); return false; }
  _n.copy(h.face.normal); if (_n.dot(_a) > 0) _n.negate();
  o.p.copy(h.point).addScaledVector(_n, RAD); const sp = -o.v.dot(_n);
  if (hit?.(_n, sp, h.point)) return true;
  o.v.addScaledVector(_n, 2 * sp).multiplyScalar(0.45);
  return _n.y > 0.7 && o.v.lengthSq() < 0.33;
}

export class Nades {
  // ctx: { scene, camera, world, fx, audio, hud, me, net, say, ents(), listener(), remove(id) — потратить, hurt(e, dmg, src, w), ally(a, b), shake(k), blind(k, hold, fade), bots, online(), cfg() }
  constructor(ctx) { Object.assign(this, ctx); this.c = ctx; this.fly = []; this.smokes = []; this.fires = []; this.decoys = []; this.n = 0; this.gfx = new NadeFX(ctx.scene, ctx.fx, ctx.world); ctx.camera.add(this.gfx.veil); this.trail = []; ctx.world.smoke = (a, b) => this.blocks(a, b); ctx.world.hot = (p, r) => this.hot(p, r); this.bt = new Map(); }
  clear() { for (const g of [...this.fly, ...this.decoys]) g.m.removeFromParent(); this.fly.length = this.smokes.length = this.fires.length = this.decoys.length = 0; this.gfx.clear(); this.gfx.setVeil(0); for (const f of this.loops || []) f(); this.bt.clear(); this.c.blind(0); }

  // ---------- бросок ----------
  throwMine(id, kind, o) {
    this.c.remove(id);
    // рука не проходит сквозь стену: между глазами и точкой броска что-то есть — бросить от препятствия
    _b.subVectors(o.pos, o.from); const L = _b.length(), h = this.world.raycast(o.from, _b.divideScalar(L), L + RAD); if (h) o.pos.copy(h.point).addScaledVector(_b, -RAD - 0.02);
    const g = this.spawn({ id, p: o.pos, v: o.vel, src: this.me, own: true, i: (this.net.connected ? this.net.id : 'x') + '-n' + ++this.n });
    if (this.online()) this.say({ k: 'ng', i: g.i, w: id, p: g.p.toArray().map(r2), v: g.v.toArray().map(r2) });
  }
  botThrow(b, id, p, v) { this.spawn({ id, p, v, src: b, own: true, i: b.id + '-n' + ++this.n }); this.audio.nadeAt('throw', p, this.listener()); }
  spawn(o) {
    const m = buildNade(o.id, true), U = m.userData; if (U.pin) U.pin.visible = false; if (U.lever) U.lever.visible = false;
    m.scale.setScalar(1.15); m.position.copy(o.p); m.quaternion.setFromEuler(new THREE.Euler(R() * 2, R() * 6, R() * 2)); this.scene.add(m);
    const g = { ...o, p: o.p.clone(), v: o.v.clone(), m, t: 0, acc: 0, rest: 0, spin: V(-9 - R() * 5, (R() - 0.5) * 6, (R() - 0.5) * 8), seed: R() }; this.fly.push(g); return g;
  }
  recv(src, d) {
    if (typeof d.i !== 'string' || d.i.length > 60) return;
    if (d.k === 'ng') { if (!NADE_IDS.includes(d.w) || !nums(d.p, 3, 5000) || !nums(d.v, 3, 40) || this.fly.filter((g) => g.src === src).length > 6) return; const g = this.spawn({ id: d.w, p: V(...d.p), v: V(...d.v), src, own: false, i: d.i }); this.audio.nadeAt('throw', g.p, this.listener()); return; }
    if (d.k === 'nx' && nums(d.p, 3, 5000)) { const g = this.fly.find((x) => x.i === d.i); if (g && g.src === src) { g.p.set(...d.p); this.boom(g, d.a); } }
  }

  // ---------- кадр ----------
  update(dt, real = dt) {
    const c = this.c, now = performance.now() / 1000; this.trail.length = 0;
    for (let i = this.fly.length - 1; i >= 0; i--) {
      const g = this.fly[i]; g.t += dt; g.acc += dt; let done = null;
      while (g.acc >= STEP && !done) { g.acc -= STEP; if (g.still) break;
        g.still = flyStep(this.world, g, STEP, (n, sp, pt) => {
          if (isFire(g.id) && n.y > 0.55) { g.fl = n.clone(); done = 'hit'; return true; }
          if (sp > 0.6) { this.audio.nadeAt(g.id === 'molotov' ? 'bottle' : 'bounce', g.p, this.listener(), Math.min(1, sp / 6)); g.spin.set((R() - 0.5) * 16, (R() - 0.5) * 8, (R() - 0.5) * 16).multiplyScalar(Math.min(1, sp / 4)); } g.fn = n.clone(); return false; });
        if (g.still) g.v.set(0, 0, 0); }
      if (!g.still) { const w = g.spin.length(); if (w > 0.01) g.m.quaternion.premultiply(_q.setFromAxisAngle(_a.copy(g.spin).divideScalar(w), w * dt)); }
      else { g.rest += dt; _a.set(0, 1, 0).applyQuaternion(g.m.quaternion); _b.copy(_a).addScaledVector(g.fn || UP, -_a.dot(g.fn || UP)); if (_b.lengthSq() > 1e-4) g.m.quaternion.slerp(_q.setFromUnitVectors(_a, _b.normalize()).multiply(g.m.quaternion), 1 - Math.exp(-dt * 12)); }
      const low = g.still || g.v.lengthSq() < 1; g.m.position.copy(g.p); if (low) g.m.position.y -= RAD - g.m.userData.r * 0.9;
      if (g.id === 'molotov') { g.m.updateMatrixWorld(true); g.m.userData.tip.getWorldPosition(_a); for (let k = 0; k < 3; k++) this.trail.push({ x: _a.x - g.v.x * 0.012 * k, y: _a.y - g.v.y * 0.012 * k, z: _a.z - g.v.z * 0.012 * k, w: 0.16 - k * 0.03, h: 0.26 - k * 0.04, k: 1, seed: g.seed + k * 0.2 }); }
      if (g.p.y < this.world.killY) { g.m.removeFromParent(); this.fly.splice(i, 1); continue; }
      if (g.id === 'he' || g.id === 'flash') { if (g.t >= FUSE) done = 'fuse'; } else if (isFire(g.id)) { if (!done && g.t >= AIR) done = 'air'; } else if (g.rest > 0.12 || g.t > 12) done = 'rest';
      if (!done) continue;
      if (g.own) { if (this.online() && g.src === this.me) this.say({ k: 'nx', i: g.i, p: g.p.toArray().map(r2), a: done === 'air' ? 1 : 0 }); this.boom(g, done === 'air'); }
      else { g.still = true; if ((g.wait = (g.wait || 0) + dt) > 0.7) this.boom(g, done === 'air'); }   // чужая: ждём слово бросившего, но не вечно
    }
    this.smokeTick(dt); this.fireTick(dt); this.decoyTick(dt);
    const eye = this.camera.getWorldPosition(_eye), k = this.inside(eye); this.veilK = (this.veilK || 0) + (k - (this.veilK || 0)) * (1 - Math.exp(-dt * 14)); for (const s of this.smokes) s.hide = this.veilK > 0.97 && s.inK > 0.97;
    this.gfx.setVeil(this.veilK); this.gfx.update(dt, eye, this.smokes, this.fires, this.trail);
  }

  boom(g, air) {
    const i = this.fly.indexOf(g); if (i < 0) return; this.fly.splice(i, 1);
    const L = this.listener(), p = g.p, fl = this.floor(p, 0.6);
    if (g.id === 'decoy') { g.t = 0; g.next = 0.4; this.decoys.push(g); return; }
    if (g.id === 'smoke') { g.m.position.copy(p).setY(p.y - RAD + g.m.userData.r); this.startSmoke(g); this.audio.nadeAt('smoke_pop', p, L); return; }
    g.m.removeFromParent();
    if (g.id === 'he') { this.gfx.he(fl ? fl.point : p, fl && fl.n); this.audio.nadeAt('he', p, L); this.blast(g); for (const s of this.smokes) this.hole(s, p, 3.2, 2.6); const d = p.distanceTo(this.me.pos); if (d < 14) this.shake((1 - d / 14) * 2.2); }
    else if (g.id === 'flash') { this.gfx.bang(p); this.audio.nadeAt('flash', p, L); this.dazzle(g); }
    else {
      const q = fl ? fl.point : p; this.audio.nadeAt(g.id === 'molotov' ? 'glass' : 'inc', p, L);
      if (air) { this.gfx.burst(p, true); const f = this.floor(p, 3.2); if (f) this.startFire(g, f.point, f.n); else this.audio.nadeAt('ignite_big', p, L); }
      else if (this.smokes.some((s) => this.dens(s, q.x, q.y + 0.4, q.z) > 0.4)) { this.audio.nadeAt('hiss', p, L); this.gfx.pop(p); }
      else { this.gfx.burst(q, false); this.startFire(g, q, g.fl || (fl && fl.n) || UP); }
    }
  }
  floor(p, d) { const h = this.world.raycast(_c.set(p.x, p.y + 0.1, p.z), DOWN, d + 0.1); if (!h) return null; const n = h.face.normal.clone(); if (n.y < 0) n.negate(); return { point: h.point.clone(), n }; }
  // видно ли тело из точки взрыва: грудь, голова или ноги
  los(p, e) { _a.copy(p).setY(p.y + 0.12); const y = e.pos.y; for (const h of [1.1, 1.6, 0.35]) { _b.set(e.pos.x, y + h, e.pos.z); _c.subVectors(_b, _a); const L = _c.length(); if (L < 0.2 || !this.world.raycast(_a, _c.divideScalar(L), L - 0.05)) return true; } return false; }

  // ---------- осколочная ----------
  blast(g) {
    if (!g.own) return;
    for (const e of this.ents()) { if (!e.alive || this.ally(g.src, e)) continue; const d = Math.hypot(e.pos.x - g.p.x, e.pos.y + 0.9 - g.p.y, e.pos.z - g.p.z); if (d > HE_R || !this.los(g.p, e)) continue; const s = HE_R / 2.4, dm = HE_DMG * Math.exp(-(Math.max(0, d - 0.9) ** 2) / (2 * s * s)); if (dm >= 1) this.hurt(e, dm, g.src, 'he'); }
  }
  // ---------- световая: сила по расстоянию и по тому, куда смотрел ----------
  dazzle(g) {
    const amt = (eye, dir) => { _b.subVectors(g.p, eye); const d = _b.length(); if (d > 42) return 0; _b.divideScalar(d); _c.copy(g.p).setY(g.p.y + 0.15).sub(eye); const L = _c.length(); if (this.world.raycast(eye, _c.divideScalar(L), L - 0.1) || this.blocks(eye, g.p)) return 0; const f = _b.dot(dir), a = f > 0.6 ? 1 : f > 0.2 ? 0.62 : f > -0.3 ? 0.3 : 0.14; return a * (1 - Math.max(0, d - 6) / 42); };
    if (this.sees()) { const e = this.camera.getWorldPosition(V()), k = amt(e, this.camera.getWorldDirection(V())); if (k > 0.03) { this.blind(k, 1.9 * k, 0.5 + 2.6 * k); this.audio.ring(k); } }
    for (const b of this.bots) if (b.alive) { b.eye(_eye2); const k = amt(_eye2, V(-Math.sin(b.yaw), 0, -Math.cos(b.yaw))); if (k > 0.12) { b.blindT = Math.max(b.blindT || 0, performance.now() / 1000 + 0.6 + 3.6 * k); b.target = null; } }
  }
  // ---------- дым ----------
  // заполнение клеток от источника: в соседнюю — только если между ними нет стены; поэтому дым заворачивает за угол, но не проходит сквозь
  startSmoke(g) {
    const S = 0.56, W = this.world, lo = this.gfx.lo, src = V(g.p.x, g.p.y + 0.3, g.p.z), N = lo ? 170 : 210, key = (x, y, z) => x + 64 + (y + 64) * 128 + (z + 64) * 16384;
    const seen = new Map(), open = [{ x: 0, y: 0, z: 0, d: 0, p: src.clone(), par: null }], C = []; seen.set(key(0, 0, 0), 1);
    const D = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
    while (open.length && C.length < N) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i].d < open[bi].d) bi = i; const c = open.splice(bi, 1)[0]; C.push(c);
      for (const [x, y, z] of D) { const nx = c.x + x, ny = c.y + y, nz = c.z + z, k = key(nx, ny, nz); if (seen.has(k) || Math.abs(nx) > 9 || Math.abs(ny) > 6 || Math.abs(nz) > 9) continue; _a.set(x, y, z); if (W.raycast(c.p, _a, S * (y < 0 ? 0.75 : 0.95))) continue; seen.set(k, 1); const e = Math.hypot(nx * S, ny * S * 1.22, nz * S); if (e > SMOKE_R * 1.75) continue; open.push({ x: nx, y: ny, z: nz, d: e * 0.75 + (c.d + 0.5) * 0.25 + R() * 0.12, p: V(src.x + nx * S, src.y + ny * S, src.z + nz * S), par: c }); }
    }
    const far = Math.max(...C.map((c) => c.d)), cells = new Map(), cen = V(); for (const c of C) { cen.add(c.p); cells.set(key(c.x, c.y, c.z), c); } cen.divideScalar(C.length); cen.y = src.y - 0.3;
    const P = C.filter((_, i) => !lo || i % 2 === 0).map((c) => { const o = V().subVectors(c.p, cen); o.y *= 1.1; const l = o.length(), e = Math.min(1, l / SMOKE_R); o.multiplyScalar(l > 1e-3 ? e / l : 0); return c.pf = { x: src.x, y: src.y, z: src.z, hx: c.p.x + (R() - 0.5) * 0.3, hy: c.p.y + (R() - 0.5) * 0.22, hz: c.p.z + (R() - 0.5) * 0.3, s: 0, S1: (lo ? 1.85 : 1.38) + R() * 0.4, rot: R() * 6.28, vr: (R() - 0.5) * 0.14, ph: R() * 6.28, a: 0, c: 0.7 + 0.17 * Math.min(1, Math.max(0, (c.p.y - src.y + 0.4) / 2.4)) + R() * 0.07, v: R() * 4 | 0, o: o.toArray(), d: c.d / far, ho: 0, cell: c, fy: src.y - 0.34 }; });
    this.smokes.push({ g, src, S, cells, key, P, t: 0, far, hiss: 0, inK: 0, cen });
    for (const f of [...this.fires]) if (Math.hypot(f.p.x - src.x, f.p.z - src.z) < SMOKE_R + 1.2 && Math.abs(f.p.y - src.y) < 2) this.douse(f);
  }
  smokeTick(dt) {
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const s = this.smokes[i]; s.t += dt; const t = s.t, out = sm(SMOKE_T - 2.2, SMOKE_T + 0.8, t); s.k = 1 - out;
      if (t > SMOKE_T + 0.9) { s.g.m.removeFromParent(); this.smokes.splice(i, 1); continue; }
      if (t < 2.2 && (s.hiss -= dt) <= 0) { s.hiss = 1.1; this.audio.nadeAt('smoke_hiss', s.src, this.listener(), 1 - t / 4); }
      for (const p of s.P) {
        const u = sm(p.d * 0.62, p.d * 0.62 + 0.55, t); if (p.ho > 0) { p.ho -= dt; } const h = p.ho > 0 ? Math.min(1, p.hm || 1) * sm(0, p.hT * 0.45, p.ho) : 0;
        p.rot += p.vr * dt; const w = 0.06 * Math.sin(t * 0.5 + p.ph), e = 1 - (1 - u) * (1 - u); p.x = s.src.x + (p.hx - s.src.x) * e + w; p.z = s.src.z + (p.hz - s.src.z) * e + 0.06 * Math.cos(t * 0.43 + p.ph); p.y = s.src.y + (p.hy - s.src.y) * e + out * 0.5;
        p.s = p.S1 * (0.3 + 0.7 * u) * (1 + out * 0.25); p.a = u * (1 - out) * (1 - h);
      }
    }
  }
  // плотность дыма s в точке 0..1
  dens(s, x, y, z) {
    const f = (v) => Math.round(v / s.S), c = s.cells.get(s.key(f(x - s.src.x), f(y - s.src.y), f(z - s.src.z))); if (!c) return 0;
    const q = c.pf || c.par?.pf, hole = q && q.ho > 0 ? sm(0, q.hT * 0.45, q.ho) : 0; return sm(c.d / s.far * 0.62 + 0.1, c.d / s.far * 0.62 + 0.55, s.t) * s.k * (1 - hole);
  }
  inside(e) { let k = 0; for (const s of this.smokes) { let n = 0; for (const [x, y, z] of NEAR) n += this.dens(s, e.x + x, e.y + y, e.z + z); s.inK = sm(0.2, 0.75, n / NEAR.length); k = Math.max(k, s.inK); } return k; }
  // закрывает ли дым прямую a → b
  blocks(a, b) {
    for (const s of this.smokes) { if (s.k < 0.35) continue; _n.subVectors(b, a); const L = _n.length(); if (L < 0.1) continue; _n.divideScalar(L); const t = Math.max(0, Math.min(L, (s.cen.x - a.x) * _n.x + (s.cen.y + 1 - a.y) * _n.y + (s.cen.z - a.z) * _n.z)); if (Math.hypot(a.x + _n.x * t - s.cen.x, a.z + _n.z * t - s.cen.z) > 5) continue;
      let m = 0; for (let q = Math.max(0, t - 5); q < Math.min(L, t + 5); q += 0.3) { m += this.dens(s, a.x + _n.x * q, a.y + _n.y * q, a.z + _n.z * q) * 0.3; if (m > 0.85) return true; } }
    return false;
  }
  hole(s, p, r, T) { for (const q of s.P) { const d = Math.hypot(q.hx - p.x, q.hy - p.y, q.hz - p.z); if (d < r) { q.hT = T; q.ho = T * (1 - 0.35 * d / r); q.hm = 1; } } }
  // пуля прорезает в дыму короткий просвет
  bullet(a, b) {
    for (const s of this.smokes) { if (Math.hypot(s.cen.x - a.x, s.cen.z - a.z) > a.distanceTo(b) + 5) continue; _n.subVectors(b, a); const L = _n.length(); if (L < 0.1) continue; _n.divideScalar(L);
      for (const q of s.P) { const x = q.hx - a.x, y = q.hy - a.y, z = q.hz - a.z, t = x * _n.x + y * _n.y + z * _n.z; if (t < 0 || t > L) continue; const d = Math.hypot(x - _n.x * t, y - _n.y * t, z - _n.z * t); if (d < 0.42 && !(q.ho > 0.4)) { q.hT = 0.7; q.ho = 0.7; q.hm = 0.75 * (1 - d / 0.8); } } }
  }
  // ---------- огонь ----------
  startFire(g, p, n) {
    const W = this.world, S = 0.5, lo = this.gfx.lo, C = [], seen = new Set(), open = [{ x: 0, z: 0, p: V(p.x, p.y, p.z), n: n.clone(), d: 0 }], T = FIRE_T[g.id]; seen.add('0,0');
    while (open.length && C.length < 110) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i].d < open[bi].d) bi = i; const c = open.splice(bi, 1)[0]; C.push(c);
      for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = c.x + x, nz = c.z + z, k = nx + ',' + nz; if (seen.has(k)) continue; const d = Math.hypot(nx, nz) * S; if (d > FIRE_R * (0.88 + R() * 0.16)) continue; _a.set(c.p.x, c.p.y + 0.3, c.p.z); _b.set(x, 0, z); if (W.raycast(_a, _b, S)) continue;
        const h = W.raycast(_c.set(p.x + nx * S, c.p.y + 0.5, p.z + nz * S), DOWN, 1.3); if (!h) continue; const m = h.face.normal.clone(); if (m.y < 0) m.negate(); if (m.y < 0.5) continue; seen.add(k); open.push({ x: nx, z: nz, p: h.point.clone(), n: m, d }); }
    }
    for (const c of C) {
      c.k = 0; c.bk = 0; c.on = c.d / FIRE_R * 1.1; c.off = T - 0.9 + R() * 0.9 - c.d / FIRE_R * 0.5; c.fl = []; const j = () => (R() - 0.5) * S * 0.9, m = lo ? ((c.x + c.z) & 1 ? 0 : 1) : c.d < 1.4 ? 2 : R() < 0.55 ? 2 : 1;
      for (let i = 0; i < m; i++) c.fl.push({ x: c.p.x + j(), y: c.p.y - 0.03, z: c.p.z + j(), W: (lo ? 1.35 : 1.0) + R() * 0.35, H: (1.0 + R() * 0.6) * (1.12 - 0.35 * c.d / FIRE_R), w: 0, h: 0, k: 0, seed: R(), b: 0.85 + R() * 0.3, f: 5 + R() * 5, ph: R() * 6 });
      c.gl = { x: c.p.x, y: c.p.y, z: c.p.z, n: c.n, r: 0.95, k: 0 }; c.bu = { x: c.p.x, y: c.p.y, z: c.p.z, n: c.n, r: 0.5 + R() * 0.16, k: 0 };
    }
    const f = { g, p: V(p.x, p.y, p.z), C, S: [], t: 0, T, k: 0, tick: 0, src: g.src, own: g.own, id: g.id, snd: 0, sm: 0 }; this.fires.push(f); this.audio.nadeAt('ignite_big', f.p, this.listener());
    if (this.smokes.some((s) => s.t > 0.5 && Math.hypot(s.cen.x - p.x, s.cen.z - p.z) < SMOKE_R + 0.8 && Math.abs(s.src.y - p.y) < 2)) this.douse(f);
  }
  douse(f) { if (f.t < f.T - 0.4) { f.T = f.t + 0.4; f.dead = true; for (const c of f.C) c.off = Math.min(c.off, f.t + R() * 0.35); this.audio.nadeAt('hiss', f.p, this.listener()); } }
  fireTick(dt) {
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i]; f.t += dt; let live = 0; const t = f.t;
      for (const c of f.C) { const a = sm(c.on, c.on + 0.35, t) * (1 - sm(c.off, c.off + 0.5, t)); c.k = a; if (a > 0.3) live++; c.bk = Math.max(c.bk, a) ; for (const q of c.fl) { const w = 0.86 + 0.14 * Math.sin(t * q.f + q.ph); q.k = Math.min(1, a * 1.1) * (0.9 + 0.1 * w); q.w = q.W * (0.5 + 0.5 * a); q.h = q.H * (0.35 + 0.65 * a) * w; } c.gl.k = a; c.bu.k = 0.4 * c.bk * (1 - sm(f.T + 5, f.T + 9, t)); }
      f.k = live / f.C.length;
      if (t < f.T) {
        if ((f.snd -= dt) <= 0) { f.snd = 1.5; this.audio.nadeAt('fire', f.p, this.listener()); }
        if ((f.sm -= dt) <= 0 && f.S.length < 26) { f.sm = this.gfx.lo ? 0.3 : 0.13; const c = f.C[R() * f.C.length | 0]; if (c.k > 0.5) f.S.push({ x: c.p.x, y: c.p.y + 0.8, z: c.p.z, s: 0.5, rot: R() * 6, a: 0, c: 0.1, heat: 0, v: R() * 4 | 0, t: 0, vr: R() - 0.5 }); }
        if (f.own && (f.tick -= dt) <= 0) { f.tick = Math.max(0, f.tick + 0.2); for (const e of this.ents()) if (e.alive && !this.ally(f.src, e) && this.burns(f, e.pos)) { e.burn = Math.min(1, (e.burn || 0) + 0.34); this.hurt(e, FIRE_DPS * 0.2 * e.burn, f.src, f.id); } else if (e.burn) e.burn = 0; }
      }
      for (let j = f.S.length - 1; j >= 0; j--) { const p = f.S[j]; p.t += dt; if (p.t > 2.2) { f.S.splice(j, 1); continue; } p.y += dt * (1.1 - p.t * 0.25); p.s = 0.5 + p.t * 0.75; p.rot += p.vr * dt; p.a = 0.42 * sm(0, 0.3, p.t) * (1 - sm(0.8, 2.2, p.t)); }
      if (t > f.T + 9) this.fires.splice(i, 1);
    }
  }
  burns(f, p) { if (p.y > f.p.y + 2.2 || p.y < f.p.y - 1.5) return false; for (const c of f.C) if (c.k > 0.35 && Math.abs(c.p.x - p.x) < 0.52 && Math.abs(c.p.z - p.z) < 0.52 && p.y - c.p.y < 1.1 && p.y - c.p.y > -0.6) return true; return false; }
  hot(p, pad = 0.9) { for (const f of this.fires) if (f.t < f.T && Math.hypot(f.p.x - p.x, f.p.z - p.z) < FIRE_R + pad && Math.abs(f.p.y - p.y) < 2) return f; return null; }
  // ---------- ложная ----------
  decoyTick(dt) {
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const g = this.decoys[i], L = this.listener(); g.t += dt;
      if (g.t > DECOY_T) { g.m.removeFromParent(); this.decoys.splice(i, 1); this.gfx.pop(g.p); this.audio.nadeAt('decoy_pop', g.p, L); if (g.own) for (const e of this.ents()) if (e.alive && !this.ally(g.src, e) && e.pos.distanceTo(g.p) < 1.6) this.hurt(e, 5, g.src, 'decoy'); continue; }
      if ((g.next -= dt) > 0) continue;
      g.left ??= 0; if (g.left <= 0) { g.left = 1 + (R() * 5 | 0); const b = this.bots.filter((x) => x.alive && !x.target && x !== g.src && !this.ally(g.src, x) && x.pos.distanceTo(g.p) < 26); if (b.length && R() < 0.6) { const x = b[R() * b.length | 0]; x.hear(g.p, x.pos.distanceTo(g.p), true); } }
      const w = g.gun ||= this.gunOf(g.src), W = WEAPONS[w.id] || WEAPONS.ak; this.audio.shot(w.id, false, g.p, L, w.model); this.fx.muzzleFlash(_eye2.copy(g.p).setY(g.p.y + 0.08), UP, false);
      g.left--; g.next = g.left > 0 ? 60 / W.rpm * (1 + R() * 0.15) : 0.7 + R() * 1.9; g.m.position.y += 0; g.m.rotateY((R() - 0.5) * 0.3);
    }
  }
  gunOf(e) { const id = e.isMe ? this.cfg().primary || 'pistol' : e.inv ? e.inv.primary || 'pistol' : WEAPONS[e.weaponId]?.nade || e.weaponId === 'knife' ? 'ak' : e.weaponId; return { id, model: id === 'pistol' ? (e.isMe ? this.cfg().pistol : e.inv?.pistol || e.loadout?.pistol?.model) : undefined }; }

  // ---------- боты ----------
  // цель броска: скорость из точки a, чтобы граната с первым касанием упала в b (перебор углов и силы, проверка полётом)
  solve(a, b, ground) {
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz); let best = null, bs = 1.6;
    for (const sp of [13.2, 9]) for (let e = 0; e <= 1.1; e += 0.14) {
      const o = { p: a.clone(), v: V(Math.sin(yaw) * Math.cos(e), Math.sin(e), Math.cos(yaw) * Math.cos(e)).multiplyScalar(sp) }, v0 = o.v.clone(); let t = 0, hit = false;
      if (d > sp * sp / G * Math.sin(2 * e) + 6) continue;
      while (t < 2.6 && !hit) { flyStep(this.world, o, 0.05, () => (hit = true)); t += 0.05; if (!ground && t > FUSE) break; }
      const m = o.p.distanceTo(b); if (m < bs) { bs = m; best = v0; }
    } return best;
  }
  botThink(b, dt) {
    const s = this.bt.get(b) || { cd: 3 + R() * 5 }; this.bt.set(b, s); if (!b.alive) { s.th = null; return; } const N = b.inv?.nades; if (!N?.length) return;
    if (s.th) { s.th.t -= dt; if (s.th.t <= 0) { const q = s.th; s.th = null; const k = N.indexOf(q.id); if (k >= 0 && b.alive) { N.splice(k, 1); b.eye(_eye2); this.botThrow(b, q.id, _eye2.clone().addScaledVector(q.v, 0.03), q.v); } b.avatar.setWeapon(b.weaponId, b.cfg); } else { b.nextShot = Math.max(b.nextShot, performance.now() / 1000 + 0.35); b.avatar.setWeapon(s.th.id, NCFG); } return; }
    if ((s.cd -= dt) > 0) return; s.cd = 0.8 + R() * 1.2;
    const w = !b.target && !b.mem && b.nadeAt, e = b.target?.alive ? b.target.pos : b.mem ? b.mem.p : w ? w.p : null; if (!e) return; const d = e.distanceTo(b.pos); if (d < 6.5 || d > 24) return; const lost = !b.target;
    const want = N.filter((id) => w ? w.ids.includes(id) : id === 'flash' ? R() < 0.6 : id === 'smoke' ? b.hp < 60 || (b.team && R() < 0.25) : id === 'decoy' ? lost && R() < 0.4 : lost ? R() < 0.9 : R() < 0.45); if (w) b.nadeAt = null; if (!want.length) return;
    const id = want[R() * want.length | 0], to = V(e.x, e.y + 0.1, e.z); if (id === 'smoke') to.lerp(b.pos, 0.35); if (this.bots.some((x) => x !== b && x.alive && this.ally(b, x) && x.pos.distanceTo(to) < 4.5) || (this.ally(b, this.me) && this.me.alive && this.me.pos.distanceTo(to) < 5)) return;
    b.eye(_eye2); const v = this.solve(_eye2.clone(), to, id !== 'he' && id !== 'flash'); if (!v) return; s.th = { id, v, t: 0.55 }; s.cd = 9 + R() * 10; b.throwT = 0.6; b.throwY = Math.atan2(-v.x, -v.z); b.throwP = Math.min(0.9, Math.atan2(v.y, Math.hypot(v.x, v.z)));
  }
}
const NCFG = { optic: 'none', muzzle: 'none', under: 'none', side: 'none', skin: 'default' };
const NEAR = [[0, 0, 0], [0.35, 0, 0], [-0.35, 0, 0], [0, 0, 0.35], [0, 0, -0.35], [0, 0.3, 0], [0, -0.3, 0]], _eye = V(), _eye2 = V();
