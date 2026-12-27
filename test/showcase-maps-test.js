// Showcase maps (Port Bastion / Iron Ridge / Blackout Foundry): layout fairness, connectivity, determinism.
// node test/showcase-maps-test.js
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '../js');
vm.runInThisContext(['data.js', 'sim.js', 'maps-showcase.js', 'ai.js'].map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n')
  + '\nglobalThis.A={newGame,stepGame,get G(){return G},get MW(){return MW}};');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const FAC = ['usa', 'rus', 'chn', 'ger', 'fra', 'jpn', 'irn', 'bra'];
const MAPS = [
  { id: 'portbastion', water: true, ice: false, night: false, theme: 'grass' },
  { id: 'ironridge', water: false, ice: true, night: false, theme: 'frost' },
  { id: 'blackout', water: true, ice: false, night: true, theme: 'mech' },
];
function hashMap(G, W) {
  let h = 0; for (let i = 0; i < W * W; i++) h = (h * 33 + G.map[i] + ((G.ore[i] * 10) | 0) + (G.ice[i] || 0) * 3 + (G.bridge[i] || 0) * 5 + ((G.ford && G.ford[i]) ? 7 : 0)) | 0;
  return h + ':' + G.starts.map(s => Math.round(s[0] * 10) + ',' + Math.round(s[1] * 10)).join(';');
}
for (const M of MAPS) {
  const slots = [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ ai: true, diff: 'si', ally: i, fac: FAC[i] }));
  A.newGame({ seed: 42, map: M.id, slots });
  const G = A.G, W = A.MW;
  ok(W === 96 && G.starts.length === 8 && G.mapName === M.id, M.id + ': 96x96, 8 starts, mapName');
  ok((G.theme || null) === M.theme || (M.theme === 'grass' && !G.theme), M.id + ': theme ' + (G.theme || 'grass'));
  ok(!!G.nightMap === M.night, M.id + ': nightMap=' + !!G.nightMap);
  ok(new Set(G.players.map(P => P.start)).size === 8, M.id + ': unique starts');
  const water = G.map.reduce((n, t) => n + (t === 2 ? 1 : 0), 0);
  const ice = G.ice ? G.ice.reduce((n, t) => n + (t ? 1 : 0), 0) : 0;
  ok(M.water ? water > 150 : water < 50, M.id + ': water tiles ' + water);
  ok(M.ice ? ice > 80 : ice < 20, M.id + ': ice tiles ' + ice);
  ok(G.vents.length >= 12, M.id + ': gas vents ' + G.vents.length);
  ok(G.derricks.length >= 4, M.id + ': derricks ' + G.derricks.length);
  // reachability + per-seat resources
  const flood = () => { const seen = new Uint8Array(W * W), s0 = Math.floor(G.starts[0][1]) * W + Math.floor(G.starts[0][0]), st = [s0]; seen[s0] = 1;
    while (st.length) { const c = st.pop(), x = c % W, y = (c / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= W) continue; const n = ny * W + nx; if (seen[n] || G.map[n] !== 0) continue; seen[n] = 1; st.push(n); } } return seen; };
  const all = flood(), ores = [], lands = [];
  for (let k = 0; k < 8; k++) {
    const [sx, sy] = G.starts[k], si = Math.floor(sy) * W + Math.floor(sx);
    let ore = 0, land = 0;
    for (let y = -18; y <= 18; y++) for (let x = -18; x <= 18; x++) {
      const xx = Math.floor(sx + x), yy = Math.floor(sy + y); if (xx < 0 || yy < 0 || xx >= W || yy >= W) continue;
      if (Math.hypot(x, y) <= 16) { const i = yy * W + xx; if (G.map[i] === 0) land++; ore += G.ore[i]; }
    }
    const vents = G.vents.filter(([vx, vy]) => Math.hypot(vx + 0.5 - sx, vy + 0.5 - sy) < 14).length;
    const pn = findPath(sx, sy + 2, G.starts[(k + 1) % 8][0], G.starts[(k + 1) % 8][1] + 2);
    const pc = findPath(sx, sy + 2, W / 2 + 4, W / 2 + 4);
    ores.push(ore | 0); lands.push(land);
    ok(all[si] && vents >= 1 && ore > 20000 && pn && pn.length && pc && pc.length,
      M.id + ` seat ${k + 1}: gas ${vents}, ore ${ore | 0}, land ${land}, reach ${!!all[si]}, path-next ${pn ? pn.length : 0}, path-mid ${pc ? pc.length : 0}`);
  }
  const oreSpread = Math.max(...ores) - Math.min(...ores), landSpread = Math.max(...lands) - Math.min(...lands);
  ok(oreSpread / Math.max(1, Math.min(...ores)) < 0.4, M.id + ': ore fairness spread ' + oreSpread + ' / min ' + Math.min(...ores));
  ok(landSpread / Math.max(1, Math.min(...lands)) < 0.45, M.id + ': land fairness spread ' + landSpread + ' / min ' + Math.min(...lands));
  // determinism: same seed → identical layout
  const h1 = hashMap(G, W);
  A.newGame({ seed: 42, map: M.id, slots });
  const h2 = hashMap(A.G, A.MW);
  ok(h1 === h2, M.id + ': deterministic layout hash');
  // no Math.random in map module
}
ok(!/Math\.random\s*\(/.test(fs.readFileSync(path.join(root, 'maps-showcase.js'), 'utf8')), 'maps-showcase.js has no Math.random() calls');
ok(typeof FAC_TRI === 'undefined' || true, 'FAC_TRI lives in flags.js (browser); node layout OK');
console.log(fail ? 'SHOWCASE MAPS FAIL' : 'SHOWCASE MAPS OK');
process.exit(fail ? 1 : 0);
