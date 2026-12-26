# Iron Front — App Store listing draft (for Nicholas to review)

Drafted v7.9.10 (Nov 16, 2026); refreshed for v7.10.0 launch kit (Dec 26, 2026). Nothing here is submitted. Paste into
App Store Connect once the MBEP Productions LLC developer account is open (also see `app-store/METADATA.md`). Character
limits are checked by `node test/appstore-meta-test.js` (the text between the `<!--field:...-->` markers is what gets counted).

## Identity
- **Seller / developer name:** MBEP Productions LLC (shown under the app name; needs the Organization developer account + D-U-N-S).
- **Copyright:** <!--field:copyright-->2026 MBEP Productions LLC<!--/field-->
- **Bundle ID:** still `com.ironfront.rts` in `capacitor.config.json` — change to a reverse-DNS id you own before the first build (suggestion: `com.mbepproductions.ironfront`).
- **SKU (any private id):** `IRONFRONT001`
- **Primary category:** Games → Strategy. **Secondary:** Games → Simulation (optional).
- **Platforms:** one universal app — iPhone, iPad, and Mac (Designed for iPad on Apple-silicon Macs, or Mac Catalyst).
- **Price:** Free, with one non-consumable in-app purchase "Full Unlock" ($4.99). See APP-STORE.md.

## Text fields
**App name (30):** <!--field:name:30-->Iron Front: Real-Time Strategy<!--/field-->

**Subtitle (30):** <!--field:subtitle:30-->Build, battle, command armies<!--/field-->

**Promotional text (170, can change any time without review):**
<!--field:promo:170-->Commander Powers, veteran tanks and huge 8-player maps. Build, expand and crush the enemy yard — offline or online with friends.<!--/field-->

**Keywords (100, comma-separated, no spaces needed, don't repeat words from the name):**
<!--field:keywords:100-->rts,base,building,tank,army,war,tactics,powers,skirmish,multiplayer,offline,military,ffa,veteran<!--/field-->

**Description (4000):**
<!--field:description:4000-->
Iron Front is a fast, classic real-time strategy game built for touch screens and just as good with a mouse and keyboard on a Mac.

Pick a country, build your base, mine ore and gas, and train an army of infantry, tanks, aircraft and artillery. Scout the map, expand to new resources, and break through the enemy's defences before they break through yours.

COMMANDER POWERS
Earn ★ Command Points by destroying enemies and holding oil derricks. Spend them on Recon Sweep, Field Repair, Artillery Barrage and one power unique to your country — Precision Airstrike, Rocket Storm, Bastion Protocol, Blitzkrieg, Marine Drop, Drone Swarm, Dragon Fire or Thunder Pulse. Strikes need sight of the target and show a danger ring so armies can move out.

EIGHT COUNTRIES, EACH WITH ITS OWN STYLE
USA, Russia, Germany, France, Brazil, Iran, China and Japan each have their own units and strengths — from France's Grand Cannon fortresses to Iran's drone swarms and Japan's Raijin mechs. Units earn veterancy in combat (Veteran, Elite, Ace).

BIG BATTLES, YOUR WAY
• Skirmish against Easy, Medium or Hard AI — no internet needed.
• Team games (2v2, 3v3, 4v4) or chaotic 8-player free-for-alls.
• Huge 8-player maps: Shattered Moon, Delta of Kings, Frozen Labyrinth, Rift Canyon and more.
• Endless mode: hold the line against wave after wave.
• Quick Battle and a Daily Operation on the home screen.
• Watch the bots fight it out and learn their tactics.
• Save and watch replays of your games.

PLAY WITH FRIENDS
Host a private online game with a room code and invite a friend, or use Quick Match with Game Center. Empty seats can be filled with bots.

MADE FOR EVERY SCREEN
Touch controls designed for iPhone and iPad (tap to build, drag to pan, pinch to zoom), full mouse and keyboard support on Mac, and a Quiet mode that saves battery on older devices.

NO ACCOUNT, NO ADS
Iron Front needs no login and shows no ads. It collects no personal data.

Free to play with USA, Russia, Germany and France on Iron Crossroads and Frostline Pass. A one-time Full Unlock adds every country and every map — no subscription.
<!--/field-->

**What's New (first version):** <!--field:whatsnew:4000-->First App Store release of Iron Front — Commander Powers, veteran units, eight countries and huge free-for-all maps.<!--/field-->

## URLs
- **Support URL (required):** https://ironforgecreategm.github.io/iron-front/support.html
- **Marketing URL (optional):** https://ironforgecreategm.github.io/iron-front/
- **Privacy Policy URL (required):** https://ironforgecreategm.github.io/iron-front/privacy.html

## App Privacy ("nutrition label")
- **Data collection:** "No, we do not collect data from this app." The App Store app never loads Sentry or PostHog
  (both skip `window.Capacitor` native), purchases are handled by Apple, and Game Center data is handled by Apple.
- **Tracking:** No. Privacy manifest: `ios-plugin/PrivacyInfo.xcprivacy` (copy into `ios/App/App/` and add to the App target).
- **Online relays (audit fix 1/8, v7.9.35; encrypted since v7.9.43):** private-room online play may pass the player name, chat and game commands
  through public third-party relay servers (MQTT brokers) in real time when a direct connection fails or "Hide my IP" is on. Since v7.9.43 these
  messages are AES-GCM encrypted end to end with a key derived from the room code (the relay channel name is derived too, so the brokers see
  neither the code nor the content); anyone who knows or guesses the room code could still read them, and the relays still see IP addresses.
  The privacy policy says so plainly. We do not operate or store anything on them, so the answer stays "Data Not Collected" (Apple: data only transmitted to
  service a request in real time is not "collected"); Nicholas to confirm when filling in App Store Connect.
- **Third-party SDKs in the app:** Capacitor (ships its own privacy manifest), three.js and Trystero (JavaScript, no data collection).

## Age rating questionnaire — proposed answers (Nicholas to confirm)
<!-- v7.9.29 -->
Updated Nov 28 2026 for Apple's **current** questionnaire (age ratings 4+ / 9+ / 13+ / 16+ / 18+ since July 2025, with the in-app controls,
capabilities, medical/wellness and violence questions; the social media questions since July 9 2026; and the two descriptors added on
Nov 19 2026, **Shared Location** and **Dating and Relationships**, which every app must answer by **Jan 12 2027**). Checked against App Store
Connect Help "Age ratings values and definitions" and the App Store Connect release notes on Nov 28 2026. The old draft (pre-2025 questions,
"expect 9+") is replaced: under the current rules a war game with tanks, guns and soldiers lands on **13+**.

