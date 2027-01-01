// Снимок карт для радара: где пол, где препятствия. Запуск: сервер игры на :3000, NODE_PATH=$(npm root -g) node scripts/radar/scan.js <папка> <карта>
// Дальше scripts/radar/draw.py рисует из него картинку.
const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  const [, , out, map] = process.argv, b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage({ viewport: { width: 200, height: 120 } }); pg.setDefaultTimeout(60000);
  await pg.addInitScript((m) => localStorage.setItem('arenaxr.settings', JSON.stringify({ preset: 'low', lastMap: m, bots: 1 })), map);
  await pg.goto('http://localhost:3000/'); await pg.waitForFunction(() => window.__arena && __arena.state.mapReady);
  const r = await pg.evaluate(async () => {
    const w = __arena.world;
    // карты без сетки ботов: опоры — точки появления игроков
    const grid = () => { const g = { x0: w.bounds.min.x, z0: w.bounds.min.z, step: 2.5, nx: Math.ceil(w.size.x / 2.5) + 2, nodes: w.spawns.map((p) => ({ x: p.x, y: p.y, z: p.z, p })), col: new Map() }; for (const n of g.nodes) { const k = Math.floor((n.x - g.x0) / 2.5) + Math.floor((n.z - g.z0) / 2.5) * g.nx; (g.col.get(k) || g.col.set(k, []).get(k)).push(n); } return g; };
    const N = w.nav || grid(), far = w.nav ? 2.1 : 3.2, S = 0.15, V = (x, y, z) => ({ x, y, z }), V3 = N.nodes[0].p.constructor, a = new V3(), c = new V3(), D = new V3(0, -1, 0);
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const n of N.nodes) { x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); z0 = Math.min(z0, n.z); z1 = Math.max(z1, n.z); }
    x0 -= 3; z0 -= 3; x1 += 3; z1 += 3; const W = Math.ceil((x1 - x0) / S), H = Math.ceil((z1 - z0) / S), cls = new Uint8Array(W * H), hy = new Uint8Array(W * H);
    let y0 = 1e9, yM = -1e9; for (const n of N.nodes) { y0 = Math.min(y0, n.y); yM = Math.max(yM, n.y); }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = x0 + (i + 0.5) * S, z = z0 + (j + 0.5) * S, ix = Math.floor((x - N.x0) / N.step), iz = Math.floor((z - N.z0) / N.step), L = [];
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const n of N.col.get(ix + dx + (iz + dz) * N.nx) || []) L.push([Math.hypot(n.x - x, n.z - z), n]);
      L.sort((p, q) => p[0] - q[0]); let k = 0, y = 0;
      for (const [d, n] of L.slice(0, far > 3 ? 9 : 4)) {
        if (d > far) break;
        a.set(x, n.y + 1.75, z); c.set(n.x, n.y + 1.75, n.z); if (!w.visible(c, a)) continue;
        const h = w.raycast(a, D, 2.6); if (!h) continue; const dy = h.point.y - n.y;
        const cl = dy < 0.42 ? 1 : 2; if (!k || cl < k) { k = cl; y = h.point.y; } if (k === 1) break;
      }
      cls[j * W + i] = k; hy[j * W + i] = Math.max(0, Math.min(255, (y - y0) * 40));
    }
    const s = (u) => { let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t); };
    return { n: N.nodes.length, x0, z0, S, W, H, y0, yM, meta: w.meta ? { sites: w.meta.sites, buy: w.meta.buy } : null, cls: s(cls), hy: s(hy) };
  });
  fs.writeFileSync(`${out}/${map}.json`, JSON.stringify(r)); console.log(map, r.n, r.W, r.H, r.y0.toFixed(2), r.yM.toFixed(2)); await b.close();
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
