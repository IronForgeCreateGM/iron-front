// v7.9.38 (audit fix 4/8): URL overrides and debug flags are off in production. Runs js/prodgate.js against fake locations
// (live site, App Store app, localhost, file://) and checks the wiring: first script in index.html, invite link carries no overrides,
// ?unlock= ignored in production, bundle ships it. node test/prodgate-test.js   (no browser needed)
const fs = require('fs'), path = require('path'), vm = require('vm'), root = path.join(__dirname, '..');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const src = fs.readFileSync(path.join(root, 'js/prodgate.js'), 'utf8');
function run(url, native, qa) {
  const u = new URL(url); let bar = u.search + u.hash;
  const win = { location: { hostname: u.hostname, pathname: u.pathname, search: u.search, hash: u.hash }, history: { replaceState: (a, b, to) => { bar = to.replace(u.pathname, ''); win.location.search = to.includes('?') ? '?' + to.split('?')[1].split('#')[0] : ''; } } };
  if (native) win.Capacitor = { isNativePlatform: () => true }; if (qa) win.__IF_QA = true;
  vm.runInNewContext(src, { window: win, URLSearchParams, Set, Array, Object }); return { prod: win.IF_PROD, q: new URLSearchParams(win.location.search) };
}
const LIVE = 'https://ironforgecreategm.github.io/iron-front/index.html';
const BAD = 'unlock=1&unlock=0&relays=wss://evil.example&mqtt=x&trackers=y&turn=turn:evil.example:3478,u,p&strategies=nostr&dbg=1&ff=999&fft=9&auto=1&autostart=1&fac=chn&aifac=jpn&preset=hellgate&slots=1&stress=1&showcase=1&nofog=1&stk=1&seed=5&selftest=1&lobbytest=1&home=online&editor=1&rec=1&shot=1&title=1&howto=1&mobile=1&resume=0&tshape=0&appfeel=0&bgtick=0&dynres=0&q=low&transport=local&relay=0&relaydelay=1&freeze=1&hold=1&map=frost&mode=endless&peace=0&diff=hard&demo=1&watch=1&titan=1&warhead=1&battle=1&v34=1&teslachain=1&replaytest=1&unlocktest=1&cx=1&cy=1&ox=1&oy=1&zoom=1';
{ const r = run(LIVE + '?' + BAD, false); ok(r.prod === true && [...r.q.keys()].length === 0, 'live site: every override/debug flag stripped (left: ' + [...r.q.keys()].join(',') + ')'); }
{ const r = run('https://ironforgecreategm.github.io/iron-front/?room=ABCDE&name=Nick&unlock=1&relays=wss://evil.example#x', false);
  ok(r.q.get('room') === 'ABCDE' && r.q.get('name') === 'Nick' && !r.q.has('unlock') && !r.q.has('relays'), 'live site: invite link keeps room + name, drops overrides'); }
{ const r = run(LIVE + '?room=ABCDE&strategies=relay&key=abc&v=lx1&motion=reduce&analytics=0&sentry=0', false);
  ok(['room', 'strategies', 'key', 'v', 'motion', 'analytics', 'sentry'].every(k => r.q.has(k)), 'live site: room, strategies=relay (Hide my IP), key, v, motion, opt-outs survive'); }
{ const r = run(LIVE + '?strategies=nostr,mqtt&motion=weird&analytics=1&sentry=1', false);
  ok([...r.q.keys()].length === 0, 'live site: strategies other than relay, odd motion values, analytics=1 / sentry=1 are dropped'); }
{ const r = run('capacitor://localhost/index.html?' + BAD + '&room=ZZZZZ', true);
  ok(r.prod === true && [...r.q.keys()].join(',') === 'room', 'App Store app: everything but room stripped (left: ' + [...r.q.keys()].join(',') + ')'); }
{ const r = run('capacitor://localhost/index.html?' + BAD, true, true); ok(r.prod === false && r.q.getAll('unlock').includes('0') && r.q.get('home') === 'online' && r.q.get('dbg') === '1', 'test-harness app stub (window.__IF_QA set by an init script): QA flags kept, IF_PROD off'); }
{ const r = run(LIVE + '?' + BAD, true, true); ok(r.prod === true && [...r.q.keys()].length === 0, 'live site ignores window.__IF_QA (native stub or not): still stripped'); }
{ const r = run(LIVE + '?' + BAD, false, true); ok(r.prod === true && [...r.q.keys()].length === 0, 'live site web + window.__IF_QA: still stripped'); }
{ const r = run('capacitor://localhost/index.html?__IF_QA=1&IF_QA=1&qa=1&unlock=0', true); ok(r.prod === true && [...r.q.keys()].length === 0, 'App Store app: no URL parameter turns the QA harness on'); }
for (const base of ['http://localhost:8765/index.html', 'http://127.0.0.1:8000/index.html', 'file:///x/index.html']) { const r = run(base + '?unlock=0&relays=a&dbg=1&ff=5', false);
  ok(r.prod === false && r.q.get('unlock') === '0' && r.q.get('relays') === 'a' && r.q.get('dbg') === '1' && r.q.get('ff') === '5', base.split(':')[0] + ' ' + new URL(base).hostname + ': QA flags untouched'); }
{ const r = run('https://ironforgecreategm.github.io/iron-front/', false); ok(r.prod === true && [...r.q.keys()].length === 0, 'live site: plain URL untouched'); }
// wiring
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), first = html.match(/<script[^>]*src="([^"]+)"/);
ok(first && /^js\/prodgate\.js/.test(first[1]), 'index.html loads js/prodgate.js as its FIRST script (got ' + (first && first[1]) + ')');
const onl = fs.readFileSync(path.join(root, 'js/online.js'), 'utf8'), li = onl.split('\n').find(l => l.includes("const link = onlGameUrl()")) || '';
ok(li && !/_x\b|relays|mqtt|trackers|turn/.test(li.replace(/\/\/.*$/, '')), 'invite link code no longer copies ?relays/?mqtt/?trackers/?turn/?strategies');
ok(/\?room=' \+ code \+ \(onlHideIP\(\) \? '&strategies=relay' : ''\)/.test(li), 'invite link = ?room=CODE (+ &strategies=relay only for Hide my IP)');
const ul = fs.readFileSync(path.join(root, 'js/unlock.js'), 'utf8');
ok(/if \(window\.IF_PROD\) \{[^}]*\}\s*\n\s*else if \(qs\.get\('unlock'\) === '1'\)/.test(ul), 'unlock.js ignores ?unlock= when IF_PROD (web stays unlocked via unlockGateActive, the app stays gated)');
ok(/function unlockGateActive\(\) \{[\s\S]{0,200}UNLOCK\.forceGate \|\| unlockIsNative\(\)/.test(ul), 'web stays fully unlocked: gate only for native or an explicit non-production ?unlock=0');
const ver = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
ok(/^7\.\d+\.\d+$/.test(ver) && html.includes('js/prodgate.js?v=' + ver), 'prodgate.js version query matches package.json ' + ver);
console.log(fail ? 'PRODGATE FAIL (' + fail + ')' : 'PRODGATE OK'); process.exit(fail ? 1 : 0);
