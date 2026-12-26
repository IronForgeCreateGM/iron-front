'use strict';
// ===== Commands + deterministic lockstep (host-relay) =====
// Every player action is a command {c:'move',...}. Offline: executed immediately.
// Online: tagged for tick (now + DELAY); the host collects every human's input for a tick,
// broadcasts the merged "turn", and all peers execute it before stepping that tick.
const NET_VERSION = 'v7.10.1';
const own = (T, ids) => (ids || []).map(byId).filter(e => e && e.team === T && e.hp > 0);
const CMD = {
  mbuild(T, c) { const b = byId(c.b); return !!(b && b.team === T && siloBuild(b, c.k)); },
  mlaunch(T, c) { const b = byId(c.b); return !!(b && b.team === T && siloLaunch(b, c.x, c.y)); },
  move(T, c) { const u = own(T, c.u); if (u.length) orderMove(u, c.x, c.y, !!c.am, !!c.q); },
  attack(T, c) { const u = own(T, c.u), t = byId(c.t); if (u.length && t) orderAttack(u, t); },
  form(T, c) { const u = own(T, c.u); if (u.length) orderFormation(u, c.x, c.y, c.a); },
  stance(T, c) { setStance(own(T, c.u), c.s); },
  stop(T, c) { orderStop(own(T, c.u)); }, // v6.1: Stop goes through lockstep (was local-only on desktop -> online desync)
  enq(T, c) { let n = 0; for (let i = 0; i < (c.n || 1); i++) if (enqueue(T, c.t)) n++; return n; },
  cancel(T, c) { let n = 0; for (let i = 0; i < (c.n || 1); i++) if (cancel(T, c.t)) n++; return n; },
  place(T, c) { return !!placeReady(T, c.cat, c.x, c.y); },
  build(T, c) { return !!placeBuild(T, c.t, c.x | 0, c.y | 0); }, // v7.2 place-then-build: pay in full, site rises on the ground
  bcancel(T, c) { return cancelBuild(T, c.b); }, // v7.2: cancel a construction site = full refund
  sell(T, c) { const b = byId(c.b); if (b && b.team === T) sellB(b); },
  repair(T, c) { const b = byId(c.b); if (b && b.team === T) b.repair = !!c.on; },
  rally(T, c) { for (const b of own(T, c.b)) b.rally = { x: c.x, y: c.y }; },
  board(T, c) { const tr = byId(c.tr); if (!tr || tr.team !== T) return false; orderBoard(c.u.map(byId).filter(u => u && u.team === T), tr); return true; },
  unload(T, c) { const tr = byId(c.tr); if (!tr || tr.team !== T || !tr.cargo) return false; orderUnload(tr, c.x, c.y); return true; },
  derrick(T, c) { orderDerrick(c.u.map(byId).filter(u => u && u.team === T), c.k); return true; },
  walls(T, c) { return buildWalls(T, c.t); },
  upgall(T, c) { let n = 0; for (const id of c.b || []) { const b = byId(id); if (b && b.team === T && UPG[b.t] && upgradeB(b)) n++; } return n; }, // v6.2 blanket upgrade (client sends nearest-first order)
  siege(T, c) { let n = 0; for (const id of c.u || []) { const u = byId(id); if (u && u.team === T && siegeToggle(u, c.on)) n++; } return n; }, // v6.2 Howler Siege Mode (on: 1/0, or omit to toggle)
  research(T, c) { const b = byId(c.b); return !!(b && b.team === T && researchB(b, c.k)); }, // v6.2 Research Lab track
  upg(T, c) { const b = byId(c.b); return !!(b && b.team === T && upgradeB(b)); },
  ping(T, c) { (G.pings = G.pings || []).push({ team: T, x: c.x, y: c.y, t: G.time, kind: c.k }); G.events.push({ e: 'ping', team: T, x: c.x, y: c.y, k: c.k }); },
  drop(T, c) { const P = G.players[c.p]; if (!P || P.ai) return; P.ai = true; P.diff = c.diff || 'normal'; P.name += ' (AI)'; aiInit(P); G.events.push({ e: 'dropped', team: c.p }); },
  retake(T, c) { const P = G.players[c.p]; if (!P || !P.ai) return; P.ai = false; P.queues.bld = []; P.queues.def = []; P.ready.bld = P.ready.def = null; P.name = c.n || P.name.replace(/ \(AI\)$/, ''); G.events.push({ e: 'rejoined', team: c.p }); },
  skipwave(T, c) { return typeof endlessVote === 'function' && endlessVote(T); }, // v7.0 Endless: vote to start the next wave early
  power(T, c) { return usePower(T, String(c.k), +c.x, +c.y); }, // v7.10.0 Commander Powers (validated in powerWhy: price, cooldown, sight, peace time)
  hret(T, c) { let n = 0; for (const u of own(T, c.u)) if (u.t === 'harv') { u.hst = 'ret'; u.path = []; u.oreT = null; n++; } return n; }, // v7.10.0: "take the ore home" goes through lockstep (the UI used to change the hauler directly: online desync, replay mismatch)
  xform(T, c) { let n = 0; for (const id of c.u || []) { const u = byId(id); if (u && u.team === T && xform(u)) n++; } return n; }, // v7.0 Raijin mech <-> jet
  surrender(T, c) { const P = G.players[T]; if (!P || P.out) return; for (const e of G.ents) if (e.team === T && e.kind === 'b') e.hp = 0; },
};
// v7.7.6 multiplayer security: everything that arrives from another player is checked before it can touch the game.
// Commands must be a known type with plain JSON values (finite numbers, short safe strings, small arrays, no __proto__ keys);
// 'drop'/'retake' may only come from the host itself. Honest clients never send anything that fails these checks, so
// lockstep/determinism and old replays are unchanged (replays are not filtered).
const NET_HOSTONLY = { drop: 1, retake: 1 };
const NET_BADKEY = { __proto__: 1, constructor: 1, prototype: 1 };
// v7.9.23: player names also go through the chat word filter (App Store guideline 1.2) wherever they are shown: lobby list, chat, scoreboard, Quick Match aliases. Display only (names are not in stateHash).
function netSafeName(s, d) { s = String(s == null ? '' : s).replace(/[<>&"'`\\\u0000-\u001f\u007f\u2028\u2029]/g, '').trim().slice(0, 16); if (s && typeof chatFilter === 'function') s = chatFilter(s); return s || (d == null ? 'Guest' : d); }
function netEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]); }
function netCleanVal(v, depth, budget) {
  if (budget.n-- <= 0) return false; const t = typeof v;
  if (v === null || t === 'boolean') return true;
  if (t === 'number') return isFinite(v) && Math.abs(v) <= 1e7;
  if (t === 'string') return v.length <= 48 && !NET_BADKEY[v];
  if (depth >= 3 || t !== 'object') return false;
  if (Array.isArray(v)) { if (v.length > 4000) return false; for (const x of v) if (!netCleanVal(x, depth + 1, budget)) return false; return true; }
  const ks = Object.keys(v); if (ks.length > 16) return false;
  for (const k of ks) if (NET_BADKEY[k] || k.length > 16 || !netCleanVal(v[k], depth + 1, budget)) return false; return true;
}
function netValidCmd(c, fromHost) {
  if (!c || typeof c !== 'object' || Array.isArray(c) || typeof c.c !== 'string' || !Object.prototype.hasOwnProperty.call(CMD, c.c)) return false;
  if (NET_HOSTONLY[c.c] && !fromHost) return false;
  if (!netCleanVal(c, 0, { n: 20000 })) return false;
  if ((c.c === 'enq' || c.c === 'cancel') && c.n != null && !(Number.isInteger(c.n) && c.n >= 0 && c.n <= 50)) return false; // enq/cancel repeat count (UI sends 1 or 5)
  if (c.p != null && !(Number.isInteger(c.p) && c.p >= 0 && c.p < 16)) return false;
  return true;
}
const netInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const NET_SEC = { dropped: 0, errors: 0 };
// v5.2 replay recorder: every executed command is logged with the tick it ran at (+ periodic state hashes for verification)
const RPL = { on: false, data: null };
function recStart() { RPL.on = !G.replay; RPL.data = RPL.on ? { v: 1, game: 'ironfront', ver: typeof NET_VERSION !== 'undefined' ? NET_VERSION : '', date: new Date().toISOString(), seed: G.opts.seed, r76: G.r76 ? 1 : 0, nt: G.nt ? 1 : 0, m7: G.m7 | 0, f79: G.f79 | 0, f80: G.f80 | 0, f81: G.f81 | 0, f82: G.f82 | 0, f83: G.f83 | 0, f84: G.f84 | 0, f85: G.f85 | 0, dm: G.dm | 0, map: G.opts.map || 'classic', cmap: G.opts.map === 'custom' ? G.opts.cmap : undefined, peace: G.opts.peace, fog: G.opts.fog !== false, diff: G.opts.diff, me: typeof ME !== 'undefined' ? ME : 0,
  slots: G.opts.slots.map(s => ({ ai: !!s.ai, diff: s.diff, ally: s.ally, fac: s.fac, color: s.color, start: s.start, seat: s.seat ? 1 : undefined, name: s.name, horde: s.horde ? 1 : undefined })), mode: G.opts.mode, cmds: [], hash: [] } : null; }
