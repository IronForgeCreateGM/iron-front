'use strict';
// ===== v7.11.0 Operation Iron Front — 5-mission tactical mini-campaign =====
// Progress and medals live in localStorage (ifCampaign). Mission rules are deterministic
// (seeded RNG + fixed thresholds). No bot resource/damage cheats.
const CAMP = (() => {
  const K = 'ifCampaign';
  const get = () => { try { return JSON.parse(localStorage.getItem(K) || 'null') || {}; } catch (e) { return {}; } };
  const put = d => { try { localStorage.setItem(K, JSON.stringify(d)); } catch (e) {} };
  const num = (v, d) => typeof v === 'number' && isFinite(v) && v >= 0 ? v : d || 0;
  const data = () => { const d = get(); return { v: 1, medals: d.medals && typeof d.medals === 'object' ? d.medals : {}, unlocked: Math.max(1, Math.min(5, num(d.unlocked, 1) || 1)) }; };
  const medalRank = m => ({ bronze: 1, silver: 2, gold: 3 }[m] || 0);
  const bestOf = (a, b) => medalRank(a) >= medalRank(b) ? a : b;

  // ----- mission catalogue -----
  // brief: two short lines. win/loss evaluated by campaignStep (sim tick).
  // medals: time thresholds in seconds (gold / silver); bronze = any win.
  const MISSIONS = [
    { id: 'beachhead', n: 1, title: 'Beachhead', map: 'classic', seed: 7101, peace: 90, fog: true,
      fac: 'usa', rows: [['human', 'A', 'usa'], ['easy', 'B', 'rus']],
      brief: ['Secure the eastern ore basin and hold it under probing raids.', 'Raise an armored spearhead of four tanks before the line collapses.'],
      win: 'Hold the marked ore basin for 90 s with 4+ tanks, or wipe the enemy.',
      loss: 'Lose your Command Yard and all production.',
      medals: { gold: 480, silver: 720 },
      obj: { kind: 'holdBasin', hold: 90, tanks: 4, site: 'nat' } },
    { id: 'siege', n: 2, title: 'Siege Breaker', map: 'frost', seed: 7102, peace: 120, fog: true,
      fac: 'ger', rows: [['human', 'A', 'ger'], ['h_turtle', 'B', 'fra']],
      brief: ['Fortified walls and guns block the pass. Soften them with artillery and powers.', 'Then commit infantry and armor together — not a trickle.'],
      win: 'Destroy the enemy Command Yard.',
      loss: 'Lose your Command Yard and all production.',
      medals: { gold: 600, silver: 900 },
      obj: { kind: 'killHq' } },
    { id: 'skyshield', n: 3, title: 'Sky Shield', map: 'volcano', seed: 7103, peace: 60, fog: true,
      fac: 'jpn', rows: [['human', 'A', 'jpn'], ['si2', 'B', 'usa']],
      brief: ['Enemy air-ground assaults hammer the refineries. Stack Flak and interceptors.', 'Keep two refineries alive for 8 minutes, or break their Air Command.'],
      win: 'Hold 2+ refineries for 480 s, or destroy every enemy airfield and their HQ.',
      loss: 'Drop below 2 refineries before the timer, or get wiped.',
      medals: { gold: 480, silver: 600 },
      obj: { kind: 'skyShield', hold: 480, refs: 2 } },
    { id: 'pincer', n: 4, title: 'Iron Pincer', map: 'classic', seed: 7104, peace: 150, fog: true,
      fac: 'bra', rows: [['human', 'A', 'bra'], ['si2', 'B', 'rus'], ['normal', 'C', 'chn']],
      brief: ['Two rival commanders strike from opposite flanks. Do not fight both at once.', 'Pick one, finish him, then turn on the other.'],
      win: 'Be the last alliance standing.',
      loss: 'Lose your Command Yard and all production.',
      medals: { gold: 720, silver: 1080 },
      obj: { kind: 'ffa' } },
    { id: 'capital', n: 5, title: 'Capital Strike', map: 'volcano', seed: 7105, peace: 90, fog: true,
      fac: 'rus', rows: [['human', 'A', 'rus'], ['brutal', 'B', 'chn']],
      brief: ['Full-scale late war: heavy armor, silos, and multi-front pressure.', 'Crack the fortified capital HQ. Superweapons are fair game for both sides.'],
      win: 'Destroy the enemy Command Yard.',
      loss: 'Lose your Command Yard and all production.',
      medals: { gold: 900, silver: 1260 },
      obj: { kind: 'killHq', fortify: 1 } },
  ];
  const byId = id => MISSIONS.find(m => m.id === id) || null;

  // ----- progress -----
  function unlockNext(n) { const d = data(); d.unlocked = Math.max(d.unlocked, Math.min(5, n + 1)); put(d); return d; }
  function saveMedal(id, medal) {
    const d = data(); const cur = d.medals[id]; d.medals[id] = bestOf(cur, medal);
    const m = byId(id); if (m) d.unlocked = Math.max(d.unlocked, Math.min(5, m.n + 1));
    put(d); return d;
  }
  function grade(m, t) { if (t <= m.medals.gold) return 'gold'; if (t <= m.medals.silver) return 'silver'; return 'bronze'; }
  function progressHTML() {
    const d = data(); return MISSIONS.map(m => {
      const md = d.medals[m.id], lock = m.n > d.unlocked;
      const ic = md === 'gold' ? '🥇' : md === 'silver' ? '🥈' : md === 'bronze' ? '🥉' : lock ? '🔒' : '○';
      return `<button type="button" class="campCard${lock ? ' lock' : ''}${md ? ' done' : ''}" data-id="${m.id}" ${lock ? 'disabled' : ''}><span class="cm">${ic}</span><b>${m.n}. ${m.title}</b><small>${lock ? 'Locked' : md ? md.toUpperCase() : 'Ready'}</small></button>`;
    }).join('');
  }

  // ----- launch -----
  function slotsOf(m) {
    return buildSlots(m.rows.map(r => r.slice()), null, m.map);
  }
  function launch(id) {
    const m = byId(id); if (!m) return;
    const d = data(); if (m.n > d.unlocked) return;
    audioInit && audioInit();
    startGame('normal', { map: m.map, seed: m.seed, peace: m.peace, fog: m.fog !== false, slots: slotsOf(m), campaign: m.id, f85: 1 });
  }

  // ----- sim hooks -----
  function basinSite() {
    if (!G.sites || !G.sites.length) return null;
    const me = G.players[ME], st = G.starts[me.start];
    const pool = G.sites.filter(s => s.k === 'nat' || s.k === 'mid');
    const list = pool.length ? pool : G.sites;
    return list.slice().sort((a, b) => dhypot(a.x - st[0], a.y - st[1]) - dhypot(b.x - st[0], b.y - st[1]) || a.x - b.x)[0];
  }
  function fortifyEnemy() {
    // Scenario setup only (not an ongoing cheat): place a modest defensive ring at the enemy HQ.
    const foeP = G.players.find(P => foe(P.team, ME) && !P.horde); if (!foeP) return;
    const hq = G.ents.find(e => e.team === foeP.team && e.t === 'hq'); if (!hq) return;
    const put = (t, dx, dy) => { const x = hq.tx + dx, y = hq.ty + dy; if (canPlace(t, foeP.team, x, y)) addB(t, foeP.team, x, y, true); };
    put('turret', 4, 0); put('turret', -4, 0); put('turret', 0, 4); put('aagun', 3, 3); put('aagun', -3, -3);
    put('power', 5, 2); put('power', -5, -2);
    if (avail(foeP.team, 'wall')) { put('wall', 2, 5); put('wall', 3, 5); put('wall', 4, 5); }
  }
  function init() {
    const id = G.opts && G.opts.campaign; if (!id) { G.camp = null; return; }
    const m = byId(id); if (!m) { G.camp = null; return; }
    G.camp = { id: m.id, title: m.title, n: m.n, obj: Object.assign({}, m.obj), brief: m.brief.slice(), winTxt: m.win, lossTxt: m.loss,
      medals: m.medals, holdT: 0, skyT: 0, done: false, medal: null, site: null, announced: 0 };
    if (m.obj.kind === 'holdBasin') G.camp.site = basinSite();
    if (m.obj.fortify) fortifyEnemy();
    G.events.push({ e: 'campInit', id: m.id });
  }
  function finish(win) {
    const C = G.camp; if (!C || C.done || G.over) return;
    C.done = true;
    if (win) { C.medal = grade(C, G.time); saveMedal(C.id, C.medal); G.over = 'victory'; G.winAlly = G.players[ME].ally; }
    else { G.over = 'defeat'; }
    G.events.push({ e: 'campEnd', id: C.id, win: !!win, medal: C.medal || null, t: G.time });
  }
  function myKeyAlive() {
    const KEY = { hq: 1, cc: 1, barracks: 1, factory: 1, airfield: 1, refinery: 1, tech: 1 };
    return G.ents.some(e => e.team === ME && e.kind === 'b' && KEY[e.t] && e.hp > 0);
  }
  function enemyHqs() { return G.ents.filter(e => foe(e.team, ME) && e.t === 'hq' && e.hp > 0); }
  function myTanks() { return G.ents.filter(e => e.team === ME && e.kind === 'u' && ['heavy', 'titan', 'tsar', 'raijin', 'arty'].includes(e.t) && e.hp > 0).length; }
  function holdingBasin(C) {
    const s = C.site; if (!s) return false;
    return G.ents.some(e => e.team === ME && e.kind === 'b' && (e.t === 'cc' || e.t === 'refinery') && e.hp > 0 && dhypot(e.x - s.x, e.y - s.y) < 10);
  }
  function myRefs() { return G.ents.filter(e => e.team === ME && e.t === 'refinery' && e.hp > 0).length; }
  function enemyAirGone() {
    return !G.ents.some(e => foe(e.team, ME) && e.t === 'airfield' && e.hp > 0) && !enemyHqs().length;
  }
  function step() {
    const C = G.camp; if (!C || C.done || G.over) return;
    if (G.tick % 15 !== 0) return;
    if (!myKeyAlive()) { finish(false); return; }
    const o = C.obj;
    if (o.kind === 'holdBasin') {
      if (!enemyHqs().length) { finish(true); return; }
      if (holdingBasin(C) && myTanks() >= (o.tanks || 4)) { C.holdT += 0.5; if (C.holdT >= (o.hold || 90)) finish(true); }
      else C.holdT = Math.max(0, C.holdT - 0.25);
    } else if (o.kind === 'killHq') {
      if (!enemyHqs().length) finish(true);
    } else if (o.kind === 'skyShield') {
      if (enemyAirGone()) { finish(true); return; }
      if (myRefs() >= (o.refs || 2)) { C.skyT += 0.5; if (C.skyT >= (o.hold || 480)) finish(true); }
      else if (myRefs() < (o.refs || 2) && G.time > 60) { finish(false); }
    } else if (o.kind === 'ffa') {
      // Standard elimination in stepGame sets G.over; we only need to record the medal when victory lands.
      // Handled in onOver().
    }
  }
  function onOver() {
    const C = G.camp; if (!C || C.done) return;
    if (G.over === 'victory') { C.done = true; C.medal = grade(C, G.time); saveMedal(C.id, C.medal); }
    else if (G.over === 'defeat') C.done = true;
  }

  // ----- HUD / menu -----
  function hudHTML() {
    const C = G.camp; if (!C) return '';
    let prog = '';
    if (C.obj.kind === 'holdBasin') prog = `Basin hold ${Math.min(C.obj.hold, C.holdT | 0)}/${C.obj.hold}s · tanks ${myTanks()}/${C.obj.tanks}`;
    else if (C.obj.kind === 'skyShield') prog = `Refineries ${myRefs()}+ · shield ${Math.min(C.obj.hold, C.skyT | 0)}/${C.obj.hold}s`;
    else if (C.obj.kind === 'killHq') prog = enemyHqs().length ? 'Enemy HQ still standing' : 'HQ down';
    else prog = 'Last alliance standing';
    return `<div class="campHud"><b>M${C.n} ${C.title}</b><span>${prog}</span></div>`;
  }
  function hudFrame() {
    let el = document.getElementById('campHud'); const C = G.camp;
    if (!C || G.watch || G.replay) { if (el) el.style.display = 'none'; return; }
    if (!el) { const v = document.getElementById('view'); if (!v) return; el = document.createElement('div'); el.id = 'campHud'; v.appendChild(el); }
    el.style.display = ''; const h = hudHTML(); if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
    if (!C.announced && typeof announce === 'function') { C.announced = 1; announce(`⚔ ${C.title}`, 'camp', 1); if (typeof uiMsg === 'function') uiMsg(C.brief[0]); }
  }
  function endHTML() {
    const C = G.camp; if (!C) return '';
    const md = C.medal, ic = md === 'gold' ? '🥇' : md === 'silver' ? '🥈' : md === 'bronze' ? '🥉' : '—';
    return `<div class="campEnd">${G.over === 'victory' ? `<div class="newBest">${ic} ${String(md || '').toUpperCase()} — ${C.title}</div>` : `<div class="rankTxt">${C.title} failed</div>`}<div class="dim">${C.brief[0]}</div></div>`;
  }
  function endButtons() {
    const C = G.camp, a = document.getElementById('rematchBtn'), b = document.getElementById('nextBtn'); if (!C || !a || !b) return;
    a.style.display = ''; a.textContent = '⟳ Retry mission'; a.onclick = () => launch(C.id);
    const next = MISSIONS.find(m => m.n === C.n + 1); const d = data();
    if (G.over === 'victory' && next && next.n <= d.unlocked) { b.style.display = ''; b.textContent = `▶ Next: ${next.title}`; b.onclick = () => launch(next.id); }
    else if (G.over === 'victory' && !next) { b.style.display = ''; b.textContent = '🏅 Campaign complete'; b.onclick = () => { location.href = location.pathname; }; }
    else b.style.display = 'none';
  }

  function show() {
    const panel = document.getElementById('campPanel'); if (!panel) return;
    document.getElementById('homeBtns').style.display = 'none';
    panel.style.display = ''; render();
  }
  function hide() {
    const panel = document.getElementById('campPanel'); if (panel) panel.style.display = 'none';
    const hb = document.getElementById('homeBtns'); if (hb) hb.style.display = '';
  }
  function render() {
    const list = document.getElementById('campList'), br = document.getElementById('campBrief'); if (!list) return;
    list.innerHTML = progressHTML();
    list.querySelectorAll('.campCard:not(.lock)').forEach(b => b.onclick = () => select(b.dataset.id));
    const d = data(), first = MISSIONS.find(m => m.n === d.unlocked && !d.medals[m.id]) || MISSIONS.find(m => m.n <= d.unlocked) || MISSIONS[0];
    select(CAMP._sel || first.id);
  }
  function select(id) {
    const m = byId(id); if (!m) return; CAMP._sel = id;
    document.querySelectorAll('#campList .campCard').forEach(b => b.classList.toggle('on', b.dataset.id === id));
    const br = document.getElementById('campBrief'), d = data(), md = d.medals[m.id];
    if (br) br.innerHTML = `<h2>M${m.n} · ${m.title}</h2><p class="campLines">${m.brief[0]}<br>${m.brief[1]}</p><p class="campObj"><b>Win:</b> ${m.win}<br><b>Loss:</b> ${m.loss}</p><p class="campMed">🥇 under ${Math.round(m.medals.gold / 60)} min · 🥈 under ${Math.round(m.medals.silver / 60)} min · 🥉 any win${md ? ` · best: ${md.toUpperCase()}` : ''}</p><button id="campGo" class="big">DEPLOY</button>`;
    const go = document.getElementById('campGo'); if (go) go.onclick = () => launch(id);
  }
  function home() {
    const btn = document.getElementById('campBtn'); if (!btn) return;
    const d = data(), done = Object.keys(d.medals).length;
    btn.innerHTML = `⚔ Campaign<small>Operation Iron Front · ${done}/5</small>`;
    btn.onclick = () => { audioInit && audioInit(); show(); };
  }
  if (typeof window !== 'undefined') window.addEventListener('load', () => setTimeout(home, 0));

  return { MISSIONS, byId, data, launch, init, step, onOver, hudFrame, endHTML, endButtons, show, hide, home, saveMedal, grade, slotsOf, progressHTML };
})();
function campaignInit() { if (typeof CAMP !== 'undefined') CAMP.init(); }
function campaignStep() { if (typeof CAMP !== 'undefined') CAMP.step(); }
function campaignOnOver() { if (typeof CAMP !== 'undefined') CAMP.onOver(); }
