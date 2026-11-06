# Reference acknowledgements — blockAI 0.4.0

The following projects were reviewed as functional references on 2026-10-14.
The runtime changes are independently written blockAI implementations; no upstream
source files, icons, or filter collections are bundled or downloaded at runtime.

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

## PhiUSIIL Phishing URL Dataset — Arvind Prasad and Shalini Chandra (CC BY 4.0)

Dataset: https://archive.ics.uci.edu/dataset/967/phiusiil+phishing+url+dataset
Paper / DOI: https://doi.org/10.1016/j.cose.2023.103545
License: Creative Commons Attribution 4.0 International (CC BY 4.0)

Citation:
Prasad, A. & Chandra, S. (2024). PhiUSIIL Phishing URL (Website) [Dataset]. UCI Machine Learning Repository. https://doi.org/10.1016/j.cose.2023.103545.

Changes made: blockAI extracts 16 URL-only lexical features from the dataset's URL and label columns and trains compact logistic-regression weights (`DEFAULT_MODEL` in `extension/phishing-ml.js` and `ml/phishing-model.json`). Raw dataset rows are not bundled inside the extension package.