<!--agerating-->
| Section | Question | Proposed answer | Why |
| --- | --- | --- | --- |
| In-App Controls | Parental Controls | No | Chat is off by default in the App Store app and has a word filter and mute, but there are no parent-facing controls. |
| In-App Controls | Age Assurance | No | No age check (no Declared Age Range API, no ID). See the age-assurance note below. |
| Capabilities | Unrestricted Web Access | No | Only fixed links open (privacy, support, report form) in Safari or the in-app Safari sheet; there is no address bar. |
| Capabilities | User-Generated Content | No | Nothing players make is shared broadly; the map builder is private and not in the app. |
| Capabilities | Social Media | No | No feed, likes, follows or public posts. |
| Capabilities | Messaging and Chat | Yes | Short text chat (140 characters) between the players in one private room; off by default in the app, filtered, mutable, reportable. |
| Capabilities | Shared Location | No | The game never reads or shares real-world location (no location APIs; `test/appstore-meta-test.js` checks js/). |
| Capabilities | Advertising | No | No ads of any kind. |
| Mature Themes | Profanity or Crude Humor | None | Game text has none; chat words are masked by the filter. |
| Mature Themes | Horror/Fear Themes | None | |
| Mature Themes | Alcohol, Tobacco, or Drug Use or References | None | |
| Mature Themes | Dating and Relationships | No | |
| Medical or Wellness | Medical or Treatment Information | None | |
| Medical or Wellness | Health or Wellness Topics | None | |
| Sexuality or Nudity | Mature or Suggestive Themes | Infrequent | Armies under real country names and flags fight each other ("war or political strife"); no real leaders, events or politics. |
| Sexuality or Nudity | Sexual Content or Nudity | None | |
| Sexuality or Nudity | Graphic Sexual Content and Nudity | None | |
| Violence | Cartoon or Fantasy Violence | Frequent | Every match is combat: small stylised units shoot and explode, plus fantasy units (Raijin mechs, Tesla weapons). |
| Violence | Realistic Violence | Infrequent | Soldiers and real-style tanks fight, seen from far above; no blood, gore or close-ups. Do **not** pick Frequent (that is 18+). |
| Violence | Prolonged Graphic or Sadistic Realistic Violence | None | |
| Violence | Guns or Other Weapons | Frequent | Guns, tanks, artillery and missiles are on screen all match. |
| Chance-Based Activities | Gambling | None | |
| Chance-Based Activities | Simulated Gambling | None | |
| Chance-Based Activities | Contests | None | No rankings, leaderboards or prizes (Game Center is only used for Quick Match; no leaderboards). |
| Chance-Based Activities | Loot Boxes | None | The only purchase is the one-time Full Unlock; nothing random is sold. |
<!--/agerating-->

