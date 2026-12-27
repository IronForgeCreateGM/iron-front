'use strict';
// ===== Terrain: smoothed heightfield, splat shader, water, foliage, fog overlay =====
const HR = 4; let HW = MW * HR + 1, HH = MH * HR + 1; // heightfield resolution (verts)
let HF = null;
const GLSL_NOISE = `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), u.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), u.x), u.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03 + 17.1; a *= 0.5; } return s; }
`;
const LVL_H = 1.5; // world height per elevation level
function lvlAt(x, y) { // bilinear level (smooth ramps)
  const fx = Math.max(0, Math.min(MW - 1.001, x - 0.5)), fy = Math.max(0, Math.min(MH - 1.001, y - 0.5)), x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, i = y0 * MW + x0, L = G.lvl;
  return (L[i] * (1 - tx) + L[Math.min(L.length - 1, i + 1)] * tx) * (1 - ty) + (L[Math.min(L.length - 1, i + MW)] * (1 - tx) + L[Math.min(L.length - 1, i + MW + 1)] * tx) * ty; }
function heightAt(x, y) {
  const fx = Math.max(0, Math.min(HW - 1.001, x * HR)), fy = Math.max(0, Math.min(HH - 1.001, y * HR));
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, i = y0 * HW + x0;
  return (HF[i] * (1 - tx) + HF[i + 1] * tx) * (1 - ty) + (HF[i + HW] * (1 - tx) + HF[i + HW + 1] * tx) * ty;
}
function buildHeightfield() {
  HW = MW * HR + 1; HH = MH * HR + 1; const R = mkRng(G.opts.seed + 11); HF = new Float32Array(HW * HH);
  const tileAt = (x, y) => G.map[Math.max(0, Math.min(MH - 1, y)) * MW + Math.max(0, Math.min(MW - 1, x))];
  const DK = G.dkCls; // v7.9.1 Delta of Kings: classify water/ford per vertex from the smooth river shape (no tile staircase on the diagonal banks)
  for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) { let t = tileAt(Math.floor((x - 0.5) / HR + 0.0001), Math.floor((y - 0.5) / HR + 0.0001)); if (DK && t !== 1) { const c = DK(x / HR, y / HR); t = c === 2 ? 2 : c === 3 ? 3 : 0; } const tx = Math.max(0, Math.min(MW - 1, Math.floor((x - 0.5) / HR + 0.0001))), ty = Math.max(0, Math.min(MH - 1, Math.floor((y - 0.5) / HR + 0.0001))), L = G.lvl[ty * MW + tx] * LVL_H; HF[y * HW + x] = (t === 1 && G.void && G.void[ty * MW + tx] ? 0 : t === 1 ? (G.lpit && G.lpit[ty * MW + tx] ? -0.15 : G.desert ? (G.mud && G.mud[ty * MW + tx] ? 0.15 : G.rim && G.rim[ty * MW + tx] ? 0.35 : 2.7) : 2.0) : t === 2 ? -1.1 : t === 3 ? -0.45 : G.desert && G.wadi && G.wadi[ty * MW + tx] ? -0.45 : 0) + L; }
  const blur = (r) => { const tmp = new Float32Array(HF.length);
    for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const xx = Math.max(0, Math.min(HW - 1, x + k)); s += HF[y * HW + xx]; n++; } tmp[y * HW + x] = s / n; }
    for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const yy = Math.max(0, Math.min(HH - 1, y + k)); s += tmp[yy * HW + x]; n++; } HF[y * HW + x] = s / n; } };
  blur(2); blur(2);
  // detail noise (stronger on rock), keep walkable tiles near 0
  const n2 = (x, y, f) => Math.sin(x * f * 1.7 + Math.sin(y * f * 1.3)) * Math.cos(y * f * 1.1 + Math.sin(x * f * 0.7));
  for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) {
    const i = y * HW + x, h = HF[i], wx = x / HR, wy = y / HR, rock = Math.max(0, Math.min(1, h / 1.2));
    HF[i] = h + rock * (n2(wx, wy, 0.9) * 0.35 + n2(wx, wy, 2.3) * 0.15 + 0.4 * rock) + (1 - rock) * n2(wx, wy, 0.6) * 0.03;
    let t = tileAt(Math.floor(wx), Math.floor(wy)); if (DK && t !== 1) { const c = DK(wx, wy); t = c === 4 ? 0 : c; } const L = lvlAt(wx, wy) * LVL_H; if (t === 0) HF[i] = Math.max(L - 0.22, Math.min(HF[i], L + 0.25 + (HF[i] - L) * 0.2)); // v7.9.1: Delta of Kings fords sit just under the water
  }
  if (G.void) moonHeights(n2);
}
// v7.9.0 Shattered Moon (render-only): jagged rock cliffs dropping into space + impact craters on the plateaus.
// Uses its own render RNG; sim state is untouched (units still stand at heightAt, which only moves a few cm in a crater).
function moonHeights(n2) {
  // smooth walkable mask at vertex resolution -> rounded, noise-jagged rim (not tile steps); carve a steep cliff on the space side only
  const M = new Float32Array(HW * HH), T = new Float32Array(HW * HH), tv = (x, y) => { const tx = Math.max(0, Math.min(MW - 1, Math.floor((x - 0.5) / HR + 0.0001))), ty = Math.max(0, Math.min(MH - 1, Math.floor((y - 0.5) / HR + 0.0001))); return ty * MW + tx; };
  for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) M[y * HW + x] = G.void[tv(x, y)] ? 0 : 1;
  for (let pass = 0; pass < 2; pass++) { const r = 3;
    for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) { let s = 0; for (let k = -r; k <= r; k++) s += M[y * HW + Math.max(0, Math.min(HW - 1, x + k))]; T[y * HW + x] = s / (2 * r + 1); }
    for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) { let s = 0; for (let k = -r; k <= r; k++) s += T[Math.max(0, Math.min(HH - 1, y + k)) * HW + x]; M[y * HW + x] = s / (2 * r + 1); } }
  for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) { const i = y * HW + x, wx = x / HR, wy = y / HR, ti = tv(x, y); if (!G.void[ti]) continue;
    const e = M[i] - 0.5 + n2(wx * 1.7 + 3.1, wy * 1.7, 0.9) * 0.2 + n2(wx, wy, 2.6) * 0.1 + n2(wx - 4.4, wy, 6.3) * 0.05; if (e > 0.02) { HF[i] = Math.max(HF[i], 0) + 0.05 + n2(wx, wy, 5.0) * 0.08; continue; } // rock lip
    const dep = Math.min(1, -e / 0.22); HF[i] = -8 * dep * (0.85 + 0.15 * dep) + (n2(wx, wy, 0.7) * 1.3 + n2(wx + 7.3, wy - 2.1, 1.9) * 0.6 + n2(wx, wy, 4.1) * 0.12) * Math.min(1, dep * 2) * (1 - dep * 0.3); }
  const R = mkRng((G.opts.seed | 0) + 313), near = (x, y) => (G.starts || []).some(s => Math.hypot(s[0] - x, s[1] - y) < 7.5);
  for (let k = 0; k < 900; k++) { const cx = 2 + R() * (MW - 4), cy = 2 + R() * (MH - 4), r = 0.9 + R() ** 2.4 * 6.5; if (G.map[Math.floor(cy) * MW + Math.floor(cx)] !== 0 || near(cx, cy)) continue;
    const dpth = 0.3 * Math.min(1, r / 3), x0 = Math.max(0, Math.floor((cx - r * 1.7) * HR)), x1 = Math.min(HW - 1, Math.ceil((cx + r * 1.7) * HR)), y0 = Math.max(0, Math.floor((cy - r * 1.7) * HR)), y1 = Math.min(HH - 1, Math.ceil((cy + r * 1.7) * HR));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const wx = x / HR, wy = y / HR, ti = Math.floor(wy) * MW + Math.floor(wx); if (ti < 0 || ti >= MW * MH || G.map[ti] !== 0) continue;
      const d = Math.hypot(wx - cx, wy - cy) / r; if (d > 1.7) continue;
      HF[y * HW + x] += (d < 1 ? (d * d - 1) * dpth : 0) + dpth * 0.45 * Math.exp(-(((d - 1) / 0.22) ** 2)) + (d > 1 ? dpth * 0.12 * Math.exp(-(d - 1) * 3) : 0); } }
}
function moonFlatten() { // after the mesh is built: other systems (air units, fx, fog) see flat ground over space instead of the cliff bottoms
  for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) { const tx = Math.max(0, Math.min(MW - 1, Math.floor((x - 0.5) / HR + 0.0001))), ty = Math.max(0, Math.min(MH - 1, Math.floor((y - 0.5) / HR + 0.0001)));
    if (G.void[ty * MW + tx]) { const i = y * HW + x; HF[i] = Math.max(HF[i], -0.3); } } }
function terrainMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.5 });
  m.extensions = { derivatives: true };
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 splat;\nvarying vec4 vSplat;\nvarying vec3 vW;\nvarying vec3 vWN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSplat = splat; vW = (modelMatrix * vec4(transformed,1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    Object.assign(sh.uniforms, texUniforms());
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vSplat;\nvarying vec3 vW;\nvarying vec3 vWN;\n' + GLSL_NOISE + TEX_GLSL_HEAD)
      .replace('#include <map_fragment>', `
        vec2 q = vW.xz; vec3 tNrm = vec3(0.0);
        float fwq = length(fwidth(q)); float n1 = fbm(q * 0.35), n2 = fbm(q * 1.7 + 3.1), n3 = mix(0.5, vnoise(q * 9.0), clamp(1.0 - fwq * 9.0 * 0.6, 0.0, 1.0)), n4 = mix(0.5, vnoise(q * 31.0), clamp(1.0 - fwq * 31.0 * 0.6, 0.0, 1.0));
        vec4 w = vSplat; w.y *= 0.7 + 0.6*n2; w.x *= 0.8 + 0.4*n1; w = max(w, vec4(0.0)); w /= max(0.0001, w.x+w.y+w.z+w.w);
        w = pow(w, vec4(1.6)); w /= (w.x+w.y+w.z+w.w);
        #if TEXQ == 0
        // v7.11 Pass 2: multi-tone grass + stratified cliff rock (slope-aware)
        float slope = 1.0 - clamp(vWN.y, 0.0, 1.0);
        vec3 grass = mix(vec3(0.055,0.12,0.028), vec3(0.14,0.22,0.055), n1) * (0.75 + 0.4*n3) * (0.88 + 0.22*n4);
        grass = mix(grass, vec3(0.20,0.24,0.07), smoothstep(0.4, 0.7, n2) * 0.35); // olive patches
        grass = mix(grass, vec3(0.28,0.26,0.10), smoothstep(0.62, 0.82, n1) * 0.4); // dry sunlit tips
        vec3 dirt = mix(vec3(0.14,0.09,0.045), vec3(0.26,0.17,0.09), n2) * (0.72 + 0.48*n3);
        float band = fract(vW.y * 2.4 + n1 * 1.8 + fbm(q * 0.8) * 0.5);
        vec3 rockDeep = mix(vec3(0.09,0.085,0.08), vec3(0.18,0.16,0.145), n2);
        vec3 rockMid = mix(vec3(0.20,0.18,0.16), vec3(0.34,0.30,0.26), n3);
        vec3 rockLite = mix(vec3(0.32,0.29,0.25), vec3(0.42,0.38,0.32), n4);
        vec3 rock = mix(rockDeep, rockMid, smoothstep(0.25, 0.55, band));
        rock = mix(rock, rockLite, smoothstep(0.65, 0.9, band) * (1.0 - slope * 0.5));
        rock *= 0.72 + 0.35 * vnoise(q * 6.0 + vW.y * 4.0);
        rock *= 1.0 - slope * 0.22 * (0.5 + 0.5 * sin(vW.y * 14.0 + n2 * 8.0)); // crevice darken on cliffs
        vec3 sand = mix(vec3(0.36,0.30,0.18), vec3(0.50,0.42,0.27), n3);
        #if THEME == 1
          grass = mix(vec3(0.46,0.5,0.56), vec3(0.66,0.7,0.76), n1) * (0.85 + 0.2*n3); dirt = mix(vec3(0.30,0.30,0.32), vec3(0.45,0.46,0.5), n2); sand = vec3(0.55,0.62,0.7); rock = mix(rock, vec3(0.5,0.55,0.6), 0.35);
        #elif THEME == 2
          grass = mix(vec3(0.07,0.06,0.055), vec3(0.16,0.13,0.11), n1) * (0.8 + 0.35*n3); dirt = mix(vec3(0.2,0.1,0.05), vec3(0.32,0.16,0.07), n2); rock = rock * vec3(0.7,0.62,0.58);
        #elif THEME == 3
          { float rip = 0.5 + 0.5*sin(q.x*2.3 + q.y*0.9 + n1*9.0);
          grass = mix(vec3(0.42,0.29,0.15), vec3(0.56,0.41,0.22), n1) * (0.86 + 0.18*n3) * (0.94 + 0.08*rip); grass = mix(grass, vec3(0.36,0.27,0.16), smoothstep(0.6, 0.8, n2) * 0.5);
          dirt = mix(vec3(0.27,0.17,0.09), vec3(0.38,0.25,0.13), n2) * (0.8 + 0.35*n3); sand = mix(vec3(0.62,0.5,0.32), vec3(0.72,0.6,0.4), n3) * (0.92 + 0.1*rip);
          rock = rock * vec3(1.55,1.12,0.8) * (0.9 + 0.25*smoothstep(0.3, 0.7, fract(vW.y*1.6 + n1*0.6))); }
        #elif THEME == 6
          grass = mix(vec3(0.15,0.15,0.15), vec3(0.27,0.265,0.26), n1) * (0.8 + 0.3*n3) * (0.9 + 0.2*n4); dirt = mix(vec3(0.09,0.09,0.09), vec3(0.16,0.155,0.15), n2) * (0.8 + 0.3*n3);
          rock = mix(vec3(0.08,0.08,0.085), vec3(0.22,0.215,0.21), n2) * (0.7 + 0.5*vnoise(q*5.0 + vW.y*3.0)); sand = mix(vec3(0.26,0.255,0.25), vec3(0.34,0.335,0.33), n3);
        #endif
        #endif
        ` + TEX_GLSL_COLOR + `
        #if THEME == 4
          { float lu = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); diffuseColor.rgb = mix(vec3(lu) * vec3(0.78, 0.74, 1.15), diffuseColor.rgb * vec3(0.6, 0.55, 0.9), 0.35) * 0.85;
            diffuseColor.rgb += vec3(0.25, 0.45, 0.9) * step(0.992, hash12(floor(q * 5.0))) * w.x * 0.6; }
        #elif THEME == 5
          { float lu = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); diffuseColor.rgb = mix(vec3(lu) * vec3(0.9, 0.95, 1.02), diffuseColor.rgb, 0.15);
            vec2 pg = abs(fract(q * 0.5) - 0.5); float sm = fwidth(q.x) * 0.5 + 0.01, seam = 1.0 - smoothstep(0.0, sm + 0.02, 0.5 - max(pg.x, pg.y));
            diffuseColor.rgb *= 1.0 - seam * 0.45 * (1.0 - w.z); diffuseColor.rgb += vec3(0.1, 0.55, 0.65) * seam * step(0.86, hash12(floor(q * 0.5))) * (1.0 - w.z) * 0.5; }
        #endif
        float tRock = w.z; float tGrass = w.x;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.62, 0.68), w.w * smoothstep(0.15, 0.55, n3) * 0.55);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.96, 0.62, tRock) - n4*0.1; roughnessFactor = mix(roughnessFactor, 0.55, w.w * 0.35);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #if TEXQ == 0
        { float hb = (fbm(q*2.0)*(0.04 + 0.45*tRock) + vnoise(q*11.0)*0.01 + vnoise(vec2(vW.y*3.0, q.x)*2.0)*0.02*tRock) * clamp(1.0 - fwq * 4.0, 0.0, 1.0);
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float dhx = dFdx(hb), dhy = dFdy(hb);
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
          vec3 grad = sign(det) * (dhx * r1 + dhy * r2); normal = normalize(abs(det) * normal - grad * (2.8 + 2.2 * tRock)); }
        #endif` + TEX_GLSL_NORMAL);
    fowPatch(sh);
  };
  m.defines = { THEME: { grass: 0, frost: 1, volcano: 2, desert: 3, space: 4, mech: 5, moon: 6 }[mapTh()] || 0, TEXQ: 0 }; m.customProgramCacheKey = () => 'terrain4_' + m.defines.THEME + '_' + m.defines.TEXQ;
  TEX.mats = [m]; TEX.ready = ''; texLoad(); // v7.6.2: swap in the texture set when it arrives
  return m;
}
function wearMap() { // v7.6.2 render-only: BFS tracks start->centre / start->nearest expansions on walkable tiles, blurred (no sim state touched)
  const N = MW * MH, ok = i => G.map[i] !== 1 && (G.map[i] !== 2 || (G.bridge && G.bridge[i])), W = new Float32Array(N), R = mkRng((G.opts.seed | 0) + 77);
  const bfs = src => { const par = new Int32Array(N).fill(-1), q = new Int32Array(N); let h = 0, t = 0; par[src] = src; q[t++] = src;
    while (h < t) { const c = q[h++], cx = c % MW, cy = (c / MW) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue; const k = ny * MW + nx; if (par[k] >= 0 || !ok(k)) continue; if (dx && dy && (!ok(cy * MW + nx) || !ok(ny * MW + cx))) continue; par[k] = c; q[t++] = k; } } return par; };
  const tid = (x, y) => Math.max(0, Math.min(MH - 1, Math.floor(y))) * MW + Math.max(0, Math.min(MW - 1, Math.floor(x)));
  const near = (x, y) => { let b = tid(x, y); if (ok(b)) return b; for (let r = 1; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const k = tid(x + dx, y + dy); if (ok(k)) return k; } return b; };
  const sites = (G.sites || []).filter(s => s.k !== 'main'), starts = G.starts || [];
  for (const [sx, sy] of starts) { const par = bfs(near(sx, sy)), goals = [[MW / 2, MH / 2]];
    sites.map(s => [s.x, s.y, Math.hypot(s.x - sx, s.y - sy)]).sort((a, b) => a[2] - b[2]).slice(0, 2).forEach(s => goals.push(s));
    for (const [gx, gy] of goals) { let c = near(gx, gy), guard = N; if (par[c] < 0) continue; while (c !== par[c] && guard--) { W[c] = 1; c = par[c]; } } }
  for (let i = 0; i < N; i++) { const l = G.lvl ? G.lvl[i] % 1 : 0; if (l > 0.05 && l < 0.95 && ok(i)) W[i] = Math.max(W[i], 0.9); } // ramps
  const T = new Float32Array(N); for (let pass = 0; pass < 2; pass++) { for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { let s = 0, c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue; s += W[yy * MW + xx]; c++; } T[y * MW + x] = s / c; } W.set(T); }
  for (let i = 0; i < N; i++) W[i] = Math.min(1, W[i] * (1.5 + R() * 0.9)) * (mapTh() === 'frost' ? 0.75 : 0.85);
  return W; }
// v7.9.9 iPhone polish (render only, sim untouched): the 224x224 maps were one ~1.6M-triangle terrain mesh drawn whole every
// frame. On phones (touch UI on) big maps build the mesh at 2 verts/tile (~400k tris) and split it into 28x28-tile pieces so
// three.js frustum-culls what is off screen. Desktop keeps the full 4 verts/tile single mesh. ?tres=1..4 / ?tchunk=0|1 for QA.
function terrainBig() { return MW * MH > 160 * 160; }
function terrainPhone() { if (typeof MOB === 'undefined') return false; if (MOB.on || MOB.set) return MOB.on; // link/URL starts run before mobile.js's load handler: same decision it will make
  let sv = null; try { sv = localStorage.getItem('ifMobile'); } catch (e) {} const qm = typeof QS !== 'undefined' ? QS.get('mobile') : null; return qm != null ? qm === '1' : sv != null ? sv === '1' : mobDetect(); }
