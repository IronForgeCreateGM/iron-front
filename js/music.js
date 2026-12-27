'use strict';
// ===== v7.12.0 adaptive battle music (synthesised on the device, no files, no downloads) =====
// Layers over a slow D-minor progression. Intensity eases: calm strategic pad during buildup → pulse on
// skirmishes → driving percussion/brass in major fights → triumphant/somber stingers when the match ends.
// Settings > Music sets the level (0 = off). Driven by the frame loop, so it stops when the tab is hidden.
const MUS = { on: 0, I: 0, next: 0, step: 0, bpm: 96, seedN: 0, end: 0, sting: 0 };
const MUS_CH = [[146.83, 174.61, 220], [116.54, 146.83, 174.61], [174.61, 220, 261.63], [130.81, 164.81, 196], [146.83, 174.61, 220], [98, 146.83, 196], [116.54, 146.83, 220], [110, 138.59, 164.81]]; // Dm Bb F C Dm Gm Bb A
const musLevel = () => typeof UI !== 'undefined' && UI.set && UI.set.mus != null ? +UI.set.mus : 0.5;
function musNote(t, type, f, dur, peak, a, cut, q) { const c = AU.ctx, o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(); o.type = type; o.frequency.value = f; l.type = 'lowpass'; l.frequency.value = cut || 1200; if (q) l.Q.value = q;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, Math.max(t + a, t + dur * 0.6)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(l); l.connect(g); g.connect(AU.mus); o.start(t); o.stop(t + dur + 0.05); return o; }
function musDrum(t, f0, f1, dur, peak, nz) { const c = AU.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(AU.mus); o.start(t); o.stop(t + dur + 0.02); if (nz) musHat(t, 0.09, nz, 900, 'bandpass'); }
function musHat(t, dur, peak, f, type) { const c = AU.ctx, s = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(); s.buffer = AU.noise; l.type = type || 'highpass'; l.frequency.value = f || 7000; g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(l); l.connect(g); g.connect(AU.mus); s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.02); }
function musBrass(t, f, dur, peak) { musNote(t, 'sawtooth', f, dur, peak, 0.02, 900 + 600 * MUS.I, 3); musNote(t, 'triangle', f * 0.5, dur, peak * 0.7, 0.02, 500); }
function musStep(t, n, I, s16) { // one sixteenth note
  const bar = Math.floor(n / 16), k = n % 16, ch = MUS_CH[Math.floor(bar / 2) % MUS_CH.length], root = ch[0] / 2;
  // calm pad always present (strategic tension)
  if (k === 0 && bar % 2 === 0) { const L = s16 * 32; ch.forEach((f, i) => { musNote(t, 'sawtooth', f * (1 + (i - 1) * 0.003), L * 1.04, 0.038 + 0.016 * I, L * 0.3, 380 + 1000 * I); musNote(t, 'triangle', f * 0.5, L * 1.04, 0.048 + 0.02 * Math.min(1, I + 0.15), L * 0.25, 560); }); }
  // soft pulse during buildup / scouting
  if (I > 0.12 && k % 4 === 0) musNote(t, 'triangle', root, s16 * 3, 0.11 * Math.min(1, I * 1.7), 0.01, 400);
  // driving bass in engagements
  if (I > 0.38 && (k % 2 === 0 || I > 0.72)) musNote(t, 'sawtooth', k % 8 === 6 ? root * 1.5 : root, s16 * 1.5, 0.055 + 0.055 * I, 0.006, 240 + 780 * I, 4);
  // percussion bed → full kit as intensity rises
  if (I > 0.28) { if (k === 0 || (k === 10 && I > 0.48) || (k === 6 && I > 0.78)) musDrum(t, 108, 40, 0.42, 0.32 * Math.min(1, I + 0.25), 0.05); if (I > 0.48 && (k === 4 || k === 12)) musDrum(t, 190, 92, 0.2, 0.2 * I, 0.16); if (I > 0.62 && bar % 4 === 3 && k > 11) musDrum(t, 150 - (k - 12) * 14, 60, 0.24, 0.24 * I, 0.06); }
  if (I > 0.42 && k % 2 === 0) musHat(t, k % 4 === 2 ? 0.07 : 0.03, 0.032 * I);
  // brass hits in major fights
  if (I > 0.58 && bar % 2 === 0 && (k === 0 || k === 3 || k === 6 || (k === 10 && I > 0.8))) for (const m of [1, 1.5]) musBrass(t, ch[0] * m, s16 * (k === 6 ? 7 : 2.5), 0.048 * I);
  // sparse high bells while calm
  if (I < 0.32 && bar % 4 === 2 && (k === 0 || k === 6 || k === 10)) musNote(t, 'sine', ch[(k / 2) % 3 | 0] * 2, s16 * 8, 0.032, 0.02, 2400);
}
function musStinger(win) { // one-shot end fanfare layered under the SFX victory/defeat sting
  if (!AU.ctx || !AU.mus || MUS.sting) return; MUS.sting = 1; const t = AU.ctx.currentTime + 0.05, lv = musLevel() * 0.55;
  if (win) {
    [[0, 294], [0.2, 370], [0.4, 440], [0.7, 587], [1.1, 740]].forEach(([d, f], i) => { const L = i === 4 ? 1.4 : 0.35; musNote(t + d, 'sawtooth', f, L, 0.1 * lv, 0.02, 1400); musNote(t + d, 'triangle', f / 2, L, 0.14 * lv, 0.02, 700); });
  } else {
    [[0, 220], [0.45, 196], [0.9, 165], [1.4, 131]].forEach(([d, f], i) => { const L = i === 3 ? 1.6 : 0.5; musNote(t + d, 'sawtooth', f, L, 0.09 * lv, 0.05, 600); musNote(t + d, 'sine', f / 2, L, 0.16 * lv, 0.04, 400); });
  }
}
function musicFrame(dt) {
  if (!AU.ctx || !AU.mus || AU.ctx.state !== 'running') return; const c = AU.ctx, now = c.currentTime, lv = AU.muted ? 0 : musLevel();
  // end of match: fade beds and fire a stinger once
  if (G.over) {
    if (!MUS.end) { MUS.end = 1; musStinger(G.over === 'victory'); }
    const g = lv * lv * 0.25; AU.mus.gain.setTargetAtTime(g, now, 0.45); MUS.I += (0.08 - MUS.I) * Math.min(1, dt * 0.4); return;
  }
  if (MUS.end || MUS.sting) { MUS.end = 0; MUS.sting = 0; } // next match resets the end stinger
  const hot = Math.min(1, (R3.busy || 0) / 4.2), zone = (G.zones && G.zones.length) ? 0.58 : 0;
  const base = G.time < 45 ? 0.04 : G.time < 120 ? 0.14 : 0.22;
  const want = paused ? 0.05 : Math.max(base, hot, zone);
  // ease up faster into a fight than out of one (keeps triumphant peaks feeling earned)
  MUS.I += (want - MUS.I) * Math.min(1, dt * (want > MUS.I ? 0.85 : 0.12));
  const g = lv * lv * 0.9; if (Math.abs((MUS.g || 0) - g) > 0.002) { MUS.g = g; AU.mus.gain.setTargetAtTime(g, now, 0.25); }
  if (!lv && !(MUS.g > 0)) { MUS.next = 0; return; } const s16 = 60 / MUS.bpm / 4; if (!MUS.next || MUS.next < now - 0.3) { MUS.next = now + 0.08; MUS.step = Math.ceil(MUS.step / 32) * 32; }
  let guard = 0; while (MUS.next < now + 0.35 && guard++ < 8) { if (lv) musStep(MUS.next, MUS.step, MUS.I, s16); MUS.step++; MUS.next += s16; }
}
