# Brief — Single As-Of Bar & Historical Revision Notice Placement (WP-19.4b)

## Problem

In Round 7, viewing a historical date (`?as_of=...`) stacked two boxed banners on top of each other: the legacy `.as-of-banner` (`"Viewing as of 2024-03-01 ... View present revision, Back to timeline"`) and the new `.pub-time-banner` (`"Viewing as it was in March 2024 ... Return to now"`).

## Proposal (Implemented in WP-19.4b)

1. **Single animated As-Of bar (`.pub-asof`):** Lives inside the content column directly above `.pub-header`. Animates `grid-template-rows: 0fr -> 1fr` over `--pub-motion-duration-500` (`500ms`) with `--pub-motion-easing-settle`. Height is `--pub-size-bar-h` (`60px`), background is the 100-degree accent wash gradient into paper, containing:
   - `8px` accent orb (`.pub-asof-orb`),
   - `"Viewing as it was in {Month Year}"` (`17px` serif `600`),
   - Optional `13px` note line (`.pub-asof-note`): `"{N} later entries aren't written yet"` when hidden future entries exist, or `"Viewing historical revision"` when an entry has a newer revision at present,
   - `"Return to now"` ink pill button (`.pub-pill`, lifts `1px` on hover, turns accent).
2. **Entry not yet written at `as_of`:** Rather than stacking a second banner, the entry page renders the reference's `"Not written yet"` in-flow state (`"{Title}" dates from {Month Year}. In {AsOf} it doesn't exist.`) with two pill actions: `"See the site as of {AsOf}"` and `"Return to now and read it"`.
3. **Later thinking / revisits:** Rendered inline as the reference's organic `.pub-later` notice block (`--pub-radius-notice`, `--pub-color-accent-wash`) linking directly to the superseding or revised entry.
