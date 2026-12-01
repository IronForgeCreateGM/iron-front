'use strict';
// v7.9.32 Team shapes (accessibility; App Store "Accessibility Nutrition Labels" -> Differentiate Without Color Alone).
// Every player gets a shape as well as a colour, picked by player slot (slot 1 circle, 2 triangle, 3 square, 4 diamond,
// 5 star, 6 cross, 7 down triangle, 8 x; picked so they still differ at minimap size). All teams keep the same building and unit look; the shape is only a badge:
//   - a small badge on each building and next to every health bar in the battlefield overlay (2D canvas, not the 3D scene),
//   - buildings, units and oil derricks drawn as shapes on the minimap, with "You" + your shape in its corner,
//   - the end screen table and the army value graph.
// Render/UI only: never touches the sim, AI, RNG, stats or replays.
// Setting: Settings > Team shapes On (default) / Off, kept on this device only (localStorage ifTeamShapes).
// ?tshape=1 / ?tshape=0 force it for QA without saving.
(function () {
  const KEY = 'ifTeamShapes', OK = { on: 1, off: 1 };
  const NAMES = ['circle', 'triangle', 'square', 'diamond', 'star', 'cross', 'down triangle', 'x'];
  const GLYPHS = ['●', '▲', '■', '◆', '★', '✚', '▼', '✖'];
  let pref = 'on'; try { const s = localStorage.getItem(KEY); if (OK[s]) pref = s; } catch (e) {}
  let qa = null; try { const q = new URLSearchParams(location.search).get('tshape'); if (q === '1') qa = 'on'; else if (q === '0') qa = 'off'; } catch (e) {}
  function poly(x, cx, cy, r, n, rot) { for (let i = 0; i < n; i++) { const a = rot + i * Math.PI * 2 / n, px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.closePath(); }
  const T = window.IF_TSHAPE = {
    NAMES, GLYPHS,
    pref: qa || pref,
    on() { return T.pref === 'on'; },
    set(v) { if (!OK[v]) v = 'on'; T.pref = v; try { localStorage.setItem(KEY, v); } catch (e) {} document.documentElement.classList.toggle('teamShapes', T.on()); },
    idx(team) { return ((team | 0) % 8 + 8) % 8; },
    name(team) { return NAMES[T.idx(team)]; },
    glyph(team) { return GLYPHS[T.idx(team)]; },
    // path of the team's shape centred at cx,cy with "radius" r (no fill/stroke)
    path(x, team, cx, cy, r) {
      x.beginPath();
      switch (T.idx(team)) {
        case 0: x.arc(cx, cy, r * 0.9, 0, Math.PI * 2); break;
        case 1: poly(x, cx, cy + r * 0.18, r * 1.12, 3, -Math.PI / 2); break;
        case 2: x.rect(cx - r * 0.8, cy - r * 0.8, r * 1.6, r * 1.6); break;
        case 3: poly(x, cx, cy, r * 1.08, 4, -Math.PI / 2); break;
        case 4: for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.5 : r * 1.12; i ? x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : x.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.closePath(); break;
        case 5: { const a = r * 0.36, b = r * 0.95; x.moveTo(cx - a, cy - b); x.lineTo(cx + a, cy - b); x.lineTo(cx + a, cy - a); x.lineTo(cx + b, cy - a); x.lineTo(cx + b, cy + a); x.lineTo(cx + a, cy + a); x.lineTo(cx + a, cy + b); x.lineTo(cx - a, cy + b); x.lineTo(cx - a, cy + a); x.lineTo(cx - b, cy + a); x.lineTo(cx - b, cy - a); x.lineTo(cx - a, cy - a); x.closePath(); break; }
        case 6: poly(x, cx, cy - r * 0.18, r * 1.12, 3, Math.PI / 2); break;
        default: { const a = r * 0.3, b = r * 0.95, p = [[-b, -b + a], [-b + a, -b], [0, -a], [b - a, -b], [b, -b + a], [a, 0], [b, b - a], [b - a, b], [0, a], [-b + a, b], [-b, b - a], [-a, 0]]; p.forEach(([u, v], i) => i ? x.lineTo(cx + u, cy + v) : x.moveTo(cx + u, cy + v)); x.closePath(); }
      }
    },
    // filled badge: team colour with a dark outline (reads on snow, sand and grass)
    draw(x, team, cx, cy, r, fill, line) {
      T.path(x, team, cx, cy, r);
      x.fillStyle = fill || (typeof MMCOL !== 'undefined' && MMCOL[team]) || '#dddddd'; x.fill();
      x.lineWidth = line == null ? Math.max(1, r * 0.32) : line; x.strokeStyle = 'rgba(0,0,0,.85)'; x.stroke();
    },
    // HTML: <span class="tshape">▲</span> in the team colour (aria-label = the shape's name)
    html(team, col) { if (!T.on()) return ''; return `<span class="tshape" aria-label="${NAMES[T.idx(team)]}" style="color:${col || (typeof MMCOL !== 'undefined' && MMCOL[team]) || '#ddd'}">${GLYPHS[T.idx(team)]}</span> `; }
  };
  document.documentElement.classList.toggle('teamShapes', T.on());
  // Settings > Team shapes (the select is in index.html above this script)
  function wire() { const sel = document.getElementById('setTShape'); if (!sel || sel.__ift) return; sel.__ift = 1; sel.value = T.pref; sel.addEventListener('change', () => T.set(sel.value)); }
  wire(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
})();
