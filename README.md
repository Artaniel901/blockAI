# blockAI Lite

**English** · [Bahasa Indonesia](README.id.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · [Español](README.es.md)

A Chrome extension (Manifest V3) that blocks ads and trackers, limits popups, and warns you before you open a dangerous link or site. Every check runs on your own computer, with no telemetry.

Current version: 0.16.2. The home panel and the check page are available in 16 languages. The detail view and the settings page are in Indonesian only for now.

Android version: [blockAI for Android](https://github.com/Artaniel901/blockAI-android).

## Screenshots

| Home panel | Link check |
|---|---|
| <img src="docs/screenshots/popup-home.png" width="300" alt="blockAI home panel with the YouTube, Browse the web and Check a file or link buttons"> | <img src="docs/screenshots/check-link.png" width="480" alt="Link check page showing a dangerous result for evil.example"> |

| Warning before a risky page | Stopped page |
|---|---|
| <img src="docs/screenshots/link-guard-warning.png" width="420" alt="Link Guard warning over a page that imitates a bank login"> | <img src="docs/screenshots/blocked-page.png" width="420" alt="Page stopped because the address is on the threat list"> |

Settings, protection summary:

<img src="docs/screenshots/settings.png" width="860" alt="Settings page with the protection summary and recent events">

The screenshots come from a test Chrome profile on a local test server. The site names in them (evil.example, bca-login-verify.example) are made up.

## Features

### Ads, trackers and page elements
- Blocks ad and tracker requests with Chrome's network rules (declarativeNetRequest). The lists are built from EasyList, EasyPrivacy, ABPindo (Indonesia), List-KR and YousList (Korea).
- Hides ad elements, with site-specific rules for 2,619 sites. Cookie banners can also be hidden if you turn that on.
- Element picker: click the part of a page you want hidden, and the rule is saved for that site.
- Handles adblock-detection scripts on regular sites, and helps on shortlink pages without speeding up their countdown.

### Popups
- Two modes, Balanced and Strict. Balanced still allows windows you open yourself with a click. Strict limits every new window, including login windows.

### Dangerous links and sites
- Link Guard checks for suspicious address patterns: domains that imitate Indonesian and Korean brands (BCA, BRI, DANA, Tokopedia, Naver, Toss and others), Cyrillic or Greek letters that look like Latin ones, and program files from free upload hosts.
- A local ML model (logistic regression trained on the PhiUSIIL dataset) scores the domain name. It learns from your own choices, such as "Situs ini aman" (this site is safe) or "Laporkan phishing" (report phishing).
- Public phishing and malware domain lists are updated automatically every 12 hours. Pages on those lists are stopped before they open.

### Home and checks
- The home panel has three large buttons: YouTube, Browse the web, and Check a file or link.
- Check a file or link: paste a link and the result shows as Safe, Needs a check, or Dangerous, with the reason. The link is not opened and is not sent anywhere.
- Every download is checked by file name, file type, Chrome's own verdict and the site it came from. blockAI never opens or runs a downloaded file.

### Per-site settings
- Site profiles: Ads, Trackers, Elements, Popups, Cookie banners, Link Guard and ML can be set separately for each site and its subdomains.
- Pause one site, or pause all sites.
- Banks, e-wallets, payment gateways and government sites are never filtered by the ad lists, so they keep working.

### Your data
- Local daily and 7-day history: hidden elements, prevented popups, warnings and stopped pages. Only domain names are recorded. History is kept for 30 days, recording can be turned off, and the history can be deleted.
- Full backup and restore in Settings, under Data & cadangan (data and backup). A restore can be undone.

### blockAI Companion (optional)
If the blockAI Companion Windows app is installed, the home panel shows a security score for the computer and the result of its program checks. Finished downloads can also be checked by the Companion. They talk over Native Messaging, only on that computer. The Companion is not in this repository, and the extension works fully without it.

## YouTube

YouTube checks its own ads. When its ads or ad measurement are blocked, stripped from the video data, hidden or skipped automatically, a free YouTube account can get a warning that ad blockers are not allowed, and the video can stall.

That is why blockAI does not filter ads and trackers on YouTube by default (youtube.com, youtube-nocookie.com, youtubekids.com, YouTube videos embedded in other sites, and frames inside YouTube). The global settings and the automatic modes do not change this. Link checks, the dangerous-site blocker, popup control, cookie banners and your own element rules still work on YouTube.

To block YouTube ads, open youtube.com, click the blockAI icon, open Atur situs ini (set up this site), turn on Iklan (ads) and Tracker if you want, press Simpan (save), then reload the page. After that YouTube may show its ad blocker warning. blockAI never hides that warning, so you always see what is really happening. To go back to the default, turn both switches off again and save.

## Privacy

- No telemetry and no account. Settings, history and ML learning data are stored in Chrome's storage on your computer.
- The extension downloads only two threat lists from `malware-filter.gitlab.io`, every 12 hours. Your browsing history is not sent. You can turn this download off in Settings with "Daftar ancaman otomatis" (automatic threat lists).
- The extension does not read or change HTTPS connections and does not install certificates.

## Installing

blockAI Lite is not in the Chrome Web Store yet. To install it:

1. Download this repository (the Code button, then Download ZIP) and extract it. Keep the folder somewhere it will not be deleted.
2. Open `chrome://extensions` in Chrome.
3. Turn on Developer mode in the top right corner.
4. Click Load unpacked, then choose the folder that contains `manifest.json`.
5. Pin the blockAI icon from the puzzle icon in the toolbar.

Chrome runs the extension straight from that folder, so do not move or rename it. The extension ID is computed from the folder path: a new folder means a new extension, and your old settings and ML learning data do not move with it.

To update, replace the folder's contents with the new version, then click Reload on blockAI Lite in `chrome://extensions`. The changes in each version are listed in [INSTALL.md](INSTALL.md) (Indonesian).

The minimum Chrome version is 121. Other Chromium-based browsers have not been tested.

## Permissions

| Permission | Used for |
|---|---|
| `storage` | Settings, site profiles, local history and ML learning data |
| `alarms` | Updating the threat lists every 12 hours |
| `declarativeNetRequest` | Blocking ad, tracker and dangerous-site requests |
| `activeTab`, `tabs` | Knowing which site is open in the current tab, for the panel and site profiles |
| `nativeMessaging` | Talking to the blockAI Companion, if installed |
| `downloads` | Reading the download list to check risky files |
| `scripting` | Adding the YouTube script only on YouTube domains where you turned Ads on |
| `http://*/*`, `https://*/*` | Running the filters and Link Guard on every site |

## Folder structure

| Path | Contents |
|---|---|
| `manifest.json` | Extension declaration and version number |
| `background.js` | Service worker: settings, network rules, threat lists, downloads |
| `core.js` | Shared policy logic: site profiles, YouTube rules, dynamic rules |
| `content.js`, `anti-adblock.js`, `popup-guard.js`, `site-ads.js`, `player-ads.js` | Scripts that run in pages |
| `youtube-network.js` | Removes YouTube ad data; added only when you turn it on |
| `phishing-ml.js`, `phishing-ml-page.js` | Local ML model |
| `pages/` | Panel, settings, block page and check page |
| `rules/`, `data/` | Converted filter lists, seed data, translations |
| `ml/` | Dataset and model training scripts |
| `docs/screenshots/` | The images in this README |
| `tools/` | Build and check tools |
| `tests/` | Automated tests |

## Development

There are no npm dependencies. All you need is Node.js 22 or newer (tested with Node.js 24).

Run all tests from the repository folder:

```bash
node --test "tests/*.test.js"
```

Rebuild the filter lists. This downloads the latest lists into a cache folder you choose:

```bash
node tools/build-filters.cjs <cache-folder> --download
```

Other tools:
- `node tools/contrast.cjs` checks the contrast of the interface text colours.
- `node tools/ui-shots.cjs <extension-folder> <output-folder>` renders the extension pages in a headless test Chrome and saves screenshots. Every host name resolves to a local test server.
- `tools/build-i18n.cjs` builds `data/i18n.js` from `tools/i18n-own.cjs` and the text of the blockAI Android app. It needs the `res` folder from that Android project.
- `ml/` holds the dataset builder and model training. See [ml/README.md](ml/README.md).

## Limitations

- The bundled ad lists change only when the extension is rebuilt. The threat lists update themselves, the ad lists do not.
- The extension works only in Chrome. Ads inside other apps are out of its reach.
- "Safe" means the checks found nothing. It is not a guarantee that a site or file is safe.
- The automated tests use test pages and mock APIs. YouTube behaviour for a signed-in free account has not been tested live.

## Licence

The blockAI code is under the MIT licence, see [LICENSE](LICENSE).

The bundled filter data (`rules/ads.json`, `rules/trackers.json`, `data/filters.js`) is converted from third-party lists and keeps their original licences: EasyList, EasyPrivacy and ABPindo (GPL-3.0 or CC BY-SA 3.0), List-KR (GPL-3.0) and YousList (CC BY 4.0). The ML model is trained on the PhiUSIIL dataset (Prasad and Chandra, 2024, CC BY 4.0). Details are in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
