# Iron Front — App Store readiness checklist (iPhone + iPad + Mac, one universal app)

Kept by the nightly runs. Ranked: top of "Left" = next thing to do. Seller: **MBEP Productions LLC** (being formed).
Last updated: v7.9.43 (Wed Dec 16, 2026). Item 16 relay payload encryption done — all unblocked readiness items done; next: re-check for new unblocked App Store items, else older queue 4c HARD AI math (docs/ai-math-plan.md). Full how-to: APP-STORE.md (has uncommitted IAP edits — leave them).

## Done
- [x] Game runs fully offline (three.js vendored, no CDN); `npm run check:www` checks the app bundle is self-contained (v7.7.2).
- [x] Capacitor shell config (`capacitor.config.json`, `scripts/build-www.js`, npm scripts) (v7.6.x).
- [x] Safe areas / notch / home indicator (`viewport-fit=cover`, `env(safe-area-inset-*)`), touch controls, landscape.
- [x] App pauses + mutes offline games when backgrounded (v7.7.3); screen wake lock during matches (v7.8.2).
- [x] 1024 px app icon (`icons/icon-1024.png`, RGB no alpha) + 180/192/512 icons (v7.6.8).
- [x] Screenshot script for iPhone 6.9", iPad 13", Mac (`test/appstore-shots.js`) (v7.6.8 / v7.7.4).
- [x] Privacy policy page (`privacy.html`); Sentry + PostHog never load in the App Store app, no session recording, no IP (v7.7.4/5).
- [x] Account-free play (no login anywhere; online is optional).
- [x] Phone performance on the 224x224 maps (v7.9.9).
- [x] Online auto-reconnect (v7.9.8); Quick Match host migration (v7.9.5).
- [x] **v7.9.10:** privacy manifest `ios-plugin/PrivacyInfo.xcprivacy` (no tracking, no collected data); support page `support.html`
      (Support URL); privacy policy names MBEP Productions LLC, adds Game Center + children notes and a date; Settings shows
      © 2026 MBEP Productions LLC + support link; listing draft `docs/app-store-listing.md` (name, subtitle, promo, keywords,
      description, URLs, App Privacy answers, age-rating answers, review notes); `check:www` + `test/appstore-meta-test.js` guard them.
- [x] **v7.9.11:** lobby chat safety (guideline 1.2): word filter (masks insults/slurs incl. l33t and spaced spellings; host filters
      before relaying), 🔇 per-player mute (saved on device, Unmute all), 💬 chat on/off (OFF by default in the App Store app),
      ⚑ Report a player → `support.html#report`. `js/chatsafe.js`; tests `test/chatsafe-test.js`, `test/chatsafe-browser-test.js`.
- [x] **v7.9.12:** Xcode copy-paste pieces in `ios-plugin/` (see `ios-plugin/README.md`): `AppIcon.appiconset/` (1024 universal iOS
      icon + Mac Catalyst sizes 16–1024, RGB no alpha) and `LaunchScreen.storyboard` (plain #05080c = title screen + web view
      colour, no white flash, no text/logo). `test/appstore-meta-test.js` checks every icon matches its slot; `check:www` checks presence.
- [x] **v7.9.13:** external links in the app: WKWebView ignores `target="_blank"`, so `js/extlinks.js` (loaded by index/privacy/support)
      routes every `_blank` or other-site link in the App Store app (Capacitor native) through `IF_LINKS.open()`: other sites → Capacitor
      Browser plugin (in-app Safari sheet with Done) if installed, else same window (Capacitor hands other hosts to Safari); privacy/support
      → same window, and both pages now have a "← Back to game" link at the top (href `index.html`). Web version unchanged (new tabs).
      `test/extlinks-test.js`; `check:www` checks the back links + helper. Xcode step: `npm i @capacitor/browser && npx cap sync ios` (optional).
