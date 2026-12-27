# P006 — Round 10 Work Packages and Execution Plan

**Baseline HEAD:** `36cac3e` (2026-12-27)  
**Governing documents:** `docs/spec/The_Limn_Open_Source_Spec.md`, `docs/audits/2026-12-20-ux-specification-audit/report.md` (`L082`), `docs/audits/2026-12-20-ux-specification-audit/decisions.md`, `docs/templates/G005-orchestrator-mission-prompt.md` (`G005`), and `docs/plans/P004-ux-remediation-work-packages.md` (`P004`).

---

## 1. Reconciled Baseline & Register Counts

Direct programmatic count of top-level entries in `docs/audits/register.yml` at `36cac3e` (correcting the external baseline note, which accidentally summed nested `history:` status lines):

| Status | Count | By Severity |
| --- | ---: | --- |
| `fixed` | 268 | P0: 47, P1: 162, P2: 56, P3: 3 |
| `partial` | 40 | P0: 2 (`20261106-UX-27`, `20261106-UX-43`), P1: 28, P2: 10 |
| `open` | 32 | P0: 0, P1: 17, P2: 15 |
| `deferred` | 1 | P1: 1 (`20261106-UX-40`) |
| **Total** | **341** | |

### Release-Target Conflict (Owner Decision Required)
`docs/release-notes-v0.1.0-draft.md` prepares a **`v0.1.0`** tag, while `P004` / `backlog.yml` (`WP-20.7`) target **`v0.2.0`** and Spec §20 defines `v0.2` as structure + evaluation harness + advisory tiers. No release tag is created in Round 10; the owner must decide the target version before `WP-20.7`.

### Gate G17 Note
`docs/plans/gates.json` still lists 0 `requiredPassingTests` for `WP-17`. Per G005 §3.5, `gates.json` is NOT edited to close G17 until its tests are explicitly verified and recorded through the repo's receipt/handover process.

---

## 2. Binding Owner Decisions Summary

- **D1 (`Pages` → `About` + Home nav move):** Rename `/admin/pages` to `About` ("Edit the About page.") with `Content` (`About`, `Now`, `Uses` fields + one `Save` + specified helper texts) and `Revision history` (time-sorted, marks `Current`, delete non-current). Wire public `/about` to render non-empty fields; remove `/now` and `/uses` (`V60`). Move `Home` (`/admin/settings/home`) to `Write` directly above `About` and rename `"Featured items count"` → `"Featured entries count"`. Retain `WP-18.14b` 6-tab site-page config with zero duplicate field editing (see `decisions.md` `DEC-R10-01`).
- **D2 (`Import` is files only):** Remove paste box; never split on Markdown `---`. Multi-file drag-and-drop & picker (1 file = 1 entry). Rename Step 2 to `Settings` applying Entry Settings fields in batch (drop `"items"`, `Include`, `Leave out`, `Change type`). Entries `New entry` dropdown has exactly `Add` and `Import` (remove type pre-selection, standalone `Import existing material` button, standalone Import nav item; fix divider; sort by most recently edited).
- **D3 (`Structure` extensible & schema-safe):** 6 built-in profiles (+ `build`) keep immutable schema contracts (`minimum_for_L2`), non-deletable, display label/description overridable. `/admin/structure` gains interactive **Entry types** (custom types inherit `base_profile` + public section, deletable if unused) and **Categories & tags** (defaults `Topic`, `Role`, `Technology`, `Domain`; ≥ 1 group required; stored as data and read by Entry Settings). Short design note written in `docs/plans/` first.
- **D4 (Planning first):** Phase 0 baseline, ledger, and plan PR (`round10/plan`) precede any code changes.

---

## 3. Execution Waves & Work Packages

Every PR targets `main` (or the stated base branch only where stacked), stays within its owned file lane, runs `pnpm verify` + targeted Playwright under `/tmp/limn-heavy.lock`, and undergoes independent Verifier review.

