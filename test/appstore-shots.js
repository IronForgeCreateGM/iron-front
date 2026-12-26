// App Store screenshots at Apple's accepted pixel sizes (checked Dec 26 2026 against App Store Connect "Screenshot specifications"):
//   iphone69  2868x1320  iPhone 6.9" Dynamic Island large (16/17/18 Pro Max)        landscape
//   iphone67  2796x1290  iPhone 6.7" (14/15 Plus / 14 Pro Max class)                landscape
//   iphone63  2622x1206  iPhone 6.3" Dynamic Island medium (16/17/18 Pro) — REQUIRED landscape
//   ipad13    2752x2064  iPad 13" (required if the app runs on iPad)                landscape
//   ipad129   2732x2048  iPad Pro 12.9"                                             landscape
//   mac       2880x1800  Mac App Store (16:10), desktop mouse/keyboard layout
// v7.10.0 launch kit: 5 scenes (blue-vs-red battle, Commander Powers, base+tech, map variety, title+touch HUD).
// Raw PNGs → app-store/screenshots/<device>/; with --pack, RGB JPEGs also land in appstore/screenshots/<device>/ (Connect upload).
// node test/appstore-shots.js [outDir=app-store/screenshots] [--dev=iphone69,mac] [--scene=title,powers] [--pack]
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), { chromium } = require('playwright-core');
const args = process.argv.slice(2), flag = k => (args.find(a => a.startsWith('--' + k + '=')) || '').split('=')[1];
const ROOT = path.join(__dirname, '..');
const OUT = args.find(a => !a.startsWith('--')) || path.join(ROOT, 'app-store', 'screenshots');
const PACK = args.includes('--pack'), PACKDIR = path.join(ROOT, 'appstore', 'screenshots');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
// device: [name, css viewport, deviceScaleFactor, hasTouch]
const DEV = [
  ['iphone69', { width: 956, height: 440 }, 3, 1],
  ['iphone67', { width: 932, height: 430 }, 3, 1],
  ['iphone63', { width: 874, height: 402 }, 3, 1],
  ['ipad13', { width: 1376, height: 1032 }, 2, 1],
  ['ipad129', { width: 1366, height: 1024 }, 2, 1],
  ['mac', { width: 1440, height: 900 }, 2, 0],
].filter(d => !flag('dev') || flag('dev').split(',').includes(d[0]));
const S8 = ['usa', 'rus', 'ger', 'fra', 'bra', 'irn', 'chn', 'jpn'];
const SCENES = [
  // 01: intense blue-vs-red armored combat (USA vs Russia)
  ['01-battle', { seed: 943231385, map: 'volcano8', peace: 180, slots: [['hard', 'A', 'usa'], ['hard', 'B', 'rus']], min: 9 }],
  // 02: Commander Powers in action (human USA, Precision Airstrike + open ★ bar)
  ['02-powers', { seed: 71001, map: 'classic', peace: 0, fog: false, slots: [['human', 'A', 'usa'], ['hard', 'B', 'rus']], min: 5, powers: 1 }],
  // 03: base building & tech tree (China fortress + research)
  ['03-base', { seed: 61, map: 'classic', slots: [['hard', 'A', 'chn'], ['hard', 'B', 'usa']], min: 6, cam: null, tech: 1 }],
  // 04: map variety — 8-player Shattered Moon
  ['04-moon', { seed: 20261120, map: 'shatteredmoon', peace: 120, slots: S8.map((f, i) => ['hard', 'ABCDEFGH'[i], f]), min: 8, cam: [0.5, 0.5, 30] }],
  // 05: title screen (flags + Tap to deploy); touch devices show the same home-screen brand
  ['05-title', { title: 1 }],
].filter(s => !flag('scene') || flag('scene').split(',').some(k => s[0].includes(k)));

function packJpeg(png, jpg) {
  fs.mkdirSync(path.dirname(jpg), { recursive: true });
  execFileSync('python3', ['-c',
    'import sys;from PIL import Image;Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2],"JPEG",quality=90,optimize=True,progressive=True)',
    png, jpg]);
}

