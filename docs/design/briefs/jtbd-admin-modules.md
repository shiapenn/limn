# Admin Modules — Jobs To Be Done (WP-18.14d V123)

One block per launcher module in `apps/web/src/layouts/admin-shell.ts`. Enforced by `scripts/docs-check`.

## Today (`id: today`)
- **Job statement:** See what needs attention right now and jump to the next owner action.
- **Trigger:** Opening `/admin` or completing first-run setup.
- **Outcome:** Triage pending inbox items, checklist tasks, or jump into authoring.
- **Steps to outcome:** Open Today -> review Needs attention / Getting started -> click item.
- **Needs attention sources:** Aggregates live workspace checks in priority order:
  1. Missing public web address (`publicAddress` blank -> `/admin/settings/site`).
  2. Paused automated answering (`automatedAnsweringEnabled === false` -> `/admin/status`).
  3. Last static site build failure (`buildFailed === true` -> `/admin/settings/backups`).
  4. Pending visitor questions in Inbox (`pendingInboxCount > 0` -> `/admin/inbox`).
  5. Unpublished private draft entries (`draftCount > 0` -> `/admin/entries`).
  6. Proposed answer rules awaiting confirmation (`pendingRulesCount > 0` -> `/admin/audit`).
  7. Overdue backup verification drill (`backupOverdue === true` -> `/admin/settings/backups`).
  8. Media storage usage at or above 80% of `MEDIA_MAX_TOTAL_BYTES` (warning >= 80%, danger >= 95% -> `/admin/media?status=unused`).
- **Getting started checklist:** Links directly to `/admin/entries`, `/admin/settings/answering`, and `/admin/settings/backups`; derives live step completion (`Confirmed` status) from existing entries, reviewed/configured answering thresholds, and configured backup destination or completed restore drill; auto-hides once all 3 steps are complete (manual Dismiss remains available).
- **Dead ends:** None; dismissing or completing Getting started leaves Needs attention and launcher accessible.
- **Back behaviour:** Browse flow; Back returns to previous admin page.
- **Empty / first-run state:** Shows Getting started checklist with direct links to Entries, Answering settings, and Backups settings, plus empty message when nothing needs attention.

## Entries (`id: entries`)
- **Job statement:** Browse, filter, create, or import portfolio entries across Work, Writing, and Build.
- **Trigger:** Navigating to `/admin/entries` from launcher or after completing Import/Contradictions.
- **Outcome:** Open an entry in the editor, start a new typed entry, or launch Import.
- **Steps to outcome:** Filter or search -> click row (or open `New entry` menu -> pick type or Import).
- **Dead ends:** None; empty state offers `Import existing material`.
- **Back behaviour:** Browse flow; Back from editor returns to Entries.
- **Empty / first-run state:** Single EmptyState with Secondary `Import existing material` CTA.

## Media (`id: media`)
- **Job statement:** Inspect uploaded images/videos and delete unused files to reclaim storage.
- **Trigger:** Opening `/admin/media` from launcher.
- **Outcome:** Filter All / In use / Unused and delete unused assets with confirmation.
- **Steps to outcome:** Open Media -> switch tab -> Delete unused item -> confirm dialog.
- **Dead ends:** In-use items cannot be deleted until unreferenced (explained in row status).
- **Back behaviour:** Browse flow; tab switches update URL query.
- **Empty / first-run state:** EmptyState explaining media appears when uploaded in the editor.

## Import (`id: import`)
- **Job statement:** Bring existing Markdown, DOCX, PDF, or ZIP material into the portfolio as private drafts.
- **Trigger:** Selecting `Import` in launcher or `Import existing material` in Entries.
- **Outcome:** Review parsed items, include selected ones, and land on Entries.
- **Steps to outcome:** Upload/paste -> Continue to review (`/admin/entries/import/review`) -> Include/Leave out -> Import included -> View entries or Import more.
- **Dead ends:** Resolved in V121: removed off-topic Contradictions link; result offers exactly two next actions.
- **Back behaviour:** Wizard flow; Back from Review returns to Add with data intact; Back after commit redirects to Result, never re-submitting.
- **Empty / first-run state:** File picker + Markdown paste field ready for input.