### Wave 1 — Restore Green Baseline & Parallel Foundations (Low Conflict)

#### `R10-00b` — Restore Green Baseline (First Code Work Item per `G005` §3.1)
- **Branch:** `round10/r10-00b-restore-green-baseline`
- **Dependencies:** `round10/plan`
- **Owned files:**
  - `scripts/hardcode-check` (ignore ephemeral `.tmp-*` test directories or tolerate `ENOENT` on transient files during directory walk so parallel Vitest backup tests never race)
  - `apps/web/src/pages/admin/inbox.ts` (fix empty-state `SectionHeader[title] -> Text[empty]` gap: 16px S3 instead of 8px)
  - `tests/e2e/wp17-12-hierarchy-workflow-census.spec.ts`, `tests/e2e/wp17-14-closed-world-audit.spec.ts`, `tests/e2e/wp16-r-style-census.spec.ts`, `tests/e2e/wp19-1b-public-frame.spec.ts` (or underlying root causes in `apps/web/src/pages/public/entry.ts` / `packages/ui-admin/` only where proven broken; never weaken or skip assertions)
- **Scope & Acceptance Criteria:**
  1. `pnpm test` (`@limn/api#test`) passes with 0 `ENOENT` failures in `hardcode-check.conformance.test.ts` across repeated parallel runs.
  2. All 4 baseline E2E failures documented in `baseline.md` are diagnosed to root cause and pass both standalone and when run sequentially with prior specs:
     - `wp16-r-style-census.spec.ts` (`invalidControlHeights === 0`)
     - `wp17-12-hierarchy-workflow-census.spec.ts` (`K11`)
     - `wp17-14-closed-world-audit.spec.ts` (`K22 & K27` including empty inbox 16px S3 gap)
     - `wp19-1b-public-frame.spec.ts` (`K125` `pub-work-entry-structured@320` distinct from `pub-work-entry@320`)
  3. Zero assertions weakened, skipped, or deleted.
- **Verification commands:** `pnpm verify && pnpm exec playwright test tests/e2e/wp16-r-style-census.spec.ts tests/e2e/wp17-12-hierarchy-workflow-census.spec.ts tests/e2e/wp17-14-closed-world-audit.spec.ts tests/e2e/wp19-1b-public-frame.spec.ts`

#### `R10-01` — Global Toast Unification & Settings Feedback Cleanup
- **Branch:** `round10/r10-01-toast-unification`
- **Dependencies:** `round10/plan`
- **Owned files:**
  - `apps/web/src/client/admin/toast.ts`, `apps/web/src/components/feedback.ts`, `apps/web/src/layouts/admin-shell.ts` (expose global `window.lpShowToast` helper only; do NOT edit launcher destinations)
  - `apps/web/src/pages/admin/settings-script.ts`, `apps/web/src/pages/admin/calibration.ts`, `apps/web/src/pages/admin/status.ts`, `apps/web/src/pages/admin/pages.ts`
  - `apps/web/src/settings/modules/{site,answering,providers,appearance,appearance-script,notifications,backups,visibility,account,account-script,home,storage}.ts`
  - Tests: `tests/e2e/wp17-1-settings-routing.spec.ts`, `tests/e2e/wp17-3-backups-visibility.spec.ts`, `tests/e2e/wp17-4-account.spec.ts`, `tests/e2e/wp18-9-storage.spec.ts`, plus new `tests/e2e/r10-01-toast-unification.spec.ts`
