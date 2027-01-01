// Круглый радар: план карты вокруг игрока, вращается вместе с ним. Точки A и B, свои, замеченные враги, бомба; под кругом — название места.
// Планы карт нарисованы по настоящей геометрии (scripts/radar).
const $ = (id) => document.getElementById(id);
const PLAN = {   // прямоугольник плана на карте и сколько метров помещается от середины до края круга
  sponza: { x: -12.97, z: -7.06, w: 25.20, h: 13.20, r: 11 },
  arena: { x: -16.22, z: -13.82, w: 35.10, h: 32.55, r: 14 },
  sands: { x: -47.75, z: -47.75, w: 93.00, h: 96.00, r: 25 },
  caravan: { x: -46.25, z: -43.25, w: 91.50, h: 87.00, r: 25 },
};
// места: [x0, z0, x1, z1, название]; первое подходящее сверху вниз
const PLACES = {
  sands: [
    [-12, -47, 16, -31, 'База спецназа'], [-8, 33.5, 22, 47, 'База террористов'], [-47, -44, -21, -20, 'Точка A'], [20, -30.5, 45, -4, 'Точка B'],
    [-47, 33, -33.5, 43, 'Ворота'], [-47, -20, -31, 33, 'Длинная улица'], [-34, 35, -8, 43, 'Проход к длинной'], [-21, -24, -13.5, 9.5, 'Короткая'], [-14, 3.5, 0, 9.5, 'Короткая'],
    [-14, -11, 9.5, 21.5, 'Площадь'], [0, 21, 9.5, 34, 'Спуск к площади'], [-8.5, -32, -1.5, -10, 'Переулок спецназа'], [-2, -25, 21, -18, 'Проход к B'],
    [9, 9.5, 31, 15.5, 'Крытый ход'], [29.5, 7.5, 43, 24.5, 'Крытый двор'], [35.5, -5, 42, 8, 'Крытый ход'], [21, 24, 41, 43, 'Вход в крытый ход'], [15, -43, 31, -29, 'Двор за B'], [-22.5, -44, -11, -37, 'Проход к A'],
  ],
  caravan: [
    [-15, -44, 14, -33.5, 'База спецназа'], [-17, 29, 15, 43, 'База террористов'], [22, -35.5, 45, -11.5, 'Двор A'], [-44, -31, -20, -7.5, 'Рынок B'],
    [-13, -11, 9, 9, 'Площадь'], [23, -12, 44, 31, 'Улица к A'], [14, 30, 35, 41, 'Улица к A'], [-44, -8, -33, 30, 'Улица к B'], [-44, 30, -16, 40, 'Улица к B'],
    [-6, 8, 3, 31, 'Проход к площади'], [-20, -23, -11, 2, 'Галерея'], [8, -25, 24, 0, 'Проход к A'], [-12, -35, 0, -10, 'Переулок спецназа'], [-27, -42, -14, -30, 'Проход к B'], [14, -42, 24, -25, 'Проход к A'],
  ],
};
const SEE = 0.18, KEEP = 0.9;   // как часто искать врагов взглядом и сколько держать метку, с

