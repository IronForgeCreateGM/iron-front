# Iron Front — App Store Connect paste kit (v7.10.0)

Ready-to-paste fields for App Store Connect. Character limits match Apple’s form.
Canonical draft with questionnaire tables: `docs/app-store-listing.md` (guarded by `test/appstore-meta-test.js`).
Seller: **MBEP Productions LLC**. Do not submit until the Organization Apple Developer account is open.

---

## App Name (≤30)
```
Iron Front: Real-Time Strategy
```

## Subtitle (≤30)
```
Build, battle, command armies
```

## Promotional Text (≤170 — editable any time without review)
```
Commander Powers, veteran tanks and huge 8-player maps. Build, expand and crush the enemy yard — offline or online with friends.
```

## Keywords (≤100, comma-separated, no spaces after commas)
```
rts,base,building,tank,army,war,tactics,powers,skirmish,multiplayer,offline,military,ffa,veteran
```

## Description
```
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
```

## What's New
```
First App Store release of Iron Front — Commander Powers, veteran units, eight countries and huge free-for-all maps.
```

## Copyright
```
2026 MBEP Productions LLC
```

## URLs
| Field | URL |
| --- | --- |
| Support URL (required) | https://ironforgecreategm.github.io/iron-front/support.html |
| Privacy Policy URL (required) | https://ironforgecreategm.github.io/iron-front/privacy.html |
| Marketing URL (optional) | https://ironforgecreategm.github.io/iron-front/ |

## Identity / pricing
- **Bundle ID (change before first build):** currently `com.ironfront.rts` in `capacitor.config.json` — suggestion `com.mbepproductions.ironfront`
- **SKU:** `IRONFRONT001`
- **Primary category:** Games → Strategy · **Secondary:** Games → Simulation (optional)
- **Price:** Free + one non-consumable IAP **Full Unlock** ($4.99)
- **Platforms:** Universal — iPhone, iPad, Mac (Designed for iPad / Catalyst)

---

## Age Rating questionnaire — notes (expect **13+**)

Answer in App Store Connect from the table in `docs/app-store-listing.md` → Age rating. Summary of the drivers:

| Topic | Answer | Why |
| --- | --- | --- |
| Messaging and Chat | **Yes** | Private-room lobby chat (140 chars); off by default in the app; filter / mute / block / report |
| Cartoon or Fantasy Violence | **Frequent** | Every match is combat; stylised units + fantasy mechs/Tesla |
| Realistic Violence | **Infrequent** | Soldiers/tanks from far above; no blood/gore/close-ups — do **not** pick Frequent (18+) |
| Guns or Other Weapons | **Frequent** | Guns, tanks, artillery, missiles all match |
| Shared Location | **No** | No location APIs |
| Advertising / Loot Boxes / Gambling | **No / None** | No ads; only one-time Full Unlock |
| Parental Controls / Age Assurance | **No** | No parent-facing controls; no Declared Age Range API yet (LLC legal call later) |

**Expected rating: 13+.** Leave China mainland unticked (no game licence). Full row-by-row answers: `docs/app-store-listing.md`.

---

## App Review Demo Notes (paste into Review Notes)

```
Iron Front is a real-time strategy game. No login is required. Single-player Skirmish, Endless and Watch modes work fully offline.
Online play is optional: "Play Online" hosts a private room with a code (peer-to-peer WebRTC; if a direct connection fails or "Hide my IP" is on, chat and game commands pass through public third-party MQTT relay servers, encrypted by the game with a key made from the room code, as the privacy policy says), and "Quick Match" uses Game Center.
To test the in-app purchase: tap Brazil, Iran, China or Japan in the country picker (or a locked map) to open the Full Unlock sheet; Settings → Restore purchases restores it. The app collects no data.
Lobby chat (private rooms only) is off by default; players turn it on with 💬. Offensive words are masked, 🔇 mutes a player, 🚫 Block (next to a player's name in the lobby) hides their chat, removes them from a room you host and keeps them out of your rooms (a guest who blocks the host leaves; Quick Match never starts with a blocked player), and ⚑ Report a player offers a private email report to MBEPproductions@gmail.com or a public report form.
If the app is closed during an offline match (or the system ends it in the background), the home screen offers ⏯ Resume match, which restores the match where it stopped and waits on the pause screen.
Commander Powers: destroy enemies or hold oil derricks for ★ Command Points, then open the ★ bar (or Shift+Z/X/C/V) and call a strike on a visible target.
```

---

## App Privacy nutrition-label summary

| Question | Answer |
| --- | --- |
| Do you or your third-party partners collect data from this app? | **No** — Data Not Collected |
| Tracking | **No** |

Why this matches the product:

- The App Store / Capacitor build never loads Sentry or PostHog (`window.Capacitor` native skips both).
- Purchases are StoreKit / Apple; Game Center Quick Match sign-in is Apple’s.
- Settings, scores, career and replays stay in on-device storage only.
- Online relays transmit encrypted lobby/game messages in real time to serve the match; the privacy policy discloses IP visibility and room-code key limits. That is not “collected” under Apple’s real-time transmission guidance — confirm when filling Connect.
- Privacy manifest: `ios-plugin/PrivacyInfo.xcprivacy` (no tracking, empty collected-data types).

Live policy: https://ironforgecreategm.github.io/iron-front/privacy.html

---

## Screenshots to upload

JPEG upload set: `appstore/screenshots/{iphone69,iphone67,iphone63,ipad13,ipad129,mac}/` (5 each, name order).
PNG preview set: `app-store/screenshots/<device>/` (same scenes).

| # | File stem | Shows |
| --- | --- | --- |
| 1 | `01-battle` | Blue-vs-red armored combat (USA vs Russia) |
| 2 | `02-powers` | Commander Powers — airstrike + ★ bar |
| 3 | `03-base` | Base building & Research Lab / tech |
| 4 | `04-moon` | Map variety — 8-player Shattered Moon |
| 5 | `05-title` | Title screen + countries |

Regenerate: `node test/appstore-shots.js --pack`  
Check: `node test/appstore-shots-meta-test.js`

---

## Icons & launch

| Asset | Path |
| --- | --- |
| Master icon 1024×1024 RGB (no alpha) | `icons/icon-1024.png` |
| AppIcon set (iOS universal + Mac sizes) | `ios-plugin/AppIcon.appiconset/` |
| PWA / web icons | `icons/icon-{120,152,167,180,192,512}.png` |
| Launch screen (Xcode) | `ios-plugin/LaunchScreen.storyboard` — solid `#05080c` |
| Splash previews (kit only) | `app-store/splash/` |

Rebuild icons: `python3 tools/make-icons.py`
