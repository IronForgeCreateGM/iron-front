// v7.7.2 App Store bundle check: run after `npm run build:www` (or via `npm run check:www`, which builds first).
// Verifies that www/ is self-contained for the iPhone/iPad/Mac app: every local file index.html loads exists in www/,
// no script/stylesheet comes from the internet, the version strings agree, and the private map-builder key is not in the bundle.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), www = path.join(root, 'www'), errs = [], warn = [];
if (!fs.existsSync(path.join(www, 'index.html'))) { console.log('CHECK-WWW FAIL: www/index.html missing (run npm run build:www)'); process.exit(1); }
const html = fs.readFileSync(path.join(www, 'index.html'), 'utf8');
const refs = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map(m => m[1]);
for (const r of refs) {
  if (/^(https?:)?\/\//.test(r)) { if (/<script[^>]+src="https?:|<link[^>]+rel="stylesheet"[^>]+href="https?:/.test(html.slice(Math.max(0, html.indexOf(r) - 80), html.indexOf(r) + r.length))) errs.push('remote script/stylesheet: ' + r); else warn.push('remote link (fine if it is a normal web link): ' + r); continue; }
  if (/^(mailto|data|javascript):/.test(r)) continue;
  const f = path.join(www, decodeURIComponent(r.split('?')[0])); if (!fs.existsSync(f)) errs.push('missing in www/: ' + r);
}
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version, net = (fs.readFileSync(path.join(www, 'js/net.js'), 'utf8').match(/NET_VERSION = 'v([\d.]+)'/) || [])[1];
const tf = (html.match(/<div class="tsFoot"><span>v([\d.]+)</) || [])[1], sub = (html.match(/Real-time strategy · v([\d.]+)/) || [])[1];
const vj = fs.existsSync(path.join(root, 'version.json')) ? JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).v.replace(/^v/, '') : pkg;
for (const [k, v] of [['js/net.js NET_VERSION', net], ['index.html title footer', tf], ['index.html subtitle', sub], ['version.json', vj]]) if (v !== pkg) errs.push(`version mismatch: package.json ${pkg} vs ${k} ${v}`);
const key = fs.existsSync('/workspace/.mapbuilder-key') ? fs.readFileSync('/workspace/.mapbuilder-key', 'utf8').trim() : '';
let n = 0, bytes = 0; (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f), s = fs.statSync(p); if (s.isDirectory()) walk(p); else { n++; bytes += s.size; if (key && /\.(js|html|json|css)$/.test(f) && fs.readFileSync(p, 'utf8').includes(key)) errs.push('map-builder key found in ' + path.relative(www, p)); } } })(www);
for (const f of ['icons/icon-1024.png', 'privacy.html', 'support.html', 'manifest.json']) if (!fs.existsSync(path.join(www, f)) && !fs.existsSync(path.join(root, f))) errs.push('App Store piece missing: ' + f);
// v7.9.10 App Store privacy manifest (copied into ios/App/App/ in Xcode): must exist, declare no tracking and no collected data
// (matches privacy.html and the "Data Not Collected" answer) and give a reason for every accessed-API category.
const pm = path.join(root, 'ios-plugin/PrivacyInfo.xcprivacy');
if (!fs.existsSync(pm)) errs.push('App Store piece missing: ios-plugin/PrivacyInfo.xcprivacy');
else {
  const x = fs.readFileSync(pm, 'utf8');
  if (!/<key>NSPrivacyTracking<\/key>\s*<false\/>/.test(x)) errs.push('PrivacyInfo.xcprivacy: NSPrivacyTracking must be false');
  if (!/<key>NSPrivacyTrackingDomains<\/key>\s*<array\/>/.test(x)) errs.push('PrivacyInfo.xcprivacy: NSPrivacyTrackingDomains must be empty');
  if (!/<key>NSPrivacyCollectedDataTypes<\/key>\s*<array\/>/.test(x)) errs.push('PrivacyInfo.xcprivacy: NSPrivacyCollectedDataTypes must be empty (Data Not Collected)');
  const cats = [...x.matchAll(/<key>NSPrivacyAccessedAPIType<\/key>\s*<string>([^<]+)<\/string>\s*<key>NSPrivacyAccessedAPITypeReasons<\/key>\s*<array>\s*<string>[0-9A-F]{4}\.\d<\/string>/g)].length;
  if (cats !== (x.match(/<key>NSPrivacyAccessedAPIType<\/key>/g) || []).length) errs.push('PrivacyInfo.xcprivacy: every accessed API type needs a reason code');
}
for (const f of ['ios-plugin/AppIcon.appiconset/Contents.json', 'ios-plugin/AppIcon.appiconset/icon-1024.png', 'ios-plugin/LaunchScreen.storyboard', 'ios-plugin/Info-additions.plist']) if (!fs.existsSync(path.join(root, f))) errs.push('App Store piece missing: ' + f); // v7.9.12
for (const [f, needle] of [['privacy.html', 'MBEP Productions LLC'], ['support.html', 'github.com/IronForgeCreateGM/iron-front/issues']])
  if (fs.existsSync(path.join(www, f)) && !fs.readFileSync(path.join(www, f), 'utf8').includes(needle)) errs.push(`${f}: missing "${needle}"`);
