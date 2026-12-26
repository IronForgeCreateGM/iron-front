// v7.11.0 cinematic showcase shots (BEFORE/AFTER). Render-only; does not touch sim.
// Usage: NODE_PATH=./node_modules OUT=/opt/cursor/artifacts/v711-before TAG=before node test/v7110-cinema-shot.js
// Optional: BASE=http://127.0.0.1:8765/index.html  Q=high|ultra
const { chromium } = require('playwright-core'), path = require('path'), fs = require('fs');
const OUT = process.env.OUT || path.resolve(__dirname, '../shots/v711'), TAG = process.env.TAG || 'shot';
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html', Q = process.env.Q || 'high';
fs.mkdirSync(OUT, { recursive: true });
const ARGS = { executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--ignore-gpu-blocklist'] };
async function battle(pg) {
  await pg.evaluate(() => {
    startGame('normal', { seed: 11, map: 'classic', fog: false, slots: buildSlots([['human', 'A', 'usa'], ['easy', 'B', 'rus']]) });
    G.opts.fog = false; DIR.auto = false; paused = false;
    const me = G.players[ME], h = G.ents.find(e => e.team === ME && e.t === 'hq');
    me.cr = 20000; me.gas = 500;
    for (const t of ['factory', 'power', 'barracks', 'turret', 'tech', 'airfield']) {
      outer: for (let r = 3; r < 18; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
        if (canPlace(t, ME, h.tx + dx, h.ty + dy)) { addB(t, ME, h.tx + dx, h.ty + dy, true); break outer; }
    }
    for (let i = 0; i < 80; i++) NET.tick();
    const hx = h.x, hy = h.y;
    for (let i = 0; i < 8; i++) addU('heavy', ME, hx + 4 + (i % 4) * 1.4, hy + 3 + ((i / 4) | 0) * 1.6);
    for (let i = 0; i < 4; i++) addU('arty', ME, hx + 5 + i * 1.5, hy + 1.5);
    for (let i = 0; i < 6; i++) addU('scout', ME, hx + 3 + i * 1.2, hy + 6);
    for (let i = 0; i < 10; i++) addU('rifle', ME, hx + 2 + i * 0.55, hy + 7.5);
    for (let i = 0; i < 8; i++) addU('heavy', 1, hx + 10 + (i % 4) * 1.4, hy + 4 + ((i / 4) | 0) * 1.6);
    for (let i = 0; i < 6; i++) addU('scout', 1, hx + 12 + i * 1.1, hy + 7);
    for (let i = 0; i < 4; i++) { const u = addU('jet', ME, hx + 6 + i, hy + 2); if (u) { u.z = 4; u.js = 'fly'; u.ang = -0.4; } }
    for (let i = 0; i < 3; i++) { const u = addU('gunship', 1, hx + 14 + i, hy + 5); if (u) u.z = 2.5; }
    // Pass 2: damage some units/buildings so smoke/sparks read in AFTER shots
    for (const e of G.ents) {
      if (e.team === ME && e.t === 'heavy' && e.kind === 'u') e.hp = e.mhp * 0.32;
      if (e.team === 1 && e.t === 'heavy' && e.kind === 'u') e.hp = e.mhp * 0.28;
      if (e.t === 'factory' || e.t === 'power') e.hp = e.mhp * 0.4;
    }
    // nudge heavies so tread tracks accumulate
    for (const e of G.ents) if (e.t === 'heavy' && e.kind === 'u') { e.path = [{ x: e.x + 3, y: e.y + 1 }]; e.ang = 0.3; }
    updFog(); jumpTo(hx + 8, hy + 5, true); R3.cam.td = R3.cam.d = 28;
  });
  for (let i = 0; i < 40; i++) await pg.evaluate(() => { for (let k = 0; k < 3; k++) NET.tick(); });
  await pg.waitForTimeout(1800);
}
async function snap(pg, name, fn) {
  if (fn) await pg.evaluate(fn);
  await pg.waitForTimeout(900);
  await pg.evaluate(() => { paused = true; r3Render(0.016); });
  const f = path.join(OUT, `${TAG}-${name}.png`);
  await pg.screenshot({ path: f, timeout: 180000, animations: 'disabled' });
  console.log('wrote', f);
  await pg.evaluate(() => { paused = false; });
  return f;
}
(async () => {
  const br = await chromium.launch(ARGS);
  const files = [];
  // desktop battle
  {
    const cx = await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const pg = await cx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(BASE + '?q=' + Q + '&howto=0', { timeout: 120000 }); await pg.waitForTimeout(2500);
    await battle(pg);
    files.push(await snap(pg, 'desktop-battle'));
    files.push(await snap(pg, 'desktop-close', () => {
      const u = G.ents.find(e => e.team === ME && e.t === 'heavy'); if (!u) return;
      jumpTo(u.x, u.y, true); R3.cam.td = R3.cam.d = 11; R3.cam.x = R3.cam.tx = u.x; R3.cam.y = R3.cam.ty = u.y;
      // bake a few damage puffs + tread scars without hammering SwiftShader
      for (let f = 0; f < 6; f++) {
        puff(u.x + rnd(0.3), u.y + rnd(0.3), heightAt(u.x, u.y) + 0.45, 0.25, 1.6, 0.1, 0.85, 0.95);
        if (f % 2 === 0) sparks(u.x, u.y, heightAt(u.x, u.y) + 0.4, 5, 2.8);
        if (typeof cinTrackSpawn === 'function') cinTrackSpawn(u.x - f * 0.18, u.y - f * 0.05, 0.3);
      }
      if (typeof cinOilSpawn === 'function') cinOilSpawn(u.x - 0.4, u.y + 0.2, 0.8);
      for (let f = 0; f < 3; f++) { updFx(0.05); if (typeof cinFrame === 'function') cinFrame(0.05); r3Render(0.05); }
    }));
    // force some combat FX
    files.push(await snap(pg, 'desktop-combat', () => {
      const blues = G.ents.filter(e => e.team === ME && e.kind === 'u' && e.t === 'heavy' && e.hp > 0);
      const a = blues[Math.min(2, blues.length - 1)] || blues[0];
      if (!a) return;
      const cx = a.x + 1.5, cy = a.y + 0.8;
      jumpTo(cx, cy, true); R3.cam.x = R3.cam.tx = cx; R3.cam.y = R3.cam.ty = cy; R3.cam.td = R3.cam.d = 15;
      for (let i = 0; i < 6; i++) {
        const x = a.x + 0.6 + i * 0.4, y = a.y + 0.3 + (i % 3) * 0.25, z = heightAt(x, y) + 0.4;
        explosion3(x, y, z, 1.15 + Math.random() * 0.45); flash(x, y, z + 0.15, 1.5, 1, 0.78, 0.4);
        sparks(x, y, z, 10, 5); ring(x, y, 1.6 + Math.random() * 0.6);
        if (typeof cinBlast === 'function') cinBlast(x, y, z, 1.5);
        if (typeof cinCombatCrater === 'function') cinCombatCrater(x, y, 1.2);
        if (typeof cinOilSpawn === 'function') cinOilSpawn(x + rnd(0.5), y + rnd(0.5), 1.0);
      }
      for (const e of G.ents) if (e.t === 'gunship' && e.hp > 0) { e.hp = e.mhp * 0.3; const rs = R3.rs.get(e.id); if (rs) for (let k = 0; k < 4; k++) puff(rs.x + rnd(0.2), rs.y + rnd(0.2), rs.z + 0.2, 0.25, 1.4, 0.08, 0.85, 0.7); }
      for (let f = 0; f < 4; f++) { R3.cam.tx += 0.2; R3.uTime.value += 0.05; updFx(0.05); if (typeof cinFrame === 'function') cinFrame(0.05); r3Render(0.05); }
    }));
    // water focus
    files.push(await snap(pg, 'desktop-water', () => {
      let best = null;
      for (let y = 2; y < MH - 2; y++) for (let x = 2; x < MW - 2; x++) if (G.map[y * MW + x] === 2) {
        let shore = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (G.map[(y + dy) * MW + (x + dx)] === 0) shore++;
        if (shore < 1) continue;
        const d = Math.hypot(x - R3.cam.x, y - R3.cam.y); if (!best || shore > best.shore || (shore === best.shore && d < best.d)) best = { x, y, d, shore };
      }
      if (best) {
        jumpTo(best.x + 0.5, best.y + 0.5, true); R3.cam.x = R3.cam.tx = best.x + 0.5; R3.cam.y = R3.cam.ty = best.y + 0.5; R3.cam.td = R3.cam.d = 14;
        for (let i = 0; i < 3; i++) addU('heavy', ME, best.x - 2.2 + i * 1.2, best.y - 2.2);
        for (let i = 0; i < 2; i++) { const u = addU('jet', ME, best.x + i * 1.4, best.y - 1); if (u) { u.z = 3.2; u.js = 'fly'; } }
        splash(best.x + 0.5, best.y + 0.5, heightAt(best.x, best.y) + 0.05, 18, 2.8);
        for (let f = 0; f < 4; f++) { R3.uTime.value += 0.05; updFx(0.05); if (typeof cinFrame === 'function') cinFrame(0.05); r3Render(0.05); }
      }
    }));
    console.log('desktop errs', errs.slice(0, 3));
    await cx.close();
  }
  // iphone
  {
    const cx = await br.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const pg = await cx.newPage();
    await pg.goto(BASE + '?q=med&mobile=1&howto=0', { timeout: 120000 }); await pg.waitForTimeout(2500);
    await battle(pg);
    files.push(await snap(pg, 'iphone-battle'));
    await cx.close();
  }
  console.log('CINEMA SHOTS', files.length, OUT); await br.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
