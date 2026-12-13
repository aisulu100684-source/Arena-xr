// Визуальные эффекты и процедурный звук (без внешних аудиофайлов).
import * as THREE from 'three';
import { settings } from './settings.js?v=202612132146';

function flashTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,230,1)'); grd.addColorStop(0.25, 'rgba(255,200,90,0.9)'); grd.addColorStop(1, 'rgba(255,120,20,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(255,220,140,0.8)'; g.lineWidth = 6;
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * 62, 64 + Math.sin(a) * 62); g.stroke(); }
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

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.tracers = []; this.flashes = []; this.decals = []; this.sparks = [];
    this.tracerGeo = new THREE.CylinderGeometry(0.006, 0.006, 1, 5, 1, true); this.tracerGeo.rotateX(Math.PI / 2); this.tracerGeo.translate(0, 0, 0.5);
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.flashMat = new THREE.SpriteMaterial({ map: flashTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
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
    if (silenced) return;
    const s = new THREE.Sprite(this.flashMat);
    s.position.copy(pos).addScaledVector(dir, 0.04);
    const k = 0.14 + Math.random() * 0.08; s.scale.set(k, k, k); s.material.rotation = Math.random() * 6;
    s.userData.life = 0.05; this.scene.add(s); this.flashes.push(s);
    if (settings.dynLights) { this.flashLight.position.copy(pos); this.flashLight.intensity = 1.6; this.flashLife = 0.05; }
  }

  impact(point, normal, kind = 'wall') {
    const count = [3, 8, 14][settings.particles] || 4;
    const col = kind === 'blood' ? [0.7, 0.02, 0.02] : [1.0, 0.75, 0.35];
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

  clearDecals() { for (const d of this.decals) this.scene.remove(d); this.decals = []; }

  update(dt) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i]; t.userData.life -= dt;
      t.material.opacity = Math.max(0, t.userData.life / 0.07) * 0.85;
      if (t.userData.life <= 0) { this.scene.remove(t); if (t.material !== this.tracerMat) t.material.dispose(); this.tracers.splice(i, 1); }
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i]; f.userData.life -= dt;
      if (f.userData.life <= 0) { this.scene.remove(f); this.flashes.splice(i, 1); }
    }
    if (this.flashLife > 0) { this.flashLife -= dt; this.flashLight.intensity = this.flashLife > 0 ? 1.6 * this.flashLife / 0.05 : 0; }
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
const SAMPLES = { hsHit: 'hs_hit', hsKill: 'hs_kill', deathHead: 'death_head', death: 'death' };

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
  // в меня попали: в голову (не насмерть) — звук попадания в голову, в тело — прежний короткий удар
  hurtBy(head) { if (head && this.buf.hsHit) this.sample('hsHit', 0.9); else this.hurt(); }
  // моя смерть: в голову — death5 + «попадание в голову 2», иначе — обычный звук смерти
  myDeath(head) { if (head) { this.sample('deathHead', 0.9); this.sample('hsKill', 0.9); } else this.sample('death', 0.9); }
  setVolume(v) { if (this.master) this.master.gain.value = v; }

  // pos — мировая позиция (null = свой выстрел), listener — {pos, quat}
  shot(weapon, silenced, pos, listener) {
    if (!this.ctx) return;
    const p = SOUND_PROFILES[weapon] || SOUND_PROFILES.ak;
    const t = this.ctx.currentTime;
    const out = this.ctx.createGain();
    let dest = this.master;
    if (pos && listener) {
      const pan = this.ctx.createPanner();
      pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 2; pan.rolloffFactor = 1.1;
      const rel = pos.clone().sub(listener.pos).applyQuaternion(listener.quat.clone().invert());
      if (pan.positionX) { pan.positionX.value = rel.x; pan.positionY.value = rel.y; pan.positionZ.value = rel.z; } else pan.setPosition(rel.x, rel.y, rel.z);
      pan.connect(this.master); dest = pan;
    }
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
  hit(head) { this.click(head ? 2400 : 1600, 0.22, 0.05); }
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
  flip() { this.click(3200, 0.08, 0.015); setTimeout(() => this.click(2600, 0.1, 0.02), 180); }
  stab() { this.click(240, 0.3, 0.06); this.click(900, 0.12, 0.03); }
}
