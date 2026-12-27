'use strict';
// ===== v7.10.0 battlefield feel (RENDER ONLY: reads the sim, never writes it; Math.random only feeds visuals) =====
// - burnt-out wrecks: vehicles leave a smoking hull and throw their turret, aircraft fall out of the sky, buildings cave in and leave rubble
// - Commander Powers: danger rings everyone can see, bomber fly-over, parachutes, fire, EMP, shield dome, radar sweep
// - promotion flash, damage trail on health bars, rank chevrons, victory camera
// Budgets follow the quality preset (phones / Quiet / Low get far fewer wrecks and particles) and everything honours Reduce Motion.
const JC = { wr: [], falls: [], rub: [], zones: new Map(), hb: new WeakMap(), mats: {}, rubGeo: {}, fin: null };
const jcLite = () => !R3.q || R3.q.quiet || R3.qName === 'mobile' || R3.qName === 'low';
const jcCalm = () => typeof IF_MOTION !== 'undefined' && IF_MOTION.reduced();
const jcSeen = (x, y) => !G.opts.fog || seen0(idx(Math.max(0, Math.min(MW - 1, Math.floor(x))), Math.max(0, Math.min(MH - 1, Math.floor(y)))));
const jcVis = (x, y) => !G.opts.fog || vis0(idx(Math.max(0, Math.min(MW - 1, Math.floor(x))), Math.max(0, Math.min(MH - 1, Math.floor(y)))));
function jcBurnt() { return JC.mats.burnt || (JC.mats.burnt = new THREE.MeshLambertMaterial({ color: 0x1a1613, emissive: 0x070403 })); }
function unitScale(e) { const d = UT[e.t]; return (RVS[e.t] || 1) * (d.vs || 1) * (e.elite ? 1.18 : 1) * (d.vs ? 1 : d.armor === 'inf' ? 1 : d.mech ? 0.85 : d.jet ? 1.1 : d.air ? 0.9 : e.t === 'harv' ? 0.62 : 0.8); }

