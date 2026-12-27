'use strict';
// ===== Custom post-processing (no ES modules needed): HDR scene RT -> bloom chain -> ACES + grading + vignette + motion blur/shock -> FXAA =====
// v7.11.0: camera velocity blur, shockwave ripples, punchier bloom threshold, filmic lift/gain that keeps team colours vivid.
const POST = { on: true };
const FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
function postInit(renderer) {
  const P = POST; P.r = renderer;
  P.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); P.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); P.scene = new THREE.Scene(); P.scene.add(P.quad); P.quad.frustumCulled = false;
  const gl = renderer.getContext(), isGL2 = renderer.capabilities.isWebGL2;
  P.half = isGL2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
  P.type = P.half ? THREE.HalfFloatType : THREE.UnsignedByteType; P.isGL2 = isGL2;
  const mk = (frag, uni) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms: uni, depthTest: false, depthWrite: false });
  // brighter-pass threshold lowered slightly so muzzle/tracers/power cores bloom punchily without washing tanks
  // Pass 2: lower bloom threshold so tracers/explosions/ore/glow accents punch against deep shadows
  P.bright = mk(`uniform sampler2D tD; uniform float uT; varying vec2 vUv; void main(){ vec3 c = min(texture2D(tD, vUv).rgb, vec3(4.0)); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(uT, uT + 0.45, l), 1.0); }`, { tD: { value: null }, uT: { value: 1.35 } });
  P.blur = mk(`uniform sampler2D tD; uniform vec2 uDir; varying vec2 vUv; void main(){ vec3 c = texture2D(tD, vUv).rgb * 0.227027;
    c += texture2D(tD, vUv + uDir * 1.3846).rgb * 0.3162162; c += texture2D(tD, vUv - uDir * 1.3846).rgb * 0.3162162;
    c += texture2D(tD, vUv + uDir * 3.2308).rgb * 0.0702703; c += texture2D(tD, vUv - uDir * 3.2308).rgb * 0.0702703; gl_FragColor = vec4(c, 1.0); }`, { tD: { value: null }, uDir: { value: new THREE.Vector2() } });
  P.final = mk(`uniform sampler2D tD, tB1, tB2, tB3; uniform float uBloom, uExpo, uVig, uSat, uHasBloom, uCon, uBri, uSharp, uMBlur, uShock; uniform vec2 uPx, uCamVel, uShockUV; uniform vec3 uLift, uGain; varying vec2 vUv;
    vec3 aces(vec3 x){ x *= 0.6; return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
    vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
    void main(){
      vec2 uv = vUv;
      // shockwave pressure ring (radial UV offset) — brief, tasteful
      if (uShock > 0.001) {
        vec2 d = uv - uShockUV; float r = length(d * vec2(1.15, 1.0));
        float ring = smoothstep(0.02, 0.0, abs(r - (0.12 + (1.0 - uShock) * 0.55))) * uShock;
        uv += normalize(d + 1e-5) * ring * 0.018;
      }
      vec3 c = texture2D(tD, uv).rgb;
      // velocity-based camera motion blur (directional samples); ground stays readable because strength is capped
      if (uMBlur > 0.001) {
        vec2 dir = uCamVel * uPx * 48.0 * uMBlur;
        float len = length(dir); if (len > 0.0008) {
          dir = dir / len * min(len, 0.012);
          vec3 a = texture2D(tD, uv - dir).rgb + texture2D(tD, uv + dir).rgb;
          vec3 b = texture2D(tD, uv - dir * 0.5).rgb + texture2D(tD, uv + dir * 0.5).rgb;
          c = mix(c, (c + a * 0.35 + b * 0.55) / 2.25, clamp(uMBlur * 0.85, 0.0, 0.55));
        }
      }
      if (uSharp > 0.0) { vec3 nb = texture2D(tD, uv + vec2(uPx.x, 0.0)).rgb + texture2D(tD, uv - vec2(uPx.x, 0.0)).rgb + texture2D(tD, uv + vec2(0.0, uPx.y)).rgb + texture2D(tD, uv - vec2(0.0, uPx.y)).rgb; c = max(c + (c - nb * 0.25) * uSharp, 0.0); }
      if (uHasBloom > 0.5) c += (texture2D(tB1, uv).rgb * 0.5 + texture2D(tB2, uv).rgb * 0.85 + texture2D(tB3, uv).rgb * 1.15) * uBloom;
      c = min(c, vec3(12.0)); c = aces(c * uExpo);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // protect saturated team hues (blue/red) while grading neutrals
      float chroma = length(c - vec3(l)); float teamKeep = smoothstep(0.08, 0.22, chroma);
      c = mix(vec3(l), c, mix(uSat, max(uSat, 1.18), teamKeep));
      c = c * uGain + uLift * (1.0 - c);
      c = toSRGB(c);
      c = clamp((c - 0.5) * uCon + 0.5 + uBri, 0.0, 1.0);
      vec2 d2 = vUv - 0.5; c *= 1.0 - uVig * smoothstep(0.32, 0.88, length(d2 * vec2(1.25, 1.0)));
      gl_FragColor = vec4(c, 1.0); }`,
    { tD: { value: null }, tB1: { value: null }, tB2: { value: null }, tB3: { value: null }, uBloom: { value: 0.48 }, uSharp: { value: 0 }, uPx: { value: new THREE.Vector2(1 / 1280, 1 / 720) }, uExpo: { value: 0.88 }, uVig: { value: 0.42 }, uSat: { value: 1.22 }, uCon: { value: 1.24 }, uBri: { value: -0.015 }, uHasBloom: { value: 1 },
      uLift: { value: new THREE.Vector3(0.01, 0.014, 0.038) }, uGain: { value: new THREE.Vector3(1.12, 1.02, 0.9) },
      uMBlur: { value: 0 }, uCamVel: { value: new THREE.Vector2() }, uShock: { value: 0 }, uShockUV: { value: new THREE.Vector2(0.5, 0.5) } });
  P.fxaa = mk(`uniform sampler2D tD; uniform vec2 uRes; varying vec2 vUv;
    void main(){ vec2 px = 1.0 / uRes;
      vec3 rgbNW = texture2D(tD, vUv + vec2(-1.0,-1.0)*px).rgb, rgbNE = texture2D(tD, vUv + vec2(1.0,-1.0)*px).rgb, rgbSW = texture2D(tD, vUv + vec2(-1.0,1.0)*px).rgb, rgbSE = texture2D(tD, vUv + vec2(1.0,1.0)*px).rgb, rgbM = texture2D(tD, vUv).rgb;
      vec3 luma = vec3(0.299, 0.587, 0.114); float lNW = dot(rgbNW, luma), lNE = dot(rgbNE, luma), lSW = dot(rgbSW, luma), lSE = dot(rgbSE, luma), lM = dot(rgbM, luma);
      float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
      vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
      float red = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125); float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
      dir = clamp(dir * rcp, -8.0, 8.0) * px;
      vec3 A = 0.5 * (texture2D(tD, vUv + dir * (1.0/3.0 - 0.5)).rgb + texture2D(tD, vUv + dir * (2.0/3.0 - 0.5)).rgb);
      vec3 B = A * 0.5 + 0.25 * (texture2D(tD, vUv + dir * -0.5).rgb + texture2D(tD, vUv + dir * 0.5).rgb);
      float lB = dot(B, luma); gl_FragColor = vec4((lB < lMin || lB > lMax) ? A : B, 1.0); }`, { tD: { value: null }, uRes: { value: new THREE.Vector2() } });
  P.copy = mk(`uniform sampler2D tD; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tD, vUv); }`, { tD: { value: null } });
}
function postResize(w, h, q) {
  const P = POST; P.q = q; P.w = w; P.h = h;
  for (const k of ['main', 'ldr', 'b1', 'b2', 'b3', 't1', 't2', 't3']) if (P[k]) P[k].dispose();
  const o = (extra) => Object.assign({ type: P.type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }, extra || {});
  P.main = new THREE.WebGLRenderTarget(w, h, o({ depthBuffer: true, samples: P.isGL2 && q.msaa ? q.msaa : 0 }));
  // v7.9.14: presets without FXAA / bloom (phones, Low, Quiet) get 1x1 placeholders instead of full-size targets they never draw to (less GPU memory on iPhone)
  const lw = q.fxaa ? w : 1, lh = q.fxaa ? h : 1; P.ldr = new THREE.WebGLRenderTarget(lw, lh, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const s = [2, 4, 8]; [1, 2, 3].forEach((i, k) => { const bw = q.bloom ? Math.max(1, Math.floor(w / s[k])) : 1, bh = q.bloom ? Math.max(1, Math.floor(h / s[k])) : 1; P['b' + i] = new THREE.WebGLRenderTarget(bw, bh, o()); P['t' + i] = new THREE.WebGLRenderTarget(bw, bh, o()); });
  P.fxaa.uniforms.uRes.value.set(w, h); P.final.uniforms.uPx.value.set(1 / w, 1 / h); P.final.uniforms.uSharp.value = q.sharpen || 0;
  P.final.uniforms.uBloom.value = q.bloomAmt != null ? q.bloomAmt : 0.38;
  if (typeof cinResize === 'function') cinResize(w, h);
}
function pass(mat, target) { POST.quad.material = mat; POST.r.setRenderTarget(target); POST.r.render(POST.scene, POST.cam); }
function postRender(scene, camera) {
  const P = POST, r = P.r, q = P.q;
  // v7.11.0: feed cinema motion-blur / shock into the grade pass
  if (P.final) {
    const f = P.final.uniforms;
    if (typeof CIN !== 'undefined' && CIN.camVel) {
      f.uCamVel.value.copy(CIN.camVel);
      const spd = Math.min(1.6, CIN.camVel.length() * 0.55 + Math.abs(CIN.camZoomVel || 0) * 0.004);
      f.uMBlur.value = (q && q.mblur && CIN.mblur) ? spd : 0;
      f.uShock.value = CIN.shockStr || 0;
      if (CIN.shockUV) f.uShockUV.value.copy(CIN.shockUV);
    } else { f.uMBlur.value = 0; f.uShock.value = 0; }
  }
  r.setRenderTarget(P.main); r.clear(); r.render(scene, camera);
  const bloom = q.bloom;
  if (bloom) {
    P.bright.uniforms.tD.value = P.main.texture; pass(P.bright, P.b1);
    let src = P.b1;
    for (let i = 1; i <= 3; i++) {
      const b = P['b' + i], t = P['t' + i];
      if (i > 1) { P.copy.uniforms.tD.value = src.texture; pass(P.copy, b); }
      P.blur.uniforms.tD.value = b.texture; P.blur.uniforms.uDir.value.set(1 / b.width, 0); pass(P.blur, t);
      P.blur.uniforms.tD.value = t.texture; P.blur.uniforms.uDir.value.set(0, 1 / b.height); pass(P.blur, b);
      src = b;
    }
  }
  const f = P.final.uniforms; f.tD.value = P.main.texture; f.tB1.value = P.b1.texture; f.tB2.value = P.b2.texture; f.tB3.value = P.b3.texture; f.uHasBloom.value = bloom ? 1 : 0;
  if (q.fxaa) { pass(P.final, P.ldr); P.fxaa.uniforms.tD.value = P.ldr.texture; pass(P.fxaa, null); }
  else pass(P.final, null);
}
