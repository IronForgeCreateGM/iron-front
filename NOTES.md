# Iron Front — Architecture notes (v3)

No build step. `index.html` loads classic scripts in order (globals, no ES modules → works from file:// in Safari/Chrome):

| File | Role |
|---|---|
| vendor/three.min.js | Three.js r149 UMD |
| js/data.js | All tuning: damage table, weapons, buildings (BT), units (UT, `alt` = extra producers, e.g. harv from hq), economy constants (ORE_VALUE, HARV_CAP, MINE_RATE, ORE_REGROW) |
| js/sim.js | Deterministic headless sim (`G`): map gen, production, A* (with wall/congestion costs), movement + waypoint queues (`u.wq`), combat, harvesters (reservation, dock queue), per-team fog `G.visT/seenT` |
| js/ai.js | AI using only `visibleTo(team, e)` + remembered buildings (`P.aiS.known`) |
| js/audio.js | WebAudio synth sfx |
| js/gfx/models.js | `MB` model builder: beveled boxes/cyl/etc. merged into one geometry per part with `color` + `pbr`(metal, rough, emissive) attributes; `pbrMaterial()` patches MeshStandardMaterial; `fowPatch()` injects shader fog-of-war; `UNIT_MODELS`/`BLD_MODELS` with pivots (`turret`, `rotor`, `load`, `spin`, `head`, `tip`) |
| js/gfx/terrain.js | heightfield `HF` + `heightAt()`, splat terrain shader, water shader, fog texture, ore instancing, foliage instancing + `clearFoliage()` |
| js/gfx/fx.js | `PSys` instanced billboard particles (ring buffer, shader-side motion), flipbook generator, debris, scorch decals, rings, projectile instancing |
| js/gfx/post.js | HDR render target → bloom chain → final (ACES/grade/vignette/sRGB) → FXAA |
| js/render.js | `R3`: quality presets, env/PMREM, unit InstancedMesh pools (`unitIM`, key `type|team`), building objects, event→fx, camera smoothing, culling rect, picking helpers, portraits |
| js/ui.js | Sidebar/tabs/hotkeys/tooltips/context panel/alerts/minimap/overlay(health bars, waypoints)/input/settings (localStorage `if_settings`) |
| js/main.js | Menu, loop (30 Hz fixed sim, render per rAF), URL modes |

## Conventions
- World tile units; sim (x, y) → three (x, height, y). Units face +x in model space.
- The renderer reads `G` only; sim → renderer communication goes via `G.events` (`fire`, `hit`, `die`, `place`, `ready`, `unit`, `capture`, `attacked`).
- Colors: `ColorManagement.legacyMode=false`; hex colors are converted to linear automatically. The scene renders linear HDR into the post RT; only the final pass does tone mapping and sRGB.
- To add a unit: add `UT` entry in data.js plus `UNIT_MODELS[t](B)` in models.js (body/turret/rotor parts plus `B.piv`). Portraits are generated automatically.

## URL params (testing)
`?autostart=1`, `?demo=SECONDS&zoom=Z&ox=&oy=` (AI vs AI fast-forward, camera on fighting), `?selftest=1`, `?stress=150` (draw-call stress), `?q=low|med|high|ultra`, `?dbg=1`. **Since v7.9.38 these QA flags (and ?unlock=, ?relays/?mqtt/?trackers/?turn/?strategies) work only on localhost / 127.0.0.1 / file:// — on the live site (ironforgecreategm.github.io) and in the app `js/prodgate.js` strips them from the URL before anything reads it (kept: room, name, key, v, motion, analytics=0, sentry=0, strategies=relay). Test locally with `python3 -m http.server`.**
Headless: `node test/sim-test.js`; Chrome: `google-chrome --headless=new --use-angle=swiftshader --enable-unsafe-swiftshader --virtual-time-budget=4000 --screenshot=... "file://.../index.html?demo=300&q=ultra"`.

## v3.1
- `DIFF` (data.js): `firstAttack`, `waveGap`, `waveInc`, `harassAfter`, `scoutAfter`.
- `UPG`, `UPG_DMG`, `UPG_RNG`, `DEF_RESEARCH` (data.js); `defW(b)` gives the effective upgraded weapon; `upgradeInfo` and `upgradeB` (sim.js); building fields `lvl`, `upT`, `upDur`, `upKind`.
- Formations: `formationSlots`, `orderFormation`, `setStance` (sim.js); unit fields `stance` ('hold'|'aggr'), `guard`, `face`.
- Post uniforms `uExpo`, `uCon`, `uBri`, `uSat` are bound to the Settings sliders (localStorage `if_settings`).
- `?showcase=1` shows a staged scene (upgraded turrets plus a formation).

## v3.2 architecture
- New data: DMG types snipe/fire/bomb/aam; W.ammo (jets), W.spread; UT.heal (medic), UT.jet; BT.airfield; TEAMPAINT (body paint) vs TEAMCOL (accents only); DIFF.chief.
- sim.js: tscore()/acquire() scoring; respond() on damage (src passed through projectiles: p.src, p.est; target.inc = in-flight damage); jetStep() state u.js fly|rtb|landed; medic(); vis0/seen0 + G.spectate for spectator rendering without giving AI vision.
- ai.js: chiefArmy() (group S.grp, staging formation, retreat), AI_ORDER_CHIEF, air strikes block.
- models.js: MB colours 'T' paint, 'TD' dark paint, 'TA' accent, 'TL' accent light. Shader: camo on PBR.PAINT (rough 0.62, units only), buildings use BPAINT; grime + base dirt via vLoc.
- main.js: ?watch=<diff>&seed=N&ff=seconds; ?rec=1 exposes window.__rec(ticks) for frame capture; director() camera.

## v4 architecture
- Players: `G.players[i]` has `{team:i, ally, start, ai, diff, fac, name, out}`. `foe(a,b)` decides hostility. `G.visT/seenT[i]` are shared arrays per alliance. Colours are written into TEAMPAINT/TEAMCOL/MMCOL per game (MODEL_CACHE is cleared).
- Map: genMap builds one 48x48 quadrant and mirrors it with mir(). It sets G.rich, G.bridge, G.forest, G.monument, G.vents, G.starts (4) and G.sites ({x,y,k:main|nat|mid}). Rendering of these is in terrain.js buildLandmarks().
- Lobby: main.js has SLOT_TYPES, PRESETS, buildSlots(), lobbyInit() and lobbyRead(). Use `?preset=coop|wsi|w1|w2|duel` and `&ff=secs&auto=1&nofog=1&cx=&cy=&zoom=` for testing.
- AI: aiGrowth() and aiSite() handle expansions and growth; aiFocus() and aiPing() handle ally cooperation; huntTarget() handles search. siExtras() can be ablated with globalThis.SIOFF flags.
- Events: placed, eliminated, allyAck, popcap. Announcer: announce(text, key, gap) in ui.js. History: G.hist (every 10 s) feeds the end graph.

## v4.1 networking architecture
- `js/net.js` (no DOM; loaded in node tests too):
  - `CMD` table + `execCmd(team, cmd)`. Commands reference entities by id, and ownership is checked at execution.
  - `NET` holds the lockstep state. `issue()` and `begin(transport, {host, me, humans, peerTeam, hostPeer})`.
  - `ready()` is true when a turn exists for `G.tick + 1`. `tick()` sends my input for t+DELAY, executes the turn's commands, then `stepGame()`, and hashes every 30 ticks.
  - The host collects `inputs[t][team]`, finalizes once every non-dropped human has sent, and broadcasts `turn`.
- **Vendored libraries (v7.9.41, audit S11):** `vendor/trystero-{nostr,mqtt,torrent}.js` = Trystero **0.26** (per the v5.9.2 commit b4acca1 that vendored them; esbuild IIFE bundles, the patch number is not embedded in the files; `vendor/trystero-mqtt.js` bundles mqtt.js 5.16.1; npm latest at the time of writing is 0.27.0). `vendor/three.min.js` = three.js r149. Dev tools are pinned by the committed `package-lock.json` (`npm audit`: 0 vulnerabilities on Dec 14, 2026).
- Transport interface: `{ send(type, data, toPeer?), on(type, cb(data, fromPeer)), onLeave(cb(peer)) }`. `js/online.js` adapts Trystero rooms (actions: lobby/hello/ready/pref/chat/start/kick/in/turn/hash/desync). The node test supplies an in-memory laggy transport.
- **Content-Security-Policy (v7.9.42, audit 8/8):** index/privacy/support carry a `<meta http-equiv="Content-Security-Policy">` (GitHub Pages cannot send headers). index.html: `script-src 'self' blob:` + the pinned Sentry (browser.sentry-cdn.com/11.10.0/) and PostHog (cdn.jsdelivr.net/npm/posthog-js@1.445.1/, us-assets/us.i.posthog.com) SDK paths, `worker-src 'self' blob:` (js/bgtick.js), `object-src 'none'`, `base-uri 'self'`. connect-src/img-src/style-src are deliberately NOT restricted (Nostr/MQTT/torrent relays, WebRTC, models/textures, inline styles). So: **no inline `<script>` and no `onclick=`/on*= attributes** (wire handlers in JS); a new CDN script needs its origin added. `test/csp-test.js` (gate) + check-www enforce it. Served docs (*.md) are accepted as public (the repo is public); never put the map-builder key or link in them (csp-test checks the key).
- **Relay payload encryption (v7.9.43, readiness item 16):** js/relay.js (the 'relay' strategy over public MQTT brokers, used when direct WebRTC fails or Hide my IP is on) seals every message with AES-GCM (WebCrypto, fresh 12-byte IV, wire format `E1` + base64(iv|ct)) under a key from PBKDF2-SHA-256(appId|room-CODE, salt 'iron-front relay e1', 100k rounds, 384 bits: 256 key + 128 topic); the MQTT channel is `ironfront/e1/<32 hex topic>/(all|p/<peerId>)`, so brokers never see the room code or content. Unsealed/forged/tampered/wrong-key messages are dropped; nothing is ever sent in clear (no fallback; without WebCrypto — plain http on a LAN IP — the relay strategy stays off). Old (≤ v7.9.42) relay clients used `ironfront/<appId>/room-CODE/` and simply never meet new ones; direct WebRTC still shows the hello version mismatch. Limit: anyone with (or who brute-forces) the 5-char code can read it — privacy.html says so. Sim/replays untouched. Guarded by test/relayenc-test.js (gate) + appstore-meta-test (policy wording). Never add a plaintext fallback.
- **Rules for sim code:**
  - Use `dsin/dcos/datan2/dhypot`, never Math.sin/cos/atan2/hypot/pow/exp.
  - v7.9.40: `dpow/dexp/dln` for powers/logs; old Math.* paths only via `dmath(G.dm)` (dm=0 = replays recorded before v7.9.40). `test/detmath-test.js` (in the gate) fails on any Math.random/sin/cos/atan2/hypot/pow/exp/log call in sim.js/ai.js.
  - Never use Math.random or Date in sim/ai.
  - UI code must not mutate entities or consume `G.R`. Predict with pure helpers (`canEnqueue`, `canPlace`, `canUpgrade`) and issue commands.
- `ME` (data.js) = local player index for UI/render (`G.vis = G.visT[ME]`). Sim decisions never depend on ME, except the `G.over` string; the over tick itself is alliance-based, so it's identical on all peers.
- Main loop: `simAdvance(dt, maxN)` steps through `NET.tick()`, with catch-up when turns pile up. `netOverlay` shows waiting/desync/status.
- Tests: `node test/net-test.js [min]` and `MODE=local node --experimental-websocket test/online-e2e.js`.

## v7.10.0 (replay flag f84)
- **Sim (js/sim.js, end of file):** `G.f84` gates everything (0 = old replays, bit-identical to v7.9.44). `killCredit(e)` (from `onDeath`) gives XP (`u.xp`, `u.kn`, `u.vet` 1-3, `P.mvp`) and Command Points (`P.cp`, table `CPT`). `moveFire()` = turrets shoot on a plain move (`u.mt` is that target; `u.tgt` stays null). Powers: table `POWERS` (data.js), `powerWhy(team, k, x, y)` ('' = ok; shared by HUD, bots and the command), `usePower()`, active effects in `G.zones`, stepped by `stepPowers()`. Unit fields: `hsT` haste, `shT` shield, `empT` shut down, `free` = not counted by `popOf`.
- **Add or change a power:** one entry in `POWERS`; a new `kind` also needs a case in `stepPowers` (effect), `zoneMake`/`zonesFrame`/`powerHit` in js/gfx/juice.js (look) and `powerAI` (bots). Faction powers use the faction key as their power key.
- **Bots:** `powerAI(P)` (end of ai.js) runs once a second after `aiThink`, sees only `visibleTo` + current sight, calls the same `usePower`. Per tier in `PW84` (Easy: Field Repair only, after 12 min). `P.f84Off` / `SIOFF.f84` = a bot without powers (benchmarks).
- **Commands:** `power {k,x,y}`, `hret {u}` (hauler returns; the UI must never change a unit directly). `P.cp` is in `stateHash` when f84 is on.
- **UI/render only:** js/command.js (powers bar, groups, coach, medals), js/career.js (localStorage `ifCareer`; Rematch = sessionStorage `ifRematch` + reload; `CAREER.finish()` counts a match once and never while watching), js/gfx/juice.js (wrecks, collapse, zones, overlay marks), js/audio.js + js/music.js (all synthesised; `audioGraph(ctx)` also takes an OfflineAudioContext). `shake(a, x, y)`: always pass the position.

