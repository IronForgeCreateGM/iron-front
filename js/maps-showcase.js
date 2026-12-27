'use strict';
// Showcase battle maps (v7.11): Port Bastion, Iron Ridge, Blackout Foundry.
// Modular generators kept out of sim.js so a parallel renderer overhaul can merge cleanly.
// Sim-only: uses mkRng / dsin / dcos / dhypot / idx / inb / MW / MH / G / ORE_MULT. Deterministic RNG only (no nondeterministic Math APIs).
const SHOWCASE_MAPS = ['portbastion', 'ironridge', 'blackout'];
const SHOWCASE_NAMES = { portbastion: 'Port Bastion', ironridge: 'Iron Ridge', blackout: 'Blackout Foundry' };
function isShowcaseMap(m) { return SHOWCASE_MAPS.indexOf(m) >= 0; }

function showcaseHelpers(R) {
  const N = MW * MH, M = MW / 2;
  const nz = (() => { const s = 7, w = Math.ceil(MW / s) + 2, g = []; for (let i = 0; i < w * w * 3; i++) g.push(R()); const sm = t => t * t * (3 - 2 * t);
    return (x, y, o) => { x /= s; y /= s; const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi), v = (a, b) => g[(o * w * w + b * w + a) % g.length];
      return (v(xi, yi) * (1 - fx) + v(xi + 1, yi) * fx) * (1 - fy) + (v(xi, yi + 1) * (1 - fx) + v(xi + 1, yi + 1) * fx) * fy; }; })();
  const each = (cx, cy, r, f) => { for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(MH - 1, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(MW - 1, cx + r); x++) { const d = dhypot(x + 0.5 - cx, y + 0.5 - cy); if (d <= r) f(idx(x, y), d, x, y); } };
  const fieldC = (cx, cy, r, rich) => each(cx, cy, r + 0.3, i => { G.map[i] = 0; G.forest[i] = 0; G.ore[i] = (rich ? 540 : 410) * ORE_MULT * (0.8 + 0.4 * R()); G.rich[i] = rich ? 1 : 0; G.ice[i] = 0; if (G.ford) G.ford[i] = 0; });
  const clearC = (cx, cy, r) => each(cx, cy, r, i => { G.map[i] = 0; G.forest[i] = 0; G.lava[i] = 0; });
  const rockC = (cx, cy, r) => each(cx, cy, r, i => { G.map[i] = 1; G.forest[i] = 0; G.ore[i] = 0; G.ice[i] = 0; });
  const waterC = (cx, cy, r) => each(cx, cy, r, i => { G.map[i] = 2; G.forest[i] = 0; G.ore[i] = 0; G.ice[i] = 0; G.lvl[i] = 0; });
  const path = (pts, r, f) => { for (let k = 0; k < pts.length - 1; k++) { const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], n = Math.ceil(dhypot(x1 - x0, y1 - y0) * 2); for (let j = 0; j <= n; j++) each(x0 + (x1 - x0) * j / n, y0 + (y1 - y0) * j / n, r, f); } };
  const flood = () => {
    const seen = new Uint8Array(N), st = [idx(Math.floor(G.starts[0][0]), Math.floor(G.starts[0][1]))]; seen[st[0]] = 1;
    while (st.length) { const c = st.pop(), x = c % MW, y = (c / MW) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue; const n = idx(nx, ny); if (!seen[n] && G.map[n] === 0) { seen[n] = 1; st.push(n); } } }
    for (let i = 0; i < N; i++) if (G.map[i] === 0 && !seen[i]) { G.map[i] = 1; G.ore[i] = 0; G.forest[i] = 0; G.ice[i] = 0; if (G.ford) G.ford[i] = 0; G.bridge[i] = 0; }
    return seen;
  };
  const finish = (name) => {
    for (const [sx, sy] of G.starts) clearC(sx, sy, 4.2);
    for (let i = 0; i < N; i++) { if (G.map[i] !== 0) G.forest[i] = 0; G.tier[i] = Math.round(G.lvl[i]); }
    for (let k = 1; k < G.starts.length; k++) {
      const [sx, sy] = G.starts[k], si = idx(Math.floor(sx), Math.floor(sy));
      if (G.map[si] !== 0) clearC(sx, sy, 3.5);
      const seen = flood();
      if (!seen[si]) path([[G.starts[0][0], G.starts[0][1]], [sx, sy]], 2.1, i => { G.map[i] = 0; G.forest[i] = 0; G.ice[i] = 0; G.bridge[i] = 0; if (G.ford) G.ford[i] = 0; });
    }
    flood();
    G.six = true; G.oreMax = Float32Array.from(G.ore); G.mapName = name;
  };
  return { N, M, nz, each, fieldC, clearC, rockC, waterC, path, finish };
}