- **Scope & Acceptance Criteria:**
  1. Single global toast notification system (`toast.ts` + `renderToastRegion()`) exposed consistently to both bundled client scripts and server-rendered admin scripts (`window.lpShowToast`).
  2. All transient action feedback across Site, Answering, Providers, Appearance, Notifications, Backups, Visibility, Account, Home, Storage, Calibration, Status, and Pages routes through `toast.ts` instead of ad-hoc inline `Saved.` / error notices.
  3. Add missing toast feedback on Backups `Download archive` click and Account test/mutation actions.
  4. Verify `No changes to save.` and `Draft saved` + `Undo` editor toasts conform to design-system toast styling and positioning.
  5. Fix `Status > Rebuild site` (`status.ts:158` calling non-existent `POST /api/build` → call real `POST /api/publish/now`) and verify `Answering > Restore recommended` works cleanly without error and emits toast feedback.
  6. Remove duplicate module-level `Save` button on `Settings > Visibility` (`visibility.ts`), keeping one page-level `Save` that persists both crawler rules and private-detail exclusions.
- **Verification commands:** `pnpm build && pnpm verify && pnpm exec playwright test tests/e2e/r10-01-toast-unification.spec.ts tests/e2e/wp17-1-settings-routing.spec.ts tests/e2e/wp17-3-backups-visibility.spec.ts tests/e2e/wp17-4-account.spec.ts tests/e2e/wp18-9-storage.spec.ts`

#### `R10-02` — Quick Link Fixes, Checklist State & Nav Order
- **Branch:** `round10/r10-02-quick-links`
- **Dependencies:** `round10/plan`
- **Owned files:**
  - `apps/web/src/strings/admin/dashboard.ts`, `apps/web/src/pages/admin/dashboard.ts`, `apps/web/src/pages/admin/dashboard.test.ts`
  - `apps/web/src/pages/admin/media.ts`, `apps/api/src/routes/media.ts` (if needed to include referencing entry IDs/titles in `/api/media`)
  - `apps/web/src/layouts/admin-shell.ts` (ONLY fix duplicate `order: 4` on `BUILTIN_DESTINATIONS`; do NOT remove `import` — D2/R10-04 owns that)
  - `docs/design/briefs/jtbd-admin-modules.md` (document `Needs attention` sources accurately)
  - Tests: `tests/e2e/wp16-2-today-dashboard.spec.ts`, new `tests/e2e/r10-02-quick-links.spec.ts`
- **Scope & Acceptance Criteria:**
  1. Today checklist links point to `/admin/entries`, `/admin/settings/answering`, and `/admin/settings/backups`.
  2. Checklist completion reflects real workspace state (entry exists, answering reviewed/configured, backup destination set), marking completed steps and hiding the card when all 3 are done (while keeping manual Dismiss).
  3. `Needs attention` sources are explicitly documented in `jtbd-admin-modules.md` and dashboard copy/comments.
  4. Media `Used in N entry` links directly to `/admin/entries/<uuid>` when `N === 1` and renders a clear list/popover of linked entries when `N > 1`.
  5. Duplicate `order: 4` in `BUILTIN_DESTINATIONS` (`admin-shell.ts`) is resolved cleanly without removing `import`.
- **Verification commands:** `pnpm build && pnpm verify && pnpm exec playwright test tests/e2e/r10-02-quick-links.spec.ts tests/e2e/wp16-2-today-dashboard.spec.ts`

#### `R10-03` — Editor CSS Consolidation (Behavior-Preserving)
- **Branch:** `round10/r10-03-editor-css-consolidation`
- **Dependencies:** `round10/plan`
- **Owned files:**
  - `packages/ui-admin/src/bundle.ts`
  - `packages/ui-admin/src/routes/editor-*.css` (5 files) → consolidated into `packages/ui-admin/src/routes/editor.css`
  - `packages/ui-admin/src/templates/dfinal-system.css`, `packages/ui-admin/src/templates/dghl-polish.css` (merge editor rules cleanly; keep non-editor shared template rules cleanly tokenized)
  - `packages/ui-admin/src/admin.test.ts`
