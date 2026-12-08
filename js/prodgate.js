// v7.9.38 (audit fix 4/8): URL overrides and debug flags are OFF in production (the live site and the App Store app).
// Must be the FIRST script in index.html: it rewrites the address bar (history.replaceState) before any other script reads location.search, so
// ?unlock=, ?relays= / ?mqtt= / ?trackers= / ?turn= / ?strategies=, ?dbg ?ff ?auto ?fac ?preset ?stress ... have no effect there.
// Kept in production: room (invite link), name, key (private Map Builder key link, removed from the bar by editor.js), v (cache buster),
// motion=reduce|full (accessibility), analytics=0 / sentry=0 (opt-outs) and strategies=relay (what a "Hide my IP" invite link carries).
// Anywhere else (localhost, file://, a staging host) nothing changes, so the test suite and local dev keep every QA flag.
(function () {
  try {
    const L = window.location, C = window.Capacitor;
    const native = !!(C && (typeof C.isNativePlatform === 'function' ? C.isNativePlatform() : C.isNative));
    // QA harness only: the test suite fakes the app with a Capacitor stub and sets window.__IF_QA = true in an init script (before any page script),
    // so app-mode tests keep their QA flags. Nothing in a URL can set it, the real app never does, and it is ignored on the live site.
    const live = L.hostname === 'ironforgecreategm.github.io', qa = native && !live && window.__IF_QA === true;
    const prod = (native && !qa) || live;
    window.IF_PROD = prod;
    if (!prod || !L.search) return;
    const KEEP = { room: null, name: null, key: null, v: null, motion: /^(reduce|full)$/, analytics: /^0$/, sentry: /^0$/, strategies: /^relay$/ };
    const q = new URLSearchParams(L.search); let changed = false;
    for (const k of Array.from(new Set(q.keys()))) {
      const rule = Object.prototype.hasOwnProperty.call(KEEP, k) ? KEEP[k] : undefined;
      if (rule === undefined || (rule && !q.getAll(k).every(v => rule.test(v)))) { q.delete(k); changed = true; }
    }
    if (changed) window.history.replaceState(null, '', L.pathname + (q.toString() ? '?' + q.toString() : '') + L.hash);
  } catch (e) { /* never block the game */ }
})();
