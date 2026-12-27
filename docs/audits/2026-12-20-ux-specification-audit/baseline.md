# 2026-12-20 UX Specification Audit — Phase 0 Baseline Report

**Recorded:** 2026-12-27 (local macOS Apple M3, 16 GB)  
**Target commit:** `36cac3e` (`HEAD` on `main`, `chore(wp-21.0): rename Living Portfolio to Limn (K179-K181) (#324)`)  
**Policy:** Per `G005` §3.1, nothing was fixed or quarantined during baseline capture. All failures are documented verbatim below and scheduled as `R10-00b` (first code work item).

---

## 1. `pnpm verify` (16 Repository Gates)

`pnpm verify` exited `1` at Step 7 because of the pre-existing local untracked file `docs/release-notes-v0.1.0-draft.md` in `docs/` (`scripts/docs-check` scans all `.md` files on disk under `docs/`, including untracked files). Steps 8–16 were then executed directly so every gate was measured.

| Step | Gate | Result | Notes |
| ---: | --- | --- | --- |
| 1 | Build & Typecheck (`pnpm build`) | **PASS** | 12/12 Turbo packages built |
| 2 | Environment Sync (`generate-env-example` + diff) | **PASS** | 0 drift |
| 3 | OpenAPI Contract Drift (`verify-openapi-drift`) | **PASS** | 0 drift |
| 4 | Frontend/Backend Decoupling (`verify-dependency-rules`) | **PASS** | 163 web files, 0 DB imports |
| 5 | Hard-Code Inventory (`hardcode-check`) | **PASS** | 0 unlisted hits |
| 6 | DCO Sign-off (`dco-check`) | **PASS** | `HEAD~1..HEAD` valid |
| 7 | Docs Identity (`docs-check`) | **FAIL (local untracked file)** | 1 error: untracked `docs/release-notes-v0.1.0-draft.md` not in `doc-registry.json` |
| 8 | Handover Protocol (`handover-check`) | **PASS** | `H018` valid |
| 9 | Audit Governance (`audit-check`) | **FAIL (cascades from Step 7)** | All register (341), conformance (39), WP-map (244), SIMULATED-501 (7), receipts (203), and triage checks pass; fails only on nested `docs-check` for untracked `docs/release-notes-v0.1.0-draft.md` |
| 10 | CSS Custom Properties (`verify-css-variables`) | **PASS** | 393 tokens, 0 undefined |
| 11 | UI Contract & Size-Budget (`verify-ui-guards`) | **PASS** | 144 files, 0 violations |
| 12 | Design Boundaries & Registry (`verify-design-boundaries` + `generate-registry --check`) | **PASS** | 0 violations, 20 gallery sources |
| 13 | SARIF Baseline Gate (`sarif-gate`) | **PASS** | Baseline validated; no analysis run |
| 14 | Gitleaks Secret Scan (`gitleaks-scan`) | **PASS** | 836 commits scanned, 0 leaks |
| 15 | GitHub Action SHA Pins (`verify-action-pins`) | **PASS** | All workflows pinned |
| 16 | Unit, Conformance & P0 Suites (`pnpm test`) | **FAIL** | 22/23 Turbo tasks passed; `@limn/api#test` had **3 failed / 446 passed (449 total)** — see below |

### `@limn/api#test` Failure Details (3 / 449 failed)
1. `src/conformance/docs-identity.conformance.test.ts:128` — `validates active repository documentation without error` (`expected 1 to be 0`): caused solely by local untracked `docs/release-notes-v0.1.0-draft.md` on disk.
2. `src/conformance/handover.conformance.test.ts:248` — `verifyHandover passes when Evidence SHA matches and genealogy is clean` (`expected 1 to be 0`): `scripts/handover-verify` invokes `scripts/docs-check` at step 4/4, failing on the same local untracked `docs/release-notes-v0.1.0-draft.md`.
3. `src/conformance/hardcode-check.conformance.test.ts:92` — `runs full repo scan and verifies 0 unlisted hits`: **REAL concurrency race bug** — `Error: ENOENT: no such file or directory, open '.../apps/api/.tmp-backup-conformance-test/lp-backup-1798336453596.dump.age'`. While `scripts/hardcode-check` walks the repo, a parallel Vitest worker creates and deletes temporary files under `apps/api/.tmp-backup-conformance-test/`. **Scheduled in `R10-00b`.**

---

## 2. Playwright E2E Suite (`pnpm test:e2e`)

- **Command:** `pnpm test:e2e` (all 89 spec files, 369 tests, `workers: 1`, `PORT=3100`, `SEED_DEMO=true`)
- **Duration:** `20m 14s`
- **Summary:** **362 passed, 3 skipped, 4 failed** (global teardown seed-integrity check PASSED: `0 leaked diffs`)

### Failing E2E Tests (4 / 369 failed)
1. **`tests/e2e/wp16-r-style-census.spec.ts:560`** — `census meets shrinking budgets and prints layout, colour, overflow, text, select & value metrics`
   - Failure: `Error: invalidControlHeights 4 > budget 0` (`Expected <= 0, Received 4`).
2. **`tests/e2e/wp17-12-hierarchy-workflow-census.spec.ts:322`** — `K11: Chevron never alone on a row when status omitted; content titles unclamped`
   - Failure: `expect(inboxCheck.checked).toBeGreaterThan(0)` received `0`. Likely state leakage from an earlier spec mutating/clearing the seeded inbox escalation on the shared local server (CI isolates census jobs).
3. **`tests/e2e/wp17-14-closed-world-audit.spec.ts:283`** — `K22 & K27: Closed-world adjacency audit across 100% of WP17_MANIFEST`
   - Failure: `driftViolations`:
     - `"[inbox 320px] heading->first (SectionHeader[title] -> Text[empty]): measured 8px != expected 16px (S3)"`
     - `"[inbox 1280px] heading->first (SectionHeader[title] -> Text[empty]): measured 8px != expected 16px (S3)"`
   - Exposes both empty-inbox state leakage and a real 8 px vs 16 px empty-state heading gap on `/admin/inbox`.
4. **`tests/e2e/wp19-1b-public-frame.spec.ts:444`** — `K125: All PUBLIC_STATES pass I1, I2, I7, I7b with EMPTY allowlist and zero byte-identical captures`
   - Failure: `duplicates` contained `["pub-work-entry-structured@320 identical to pub-work-entry@320"]`.

### Action
Per `G005` §3.1, **`R10-00b` (Restore Green Baseline)** is added as the first code work item in `P006` and `backlog.yml` to resolve the `hardcode-check` `.tmp-*` race condition and all 4 E2E baseline failures before or in parallel with non-overlapping Wave 1 work.