- **Scope & Acceptance Criteria:**
  1. Layered editor override sheets (`editor-reference.css`, `editor-c3.css`, `editor-fullscreen.css`, `editor-c3-fixes.css`, `editor-dfinal.css`) are merged into one clean, tokenized stylesheet (`packages/ui-admin/src/routes/editor.css`), eliminating duplicate conflicting selectors.
  2. Zero behavioral/visual regression (behavior-preserving refactor). Before & after Playwright screenshots of `/admin/entries/new` and `/admin/entries/:id` (Edit + Settings + History drawer) are captured and attached/summarized in PR Evidence.
  3. `node scripts/verify-css-variables`, `node scripts/verify-ui-guards`, `node scripts/verify-design-boundaries`, and `pnpm verify` pass with zero errors.
- **Verification commands:** `pnpm build && pnpm verify && pnpm exec playwright test tests/e2e/wp15-7-editor-reference-page.spec.ts tests/e2e/wp16-l2-tiptap-editor.spec.ts tests/e2e/wp16-r-style-census.spec.ts`

---

### Wave 2 — Feature, UX & Structural Improvements

#### `R10-04` — Entries List, Add & Files-Only Import (D2)
- **Branch:** `round10/r10-04-entries-import`
- **Dependencies:** `R10-01`, `R10-02`
- **Owned files:**
  - `apps/web/src/pages/admin/entries/list.ts`, `list-script.ts`, `list.test.ts`, `apps/web/src/strings/admin/entries-list.ts`
  - `apps/web/src/pages/admin/import.ts`, `import-script.ts`, `apps/web/src/client/admin/import-page.ts`, `apps/web/src/pages/admin/wp18-6-import-polish.test.ts`
  - `apps/web/src/layouts/admin-shell.ts` (remove standalone `import` nav item), `docs/design/briefs/jtbd-admin-modules.md`, `docs/design/contract/navigation.json` (regenerate `docs/design/navigation.md` via `node scripts/generate-navigation`)
  - `apps/api/src/routes/entries.ts` (default sort by most recently edited `updated_at DESC`)
  - Tests: `tests/e2e/wp16-3-entries-list.spec.ts`, `tests/e2e/wp18-6-import-polish.spec.ts`, `tests/e2e/wp18-7-real-file-import.spec.ts`, `tests/e2e/wp18-13e-setup-import.spec.ts`
- **Scope & Acceptance Criteria:**
  1. `New entry` dropdown contains exactly two options: **`Add`** (`/admin/entries/new`) and **`Import`** (`/admin/entries/import`) — no `Work`/`Writing`/`Build` pre-selection, no standalone `Import existing material` button, no standalone `Import` nav destination, fixed divider styling.
  2. Entries list sorts by most recently edited (`updated_at DESC`) by default.
  3. Import Step 1 is multi-file drag-and-drop & file picker ONLY (paste box removed; never splits on Markdown `---`; 1 uploaded file = 1 entry preserving `---` as horizontal rules).
  4. Import Step 2 is renamed **`Settings`** and applies Entry Settings metadata in batch to all uploaded files; `"items"`, `Include`, `Leave out`, and `Change type` are removed.
- **Verification commands:** `pnpm build && pnpm verify && pnpm exec playwright test tests/e2e/wp16-3-entries-list.spec.ts tests/e2e/wp18-6-import-polish.spec.ts tests/e2e/wp18-7-real-file-import.spec.ts`

#### `R10-05` — About Module (D1), V60 Cleanup & Home Nav Move
- **Branch:** `round10/r10-05-about-and-home-nav`
- **Dependencies:** `R10-01`, `R10-02`
- **Owned files:**
  - `apps/web/src/pages/admin/pages.ts`, `apps/api/src/routes/settings-wp17.ts` (add delete non-current revision endpoint + save all 3 About fields atomically + site-page config for `Work`/`Writing`/`Build`/`Book` without duplicating `Home`/`About`)
  - `apps/web/src/layouts/admin-shell.ts` (rename `pages` → `about`, move `Home` `/admin/settings/home` to `Write` directly above `About`), `docs/design/briefs/jtbd-admin-modules.md`
  - `apps/web/src/settings/modules/home.ts` (`Featured items count` → `Featured entries count`)
  - `apps/web/src/pages/public/static.ts`, `apps/web/src/routes/public-routes.ts` (wire `/about` to the 3 fields, hide empty fields; remove `/now` and `/uses` routes per `V60`)
  - Tests: `tests/e2e/wp17-7-pages-home.spec.ts`, new `tests/e2e/r10-05-about-module.spec.ts`
