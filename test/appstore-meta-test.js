// v7.9.10 App Store metadata check: listing draft fields fit Apple's limits, the privacy manifest says "no tracking,
// no data collected", and the privacy/support pages name the seller and link support. Run: node test/appstore-meta-test.js
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), errs = [];
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const md = rd('docs/app-store-listing.md'), fields = {};
for (const m of md.matchAll(/<!--field:(\w+)(?::(\d+))?-->([\s\S]*?)<!--\/field-->/g)) {
  const [, k, lim, raw] = m, v = raw.trim(); fields[k] = v;
  if (!v) errs.push(`listing field ${k} is empty`);
  if (lim && [...v].length > +lim) errs.push(`listing field ${k}: ${[...v].length} chars > ${lim}`);
}
for (const k of ['name', 'subtitle', 'promo', 'keywords', 'description', 'copyright']) if (!(k in fields)) errs.push('listing field missing: ' + k);
if (fields.keywords) {
  if (/,\s/.test(fields.keywords)) errs.push('keywords: no spaces after commas (wastes characters)');
  const nameWords = new Set((fields.name || '').toLowerCase().split(/[^a-z]+/).filter(Boolean));
  for (const w of fields.keywords.split(',')) if (nameWords.has(w.toLowerCase())) errs.push('keyword repeats a word from the app name: ' + w);
}
if (!/MBEP Productions LLC/.test(fields.copyright || '')) errs.push('copyright should name MBEP Productions LLC');
const pm = rd('ios-plugin/PrivacyInfo.xcprivacy');
if (!/^<\?xml[\s\S]*<plist version="1.0">[\s\S]*<\/plist>\s*$/.test(pm)) errs.push('PrivacyInfo.xcprivacy is not a plist');
if (!/<key>NSPrivacyTracking<\/key>\s*<false\/>/.test(pm)) errs.push('NSPrivacyTracking must be false');
if (!/<key>NSPrivacyCollectedDataTypes<\/key>\s*<array\/>/.test(pm)) errs.push('NSPrivacyCollectedDataTypes must be empty');
const priv = rd('privacy.html'), sup = rd('support.html');
if (!priv.includes('MBEP Productions LLC')) errs.push('privacy.html must name MBEP Productions LLC');
if (!priv.includes('support.html')) errs.push('privacy.html should link the support page');
// audit fix 1/8 (v7.9.35): the policy must not claim commands always go directly between devices; it must say relayed chat/commands are unencrypted
if (/go directly between the players/.test(priv) || /used only to connect/.test(priv)) errs.push('privacy.html still claims online traffic is always direct');
// readiness item 16 (v7.9.43): relayed messages are now encrypted with a room-code key; the policy must say so AND say its limit (anyone with the code)
if (!/relay servers/.test(priv) || !/Hide my IP/.test(priv)) errs.push('privacy.html must describe the relay servers and Hide my IP');
if (/not encrypted by the game/.test(priv)) errs.push('privacy.html still says relayed messages are not encrypted (they are since v7.9.43)');
if (!/encrypts these relayed messages end to end/.test(priv) || !/key made from the room code/.test(priv) || !/anyone who knows the room code/.test(priv) || !/still see your IP address/.test(priv)) errs.push('privacy.html must say relayed messages are encrypted with a room-code key, who can still read them, and that relays still see the IP');
{ const rl = rd('js/relay.js'); if (!/relaySeal\(K, str\)/.test(rl) || !/AES-GCM/.test(rl) || !/'ironfront\/e1\/' \+ r\.topic/.test(rl)) errs.push('js/relay.js must seal every relayed message (AES-GCM) on the derived ironfront/e1/<topic> channel'); }
const idxH = rd('index.html'); if (/relay servers, not encrypted/.test(idxH)) errs.push('Hide my IP tooltip still says not encrypted');
if (!sup.includes('github.com/IronForgeCreateGM/iron-front/issues') || !sup.includes('privacy.html')) errs.push('support.html needs the issues link and privacy link');
if (!/Restore purchases/.test(sup)) errs.push('support.html should explain Restore purchases');
// audit fix 2/8 (v7.9.36): a published support/report email (Apple guideline 1.2 contact info) on the support page, the privacy policy and the report panel
{ const em = 'mailto:MBEPproductions@gmail.com'; if (!sup.includes('id="supportEmail" href="' + em) || !sup.includes('id="reportEmail" href="' + em)) errs.push('support.html must publish the support + report email (mailto:MBEPproductions@gmail.com)');
  if (!priv.includes(em)) errs.push('privacy.html must give the contact email');
  if (!rd('js/chatsafe.js').includes("IF_REPORT_EMAIL = 'MBEPproductions@gmail.com'")) errs.push('report panel must offer the report email'); }
