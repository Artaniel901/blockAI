# Local phishing ML — domain model v2 with on-device learning

blockAI ships a logistic-regression model (`blockai-url-logistic-v2`) trained on the public
**PhiUSIIL Phishing URL** dataset (Prasad & Chandra 2024, UCI, **CC BY 4.0**, labels 1 = legitimate, 0 = phishing).
It runs locally; no browsing address or page content is uploaded.

Citation: Prasad, A. & Chandra, S. (2024). PhiUSIIL Phishing URL (Website) [Dataset]. UCI Machine Learning Repository. https://doi.org/10.1016/j.cose.2023.103545

## Why v1 flagged safe sites

Every legitimate PhiUSIIL row is a bare `https://www.<domain>` homepage: 0 of 134,850 have a path, a query
string, plain HTTP or a non-`www` host. The v1 model learned "has a path / uses http" = phishing, so ordinary
article and product pages (GitHub issues, Shopee products, Detik/Kompas articles, any `http://` site) were
warned about. The malware regex also treated `.com` as an executable extension inside query strings.

## What v2 models

Only the registrable domain, which is comparable between both classes: name length, hyphens, digits,
consonant runs, sensitive words, brand tokens on non-official domains, IP/punycode, and a suffix risk table
learned from the training split. Paths, queries and HTTP remain the job of the Link Guard rules.

- Multi-tenant hosts (`netlify.app`, `web.app`, `github.io`, …) are suffixes, so each customer site is its own site.
- Suffix reputation alone never warns: the name itself must score ≥ 0.5 with a neutral suffix (fixed, base weights).
- LAN/loopback hosts (`192.168.x.x`, `localhost`, `*.local`) are never classified.
- Malware detection looks at the requested file name only (last path segment or a file-like query parameter).

Current metrics are in `phishing-model.json.report.json` (held-out test FPR ≈ 0.06 %, precision ≈ 99.5 %,
recall ≈ 22 %; 0 warnings on the 140 legitimate URLs in `real-world-safe-urls.txt`). Recall is honest but
modest: many phishing domains look like ordinary names, and the URL alone cannot reveal them.

## On-device learning

Stored in `chrome.storage.local` (`mlLearning`), so it survives restarts and extension updates.

| Signal | Effect |
| --- | --- |
| **Situs ini aman** (warning dialog or popup) | Site saved permanently as trusted (never warned again) + weight update toward "legitimate" |
| **Laporkan phishing** (popup) | Site always warned + weight update toward "phishing" |
| **Lanjut sekali** twice on the same site | Learned as trusted automatically |
| **Keluar** from a warning | Small update toward "phishing" (once per site) |
| Visiting a site on 3 separate days without a warning | Small update toward "legitimate" (counted under a hashed key) |
| Site matches your imported threat list | Small update toward "phishing" (verified in the background worker) |

Each update replays 300 bundled training rows (`extension/data/ml-replay.js`), is pulled back toward the shipped
weights, and is clamped to ±0.75 per weight, so feedback adapts the model without letting it drift into flagging
everything or nothing. Trusted/reported lists and learned weights can be reviewed, removed or reset in Settings.

## Save feedback into this folder and retrain

A browser extension cannot write into this project folder, so: Settings → **Ekspor ke ml/user-feedback.json**,
save the file as `blockAI/ml/user-feedback.json`, then run from the blockAI folder:

```powershell
node .\ml\train.cjs --input .\ml\datasets\PhiUSIIL_Phishing_URL_Dataset.csv --output .\ml\phishing-model.json --legit-label 1 --source "Prasad and Chandra (2024), UCI PhiUSIIL, https://doi.org/10.1016/j.cose.2023.103545" --license "CC BY 4.0" --embed
```

The trainer reads `ml/user-feedback.json` automatically (or `--feedback path`): trusted sites become legitimate
training rows and the model's `allow` list, reported sites become phishing rows and its `deny` list. `--embed`
writes the model into `extension/phishing-ml.js`, its MAIN-world copy `extension/phishing-ml-page.js` (Chrome
injects one file path only once per frame) and the replay buffer. Run `npm test` afterwards.

Training reads the local CSV only and never visits the listed URLs. A domain-grouped split is not a temporal or
live-site evaluation; the score is not a calibrated probability, and false positives/negatives remain possible.

## Dataset gabungan (sejak 0.13.0)

Model bawaan dilatih dari `combined.csv`, gabungan PhiUSIIL, Tranco, dan daftar ancaman malware-filter:

```powershell
node .\ml\build-dataset.cjs <phiusiil.csv> <tranco-top-1m.csv> <combined.csv> <phishing-domains.txt> <urlhaus-domains.txt>
```

Dataset disimpan di luar folder ekstensi. Replay hanya memakai baris yang sudah diprediksi benar oleh model.