export class Radar {
  // ctx: { me, world, ents() — все, кроме игрока, yaw(), eye(o), smoke(a, b), bomb() }
  constructor(ctx) {
    this.ctx = ctx; this.el = $('radar'); this.disc = this.el.querySelector('.rd-disc'); this.img = this.disc.querySelector('img');
    this.name = this.el.querySelector('.rd-name'); this.north = this.el.querySelector('.rd-n'); this.pool = []; this.seen = new Map(); this.seeT = 0;
    this.site = {}; for (const s of ['A', 'B']) { const b = document.createElement('b'); b.textContent = s; this.disc.append(b); this.site[s] = b; }
  }
  load(id) {
    this.map = id; this.plan = PLAN[id]; this.el.classList.toggle('none', !this.plan); this.seen.clear();
    if (this.plan) this.img.src = `assets/radar/${id}.webp?v=202701011718`;
    this.places = PLACES[id] || []; this.name.textContent = ''; this.place = '';
  }
  dot(i) { let d = this.pool[i]; if (!d) { d = document.createElement('i'); this.disc.append(d); this.pool.push(d); } return d; }
  update(dt) {
    const c = this.ctx, w = c.world, P = this.plan, me = c.me, p = me.pos; if (w.id !== this.map) { this.load(w.id); return; } if (!P) return;
    const R = this.disc.clientWidth / 2; if (!R) return;
    const k = R / P.r, yaw = c.yaw(), sn = Math.sin(yaw), cs = Math.cos(yaw);
    // план: точка игрока — в середину круга, «вперёд» — вверх
    const S = this.img.style, W = (P.w * k).toFixed(1) + 'px'; if (S.width !== W) S.width = W;
    const ox = (p.x - P.x) * k, oz = (p.z - P.z) * k;
    S.transformOrigin = `${ox.toFixed(1)}px ${oz.toFixed(1)}px`; S.transform = `translate(${(R - ox).toFixed(1)}px,${(R - oz).toFixed(1)}px) rotate(${yaw.toFixed(4)}rad)`;
    const at = (el, x, z, rim, turn) => {
      let dx = (x - p.x) * k, dz = (z - p.z) * k, X = dx * cs - dz * sn, Y = dx * sn + dz * cs; const L = Math.hypot(X, Y);
      if (L > rim) { X *= rim / L; Y *= rim / L; }
      el.style.transform = `translate(${(R + X).toFixed(1)}px,${(R + Y).toFixed(1)}px) translate(-50%,-50%)${turn != null ? ` rotate(${turn.toFixed(3)}rad)` : ''}`;
      return L <= rim;
    };
    this.north.style.transform = `rotate(${yaw.toFixed(4)}rad)`;
    const M = w.meta?.sites; for (const s of ['A', 'B']) { const e = this.site[s]; e.style.display = M ? '' : 'none'; if (M) at(e, M[s].c[0], M[s].c[1], R * 0.87); }
    // враги: видны, пока на них смотришь (и ещё чуть-чуть)
    const now = performance.now() / 1000, L = c.ents();
    if ((this.seeT -= dt) <= 0) {
      this.seeT = SEE; const eye = c.eye(), t = this._t ||= eye.clone();
      if (me.alive) for (const e of L) {
        if (!e.alive || (me.team && e.team === me.team)) continue;
        const dx = e.pos.x - eye.x, dz = e.pos.z - eye.z, d = Math.hypot(dx, dz); if (d > 1 && (-sn * dx - cs * dz) / d < 0.64) continue;
        t.set(e.pos.x, e.pos.y + 1.35, e.pos.z); if (w.visible(eye, t) && !c.smoke(eye, t)) this.seen.set(e, now);
      }
    }
    let n = 0; const B = c.bomb();
    for (const e of L) {
      if (!e.alive) continue; const mate = me.team && e.team === me.team;
      if (!mate && now - (this.seen.get(e) ?? -9) > KEEP) continue;
      const d = this.dot(n++), cl = mate ? (e === B?.carrier ? 'mate c4' : 'mate') : 'foe'; if (d.className !== cl) d.className = cl;
      at(d, e.pos.x, e.pos.z, mate ? R * 0.93 : R * 0.97, mate ? yaw - e.yaw : null);
    }
    if (B?.pos) { const d = this.dot(n++), cl = 'bomb' + (B.hot ? ' hot' : ''); if (d.className !== cl) d.className = cl; at(d, B.pos.x, B.pos.z, R * 0.87); }
    for (let i = 0; i < this.pool.length; i++) { const v = i < n ? '' : 'none'; if (this.pool[i].style.display !== v) this.pool[i].style.display = v; }
    const q = this.places.find((b) => p.x >= b[0] && p.x <= b[2] && p.z >= b[1] && p.z <= b[3])?.[4];
    if (q && q !== this.place) this.name.textContent = this.place = q;
  }
}
