// v7.9.30 Reduce Motion (js/motion.js): follows the device's Reduce Motion setting (prefers-reduced-motion) by default, with a
// Settings override (Auto / On / Off) kept on the device. Reduced: no camera shake, title screen sweep/grid/drift/pulse stopped,
// menu / How to play / title flags fade instead of slide+scale. Full motion: unchanged. Render/UI only.
// Starts its own http server. NODE_PATH=<playwright-core node_modules> node test/motion-test.js
const { chromium } = require('playwright-core'), path = require('path'), { spawn } = require('child_process');
const root = path.resolve(__dirname, '..'), PORT = 8630 + Math.floor(Math.random() * 30), B = `http://127.0.0.1:${PORT}/`;
(async () => {
  let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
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
    await pg.goto(B + 'index.html?q=low&howto=0' + (q || '')); await pg.waitForTimeout(2200);
    return { ctx, pg };
  }
  const st = pg => pg.evaluate(() => {
    const an = s => { const e = document.querySelector(s); return e ? getComputedStyle(e).animationName : null; };
    return { has: !!window.IF_MOTION, pref: window.IF_MOTION && IF_MOTION.pref, red: window.IF_MOTION && IF_MOTION.reduced(),
      cls: document.documentElement.classList.contains('reduceMotion'), sweep: an('.tsSweep'), grid: an('.tsGrid'), bg: an('.tsBg'), go: an('.tsGo'),
      panel: an('#menu .panel'), sel: (document.getElementById('setMotion') || {}).value, saved: localStorage.getItem('ifReduceMotion') }; });
  const startSkirm = async pg => { await pg.evaluate(() => document.getElementById('playBotsBtn').click()); await pg.waitForTimeout(500);
    await pg.evaluate(() => document.getElementById('startBtn').click()); await pg.waitForTimeout(3500); };
  const shakeAfter = pg => pg.evaluate(() => { R3.shake = 0; shake(0.5); return R3.shake; });
  // 1) web, device without Reduce Motion: unchanged
  { const { ctx, pg } = await mk({ reducedMotion: 'no-preference' }); const s = await st(pg);
    ok(s.has && s.pref === 'auto' && !s.red && !s.cls, 'full motion device: Auto, not reduced ' + JSON.stringify(s));
    ok(s.sweep === 'tsSpin' && s.grid === 'tsGridMove' && s.bg === 'tsDrift' && s.go === 'tsPulse' && s.panel === 'panelIn', 'full motion device: title/menu animations unchanged');
    ok(s.sel === 'auto', 'Settings shows Reduce motion: Auto');
    await startSkirm(pg); const sh = await shakeAfter(pg); ok(sh > 0.4, 'full motion device: camera shake still works (' + sh + ')');
    // live: device turns Reduce Motion on mid-match
    await pg.emulateMedia({ reducedMotion: 'reduce' }); // the media 'change' event comes with the next rendered frame, which can take seconds under test load
    await pg.waitForFunction(() => document.documentElement.classList.contains('reduceMotion'), null, { timeout: 5000 }).catch(() => {});
    const s2 = await st(pg), sh2 = await shakeAfter(pg); ok(s2.cls && s2.red && sh2 === 0, 'device setting turned on mid-match: reduced right away, no shake (' + sh2 + ') ' + JSON.stringify(s2));
    await ctx.close(); }
  // 2) web, device with Reduce Motion
  { const { ctx, pg } = await mk({ reducedMotion: 'reduce' }); const s = await st(pg);
    ok(s.pref === 'auto' && s.red && s.cls, 'Reduce Motion device: reduced by default ' + JSON.stringify(s));
    ok(s.sweep === 'none' && s.grid === 'none' && s.bg === 'none' && s.go === 'none', 'Reduce Motion device: title sweep/grid/drift/pulse stopped');
    ok(s.panel === 'rmFade', 'Reduce Motion device: menu panel fades instead of sliding (' + s.panel + ')');
    // Settings: Off = full motion even though the device asks for less
    await pg.evaluate(() => openSettings(true)); await pg.selectOption('#setMotion', 'off'); const s3 = await st(pg);
    ok(!s3.red && !s3.cls && s3.saved === 'off' && s3.sweep === 'tsSpin', 'Settings Off overrides the device and is saved ' + JSON.stringify({ red: s3.red, saved: s3.saved, sweep: s3.sweep }));
    await pg.reload(); await pg.waitForTimeout(1800); const s4 = await st(pg);
    ok(s4.pref === 'off' && s4.sel === 'off' && !s4.cls, 'Off is remembered after a restart');
    await pg.evaluate(() => openSettings(true)); await pg.selectOption('#setMotion', 'auto'); const s5 = await st(pg);
    ok(s5.red && s5.cls && s5.saved === 'auto', 'back to Auto follows the device again');
    await startSkirm(pg); const sh = await shakeAfter(pg); ok(sh === 0, 'Reduce Motion device: no camera shake in a match (' + sh + ')');
    // camera does not jitter after a real explosion-size shake request over several frames
    const cam = await pg.evaluate(async () => { const p0 = R3.camera.position.clone(); shake(1.2); await new Promise(r => setTimeout(r, 400)); const p1 = R3.camera.position; return Math.hypot(p1.x - p0.x, p1.z - p0.z); });
    ok(cam < 1e-6, 'Reduce Motion device: camera stays still after a warhead-size shake (' + cam + ')');
    await ctx.close(); }
  // 3) Settings On on a full-motion device, and ?motion=reduce QA flag (not saved)
  { const { ctx, pg } = await mk({ reducedMotion: 'no-preference' }); await pg.evaluate(() => openSettings(true)); await pg.selectOption('#setMotion', 'on');
    const s = await st(pg); ok(s.red && s.cls && s.saved === 'on' && s.sweep === 'none', 'Settings On reduces motion on a full-motion device');
    await pg.evaluate(() => localStorage.removeItem('ifReduceMotion'));
    await pg.goto(B + 'index.html?q=low&howto=0&motion=reduce'); await pg.waitForTimeout(1500); const q = await st(pg);
    ok(q.red && q.cls && q.saved === null, '?motion=reduce forces it for QA without saving');
    await ctx.close(); }
  // 4) App Store app, iPhone landscape, device Reduce Motion on
  { const { ctx, pg } = await mk({ viewport: { width: 874, height: 402 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }, '', CAP); const s = await st(pg);
    ok(s.red && s.cls && s.sweep === 'none', 'app iPhone: follows the iOS Reduce Motion setting');
    await startSkirm(pg); const sh = await shakeAfter(pg); ok(sh === 0, 'app iPhone: no camera shake in a match');
    await ctx.close(); }
  ok(allErrs.length === 0, 'no page errors ' + JSON.stringify(allErrs.slice(0, 3)));
  await br.close(); srv.kill();
  console.log(fail ? `MOTION FAIL (${fail})` : 'MOTION OK'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