for (const f of ['privacy.html', 'support.html']) { const p = path.join(www, f), t = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : ''; // v7.9.13: way back from the app's own pages
  if (!/id="backToGame" href="index\.html"/.test(t)) errs.push(f + ': missing "← Back to game" link (id=backToGame, href=index.html)');
  if (!t.includes('src="js/extlinks.js')) errs.push(f + ': must load js/extlinks.js (links inside the app)'); }
if (!/src="js\/howto\.js/.test(html) || !fs.existsSync(path.join(www, 'js/howto.js')) || !html.includes('class="howtoBtn"')) errs.push('index.html must load js/howto.js and offer a How to play button (v7.9.16 first-run onboarding)');
if (!/src="js\/extlinks\.js/.test(html) || !fs.existsSync(path.join(www, 'js/extlinks.js'))) errs.push('index.html must load js/extlinks.js (target=_blank links do nothing in the app WKWebView)');
if (!/src="js\/gpuloss\.js/.test(html) || !fs.existsSync(path.join(www, 'js/gpuloss.js'))) errs.push('index.html must load js/gpuloss.js (GPU context loss recovery, v7.9.27)');
if (!/src="js\/appfeel\.js/.test(html) || !fs.existsSync(path.join(www, 'js/appfeel.js'))) errs.push('index.html must load js/appfeel.js (no web view menu / page zoom / image drag in the app, v7.9.26)');
if (!/src="js\/motion\.js/.test(html) || !fs.existsSync(path.join(www, 'js/motion.js')) || !html.includes('id="setMotion"')) errs.push('index.html must load js/motion.js and offer Settings > Reduce motion (v7.9.30 accessibility)');
if (!/src="js\/teamshape\.js/.test(html) || !fs.existsSync(path.join(www, 'js/teamshape.js')) || !html.includes('id="setTShape"')) errs.push('index.html must load js/teamshape.js and offer Settings > Team shapes (v7.9.32 accessibility: Differentiate Without Color Alone)');
if (!/src="js\/bgtick\.js/.test(html) || !fs.existsSync(path.join(www, 'js/bgtick.js'))) errs.push('index.html must load js/bgtick.js before main.js/relay.js (hidden-tab timers, v7.9.20)');
if (!/src="js\/main\.js[^"]*"><\/script>\s*<script src="js\/resume\.js/.test(html) || !fs.existsSync(path.join(www, 'js/resume.js')) || !html.includes('id="resumeMatchBtn"')) errs.push('index.html must load js/resume.js right after main.js and have the home Resume match button (v7.9.34: resume a match iOS closed in the background)');
{ const ed = fs.existsSync(path.join(www, 'js/editor.js')) ? fs.readFileSync(path.join(www, 'js/editor.js'), 'utf8') : ''; // audit fix 3/8 (v7.9.37): no Map Builder in the app
  if (html.includes('mapBuilderBtn')) errs.push('App Store bundle: index.html still has the Map Builder button (mapBuilderBtn)');
  for (const needle of ['MB_HASH', 'MB_TOKEN_HASH', 'mbSha', 'MBE', 'mbNewDlg', '@mb-editor-begin', 'crypto.subtle']) if (ed.includes(needle)) errs.push('App Store bundle: js/editor.js still has the Map Builder (' + needle + ')');
  if (!/function mbUnlocked\(\) \{ return false; \}/.test(ed) || !/function cmGet\(/.test(ed)) errs.push('App Store bundle: js/editor.js must keep cmGet and a locked mbUnlocked()'); }
{ const first = html.match(/<script[^>]*src="([^"]+)"/); // audit fix 4/8 (v7.9.38): URL overrides / debug flags are off in the app
  if (!first || !/^js\/prodgate\.js/.test(first[1]) || !fs.existsSync(path.join(www, 'js/prodgate.js'))) errs.push('index.html must load js/prodgate.js as its first script (no ?unlock= / ?relays= / debug flags in the app, v7.9.38)'); }
{ const on = fs.existsSync(path.join(www, 'js/online.js')) ? fs.readFileSync(path.join(www, 'js/online.js'), 'utf8') : ''; // audit fix 5/8 (v7.9.39): slow-connection load
  if (/<script[^>]*src="vendor\/trystero-/.test(html)) errs.push('index.html must not load vendor/trystero-*.js up front (js/online.js loads them after the page is up, v7.9.39)');
  for (const f of ['trystero-nostr.js', 'trystero-mqtt.js', 'trystero-torrent.js']) if (!on.includes("'vendor/" + f + "'") || !fs.existsSync(path.join(www, 'vendor', f))) errs.push('js/online.js must lazy-load vendor/' + f + ' and www/vendor must have it (v7.9.39)'); }
{ // audit fix 8/8 (v7.9.42): Content-Security-Policy on every page (meta tag, before any script), no inline scripts/handlers in index.html, slow-load notice
  for (const f of ['index.html', 'privacy.html', 'support.html']) { const p = path.join(www, f), t = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '', i = t.indexOf('http-equiv="Content-Security-Policy"'), sc = t.indexOf('<script');
    if (i < 0 || (sc >= 0 && sc < i) || !/script-src 'self'/.test(t) || !/object-src 'none'/.test(t)) errs.push(f + ": needs the meta Content-Security-Policy (script-src 'self' ...; object-src 'none') before any script (v7.9.42)"); }
  if (/<script(?![^>]*\bsrc=)[^>]*>/.test(html) || /<[a-z][^>]*\son[a-z]+\s*=/i.test(html)) errs.push('index.html: no inline <script> or on*= handlers (the CSP blocks them, v7.9.42)');
  if (!html.includes('id="loadInd"') || !/src="js\/prodgate\.js[^"]*"><\/script>\s*<script src="js\/loadind\.js/.test(html) || !fs.existsSync(path.join(www, 'js/loadind.js'))) errs.push('index.html: slow-connection loading notice #loadInd + js/loadind.js (second script) missing (v7.9.42)'); }
warn.forEach(w => console.log('NOTE ' + w));
console.log(`www/: ${n} files, ${(bytes / 1048576).toFixed(1)} MB, ${refs.length} references checked, version ${pkg}`);
console.log(errs.length ? 'CHECK-WWW FAIL\n' + errs.join('\n') : 'CHECK-WWW OK'); process.exit(errs.length ? 1 : 0);
