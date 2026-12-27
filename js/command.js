'use strict';
// ===== v7.10.0 commander HUD (UI only; every order goes through NET.issue, so online play and replays stay in step) =====
// - Commander Powers bar: Command Points, 3 shared powers + the faction's own (Shift+Z/X/C/V, or tap ★ on a phone), aim ring, minimap targeting
// - control group chips, Space = jump to the last event, next-step coach for new players
// - battle reports and medals ("First blood", "Decisive victory" ...), counted for the end screen and the career file (js/career.js)
const CB = { el: null, keys: ['z', 'x', 'c', 'v'], open: false, evs: [], evI: 0, medals: [], q: [], qt: 0, fight: null, g: null };
const PWHY = { cp: 'Not enough Command Points yet: hold oil derricks and destroy enemies to earn them faster', cd: 'Still on cooldown', peace: 'Strikes unlock when the peace time ends', vis: "You can't see that spot. Send a scout or use Recon Sweep first", spot: 'No room there', yard: 'Needs a Command Yard or Command Center', bad: 'Not available' };
const pwMsg = (k, why) => why === 'req' ? `${POWERS[k].n} needs a ${BT[POWERS[k].req].n}` : why === 'cd' ? `${POWERS[k].n}: ready in ${Math.ceil((G.players[ME].pcd[k] || 0) - G.time)} s` : PWHY[why] || PWHY.bad;
const cbList = () => powersOf(G.players[ME].fac);
const cbMine = () => G.f84 && !G.spectate && !G.watch && !G.replay && G.players[ME] && !G.players[ME].ai && !G.players[ME].out;

// ---------- powers ----------
function armPower(k) {
  if (!cbMine() || !POWERS[k]) return; if (UI.mode === 'power' && UI.pw === k) { UI.mode = null; sfx('click'); return; }
  const why = powerWhy(ME, k); if (why) { sfx('error'); uiMsg(pwMsg(k, why)); return; }
  if (typeof mobCancel === 'function' && MOBL()) mobCancel(); UI.placing = null; UI.mode = 'power'; UI.pw = k; sfx('click'); const p = POWERS[k];
  uiMsg(`${p.ic} ${p.n}: ${MOBL() ? 'tap' : 'click'} the target (the minimap works too)${MOBL() ? '' : ' · Esc cancels'}`); }
function firePower(x, y) { const k = UI.pw, why = powerWhy(ME, k, x, y); if (why) { sfx('error'); uiMsg(pwMsg(k, why)); if (why !== 'vis' && why !== 'spot') UI.mode = null; return false; }
  NET.issue({ c: 'power', k, x, y }); UI.mode = null; if (typeof mobBuzz === 'function' && MOBL()) mobBuzz([20, 30, 40]); if (MOBL()) cbOpen(false); return true; }
function cbTip(k) { const p = POWERS[k], i = cbList().indexOf(k); return `<b>${p.ic} ${p.n}</b> <span class="c">★ ${p.cost}</span> <span class="dim">· ${p.cd}s cooldown</span> <kbd>⇧${CB.keys[i].toUpperCase()}</kbd><br>${p.desc}<br>` + (p.fac ? `<span class="g">${FACTIONS[p.fac].flag} ${FACTIONS[p.fac].n} only.</span> ` : '') + (p.req ? `<span class="dim">Requires: ${BT[p.req].n}. </span>` : '') + `<span class="dim">★ Command Points: ${G.derricks && G.derricks.length ? 'hold oil derricks and ' : ''}destroy enemies. Losses give some back.</span>`; }
function cbOpen(on) { CB.open = on == null ? !CB.open : on; document.body.classList.toggle('cmdOpen', CB.open); if (!CB.open && UI.mode === 'power') UI.mode = null; }
function cbBuild() {
  const v = document.getElementById('view'); if (!v || CB.el) return; const el = CB.el = document.createElement('div'); el.id = 'cmdBar'; el.style.display = 'none'; v.appendChild(el);
  for (const ev of ['mousedown', 'mousemove', 'contextmenu', 'touchstart', 'touchmove', 'touchend']) el.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  el.addEventListener('mouseenter', () => { UI.mouse.x = -1; });
  const g = document.createElement('div'); g.id = 'grpBar'; const bt = document.getElementById('btabs'); if (bt) bt.appendChild(g);
  const m = document.createElement('div'); m.id = 'medal'; m.setAttribute('role', 'status'); v.appendChild(m); const c = document.createElement('div'); c.id = 'coach'; v.appendChild(c); c.addEventListener('mousedown', e => e.stopPropagation()); }
