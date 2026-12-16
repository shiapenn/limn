# Screen Brief — Public Panels, Home, and Footer (WP-19.1c)

> **Status:** Superseded by ADR-029 & `docs/design/briefs/public-reference-components.md` (Round 8–10 reference skin: unified TimeReel without year column or "Time rail" heading, single AsOfBar, organic corner toggles, no New conversation button). Kept for historical context.
> **Authority:** Closed decisions `V87` (L release of `WP-19.1c` and `WP-18.14a`) and `V99`–`V107`.
> **Pack & Governance Mode:** Public pack (`--pub-*` tokens only) in **expressive mode**; new components are recorded here and in `docs/design/variant-ledger.json` (Rule of Two).

## Direction Reference

The image below is a synthetic direction mock for the Time rail and Ask panels (not a pixel spec, not code to copy):

![Direction mock for Time rail and Ask panels](./direction-time-rail-and-ask.png)

## Jobs To Be Done (JTBD)

1. **Time rail (left panel, 320px — V99, V101, V107):**
   - *When* a visitor wants to understand how the author's work and thinking evolved over time, *they want* an editorial vertical strata timeline with proportional temporal rhythm and year markers *so they can* jump to any historical snapshot (`?as_of=`) on the current page without filling out a date form or losing their reading context.
2. **Ask panel (right panel, 320px — V100, V101):**
   - *When* a visitor has a specific question about the current entry or the whole portfolio as of the selected date, *they want* a calm, scoped dialogue panel with optional facet filters and a visually distinct serif answer card with linked sources *so they can* verify claims or book a conversation when evidence is absent.
3. **Home (V102):**
   - *When* a visitor lands on the portfolio home page, *they want* only the author's statement, featured items, recent items, and pinned entries *so they can* immediately read the work without duplicate timeline widgets or inline ask forms cluttering the page.
4. **Footer (V103):**
   - *When* a visitor reaches the bottom of any public page, *they want* an editorial fit-text owner signature spanning the full content width on one line (wrapping cleanly to at most 2 lines for 40-character names) above centred attribution and fork notice *so the site* feels authored, legible, and free of overflow at 320/1280/1920.

## Closed Decisions Recorded

- **V87:** L releases `WP-19.1c` (public panels, Home and footer redesign + admin fix-forward) and `WP-18.14a` (Unified Entries).
- **V99:** Time rail is a vertical strata `<ol>` with proportional vertical spacing (`clamp(S3, months, 120px)`), dashed gap segments (`>= 6 months`) with 13px labels, 44px serif `tabular-nums` year gutter at content edge, section-encoded markers (Work circle, Writing diamond, Build square), serif title (max 3 lines, `text-wrap: balance`), `S1` title-to-meta gap, 2px accent viewing bar (radius 0), keyboard navigation (`Up`/`Down`/`Home`/`End`/`Enter`), and `EmptyState` when unpublished. Date input, Apply button, and horizontal strata component are deleted.
- **V100:** Ask panel uses a pill segmented scope control (`This entry | Everything`, entry pages only), `As of` row with `Change` text button opening Time rail, real `aria-pressed` multi-select facet chip buttons (`Narrow to (optional)`), 3-row no-resize 16px textarea, full-width primary `Ask` button with `aria-busy` + spinner (no extra status line), distinct surface answer card (`radius 12`, `padding S3`, serif body, linked `Sources`, `Book a conversation` on no-answer), zero uppercase micro-labels, nothing `< 13px`.
- **V101:** Full viewport height panels with inner-edge hairline only, no hairline under panel header, independent body scroll; site header gains bottom hairline only while scrolled; reading position preserved (`<= 1px` delta) on panel toggle at `>= 1024px`; `Esc` closes in LIFO order returning focus to opener; overlay (`< 1024px`) keeps scrim, focus trap, `role="dialog"` + `aria-modal`, and background scroll lock; slim inline Time banner at top of Story + accent dot on Time rail strip icon whenever `as_of` is not today.
- **V102:** Home contains only Statement, Featured, Recent, and Pinned sections; horizontal strata and Ask box removed; sentence truncation fixed.
- **V103:** Footer owner name is a progressive-enhancement fit-text signature (`>= 95%` container width for normal names at 320/1280/1920; `<= 2` lines and zero overflow for 40-character names); unofficial-fork notice centred under attribution.
- **V104–V106:** Admin review fix-forward (`Choice` `<fieldset>` reset & trailing indicator, `Connected` `StatusLine` with S3 gap, keyboard `focus-visible` text-button ring, Settings > Site hosting preset); no text `< 13px` in either public panel.
- **V107:** Spec amendment — the strata `<ol>` is itself the text-equivalent list of the Time rail, so there is no separate list-view toggle.

## Expressive-Mode Component Briefs (Public Pack)

1. **`.pub-strata-list` (Vertical Strata Ordered List):** Semantic `<ol>` encoding publication history with year gutter, continuous/dashed spine, section-shape markers, and progressive-enhancement `?as_of=` links. Tokens: `--pub-size-strata-year-gutter`, `--pub-border-indicator`, `--pub-space-stack-xs`, `--pub-space-stack-md`, `--pub-color-accent-primary`, `--pub-color-accent-tint`, `--pub-font-family-display`, `--pub-font-size-caption`.
2. **`.pub-time-banner` (Inline Time-Travel Notice):** Slim `role="status"` bar at the top of Story shown only when `as_of != today`, pairing active date copy with a `Return to now` text button. Tokens: `--pub-color-surface-paper`, `--pub-color-border-rule`, `--pub-color-accent-primary`, `--pub-space-stack-sm`, `--pub-space-stack-md`, `--pub-radius-card`.
3. **`.pub-ask-scope` & `.pub-facet-chip` (Ask Segmented Scope & Facet Toggles):** Pill segmented control (`border-radius: var(--pub-radius-pill)`) and multi-select `aria-pressed` facet filter buttons inside the Conversation panel. Tokens: `--pub-radius-pill`, `--pub-color-surface-canvas`, `--pub-color-surface-elevated`, `--pub-color-accent-primary`, `--pub-color-accent-tint`, `--pub-font-size-caption`.
