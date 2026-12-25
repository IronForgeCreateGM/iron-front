'use strict';
// ===== v7.10.0 adaptive battle music (synthesised on the device, no files, no downloads) =====
// Four layers over one slow D-minor progression. How much of it you hear follows the fight: calm base building = pad only, scouting and skirmishes add a pulse,
// a real battle brings the drums and the low brass. Settings > Music sets the level (0 = off). Driven by the frame loop, so it stops by itself when the tab is hidden.
const MUS = { on: 0, I: 0, next: 0, step: 0, bpm: 96, seedN: 0 };
const MUS_CH = [[146.83, 174.61, 220], [116.54, 146.83, 174.61], [174.61, 220, 261.63], [130.81, 164.81, 196], [146.83, 174.61, 220], [98, 146.83, 196], [116.54, 146.83, 220], [110, 138.59, 164.81]]; // Dm Bb F C Dm Gm Bb A
const musLevel = () => typeof UI !== 'undefined' && UI.set && UI.set.mus != null ? +UI.set.mus : 0.5;
function musNote(t, type, f, dur, peak, a, cut, q) { const c = AU.ctx, o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(); o.type = type; o.frequency.value = f; l.type = 'lowpass'; l.frequency.value = cut || 1200; if (q) l.Q.value = q;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, Math.max(t + a, t + dur * 0.6)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(l); l.connect(g); g.connect(AU.mus); o.start(t); o.stop(t + dur + 0.05); return o; }
function musDrum(t, f0, f1, dur, peak, nz) { const c = AU.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(AU.mus); o.start(t); o.stop(t + dur + 0.02); if (nz) musHat(t, 0.09, nz, 900, 'bandpass'); }
function musHat(t, dur, peak, f, type) { const c = AU.ctx, s = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(); s.buffer = AU.noise; l.type = type || 'highpass'; l.frequency.value = f || 7000; g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(l); l.connect(g); g.connect(AU.mus); s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.02); }
function musStep(t, n, I, s16) { // one sixteenth note
  const bar = Math.floor(n / 16), k = n % 16, ch = MUS_CH[Math.floor(bar / 2) % MUS_CH.length], root = ch[0] / 2;
  if (k === 0 && bar % 2 === 0) { const L = s16 * 32; ch.forEach((f, i) => { musNote(t, 'sawtooth', f * (1 + (i - 1) * 0.003), L * 1.04, 0.045 + 0.012 * I, L * 0.3, 420 + 900 * I); musNote(t, 'triangle', f * 0.5, L * 1.04, 0.05, L * 0.25, 600); }); }
  if (I > 0.18 && k % 4 === 0) musNote(t, 'triangle', root, s16 * 3, 0.13 * Math.min(1, I * 1.6), 0.01, 420);
  if (I > 0.4 && (k % 2 === 0 || I > 0.75)) musNote(t, 'sawtooth', k % 8 === 6 ? root * 1.5 : root, s16 * 1.5, 0.06 + 0.05 * I, 0.006, 260 + 700 * I, 4);
  if (I > 0.3) { if (k === 0 || (k === 10 && I > 0.5) || (k === 6 && I > 0.8)) musDrum(t, 105, 42, 0.42, 0.34 * Math.min(1, I + 0.2), 0.05); if (I > 0.5 && (k === 4 || k === 12)) musDrum(t, 190, 92, 0.2, 0.2 * I, 0.16); if (I > 0.65 && bar % 4 === 3 && k > 11) musDrum(t, 150 - (k - 12) * 14, 60, 0.24, 0.24 * I, 0.06); }
  if (I > 0.45 && k % 2 === 0) musHat(t, k % 4 === 2 ? 0.07 : 0.03, 0.035 * I);
  if (I > 0.62 && bar % 2 === 0 && (k === 0 || k === 3 || k === 6)) for (const m of [1, 1.5]) musNote(t, 'sawtooth', ch[0] * m, s16 * (k === 6 ? 7 : 2.4), 0.05 * I, 0.02, 1100 + 700 * I);
  if (I < 0.35 && bar % 4 === 2 && (k === 0 || k === 6 || k === 10)) musNote(t, 'sine', ch[(k / 2) % 3 | 0] * 2, s16 * 8, 0.035, 0.02, 2400);
}
function musicFrame(dt) {
  if (!AU.ctx || !AU.mus || AU.ctx.state !== 'running') return; const c = AU.ctx, now = c.currentTime, lv = AU.muted || G.over ? 0 : musLevel();
  const hot = Math.min(1, (R3.busy || 0) / 4.5), base = G.time < 60 ? 0.05 : 0.2, want = paused ? 0.05 : Math.max(base, hot, (G.zones && G.zones.length) ? 0.55 : 0); MUS.I += (want - MUS.I) * Math.min(1, dt * (want > MUS.I ? 0.7 : 0.13));
  const g = lv * lv * 0.9; if (Math.abs((MUS.g || 0) - g) > 0.002) { MUS.g = g; AU.mus.gain.setTargetAtTime(g, now, G.over ? 0.4 : 0.25); }
  if (!lv && !(MUS.g > 0)) { MUS.next = 0; return; } const s16 = 60 / MUS.bpm / 4; if (!MUS.next || MUS.next < now - 0.3) { MUS.next = now + 0.08; MUS.step = Math.ceil(MUS.step / 32) * 32; }
  let guard = 0; while (MUS.next < now + 0.35 && guard++ < 8) { if (lv) musStep(MUS.next, MUS.step, MUS.I, s16); MUS.step++; MUS.next += s16; }
}
