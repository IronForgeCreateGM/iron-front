'use strict';
// ===== Synthesized sound effects (WebAudio, no assets) =====
// v7.10.0: layered sounds (crack + body + sub + tail), stereo position, distance muffling, a shared room reverb, small pitch changes so repeated
// shots never sound copy-pasted, and a voice budget so a 200-unit battle stays punchy instead of turning into noise.
const AU = { ctx: null, last: {}, muted: false, vol: 0.45, voices: [], maxV: 26 };
function audioInit() {
  if (AU.ctx) { if (AU.ctx.state !== 'running' && AU.ctx.state !== 'closed') try { AU.ctx.resume(); } catch (e) {} return; } // v7.9.14: also iOS 'interrupted' (call / Siri)
  try {
    const C = window.AudioContext || window.webkitAudioContext; AU.ctx = new C(); audioGraph(AU.ctx);
  } catch (e) { AU.ctx = null; }
}
function audioGraph(c) { // master <- sfx + reverb + music (js/music.js); also used by the offline audio test
  AU.master = c.createGain(); AU.master.gain.value = AU.vol;
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.18;
  AU.master.connect(comp); comp.connect(c.destination);
  AU.sfx = c.createGain(); AU.sfx.gain.value = 1.35; AU.sfx.connect(AU.master); AU.mus = c.createGain(); AU.mus.gain.value = 0; AU.mus.connect(AU.master);
  const len = c.sampleRate, d = (AU.noise = c.createBuffer(1, len, len)).getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  // small outdoor reverb: decaying noise, darker as it fades
  const rl = Math.floor(len * 1.5), ir = c.createBuffer(2, rl, len); for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < rl; i++) { const k = i / rl; lp += (Math.random() * 2 - 1 - lp) * (0.55 - 0.45 * k); a[i] = lp * Math.pow(1 - k, 3.2); } }
  AU.rev = c.createConvolver(); AU.rev.buffer = ir; AU.revG = c.createGain(); AU.revG.gain.value = 0.55; AU.rev.connect(AU.revG); AU.revG.connect(AU.sfx);
}
function _env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
function _noise(t, dur, type, f0, f1, peak, q, a) {
  const c = AU.ctx, s = c.createBufferSource(); s.buffer = AU.noise; s.loop = dur > 0.45; const f = c.createBiquadFilter(), p = AU.pit || 1; f.type = type; f.frequency.setValueAtTime(f0 * p, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1 * p, t + dur); if (q) f.Q.value = q;
  const g = c.createGain(); _env(g, t, a || 0.003, peak, dur); s.connect(f); f.connect(g); g.connect(AU.bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + (a || 0) + 0.05);
}
function _tone(t, type, f0, f1, dur, peak, a) {
  const c = AU.ctx, o = c.createOscillator(), p = AU.pit || 1; o.type = type; o.frequency.setValueAtTime(f0 * p, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1 * p, t + dur);
  const g = c.createGain(); _env(g, t, a || 0.004, peak, dur); o.connect(g); g.connect(AU.bus); o.start(t); o.stop(t + dur + (a || 0) + 0.05);
}
// name: [min gap s, reverb send, length s (voice budget), priority (UI and alarms always play)]
const SND = { rifle: [0.045, 0.1, 0.12, 0], zap: [0.07, 0.3, 0.35, 1], cannon: [0.055, 0.35, 0.4, 1], step: [0.09, 0.1, 0.25, 0], gcan: [0.12, 0.7, 1.2, 2], arty: [0.08, 0.5, 0.6, 1], rocket: [0.06, 0.2, 0.5, 1], flak: [0.06, 0.2, 0.2, 0], boom: [0.055, 0.4, 0.7, 1], boomBig: [0.08, 0.6, 1.4, 2], collapse: [0.15, 0.6, 1.8, 2],
  die: [0.07, 0.1, 0.2, 0], snipe: [0.06, 0.6, 0.3, 1], bolt: [0.08, 0.2, 0.4, 1], boltHit: [0.08, 0.4, 0.4, 1], flame: [0.09, 0, 0.4, 0], flyby: [0.5, 0.3, 2.2, 2], thunder: [0.2, 0.8, 1.6, 2], clank: [0.05, 0.2, 0.1, 0] };
