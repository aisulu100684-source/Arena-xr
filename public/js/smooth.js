// Сглаживание анимаций от первого лица.
// 1) bake/read — клип по ключам превращается в плотную дорожку, сглаженную по времени: движение не останавливается на ключах,
//    а перетекает через них; к концам клипа окно сужается, поэтому начало и конец точно совпадают с позой покоя.
// 2) Inert — переход между клипами: разница поз гаснет, сохраняя набранную скорость (без «замерла и поехала снова»).
const HZ = 120, PI2 = 2 * Math.PI;

/** fn(t, out) — поза клипа (N чисел), D — длина, с; sig(i) — сглаживание канала, с; lag(i) — запаздывание канала, с. */
export function bake(fn, D, N, sig, lag) {
  const n = Math.max(2, Math.ceil(D * HZ) + 1), h = D / (n - 1), SUB = 2, m = (n - 1) * SUB + 1, raw = new Float64Array(m * N), tmp = new Float64Array(N);
  for (let j = 0; j < m; j++) { fn(j * h / SUB, tmp); raw.set(tmp, j * N); }
  const data = new Float64Array(n * N), at = (x, i) => {
    if (x <= 0) return raw[i]; if (x >= m - 1) return raw[(m - 1) * N + i];
    const a = Math.floor(x), u = x - a; return raw[a * N + i] * (1 - u) + raw[(a + 1) * N + i] * u;
  };
  for (let i = 0; i < N; i++) {
    const S = sig(i), L = lag ? lag(i) : 0;
    for (let k = 0; k < n; k++) {
      const t = k * h, d = Math.min(t, D - t), s = Math.min(S, d / 2.6), c = (t - Math.min(L, d * 0.5)) / h * SUB;
      if (s < 0.002) { data[k * N + i] = at(c, i); continue; }
      let v = 0, w = 0;
      for (let q = -6; q <= 6; q++) { const g = Math.exp(-q * q * 0.0868); v += g * at(c + q * s * 0.4167 / h * SUB, i); w += g; }   // ±2.5 σ
      data[k * N + i] = v / w;
    }
  }
  return { data, n, N, D, h };
}
export function read(T, t, out) {
  const x = Math.min(T.n - 1, Math.max(0, t / T.h)), a = Math.min(T.n - 2, Math.floor(x)), u = x - a, A = a * T.N, B = A + T.N, d = T.data;
  for (let i = 0; i < T.N; i++) out[i] = d[A + i] * (1 - u) + d[B + i] * u;
  return out;
}

/** Гасит разницу между показанной позой и новым клипом (критически затухающая пружина).
 *  ang(i) — канал-угол (лишние обороты отбрасываются), quats — начала четвёрок-кватернионов, vmax(i) — предел скорости разницы. */
export class Inert {
  constructor(N, ang, quats, vmax) { this.N = N; this.ang = ang; this.quats = quats; this.vmax = vmax; this.last = new Float64Array(N); this.prev = new Float64Array(N); this.x = new Float64Array(N); this.v = new Float64Array(N); this.ok = 0; this.on = false; this.dt = 1 / 60; }
  reset() { this.ok = 0; this.on = false; }
  /** s — новая поза (меняется на месте); cut — клип сменился; w — быстрота затухания, 1/с; s0 — поза нового клипа кадром раньше (в его начале)
   *  Новый клип идёт со своей скоростью, а прежнее движение докатывается поверх него. */
  step(s, dt, cut, w, s0 = s) {
    const { N, last, prev, x, v } = this;
    for (const q of this.quats) if (this.ok && last[q] * s[q] + last[q + 1] * s[q + 1] + last[q + 2] * s[q + 2] + last[q + 3] * s[q + 3] < 0) for (let i = q; i < q + 4; i++) { last[i] = -last[i]; prev[i] = -prev[i]; }
    if (cut && this.ok) {
      this.on = true; this.w = w; this.t = 0;
      for (let i = 0; i < N; i++) {
        let d = last[i] - s0[i]; if (this.ang(i)) d -= Math.round(d / PI2) * PI2;
        const vl = this.ok > 1 ? (last[i] - prev[i]) / this.dt : 0, m = this.vmax(i);
        x[i] = d; v[i] = Math.max(-m, Math.min(m, vl));
      }
    }
    if (this.on) {
      this.t += dt; const t = this.t, k = Math.exp(-this.w * t);
      for (let i = 0; i < N; i++) s[i] += (x[i] + (v[i] + this.w * x[i]) * t) * k;
      if (this.w * t > 9) this.on = false;
    }
    prev.set(last); last.set(s); this.dt = Math.max(1e-3, dt); this.ok = Math.min(2, this.ok + 1);
    return s;
  }
}