function recHash() { if (RPL.on && RPL.data && G.tick % 900 === 0 && typeof stateHash === 'function') { RPL.data.hash.push([G.tick, stateHash()]); if (G.tick % 1800 === 0 && typeof localStorage !== 'undefined') try { localStorage.setItem('ifLastReplay', replayFile()); } catch (e) {} } }
function replayFeed() { const R = G.replay; while (R.i < R.cmds.length && R.cmds[R.i][0] <= G.tick) { const [, T, c] = R.cmds[R.i++]; execCmd(T, c); }
  if (G.tick % 900 === 0) { const h = R.hash.find(x => x[0] === G.tick); if (h && typeof stateHash === 'function') { const m = stateHash() === h[1]; R.checked++; if (!m && !R.bad) R.bad = G.tick; } } }
function replayFile() { if (!RPL.data) return null; RPL.data.len = G.tick; RPL.data.result = G.over || null; return JSON.stringify(RPL.data); }
function execCmd(T, c) { if (RPL.on && RPL.data && c && c.c !== 'chat') RPL.data.cmds.push([G.tick, T, c]); try { return CMD[c.c] ? CMD[c.c](T, c) : undefined; } catch (e) { console.error('cmd', c, e); } }

// ----- state hash (FNV-1a over exact float bits) -----
const _hb = new Float64Array(1), _hu = new Uint32Array(_hb.buffer);
function stateHash() {
  let h = 2166136261 >>> 0; const mix = v => { h ^= v; h = Math.imul(h, 16777619) >>> 0; };
  const f = v => { _hb[0] = v || 0; mix(_hu[0]); mix(_hu[1]); };
  mix(G.tick); mix(G.ents.length); mix(G.nid);
  for (const e of G.ents) { mix(e.id); f(e.x); f(e.y); f(e.hp); mix(e.team + 7); if (e.con) f(e.con.p); }
  for (const P of G.players) { f(P.cr); f(P.gas); mix(P.ai ? 1 : 0); if (G.f84) f(P.cp); }
  mix(G.projs.length); return h >>> 0;
}
function codeHash() { let h = 2166136261 >>> 0; const s = NET_VERSION + [newGame, stepGame, genMap, aiStep, harvest, damage, execCmd, dsin, datan2].map(f => String(f)).join('|'); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); }