(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  let bad = 0;
  for (const [dn, vp, sc, touch] of DEV) {
    const outDev = path.join(OUT, dn); fs.mkdirSync(outDev, { recursive: true });
    for (const [sn, g] of SCENES) {
      const ctx = await br.newContext({ viewport: vp, deviceScaleFactor: sc, hasTouch: !!touch, isMobile: !!touch });
      const pg = await ctx.newPage(); const errs = [];
      pg.setDefaultTimeout(240000); pg.on('pageerror', e => errs.push(e.message));
      await pg.route('http://iron.test/**', r => {
        const u = new URL(r.request().url()); let p = decodeURIComponent(u.pathname.replace('/iron-front/', '/'));
        if (p.endsWith('/')) p += 'index.html';
        const f = path.join(ROOT, p);
        if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: 'nf' });
        r.fulfill({ status: 200, contentType: MIME[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
      });
      await pg.goto('http://iron.test/iron-front/?q=high' + (g.title ? '&title=1' : ''));
      await pg.waitForTimeout(2500);
      if (g.title) {
        await pg.addStyleTag({ content: '.tsFoot{visibility:hidden}' });
        await pg.waitForTimeout(2500);
      } else {
        await pg.evaluate(g => {
          startGame('normal', { seed: g.seed, map: g.map, peace: g.peace, fog: g.fog === false ? false : false, slots: buildSlots(g.slots, null, g.map) });
          paused = true;
          for (let i = 0; i < 30 * 60 * g.min; i++) stepGame();
          G.events.length = 0;

          // Ensure a Research Lab exists for the "base / tech" shot (China often has one by min 6; force if not).
          if (g.tech) {
            const me = G.players.findIndex(P => !P.ai) >= 0 ? ME : 0;
            if (!G.ents.some(e => e.team === me && e.t === 'tech' && e.hp > 0)) {
              const h = G.ents.find(e => e.team === me && e.t === 'hq');
              if (h) outer: for (let r = 3; r < 16; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
                if (typeof canPlace === 'function' && canPlace('tech', me, h.tx + dx, h.ty + dy)) { addB('tech', me, h.tx + dx, h.ty + dy, true); break outer; }
            }
          }

          // Commander Powers: give CP, ensure factory+tech, call Precision Airstrike on a visible enemy clump, open the ★ bar.
          if (g.powers) {
            const P = G.players[ME];
            P.cp = 100;
            for (const t of ['factory', 'tech']) {
              if (!G.ents.some(e => e.team === ME && e.t === t && e.hp > 0)) {
                const h = G.ents.find(e => e.team === ME && (e.t === 'hq' || e.t === 'cc'));
                if (h) outer2: for (let r = 3; r < 16; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
                  if (typeof canPlace === 'function' && canPlace(t, ME, h.tx + dx, h.ty + dy)) { addB(t, ME, h.tx + dx, h.ty + dy, true); break outer2; }
              }
            }
            // Pack enemy tanks in the open near the map middle so the airstrike warning ring reads in the shot.
            let tx = MW * 0.5, ty = MH * 0.45;
            const foeU = G.ents.filter(e => e.kind === 'u' && e.team !== ME && e.hp > 0);
            if (foeU.length) { tx = foeU.reduce((a, e) => a + e.x, 0) / foeU.length; ty = foeU.reduce((a, e) => a + e.y, 0) / foeU.length; }
            else {
              for (let i = 0; i < 6; i++) { const u = addU('heavy', 1, tx + (i % 3 - 1) * 1.2, ty + ((i / 3) | 0) * 1.2); u.stance = 'hold'; }
              G.idDirty = true;
            }
            // Reveal the target and fire USA Precision Airstrike (danger ring + bomber run).
            if (G.visT && G.visT[ME]) {
              const ix = Math.floor(tx), iy = Math.floor(ty);
              for (let dy = -10; dy <= 10; dy++) for (let dx = -10; dx <= 10; dx++) {
                const x = ix + dx, y = iy + dy; if (x >= 0 && y >= 0 && x < MW && y < MH) G.visT[ME][idx(x, y)] = 1;
              }
            }
            if (typeof usePower === 'function') usePower(ME, 'usa', tx, ty);
            else if (typeof execCmd === 'function') execCmd(ME, { c: 'power', k: 'usa', x: tx, y: ty });
            for (let i = 0; i < 30 * 2; i++) stepGame(); // ~2 s into the warning / first bombs
            // Hide the first-run coach tip so the ★ bar and airstrike read cleanly in the store shot.
            if (UI && UI.set) UI.set.coach = false;
            const coachEl = document.getElementById('coach'); if (coachEl) { coachEl.style.display = 'none'; coachEl.innerHTML = ''; }
            // Build the ★ command HUD (normally created on the first cmdFrame) then open it for the shot.
            if (typeof cbNew === 'function') cbNew();
            if (typeof cbOpen === 'function') cbOpen(true);
            if (typeof cbHud === 'function' && CB && CB.el) cbHud();
            jumpTo(tx, ty, true);
            if (R3 && R3.cam) { R3.cam.td = R3.cam.d = 22; }
          }

          if (g.cam) { jumpTo(g.cam[0] * MW, g.cam[1] * MH, true); if (g.cam[2]) R3.cam.td = R3.cam.d = g.cam[2]; }
          // Base shot: look at our HQ so walls / tech / harvesters fill the frame.
          if (g.tech && !g.powers) {
            const h = G.ents.find(e => e.team === (G.players.findIndex(P => !P.ai) >= 0 ? ME : 0) && e.t === 'hq');
            if (h) { jumpTo(h.x, h.y, true); if (R3 && R3.cam) { R3.cam.td = R3.cam.d = 26; } }
          }
          paused = false;
        }, g);
      }
      await pg.waitForTimeout(3000);
      const f = path.join(outDev, sn + '.png');
      await pg.screenshot({ path: f, timeout: 240000 });
      console.log(`${dn} ${sn} ${vp.width * sc}x${vp.height * sc} pageErrors=${errs.length}${errs.length ? ' ' + errs[0] : ''} -> ${f}`);
      bad += errs.length;
      if (PACK && !errs.length) {
        packJpeg(f, path.join(PACKDIR, dn, sn + '.jpg'));
        // also keep a JPEG next to the PNG in the launch-kit folder for Connect paste-in
        packJpeg(f, path.join(outDev, sn + '.jpg'));
      }
      await ctx.close();
    }
  }
  await br.close();
  console.log(bad ? 'APPSTORE SHOTS: PAGE ERRORS' : 'APPSTORE SHOTS OK');
  process.exit(bad ? 1 : 0);
})();