// ---------- wrecks ----------
function addWreck(e, rs) {
  const d = UT[e.t], cap = jcLite() ? 8 : 26; if (!rs || d.kami || FX.mul < 0.12) return;
  const M = getModel('u', e.t, e.team), s = unitScale(e), g = new THREE.Group(), body = new THREE.Mesh(M.body, jcBurnt());
  body.castShadow = true; g.add(body); g.scale.setScalar(s); g.position.set(rs.x, rs.z, rs.y); g.rotation.set(0, -rs.ang, 0, 'YXZ'); R3.scene.add(g);
  const w = { g, x: rs.x, y: rs.y, t: 0, air: !!d.air, life: jcLite() ? 7 : 14, r: d.r, tilt: rnd(0.24), roll: rnd(0.3) };
  if (w.air) { w.vx = Math.cos(rs.ang) * d.sp * 0.45; w.vy = Math.sin(rs.ang) * d.sp * 0.45; w.vz = 0.6; w.sp = 3 + Math.random() * 4; }
  else if (M.turret && !jcCalm()) { const pv = M.piv.turret || [0, 0.3, 0], tm = new THREE.Mesh(M.turret, jcBurnt()); tm.castShadow = true; tm.scale.setScalar(s); R3.scene.add(tm);
    w.tm = tm; w.tp = new THREE.Vector3(rs.x, rs.z + pv[1] * s, rs.y); w.tv = new THREE.Vector3(rnd(2.6), 5 + Math.random() * 3, rnd(2.6)); w.tr = new THREE.Vector3(rnd(9), rnd(5), rnd(9)); tm.rotation.y = -rs.tang; }
  JC.wr.push(w); while (JC.wr.length > cap) dropWreck(JC.wr.shift());
}
function dropWreck(w) { R3.scene.remove(w.g); if (w.tm) R3.scene.remove(w.tm); }
function wrecksFrame(dt) {
  JC.wr = JC.wr.filter(w => { w.t += dt; const gh = heightAt(w.x, w.y), vis = jcSeen(w.x, w.y) && inView(w.x, w.y);
    w.g.visible = vis; if (w.tm) w.tm.visible = vis;
    if (w.air) { // shot-down aircraft: spiral down trailing smoke, then hit the ground
      w.vz -= 7.5 * dt; w.x += w.vx * dt; w.y += w.vy * dt; w.g.position.set(w.x, w.g.position.y + w.vz * dt, w.y); w.g.rotation.x += w.sp * dt * 0.5; w.g.rotation.y += w.sp * dt; w.g.rotation.z -= dt * 0.8;
      if (vis && Math.random() < 30 * dt * FX.mul) puff(w.x, w.y, w.g.position.y, 0.35, 1.7, 0.1, 0.75, 0.3); if (vis && Math.random() < 24 * dt * FX.mul) FX.fire.spawn(w.x, w.y, w.g.position.y, 0, 0, 0.3, 0.35, 0.35, 0.1, 1, 0.5, 0.15, 0.9, 0);
      if (w.g.position.y > gh + 0.1) return true;
      w.air = false; w.t = Math.max(w.t, w.life * 0.45); w.g.position.y = gh + 0.08; w.g.rotation.set(rnd(0.5), w.g.rotation.y, rnd(0.5)); if (vis) { explosion3(w.x, w.y, gh + 0.1, 0.9); sfx('boom', w.x, w.y); shake(0.1, w.x, w.y); } return true; }
    const f = Math.min(1, w.t / 0.35), sink = Math.max(0, w.t - (w.life - 2.5)) * 0.22;
    w.g.position.y = gh + 0.02 + Math.sin(Math.min(1, w.t / 0.35) * Math.PI) * 0.16 - sink; w.g.rotation.z = w.tilt * f; w.g.rotation.x = w.roll * f;
    if (w.tm) { if (!w.rest) { w.tv.y -= 15 * dt; w.tp.addScaledVector(w.tv, dt); w.tm.rotation.x += w.tr.x * dt; w.tm.rotation.y += w.tr.y * dt; w.tm.rotation.z += w.tr.z * dt;
        const th = heightAt(w.tp.x, w.tp.z) + 0.1; if (w.tp.y < th) { w.tp.y = th; if (w.tv.y < -2.5) { w.tv.y *= -0.3; w.tv.x *= 0.5; w.tv.z *= 0.5; w.tr.multiplyScalar(0.45); if (vis) puff(w.tp.x, w.tp.z, th, 0.3, 0.8, 0.5, 0.4, 0.2); } else w.rest = 1; }
        if (vis && Math.random() < 26 * dt * FX.mul) puff(w.tp.x, w.tp.z, w.tp.y, 0.16, 0.9, 0.12, 0.6, 0.3); }
      w.tm.position.set(w.tp.x, w.tp.y - sink, w.tp.z); }
    if (vis && w.t < w.life * 0.75) { const k = 1 - w.t / w.life; if (Math.random() < dt * 9 * k * FX.mul) puff(w.x + rnd(0.3), w.y + rnd(0.3), gh + 0.35, 0.28, 2.6, 0.1, 0.7, 1.0); if (w.t < 5 && Math.random() < dt * 12 * FX.mul) FX.fire.spawn(w.x + rnd(w.r), w.y + rnd(w.r), gh + 0.2, 0, 0, 0.9, 0.5, 0.26, 0.08, 1, 0.5, 0.14, 0.85, -0.8); }
    if (w.t < w.life) return true; dropWreck(w); return false; });
}
// ---------- buildings cave in ----------
function collapse(e) { // takes the building object over from the renderer: returns false when there is nothing to animate
  const o = R3.objs.get(e.id); if (!o || o.cs || !o.g.visible || isWallT(e.t)) return false;
  R3.objs.delete(e.id); if (o.sc) o.sc.visible = false; if (o.flag) o.flag.visible = false; JC.falls.push({ o, e, t: 0, h: heightAt(e.x, e.y), tx: rnd(0.16), tz: rnd(0.16) }); return true; }
