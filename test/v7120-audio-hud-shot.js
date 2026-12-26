// v7.12.0 Playwright showcase: polished HUD, selection rings, veterancy, audio/settings (desktop + iPhone)
// NODE_PATH=... node test/v7120-audio-hud-shot.js [out-dir]
const { chromium } = require('playwright-core'), path = require('path'), fs = require('fs'), { spawn } = require('child_process');
const root = path.resolve(__dirname, '..');
const OUT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve('/opt/cursor/artifacts/v712-audio-hud');
const PORT = 8712 + Math.floor(Math.random() * 40), B = `http://127.0.0.1:${PORT}/`;
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 900));
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const shot = async (pg, name) => { const p = path.join(OUT, name); await pg.screenshot({ path: p, fullPage: false }); console.log('SHOT ' + p); return p; };

  // ---- Desktop: match HUD with selection, vet badges, powers, resources ----
  {
    const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(B + 'index.html?q=low&howto=0&fog=0'); await pg.waitForTimeout(1800);
    await pg.evaluate(() => {
      startGame('normal', { seed: 42, map: 'classic', fog: false, peace: 0, slots: buildSlots([['human', 'A', 'usa'], ['easy', 'B', 'rus']]) });
      DIR.auto = false; paused = true;
      // promote a few friendlies for Ace / Elite / Veteran badges
      const mine = G.ents.filter(e => e.team === ME && e.kind === 'u' && UT[e.t].wpn && e.t !== 'harv');
      mine.slice(0, 3).forEach((u, i) => { u.vet = i + 1; u.xp = 999; u.kn = 5 + i; });
      setSel(mine.slice(0, 6));
      const hq = G.ents.find(e => e.team === ME && e.t === 'hq');
      if (hq) { hq.rally = { x: hq.x + 8, y: hq.y + 4 }; }
      const u0 = mine[0]; if (u0) { u0.order = 'amove'; u0.path = [{ x: u0.x + 6, y: u0.y + 2 }, { x: u0.x + 10, y: u0.y + 5 }]; }
      G.players[ME].cp = 72; G.players[ME].cr = 4850; G.players[ME].gas = 210;
      R3.cam.td = R3.cam.d = 22; if (hq) jumpTo(hq.x + 2, hq.y + 1, true);
      marker(hq ? hq.x + 10 : 40, hq ? hq.y + 5 : 40, true);
    });
    await pg.waitForTimeout(700);
    await shot(pg, 'desktop-hud-selection.png');
    // Settings panel with Master / SFX / Music / Shake
    await pg.evaluate(() => openSettings(true)); await pg.waitForTimeout(400);
    const sets = await pg.evaluate(() => ({
      vol: !!document.getElementById('setVol'), sfx: !!document.getElementById('setSfx'),
      mus: !!document.getElementById('setMus'), shake: !!document.getElementById('setShake'),
      spatial: typeof audioListener === 'function' && typeof setSfxVol === 'function',
      gat: !!(SND && SND.gat), rico: !!(SND && SND.rico), rotor: !!(SND && SND.rotor)
    }));
    ok(sets.vol && sets.sfx && sets.mus && sets.shake, 'settings: master/sfx/music/shake sliders ' + JSON.stringify(sets));
    ok(sets.spatial && sets.gat && sets.rico && sets.rotor, 'audio API: spatial + new SFX present');
    await shot(pg, 'desktop-settings-audio.png');
    await pg.evaluate(() => openSettings(false));
    // Close-up of selection rings + veterancy (force health bars so Ace star/chevrons sit next to them)
    await pg.evaluate(() => {
      UI.set.hbars = 'always'; R3.cam.td = R3.cam.d = 12;
      const mine = G.ents.filter(e => e.team === ME && e.kind === 'u' && UT[e.t].wpn && e.t !== 'harv');
      mine.forEach((u, i) => { u.vet = (i % 3) + 1; u.hp = u.mhp * 0.72; });
      setSel(mine.slice(0, 5)); const u = mine[0]; if (u) jumpTo(u.x, u.y, true);
    });
    await pg.waitForTimeout(600);
    await shot(pg, 'desktop-rings-vet.png');
    ok(!errs.length, 'desktop no page errors ' + errs.slice(0, 2).join(' | '));
    await ctx.close();
  }

  // ---- iPhone landscape HUD ----
  {
    const ctx = await br.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.addInitScript(() => { try { localStorage.setItem('ifMobile', '1'); } catch (e) {} });
    await pg.goto(B + 'index.html?q=low&howto=0'); await pg.waitForTimeout(2000);
    await pg.evaluate(() => {
      mobSet(true, false);
      startGame('normal', { seed: 11, map: 'classic', fog: false, peace: 0, slots: buildSlots([['human', 'A', 'ger'], ['easy', 'B', 'usa']]) });
      DIR.auto = false; paused = true;
      const mine = G.ents.filter(e => e.team === ME && e.kind === 'u' && UT[e.t].wpn);
      mine.slice(0, 2).forEach((u, i) => { u.vet = i + 2; });
      setSel(mine.slice(0, 4));
      G.players[ME].cp = 40; G.players[ME].cr = 3200; G.players[ME].gas = 120;
      const hq = G.ents.find(e => e.team === ME && e.t === 'hq');
      R3.cam.td = R3.cam.d = 20; if (hq) jumpTo(hq.x, hq.y, true);
    });
    await pg.waitForTimeout(800);
    await shot(pg, 'iphone-hud.png');
    await pg.evaluate(() => { openSettings(true); const p = document.querySelector('#settings .panel'); if (p) p.scrollTop = p.scrollHeight; });
    await pg.waitForTimeout(400);
    // ensure audio sliders are in view on short phone screens
    await pg.evaluate(() => { const el = document.getElementById('setShake'); if (el) el.scrollIntoView({ block: 'center' }); });
    await pg.waitForTimeout(250);
    await shot(pg, 'iphone-settings.png');
    ok(await pg.evaluate(() => !!(document.getElementById('setSfx') && document.getElementById('setMus') && document.getElementById('setShake'))), 'iphone settings has sfx/music/shake');
    ok(!errs.length, 'iphone no page errors ' + errs.slice(0, 2).join(' | '));
    await ctx.close();
  }

  await br.close(); try { srv.kill(); } catch (e) {}
  console.log(fail ? 'V7120 SHOT FAIL' : 'V7120 SHOT OK');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
