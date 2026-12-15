'use strict';
// v7.9.42 (audit fix 8/8, Q10): slow-connection loading notice. Second script in index.html (tiny, right after js/prodgate.js).
// If the game scripts are still loading 3 s after this runs, html.ifSlow shows #loadInd ("Loading game… slow connection, hang on");
// js/main.js adds html.ifReady at DOMContentLoaded, which hides it for good. A timer (not a CSS animation) because browsers do not
// always repaint CSS animations while the page is still parsing. UI only: no network, no storage, no sim/replay effect.
(function () {
  if (typeof document === 'undefined') return;
  const de = document.documentElement;
  setTimeout(() => { if (!de.classList.contains('ifReady')) de.classList.add('ifSlow'); }, 3000);
  window.addEventListener('DOMContentLoaded', () => { de.classList.add('ifReady'); de.classList.remove('ifSlow'); });
})();
