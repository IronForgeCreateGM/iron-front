// Copies the playable game into www/ (Capacitor's webDir). No bundler needed: the game is plain static files.
// Usage: node scripts/build-www.js   (then: npx cap sync ios)
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'www');
const ITEMS = ['index.html', 'privacy.html', 'support.html', 'style.css', 'manifest.json', 'manifest.webmanifest', 'js', 'vendor', 'icons', 'models'];
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out);
for (const it of ITEMS) fs.cpSync(path.join(root, it), path.join(out, it), { recursive: true });
// audit fix 3/8 (v7.9.37): the private Map Builder never ships in the App Store app. The button leaves index.html, the key gate becomes
// "always locked" (no hash, no ?key= handling) and the editor UI is cut off at its marker. Saved-map helpers (cmGet / CM_BUILTIN featured maps,
// replays and online games that carry a custom map in opts.cmap) stay. check-www fails if any builder piece is left.
{ const ip = path.join(out, 'index.html'), ep = path.join(out, 'js/editor.js'); let h = fs.readFileSync(ip, 'utf8'), e = fs.readFileSync(ep, 'utf8');
  const h2 = h.replace(/\s*<button id="mapBuilderBtn"[^>]*>[^<]*<\/button>/, ''); if (h2 === h) throw new Error('build-www: mapBuilderBtn not found in index.html');
  const g0 = e.indexOf('// @mb-gate-begin'), g1 = e.indexOf('// @mb-gate-end'), ed = e.indexOf('// @mb-editor-begin');
  if (g0 < 0 || g1 < g0 || ed < g1) throw new Error('build-www: Map Builder markers missing in js/editor.js');
  e = e.slice(0, g0) + "// App Store build: no Map Builder (removed by scripts/build-www.js)\nconst MB_LS = 'ironfront.mb', CM_LS = 'ironfront.maps';\nfunction mbUnlocked() { return false; }\nasync function mbCheckKey() {}\nfunction mbOpen() {}\n" + e.slice(e.indexOf('\n', g1) + 1, ed);
  fs.writeFileSync(ip, h2); fs.writeFileSync(ep, e); }
let n = 0, bytes = 0; (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f), s = fs.statSync(p); if (s.isDirectory()) walk(p); else { n++; bytes += s.size; } } })(out);
console.log(`www/ ready: ${n} files, ${(bytes / 1024).toFixed(0)} KB`);