function cbNew() { // a new match: buttons for this faction
  CB.g = G; CB.evs = []; CB.evI = 0; CB.medals = []; CB.q = []; CB.qt = 0; CB.fight = null; CB.cnt = {}; CB.kt = []; CB.hv = []; JC.fin = null; JC.lastB = null; CB.t0 = performance.now(); document.body.classList.remove('cmdOpen'); CB.open = false; cbBuild(); const el = CB.el; el.innerHTML = '';
  el.style.display = cbMine() ? '' : 'none'; if (!cbMine()) return;
  const h = document.createElement('div'); h.className = 'cpG'; h.innerHTML = '<span class="cpL">COMMAND</span><b id="cpN">★ 0</b><div class="cpB"><i id="cpF"></i></div>'; el.appendChild(h);
  cbList().forEach((k, i) => { const p = POWERS[k], b = document.createElement('button'); b.type = 'button'; b.className = 'cpw' + (p.fac ? ' sig' : ''); b.dataset.k = k; b.setAttribute('aria-label', p.n);
    b.innerHTML = `<i class="cdv"></i><span class="ic">${p.ic}</span><span class="nm">${p.n}</span><span class="co">★${p.cost}</span><kbd>⇧${CB.keys[i].toUpperCase()}</kbd>`;
    b.onclick = e => { e.stopPropagation(); audioInit(); hideTip(); armPower(k); };
    b.onmouseenter = () => { if (MOBL()) return; tipOwn(b); UI.tip.innerHTML = cbTip(k); UI.tip.style.display = 'block'; const r = b.getBoundingClientRect(); UI.tip.style.right = 'auto'; UI.tip.style.left = r.right + 10 + 'px'; UI.tip.style.top = Math.max(8, Math.min(innerHeight - 220, r.top - 6)) + 'px'; };
    b.onmouseleave = () => { hideTip(); UI.tip.style.left = 'auto'; }; el.appendChild(b); }); }
function cbHud() { // 5 times a second
  if (!cbMine()) { CB.el.style.display = 'none'; const t = document.getElementById('mPowBtn'); if (t) t.style.display = 'none'; return; } const P = G.players[ME], cp = Math.floor(P.cp); let any = 0;
  const n = document.getElementById('cpN'); if (n) { const t = '★ ' + cp; if (n.textContent !== t) { n.textContent = t; n.classList.remove('tick'); void n.offsetWidth; n.classList.add('tick'); } const fill = document.getElementById('cpF'); if (fill) fill.style.width = Math.min(100, P.cp) + '%'; }
  CB.el.querySelectorAll('.cpw').forEach(b => { const k = b.dataset.k, p = POWERS[k], why = powerWhy(ME, k), left = Math.max(0, (P.pcd[k] || 0) - G.time), st = !why ? 'rdy' : why === 'cd' ? 'cd' : why === 'cp' ? 'cp' : 'lk'; if (!why && k !== 'scan') any = 1;
    if (st === 'rdy' && b.dataset.st && b.dataset.st !== 'rdy' && p.fac && !CB['rd' + k]) { CB['rd' + k] = 1; announce(`${p.ic} ${p.n} ready`, 'pwr' + k, 60); sfx('ready'); }
    b.dataset.st = st; b.className = 'cpw' + (p.fac ? ' sig ' : ' ') + st + (UI.mode === 'power' && UI.pw === k ? ' on' : '');
    const cd = b.querySelector('.cdv'), want = left > 0 ? 100 * left / p.cd : why === 'cp' ? 100 * (1 - P.cp / p.cost) : 0;
    if (cd) { const cur = parseFloat(cd.dataset.h || '0'); const next = cur + (want - cur) * 0.35; cd.dataset.h = next; cd.style.height = next + '%'; } // v7.12.0 smooth cooldown fill
    const co = b.querySelector('.co'), t = left > 0 ? Math.ceil(left) + 's' : st === 'lk' ? '🔒' : '★' + p.cost; if (co.textContent !== t) co.textContent = t; });
  let m = document.getElementById('mPowBtn'); const top = document.getElementById('mTop'); if (!m && top) { m = document.createElement('button'); m.id = 'mPowBtn'; m.className = 'mb'; m.setAttribute('aria-label', 'Commander Powers'); m.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); audioInit(); sfx('click'); cbOpen(); }); top.appendChild(m); }
  if (m) { m.style.display = ''; const t = '★ ' + cp; if (m.textContent !== t) m.textContent = t; m.classList.toggle('hot', !!any && !CB.open); m.classList.toggle('on', CB.open); } }
