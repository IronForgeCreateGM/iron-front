// v7.9.39 (audit fix 5/8): slow-connection load. The Trystero bundles (vendor/trystero-*.js, ~550 KB) are no longer
// <script> tags in index.html; js/online.js loads them after the page is up, or at once on Host / Join / ?room= links.
// Checks: index.html has no trystero <script>; Host clicked right after DOMContentLoaded (before the background load)
// shows "Loading online play…" then opens a room on all strategies; the background load brings all three bundles in
// (once each, same ?v=) without a click; a ?room= invite link joins; ?transport=local never loads them; 0 page errors.
// NODE_PATH=... node test/lazylib-test.js   (starts its own http server)
const { chromium } = require('playwright-core'), path = require('path'), fs = require('fs'), { spawn } = require('child_process');
const root = path.resolve(__dirname, '..'), PORT = 8770 + Math.floor(Math.random() * 25), B = `http://127.0.0.1:${PORT}/index.html`;
(async () => {
  let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), ver = (html.match(/js\/online\.js\?v=([\d.]+)/) || [])[1];
  ok(!/<script[^>]*src="vendor\/trystero-/.test(html), 'index.html does not load vendor/trystero-*.js up front');
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1200));
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const st = pg => pg.evaluate(() => ({ code: ONL.code || null, strat: (ONL.strategies || []).join(','), lib: Object.keys(window.Trystero || {}).sort().join(','),
    status: (document.getElementById('onStatus') || {}).innerText || '', tags: [...document.scripts].filter(s => /trystero-/.test(s.src)).map(s => s.src.replace(/^.*vendor\//, '')) }));
  async function page(q) { const pg = await br.newPage(); const errs = []; const reqs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('request', r => { if (/trystero-/.test(r.url())) reqs.push(r.url()); }); await pg.goto(B + q, { waitUntil: 'domcontentloaded' }); return { pg, errs, reqs }; }
  try {
    { const { pg, errs } = await page(''); // Host before the background load
      const s0 = await pg.evaluate(() => { const had = !!(window.Trystero && window.Trystero.nostr); document.getElementById('hostBtn').click(); return { had, st: document.getElementById('onStatus').innerText }; });
      ok(!s0.had, 'Trystero not loaded at DOMContentLoaded'); ok(/Loading online play/.test(s0.st), 'early Host shows "Loading online play…" (got: ' + s0.st.slice(0, 60) + ')');
      await pg.waitForFunction(() => !!ONL.code, null, { timeout: 20000 }).catch(() => {}); const s = await st(pg);
      ok(!!s.code && s.strat === 'nostr,mqtt,torrent,relay', 'early Host opened room ' + s.code + ' on ' + s.strat);
      ok(/Share this room code/.test(s.status), 'room status shown'); ok(errs.length === 0, 'early Host: 0 page errors ' + JSON.stringify(errs)); await pg.close(); }
    { const { pg, errs, reqs } = await page(''); // background load, no click
      await pg.waitForFunction(() => window.Trystero && window.Trystero.nostr && window.Trystero.mqtt && window.Trystero.torrent, null, { timeout: 20000 }).catch(() => {});
      await pg.waitForTimeout(500); const s = await st(pg);
      ok(s.lib === 'mqtt,nostr,torrent', 'background load brought nostr+mqtt+torrent (' + s.lib + ')');
      ok(reqs.length === 3 && reqs.every(u => u.endsWith('?v=' + ver)), 'each bundle fetched once with ?v=' + ver + ' (' + reqs.length + ')');
      ok(s.code === null, 'background load does not open a room'); ok(errs.length === 0, 'background: 0 page errors ' + JSON.stringify(errs)); await pg.close(); }
    { const { pg, errs } = await page('?room=QWERT'); // invite link
      await pg.waitForFunction(() => ONL.code === 'QWERT', null, { timeout: 20000 }).catch(() => {});
      await pg.waitForFunction(() => !/Loading online play/.test(document.getElementById('onStatus').innerText), null, { timeout: 10000 }).catch(() => {}); const s = await st(pg);
      ok(s.code === 'QWERT' && s.strat === 'nostr,mqtt,torrent,relay', 'invite link joins QWERT on ' + s.strat); ok(/Joining room QWERT/.test(s.status), 'joining status shown (' + s.status.slice(0, 60).replace(/\n/g, ' ') + ')');
      ok(errs.length === 0, 'invite: 0 page errors ' + JSON.stringify(errs)); await pg.close(); }
    { const { pg, errs, reqs } = await page('?transport=local'); // local transport never needs the bundles
      await pg.waitForTimeout(3000); await pg.evaluate(() => document.getElementById('hostBtn').click()); await pg.waitForTimeout(800); const s = await st(pg);
      ok(reqs.length === 0 && !!s.code, 'transport=local: no trystero fetch, room ' + s.code); ok(errs.length === 0, 'local: 0 page errors ' + JSON.stringify(errs)); await pg.close(); }
  } catch (e) { ok(false, 'exception ' + e.message); }
  await br.close(); srv.kill();
  console.log(fail ? `LAZYLIB FAIL (${fail})` : 'LAZYLIB OK'); process.exit(fail ? 1 : 0);
})();
