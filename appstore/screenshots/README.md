# App Store screenshots (v7.10.0)

Upload these in App Store Connect → the app → version → Previews and Screenshots, one folder per device slot, files in name order
(01 first). Captions and Apple's size rules: `docs/app-store-listing.md` → Screenshots. Paste kit: `app-store/METADATA.md`.

| folder | App Store Connect slot | size |
|---|---|---|
| `iphone69/` | iPhone 6.9" display | 2868 × 1320 |
| `iphone67/` | iPhone 6.7" display | 2796 × 1290 |
| `iphone63/` | iPhone 6.3" display (required iPhone slot) | 2622 × 1206 |
| `ipad13/` | iPad 13" display (required for iPad) | 2752 × 2064 |
| `ipad129/` | iPad Pro 12.9" display | 2732 × 2048 |
| `mac/` | Mac | 2880 × 1800 |

Scenes: `01-battle`, `02-powers`, `03-base`, `04-moon`, `05-title`.

Regenerate: `node test/appstore-shots.js --pack` (PNGs → `app-store/screenshots/`, RGB JPEGs here).
Check: `node test/appstore-shots-meta-test.js`. This folder is not part of the app bundle (`scripts/build-www.js` skips it).
