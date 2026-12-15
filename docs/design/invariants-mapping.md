---
doc_id: L068
doc_class: L
title: Design Invariants & K-Check Mapping
status: active
owner: Engineering
created: 2026-12-01
updated: 2026-12-02
---

# Design Invariants & K-Check Mapping

## Purpose

WP-19.0 (V34 / V36) replaces piecemeal per-WP checks with six generic invariants (`I1`–`I6`) enforced across every manifest state (admin and public) from the machine-readable design contract in `docs/design/contract/*.json`. No historical K-check is retired without an explicit mapping below.

## Generic Invariants (`tests/e2e/wp19-0-invariants.spec.ts`)

| Invariant | Scope | Contract Source | What It Enforces |
| --- | --- | --- | --- |
| **I1** | Admin + Public | `contract/relations.json` | Closed-world vertical adjacency (`S1`–`S5`), zero negative overlaps, public intake allowlist (`<= 10`) |
| **I2** | Admin + Public | `contract/buttons.json`, `contract/breakpoints.json` | Horizontal ink edges (including `.lp-btn-text`, `.lp-btn-text-danger`, and `.lp-icon-btn`), public intake allowlist (`<= 10`) |
| **I3** | Admin | `contract/components.json`, `docs/design/components.json` | Registered `data-c` primitives only; valid variants, levels, and slots; no raw `lp-*` controls |
| **I4** | Admin | `contract/vocabulary.json` | Closed `StatusLabel` vocabulary from one source; zero static identical statuses across `>= 3` sibling items |
| **I5** | Admin | `contract/feedback.json` | ADR-025 feedback placement: inline field/file errors, no tall Notice inside media dialog, `aria-busy` without `disabled` |
| **I6** | Admin | `contract/vocabulary.json`, `contract/components.json` | Content census: canonical action verbs, forbidden generic verb rejection (`Submit`, `OK`, `Proceed`, `Erase`) |
| **I7** | Admin | `tests/e2e/wp18-12-admin-carryover.spec.ts` | Delivered in WP-18.12 (`K68`–`K74` admin carry-over invariants) |
| **I8** | Admin | `tests/e2e/wp18-12-admin-carryover.spec.ts` | Delivered in WP-18.12 (`K68`–`K74` admin carry-over invariants) |
| **I9** | Admin | `tests/e2e/wp18-12-admin-carryover.spec.ts` | Delivered in WP-18.12 (`K68`–`K74` admin carry-over invariants) |
| **I10** | Admin + Public | `tests/e2e/wp18-13c-ratchets.spec.ts`, `docs/design/i10-dead-controls-baseline.json` | No dead controls: click every enabled control in every manifest state, require observable effect; permanently disabled controls forbidden (ratchet mode in `WP-18.13c`) |
| **I11** | Admin + Public | `scripts/verify-no-form-literals`, `docs/design/i11-literals-baseline.json` | No literals injected as form values or data in page/pattern modules (ratchet mode in `WP-18.13c`) |
| **I12** | Admin + Public | `docs/design/contract/tokens*.json`, `tests/e2e/wp18-13d-design-carryover.spec.ts` | Overlay / dialog z-ladder (`V72`, `K95`): all fixed/sticky/absolute layers use ladder tokens, no shared overlay values, every focusable control in open overlays passes `elementFromPoint` |
| **I13** | Admin + Public | `tests/e2e/wp18-13d-design-carryover.spec.ts` (`K98`), `WP-19.1b` | Stacked status left edge == title left edge across all review cards (`V81`, `K98`); extended in `WP-19.1b` for public frame panel geometry |
| **I14** | Admin | `tests/e2e/wp18-14d-admin-journeys.spec.ts` (`K159`) | Ink containment (`V124`): every text node's painted `Range.getClientRects()` lies inside its nearest Item/Container content box (`+/-1px`) at `320`/`1280`/`1920` (does not cover images/canvas) |

## Complete K-Check to Invariant Mapping