// Port Bastion — coastal harbor: water channels, dock islands, causeways and shoreline choke points.
// 96×96, 8 seats on the outer piers. Showcase water surfaces / shoreline.
function genPortBastion(R) {
  const H = showcaseHelpers(R), { M, nz, each, fieldC, clearC, rockC, waterC, path, finish } = H;
  G.vents = []; G.sites = []; G.dkPos = []; G.monument = [M, M]; G.weather = null; G.ruins = null; G.crown = null;
  G.ford = new Uint8Array(MW * MH); G.theme = 'grass';
  const vent = (x, y) => { clearC(x + 0.5, y + 0.5, 1.6); G.vents.push([x, y]); };
  // base land with soft shoreline noise; rock border
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = idx(x, y), n = nz(x, y, 0), f = nz(x, y, 1), dx = x + 0.5 - M, dy = y + 0.5 - M, d = dhypot(dx, dy);
    G.elev[i] = n; G.map[i] = 0; G.forest[i] = f > 0.72 && n < 0.75 && d > 28 ? 1 : 0;
    if (x < 2 || y < 2 || x > MW - 3 || y > MH - 3) G.map[i] = 1;
  }
  // outer harbor ring + central basin
  waterC(M, M, 18.5);
  for (let a = 0; a < Math.PI * 2; a += 0.035) {
    const wob = 1.2 * dsin(a * 5 + 0.4);
    waterC(M + dcos(a) * (26 + wob), M + dsin(a) * (26 + wob), 3.4);
  }
  // four dock islands in the basin + a central bastion islet
  const islets = [[M - 8, M], [M + 8, M], [M, M - 8], [M, M + 8], [M, M]];
  for (const [ix, iy] of islets) { each(ix, iy, ix === M && iy === M ? 5.2 : 4.0, (i, d) => { G.map[i] = 0; G.forest[i] = 0; G.lvl[i] = Math.max(G.lvl[i], d < 2.5 ? 1 : Math.max(0, 1 - (d - 2.5) / 2)); }); }
  // causeways / bridges from shores to islets (choke points)
  const bridges = [
    [[M - 22, M], [M - 8, M]], [[M + 22, M], [M + 8, M]], [[M, M - 22], [M, M - 8]], [[M, M + 22], [M, M + 8]],
    [[M - 8, M], [M, M]], [[M + 8, M], [M, M]], [[M, M - 8], [M, M]], [[M, M + 8], [M, M]],
  ];
  for (const [a, b] of bridges) path([a, b], 1.35, i => { if (G.map[i] === 2) { G.map[i] = 0; G.bridge[i] = 1; } else { G.map[i] = 0; G.bridge[i] = G.bridge[i] || 0; } G.forest[i] = 0; });
  // shallow fords at NE / SW channel mouths (alternate routes)
  for (const [fx, fy] of [[M + 14, M - 14], [M - 14, M + 14]]) each(fx, fy, 3.2, i => { if (G.map[i] === 2) { G.map[i] = 0; G.ford[i] = 1; } });
  // coastal defense cliffs along outer channels (leave pier gaps for bases)
  for (let a = 0; a < Math.PI * 2; a += 0.05) {
    const gap = Math.abs(((a + Math.PI / 8) % (Math.PI / 4)) - Math.PI / 8) < 0.18; if (gap) continue;
    rockC(M + dcos(a) * 33.5, M + dsin(a) * 33.5, 1.1);
  }
  // 8 pier bases on the outer ring
  const bases = [];
  for (let k = 0; k < 8; k++) {
    const a = -Math.PI * 3 / 4 + k * Math.PI / 4, rim = 40.2, bx = M + dcos(a) * rim, by = M + dsin(a) * rim;
    bases.push([bx, by, a]);
    each(bx, by, 9.2, (i, d) => { G.map[i] = 0; G.forest[i] = 0; G.ore[i] = 0; G.bridge[i] = 0; G.ford[i] = 0; G.lvl[i] = Math.max(G.lvl[i], d < 6.5 ? 1 : Math.max(0, 1 - (d - 6.5) / 3)); });
    path([[bx, by], [M + dcos(a + Math.PI) * 28, M + dsin(a + Math.PI) * 28]], 2.1, i => { G.map[i] = 0; G.forest[i] = 0; G.bridge[i] = 0; });
    const a1 = a + Math.PI / 4; path([[bx, by], [M + dcos(a1) * rim, M + dsin(a1) * rim]], 2.0, i => { G.map[i] = 0; G.forest[i] = 0; });
    fieldC(bx + dcos(a) * 5.8, by + dsin(a) * 5.8, 1.9);
    fieldC(bx + dcos(a + 0.95) * 5.2, by + dsin(a + 0.95) * 5.2, 1.6);
    vent(Math.floor(bx + dcos(a - 0.75) * 4.5), Math.floor(by + dsin(a - 0.75) * 4.5));
    G.sites.push({ x: bx, y: by, k: 'main' });
    const ex = M + dcos(a + Math.PI / 8) * 31.2, ey = M + dsin(a + Math.PI / 8) * 31.2;
    clearC(ex, ey, 4.8); fieldC(ex, ey, 1.6); vent(Math.floor(ex + 1.5), Math.floor(ey)); G.sites.push({ x: ex, y: ey, k: 'nat' });
  }
  G.starts = bases.map(([x, y]) => [x, y]);
  // contested island ore + gas + derricks
  fieldC(M, M, 1.8, 1); fieldC(M - 8, M, 1.3, 1); fieldC(M + 8, M, 1.3, 1);
  vent(Math.floor(M - 3), Math.floor(M - 3)); vent(Math.floor(M + 3), Math.floor(M + 3));
  for (const [dx, dy] of [[-8, 0], [8, 0], [0, -8], [0, 8]]) G.dkPos.push([Math.floor(M + dx), Math.floor(M + dy)]);
  G.dkPos.push([Math.floor(M), Math.floor(M)]);
  G.crown = [M, M];
  finish('portbastion');
}

