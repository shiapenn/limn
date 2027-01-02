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
- **Job statement:** Browse, filter, create, or batch-import portfolio entries across Work, Writing, and Build.
- **Trigger:** Navigating to `/admin/entries` from launcher or after completing Import/Contradictions.
- **Outcome:** Open an entry in the editor, add a new entry directly, or batch-import files with shared Entry Settings.
- **Steps to outcome:** Filter or search -> click row (sorted by most recently edited), or open `New entry` dropdown -> choose `Add` (`/admin/entries/new`, setting Type in Entry Settings) or `Import` (`/admin/entries/import` -> upload files via drag-and-drop or file picker where 1 file = 1 entry -> Step 2 `Settings` to apply Visibility, Type, Date, Date precision, and optional Tags in batch -> Import files -> View entries or Import more).
- **Dead ends:** None; `New entry` (`Add` / `Import`) stays accessible above the list and empty state, and Import completion offers exactly two next actions (`View entries`, `Import more`).
- **Back behaviour:** Browse flow; Back from editor returns to Entries. Within the Import child wizard, Back from Settings (`/admin/entries/import?step=settings`) returns to Upload files with uploaded files intact; Back after commit stays on Result, never re-submitting.
- **Empty / first-run state:** Single EmptyState guiding the owner to adjust filters or use `New entry` (`Add` / `Import`).

## Media (`id: media`)
- **Job statement:** Inspect uploaded images/videos and delete unused files to reclaim storage.
- **Trigger:** Opening `/admin/media` from launcher.
- **Outcome:** Filter All / In use / Unused and delete unused assets with confirmation.
- **Steps to outcome:** Open Media -> switch tab -> Delete unused item -> confirm dialog.
- **Dead ends:** In-use items cannot be deleted until unreferenced (explained in row status).
- **Back behaviour:** Browse flow; tab switches update URL query.
- **Empty / first-run state:** EmptyState explaining media appears when uploaded in the editor.

## Home (`id: home`)
- **Job statement:** Configure the Home statement, featured entries count, recent entries count, and pinned slugs.
- **Trigger:** Opening `/admin/settings/home` from the Write group in the launcher or from Site pages > Home.
- **Outcome:** Save updated Home copy and curated counts shown on the public home page.
- **Steps to outcome:** Open Home -> edit statement, featured/recent entries counts, or pinned slugs -> Save.
- **Dead ends:** None.
- **Back behaviour:** Browse flow; Back returns to previous admin page.
- **Empty / first-run state:** Default counts (3 featured, 10 recent) with empty statement ready for owner copy.

## About (`id: about`)
- **Job statement:** Edit the public About page (About, Now, Uses) on one screen and manage saved revisions.
- **Trigger:** Opening `/admin/pages` from the Write group in the launcher or from Site pages > About.
- **Outcome:** Save all three About fields in one action or delete earlier non-current revisions from Revision history.
- **Steps to outcome:** Open About -> edit About, Now, and Uses in Content -> Save; switch to Revision history to inspect timestamps or delete non-current revisions.
- **Dead ends:** None; current revision is protected from deletion.
- **Back behaviour:** Browse flow; tab selection (`?tab=content` / `?tab=history`) updates URL query and browser history.
- **Empty / first-run state:** Blank fields with helper prompts ready for owner copy (empty sections are hidden on public `/about`).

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
