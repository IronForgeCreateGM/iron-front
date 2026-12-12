// v7.9.40 (audit fix 6/8, audit A13/F-07): determinism rule lint + deterministic math helpers + the dm rule flag.
// node test/detmath-test.js
//  1) js/sim.js and js/ai.js call no Math.random/sin/cos/tan/asin/acos/atan/atan2/hypot/pow/exp/log*/cbrt/sinh/cosh/tanh (NOTES.md rule);
//  2) dln/dexp/dpow (only + - * / and exact power-of-two scaling) match Math.* closely, and give fixed golden bits (same on any IEEE engine);
//  3) G.dm: a game without dm (every replay/resume recorded before v7.9.40) keeps the engine Math.* path -> Razorwheel map is bit-identical
//     to v7.9.39; a new game (dm=1) has the same tiles (map/forest/tiers/vents/sites) and only last-digit float differences in positions;
//  4) a dm=1 game (8 Hard bots on Razorwheel) records and replays in a fresh VM with identical hashes, and dm goes into the replay file.
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const J = f => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8');
const BAD = /\bMath\.(random|sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|asinh|acosh|atanh|hypot|pow|exp|expm1|log|log2|log10|log1p|cbrt)\b/g;
for (const f of ['sim.js', 'ai.js']) { const hits = J(f).split('\n').map((l, i) => (l.match(BAD) ? (i + 1) + ': ' + l.match(BAD).join(',') : null)).filter(Boolean);
  ok(!hits.length, f + ': no non-deterministic Math.* calls' + (hits.length ? ' -> ' + hits.slice(0, 5).join(' | ') : '')); }
const SRC = ['data.js', 'sim.js', 'ai.js', 'net.js'].map(J);
function ctx() { const c = vm.createContext({ console, Math, Map, Set, Float64Array, Float32Array, Uint8Array, Uint32Array, Int32Array, Int8Array, Array, Object, JSON, String, Number, isFinite, Date }); c.globalThis = c; for (const s of SRC) vm.runInContext(s, c); return c; }
const a = ctx(), ev = (c, s) => vm.runInContext(s, c);
// 2) helpers
const acc = ev(a, `(() => { let p = 0, e = 0, l = 0; for (let i = 1; i <= 4000; i++) { const b = 0.05 + i * 0.0031, x = (i - 2000) * 0.017, q = (i % 97) / 120;
  p = Math.max(p, Math.abs(dpow(b, q) / Math.pow(b, q) - 1)); e = Math.max(e, Math.abs(dexp(x) / Math.exp(x) - 1)); l = Math.max(l, Math.abs(dln(b) - Math.log(b))); } return [p, e, l]; })()`);
ok(acc[0] < 1e-13 && acc[1] < 1e-13 && acc[2] < 1e-13, 'dpow/dexp/dln match Math.* within 1e-13 ' + JSON.stringify(acc));
ok(ev(a, 'dpow(2, 10) === 1024 && dpow(5, 0) === 1 && dpow(0, 0.5) === 0 && dexp(0) === 1 && dln(1) === 0'), 'dpow/dexp/dln exact edge values');
const gold = ev(a, `[dpow(1.7, 0.33), dpow(0.1, 0.6), dpow(3.25, 0.45), dexp(-2.5), dln(7.1), dsin(1.234), dcos(-2.2), datan2(0.3, -0.8), dhypot(3, 4.5)].map(v => v.toString())`);
const GOLD = ['1.1913740714127399', '0.25118864315095807', '1.6996030917370504', '0.0820849986238988', '1.9600947840472696', '0.9438182093924492', '-0.5885011172553466', '2.7828219833192342', '5.408326913195984']; // V8 bits; only + - * / sqrt -> identical on JavaScriptCore/WebKit
ok(JSON.stringify(gold) === JSON.stringify(GOLD), 'golden bits of the deterministic helpers ' + JSON.stringify(gold));
ok(ev(a, 'dmath(0).pow === Math.pow && dmath(0).sin === Math.sin && dmath(1).sin === dsin && dmath(1).pow === dpow'), 'dmath(0) = legacy engine Math.* (old replays), dmath(1) = deterministic helpers');
// 3) flag + Razorwheel map
const S8 = JSON.stringify([0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ ai: true, diff: 'hard', ally: i, start: i })));
const MAPH = (dm, seed) => { ev(a, `newGame({ seed: ${seed}, map: 'razorwheel'${dm == null ? '' : ', dm: ' + dm}, slots: ${S8} })`);
  const full = ev(a, `JSON.stringify([Array.from(G.map), Array.from(G.ore).map(v => Math.round(v * 1e6)), Array.from(G.lvl).map(v => Math.round(v * 1e9)), Array.from(G.forest), G.starts, G.sites, G.vents])`);
  const tiles = ev(a, `JSON.stringify([Array.from(G.map), Array.from(G.forest), Array.from(G.tier || []), G.vents, G.sites.map(s => [Math.round(s.x), Math.round(s.y), s.k])])`);
  const h = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12); return [h(full), h(tiles), ev(a, 'G.dm')]; };
const old = MAPH(null, 42), o2 = MAPH(0, 9001), nw = MAPH(1, 42);
ok(old[2] === 0 && nw[2] === 1, 'G.dm: 0 without the key (old replays), 1 when set (new games)');
ok(old[0] === 'ee96e1e13004' && o2[0] === '467616b201c6', 'dm=0 Razorwheel map bit-identical to v7.9.39 (seeds 42, 9001) ' + old[0] + ' ' + o2[0]);
ok(nw[1] === old[1] && MAPH(1, 9001)[1] === o2[1], 'dm=1 Razorwheel: same tiles, forest, tiers, vents and sites as before');
// 4) dm=1 record -> replay in a fresh VM
const TK = 30 * 60 * 6, r = ctx(); ev(r, `ME=0; newGame({ seed: 4242, map: 'razorwheel', r76: 1, nt: 1, m7: 2, f79: 1, f80: 1, f81: 1, f82: 1, dm: 1, slots: ${S8} }); recStart();`);
for (let t = 0; t < TK; t++) ev(r, 'stepGame(); G.events.length = 0');
const file = ev(r, 'replayFile()'), d = JSON.parse(file), hA = ev(r, 'stateHash()');
ok(d.dm === 1, 'replay file records dm=1');
const b = ctx(); b.D = d; ev(b, `ME=0; newGame({ seed: D.seed, map: D.map, peace: D.peace, fog: D.fog, r76: D.r76, nt: D.nt, m7: D.m7, f79: D.f79, f80: D.f80, f81: D.f81, f82: D.f82, dm: D.dm, slots: D.slots }); G.replay = { cmds: D.cmds, hash: D.hash, i: 0, checked: 0, bad: 0 };`);
for (let t = 0; t < TK; t++) ev(b, 'stepGame(); G.events.length = 0');
const hB = ev(b, 'stateHash()'), chk = ev(b, 'G.replay.checked'), bad = ev(b, 'G.replay.bad');
ok(hA === hB && !bad && chk >= 5, `dm=1 8x Hard Razorwheel 6 min: replay identical (hash ${hA} ${hB}, checked ${chk}, bad ${bad})`);
console.log(fail ? 'DETMATH FAIL ' + fail : 'DETMATH OK'); process.exit(fail ? 1 : 0);
