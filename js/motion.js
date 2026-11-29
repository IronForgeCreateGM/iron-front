// v7.9.30 Reduce Motion (accessibility; App Store "Accessibility Nutrition Labels" -> Reduced Motion).
// iPhone/iPad/Mac pass the system setting (Settings > Accessibility > Motion > Reduce Motion) to the web view as the
// CSS media feature prefers-reduced-motion. When it is on (or the player picks "On" in Settings > Reduce motion):
//   - no camera shake (explosions, warheads, Grand Cannon, boss waves, footsteps of big walkers),
//   - the title screen's spinning radar sweep, moving grid, drifting background and pulsing button stand still,
//   - menu / How to play cards / title flags fade in instead of sliding and scaling.
// Game play is untouched: units, explosions, arcs, alerts and announcements still show (they carry meaning).
// Render/UI only: never touches the sim, AI, RNG or replays (shake used Math.random, not the game RNG).
// Setting: 'auto' (follow the device, default) / 'on' / 'off', kept on this device only (localStorage ifReduceMotion).
// ?motion=reduce / ?motion=full force it for QA without saving.
(function () {
  const KEY = 'ifReduceMotion', OK = { auto: 1, on: 1, off: 1 };
  let pref = 'auto'; try { const s = localStorage.getItem(KEY); if (OK[s]) pref = s; } catch (e) {}
  let qa = null; try { const q = new URLSearchParams(location.search).get('motion'); if (q === 'reduce') qa = 'on'; else if (q === 'full') qa = 'off'; } catch (e) {}
  let mq = null; try { mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch (e) {}
  const M = window.IF_MOTION = {
    pref: qa || pref,
    system() { return !!(mq && mq.matches); },
    reduced() { return M.pref === 'on' || (M.pref === 'auto' && M.system()); },
    set(v) { if (!OK[v]) v = 'auto'; M.pref = v; try { localStorage.setItem(KEY, v); } catch (e) {} M.apply(); },
    apply() { const r = M.reduced(), h = document.documentElement; h.classList.toggle('reduceMotion', r); if (r && window.R3) window.R3.shake = 0; return r; }
  };
  M.apply();
  // Settings > Reduce motion (the select is in index.html above this script; wired here so it works from the menu before any match)
  function wire() { const sel = document.getElementById('setMotion'); if (!sel || sel.__ifm) return; sel.__ifm = 1; sel.value = M.pref; sel.addEventListener('change', () => M.set(sel.value)); }
  wire(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  if (mq) { const f = () => M.apply(); if (mq.addEventListener) mq.addEventListener('change', f); else if (mq.addListener) mq.addListener(f); }
})();