// v5.5 netcode: host-relay lockstep with
//  - input batching: clients send one 'in' message per B ticks (commands + coverage "upto" tick + piggy-backed state hash)
//  - turn batching: the host broadcasts finalized ticks in compact batches {t, n, c:[[dt, team, cmd]]} (empty ticks cost nothing)
//  - adaptive per-peer input delay from measured RTT/jitter (ping/pong every second), raised at once, lowered gradually
//  - pacing: sim runs slightly slower when the turn buffer is thin and faster when it has piled up (no hard stalls on jitter)
//  - slow peer: "Waiting for X"; after NET.DROP_MS of silence the host hands that slot to AI (player can rejoin)
//  - desync recovery: host detects a hash mismatch and sends that peer the command log; the peer re-simulates from the seed
//  - reconnect: a dropped player re-opening the room gets the log, re-simulates to the present and takes their slot back
const NET = {
  online: false, host: false, me: 0, DELAY: 4, B: 2, DROP_MS: 20000, turns: new Map(), pending: [], humans: [], waitT: 0, waiting: null,
  hashes: new Map(), desync: null, log: [], tr: null, peerTeam: {}, teamPeer: {}, lastSent: 0, dropped: new Set(), status: '', resyncs: 0,
  stats: { sent: 0, recv: 0, bytes: 0 },
  now() { return typeof performance !== 'undefined' ? performance.now() : Date.now(); },
  issue(c) {
    if (typeof G !== 'undefined' && G.spectate && !G.replay) return false; // spectating a bot team: never command its units
    if (typeof G !== 'undefined' && G.catchup) return false; // v7.9.34: no orders while a resumed match is catching up
    if (!this.online) return execCmd(ME, c);
    this.pending.push(c); return true;
  },
  _send(type, data, to) { this.stats.sent++; try { this.stats.bytes += JSON.stringify(data).length; } catch (e) {} this.tr.send(type, data, to); },
  begin(tr, opts) {
    Object.assign(this, { online: true, offline: false, tr, hostPeer: opts.hostPeer, status: '', host: opts.host, me: opts.me, humans: opts.humans.slice(), peerTeam: Object.assign({}, opts.peerTeam || {}), teamPeer: {},
      DELAY: 4, turns: new Map(), pending: [], batch: [], hashes: new Map(), desync: null, log: [], dropped: new Set(), lastSent: 0, maxTurn: 0, upto: {}, cin: new Map(), unsent: [], dropQ: [],
      rtt: {}, dl: {}, waitSince: {}, lastHeard: {}, syncAt: {}, syncN: {}, resyncs: 0, stats: { sent: 0, recv: 0, bytes: 0 }, gopts: JSON.parse(JSON.stringify(G.opts)) , migrate: !!opts.migrate, migGrace: opts.migGraceMs > 0 ? opts.migGraceMs | 0 : 0, migWait: null, selfPid: opts.selfPid || null, gone: new Set(), mig: null, migEarly: {}, migrations: 0, recon: null, reconOK: 0, rejAt: {}, _rejAsk: 0, teamCid: Object.assign({}, opts.teamCid || {}), cid: opts.cid || null });
    if (!this.host) { const gt = new Set(Object.values(this.peerTeam)); this.hostTeam = this.humans.find(h => !gt.has(h)); }
    for (const pid in this.peerTeam) this.teamPeer[this.peerTeam[pid]] = pid;
    for (let t = 1; t <= this.DELAY; t++) this.turns.set(t, []);
    this.maxTurn = this.DELAY;
    if (this.host) { this.lastSent = this.DELAY; for (const h of this.humans) this.upto[h] = this.DELAY; }
    const R = () => this.stats.recv++;
    tr.on('in', (d, from) => { R(); if (this.mig && this.mig.host && d && typeof d === 'object') { if (this.mig.inq.length < 64) this.mig.inq.push([d, from]); return; } if (!this.host || !d || typeof d !== 'object') return; const team = this.peerTeam[from]; if (team == null || this.dropped.has(team)) return;
      if (!netInt(d.t, 0, this.lastSent + 600) || (d.c != null && (!Array.isArray(d.c) || d.c.length > 256))) { NET_SEC.dropped++; return; } // v7.7.6
      const cmds = (d.c || []).filter(c => netValidCmd(c, false)); NET_SEC.dropped += (d.c || []).length - cmds.length; this.lastHeard[team] = this.now();
      if (Array.isArray(d.h) && netInt(d.h[0], 0, 1e8) && netInt(d.h[1], 0, 4294967295)) this._checkHash(d.h[0], d.h[1], team); this._addInput(team, d.t, cmds); });
    tr.on('turn', (d, from) => { R(); if (this.host || (from != null && this.hostPeer && from !== this.hostPeer)) return; // v7.7.6: only the host's turns count
      if (!d || !netInt(d.t, 0, 1e8) || (d.n != null && !netInt(d.n, 1, 600)) || (d.c != null && (!Array.isArray(d.c) || d.c.length > 5000))) { NET_SEC.dropped++; return; }
      d.c = (d.c || []).filter(x => Array.isArray(x) && x.length === 3 && netInt(x[0], 0, 600) && netInt(x[1], 0, 15) && netValidCmd(x[2], true));
      for (let i = 0; i < (d.n || 1); i++) if (d.t + i > G.tick) this.turns.set(d.t + i, []);
      for (const [dt, team, c] of d.c || []) { const a = this.turns.get(d.t + dt); if (a) a.push([team, c]); } this.maxTurn = Math.max(this.maxTurn, d.t + (d.n || 1) - 1); });
    tr.on('pg', (d, from) => { R(); if (this.host || !d || (from != null && this.hostPeer && from !== this.hostPeer) || typeof d.s !== 'number' || !isFinite(d.s)) return; this._send('po', { s: d.s }, from); if (netInt(d.d, 1, 30)) this.DELAY = d.d; });
    tr.on('po', (d, from) => { R(); if (!this.host) return; const team = this.peerTeam[from]; if (team == null || !d || typeof d.s !== 'number' || !isFinite(d.s)) return; const s = Math.max(0, Math.min(10000, this.now() - d.s)), r = this.rtt[team];
      if (!r) this.rtt[team] = { m: s, j: s * 0.2 }; else { r.j = r.j * 0.75 + Math.abs(s - r.m) * 0.25; r.m = r.m * 0.75 + s * 0.25; if (s > r.m + 2 * r.j) r.m = s * 0.5 + r.m * 0.5; } });
    tr.on('hash', (d, from) => { R(); if (this.host && d && netInt(d.t, 0, 1e8) && netInt(d.h, 0, 4294967295)) this._checkHash(d.t, d.h, this.peerTeam[from]); });
    tr.on('desync', (d, from) => { R(); if (!this.host && d && (from == null || !this.hostPeer || from === this.hostPeer) && netInt(d.t, 0, 1e8) && netInt(d.team, 0, 15)) this.desync = { t: d.t, team: d.team }; });
    tr.on('sync', (d, from) => { R(); if (this.host) return;
      if (this.recon && from != null && from !== this.hostPeer && d && d.full && d.opts && d.opts.seed === this.gopts.seed && netValidSync(d)) { this.hostPeer = from; if (typeof onNetHost === 'function') onNetHost(from); } // v7.9.8: the host answered our reconnect over a fresh connection
      if (!this.hostPeer || from == null || from === this.hostPeer) this._applySync(d); });
    tr.on('rejoin', (d, from) => { R(); if (this.host && d) this.rejoinReq(from, netSafeName(d.name), typeof d.cid === 'string' ? d.cid.slice(0, 24) : null); });
    tr.on('mg', (d, from) => { R(); this._migReport(d, from); }); // v7.9.5 host migration: a guest's turn report for the new host
    tr.onLeave(pid => { if (pid != null) this.gone.add(pid);
      if (this.host) { const team = this.peerTeam[pid]; if (team != null && this.teamPeer[team] === pid) this._drop(team, 'disconnected'); if (this.mig && this.mig.host) this._migPoll(); }
      else if (this.hostPeer === pid) { if (this.migrate && !this.migGrace) this._migStart(pid); else { this._reconStart(); if (this.migrate && this.recon && !this.migWait) this.migWait = { pid, t0: this.now() }; } } // v7.10.1: private rooms (migGrace) first wait for the host to come back (v7.9.8), then elect a new host if 2+ guests remain // v7.9.8: room games wait and reconnect instead of splitting at once
    });
  },
  // ---- v7.9.5 / v7.10.1 host migration (Quick Match, and private rooms with 3+ humans + migGrace): when the host leaves mid-match
  // and 2+ humans remain, they keep playing TOGETHER. Everyone elects the same new host (lowest remaining peer id). Guests send the
  // new host a report of how far the old host's turn stream reached them (+ the recent turns); the new host takes the longest stream
  // (all streams are prefixes of the same one), re-broadcasts the turns some guests missed, hands the old host's seat to the AI and
  // carries on. A guest that still ends up out of step is repaired by the normal hash check -> resync. Private rooms wait migGrace
  // for a host reconnect first; 1v1 rooms and migrate-off still fall back to "continue offline".
  _migTail(from) { const out = []; for (const [t, c] of this.log) if (t > from && c.length) out.push([t, c]); for (const [t, c] of this.turns) if (t > from && t > G.tick && c.length) out.push([t, c]); return out; },
  _migStart(oldPid) {
    const oldTeam = this.peerTeam[oldPid] != null ? this.peerTeam[oldPid] : this.hostTeam;
    const live = Object.keys(this.peerTeam).filter(p => !this.gone.has(p) && p !== oldPid && !this.dropped.has(this.peerTeam[p]));
    if (!this.selfPid || !live.includes(this.selfPid) || live.length < 2) { this.goOffline('Host disconnected — continuing offline vs AI'); return; }
    live.sort(); const nh = live[0], oldName = oldTeam != null && G.players[oldTeam] ? G.players[oldTeam].name : 'Host';
    this.migrations++; this.hostPeer = nh; if (this.desync) this.desync = null;
    if (nh === this.selfPid) {
      this.mig = { host: true, old: oldPid, oldTeam, at: this.now(), want: live.filter(p => p !== nh), reps: {}, inq: [] };
      for (const p in this.migEarly) this.mig.reps[p] = this.migEarly[p]; this.migEarly = {};
      this.status = oldName + ' (host) left — you are the new host…'; if (typeof onNetMigrate === 'function') onNetMigrate(nh, true);
      this._migPoll(); if (this.mig && typeof setTimeout === 'function') setTimeout(() => this._migPoll(true), 3000);
    } else {
      this.mig = null; this.status = oldName + ' (host) left — ' + (G.players[this.peerTeam[nh]] ? G.players[this.peerTeam[nh]].name : 'another player') + ' is the new host';
      if (typeof onNetMigrate === 'function') onNetMigrate(nh, false);
      const lo = Math.max(0, this.maxTurn - 300); this._send('mg', { m: this.maxTurn, k: G.tick, lo, tl: this._migTail(lo) }, nh);
    }
  },
  _migReport(d, from) { // new host: a guest's report (may arrive before our own leave event)
    if (!this.migrate || !d || typeof d !== 'object' || this.peerTeam[from] == null || !netInt(d.m, 0, 1e8) || !netInt(d.k, 0, 1e8) || !netInt(d.lo, 0, 1e8) || d.k > d.m || d.lo > d.m || !Array.isArray(d.tl) || d.tl.length > 400) { NET_SEC.dropped++; return; }
    for (const e of d.tl) { if (!Array.isArray(e) || e.length !== 2 || !netInt(e[0], d.lo + 1, d.m) || !Array.isArray(e[1]) || e[1].length > 256) { NET_SEC.dropped++; return; }
      for (const x of e[1]) if (!Array.isArray(x) || x.length !== 2 || !netInt(x[0], 0, 15) || !netValidCmd(x[1], true)) { NET_SEC.dropped++; return; } }
    if (this.mig && this.mig.host) { this.mig.reps[from] = d; this._migPoll(); } else if (!this.host) this.migEarly[from] = d;
  },
  _migPoll(force) {
    const M = this.mig; if (!M || !M.host) return; const want = M.want.filter(p => !this.gone.has(p));
    if (!force && want.some(p => !M.reps[p]) && this.now() - M.at < 3000) return;
    this.mig = null;
    // the longest stream wins; a report must agree with what we already hold before we trust its extra turns
    const mine = new Map(); for (const [t, c] of this.log) if (c.length) mine.set(t, JSON.stringify(c)); for (const [t, c] of this.turns) if (c.length) mine.set(t, JSON.stringify(c));
    let best = null; for (const p of want) { const r = M.reps[p]; if (!r || r.m <= this.maxTurn || r.lo > this.maxTurn || r.m > this.maxTurn + 90) continue; // a real gap is a few ticks of in-flight turns; never trust a long made-up tail
      const theirs = new Map(r.tl.map(([t, c]) => [t, JSON.stringify(c)])); let agree = true;
      for (let t = r.lo + 1; t <= this.maxTurn && agree; t++) if ((mine.get(t) || '[]') !== (theirs.get(t) || '[]')) agree = false;
      if (agree && (!best || r.m > best.m)) best = r; }
    if (best) { const T = new Map(best.tl); for (let t = this.maxTurn + 1; t <= best.m; t++) if (t > G.tick) this.turns.set(t, (T.get(t) || []).map(([a, b]) => [a, b])); this.maxTurn = best.m; }
    // become the host
    const now = this.now(); this.host = true; this.lastSent = this.maxTurn; this.cin = new Map(); this.unsent = []; this.hashes = new Map(); this.waitSince = {}; this.syncAt = {}; this.syncN = {}; this.rtt = {}; this.dl = {};
    this.teamPeer = {}; for (const pid in this.peerTeam) if (!this.gone.has(pid)) this.teamPeer[this.peerTeam[pid]] = pid;
    if (M.oldTeam != null) this._drop(M.oldTeam, 'left'); for (const p of M.want) if (this.gone.has(p)) this._drop(this.peerTeam[p], 'disconnected');
    for (const h of this._need()) { this.upto[h] = this.lastSent + this.DELAY; this.lastHeard[h] = now; }
    // resend everything any guest may have missed (from the shortest reported stream), then the fresh lead-in turns
    let lo = this.maxTurn; for (const p of want) { const r = M.reps[p]; lo = Math.min(lo, r ? r.m : Math.max(0, this.maxTurn - 300)); } lo = Math.max(lo, this.maxTurn - 300, 0);
    const old = new Map(this.log); for (const [t, c] of this.turns) old.set(t, c);
    const re = []; for (let t = lo + 1; t <= this.lastSent; t++) re.push([t, old.get(t) || []]);
    this._tryFinalize(); this.unsent = re.concat(this.unsent); this._flush();
    this.status = (M.oldTeam != null && G.players[M.oldTeam] ? G.players[M.oldTeam].name.replace(/ \(AI\)$/, '') : 'The host') + ' left — you are the new host (AI took their seat)';
    for (const [d, from] of M.inq) { const team = this.peerTeam[from]; if (team == null || this.dropped.has(team) || !netInt(d.t, 0, this.lastSent + 600) || (d.c != null && (!Array.isArray(d.c) || d.c.length > 256))) continue;
      this._addInput(team, d.t, (d.c || []).filter(c => netValidCmd(c, false))); }
  },
  _need() { return this.humans.filter(h => !this.dropped.has(h)); },
  _drop(team, why) { if (this.dropped.has(team)) return; this.dropped.add(team); this.dropQ.push({ c: 'drop', p: team, diff: 'normal' }); delete this.waitSince[team];
    this.status = G.players[team].name + ' ' + why + ' — AI takes over' + (why === 'disconnected' ? '' : ' (they can rejoin with the room link)'); this._tryFinalize(); },
  _addInput(team, t, cmds) {
    const tt = Math.max(t, this.lastSent + 1); // late input (delay just shrank) goes to the next open tick
    if (cmds.length) { let a = this.cin.get(tt); if (!a) this.cin.set(tt, a = []); for (const c of cmds) a.push([team, c]); }
    this.upto[team] = Math.max(this.upto[team] || 0, tt); this._tryFinalize();
  },
  _tryFinalize() { // host: finalize every tick that every connected human has covered
    const stalled = !this.turns.has(G.tick + 1), need = this._need(); let lo = Infinity; for (const h of need) lo = Math.min(lo, this.upto[h] || 0);
    if (lo === Infinity) lo = this.lastSent;
    while (this.lastSent < lo) { const t = ++this.lastSent, cmds = this.cin.get(t) || []; this.cin.delete(t);
      if (this.dropQ.length) { for (const c of this.dropQ) cmds.push([c.p, c]); this.dropQ = []; }
      this.turns.set(t, cmds); this.unsent.push([t, cmds]); this.maxTurn = t; }
    this.waiting = need.filter(h => (this.upto[h] || 0) <= this.lastSent && h !== this.me);
    if (this.unsent.length && (this.unsent.length >= this.B || stalled)) this._flush();
  },
  _flush() { if (!this.unsent.length) return; const t0 = this.unsent[0][0], c = []; for (const [t, cmds] of this.unsent) for (const [team, cmd] of cmds) c.push([t - t0, team, cmd]);
    this._send('turn', { t: t0, n: this.unsent.length, c }); this.unsent = []; },
  _adapt() { // host, once a second: ping everyone and set each peer's input delay from its RTT
    const now = this.now(), tk = 1000 / 30; let maxOw = 0; const ow = {};
    for (const h of this._need()) if (h !== this.me) { const r = this.rtt[h]; ow[h] = r ? (r.m + 2 * r.j) / 2 : 80; maxOw = Math.max(maxOw, ow[h]); }
    const want = h => h === this.me ? Math.ceil((maxOw + 25) / tk) + 1 : Math.ceil((ow[h] + maxOw + 25) / tk) + this.B;
    for (const h of this._need()) { const w = Math.max(3, Math.min(24, want(h))), cur = this.dl[h] || 4, d = w > cur ? w : w < cur ? cur - 1 : cur; this.dl[h] = d;
      if (h === this.me) this.DELAY = d; else if (this.teamPeer[h]) this._send('pg', { s: now, d }, this.teamPeer[h]); }
  },
  _checkHash(t, h, team) {
    if (team == null || t <= (this.syncAt[team] || 0)) return;
    let r = this.hashes.get(t); if (!r) this.hashes.set(t, r = {}); r[team] = h; const mine = r[this.me];
    if (mine != null) for (const k in r) if (r[k] !== mine && +k !== this.me) { delete r[k];
      if ((this.syncN[k] = (this.syncN[k] || 0) + 1) <= 3) this._sendSync(+k, false);
      else if (!this.desync) { this.desync = { t, team: +k }; this._send('desync', this.desync); } }
  },
  _compactLog() { const L = []; for (const [t, c] of this.log) if (c.length) L.push([t, c]); for (const [t, c] of this.turns) if (t > G.tick && c.length) L.push([t, c]); return L; },
  _sendSync(team, full) { const pid = this.teamPeer[team]; if (!pid) return; this._flush(); this.syncAt[team] = this.lastSent; this.resyncs++;
    this.status = full ? G.players[team].name + ' is rejoining…' : 'Resyncing ' + G.players[team].name + ' (state mismatch repaired)';
    this._send('sync', { full, last: this.lastSent, log: this._compactLog(), opts: this.gopts, names: G.players.map(P => P.name), me: team, humans: this.humans, peerTeam: this.peerTeam, d: this.dl[team] || this.DELAY }, pid); },
  rejoinReq(pid, name, cid) { // host: a player re-opened the room / reconnected during the match
    const base = n => String(n || '').replace(/ \(AI\)$/, ''), now = this.now();
    let team = this.peerTeam[pid];
    // v7.9.8: a reconnecting guest may arrive over a brand-new connection (new peer id) before we noticed the old one drop
    if (team == null && cid) for (const t in this.teamCid) if (this.teamCid[t] === cid && +t !== this.me && this.humans.includes(+t)) team = +t;
    if (team == null || (!this.dropped.has(team) && this.teamPeer[team] !== pid && !(cid && this.teamCid[team] === cid))) { const byName = [...this.dropped].find(t => base(G.players[t].name) === name); if (byName != null) team = byName; else if (team == null) team = [...this.dropped][0]; }
    if (team == null || team === this.me || !this.humans.includes(team)) return false;
    if (this.rejAt[team] && now - this.rejAt[team] < 8000) return true; // already answering this player (several strategies / retries)
    this.rejAt[team] = now;
    const old = this.teamPeer[team]; if (old && old !== pid) delete this.peerTeam[old];
    this.peerTeam[pid] = team; this.teamPeer[team] = pid; this.gone.delete(pid); if (cid) this.teamCid[team] = cid;
    this.lastHeard[team] = now; delete this.syncN[team]; delete this.waitSince[team];
    if (this.dropped.has(team)) { this.dropped.delete(team); this.dropQ.push({ c: 'retake', p: team, n: name || base(G.players[team].name) }); }
    this._sendSync(team, true); this.upto[team] = Math.max(this.upto[team] || 0, this.lastSent + Math.max(3, this.dl[team] || this.DELAY)); this._tryFinalize(); return true; // v7.9.8: pre-cover the lead-in ticks (was a 20 s deadlock: host waited for input, the rejoined guest waited for a turn)
  },
  // v7.9.8 guest: the host's connection dropped (Wi-Fi blip, phone locked, app switched). Freeze on "Reconnecting…", keep asking the
  // host to take us back (the host answers with a full resync), and only fall back to "offline vs AI" after RECON_MS or if the player asks.
  RECON_MS: 45000,
  _reconStart() { if (this.recon || !this.online) return; this.recon = { t0: this.now() }; this._rejAsk = 0; this.status = 'Lost the connection to the host — reconnecting…'; if (typeof onNetRecon === 'function') onNetRecon(true); },
  _askRejoin(force) { const now = this.now(); if (!force && now - this._rejAsk < 3000) return; this._rejAsk = now; const P = G.players[this.me]; this._send('rejoin', { name: P ? P.name.replace(/ \(AI\)$/, '') : 'Guest', cid: this.cid || undefined }); },
  giveUp(msg) { this.recon = null; this.migWait = null; if (typeof onNetRecon === 'function') onNetRecon(false); this.goOffline(msg || 'Could not reconnect to the host — continuing offline vs AI'); },
  _applySync(d) { // client: rebuild the exact state by re-simulating the host's command log from the seed
    if (!netValidSync(d)) { NET_SEC.dropped++; return; } // v7.7.6
    if (d.full) { this.me = d.me; if (typeof ME !== 'undefined') ME = d.me; this.humans = d.humans.slice(); this.peerTeam = Object.assign({}, d.peerTeam); this.teamPeer = {}; for (const pid in this.peerTeam) this.teamPeer[this.peerTeam[pid]] = pid; }
    if (d.d) this.DELAY = d.d; if (d.opts) this.gopts = d.opts;
    const L = new Map(d.log), recOn = RPL.on; RPL.on = false;
    newGame(JSON.parse(JSON.stringify(this.gopts))); G.players.forEach((P, i) => { if (d.names[i] != null) P.name = netSafeName(d.names[i], P.name); });
    const log = [];
    for (let t = 1; t <= d.last; t++) { const c = L.get(t) || []; for (const [team, cmd] of c) execCmd(team, cmd); log.push([t, c]); stepGame(); if (G.events.length > 500) G.events.length = 0; }
    G.events.length = 0; RPL.on = recOn; this.log = log; for (const t of [...this.turns.keys()]) if (t <= d.last) this.turns.delete(t);
    for (let t = d.last + 1; t <= Math.max(this.maxTurn, d.last); t++) if (!this.turns.has(t)) this.turns.set(t, []);
    this.maxTurn = Math.max(this.maxTurn, d.last); this.pending = []; this.batch = []; this.desync = null; this.resyncs++; this._lagNote = false;
    this.status = d.full ? (this.recon ? 'Reconnected — back in the match' : 'Rejoined the match') : 'Resynced with host'; if (this.recon) { this.recon = null; this.migWait = null; this.reconOK++; if (typeof onNetRecon === 'function') onNetRecon(false); }
    if (typeof onNetResync === 'function') onNetResync();
  },
  // turn buffer health -> sim speed multiplier (smooths jitter instead of hard stalls)
  pace() { if (!this.online) return 1; const ahead = this.maxTurn - G.tick; return ahead > this.DELAY + 5 ? 1.3 : ahead > this.DELAY + 2 ? 1.08 : ahead <= 1 ? 0.85 : 1; },
  ready() {
    if (!this.online) return true; const ok = this.turns.has(G.tick + 1);
    if (!this.host && this.recon) { if (this.migWait && this.now() - this.migWait.t0 > this.migGrace) { const op = this.migWait.pid; this.migWait = null; this.recon = null; if (typeof onNetRecon === 'function') onNetRecon(false); this._migStart(op); return false; } if (this.now() - this.recon.t0 > this.RECON_MS) { this.giveUp(); return true; } this._askRejoin(); return false; }
    if (!this.host) { // v7.9.8: a guest that woke up with a hole in its turn stream (phone locked, tab asleep) asks the host to take it back
      if (ok) this._stallT = 0; else { const now = this.now(); if (!this._stallT) this._stallT = now; const hole = this.maxTurn > G.tick + 1;
        if (now - this._stallT > (hole ? 1500 : 10000)) this._askRejoin(); } }
    if (this.host) { const now = this.now();
      for (const h of this._need()) if (h !== this.me) { const behind = (this.upto[h] || 0) <= G.tick + 1; if (!behind) { delete this.waitSince[h]; continue; } if (ok) continue;
        if (!this.waitSince[h]) this.waitSince[h] = now; else if (now - this.waitSince[h] > this.DROP_MS) this._drop(h, 'is not responding'); }
      if (!ok && this.turns.has(G.tick + 1)) return true; }
    return ok;
  },
  tick() {
    if (!this.online) { stepGame(); return true; }
    const t = G.tick + 1; if (!this.turns.has(t)) return false;
    const tgt = t + this.DELAY;
    if (this.host) { this._addInput(this.me, tgt, this.pending.filter(c => netValidCmd(c, true))); this.pending = []; } // v7.7.6: host's own input passes the same check its guests apply
    else { for (const c of this.pending) this.batch.push(c); this.pending = [];
      if (t % this.B === 0 || this.batch.length && t % this.B === 0) { const m = { t: tgt, c: this.batch }; if (this._hq) { m.h = this._hq; this._hq = null; } this._send('in', m, this.hostPeer); this.batch = []; } }
    const cmds = this.turns.get(t); this.turns.delete(t);
    for (const [team, c] of cmds) execCmd(team, c);
    this.log.push([t, cmds]); stepGame();
    if (G.tick % 30 === 0) { const h = stateHash(); if (this.host) { this._checkHash(G.tick, h, this.me); this._adapt(); } else this._hq = [G.tick, h]; if (this.hashes.size > 50) this.hashes.delete(this.hashes.keys().next().value); }
    if (this.host && this.unsent.length && G.tick % this.B === 0) this._flush();
    if (!this.host && G.players[this.me] && G.players[this.me].ai) { if (!this._lagNote) { this._lagNote = true; this.status = 'Connection hiccup — AI is covering for you while you rejoin…'; } this._askRejoin(); } // v7.9.8: rejoin automatically (was: re-open the room link)
    return true;
  },
  goOffline(msg) {
    if (!this.online) return; this.online = false; this.offline = true; this.status = msg || 'Offline';
    for (const P of G.players) if (!P.ai && P.team !== this.me) { P.ai = true; P.diff = 'normal'; P.name += ' (AI)'; aiInit(P); }
    for (const c of this.pending.concat(this.batch || [])) execCmd(ME, c); this.pending = []; this.batch = [];
  },
};
// v7.7.6: a resync/rejoin package from the host: bounded tick count, well-formed log, every command valid
function netValidSync(d) {
  if (!d || typeof d !== 'object' || !netInt(d.last, 0, 2e6) || !Array.isArray(d.log) || d.log.length > 2e6 || !Array.isArray(d.names) || d.names.length > 16) return false;
  if (d.d != null && !netInt(d.d, 1, 30)) return false;
  if (d.full && (!netInt(d.me, 0, 15) || !Array.isArray(d.humans) || !d.humans.every(h => netInt(h, 0, 15)) || !d.peerTeam || typeof d.peerTeam !== 'object')) return false;
  if (d.full) for (const k in d.peerTeam) if (NET_BADKEY[k] || !netInt(d.peerTeam[k], 0, 15)) return false;
  if (d.opts != null && (typeof d.opts !== 'object' || !Array.isArray(d.opts.slots) || d.opts.slots.length > 16)) return false;
  for (const e of d.log) { if (!Array.isArray(e) || e.length !== 2 || !netInt(e[0], 1, 2e6) || !Array.isArray(e[1])) return false;
    for (const x of e[1]) if (!Array.isArray(x) || x.length !== 2 || !netInt(x[0], 0, 15) || !netValidCmd(x[1], true)) return false; }
  return true;
}
if (typeof module !== 'undefined') module.exports = { NET, CMD, execCmd, stateHash, netValidCmd, netValidSync, netSafeName, netEsc };
