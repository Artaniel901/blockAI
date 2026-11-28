---
name: blockAI
description: Local, explainable browser protection; layered status at a glance
colors:
  midnight-ground: "#0a0e14"
  graphite-surface: "#10161f"
  graphite-raised: "#161e2a"
  graphite-control: "#1d2735"
  inset-well: "#0d121a"
  hairline: "#243142"
  hairline-strong: "#33445c"
  ink: "#e6edf5"
  ink-secondary: "#a9b6c6"
  ink-tertiary: "#8292a6"
  signal-cyan: "#38d6f5"
  signal-cyan-bright: "#7ee6fa"
  cyan-ink: "#03171d"
  protected-green: "#3ddc97"
  attention-amber: "#f5b544"
  threat-red: "#ff7272"
  off-slate: "#7c8a9c"
typography:
  heading:
    fontFamily: "Bahnschrift, Segoe UI Variable Display, Segoe UI, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  numeral:
    fontFamily: "Bahnschrift, Segoe UI Variable Display, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.1
  body:
    fontFamily: "Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Segoe UI Variable Text, Segoe UI, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.3
  data-mono:
    fontFamily: "Cascadia Mono, Consolas, ui-monospace, monospace"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.3
rounded:
  control: "6px"
  container: "10px"
  panel: "14px"
  chamfer: "9px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  2xl: "32px"
  3xl: "40px"
components:
  button-primary:
    backgroundColor: "{colors.signal-cyan}"
    textColor: "{colors.cyan-ink}"
    rounded: "{rounded.control}"
    height: "34px"
  button-primary-hover:
    backgroundColor: "{colors.signal-cyan-bright}"
    textColor: "{colors.cyan-ink}"
  button-secondary:
    backgroundColor: "{colors.graphite-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "34px"
  status-plate:
    backgroundColor: "{colors.graphite-surface}"
    rounded: "{rounded.chamfer}"
    padding: "16px"
  layer-segment-on:
    backgroundColor: "{colors.signal-cyan}"
    height: "6px"
  layer-segment-off:
    backgroundColor: "{colors.graphite-control}"
    height: "6px"
  data-table-header:
    backgroundColor: "{colors.graphite-raised}"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.label}"
---

# Design System: blockAI

Source of truth: `pages/tokens.css` (values) and `pages/ui.css` (components). Icons: `pages/icons.svg`. The Windows Companion prototype (`workspace/blockai-companion/prototype`) links the same two CSS files.

## Overview

blockAI shows protection as **layers that are on, off, partial or alarmed**, with the reason one click away. It is an Operate surface: standard controls, dense where needed, calm by default. The identity lives in three details: the chamfered status plate, the layer rail, and cyan used only for identity, focus and the primary action. It does not use a big glowing shield with hero metrics, neon on every element, or identical toggle cards.

## Colors

### Primary
- **Signal cyan** `#38d6f5` marks identity (the "AI" in the wordmark and the mark), the focus ring, the primary button, and lit layer segments. Never use it for body text blocks or decoration.

### Neutral
- Midnight ground `#0a0e14`, then graphite surface `#10161f`, raised `#161e2a`, and control `#1d2735`. Each step is a real layer: page, panel, header or hover, control.
- Ink `#e6edf5`, secondary `#a9b6c6` (≥7.3:1 on every surface), tertiary `#8292a6` (≥4.7:1).

### State
- Protected green, attention amber, threat red, and off slate. **State colour never stands alone:** it always comes with an icon and words (badge text, heading, or the visible state word on rail segments).

### Named Rules
- **One accent job.** Cyan means "this is blockAI" or "act here". If cyan appears elsewhere, it is a bug.
- **Partial is striped.** Amber diagonal stripes on a rail segment mean partly working (for example ads on and trackers off, or DNS overridden). Never use the stripes as decoration.

## Typography

- **Bahnschrift** for headings and numerals (tabular). It is DIN-like and precise, and ships with Windows. It falls back to Segoe UI Variable Display.
- **Segoe UI Variable Text** for all body and controls.
- **Cascadia Mono** only for domains, times, IDs and code.
- Popup scale: title 20, body 12–13, labels 11–12. Options: page title 26, section 20, body 13–14. Sentence case everywhere. No eyebrow kickers and no tracked all-caps labels.

## Layout

