// v7.9.44 f83 drill: Hard silo utility AI (range-aware load choice, utility targeting, friendly-fire check, no-deadlock fallback), replay flag f83
// node test/f83-silo-test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
vm.runInThisContext(['data.js', 'sim.js', 'ai.js'].map(f => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8')).join('\n'));
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok', m); };
const OPT = f83 => ({ seed: 5, map: 'volcano8', slots: [{ ai: true, diff: 'si2', fac: 'usa', start: 0, ally: 0 }, { ai: true, diff: 'si2', fac: 'rus', start: 1, ally: 1 }], r76: 1, nt: 1, m7: 2, f79: 1, f80: 1, f81: 1, f82: 1, f83, dm: 1, fog: false });
// corner silo of team 0; team 1 buildings 70-75 tiles away (small 45 / cluster 65 out of range, heavy 200 in range)
function corner(f83) {
  newGame(OPT(f83)); const P = G.players[0]; P.cr = 20000; P.gas = 700;
  G.ents = G.ents.filter(e => e.team === 0 || e.kind !== 'b' || e.t === 'hq');
  const s = addB('silo', 0, 4, 4, true); s.born = -10;
  const eb = [addB('hq', 1, 60, 50, true), addB('refinery', 1, 64, 52, true), addB('factory', 1, 62, 56, true)];
  G.time = 800; const S = P.aiS; S.allKB79 = null; s.emptyT = 600;
  const me = G.ents.filter(e => e.team === 0);
  return { P, s, eb, S, run() { S.allKB79 = null; warhead76(P, S, DIFF[P.diff], me, [], eb, []); } };
}
// 1) corner silo: cluster affordable but out of range -> not built (old code builds it and deadlocks); heavy built when affordable and fired
{ const c = corner(1); const d = dhypot(c.eb[0].x - c.s.x, c.eb[0].y - c.s.y); ok(d > MIS.cluster.rng && d < MIS.heavy.rng, 'setup: enemy base ' + d.toFixed(1) + ' tiles from the corner silo');
  c.run(); ok(!c.s.mq && !c.s.mis, 'f83: cluster/small out of range -> nothing loaded (no deadlock), saving for heavy');
  c.P.gas = 1200; c.run(); ok(c.s.mq && c.s.mq.k === 'heavy', 'f83: heavy built once affordable (' + (c.s.mq && c.s.mq.k) + ')');
  let fired = false; for (let i = 0; i < 30 * 200 && !fired; i++) { stepGame(); G.time = Math.max(G.time, 800); c.P.cr = 20000; c.run(); for (const e of G.events) if (e.e === 'launch' && e.team === 0) fired = true; G.events.length = 0; }
  ok(fired, 'f83: the heavy is fired at the far base'); }
// 2) old behaviour preserved with f83 off: same corner silo, run the pre-f83 code from live base 4962edb -> identical silo state
{ const c = corner(0); c.P.gas = 1200; c.run(); const mine = JSON.stringify([c.s.mq && c.s.mq.k, c.s.mis]);
  const base = process.env.F83_BASE || '/workspace/n1219/base';
  if (fs.existsSync(path.join(base, 'js', 'ai.js'))) { const x = vm.createContext({ console });
    vm.runInContext(['data.js', 'sim.js', 'ai.js'].map(f => fs.readFileSync(path.join(base, 'js', f), 'utf8')).join('\n'), x);
    vm.runInContext(`newGame(${JSON.stringify(OPT(0))}); { const P = G.players[0]; P.cr = 20000; P.gas = 1200; G.ents = G.ents.filter(e => e.team === 0 || e.kind !== 'b' || e.t === 'hq');
      const s = addB('silo', 0, 4, 4, true); s.born = -10; const eb = [addB('hq', 1, 60, 50, true), addB('refinery', 1, 64, 52, true), addB('factory', 1, 62, 56, true)]; G.time = 800; s.emptyT = 600;
      P.aiS.allKB79 = null; warhead76(P, P.aiS, DIFF[P.diff], G.ents.filter(e => e.team === 0), [], eb, []); globalThis.R0 = JSON.stringify([s.mq && s.mq.k, s.mis]); }`, x);
    ok(mine === x.R0, 'f83 off: corner silo decision identical to live base 4962edb (' + mine + ' vs ' + x.R0 + ')'); } else console.log('skip base compare (no ' + base + ')');
  ok(!f83On(c.P, 'sl83'), 'f83 off in that game'); }
// 3) utility targeting prefers a high-value cluster over a lone cheap building; 4) friendly fire rejected
function tgtSetup(f83) {
  newGame(OPT(f83)); const P = G.players[0]; P.cr = 20000; P.gas = 2000;
  G.ents = G.ents.filter(e => e.team === 0 || e.kind !== 'b' || e.t === 'hq');
  const hx = G.ents.find(e => e.team === 0 && e.t === 'hq');
  const s = addB('silo', 0, Math.floor(hx.x) + 6, Math.floor(hx.y) + 4, true); s.born = -10; s.mis = 'heavy';
  return { P, s, S: P.aiS };
}
function aim(c, eb) { const L = []; const ol = siloLaunch; siloLaunch = (b, x, y) => { L.push([x, y]); return ol(b, x, y); };
  c.S.allKB79 = null; c.S.grp = c.S.grp || []; try { warhead76(c.P, c.S, DIFF[c.P.diff], G.ents.filter(e => e.team === 0), [], eb, []); } finally { siloLaunch = ol; } return L[0]; }
{ const c = tgtSetup(1); const lone = addB('barracks', 1, Math.floor(c.s.x) + 20, Math.floor(c.s.y), true);
  const cx = Math.floor(c.s.x) + 10, cy = Math.floor(c.s.y) + 25; const cl = [addB('cc', 1, cx, cy, true), addB('refinery', 1, cx + 3, cy, true), addB('factory', 1, cx, cy + 3, true)];
  G.time = 800; c.s.readyT = 700; const a = aim(c, [lone, ...cl]);
  ok(a && dhypot(a[0] - lone.x, a[1] - lone.y) > 8, 'utility targeting picks the CC/refinery/factory cluster, not the lone barracks ' + JSON.stringify(a)); }
{ const c = tgtSetup(1); const cx = Math.floor(c.s.x) + 20, cy = Math.floor(c.s.y) + 10; const cc = addB('cc', 1, cx, cy, true), ref = addB('refinery', 1, cx + 3, cy, true);
  addB('barracks', 0, cx, cy + 3, true); // my own building inside the blast
  G.time = 800; c.s.readyT = 700; const a = aim(c, [cc, ref]);
  ok(!a, 'friendly building in the blast -> no launch ' + JSON.stringify(a)); }
// 5) no-deadlock fallback: target worth 400-1500 is held, then fired after 60 s ready
{ const c = tgtSetup(1); const p = addB('power', 1, Math.floor(c.s.x) + 20, Math.floor(c.s.y) + 10, true), b = addB('barracks', 1, Math.floor(c.s.x) + 22, Math.floor(c.s.y) + 10, true);
  G.time = 500; c.S.grp = []; c.S.lastAttack = 500; c.s.readyT = null; let a = aim(c, [p, b]); ok(!a, 'modest target (<=1500) held while fresh');
  c.s.readyT = 500; G.time = 570; a = aim(c, [p, b]); ok(!!a, 'ready > 60 s -> threshold lowered to 400, modest target fired ' + JSON.stringify(a)); }
// 6) flag wiring: on for new games through startGame-style opts, off without the key (old replays), per bot P.f83Off
{ newGame(OPT(1)); ok(f83On(G.players[0], 'sl83'), 'f83 on in a new Hard game'); G.players[1].f83Off = true; ok(!f83On(G.players[1], 'sl83'), 'P.f83Off turns it off');
  SIOFF.sl83 = 1; ok(!f83On(G.players[0], 'sl83'), 'SIOFF.sl83 turns it off'); delete SIOFF.sl83;
  newGame(OPT(undefined)); ok(!f83On(G.players[0], 'sl83'), 'old replay (no f83 key) keeps the old silo logic'); }
// 7) determinism: two full games with the same seed -> identical hashes; and f83=0 game equals... (checked vs base by det tests)
function game(f83, dir) { let A = globalThis; if (dir) { A = vm.createContext({ console }); vm.runInContext(['data.js', 'sim.js', 'ai.js'].map(f => fs.readFileSync(path.join(dir, 'js', f), 'utf8')).join('\n') + '\nthis.G = G;', A); Object.defineProperty(A, 'G', { get: () => vm.runInContext('G', A) }); }
  A.newGame(OPT(f83)); const GG = dir ? A.G : G; const hs = []; for (let n = 1; n <= 30 * 60 * 18 && !GG.over; n++) { A.stepGame(); GG.events.length = 0; if (n % 5400 === 0) hs.push(require('crypto').createHash('sha1').update(JSON.stringify([GG.ents.map(e => [e.id, e.t, Math.round(e.x * 100), Math.round(e.y * 100), Math.round(e.hp)]), GG.players.map(P => [P.cr, P.gas])])).digest('hex').slice(0, 12)); } return hs.join(' '); }
{ const a = game(1), b = game(1), o = game(0); ok(a === b, 'two f83 runs same seed identical: ' + a); console.log('   f83=0 hashes:', o);
  const base = process.env.F83_BASE || '/workspace/n1219/base'; if (fs.existsSync(path.join(base, 'js', 'ai.js'))) { const bo = game(undefined, base); ok(o === bo, 'f83=0 full game identical to live base 4962edb: ' + bo); } }
console.log(bad ? 'F83 FAIL ' + bad : 'F83 OK'); process.exit(bad ? 1 : 0);
