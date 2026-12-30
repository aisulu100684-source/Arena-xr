// Плавное движение другого игрока по сети.
// • Время снимка — по часам отправителя (st[7], мс), поэтому неровная доставка не меняет скорость движения.
// • Показываем с небольшим запасом: он сам растёт при плохой связи и уменьшается при хорошей (60–300 мс), меняясь незаметно.
// • Снимок опоздал — игрок ещё чуть-чуть движется по инерции и мягко останавливается, а поправка потом вводится плавно.
const MIN = 60, MAX = 300, COAST = 240;   // мс: запас и сколько ехать по инерции
const TELEPORT = 3;                        // м между соседними снимками — это перенос (возрождение), а не бег
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class NetTrack {
  constructor() { this.buf = []; this.off = null; this.jit = 20; this.gap = 40; this.shift = 0; this.prev = null; this.timed = false; this.err = [0, 0, 0]; this.clear(); }
  // забыть путь (возрождение); часы и качество связи помним
  clear() { this.buf.length = 0; this.err.fill(0); this.shown = null; this.coast = false; this.fresh = false; }
  // st: [x, y, z, yaw, pitch, оружие, флаги, время отправителя]; now — время прихода
  push(st, now) {
    const timed = Number.isFinite(st[7]), t = timed ? st[7] : now, L = this.buf;
    if (timed !== this.timed) { this.timed = timed; this.off = null; this.clear(); }
    const last = L[L.length - 1], lag = now - t;
    if (this.off === null || Math.abs(lag - this.off) > 3000) { this.off = lag; this.clear(); this.shift = lag + MIN + 20; }
    else {
      if (last && t <= last.t) return;   // повтор или обогнавший друг друга пакет
      if (lag < this.off) this.off = lag; else this.off += (lag - this.off) * 0.01;
      this.jit = Math.max(lag - this.off, this.jit * 0.985);
      if (last && t - last.t < 500) this.gap = Math.max(t - last.t, this.gap * 0.985);
    }
    L.push({ t, x: st[0], y: st[1], z: st[2], yaw: st[3], pitch: st[4], w: st[5] | 0, f: st[6] | 0 });
    if (L.length > 40) L.shift();
    this.fresh = true;
  }
  // положение на сейчас: { x, y, z, yaw, pitch, w, f, dt } (dt — секунд с прошлого кадра) или null
  sample(now) {
    const L = this.buf, dms = this.prev === null ? 0 : clamp(now - this.prev, 0, 250); this.prev = now;
    if (!L.length) return null;
    const want = this.off + clamp(this.gap + this.jit + 12, MIN, MAX), d = want - this.shift;
    this.shift += Math.abs(d) > 500 ? d : clamp(d, -0.06 * dms, 0.12 * dms);
    const rt = now - this.shift, n = L.length, b = L[n - 1];
    let s;
    if (rt >= b.t) {
      s = { x: b.x, y: b.y, z: b.z, yaw: b.yaw, pitch: b.pitch };
      const a = L[n - 2], step = a ? b.t - a.t : 0, late = Math.min(rt - b.t, COAST);
      this.coasting = false;
      if (step > 0 && step < 250) {
        const vx = (b.x - a.x) / step, vz = (b.z - a.z) / step, v = Math.hypot(vx, vz);
        if (v > 0.0003 && v < 0.012) { const k = late - late * late / (2 * COAST); s.x += vx * k; s.z += vz * k; this.coasting = true; }   // до 12 м/с
      }
      s.w = b.w; s.f = b.f;
    } else {
      let i = n - 1; while (i > 0 && L[i - 1].t > rt) i--;
      const q = L[i], p = L[Math.max(0, i - 1)], jump = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) > TELEPORT;
      const k = jump || q.t === p.t ? 1 : clamp((rt - p.t) / (q.t - p.t), 0, 1), m = (c) => p[c] + (q[c] - p[c]) * k;
      s = { x: m('x'), y: m('y'), z: m('z'), yaw: lerpAngle(p.yaw, q.yaw, k), pitch: m('pitch'), w: q.w, f: q.f };
      this.coasting = false;
    }
    // ехали по инерции, и пришло настоящее положение — сгладить разницу
    if (this.coast && this.fresh && this.shown) {
      const e = [this.shown.x - s.x, this.shown.y - s.y, this.shown.z - s.z];
      this.err = Math.hypot(...e) < 2 ? e : [0, 0, 0];
    }
    this.fresh = false; this.coast = this.coasting;
    const k = Math.exp(-dms / 90); for (let i = 0; i < 3; i++) this.err[i] *= k;
    s.x += this.err[0]; s.y += this.err[1]; s.z += this.err[2]; s.dt = dms / 1000;
    this.shown = s;
    return s;
  }
}

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