function terrainMeshRes() { const q = typeof QS !== 'undefined' && QS.get('tres'); if (q) return Math.max(1, Math.min(HR, q | 0 || HR)); return terrainPhone() && terrainBig() ? 2 : HR; }
function terrainChunked() { const q = typeof QS !== 'undefined' && QS.get('tchunk'); if (q != null && q !== '') return q === '1'; return terrainPhone(); } // v7.9.14: phones cull the terrain in pieces on every map (normal maps keep full 4 verts/tile detail; ~60% fewer terrain triangles drawn per frame)
function terrainChunks(geo, mat) {
  const CS = 28, NX = Math.ceil(MW / CS), NY = Math.ceil(MH / CS), pos = geo.attributes.position, ix = geo.index.array, lists = [];
  for (let k = 0; k < NX * NY; k++) lists.push([]);
  for (let t = 0; t < ix.length; t += 3) { const a = ix[t], b = ix[t + 1], c = ix[t + 2], cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    const k = Math.min(NY - 1, Math.max(0, Math.floor(cz / CS))) * NX + Math.min(NX - 1, Math.max(0, Math.floor(cx / CS))); lists[k].push(a, b, c); }
  const grp = new THREE.Group(); grp.name = 'terrain';
  for (const L of lists) { if (!L.length) continue; const g = new THREE.BufferGeometry();
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(L);
    const bb = new THREE.Box3(); bb.makeEmpty(); const v = new THREE.Vector3(); for (let i = 0; i < L.length; i++) bb.expandByPoint(v.fromBufferAttribute(pos, L[i]));
    g.boundingBox = bb; g.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); grp.add(m); }
  return grp;
}
function phoneThin(list, keep) { // v7.9.9: whole-map instanced props are drawn every frame (no culling); thin them on phones on the big maps. Hash, not the render RNG.
  if (!(terrainPhone() && terrainBig()) || (typeof QS !== 'undefined' && QS.get('thin') === '0')) return list; let n = 0;
  for (let j = 0; j < list.length; j++) { let h = Math.imul(j + 1, 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; if ((h >>> 0) / 4294967296 < keep) list[n++] = list[j]; }
  list.length = n; return list; }
function buildTerrain3() {
  buildHeightfield();
  const TR = terrainMeshRes(); R3.terrainRes = TR; // v7.9.9: phones build the 224x224 maps at 2 verts/tile (heights still come from the full heightfield)
  const geo = new THREE.PlaneGeometry(MW, MH, MW * TR, MH * TR); geo.rotateX(-Math.PI / 2); geo.translate(MW / 2, 0, MH / 2);
  const pos = geo.attributes.position, n = pos.count;
  // PlaneGeometry vertex order: rows from z=0 (after rotation) ... compute from coords
  for (let i = 0; i < n; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  const nor = geo.attributes.normal, spl = new Float32Array(n * 4), col = new Float32Array(n * 3);
  // ore mask blurred
  const oreAt = (x, y) => { let s = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const tx = Math.floor(x + dx * 0.6), ty = Math.floor(y + dy * 0.6); if (inb(tx, ty) && G.oreMax[ty * MW + tx] > 0) s++; } return s / 9; };
  const WR = R3.wear = wearMap(), wearAt = (x, y) => { const fx = Math.max(0, Math.min(MW - 1.001, x - 0.5)), fy = Math.max(0, Math.min(MH - 1.001, y - 0.5)), x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0, k = y0 * MW + x0;
    return (WR[k] * (1 - tx) + WR[k + 1] * tx) * (1 - ty) + (WR[k + MW] * (1 - tx) + WR[k + MW + 1] * tx) * ty; };
  const nearWater = (x, z) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const tx = Math.floor(x + dx * 0.7), ty = Math.floor(z + dy * 0.7); if (inb(tx, ty) && G.map[ty * MW + tx] === 2 && !(G.bridge && G.bridge[ty * MW + tx])) return true; } return false; };
  const DIRS = []; for (let k = 0; k < 8; k++) DIRS.push([Math.cos(k * Math.PI / 4 + 0.2), Math.sin(k * Math.PI / 4 + 0.2)]);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = pos.getY(i), ny = nor.getY(i);
    const hl = h - lvlAt(x, z) * LVL_H; let rock = Math.max(0, Math.min(1, (0.93 - ny) / 0.15)) * (lvlAt(x, z) % 1 > 0.05 && lvlAt(x, z) % 1 < 0.95 ? 0.25 : 1) + Math.max(0, Math.min(1, (hl - 0.6) / 0.6));
    let sand = hl < -0.1 ? Math.min(1, (-0.1 - hl) / 0.3) : 0, dirt = oreAt(x, z) * 1.2; if (G.wadi && G.wadi[Math.min(MH - 1, Math.floor(z)) * MW + Math.min(MW - 1, Math.floor(x))]) sand = Math.max(sand, 0.85);
    rock = Math.min(1, rock); if (G.void) { const vti = Math.min(MH - 1, Math.floor(z)) * MW + Math.min(MW - 1, Math.floor(x)); if (G.map[vti] !== 0 && h < -0.3) { rock = 1; sand = 0; dirt = 0; } else if (G.map[vti] === 0) rock = Math.max(0, Math.min(1, (0.8 - ny) / 0.15)); } // v7.9.0: crater bowls stay regolith
    { const wr = wearAt(x, z) * (1 - rock) * (1 - sand); dirt = Math.max(dirt, wr); } // v7.6.2 worn tracks between bases, expansions, ramps and the centre
    const grass = Math.max(0, 1 - rock - sand - dirt);
    spl.set([grass, dirt, rock, sand], i * 4);
    // cavity AO: compare with neighborhood
    const avg = (heightAt(x + 1, z) + heightAt(x - 1, z) + heightAt(x, z + 1) + heightAt(x, z - 1)) / 4;
    let ao = Math.max(0.3, Math.min(1, 1 - (avg - h) * 0.9));
    { let occ = 0; for (const [dx, dz] of DIRS) { let m = 0; for (const r of [0.6, 1.4, 2.8]) m = Math.max(m, (heightAt(x + dx * r, z + dz * r) - h) / r); occ += Math.atan(Math.max(0, m)); } // v7.6.2 baked horizon AO
      ao *= 1 - Math.min(0.55, occ / 8 / 1.5708 * 1.1); }
    if (hl < -0.05 && hl > -0.7 && nearWater(x, z)) ao *= 1 - 0.32 * Math.min(1, (-0.05 - hl) / 0.25); // wet shoreline
    if (G.void && h < 0) ao *= 0.12 + 0.88 * Math.max(0, Math.min(1, 1 + h / 6.5)) ** 1.5; // cliffs fade into the dark underside
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao;
  }
  geo.setAttribute('splat', new THREE.BufferAttribute(spl, 4)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (G.void) { const ix = geo.index.array, keep = []; for (let t = 0; t < ix.length; t += 3) { const a = ix[t], b = ix[t + 1], c = ix[t + 2]; if (Math.max(pos.getY(a), pos.getY(b), pos.getY(c)) > -5.6) keep.push(a, b, c); }
    geo.setIndex(keep); moonFlatten(); } // v7.9.0: open space shows through (and ~70% fewer terrain triangles on Shattered Moon)
  const tmat = terrainMaterial();
  if (terrainChunked()) { const grp = terrainChunks(geo, tmat); R3.scene.add(grp); R3.terrain = grp; } // v7.9.9 phone: only the pieces in view are drawn
  else { const mesh = new THREE.Mesh(geo, tmat); mesh.receiveShadow = true; R3.scene.add(mesh); R3.terrain = mesh; }
  if (G.void) buildSpace(); else {
  // outside skirt
  const sk = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: { space: 0x0c0b16, mech: 0x26292d }[G.theme] || (G.desert ? 0x4a3a28 : 0x1c2416), roughness: 1 }));
  sk.position.set(MW / 2, -0.6, MH / 2); R3.scene.add(sk);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(MW + 0.6, 0.6, MH + 0.6), new THREE.MeshStandardMaterial({ color: 0x2a2a28, roughness: 0.9 })); edge.position.set(MW / 2, -0.62, MH / 2); R3.scene.add(edge); }
  if (typeof propsReset === 'function') propsReset(); buildFogOverlay(); if (!G.void) buildWater(); buildOre(); buildFoliage(); buildVents(); buildLandmarks(); buildSurfaces(); if (G.desert) buildDesert(); if (G.theme === 'space' || G.theme === 'mech' || G.theme === 'moon') buildThemeSky(); if (G.lamps && G.lamps.length) buildStreetLamps(); if (typeof propsBuildScatter === 'function') propsBuildScatter();
  if (typeof CIN !== 'undefined') CIN.built = 0; // v7.11.0: cinBuild runs after buildFx3 (needs scorch tex)
}
function buildWater() {
  // height texture for shoreline foam (bytes)
  const S = 256, d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const h = heightAt((x + 0.5) / S * MW, (y + 0.5) / S * MH), v = Math.max(0, Math.min(255, (h + 1.5) / 4 * 255)); d.set([v, v, v, 255], (y * S + x) * 4); }
  const ht = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); ht.magFilter = ht.minFilter = THREE.LinearFilter; ht.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: R3.uTime, uH: { value: ht }, uSun: { value: R3.sunDir }, uSky: { value: new THREE.Color(0xb8d4f0) }, uDeep: { value: new THREE.Color(0x021828) }, uShallow: { value: new THREE.Color(0x1a8a8e) }, uFow: FOW.uFow, uFowC: FOW.uFowC },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: GLSL_NOISE + `
      uniform float uTime; uniform sampler2D uH, uFow; uniform vec3 uFowC; uniform vec3 uSun, uSky, uDeep, uShallow; varying vec3 vW;
      void main(){
        vec2 q = vW.xz; float t = mod(uTime, 628.3185); float aa = clamp(1.0 - length(fwidth(q)) * 2.5, 0.0, 1.0);
        // Pass 2: layered Gerstner-ish normals for crisp animated ripples
        vec2 g = vec2(0.0);
        g += vec2(cos(q.x*1.3 + t*1.1), sin(q.y*1.1 - t*0.9)) * 0.09;
        g += vec2(cos(q.x*3.4 - q.y*2.2 + t*2.4), sin(q.y*2.9 + q.x*1.9 + t*2.0)) * 0.055 * aa;
        g += vec2(cos(q.x*7.1 + t*3.1), sin(q.y*6.4 - t*2.7)) * 0.025 * aa;
        g += (vec2(vnoise(q*5.0 + t*0.7), vnoise(q*5.0 - t*0.55)) - 0.5) * 0.14 * aa;
        vec3 N = normalize(vec3(g.x, 1.0, g.y));
        vec3 V = normalize(cameraPosition - vW);
        float th = texture2D(uH, vec2(vW.x/${MW}.0, vW.z/${MH}.0)).r * 4.0 - 1.5;
        float depth = max(0.0, vW.y - th);
        // depth absorption: teal-navy (red dies first)
        vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 1.15, depth));
        col.r *= mix(1.0, 0.55, smoothstep(0.15, 1.0, depth));
        float fres = 0.05 + 0.95*pow(1.0 - max(dot(N, V), 0.0), 4.5);
        vec3 R = reflect(-V, N);
        vec3 sky = mix(uSky*0.65, uSky*1.35, clamp(R.y, 0.0, 1.0));
        col = mix(col, sky, fres*0.88);
        float spec = pow(max(dot(R, uSun), 0.0), 120.0) * 2.2 * aa + pow(max(dot(R, uSun), 0.0), 28.0) * 0.35 * aa;
        float foamN = vnoise(q*6.0 + vec2(t*0.4, -t*0.3)) * mix(0.5, vnoise(q*13.0 - t*0.5), aa);
        float foam = smoothstep(0.32, 0.0, depth) * (0.55 + 0.9*foamN) + smoothstep(0.55, 0.45, abs(depth - 0.25 - 0.1*sin(t*1.5 + q.x*2.0)))*0.25*foamN;
        foam = clamp(foam, 0.0, 1.0);
        float rip = 0.5 + 0.5 * sin(q.x * 3.1 + q.y * 2.4 - t * 2.6) * sin(q.x * 1.7 - q.y * 2.9 + t * 2.0);
        foam = clamp(foam + smoothstep(0.28, 0.05, depth) * rip * 0.28 * aa, 0.0, 1.0);
        col = mix(col + spec, vec3(0.88, 0.93, 0.95), foam);
        float a = clamp(0.58 + depth*0.7 + fres*0.32, 0.0, 0.95); a = max(a, foam);
        a *= smoothstep(0.0, 0.12, depth + 0.03);
        float fa = texture2D(uFow, vec2(vW.x / ${MW}.0, 1.0 - vW.z / ${MH}.0)).a; col = mix(col, uFowC, fa * 0.97);
        gl_FragColor = vec4(col, a);
      }`,
  });
  const w = new THREE.Mesh(new THREE.PlaneGeometry(MW, MH, 1, 1).rotateX(-Math.PI / 2), mat); w.position.set(MW / 2, -0.3, MH / 2); w.renderOrder = 2; mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -2; R3.scene.add(w); R3.water = w;
}
function buildFogOverlay() {
  R3.fogData = new Uint8Array(MW * MH * 4); for (let i = 0; i < MW * MH; i++) R3.fogData[i * 4 + 3] = 255;
  R3.fogTex = new THREE.DataTexture(R3.fogData, MW, MH, THREE.RGBAFormat); R3.fogTex.magFilter = R3.fogTex.minFilter = THREE.LinearFilter; R3.fogTex.needsUpdate = true;
  FOW.uFow.value = R3.fogTex; FOW.uMapS.value.set(MW, MH);
}
function updFogTex(dt) {
  const d = R3.fogData, N = MW * MH;
  // v7.8.0: fog-off → clear once (was rewriting every tile every frame)
  if (!G.opts.fog) {
    if (!R3.fogOffDone) {
      const f = (R3.fogF && R3.fogF.length === N) ? R3.fogF : (R3.fogF = new Float32Array(N));
      f.fill(0); for (let i = 0; i < N; i++) d[i * 4 + 3] = 0; R3.fogTex.needsUpdate = true; R3.fogOffDone = true;
    }
    return;
  }
  R3.fogOffDone = false;
  // v7.8.0: update every other frame (lerp still smooth); when zoomed in only touch the view rect + margin
  if ((R3._fogFrame = (R3._fogFrame || 0) + 1) & 1) return;
  const f = (R3.fogF && R3.fogF.length === N) ? R3.fogF : (R3.fogF = new Float32Array(N).fill(250));
  const k = 1 - Math.exp(-(dt || 0.016) * 14); // 2x rate to compensate for half the updates
  let x0 = 0, y0 = 0, x1 = MW - 1, y1 = MH - 1;
  if (R3.view && R3.cam && R3.cam.d < 55) {
    x0 = Math.max(0, Math.floor(R3.view.x0) - 2); y0 = Math.max(0, Math.floor(R3.view.y0) - 2);
    x1 = Math.min(MW - 1, Math.ceil(R3.view.x1) + 2); y1 = Math.min(MH - 1, Math.ceil(R3.view.y1) + 2);
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * MW + x, j = ((MH - 1 - y) * MW + x) * 4; const a = vis0(i) ? 0 : seen0(i) ? 135 : 250; f[i] += (a - f[i]) * k; d[j + 3] = Math.round(f[i]); }
  R3.fogTex.needsUpdate = true;
}
function buildOre() { if (typeof ensureFields === 'function') ensureFields();
  { const oc = new THREE.Color(COL.ORE), f = (v, t) => Math.min(40, t / Math.max(0.02, v)); R3.diaCol = new THREE.Color(f(oc.r, 0.25), f(oc.g, 0.85), f(oc.b, 1.1)); R3.diaRich = new THREE.Color(f(oc.r, 0.55), f(oc.g, 1.2), f(oc.b, 1.5)); } // v6.2 diamond ore: true cyan regardless of the gold base colour
  R3.oreTiles = []; for (let i = 0; i < MW * MH; i++) if (G.oreMax[i] > 0) R3.oreTiles.push(i);
  const geo = new THREE.OctahedronGeometry(0.2, 0); geo.scale(1, 1.7, 1);
  const B = new MB(0); B.add('c', geo, COL.ORE, PBR.ORE, 0, 0, 0); const g = B.build().c;
  // own material: ore uses per-instance colour (rich gold); sharing PBR_MAT made other instanced meshes pick the instanceColor program (black units)
  const om = pbrMaterial().clone(); om.onBeforeCompile = pbrMaterial().onBeforeCompile; om.customProgramCacheKey = () => 'pbrv2ic';
  R3.oreMesh = new THREE.InstancedMesh(g, om, R3.oreTiles.length * 4); R3.oreMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(R3.oreTiles.length * 12).fill(1), 3); R3.oreMesh.castShadow = true; R3.oreMesh.receiveShadow = true; R3.oreMesh.frustumCulled = false; R3.scene.add(R3.oreMesh); if (typeof propsReg === 'function') propsReg({ mesh: R3.oreMesh, file: 'crystals' });
  const R = mkRng(5); R3.oreJ = R3.oreTiles.map(() => [0, 1, 2, 3].map(() => [R(), R(), R(), R()]));
}
function updOre() {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  R3.oreTiles.forEach((i, k) => { const a = G.ore[i], seen = seen0(i), x = i % MW, y = (i / MW) | 0;
    for (let j = 0; j < 4; j++) { const r = R3.oreJ[k][j], f = a / Math.max(1, G.oreMax[i]); const sc = seen && a > 1 && f > j * 0.22 ? (0.3 + 0.45 * Math.sqrt(f)) * (0.6 + r[2] * 0.7) : 0;
      e.set((r[0] - 0.5) * 0.6, r[1] * 6, (r[3] - 0.5) * 0.6); q.setFromEuler(e); const px = x + 0.15 + r[0] * 0.7, pz = y + 0.15 + r[1] * 0.7; p.set(px, heightAt(px, pz) + sc * 0.12, pz); s.set(sc, sc, sc);
      m4.compose(p, q, s); R3.oreMesh.setMatrixAt(k * 4 + j, m4); if (!R3.oreCol) R3.oreMesh.setColorAt(k * 4 + j, G.dia && G.dia[i] ? (G.rich && G.rich[i] ? R3.diaRich : R3.diaCol) : G.rich && G.rich[i] ? new THREE.Color(2.2, 1.35, 0.25) : new THREE.Color(1, 1, 1)); } });
  if (!R3.oreCol) { R3.oreCol = 1; R3.oreMesh.instanceColor.needsUpdate = true; }
  R3.oreMesh.instanceMatrix.needsUpdate = true;
}
function windMat(upNormal, rough) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough || 0.85, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => { sh.uniforms.uTime = R3.uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      float sw = sin(uTime*1.8 + ip.x*0.6 + ip.z*0.4) + 0.5*sin(uTime*3.1 + ip.x*1.3);
      transformed.x += sw * 0.06 * max(position.y, 0.0) * 2.5; transformed.z += sw * 0.03 * max(position.y, 0.0) * 2.5;
      #endif`);
    if (upNormal) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);');
    fowPatch(sh); };
  m.customProgramCacheKey = () => 'wind' + (rough || 0) + (upNormal ? 'u' : ''); return m;
}
function buildFoliage() {
  const R = mkRng(G.opts.seed + 3);
  const nearBase = (x, y) => G.starts.some(s => Math.hypot(s[0] - x, s[1] - y) < 7);
  // grass tufts: 5 crossed blades with vertex color gradient
  const blades = []; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI, h = 0.18 + (i % 3) * 0.05; const g = new THREE.BufferGeometry();
    const c = Math.cos(a) * 0.05, s = Math.sin(a) * 0.05, ox = Math.cos(a * 2.3) * 0.04, oz = Math.sin(a * 1.7) * 0.04;
    g.setAttribute('position', new THREE.Float32BufferAttribute([ox - c, 0, oz - s, ox + c, 0, oz + s, ox + c * 0.1 + 0.03, h, oz + s * 0.1], 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute([0.08, 0.15, 0.035, 0.08, 0.15, 0.035, 0.2, 0.3, 0.07], 3)); g.computeVertexNormals();
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); blades.push(g); }
  const tg = new THREE.BufferGeometry(); { let P = [], C = [], N = []; for (const b of blades) { P.push(...b.attributes.position.array); C.push(...b.attributes.color.array); N.push(...b.attributes.normal.array); }
    tg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); tg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); tg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); }
  const MAXG = G.void ? 1 : G.desert ? 12000 : 30000, gm = new THREE.InstancedMesh(tg, windMat(true, 0.9), MAXG); gm.receiveShadow = true; gm.frustumCulled = false;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), cl = new THREE.Color(); let k = 0; R3.grassTile = [];
  let tries = 0;
  while (!G.void && k < MAXG && tries++ < MAXG * 4) {
    const x = R() * MW, y = R() * MH, ti = Math.floor(y) * MW + Math.floor(x); if (R3.wear && R3.wear[ti] > 0.45 && R() < 0.8) continue; if (G.map[ti] !== 0 || G.oreMax[ti] > 0 || nearBase(x, y)) continue;
    const h = heightAt(x, y); if (h > 0.35 || h < -0.05) continue;
    const s = 0.45 + R() * 0.5; e.set(0, R() * 6.28, 0); q.setFromEuler(e); m4.compose(new THREE.Vector3(x, h, y), q, new THREE.Vector3(s, s * (0.8 + R() * 0.6), s)); gm.setMatrixAt(k, m4);
    cl.setRGB(0.8 + R() * 0.4, 0.85 + R() * 0.3, 0.7 + R() * 0.3); gm.setColorAt(k, cl); (R3.grassTile[ti] = R3.grassTile[ti] || []).push(k); k++;
  }
  gm.count = k; R3.grassMax = k; R3.grass = gm; if (mapTh() !== 'grass') { gm.material = gm.material.clone(); gm.material.color.set({ frost: 0x9aa4ad, desert: 0x8a6c3c, volcano: 0x3a2e26, space: 0x2c2440, mech: 0x4a5056, moon: 0x58585c }[mapTh()]); } R3.scene.add(gm);
  // v7.11 Pass 2: multi-tier procedural pines (bark + layered foliage) — skip plastic GLB swap; lite on phone
  const phone = terrainPhone(), B = new MB(0);
  B.cyl('t', 0.055, 0.55, 0x3a2818, PBR.RUB, 0, 0.22, 0, { seg: phone ? 5 : 7, rt: 0.04 });
  if (!phone) B.cyl('t', 0.035, 0.35, 0x2e2014, PBR.RUB, 0.02, 0.55, 0.01, { seg: 6, rt: 0.022 });
  const FOL = [0x1a3a18, 0x244820, 0x2f5a26, 0x3a6a2e, 0x4a7a38], tiers = phone ? 3 : 5;
  for (let i = 0; i < tiers; i++) {
    const y = 0.42 + i * (phone ? 0.34 : 0.28), r = 0.42 - i * 0.065, h = 0.42 - i * 0.03;
    B.cone('t', r, h, FOL[i], [0, 0.88, 0], 0, y, 0, { seg: phone ? 6 : 9 });
    if (!phone && i < 4) B.cone('t', r * 0.72, h * 0.55, FOL[Math.min(4, i + 1)], [0, 0.9, 0], (i % 2 ? 0.04 : -0.03), y + 0.08, (i % 2 ? -0.03 : 0.04), { seg: 7 });
  }
  const treeGeo = B.build().t; const trees = [];
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const i = y * MW + x; if (G.map[i] !== 0 || G.oreMax[i] > 0 || nearBase(x + 0.5, y + 0.5)) continue;
    const nearRock = [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [0, 2], [-2, 0], [0, -2]].some(([a, b]) => inb(x + a, y + b) && G.map[(y + b) * MW + x + a] === 1);
    if (R() < (G.void ? 0 : G.desert && !G.custom ? 0 : G.forest && G.forest[i] ? 0.6 : ((G.custom && G.desert) || G.theme === 'space' || G.theme === 'mech') ? 0 : nearRock ? 0.45 : 0.012)) trees.push([x + 0.2 + R() * 0.6, y + 0.2 + R() * 0.6, 0.7 + R() * 0.7]); }
  phoneThin(trees, phone ? 0.35 : 0.5);
  const tm = new THREE.InstancedMesh(treeGeo, windMat(false, 0.78), trees.length); tm.castShadow = true; tm.receiveShadow = true; tm.frustumCulled = false;
  trees.forEach((t, j) => { e.set((R() - 0.5) * 0.12, R() * 6.28, (R() - 0.5) * 0.12); q.setFromEuler(e); m4.compose(new THREE.Vector3(t[0], heightAt(t[0], t[1]) - 0.04, t[1]), q, new THREE.Vector3(t[2] * (0.85 + R() * 0.25), t[2] * (0.95 + R() * 0.45), t[2] * (0.85 + R() * 0.25))); tm.setMatrixAt(j, m4);
    cl.setRGB(0.75 + R() * 0.35, 0.85 + R() * 0.35, 0.7 + R() * 0.25); tm.setColorAt(j, cl); (R3.treeTile = R3.treeTile || {})[Math.floor(t[1]) * MW + Math.floor(t[0])] = j; });
  R3.trees = tm; R3.scene.add(tm); const PR = typeof propsReg === 'function' ? propsReg : () => {}, TH = typeof texTheme === 'function' ? texTheme() : 'grass';
  // weathered boulders with moss patches + contact AO
  const rg = new THREE.IcosahedronGeometry(0.55, 2); { const p = rg.attributes.position; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i);
    const n = 0.75 + 0.28 * Math.sin(v.x * 9 + v.y * 6) * Math.cos(v.z * 7) + 0.12 * Math.sin(v.x * 17 + v.z * 13);
    v.multiplyScalar(n); v.y *= 0.68 + 0.12 * Math.abs(Math.sin(v.x * 5)); p.setXYZ(i, v.x, v.y, v.z); } rg.computeVertexNormals(); }
  const rockCol = G.desert ? 0x8a6a48 : G.void ? 0x6e6e72 : 0x5c564c;
  const RB = new MB(0); RB.add('r', rg, rockCol, [0, 0.92, 0], 0, 0.7, 0);
  if (!phone) for (let k = 0; k < 4; k++) RB.sph('r', 0.18 + k * 0.02, G.desert ? 0x6a5538 : 0x3a4a2e, [0, 0.95, 0], (k % 2 ? 0.2 : -0.18), 0.35 + k * 0.08, (k > 1 ? 0.15 : -0.2), { sx: 1.4, sy: 0.45, sz: 1.2, seg: 6 });
  const rgeo = RB.build().r; const rocks = [];
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const i = y * MW + x; if (G.map[i] === 1 && !(G.void && G.void[i]) && !(G.mud && G.mud[i]) && !(G.lpit && G.lpit[i]) && R() < (G.void ? 0.8 : 0.3)) rocks.push([x + R(), y + R(), G.void ? 0.45 + R() * 0.75 : 0.28 + R() * 0.55]);
    else if (G.map[i] === 0 && !G.oreMax[i] && R() < 0.02 && !nearBase(x, y)) rocks.push([x + R(), y + R(), 0.12 + R() * 0.14]); }
  phoneThin(rocks, phone ? 0.3 : 0.4);
  const rm = new THREE.InstancedMesh(rgeo, pbrMaterial(), rocks.length); rm.castShadow = true; rm.receiveShadow = true; rm.frustumCulled = false;
  rocks.forEach((r, j) => { e.set(R() * 2.5, R() * 6, R() * 2.5); q.setFromEuler(e); m4.compose(new THREE.Vector3(r[0], heightAt(r[0], r[1]) + r[2] * 0.08, r[1]), q, new THREE.Vector3(r[2], r[2] * (0.75 + R() * 0.35), r[2])); rm.setMatrixAt(j, m4); });
  R3.scene.add(rm); R3.rocks = rm;
  if (!phone) { const ac = document.createElement('canvas'); ac.width = ac.height = 64; const ax = ac.getContext('2d'), ag = ax.createRadialGradient(32, 32, 0, 32, 32, 32); ag.addColorStop(0, 'rgba(0,0,0,.55)'); ag.addColorStop(0.55, 'rgba(0,0,0,.2)'); ag.addColorStop(1, 'rgba(0,0,0,0)'); ax.fillStyle = ag; ax.fillRect(0, 0, 64, 64);
    const aot = new THREE.CanvasTexture(ac); const ao = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: aot, transparent: true, opacity: 0.5, depthWrite: false, fog: false }), Math.max(1, rocks.length));
    ao.frustumCulled = false; ao.renderOrder = 1; rocks.forEach((r, j) => { m4.compose(new THREE.Vector3(r[0], heightAt(r[0], r[1]) + 0.03, r[1]), new THREE.Quaternion(), new THREE.Vector3(r[2] * 2.2, 1, r[2] * 2.2)); ao.setMatrixAt(j, m4); });
    ao.count = rocks.length; if (rocks.length) R3.scene.add(ao); R3.rockAO = ao; }
}
function buildLandmarks() {
  // bridges: plank decks + rails over river causeways
  const tiles = []; for (let i = 0; i < MW * MH; i++) if (G.bridge && G.bridge[i]) tiles.push(i);
  if (tiles.length) {
    const B = new MB(0); B.box('d', 1.0, 0.1, 1.0, 0x5a4330, PBR.RUB, 0, 0.05, 0, { bevel: 0.01 }); for (let k = -2; k <= 2; k++) B.box('d', 0.98, 0.02, 0.04, 0x3a2a1c, PBR.RUB, 0, 0.105, k * 0.2, { bevel: 0 });
    const RB = new MB(0); RB.box('r', 0.08, 0.32, 1.0, 0x6d6e70, PBR.METAL, 0, 0.2, 0, { bevel: 0.01 }); RB.box('r', 0.12, 0.05, 1.0, 0x8a8c90, PBR.METAL, 0, 0.36, 0, { bevel: 0.01 });
    const dm = new THREE.InstancedMesh(B.build().d, pbrMaterial(), tiles.length), rails = [];
    const m4 = new THREE.Matrix4(); tiles.forEach((i, k) => { const x = i % MW, y = (i / MW) | 0; m4.makeTranslation(x + 0.5, 0.06, y + 0.5); dm.setMatrixAt(k, m4);
      if (G.ford) { const wet = j => G.map[j] === 2 && !G.bridge[j]; // v7.9.1 Delta of Kings: bridges run both ways, rail every water-facing side
        if (wet(i - 1)) rails.push([x + 0.06, y + 0.5]); if (wet(i + 1)) rails.push([x + 0.94, y + 0.5]); if (wet(i - MW)) rails.push([x + 0.5, y + 0.06, 1]); if (wet(i + MW)) rails.push([x + 0.5, y + 0.94, 1]); return; }
      if (!G.bridge[i - 1]) rails.push([x + 0.06, y + 0.5]); if (!G.bridge[i + 1]) rails.push([x + 0.94, y + 0.5]); });
    const rm = new THREE.InstancedMesh(RB.build().r, pbrMaterial(), rails.length); rails.forEach(([x, y, h], k) => { if (h) m4.makeRotationY(Math.PI / 2).setPosition(x, 0.06, y); else m4.makeTranslation(x, 0.06, y); rm.setMatrixAt(k, m4); });
    for (const m of [dm, rm]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; R3.scene.add(m); }
    if (typeof propsReg === 'function') { propsReg({ mesh: dm, file: 'bridge', pick: [0] }); propsReg({ mesh: rm, file: 'bridge', pick: [1] }); }
  }
  // central landmark: ancient reactor spire
  if (G.monument) { const [mx, my] = G.monument, B = new MB(0);
    for (let k = 0; k < 3; k++) B.box('m', 3.8 - k * 0.8, 0.35, 3.8 - k * 0.8, 0x8d877c, [0, 0.8, 0], 0, 0.2 + k * 0.35, 0, { bevel: 0.04 });
    B.cyl('m', 0.55, 4.2, 0x5b5f66, PBR.METAL, 0, 3.1, 0, { seg: 8 }); B.cone('m', 0.55, 1.0, 0x5b5f66, PBR.METAL, 0, 5.7, 0, { seg: 8 });
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; B.box('m', 0.35, 2.4, 0.35, 0x7d776c, [0, 0.8, 0], Math.cos(a) * 1.5, 2.2, Math.sin(a) * 1.5, { bevel: 0.03 }); B.box('m', 0.2, 0.2, 0.2, 0x40e0ff, PBR.GLOW, Math.cos(a) * 1.5, 3.5, Math.sin(a) * 1.5, { bevel: 0 }); }
    for (let k = 0; k < 3; k++) B.cyl('m', 0.62, 0.08, 0x40e0ff, PBR.GLOW, 0, 2.0 + k * 1.1, 0, { seg: 12 });
    const g = B.build(); { const mesh = new THREE.Mesh(g.m, pbrMaterial()); mesh.position.set(mx, heightAt(mx, my) + 0.4, my); mesh.castShadow = mesh.receiveShadow = true; R3.scene.add(mesh); R3.monument = mesh; } }
}
function clearFoliage(b) { // remove grass/trees under a new building
  const m0 = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let y = b.ty - 1; y <= b.ty + b.h; y++) for (let x = b.tx - 1; x <= b.tx + b.w; x++) { if (!inb(x, y)) continue; const i = y * MW + x; if (R3.cleared) R3.cleared.add(i);
    const gl = R3.grassTile[i]; if (gl) { for (const k of gl) R3.grass.setMatrixAt(k, m0); R3.grass.instanceMatrix.needsUpdate = true; R3.grassTile[i] = null; }
    if (R3.propTile && R3.propTile[i]) { for (const [mesh, k] of R3.propTile[i]) { mesh.setMatrixAt(k, m0); mesh.instanceMatrix.needsUpdate = true; } R3.propTile[i] = null; }
    if (R3.treeTile && R3.treeTile[i] != null && x >= b.tx && x < b.tx + b.w && y >= b.ty && y < b.ty + b.h) { if (typeof propsClear === 'function') propsClear(R3.trees, R3.treeTile[i]); else { R3.trees.setMatrixAt(R3.treeTile[i], m0); R3.trees.instanceMatrix.needsUpdate = true; } } }
}

