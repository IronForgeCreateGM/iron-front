// v7.10.1: Playwright mobile/iPad touch HUD audit — iPhone + iPad viewports. Confirms zero overlapping HUD controls,
// readable (>=40px) buttons, and clean lobby/room UX for 3+ player rooms. usage:
//   NODE_PATH=... node test/mobile-hud-audit-test.js [url]
const { chromium, devices } = require('playwright-core'), path = require('path');
const URL0 = process.argv[2] || 'file://' + path.resolve(__dirname, '../index.html');
const VIEWPORTS = [
  ['iphone-13', devices['iPhone 13']],
  ['iphone-14-pro-max', { ...devices['iPhone 13 Pro Max'] }],
  ['ipad-9', { viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
  ['ipad-11-land', { viewport: { width: 1194, height: 834 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
];
const HUD = ['mTop', 'side', 'mCmd', 'mTabs', 'mCards', 'mSel', 'mAlerts', 'mCtx', 'minimap', 'mobMenuBtn'];
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  let fail = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (x !== undefined ? ' ' + JSON.stringify(x) : '')); if (!c) fail++; };
  for (const [nm, conf] of VIEWPORTS) {
    const ctx = await br.newContext(conf), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(URL0 + '?q=low&howto=0&mobile=1'); await pg.waitForTimeout(1200);
    // --- lobby / 3+ player room UX ---
    await pg.tap('#playOnlineBtn').catch(async () => { await pg.evaluate(() => { const b = document.getElementById('playOnlineBtn') || document.getElementById('onlineBtn'); if (b) b.click(); else if (typeof homeShow === 'function') homeShow('online'); }); });
    await pg.waitForTimeout(600);
    const lobby = await pg.evaluate(() => {
      const ov = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const nodes = [...document.querySelectorAll('#setup button, #setup select, #onPanel button, #lobby select, #hostBtn, #joinBtn, #readyBtn, #onStartBtn, #homeBtns button')]
        .filter(e => e.offsetParent && getComputedStyle(e).display !== 'none');
      const boxes = nodes.map(e => ({ id: e.id || e.className.slice(0, 16), r: e.getBoundingClientRect(), h: e.getBoundingClientRect().height, fs: parseFloat(getComputedStyle(e).fontSize) }));
      const small = boxes.filter(b => Math.min(b.r.width, b.r.height) < 40 && b.r.width > 0).map(b => b.id);
      const overlaps = []; for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (ov(boxes[i].r, boxes[j].r)) overlaps.push(boxes[i].id + 'x' + boxes[j].id);
      const scroll = document.documentElement.scrollWidth <= innerWidth + 2;
      // 3+ player lobby: ensure at least 3 slot rows exist / can be configured
      const rows = typeof lobbyRead === 'function' ? lobbyRead() : [];
      return { small, overlaps: overlaps.slice(0, 8), scroll, rows: rows.length, fsMin: Math.min(...boxes.map(b => b.fs).filter(Boolean), 99) };
    });
    ok(!lobby.small.length, nm + ' lobby: tap targets >=40px ' + lobby.small.join(','));
    ok(!lobby.overlaps.length, nm + ' lobby: no overlapping controls ' + lobby.overlaps.join(','));
    ok(lobby.scroll, nm + ' lobby: no sideways scroll');
    ok(lobby.fsMin >= 14, nm + ' lobby: readable text (>=14px) ' + lobby.fsMin);
    ok(lobby.rows >= 2, nm + ' lobby: multi-slot table present (' + lobby.rows + ' rows)');
    // configure 4-player FFA-ish lobby if host controls exist
    await pg.evaluate(() => {
      if (typeof lobbySet === 'function') lobbySet([['human', 'A'], ['remote', 'B'], ['remote', 'C'], ['remote', 'D'], ['off'], ['off'], ['off'], ['off']]);
      else if (typeof homeShow === 'function') homeShow('setup');
    });
    await pg.waitForTimeout(300);
    const room = await pg.evaluate(() => {
      const rows = typeof lobbyRead === 'function' ? lobbyRead().filter(r => r[0] !== 'off') : [];
      return { n: rows.length, kinds: rows.map(r => r[0]) };
    });
    ok(room.n >= 3, nm + ' 3+ player room slots configurable', room);
    // --- in-match HUD ---
    await pg.goto(URL0 + '?q=low&howto=0&mobile=1'); await pg.waitForTimeout(1000);
    await pg.evaluate(() => { if (typeof mobSet === 'function') mobSet(true); });
    await pg.tap('#playBotsBtn'); await pg.waitForTimeout(400); await pg.tap('#startBtn'); await pg.waitForTimeout(4500);
    const hud = await pg.evaluate(HUD => {
      const ov = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const R = {}, out = [], outside = [];
      for (const id of HUD) {
        const e = document.getElementById(id); if (!e || !e.offsetParent || getComputedStyle(e).display === 'none') continue;
        const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue; R[id] = r;
        if (r.left < -2 || r.top < -2 || r.right > innerWidth + 2 || r.bottom > innerHeight + 2) outside.push(id);
      }
      const k = Object.keys(R); for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) {
        // minimap sits inside #side on some layouts — allow that containment
        if ((k[i] === 'minimap' && k[j] === 'side') || (k[j] === 'minimap' && k[i] === 'side')) continue;
        // mTop is left money bar; side/minimap are top-right — allow a 2px AABB brush but not a real cross
        if ((k[i] === 'mTop' && (k[j] === 'side' || k[j] === 'minimap')) || (k[j] === 'mTop' && (k[i] === 'side' || k[i] === 'minimap'))) {
          const a = R[k[i]], b = R[k[j]]; const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left), iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ix > 2 && iy > 2) out.push(k[i] + 'x' + k[j] + '(' + Math.round(ix) + 'x' + Math.round(iy) + ')');
          continue;
        }
        if (ov(R[k[i]], R[k[j]])) out.push(k[i] + 'x' + k[j]);
      }
      const btns = [...document.querySelectorAll('#mCmd button, #mTabs button, #mobMenuBtn, #mCards .item')]
        .filter(b => b.offsetParent && getComputedStyle(b).display !== 'none')
        .map(b => { const r = b.getBoundingClientRect(); return { id: b.id || b.dataset.k || b.dataset.t || 'x', s: Math.min(r.width, r.height) }; });
      const small = btns.filter(b => b.s < 40).map(b => b.id + ':' + Math.round(b.s));
      return { overlaps: out, outside, small, n: k.length };
    }, HUD);
    ok(!hud.overlaps.length, nm + ' match HUD: no overlapping panels ' + hud.overlaps.join(','));
    ok(!hud.outside.length, nm + ' match HUD: panels inside viewport ' + hud.outside.join(','));
    ok(!hud.small.length, nm + ' match HUD: buttons >=40px ' + hud.small.join(','));
    ok(!errs.length, nm + ' no page errors ' + errs.slice(0, 2).join(' | '));
    await ctx.close();
  }
  await br.close();
  console.log(fail ? 'MOBILE-HUD-AUDIT FAIL ' + fail : 'MOBILE-HUD-AUDIT OK');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
