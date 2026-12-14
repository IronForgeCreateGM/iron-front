// v7.9.41 (audit fix 7/8, Q11): lobby offline notice. Host while the browser is offline shows #onOffline; going back online hides it;
// online Host shows none; ?transport=local never shows it; package-lock.json is committed and matches package.json; NOTES.md records Trystero.
// NODE_PATH=... node test/offline-test.js   (starts its own http server)
const { chromium } = require('playwright-core'), path = require('path'), fs = require('fs'), { spawn } = require('child_process');
const root = path.resolve(__dirname, '..'), PORT = 8800 + Math.floor(Math.random() * 25), B = `http://127.0.0.1:${PORT}/index.html`;
(async () => {
  let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')), lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  ok(lock.version === pkg.version && lock.packages[''].version === pkg.version, 'package-lock.json version matches package.json ' + pkg.version);
  ok(lock.lockfileVersion >= 2 && Object.keys(lock.packages).length > 5, 'package-lock.json has resolved packages');
  ok(/Trystero/.test(fs.readFileSync(path.join(root, 'NOTES.md'), 'utf8').split('\n').filter(l => /vendor\/trystero/i.test(l)).join('\n')), 'NOTES.md records the vendored Trystero version');
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1200));
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const vis = pg => pg.evaluate(() => { const n = document.getElementById('onOffline'); return !!n && n.style.display !== 'none' && getComputedStyle(n).display !== 'none' ? n.innerText : null; });
  try {
    for (const mode of ['online', 'offline', 'local']) {
      const ctx = await br.newContext(); const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
      await pg.goto(B + (mode === 'local' ? '?transport=local' : ''), { waitUntil: 'load' });
      await pg.waitForFunction(() => window.Trystero && window.Trystero.nostr, null, { timeout: 20000 }).catch(() => {});
      if (mode === 'offline') await ctx.setOffline(true);
      await pg.evaluate(() => document.getElementById('hostBtn').click()); await pg.waitForTimeout(800);
      const v = await vis(pg), nav = await pg.evaluate(() => navigator.onLine);
      if (mode === 'offline') { ok(nav === false && /offline/i.test(v || ''), 'offline Host shows the notice (' + (v || '').slice(0, 50) + ')');
        await ctx.setOffline(false); await pg.waitForTimeout(500); ok((await vis(pg)) === null, 'notice hides when the connection returns');
        await ctx.setOffline(true); await pg.waitForTimeout(500); ok(!!(await vis(pg)), 'notice returns when the connection drops again'); }
      else ok(v === null, mode + ' Host shows no offline notice');
      ok(errs.length === 0, mode + ': 0 page errors ' + JSON.stringify(errs)); await ctx.close();
    }
  } catch (e) { ok(false, 'exception ' + e.message); }
  await br.close(); srv.kill();
  console.log(fail ? `OFFLINE FAIL (${fail})` : 'OFFLINE OK'); process.exit(fail ? 1 : 0);
})();
