// v7.9.32 Team shapes (js/teamshape.js): every player has a shape as well as a colour (App Store Accessibility Nutrition Label
// "Differentiate Without Color Alone"). Badges on buildings / next to health bars (2D overlay), shapes on the minimap with a
// "You" legend, end table + army graph. Settings > Team shapes On (default) / Off, kept on the device; ?tshape=0/1 for QA.
// Render/UI only: the sim state hash is the same with shapes on and off.
// Starts its own http server. NODE_PATH=<playwright-core node_modules> node test/teamshape-test.js
const { chromium } = require('playwright-core'), path = require('path'), fs = require('fs'), { spawn } = require('child_process');
const root = path.resolve(__dirname, '..'), PORT = 8680 + Math.floor(Math.random() * 30), B = `http://127.0.0.1:${PORT}/`;
(async () => {
  let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
  // static: the module never touches the sim
  const src = fs.readFileSync(path.join(root, 'js/teamshape.js'), 'utf8');
  ok(!/\bG\.|Math\.random|rng\(|NET\./.test(src), 'teamshape.js never reads/writes sim state, RNG or net');
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1200));
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const CAP = `window.__IF_QA = true; window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: {} };`;
  const allErrs = [];
  async function mk(opt, q, init) {
    const ctx = await br.newContext(Object.assign({ viewport: { width: 1280, height: 800 } }, opt || {}));
    const pg = await ctx.newPage(); pg.on('pageerror', e => allErrs.push(e.message));
    if (init) await pg.addInitScript(init);
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, rt => rt.fulfill({ status: 200, contentType: 'text/html', body: '<p>external</p>' }));
    await pg.goto(B + 'index.html?q=low&howto=0' + (q || '')); await pg.waitForTimeout(2000);
    return { ctx, pg };
  }
  // count badge draws per team in one overlay() + minimap() pass, and whether "You" was written on the minimap
  const pass = pg => pg.evaluate(() => { const T = IF_TSHAPE, d0 = T.draw, cnt = {}; let you = 0;
    const mm = document.getElementById('minimap') || document.querySelector('#mm canvas, canvas#mm'); const ft = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (s) { if (s === 'You') you++; return ft.apply(this, arguments); };
    T.draw = function (x, team) { cnt[team] = (cnt[team] || 0) + 1; return d0.apply(this, arguments); };
    try { overlay(); minimap(); } finally { T.draw = d0; CanvasRenderingContext2D.prototype.fillText = ft; }
    return { cnt, you, on: T.on() }; });
  // 1) the 8 shapes are all different (pixel masks), web default On
  { const { ctx, pg } = await mk();
    const r = await pg.evaluate(() => { const masks = []; for (let t = 0; t < 8; t++) { const c = document.createElement('canvas'); c.width = c.height = 40; const x = c.getContext('2d'); IF_TSHAPE.path(x, t, 20, 20, 14); x.fillStyle = '#fff'; x.fill(); const d = x.getImageData(0, 0, 40, 40).data, m = []; for (let i = 0; i < d.length; i += 4) m.push(d[i + 3] > 128 ? 1 : 0); masks.push(m); }
      let minDiff = 1e9, pair = ''; for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) { let n = 0; for (let i = 0; i < 1600; i++) n += masks[a][i] !== masks[b][i]; if (n < minDiff) { minDiff = n; pair = IF_TSHAPE.NAMES[a] + '/' + IF_TSHAPE.NAMES[b]; } }
      return { minDiff, pair, on: IF_TSHAPE.on(), sel: document.getElementById('setTShape').value, glyphs: new Set(IF_TSHAPE.GLYPHS).size, names: IF_TSHAPE.NAMES.join(',') }; });
    ok(r.minDiff >= 80, '8 shapes are clearly different (closest pair ' + r.pair + ': ' + r.minDiff + ' px of 1600 differ) ' + r.names);
    ok(r.on && r.sel === 'on' && r.glyphs === 8, 'web: Team shapes On by default, Settings shows On, 8 different glyphs');
    // 2) watch match (both teams visible): badges for both teams, sim hash identical on/off
    const w = await pg.evaluate(() => { startGame('hard', { watch: 'chief', seed: 4242 }); return true; }); await pg.waitForTimeout(1500);
    await pg.evaluate(() => { for (let i = 0; i < 30 * 60; i++) { stepGame(); G.events.length = 0; } const h = G.ents.find(e => e.kind === 'b' && e.team === 0); R3.cam.td = R3.cam.d = 30; jumpTo(h.x, h.y + 3, true); });
    await pg.waitForTimeout(800);
    const p1 = await pass(pg); ok(w && (p1.cnt[0] || 0) >= 3 && (p1.cnt[1] || 0) >= 3, 'watch match: shape badges drawn for both players ' + JSON.stringify(p1.cnt));
    ok(p1.you === 0, 'watching: no "You" legend (you are not a player)');
    const end = await pg.evaluate(() => { const h = endStatsHTML(); const c = document.createElement('div'); c.innerHTML = h; document.body.appendChild(c); let err = null; try { drawEndGraph(); } catch (e) { err = e.message; } c.remove();
      const sp = [...c.querySelectorAll('.tshape')].map(s => s.textContent + ':' + s.getAttribute('aria-label')); return { sp, err, n: G.players.length }; });
    ok(end.sp.length === end.n && end.sp[0] === '●:circle' && end.sp[1] === '▲:triangle' && !end.err, 'end screen: every player row has its shape ' + JSON.stringify(end));
    await ctx.close(); }
  // 2b) sim hash with shapes on vs off: fresh page each, same seed + fixed countries (Random country uses Math.random), overlay/minimap drawn while stepping (render/UI only)
  { const hs = []; for (const q of ['&tshape=1', '&tshape=0', '&tshape=1']) { const { ctx, pg } = await mk({}, q);
      hs.push(await pg.evaluate(() => { startGame('hard', { seed: 777, me: 0, slots: buildSlots([['chief', 'A', 'usa', 'blue'], ['hard', 'B', 'rus', 'red']], null, 'classic') }); for (let i = 0; i < 30 * 40; i++) { stepGame(); G.events.length = 0; if (i % 150 === 0) { overlay(); minimap(); } } return IF_TSHAPE.pref + ':' + stateHash(); }));
      await ctx.close(); }
    const v = hs.map(h => h.split(':')[1]); ok(v[0] === v[1] && v[1] === v[2] && hs[0].startsWith('on') && hs[1].startsWith('off'), 'sim state hash identical with shapes on / off / on (' + hs.join(' ') + ')'); }
  // 3) Settings Off: no badges, saved, remembered; ?tshape=1 forces it on without saving
  { const { ctx, pg } = await mk(); await pg.evaluate(() => openSettings(true)); await pg.selectOption('#setTShape', 'off');
    const s = await pg.evaluate(() => ({ on: IF_TSHAPE.on(), saved: localStorage.getItem('ifTeamShapes'), cls: document.documentElement.classList.contains('teamShapes') }));
    ok(!s.on && s.saved === 'off' && !s.cls, 'Settings Off turns shapes off and is saved ' + JSON.stringify(s));
    await pg.reload(); await pg.waitForTimeout(1500);
    const s2 = await pg.evaluate(() => ({ on: IF_TSHAPE.on(), sel: document.getElementById('setTShape').value })); ok(!s2.on && s2.sel === 'off', 'Off is remembered after a restart');
    await pg.evaluate(() => { openSettings(false); document.getElementById('playBotsBtn').click(); }); await pg.waitForTimeout(400); await pg.evaluate(() => document.getElementById('startBtn').click()); await pg.waitForTimeout(3000);
    const p = await pass(pg); ok(Object.keys(p.cnt).length === 0 && p.you === 0, 'Off: no badges and no legend in a match ' + JSON.stringify(p));
    const e = await pg.evaluate(() => endStatsHTML().includes('tshape')); ok(!e, 'Off: end screen without shapes');
    await pg.goto(B + 'index.html?q=low&howto=0&tshape=1'); await pg.waitForTimeout(1500);
    const q = await pg.evaluate(() => ({ on: IF_TSHAPE.on(), saved: localStorage.getItem('ifTeamShapes') })); ok(q.on && q.saved === 'off', '?tshape=1 forces shapes on for QA without saving');
    await ctx.close(); }
  // 4) App Store app, iPhone landscape skirmish: own buildings badged, "You" legend on the minimap
  { const { ctx, pg } = await mk({ viewport: { width: 874, height: 402 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, '&mobile=1', CAP);
    await pg.evaluate(() => document.getElementById('playBotsBtn').click()); await pg.waitForTimeout(500); await pg.evaluate(() => document.getElementById('startBtn').click()); await pg.waitForTimeout(3500);
    const p = await pass(pg); ok(p.on && (p.cnt[0] || 0) >= 1 && p.you === 1, 'app iPhone skirmish: own HQ badged + "You" legend on the minimap ' + JSON.stringify(p));
    await ctx.close(); }
  ok(allErrs.length === 0, 'no page errors ' + JSON.stringify(allErrs.slice(0, 3)));
  await br.close(); srv.kill();
  console.log(fail ? `TEAMSHAPE FAIL (${fail})` : 'TEAMSHAPE OK'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
