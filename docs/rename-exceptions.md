# Rename Exceptions (WP-21.0)

> The project was named living-portfolio until WP-21.0.

## Scope of Historical Preservation

The following historical records preserve their original text, identifiers, and commit references from before WP-21.0 and are excluded from `scripts/rename-limn.mjs --check`:

1. **Execution reports & handovers:** `docs/execution-reports/A*.md` (A001 through A2xx) and `docs/handovers/H*.md` — frozen historical evidence receipts and handover snapshots.
2. **ADR bodies:** `docs/adr/ADR-*.md` — immutable architecture decision records authored prior to WP-21.0.
3. **Past changelog entries:** `CHANGELOG.md`, `docs/governance/CHANGELOG.md` — historical release notes.
4. **Closed audit records, frozen governance docs & baselines:** `docs/audits/**`, `docs/governance/DR-AUD-001.md`, `docs/plans/backlog.yml`, `docs/doc-registry.json`, `docs/INDEX.md` — historical audit registers, SHA-locked closed audits, frozen governance checksums, and DOM-ID baselines.
5. **Backward-compatibility shim & rename tooling:**
   - `packages/config/src/index.ts` — reads deprecated `LIVING_PORTFOLIO_*` environment variables as aliases for `LIMN_*` for one release with a deprecation warning (K180).
   - `scripts/rename-limn.mjs` — idempotent rename and residual-check script.
   - `apps/api/src/conformance/wp21-0-rename-to-limn.conformance.test.ts` — K179–K181 conformance tests referencing both old and new names.
6. **Git history:** Prior commit messages and tags remain unmodified.

## Retained Non-Brand Identifiers

- **`lp-*` CSS classes and `--lp-*` admin design tokens:** Retained intentionally as the internal component namespace (not a brand name).
- **Ruleset / GitHub check names for owner review:** Check `main-gates` ruleset names in GitHub repository settings; none of the required check names (`CI & Audit Conformance Gate`, `Design System Health & Rules Check`, `CodeQL`, `Gitleaks`) contain `living-portfolio`.