function fallsFrame(dt) {
  JC.falls = JC.falls.filter(f => { f.t += dt; const k = Math.min(1, f.t / 1.15), e = f.e, q = k * k; f.o.g.position.y = f.h - q * 1.9; f.o.g.rotation.x = f.tx * q; f.o.g.rotation.z = f.tz * q;
    if (!jcCalm()) { f.o.g.position.x = e.x + rnd(0.07) * (1 - k); f.o.g.position.z = e.y + rnd(0.07) * (1 - k); }
    for (let i = 0; i < 40 * dt * FX.mul * e.w; i++) { const a = Math.random() * 6.283, r = e.w * 0.55; puff(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, f.h + 0.15, 0.5, 1.7, G.desert ? 0.62 : 0.42, 0.55, 0.35); }
    if (k < 1) return true; R3.scene.remove(f.o.g); addRubble(e); return false; }); }
function rubbleGeo(w) { if (JC.rubGeo[w]) return JC.rubGeo[w]; const L = [], R = mkRng(40 + w * 7), n = 10 + w * 7;
  for (let i = 0; i < n; i++) { const a = R() * 6.283, r = Math.sqrt(R()) * w * 0.46, s = 0.1 + R() * 0.24; L.push([s * (1 + R()), s * 0.7, s * (0.6 + R()), Math.cos(a) * r, s * 0.2 + (1 - r / (w * 0.5)) * 0.16, Math.sin(a) * r, rnd(0.7), R() * 3]); }
  for (let i = 0; i < w; i++) L.push([w * 0.4, 0.05, 0.05, (R() - 0.5) * w * 0.5, 0.25, (R() - 0.5) * w * 0.5, (R() - 0.5) * 1.2, R() * 3]);
  return JC.rubGeo[w] = csMerge(L); }
function addRubble(e) { const m = new THREE.Mesh(rubbleGeo(Math.max(e.w, e.h)), JC.mats.rub || (JC.mats.rub = new THREE.MeshLambertMaterial({ color: 0x3b3732 }))); m.castShadow = m.receiveShadow = true;
  m.position.set(e.x, heightAt(e.x, e.y), e.y); m.rotation.y = Math.random() * 6; R3.scene.add(m); JC.rub.push({ m, x: e.x, y: e.y, w: e.w, t: 0 }); while (JC.rub.length > (jcLite() ? 6 : 16)) R3.scene.remove(JC.rub.shift().m); }
function rubbleFrame(dt) { JC.rub = JC.rub.filter(r => { r.t += dt; r.m.visible = inView(r.x, r.y) && jcSeen(r.x, r.y); if (r.m.visible && r.t < 14 && Math.random() < dt * 5 * FX.mul) puff(r.x + rnd(r.w * 0.6), r.y + rnd(r.w * 0.6), r.m.position.y + 0.3, 0.35, 2.8, 0.13, 0.6, 0.9); if (r.t > 40) r.m.position.y -= dt * 0.12; if (r.t < 44) return true; R3.scene.remove(r.m); return false; }); }
const clearRubble = b => { JC.rub = JC.rub.filter(r => { if (Math.abs(r.x - b.x) > (r.w + b.w) / 2 || Math.abs(r.y - b.y) > (r.w + b.h) / 2) return true; R3.scene.remove(r.m); return false; }); };

// ---------- Commander Powers ----------
const jcCol = team => team === ME || !foe(team, ME) ? 0xffd060 : 0xff3b28;
function jcDisc(r, col, op) { const g = new THREE.Group(), ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false, fog: false })),
    fill = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, depthTest: false, fog: false })), sweep = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2), ring.material);
  ring.renderOrder = fill.renderOrder = sweep.renderOrder = 7; g.add(ring, fill, sweep); g.scale.set(r, 1, r); g.ring = ring; g.fill = fill; g.sweep = sweep; return g; }