// Iron Ridge — alpine snow pass: snowfields, mountain corridors, frozen basins, flank routes.
// 96×96 frost theme. Distinct from Frostline Pass (hand-authored ring + ridge spine).
function genIronRidge(R) {
  const H = showcaseHelpers(R), { M, nz, each, fieldC, clearC, rockC, path, finish } = H;
  G.vents = []; G.sites = []; G.dkPos = []; G.monument = null; G.weather = null; G.ruins = [M, M]; G.crown = null; G.theme = 'frost';
  const vent = (x, y) => { clearC(x + 0.5, y + 0.5, 1.6); G.vents.push([x, y]); };
  // snowfield base
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = idx(x, y), n = nz(x, y, 0), f = nz(x, y, 1);
    G.elev[i] = n; G.map[i] = n > 0.84 ? 1 : 0; G.forest[i] = f > 0.78 && n < 0.8 ? 1 : 0;
    if (x < 2 || y < 2 || x > MW - 3 || y > MH - 3) G.map[i] = 1;
  }
  // diagonal mountain spine (NW→SE) with two pass gaps
  for (let s = -55; s <= 55; s += 0.55) {
    const cx = M + s * 0.72, cy = M + s * 0.72;
    const gap = Math.abs(s - 18) < 5 || Math.abs(s + 22) < 5; if (gap) continue;
    rockC(cx + 1.2, cy - 1.2, 2.6); rockC(cx - 1.2, cy + 1.2, 2.6);
  }
  // secondary ridge (NE→SW) with flank corridor
  for (let s = -40; s <= 40; s += 0.7) {
    const cx = M + s * 0.7, cy = M - s * 0.7;
    const gap = Math.abs(s) < 7 || Math.abs(s - 22) < 4; if (gap) continue;
    rockC(cx, cy, 2.1);
  }
  // frozen river basins (walkable ice) along the main pass
  const lakes = [[M - 6, M + 6, 7.5], [M + 10, M - 4, 6.2], [M - 16, M - 12, 5.0], [M + 18, M + 14, 5.2]];
  for (const [lx, ly, rr] of lakes) each(lx, ly, rr, (i, d) => { G.map[i] = 0; G.ice[i] = 1; G.forest[i] = 0; G.ore[i] = 0; G.lvl[i] = 0; });
  // icy bridges across thin rock necks
  path([[M - 2, M + 2], [M + 4, M - 2]], 1.5, i => { G.map[i] = 0; G.ice[i] = 1; G.bridge[i] = 1; G.forest[i] = 0; });
  path([[M + 2, M + 10], [M - 8, M + 2]], 1.4, i => { G.map[i] = 0; G.ice[i] = 1; G.bridge[i] = 1; G.forest[i] = 0; });
  // ruined ridge outpost at the crossroads
  each(M, M, 5.5, (i, d) => { G.map[i] = 0; G.ice[i] = d > 3.2 ? 1 : 0; G.forest[i] = 0; G.lvl[i] = Math.max(G.lvl[i], d < 3 ? 1 : Math.max(0, 1 - (d - 3) / 2.5)); });
  for (const [rx, ry] of [[M - 2, M - 2], [M + 2, M + 1], [M - 1, M + 2]]) rockC(rx, ry, 0.7);
  // 8 alpine bases (equal rim so every seat gets the same ore footprint)
  const bases = [];
  for (let k = 0; k < 8; k++) {
    const a = -Math.PI * 3 / 4 + k * Math.PI / 4, rim = 40.5, bx = M + dcos(a) * rim, by = M + dsin(a) * rim;
    bases.push([bx, by, a]);
    each(bx, by, 9.0, (i, d) => { G.map[i] = 0; G.forest[i] = 0; G.ore[i] = 0; G.ice[i] = 0; G.bridge[i] = 0; G.lvl[i] = Math.max(G.lvl[i], d < 6.8 ? 1 : Math.max(0, 1 - (d - 6.8) / 3)); });
    for (let t = 0; t < Math.PI * 2; t += 0.08) {
      const da = Math.abs(((t - (a + Math.PI) + Math.PI * 3) % (Math.PI * 2)) - Math.PI), db = Math.abs(((t - (a + Math.PI / 2) + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (da < 0.35 || db < 0.28) continue; rockC(bx + dcos(t) * 8.4, by + dsin(t) * 8.4, 0.75);
    }
    path([[bx, by], [M + dcos(a + Math.PI) * 8, M + dsin(a + Math.PI) * 8]], 2.0, i => { G.map[i] = 0; G.forest[i] = 0; G.ice[i] = 0; });
    path([[bx, by], [M + dcos(a + Math.PI / 4) * rim, M + dsin(a + Math.PI / 4) * rim]], 1.9, i => { G.map[i] = 0; G.forest[i] = 0; });
    fieldC(bx + dcos(a) * 5.6, by + dsin(a) * 5.6, 1.85);
    fieldC(bx + dcos(a + 0.95) * 5.1, by + dsin(a + 0.95) * 5.1, 1.55);
    vent(Math.floor(bx + dcos(a - 0.75) * 4.4), Math.floor(by + dsin(a - 0.75) * 4.4));
    G.sites.push({ x: bx, y: by, k: 'main' });
    const ex = M + dcos(a + Math.PI / 8) * 29.5, ey = M + dsin(a + Math.PI / 8) * 29.5;
    clearC(ex, ey, 4.5); fieldC(ex, ey, 1.55); vent(Math.floor(ex + 1.2), Math.floor(ey)); G.sites.push({ x: ex, y: ey, k: 'nat' });
  }
  G.starts = bases.map(([x, y]) => [x, y]);
  // mid resources on the frozen crossroads
  fieldC(M - 3, M + 3, 1.6, 1); fieldC(M + 4, M - 2, 1.4, 1);
  vent(Math.floor(M - 5), Math.floor(M)); vent(Math.floor(M + 5), Math.floor(M));
  G.dkPos.push([Math.floor(M - 4), Math.floor(M + 4)], [Math.floor(M + 5), Math.floor(M - 3)], [Math.floor(M), Math.floor(M - 6)], [Math.floor(M), Math.floor(M + 6)]);
  finish('ironridge');
}

// Blackout Foundry — night industrial city: urban grid, power hubs, rail/road lanes, glowing lamps.
// 96×96 mech theme. Night is a render hint (G.nightMap); sim stays deterministic.
function genBlackoutFoundry(R) {
  const H = showcaseHelpers(R), { M, nz, each, fieldC, clearC, rockC, waterC, path, finish } = H;
  G.vents = []; G.sites = []; G.dkPos = []; G.monument = [M, M]; G.weather = null; G.ruins = null; G.crown = [M, M];
  G.theme = 'mech'; G.nightMap = 1; G.lamps = []; G.ford = new Uint8Array(MW * MH);
  const vent = (x, y) => { clearC(x + 0.5, y + 0.5, 1.6); G.vents.push([x, y]); };
  // industrial yard floor
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = idx(x, y), n = nz(x, y, 0);
    G.elev[i] = n * 0.55; G.map[i] = 0; G.forest[i] = 0;
    if (x < 2 || y < 2 || x > MW - 3 || y > MH - 3) G.map[i] = 1;
  }
  // city block grid (rock "buildings") with road corridors every 8 tiles
  const cell = 8, road = 2;
  for (let by = 4; by < MH - 4; by += cell) for (let bx = 4; bx < MW - 4; bx += cell) {
    const openHub = dhypot(bx + cell / 2 - M, by + cell / 2 - M) < 11;
    if (openHub) continue;
    for (let y = by + road; y < by + cell - road && y < MH - 3; y++) for (let x = bx + road; x < bx + cell - road && x < MW - 3; x++) {
      // leave a small alley inside big blocks
      if ((x - bx) === 4 || (y - by) === 4) continue;
      const i = idx(x, y); G.map[i] = 1; G.ore[i] = 0;
    }
  }
  // 8 district bases first (roads carved before canals so paths do not erase the water grid)
  const bases = [];
  for (let k = 0; k < 8; k++) {
    const a = -Math.PI * 3 / 4 + k * Math.PI / 4, rim = 39.5, bx = M + dcos(a) * rim, by = M + dsin(a) * rim;
    bases.push([bx, by, a]);
    each(bx, by, 8.8, (i, d) => { G.map[i] = 0; G.forest[i] = 0; G.ore[i] = 0; G.bridge[i] = 0; G.lvl[i] = Math.max(G.lvl[i], d < 6.2 ? 1 : Math.max(0, 1 - (d - 6.2) / 3)); });
    path([[bx, by], [M + dcos(a + Math.PI) * 14, M + dsin(a + Math.PI) * 14]], 2.2, i => { G.map[i] = 0; G.forest[i] = 0; });
    path([[bx, by], [M + dcos(a + Math.PI / 4) * rim, M + dsin(a + Math.PI / 4) * rim]], 2.0, i => { G.map[i] = 0; G.forest[i] = 0; });
    fieldC(bx + dcos(a) * 5.4, by + dsin(a) * 5.4, 1.85);
    fieldC(bx + dcos(a + 0.95) * 5.0, by + dsin(a + 0.95) * 5.0, 1.55);
    vent(Math.floor(bx + dcos(a - 0.75) * 4.3), Math.floor(by + dsin(a - 0.75) * 4.3));
    G.sites.push({ x: bx, y: by, k: 'main' });
    const ex = M + dcos(a + Math.PI / 8) * 28.5, ey = M + dsin(a + Math.PI / 8) * 28.5;
    clearC(ex, ey, 4.2); fieldC(ex, ey, 1.5); vent(Math.floor(ex + 1), Math.floor(ey)); G.sites.push({ x: ex, y: ey, k: 'nat' });
  }
  G.starts = bases.map(([x, y]) => [x, y]);
  // canal / rail trench (applied after roads) + bridges at avenue crossings
  for (let x = 3; x < MW - 3; x++) for (let y = M - 1; y <= M + 1; y++) {
    const i = idx(x, y), nearBase = G.starts.some(([sx, sy]) => dhypot(sx - x, sy - y) < 9);
    if (!nearBase) { G.map[i] = 2; G.forest[i] = 0; G.ore[i] = 0; G.lvl[i] = 0; }
  }
  for (let y = 3; y < MH - 3; y++) for (let x = M - 1; x <= M + 1; x++) {
    const i = idx(x, y), nearBase = G.starts.some(([sx, sy]) => dhypot(sx - x, sy - y) < 9);
    if (!nearBase) { G.map[i] = 2; G.forest[i] = 0; G.ore[i] = 0; G.lvl[i] = 0; }
  }
  for (const bx of [16, 32, 48, 64, 80]) for (let x = bx - 1; x <= bx + 1; x++) for (let y = M - 1; y <= M + 1; y++) { const i = idx(x, y); G.map[i] = 0; G.bridge[i] = 1; G.ore[i] = 0; }
  for (const by of [16, 32, 48, 64, 80]) for (let y = by - 1; y <= by + 1; y++) for (let x = M - 1; x <= M + 1; x++) { const i = idx(x, y); G.map[i] = 0; G.bridge[i] = 1; G.ore[i] = 0; }
  // central power plaza (keeps land over the canal cross)
  each(M, M, 11, (i, d) => { G.map[i] = 0; G.bridge[i] = 0; G.forest[i] = 0; G.lvl[i] = Math.max(G.lvl[i], d < 6 ? 1 : Math.max(0, 1 - (d - 6) / 5)); });
  for (let a = 0; a < Math.PI * 2; a += 0.08) {
    let gate = false; for (let k = 0; k < 4; k++) { const ga = k * Math.PI / 2; let da = Math.abs(((a - ga + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (da < 0.3) gate = true; }
    if (!gate) rockC(M + dcos(a) * 10.5, M + dsin(a) * 10.5, 0.9);
  }
  // power hub resources + derricks
  fieldC(M, M, 2.0, 1); fieldC(M - 5, M + 4, 1.35, 1); fieldC(M + 5, M - 4, 1.35, 1);
  vent(Math.floor(M - 6), Math.floor(M - 2)); vent(Math.floor(M + 6), Math.floor(M + 2));
  vent(Math.floor(M - 2), Math.floor(M + 6)); vent(Math.floor(M + 2), Math.floor(M - 6));
  for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) G.dkPos.push([Math.floor(M + dx), Math.floor(M + dy)]);
  // streetlamps along major avenues (render-only positions; sim ignores)
  for (let x = 8; x <= 88; x += 8) { G.lamps.push([x + 0.5, M - 3.5], [x + 0.5, M + 3.5]); }
  for (let y = 8; y <= 88; y += 8) { G.lamps.push([M - 3.5, y + 0.5], [M + 3.5, y + 0.5]); }
  for (const [bx, by] of G.starts) G.lamps.push([bx + 3, by], [bx - 3, by], [bx, by + 3], [bx, by - 3]);
  finish('blackout');
}

function genShowcaseMap(name, R) {
  if (name === 'portbastion') { genPortBastion(R); return true; }
  if (name === 'ironridge') { genIronRidge(R); return true; }
  if (name === 'blackout') { genBlackoutFoundry(R); return true; }
  return false;
}
