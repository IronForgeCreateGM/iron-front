'use strict';
// ===== v7.10.0 "one more game": career file, richer end screen, Rematch, Quick Battle, Daily Operation =====
// Everything lives in this browser / app only (localStorage ifCareer, no account, nothing is sent). Watching, replays and test scenes never count.
const CAREER = (() => {
  const K = 'ifCareer', RM = 'ifRematch', get = (s, k) => { try { return JSON.parse(s.getItem(k) || 'null'); } catch (e) { return null; } }, put = (s, k, v) => { try { s.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const num = (v, d) => typeof v === 'number' && isFinite(v) && v >= 0 ? v : d || 0;
  const RANKS = ['Recruit', 'Private', 'Corporal', 'Sergeant', 'Lieutenant', 'Captain', 'Major', 'Colonel', 'Brigadier', 'General', 'Iron Marshal'], NEED = [0, 150, 400, 800, 1400, 2200, 3300, 4800, 6800, 9500, 13000];
  const DF = { easy: ['Easy', 0.6], normal: ['Medium', 1], hard: ['Hard', 1.7], chief: ['Hard', 1.7], si: ['Hard', 1.7], si2: ['Hard', 1.7], brutal: ['Brutal', 2.1], h_turtle: ['Hard', 1.5] }, LV = ['easy', 'normal', 'si'];
  const MAPS = ['classic', 'frost', 'volcano', 'razorwheel', 'portbastion', 'ironridge', 'blackout'], MN = { classic: 'Iron Crossroads', frost: 'Frostline Pass', volcano: 'Volcano Crown', razorwheel: 'Razorwheel', portbastion: 'Port Bastion', ironridge: 'Iron Ridge', blackout: 'Blackout Foundry' };
  function data() { const d = get(localStorage, K) || {}; return { v: 1, xp: num(d.xp), games: num(d.games), wins: num(d.wins), streak: num(d.streak), best: num(d.best), fac: d.fac && typeof d.fac === 'object' ? d.fac : {}, medals: d.medals && typeof d.medals === 'object' ? d.medals : {}, lv: Math.min(2, num(d.lv)), daily: typeof d.daily === 'string' ? d.daily : '', dstreak: num(d.dstreak) }; }
  const rankOf = xp => { let i = 0; while (i < NEED.length - 1 && xp >= NEED[i + 1]) i++; return i; };
  const okMap = m => typeof unlockMapOk !== 'function' || unlockMapOk(m), okFac = f => typeof unlockFacOk !== 'function' || unlockFacOk(f, true);

  // ---- result of a finished match (once per match) ----
  const foes = () => G.players.filter(P => foe(P.team, ME) && !P.horde);
  function counts() { return !(G.watch || G.replay || G.spectate || !G.players[ME] || G.players[ME].ai || G.time < 60); }
  function grade(P, win) { const r = P.stats.dv / Math.max(500, P.stats.lv); let s = (win ? 45 : 10) + Math.min(35, r * 14) + Math.min(12, P.stats.kills / 6) + Math.min(8, CB.medals.length * 2); return s >= 88 ? 'S' : s >= 74 ? 'A' : s >= 58 ? 'B' : s >= 38 ? 'C' : 'D'; }
  function finish() {
    if (G.career || !counts()) return G.career || null; const P = G.players[ME], d = data(), win = G.over === 'victory', L = foes(), top = L.reduce((a, Q) => Math.max(a, (DF[Q.diff] || DF.normal)[1]), 0) || 1, before = rankOf(d.xp);
    const md = {}; for (const k of CB.medals) { md[k] = (md[k] || 0) + 1; d.medals[k] = num(d.medals[k]) + 1; }
    const campBonus = G.camp && win ? ({ gold: 80, silver: 50, bronze: 30 }[G.camp.medal] || 40) : 0;
    const mins = Math.min(30, G.time / 60), xp = Math.round((G.end ? 12 * G.end.wave + 10 : (win ? 110 : 35) * top * (1 + 0.15 * Math.max(0, L.length - 1)) + mins * 3) + CB.medals.length * 8 + campBonus);
    d.xp += xp; d.games++; if (!G.end) { if (win) { d.wins++; d.streak++; d.best = Math.max(d.best, d.streak); } else d.streak = 0; const f = d.fac[P.fac] || (d.fac[P.fac] = { g: 0, w: 0 }); f.g = num(f.g) + 1; f.w = num(f.w) + (win ? 1 : 0);
      if (win) { const i = top >= 1.7 ? 2 : top >= 1 ? 1 : 0; d.lv = Math.max(d.lv, Math.min(2, i + 1)); } }
    const dy = G.opts.daily; let daily = false; if (dy && win && d.daily !== dy) { d.dstreak = d.daily && dayN(dy) - dayN(d.daily) === 1 ? d.dstreak + 1 : 1; d.daily = dy; d.xp += 100; daily = true; }
    put(localStorage, K, d); return G.career = { xp, d, win, before, after: rankOf(d.xp), md, gr: grade(P, win), daily }; }

  // ---- end screen ----
  const card = (n, l) => `<div><b>${n}</b><span>${l}</span></div>`;
  function endHTML() {
    const P = G.players[ME]; if (!P || G.watch) return ''; const r = finish(), S = P.stats, M = P.mvp; let h = '';
    if (!G.end) h += `<div class="eTop">${r && !G.end ? `<div class="eGr g${r.gr}" title="Overall grade">${r.gr}</div>` : ''}<div class="runStats">${card($k(S.dv), 'destroyed')}${card($k(S.lv), 'lost')}${card((S.dv / Math.max(1, S.lv)).toFixed(1) + '×', 'trade')}${card(S.kills, 'kills')}${G.f84 ? card(S.pw, 'powers') : ''}</div></div>`;
    if (M) h += `<div class="eMvp"><img src="${icon(M.t)}" alt=""><div><small>UNIT OF THE MATCH</small><b>${UT[M.t].n}${M.vet ? ' · ' + VET.n[M.vet] : ''}</b><span>${M.k} kill${M.k === 1 ? '' : 's'} worth ${$k(M.xp)}</span></div></div>`;
    if (r) { const md = Object.keys(r.md); if (md.length) h += `<div class="eMed">${md.map(k => `<span title="${MEDALS[k][1]}">${MEDALS[k][0]} ${MEDALS[k][1]}${r.md[k] > 1 ? ' ×' + r.md[k] : ''}</span>`).join('')}</div>`;
      const i = r.after, lo = NEED[i], hi = NEED[i + 1] || lo, pc = hi > lo ? Math.min(100, 100 * (r.d.xp - lo) / (hi - lo)) : 100;
      h += `<div class="eCar">${r.after > r.before ? `<div class="newBest">★ PROMOTED: ${RANKS[i].toUpperCase()} ★</div>` : ''}<div class="eRow"><b>${RANKS[i]}</b><span>+${r.xp} XP${r.daily ? ' +100 daily bonus' : ''}${r.d.streak > 1 ? ` · 🔥 ${r.d.streak} wins in a row` : ''}</span><span>${i < NEED.length - 1 ? `${Math.round(r.d.xp)} / ${hi}` : 'top rank'}</span></div><div class="eBar"><i style="width:${pc.toFixed(0)}%"></i></div></div>`; }
    return h; }
  function endButtons() { const a = document.getElementById('rematchBtn'), b = document.getElementById('nextBtn'); if (!a || !b) return; const off = G.watch || G.replay || NET.online || NET.offline || !remembered(); a.style.display = off ? 'none' : ''; b.style.display = 'none'; if (off) return; const r = G.career, L = foes(), top = L.length ? L.map(Q => DF[Q.diff] ? DF[Q.diff][0] : 'Medium') : [];
    if (r && !G.end && L.length) { const cur = top.includes('Hard') ? 2 : top.includes('Medium') ? 1 : 0, to = r.win ? cur + 1 : cur - 1; if (to >= 0 && to < 3) { b.style.display = ''; b.textContent = r.win ? `▲ Next challenge: ${['Easy', 'Medium', 'Hard'][to]}` : `▼ Try ${['Easy', 'Medium', 'Hard'][to]}`; b.onclick = () => go(o => { o.rows = o.rows.map(x => x[0] === 'off' || x[0] === 'human' || x[0] === 'remote' || teamIdx(x[1]) === G.players[ME].ally ? x : [LV[to], ...x.slice(1)]); }); } }
    a.onclick = () => go(); }

  // ---- rematch: the lobby rows are kept, so Random factions roll again and the map gets a fresh seed; the page reloads into the match ----
  let last = null; const remembered = () => { if (!last && !NET.online && !G.replay && G.opts.slots) { const S = G.opts.slots.filter(s => !s.horde), n = Math.max(8, ...S.map(s => (s.row || 0) + 1)), rows = Array.from({ length: n }, (_, i) => ['off', 'ABCDEFGH'[i % 8]]); // started without the lobby (resumed match, link): rebuild the rows from the match
      S.forEach((s, i) => { rows[s.row != null ? s.row : i] = [!s.ai ? 'human' : s.diff === 'si2' ? 'si' : s.diff, 'ABCDEFGH'[s.ally] || 'A', s.fac, s.color || 'auto']; }); remember(rows, { map: G.opts.map || 'classic', peace: G.opts.peace, fog: G.opts.fog, mode: G.opts.mode, cmap: G.opts.cmap }); } return last; }; function remember(rows, o, daily) { last = { rows: rows.map(r => r.slice(0, 4)), o: { map: o.map, peace: o.peace, fog: o.fog, mode: o.mode, cmap: o.cmap }, daily: daily || undefined }; }
  function go(change) { const o = JSON.parse(JSON.stringify(last)); delete o.daily; if (change) change(o); keepLastReplay(); if (typeof IF_RESUME !== 'undefined') IF_RESUME.clear(); try { sessionStorage.setItem(RM, JSON.stringify(o)); } catch (e) { location.href = location.pathname; return; } location.href = location.pathname; }
  function pending() { const o = get(sessionStorage, RM); return o && Array.isArray(o.rows) && o.o ? o : null; }
  function launch(o, seed) { const map = o.o.map || 'classic'; remember(o.rows, o.o, o.daily); startGame('normal', Object.assign({}, o.o, { slots: buildSlots(o.rows, null, map), seed, daily: o.daily })); }
  function boot() { const o = pending(); if (o) { try { sessionStorage.removeItem(RM); } catch (e) {} if (okMap(o.o.map || 'classic')) { launch(o); return; } } home(); }

  // ---- home screen: one tap to play ----
  const pick = a => a[(Math.random() * a.length) | 0];
  function quick() { const d = data(), lv = d.games ? Math.min(d.lv, 2) : 0, maps = MAPS.filter(m => m !== 'razorwheel' && okMap(m)); return { lv, map: d.games < 2 ? 'classic' : pick(maps.length ? maps : ['classic']) }; }
  const dayStr = () => { const t = new Date(); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); }, dayN = s => Math.round(Date.parse(s + 'T00:00:00Z') / 864e5);
  function dailyOp() { const day = dayStr(), R = mkRng(dayN(day) * 7919 + 13), facs = FAC_KEYS.filter(okFac), maps = MAPS.filter(okMap); for (let i = 0; i < 5; i++) R(); const map = maps[(R() * maps.length) | 0] || 'classic', fac = facs[(R() * facs.length) | 0] || 'usa', ef = FAC_KEYS[(R() * FAC_KEYS.length) | 0], kind = (R() * 3) | 0;
    const rows = map === 'razorwheel' ? ['human', 'normal', 'normal', 'easy', 'normal', 'easy'].map((t, i) => [t, 'ABCDEF'[i], i ? 'rand' : fac]) : kind === 0 ? [['human', 'A', fac], ['si', 'B', ef]] : kind === 1 ? [['human', 'A', fac], ['normal', 'B', ef], ['off', 'A'], ['normal', 'B', 'rand']] : [['human', 'A', fac], ['si', 'B', ef], ['normal', 'A', 'rand'], ['normal', 'B', 'rand']];
    return { day, map, fac, rows, seed: 1 + ((R() * 1e9) | 0), txt: `${FACTIONS[fac].flag} ${MN[map]} · ${map === 'razorwheel' ? '6-way free-for-all' : ['vs Hard', 'vs 2 Medium', '2v2 with an ally'][kind]}` }; }
  function home() {
    const q = document.getElementById('quickBtn'), dl = document.getElementById('dailyBtn'), c = document.getElementById('homeCareer'); if (!q || !dl || !c) return; const d = data(), i = rankOf(d.xp), Q = quick(), D = dailyOp(), done = d.daily === D.day;
    q.innerHTML = `⚡ Quick Battle<small>vs ${['Easy', 'Medium', 'Hard'][Q.lv]} · ${MN[Q.map]}</small>`; q.onclick = () => { audioInit(); const f = okFac(MENU.fac) ? MENU.fac : 'usa', fv = Object.keys(d.fac).filter(okFac).sort((a, b) => num(d.fac[b].g) - num(d.fac[a].g))[0]; launch({ rows: [['human', 'A', fv || f], [LV[Q.lv], 'B', 'rand']], o: { map: Q.map, peace: 180, fog: true } }); };
    dl.innerHTML = `📅 Daily Operation${done ? ' ✓' : ''}<small>${D.txt}${done ? ` · done${d.dstreak > 1 ? `, ${d.dstreak} days in a row` : ''}` : ' · +100 XP'}</small>`; dl.onclick = () => { audioInit(); launch({ rows: D.rows, o: { map: D.map, peace: 180, fog: true }, daily: D.day }, D.seed); };
    const hi = NEED[i + 1]; c.innerHTML = d.games ? `<b>${RANKS[i]}</b><div class="eBar"><i style="width:${hi ? Math.round(100 * (d.xp - NEED[i]) / (hi - NEED[i])) : 100}%"></i></div><span>${d.wins} win${d.wins === 1 ? '' : 's'} · ${d.games} played${d.streak > 1 ? ` · 🔥 ${d.streak} in a row` : ''}</span>` : ''; c.style.display = d.games ? '' : 'none'; }
  if (typeof window !== 'undefined') window.addEventListener('load', () => setTimeout(boot, 0));
  return { data, finish, endHTML, endButtons, remember, remembered, pending, dailyOp, home, rankOf, RANKS, NEED, launch };
})();