- **Scope & Acceptance Criteria:**
  1. Admin `Pages` module renamed to **`About`** with description `"Edit the About page."`, positioned in `Write` directly below **`Home`** (`/admin/settings/home`).
  2. `About` has 2 tabs: **`Content`** (`About`, `Now`, `Uses` fields on one page with specified helper texts and single `Save`) and **`Revision history`** (time-sorted, `Current` indicator, delete button on non-current revisions).
  3. Public `/about` renders saved `About`, `Now`, and `Uses` fields and hides any empty field; `/now` and `/uses` routes return 404 (`V60`).
  4. `WP-18.14b` 6-page site config retained with zero duplicated field editing (`DEC-R10-01`); `Home` renames `"Featured items count"` → `"Featured entries count"`.
- **Verification commands:** `pnpm build && pnpm verify && pnpm exec playwright test tests/e2e/r10-05-about-module.spec.ts tests/e2e/wp17-7-pages-home.spec.ts`

#### `R10-06` — Entry Settings & Public Alignment
- **Branch:** `round10/r10-06-entry-settings-public`
- **Dependencies:** `R10-01`, `R10-04`
- **Owned files:**
  - `apps/web/src/pages/admin/entries/editor.ts`, `editor-sections.ts`, `apps/web/src/client/admin/editor-page.ts` (settings & structure sections only)
  - `apps/api/src/routes/structure.ts` (add `DELETE /claims/:id`, `PATCH /evidence/:id`, `DELETE /evidence/:id`), `packages/db/src/{repository,postgres-repository,dual-write-repository}.ts` (delete/update claim & evidence methods if missing + `featured` boolean support)
  - `apps/web/src/pages/public/entry.ts`, `apps/web/src/pages/public/entries-index.ts`, `apps/web/src/pages/public/home.ts`
  - Tests: `tests/e2e/r10-06-entry-settings-public.spec.ts`, `tests/e2e/wp18-14a-unified-entries.spec.ts`
- **Scope & Acceptance Criteria:**
  1. Public entry page hides BOTH `Claims` (`Conclusions`) and `Evidence` sections when empty; claims and evidence are editable and deletable in Entry Settings.
  2. `Featured entry` switch added in Entry Settings, wired to `Home` featured count limit with toast prompt on overflow.
  3. `/work`, `/writing`, and `/build` filter strictly via `resolveEntrySection(entry.profile).id` so categorized entries appear on their matching public page (covered by E2E test).
  4. Public Home (`/`) honors `homeSettings.featuredSlugs` (`Pinned entry slugs`).
  5. Abstract L0–L3 progress bar replaced by one plain-language status line explaining Ask readiness (`DEC-R10-02`); `Suggested roles` clarifies real suggested roles vs unannotated spans instead of defaulting everything to `"Context"`.
- **Verification commands:** `pnpm build && pnpm verify && pnpm exec playwright test tests/e2e/r10-06-entry-settings-public.spec.ts tests/e2e/wp18-14a-unified-entries.spec.ts`

#### `R10-07` — Interactive Structure, Custom Entry Types & Categories/Tags (D3)
- **Branch:** `round10/r10-07-structure-extensible`
- **Dependencies:** `R10-06`
- **Owned files:**
  - Design note: `docs/plans/P007-structure-extensibility-design.md` (registered in `doc-registry.json` + `INDEX.md`)
  - `packages/core/src/sections/index.ts`, `apps/api/src/routes/structure.ts`, `apps/api/src/routes/settings.ts`, `apps/api/src/settings/runtime-settings-service.ts`
  - `apps/web/src/pages/admin/structure.ts`, `apps/web/src/pages/admin/entries/editor.ts`, `editor-sections.ts` (read categories/tags & custom entry types from live vocabulary)
  - Tests: `tests/e2e/r10-07-structure-extensible.spec.ts`, `tests/e2e/wp17-5-audit-calibration-structure.spec.ts`
