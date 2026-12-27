# Iron Front: shipping to the App Store (iPhone, iPad and Mac)

Status for **v7.10.0**: the game is **App Store submission-ready in the repo**. It is not submitted yet.
Blocked only on **MBEP Productions LLC** + the **Apple Developer Organization** account, then Xcode archive on a Mac.
Paste kit: `app-store/METADATA.md`. Full questionnaire tables: `docs/app-store-listing.md`. Checklist: `docs/app-store-readiness.md`.

## 1. What already exists in the repo
| Piece | File | Notes |
|---|---|---|
| PWA manifest | `manifest.webmanifest` / `manifest.json` | Fullscreen, landscape, theme colours, icons 120–1024 |
| Home-screen icons | `icons/icon-{120,152,167,180,192,512,1024}.png` | RGB, no alpha; 1024 is the App Store master |
| AppIcon set | `ios-plugin/AppIcon.appiconset/` | Universal 1024 + Mac Catalyst 16–1024 |
| Launch screen | `ios-plugin/LaunchScreen.storyboard` | Solid `#05080c` (matches title + WKWebView; no white flash) |
| Splash previews | `app-store/splash/` | Metallic blue-vs-red kit previews (storyboard stays solid colour) |
| Safe areas | `viewport-fit=cover` + `env(safe-area-inset-*)` | Notch / Dynamic Island / home indicator; privacy & support pages too |
| Capacitor config | `capacitor.config.json` | `contentInset: never`, `scrollEnabled: false`, `backgroundColor: #05080c` |
| Web bundle | `scripts/build-www.js` (`npm run build:www`) | Copies game + privacy/support into `www/` (no Map Builder, no screenshots) |
| Screenshots | `appstore/screenshots/` (+ PNG mirror in `app-store/screenshots/`) | iPhone 6.9/6.7/6.3, iPad 13/12.9, Mac — battle, powers, base, moon, title |
| Metadata | `app-store/METADATA.md` | Ready-to-paste Connect fields |
| Privacy / support | `privacy.html`, `support.html` | Hosted on GitHub Pages; accurate data handling |
| Privacy manifest | `ios-plugin/PrivacyInfo.xcprivacy` | No tracking, no collected data |
| Game Center plugin | `ios-plugin/IronGameCenterPlugin.swift` | Quick Match bridge |

## 2. Accounts and costs (Nicholas / LLC)
1. **Apple Developer Program** as **Organization** for MBEP Productions LLC ($99/year) — needs D-U-N-S.
2. A **Mac with current Xcode** (Capacitor 8).
3. Support + Privacy URLs (already live once Pages is updated):
   - Support: https://ironforgecreategm.github.io/iron-front/support.html
   - Privacy: https://ironforgecreategm.github.io/iron-front/privacy.html

## 3. Build steps (on the Mac)
```bash
npm install
npm run build:www
npx cap add ios          # first time only
# Copy ios-plugin/ pieces per ios-plugin/README.md (AppIcon, LaunchScreen, Info-additions, PrivacyInfo, Game Center)
npm run cap:sync
npm run cap:open
```
In Xcode (target **App**):
- **Signing:** Team = MBEP Productions LLC; Bundle ID = your reverse-DNS id (change `appId` in `capacitor.config.json` **before** the first build — suggestion `com.mbepproductions.ironfront`).
- **Destinations:** iPhone, iPad; add Mac (Designed for iPad) or Mac Catalyst.
- **Orientations:** iPhone landscape L/R; iPad all four; status bar hidden; `UIRequiresFullScreen` = NO (split view).
- Optional: `npm i @capacitor/browser && npx cap sync ios` for in-app Safari sheets on external links.

## 4. Upload and review
1. App Store Connect → create app: name *Iron Front*, category **Games → Strategy**, your bundle id.
2. Xcode → **Product → Archive** → Distribute → App Store Connect.
3. TestFlight on a real iPhone, iPad and Mac before submit.
4. **Screenshots:** upload from `appstore/screenshots/` (JPEG, RGB). Captions in `docs/app-store-listing.md`.
5. **Age rating:** expect **13+** (see questionnaire in the listing draft). Not 9+.
6. **IAP:** one non-consumable **Full Unlock** ($4.99). Review notes explain how to open the sheet and Restore purchases.
7. **App Privacy:** Data Not Collected; Tracking = No.
8. **Export compliance:** exempt encryption only → `ITSAppUsesNonExemptEncryption` = NO (already in Info-additions).
9. **Availability:** all regions except China mainland (no game licence).

## 5. Review notes (short)
Paste the longer block from `app-store/METADATA.md`. Key points: no login; offline skirmish works; optional online + Game Center Quick Match; chat off by default with filter/mute/block/report; Full Unlock restore path; Commander Powers via ★ bar.

## 6. Still Nicholas-only
- LLC + Organization Apple account, bundle id choice, Xcode signing, archive/upload, TestFlight, EU DSA trader address/phone, Declared Age Range legal call if chat must stay on in regulated regions.
