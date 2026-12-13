# Entries Toolbar & Creation Menu Brief (WP-18.14d V120)

## Problem
On `/admin/entries`:
1. At `320px`, `Import` and `New entry` sat side by side in the page header; at `1280px`, `New entry` was the only right-aligned primary CTA on any admin page.
2. Stacking State, Type, and Search vertically pushed the first list row down to `y = 565px` at `320px`.

## Options Evaluated
- **Option A (Rejected): All-icons toolbar.** Collapsing Search, State, Type, and Import into icon-only buttons violates the system's Text/Field grammar, loses visible labels, and creates low-discoverability filter controls.
- **Option B (Adopted): Owner's single primary menu + compact filter row.**
  - One primary `New entry` button with a trailing chevron-down icon (`aria-haspopup="menu"`), left-aligned under the page header (`full width` below `640px`).
  - Reuses the existing `.lp-popover-menu` (`data-c="Overlay"`, `role="menu"`): entry types from `vocabulary.json` (`Work`, `Writing`, `Build`), a divider, and `Import existing material` (`/admin/entries/import`).
  - First-run Import discoverability is covered by the Entries empty state (`Import existing material` Secondary button).
  - Filters: `>= 640px` single row `[Search (flex) | State | Type]`; `< 640px` Search full width above `[State | Type]` in two equal columns (`gap: S3`). First row top `<= 500px` at `320px`, with zero truncated option text.
  - Revisit a split button only when `>= 3` distinct creation modes exist.

## Deferred Observation (Not Changed in WP-18.14d)
- List row subtitles currently show the profile name (`Case study`, `Design project`, `Freeform`) while the Type filter uses section labels (`Work`, `Writing`, `Build`). Proposal: show the section label from `vocabulary.json` as primary meta and the profile as secondary meta in a follow-up slice.
