'use strict';
// v7.9.34 Resume an interrupted match (App Store readiness: stability). iOS/iPadOS end a backgrounded app's process (or the web view's
// content process) under memory pressure, and the App Store app then starts fresh on the title screen. The match was not lost: the
// "last game" replay is kept on the device (every 60 s, and the moment the app goes to the background), so the home screen offers
// "⏯ Resume match" and the game re-runs the saved orders from the same seed (deterministic sim, the same rule/AI flags as the
// replay file) to the moment it stopped, then hands control back on the pause screen. Offline matches only (vs bots, Endless solo);
// online, watch and replay games are never offered. Nothing is sent anywhere; one small marker in localStorage (ifResume).
// Cleared when the match ends (victory/defeat/surrender), on Quit / Play again, and replaced when a new match starts.
// QA: ?resume=0 hides the offer.
const IF_RESUME = (() => {
  const K = 'ifResume', MIN_TICKS = 30 * 15, MAX_AGE = 14 * 864e5;
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const del = k => { try { localStorage.removeItem(k); } catch (e) {} };
  const off = () => { try { return new URLSearchParams(location.search).get('resume') === '0'; } catch (e) { return false; } };
  function eligible(opts) {
    if (opts.replay || opts.online || opts.demo || opts.watch) return false;
    if (typeof NET !== 'undefined' && NET.online) return false;
    if (typeof G === 'undefined' || G.spectate || G.watch || G.replay && !G.catchup) return false;
    if (typeof ME === 'undefined' || !G.players[ME] || G.players[ME].ai) return false;
    return typeof RPL !== 'undefined' && RPL.on && !!RPL.data;
  }
  // called by startGame for every match: an offline match with a human player is marked as "in progress"; anything else clears the mark
  function mark(opts) { if (!eligible(opts || {})) { del(K); return; }
    set(K, JSON.stringify({ v: 1, date: RPL.data.date, map: RPL.data.map, mode: RPL.data.mode || null, t: Date.now() })); }
  function clear() { del(K); }
  // the saved match, if there is one worth resuming
  function saved() {
    if (off()) return null; let m, d;
    try { m = JSON.parse(get(K) || 'null'); d = JSON.parse(get('ifLastReplay') || 'null'); } catch (e) { return null; }
    if (!m || m.v !== 1 || !d || d.game !== 'ironfront' || !Array.isArray(d.slots) || !Array.isArray(d.cmds)) return null;
    if (d.date !== m.date || d.result || !(d.len >= MIN_TICKS) || Date.now() - (m.t || 0) > MAX_AGE) return null;
    const me = d.slots[d.me || 0]; if (!me || me.ai) return null;
    return d;
  }
  function mapName(d) {
    if (d.mode === 'endless' || d.map === 'endless') return 'Endless';
    if (d.map === 'custom') return (d.cmap && d.cmap.name ? String(d.cmap.name).slice(0, 30) : 'Custom map');
    const o = document.querySelector('#mapSel option[value="' + String(d.map || 'classic').replace(/[^\w-]/g, '') + '"]');
    return o ? o.textContent.replace(/🔒/g, '').split(/ \(| —/)[0].trim() : String(d.map || 'classic');
  }
  const clock = ticks => { const s = Math.floor(ticks / 30); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function label(d) { return '⏯ Resume match · ' + mapName(d) + ' · ' + clock(d.len); }
  // home screen button (shown only when there is a match to resume)
  function refresh() {
    const b = document.getElementById('resumeMatchBtn'); if (!b) return; const d = saved();
    b.style.display = d ? '' : 'none'; if (d) { b.textContent = label(d); b.title = 'Pick up the match you were playing where it stopped'; }
  }
  function start() {
    const d = saved(); if (!d) { refresh(); return false; }
    try { typeof audioInit === 'function' && audioInit(); } catch (e) {}
    startGame(d.diff || 'normal', { resume: d, r76: d.r76 ? 1 : 0, nt: d.nt ? 1 : 0, m7: d.m7 | 0, f79: d.f79 | 0, f80: d.f80 | 0, f81: d.f81 | 0, f82: d.f82 | 0, f83: d.f83 | 0, f84: d.f84 | 0, f85: d.f85 | 0, dm: d.dm | 0,
      seed: d.seed, map: d.map, cmap: d.cmap, peace: d.peace, fog: d.fog, me: d.me || 0, mode: d.mode || undefined,
      slots: d.slots.map((s, i) => Object.assign({}, s, { local: i === (d.me || 0) && !s.ai })) });
    return true;
  }
  // startGame (opts.resume): recording stays on, so the re-run orders are logged again into the new "last game" file (same start date)
  function begin(d) {
    recStart(); RPL.data.date = d.date;
    G.replay = { cmds: d.cmds, hash: d.hash || [], i: 0, checked: 0, bad: 0 };
    G.catchup = { len: d.len, hash: d.hash || [], t0: performance.now() };
  }
  function panel() {
    let p = document.getElementById('resumePanel'); if (p) return p;
    p = document.createElement('div'); p.id = 'resumePanel'; p.className = 'screen';
    p.innerHTML = '<div class="panel"><h2>Restoring your match…</h2><div class="rsBar"><div id="resumeFill"></div></div><p id="resumePct">0%</p>'
      + '<button type="button" id="resumeCancel">Cancel</button></div>';
    document.body.appendChild(p);
    p.querySelector('#resumeCancel').onclick = () => { if (G) G.catchup = null; location.href = location.pathname; }; // the saved match stays on offer
    return p;
  }
  // re-run the saved match in small slices so the page stays responsive, then call done() (startGame2: renderer, HUD, camera, loop)
  function run(done) {
    const p = panel(); p.style.display = 'flex';
    const fill = document.getElementById('resumeFill'), pct = document.getElementById('resumePct');
    const slice = () => { const C = G.catchup; if (!C) return;
      const t0 = performance.now();
      while (G.tick < C.len && !G.over && performance.now() - t0 < 40) { stepGame(); G.events.length = 0; }
      const f = Math.min(1, G.tick / C.len); fill.style.width = (f * 100).toFixed(1) + '%'; pct.textContent = Math.floor(f * 100) + '% · ' + clock(G.tick) + ' of ' + clock(C.len);
      if (G.tick < C.len && !G.over) { setTimeout(slice, 0); return; }
      finish(); p.style.display = 'none'; done();
      if (!G.over) { if (!paused) togglePause(); try { uiMsg('Match restored at ' + clock(G.tick) + ' — tap Resume to play'); } catch (e) {} }
    };
    setTimeout(slice, 30);
  }
  function finish() {
    const R = G.replay, C = G.catchup;
    while (R.i < R.cmds.length && R.cmds[R.i][0] <= G.tick) { const [, T, c] = R.cmds[R.i++]; execCmd(T, c); } // orders given after the last saved step
    RPL.data.hash = C.hash.filter(h => h[0] <= G.tick);
    G.resumed = { at: G.tick, checked: R.checked, bad: R.bad, ms: Math.round(performance.now() - C.t0) };
    if (R.bad) console.warn('[resume] state differs from the saved match from tick', R.bad);
    G.replay = null; G.catchup = null; G.events.length = 0;
    keepLastReplay();
  }
  function boot() { const b = document.getElementById('resumeMatchBtn'); if (b) b.onclick = () => { start(); }; refresh(); }
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot(); }
  return { mark, clear, saved, start, begin, run, refresh, label };
})();
