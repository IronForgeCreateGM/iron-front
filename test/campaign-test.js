// v7.11.0 Operation Iron Front: all 5 missions load, init cleanly, win/loss evaluate deterministically.
// node test/campaign-test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const store = {};
globalThis.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
const SRC = ['data.js', 'sim.js', 'ai.js', 'endless.js', 'net.js', 'campaign.js'].map(f => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8')).join('\n');
vm.runInThisContext(SRC + `
globalThis.__api = {
  newGame, stepGame, addB, addU, stateHash, canPlace, CAMP, campaignInit, campaignStep, campaignOnOver,
  get G() { return G; }, set ME(v) { ME = v; }, get ME() { return ME; },
  get MW() { return MW; }, get DIFF() { return DIFF; }, get UT() { return UT; }, get BT() { return BT; }
};
`);
const A = globalThis.__api;
let bad = 0;
const ok = (c, m) => { console.log((c ? 'ok ' : 'FAIL ') + m); if (!c) bad++; };
const step = n => { for (let i = 0; i < n; i++) { A.stepGame(); A.G.events.length = 0; } };

ok(A.CAMP.MISSIONS.length === 5, '5 missions catalogued');
ok(A.CAMP.MISSIONS.map(m => m.id).join(',') === 'beachhead,siege,skyshield,pincer,capital', 'mission ids');
ok(A.CAMP.data().unlocked === 1 && !Object.keys(A.CAMP.data().medals).length, 'fresh progress: mission 1 unlocked');

// ----- each mission loads -----
for (const m of A.CAMP.MISSIONS) {
  const slots = m.rows.map((r, i) => {
    const type = r[0], human = type === 'human';
    return { ai: !human, local: human, diff: human ? 'normal' : (type === 'si' ? 'si2' : type), ally: 'ABCDEFGH'.indexOf(r[1]), fac: r[2], start: i === 0 ? 0 : (m.id === 'pincer' ? (i === 1 ? 3 : 2) : 3) };
  });
  A.newGame({ seed: m.seed, map: m.map, fog: false, peace: m.peace, f84: 1, f85: 1, r76: 1, nt: 1, m7: 2, f79: 1, f80: 1, f81: 1, f82: 1, f83: 1, dm: 1, campaign: m.id, slots });
  A.ME = 0;
  const G = A.G;
  ok(!!G.camp && G.camp.id === m.id && G.camp.title === m.title, m.id + ' init: camp state');
  ok(G.f85 === 1 && G.opts.campaign === m.id, m.id + ' carries f85 + campaign id');
  ok(G.players.some(P => !P.ai) && G.players.some(P => P.ai), m.id + ' has human + AI');
  ok(G.ents.some(e => e.team === 0 && e.t === 'hq'), m.id + ' player HQ exists');
  step(30);
  ok(!G.over && G.camp && !G.camp.done, m.id + ' stable after 1 s');
}

// ----- Beachhead: hold basin + tanks wins -----
{ const m = A.CAMP.byId('beachhead');
  A.newGame({ seed: m.seed, map: m.map, fog: false, peace: 0, f84: 1, f85: 1, r76: 1, nt: 1, m7: 2, dm: 1, campaign: m.id,
    slots: [{ ai: false, fac: 'usa', ally: 0, start: 0 }, { ai: true, diff: 'easy', fac: 'rus', ally: 1, start: 3 }] });
  A.ME = 0; const G = A.G, site = G.camp.site;
  ok(!!site, 'beachhead marks an ore basin site');
  // place a CC near the basin + 4 tanks
  outer: for (let r = 0; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = Math.floor(site.x) + dx, y = Math.floor(site.y) + dy;
    if (A.canPlace('cc', 0, x, y)) { A.addB('cc', 0, x, y, true); break outer; }
  }
  for (let i = 0; i < 4; i++) A.addU('heavy', 0, site.x + 1 + i * 0.7, site.y + 1);
  // advance hold timer (campaignStep every 15 ticks adds 0.5s)
  for (let i = 0; i < 30 * 100 && !G.over; i++) A.stepGame();
  ok(G.over === 'victory' && G.camp.medal, 'beachhead win by hold: ' + G.camp.medal + ' @' + (G.time | 0) + 's');
  ok(A.CAMP.data().medals.beachhead && A.CAMP.data().unlocked >= 2, 'beachhead medal saved + M2 unlocked');
}

// ----- Siege: kill HQ wins -----
{ const m = A.CAMP.byId('siege');
  A.newGame({ seed: m.seed, map: m.map, fog: false, peace: 0, f84: 1, f85: 1, r76: 1, nt: 1, m7: 2, dm: 1, campaign: m.id,
    slots: [{ ai: false, fac: 'ger', ally: 0, start: 0 }, { ai: true, diff: 'h_turtle', fac: 'fra', ally: 1, start: 3 }] });
  A.ME = 0; const G = A.G;
  for (const e of G.ents) if (e.team === 1 && e.kind === 'b') { e.hp = 0; e.lastHitBy = 0; }
  step(20);
  ok(G.over === 'victory' && G.camp.done, 'siege win by destroying enemy buildings');
}

// ----- Sky Shield: lose when refs drop -----
{ const m = A.CAMP.byId('skyshield');
  A.newGame({ seed: m.seed, map: m.map, fog: false, peace: 0, f84: 1, f85: 1, r76: 1, nt: 1, m7: 2, dm: 1, campaign: m.id,
    slots: [{ ai: false, fac: 'jpn', ally: 0, start: 0 }, { ai: true, diff: 'si2', fac: 'usa', ally: 1, start: 3 }] });
  A.ME = 0; const G = A.G;
  // give two refs then destroy them after t>60
  const hq = G.ents.find(e => e.team === 0 && e.t === 'hq');
  let n = 0;
  outer2: for (let r = 3; r < 16 && n < 2; r++) for (let dy = -r; dy <= r && n < 2; dy++) for (let dx = -r; dx <= r && n < 2; dx++) {
    if (A.canPlace('refinery', 0, hq.tx + dx, hq.ty + dy)) { A.addB('refinery', 0, hq.tx + dx, hq.ty + dy, true); n++; }
  }
  step(30 * 65);
  for (const e of G.ents) if (e.team === 0 && e.t === 'refinery') e.hp = 0;
  step(20);
  ok(G.over === 'defeat', 'skyshield loss when refineries fall after 60 s');
}

// ----- Sky Shield: survive timer wins -----
{ const m = A.CAMP.byId('skyshield');
  A.newGame({ seed: 99, map: m.map, fog: false, peace: 0, f84: 1, f85: 1, r76: 1, nt: 1, m7: 2, dm: 1, campaign: m.id,
    slots: [{ ai: false, fac: 'jpn', ally: 0, start: 0 }, { ai: false, fac: 'usa', ally: 1, start: 3 }] }); // passive foe
  A.ME = 0; const G = A.G; G.camp.obj.hold = 5; // shorten for the test
  const hq = G.ents.find(e => e.team === 0 && e.t === 'hq');
  let n = 0;
  for (let r = 3; r < 16 && n < 2; r++) for (let dy = -r; dy <= r && n < 2; dy++) for (let dx = -r; dx <= r && n < 2; dx++) {
    if (A.canPlace('refinery', 0, hq.tx + dx, hq.ty + dy)) { A.addB('refinery', 0, hq.tx + dx, hq.ty + dy, true); n++; }
  }
  for (let i = 0; i < 30 * 20 && !G.over; i++) A.stepGame();
  ok(G.over === 'victory', 'skyshield win by holding refs for the timer');
}

// ----- Iron Pincer: FFA last standing -----
{ const m = A.CAMP.byId('pincer');
  A.newGame({ seed: m.seed, map: m.map, fog: false, peace: 0, f84: 1, f85: 1, r76: 1, nt: 1, m7: 2, dm: 1, campaign: m.id,
    slots: [{ ai: false, fac: 'bra', ally: 0, start: 0 }, { ai: true, diff: 'si2', fac: 'rus', ally: 1, start: 3 }, { ai: true, diff: 'normal', fac: 'chn', ally: 2, start: 2 }] });
  A.ME = 0; const G = A.G;
  ok(new Set(G.players.map(P => P.ally)).size === 3, 'pincer is a 3-way clash');
  for (const e of G.ents) if (e.team !== 0 && e.kind === 'b') { e.hp = 0; e.lastHitBy = 0; }
  step(30);
  ok(G.over === 'victory', 'pincer win when both rivals are wiped');
}

// ----- Capital: fortify + kill HQ -----
{ const m = A.CAMP.byId('capital');
  A.newGame({ seed: m.seed, map: m.map, fog: false, peace: 0, f84: 1, f85: 1, r76: 1, nt: 1, m7: 2, dm: 1, campaign: m.id,
    slots: [{ ai: false, fac: 'rus', ally: 0, start: 0 }, { ai: true, diff: 'brutal', fac: 'chn', ally: 1, start: 3 }] });
  A.ME = 0; const G = A.G;
  const foeTur = G.ents.filter(e => e.team === 1 && (e.t === 'turret' || e.t === 'aagun')).length;
  ok(foeTur >= 3, 'capital enemy starts fortified: ' + foeTur + ' towers');
  ok(G.players[1].diff === 'brutal' && A.DIFF.brutal.brutal === 1, 'brutal doctrine active');
  for (const e of G.ents) if (e.team === 1 && e.kind === 'b') { e.hp = 0; e.lastHitBy = 0; }
  step(20);
  ok(G.over === 'victory', 'capital win by HQ kill');
}

// ----- medals + determinism -----
ok(A.CAMP.grade({ medals: { gold: 100, silver: 200 } }, 50) === 'gold', 'gold grade');
ok(A.CAMP.grade({ medals: { gold: 100, silver: 200 } }, 150) === 'silver', 'silver grade');
ok(A.CAMP.grade({ medals: { gold: 100, silver: 200 } }, 400) === 'bronze', 'bronze grade');

const hashRun = () => {
  A.newGame({ seed: 7101, map: 'classic', fog: false, peace: 0, f84: 1, f85: 1, r76: 1, nt: 1, m7: 2, f79: 1, f80: 1, f81: 1, f82: 1, f83: 1, dm: 1, campaign: 'beachhead',
    slots: [{ ai: true, diff: 'normal', fac: 'usa', ally: 0, start: 0 }, { ai: true, diff: 'si2', fac: 'rus', ally: 1, start: 3 }] });
  step(30 * 45); return A.stateHash();
};
const h1 = hashRun(), h2 = hashRun();
ok(h1 === h2, 'f85 campaign bots deterministic: ' + h1);

// f85 off keeps old path available
{ A.newGame({ seed: 5, map: 'classic', fog: false, f85: 0, f84: 1, r76: 1, nt: 1, m7: 2, dm: 1,
    slots: [{ ai: true, diff: 'normal', fac: 'usa', ally: 0, start: 0 }, { ai: true, diff: 'normal', fac: 'rus', ally: 1, start: 3 }] });
  ok(A.G.f85 === 0, 'f85=0 for old replays');
}

console.log(bad ? 'CAMPAIGN FAIL ' + bad : 'CAMPAIGN OK');
process.exit(bad ? 1 : 0);
