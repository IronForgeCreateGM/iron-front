# Iron Front — iOS App Store Launch Kit (v7.10.0)

Everything Nicholas needs to submit once the MBEP Productions LLC Apple Developer Organization account clears. Gameplay and determinism are untouched.

| Piece | Where |
| --- | --- |
| Paste-ready Connect copy | [`METADATA.md`](METADATA.md) |
| Full listing + age / a11y tables | [`../docs/app-store-listing.md`](../docs/app-store-listing.md) |
| Screenshot PNGs (preview) | [`screenshots/`](screenshots/) |
| Screenshot JPEGs (upload) | [`../appstore/screenshots/`](../appstore/screenshots/) |
| Splash / launch previews | [`splash/`](splash/) |
| Master + device icons | [`../icons/`](../icons/), [`../ios-plugin/AppIcon.appiconset/`](../ios-plugin/AppIcon.appiconset/) |
| Xcode launch storyboard | [`../ios-plugin/LaunchScreen.storyboard`](../ios-plugin/LaunchScreen.storyboard) (`#05080c`) |
| Capacitor / Info / privacy manifest | [`../capacitor.config.json`](../capacitor.config.json), [`../ios-plugin/`](../ios-plugin/) |
| Privacy / support (hosted) | [`../privacy.html`](../privacy.html), [`../support.html`](../support.html) |
| Build / submit how-to | [`../APP-STORE.md`](../APP-STORE.md) |

## Regenerate screenshots

```bash
# needs Google Chrome + playwright-core + Pillow
node test/appstore-shots.js --pack
node test/appstore-shots-meta-test.js
```

Devices: iPhone 6.9" / 6.7" / 6.3", iPad 13" / 12.9", Mac. Scenes: battle, Commander Powers, base+tech, Shattered Moon, title.

## Rebuild icons

```bash
python3 tools/make-icons.py
```

Produces RGB (no alpha) `icons/icon-1024.png`, PWA sizes, and the AppIcon / Mac Catalyst set.

## Still blocked on Nicholas / LLC

1. Apple Developer Organization account + D-U-N-S for MBEP Productions LLC  
2. Change `appId` in `capacitor.config.json` before the first Xcode build  
3. `npx cap add ios` on a Mac, copy `ios-plugin/` pieces, Archive → App Store Connect  
4. EU DSA trader address/phone; China mainland left unticked (no game licence)
