// Оружие на земле: с погибшего падает основное оружие, а если его нет — пистолет (нож и гранаты не падают). Живой может выбросить сам: G или кнопка.
// Подобрать: пройти по оружию, если слот пуст; если занят (или издали, глядя на него) — E либо кнопка «рука» на плашке, своё при этом остаётся на земле.
// В сетевой игре оружие роняет сам погибший: событие wd всем остальным, подобрал — wt.
import * as THREE from 'three';
import { buildWeapon, disposeWeapon, WEAPONS, PRIMARIES, PISTOL_IDS, validLoadout, NADE_IDS } from './weapons.js?v=202701020522';
import { IS_MOBILE } from './settings.js?v=202701020522';
import { buildNade } from './nademodels.js?v=202701020522';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const MAX = IS_MOBILE ? 10 : 18, LIFE = 45, G = 15, REACH = 1.0, TAKE = 1.5, LOOK = 2.7;
const isNade = (w) => NADE_IDS.includes(w);
const _a = V(), _b = V(), _e = V(), _d = V(), _n = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), UP = V(0, 1, 0), DOWN = V(0, -1, 0);
const r2 = (v) => Math.round(v * 100) / 100;
const nums = (a, n, lim) => Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v) && Math.abs(v) < lim);

export class Drops {
  // ctx: { scene, world, audio, me, bots, listener(), envMap(), W, takeMine(d), net, armBot(b) }
  constructor(ctx) { this.ctx = ctx; this.list = []; this.n = 0; this.near = null; }

  clear() { for (const d of this.list) this.free(d); this.list.length = 0; this.near = null; }
  free(d) { d.root.removeFromParent(); if (isNade(d.w)) d.root.traverse((m) => m.geometry?.dispose()); else disposeWeapon(d.wm); }

  /** Положить в мир оружие. o: { id, w, cfg, ammo, pos, vel, yaw } */
  spawn(o) {
    const c = this.ctx, wm = isNade(o.w) ? { group: new THREE.Group().add(buildNade(o.w, true)) } : buildWeapon(o.w, o.cfg, { lite: true, envMap: c.envMap() });
    // центр модели — в начало узла; самая тонкая сторона — поперёк ствола: на ней оружие и лежит
    wm.group.position.set(0, 0, 0); wm.group.quaternion.identity(); wm.group.updateMatrixWorld(true);
    const box = new THREE.Box3();
    wm.group.traverse((m) => { if (m.isMesh && m.visible) { m.geometry.boundingBox || m.geometry.computeBoundingBox(); box.union(_bx.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); } });
    const s = box.getSize(V()), mid = box.getCenter(V());
    const root = new THREE.Group(); root.name = 'drop-' + o.w; root.add(wm.group); wm.group.position.copy(mid).negate();
    if (wm.charm) wm.charm.root.visible = false;
    root.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    root.position.copy(o.pos);
    root.quaternion.setFromEuler(new THREE.Euler(-0.5, o.yaw, 0.5, 'YXZ'));
    c.scene.add(root);
    const d = { ...o, wm, root, vel: o.vel.clone(), spin: V(-3 - Math.random() * 2, (Math.random() - 0.5) * 5, (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 3)), half: Math.max(0.02, s.x / 2), len: s.z / 2, t: 0, rest: 0, done: false, hold: o.mine ? 1.1 : 0.5 };
    this.list.push(d);
    while (this.list.length > MAX) { this.free(this.list[0]); this.list.shift(); }
    return d;
  }

