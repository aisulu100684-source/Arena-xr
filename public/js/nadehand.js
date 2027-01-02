// Граната в руках игрока: достать → держать → выдернуть чеку (зажата кнопка) → отпустить — бросок. Анимации — nadeview.js, полёт и эффекты — nades.js.
// ЛКМ — бросок из-за головы, ПКМ — снизу, обе — средний, как в CS2.
import * as THREE from 'three';
import { nadePlay, nadeStep, nadeLen, nadeMeta } from './nadeview.js?v=202701020739';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _d = V(), _p = V(), _v = V();
const KIND = { 1: 'throw', 2: 'lob', 3: 'mid' }, POWER = { throw: 1, mid: 0.66, lob: 0.34 };
export class NadeHand {
  constructor(ctx) { Object.assign(this, ctx); this.st = ''; this.b = 0; this.hist = []; }
  get wm() { const m = this.curModel(); return m.nade ? m : null; }
  // чека выдернута или уже бросок: менять оружие поздно
  get busy() { return this.st === 'throw'; }
  get primed() { return this.st === 'pull' || this.st === 'hold'; }
  go(st, clip = st) { this.st = st; this.t = 0; if (this.wm) nadePlay(this.wm, clip); }
  equip(wm) { wm.v.next = null; wm.v.snd.length = 0; this.hist.length = 0; this.b = 0; this.sent = false; this.go('draw'); wm.group.visible = true; }
  inspect() { if (this.st === 'idle' || this.st === 'insp') this.go('insp', (window.__rare ?? Math.random() < 0.25) ? 'rare' : 'insp'); }
  input(fire, ads) {
    const b = (fire ? 1 : 0) | (ads ? 2 : 0), t = this.now();
    if (b && (this.st === 'idle' || this.st === 'insp' || (this.st === 'draw' && this.t > nadeLen(this.wm.id, 'draw') * 0.8))) { this.go('pull'); this.hist.length = 0; }
    if (b !== this.b) { this.hist.push([t, b]); if (this.hist.length > 6) this.hist.shift(); this.b = b; }
    if (!b && this.primed && (this.st === 'hold' || this.t >= nadeLen(this.wm.id, 'pull'))) {
      // какие кнопки держали перед тем, как отпустить (почти одновременно отпущенные считаются вместе)
      let k = 0; for (let i = 0; i < this.hist.length; i++) { const e = i + 1 < this.hist.length ? this.hist[i + 1][0] : t; if (this.hist[i][1] && (e > t - 0.09 || i === this.hist.length - 2)) k |= this.hist[i][1]; }
      this.kind = KIND[k || 1]; this.sent = false; this.go('throw', this.kind);
    }
  }
  view(dt) {
    const wm = this.wm; if (!wm) return; this.t += dt;
    if (this.st === 'pull' && this.t >= nadeLen(wm.id, 'pull') && this.b) this.go('hold', 'hold');
    const v = nadeStep(wm, dt);
    while (v.snd.length) this.audio.nade(v.snd.shift(), wm.id);
    if ((this.st === 'draw' || this.st === 'insp') && v.clip === 'idle') this.st = 'idle';
    if (this.st === 'throw') {
      const c = nadeMeta(wm.id, this.kind);
      if (!this.sent && this.t >= c.rel) { this.sent = true; this.release(wm); }
      if (this.t >= nadeLen(wm.id, this.kind)) { this.st = ''; this.after(); }
    }
  }
  // точка и скорость броска: вдоль взгляда с небольшим подъёмом, плюс часть скорости игрока
  release(wm) {
    const { camera, player } = this, pw = POWER[this.kind];
    camera.getWorldPosition(_p); camera.getWorldDirection(_d);
    const up = Math.asin(THREE.MathUtils.clamp(_d.y, -1, 1)), a = up + (this.kind === 'lob' ? 0.1 : 0.16) * (1 - Math.abs(up) / (Math.PI / 2)), h = Math.hypot(_d.x, _d.z) || 1e-6;
    _d.set(_d.x / h * Math.cos(a), Math.sin(a), _d.z / h * Math.cos(a));
    const pos = _p.clone().addScaledVector(_d, 0.35); if (this.kind === 'lob') pos.y -= 0.25; else if (this.kind === 'mid') pos.y -= 0.12;
    _v.copy(player.vel || V()); const vel = _d.clone().multiplyScalar(14.3 * pw).addScaledVector(_v, 1);
    this.throwIt(wm.id, this.kind, { from: _p.clone(), pos, vel });
  }
  // VR: граната в кулаке; курок — чека, отпустил — бросок с размахом руки
  vr(dt, inp, wm) {
    const g = wm.group; if (wm.v.clip !== 'idle' || wm.v.next) { wm.v.next = 'idle'; nadeStep(wm, 0); } g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); wm.vr = true;
    const c = g.parent, p = c.getWorldPosition(V()), R = (this.track ||= []); R.push([this.now(), p]); while (R.length > 8) R.shift();
    this.t += dt; if (this.st === 'draw' || this.st === '') this.st = 'idle';
    if (this.st === 'idle' && inp.fire && !this.vf) { this.st = 'hold'; this.audio.nade('pin', wm.id); wm.pinOut = true; }
    if (this.st === 'hold' && !inp.fire) {
      const a = R[0], dtT = Math.max(0.02, this.now() - a[0]), vel = p.clone().sub(a[1]).divideScalar(dtT).multiplyScalar(2.1); if (vel.length() < 1.5) vel.copy(V(0, -0.3, -1).applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion())).multiplyScalar(1.5)); vel.clampLength(0, 18);
      this.kind = 'throw'; this.audio.nade('throw', wm.id); this.throwIt(wm.id, 'throw', { from: this.camera.getWorldPosition(V()), pos: p, vel }); wm.pinOut = false; this.st = ''; this.after();
    }
    this.vf = inp.fire;
  }
}
