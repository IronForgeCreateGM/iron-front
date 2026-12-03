// v7.9.33 block a player (App Store guideline 1.2): two Chrome tabs (local transport). 🚫 Block buttons on the right rows, host blocks guest
// (guest removed, cannot rejoin, Unblock all lets them back), guest blocks host (leaves, auto-leaves on rejoin), blocked chat hidden even after
// Unmute all, Quick Match guest leaves a match with a blocked player. Optional SHOT=/tmp/x.png writes a host screenshot.
const { spawn } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os');
const SHOT = process.env.SHOT || "";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const root = path.resolve(__dirname, '..'), PORT = 8781;
const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
async function browser(port, reuse, size) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chr'));
  const [w, h] = size || [1280, 900];
  const ch = reuse ? null : spawn('google-chrome', ['--headless=new', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--remote-debugging-port=' + port, '--user-data-dir=' + dir, '--window-size=' + w + ',' + h, '--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection', 'about:blank'], { stdio: 'ignore' });
  if (reuse) await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
  let ws; for (let i = 0; i < 60 && !ws; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); const pg = l.filter(x => x.type === 'page' && x.url === 'about:blank')[0]; if (pg) ws = pg.webSocketDebuggerUrl; } catch (e) {} await sleep(300); }
  if (!ws) throw new Error('no debugger page on ' + port);
  const so = new WebSocket(ws); await new Promise(r => so.onopen = r); let id = 0; const pend = new Map();
  so.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
  const cmd = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); so.send(JSON.stringify({ id: i, method, params })); });
  const ev = async e => { const r = await cmd('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result.result.value; };
  return { ch, cmd, ev, nav: async u => { await cmd('Page.enable'); await cmd('Runtime.enable'); await cmd('Page.navigate', { url: u }); await sleep(3500); } };
}
(async () => {
  let ok = false, why = '', n = 0; const t0 = Date.now();
  const check = (c, m) => { n++; if (!c) throw new Error(m); console.log('ok', m); };
  const A = await browser(9363, false, [1280, 800]), B = await browser(9363, true, [390, 844]);
  try {
    const base = `http://127.0.0.1:${PORT}/index.html?q=low&transport=local&home=online`;
    await A.nav(base + '&name=HostBot');
    await A.ev(`(() => { ['if_chat','if_chatMute','if_chatBlock'].forEach(k => localStorage.removeItem(k)); CHAT.blocked = null; CHAT.muted = null; document.getElementById('pname').value = 'HostBot'; document.getElementById('hostBtn').click(); return 1; })()`);
    const code = await A.ev('ONL.code'); if (!code) throw new Error('no room code');
    await B.nav(base + '&name=GuestBot&mobile=1');
    const join = async () => { await B.ev(`(() => { try { onlLeaveRoom(); onlShowPanel(false); } catch (e) {} ONL.kicked = null; document.getElementById('pname').value = 'GuestBot'; document.getElementById('joinCode').disabled = false; document.getElementById('joinCode').value = '${code}'; document.getElementById('joinBtn').disabled = false; document.getElementById('joinBtn').click(); return 1; })()`); };
    const joinedA = async () => { for (let i = 0; i < 40; i++) { await sleep(250); if (await A.ev('Object.keys(ONL.peers).length > 0')) return true; } return false; };
    await join(); check(await joinedA(), 'guest joined');
    for (let i = 0; i < 20 && !(await B.ev('!!ONL.hostId')); i++) await sleep(250);
    const rowsA = JSON.parse(await A.ev(`JSON.stringify([...document.querySelectorAll('#onPeers .onPeer')].map(r => ({ t: r.querySelector('.who').textContent, b: r.querySelector('.onBlock') ? r.querySelector('.onBlock').dataset.n : null })))`));
    const rowsB = JSON.parse(await B.ev(`JSON.stringify([...document.querySelectorAll('#onPeers .onPeer')].map(r => ({ t: r.querySelector('.who').textContent, b: r.querySelector('.onBlock') ? r.querySelector('.onBlock').dataset.n : null })))`));
    console.log('host rows', rowsA, 'guest rows', rowsB);
    check(rowsA.some(r => /HostBot/.test(r.t) && !r.b) && rowsA.some(r => /GuestBot/.test(r.t) && r.b === 'GuestBot'), 'host sees Block on the guest only');
    check(rowsB.some(r => /HostBot/.test(r.t) && r.b === 'HostBot') && rowsB.some(r => /GuestBot/.test(r.t) && !r.b), 'guest sees Block on the host only');
    const bh = await A.ev(`(() => { const b = document.querySelector('#onPeers .onBlock'), r = b.getBoundingClientRect(); return r.height; })()`); check(bh >= 28, 'Block button is tappable (' + bh + ' px high)');
    if (SHOT) { fs.mkdirSync(path.dirname(SHOT), { recursive: true }); await A.cmd('Page.bringToFront'); await A.ev(`document.getElementById('onPeers').scrollIntoView({ block: 'center' })`); await sleep(500); const s = await Promise.race([A.cmd('Page.captureScreenshot', { format: 'png' }), sleep(15000).then(() => null)]); if (s && s.result) fs.writeFileSync(SHOT, Buffer.from(s.result.data, 'base64')); }
    // host blocks the guest
    await A.ev(`document.querySelector('#onPeers .onBlock[data-n="GuestBot"]').click()`); await sleep(1200);
    check(await A.ev('Object.keys(ONL.peers).length === 0'), 'blocked guest removed from the host lobby');
    check(/guestbot/.test(await A.ev(`localStorage.getItem('if_chatBlock') || ''`)), 'block saved on the device');
    check(/Unblock all \(1\)/.test(await A.ev(`document.getElementById('chatBlockedN').style.display !== 'none' && document.getElementById('chatBlockedN').textContent`)), 'Unblock all (1) shown');
    check(await A.ev(`[...document.querySelectorAll('#chatLog .chatLine')].some(d => /You blocked GuestBot/.test(d.textContent))`), 'host told what happened');
    const kB = JSON.parse(await B.ev(`JSON.stringify({ k: ONL.kicked && ONL.kicked.code, st: document.getElementById('onStatus').textContent, retry: !!document.getElementById('onRetry') })`));
    console.log('guest after block', kB); check(kB.k === 'closed' && /removed you/.test(kB.st) && !kB.retry, 'guest gets a neutral "removed" message without Retry');
    // guest tries again -> refused
    await join(); await sleep(3500);
    check(await A.ev('Object.keys(ONL.peers).length === 0'), 'blocked guest cannot rejoin');
    const k2 = await B.ev(`ONL.kicked && ONL.kicked.code + '|' + document.getElementById('onStatus').textContent`); console.log('rejoin', k2); check(/^closed\|.*not available/.test(k2 || ''), 'rejoin refused with "not available"');
    // unblock all -> guest can join again
    await A.ev(`document.getElementById('chatBlockedN').click()`);
    check(await A.ev(`!chatIsBlocked('GuestBot') && document.getElementById('chatBlockedN').style.display === 'none'`), 'Unblock all clears the list');
    await join(); check(await joinedA(), 'guest joins again after Unblock all');
    for (let i = 0; i < 20 && !(await B.ev('!!ONL.hostId')); i++) await sleep(250);
    // guest blocks the host -> leaves
    await B.ev(`CHAT.blocked = null; document.querySelector('#onPeers .onBlock[data-n="HostBot"]').click()`); await sleep(400);
    const gl = JSON.parse(await B.ev(`JSON.stringify({ room: !!ONL.room, st: document.getElementById('onStatus').textContent, panel: getComputedStyle(document.getElementById('onPanel')).display })`));
    console.log('guest blocked host', gl); check(!gl.room && /You blocked HostBot and left/.test(gl.st) && gl.panel === 'none', 'guest blocking the host leaves the room');
    let gone = false; for (let i = 0; i < 40 && !gone; i++) { await sleep(250); gone = await A.ev('Object.keys(ONL.peers).length === 0'); } check(gone, 'host sees the guest leave');
    // rejoin a room hosted by a blocked player -> auto-leave (host and guest tabs share localStorage, so keep the guest's list in memory only)
    await A.ev(`CHAT.blocked = null; localStorage.removeItem('if_chatBlock')`);
    await join(); await sleep(3500);
    const al = JSON.parse(await B.ev(`JSON.stringify({ room: !!ONL.room, st: document.getElementById('onStatus').textContent, bl: chatIsBlocked('HostBot') })`)); console.log('auto-leave', al);
    check(al.bl && !al.room && /You blocked HostBot/.test(al.st), 'guest leaves a room hosted by a blocked player by itself');
    // blocked chat stays hidden, also after Unmute all
    const ch = JSON.parse(await B.ev(`(() => { chatAddLine('HostBot: hi', 'HostBot'); chatAddLine('Other: hi', 'Other'); chatMute('HostBot', true); chatMuted().clear(); chatMute('HostBot', false); const vis = [...document.querySelectorAll('#chatLog .chatLine')].filter(d => d.style.display !== 'none').map(d => d.textContent); return JSON.stringify({ vis, hidden: chatHidden('HostBot') }); })()`));
    console.log('chat', ch); check(ch.hidden && !ch.vis.some(t => /HostBot: hi/.test(t)) && ch.vis.some(t => /Other: hi/.test(t)), 'blocked player chat hidden (even after Unmute all)');
    // Quick Match: a guest in a match with a blocked player leaves it
    const qm = JSON.parse(await B.ev(`(() => { if (typeof QM === 'undefined') return JSON.stringify({ skip: 1 }); Object.assign(QM, { state: 'lobby', me: 'b1', hostId: 'a0', players: { a0: { alias: 'HostBot' }, b1: { alias: 'GuestBot' } }, hello: {}, endAt: Date.now() + 20000, bridge: null }); qmTick(); return JSON.stringify({ st: QM.state }); })()`));
    console.log('qm', qm); check(qm.skip || qm.st === 'idle', 'Quick Match guest leaves a match with a blocked player');
    // the report panel explains blocking
    check(await B.ev(`(() => { chatReportShow(); const t = document.getElementById('reportBox').textContent; document.getElementById('reportBox').style.display = 'none'; return /Block: tap 🚫 Block/.test(t); })()`), 'report panel explains Block');
    ok = true;
  } catch (e) { why = e.message; console.log('ERROR', why); }
  console.log(ok ? `BLOCK TEST OK (${n} checks)` : 'BLOCK TEST FAIL: ' + why, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  try { A.ch.kill('SIGKILL'); } catch (e) {}
  srv.kill(); process.exit(ok ? 0 : 1);
})();