  // ---------- кто что роняет ----------
  /** Погибший e роняет оружие (основное, иначе пистолет). Для игрока в сети — и остальным. */
  fromDead(e) {
    const c = this.ctx, w = e.isMe ? c.primaryOf() : e.inv ? e.inv.primary || (e.inv.pistol && 'pistol') : e.weaponId;
    if (!PRIMARIES.includes(w) && w !== 'pistol') return;
    const cfg = e.isMe ? c.cfgOf(w) : e.weaponId === w ? e.cfg : null; if (!cfg) return;
    const ammo = e.isMe ? c.W.ammo[w] : e.weaponId === w ? e.ammo : null, yaw = e.yaw;
    const v = V(-Math.sin(yaw) * 1.4 + (Math.random() - 0.5), 1.6 + Math.random() * 0.6, -Math.cos(yaw) * 1.4 + (Math.random() - 0.5));
    this.put({ w, cfg, ammo, yaw, vel: v, pos: V(e.pos.x - Math.sin(yaw) * 0.25, e.pos.y + 1.15, e.pos.z - Math.cos(yaw) * 0.25) }, e.isMe);
  }
  /** Появление оружия; say — рассказать остальным игрокам. */
  put(o, say) {
    const c = this.ctx; o.id = `${c.net.connected ? c.net.id : 'x'}-${++this.n}`; o.ammo = Math.max(0, Math.min(WEAPONS[o.w].mag || 1, o.ammo ?? 99));
    const d = this.spawn(o);
    if (say && c.net.connected) c.say({ k: 'wd', i: o.id, w: o.w, c: o.cfg, a: o.ammo, y: r2(o.yaw), p: o.pos.toArray().map(r2), v: o.vel.toArray().map(r2) });
    return d;
  }
  recv(d) {
    if (d.k === 'wt') { const i = this.list.findIndex((x) => x.id === d.i); if (i >= 0) { this.free(this.list[i]); this.list.splice(i, 1); } return; }
    if ((!PRIMARIES.includes(d.w) && d.w !== 'pistol' && !isNade(d.w)) || typeof d.i !== 'string' || d.i.length > 40 || !nums(d.p, 3, 5000) || !nums(d.v, 3, 30) || this.list.some((x) => x.id === d.i)) return;
    const cfg = isNade(d.w) ? {} : validLoadout({ [d.w]: d.c })[d.w];
    this.spawn({ id: d.i, w: d.w, cfg, ammo: Math.max(0, Math.min(99, +d.a || 0)), yaw: Number.isFinite(d.y) ? d.y : 0, pos: V(...d.p), vel: V(...d.v) });
  }
  take(d) {
    const i = this.list.indexOf(d); if (i < 0) return;
    this.list.splice(i, 1); this.free(d);
    if (this.ctx.net.connected) this.ctx.say({ k: 'wt', i: d.id });
  }

  // ---------- кадр ----------
  // use — кнопку «взять» только что нажали
  update(dt, use) {
    const c = this.ctx, me = c.me; this.near = null;
    if (!this.list.length) return;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const d = this.list[i]; d.t += dt; d.hold -= dt;
      if (!c.rounds() && d.t > LIFE) { this.free(d); this.list.splice(i, 1); continue; }
      if (!d.done) this.fly(d, dt);
      if (d.root.position.y < c.world.killY) { this.free(d); this.list.splice(i, 1); }
    }
    // бот без основного подбирает то, на что наступил
    for (const b of c.bots) if (b.alive && b.inv && !b.inv.primary) {
      const d = this.list.find((x) => x.w !== 'pistol' && !isNade(x.w) && x.hold <= 0 && this.reach(x, b.pos, REACH)); if (!d) continue;
      this.take(d); b.inv.primary = d.w; (b.skins ??= {})[WEAPONS[d.w].model] = d.cfg.skin; c.armBot(b); b.ammo = Math.min(b.ammo, d.ammo || b.ammo);
    }
    if (!me.alive) return;
    // игрок: пустой слот — сразу, как только наступил; иначе (и издали) — по кнопке то, на что смотрит, а потом то, что ближе
    let best = null, bs = Infinity; const yaw = me.yaw, eye = c.eye(_e), dir = c.dir(_d);
    for (const d of this.list) {
      const free = c.slotFree(d.w); if (isNade(d.w) && !free) continue;   // гранат уже полно
      if (free && d.hold <= 0 && this.reach(d, me.pos, REACH)) { c.takeMine(d); return; }
      if (d.t < 0.35) continue;
      const q = d.root.position; let k = Infinity;
      const along = _a.copy(q).sub(eye).dot(dir), off = along > 0 ? Math.sqrt(Math.max(0, _a.lengthSq() - along * along)) : 9;
      if (along < LOOK && off < 0.16 + d.len * 0.7 && c.world.visible(eye, _b.copy(q).setY(q.y + 0.06))) k = off - 10;
      else if (!free && this.reach(d, me.pos, TAKE)) { const dx = q.x - me.pos.x, dz = q.z - me.pos.z, r = Math.hypot(dx, dz), f = r > 0.3 ? (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / r : 1; k = r - f * 0.6; }
      if (k < bs) { bs = k; best = d; }
    }
    this.near = best;
    if (best && use) { this.near = null; c.takeMine(best); }
  }
  reach(d, p, r) { const q = d.root.position; return Math.hypot(q.x - p.x, q.z - p.z) < r && q.y > p.y - 0.8 && q.y < p.y + 1.6; }