// a bomber run hits a strip, everything else a circle: the ring always shows the real danger area
function jcShape(g, p, a) { if (p.kind === 'run') { g.scale.set(p.len / 2 + p.splash, 1, p.splash * 1.1); g.rotation.y = -a; } else { g.scale.set(p.r, 1, p.r); g.rotation.y = 0; } }
function zoneMake(z) {
  const p = POWERS[z.k], o = { p, z, own: !foe(z.team, ME) }, col = { scan: 0x58c8ff, heal: 0x5cff8a, shield: 0x6fb8ff, haste: 0xffa040, burn: 0xff7a1a }[p.kind] || jcCol(z.team);
  o.disc = jcDisc(p.r, col, 0.1); jcShape(o.disc, p, z.a); o.disc.position.set(z.x, heightAt(z.x, z.y) + 0.18, z.y); R3.scene.add(o.disc);
  if (p.kind === 'shield') { o.dome = new THREE.Mesh(new THREE.SphereGeometry(p.r, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4aa8ff, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })); o.dome.scale.y = 0.42; o.dome.position.copy(o.disc.position); o.dome.renderOrder = 8; R3.scene.add(o.dome); }
  if (p.kind === 'run') { const M = getModel('u', 'bomber', z.team), g = new THREE.Group(); for (const k in M) if (k !== 'piv' && M[k].attributes) { const m = new THREE.Mesh(M[k], pbrMaterial()), pv = M.piv[k] || [0, 0, 0]; if (k !== 'body') m.position.set(pv[0], pv[1], pv[2]); m.castShadow = true; g.add(m); } g.scale.setScalar(1.9); g.rotation.y = -z.a; R3.scene.add(g); o.jet = g; }
  if (p.kind === 'drop') { o.ch = []; const geo = new THREE.SphereGeometry(0.62, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat = new THREE.MeshLambertMaterial({ color: TEAMCOL[z.team], side: THREE.DoubleSide }); for (let i = 0; i < p.sh; i++) { const g = new THREE.Group(), c = new THREE.Mesh(geo, mat), b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.16), jcBurnt()); c.position.y = 1; c.castShadow = true; g.add(c, b); R3.scene.add(g); o.ch.push(g); } }
  JC.zones.set(z.id, o); return o; }