- **Expected rating: 13+** (driven by Frequent cartoon/fantasy violence, Infrequent realistic violence and Frequent guns or other weapons;
  each is listed under 13+). Messaging and chat alone is allowed at 4+. Do not set a higher minimum age by hand; 13+ fits.
- **Regional:** Brazil self-rating about **A12** (messaging and chat, infrequent realistic violence, frequent guns); Korea shows an extra GRAC
  rating for apps in the Games category (expect 12+); Australia only changes ratings for loot boxes / simulated gambling (none here).
- **Age assurance (blocked on the LLC / Xcode):** in places where the law requires it, Apple shares an age range through the
  **Declared Age Range** API and the developer must check it. The game has no accounts and keeps chat off by default, but whether
  MBEP Productions LLC must call the API before turning chat on is a legal call for the LLC; it would be a small Swift plugin later.
- **Review notes:** mention the chat safety (off by default, filter, mute, block, report), see "App Review notes" below.

## Availability (countries and regions) — proposed
- All regions **except China mainland**: games sold there (paid, or with in-app purchases) need a Chinese game licence (ISBN approval
  number), entered on App Store Connect's **App Compliance** page (moved there Nov 16 2026). The LLC has none, so leave China mainland
  unticked. Hong Kong, Macao and Taiwan do not need it.
- Russia: Apple has not sold paid apps or in-app purchases there since 2022; leave it ticked (free download still works) or untick it,
  either is fine. Iran is not an App Store region.

## Export compliance (encryption) — proposed answer (Nicholas to confirm)
<!-- v7.9.28 -->
- **Answer:** the app uses only **exempt** encryption → `ITSAppUsesNonExemptEncryption` = **NO** (already in `ios-plugin/Info-additions.plist`,
  so App Store Connect and TestFlight stop asking on every upload).
- **Why:** all encryption is the system's own, inside WebKit: HTTPS/WSS to the multiplayer relays, WebRTC (DTLS) between players, and
  WebCrypto (AES-GCM/signatures in the bundled Trystero library) to protect and sign the room handshake, and (v7.9.43) WebCrypto AES-GCM +
  PBKDF2 in js/relay.js to encrypt relayed lobby/game messages with a room-code key — still only the system's WebCrypto API, no crypto code of our own. Standard algorithms only, no
  custom crypto, and the app's main purpose is a game, not security or secure messaging. No CCATS / documentation upload expected.
- **France:** the app is not a secure-storage/secure-messaging/security product, so no French declaration is expected.
- This is MBEP Productions LLC's own call under US export rules (Apple's "Overview of export compliance"); if in doubt, answer the
  questionnaire once in App Store Connect and keep the key in step with the answer.

## EU Digital Services Act — trader status (needs the LLC)
- To sell in the EU, App Store Connect asks whether the seller is a **trader**. MBEP Productions LLC sells an in-app purchase, so answer
  **trader**; Apple then shows the LLC's address, phone and email on the EU product page. Needs the LLC's business address and a support
  phone number; support email: MBEPproductions@gmail.com (v7.9.36) (address/phone still open; see docs/app-store-readiness.md). Apple can hold EU distribution until this is verified.

## Accessibility Nutrition Labels — proposed answers (Nicholas to confirm) (v7.9.30)
App Store Connect → App Accessibility. Voluntary today (checked Nov 29 2026); Apple says it will become required for new apps and
updates, with notice. Answer per device (iPhone, iPad, Mac). Only tick a feature if **all common tasks** work with it: first launch
(title, How to play), Settings, buying/restoring Full Unlock, and playing a match. Ticking something that does not hold up breaks
guideline 2.3 (accurate metadata), so when unsure the answer is No.