- **Scope & Acceptance Criteria:**
  1. Design note `P007` written first detailing storage (persisted `structure` runtime settings group / migration), schema-safety for built-ins, and how Ask & verification resolve custom types via `base_profile`.
  2. 6 built-in profiles (+ `build`) keep immutable schema contracts (`minimum_for_L2`), non-deletable; display label & description are overridable.
  3. `/admin/structure` supports adding, editing, and deleting unused custom **Entry types** (each declaring `base_profile` + public section `work`/`writing`/`build`).
  4. `/admin/structure` supports managing **Categories and tags** (defaults `Topic`, `Role`, `Technology`, `Domain`, ≥ 1 category group enforced); Entry Settings reads categories/tags from persisted vocabulary instead of hardcoded options.
- **Verification commands:** `pnpm build && pnpm verify && pnpm exec playwright test tests/e2e/r10-07-structure-extensible.spec.ts tests/e2e/wp17-5-audit-calibration-structure.spec.ts`

#### `R10-08` — Govern Clarity & Single Answering Kill-Switch Owner
- **Branch:** `round10/r10-08-govern-clarity`
- **Dependencies:** `R10-01`, `R10-07`
- **Owned files:**
  - `apps/web/src/pages/admin/audit.ts`, `apps/web/src/pages/admin/calibration.ts`, `apps/web/src/pages/admin/structure.ts`, `apps/web/src/pages/admin/status.ts`
  - `apps/web/src/settings/modules/answering.ts`
  - Tests: `tests/e2e/wp17-5-audit-calibration-structure.spec.ts`, `tests/e2e/wp17-1-settings-routing.spec.ts`, `tests/e2e/r10-08-govern-clarity.spec.ts`
- **Scope & Acceptance Criteria:**
  1. Plain-language JTBD intro added to `Audit`, `Calibration`, `Structure`, and `Status`.
  2. `Calibration > Pending proposals` wired to real `GET /api/calibration/proposals` data (or honest empty explanation stating the 20-sample threshold — no dead hardcoded placeholder).
  3. `Settings > Answering` is the canonical owner of the `"Automated answering"` kill-switch (using the clear status-row style from `Status`). `Status` becomes read-only operational health + `Rebuild site` + link to `Settings > Answering` (with optional emergency Pause/Resume using the exact same label `"Automated answering"` and API).
  4. `"Automatic answering"` renamed to `"Automated answering"` everywhere for single terminology.
- **Verification commands:** `pnpm build && pnpm verify && pnpm exec playwright test tests/e2e/r10-08-govern-clarity.spec.ts tests/e2e/wp17-5-audit-calibration-structure.spec.ts tests/e2e/wp17-1-settings-routing.spec.ts`

#### `R10-09` — Editor Client Split (Behavior-Preserving)
- **Branch:** `round10/r10-09-editor-client-split`
- **Dependencies:** `R10-06` (avoids merge conflicts on `editor-page.ts`)
- **Owned files:**
  - `apps/web/src/client/admin/editor-page.ts` → split into cohesive modules (`editor-save.ts`, `editor-history.ts`, `editor-structure.ts`, `editor-settings.ts`, `editor-page.ts` coordinator)
- **Scope & Acceptance Criteria:**
  1. `editor-page.ts` decomposed into focused modules with **zero behavior change**.
  2. `esbuild` bundle builds cleanly (`pnpm --filter @limn/web build`) and all existing editor unit & E2E tests pass unchanged.
