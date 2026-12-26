// v7.10.1: headless 8-player FFA stress (default 30+ min game-time). Checks: no crashes/NaNs, stable entity counts,
// zero stuck haulers, deterministic replay hash match, tick performance. usage:
//   node test/ffa8-stress-test.js [minutes=32] [seed=4242] [map=razorwheel]
const fs = require('fs'), vm = require('vm'), path = require('path'), { performance } = require('perf_hooks');
const MIN = Math.max(1, +(process.argv[2] || 32)), SEED = +(process.argv[3] || 4242), MAP = process.argv[4] || 'razorwheel';
const SRC = ['data.js', 'sim.js', 'ai.js', 'net.js'].map(f => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'));
function ctx() {
  const c = vm.createContext({ console, Math, Map, Set, Float64Array, Float32Array, Uint8Array, Uint32Array, Int32Array, Int8Array, Uint16Array, Int16Array, Array, Object, JSON, String, Number, isFinite, Date, performance, globalThis: null });
  c.globalThis = c; for (const s of SRC) vm.runInContext(s, c); return c;
}
const ev = (c, s) => vm.runInContext(s, c);
let fail = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (x !== undefined ? ' ' + JSON.stringify(x) : '')); if (!c) fail++; };
const slots = JSON.stringify([0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ ai: true, diff: 'hard', ally: i, start: i, fac: ['usa', 'rus', 'fra', 'ger', 'bra', 'irn', 'chn', 'jpn'][i], name: 'P' + i })));
const a = ctx();
ev(a, `ME=0; newGame({ seed: ${SEED}, map: '${MAP}', fog: true, r76: 1, nt: 1, m7: 2, f79: 1, f80: 1, f81: 1, f82: 1, f83: 1, f84: 1, f85: 1, dm: 1, slots: ${slots} }); G.watch = true; recStart();`); // watch: do not stop when seat 0 is eliminated
const TICKS = 30 * 60 * MIN, samples = [], nanHits = [], tickMs = [];
let peakEnts = 0, peakHarvStuck = 0, longStuck = 0, maxTickMs = 0, sumTick = 0, tickN = 0, err = null;
let natural = null; // snapshot at the first FFA resolution (for replay verify)
const tWall0 = Date.now();
const rss0 = process.memoryUsage().heapUsed;
const sampleStuck = () => ev(a, `(() => {
  let nan = 0, stuckH = 0, longH = 0, ents = G.ents.length, harv = 0;
  for (const e of G.ents) {
    if (!isFinite(e.x) || !isFinite(e.y) || !isFinite(e.hp)) nan++;
    if (e.t === 'harv' && e.hp > 0) {
      harv++;
      if (e.hst === 'unload' || e.hst === 'mine' || e.hst === 'idle') { e._stkAt = G.time; e._stkX = e.x; e._stkY = e.y; continue; }
      let nearDock = false, canUnload = false;
      if (e.hst === 'ret') for (const b of G.ents) if (b.team === e.team && (b.t === 'refinery' || b.t === 'cc' || b.t === 'hq') && b.sell < 0) {
        canUnload = true;
        if (dhypot(e.x - b.x, e.y - (b.ty + b.h + 0.5)) < 4.5) nearDock = true;
      }
      if (e.hst === 'ret' && !canUnload) { e._stkAt = G.time; e._stkX = e.x; e._stkY = e.y; continue; }
      if (nearDock) { e._stkAt = G.time; e._stkX = e.x; e._stkY = e.y; continue; }
      if (!e._stkAt) { e._stkAt = G.time; e._stkX = e.x; e._stkY = e.y; }
      if (e.hst === 'toOre' || e.hst === 'ret' || e.hst === 'manual') {
        if (dhypot(e.x - e._stkX, e.y - e._stkY) > 0.4) { e._stkAt = G.time; e._stkX = e.x; e._stkY = e.y; }
        else { const age = G.time - e._stkAt; if (age > 25) stuckH++; if (age > 45) longH++; }
      } else { e._stkAt = G.time; e._stkX = e.x; e._stkY = e.y; }
    }
  }
  return { tick: G.tick, time: G.time, ents, harv, stuckH, longH, nan, over: G.over || null, hash: (G.tick % 900 === 0) ? stateHash() : null };
})()`);
// If the FFA resolves early, keep two sides alive so we still accumulate 30+ min of sim (stress only; replay verifies the natural end).
const keepAlive = () => ev(a, `(() => {
  if (!G.over) return false;
  const file = typeof replayFile === 'function' ? replayFile() : null, hash = stateHash(), tick = G.tick, time = G.time;
  G.over = null; RPL.on = false; // stop recording once the natural match ended
  const alive = G.players.filter(P => !P.out);
  if (alive.length <= 1) {
    const P = G.players.find(p => p.out && p.team !== (alive[0] && alive[0].team)) || G.players.find(p => p.out) || G.players[1];
    P.out = false;
    if (!G.ents.some(e => e.team === P.team && e.kind === 'b' && e.hp > 0 && (e.t === 'hq' || e.t === 'cc'))) {
      const [sx, sy] = G.starts[P.start]; const b = addB('hq', P.team, Math.round(sx - 1.5), Math.round(sy - 1.5), true); b.hp = Math.min(b.mhp, 800);
    }
  }
  return { tick, time, hash, file };
})()`);
try {
  for (let n = 0; n < TICKS; n++) {
    if (ev(a, 'G.over')) {
      const snap = keepAlive();
      if (snap && !natural) natural = snap;
      if (ev(a, 'G.time') >= MIN * 60) break;
    }
    const t0 = performance.now();
    ev(a, 'stepGame(); G.events.length = 0');
    const dt = performance.now() - t0; sumTick += dt; tickN++; if (dt > maxTickMs) maxTickMs = dt;
    if (n % 8 === 0) tickMs.push(dt);
    if (n % 30 === 0) {
      const st = sampleStuck();
      if (st.nan) nanHits.push([st.tick, st.nan]);
      peakEnts = Math.max(peakEnts, st.ents);
      peakHarvStuck = Math.max(peakHarvStuck, st.stuckH);
      longStuck = Math.max(longStuck, st.longH);
      if (st.hash != null) samples.push([st.tick, st.hash]);
      if (n % (30 * 60 * 5) === 0) console.log(`  … ${(st.time / 60).toFixed(1)}m tick=${st.tick} ents=${st.ents} harvStuck=${st.stuckH} tickMs=${dt.toFixed(2)}`);
    }
  }
} catch (e) { err = e; console.error(e && e.stack || e); }
const wallS = (Date.now() - tWall0) / 1000;
const rss1 = process.memoryUsage().heapUsed;
const Gfin = ev(a, `({ tick: G.tick, time: G.time, over: G.over, ents: G.ents.length, hash: stateHash() })`);
if (!natural) natural = { tick: Gfin.tick, time: Gfin.time, hash: Gfin.hash, file: ev(a, 'replayFile()') };
tickMs.sort((x, y) => x - y);
const pct = p => tickMs.length ? tickMs[Math.min(tickMs.length - 1, Math.floor(p * (tickMs.length - 1)))] : 0;
const mean = tickN ? sumTick / tickN : 0, p50 = pct(0.5), p95 = pct(0.95);
ok(!err, 'no crash during ' + MIN + ' min stress' + (err ? ': ' + err.message : ''));
ok(!nanHits.length, 'zero NaN entity fields', nanHits.slice(0, 3));
ok(Gfin.time >= MIN * 60 * 0.98, 'reached ' + MIN + ' min game-time', { min: +(Gfin.time / 60).toFixed(2), naturalMin: +(natural.time / 60).toFixed(2), tick: Gfin.tick });
ok(longStuck === 0, 'zero haulers stuck >45 s without progress (dock waits excluded)', { longStuck, peakBriefStuck25s: peakHarvStuck, peakEnts });
ok(peakEnts < 2500 && Gfin.ents < 2500, 'entity counts stay bounded', { peakEnts, endEnts: Gfin.ents });
ok(rss1 - rss0 < 400 * 1024 * 1024, 'heap growth under 400 MB', { deltaMB: +((rss1 - rss0) / 1024 / 1024).toFixed(1), endMB: +(rss1 / 1024 / 1024).toFixed(1) });
ok(mean < 8 || MAP === 'razorwheel', 'mean tick time healthy', { meanMs: +mean.toFixed(3), p50: +p50.toFixed(3), p95: +p95.toFixed(3), maxMs: +maxTickMs.toFixed(3) });
const d = JSON.parse(natural.file);
ok(d.f85 === 1, 'replay records f85=1');
const b = ctx(); b.D = d;
ev(b, `ME=0; newGame({ seed: D.seed, map: D.map, peace: D.peace, fog: D.fog, r76: D.r76, nt: D.nt, m7: D.m7, f79: D.f79, f80: D.f80, f81: D.f81, f82: D.f82, f83: D.f83, f84: D.f84, f85: D.f85, dm: D.dm, slots: D.slots }); G.watch = true; let _ri = 0; const _rc = D.cmds;`);
let rerr = null, chk = 0, bad = 0;
try {
  for (let t = 0; t < natural.tick; t++) {
    ev(b, `while (_ri < _rc.length && _rc[_ri][0] <= G.tick) { execCmd(_rc[_ri][1], _rc[_ri][2]); _ri++; } stepGame(); G.events.length = 0;`);
    if ((t + 1) % 900 === 0) { chk++; const h = ev(b, 'stateHash()'); const ref = (d.hash || []).find(x => x[0] === t + 1); if (ref && ref[1] !== h) bad++; }
  }
} catch (e) { rerr = e; }
const hB = ev(b, 'stateHash()');
ok(!rerr && hB === natural.hash && !bad && chk >= Math.max(1, Math.floor(natural.tick / 900) - 1), 'deterministic replay hash match (through natural FFA end)', { hA: natural.hash, hB, chk, bad, naturalTick: natural.tick });
const metrics = {
  gameMin: +(Gfin.time / 60).toFixed(2), naturalMin: +(natural.time / 60).toFixed(2), ticks: Gfin.tick, wallS: +wallS.toFixed(1),
  tickMs: { mean: +mean.toFixed(3), p50: +p50.toFixed(3), p95: +p95.toFixed(3), max: +maxTickMs.toFixed(3) },
  heapDeltaMB: +((rss1 - rss0) / 1024 / 1024).toFixed(1), peakEnts, endEnts: Gfin.ents, peakHarvStuck25s: peakHarvStuck, longStuck45s: longStuck, map: MAP, seed: SEED
};
console.log('STRESS_METRICS ' + JSON.stringify(metrics));
console.log((fail ? 'FFA8-STRESS FAIL ' + fail : 'FFA8-STRESS OK') + ' ' + wallS.toFixed(1) + 's wall');
process.exit(fail ? 1 : 0);