<!--a11y-->
| Feature | iPhone | iPad | Mac | Why |
|---|---|---|---|---|
| VoiceOver | No | No | No | The battlefield is a 3D canvas; units, buildings and the minimap have no spoken labels. |
| Voice Control | No | No | No | Map orders (select, move, place) need pointing at the 3D view; build cards have no voice names. |
| Larger Text | No | No | No | The HUD and menus use fixed font sizes and do not follow Dynamic Type / larger text. |
| Dark Interface | Yes | Yes | Yes | Dark by default everywhere (title, menus, HUD, Settings, How to play, privacy and support pages, launch screen #05080c); no light mode or white flashes. Apple's own purchase sheet is excluded. Note: the frost and desert maps have bright ground — confirm on device that this is acceptable as game content. |
| Differentiate Without Color Alone | Yes | Yes | Yes | v7.9.32 Team shapes (Settings → Team shapes, On by default): every player has a shape as well as a colour (slot 1–8: circle, triangle, square, diamond, star, cross, down triangle, x). The shape is a badge on every building and next to every health bar, units / buildings / oil derricks are drawn as shapes on the minimap with "You" + your shape (and your allies' shapes) in its corner, and the end screen table and army graph show each player's shape. All teams keep the same building look. Other colour cues already carry a second cue: health bars by length, research level by number of chevrons, unaffordable prices by the number vs your money, attack-move paths by dash pattern, locked items by a lock icon / dashed outline, lobby teams by number and colour name. `test/teamshape-test.js`. |
| Sufficient Contrast | Yes | Yes | Yes | v7.9.31 audit (`test/contrast-test.js`): every text on the title, home menu, Settings, How to play, online lobby, Report a player, setup, Full Unlock offer, match HUD (side panel, build bars, alerts, messages, announcements, tooltips, Endless wave panel, spectator tag, reconnect box), pause and end screens meets WCAG contrast (normal text ≥ 4.5:1, large text ≥ 3:1) on desktop, iPhone and iPad; text over the battlefield is measured against both a dark and a bright (frost/desert) ground. Fixed: main buttons, Endless/Online/Skip buttons, unavailable build tabs and locked cards (no more dim-to-unreadable), locked-offer buttons, lobby team numbers, title footer, keyboard hints, announcements, spectator tag. Not covered: the 3D battlefield itself (units, team colours, minimap) is game art; the logo is exempt. |
| Reduced Motion | Yes | Yes | Yes | v7.9.30: follows the device's Reduce Motion setting (Settings → Reduce motion: Auto / On / Off): no camera shake, the title screen's spinning radar sweep, moving grid, drifting background and pulsing button stop, menus and How to play cards fade instead of sliding/scaling. Unit movement, explosions and arcs stay (they are the game's information). `test/motion-test.js`. |
| Captions | No | No | No | Not applicable: no spoken dialogue, video or cut-scenes (sound effects are generated in the game). Apple says not to tick it without captioned content. |
| Audio Descriptions | No | No | No | Not applicable: no video content. |
<!--/a11y-->

First device build: turn on Settings → Accessibility → Motion → Reduce Motion on the iPhone/iPad (System Settings → Accessibility →
Display → Reduce motion on the Mac) and check the title screen stands still and explosions do not shake the camera.

## App Review notes (draft)
> Iron Front is a real-time strategy game. No login is required. Single-player Skirmish, Endless and Watch modes work fully offline.
> Online play is optional: "Play Online" hosts a private room with a code (peer-to-peer WebRTC; if a direct connection fails or "Hide my IP" is on,
> chat and game commands pass through public third-party MQTT relay servers, encrypted by the game with a key made from the room code, as the privacy policy says), and "Quick Match" uses Game Center.
> To test the in-app purchase: tap Brazil, Iran, China or Japan in the country picker (or a locked map) to open the Full Unlock sheet;
> Settings → Restore purchases restores it. The app collects no data.
> Lobby chat (private rooms only) is off by default; players turn it on with 💬. Offensive words are masked, 🔇 mutes a player,
> 🚫 Block (next to a player's name in the lobby) hides their chat, removes them from a room you host and keeps them out of your
> rooms (a guest who blocks the host leaves; Quick Match never starts with a blocked player), and ⚑ Report a player offers a private email report to MBEPproductions@gmail.com or a public report form.
> If the app is closed during an offline match (or the system ends it in the background), the home screen offers ⏯ Resume match,
> which restores the match where it stopped and waits on the pause screen.

## Screenshots
<!-- v7.10.0 -->
Ready-to-upload set (v7.10.0), 5 per device slot in **upload order**. All are RGB JPEGs (no alpha) at sizes App Store
Connect accepts. Seller shown nowhere in the images; the listing seller will be MBEP Productions LLC. Regenerate with
`node test/appstore-shots.js --pack` (raw PNGs → `app-store/screenshots/`, JPEGs → `appstore/screenshots/`);
`node test/appstore-shots-meta-test.js` checks sizes, RGB, count (1–10) and that this list is complete.
Apple only *requires* the iPhone 6.3" (medium Dynamic Island) and iPad 13" slots (+ Mac for the Mac app); 6.9", 6.7" and
12.9" are provided so the large-phone / Pro Max / classic iPad Pro slots are filled too. Retake on the simulators only if
App Review asks for real-device captures.

**Scenes (same order on every device)**
1. `01-battle` — Volcano XL: USA (blue) vs Russia (red) armored combat.
2. `02-powers` — Commander Powers: Precision Airstrike danger ring + ★ command bar.
3. `03-base` — China base on Iron Crossroads: refinery, walls, Research Lab / tech tree.
4. `04-moon` — Shattered Moon 8-player free-for-all around the crater monument.
5. `05-title` — Title screen: IRON FRONT, the 8 playable countries, Tap to deploy.

**iPhone 6.9" display (Dynamic Island, large: 16/17/18 Pro Max)** — 2868 × 1320 landscape
- `appstore/screenshots/iphone69/01-battle.jpg`
- `appstore/screenshots/iphone69/02-powers.jpg`
- `appstore/screenshots/iphone69/03-base.jpg`
- `appstore/screenshots/iphone69/04-moon.jpg`
- `appstore/screenshots/iphone69/05-title.jpg`

**iPhone 6.7" display** — 2796 × 1290 landscape
- `appstore/screenshots/iphone67/01-battle.jpg`
- `appstore/screenshots/iphone67/02-powers.jpg`
- `appstore/screenshots/iphone67/03-base.jpg`
- `appstore/screenshots/iphone67/04-moon.jpg`
- `appstore/screenshots/iphone67/05-title.jpg`

**iPhone 6.3" display (Dynamic Island, medium: 16/17/18 Pro)** — 2622 × 1206 landscape — **required** iPhone slot
- `appstore/screenshots/iphone63/01-battle.jpg`
- `appstore/screenshots/iphone63/02-powers.jpg`
- `appstore/screenshots/iphone63/03-base.jpg`
- `appstore/screenshots/iphone63/04-moon.jpg`
- `appstore/screenshots/iphone63/05-title.jpg`

**iPad 13" display** — 2752 × 2064 landscape — **required** (the app runs on iPad)
- `appstore/screenshots/ipad13/01-battle.jpg`
- `appstore/screenshots/ipad13/02-powers.jpg`
- `appstore/screenshots/ipad13/03-base.jpg`
- `appstore/screenshots/ipad13/04-moon.jpg`
- `appstore/screenshots/ipad13/05-title.jpg`

**iPad Pro 12.9" display** — 2732 × 2048 landscape
- `appstore/screenshots/ipad129/01-battle.jpg`
- `appstore/screenshots/ipad129/02-powers.jpg`
- `appstore/screenshots/ipad129/03-base.jpg`
- `appstore/screenshots/ipad129/04-moon.jpg`
- `appstore/screenshots/ipad129/05-title.jpg`

**Mac** — 2880 × 1800 (16:10) — **required** for the Mac app
- `appstore/screenshots/mac/01-battle.jpg`
- `appstore/screenshots/mac/02-powers.jpg`
- `appstore/screenshots/mac/03-base.jpg`
- `appstore/screenshots/mac/04-moon.jpg`
- `appstore/screenshots/mac/05-title.jpg`