function zoneDrop(id, o) { for (const m of [o.disc, o.dome, o.jet, ...(o.ch || [])]) if (m) { R3.scene.remove(m); if (m === o.disc || m === o.dome) m.traverse(q => { if (q.geometry) q.geometry.dispose(); }); } JC.zones.delete(id); }
function zonesFrame(dt) {
  const live = new Set(), m = Math.max(FX.mul, jcLite() ? 0.4 : 0.6); // what decides a fight must stay visible even when the board is busy
  for (const z of G.zones || []) { live.add(z.id); const o = JC.zones.get(z.id) || zoneMake(z), p = o.p, t = G.time - z.t0, w = p.warn, h = heightAt(z.x, z.y);
    const see = o.own || p.off || jcVis(z.x, z.y); o.disc.visible = see && p.kind !== 'swarm'; o.see = see; o.last = R3.time;
    const pulse = 0.5 + 0.5 * Math.sin(R3.time * (t < w ? 6 + 10 * t / w : 3)); o.disc.ring.material.opacity = 0.55 + 0.45 * pulse; o.disc.fill.material.opacity = (t < w ? 0.1 + 0.16 * (t / w) : p.kind === 'burn' ? 0.3 : 0.07) * (0.7 + 0.3 * pulse);
    o.disc.sweep.scale.setScalar(t < w ? Math.max(0.02, 1 - t / w) : (R3.time * 0.7) % 1); if (!see) continue;
    const at = () => { const a = Math.random() * 6.283, r = p.r * Math.sqrt(Math.random()); return [z.x + Math.cos(a) * r, z.y + Math.sin(a) * r]; };
    if (p.kind === 'burn' && t >= w) { for (let i = 0; i < 95 * dt * m; i++) { const [x, y] = at(); FX.fire.spawn(x, y, heightAt(x, y) + 0.1, rnd(0.3), rnd(0.3), 1.3, 0.5 + Math.random() * 0.4, 0.75, 0.3, 1, 0.42 + Math.random() * 0.16, 0.1, 0.8, -0.8); } if (Math.random() < 9 * dt * m) { const [x, y] = at(); puff(x, y, heightAt(x, y) + 0.7, 0.6, 2.6, 0.1, 0.6, 1.2); } }
    if (p.kind === 'heal') for (let i = 0; i < 26 * dt * m; i++) { const [x, y] = at(); FX.spark.spawn(x, y, heightAt(x, y) + 0.1, 0, 0, 1.1, 0.8, 0.16, 0.05, 0.35, 1, 0.5, 1, 0); }
    if (p.kind === 'scan') { const a = R3.time * 2.2; for (let i = 0; i < 3; i++) { const r = p.r * Math.random(); FX.spark.spawn(z.x + Math.cos(a) * r, z.y + Math.sin(a) * r, h + 0.2, 0, 0, 0, 0.4, 0.22, 0.1, 0.25, 0.7, 1, 0.8, 0, 0); } }
    if (o.dome) { o.dome.material.opacity = 0.1 + 0.05 * pulse; o.dome.scale.setScalar(Math.min(1, t * 4)); o.dome.scale.y *= 0.42; }
    if (o.jet) { const f = (t - w - p.sh * p.every / 2) * 17; o.jet.visible = Math.abs(f) < 38; o.jet.position.set(z.x + Math.cos(z.a) * f, h + 5.2, z.y + Math.sin(z.a) * f); if (!o.roar && f > -26) { o.roar = 1; sfx('flyby', z.x, z.y); } }
    if (o.ch) o.ch.forEach((g, i) => { const a = i * 6.283 / p.sh, k = Math.min(1, t / Math.max(0.1, w)); g.position.set(z.x + Math.cos(a) * 1.2 + Math.sin(R3.time * 1.3 + i) * 0.15, h + 0.3 + 9 * (1 - k) + i * 0.25 * (1 - k), z.y + Math.sin(a) * 1.2); g.rotation.z = Math.sin(R3.time * 1.6 + i) * 0.14; }); }
  for (const [id, o] of JC.zones) if (!live.has(id)) { if (o.jet && R3.time - (o.last || 0) < 1.8) { const f = o.f2 = (o.f2 == null ? 7 : o.f2) + dt * 17; o.jet.position.set(o.z.x + Math.cos(o.z.a) * f, heightAt(o.z.x, o.z.y) + 5.2, o.z.y + Math.sin(o.z.a) * f); o.disc.visible = false; continue; } zoneDrop(id, o); }
  // units under an effect
  if ((JC.efT = (JC.efT || 0) + dt) > 0.07) { JC.efT = 0; for (const e of G.ents) { if (!(e.empT > G.time || e.hsT > G.time) || !inView(e.x, e.y) || !visibleTo0(e)) continue; const z = heightAt(e.x, e.y) + (e.z || 0);
      if (e.empT > G.time) { const s = (e.w || 0.8) * 0.5; for (let q = 0; q < 2; q++) flash(e.x + rnd(s * 2), e.y + rnd(s * 2), z + 0.3 + Math.random() * 0.6, 0.55, 0.45, 0.75, 1); }
      if (e.hsT > G.time && e.path && e.path.length) FX.fire.spawn(e.x - Math.cos(e.ang) * 0.4, e.y - Math.sin(e.ang) * 0.4, z + 0.18, 0, 0, 0.1, 0.35, 0.3, 0.05, 1, 0.55, 0.15, 0.7, 0); } }
}
function powerFx(ev) { // the call itself: message, siren, minimap ping
  const p = POWERS[ev.k], mine = ev.team === ME, ally = !foe(ev.team, ME), P = G.players[ev.team], who = mine ? '' : P.name + ': ';
  if (p.kind === 'haste' && (ally || jcVis(ev.x, ev.y))) { ring(ev.x, ev.y, p.r); for (let i = 0; i < 26 * FX.mul; i++) { const a = i / 26 * 6.283; FX.fire.spawn(ev.x + Math.cos(a) * p.r, ev.y + Math.sin(a) * p.r, heightAt(ev.x, ev.y) + 0.2, -Math.cos(a) * 5, -Math.sin(a) * 5, 0.5, 0.5, 0.5, 0.1, 1, 0.6, 0.2, 0.9, 0); } }
  if (mine) { sfx(p.off ? 'radio' : p.kind === 'heal' ? 'heal' : 'radio'); uiMsg(`${p.ic} ${p.n}` + (p.warn ? ` inbound: ${p.warn} s` : ' active')); if (p.kind === 'shield' || p.kind === 'haste') sfx('powerup', ev.x, ev.y); }
  else if (ally) uiMsg(`${p.ic} ${who}${p.n}`);
  else if (p.off && !G.watch) { const near = G.ents.some(e => e.team === ME && e.hp > 0 && dhypot(e.x - ev.x, e.y - ev.y) < p.r + 4); if (near) { sfx('siren'); announce(`${p.ic} Enemy ${p.n} — move out!`, 'epw', 1.5); UI.alerts.unshift({ txt: p.n + ' incoming', x: ev.x, y: ev.y, t: p.warn + 3 }); UI.alerts.length = Math.min(UI.alerts.length, 3); } }
  if (mine || ally || p.off) UI.pings.push({ x: ev.x, y: ev.y, t: 3 }); }