function cbAim() { // aim ring under the cursor: gold = ready to call, red = not possible there
  if (UI.mode === 'power' && UI.mouse.x >= 0 && !MOBL()) { const w = screenToWorld(UI.mouse.x, UI.mouse.y), p = POWERS[UI.pw]; if (!w) return; if (!CB.aim) { CB.aim = jcDisc(1, 0xffd060, 0.16); R3.scene.add(CB.aim); } CB.aim.visible = true; const ok = !powerWhy(ME, UI.pw, w.x, w.y);
    CB.aim.ring.material.color.set(ok ? 0xffd060 : 0xff4433); CB.aim.fill.material.color.set(ok ? 0xffd060 : 0xff4433); { const h = G.ents.find(e => e.team === ME && (e.t === 'hq' || e.t === 'cc') && !e.con && e.hp > 0); jcShape(CB.aim, p, h ? Math.atan2(w.y - h.y, w.x - h.x) : 0); } CB.aim.sweep.scale.setScalar(1 - (R3.time * 0.8) % 1); CB.aim.position.set(w.x, heightAt(w.x, w.y) + 0.2, w.y); }
  else if (CB.aim) CB.aim.visible = false; }

// ---------- control groups + event jump ----------
function grpBar() { const el = document.getElementById('grpBar'); if (!el || MOBL()) return; let h = ''; for (let k = 1; k <= 9; k++) { const l = (UI.groups[k] || []).map(byId).filter(e => e && e.hp > 0); if (!l.length) continue; const c = {}; l.forEach(e => c[e.t] = (c[e.t] || 0) + 1); const t = Object.keys(c).sort((a, b) => c[b] - c[a])[0], sel = UI.sel.length && l.every(e => e.sel), hurt = l.reduce((a, e) => a + e.hp / e.mhp, 0) / l.length;
    h += `<button type="button" class="gr${sel ? ' on' : ''}" data-k="${k}" title="Group ${k}: click to select, double-click to jump. Ctrl+${k} sets, Shift+${k} adds"><kbd>${k}</kbd><img src="${icon(t)}" alt=""><b>${l.length}</b><i style="width:${Math.round(hurt * 100)}%"></i></button>`; }
  if (el.dataset.h === h) return; el.dataset.h = h; el.innerHTML = h; el.querySelectorAll('.gr').forEach(b => { b.onmousedown = e => { e.preventDefault(); e.stopPropagation(); grpSel(b.dataset.k); }; }); }
function grpSel(k) { const l = (UI.groups[k] || []).map(byId).filter(Boolean), now = performance.now(); setSel(l); if (l.length) sfx(unitSnd(l)); if (UI.lastGroupKey === k && now - UI.lastGroupT < 400 && l.length) { const cx = l.reduce((a, e) => a + e.x, 0) / l.length, cy = l.reduce((a, e) => a + e.y, 0) / l.length, n = l.slice().sort((a, b) => dhypot(a.x - cx, a.y - cy) - dhypot(b.x - cx, b.y - cy))[0]; jumpTo(n.x, n.y); } UI.lastGroupKey = k; UI.lastGroupT = now; }
function noteEv(x, y) { const l = CB.evs[0]; if (l && dhypot(l.x - x, l.y - y) < 6) { l.t = G.time; return; } CB.evs.unshift({ x, y, t: G.time }); CB.evs.length = Math.min(CB.evs.length, 5); CB.evI = 0; }
function jumpEv() { if (!CB.evs.length) { const h = G.ents.find(e => e.team === ME && (e.t === 'hq' || e.t === 'cc')); if (h) jumpTo(h.x, h.y); return; } const e = CB.evs[CB.evI % CB.evs.length]; CB.evI++; jumpTo(e.x, e.y); }

