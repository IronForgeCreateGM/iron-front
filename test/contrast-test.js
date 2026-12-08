// v7.9.31 Sufficient Contrast (App Store Accessibility Nutrition Label). Walks every screen a player needs — title, home menu,
// Settings, How to play (all cards), online lobby, skirmish + Endless setup, Full Unlock offer, Report a player, the match HUD
// (side panel, build bar, alerts, messages, announcements, tooltips, Endless wave panel, spectator tag, reconnect box), pause and
// end screens — on desktop web, iPhone landscape (App Store app, Full Unlock not bought) and iPad, and checks every visible text's
// WCAG contrast (test/contrast-lib.js): normal text >= 4.5:1, large text >= 3:1, text on the 3D battlefield against both a dark
// and a bright (frost/desert) ground. Disabled controls are exempt (WCAG 1.4.3). UI/CSS only: no sim/AI/replay change.
// Starts its own http server. NODE_PATH=<playwright-core node_modules> node test/contrast-test.js [--list]
const { chromium } = require('playwright-core'), path = require('path'), { spawn } = require('child_process');
const AUDIT = require('./contrast-lib.js');
const root = path.resolve(__dirname, '..'), PORT = 8660 + Math.floor(Math.random() * 30), B = `http://127.0.0.1:${PORT}/`, LIST = process.argv.includes('--list');
(async () => {
  let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
  await new Promise(r => setTimeout(r, 1200));
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const CAP = `window.__IF_QA = true; window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: {} };`;
  const errs = [], res = [];
  const CFG = [
    { nm: 'desktop', opt: { viewport: { width: 1280, height: 800 } }, q: '' },
    { nm: 'iphone-app', opt: { viewport: { width: 874, height: 402 }, hasTouch: true, isMobile: true }, q: '&unlock=0', init: CAP },
    { nm: 'ipad', opt: { viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true }, q: '' }];
  const still = pg => pg.waitForTimeout(900); // let fade/slide-in animations finish (the audit reads the resting colours)
  for (const c of CFG) {
    const ctx = await br.newContext(Object.assign({ reducedMotion: 'no-preference' }, c.opt)); const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(c.nm + ': ' + e.message)); if (c.init) await pg.addInitScript(c.init);
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, rt => rt.fulfill({ status: 200, contentType: 'text/html', body: '' }));
    const A = async l => { const r = await pg.evaluate(AUDIT, c.nm + ':' + l); res.push(...r); return r.length; };
    let n = 0;
    await pg.goto(B + 'index.html?q=low&howto=0&title=1' + c.q); await pg.waitForTimeout(1800); await still(pg);
    const ts = await pg.evaluate(() => getComputedStyle(document.getElementById('titleScreen')).display); n += await A('title');
    await pg.goto(B + 'index.html?q=low&howto=0' + c.q); await pg.waitForTimeout(1800); await still(pg);
    n += await A('home');
    await pg.evaluate(() => openSettings(true)); await still(pg); n += await A('settings'); await pg.evaluate(() => openSettings(false));
    await pg.evaluate(() => HOWTO.show()); const hn = await pg.evaluate(() => HOWTO.cards().length); for (let i = 0; i < hn; i++) { await pg.evaluate(i => HOWTO.go(i), i); await still(pg); n += await A('howto' + i); }
    await pg.evaluate(() => HOWTO.close());
    await pg.evaluate(() => homeShow('online')); await still(pg); n += await A('online');
    await pg.evaluate(() => { chatReportShow(); }); await still(pg); n += await A('report'); await pg.evaluate(() => { const b = document.getElementById('reportBox'); if (b) b.style.display = 'none'; });
    await pg.evaluate(() => homeShow('bots')); await still(pg); n += await A('setup');
    await pg.evaluate(() => setMode('endless')); await still(pg); n += await A(c.q ? 'unlock-offer' : 'setup-endless');
    await pg.evaluate(() => { const o = document.getElementById('unlockOffer'); if (o) o.style.display = 'none'; setMode('skirmish'); });
    await pg.evaluate(() => document.getElementById('startBtn').click()); await pg.waitForTimeout(3500); await still(pg);
    n += await A('hud');
    await pg.evaluate(() => { const m = document.getElementById('msg'); m.textContent = 'Not enough credits'; m.style.transition = 'none'; m.style.opacity = 1;
      document.getElementById('announce').style.transition = 'none'; announce('Enemy units spotted', 'contrastTest', 0.001);
      const w = document.getElementById('watchTag'); w.textContent = 'WATCHING · Bots'; w.style.display = 'block';
      const f = document.getElementById('fps'); f.textContent = '60 fps'; f.style.display = 'block';
      const nw = document.getElementById('netWait'); nw.textContent = 'Waiting for player…'; nw.style.display = 'block';
      const al = document.getElementById('alerts'); al.innerHTML = '<span class="al">Base under attack</span><span class="al bad">Low power</span><span class="al dim">Unit lost</span>';
      const it = document.querySelector('#grid .item') || document.body; showTip(UI.gridList[UI.gridList.length - 1], it);
      const tp = document.getElementById('tip'); tp.style.display = 'block'; tp.style.left = '200px'; tp.style.top = '120px';
      tp.insertAdjacentHTML('beforeend', '<span class="dim">Requires Radar</span> <span class="g">Strong vs armor</span> <span class="r">Weak vs air</span> <span class="small dim">Hotkey</span>'); });
    await still(pg); n += await A('hud-overlays');
    await pg.evaluate(() => { ['msg', 'announce', 'watchTag', 'fps', 'netWait'].forEach(i => { const e = document.getElementById(i); e.removeAttribute('style'); e.classList.remove('on'); }); hideTip(); });
    await pg.evaluate(() => { document.getElementById('pause').style.display = 'flex'; }); await still(pg); n += await A('pause'); await pg.evaluate(() => { document.getElementById('pause').style.display = 'none'; });
    await pg.evaluate(() => { G.over = 'defeat'; }); await pg.waitForTimeout(1500); n += await A('end');
    if (!c.q) { await pg.goto(B + 'index.html?q=low&howto=0' + c.q); await pg.waitForTimeout(1500); await pg.evaluate(() => { homeShow('bots'); setMode('endless'); });
      await pg.waitForTimeout(300); await pg.evaluate(() => document.getElementById('startBtn').click()); await pg.waitForTimeout(3500); await still(pg); n += await A('endless-hud'); }
    ok(ts === 'flex' && n > 150, `${c.nm}: audited ${n} text items across title/home/settings/how-to/online/report/setup/HUD/pause/end`);
    await ctx.close();
  }
  await br.close(); srv.kill();
  if (process.env.CONTRAST_DUMP) require('fs').writeFileSync(process.env.CONTRAST_DUMP, JSON.stringify(res, null, 1));
  const bad = res.filter(r => r.ratio < r.need && !r.disabled), img = res.filter(r => r.img && !r.disabled);
  const seen = new Set(); for (const r of bad) { const k = r.label.split(':')[0] + r.id + r.fg + r.bg; if (seen.has(k)) continue; seen.add(k);
    console.log(`  low contrast ${r.ratio}:1 (needs ${r.need}) ${r.label} ${r.id} "${r.text}" text ${r.fg} on ${r.bg} opacity ${r.opacity} ${r.px}px`); }
  if (LIST) for (const r of res.slice().sort((a, b) => a.ratio / a.need - b.ratio / b.need).slice(0, 40)) console.log('  ', (r.ratio / r.need).toFixed(2), r.ratio, r.label, r.id, JSON.stringify(r.text));
  ok(bad.length === 0, `every text meets WCAG contrast (${res.length} checks, ${bad.length} low; lowest normal ${Math.min(...res.filter(r => r.need === 4.5 && !r.disabled).map(r => r.ratio))}:1)`);
  ok(img.length === 0, 'no text sits on a background image the audit cannot measure (' + img.length + ')');
  const labels = new Set(res.map(r => r.label.split(':')[1].replace(/\d+$/, '')));
  ok(['title', 'home', 'settings', 'howto', 'online', 'report', 'setup', 'unlock-offer', 'hud', 'hud-overlays', 'pause', 'end', 'endless-hud'].every(l => labels.has(l)), 'all screens covered ' + [...labels].join(','));
  ok(res.some(r => /#announce/.test(r.id)) && res.some(r => /#msg/.test(r.id)) && res.some(r => /#unlockBuyBtn/.test(r.id)) && res.some(r => /tsKick|tsFoot|tsKey/.test(r.id + r.label)), 'battlefield overlays, the unlock offer and the title text were measured');
  ok(errs.length === 0, 'no page errors ' + JSON.stringify(errs.slice(0, 3)));
  console.log(fail ? `CONTRAST FAIL (${fail})` : 'CONTRAST OK'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
