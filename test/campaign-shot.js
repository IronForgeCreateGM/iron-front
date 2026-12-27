// v7.11.0 Playwright screenshots: Campaign selector/briefing + active campaign gameplay (desktop + mobile).
// NODE_PATH=<playwright-core> node test/campaign-shot.js
const { chromium } = require('playwright-core'), path = require('path'), fs = require('fs');
const ROOT = 'file://' + path.resolve(__dirname, '../index.html');
const OUT = process.env.SHOT_OUT || '/opt/cursor/artifacts';
const ARGS = { executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] };
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const br = await chromium.launch(ARGS);
  let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
  const shot = async (pg, name) => { const p = path.join(OUT, name); await pg.screenshot({ path: p, fullPage: false }); console.log('shot', p); return p; };

  // ---- desktop: home + campaign selector + briefing ----
  { const cx = await br.newContext({ viewport: { width: 1280, height: 800 } }), pg = await cx.newPage();
    pg.on('pageerror', e => console.log('ERR', e.message));
    await pg.goto(ROOT + '?howto=0&q=low', { timeout: 120000 });
    await pg.waitForTimeout(2500);
    await pg.evaluate(() => { const ts = document.getElementById('titleScreen'); if (ts) ts.style.display = 'none'; });
    await pg.waitForSelector('#campBtn', { timeout: 15000 });
    ok(await pg.isVisible('#campBtn'), 'Campaign button on home');
    await shot(pg, 'campaign_home_desktop.png');
    await pg.click('#campBtn');
    await pg.waitForSelector('#campPanel', { state: 'visible', timeout: 10000 });
    await pg.waitForTimeout(400);
    const brief = await pg.innerText('#campBrief');
    ok(/Beachhead/.test(brief) && /ore basin/.test(brief), 'briefing shows Beachhead');
    await shot(pg, 'campaign_selector_desktop.png');
    await pg.click('#campGo');
    await pg.waitForFunction(() => typeof started !== 'undefined' && started && G && G.camp, null, { timeout: 90000 });
    await pg.waitForTimeout(1500);
    await pg.evaluate(() => { paused = true; jumpTo(G.ents.find(e => e.team === ME && e.t === 'hq').x + 4, G.ents.find(e => e.team === ME && e.t === 'hq').y + 3, true); uiFrame(0.05); r3Render(0.05); });
    ok(await pg.evaluate(() => G.camp.id === 'beachhead' && !!document.getElementById('campHud')), 'campaign HUD in mission');
    await shot(pg, 'campaign_gameplay_desktop.png');
    await cx.close();
  }

  // ---- mobile ----
  { const cx = await br.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), pg = await cx.newPage();
    await pg.goto(ROOT + '?howto=0&q=low&mobile=1', { timeout: 120000 });
    await pg.waitForTimeout(3000);
    await pg.evaluate(() => { const ts = document.getElementById('titleScreen'); if (ts) ts.style.display = 'none'; });
    await pg.waitForSelector('#campBtn', { timeout: 15000 });
    await pg.tap('#campBtn');
    await pg.waitForSelector('#campPanel', { state: 'visible', timeout: 10000 });
    await pg.waitForTimeout(400);
    await shot(pg, 'campaign_selector_mobile.png');
    await pg.tap('#campGo');
    await pg.waitForFunction(() => typeof started !== 'undefined' && started && G && G.camp, null, { timeout: 90000 });
    await pg.waitForTimeout(1800);
    await pg.evaluate(() => { paused = true; const h = G.ents.find(e => e.team === ME && e.t === 'hq'); jumpTo(h.x + 3, h.y + 2, true); uiFrame(0.05); r3Render(0.05); });
    await shot(pg, 'campaign_gameplay_mobile.png');
    ok(await pg.evaluate(() => !!document.getElementById('campHud')), 'mobile campaign HUD');
    await cx.close();
  }

  await br.close();
  console.log(fail ? 'SHOT FAIL ' + fail : 'SHOT OK');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
