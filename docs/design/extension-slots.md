# Appearance Extension Slot Registry (Generated)

> Auto-generated from `docs/design/contract/extension-slots.json` (WP-19.3a, V138). Do not edit by hand.

## Limits & Budgets

| Constraint | Value |
| --- | --- |
| Supported contract versions | `1, 2` |
| Pack root | `data/appearance/<name>/` |
| Default pack | `none` (0 bytes, 0 requests) |
| Manifest max size | 8192 bytes (8 KB) |
| Shader max size | 51200 bytes (50 KB) |
| Strand max size | 20480 bytes (20 KB) |
| Pack total max size | 262144 bytes (256 KB) |
| Resolution cap | <= 0.5 |
| Overlay clamp | 30..100 |
| Runtime loader chunk cap | <= 12288 bytes gzip (12 KB) |
| Frame-time watchdog | p95 > 24 ms over 2000 ms |
| Upload contrast floor | >= 4.5:1 (WCAG AA) |

## Slot Registry

| Slot ID | Owner | Contract Version | Allowed Types | Fallback |
| --- | --- | --- | --- | --- |
| `background-scene` | `pack` | v1 | glsl-fragment-shader | Solid --pub-color-surface-canvas (zero GPU work) |
| `timeline-strand` | `pack` | v2 | worker-offscreen-canvas-js | Platform default 1px hairline spine, dot per entry, and accent ring marker |
| `asof-mark` | `pack` | v1 | ornament-css-tokens | Platform default 8px accent dot on Time banner |
| `choice-trace` | `pack` | v1 | ornament-css-tokens | Platform default focus/active accent indicator |
| `layout-and-sheets` | `platform` | v1 | fixed | Platform layout |
| `panel-toggles-and-geometry` | `platform` | v1 | fixed | Platform panel controls |
| `timeline-titles-and-interaction` | `platform` | v1 | fixed | Platform strata list |
| `time-banner` | `platform` | v1 | fixed | Platform Time banner |
| `core-components` | `platform` | v1 | fixed | Platform components |
| `header-footer-typography` | `platform` | v1 | fixed | Platform header/footer/type |
| `travel-date-and-blur` | `platform` | v1 | fixed | Instant date navigation |
| `nothing-after-chosen-month` | `platform` | v1 | fixed | Platform temporal filter |
| `animation-run-policy` | `platform` | v1 | fixed | Motion paused (static default) |
| `wcag-contrast-and-pause` | `platform` | v1 | fixed | Reject pack upload below 4.5:1 |