const SND_UI = [0.05, 0, 0.3, 3];
function sfx(name, x, y) {
  if (!AU.ctx || AU.muted || typeof R3 === 'undefined') return;
  const now = AU.ctx.currentTime, S = SND[name] || SND_UI; if (AU.last[name] && now - AU.last[name] < S[0]) return;
  let v = 1, pan = 0, lp = 0; if (x != null) { const w = 15 + R3.cam.d * 0.5, dx = x - R3.cam.x, d = Math.hypot(dx, y - (R3.cam.y - R3.cam.d * 0.18)); v = 1 - d / w; if (v < 0.05) return; v = v * (0.55 + 0.45 * v) * Math.min(1, 34 / (R3.cam.d + 8)); pan = Math.max(-0.75, Math.min(0.75, dx / (w * 0.6))); lp = d > w * 0.35 ? 9000 - 7600 * Math.min(1, (d / w - 0.35) / 0.6) : 0; }
  AU.voices = AU.voices.filter(e => e.t > now); if (AU.voices.length >= AU.maxV && S[3] < 3) { if (S[3] < 1 || AU.voices.length >= AU.maxV * 1.4) return; }
  AU.last[name] = now; AU.voices.push({ t: now + S[2] });
  playSnd(name, now, v, pan, lp, S[1]);
}
function playSnd(name, t, v, pan, lp, rev) {
  const c = AU.ctx, bus = AU.bus = c.createGain(); bus.gain.value = v; let out = bus;
  if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; out.connect(f); out = f; }
  if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; out.connect(p); out = p; }
  out.connect(AU.sfx || AU.master); if (rev && AU.rev) { const s = c.createGain(); s.gain.value = rev; out.connect(s); s.connect(AU.rev); }
  const R = Math.random; AU.pit = SND[name] ? 0.92 + R() * 0.16 : 1;
  switch (name) {
    case 'rifle': _noise(t, 0.035, 'highpass', 2600, 0, 0.32); _noise(t, 0.07, 'bandpass', 1100, 500, 0.3, 0.8); _tone(t, 'triangle', 210, 90, 0.05, 0.16); break;
    case 'zap': _noise(t, 0.28, 'highpass', 2500, 6000, 0.45); _tone(t, 'sawtooth', 1100, 90, 0.2, 0.28); _tone(t, 'square', 180, 60, 0.12, 0.16); for (let i = 1; i < 4; i++) _noise(t + 0.06 * i + R() * 0.03, 0.03, 'highpass', 4500, 0, 0.3); break;
    case 'cannon': _noise(t, 0.02, 'highpass', 1800, 0, 0.55); _noise(t, 0.26, 'lowpass', 1900, 160, 0.8); _tone(t, 'sine', 140, 36, 0.32, 0.85); _noise(t + 0.05, 0.3, 'bandpass', 420, 160, 0.22, 0.7); break;
    case 'step': _noise(t, 0.16, 'lowpass', 260, 60, 0.5); _tone(t, 'sine', 56, 30, 0.2, 0.6); _noise(t + 0.03, 0.05, 'bandpass', 1500, 0, 0.09, 3); break;
    case 'gcan': _noise(t, 0.03, 'highpass', 1500, 0, 0.7); _noise(t, 0.9, 'lowpass', 1300, 60, 1.0); _tone(t, 'sine', 80, 20, 0.95, 1.1); _tone(t, 'square', 120, 38, 0.25, 0.25); break;
    case 'arty': _noise(t, 0.02, 'highpass', 1400, 0, 0.4); _noise(t, 0.45, 'lowpass', 900, 90, 0.85); _tone(t, 'sine', 95, 28, 0.5, 0.85); break;
    case 'rocket': _noise(t, 0.42, 'bandpass', 900, 3200, 0.42, 1.4, 0.03); _noise(t, 0.1, 'lowpass', 900, 200, 0.4); _tone(t, 'sawtooth', 160, 60, 0.14, 0.14); break;
    case 'flak': for (let i = 0; i < 2; i++) { _noise(t + i * 0.085, 0.07, 'bandpass', 950, 0, 0.45, 1); _tone(t + i * 0.085, 'triangle', 240, 90, 0.06, 0.22); } break;
    case 'boom': _noise(t, 0.025, 'highpass', 1200, 0, 0.45); _noise(t, 0.5, 'lowpass', 1500, 100, 0.75); _tone(t, 'sine', 105, 30, 0.38, 0.65); for (let i = 0; i < 3; i++) _noise(t + 0.12 + R() * 0.25, 0.04, 'bandpass', 1500 + R() * 1500, 0, 0.1, 2); break;
    case 'boomBig': _noise(t, 0.03, 'highpass', 900, 0, 0.6); _noise(t, 1.1, 'lowpass', 1200, 55, 0.95); _tone(t, 'sine', 90, 22, 1.0, 1.0); _noise(t + 0.08, 0.8, 'bandpass', 320, 90, 0.35, 0.6); for (let i = 0; i < 5; i++) _noise(t + 0.25 + R() * 0.6, 0.05, 'bandpass', 900 + R() * 2200, 0, 0.12, 2); break;
    case 'collapse': _noise(t, 0.04, 'highpass', 800, 0, 0.6); _noise(t, 1.5, 'lowpass', 900, 50, 0.9); _tone(t, 'sine', 70, 20, 1.3, 1.0); for (let i = 0; i < 9; i++) _noise(t + 0.15 + R() * 1.1, 0.07, 'bandpass', 350 + R() * 1200, 0, 0.26, 1.5); break;
    case 'die': _noise(t, 0.12, 'bandpass', 600, 300, 0.22, 1); _tone(t, 'sine', 120, 60, 0.1, 0.2); break;
    case 'snipe': _noise(t, 0.02, 'highpass', 3500, 0, 0.9); _noise(t, 0.16, 'bandpass', 1700, 600, 0.55, 0.8); _tone(t, 'triangle', 320, 70, 0.12, 0.35); break;
    case 'bolt': _tone(t, 'triangle', 190, 70, 0.28, 0.55); _noise(t, 0.1, 'bandpass', 1400, 600, 0.5, 2); _noise(t + 0.02, 0.35, 'highpass', 3000, 1200, 0.25); break; // v7.0.2 Ballista: string twang + whoosh
    case 'boltHit': _noise(t, 0.25, 'lowpass', 1200, 200, 0.9); _tone(t, 'square', 260, 90, 0.12, 0.35); _tone(t, 'sine', 80, 35, 0.3, 0.6); break; // heavy iron thunk
    case 'flame': _noise(t, 0.4, 'bandpass', 700, 280, 0.4, 0.7, 0.03); break;
    case 'flyby': _noise(t, 1.9, 'bandpass', 2400, 420, 0.75, 1.1, 0.55); _tone(t, 'sawtooth', 260, 95, 1.9, 0.2, 0.5); break;
    case 'thunder': _noise(t, 0.05, 'highpass', 2500, 0, 0.9); _tone(t, 'sawtooth', 1500, 60, 0.3, 0.35); _noise(t + 0.04, 1.3, 'lowpass', 1500, 60, 0.95); _tone(t, 'sine', 75, 24, 1.0, 0.8); break;
    // ---- interface ----
    case 'click': _tone(t, 'sine', 1250, 900, 0.035, 0.16); _noise(t, 0.012, 'highpass', 4000, 0, 0.08); break;
    case 'error': _tone(t, 'square', 190, 150, 0.09, 0.14); _tone(t + 0.1, 'square', 150, 120, 0.12, 0.14); break;
    case 'place': _tone(t, 'sine', 170, 55, 0.3, 0.7); _noise(t, 0.26, 'lowpass', 700, 120, 0.4); _noise(t + 0.03, 0.05, 'bandpass', 2200, 0, 0.14, 4); break;
    case 'clank': _noise(t, 0.07, 'bandpass', 2600, 0, 0.35, 6); _tone(t, 'square', 520, 300, 0.05, 0.12); break; // v7.3 panel locks on
    case 'built': _noise(t, 0.25, 'lowpass', 700, 120, 0.5); _tone(t, 'square', 330, 220, 0.08, 0.18); _tone(t + 0.1, 'sine', 523, 0, 0.14, 0.32); _tone(t + 0.22, 'sine', 784, 0, 0.3, 0.32); break; // v7.3 thud + rising chime
    case 'ready': _tone(t, 'sine', 660, 0, 0.12, 0.28); _tone(t, 'triangle', 1320, 0, 0.08, 0.07); _tone(t + 0.12, 'sine', 990, 0, 0.22, 0.28); break;
    case 'unit': _tone(t, 'triangle', 392, 0, 0.09, 0.22); _tone(t + 0.08, 'triangle', 587, 0, 0.16, 0.22); break;
    case 'ack': _tone(t, 'triangle', 700, 900, 0.06, 0.18); break;
    case 'alert': for (let i = 0; i < 2; i++) { _tone(t + i * 0.2, 'sawtooth', 466, 440, 0.14, 0.13); _tone(t + i * 0.2, 'square', 233, 220, 0.14, 0.06); } break;
    case 'siren': for (let i = 0; i < 3; i++) { _tone(t + i * 0.42, 'sawtooth', 420, 760, 0.38, 0.12, 0.05); _tone(t + i * 0.42, 'triangle', 423, 764, 0.38, 0.16, 0.05); } break;
    case 'radio': _noise(t, 0.05, 'bandpass', 2400, 0, 0.3, 3); _tone(t + 0.06, 'square', 880, 0, 0.05, 0.08); _tone(t + 0.13, 'square', 1175, 0, 0.07, 0.08); _noise(t + 0.22, 0.09, 'bandpass', 1900, 0, 0.22, 3); break;
    case 'heal': [523, 659, 784, 1047].forEach((f, i) => _tone(t + i * 0.06, 'sine', f, 0, 0.3, 0.15)); break;
    case 'powerup': _tone(t, 'sawtooth', 110, 330, 0.45, 0.14, 0.05); _tone(t + 0.05, 'sine', 220, 660, 0.5, 0.25, 0.05); _noise(t, 0.5, 'bandpass', 500, 3000, 0.2, 1, 0.1); break;
    case 'promote': [587, 740, 880].forEach((f, i) => { _tone(t + i * 0.075, 'triangle', f, 0, i > 1 ? 0.35 : 0.1, 0.2); _tone(t + i * 0.075, 'square', f / 2, 0, i > 1 ? 0.2 : 0.08, 0.05); }); break;
    case 'medal': [784, 988, 1175, 1568].forEach((f, i) => { _tone(t + i * 0.09, 'triangle', f, 0, 0.4, 0.2); _tone(t + i * 0.09, 'sine', f * 2, 0, 0.25, 0.06); }); break;
    case 'victory': [[0, 294], [0.18, 294], [0.36, 294], [0.54, 440], [0.9, 392], [1.08, 440], [1.26, 587]].forEach(([d, f], i) => { const L = i === 6 ? 1.6 : i === 3 ? 0.36 : 0.18; _tone(t + d, 'sawtooth', f, 0, L, 0.13, 0.02); _tone(t + d, 'triangle', f / 2, 0, L, 0.22, 0.02); _tone(t + d, 'sawtooth', f * 1.5, 0, L, 0.05, 0.02); _tone(t + d, 'sine', f / 4, 0, L, 0.3, 0.01); }); break;
    case 'defeat': [[0, 220], [0.5, 208], [1.0, 175], [1.5, 147]].forEach(([d, f], i) => { const L = i === 3 ? 1.8 : 0.5; _tone(t + d, 'sawtooth', f, 0, L, 0.11, 0.05); _tone(t + d, 'triangle', f * 1.19, 0, L, 0.12, 0.05); _tone(t + d, 'sine', f / 2, 0, L, 0.35, 0.04); }); break;
    // ---- unit answers (radio blips, not speech): each branch has its own character ----
    case 'selInf': _noise(t, 0.03, 'bandpass', 2600, 0, 0.22, 3); _tone(t + 0.03, 'triangle', 620, 740, 0.06, 0.14); break;
    case 'selVeh': _tone(t, 'sawtooth', 70, 115, 0.16, 0.13, 0.02); _noise(t, 0.14, 'lowpass', 420, 260, 0.22); _tone(t + 0.05, 'triangle', 440, 520, 0.06, 0.1); break;
    case 'selAir': _noise(t, 0.2, 'bandpass', 900, 2600, 0.22, 1.2, 0.05); _tone(t + 0.04, 'triangle', 880, 990, 0.06, 0.1); break;
    case 'goMove': _tone(t, 'triangle', 660, 0, 0.05, 0.17); _tone(t + 0.06, 'triangle', 880, 0, 0.07, 0.17); break;
    case 'goAtk': _noise(t, 0.03, 'bandpass', 2200, 0, 0.2, 3); _tone(t + 0.02, 'square', 440, 0, 0.05, 0.09); _tone(t + 0.085, 'square', 587, 0, 0.05, 0.09); _tone(t + 0.15, 'square', 440, 330, 0.09, 0.09); break;
  }
  AU.pit = 1;
}
// what the selected unit "sounds like" when picked or ordered (falls back to the plain blip for buildings)
function unitSnd(list, order) { const u = list && list.find(e => e.kind === 'u'); if (!u) return 'ack'; if (order) return order === 'atk' ? 'goAtk' : 'goMove'; const d = UT[u.t]; return d.air ? 'selAir' : d.armor === 'inf' ? 'selInf' : 'selVeh'; }