// ---------- medals + battle reports ----------
const MEDALS = { blood: ['🩸', 'First blood', 'You drew first blood'], win: ['⚔', 'Battle won', ''], rout: ['🏅', 'Decisive victory', ''], ramp: ['🔥', 'Rampage', '10 kills in 8 seconds'], raid: ['⛏', 'Economy raid', '3 enemy haulers destroyed'], yard: ['🏚', 'Headquarters down', 'An enemy command building has fallen'], ace: ['⭐', 'Ace', ''] };
function medal(k, sub, quiet) { const d = MEDALS[k]; if (!d || G.watch || G.replay) return; if (k !== 'win') CB.medals.push(k); if (!quiet) { CB.q.push([d[0], d[1], sub || d[2], k]); if (CB.q.length > 3) CB.q.shift(); } }
function medalFrame() { const el = document.getElementById('medal'); if (!el) return; const now = performance.now(); CB.qt -= Math.min(1, (now - (CB.qn || now)) / 1000); CB.qn = now; /* real time: the frame dt is clamped, so on a slow phone the banner stayed for 15 s */ if (CB.qt <= 0 && CB.q.length) { const [ic, t, s, k] = CB.q.shift(); el.innerHTML = `<span class="mi">${ic}</span><span><b>${t}</b><small>${s}</small></span>`; el.className = 'on'; CB.qt = 3.4; if (k !== 'win') sfx('medal'); } else if (CB.qt <= 0.4) el.className = ''; }
const $k = v => '$' + Math.round(v).toLocaleString('en-US');
function battleNote(e) { // every death on the field, before the renderer clears the events
  if (G.watch || G.replay || G.spectate || e.sold || e.boom || e.lastHitBy == null) return; const my = e.team === ME, kill = e.lastHitBy === ME && foe(e.team, ME); if (!my && !kill) return; if (my && !foe(e.lastHitBy, ME)) return; const v = valueOf(e), now = G.time;
  if (kill) { if (!CB.cnt.blood && !CB.cnt.lost0) { CB.cnt.blood = 1; medal('blood', `${defOf(e).n} destroyed`); } CB.kt.push(now); CB.kt = CB.kt.filter(t => now - t < 8); if (CB.kt.length >= 10 && now - (CB.cnt.ramp || -99) > 60) { CB.cnt.ramp = now; medal('ramp'); }
    if (e.t === 'harv') { CB.hv.push(now); CB.hv = CB.hv.filter(t => now - t < 60); if (CB.hv.length >= 3) { CB.hv = []; medal('raid'); } } if (e.t === 'hq' || e.t === 'cc') medal('yard'); } else CB.cnt.lost0 = 1;
  if (isWallT(e.t)) return; const f = CB.fight || (CB.fight = { w: 0, l: 0, t: now }); f.t = now; f.x = e.x; f.y = e.y; if (kill) f.w += v; else f.l += v; noteEv(e.x, e.y); }
function fightFrame() { const f = CB.fight; if (!f || G.time - f.t < 7) return; CB.fight = null; if (f.w + f.l < 2500 || f.w <= f.l) return; const s = `Destroyed ${$k(f.w)} · lost ${$k(f.l)}`; medal(f.w > 5000 && f.w > f.l * 2.5 ? 'rout' : 'win', s); }