// the App Store app must never load the analytics / crash SDKs (matches the "Data Not Collected" answer)
for (const f of ['js/analytics.js', 'js/sentry.js']) if (!/native\s*\|\|/.test(rd(f)) && !/\|\|\s*native/.test(rd(f))) errs.push(f + ' must skip the native app');
if (!rd('scripts/build-www.js').includes("'support.html'")) errs.push('build-www must copy support.html');
const html = rd('index.html'); if (!/MBEP Productions LLC/.test(html) || !/href="support\.html"/.test(html)) errs.push('Settings credits should show © MBEP Productions LLC and a Support link');
// v7.9.12 Xcode copy-paste pieces: AppIcon.appiconset (1024 universal iOS + Mac sizes; every PNG exists, matches its slot,
// RGB with no alpha) and a launch screen storyboard in the title-screen colour #05080c.
const ai = 'ios-plugin/AppIcon.appiconset/';
try {
  const cj = JSON.parse(rd(ai + 'Contents.json'));
  if (!cj.images.some(i => i.idiom === 'universal' && i.platform === 'ios' && i.size === '1024x1024')) errs.push('AppIcon: needs the 1024x1024 universal iOS icon');
  for (const i of cj.images) {
    const f = path.join(root, ai + i.filename); if (!fs.existsSync(f)) { errs.push('AppIcon: missing ' + i.filename); continue; }
    const b = fs.readFileSync(f), w = b.readUInt32BE(16), h = b.readUInt32BE(20), ct = b[25], want = parseFloat(i.size) * parseInt(i.scale || '1');
    if (b.toString('ascii', 1, 4) !== 'PNG' || w !== want || h !== want) errs.push(`AppIcon: ${i.filename} is ${w}x${h}, slot wants ${want}`);
    if (ct !== 2) errs.push(`AppIcon: ${i.filename} must be RGB without alpha (PNG colour type ${ct})`);
  }
} catch (e) { errs.push('AppIcon Contents.json: ' + e.message); }
const ls = rd('ios-plugin/LaunchScreen.storyboard');
if (!/launchScreen="YES"/.test(ls) || !/red="0\.0196\d*" green="0\.0313\d*" blue="0\.0470\d*"/.test(ls)) errs.push('LaunchScreen.storyboard must be a launch screen in #05080c');
if (!/"backgroundColor": "#05080c"/.test(rd('capacitor.config.json'))) errs.push('capacitor.config.json ios.backgroundColor should stay #05080c (matches the launch screen)');
// v7.9.28 Info.plist keys for Xcode (ios-plugin/Info-additions.plist): valid plist, export-compliance key set, Mac category,
// orientations that match what the game supports (iPhone landscape only, iPad all four + split view since v7.9.22), the launch
// screen name matches the storyboard, the display name matches capacitor.config.json, and no permission prompts are declared
// (the game asks for none; also check the web code never calls camera/mic/location APIs that would need one).
try {
  const ip = rd('ios-plugin/Info-additions.plist'), keys = {};
  if (!/^<\?xml[\s\S]*<plist version="1.0">\s*<dict>[\s\S]*<\/dict>\s*<\/plist>\s*$/.test(ip)) errs.push('Info-additions.plist is not a plist dict');
  for (const m of ip.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<key>([^<]+)<\/key>\s*(<true\/>|<false\/>|<string>([^<]*)<\/string>|<array>([\s\S]*?)<\/array>)/g))
    keys[m[1]] = m[2] === '<true/>' ? true : m[2] === '<false/>' ? false : m[3] !== undefined ? m[3] : [...m[4].matchAll(/<string>([^<]+)<\/string>/g)].map(x => x[1]);
  const cap = JSON.parse(rd('capacitor.config.json')), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (keys.ITSAppUsesNonExemptEncryption !== false) errs.push('Info-additions: ITSAppUsesNonExemptEncryption must be NO (matches the listing export-compliance answer)');
  if (keys.LSApplicationCategoryType !== 'public.app-category.strategy-games') errs.push('Info-additions: LSApplicationCategoryType must be public.app-category.strategy-games');
  if (keys.CFBundleDisplayName !== cap.appName) errs.push(`Info-additions: CFBundleDisplayName "${keys.CFBundleDisplayName}" != capacitor appName "${cap.appName}"`);
  if (keys.UILaunchStoryboardName !== 'LaunchScreen' || !fs.existsSync(path.join(root, 'ios-plugin/LaunchScreen.storyboard'))) errs.push('Info-additions: UILaunchStoryboardName must be LaunchScreen (ios-plugin/LaunchScreen.storyboard)');
  if (!eq(keys.UISupportedInterfaceOrientations, ['UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight'])) errs.push('Info-additions: iPhone orientations must be landscape left + right only');
  if (!eq([...(keys['UISupportedInterfaceOrientations~ipad'] || [])].sort(), ['UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight', 'UIInterfaceOrientationPortrait', 'UIInterfaceOrientationPortraitUpsideDown'])) errs.push('Info-additions: iPad needs all four orientations (portrait HUD since v7.9.22)');
  if (keys.UIRequiresFullScreen !== false) errs.push('Info-additions: UIRequiresFullScreen must be NO (iPad split view is supported)');
  if (keys.UIStatusBarHidden !== true || keys.UIViewControllerBasedStatusBarAppearance !== false) errs.push('Info-additions: status bar must be hidden (UIStatusBarHidden YES + UIViewControllerBasedStatusBarAppearance NO)');
  for (const k of Object.keys(keys)) if (/UsageDescription$/.test(k)) errs.push('Info-additions: unexpected permission prompt ' + k + ' (the game asks for no permissions)');
  for (const f of fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js'))) if (/getUserMedia|geolocation\.|requestTrackingAuthorization|navigator\.bluetooth|DeviceMotionEvent\.requestPermission/.test(rd('js/' + f))) errs.push('js/' + f + ' uses an API that needs a permission prompt (add the Info.plist reason or remove it)');
  if (!/Export compliance[\s\S]*ITSAppUsesNonExemptEncryption[\s\S]*\*\*NO\*\*/.test(md)) errs.push('listing: Export compliance section must give the ITSAppUsesNonExemptEncryption = NO answer');
  if (!/Info-additions\.plist/.test(rd('ios-plugin/README.md'))) errs.push('ios-plugin/README.md must explain Info-additions.plist');
} catch (e) { errs.push('Info-additions.plist: ' + e.message); }
// v7.9.29 age rating: the listing answers Apple's current questionnaire (2025 ratings + social media Jul 2026 + Shared Location /
// Dating and Relationships Nov 19 2026), every question has an answer, and the answers match what the game really does.
{ const m = md.match(/<!--agerating-->([\s\S]*?)<!--\/agerating-->/); if (!m) errs.push('listing: age rating table (<!--agerating-->) missing'); else {
  const A = {}; for (const row of m[1].split('\n')) { const c = row.split('|').map(x => x.trim()); if (c.length >= 5 && c[1] && !/^-+$/.test(c[1]) && c[1] !== 'Section') A[c[2]] = c[3]; }
  const Q = ['Parental Controls', 'Age Assurance', 'Unrestricted Web Access', 'User-Generated Content', 'Social Media', 'Messaging and Chat', 'Shared Location', 'Advertising',
    'Profanity or Crude Humor', 'Horror/Fear Themes', 'Alcohol, Tobacco, or Drug Use or References', 'Dating and Relationships', 'Medical or Treatment Information', 'Health or Wellness Topics',
    'Mature or Suggestive Themes', 'Sexual Content or Nudity', 'Graphic Sexual Content and Nudity', 'Cartoon or Fantasy Violence', 'Realistic Violence',
    'Prolonged Graphic or Sadistic Realistic Violence', 'Guns or Other Weapons', 'Gambling', 'Simulated Gambling', 'Contests', 'Loot Boxes'];
  for (const q of Q) if (!A[q]) errs.push('age rating: no answer for "' + q + '"');
  if (A['Messaging and Chat'] !== 'Yes') errs.push('age rating: the lobby has chat, Messaging and Chat must be Yes');
  if (!fs.existsSync(path.join(root, 'js/chatsafe.js'))) errs.push('age rating answers rely on js/chatsafe.js (filter/mute/report)');
  { const cs = rd('js/chatsafe.js'), on = rd('js/online.js'), sup = rd('support.html'); // v7.9.33 guideline 1.2: users can block abusive users
    if (!/function chatBlock\(/.test(cs) || !/function onlBlockPlayer\(/.test(on) || !/onlIsBlocked\(d\.name\)/.test(on) || !/id="chatBlockedN"/.test(rd('index.html'))) errs.push('guideline 1.2: block a player (chatBlock / onlBlockPlayer / host refuses blocked names / Unblock all) missing');
    if (!/Block a player/.test(sup) || !/🚫 Block/.test(md)) errs.push('guideline 1.2: support page and review notes must explain Block'); }
  if (A['Realistic Violence'] === 'Frequent') errs.push('age rating: Frequent realistic violence would make it 18+');
  for (const q of ['Advertising', 'Shared Location', 'Loot Boxes', 'Gambling']) if (A[q] && !/^(No|None)$/.test(A[q])) errs.push('age rating: ' + q + ' should be No/None');
  if (!/Expected rating: 13\+/.test(md)) errs.push('age rating: expected rating (13+) missing');
  if (!/China mainland/.test(md)) errs.push('listing: Availability must say to leave out China mainland (no game licence)');
  const js = fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js')).map(f => rd('js/' + f)).join('\n');
  if (/googletag|adsbygoogle|admob|AdMob/.test(js)) errs.push('age rating says no ads but js/ has ad code'); } }
// v7.9.30 Accessibility Nutrition Labels: every feature answered for iPhone, iPad and Mac, and the Yes answers are backed by the game.
{ const m = md.match(/<!--a11y-->([\s\S]*?)<!--\/a11y-->/); if (!m) errs.push('listing: accessibility table (<!--a11y-->) missing'); else {
  const A = {}; for (const row of m[1].split('\n')) { const c = row.split('|').map(x => x.trim()); if (c.length >= 7 && c[1] && !/^-+$/.test(c[1]) && c[1] !== 'Feature') A[c[1]] = c.slice(2, 5); }
  const F = ['VoiceOver', 'Voice Control', 'Larger Text', 'Dark Interface', 'Differentiate Without Color Alone', 'Sufficient Contrast', 'Reduced Motion', 'Captions', 'Audio Descriptions'];
  for (const f of F) if (!A[f] || A[f].some(v => !/^(Yes|No)$/.test(v))) errs.push('accessibility: "' + f + '" needs Yes/No for iPhone, iPad and Mac');
  const yes = f => A[f] && A[f].includes('Yes');
  if (yes('Reduced Motion')) { const mo = fs.existsSync(path.join(root, 'js/motion.js')) ? rd('js/motion.js') : '';
    if (!/prefers-reduced-motion/.test(mo) || !/IF_MOTION/.test(rd('js/render.js')) || !/id="setMotion"/.test(rd('index.html')) || !/html\.reduceMotion \.tsSweep/.test(rd('style.css')))
      errs.push('accessibility: Reduced Motion = Yes needs js/motion.js (device setting), the shake guard in render.js, the Settings select and the CSS'); }
  if (yes('Sufficient Contrast')) { const css = rd('style.css'), ex = f => fs.existsSync(path.join(root, f)); // v7.9.31: guarded by the WCAG audit + the fixes it needed
    if (!ex('test/contrast-test.js') || !ex('test/contrast-lib.js') || !/4\.5/.test(ex('test/contrast-lib.js') ? rd('test/contrast-lib.js') : '')) errs.push('accessibility: Sufficient Contrast = Yes needs the WCAG audit test/contrast-test.js + test/contrast-lib.js');
    if (/\.tab\.dis\{opacity:\.[0-6]/.test(css)) errs.push('accessibility: Sufficient Contrast = Yes but unavailable build tabs are dimmed to unreadable (.tab.dis opacity)');
    const lb = css.match(/\.item\.locked\{filter:grayscale\(1\) brightness\(([\d.]+)\)/); if (!lb || +lb[1] < 0.62) errs.push('accessibility: Sufficient Contrast = Yes but locked build cards are darkened below 4.5:1 (brightness < .62)');
    if (!/#announce\{[^}]*background:rgba\(/.test(css) || !/#hint\{[^}]*background:rgba\(/.test(css)) errs.push('accessibility: Sufficient Contrast = Yes but battlefield announcements / hints have no backing (unreadable on frost/desert maps)');
    if (/ulocked\{opacity:\.[0-6]/.test(css) || /#2a6fc0/i.test(css)) errs.push('accessibility: Sufficient Contrast = Yes but the old low-contrast colours are back (locked buttons opacity / #2a6fc0 main buttons)'); }
  if (yes('Differentiate Without Color Alone')) { const ex = f => fs.existsSync(path.join(root, f)), ts = ex('js/teamshape.js') ? rd('js/teamshape.js') : ''; // v7.9.32 team shapes
    if (!ts || !/let pref = 'on'/.test(ts) || !/src="js\/teamshape\.js/.test(rd('index.html')) || !/id="setTShape"/.test(rd('index.html')) || !/IF_TSHAPE/.test(rd('js/ui.js')) || !/IF_TSHAPE/.test(rd('js/main.js')) || !ex('test/teamshape-test.js'))
      errs.push('accessibility: Differentiate Without Color Alone = Yes needs js/teamshape.js (On by default), the Settings select, the overlay/minimap/end-screen wiring and test/teamshape-test.js'); }
  if (yes('VoiceOver') || yes('Voice Control')) errs.push('accessibility: the 3D battlefield has no spoken labels, VoiceOver/Voice Control must stay No until audited');
  if (yes('Captions') || yes('Audio Descriptions')) errs.push('accessibility: no dialogue or video to caption/describe, leave Captions/Audio Descriptions No');
  if (yes('Dark Interface')) for (const f of ['privacy.html', 'support.html']) if (!/background:#05080c/.test(rd(f))) errs.push('accessibility: Dark Interface = Yes but ' + f + ' is not dark'); } }
console.log(errs.length ? 'APPSTORE-META FAIL\n' + errs.join('\n') : `APPSTORE-META OK (name ${[...fields.name].length}/30, subtitle ${[...fields.subtitle].length}/30, keywords ${fields.keywords.length}/100, description ${[...fields.description].length}/4000)`);
process.exit(errs.length ? 1 : 0);
