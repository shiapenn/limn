# Spacetime Reference Audit (WP-19.1e, V131)

- **Work Package:** WP-19.1e (V131 — reference audit, not copy)
- **Source Audited:** Spacetime reference stylesheet (`styles.css`, 346 lines) and bundled font files
- **L7 Allowlist Impact:** 0 new entries (must not grow)

## 1. Font Audit vs 70 KB Public Budget

| Asset | Reference Size | Platform Shipped (`packages/ui-core/assets/fonts/`) | Disposition |
| --- | --- | --- | --- |
| `atkinson-hyperlegible-next-latin.woff2` | 33,996 B (33.2 KB) | 34,024 B (33.2 KB) | Already shipped — keep platform file |
| `literata-latin.woff2` | 110,080 B (107.5 KB, variable 200–900) | 39,260 B (38.3 KB, subsetted) | **Not adopted** — reference variable file exceeds 70 KB budget by >2x; keep platform subset (73.3 KB total raw) |

Zero new font files added. Zero new font licences required.

## 2. Complete Declaration Mapping (`styles.css`)

| Reference Selector / Custom Property | Reference Value | Disposition | Platform Target / Reason |
| --- | --- | --- | --- |
| `@font-face` (`atkinson-hyperlegible-next`, `literata`) | `200 800` / `200 900` woff2 | Existing token + platform font | Platform ships subsetted Latin woff2 in `packages/ui-core/assets/fonts/` |
| `--base` | `#f7f7fa` / `#0a0a13` | Existing token | `--pub-color-surface-paper` |
| `--paper` | `#fdfdfe` / `#0f0f1b` | Existing token | `--pub-color-surface-canvas` |
| `--ink` | `#15172a` / `#ecebf5` | Existing token | `--pub-color-text-primary` |
| `--soft` | `#555970` / `#b1b0c6` | Existing token | `--pub-color-text-secondary` |
| `--faint` | `#9ea1b5` / `#6f6e88` | **Not adopted for body text** | `--pub-color-text-muted` reserved for placeholder/disabled only (contrast < 4.5:1 on body) |
| `--line` | `rgb(21 23 42 / .1)` | Existing token | `--pub-color-border-rule` |
| `--accent` / `--accent-ink` | `#3548c8` / `#fff` | Existing token | `--pub-color-accent-primary` / `--pub-color-text-on-accent` |
| `--wash` | `rgb(53 72 200 / .08)` | Existing token | `--pub-color-accent-tint` |
| `--mist` | `rgb(255 255 255 / .66)` | Deferred to WP-19.3a/b | Translucent overlay token (`surface-translucent`) specified in WP-19.3a appearance pack contract; solid default (`--pub-color-surface-message-system`) in v1 |
| `--shadow` | `0 10px 40px -18px ...` | Existing token | `--pub-elevation-raised` (elevation 2) |
| `--serif` / `--sans` | `literata` / `atkinson` | Existing token | `--pub-font-family-prose` / `--pub-font-family-ui` |
| `--ease` | `cubic-bezier(.2, .75, .15, 1)` | Existing token | `--pub-motion-easing-standard` / `--pub-motion-easing-out` |
| `--rail-w`, `--ask-w`, `--side-w: 340px` | `340px` | **Not adopted (340px)** | Closed at `320px` (`--pub-size-rail-open` / `--pub-size-panel-open`) |
| `--head-h: 68px`, `--bar-h: 60px` | `68px` / `60px` | Platform-fixed component CSS | `.pub-header` and `.pub-time-banner` geometry owned by platform shell |
| `--overlay-page`, `--overlay-travelling`, `--overlay-side` | `100%` | Deferred to WP-19.3a/b | Appearance extension contract CSS variables (`30–100%` clamped in WP-19.3a) |
| `html, body { height: 100%; overflow: hidden; }` | Scroll-locked body | **Not adopted** | Violates V101 reading-position rule; the document page scrolls naturally |
| `#field` (`position: fixed; inset: 0;`) | Fullscreen shader canvas | Deferred to WP-19.3a/b | Optional appearance pack slot (`background-scene`), zero bytes on default `none` |
| `.app` (3-column grid `100dvh`) | Fixed viewport grid | Platform-fixed component CSS | `.pub-frame` sticky side rails with document scroll |
| `.blob-btn` (`border-radius: 46% 54% ...`) | Organic morphing hover | **Not adopted in v1** | Requires explicit ledger entry + organic radius tokens; platform keeps plain `.pub-icon-btn` in default no-motion mode |
| `.rail`, `.rail-body`, `.rail-head`, `.track`, `.nodes`, `.node` | Timeline rail layout & nodes | Platform-fixed component CSS | `.pub-time-rail` + `strata-timeline-rail` (V99) |
| `.strand`, `.handle` | Canvas strand painter | Deferred to WP-19.3a/b | Optional `timeline-strand` slot (v2 Worker + OffscreenCanvas in WP-19.3a) |
| `.node.future { filter: blur(.7px) }` | Future entry dimming | Platform-fixed component CSS | Platform owns "nothing after the chosen month" rule |
| `.asof`, `.asof-inner`, `.asof-orb`, `.pill` | Past-view time banner | Platform-fixed component CSS | `.pub-time-banner` with `--pub-color-accent-tint` wash and Return to now action |
| `.site-head`, `.owner`, `.site-head nav`, `@container content (max-width: 579px)` | Responsive header & menu | Platform-fixed component CSS | `.pub-header` + `MenuSheet` (V96–V97) |
| `.travelling .scroller`, `.warp`, `.warp-years` | Blur + tabular-nums travel overlay | Platform-fixed component CSS | Platform owns travel date + blur when appearance pack animates |
| `.site-foot`, `.foot-row`, `.wordmark`, `.credit` | Footer + monumental wordmark | Existing token + platform CSS | `.pub-footer` + `--pub-font-size-footer-monument` |
| `h1`, `.lede`, `.prose`, `.entries`, `.facts`, `.later` | Editorial typography & layout | Existing token + platform CSS | Fluid type tokens (`--pub-font-size-*`, `--pub-size-reading-measure: 68ch`) |
| `.ask`, `.ask-body`, `.ask-head`, `.scope` | Ask side panel + scope switch | Platform-fixed component CSS | `.pub-ask-panel` + `.pub-ask-scope` (V127) |
| `.thread` (`flex: 1; overflow-y: auto; > :first-child { margin-top: auto }`) | Scrollable bottom-anchored chat | New component (`ChatThread`) | `.pub-chat-thread` using `--pub-space-thread-gap` (12px) |
| `.suggest` | Suggested prompt buttons | **Not adopted** | Explicitly forbidden by V129 (welcome copy from strings only; no suggested prompts) |
| `.q` (right, `max-width: 88%`, `border-radius: 20px 20px 5px 20px`) | Visitor message bubble | New component (`ChatMessage`) | `.pub-chat-msg-visitor`: right-aligned, `max-width: 85%`, `--pub-color-surface-message-visitor`, `--pub-radius-panel-card` (12px) |
| `.a`, `.a > p`, `.a .when`, `.cite` | System reply bubble + citations | New component (`ChatMessage`) | `.pub-chat-msg-system`: left-aligned, `--pub-color-surface-message-system`, `--pub-font-family-prose`, `--pub-radius-panel-card` (12px), `"Sources"` list inside |
| `.narrow`, `.narrow button` (pill buttons, `12.5px`) | Facet narrowing pills | **Not adopted** | Violates V126 (no pills for metadata, nothing `< 13px`). Replaced by `"Narrow"` Text button + checkbox Choice popover + active echo line |
| `.composer` (`border-radius: 26px`, `max-height: 120px`) | Pill composer | New component (`Composer`) | `.pub-composer`: `--pub-radius-panel-card` (12px, shape ladder), `--pub-size-composer-max-height` (144px / 6 rows), `field-sizing: content` + JS fallback, trailing 44px Send icon button |
| `.fine` (`12px`) | Micro-caption | **Not adopted** | Below 13px floor (V126); retired |
| `@media (max-width: 900px)` bottom sheets | `62dvh` bottom sheet | Platform-fixed component CSS | Platform `< 1024px` overlay sheets (`--pub-size-panel-open`) |
| `@media (prefers-reduced-motion: reduce)` | Disable animation/transition | Existing platform rule | Enforced globally across `packages/ui-public` |

## 3. Summary

- **Adopted via existing tokens:** 15 token groups (surfaces, ink, borders, accent, elevation, fonts, motion).
- **Added via contract tokens (`packages/design-tokens/packs/public.json`):** `--pub-color-surface-message-visitor`, `--pub-color-surface-message-system`, `--pub-size-composer-max-height`, `--pub-space-thread-gap`.
- **Not adopted:** `overflow: hidden` on `html, body`, `--faint` for body text, `340px` panel width, `12px`/`12.5px` micro-text, pill narrowing buttons, suggested prompts, organic blob hover in default mode, 110 KB variable Literata font, hard-coded hex/px values.
- **Deferred to WP-19.3a/b:** Shader canvas `#field`, canvas `.strand`, translucent `--overlay-*` / `--mist` tokens.
