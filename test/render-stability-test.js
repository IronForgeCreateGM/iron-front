// v7.9.32 render stability smoke (App Store stability, guideline 2.1): iPhone landscape, iPad landscape + portrait, Mac window.
// The game's frame loop CATCHES render errors ("[v7.0.3 recovered] render: …" on console.error) so they never show up as page
// errors — that is how the v7.9.32 "q is not defined" overlay bug got past most tests. This test drives the overlay/minimap/
// end-screen code paths (selection, move + attack-move paths, waypoints, rally line, health bars always, construction, team
// shapes on AND off, zoomed in + out, end screen) and fails on ANY recovered error or page error. Render/UI only, no sim asserts.
//  NODE_PATH=…/playwright-core/node_modules node test/render-stability-test.js
const { chromium } = require('playwright-core'), path = require('path');
const ROOT = 'file://' + path.resolve(__dirname, '../index.html');
const DEV = [['iphone-landscape', 874, 402, 1], ['ipad-landscape', 1180, 820, 1], ['ipad-portrait', 820, 1180, 1], ['mac', 1440, 900, 0]];
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
  for (const [name, w, h, mob] of DEV) for (const ts of [1, 0]) {
    const ctx = await br.newContext(mob ? { viewport: { width: w, height: h }, screen: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
    const pg = await ctx.newPage(), errs = [];
    pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
    pg.on('console', m => { if (m.type() === 'error' && /recovered/.test(m.text())) errs.push(m.text().split('\n')[0].slice(0, 160)); });
    await pg.goto(ROOT + `?slots=human:A:usa,easy:B:ger,easy:B:fra&seed=11&peace=600&q=low&howto=0&tshape=${ts}` + (mob ? '&mobile=1' : ''));
    await pg.waitForTimeout(3500);
    const started = await pg.evaluate(() => typeof G !== 'undefined' && !!G.ents && G.ents.length > 0 && typeof ME === 'number');
    ok(started, `${name} tshape=${ts}: skirmish started`);
    if (!started) { ok(false, `${name} tshape=${ts}: ` + errs.join(' | ')); await ctx.close(); continue; }
    const steps = [
      ['health bars always + select my army with move paths', () => { UI.set.hbars = 'always'; const u = G.ents.filter(e => e.kind === 'u' && e.team === ME); setSel(u); u.forEach((e, i) => { e.path = [{ x: e.x + 3, y: e.y + 2 }, { x: e.x + 6, y: e.y + 5 }]; e.order = i % 2 ? 'amove' : 'move'; }); }],
      ['waypoint queue (move + attack-move dots)', () => { UI.sel.forEach((e, i) => { if (e.kind === 'u') e.wq = [{ x: e.x + 8, y: e.y + 2, am: !!(i % 2) }, { x: e.x + 9, y: e.y + 7, am: !(i % 2) }]; }); }],
      ['building selected with a rally line', () => { const b = G.ents.find(e => e.kind === 'b' && e.team === ME); if (b) { b.rally = { x: b.x + 6, y: b.y + 6 }; setSel([b]); } }],
      ['construction progress bar', () => { G.players[ME].cr += 5000; const b = G.ents.find(e => e.kind === 'b' && e.team === ME); if (b) b.con = { p: 0.4, w: 0 }; }],
      ['zoomed out (far camera) + damaged units everywhere', () => { const b = G.ents.find(e => e.kind === 'b' && e.team === ME); if (b) b.con = null; G.ents.forEach(e => { if (e.kind === 'u') e.hp = Math.max(1, e.mhp * 0.4); }); R3.cam.td = R3.cam.d = 70; }],
      ['zoomed in on an enemy base', () => { const e = G.ents.find(e => e.kind === 'b' && e.team !== ME); R3.cam.td = R3.cam.d = 22; if (e) jumpTo(e.x, e.y + 3, true); }],
      ['sim runs 20 s with everything selected', () => { setSel(G.ents.filter(e => e.kind === 'u' && e.team === ME)); for (let i = 0; i < 30 * 20; i++) NET.tick(); }],
      ['end screen (table + army graph)', () => { G.over = 'victory'; G.winAlly = G.players[ME].ally; }],
    ];
    for (const [label, fn] of steps) {
      const n0 = errs.length;
      const ex = await pg.evaluate(fn).then(() => null, e => e.message.split('\n')[0]);
      await pg.waitForTimeout(900);
      ok(!ex && errs.length === n0, `${name} tshape=${ts}: ${label}` + (ex ? ' (step threw: ' + ex + ')' : '') + (errs.length > n0 ? ' ' + errs.slice(n0, n0 + 2).join(' | ') : ''));
    }
    const end = await pg.evaluate(() => ({ shown: getComputedStyle(document.getElementById('end')).display !== 'none', rows: document.querySelectorAll('#endStats .est tr').length, shapes: document.querySelectorAll('#endStats .tshape').length, np: G.players.length }));
    ok(end.shown && end.rows === end.np + 1 && (ts ? end.shapes === end.np : end.shapes === 0), `${name} tshape=${ts}: end screen table ${JSON.stringify(end)}`);
    ok(errs.length === 0, `${name} tshape=${ts}: no recovered render errors / page errors (${errs.length})`);
    await ctx.close();
  }
  await br.close();
  console.log(fail ? `RENDER-STABILITY FAIL (${fail})` : 'RENDER-STABILITY OK'); process.exit(fail ? 1 : 0);
})();