- Popup 380 px wide with a 600 px ceiling. Header 48, scrollable main, and a fixed footer scope bar for "all sites". Site-level actions sit in the body and global actions in the footer, so the two scopes never look alike.
- Options page: 232 px sticky side navigation and content up to 1040 px. Below 760 px the navigation becomes a horizontal scroller.
- Companion: 224 px navigation that collapses to a 64 px icon rail below 1100 px. A sticky top bar with a light blur, then content up to 1280 px.
- Dense information goes in tables. Panels only group related controls.

## Elevation & Depth

- Depth comes from surface steps and hairlines first. Shadows always have an offset and a soft blur (`--e-1`, `--e-2`), never a zero-offset halo.
- Glow is allowed only on lit rail segments (offset, soft) and the focus ring.

## Shapes

- Controls 6 px, containers 10 px, panels 14 px.
- **Chamfer 9 px** (45° cut, top-left and bottom-right) on the status plate. Rail segments end in a 5 px slant. These two are the only geometric motifs.

## Components

### Buttons
Primary (cyan fill, dark ink), secondary (raised graphite with a strong hairline), quiet (text only), and danger (red hairline and text). Every button has an icon from `icons.svg` plus a label, or an aria-label when it is icon-only. Disabled buttons are 45 % opacity with no motion.

### Status plate (signature)
A chamfered plate with the state icon, title, one-line summary, and the domain in mono. The domain is cut in the middle so the registrable part stays visible. The border tint follows the state.

### Layer rail (signature)
A grid of segments, one per protection layer. There is one shared layer list:
- **Popup (this tab), 5 layers:** Jaringan (ads plus trackers, striped when only one is on), Elemen, Popup, Tautan (Link Guard), ML.
- **Options (global), 6 layers:** the same five plus Ancaman (the public threat list, global only).
- **Companion, 4 components:** Layanan, DNS sistem, Ekstensi Chrome, Daftar filter. These are system components, not browser layers.

Each segment has a label, a **visible state word** under it (`.st`: aktif, mati, sebagian, risiko, or a specific reason such as "iklan saja", "dijeda", "tidak ada" on internal pages, "tertunda"), and a title tooltip. The word carries the state for sighted users, so state never depends on colour alone. State values are on, off, warn (striped) and bad.

### Global pause
Pausing all sites is an attention state, not a neutral one. The plate turns amber with the shield-off icon, and the footer scope bar is tinted amber. Pausing takes two clicks within 4 s: the first click arms the button (amber, "Klik lagi: jeda semua") and explains the scope in words.

### Evidence list
A source chip (Aturan Link Guard, Model ML lokal, Daftar ancaman Anda, …) followed by the engine's own sentence. It always ends with the limits note. It never claims domain age, reputation or certainty.

### Inputs / Fields
Inset well background with a strong hairline, a cyan border and a soft ring on focus. Every checkbox renders as a switch.

### Tables
Sticky header on raised graphite. Numbers right-aligned in tabular Bahnschrift, domains in mono. The empty state is a sentence that explains what will appear.

## Do's and Don'ts

- Do derive every number from stored data, define it next to the number, and label sample data as sample.
- Do let motion only mark state changes (120–320 ms ease-out). All durations become 0 under `prefers-reduced-motion`.
- Don't use gradients for fills, glass as decoration, unicode glyphs as icons, coloured side stripes thicker than 1 px, or animations that keep running.
- Don't make window transparency against the desktop a requirement. Component layering is enough.

## Home and check pages (0.16.0)

Source: `pages/home.css` (popup home and `pages/check.html`), strings in `data/i18n.js` (16 languages).

- **Home is for people who do not want a dashboard.** One column: the status plate in words, three big tiles (YouTube, Buka internet, Cek file atau link), then one panel with the Security and App guard rows. Technical detail sits behind a "Show details" button in a fixed footer next to the language chooser. Body text is 15 px or larger, titles 19 to 22 px, tap targets 44 px or more.
- Tiles are plain links (they work without scripts, open in a new tab). Cyan is used only for the tile icons and focus, as "act here".
- Rows and verdicts always carry an icon and words: check for fine, alert for attention or danger. Verdicts read Aman, Perlu dicek, Berbahaya (or the Android wording in other languages).
- The Companion rows show a short install hint when the Companion is absent, and a "please update" line when it is too old. They never show a guessed score.
- Language: the chooser lists each language by its own name. Wording is reused from the Android app's `res/values*` where the meaning matches (`tools/build-i18n.cjs`).