// Plasma Gas vents: dark rocky crater with glowing teal core + rising gas wisps (render.js spawns wisps)
function buildVents() {
  R3.vents = [];
  for (const [vx, vy] of G.vents || []) {
    const x = vx + 0.5, y = vy + 0.5, h = heightAt(x, y), g = new THREE.Group(); g.position.set(x, h, y);
    const B = new MB(0);
    B.cyl('body', 0.62, 0.12, 0x2b2722, PBR.CONC, 0, 0.04, 0, { rt: 0.85, seg: 14 });
    const R = mkRng(vx * 31 + vy); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + R(); B.box('body', 0.22 + R() * 0.15, 0.12 + R() * 0.12, 0.18 + R() * 0.1, 0x3a352e, PBR.CONC, Math.cos(a) * 0.6, 0.08, Math.sin(a) * 0.6, { ry: R() * 3 }); }
    B.cyl('body', 0.34, 0.03, 0x5fffd0, PBR.GLOW2, 0, 0.11, 0, { seg: 16 });
    const m = B.build(); const mesh = new THREE.Mesh(m.body, pbrMaterial()); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
    R3.scene.add(g); R3.vents.push({ x, y, g });
  }
}

// v6.3 lava: smooth organic shorelines + flowing molten shader. A blurred lava mask (per-vertex aF on a 3x3-subdivided
// grid that extends 2 tiles past the lava) is noise-perturbed in the shader, so the edge is rounded and fades through a
// cooled-basalt rim into the surrounding rock. Surface: domain-warped scrolling fbm, drifting cracked crust plates
// (voronoi seams glow), pulsing emissive, heat ripple. Bubbles / embers / haze are particles (lavaFX). Visual only:
// G.lava (gameplay) is untouched. Quiet mode (uLavaQ = 0) drops the warp + voronoi and the particles.
const LAVA_GLSL = `
vec2 lvVoro(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 o = vec2(hash12(i + g), hash12(i + g + 19.7)); float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } return vec2(d1, d2); }
`;
function buildLava() {
  R3.lavaCore = null; R3.lavaVis = null;
  if (!G.lava || !G.lava.some(v => v)) return;
  // blurred mask at tile centres (two 3x3 box passes) -> smooth 0..1 field, ~0.5 on the original tile edges
  let f = Float32Array.from(G.lava); for (let pass = 0; pass < 2; pass++) { const o = new Float32Array(MW * MH);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = Math.min(MW - 1, Math.max(0, x + dx)), yy = Math.min(MH - 1, Math.max(0, y + dy)); s += f[yy * MW + xx]; n++; } o[y * MW + x] = s / n; } f = o; }
  const fieldAt = (x, y) => { const fx = Math.max(0, Math.min(MW - 1.001, x - 0.5)), fy = Math.max(0, Math.min(MH - 1.001, y - 0.5)), x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, i = y0 * MW + x0;
    const a = f[i], b = f[Math.min(i + 1, MW * MH - 1)], c = f[Math.min(i + MW, MW * MH - 1)], d = f[Math.min(i + MW + 1, MW * MH - 1)]; return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty; };
  const S = 3, pos = [], fa = [], idx = []; let n = 0;
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { if (f[y * MW + x] < 0.012 && !G.lava[y * MW + x]) continue;
    const b0 = n; for (let j = 0; j <= S; j++) for (let k = 0; k <= S; k++) { const px = x + k / S, py = y + j / S; pos.push(px, heightAt(px, py) + 0.05, py); fa.push(fieldAt(px, py)); n++; }
    for (let j = 0; j < S; j++) for (let k = 0; k < S; k++) { const a = b0 + j * (S + 1) + k, b = a + 1, c = a + S + 1, d = c + 1; idx.push(a, c, b, b, c, d); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(fa, 1)); g.setIndex(idx);
  R3.uLavaQ = R3.uLavaQ || { value: R3.qName === 'quiet' ? 0 : 1 };
  const m = new THREE.ShaderMaterial({ uniforms: { uTime: R3.uTime, uQ: R3.uLavaQ }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'attribute float aF; varying vec3 vW; varying float vF; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vF = aF; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: GLSL_NOISE + LAVA_GLSL + `uniform float uTime, uQ; varying vec3 vW; varying float vF;
void main(){
  vec2 q = vW.xz; float t = uTime;
  float en = vnoise(q*1.3)*0.55 + vnoise(q*3.7 + 4.0)*0.3 + vnoise(q*9.0)*0.15;     // organic, rounded shoreline
  float e = vF + (en - 0.5)*0.42;
  if (e < 0.16) discard;
  float a = smoothstep(0.16, 0.3, e), molten = smoothstep(0.4, 0.64, e);
  q += uQ*0.05*vec2(sin(q.y*3.1 + t*3.7), cos(q.x*2.7 + t*3.1));                   // heat ripple / shimmer
  vec2 fl = vec2(t*0.055, t*0.032);
  vec2 w = q*0.5; if (uQ > 0.5) w += vec2(fbm(q*0.33 + fl), fbm(q*0.33 - fl + 5.2))*1.5;  // domain-warped flow
  float n = fbm(w + fl*2.0);
  float seam = 1.0, pl = 0.0;
  if (uQ > 0.5) { vec2 v = lvVoro(w*1.5 - fl*2.5); seam = v.y - v.x; pl = 1.0 - smoothstep(0.03, 0.14 + 0.12*n, seam); }
  else { pl = 1.0 - smoothstep(0.0, 0.08, abs(vnoise(w*2.0 - fl*2.0) - 0.5)); }
  float pulse = 0.82 + 0.18*sin(t*1.6 + n*7.0) + 0.06*sin(t*5.3 + q.x*0.7);
  float n2 = vnoise(w*3.3 + fl*5.0);
  vec3 hot = mix(vec3(0.75,0.08,0.01), vec3(1.25,0.42,0.04), smoothstep(0.25, 0.65, n)) * pulse;
  hot += vec3(1.3,0.95,0.45) * pow(smoothstep(0.55, 0.95, n2*0.6 + n*0.5), 2.0) * pulse;      // white-hot streaks in the flow
  vec3 rock = vec3(0.05,0.035,0.03) + vec3(0.06,0.045,0.035)*vnoise(q*7.0);
  float crust = mix(0.95, smoothstep(0.42, 0.62, n)*0.9, molten);                  // shore mostly cooled crust, interior mostly molten
  vec3 crustC = mix(rock, hot*0.9, pl*(0.55 + 0.45*molten));                          // glowing seams between drifting plates
  vec3 col = mix(hot, crustC, crust);
  col += vec3(0.9,0.25,0.03)*(1.0 - molten)*smoothstep(0.25, 0.45, e)*0.35*pulse;     // warm glow bleeding onto the rim
  gl_FragColor = vec4(col, a); }` });
  const me = new THREE.Mesh(g, m); me.renderOrder = 1; R3.scene.add(me); R3.lava = me;
  R3.lavaCore = []; for (let i = 0; i < MW * MH; i++) if (f[i] > 0.85) R3.lavaCore.push(i);   // deep lava tiles for bubbles/embers
}
function lavaFX(dt) { // v6.3: bubbles, embers and heat haze over visible lava (off in quiet mode)
  const L = R3.lavaCore; if (!L || !L.length || R3.qName === 'quiet') return;
  if (!R3.lavaVis || R3.time > R3.lavaVisT) { const v = R3.view; R3.lavaVisT = R3.time + 0.4; R3.lavaVis = L.filter(i => { const x = i % MW + 0.5, y = (i / MW | 0) + 0.5; return x > v.x0 && x < v.x1 && y > v.y0 && y < v.y1; }); }
  const V = R3.lavaVis; if (!V.length) return; const rate = Math.min(70, V.length * 0.4) * FX.mul * dt, cnt = Math.floor(rate) + (Math.random() < rate % 1 ? 1 : 0);
  for (let k = 0; k < cnt; k++) { const i = V[(Math.random() * V.length) | 0], x = i % MW + Math.random(), y = (i / MW | 0) + Math.random(), h = heightAt(x, y) + 0.06, r = Math.random();
    if (r < 0.45) { FX.fire.spawn(x, y, h, 0, 0, 0.04, 0.7 + Math.random() * 0.5, 0.06, 0.3 + Math.random() * 0.2, 1, 0.5, 0.12, 0.85, 0); if (Math.random() < 0.5) for (let s = 0; s < 3; s++) FX.spark.spawn(x, y, h + 0.15, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, 0.8 + Math.random(), 0.5, 0.05, 0.02, 1, 0.55, 0.15, 1, 2); }
    else if (r < 0.85) FX.spark.spawn(x, y, h + 0.1, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, 0.7 + Math.random() * 1.2, 1.6 + Math.random() * 1.4, 0.07, 0.02, 1, 0.45 + Math.random() * 0.25, 0.08, 1, -0.05);
    else puff(x, y, h + 0.3, 0.7, 2.6, 0.95, 0.045, 0.55); }
}
// v5.0: lava (emissive, animated) and ice (glossy) surface overlays, built from tile masks as merged quads
function buildSurfaces() {
  const mk = (mask, y0) => { const pos = [], idxs = []; let n = 0;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (mask[y * MW + x]) { for (const [dx, dy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) pos.push(x + dx, heightAt(x + dx, y + dy) + y0, y + dy); idxs.push(n, n + 2, n + 1, n, n + 3, n + 2); n += 4; }
    if (!n) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idxs); g.computeVertexNormals(); return g; };
  buildLava();
  const ig = mk(G.ice, 0.03);
  if (ig) { const me = new THREE.Mesh(ig, new THREE.MeshStandardMaterial({ color: 0xbfe3f5, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.85, envMapIntensity: 1.2 })); me.receiveShadow = true; R3.scene.add(me); }
  if (G.ruins) { const [mx, my] = G.ruins, B = new MB(0); for (let k = 0; k < 7; k++) { const a = k * 0.9, r = 1.2 + (k % 3) * 0.5; B.box('m', 0.5 + (k % 2) * 0.4, 0.4 + (k % 3) * 0.35, 0.35, 0x8a8f96, PBR.CONC, Math.cos(a) * r, 0.25, Math.sin(a) * r, { bevel: 0.05, ry: a }); }
    B.box('m', 0.25, 2.2, 0.25, 0x5b5f66, PBR.METAL, 0.3, 1.1, -0.2, { bevel: 0.02 }); const mesh = new THREE.Mesh(B.build().m, pbrMaterial()); mesh.position.set(mx, heightAt(mx, my), my); mesh.castShadow = mesh.receiveShadow = true; R3.scene.add(mesh); if (typeof propsReg === 'function') propsReg({ mesh, file: 'ruins' }); }
}

// v6.0 Hindu Kush Hellgate desert dressing: mud-brick compound walls (on blocking G.mud tiles), burnt-out wrecks,
// sandbag nests at the canyon mouths, warm dust haze. All visual-only and seeded locally (never touches the sim RNG).
// v7.9.0 Shattered Moon backdrop (render-only): one big unlit plane far below the asteroids. Layers: Blender hero plate
// (spiral galaxy + nebula, models/space/hero*.webp), a tileable Blender star layer at two scales with twinkle, and 3 shooting-star
// slots computed in the shader (no per-frame JS, no extra draw calls). Phones / Quiet / Low get the 1024 plate + one star layer.
function buildSpace() {
  const S = R3.scene, lt = typeof texLight === 'function' && texLight(), on = typeof texOn !== 'function' || texOn();
  const u = { uTime: R3.uTime, uHero: { value: null }, uStars: { value: null }, uOn: { value: 0 }, uLt: { value: lt ? 1 : 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, depthWrite: false, fog: false, extensions: { derivatives: true },
    vertexShader: `varying vec2 vP; varying vec2 vC; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vP = w.xz;
      vec3 f = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); float t = (w.y - cameraPosition.y) / min(-0.05, f.y); vC = cameraPosition.xz + f.xz * t;
      gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: GLSL_NOISE + `uniform float uTime, uOn, uLt; uniform sampler2D uHero, uStars; varying vec2 vP; varying vec2 vC;
      vec3 meteor(vec2 p, float t, float j){ float P = 8.0 + j * 4.7, z = t / P + j * 0.37, c = floor(z), k = fract(z) * P / 1.1; if (k > 1.0) return vec3(0.0);
        vec2 r = vec2(hash12(vec2(c, j + 0.5)), hash12(vec2(j + 3.1, c + 3.7))) - 0.5; float a = hash12(vec2(c * 1.3, j * 7.1)) * 6.2832; vec2 d = vec2(cos(a), sin(a));
        vec2 head = vC + r * vec2(110.0, 70.0) + d * (k - 0.5) * 70.0, q = p - head; float al = dot(q, -d), pe = abs(dot(q, vec2(-d.y, d.x))), fade = sin(k * 3.14159);
        float tl = clamp(1.0 - al / 16.0, 0.0, 1.0) * step(0.0, al); float w = 0.06 + 0.22 * (1.0 - tl);
        return vec3(0.75, 0.88, 1.0) * (tl * tl * smoothstep(w, 0.0, pe) * 1.8 + exp(-dot(q, q) * 3.0) * 2.5) * fade; }
      void main(){ vec2 h = (vP - vec2(${MW / 2}.0, ${MH / 2}.0)) / 900.0 + vec2(0.5, 0.56); vec3 c = texture2D(uHero, h).rgb; c = c * c * 0.9;
        float px = length(fwidth(vP)); // world units per pixel: fade the fine star layers out when zoomed far out (mip-averaged stars read as grey static)
        vec3 s1 = texture2D(uStars, vP / 40.0).rgb; float tw = 0.7 + 0.3 * sin(uTime * 2.1 + hash12(floor(vP / 1.5)) * 40.0);
        c += s1 * s1 * 1.25 * tw * clamp(1.6 - px * 6.0, 0.15, 1.0);
        if (uLt < 0.5) { vec3 s2 = texture2D(uStars, vP / 17.0 + 0.37).rgb; c += s2 * s2 * 0.45 * clamp(1.4 - px * 12.0, 0.0, 1.0); }
        for (int j = 0; j < 3; j++) c += meteor(vP, mod(uTime, 4000.0), float(j));
        gl_FragColor = vec4(mix(vec3(0.004, 0.005, 0.014), c, uOn), 1.0); }` });
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), mat); pl.position.set(MW / 2, -42, MH / 2); pl.renderOrder = -10; pl.frustumCulled = false; S.add(pl); R3.space = pl;
  if (!on) return; const L = new THREE.TextureLoader(); let n = 0; const ok = () => { if (++n === 2) u.uOn.value = 1; };
  L.load('models/space/' + (lt ? 'hero_m' : 'hero') + '.webp', t => { t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; u.uHero.value = t; ok(); });
  L.load('models/space/stars.webp', t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; u.uStars.value = t; ok(); });
}
function buildThemeSky() { // v7.7 custom-map themes: space (dark violet haze) and mech (cool steel haze); render-only
  const S = R3.scene, sp = G.theme === 'space', fc = sp ? 0x141228 : (G.nightMap ? 0x1a2230 : 0x7d868e);
  if (G.theme === 'moon') { if (S.fog) { S.fog.color.set(0x070912); if (S.fog.density != null) S.fog.density *= 0.55; } if (S.background && S.background.isColor) S.background.set(0x020308); // v7.9.0: hard lunar sun, cool dim fill
    if (R3.hemi) { R3.hemi.color.set(0xaab4d8); R3.hemi.groundColor.set(0x14141c); } if (R3.sun) R3.sun.color.lerp(new THREE.Color(0xf4f6ff), 0.6); return; } if (S.fog) { S.fog.color.set(fc); if (S.fog.density != null) S.fog.density *= sp ? 0.8 : (G.nightMap ? 1.15 : 1); } if (S.background && S.background.isColor) S.background.set(fc);
  if (R3.hemi) { R3.hemi.color.set(sp ? 0xb8b0ff : G.nightMap ? 0x8aa0c0 : 0xdde8f0); R3.hemi.groundColor.set(sp ? 0x201a40 : G.nightMap ? 0x1a1e28 : 0x3a4048); } if (R3.sun) R3.sun.color.lerp(new THREE.Color(sp ? 0xc8c0ff : G.nightMap ? 0xffb070 : 0xe8f0ff), G.nightMap ? 0.55 : 0.4); }
