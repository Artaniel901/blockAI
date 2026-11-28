# Product

<!-- impeccable:product-schema 1 -->

> Written on 2026-11-11 from the owner's written brief and the repository, without an interview: the owner asked for the work to go ahead without approval rounds. Facts marked *(inferred)* are deductions from the code or brief, not confirmed answers.

## Platform

web

## Users

- The owner (Indonesian speaker, lives in Korea) uses blockAI Lite daily in Chrome on a Windows laptop, and also on an iPhone through Orion. They manage it themselves, load it unpacked, and read the code with an assistant's help.
- *(inferred)* Later audience: Indonesian-speaking users who want ad, popup and phishing protection without telemetry. They are not security specialists.

## Product Purpose

blockAI blocks ads and trackers, limits unwanted popups, hides ad elements, and warns before risky links and pages (Link Guard rules, a local ML model, and public threat lists). Success means pages feel calm, nothing important breaks (banks, payment, government sites), and each warning explains itself.

## Positioning

All detection runs locally with no telemetry. It includes Indonesian and Korean brand impersonation checks and lists (ABPindo, List-KR) plus an on-device phishing model that learns from the user's own choices. Explanations come only from what the engines actually found.

## Operating Context

- Chrome MV3 extension popup (opened from the toolbar, glanced at for seconds), options page (opened in a tab for longer setup), and a blocked-navigation page.
- Planned: a Windows companion app (dashboard, tray, local DNS filtering, Native Messaging link to the extension). DNS changes are not enabled yet.
- The extension ID is path-derived (unpacked, no manifest `key`), and Chrome loads it through a junction at the old C: path. Data is bound to that ID.

## Capabilities and Constraints

- Network filtering through declarativeNetRequest static rulesets (EasyList, EasyPrivacy, ABPindo, List-KR, YousList) plus dynamic user rules. Static lists only update when the extension is rebuilt.
- Cosmetic hiding, popup guard, anti-adblock defuser, player ad handling, element picker.
- By default YouTube (youtube.com, youtube-nocookie.com, youtubekids.com, YouTube embeds and frames inside YouTube) gets no ad or tracker filtering, ad hiding or defuser since 0.16.1. Global switches and automatic modes do not change that. YouTube checks its own ad delivery and warns Free accounts about ad blockers when it is disturbed. Since 0.16.2 a saved YouTube site profile with Iklan and/or Tracker on applies on that YouTube domain, its embeds and frames inside it: profile block rules, static lists when both are on, ad hiding, and (Iklan only) the player-data pruner `youtube-network.js`, which the background registers through `chrome.scripting` for those domains only. The anti-adblock defuser and the anti-adblock warning sweep never run on YouTube, so YouTube's own warning stays visible. Link Guard, threat blocking, the popup guard, cookie banners and the user's own element rules still apply there.
- Link Guard rules, a local logistic-regression model (PhiUSIIL-derived), and an automatic public threat list refreshed every 12 hours.
- Essential sites (banks, wallets, payment gateways, government) are never filtered by the lists.
- The per-tab network count is readable only while the popup is open. Daily network totals would need an extra history-reading permission and are deliberately not collected.
- No HTTPS interception and no root certificate, now or in the companion.

## Brand Commitments

- Name: **blockAI** (wordmark "block" + accent "AI"). The shield and check mark come from the existing icons.
- Language: Indonesian UI copy, plain and calm, with no hype.
- Visual direction pinned by the owner on 2026-11-11: dark graphite/midnight surfaces, cyan/electric-blue identity and primary action, green for protected, amber for attention, red for threat. State colour always comes with text or an icon. Restrained glow. Glass only where it separates layers. Short, functional motion that respects reduced motion. No generic template look.

## Evidence on Hand

- Real counters: per-tab hidden elements, popups prevented, and DNR matches. A daily and weekly local history exists from 0.14.0.
- No testimonials, user counts, benchmarks or detection-rate figures exist. Do not invent them.

## Product Principles

1. Never break the essentials: banks, payments and government sites keep working.
2. Explain from evidence: every verdict shows the engine output behind it and its limits. Never claim certainty, domain age or reputation.
3. Local by default: no telemetry, and the history is local, can be turned off, and can be cleared.
4. Honest scope: DNS filters domains and the extension filters pages. Never promise every ad in every app.
5. The user's data survives changes: backups, verified restores, and undo.

## Accessibility & Inclusion

Keyboard operable, with visible focus, WCAG AA contrast, text that does not break when zoomed, and `prefers-reduced-motion` respected. State is never shown by colour alone.