// ---------- coach: one next step at a time until the base stands ----------
function coachStep() { const P = G.players[ME], has = t => G.ents.some(e => e.team === ME && e.t === t && e.hp > 0);
  if (!has('power')) return ['⚡', 'Build a Power Plant', 'power']; if (!has('barracks')) return ['🪖', 'Build a Barracks', 'barracks']; if (!has('refinery')) return ['⛏', 'Build an Ore Refinery: it brings the money', 'refinery'];
  if (G.ents.filter(e => e.team === ME && e.t === 'refinery').length < 2 && G.time < 300) return ['⛏', 'A second Ore Refinery doubles your income', 'refinery']; if (!has('factory')) return ['🚙', 'Build a War Factory for tanks', 'factory'];
  if (G.derricks && G.derricks.length && !G.derricks.some(d => d.owner === ME) && G.time < 900) return has('engineer') ? ['🛢', 'Send your Engineer to an oil derrick', null] : ['🛢', 'Train an Engineer to capture an oil derrick: money and ★', 'engineer'];
  if (!has('tech')) return [POWERS[P.fac] ? POWERS[P.fac].ic : '🔬', `Build a Research Lab to unlock ${POWERS[P.fac] ? POWERS[P.fac].n : 'late-game units'}`, 'tech']; return null; }
function coachPref() { if (UI.set.coach != null) return !!UI.set.coach; if (CB.pref == null) CB.pref = CAREER.data().wins < 3; return CB.pref; } // on until the player has won 3 matches, then a setting
function coachOn() { return cbMine() && !G.end && !G.over && coachPref() && !(MOBL() && (UI.sel.length || UI.placing || UI.mode)); }
function coachFrame() { const el = document.getElementById('coach'); if (!el) return; const s = coachOn() ? coachStep() : null, h = s ? `<span>${s[0]}</span> <b>Next:</b> ${s[1]}` : ''; if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h ? `<button type="button" class="cGo">${h}</button><button type="button" class="cX" aria-label="Hide tips">✕</button>` : ''; el.style.display = h ? '' : 'none';
    if (h) { el.querySelector('.cX').onclick = e => { e.stopPropagation(); UI.set.coach = false; saveSet(); const c = document.getElementById('setCoach'); if (c) c.checked = false; el.style.display = 'none'; el.dataset.h = ''; }; el.querySelector('.cGo').onclick = e => { e.stopPropagation(); if (s[2]) coachGo(s[2]); else selectEng(); }; } }
  const hn = document.getElementById('hint'); if (hn && !hn.classList.contains('gone') && performance.now() - CB.t0 > 60000) hn.classList.add('gone'); }
function selectEng() { const l = G.ents.filter(e => e.team === ME && e.t === 'engineer' && e.hp > 0); if (l.length) { setSel(l.slice(0, 1)); jumpTo(l[0].x, l[0].y); uiMsg(MOBL() ? 'Tap an oil derrick to capture it' : 'Right-click an oil derrick to capture it (white squares on the minimap)'); } }
function coachGo(t) { const cat = catOf(t); if (MOBL()) { MOB.tab = cat; mobCards(); mobCardTap(t); } else { if (cat === 'bld' || cat === 'def') { UI.tab = cat; UI.hotPanel = 'side'; } else { UI.btab = cat; UI.hotPanel = 'bot'; } buildGrid(); clickItem(t, false, false); } }

// ---------- frame + keys (called from ui.js) ----------
function cmdFrame(dt) { if (CB.g !== G) cbNew(); cbAim(); medalFrame(); if ((CB.t = (CB.t || 0) + dt) < 0.2) return; CB.t = 0; cbHud(); grpBar(); fightFrame(); coachFrame(); }
function cmdKey(e, k) { // returns true when the key was used
  if (k === ' ') { e.preventDefault(); if (!G.watch) jumpEv(); return true; }
  if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && cbMine()) { const i = CB.keys.indexOf(k); if (i >= 0 && cbList()[i]) { armPower(cbList()[i]); return true; }
    const m = /^Digit([1-9])$/.exec(e.code || ''); if (m) { e.preventDefault(); const g = m[1], s = new Set(UI.groups[g] || []); for (const u of UI.sel) if (u.team === ME) s.add(u.id); UI.groups[g] = [...s]; uiMsg('Added to group ' + g); return true; } }
  return false; }