function powerHit(ev) { const p = POWERS[ev.k], z = heightAt(ev.x, ev.y); if (!inView(ev.x, ev.y)) { if (p.kind !== 'drop') sfx('boom', ev.x, ev.y); return; }
  if (p.kind === 'emp') { ring(ev.x, ev.y, p.r * 1.2); flash(ev.x, ev.y, z + 1.5, 5, 0.4, 0.65, 1); for (let b = 0; b < 7; b++) { const a = Math.random() * 6.283, r = p.r * Math.random(); let x = ev.x + Math.cos(a) * r, y = ev.y + Math.sin(a) * r, h = z; for (let k = 0; k < 11; k++) { FX.spark.spawn(x, y, h, 0, 0, 0, 0.32, 0.34, 0.3, 0.35, 0.6, 1, 1, 0, 0); x += rnd(0.5); y += rnd(0.5); h += 0.62; } } sfx('thunder', ev.x, ev.y); shake(0.35, ev.x, ev.y); return; }
  if (p.kind === 'drop') { for (let i = 0; i < 14 * FX.mul; i++) puff(ev.x + rnd(3), ev.y + rnd(3), z + 0.1, 0.5, 1.3, 0.5, 0.5, 0.3); sfx('unit'); return; }
  const big = p.kind === 'run'; for (let k = 1; k < 5; k++) FX.spark.spawn(ev.x + 0.25 * k, ev.y - 0.12 * k, z + k * 1.1, 0, 0, 0, 0.12, 0.34, 0.2, 1, 0.8, 0.5, 1, 0, 0);
  explosion3(ev.x, ev.y, z + 0.1, big ? 1.55 : 1.05); sfx(big ? 'boomBig' : 'boom', ev.x, ev.y); shake(big ? 0.28 : 0.16, ev.x, ev.y); }