| Historical Checks | Origin WP | Mapped To | Disposition |
| --- | --- | --- | --- |
| `K1`–`K12` | WP-17.9 / WP-17.12 | `I3`, `I4`, `I6` + `scripts/verify-ui-guards` | Superseded by `I3`/`I4`/`I6` + static guards; kept active until WP-19.1 cleanup |
| `K13`–`K21` | WP-17.13 / WP-17.14 | `I1`, `I3`, `scripts/design-audit` (`L0`–`L7`) | Covered by `I1` + `design:audit` |
| `K22`–`K27` | WP-17.14 / WP-17.15 | `I1` (closed-world vertical relations) | Covered by `I1` (`wp17-14-closed-world-audit.spec.ts` remains as detailed pair-table verifier) |
| `K28`–`K36` | WP-17.15 / WP-17.16 | `I2`, `I3`, `HA1`–`HA5` | Covered by `I2` + `I3` |
| `K37`–`K43` | WP-18.4–WP-18.9 | Journey specs (`wp18-4`..`wp18-9`) + `I5` | Behavioural journeys kept; layout/feedback covered by `I1`/`I5` |
| `K44`–`K54` | WP-18.10 | `I1`, `I2`, `I3`, `I5`, `V35` baselines | Covered by `I1`/`I2`/`I3`/`I5` + pixel baselines |
| `K55` (Centred dialog, inline file error, height delta) | WP-18.11 (V17) | `I1`, `I5`, `V35` baselines | Covered by `I1`/`I5` + `wp18-11-corrective-audit.spec.ts` |
| `K56` (Media edit preview, Replace, Remove from entry) | WP-18.11 (V18) | `I3`, `I5`, `V35` baselines | Covered by `I3`/`I5` + journey |
| `K57` (Decorative Choice trailing indicator, disabled Alt) | WP-18.11 (V19) | `I2`, `I3`, `V35` baselines | Covered by `I2`/`I3` |
| `K58` (Busy button `aria-busy`, no `disabled`, spinner) | WP-18.11 (V20) | `I5` | Covered by `I5` |
| `K59` (Toolbar Columns button, distinct source glyph, tooltips) | WP-18.11 (V21) | `I2`, `I3` | Covered by `I2`/`I3` |
| `K60` (BackLink top-only, import-done StatusLine) | WP-18.11 (V22) | `I1`, `I5` | Covered by `I1`/`I5` |
| `K61` (Text-button ink-edge alignment `HA5`) | WP-18.11 (V28) | `I2` | Covered by `I2` |
| `K62` (No static identical statuses, derived Visibility/Structure) | WP-18.11 (V25–V27) | `I4` | Covered by `I4` |
| `K63` (Storage/Media split, `formatBytes`, Unused Delete only) | WP-18.11 (V24) | `I3`, `I4`, `V35` baselines | Covered by `I3`/`I4` + `wp18-9-storage.spec.ts` |
| `K64` (Import review confidence, collapsible Edit details, spacing) | WP-18.11 (V27) | `I1`, `I4`, `V35` baselines | Covered by `I1`/`I4` |
| `K65` (V29 irreversible `text-danger` + `data-consequence`) | WP-18.11 (V29) | `I3`, `contract/buttons.json` | Covered by `I3` |
| `K66` (Feedback placement: quick-log-error & import-file-errors) | WP-18.11 (V23) | `I5` | Covered by `I5` |
| `K67` (Public video decoded frame, no spinner) | WP-18.11 (V30) | `V35` baselines + `wp18-4-editor-media.spec.ts` | Covered by `V35` pixel baseline |
| `K68`–`K74` (Admin carry-over & Linux pixel baseline checks) | WP-18.12 (V37–V47) | `I7`–`I9` + `wp18-12-admin-carryover.spec.ts` | Delivered in WP-18.12 |
| `K75`–`K82` (Postgres settings, encrypted provider keys, CSRF hydration, origin resolver, owner name) | WP-18.13b | `wp18-13b-foundations.conformance.test.ts` | Delivered in WP-18.13b (`A200`) |
| `K83`–`K89` (Reverse-order isolation canary, `[RAW-CSRF]`, owner-name all public routes, backlog script, flaky gate, real Postgres restart & session-cookie journeys, production `SECRETS_MASTER_KEY` & `"Key invalid"`) | WP-18.13c | `wp18-13c-hygiene.conformance.test.ts`, `wp18-13c-journeys.spec.ts`, `I10`–`I11` | Delivered in WP-18.13c (hygiene & ratchets) |
| `K90`–`K100` (Choice `:has(:checked)`, spec defaults, Toast V65/V88, text-button hit-box V66, z-ladder V72/`I12`, media error below field, empty-state CTA, stacked status `I13`, Decorative scroll at 320x568, harness dark!=light & 0 duplicates & `view=article`) | WP-18.13d | `wp18-13d-design-carryover.spec.ts`, `I12`–`I13` | Planned: WP-18.13d design-system carry-over |
| `K101`–`K125` | WP-18.13e / WP-19.1b | `wp18-13e-*.spec.ts`, `wp19-1b-public-frame.spec.ts` | Delivered in WP-18.13e (`A203`) & WP-19.1b (`A204`) |
| `K126`–`K137` | WP-19.1c | `wp19-1c-admin-fix.spec.ts`, `wp19-1c-public-redesign.spec.ts`, `I1`/`I2`/`I7`/`I7b`/`I12` | Delivered in WP-19.1c (public panels, Home, footer redesign + admin fix-forward) |
| `K138`–`K144` | WP-18.14a | `wp18-14a-unified-entries.spec.ts`, `packages/db/src/postgres.test.ts` (`K139`), `I1`/`I7b`/`I11` | Delivered in WP-18.14a (Unified Entries: Build type, `build_meta`, migration `0007`, Ventures retired) |
| `K145`–`K146` | WP-19.1d | `scripts/docs-check`, `scripts/changed-states`, `tests/e2e/census-helpers.ts`, `tests/e2e/baselines-linux.spec.ts` | Delivered in WP-19.1d (CI repair: `rules.md` drift gate, V110 census ink-edge/consequence alignment, V111 wall-clock date normalization, V112 full-census scope gate) |
| `K147`–`K160` | WP-18.14d | `wp18-14d-admin-journeys.spec.ts`, `wp18-14d-admin-journeys.conformance.test.ts`, `I14` | Delivered in WP-18.14d (Admin journeys: Setup V113–V115, Editor V116–V119, Entries menu V120, Import/Navigation/JTBD/Contradictions/I14 V121–V124) |
| `K161`+ | WP-19.1f..WP-21.0 | *planned (`WP-19.1f`..`WP-21.0`)* | Planned: Ask hardening, Public Ask/empties, Appearance spec, Limn rename |

