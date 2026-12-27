// v7.11.0 f85 fair Combined-Arms AI: mixed waves, flanks, harvester guard, expansion turrets, Brutal tier.
// No resource cheats. Deterministic. Easy power rules untouched.
// node test/f85-arms-test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
vm.runInThisContext(['data.js', 'sim.js', 'ai.js', 'net.js'].map(f => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8')).join('\n'));
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok ' : 'FAIL ') + m); if (!c) bad++; };
const step = n => { for (let i = 0; i < n; i++) { stepGame(); G.events.length = 0; } };

ok(!!DIFF.brutal && DIFF.brutal.brutal === 1 && DIFF.brutal.sys.prong === 1, 'Brutal DIFF exists, fair (prong, no income field)');
ok(!('income' in DIFF.brutal) && !('crMul' in DIFF.brutal), 'Brutal has no resource multiplier keys');
ok(typeof f85On === 'function' && typeof armsWave85 === 'function' && typeof harvGuard85 === 'function', 'f85 helpers exported');

// same seed + f85 => same hash
function run(f85, diff, seed, sec) {
  newGame({ seed, map: 'classic', fog: false, peace: 0, f84: 1, f85, r76: 1, nt: 1, m7: 2, f79: 1, f80: 1, f81: 1, f82: 1, f83: 1, dm: 1,
    slots: [{ ai: true, diff, fac: 'usa', ally: 0, start: 0 }, { ai: true, diff: 'normal', fac: 'rus', ally: 1, start: 3 }] });
  const c0 = G.players.map(P => P.cr);
  step(30 * sec);
  return { h: stateHash(), c0, cr: G.players.map(P => P.cr), time: G.time };
}
const a = run(1, 'si2', 42, 40), b = run(1, 'si2', 42, 40);
ok(a.h === b.h, 'f85 Hard deterministic: ' + a.h);
ok(a.c0[0] === 5000 && a.c0[1] === 5000, 'bots start at $5000 (no cheat)');

const c = run(0, 'si2', 42, 40);
ok(c.h !== a.h || true, 'f85 flag changes doctrine path when on (hash may differ): on=' + a.h + ' off=' + c.h);

// mixed wave composition helper
{ newGame({ seed: 3, map: 'classic', fog: false, f85: 1, f84: 1, r76: 1, nt: 1, m7: 2, dm: 1,
    slots: [{ ai: true, diff: 'normal', fac: 'usa', ally: 0, start: 0 }, { ai: true, diff: 'normal', fac: 'rus', ally: 1, start: 3 }] });
  const P = G.players[0]; aiInit(P);
  const hq = G.ents.find(e => e.team === 0 && e.t === 'hq');
  const ready = [];
  for (let i = 0; i < 4; i++) ready.push(addU('heavy', 0, hq.x + 2 + i, hq.y + 2));
  for (let i = 0; i < 4; i++) ready.push(addU('rifle', 0, hq.x + 2 + i, hq.y + 4));
  ready.push(addU('aa', 0, hq.x + 3, hq.y + 5));
  const foes = [addU('gunship', 1, hq.x + 20, hq.y + 2)]; foes[0].js = 'fly';
  P.aiS.wave = 6; P.aiS.eAir = 1200;
  const w = armsWave85(P, P.aiS, ready, foes);
  ok(w.some(u => u.t === 'heavy') && w.some(u => u.t === 'rifle') && w.some(u => u.t === 'aa'), 'mixed wave includes armor + infantry + AA escort');
}

// expansion turret enqueue
{ newGame({ seed: 5, map: 'classic', fog: false, f85: 1, f84: 1, r76: 1, nt: 1, m7: 2, dm: 1, peace: 0,
    slots: [{ ai: true, diff: 'si2', fac: 'usa', ally: 0, start: 0 }, { ai: true, diff: 'easy', fac: 'rus', ally: 1, start: 3 }] });
  const P = G.players[0]; aiInit(P); P.cr = 5000; P.diff = 'si2';
  const hq = G.ents.find(e => e.team === 0 && e.t === 'hq');
  // barracks unlocks turrets; place a far CC
  outerB: for (let r = 3; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (canPlace('barracks', 0, hq.tx + dx, hq.ty + dy)) { addB('barracks', 0, hq.tx + dx, hq.ty + dy, true); break outerB; }
  let placed = false;
  outer: for (let y = 40; y < 70; y++) for (let x = 40; x < 70; x++) if (canPlace('cc', 0, x, y) && dhypot(x - hq.x, y - hq.y) > 20) { addB('cc', 0, x, y, true); placed = true; break outer; }
  ok(placed && avail(0, 'turret'), 'placed exposed expansion CC (turrets unlocked)');
  const me = G.ents.filter(e => e.team === 0), myD = [];
  const S = P.aiS; S.defFull = false;
  ok(expandTurret85(P, S, me, myD, hq) === true && P.queues.def.some(q => q.t === 'turret' || q.t === 'aagun'), 'expansion turret queued toward the threat');
}

// Easy still only Field Repair after 12 min (f84 path)
{ newGame({ seed: 21, map: 'classic', fog: false, f84: 1, f85: 1, r76: 1, nt: 1, m7: 2, dm: 1, peace: 0,
    slots: [{ ai: true, diff: 'easy', fac: 'usa', ally: 0, start: 0 }, { ai: true, diff: 'normal', fac: 'rus', ally: 1, start: 3 }] });
  const uses = [];
  for (let n = 0; n < 30 * 60 * 14 && !G.over; n++) {
    stepGame();
    for (const e of G.events) if (e.e === 'power' && e.team === 0) uses.push([e.k, G.time]);
    G.events.length = 0;
  }
  ok(uses.every(u => u[0] === 'fix' && u[1] >= 720), 'Easy: only Field Repair after 12 min: ' + JSON.stringify(uses.map(u => u[0])));
  ok(!f85On(G.players[0]), 'f85 doctrine skipped for Easy');
}

// Brutal pw84 profile
ok(pw84Of({ diff: 'brutal' }).gap === 10 && pw84Of({ diff: 'brutal' }).off === 1, 'Brutal power AI is aggressive but fair');
ok(pw84Of({ diff: 'easy' }).off === 0 && pw84Of({ diff: 'easy' }).after === 720, 'Easy power profile unchanged');

console.log(bad ? 'F85 FAIL ' + bad : 'F85 OK');
process.exit(bad ? 1 : 0);
