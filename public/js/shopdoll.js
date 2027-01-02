// Боец справа в окне магазина: своя маленькая сцена поверх затемнённого кадра. В руках — то, что сейчас в руках у игрока.
import * as THREE from 'three';
import { Avatar } from './avatar.js?v=202701021118';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class ShopDoll {
  constructor(env) {
    const s = this.scene = new THREE.Scene(); s.environment = env; s.environmentIntensity = 0.18;
    const key = new THREE.DirectionalLight(0xfff1dd, 0.8); key.position.set(-2.2, 3, 2.4);
    const rim = new THREE.DirectionalLight(0xa9c8ff, 0.8); rim.position.set(2.5, 2.2, -2.5);
    s.add(key, rim, new THREE.HemisphereLight(0xcfdcf0, 0x2c2620, 0.32));
    this.cam = new THREE.PerspectiveCamera(24, 0.6, 0.1, 20);
    // затемнение кадра под окном
    this.dimS = new THREE.Scene(); this.dimC = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.dim = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    this.dimS.add(this.dim);
    this.env = env; this.pos = V(); this.size = new THREE.Vector2(); this.yaw = -0.16;
  }
  draw(dt, r, k, o) {
    const look = o.team === 'T' ? 'teamT' : 'teamCT';
    if (!this.av) { this.av = new Avatar(this.scene, { name: 'shop', envMap: this.env, camo: look }); this.look = look; this.av.hideTag = true; }
    const a = this.av; if (this.look !== look) { this.look = look; a.setTeamLook(look, '#fff'); }
    a.setWeapon(o.id, o.cfg);
    a.update(dt, { pos: this.pos, yaw: this.yaw + Math.PI, pitch: -0.12, rest: o.id === 'pistol' ? [0.5, 0.8, 1.4, -0.06, -0.36] : o.id === 'knife' || o.id === 'c4' ? null : [0.52, 0.8, 1.27, 0.12, -0.17] });
    // здесь всегда подробная модель на свету и без пятна-тени под ногами
    if (a.near) { a.near.visible = true; if (a.far) a.far.visible = false; }
    a.blob.visible = false; { const u = a.mat?.userData.charUniforms?.uSun; if (u) u.value = 1; }
    this.scene.updateMatrixWorld(true);

    const au = r.autoClear, su = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false;
    this.dim.material.opacity = 0.62 * k; r.render(this.dimS, this.dimC);
    // боец — правее колонок, от верхней четверти экрана до нижней полосы
    const S = r.getSize(this.size), u = Math.min(S.y / 100, S.x / 200), w = 50 * u, x = Math.max(0, S.x - 51 * u);
    this.cam.aspect = w / S.y; this.cam.updateProjectionMatrix();
    this.cam.position.set(0, 1.28, 5.1); this.cam.lookAt(0, 0.93, 0);
    r.setScissorTest(true); r.setScissor(x, 0, w, S.y); r.setViewport(x, 0, w, S.y);
    r.clearDepth(); r.render(this.scene, this.cam);
    r.setScissorTest(false); r.setViewport(0, 0, S.x, S.y); r.setScissor(0, 0, S.x, S.y);
    r.autoClear = au; r.shadowMap.autoUpdate = su;
  }
}