- [x] **v7.9.14:** iPhone smoothness pass (render only, sim/AI/balance untouched): phones draw the terrain in frustum-culled pieces on
      every map (normal maps keep full 4 verts/tile; ~38% fewer triangles per frame mid-game), Mobile preset no longer allocates
      full-size bloom/FXAA targets (render-target pixels 1.52M -> 0.57M), dynamic resolution 1.5 -> 1.25 -> 1.0 when the phone
      can't hold its 30 fps cap for 3 s (steps back up after 20 s; `?dynres=0` for QA), WebAudio unlock retried on touchend/pointerup
      (iOS won't start audio on touchstart) and resumed from iOS 'interrupted'. `test/v7914-mobile-perf-test.js`.
- [x] **v7.9.15:** App Store screenshots refreshed and committed, ready to upload: `appstore/screenshots/{iphone63,iphone69,ipad13,mac}/`
      5 each in upload order (8-player Shattered Moon, Volcano XL battle, full base, 8-player Frozen Labyrinth, title with the 8 flags),
      RGB JPEG at 2622x1206 (iPhone 6.3", Apple's required iPhone slot since the 2026 spec), 2868x1320 (6.9"), 2752x2064 (iPad 13"),
      2880x1800 (Mac). Sizes checked against Apple's App Store Connect "Screenshot specifications" page on Nov 20 2026. Listed with
      captions in `docs/app-store-listing.md` → Screenshots. `test/appstore-shots.js` rewritten (4 slots, 5 scenes, `--pack`, the
      camera now really moves — the old `camFocus` call never existed); `test/appstore-shots-meta-test.js` checks sizes/RGB/count/listing.
- [x] **v7.9.16:** first-run onboarding: `js/howto.js` shows 5 short "How to play" cards (build your base → power then
      money → make an army → move and attack → win) on the first launch, right under the title screen. Skip / Esc any time,
      Back/Next or arrow keys, remembered on the device only (`localStorage.ifHowtoSeen`, no account, no network, offline).
      Touch wording when the mobile UI is on or the pointer is coarse, mouse/keyboard wording on Mac/desktop. Fits iPhone
      landscape/portrait, iPad and Mac windows inside the safe areas with 44 pt buttons. Re-open from ❓ How to play on the
      menu or pause screen. Not shown for deep links (?room=) or automated runs; `?howto=1` forces it, `?howto=0` never.
      `test/howto-test.js`; `check:www` checks it is loaded. UI only (no sim/AI/replay change).
- [x] **v7.9.17:** iPhone landscape "Game vs bots" setup fixed (CSS only): the left column (map, peace time, quick setup) was as wide as
      its longest preset row, which squeezed the seat table to 0-14 px per column; it now stays at 38% and wraps (44 px preset buttons), and the
      table gets 28/1/.72/1.4/.8 columns (readable on iPhone 17 Pro 874x402 and iPhone SE 667x375). iPad/Mac sizes untouched.
      `test/setup-layout-test.js` checks 8 device sizes. Before/after shots were saved by the nightly run.
- [x] **v7.9.18:** iPad/Mac layout pass, setup screens (CSS only): the Quick-setup preset row never wrapped, so on every Mac window
      (900-1440 px wide), iPad split/slide-over and iPhone portrait it made the left column as wide as all presets together: the seat
      table was pushed out of the panel (Mac), the Map dropdown ran past the edge (iPad 1/2, 1/3, iPhone portrait). Left column can now
      shrink, presets wrap, dropdowns stay inside. Also: the controls hint no longer sits on the Infantry/Vehicles/Aircraft tabs in short
      Mac windows; the iPad/iPhone portrait in-match overlay now says "Rotate your iPhone or iPad to landscape" (was "phone").
      `test/setup-layout-test.js` now checks 10 sizes incl. panel containment. iPad landscape/11"/Stage Manager menus, online lobby,
      Settings and the touch HUD were checked and looked fine. Match play on iPad is landscape-only (portrait shows the rotate screen);
      for Xcode set iPad orientations to landscape + "Requires full screen" or accept portrait showing that screen.
- [x] **v7.9.19:** "⚑ Report a player" inside an online lobby no longer leaves the lobby in the App Store app: a panel on top of the lobby
      (mute / chat off / leave tips) with **Open report form** (prefilled GitHub issue incl. room code, through `IF_LINKS` → in-app Safari sheet
      if `@capacitor/browser` is installed, otherwise Safari; the lobby page stays) and Back to lobby. Web unchanged (new tab). `js/chatsafe.js`,
      `test/report-lobby-test.js`. Support email for reports added in v7.9.36 (audit fix 2/8).
- [x] **v7.9.20:** hidden-tab host stall (online polish): new `js/bgtick.js` (`IF_TICK.every(fn, ms)`, one inline Worker ticking every 100 ms,
      falls back to setInterval; `?bgtick=0` forces the fallback). Used by the online lockstep keep-alive (`main.js`) and the relay
      heartbeat + MQTT keep-alive (`relay.js`), so a host whose desktop tab is in the background (or a Mac window behind others) keeps sending turns
      and keeps its relay connection (browsers throttle a hidden tab's setInterval to 1/s, and to 1/min after ~5 min hidden unless WebRTC is active).
      `test/bgtick-test.js` (headless Chrome cannot really hide a tab, so the hidden-tab throttle itself was not reproduced); `online-e2e.js` passes
      direct and relay-only (same as live v7.9.19); `recon-browser-test.js` passes; `check:www` checks the script is loaded.
- [x] **v7.9.21:** Mac/desktop in-match HUD in short windows (CSS only, windows under ~760 px high; taller windows unchanged): smaller minimap
      (208 px, 160 px under 640 px) and a shorter info box, so the side bar's build grid keeps 216-272 px instead of 46-166 px (it was one clipped
      row at 900x600); the controls hint no longer overlaps the bottom-bar tabs (it now spans the whole game area and sits above them).
      `test/hud-short-test.js` (4 window sizes; fails on v7.9.20 at 1280x720, 1100x700 and 900x600).
- [x] **v7.9.22:** iPad portrait match play (Nicholas chose a real portrait HUD over landscape-only): touch match play in iPad-sized portrait
      windows (portrait and at least 500 px wide or 1000 px tall: iPad 1/1 portrait, 2/3 and 1/2 split view) no longer shows the rotate
      screen. Portrait HUD: build cards wrap into 2 rows (more cards without scrolling), unit tabs/info panel/✓✗ sit above them; in
      narrow windows (500-720 px wide, or 1/2 split) the minimap and command buttons move below the money bar, and the selection chip,
      alerts, survival wave box and messages move clear of them. In touch portrait the camera's field of view widens (34° to 50° max)
      so you see about as much map side to side as in landscape (view only). iPhone portrait (under 500 px wide and 1000 px tall)
      keeps the rotate screen ("Rotate to landscape to play"). Landscape, iPhone and Mac layouts are unchanged (all rules sit inside portrait
      media queries; the field of view stays 34° for landscape and desktop). `test/ipad-portrait-test.js` checks 6 iPad portrait/split sizes
      (no overlay, HUD inside the window with no overlaps when idle, with the army selected, with the HQ selected and while placing; a card tap
      starts placement; a minimap tap moves the camera) and 2 iPhone portrait sizes (overlay kept). `VP=820x1180 node test/mobile-play-test.js`
      runs the touch play test in iPad portrait (the "Upgrade tap" check times out on Playwright's stability wait at big software-GL
      windows, also at iPad landscape 1180x820 on v7.9.21; a forced tap upgrades fine at 820x1180 and 410x1180). UI only (no sim/AI/balance/netcode change).
- [x] **v7.9.23:** player names through the word filter (guideline 1.2): `netSafeName` (js/net.js) now also runs `chatFilter` when
      chatsafe.js is loaded, so a rude name is masked (f*******) everywhere it is shown: online lobby seat list, host name, chat lines,
      join/rejoin/version notices, end-of-game scoreboard, "Waiting for…" banner, Quick Match / Game Center aliases, and names in loaded
      replays. Your own typed name is cleaned the same way. Display only: names are not part of the sim/state hash; node tests keep the
      plain sanitizer. `test/namesafe-test.js` (masked/clean names, length, wiring).

- [x] **v7.9.24:** no web-only bits inside the App Store app (WKWebView): invite link / Copy link from the app now use the public
      game `https://ironforgecreategm.github.io/iron-front/?room=CODE` (was `capacitor://localhost/index.html?room=…`, useless to a
      friend; `IF_LINKS.gameUrl()` in `js/extlinks.js`); no "Add to Home Screen" tip and no full-screen button in the app (already
      full screen; Mac keeps the window's green button); Save replay / ⬇ Download in the app open the share sheet with the .json
      (Save to Files, AirDrop) via Web Share, or say "kept on this device" when Web Share is missing (WKWebView ignores `<a download>`);
      online error button says "Restart" in the app; Settings says sound is made "on your device". Web version unchanged.
      `test/appweb-test.js`. Xcode check later: confirm the share sheet appears on a real iPhone/iPad/Mac build.
- [x] **v7.9.26:** app feel inside the App Store app (guideline 4.2 "not just a web page"): `js/appfeel.js` (in the app only; web unchanged;
      `?appfeel=0` for QA) turns off the WKWebView's own page gestures that made the game feel like a website: the right-click / two-finger-click
      menu on Mac and iPad trackpads (Reload — which restarted the app mid-match — Back, Inspect Element, Copy Image, Look Up), long-press
      text loupe / image callouts, dragging flag/icon images out of the window, text-selection start, and page pinch / double-click zoom when
      the touch UI is off (iPad with a keyboard, Mac). Text boxes (player name, room code, chat) keep copy/paste/select. Only `preventDefault`,
      so the game's right-click orders, double-click select and camera zoom are unchanged. `test/appfeel-test.js` (Mac-size app, iPhone app,
      `?appfeel=0`, web; real right-click on the minimap in a skirmish still orders a move); `check:www` checks it is loaded.
- [x] **v7.9.27:** GPU context loss recovery (stability; iOS/iPadOS/macOS take a web view's WebGL context back under memory pressure or after
      a long background, which left a black screen while an offline match kept running behind it): `js/gpuloss.js` pauses an offline match
      the moment graphics are lost (the normal pause menu waits, player taps Resume once the picture is back), covers the black screen with a
      "Graphics paused" panel (safe areas, keys blocked behind it), and if the system has not given the GPU back after 6 s offers **Try again**
      and **Restart** (44 pt). Online matches keep running (lockstep) and only get the panel. Render/UI only. `test/gpuloss-test.js`
      (Mac-size app on classic, iPhone-size app on 224 Delta of Kings, web with the stuck path, online code path); `check:www` checks it is loaded.

- [x] **v7.9.28:** Info.plist keys for Xcode (`ios-plugin/Info-additions.plist`, merge into `ios/App/App/Info.plist`): `ITSAppUsesNonExemptEncryption`
      = NO (only the system's own HTTPS/WSS, WebRTC and WebCrypto; App Store Connect/TestFlight stop asking the encryption questions on every
      upload, no "Missing Compliance" builds), `LSApplicationCategoryType` = strategy-games (needed for the Mac build), display name Iron Front,
      status bar hidden, iPhone landscape only (portrait was only the rotate screen), iPad all four orientations + Split View, launch screen
      LaunchScreen; no permission prompts needed. Listing draft gained "Export compliance" (proposed answer + why) and "EU DSA trader status".
      `test/appstore-meta-test.js` checks the keys match the game (orientations, name, storyboard, no `NS…UsageDescription`, no camera/mic/
      location APIs in js/); `check:www` checks the file is there. Docs/config only (no game code change).
- [x] **v7.9.29:** age rating answers for Apple's **current** questionnaire (`docs/app-store-listing.md`): the old draft used the pre-2025
      questions and said 9+. Now a full answer table for every question App Store Connect asks today (in-app controls, capabilities incl. social
      media from Jul 2026, mature themes, medical/wellness, sexuality, violence, chance-based, and the **Shared Location** + **Dating and
      Relationships** descriptors added Nov 19 2026 — required for all apps by Jan 12 2027), each with the reason. Expected rating **13+**
      (frequent cartoon/fantasy violence, infrequent realistic violence, frequent guns; never pick Frequent realistic violence = 18+); regional
      notes (Brazil ~A12, Korea GRAC). New "Availability" section: leave out **China mainland** (needs a Chinese game licence on the new App
      Compliance page). Review notes mention the chat safety. `test/appstore-meta-test.js` checks every question is answered and the answers
      match the game (chat = Yes, no ads/location/loot boxes in js/, 13+ and China note present). Docs/tests only (no game code change).
      Note: APP-STORE.md step 5 still says "expect 9+"; fix it when the uncommitted IAP edits in APP-STORE.md are committed.

- [x] **v7.9.30:** Reduce Motion (accessibility; App Store Accessibility Nutrition Labels): new `js/motion.js` follows the device's Reduce
      Motion setting (iOS/iPadOS/macOS pass it to the web view as `prefers-reduced-motion`, live, also mid-match) with a Settings override
      **Reduce motion: Auto (follow device) / On / Off**, kept on the device (`localStorage.ifReduceMotion`; `?motion=reduce|full` for QA). Reduced:
      no camera shake (explosions, warheads, Grand Cannon, boss waves, walker footsteps), the title screen's spinning radar sweep, moving grid,
      drifting background and pulsing button stand still, menu / How to play / title flags fade instead of sliding and scaling. Game play
      visuals stay. Render/UI only (shake used Math.random, never the sim RNG; no sim/AI/replay change). Listing draft gained
      **Accessibility Nutrition Labels** answers for iPhone/iPad/Mac (Yes: Dark Interface, Reduced Motion; No: VoiceOver, Voice Control,
      Larger Text, Differentiate Without Color Alone, Sufficient Contrast; not applicable: Captions, Audio Descriptions) with reasons.
      `test/motion-test.js` (18 checks); `test/appstore-meta-test.js` checks every feature is answered and the Yes answers are backed by the game;
      `check:www` checks motion.js + the Settings select.
- [x] **v7.9.31:** Sufficient Contrast audit (Accessibility Nutrition Label → Yes). `test/contrast-test.js` + `test/contrast-lib.js` measure the WCAG
      contrast of every visible text (2,400+ checks) on title, home, Settings, How to play, online lobby, Report a player, setup, Full Unlock offer,
      match HUD + overlays, Endless wave panel, pause and end screens, on desktop, iPhone (App Store app, not unlocked) and iPad: normal text >= 4.5:1,
      large >= 3:1, text over the 3D map measured on both a dark and a bright frost/desert ground. CSS-only fixes: main blue / Endless orange /
      Online + Watch green / Skip wave buttons a shade darker; unavailable build tabs use a dashed outline + readable grey instead of 45% opacity;
      locked build cards less dark; locked-offer buttons desaturated + dashed instead of 60% opacity; dark numbers on lobby team badges; title
      footer + "press any key" lighter; keyboard hint, battle announcements and spectator tag get a dark backing; blinking alerts never drop below 75%.
      `test/appstore-meta-test.js` refuses Sufficient Contrast = Yes without the audit and the key fixes. No sim/AI/unit/replay change.
- [x] **v7.9.32:** Team shapes (Accessibility Nutrition Label "Differentiate Without Color Alone" → Yes). New `js/teamshape.js` (`IF_TSHAPE`):
      every player gets a shape as well as a colour by slot (circle, triangle, square, diamond, star, cross, down triangle, x; chosen so
      they still differ at minimap size). Badge on every building and next to every health bar in the 2D battlefield overlay (same building
      look for all teams, the 3D scene is unchanged), units / buildings / derricks drawn as shapes on the minimap with "You" + your shape and
      your allies' shapes in its corner, shapes in the end-screen table and at the end of each army graph line; attack-move paths also differ
      by dash pattern. Settings → Team shapes On (default) / Off, saved on the device; `?tshape=0/1` for QA. `test/teamshape-test.js`
      (shapes differ, badges for both players, Off/remembered, QA flag, iPhone app legend, sim hash identical on/off);
      `test/appstore-meta-test.js` refuses the Yes label without it; `check:www` checks it is loaded. Render/UI only.
- [x] **v7.9.33:** Block a player (guideline 1.2 asks UGC/chat apps for "the ability to block abusive users"; mute alone only hid
      chat). 🚫 Block next to every other player's name in the online lobby: their chat is hidden (also after Unmute all); a host's block
      removes the player from the room ("The host removed you from this room.", no Retry) and refuses them if they try again ("This room
      is not available."); a guest blocking the host leaves the room, and leaves by itself if it rejoins a room that player hosts; Quick
      Match: the host refuses a blocked player and a guest in a match with one leaves it. Saved on this device only, by player name (no
      accounts, nothing sent anywhere); **Unblock all (n)** in the chat tools undoes it. Report panel, support page and App Review notes
      explain it; `test/appstore-meta-test.js` refuses a build without it. `test/block-test.js` (19 checks, two tabs, local transport).
      Also: the release gate is now in the repo, `test/gate.sh <base> <out> [heartbeat]` (det vs base, node + browser suites incl.
      render-stability and block, check:www; a browser test that fails under load is rerun alone once).
- [x] **v7.9.34:** Resume an interrupted match (stability: iOS/iPadOS end a backgrounded app, or the web view's content process, under
      memory pressure; the App Store app then starts fresh and the match was gone). New `js/resume.js` (`IF_RESUME`): every offline match
      with a human player (vs bots, Endless solo, custom maps) is marked "in progress" on the device (`localStorage.ifResume`, nothing sent);
      the "last game" replay was already kept every 60 s and the moment the app goes to the background. On the next launch the home screen
      shows **⏯ Resume match · map · m:ss**; it re-runs the saved orders from the same seed with the replay's rule/AI flags (deterministic
      sim) in 40 ms slices behind a "Restoring your match…" panel (progress, Cancel keeps the offer), checks every saved state hash, then
      shows the match on the pause screen ("Match restored at m:ss — tap Resume"). The resumed match keeps recording into the same
      last-game file (original start date, all orders), so it can be resumed again or watched. Cleared on victory/defeat/surrender and
      Quit / Play again; online, watch and replay games are never offered; watching the last replay keeps the offer; `?resume=0` hides it.
      No sim/AI/unit change (the sim is untouched; offline orders are refused only while catching up). Catch-up speed on this box: 2:30 of
      1v1 vs Hard ~1.1 s; late 8-player 224 games are much slower (sim cost), the panel shows progress. `test/resume-test.js` (42 checks:
      web desktop classic vs Hard, iPhone-size App Store app on Delta of Kings, Mac-size app Endless; exact tick + stateHash after resume),
      in `test/gate.sh`; `check:www` checks it is loaded; App Review notes mention it.

- [x] **v7.9.35:** Audit fix 1/8 (security audit A10/F-02, Medium): `privacy.html` no longer claims game commands always go directly
      between devices; it says plainly that when a direct connection fails or "Hide my IP" is on, player name, chat and game commands pass
      through public third-party MQTT relay servers, not encrypted by the game (and that Hide my IP hides the IP from players, not from the
      relays). Hide my IP tooltip, App Review notes and the App Privacy note match; `test/appstore-meta-test.js` guards the wording.

## Left (unblocked — nightly can do these, in order)
1. ~~**iPad/Mac layout pass**~~ DONE v7.9.17/18/21/22 (iPad portrait match HUD v7.9.22). iPad touch HUD, menus, online lobby and Settings were checked at 1/1, 1/2, 1/3 and Stage Manager sizes.
2. **Private-room host migration:** parked on purpose. Since v7.9.7 a private room is host + ONE friend (the other seats are closed), and with 2 humans a lost host can only mean the guest goes offline, so migration would be dead code. A tested implementation (12 s wait for the host, then elect; node tests in `recon-test.js` D2/F and `hostmig-test.js`) is saved off-repo in /workspace/n1121b/room-migration.patch for the day rooms allow 3+ humans again. (Hidden-tab host stall DONE v7.9.20.)
3. ~~Test debt~~ DONE (tests only, no version bump, after v7.9.18): `test/reach-test.js` rewritten for the v7.9.7 lobby (8 checks pass); `test/recon-browser-test.js` passes on v7.9.18 (2/2 runs, ~34 s; it starts its own server on 8769, the old failure was not reproducible). `reach-test.js` still needs a static server: `python3 -m http.server 8765` (or pass a URL).
4. ~~Report a player from inside an online lobby~~ DONE v7.9.19.
5. ~~Player names through the word filter~~ DONE v7.9.23 (was listed under blocked as optional, but needed no account).
6. ~~Web-only bits inside the app (invite link, home-screen tip, replay download)~~ DONE v7.9.24.
7. ~~App feel in the app (no web view right-click menu / Reload, long-press callouts, image drag, page zoom)~~ DONE v7.9.26.
8. ~~GPU context loss recovery (black screen after memory pressure / long background)~~ DONE v7.9.27 (found on the Nov 26 re-check).
9. ~~Info.plist keys (export compliance, Mac category, orientations, status bar)~~ DONE v7.9.28 (found on the Nov 27 re-check).
10. ~~Age rating answers for the current (2025/Nov 2026) questionnaire + availability (China mainland)~~ DONE v7.9.29 (found on the Nov 28 re-check).
11. ~~Reduce Motion + Accessibility Nutrition Labels answers~~ DONE v7.9.30 (found on the Nov 29 re-check). ~~Sufficient Contrast audit of HUD/menu text~~ DONE v7.9.31 (label now Yes). ~~Colour-blind-friendly team marker~~ DONE v7.9.32 (team shapes; label now Yes). ~~Make ipad-portrait-test wait up to 5 s for the ✓~~ DONE Dec 2 (tests only).
12. ~~Render stability smoke on iPhone / iPad / Mac~~ DONE Dec 2; in the gate (`test/gate.sh`) since v7.9.33 (tests only, no version bump): `test/render-stability-test.js`. The game loop catches render errors ("[v7.0.3 recovered] render: …") so they never become page errors; that is how the v7.9.32 overlay bug ("q is not defined" whenever a moving unit was selected, fixed in 46dcd1f before going live) got past most tests. The new test drives selection, move/attack-move paths, waypoints, rally line, health bars always, construction bar, zoom out/in, 20 s of sim and the end screen, with team shapes on and off, at iPhone landscape, iPad landscape + portrait and a Mac window, and fails on any recovered error (it fails on 82c7294 and passes on 46dcd1f). Add it to every gate.
13. ~~Block a player (guideline 1.2)~~ DONE v7.9.33 (found on the Dec 3 re-check: mute only hid chat, a blocked player could still join your rooms).
15. **Security audit fix queue** (`/workspace/reddit-checklist/iron-front-audit.md`, one per night): ~~1 privacy relay wording~~ DONE v7.9.35; ~~2 support/report email MBEPproductions@gmail.com~~ DONE v7.9.36 (support page, privacy policy, in-lobby report panel ✉ Email a report with the room code prefilled, review notes);
    ~~3 Map Builder out of the app bundle + close the localStorage unlock bypass~~ DONE v7.9.37 (scripts/build-www.js drops the button, the key gate and the editor UI from www/, check-www fails if any piece is left; the web gate stores a key-derived device token and only SHA-256(token) is in the code, so a hand-written localStorage value no longer unlocks; mapbuilder-test checks both constants; re-open the private key link once on each device you use it on);
    ~~4 URL overrides/debug flags off in production~~ DONE v7.9.38 (js/prodgate.js is the first script: on the live site and in the app it strips every query parameter except room, name, key, v, motion=reduce|full, analytics=0, sentry=0 and strategies=relay before anything reads it; invite links carry only ?room= (+ &strategies=relay for Hide my IP); ?unlock= is ignored in production, so the web stays fully unlocked and the app stays gated; localhost / file:// keep every QA flag; test/prodgate-test.js in the gate, check-www requires prodgate.js first);
    (fix 4 LIVE Wed Dec 9, 2026, 12:23 AM PT.)
    ~~5 slow-connection load time~~ DONE v7.9.39 (the Trystero bundles, ~550 KB, are no longer up-front <script> tags; js/online.js loads them in the background after the page is up, or at once on Host/Join/?room= with a "Loading online play…" status; test/lazylib-test.js + check-www guard it. 400 kbps / 400 ms, 390 px phone, clean cache: live gzip 16.4 s -> 12.8 s (750 -> 574 KB), local uncompressed 50.3 s -> 39.4 s; LIVE Sat Dec 12, 2026, 12:19 AM PT).
    ~~6 the 17 Math.* calls in sim.js/ai.js (determinism)~~ DONE v7.9.40 (Razorwheel map generation and the three Hard AI spots use dsin/dcos/datan2/dhypot and new dpow/dexp/dln through dmath(G.dm); rule flag dm=1 for new games, dm=0 keeps replays/resumes recorded before v7.9.40 exact (12 older replays replay identically); test/detmath-test.js lint + golden bits in the gate; no unit stat or AI strength change; WebKit det run still not possible on the nightly box; LIVE Sun Dec 13, 2026).
    ~~7 Low items, part 1~~ DONE v7.9.41 (package-lock.json committed, `npm audit` 0 vulnerabilities; Trystero 0.26 / mqtt.js 5.16.1 / three r149 recorded in NOTES.md; lobby shows a persistent "You appear to be offline" notice (#onOffline) when Host/Join is used while the device is offline, hides when back online; test/offline-test.js in the gate).
    ~~8 Low items, part 2~~ DONE v7.9.42 (meta Content-Security-Policy on index/privacy/support: `script-src 'self' blob:` + only the pinned Sentry/PostHog SDK paths, `worker-src 'self' blob:`, `object-src 'none'`, `base-uri 'self'`; connect-src/img-src/style-src deliberately open so WebRTC, Nostr/MQTT/torrent relays, models and inline styles keep working; the two `onclick=` Settings buttons are wired in js/main.js; a CSS-only "Loading game… slow connection, hang on" notice appears after 3 s if scripts are still loading and is hidden at DOMContentLoaded; served docs (NIGHTLY-LOG.md, NEXT-SESSION.md, docs/*.md) accepted as public (the GitHub repo is public anyway, so moving them off Pages would hide nothing; they never contain the map-builder key/link, csp-test checks the key); test/csp-test.js in the gate, check-www requires the CSP and no inline scripts/handlers).
    **All 8 audit fixes are done.**
16. ~~Relay payload encryption~~ DONE v7.9.43: js/relay.js seals every relayed message (player name, chat, lobby and game commands) with AES-GCM under a key derived from the room code (PBKDF2-SHA-256, 100k rounds); the MQTT channel name is another part of the same derivation, so the public brokers see neither the room code nor any content; unsealed/forged/tampered/wrong-key messages are dropped and nothing is ever sent in clear. Old (≤ v7.9.42) relay clients are on the old channel and never meet new ones (direct WebRTC still shows the version mismatch). privacy.html (updated Dec 16, 2026), Hide my IP tooltip, App Privacy note, review notes and export-compliance note updated (still only the system's WebCrypto, so ITSAppUsesNonExemptEncryption stays NO — Nicholas to confirm); limit stated plainly: anyone who knows or guesses the room code could read relayed messages, relays still see IPs. test/relayenc-test.js in the gate (in-memory broker: sealed wire, no code/name/chat in clear, ordered delivery with 12% loss, forged/plaintext/tampered ignored); real-broker online-e2e with strategies=relay OK. No sim/replay change.

14. ~~Resume a match the system closed in the background~~ DONE v7.9.34 (found on the Dec 4 re-check: iOS ends backgrounded games under memory pressure and the match was lost; first device build: background the app, open a few big apps, come back and resume).

All unblocked readiness items are done (item 2 parked on purpose; re-checked Dec 3 and found + did item 13; Dec 4 found + did item 14). Known test flake: mobile-play-test "card tap -> ready" can fail under heavy gate load (live 08a73d4 too); passes alone. Accessibility labels now Yes: Dark Interface, Differentiate Without Color Alone, Sufficient Contrast, Reduced Motion; still honestly No: VoiceOver, Voice Control, Larger Text (bigger jobs, not planned). Also re-checked Nov 28: offline play, iPhone 224 maps, hidden-tab host, onboarding/settings were already done; the ipad-portrait "768x1024 placing: ✓ not visible" failure is a test timing flake (the ✓ is shown on the next drawn frame, which under gate load can take >600 ms), not a game bug. Next nightly: re-check for any new unblocked App Store item; otherwise the older queue (4c HARD AI math, 5a infantry remodel, 5b map polish, 6 lighter AI testing, 7 ai71 flaky tests).

## Blocked on the LLC / Apple Developer account (Nicholas)
- Apple Developer Program as an **Organization** (MBEP Productions LLC, D-U-N-S number, $99/yr).
- Final bundle id (change `appId` in `capacitor.config.json`), Xcode signing, App Store Connect app record.
- In-App Purchase product `ironfront_full_unlock` setup + StoreKit sandbox testing (uncommitted IAP work stays untouched until then).
- Game Center capability + two-iPhone Quick Match test (GAME-CENTER.md).
- On the first device build: background the app for a few minutes mid-match on an older iPhone/iPad and check it comes back drawing (v7.9.27); check Save replay opens the share sheet and an app-shared invite link opens the web game (v7.9.24); right-click on Mac / long-press on iPhone shows no web view menu, and the name box still pastes (v7.9.26).
- First real Xcode build/compile of the Swift plugins (needs a Mac; no `ios/` project in the repo yet), TestFlight, submission.
- Confirm age-rating answers and listing text in `docs/app-store-listing.md`; upload the `appstore/screenshots/` set (needs the App Store Connect record).
- Optional: an App Preview video (15–30 s) per slot — needs the app record; can be recorded from the simulator later.
- Confirm the export-compliance answer (NO = exempt only) in `docs/app-store-listing.md`; EU DSA **trader** status needs the LLC's address, phone and email (v7.9.28).
- On the first Xcode build: merge `ios-plugin/Info-additions.plist` and check Deployment Info shows iPhone landscape only / iPad all four (v7.9.28).
- Age rating: confirm the v7.9.29 answers in App Store Connect (incl. Shared Location / Dating and Relationships, due for all apps by
  Jan 12 2027). Age assurance: decide (LLC/legal) whether the app must call Apple's Declared Age Range API before chat is turned on in
  regions that require it; if yes it is a small Swift plugin on the first Xcode build (v7.9.29).
- Availability: untick China mainland in App Store Connect (no Chinese game licence) (v7.9.29).
- Accessibility Nutrition Labels: confirm the v7.9.30/v7.9.31/v7.9.32 answers (Sufficient Contrast = Yes since v7.9.31, Differentiate Without Color Alone = Yes since v7.9.32) in App Store Connect (per device); on the first device build glance at the HUD on a snowy map in bright light and check the team shape badges read at iPhone size; on the first device build turn on Reduce Motion and check the title screen stands still and explosions do not shake the camera; check the frost/desert maps are acceptable for Dark Interface.
- ~~A support/report email~~ DONE v7.9.36: MBEPproductions@gmail.com is on support.html (help + #report), privacy.html and the in-lobby report panel. Check the inbox for player reports; on the first device build tap ✉ Email a report in a lobby and check Mail opens with the room code filled in.
- On the first device build (v7.9.42 CSP): check the app loads with no CSP console errors in Safari Web Inspector (capacitor://localhost = 'self'; Sentry/PostHog never load in the app), and the Settings buttons on the menu and pause screen open Settings.
- On the first device build: block a friend in a private room from a second iPhone and check they are removed and refused (v7.9.33).
- On the first device build: start a long match on a big map, background the app, open several heavy apps until iOS closes it, reopen and ⏯ Resume match; note how long the catch-up takes on an older iPhone (v7.9.34).
