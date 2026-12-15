// v7.9.42 (audit fix 8/8, S22 / Q10 / S24): Content-Security-Policy, slow-connection loading notice, served docs.
// Checks: index/privacy/support carry the meta CSP before any script; index.html has no inline <script> or on*= handlers;
// a desktop + iPhone-landscape skirmish runs with 0 page errors and 0 CSP violations; the Settings buttons (were onclick=) still open
// Settings; an inline script and a script from another site are blocked; the Sentry + PostHog SDKs from their real CDNs are allowed
// (?sentry=1&analytics=1, their ingest/upload requests are aborted so nothing is sent); with js/main.js held back 5 s the
// "Loading game…" notice shows after 3 s (html.ifSlow from js/loadind.js, computed style; headless screenshots cannot capture a page
// that is still parsing on this box) and is gone once the page is ready; it never shows on a normal load;
// served markdown (NIGHTLY-LOG.md, NEXT-SESSION.md, docs/*.md: accepted public, see docs/app-store-readiness.md) has no map-builder key.
// NODE_PATH=... node test/csp-test.js   (starts its own http server)
const { chromium } = require('playwright-core'), path = require('path'), fs = require('fs'), { spawn } = require('child_process');
const root = path.resolve(__dirname, '..'), PORT = 8830 + Math.floor(Math.random() * 25), B = `http://127.0.0.1:${PORT}/`;
(async () => {
  let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
  const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
  for (const f of ['index.html', 'privacy.html', 'support.html']) { const h = rd(f), i = h.indexOf('http-equiv="Content-Security-Policy"'), s = h.indexOf('<script');
    ok(i > 0 && (s < 0 || i < s) && /script-src 'self'/.test(h) && /object-src 'none'/.test(h) && /base-uri 'self'/.test(h), f + ': meta CSP before any script'); }
  const ih = rd('index.html');
  ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(ih), 'index.html: no inline <script>');
  ok(!/<[a-z][^>]*\son[a-z]+\s*=/i.test(ih), 'index.html: no inline on*= handlers');
  ok(/id="loadInd"/.test(ih) && /#loadInd\{[^}]*visibility:hidden\}/.test(rd('style.css')) && /html\.ifSlow #loadInd\{visibility:visible\}/.test(rd('style.css')) && /src=\"js\/prodgate\.js[^\"]*\"><\/script>\s*<script src=\"js\/loadind\.js/.test(ih) && /html\.ifReady #loadInd\{display:none\}/.test(rd('style.css')), 'loading notice markup + CSS + js/loadind.js second script (3 s timer, hidden when ready)');
  { const kf = '/workspace/.mapbuilder-key', key = fs.existsSync(kf) ? fs.readFileSync(kf, 'utf8').trim() : '';
    const mds = fs.readdirSync(root).filter(f => /\.md$/.test(f)).concat(fs.readdirSync(path.join(root, 'docs')).filter(f => /\.md$/.test(f)).map(f => 'docs/' + f));
    ok(mds.length > 5 && (!key || mds.every(f => !rd(f).includes(key))), `served markdown (${mds.length} files) has no map-builder key${key ? '' : ' (key file absent: skipped)'}`); }
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1200));
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const watch = async (ctx) => { await ctx.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); }); };
  const indVis = pg => pg.evaluate(() => { const n = document.getElementById('loadInd'), cs = n && getComputedStyle(n); return !!cs && cs.display !== 'none' && cs.visibility === 'visible'; });
  try {
    for (const mob of [false, true]) { const tag = mob ? 'iphone-landscape' : 'desktop';
      const ctx = await br.newContext(mob ? { viewport: { width: 874, height: 402 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 900 } });
      await watch(ctx); const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
      await pg.goto(B + 'index.html?q=low&howto=0' + (mob ? '&mobile=1' : ''), { waitUntil: 'load' });
      ok(!(await indVis(pg)), tag + ': loading notice hidden on a normal load');
      await pg.waitForTimeout(3500); ok(!(await indVis(pg)), tag + ': still hidden after 3.5 s');
      await pg.evaluate(() => document.getElementById('homeSetBtn').click());
      ok(await pg.evaluate(() => getComputedStyle(document.getElementById('settings')).display !== 'none'), tag + ': Settings button opens Settings');
      await pg.evaluate(() => openSettings(false));
      await pg.waitForFunction(() => window.Trystero && window.Trystero.nostr, null, { timeout: 30000 }).catch(() => {});
      ok(await pg.evaluate(() => !!(window.Trystero && Trystero.nostr && Trystero.mqtt && Trystero.torrent)), tag + ': Trystero bundles lazy-loaded under the CSP');
      await pg.click('#playBotsBtn'); await pg.waitForTimeout(400); await pg.click('#startBtn'); await pg.waitForTimeout(6000);
      const st = await pg.evaluate(() => ({ t: G && G.tick, n: G.ents.length, nv: NET_VERSION }));
      ok(st.t > 5 && st.n > 5, `${tag}: skirmish running (tick ${st.t}, ${st.n} ents, ${st.nv})`);
      if (!mob) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
        const pz = await pg.evaluate(() => { const p = document.getElementById('pause'); return p && getComputedStyle(p).display !== 'none'; });
        if (pz) { await pg.evaluate(() => document.getElementById('pauseSetBtn').click()); ok(await pg.evaluate(() => getComputedStyle(document.getElementById('settings')).display !== 'none'), 'pause Settings button opens Settings'); }
        else ok(await pg.evaluate(() => !!document.getElementById('pauseSetBtn')), 'pause Settings button present'); }
      // relay WebSocket (MQTT) is not restricted: open one to a broker and see it is not a CSP violation
      await pg.evaluate(() => { try { const w = new WebSocket('wss://broker.emqx.io:8084/mqtt', 'mqtt'); setTimeout(() => w.close(), 1500); } catch (e) {} }); await pg.waitForTimeout(1800);
      const v = await pg.evaluate(() => window.__csp);
      ok(v.length === 0, tag + ': 0 CSP violations ' + JSON.stringify(v));
      ok(errs.length === 0, tag + ': 0 page errors ' + JSON.stringify(errs.slice(0, 3)));
      if (!mob) {
        const r = await pg.evaluate(async () => { window.__inl = 0; const s = document.createElement('script'); s.textContent = 'window.__inl=1'; document.head.appendChild(s);
          const x = document.createElement('script'); x.src = 'https://example.com/evil.js'; let blocked = false; x.onerror = () => { blocked = true; }; document.head.appendChild(x);
          const b = document.createElement('div'); b.innerHTML = '<img src="x" onerror="window.__inl=2">'; document.body.appendChild(b);
          await new Promise(r => setTimeout(r, 1500)); return { inl: window.__inl, blocked, v: window.__csp.slice() }; });
        ok(r.inl === 0, 'inline script and inline onerror handler are blocked');
        ok(r.v.some(s => /example\.com/.test(s)), 'script from another site is blocked (' + r.v.length + ' violations)');
      }
      await ctx.close(); }
    { // Sentry + PostHog SDKs (web only) are allowed by the policy; nothing is sent (ingest aborted)
      const ctx = await br.newContext(); await watch(ctx);
      await ctx.route(/ingest\.(us\.)?sentry\.io|us\.i\.posthog\.com|\/flags|\/decide|\/e\/|\/i\/v0/, r => r.abort());
      const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
      const loaded = []; pg.on('response', r => { if (/sentry-cdn|jsdelivr|posthog/.test(r.url())) loaded.push(r.status() + ' ' + r.url().slice(0, 80)); });
      await pg.goto(B + 'index.html?howto=0&sentry=1&analytics=1', { waitUntil: 'load' }); await pg.waitForTimeout(6000);
      const v = await pg.evaluate(() => window.__csp), s = await pg.evaluate(() => ({ sentry: !!(window.Sentry && window.Sentry.captureException), ph: !!(window.posthog && window.posthog.__loaded !== undefined || (window.posthog && window.posthog.init)) }));
      if (!loaded.length) console.log('NOTE: no CDN response seen (box offline?) ' + JSON.stringify(s));
      ok(v.length === 0, 'Sentry + PostHog SDK load: 0 CSP violations ' + JSON.stringify(v) + ' ' + JSON.stringify(loaded.slice(0, 4)));
      ok(!loaded.length || s.sentry, 'Sentry SDK ran under the CSP');
      ok(errs.length === 0, 'Sentry/PostHog page: 0 page errors ' + JSON.stringify(errs.slice(0, 3)));
      await ctx.close(); }
    { // very slow connection: hold js/main.js back 5 s -> notice appears after ~3 s, then goes away
      const ctx = await br.newContext(); await watch(ctx);
      await ctx.route(/\/js\/main\.js/, async r => { await new Promise(x => setTimeout(x, 5000)); await r.continue(); });
      const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
      const t0 = Date.now(); const nav = pg.goto(B + 'index.html?howto=0', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await pg.waitForTimeout(1500); const early = await indVis(pg).catch(() => null);
      await pg.waitForTimeout(2600); const midS = await pg.evaluate(() => { const n = document.getElementById('loadInd'), cs = getComputedStyle(n); return { vis: cs.display !== 'none' && cs.visibility === 'visible', txt: n.innerText, rs: document.readyState, slow: document.documentElement.classList.contains('ifSlow') }; }).catch(() => ({})), mid = midS.vis, txt = midS.txt || '';
      await nav; await pg.waitForTimeout(500); const after = await indVis(pg);
      ok(early === false, 'slow load: notice not shown in the first 1.5 s');
      ok(mid === true && /Loading game/.test(txt) && midS.rs === 'loading' && midS.slow, 'slow load: notice shown at ~4 s while still loading (' + txt + ')');
      ok(after === false && (Date.now() - t0) > 5000, 'slow load: notice gone once the page is ready');
      ok(errs.length === 0, 'slow load: 0 page errors ' + JSON.stringify(errs.slice(0, 3)));
      await ctx.close(); }
  } catch (e) { ok(false, 'exception ' + e.message); }
  await br.close(); srv.kill();
  console.log(fail ? `CSP FAIL (${fail})` : 'CSP OK'); process.exit(fail ? 1 : 0);
})();
