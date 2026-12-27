// Showcase maps: live-combat shots for Port Bastion, Iron Ridge, Blackout Foundry (desktop + phone).
// node test/showcase-maps-shot.js <outDir>   env PHONE=0 skips phone; MAP=portbastion|ironridge|blackout limits to one.
const fs = require('fs'), path = require('path'), { chromium } = require('playwright-core');
const ROOT = process.env.ROOTDIR || path.join(__dirname, '..'), OUT = process.argv[2] || '/tmp/showcase-shots';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const MAPS = [
  { id: 'portbastion', tag: 'port', spots: (sx, sy, M) => [{ n: 'overview', x: M, y: M, d: 55, D: 280 }, { n: 'combat', x: sx + 8, y: sy + 6, d: 36 }, { n: 'harbor', x: M, y: M + 2, d: 42 }] },
  { id: 'ironridge', tag: 'ridge', spots: (sx, sy, M) => [{ n: 'overview', x: M, y: M, d: 55, D: 280 }, { n: 'combat', x: sx + 6, y: sy + 8, d: 36 }, { n: 'pass', x: (sx + M) / 2, y: (sy + M) / 2, d: 40 }] },
  { id: 'blackout', tag: 'foundry', spots: (sx, sy, M) => [{ n: 'overview', x: M, y: M, d: 55, D: 280 }, { n: 'combat', x: sx + 7, y: sy + 5, d: 34 }, { n: 'hub', x: M, y: M + 3, d: 38 }] },
];
fs.mkdirSync(OUT, { recursive: true });
async function runMap(br, map, phone) {
  const ctx = await br.newContext(phone ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 } });
  const pg = await ctx.newPage(), errs = [], fails = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('response', r => { if (r.status() >= 400) fails.push(r.status() + ' ' + r.url()); });
  await pg.route('http://iron.test/**', r => { const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace('/iron-front/', '/')); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: 'nf' }); r.fulfill({ status: 200, contentType: MIME[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }); });
  if (phone) { await pg.goto('http://iron.test/iron-front/'); await pg.evaluate(() => localStorage.setItem('ifMobile', '1')); }
  await pg.goto('http://iron.test/iron-front/' + (phone ? '' : '?q=' + (process.env.SHOTQ || 'high'))); await pg.waitForTimeout(2000);
  await pg.evaluate(mapId => {
    const L = [['human', 'A', 'usa']];
    for (let i = 1; i < 8; i++) L.push(['easy', 'ABCDEFGH'[i], ['rus', 'usa', 'ger', 'chn', 'fra', 'jpn', 'irn'][i % 7]]);
    startGame('normal', { seed: 11, map: mapId, fog: false, slots: buildSlots(L, null, mapId) });
    G.opts.fog = false;
  }, map.id);
  await pg.waitForTimeout(4500);
  // nudge sim forward so units move and FX light up
  await pg.evaluate(() => { paused = false; for (let i = 0; i < 90; i++) { if (typeof tick === 'function') tick(1 / 30); } });
  await pg.waitForTimeout(800);
  const spots = await pg.evaluate(({ mapId, tag }) => {
    const P = G.players[ME], [sx, sy] = G.starts[P.start], M = MW / 2;
    window.__dbg = { map: G.mapName, theme: G.theme, night: !!G.nightMap, me: ME, sx, sy, water: !!R3.water, hq: G.ents.filter(e => e.t === 'hq').length };
    const defs = {
      portbastion: [{ n: 'overview', x: M, y: M, d: 55, D: 280 }, { n: 'combat', x: sx + 8, y: sy + 6, d: 36 }, { n: 'harbor', x: M, y: M + 2, d: 42 }],
      ironridge: [{ n: 'overview', x: M, y: M, d: 55, D: 280 }, { n: 'combat', x: sx + 6, y: sy + 8, d: 36 }, { n: 'pass', x: (sx + M) / 2, y: (sy + M) / 2, d: 40 }],
      blackout: [{ n: 'overview', x: M, y: M, d: 55, D: 280 }, { n: 'combat', x: sx + 7, y: sy + 5, d: 34 }, { n: 'hub', x: M, y: M + 3, d: 38 }],
    };
    return defs[mapId] || defs.portbastion;
  }, { mapId: map.id, tag: map.tag });
  const res = [];
  for (const s of phone ? spots.filter(x => x.n === 'combat') : spots) {
    await pg.evaluate(s => {
      window.__D = s.D || 0;
      if (!window.__wrapped) {
        window.__wrapped = 1; const o = updCamera, dn = dayNight;
        updCamera = function (dt) { o(dt); const D = window.__D; if (!D) return; const c = R3.cam, p = 1.22; R3.camera.near = 5; R3.camera.far = D * 3 + 200; R3.camera.updateProjectionMatrix();
          R3.camera.position.set(c.x, D * Math.sin(p), c.y + D * Math.cos(p)); R3.camera.lookAt(c.x, 0, c.y); R3.camera.updateMatrixWorld(); if (R3.scene.fog) R3.scene.fog.density = 0.0009; };
        dayNight = function (dt) { dn(dt); if (window.__D && R3.scene.fog) R3.scene.fog.density = 0.0009; };
      }
      G.spectate = false; R3.cam.td = R3.cam.d = s.d; jumpTo(s.x, s.y, true); paused = false;
      // Blackout stays night; others pin a bright mid-day for clear showcase shots
      if (G.nightMap) R3.time = Math.floor(R3.time / 8) * 8 + 20.5;
      else R3.time = Math.floor(R3.time / 8) * 8 + 8.35;
    }, s);
    await pg.waitForTimeout(2800); await pg.evaluate(() => { paused = true; });
    const f = path.join(OUT, map.tag + '-' + s.n + (phone ? '-phone' : '') + '.png');
    await pg.screenshot({ path: f, timeout: 180000 }); res.push(f);
  }
  const info = await pg.evaluate(() => ({ dbg: window.__dbg, q: R3.qName, water: !!R3.water, calls: R3.calls, tris: R3.tris, fps: R3.fps | 0 }));
  console.log(phone ? '[phone]' : '[desktop]', map.id, 'pageErrors', errs.length, errs.slice(0, 2).join(' | '), 'httpFails', fails.length, JSON.stringify(info), res.join(' '));
  await ctx.close(); return errs.length;
}
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] });
  const want = process.env.MAP ? MAPS.filter(m => m.id === process.env.MAP) : MAPS;
  let bad = 0;
  for (const m of want) {
    bad += await runMap(br, m, false);
    if (process.env.PHONE !== '0') bad += await runMap(br, m, true);
  }
  console.log('TOTAL pageErrors', bad); await br.close(); process.exit(bad ? 1 : 0);
})();
