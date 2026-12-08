// v7.9.34: Resume an interrupted match. Plays an offline match with scripted orders (build, train, move), "closes" the app by
// reloading the page (pagehide keeps the last game), checks the home screen offers ⏯ Resume match with the map and time, resumes it
// and checks the restored match is exactly the one that stopped (same tick + stateHash, all saved hashes match), paused with the
// pause screen, orders work again, the last-game file keeps the original start and all orders. Also: iPhone-size App Store app on a
// 224 map (panel inside the screen), Endless solo, Cancel keeps the offer, Quit / surrender / a watch game clear it, ?resume=0 hides it,
// replay of the last game does not clear it. No page errors.
// NODE_PATH=<playwright-core> node test/resume-test.js [url]
const { chromium } = require('playwright-core'), path = require('path');
const URL0 = process.argv[2] || 'file://' + path.resolve(__dirname, '../index.html');
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
  // scripted player: build power/barracks/refinery near the HQ, train riflemen, send the army out (orders through NET.issue like the UI)
  const PLAY = (ticks) => { paused = true; // the real-time loop stands still while the script steps the sim
    const P = G.players[ME], hq = G.ents.find(e => e.team === ME && e.t === 'hq');
    const placeAny = () => { if (!hq || !P.ready || !P.ready.bld) return; for (let r = 3; r < 14; r++) for (let a = 0; a < 16; a++) { const x = Math.round(hq.tx + r * Math.cos(a * 0.39)), y = Math.round(hq.ty + r * Math.sin(a * 0.39)); if (NET.issue({ c: 'place', cat: 'bld', x, y })) return; } };
    const order = ['power', 'barracks', 'refinery', 'power', 'factory'];
    for (let i = 0; i < ticks && !G.over; i++) {
      if (G.tick % 150 === 0) { placeAny(); const t = order[(G.tick / 150 | 0) % order.length]; NET.issue({ c: 'enq', t }); NET.issue({ c: 'enq', t: 'rifle' }); }
      if (G.tick % 900 === 450) { const u = G.ents.filter(e => e.team === ME && e.kind === 'u' && e.t !== 'harv').map(e => e.id); if (u.length) NET.issue({ c: 'move', u, x: MW / 2, y: MH / 2, am: true }); }
      stepGame(); G.events.length = 0; }
    return { tick: G.tick, h: stateHash(), n: G.ents.filter(e => e.team === ME).length, cmds: RPL.data.cmds.length, date: RPL.data.date, over: G.over };
  };
  const waitResumed = pg => pg.waitForFunction(() => typeof G !== 'undefined' && G.resumed && started, null, { timeout: 240000 });
  const btn = pg => pg.evaluate(() => { const b = document.getElementById('resumeMatchBtn'); return b && getComputedStyle(b).display !== 'none' ? b.textContent : null; });
  const cases = [
    { tag: 'web desktop classic 1v1 vs Hard', vp: { width: 1280, height: 800 }, q: '?mobile=0&howto=0', map: 'classic', ticks: 30 * 150, slots: [['human', 'A', 'usa'], ['hard', 'B', 'rus']] },
    { tag: 'App Store app iPhone-size deltakings (224)', app: true, touch: true, vp: { width: 874, height: 402 }, q: '?mobile=1&howto=0', map: 'deltakings', ticks: 30 * 70, slots: [['human', 'A', 'usa'], ['normal', 'B', 'rus'], ['easy', 'C', 'fra']] },
    { tag: 'App Store app Mac-size Endless solo', app: true, vp: { width: 1280, height: 800 }, q: '?mobile=0&howto=0', map: 'endless', mode: 'endless', ticks: 30 * 90, slots: [['human', 'A', 'usa']] },
  ];
  for (const c of cases) {
    const ctx = await br.newContext({ viewport: c.vp, hasTouch: !!c.touch }); const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    if (c.app) await pg.addInitScript(() => { window.__IF_QA = true; window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios' }; });
    await pg.goto(URL0 + c.q); await pg.waitForTimeout(2000);
    ok((await btn(pg)) === null, c.tag + ': no Resume offer on a fresh device');
    await pg.evaluate(c => { startGame('normal', { seed: 4321, map: c.map, mode: c.mode, fog: true, slots: buildSlots(c.slots, null, c.map) }); }, c);
    await pg.waitForTimeout(500);
    const a = await pg.evaluate(PLAY, c.ticks);
    ok(a.cmds > 5 && !a.over, c.tag + ': played ' + (a.tick / 30 | 0) + ' s with ' + a.cmds + ' orders');
    await pg.reload(); await pg.waitForTimeout(2000); // the app is closed and started again (pagehide keeps the last game)
    const lbl = await btn(pg); const mm = Math.floor(a.tick / 30 / 60) + ':' + String(Math.floor(a.tick / 30) % 60).padStart(2, '0');
    ok(lbl && lbl.includes(mm) && /Resume match/.test(lbl), c.tag + ': home offers "' + lbl + '" (expects ' + mm + ')');
    await pg.click('#resumeMatchBtn');
    const pan = await pg.waitForFunction(() => { const p = document.getElementById('resumePanel'); return p && getComputedStyle(p).display === 'flex' ? (() => { const r = p.querySelector('.panel').getBoundingClientRect(); return { r: [r.left, r.top, r.right, r.bottom], w: innerWidth, h: innerHeight }; })() : (typeof G !== 'undefined' && G.resumed ? 'done' : false); }, null, { timeout: 20000 }).then(h => h.jsonValue());
    ok(pan === 'done' || pan.r[0] >= 0 && pan.r[1] >= 0 && pan.r[2] <= pan.w && pan.r[3] <= pan.h, c.tag + ': "Restoring your match" panel inside the screen ' + JSON.stringify(pan));
    if (c.app && c.touch) await pg.screenshot({ path: '/tmp/resume-panel.png' });
    await waitResumed(pg); await pg.waitForTimeout(400);
    const b = await pg.evaluate(() => ({ tick: G.tick, h: stateHash(), n: G.ents.filter(e => e.team === ME).length, res: G.resumed, paused, pause: getComputedStyle(document.getElementById('pause')).display, panel: getComputedStyle(document.getElementById('resumePanel')).display, cmds: RPL.data.cmds.length, date: RPL.data.date, spect: !!G.spectate, rep: !!G.replay }));
    ok(b.tick === a.tick && b.h === a.h && b.n === a.n, c.tag + ': restored exactly (tick ' + b.tick + '/' + a.tick + ', hash ' + b.h + '/' + a.h + ', own ' + b.n + ')');
    ok(b.res.bad === 0 && b.res.checked >= 1, c.tag + ': every saved checkpoint matched (' + b.res.checked + ' checked, ' + b.res.ms + ' ms to catch up)');
    ok(b.paused && b.pause === 'flex' && b.panel === 'none' && !b.spect && !b.rep, c.tag + ': lands on the pause screen as a normal match (not a replay)');
    ok(b.cmds === a.cmds && b.date === a.date, c.tag + ': last-game file keeps the start date and all ' + a.cmds + ' orders');
    await pg.click('#resumeBtn'); await pg.waitForFunction(t => G.tick > t, a.tick, { timeout: 15000 }).catch(() => {}); const run0 = await pg.evaluate(() => { const r = [paused, G.tick]; paused = true; return r; });
    ok(!run0[0] && run0[1] > a.tick, c.tag + ': Resume on the pause screen starts the clock ' + JSON.stringify(run0));
    const d = await pg.evaluate(PLAY, 600);
    ok(!d.over && d.cmds > a.cmds && d.tick >= a.tick + 600, c.tag + ': play goes on, new orders are recorded ' + JSON.stringify([d.cmds, a.cmds, d.tick, a.tick, d.over]));
    await pg.waitForTimeout(1200); if (c.app && c.touch) await pg.screenshot({ path: '/tmp/resume-after.png' });
    // close again: the offer is back with the later time
    await pg.reload(); await pg.waitForTimeout(2000);
    const lbl2 = await btn(pg); const mm2 = Math.floor(d.tick / 30 / 60) + ':' + String(Math.floor(d.tick / 30) % 60).padStart(2, '0');
    ok(lbl2 && lbl2.includes(mm2), c.tag + ': closed again -> offer updated "' + lbl2 + '"');
    if (c.map === 'classic') {
      // Cancel during catch-up keeps the offer
      await pg.click('#resumeMatchBtn'); await pg.waitForTimeout(150); const cv = await pg.evaluate(() => getComputedStyle(document.getElementById('resumePanel')).display);
      if (cv === 'flex') { await pg.click('#resumeCancel'); await pg.waitForTimeout(2500); ok(!!(await btn(pg)), c.tag + ': Cancel during catch-up -> home, offer kept'); }
      else ok(true, c.tag + ': (caught up before Cancel could be pressed)');
      // watching the last game replay does not clear it
      await pg.goto(URL0 + c.q); await pg.waitForTimeout(2000);
      await pg.evaluate(() => loadReplay(JSON.parse(localStorage.getItem('ifLastReplay')))); await pg.waitForTimeout(800);
      await pg.goto(URL0 + c.q); await pg.waitForTimeout(2000); ok(!!(await btn(pg)), c.tag + ': watching the last game replay keeps the offer');
      // ?resume=0 hides it
      await pg.goto(URL0 + c.q + '&resume=0'); await pg.waitForTimeout(2000); ok((await btn(pg)) === null, c.tag + ': ?resume=0 hides the offer');
      // Quit from the pause menu clears it
      await pg.goto(URL0 + c.q); await pg.waitForTimeout(2000); await pg.click('#resumeMatchBtn'); await waitResumed(pg);
      await pg.evaluate(() => document.querySelector('#pause .quitBtn').click()); await pg.waitForTimeout(2500);
      ok((await btn(pg)) === null, c.tag + ': Quit from the pause menu -> no offer');
      // a match that ends (surrender) is not offered
      await pg.evaluate(() => { startGame('normal', { seed: 5, map: 'classic', slots: buildSlots([['human', 'A', 'usa'], ['easy', 'B', 'rus']], null, 'classic') }); for (let i = 0; i < 900; i++) stepGame(); NET.issue({ c: 'surrender' }); });
      await pg.waitForFunction(() => UI.endShown, null, { timeout: 30000 }); await pg.reload(); await pg.waitForTimeout(2000);
      ok((await btn(pg)) === null, c.tag + ': surrendered match -> no offer');
      // a bot-vs-bot watch game is never offered (and replaces the last game)
      await pg.evaluate(() => { startGame('hard', { watch: 'chief' }); for (let i = 0; i < 900; i++) stepGame(); }); await pg.reload(); await pg.waitForTimeout(2000);
      ok((await btn(pg)) === null, c.tag + ': watch game -> no offer');
    }
    ok(errs.length === 0, c.tag + ': no page errors ' + JSON.stringify(errs.slice(0, 3)));
    await ctx.close();
  }
  await br.close(); console.log(fail ? 'RESUME FAIL ' + fail : 'RESUME OK'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