// Showcase streetlamps (Blackout Foundry): thin poles + warm emissive bulbs. Render-only; G.lamps is position data from the map gen.
function buildStreetLamps() {
  const L = G.lamps; if (!L || !L.length) return;
  const pole = new THREE.CylinderGeometry(0.04, 0.06, 1.6, 6), bulb = new THREE.SphereGeometry(0.14, 8, 6);
  const pm = new THREE.MeshLambertMaterial({ color: 0x3a3e44 }), bm = new THREE.MeshStandardMaterial({ color: 0xffd090, emissive: 0xffb050, emissiveIntensity: G.nightMap ? 1.4 : 0.55, roughness: 0.45 });
  const grp = new THREE.Group(); grp.name = 'streetLamps';
  for (const [x, y] of L) {
    if (!inb(Math.floor(x), Math.floor(y)) || G.map[idx(Math.floor(x), Math.floor(y))] !== 0) continue;
    const h = (typeof heightAt === 'function' ? heightAt(x, y) : 0);
    const p = new THREE.Mesh(pole, pm); p.position.set(x, h + 0.8, y); p.castShadow = true; grp.add(p);
    const b = new THREE.Mesh(bulb, bm); b.position.set(x, h + 1.65, y); grp.add(b);
  }
  R3.scene.add(grp); R3.lamps = grp;
}
function buildDesert() {
  const R = mkRng((G.opts.seed | 0) + 606), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), cl = new THREE.Color();
  R3.propTile = {}; const tag = (x, y, mesh, k) => { const i = Math.floor(y) * MW + Math.floor(x); (R3.propTile[i] = R3.propTile[i] || []).push([mesh, k]); };
  const S = R3.scene; S.fog.color.set(0xcdb08a); S.fog.density = 0.0058; if (S.background && S.background.isColor) S.background.set(0xcdb08a);
  if (R3.hemi) { R3.hemi.color.set(0xffe2b8); R3.hemi.groundColor.set(0x6a4a2a); R3.hemi.intensity *= 1.3; } if (R3.sun) R3.sun.color.lerp(new THREE.Color(0xffd8a0), 0.35);
  // mud-brick walls: one crumbling block per wall tile + parapet bumps
  const mud = []; for (let i = 0; i < MW * MH; i++) if (G.mud && G.mud[i]) mud.push(i);
  if (mud.length) { const B = new MB(0); B.box('w', 1.0, 1.0, 1.0, 0xffffff, PBR.CONC, 0, 0.5, 0, { bevel: 0.06 });
    const wm = new THREE.InstancedMesh(B.build().w, pbrMatIC(), mud.length * 2); let k = 0;
    for (const i of mud) { const x = i % MW + 0.5, y = (i / MW | 0) + 0.5, h = heightAt(x, y) - 0.05, hh = 0.75 + R() * 0.65 * (R() < 0.8 ? 1 : 0.3);
      e.set(0, (R() - 0.5) * 0.08, 0); q.setFromEuler(e); m4.compose(v.set(x, h, y), q, sc.set(1.0, hh, 1.0)); wm.setMatrixAt(k, m4); cl.setRGB(0.58 + R() * 0.08, 0.42 + R() * 0.05, 0.27 + R() * 0.04); wm.setColorAt(k++, cl);
      if (R() < 0.45) { m4.compose(v.set(x + (R() - 0.5) * 0.5, h + hh, y + (R() - 0.5) * 0.5), q, sc.set(0.3, 0.22, 0.3)); wm.setMatrixAt(k, m4); cl.setRGB(0.52, 0.38, 0.24); wm.setColorAt(k++, cl); } }
    wm.count = k; wm.castShadow = wm.receiveShadow = true; wm.frustumCulled = false; S.add(wm); }
  // wrecks: burnt tank hulks + gutted trucks in no-man's-land and along the wadi
  const W = new MB(0);
  W.box('t', 1.5, 0.42, 0.85, 0x2e2620, PBR.DARKM, 0, 0.32, 0, { bevel: 0.05 }); W.box('t', 1.55, 0.18, 0.22, 0x1c1814, PBR.RUB, 0, 0.12, 0.42); W.box('t', 1.55, 0.18, 0.22, 0x1c1814, PBR.RUB, 0, 0.12, -0.42);
  W.box('t', 0.7, 0.3, 0.6, 0x3a2c22, PBR.DARKM, -0.1, 0.66, 0.05, { ry: 0.5, bevel: 0.05 }); W.cyl('t', 0.05, 1.1, 0x241e1a, PBR.DARKM, 0.45, 0.62, 0.35, { rz: -1.3, ry: 0.5, seg: 6 });
  W.box('t', 0.5, 0.06, 0.4, 0x6a4a30, PBR.RUB, 0.35, 0.56, -0.1, { ry: 0.3, bevel: 0 }); // rust patch
  W.box('k', 0.55, 0.5, 0.7, 0x4a3a2c, PBR.DARKM, 0.6, 0.38, 0, { bevel: 0.05 }); W.box('k', 1.0, 0.12, 0.72, 0x3a3028, PBR.DARKM, -0.25, 0.3, 0, { bevel: 0.02 });
  for (const [wx, wz] of [[0.65, 0.36], [0.65, -0.36], [-0.45, 0.36], [-0.45, -0.36]]) W.cyl('k', 0.16, 0.1, 0x161210, PBR.RUB, wx, 0.15, wz, { rx: Math.PI / 2, seg: 8 });
  const wg = W.build(), spots = [];
  for (let n = 0; n < 400 && spots.length < 34; n++) { const WR = (G.deco && G.deco.wr) || [52, 6, 72, 116], x = WR[0] + R() * WR[2], y = WR[1] + R() * WR[3]; const i = Math.floor(y) * MW + Math.floor(x); if (G.map[i] !== 0 || G.oreMax[i] > 0 || G.starts.some(s => Math.hypot(s[0] - x, s[1] - y) < 11) || spots.some(p => Math.hypot(p[0] - x, p[1] - y) < 3.5)) continue; spots.push([x, y]); }
  for (const p of (G.deco && G.deco.fixed) || [[57, 61], [58, 68], [34, 62.5]]) spots.push(p);
  for (const key of ['t', 'k']) { const list = spots.filter((_, j) => (j % 3 === 2) === (key === 'k')); const im = new THREE.InstancedMesh(wg[key], pbrMaterial(), list.length);
    list.forEach(([x, y], k) => { e.set((R() - 0.5) * 0.12, R() * 6.28, (R() - 0.5) * 0.18); q.setFromEuler(e); const s = 0.9 + R() * 0.3; m4.compose(v.set(x, heightAt(x, y) - 0.08, y), q, sc.set(s, s, s)); im.setMatrixAt(k, m4); tag(x, y, im, k); });
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; S.add(im); R3.wrecks = (R3.wrecks || []).concat([im]); R3.wreckSpots = spots; }
  // sandbag nests: arcs at both canyon mouths + a few around the village
  const SB = new MB(0); SB.cyl('s', 0.13, 0.42, 0xffffff, PBR.CLOTH, 0, 0.12, 0, { rz: Math.PI / 2, seg: 7 }); const bags = [];
  const nest = (cx, cy, r, a0, a1, rows) => { for (let row = 0; row < rows; row++) for (let a = a0; a <= a1; a += 0.42 / r) bags.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, a + Math.PI / 2, row]); };
  const cyW = (G.canyon && G.canyon.y) || 64;
  if (G.deco && G.deco.nests) for (const n of G.deco.nests) nest(...n); else { nest(33.5, cyW - 4.6, 1.3, -0.2, 2.6, 2); nest(33.5, cyW + 4.6, 1.3, -2.6, 0.2, 2); nest(29.5, cyW, 1.6, -1.2, 1.2, 2);
  nest(55.5, cyW - 5, 1.2, 1.2, 3.6, 2); nest(55.5, cyW + 5.5, 1.2, -3.6, -1.2, 2); nest(86, 52.5, 1.4, 0, 3.1, 2); nest(86, 75.5, 1.4, -3.1, 0, 2); nest(102, 64, 1.3, 1.6, 4.6, 2); }
  const bm = new THREE.InstancedMesh(SB.build().s, pbrMatIC(), bags.length);
  bags.forEach(([x, y, a, row], k) => { e.set(0, -a, 0); q.setFromEuler(e); m4.compose(v.set(x, heightAt(x, y) + row * 0.2, y), q, sc.set(1, 1, 1)); bm.setMatrixAt(k, m4); cl.setRGB(0.62 + R() * 0.08, 0.52 + R() * 0.06, 0.34 + R() * 0.05); bm.setColorAt(k, cl); tag(x, y, bm, k); });
  bm.castShadow = bm.receiveShadow = true; bm.frustumCulled = false; S.add(bm);
  // ruined watchtowers on the ridge flanks of the Hellgate
  const T = new MB(0); T.box('m', 1.1, 2.2, 1.1, 0x8e6a46, PBR.CONC, 0, 1.1, 0, { bevel: 0.08 }); T.box('m', 1.3, 0.18, 1.3, 0x7a5a3a, PBR.CONC, 0, 2.25, 0, { bevel: 0.03 }); T.box('m', 0.3, 0.3, 0.06, 0x1a120c, PBR.RUB, 0, 1.6, 0.56, { bevel: 0 });
  const tg = T.build().m; for (const [x, y] of (G.deco && G.deco.towers) || [[41.5, cyW - 6.5], [47.5, cyW + 6.5], [44, cyW - 7.5]]) { const mesh = new THREE.Mesh(tg, pbrMaterial()); mesh.position.set(x, heightAt(x, y) - 0.4, y); mesh.castShadow = mesh.receiveShadow = true; S.add(mesh); }
}
// v6.0: drifting desert dust + the odd dust devil near the camera (render-only, Math.random is fine here)
function desertFx(dt) {
  if (!G.desert || !FX.smoke) return; const c = R3.cam, sp = Math.max(8, c.d * 0.7);
  if (Math.random() < dt * 7 * FX.mul) { const x = c.tx + (Math.random() - 0.5) * sp * 2, y = c.ty + (Math.random() - 0.5) * sp * 1.4; if (x > 0 && y > 0 && x < MW && y < MH) FX.smoke.spawn(x, y, heightAt(x, y) + 0.15, 0.9 + Math.random() * 0.5, 0.25, 0.04, 4.5, 0.7, 2.6, 0.78, 0.64, 0.46, 0.1, 0); }
  R3.devT = (R3.devT || 0) - dt; if (R3.devT <= 0) { R3.devT = 9 + Math.random() * 12; R3.dev = { x: c.tx + (Math.random() - 0.5) * sp, y: c.ty + (Math.random() - 0.5) * sp * 0.8, t: 5 }; }
  const d = R3.dev; if (d && d.t > 0) { d.t -= dt; d.x += dt * 0.8; d.y += dt * 0.25; if (Math.random() < dt * 30 * FX.mul) { const a = Math.random() * 6.28, r = 0.25 + Math.random() * 0.4; FX.smoke.spawn(d.x + Math.cos(a) * r, d.y + Math.sin(a) * r, heightAt(d.x, d.y) + 0.1, -Math.sin(a) * 1.4, Math.cos(a) * 1.4, 1.6 + Math.random(), 1.6, 0.25, 0.9, 0.8, 0.66, 0.48, 0.22, 0); } }
}
