# Third-party notices — blockAI Lite

## Bundled filter data (since 0.13.0)

`rules/ads.json`, `rules/trackers.json` and `data/filters.js` are generated from these lists. Share-alike and
copyleft terms apply to the converted data if the extension is redistributed.

- EasyList and EasyPrivacy, https://easylist.to/ — The EasyList authors, GPL-3.0 or CC BY-SA 3.0 (https://easylist.to/pages/licence.html).
- ABPindo, https://github.com/ABPindo/indonesianadblockrules — GPL-3.0 or CC BY-SA 3.0.
- List-KR, https://github.com/List-KR/List-KR — GPL-3.0.
- YousList, https://github.com/yous/YousList — CC BY 4.0.

## Threat lists downloaded at runtime (since 0.13.0)

- malware-filter phishing-filter and urlhaus-filter, https://gitlab.com/malware-filter — filters under CC BY-SA 4.0, built from URLhaus, OpenPhish and other sources named in those projects.

## Training data for the bundled model (since 0.13.0)

- PhiUSIIL, Prasad and Chandra (2024), https://doi.org/10.1016/j.cose.2023.103545 — CC BY 4.0.
- Tranco top sites, https://tranco-list.eu.
- The malware-filter lists above.

# Reference acknowledgements — blockAI 0.4.0

The following projects were reviewed as functional references on 2026-10-14.
The runtime changes are independently written blockAI implementations; no source files or
icons from these reference projects are bundled.

## Pusu AdBlocker — Pusu / pusucip25 and Hermes Agent

Repository: https://github.com/pusucip25/pusu-adblocker

Reviewed content.js blob: d0e629e2dbd5189be7666b6d8e65e182f3b1fb11.
Reviewed README.md blob: 0588547eff20c77f730f88f3c80757d9339d1f83.
The README declares MIT; the reviewed root listing did not include a LICENSE file.

blockAI uses the multi-layer idea: window opening, programmatic anchor clicks,
capture listeners, and form navigation. blockAI implements configurable balanced
and strict modes, ad-domain matching, pause support, inherited base targets,
middle/modifier clicks and native form methods. The upstream createElement hook
does not actually prevent target assignment, and its always-on external-link
blocking and non-configurable window.open replacement are not incorporated.
No Pusu network rule lists or generators were imported.

## YouTube Ad Blocker — estebanhirzfeld

Repository: https://github.com/estebanhirzfeld/youtube-ad-blocker

Reviewed content.js blob: 530032e116f01854010ac13239dcd0da5eee4691.
Reviewed README.md blob: 05f80dc0809e8b0f60f48b9069db1f8c1f78d1d7.
No license declaration was found in the reviewed README or root file listing.
Upstream code has not been copied or bundled.

The reference automates the ad-information menu and Spanish-language advertiser
blocking/confirmation controls inside an iframe. This is distinct from ordinary
Skip automation and can depend on iframe origin and account settings. That
workflow is not integrated. blockAI independently implements DOM-based detection,
visible native Skip buttons, close buttons inside recognized ad overlays, and
YouTube SPA navigation updates. It does not change advertiser/account preferences.

## Verification limits

Automated tests use DOM and browser-API fixtures, not a live YouTube or ovagames.com
session. Unskippable or server-stitched ads, changed UI, scripted same-tab redirects,
early actions before policy delivery, cached native methods, fresh iframe realms,
and site modifications to MAIN-world hooks can bypass this implementation.

## 0.4 runtime verification

The new YouTube metadata pruner is original blockAI code. It removes known explicit adPlacements, playerAds and adSlots keys from recognized player responses; it does not import a filter/scriptlet engine. Controlled installed-extension Chrome tests passed. Baseline live-site captures and remaining live-session limitations are recorded in the project VERIFICATION.md.

## 0.16.1: YouTube handling retired

The YouTube metadata pruner (youtube-network.js) and the Skip/overlay automation (youtube.js) are no longer loaded. YouTube warns Free accounts about ad blockers when its ads are pruned, blocked, hidden or skipped, so blockAI now leaves YouTube's ads to YouTube's own player.

0.16.2: the pruner (original blockAI code) is registered again, but only for YouTube domains whose saved site profile switches Iklan on. youtube.js was removed.

## PhiUSIIL Phishing URL Dataset — Arvind Prasad and Shalini Chandra (CC BY 4.0)

Dataset: https://archive.ics.uci.edu/dataset/967/phiusiil+phishing+url+dataset
Paper / DOI: https://doi.org/10.1016/j.cose.2023.103545
License: Creative Commons Attribution 4.0 International (CC BY 4.0)

Citation:
Prasad, A. & Chandra, S. (2024). PhiUSIIL Phishing URL (Website) [Dataset]. UCI Machine Learning Repository. https://doi.org/10.1016/j.cose.2023.103545.

Changes made: blockAI extracts 16 URL-only lexical features from the dataset's URL and label columns and trains compact logistic-regression weights (`DEFAULT_MODEL` in `extension/phishing-ml.js` and `ml/phishing-model.json`). Raw dataset rows are not bundled inside the extension package.