- **Verification commands:** `pnpm build && pnpm verify && pnpm exec playwright test tests/e2e/wp15-7-editor-reference-page.spec.ts tests/e2e/wp16-5-inspector-and-history.spec.ts tests/e2e/wp18-4-editor-media.spec.ts`

#### `R10-10` — Editor Fixes (History, Slash Menu, Media Dialog, Headings, Save Label)
- **Branch:** `round10/r10-10-editor-fixes`
- **Dependencies:** `R10-03`, `R10-09`
- **Owned files:**
  - `apps/web/src/pages/admin/entries/editor-toolbar.ts`, `editor-media-dialog.ts`
  - `apps/web/src/client/admin/editor-history.ts`, `editor-save.ts`, `editor-media.ts`, `tiptap-editor.ts`
  - `packages/ui-admin/src/routes/editor.css`, `packages/ui-admin/src/components/overlay/overlay.css`, `packages/ui-admin/src/components/feedback/feedback.css`
  - Tests: `tests/e2e/r10-10-editor-fixes.spec.ts`, `tests/e2e/wp18-4-editor-media.spec.ts`, `tests/e2e/wp16-5-inspector-and-history.spec.ts`
- **Scope & Acceptance Criteria:**
  1. Left `History` icon rendered on both new entries (opens empty-state History panel) and existing entries; saving an entry updates the History panel immediately without leaving the page.
  2. `/` slash menu opens reliably after text and positions near the active caret (not stuck off-screen at top).
  3. Media dialog internal overlay clipping (Close button & Caption active state) fixed; `Cancel` hover contrast >= 4.5:1.
  4. H1, H2, and H3 visual scale clearly differentiated in editor and public prose.
  5. `Save` vs `Save draft` vs `Save changes` label behavior reconciled against intended entry state machine and documented in `decisions.md`.
- **Verification commands:** `pnpm build && pnpm verify && pnpm exec playwright test tests/e2e/r10-10-editor-fixes.spec.ts tests/e2e/wp18-4-editor-media.spec.ts tests/e2e/wp16-5-inspector-and-history.spec.ts`

#### `R10-11` — Row Model & Floating Selection Toolbar (`WP-18.15a/b`, Split into 2–3 PRs)
- **Branches:**
  - `round10/r10-11a-floating-toolbar-and-slash` (`WP-18.15a`: floating selection toolbar for Bold/Italic/Link; remove Bold/Italic/Link from `ref-format-bar`; add `Text` first, H1/H2/H3 split icons, and `Button` after divider in both `/` and `ref-format-bar`)
  - `round10/r10-11b-table-and-row-styles` (`/table` + HTML/TSV table paste; Quote and Code as row-level styles; Columns without background; `Button` block with editable text + link)
  - `round10/r10-11c-row-model-operations` (Row selection/delete/drag-to-reorder; `Cmd+A` once selects current row, `Cmd+A` twice selects all rows; 100% lossless Markdown round-trip)
- **Dependencies:** `R10-10`
- **Owned files:**
  - `apps/web/src/client/admin/tiptap-editor.ts`, `tiptap-nodes.ts`, `apps/web/src/editor/{block-registry,columns-parser,markdown-bridge}.ts`, `apps/web/src/pages/admin/entries/editor-toolbar.ts`, `packages/ui-admin/src/routes/editor.css`
  - Tests: `apps/web/src/editor/roundtrip.test.ts`, `wp18-5-columns.test.ts`, new `tests/e2e/r10-11-*.spec.ts`
- **Verification commands:** `pnpm build && pnpm verify && pnpm exec playwright test tests/e2e/r10-11-*.spec.ts tests/e2e/wp18-5-columns.spec.ts`

#### `R10-12` — Public Frame Alignment, Interactive Timeline & Panel Split (`WP-19.2`)
- **Branches:**
  - `round10/r10-12a-public-frame-and-timeline` (Feature PR: center main content reading column; full-width footer matching top nav; restore pointer drag, wheel scroll, and click selection on timeline reel referencing `portfolio-spacetime.html:893-930`; verify `admin/settings/appearance` public styling boundary)
  - `round10/r10-12b-public-panels-split` (Behavior-preserving cleanup PR: split `apps/web/src/layouts/public-panels.ts` into `public-ask-panel.ts`, `public-timeline-panel.ts`, and `public-panel-shell.ts`)
