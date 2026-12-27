'use strict';
// ===== v7.11.0 cinematic layer (RENDER ONLY) =====
// Reads G / R3 / FX only; never writes sim state. Math.random + mkRng(G.opts.seed + …) for placement.
const CIN = {
  on: 1, reflect: 1, mblur: 1, blastLights: 1, weather: 1,
  camVel: null, camZoomVel: 0, shockUV: null, shockStr: 0,
  _pcam: null, _pproj: null, _pend: null,
};
function cinBoot() {
  if (CIN.camVel) return;
  CIN.camVel = new THREE.Vector2(); CIN.shockUV = new THREE.Vector2(0.5, 0.5);
  CIN._pcam = new THREE.Vector3(); CIN._pproj = new THREE.Matrix4(); CIN._pend = new THREE.Vector2();
  if (typeof R3 !== 'undefined') R3.cinema = CIN;
}
function cinLite() {
  if (typeof UI !== 'undefined' && UI.set && UI.set.quiet) return true;
  const q = R3.qName;
  return q === 'low' || q === 'quiet' || q === 'mobile' || (typeof texLight === 'function' && texLight());
}
function cinSkipTheme() {
  if (G.void) return true;
  const th = typeof mapTh === 'function' ? mapTh() : (G.theme || 'grass');
  return th === 'space' || th === 'moon' || th === 'mech';
}
function cinOkTile(i) {
  if (G.map[i] === 1) return false;
  if (G.map[i] === 2 && !(G.bridge && G.bridge[i])) return false;
  if (G.lava && G.lava[i]) return false;
  return true;
}
const _cm4 = new THREE.Matrix4(), _cq = new THREE.Quaternion(), _ce = new THREE.Euler(), _cv = new THREE.Vector3(), _cs = new THREE.Vector3(1, 1, 1);
function cinPlaceIM(im, list, yOff) {
  list.forEach(([x, y, yaw, sx, sy, sz], k) => {
    _ce.set(0, yaw || 0, 0); _cq.setFromEuler(_ce); _cv.set(x, heightAt(x, y) + (yOff || 0), y);
    _cs.set(sx || 1, sy != null ? sy : 1, sz != null ? sz : sx || 1); im.setMatrixAt(k, _cm4.compose(_cv, _cq, _cs));
  });
  im.count = list.length; im.instanceMatrix.needsUpdate = true;
}
function cinDispose() {
  for (const k of ['sand', 'crater', 'casings', 'foam', 'atmos', 'trkMesh', 'oilMesh', 'blastCrater']) {
    const m = CIN[k]; if (!m) continue;
    if (R3.scene) R3.scene.remove(m); if (m.geometry) m.geometry.dispose();
    if (m.material) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
    CIN[k] = null;
  }
  if (CIN.godRays) { for (const m of CIN.godRays) { if (R3.scene) R3.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } CIN.godRays = null; }
  if (CIN.weatherSys) { if (R3.scene) R3.scene.remove(CIN.weatherSys.mesh); CIN.weatherSys = null; }
  if (CIN.blastPool) { for (const p of CIN.blastPool) { if (R3.scene) R3.scene.remove(p.L); } CIN.blastPool = null; }
  if (CIN.refRT) { CIN.refRT.dispose(); CIN.refRT = null; }
  CIN.built = 0; CIN.refPatched = 0; CIN.atmos = null; CIN.trkLast = null; CIN._pcamInit = 0;
}
function cinBuild() {
  cinBoot();
  if (CIN.built) return;
  // Performance/Quiet/Mobile: skip density meshes (sandbags/craters) — keeps phone HUD responsive
  if (cinLite() || cinSkipTheme()) { CIN.built = 1; if (!cinLite()) cinAtmosBuild(); cinWaterReflectInit(); cinApplyQuality(R3.q || {}); return; }
  CIN.built = 1;
  const R = mkRng((G.opts.seed | 0) + 7110), nearBase = (x, y) => (G.starts || []).some(s => Math.hypot(s[0] - x, s[1] - y) < 8);
  const sand = [], craters = [], casings = [];
  // sandbag / barricade arcs near spawn starts (offset from tile centers)
  for (const [sx, sy] of G.starts || []) {
    const n = 10 + ((R() * 6) | 0);
    for (let i = 0; i < n; i++) {
      const a = -0.9 + (i / Math.max(1, n - 1)) * 1.8 + (R() - 0.5) * 0.25, rad = 4.2 + R() * 1.4;
      const x = sx + 0.4 + Math.cos(a) * rad + (R() - 0.5) * 0.35, y = sy + 0.4 + Math.sin(a) * rad + (R() - 0.5) * 0.35;
      if (!inb(x | 0, y | 0) || !cinOkTile((y | 0) * MW + (x | 0))) continue;
      sand.push([x, y, a + Math.PI / 2 + (R() - 0.5) * 0.4, 0.55 + R() * 0.25, 0.35 + R() * 0.15, 0.42 + R() * 0.2]);
    }
  }
  const WR = R3.wear;
  for (let y = 2; y < MH - 2; y++) for (let x = 2; x < MW - 2; x++) {
    const i = y * MW + x;
    if (G.map[i] !== 0 || (G.bridge && G.bridge[i]) || (G.forest && G.forest[i]) || G.oreMax[i] > 0) { R(); R(); continue; }
    const px = x + 0.12 + R() * 0.76, py = y + 0.12 + R() * 0.76;
    if (nearBase(px, py)) continue;
    const r0 = R(), r1 = R();
    // fewer, smaller opaque scorches (alpha planes go white on SwiftShader)
    if (r0 < 0.012 && heightAt(px, py) < 0.35) craters.push([px, py, R() * 6.28, 0.9 + r1 * 1.1, 1, 0.9 + r1 * 1.1]);
    if (WR && WR[i] > 0.55 && r1 < 0.012) casings.push([px, py, R() * 6.28, 0.55 + R() * 0.2, 1, 0.55 + R() * 0.2]);
  }
  if (typeof phoneThin === 'function') { phoneThin(sand, 0.55); phoneThin(craters, 0.45); phoneThin(casings, 0.5); }
  const SB = new MB(0);
  for (let k = 0; k < 4; k++) SB.box('s', 0.42, 0.28, 0.32, COL.KHAKI, PBR.CONC, 0, 0.14, k * 0.18 - 0.18, { bevel: 0.04 });
  const sandGeo = SB.build().s;
  CIN.sand = new THREE.InstancedMesh(sandGeo, pbrMaterial(), Math.max(1, sand.length)); CIN.sand.castShadow = true; CIN.sand.receiveShadow = true; CIN.sand.frustumCulled = false;
  cinPlaceIM(CIN.sand, sand, 0.02); R3.scene.add(CIN.sand);
  // opaque dark scorch bowls — no canvas alpha (SwiftShader paints transparent MeshBasic maps as solid white)
  const CRB = new MB(0); CRB.cyl('c', 0.48, 0.04, 0x2a241c, PBR.CONC, 0, 0.01, 0, { seg: 10 }); CRB.cyl('c', 0.28, 0.05, 0x1a1612, PBR.DARKM, 0, 0.015, 0, { seg: 8 });
  CIN.crater = new THREE.InstancedMesh(CRB.build().c, pbrMaterial(), Math.max(1, craters.length));
  CIN.crater.receiveShadow = true; CIN.crater.frustumCulled = false; cinPlaceIM(CIN.crater, craters, 0.01); R3.scene.add(CIN.crater);
  const CB = new MB(0); CB.cyl('c', 0.025, 0.12, COL.GUN, PBR.METAL, 0, 0.06, 0, { seg: 6 });
  CIN.casings = new THREE.InstancedMesh(CB.build().c, pbrMaterial(), Math.max(1, casings.length)); CIN.casings.frustumCulled = false; cinPlaceIM(CIN.casings, casings, 0.02); R3.scene.add(CIN.casings);
  // shoreline foam lives in the water shader (animated ripples) — skip opaque/alpha disc overlays that flash white on SwiftShader
  CIN.foam = null;
  cinAtmosBuild(); cinWaterReflectInit();
  cinApplyQuality(R3.q || {});
}
function cinWaterReflectInit() {
  if (!R3.water || CIN.refPatched) return;
  const mat = R3.water.material;
  mat.uniforms.uRef = { value: null }; mat.uniforms.uRefOn = { value: 0 };
  if (mat.fragmentShader.indexOf('uRef') < 0) {
    mat.fragmentShader = mat.fragmentShader.replace('uniform vec3 uSun', 'uniform sampler2D uRef; uniform float uRefOn; uniform vec3 uSun');
    mat.fragmentShader = mat.fragmentShader.replace('varying vec3 vW;', 'varying vec3 vW; varying vec4 vRef;');
    mat.vertexShader = mat.vertexShader.replace('varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      'varying vec3 vW; varying vec4 vRef; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vec4 wp = vec4(w.x, -w.y - 0.6, w.z, 1.0); vRef = projectionMatrix * viewMatrix * wp; gl_Position = projectionMatrix*viewMatrix*w; }');
    mat.fragmentShader = mat.fragmentShader.replace('col = mix(col, sky, fres*0.8);',
      `col = mix(col, sky, fres*0.8);
        if (uRefOn > 0.5) {
          vec2 ruv = vRef.xy / max(0.001, vRef.w) * 0.5 + 0.5;
          ruv += g * 0.018; // ripple distort the reflection
          vec3 ref = texture2D(uRef, clamp(ruv, 0.002, 0.998)).rgb;
          col = mix(col, ref, clamp(fres * 0.55 + 0.12, 0.0, 0.85) * uRefOn);
        }`);
    mat.needsUpdate = true;
  }
  CIN.refCam = new THREE.PerspectiveCamera(); CIN.refPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.3);
  CIN.refN = new THREE.Vector3(); CIN.refW = new THREE.Vector4(); CIN.refV = new THREE.Vector3(); CIN.refT = new THREE.Vector3(); CIN.refLook = new THREE.Vector3();
  CIN.refPatched = 1;
  cinResize(POST.w || 512, POST.h || 512);
}
function cinSoftGL() {
  try { const s = R3.gpu || ''; return /swiftshader|llvmpipe|software/i.test(s); } catch (e) { return false; }
}
function cinWaterReflect(scene, camera) {
  // SwiftShader/soft GL: planar RT reflections paint solid dark/white quads — skip and keep shader foam/sky fresnel
  if (!CIN.reflect || !R3.water || !CIN.refRT || cinLite() || cinSoftGL()) { if (R3.water && R3.water.material.uniforms && R3.water.material.uniforms.uRefOn) R3.water.material.uniforms.uRefOn.value = 0; return; }
  CIN._rf = (CIN._rf || 0) + 1;
  if (CIN._rf & 1) { if (R3.water) R3.water.material.uniforms.uRefOn.value = CIN.refRT.texture ? 1 : 0; return; }
  const r = R3.renderer, cam = CIN.refCam, plane = CIN.refPlane, n = CIN.refN.set(0, 1, 0), W = CIN.refW;
  camera.getWorldPosition(CIN.refV); const dist = plane.distanceToPoint(CIN.refV);
  cam.position.copy(CIN.refV).addScaledVector(n, -dist * 2);
  camera.getWorldDirection(CIN.refLook).add(CIN.refV); CIN.refLook.addScaledVector(n, -plane.distanceToPoint(CIN.refLook) * 2);
  cam.up.copy(camera.up).reflect(n); cam.lookAt(CIN.refLook); cam.near = camera.near; cam.far = camera.far; cam.aspect = camera.aspect;
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  W.set(n.x, n.y, n.z, -plane.constant); const clip = CIN._refClip || (CIN._refClip = new THREE.Vector4());
  const m = cam.projectionMatrix.elements; clip.x = (Math.sign(W.x) + m[8]) / m[0]; clip.y = (Math.sign(W.y) + m[9]) / m[5]; clip.z = -1; clip.w = (1 + m[10]) / m[14];
  clip.multiplyScalar(2 / clip.dot(W));
  const old = r.clippingPlanes, oldLoc = r.localClippingEnabled, oldRT = r.getRenderTarget();
  const hide = [];
  if (R3.grass) hide.push([R3.grass, R3.grass.visible]);
  if (FX.smoke) hide.push([FX.smoke.mesh, FX.smoke.mesh.visible]);
  if (FX.fire) hide.push([FX.fire.mesh, FX.fire.mesh.visible]);
  if (FX.spark) hide.push([FX.spark.mesh, FX.spark.mesh.visible]);
  if (FX.streak) hide.push([FX.streak.mesh, FX.streak.mesh.visible]);
  if (FX.splash) hide.push([FX.splash.mesh, FX.splash.mesh.visible]);
  if (FX.ember) hide.push([FX.ember.mesh, FX.ember.mesh.visible]);
  if (CIN.sand) hide.push([CIN.sand, CIN.sand.visible]);
  if (CIN.weatherSys) hide.push([CIN.weatherSys.mesh, CIN.weatherSys.mesh.visible]);
  if (R3.water) hide.push([R3.water, R3.water.visible]);
  for (const [o, v] of hide) o.visible = false;
  r.clippingPlanes = [plane]; r.localClippingEnabled = true;
  r.setRenderTarget(CIN.refRT); r.clear(); r.render(scene, cam);
  r.setRenderTarget(oldRT); r.clippingPlanes = old; r.localClippingEnabled = oldLoc;
  for (const [o, v] of hide) o.visible = v;
  if (R3.water) { R3.water.visible = true; const u = R3.water.material.uniforms; u.uRef.value = CIN.refRT.texture; u.uRefOn.value = 1; }
}
function cinAtmosBuild() {
  if (CIN.atmos || cinLite() || cinSoftGL()) return; // multiply cloud-shadow plane reads as blotches on software GL
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  for (let i = 0; i < 40; i++) { const px = Math.random() * S, py = Math.random() * S, r = 22 + Math.random() * 42, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(0,0,0,.14)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); }
  const ct = new THREE.CanvasTexture(c); ct.wrapS = ct.wrapT = THREE.RepeatWrapping;
  const mat = new THREE.MeshBasicMaterial({ map: ct, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.MultiplyBlending, polygonOffset: true, polygonOffsetFactor: -1 });
  CIN.atmos = new THREE.Mesh(new THREE.PlaneGeometry(MW * 1.35, MH * 1.35).rotateX(-Math.PI / 2), mat);
  CIN.atmos.position.set(MW / 2, 38, MH / 2); CIN.atmos.renderOrder = 3; CIN.atmos.frustumCulled = false; R3.scene.add(CIN.atmos);
  CIN.godRays = []; const gt = typeof glowTex === 'function' ? glowTex() : null;
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(12 + i * 4, 48 + i * 12), new THREE.MeshBasicMaterial({ map: gt, color: 0xfff0d8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.renderOrder = 4; m.frustumCulled = false; R3.scene.add(m); CIN.godRays.push(m);
  }
}
function cinAtmosFrame(dt) {
  if (!CIN.on || !CIN.atmos) return;
  const t = R3.time, map = CIN.atmos.material.map;
  if (map) { map.offset.set(t * 0.012, t * 0.008); map.needsUpdate = false; }
  CIN.atmos.material.opacity = 0.28 + 0.14 * Math.sin(t * 0.15);
  const night = R3.night || 0, sun = R3.sunDir || new THREE.Vector3(0, 1, 0), cx = R3.cam.x, cz = R3.cam.y;
  if (CIN.godRays) CIN.godRays.forEach((m, i) => {
    const s = 0.55 + i * 0.12; m.position.set(cx + sun.x * 8 + i * 3, 16 + sun.y * 14, cz + sun.z * 8 - i * 2);
    m.lookAt(cx + sun.x * 40, 0, cz + sun.z * 40); m.material.opacity = (1 - night) * (0.06 + 0.03 * Math.sin(t * 0.7 + i));
  });
}
function cinTracksInit() {
  if (CIN.trkMesh) return;
  CIN.trkCap = 200; CIN.trkLife = new Float32Array(CIN.trkCap); CIN.trkLast = new Map();
  const tg = new THREE.PlaneGeometry(0.55, 0.22); tg.rotateX(-Math.PI / 2);
  CIN.trkMesh = new THREE.InstancedMesh(tg, new THREE.MeshBasicMaterial({ color: 0x1a1814, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), CIN.trkCap);
  CIN.trkMesh.frustumCulled = false; CIN.trkMesh.renderOrder = 1; CIN.trkIdx = 0;
  for (let i = 0; i < CIN.trkCap; i++) CIN.trkMesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
  R3.scene.add(CIN.trkMesh);
}
function cinOilInit() {
  if (CIN.oilMesh || cinLite()) return;
  CIN.oilCap = 64; CIN.oilLife = new Float32Array(CIN.oilCap); CIN.oilIdx = 0;
  const og = new THREE.CircleGeometry(0.55, 12); og.rotateX(-Math.PI / 2);
  CIN.oilMesh = new THREE.InstancedMesh(og, new THREE.MeshBasicMaterial({ color: 0x0c0e10, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5 }), CIN.oilCap);
  CIN.oilMesh.frustumCulled = false; CIN.oilMesh.renderOrder = 1;
  for (let i = 0; i < CIN.oilCap; i++) CIN.oilMesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
  R3.scene.add(CIN.oilMesh);
}
function cinBlastCraterInit() {
  if (CIN.blastCrater || cinLite()) return;
  CIN.bcCap = 48; CIN.bcLife = new Float32Array(CIN.bcCap); CIN.bcIdx = 0;
  const CRB = new MB(0); CRB.cyl('c', 0.5, 0.045, 0x241e18, PBR.CONC, 0, 0.01, 0, { seg: 10 }); CRB.cyl('c', 0.28, 0.055, 0x141210, PBR.DARKM, 0, 0.015, 0, { seg: 8 });
  CIN.blastCrater = new THREE.InstancedMesh(CRB.build().c, pbrMaterial(), CIN.bcCap);
  CIN.blastCrater.receiveShadow = true; CIN.blastCrater.frustumCulled = false;
  for (let i = 0; i < CIN.bcCap; i++) CIN.blastCrater.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
  R3.scene.add(CIN.blastCrater);
}
function cinOilSpawn(x, y, s) {
  if (!CIN.on || cinLite()) return;
  cinOilInit(); if (!CIN.oilMesh) return;
  const i = CIN.oilIdx++ % CIN.oilCap; CIN.oilLife[i] = 22 + Math.random() * 12;
  const sc = (s || 1) * (0.7 + Math.random() * 0.55);
  _ce.set(0, Math.random() * 6.28, 0); _cq.setFromEuler(_ce); _cv.set(x, heightAt(x, y) + 0.042, y);
  _cs.set(sc, 1, sc * (0.75 + Math.random() * 0.4)); CIN.oilMesh.setMatrixAt(i, _cm4.compose(_cv, _cq, _cs));
  CIN.oilMesh.instanceMatrix.needsUpdate = true;
}
function cinCombatCrater(x, y, s) {
  if (!CIN.on || cinLite()) return;
  cinBlastCraterInit(); if (!CIN.blastCrater) return;
  const i = CIN.bcIdx++ % CIN.bcCap; CIN.bcLife[i] = 28 + Math.random() * 16;
  const sc = Math.max(0.55, Math.min(2.2, (s || 1) * 0.85));
  _ce.set(0, Math.random() * 6.28, 0); _cq.setFromEuler(_ce); _cv.set(x, heightAt(x, y) + 0.012, y);
  _cs.set(sc, 1, sc); CIN.blastCrater.setMatrixAt(i, _cm4.compose(_cv, _cq, _cs));
  CIN.blastCrater.instanceMatrix.needsUpdate = true;
}
function cinTrackSpawn(x, y, ang) {
  if (!CIN.trkMesh) return;
  const i = CIN.trkIdx++ % CIN.trkCap; CIN.trkLife[i] = 14 + Math.random() * 8;
  _ce.set(0, -ang, 0); _cq.setFromEuler(_ce); _cv.set(x, heightAt(x, y) + 0.045, y);
  _cs.set(0.85 + Math.random() * 0.35, 1, 1); CIN.trkMesh.setMatrixAt(i, _cm4.compose(_cv, _cq, _cs));
  CIN.trkMesh.instanceMatrix.needsUpdate = true;
  // dual tread scars for heavy armour
  if (Math.random() < 0.55) {
    const side = 0.18 + Math.random() * 0.08, j = CIN.trkIdx++ % CIN.trkCap; CIN.trkLife[j] = 12 + Math.random() * 6;
    _cv.set(x + Math.cos(ang + 1.57) * side, heightAt(x, y) + 0.044, y + Math.sin(ang + 1.57) * side);
    CIN.trkMesh.setMatrixAt(j, _cm4.compose(_cv, _cq, _cs));
  }
}
function cinEjectShell(e, rs) {
  const w = UT[e.t] && UT[e.t].wpn, Wp = w && typeof W !== 'undefined' ? W[w] : null;
  if (!w || !(w === 'gat' || w === 'cannon' || (Wp && Wp.rate > 4))) return;
  const tang = rs ? rs.tang : e.tang, c = Math.cos(tang), s = Math.sin(tang), side = Math.random() < 0.5 ? 1 : -1;
  const x = (rs ? rs.x : e.x) + c * 0.5 - s * side * 0.35, y = (rs ? rs.y : e.y) + s * 0.5 + c * side * 0.35, z = heightAt(x, y) + 0.45;
  if (typeof FX !== 'undefined' && FX.spark) FX.spark.spawn(x, y, z, c * 0.6 + rnd(0.3), s * 0.6 + rnd(0.3), -0.5, 0.35, 0.04, 0.02, 0.85, 0.72, 0.4, 0.9, 4, 0);
}
function cinDecalsFade(mesh, life, cap, dt, baseLife) {
  if (!mesh || !life) return;
  let dirty = false;
  for (let i = 0; i < cap; i++) {
    if (life[i] <= 0) continue;
    life[i] -= dt; dirty = true;
    if (life[i] <= 0) { mesh.setMatrixAt(i, _cm4.makeScale(0, 0, 0)); continue; }
  }
  if (dirty) mesh.instanceMatrix.needsUpdate = true;
}
function cinTracksFrame(dt) {
  if (!CIN.on || cinLite()) return;
  cinTracksInit(); cinOilInit(); cinBlastCraterInit();
  let dirty = false;
  for (let i = 0; i < CIN.trkCap; i++) {
    if (CIN.trkLife[i] <= 0) continue;
    CIN.trkLife[i] -= dt; dirty = true;
    if (CIN.trkLife[i] <= 0) { CIN.trkMesh.setMatrixAt(i, _cm4.makeScale(0, 0, 0)); continue; }
    const k = Math.min(1, CIN.trkLife[i] / 14);
    CIN.trkMesh.getMatrixAt(i, _cm4); _cm4.decompose(_cv, _cq, _cs); _cs.x *= 0.99 + k * 0.01; CIN.trkMesh.setMatrixAt(i, _cm4.compose(_cv, _cq, _cs));
  }
  if (dirty) CIN.trkMesh.instanceMatrix.needsUpdate = true;
  cinDecalsFade(CIN.oilMesh, CIN.oilLife, CIN.oilCap, dt, 22);
  cinDecalsFade(CIN.blastCrater, CIN.bcLife, CIN.bcCap, dt, 28);
  const v = R3.view;
  for (const e of G.ents) {
    if (e.kind !== 'u' || e.hp <= 0) continue;
    const d = UT[e.t]; if (!d || d.air || d.armor === 'inf') continue;
    const rs = R3.rs.get(e.id); if (!rs || rs.x < v.x0 || rs.x > v.x1 || rs.y < v.y0 || rs.y > v.y1) continue;
    if (!e.path || !e.path.length) continue;
    const last = CIN.trkLast.get(e.id) || { x: rs.x, y: rs.y, t: 0 };
    const dist = Math.hypot(rs.x - last.x, rs.y - last.y);
    const heavy = e.t === 'heavy' || e.t === 'tsar' || e.t === 'arty' || d.mech;
    if (dist > (heavy ? 0.4 : 0.55)) {
      cinTrackSpawn(rs.x, rs.y, rs.ang);
      if (dist > 0.7 && Math.random() < dt * (heavy ? 14 : 6) * FX.mul) puff(rs.x - Math.cos(rs.ang) * d.r, rs.y - Math.sin(rs.ang) * d.r, heightAt(rs.x, rs.y) + 0.06, heavy ? 0.32 : 0.2, heavy ? 1.1 : 0.8, 0.48, 0.42, 0.14);
      last.x = rs.x; last.y = rs.y;
    }
    CIN.trkLast.set(e.id, last);
    if (e.lastFire && G.time - e.lastFire < 0.14 && (!G.opts.fog || visibleTo0(e))) cinEjectShell(e, rs);
  }
}
function cinBlastInit() {
  if (CIN.blastPool) return;
  CIN.blastPool = [];
  for (let i = 0; i < 8; i++) {
    const L = new THREE.PointLight(0xffc080, 0, 12, 2); L.visible = false; R3.scene.add(L);
    CIN.blastPool.push({ L, t: 0, life: 0 });
  }
}
function cinBlast(x, y, z, power) {
  if (!CIN.blastLights) return;
  cinBlastInit();
  const p = CIN.blastPool.find(b => b.t <= 0) || CIN.blastPool[0];
  p.t = p.life = 0.15 + Math.min(0.25, power * 0.12);
  p.L.visible = true; p.L.position.set(x, z != null ? z : heightAt(x, y) + 0.25, y);
  p.L.intensity = 1.2 + power * 2.8; p.L.color.setHSL(0.08 + Math.random() * 0.05, 0.85, 0.55);
  CIN.shockUV.set(x / MW, 1 - y / MH); CIN.shockStr = Math.min(1, 0.25 + power * 0.35); cinShockRing(x, y, 0.6 + power * 0.9);
}
function cinBlastLightsFrame(dt) {
  if (!CIN.blastPool) return;
  for (const p of CIN.blastPool) {
    if (p.t <= 0) continue;
    p.t -= dt;
    const k = p.t / p.life;
    p.L.intensity = (1.2 + k * 3) * k;
    if (p.t <= 0) { p.L.visible = false; p.L.intensity = 0; }
  }
  if (CIN.shockStr > 0) CIN.shockStr = Math.max(0, CIN.shockStr - dt * 2.2);
}
function cinShockRing(x, y, s) {
  if (!FX || !FX.rings) return;
  const r = FX.rings.find(rr => rr.t <= 0) || FX.rings[0];
  r.t = 0.38; r.s = s; r.m.visible = true;
  r.m.position.set(x, heightAt(x, y) + 0.14, y); r.m.material.color.setHex(0xffe8c0);
}
function cinShockFrame(dt) {
  if (CIN.shockStr > 0) CIN.shockStr = Math.max(0, CIN.shockStr - dt * 1.8);
}
function cinWeatherInit() {
  if (CIN.weatherSys || cinLite()) return;
  const gt = typeof glowTex === 'function' ? glowTex() : null;
  CIN.weatherSys = new PSys(800, false, gt, false);
}
function cinWeatherFrame(dt) {
  if (!CIN.weather || cinLite()) return;
  cinWeatherInit();
  const th = typeof mapTh === 'function' ? mapTh() : 'grass', v = R3.view, cx = (v.x0 + v.x1) * 0.5, cy = (v.y0 + v.y1) * 0.5;
  const mul = FX.mul * dt;
  if (th === 'volcano' || th === 'desert' || G.desert) {
    if (Math.random() < 28 * mul) CIN.weatherSys.spawn(cx + rnd(12), cy + rnd(10), 22 + Math.random() * 14, rnd(0.4), 0.25 + Math.random() * 0.5, rnd(0.25), 2.8 + Math.random() * 2, 0.06, 0.14, 0.35, 0.28, 0.22, 0.35, -0.08);
    if (th === 'volcano' && Math.random() < 6 * mul) CIN.weatherSys.spawn(cx + rnd(8), cy + rnd(8), 8 + Math.random() * 6, rnd(0.2), rnd(0.2), 0.8 + Math.random(), 1.4, 0.05, 0.12, 1, 0.45, 0.12, 0.85, -0.15);
  } else if (th === 'frost') {
    if (Math.random() < 35 * mul) CIN.weatherSys.spawn(cx + rnd(14), cy + rnd(12), 18 + Math.random() * 16, rnd(0.35), 0.15 + Math.random() * 0.35, rnd(0.2), 3.5 + Math.random() * 2, 0.03, 0.08, 0.92, 0.95, 1, 0.5, 0);
  } else if (th === 'grass') {
    if (Math.random() < 4 * mul) CIN.weatherSys.spawn(cx + rnd(16), cy + rnd(14), 6 + Math.random() * 8, 0.8 + Math.random() * 0.6, rnd(0.15), rnd(0.1), 2.2, 0.08, 0.2, 0.55, 0.5, 0.42, 0.22, 0);
  }
  CIN.weatherSys.update();
}
function cinMotionBlurUniforms(dt) {
  const cam = R3.camera, el = R3.renderer.domElement;
  if (!cam || !el) return;
  _cv.set(0, 0, -1).applyQuaternion(cam.quaternion).add(cam.position).project(cam);
  const ndc = CIN._pend.set((_cv.x + 1) * 0.5, (1 - _cv.y) * 0.5);
  if (CIN._pcamInit) CIN.camVel.set((ndc.x - CIN._pcam.x) / Math.max(1, dt), (ndc.y - CIN._pcam.y) / Math.max(1, dt));
  else CIN.camVel.set(0, 0);
  CIN._pcam.copy(ndc); CIN._pcamInit = 1;
  CIN.camZoomVel = (R3.cam.td - (CIN._pz || R3.cam.td)) / Math.max(1, dt);
  CIN._pz = R3.cam.td;
  if (!CIN.mblur) CIN.camVel.multiplyScalar(0);
}
function cinFrame(dt) {
  cinBoot();
  if (!CIN.on) return;
  cinMotionBlurUniforms(dt);
  cinAtmosFrame(dt);
  cinTracksFrame(dt);
  cinBlastLightsFrame(dt);
  cinShockFrame(dt);
  cinWeatherFrame(dt);
  if (CIN.reflect && !cinLite()) cinWaterReflect(R3.scene, R3.camera);
  else if (R3.water && R3.water.material.uniforms.uRefOn) R3.water.material.uniforms.uRefOn.value = 0;
}
function cinResize(w, h) {
  if (!CIN.refPatched) cinWaterReflectInit();
  const sc = R3.qName === 'ultra' ? 0.5 : 0.38, rw = Math.max(64, (w * sc) | 0), rh = Math.max(64, (h * sc) | 0);
  if (CIN.refRT && CIN.refRT.width === rw && CIN.refRT.height === rh) return;
  if (CIN.refRT) CIN.refRT.dispose();
  CIN.refRT = new THREE.WebGLRenderTarget(rw, rh, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
  if (R3.water && R3.water.material.uniforms.uRef) R3.water.material.uniforms.uRef.value = CIN.refRT.texture;
}
function cinApplyQuality(q) {
  const lite = cinLite(), hi = R3.qName === 'high' || R3.qName === 'ultra', soft = cinSoftGL();
  CIN.on = !lite && q.cinema !== false;
  CIN.reflect = CIN.on && hi && q.reflect !== false && !cinSkipTheme() && !soft;
  CIN.mblur = CIN.on && hi && q.mblur !== false;
  CIN.blastLights = CIN.on && !lite && q.blastLights !== false;
  CIN.weather = CIN.on && !lite && q.weather !== false && !cinSkipTheme();
  if (CIN.atmos) CIN.atmos.visible = CIN.on;
  if (CIN.godRays) CIN.godRays.forEach(m => { m.visible = CIN.on; });
  if (CIN.sand) CIN.sand.visible = CIN.on;
  if (CIN.crater) CIN.crater.visible = CIN.on;
  if (CIN.casings) CIN.casings.visible = CIN.on;
  if (CIN.oilMesh) CIN.oilMesh.visible = CIN.on;
  if (CIN.blastCrater) CIN.blastCrater.visible = CIN.on;
  if (CIN.trkMesh) CIN.trkMesh.visible = CIN.on;
  if (CIN.foam) CIN.foam.visible = CIN.on;
  if (CIN.trkMesh) CIN.trkMesh.visible = CIN.on;
  if (CIN.weatherSys) CIN.weatherSys.mesh.visible = CIN.weather;
  if (!CIN.reflect && R3.water && R3.water.material.uniforms.uRefOn) R3.water.material.uniforms.uRefOn.value = 0;
}