## Legacy WP-16 / WP-15 Assertion Disposition (WP-19.1d V110)

| Legacy Assertion | Spec / Helper | Disposition | Rationale / Superseding Rule |
| --- | --- | --- | --- |
| `edge-padding-violation` on bleeding `.lp-btn-text` box (`left=8`) | `tests/e2e/wp16-g-census.spec.ts` (`checkPageContentEdgePadding`) | Superseded by `I2` / `V66` | Kept active for ink edges (`r.left + min(paddingLeft, 8)`); V66 text buttons intentionally bleed outward by `S2` (`8px`) so ink lands on the content edge |
| `perRoleSignatures` console print (`section-title 16/600`, `caption 12/400`) | `tests/e2e/wp16-g-census.spec.ts` | Retired | Contradicted the current type scale table (`section-title` / `caption` roles updated in ADR-024); print removed |
| `c1-containment` on `[data-c="ActionBar"]` child `.lp-btn-text` | `tests/e2e/wp16-h-census.spec.ts` (`checkContainmentAndOverlap`) | Superseded by `I2` / `V66` | Kept active; `ActionBar` allows declared text-button bleed (`<= S2 = 8px`) and rejects any overflow beyond it |
| `l1-item-single-must-be-secondary` on `"Revoke"` | `tests/e2e/wp16-l-census.spec.ts` (`checkItemButtonGrammarL1`) | Superseded by consequence rule (`V29`) / `I3` | Kept active; single irreversible item actions use `Text-danger` (`lp-btn-text lp-btn-text-danger`) + confirmation dialog |
| `l2-plain-button-edge` & `l2-plain-page-multiple-edges` on `.lp-btn-text` box (`296` vs `304`) | `tests/e2e/wp16-l-census.spec.ts` (`checkListVariantsAndTextEdgesL2`) | Superseded by `I2` / `V66` | Kept active using ink left edge (`br.left + min(paddingLeft, 8)`) so bleeding text buttons align with column ink edge |
| `WP-15.7 UX-85/86 D-FEEDBACK: zero toast/top-banner in DOM` | `tests/e2e/wp15-7-editor-reference-page.spec.ts` | Rewritten in WP-18.14d (`V116`) | Rewritten to enforce V65/V88 Toast with Undo on Save/Publish/Delete and zero inline `#ref-status-line` at top-left |

## Public Intake Allowlist (`docs/design/contract/public-intake-allowlist.json`)

Five measured public `I1`/`I2` items from WP-18.10 A.10 are explicitly allowlisted (cap: `<= 10`) as the WP-19.1 intake and intentionally untouched in WP-19.0:

1. `pub-i1-heading-to-content-tight`: heading-to-content gap below `S1` floor on public pages.
2. `pub-i2-meta-indent-offset`: public metadata ink left offset relative to container content edge.
3. `pub-i2-right-rail-short`: public right rail ends short of container right edge at desktop width.
4. `pub-i2-nav-edge-inset`: public top navigation uses expressive container inset outside admin grid.
5. `pub-i1-media-caption-rhythm`: public media/embed blocks use expressive spacing tokens pending WP-19.1 public relations table.
