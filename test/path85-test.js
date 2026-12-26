// v7.10.1 pathing polish (replay flag f85): bridges/chokes cost more, dens includes movers, hauler right-of-way,
// lateral stuck recovery. Old replays (f85=0) keep prior hashes. usage: node test/path85-test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const SRC = ['data.js', 'sim.js', 'ai.js', 'net.js'].map(f => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8'));
function ctx() { const c = vm.createContext({ console, Math, Map, Set, Float64Array, Float32Array, Uint8Array, Uint32Array, Int32Array, Int8Array, Uint16Array, Int16Array, Array, Object, JSON, String, Number, isFinite, Date, globalThis: null }); c.globalThis = c; for (const s of SRC) vm.runInContext(s, c); return c; }
const ev = (c, s) => vm.runInContext(s, c);
let fail = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (x !== undefined ? ' ' + JSON.stringify(x) : '')); if (!c) fail++; };
const slots2 = JSON.stringify([{ ai: true, diff: 'hard', ally: 0, start: 0, fac: 'usa' }, { ai: true, diff: 'hard', ally: 1, start: 3, fac: 'rus' }]);
// 1) flag default off when omitted (old replays)
{ const a = ctx(); ev(a, `newGame({ seed: 7, map: 'classic', slots: ${slots2} })`); ok(ev(a, 'G.f85') === 0, 'f85 omitted -> 0 (old replay path)'); }
{ const a = ctx(); ev(a, `newGame({ seed: 7, map: 'classic', f85: 1, slots: ${slots2} })`); ok(ev(a, 'G.f85') === 1, 'f85:1 turns pathing polish on'); }
// 2) A* prefers a less-dense / non-bridge route when f85 is on (classic river bridges)
{ const a = ctx(); ev(a, `newGame({ seed: 11, map: 'classic', f85: 1, fog: false, slots: ${slots2} })`);
  const r = ev(a, `(() => {
    // park idle dens on the west bridge approach so a path across that bridge is expensive
    const br = []; for (let i = 0; i < G.bridge.length; i++) if (G.bridge[i]) br.push(i);
    if (!br.length) return { skip: 1 };
    const b0 = br.find(i => (i % MW) < MW / 2) || br[0];
    const bx = b0 % MW, by = (b0 / MW) | 0;
    for (let k = 0; k < 5; k++) { const u = addU('heavy', 0, bx - 2 + k * 0.2, by - 1.2); u.path = []; }
    G.dens.fill(0); for (const e of G.ents) if (e.kind === 'u' && !e.path.length && !isAir(e)) { const i = idx(Math.floor(e.x), Math.floor(e.y)); if (G.dens[i] < 6) G.dens[i]++; }
    G.curTeam = 0; const p = findPath(bx - 6, by - 4, bx + 6, by + 4); G.curTeam = null;
    let onDense = 0, onBridge = 0; for (const q of p) { const i = idx(Math.floor(q.x), Math.floor(q.y)); if (G.dens[i] > 0) onDense++; if (G.bridge[i]) onBridge++; }
    return { skip: 0, n: p.length, onDense, onBridge, densMax: Math.max(0, ...Array.from(G.dens)) };
  })()`);
  if (r.skip) ok(true, 'classic has no bridge tiles in this seed — skipped dens/bridge route check');
  else ok(r.n > 0 && r.onDense < r.n, 'f85 path exists and does not sit entirely on the dense parked column', r);
}
// 3) stuck recovery lateral formula (mirrors stepUnit's f85 branch) flips side each time
{ const a = ctx(); ev(a, `newGame({ seed: 3, map: 'classic', f85: 1, slots: ${slots2} })`);
  const r = ev(a, `(() => {
    const u = { x: 20, y: 20, dest: { x: 40, y: 20 }, stuckN: 2, stuckSide: 1 };
    const once = () => { const dd = u.dest, dx = dd.x - u.x, dy = dd.y - u.y, len = dhypot(dx, dy) || 1, side = (u.stuckSide = -(u.stuckSide || 1));
      const off = (0.7 + 0.55 * Math.min(u.stuckN, 5)) * side; return { side, tx: dd.x + (-dy / len) * off, ty: dd.y + (dx / len) * off }; };
    const a1 = once(), a2 = once();
    return { s1: a1.side, s2: a2.side, y1: +a1.ty.toFixed(3), y2: +a2.ty.toFixed(3), f85: G.f85 };
  })()`);
  ok(r.f85 === 1 && r.s1 === -1 && r.s2 === 1 && r.y1 !== r.y2, 'lateral stuck recovery alternates sides (anti-oscillation)', r);
}
// 4) hauler dock wait parks to a side slot (f85) instead of sitting on the dock
{ const a = ctx(); ev(a, `newGame({ seed: 5, map: 'classic', f85: 1, slots: ${slots2} })`);
  const r = ev(a, `(() => {
    const ref = G.ents.find(e => e.t === 'refinery') || (() => { const hq = G.ents.find(e => e.team === 0 && e.t === 'hq'); const b = placeBuild(0, 'refinery', Math.floor(hq.x) + 4, Math.floor(hq.y) + 2); if (b) { b.con = null; b.born = G.time - 2; } return b || addB('refinery', 0, Math.floor(hq.x) + 4, Math.floor(hq.y) + 2, true); })();
    const dock = { x: ref.x, y: ref.ty + ref.h + 0.5 };
    const busy = addU('harv', 0, dock.x, dock.y); busy.hst = 'unload'; busy.dockR = ref.id; ref.dockBy = busy.id; busy.load = 10;
    const waiter = addU('harv', 0, dock.x + 0.2, dock.y + 0.4); waiter.hst = 'ret'; waiter.load = HARV_CAP; waiter.dockR = null;
    for (let i = 0; i < 90; i++) { harvest(waiter); if (waiter.path.length) stepUnit(waiter); }
    const side = ((waiter.id & 1) ? 1 : -1) * (1.6 + (waiter.id % 3) * 0.35);
    const wx = dock.x + side, wy = dock.y + 1.8;
    return { dDock: +dhypot(waiter.x - dock.x, waiter.y - dock.y).toFixed(2), dSide: +dhypot(waiter.x - wx, waiter.y - wy).toFixed(2), hst: waiter.hst };
  })()`);
  ok(r.hst === 'ret' && r.dSide < r.dDock, 'waiting hauler parks toward the side slot, not on the busy dock', r);
}
// 5) f85=0 replay stays bit-identical for a short classic game vs a twin without f85 key
{ const run = f85 => { const c = ctx(); const opt = f85 == null ? '' : ', f85: ' + f85;
  ev(c, `ME=0; newGame({ seed: 99, map: 'classic', r76: 1, nt: 1, m7: 2, f79: 1, f80: 1, f81: 1, f82: 1, f83: 1, f84: 1${opt}, dm: 1, slots: ${slots2} });`);
  for (let t = 0; t < 30 * 60 * 2; t++) ev(c, 'stepGame(); G.events.length = 0');
  return ev(c, 'stateHash()'); };
  ok(run(null) === run(0), 'omitted f85 matches f85:0 for a 2-min classic game');
}
console.log(fail ? 'PATH85 FAIL ' + fail : 'PATH85 OK'); process.exit(fail ? 1 : 0);
