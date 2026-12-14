---
doc_id: ADR-028
title: Admin Navigation and Back-Button Contract
status: accepted
date: 2026-12-13
area: navigation
rules:
  - id: NAV-01
    text: Wizard flows (Setup, Import) push one history entry per step, preserve entered data on Back, replace history on completion, and never allow Back into a consumed or completed state (server 302 + Cache-Control no-store + bfcache pageshow).
    enforced_by: scripts/generate-navigation
  - id: NAV-02
    text: Task and browse flows push forward on result next-actions so Back returns to the result screen; every launcher module has a JTBD specification block in docs/design/briefs/jtbd-admin-modules.md.
    enforced_by: scripts/docs-check
---

# ADR-028 — Admin Navigation and Back-Button Contract

## Context

Owner walkthroughs revealed broken Back-button journeys in Setup (returning to step 1 after completion), Import (re-submitting a committed review batch), and History (a separate full-page route disconnected from the editor).

## Decision

1. Classify every admin flow in `docs/design/contract/navigation.json` as `wizard`, `task`, or `browse`.
2. Enforce the seven navigation invariants across Setup, Import, Editor + History drawer, and Contradictions.
3. Generate `docs/design/navigation.md` from `docs/design/contract/navigation.json` via `scripts/generate-navigation` and verify drift in `scripts/docs-check`.
4. Maintain `docs/design/briefs/jtbd-admin-modules.md` with one block per launcher module, enforced by `scripts/docs-check`.
