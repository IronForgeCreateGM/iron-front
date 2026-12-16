// v7.9.43 (App Store readiness item 16): relay payload encryption. js/relay.js over an in-memory MQTT bus:
//  - every published payload is AES-GCM sealed ("E1..."), topics never contain the room code, names/chat/commands never appear in clear
//  - reliable ordered delivery still works (broadcast + private streams, 12% simulated loss -> NACK resend), peer join/leave (bye)
//  - a different room code, plaintext (pre-v7.9.43 style) messages, forged JSON and tampered ciphertext are all ignored
//  - key/topic derivation: deterministic per room, different per room code and appId
// usage: node test/relayenc-test.js
const { relayTrystero, relayKeys, relaySeal, relayOpen, RELAY_KDF_ITER } = require('../js/relay.js');
let fail = 0; const ok = (c, m, x) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (x !== undefined ? ' ' + JSON.stringify(x) : '')); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const wire = [], subs = new Map(); let DROP = 0;
function bus(url, onMsg, onState) { // mqttWs look-alike: publish fans out to every subscriber of the exact topic on the same "broker" url
  const me = { url, onMsg, topics: new Set(), up: false };
  setTimeout(() => { me.up = true; onState && onState('up'); }, 5 + Math.random() * 20);
  return { subscribe: t => { me.topics.add(t); const k = url + ' ' + t; if (!subs.has(k)) subs.set(k, new Set()); subs.get(k).add(me); },
    publish: (t, s) => { if (!me.up) return false; wire.push({ url, t, s }); if (DROP && Math.random() < DROP) return true;
      for (const o of subs.get(url + ' ' + t) || []) setTimeout(() => o.onMsg(t, s), 1 + Math.random() * 4); return true; },
    isUp: () => me.up, close() { me.up = false; for (const t of me.topics) subs.get(url + ' ' + t).delete(me); } };
}
const BROKERS = ['wss://b1', 'wss://b2', 'wss://b3'], APP = 'ironfront-rts-v4', CODE = 'AB2CD', NAME = 'Zephyrine77', CHAT = 'meet at the north bridge';
const until = async (f, ms) => { const e = Date.now() + ms; while (Date.now() < e) { if (f()) return true; await sleep(20); } return !!f(); };
(async () => {
  // --- key derivation
  let t0 = Date.now(); const k1 = await relayKeys(APP, 'room-' + CODE); const kdfMs = Date.now() - t0;
  const k1b = await relayKeys(APP, 'room-' + CODE), k2 = await relayKeys(APP, 'room-AB2CE'), k3 = await relayKeys('other-app', 'room-' + CODE);
  ok(RELAY_KDF_ITER >= 100000, 'PBKDF2 rounds >= 100000', RELAY_KDF_ITER);
  ok(/^[0-9a-f]{32}$/.test(k1.topic) && k1.topic === k1b.topic, 'topic: 32 hex chars, same for the same room', k1.topic);
  ok(k1.topic !== k2.topic && k1.topic !== k3.topic, 'topic differs per room code and per appId');
  console.log('key derivation took', kdfMs, 'ms');
  const sealed = await relaySeal(k1.key, '{"hello":"' + NAME + '"}'), sealed2 = await relaySeal(k1.key, '{"hello":"' + NAME + '"}');
  ok(sealed.startsWith('E1') && !sealed.includes(NAME) && sealed !== sealed2, 'seal: E1 prefix, no plaintext, fresh IV each time');
  ok(await relayOpen(k1.key, sealed) === '{"hello":"' + NAME + '"}', 'open: round trip');
  ok(await relayOpen(k2.key, sealed) === null, 'open: another room key cannot read it');
  const bad = sealed.slice(0, 30) + (sealed[30] === 'A' ? 'B' : 'A') + sealed.slice(31);
  ok(await relayOpen(k1.key, bad) === null && await relayOpen(k1.key, '{"t":"msg"}') === null && await relayOpen(k1.key, 'E1!!') === null, 'open: tampered / plaintext / junk rejected');
  // --- two players in the room, one outsider with another code
  const TA = relayTrystero(BROKERS, bus), TB = relayTrystero(BROKERS, bus), TC = relayTrystero(BROKERS, bus);
  const A = TA.joinRoom({ appId: APP }, 'room-' + CODE), B = TB.joinRoom({ appId: APP, startDelay: 300 }, 'room-' + CODE), C = TC.joinRoom({ appId: APP }, 'room-ZZ9ZZ');
  const joins = { A: [], B: [], C: [] }, left = { A: [], B: [] };
  A.onPeerJoin = p => joins.A.push(p); B.onPeerJoin = p => joins.B.push(p); C.onPeerJoin = p => joins.C.push(p); A.onPeerLeave = p => left.A.push(p);
  const [aSend] = [A.makeAction('cmd')], bCmd = B.makeAction('cmd'), cCmd = C.makeAction('cmd'), aChat = A.makeAction('chat'), bChat = B.makeAction('chat');
  const gotB = [], gotA = [], gotC = [], chatB = [], chatA = [];
  bCmd.onMessage = (d, m) => gotB.push([d, m.peerId]); aSend.onMessage = (d, m) => gotA.push(d); cCmd.onMessage = d => gotC.push(d);
  bChat.onMessage = d => chatB.push(d); aChat.onMessage = d => chatA.push(d);
  ok(await until(() => joins.A.includes(TB.selfId) && joins.B.includes(TA.selfId), 5000), 'A and B find each other through the encrypted relay', { A: joins.A, B: joins.B });
  ok(B.isActive() && A.brokersUp() === 3, 'guest active after its start delay, 3 brokers up');
  // hello with name, chat, then 600 lockstep commands with 12% loss on the wire
  bCmd.send({ hello: NAME, ver: 'v7.9.43' }); aChat.send({ text: CHAT, from: NAME });
  DROP = 0.12; for (let i = 0; i < 600; i++) aSend.send({ tick: i, orders: [{ u: i % 37, x: i, y: 600 - i }] }); for (let i = 0; i < 80; i++) aSend.send({ priv: i }, { target: TB.selfId });
  ok(await until(() => gotB.length >= 680, 20000), 'B got all 680 messages despite 12% loss (NACK resend)', gotB.length);
  DROP = 0;
  const bc = gotB.filter(x => 'tick' in x[0]).map(x => x[0].tick), pv = gotB.filter(x => 'priv' in x[0]).map(x => x[0].priv);
  ok(bc.length === 600 && bc.every((v, i) => v === i), 'broadcast stream in order, no gaps/duplicates', bc.length);
  ok(pv.length === 80 && pv.every((v, i) => v === i), 'private stream in order, no gaps/duplicates', pv.length);
  ok(gotB.every(x => x[1] === TA.selfId), 'sender id is A');
  ok(await until(() => gotA.length === 1 && gotA[0].hello === NAME, 3000) && chatB.length === 1 && chatB[0].text === CHAT, 'name (B->A) and chat (A->B) arrive');
  await sleep(300);
  ok(gotC.length === 0 && joins.C.length === 0, 'player in another room (other code) sees no peers and no messages', { gotC: gotC.length, joins: joins.C.length });
  // --- what the brokers saw
  const all = wire.map(w => w.t + ' ' + w.s).join('\n');
  ok(wire.length > 1000, 'wire has traffic', wire.length);
  ok(wire.every(w => w.s.startsWith('E1')), 'every published payload is sealed (E1...)');
  ok(!all.includes(CODE) && !all.includes('room-') && !all.includes('ZZ9ZZ'), 'no topic or payload contains a room code');
  ok(!all.includes(NAME) && !all.includes('north bridge') && !all.includes('orders') && !all.includes('"t":'), 'no name, chat, command or protocol field in clear');
  ok(wire.every(w => /^ironfront\/e1\/[0-9a-f]{32}\/(all|p\/[a-z0-9]+)$/.test(w.t)), 'topics are ironfront/e1/<32 hex>/(all|p/<id>)');
  // --- injected traffic: plaintext (old-client style), forged JSON on the real topic, replayed-with-tamper ciphertext
  const topic = 'ironfront/e1/' + k1.topic + '/all', n0 = gotB.length, j0 = joins.B.length;
  const inject = s => { for (const o of subs.get('wss://b1 ' + topic) || []) o.onMsg(topic, s); };
  inject(JSON.stringify({ t: 'msg', n: 'cmd', d: { evil: 1 }, f: 'mallory', i: 1 })); inject(JSON.stringify({ t: 'hi', f: 'mallory', i: 1 }));
  inject(bad); inject('E1' + 'A'.repeat(60)); inject(await relaySeal(k2.key, JSON.stringify({ t: 'hi', f: 'mallory2', i: 1 })));
  const oldTopic = 'ironfront/' + APP + '/room-' + CODE + '/all'; let oldSeen = 0; for (const [k, set] of subs) if (k.endsWith(' ' + oldTopic)) oldSeen += set.size;
  await sleep(300);
  ok(gotB.length === n0 && joins.B.length === j0 && !Object.keys(B.getPeers()).some(p => /mallory/.test(p)), 'plaintext, forged, tampered and wrong-key messages are ignored');
  ok(oldSeen === 0, 'nobody subscribes to the old plaintext room topic');
  // --- leave: pre-sealed bye
  B.leave(); ok(await until(() => left.A.includes(TB.selfId), 2000), 'A sees B leave right away (sealed bye)');
  A.leave(); C.leave();
  console.log(fail ? 'RELAYENC FAIL ' + fail : 'RELAYENC OK'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('RELAYENC FAIL', e); process.exit(1); });