function promoteFx(ev) { const u = ev.u, mine = ev.team === ME; if (!inView(u.x, u.y) || !visibleTo0(u)) return; const z = heightAt(u.x, u.y) + (u.z || 0); ring(u.x, u.y, 1.2);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; FX.spark.spawn(u.x + Math.cos(a) * 0.5, u.y + Math.sin(a) * 0.5, z + 0.15, 0, 0, 1.5 + ev.l * 0.3, 0.8, 0.15, 0.05, 1, 0.82, 0.3, 1, 0); } if (mine) sfx('promote', u.x, u.y); }

// ---------- overlay helpers (called from ui.js overlay) ----------
function hbTrail(e, f) { // recent damage drains behind the bar, so a glance shows who is being hit right now
  let h = JC.hb.get(e); const now = R3.time; if (!h) { JC.hb.set(e, h = { f, t: now }); return f; } const dt = Math.min(0.2, now - h.t); h.t = now; if (h.f <= f) h.f = f; else h.f = Math.max(f, h.f - dt * (0.12 + (h.f - f) * 1.6)); return h.f; }
function drawFx(x, px, py, e) { // status mark over the health bar: shut down / shielded / blitz (shape + colour, so it works without colour vision)
  const t = G.time, s = e.empT > t ? ['⚡', '#8fd0ff'] : e.shT > t ? ['⛨', '#8fd0ff'] : e.hsT > t ? ['»', '#ffc060'] : null; if (!s) return; x.font = 'bold 13px system-ui,sans-serif'; x.textAlign = 'center'; x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,.9)'; x.strokeText(s[0], px, py - 5); x.fillStyle = s[1]; x.fillText(s[0], px, py - 5); x.textAlign = 'left'; }
function drawRank(x, px, py, n) { // v7.12.0: Veteran/Elite = gold chevrons; Ace = two chevrons + star (reads on snow and fire)
  const nCh = Math.min(n, 2);
  for (let p = 0; p < 2; p++) { x.strokeStyle = p ? (n > 2 ? '#fff6c0' : '#ffd23d') : 'rgba(0,0,0,.9)'; x.lineWidth = p ? 2.2 : 5; x.lineJoin = 'round'; x.beginPath();
    for (let i = 0; i < nCh; i++) { const y = py + 2 - i * 4.6; x.moveTo(px - 5.2, y - 3.2); x.lineTo(px, y + 1.6); x.lineTo(px + 5.2, y - 3.2); } x.stroke(); }
  if (n >= 3) { const sy = py - 11, outer = 4.4, inner = 1.8; x.beginPath();
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 5, b = a + Math.PI / 5; if (!i) x.moveTo(px + Math.cos(a) * outer, sy + Math.sin(a) * outer); else x.lineTo(px + Math.cos(a) * outer, sy + Math.sin(a) * outer); x.lineTo(px + Math.cos(b) * inner, sy + Math.sin(b) * inner); }
    x.closePath(); x.lineWidth = 3.6; x.strokeStyle = 'rgba(0,0,0,.9)'; x.stroke(); x.fillStyle = '#fff6c0'; x.fill(); } }

// ---------- victory camera: glide to the last building as it falls, then show the result ----------
function finaleHold(dt) { // true = keep the end screen back for a moment
  if (JC.fin === null) { const l = JC.lastB; JC.fin = l && R3.time - l.t < 1.2 && !jcCalm() && !document.hidden && !G.replay ? { t: 0, x: l.x, y: l.y } : false; if (JC.fin) { jumpTo(l.x, l.y); R3.cam.td = Math.min(R3.cam.td, 24); } }
  if (!JC.fin) return false; JC.fin.t += dt; if (Math.random() < dt * 5) explosion3(JC.fin.x + rnd(4), JC.fin.y + rnd(4), heightAt(JC.fin.x, JC.fin.y) + 0.4, 1 + Math.random()); return JC.fin.t < 2.4; }

function juiceFrame(dt) { wrecksFrame(dt); fallsFrame(dt); rubbleFrame(dt); zonesFrame(dt); }
