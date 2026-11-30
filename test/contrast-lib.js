// v7.9.31 Sufficient Contrast audit helper (runs inside the page). For every visible piece of text (and form control) it works out
// the text colour and the colour behind it (stacking every ancestor's background colour/gradient, opacity and alpha), then the
// WCAG 2.x contrast ratio. Normal text needs 4.5:1, large text (>= 24 px, or >= 18.66 px bold) 3:1. Disabled controls and
// purely decorative glyphs are exempt (WCAG 1.4.3). Text sitting straight on the 3D battlefield is checked against both a very
// dark and a very bright ground (frost/desert maps), so it only passes with its own backing panel or a strong outline/shadow.
// Used by test/contrast-test.js:  page.evaluate(CONTRAST_AUDIT, label)
module.exports = function CONTRAST_AUDIT(label) {
  const parse = s => { const m = s && s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const all = s => (s.match(/rgba?\([^)]+\)/g) || []).map(parse);
  const over = (f, b) => [0, 1, 2].map(i => f[i] * f[3] + b[i] * (1 - f[3])).concat(1);
  const lum = c => { const v = c.slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const ratio = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
  const SCENE = [[8, 12, 10, 1], [226, 230, 222, 1]]; // darkest night ground .. brightest frost/desert ground
  const TITLE = [[3, 6, 10, 1], [30, 64, 104, 1], [56, 36, 24, 1]]; // title screen #03060a, under its blue glow + radar sweep + grid line, under the orange corner glow
  const vis = el => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return false; } return true; };
  const out = [];
  const els = [...document.querySelectorAll('body *')].filter(el => {
    if (/^(SCRIPT|STYLE|CANVAS|SVG|PATH|OPTION|NOSCRIPT|TEMPLATE)$/i.test(el.tagName)) return false;
    const direct = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length);
    const ctl = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && el.type !== 'range' && el.type !== 'checkbox' && el.type !== 'radio' && el.type !== 'file' && el.type !== 'hidden';
    return (direct || ctl) && vis(el); });
  for (const el of els) {
    const cs = getComputedStyle(el);
    let text = ([...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim() || el.value || el.placeholder || '').slice(0, 40);
    if (!/[\p{L}\p{N}]/u.test(text)) continue; // emoji / arrows / ✓ only: icons, not text
    if (el.closest('[data-logo]')) continue; // logo / brand name: no contrast minimum (WCAG 1.4.3 exception)
    let opacity = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) opacity *= +getComputedStyle(e).opacity;
    const filt = []; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const f = getComputedStyle(e).filter; if (f && f !== 'none') filt.push({ e, f }); }
    const fx = (c, owner) => { let o = c.slice(); for (const { e, f } of filt) { if (owner && !e.contains(owner)) continue;
        for (const m of f.matchAll(/(brightness|grayscale|saturate)\(([\d.]+)(%?)\)/g)) { const v = +m[2] / (m[3] ? 100 : 1);
          if (m[1] === 'brightness') o = [o[0] * v, o[1] * v, o[2] * v, o[3]];
          else { const g = 0.2126 * o[0] + 0.7152 * o[1] + 0.0722 * o[2], k = m[1] === 'grayscale' ? 1 - Math.min(1, v) : v; o = [0, 1, 2].map(i => Math.max(0, Math.min(255, g + (o[i] - g) * k))).concat(o[3]); } } }
      return o; };
    if (opacity < 0.05) continue;
    const disabled = el.disabled || el.closest('[disabled]') || el.getAttribute('aria-disabled') === 'true';
    // text colour(s)
    let fgs = [parse(cs.color)];
    if (/transparent|rgba\(0, 0, 0, 0\)/.test(cs.webkitTextFillColor) && /text/.test(cs.webkitBackgroundClip || cs.backgroundClip)) fgs = all(cs.backgroundImage);
    else if (cs.webkitTextFillColor && parse(cs.webkitTextFillColor) && cs.webkitTextFillColor !== cs.color) fgs = [parse(cs.webkitTextFillColor)];
    // background layers, innermost first
    const layers = []; let opaque = false, img = false, onScene = false;
    const onTitle = !!el.closest('#titleScreen');
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (e.id === 'titleScreen') break; // the title's glow, radar sweep and grid are siblings painted over its #03060a: use the TITLE grounds
      if (e.id === 'app') { onScene = true; break; } // #app holds the 3D battlefield canvas: anything still see-through here sits on the map
      const s = getComputedStyle(e), bc = parse(s.backgroundColor);
      const g = s.backgroundImage && s.backgroundImage !== 'none' && !/text/.test(s.webkitBackgroundClip || s.backgroundClip) ? s.backgroundImage : null;
      if (g) { if (/url\(/.test(g)) img = true; const cols = all(g); if (cols.length) layers.push({ multi: cols.map(c => fx(c, e)) }); if (cols.length && cols.every(c => c[3] >= 0.99)) { opaque = true; break; } }
      if (bc && bc[3] > 0) { layers.push({ c: fx(bc, e) }); if (bc[3] >= 0.99) { opaque = true; break; } }
    }
    let bases = [[0, 0, 0, 1]];
    if (!opaque && onTitle) bases = TITLE;
    else if (!opaque && onScene) bases = SCENE;
    else if (!opaque) { const body = parse(getComputedStyle(document.body).backgroundColor); const inMatch = getComputedStyle(document.getElementById('titleScreen') || document.body).display === 'none' && getComputedStyle(document.getElementById('menu') || document.body).display === 'none';
      bases = inMatch ? SCENE : (body && body[3] > 0.99 ? [body] : SCENE); }
    let bgs = bases;
    for (let i = layers.length - 1; i >= 0; i--) { const L = layers[i]; const nb = []; for (const b of bgs) for (const c of (L.multi || [L.c])) nb.push(over(c, b)); bgs = nb; }
    let worst = Infinity, wf = null, wb = null;
    fgs = fgs.map(f => fx(f, null));
    for (const f of fgs) for (const b of bgs) { const r = ratio(over([f[0], f[1], f[2], f[3] * opacity], b), b); if (r < worst) { worst = r; wf = f; wb = b; } }
    const px = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700, large = px >= 24 || (px >= 18.66 && bold);
    const shadow = cs.textShadow && cs.textShadow !== 'none' ? cs.textShadow : '';
    const need = large ? 3 : 4.5;
    const id = el.id ? '#' + el.id : (el.className && typeof el.className === 'string' ? el.tagName.toLowerCase() + '.' + el.className.split(' ')[0] : el.tagName.toLowerCase()) + (el.closest('[id]') ? ' in #' + el.closest('[id]').id : '');
    out.push({ label, id, text, ratio: Math.round(worst * 100) / 100, need, px, bold, disabled: !!disabled, img, shadow: !!shadow,
      fg: wf && wf.map(x => Math.round(x * 100) / 100).join(','), bg: wb && wb.map(Math.round).join(','), opacity: Math.round(opacity * 100) / 100 });
  }
  return out;
};
