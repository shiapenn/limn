---
id: ADR-029
title: Reference Supersedes Prior Public Layout & Control Decisions (WP-19.4b)
status: accepted
date: 2026-12-15
updated: 2026-12-15
supersedes: null
area: public-reference-parity
rules:
  - id: R-029-1
    text: "Public shell, toggles, panels, as-of bar, and Ask chrome match the reference skin and motion contract; any difference must be registered in docs/design/parity-deviations.json."
    enforced_by: tests/e2e/wp19-4a-parity-harness.spec.ts
---

# ADR-029: Reference Supersedes Prior Public Layout & Control Decisions (WP-19.4b)

**Status:** Accepted  
**Date:** 2026-12-15  
**Scope:** Public portfolio shell, panels, controls, and motion (`packages/ui-public`, `apps/web/src/layouts/public-*`, `apps/web/src/pages/public/*`). Admin is untouched.

## Context

Round 7 visual review established that the canonical public experience must match the look and motion of `portfolio-default.html` (and `portfolio-spacetime.html` when an appearance pack is enabled), verified mechanically by the parity harness (`tests/parity/reference-goldens.json` and `docs/design/parity-deviations.json`). Several earlier V-numbers specified different control shapes or scroll models.

## Decision

The reference implementation is the binding source of truth for the public look and motion. Where an earlier V-number disagrees with the reference, the reference supersedes it:

1. **V127 (Ask scope control):** Superseded. The segmented pill control is replaced by two text tabs (`This entry`, `Everything`) with a straight `2px` accent underline trace (`--pub-border-indicator` + `--pub-color-accent-ref-primary`).
2. **V127 (Composer & message bubble shapes):** Superseded. The composer uses `--pub-radius-composer` (`26px`), `--pub-elevation-ref-shadow`, a `1.5px` accent focus ring, auto-grow up to `120px`, and a `40px` round accent send button. Visitor bubbles use `--pub-radius-bubble-visitor` (`20px 20px 5px 20px`) with `rise` (`450ms`), assistant replies use `--pub-radius-bubble-reply` (`6px 24px 24px 24px`) over `--pub-color-surface-mist` with `condense` (`700ms`, `8px` blur), and suggestions use `--pub-radius-bubble-suggest` (`22px 22px 22px 6px`).
3. **V101 (Page scroll model):** Superseded from `901px` up. The three-column shell is one viewport tall (`100dvh`) with an independent vertical scroller per column (`.pub-scroller`, `.pub-chat-thread`, and the timeline reel), zero border hairlines between columns, and `0px` closed column width. Per-route scroll restoration preserves the reading-position rule. Below `900px`, both panels open as `62dvh` bottom sheets (`--pub-radius-sheet`).
4. **V129 (Suggested prompts):** Stands unchanged. Suggested prompt chips exist as a component (`--pub-radius-bubble-suggest`) and render **only** from owner-authored data; the reversible sample content supplies 3 prompts so the look can be reviewed.
5. **Single As-Of bar:** Only one animated `0fr -> 1fr` As-Of bar (`--pub-size-bar-h`, `60px`) renders when viewing the past; the legacy `.as-of-banner` notice is retired so two notices never stack.

## Registered Deviations (`docs/design/parity-deviations.json`)

This ADR must list every entry in `docs/design/parity-deviations.json`. At WP-19.4b submission:

- *(None — `docs/design/parity-deviations.json` is empty; 0 unregistered diffs.)*

## Consequences

- All public CSS values (colours, organic/asymmetric radii, durations, easing, distances, blur, scale) come exclusively from `--pub-*` tokens added in WP-19.4a (`0` existing tokens renamed or removed).
- Default mode ships zero background animation, zero strand script, and zero ornament motion; interface transitions remain platform-fixed and disable cleanly under `prefers-reduced-motion: reduce`.