## Pages (`id: pages`)
- **Job statement:** Edit standalone site pages (About, Now, Uses, Home statement) and inspect revisions.
- **Trigger:** Opening `/admin/pages` from launcher.
- **Outcome:** Save updated page copy or restore an earlier revision.
- **Steps to outcome:** Select page tab -> edit Markdown -> Save.
- **Dead ends:** None.
- **Back behaviour:** Browse flow; tab selection persists via query parameter.
- **Empty / first-run state:** Blank editor ready for owner copy (no demo prose seeded in production).

## Inbox (`id: inbox`)
- **Job statement:** Review visitor questions that Ask could not answer and turn replies into reusable rules.
- **Trigger:** Opening `/admin/inbox` or following a Today alert / digest notification.
- **Outcome:** Reply, decline, or promote a question into an answer rule.
- **Steps to outcome:** Pick Pending item -> read question & context -> Reply / Decline.
- **Dead ends:** None.
- **Back behaviour:** Browse flow; Back from `/admin/inbox/:id` returns to Inbox list.
- **Empty / first-run state:** EmptyState when no pending questions exist.

## Bookings (`id: bookings`)
- **Job statement:** Confirm, decline, or cancel visitor conversation requests.
- **Trigger:** Opening `/admin/bookings` or following an immediate booking notification.
- **Outcome:** Update booking status (`Confirmed`, `Declined`, `Cancelled`).
- **Steps to outcome:** Open booking detail -> Confirm / Decline / Cancel.
- **Dead ends:** None; status note clarifies changes are local and visitor is not auto-emailed.
- **Back behaviour:** Browse flow; Back from detail returns to Bookings list.
- **Empty / first-run state:** EmptyState when no bookings exist.

## Audit (`id: audit`)
- **Job statement:** Review proposed/confirmed/revoked answer rules and resolve contradictions between claims.
- **Trigger:** Opening `/admin/audit` from launcher.
- **Outcome:** Confirm/revoke rules or run Contradictions (`idle -> running -> results | none found`), keep newer/both, then click `Done` to return to Entries.
- **Steps to outcome:** Switch to Contradictions -> Run check -> resolve conflicts -> Done.
- **Dead ends:** Resolved in V123: added one-line explanation, single primary CTA per state, and `Done` returning to `/admin/entries`.
- **Back behaviour:** Task flow; `Done` pushes to `/admin/entries`, Back returns to Contradictions result.
- **Empty / first-run state:** Idle state with explanation and primary `Run check` CTA.

## Calibration (`id: calibration`)
- **Job statement:** Tune confidence thresholds and answering sensitivity safely.
- **Trigger:** Opening `/admin/calibration` from launcher.
- **Outcome:** Save adjusted thresholds or restore shipped defaults.
- **Steps to outcome:** Adjust threshold fields -> Save (or Restore recommended).
- **Dead ends:** None; drift warning surfaces if thresholds drop below shipped floor.
- **Back behaviour:** Browse flow.
- **Empty / first-run state:** Pre-populated with shipped defaults (`0.82` / `0.55`).

## Structure (`id: structure`)
- **Job statement:** Manage portfolio taxonomy, confirmed facets, and section structure rules.
- **Trigger:** Opening `/admin/structure` from launcher.
- **Outcome:** Review or update structural settings used across Entries and Ask.
- **Steps to outcome:** Open Structure -> adjust settings -> Save.
- **Dead ends:** None.
- **Back behaviour:** Browse flow.
- **Empty / first-run state:** Displays default structural configuration.

## Status (`id: status`)
- **Job statement:** Verify system health (DB, search index, worker, backups) and trigger index rebuilds.
- **Trigger:** Opening `/admin/status` from launcher.
- **Outcome:** Confirm green subsystem health or trigger a rebuild.
- **Steps to outcome:** Inspect subsystem rows -> Rebuild index if needed.
- **Dead ends:** None.
- **Back behaviour:** Browse flow.
- **Empty / first-run state:** Live health rows for each subsystem.