- **Dependencies:** `R10-05`
- **Owned files:**
  - `packages/ui-public/src/components/shell/{shell.css,reference-skin.css}`
  - `apps/web/src/layouts/{public-shell.ts,public-panels.ts}` (split in `R10-12b`)
  - Tests: `tests/e2e/wp19-1a-public-shell.spec.ts`, `tests/e2e/wp19-1b-public-frame.spec.ts`, `tests/e2e/wp19-4a-parity-harness.spec.ts`, new `tests/e2e/r10-12-public-frame-timeline.spec.ts`
- **Verification commands:** `pnpm build && pnpm verify && pnpm exec playwright test tests/e2e/r10-12-public-frame-timeline.spec.ts tests/e2e/wp19-1b-public-frame.spec.ts`

---

### Wave 3 — GFE Readiness & Post-Feature Cleanup

#### `R10-13` — GFE Readiness (Sample Inbox/Bookings & Walkthrough Checklist)
- **Branch:** `round10/r10-13-gfe-readiness`
- **Dependencies:** `R10-04`..`R10-12`
- **Owned files:**
  - `packages/db/src/sample-content.ts` (seed & cleanly clear realistic sample Inbox escalations and Bookings alongside sample entries)
  - `docs/audits/2026-12-20-ux-specification-audit/gfe-walkthrough-checklist.md` (fresh-clone owner walkthrough checklist; do NOT close `GATE-GFE`)
- **Verification commands:** `pnpm build && pnpm verify && pnpm exec playwright test tests/e2e/visitor-escalation-booking.spec.ts tests/e2e/wp17-6-bookings-ventures.spec.ts`

#### `R10-14` — Post-Feature Inline Admin Script Cleanup (Behavior-Preserving)
- **Branch:** `round10/r10-14-admin-scripts-cleanup`
- **Dependencies:** `R10-01`..`R10-08`
- **Owned files:**
  - Extract reusable inline `<script>` helpers from admin pages (`dashboard.ts`, `pages.ts`, `calibration.ts`, `status.ts`, `media.ts`, `settings-script.ts`) into shared client helper under `apps/web/src/client/admin/` with zero behavior change.
  - Note: `packages/db/src/dual-write-repository.ts` was verified active in `apps/api/src/app.ts` and conformance tests and is intentionally left untouched.

---

## 4. Out of Scope for Execution (Tracked in `backlog.yml`)

Tracked as planned/deferred items with proposed owners and priority (not executed in Round 10):
- `WP-20.1`–`WP-20.7` (shape contract & live public theme CSS, i18n/RTL, full a11y sweep, copy sweep, Home N+1 perf, §19 docs, release tag)
- `SPEC-EVAL-01`: §18.2 model-quality evaluation set & ablation CI harness (P1, proposed owner: AI/Core)
- `SPEC-SEC-PASSKEYS`: §15 Passkeys / WebAuthn authentication (P2, proposed owner: Security/API)
- `SPEC-SDK-CONNECTORS`: §14 GitHub and YouTube core connectors (P2, proposed owner: Integrations)
- `SPEC-STACK-AUDIT`: §7 stack verification (`pg-boss` job queue, Tesseract OCR, Whisper ASR vs current worker) (P2, proposed owner: Worker/Infra)
- `SPEC-GOV-TEMPLATES`: §2 RFC process & feature/connector/profile/theme GitHub issue templates (P3, proposed owner: Governance)
- `SPEC-V05-ENTERPRISE`: Helm chart and Neo4j adapter (deferred to v0.5, P3)
- Release-target decision: `v0.1.0` vs `v0.2.0` (owner decision required).