  // полёт: вращается, отскакивает от стен; у пола плавно ложится на бок по наклону поверхности
  fly(d, dt) {
    const c = this.ctx, p = d.root.position, v = d.vel; dt = Math.min(dt, 0.05);
    v.y -= G * dt;
    const L = v.length() * dt, r = 0.06;
    if (L > 1e-5) {
      _a.copy(v).normalize(); const h = c.world.raycast(p, _a, L + r);
      if (h) {
        _n.copy(h.face.normal); if (_n.dot(_a) > 0) _n.negate();
        p.copy(h.point).addScaledVector(_n, r);
        const vn = v.dot(_n), hit = -vn; v.addScaledVector(_n, -vn * (_n.y > 0.6 ? 1.28 : 1.4)); v.multiplyScalar(_n.y > 0.6 ? 0.55 : 0.8); d.spin.multiplyScalar(0.55);
        if (hit > 1.2 && (d.snd || 0) < 3) { d.snd = (d.snd || 0) + 1; c.audio.clatter?.(d.w === 'pistol', Math.min(1, hit / 5), p, c.listener()); }
        if (_n.y > 0.6) { d.floor = (d.floor || V()).copy(_n); d.rest = Math.max(d.rest, 0.001); }
      } else p.addScaledVector(v, dt);
    }
    if (d.rest > 0) {   // ложится
      d.rest += dt;
      const g = c.world.raycast(_b.copy(p).setY(p.y + 0.25), DOWN, 1.2);
      if (!g) { d.rest = 0; d.floor = null; return; }   // скатилось с края — падает дальше
      _n.copy(g.face.normal); if (_n.y < 0) _n.negate(); d.floor.lerp(_n, 0.3).normalize();
      this.flat(d, _q); const k = 1 - Math.exp(-dt * (6 + d.rest * 26)); d.root.quaternion.slerp(_q, k);
      const y = g.point.y + d.half / Math.max(0.5, _n.y); if (p.y < y || v.y < 0.4) { p.y += (y - p.y) * k; if (v.y < 0) v.y = 0; }
      const fr = Math.exp(-dt * 7); v.x *= fr; v.z *= fr;
      if (d.rest > 0.75) { d.root.quaternion.copy(_q); p.y = y; d.done = true; }
      return;
    }
    const w = d.spin.length(); if (w > 0.01) d.root.quaternion.premultiply(_q.setFromAxisAngle(_a.copy(d.spin).divideScalar(w), w * dt));
  }
  // лёжа на боку: ось «вправо» модели — вдоль нормали пола (той стороной, к которой ближе), ствол — куда смотрел
  flat(d, out) {
    const q = d.root.quaternion, n = d.floor, side = _a.set(1, 0, 0).applyQuaternion(q).dot(n) >= 0 ? 1 : -1;
    const f = _b.set(0, 0, 1).applyQuaternion(q); f.addScaledVector(n, -f.dot(n)); if (f.lengthSq() < 1e-4) f.set(1, 0, 0).addScaledVector(n, -n.x);
    f.normalize(); const x = V().copy(n).multiplyScalar(side), y = V().crossVectors(f, x);
    return out.setFromRotationMatrix(_m.makeBasis(x, y, f));
  }
}
const _bx = new THREE.Box3();
