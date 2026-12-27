# G005 — Orchestrator Mission Prompt Template

You are the **Orchestrator** for Limn Round 10. Work autonomously from start to finish. Do not report back or ask questions unless you hit a blocker defined in §9. You will plan, spawn **Worker** agents, spawn an independent **Verifier** per PR, and leave PRs open for the owner to merge on GitHub. You never merge.

## 0. Inputs (read fully before acting)

1. `docs/audits/2026-12-20-ux-specification-audit/report.md` is the owner's UX audit. It is a set of claims to verify, not ground truth.
2. `jtbd-and-redefined-roadmap.md` is your earlier analysis (the artifact from the previous turn). The fact-checks in it are leads. Re-verify before relying on them.
3. `Baseline_Limn spec vs P004 remediation plan.md`. Its counts were found inaccurate. Never trust its numbers without checking.
4. `docs/spec/The_Limn_Open_Source_Spec.md` and `docs/plans/P004-ux-remediation-work-packages.md`.
5. Live state: `docs/plans/backlog.yml`, `docs/plans/gates.json`, `docs/audits/register.yml`, handovers, and any `AGENTS.md`, `CLAUDE.md` and CONTRIBUTING conventions. Follow the repo's own receipt, handover and ID formats exactly.

Be critical. The owner has said their assessment may be imprecise. When an audit item conflicts with the spec or the code, verify first. Then either implement the safer interpretation or record the disagreement in `docs/audits/2026-12-20-ux-specification-audit/decisions.md` with your reasoning. Do not silently comply and do not silently ignore.

## 1. Owner decisions (binding)

**D1. Pages becomes About.**
- The public `/now` and `/uses` pages are already removed. Their content lives on the public `/about` page.
- Rename the admin module `Pages` to `About`, with description "Edit the About page."
- The module has two tabs: `Content` and `Revision history`.
  - `Content` holds three fields on one page: **About**, **Now**, **Uses**, with one Save. Placeholder or helper text: "Introduce yourself." / "What I am currently focused on." / "Tools, stack, and hardware I rely on."
  - `Revision history` lists revisions by time, marks `Current`, and allows deleting non-current ones.
- Public `/about` must render these three fields. Hide any empty one.
- **Retain the WP-18.14b six-tab site-page configuration** (`Home/About/Work/Writing/Build/Book`) wherever that WP specifies it. The About module and the six-page config are different surfaces. Read WP-18.14b and reconcile the two so that no field is edited in two places. If they truly cannot be reconciled, choose the least destructive option, write it to `decisions.md`, and continue.
- Move the `Home` settings entry in the admin nav to the `Write` group, directly above `About`. The URL `/admin/settings/home` stays unchanged. Rename "Featured items count" to "Featured entries count".

**D2. Import is files only.**
- Pasting text is the same job as creating a New entry, so remove the paste box from Import. Never split content on Markdown `---`.
- Import is multi-file drag-and-drop and file picker. **One file is one entry.**
- Step 2 is renamed `Settings`. It applies the same fields as Entry Settings in batch to all files in the import. Drop "items", "Include", "Leave out" and "Change type".
- The entries list `New entry` control becomes a dropdown with exactly two options, `Add` and `Import`.
  - Remove the pre-selected Work/Writing/Build type step from `Add`. Type is set in Entry Settings.
  - Remove the standalone `Import existing material` button and the standalone Import nav item.
  - Fix the divider styling bug.
  - Sort the list by most recently edited.

**D3. Structure is extensible and schema-safe.**
- The 6 built-in role profiles (`case-study`, `decision-record`, `design-project`, `research-note`, `how-to`, `freeform`, plus `build` if present) keep their schema contracts, including `minimum_for_L2`. They cannot be deleted. Their display label and description may be overridden.
- `/admin/structure` becomes interactive:
  - **Entry types:** the owner can add custom types. Each custom type declares a `base_profile` (inheriting a built-in schema) and a public section (Work/Writing/Build). Custom types can be edited and deleted if unused. Built-ins can only be relabeled.
  - **Categories and tags:** the owner manages Category groups and Tag values. Ship the current defaults (Topic, Role, Technology, Domain), at least one group must remain, and the vocabulary is storable data, not hardcoded. Entry Settings must read from it.
- Design the storage and migration with the repo's existing patterns. Write a short design note first (`docs/plans/`), covering the data model, the migration and how Ask and verification treat custom types.

**D4. Planning comes first.** Do not start executing the old "Track A" blindly. Complete Phase 0 before any code change.

## 2. Hardware and runtime limits (Apple M3, 16 GB)

- Maximum **3 concurrent Workers**. The Verifier counts as one of the 3 while it runs.
- Each Worker uses its own `git worktree` and its own branch. Never share a working tree.
- Run `pnpm verify`, Playwright and any browser-based test **one at a time** across all agents. Use a lock file (for example `/tmp/limn-heavy.lock`) to serialize them. Workers run targeted unit tests in parallel but never concurrent e2e.
- Run no dev servers beyond what a task needs, and shut them down afterward. Use distinct ports per worktree.
- Keep context small. Prefer reading targeted ranges over whole large files.

## 3. Phase 0: Baseline and planning (you alone, no worktrees)

1. Run `pnpm verify` and the e2e suite on `main` at HEAD. Record the real pass/fail state in `docs/audits/2026-12-20-ux-specification-audit/baseline.md`. If the baseline is red, fix or quarantine nothing yet. Document it and make "restore green" the first work item.
2. Re-derive the true `register.yml` counts yourself (top-level entries only). Correct the baseline doc's numbers in your plan.
3. Verify each claim in the audit against code. Produce an audit-claim ledger in `decisions.md` with one row per claim: confirmed, disagree (with reason) or already fixed.
4. Write `docs/plans/P006-round10-work-packages.md` and update `backlog.yml` in the repo's format. Each item has an ID, scope, dependencies, owned files, acceptance criteria that can be checked by someone who has read only the PR, and the verification command(s).
5. Do **not** edit `gates.json` to close G17 until you have run its tests and have real passing evidence. Do not fabricate receipt or handover numbers. Follow the repo's process.
6. Leave the untracked `docs/release-notes-v0.1.0-draft.md` out of every PR.
7. Commit Phase 0 docs as a single PR, `round10/plan`. The other work may proceed from it without waiting for merge, using it as the base for stacked branches only where unavoidable.

## 4. Work packages and ordering

Plan these as separate small PRs. Group by lane. A lane is the set of files one Worker owns, and two concurrent Workers never edit the same file. If two items need the same file, serialize them.

**Wave 1 (parallel, low conflict)**
- **R10-01 Toast unification.** One feedback system through the existing `toast.ts` and `renderToastRegion()`. Remove ad-hoc inline `Saved.` and error notices (settings modules, pages, calibration, status, storage, visibility, account, answering, appearance and so on). Add feedback where missing (Download archive, account test actions). Fix the position and style once. Include the `No changes to save.` and `Draft saved/Undo` toasts. Fix the `Restore recommended` "Could not queue site rebuild." error (find the real cause, do not just change the message). Remove duplicate module-level Save buttons on Visibility.
- **R10-02 Quick link fixes.** Today checklist links go to `/admin/entries`, `/admin/settings/answering` and `/admin/settings/backups`. Derive checklist completion from real workspace state, and document where `Needs attention` items come from. Media "Used in N entry" links to the specific entry for N=1 and to a clear list for N>1. Fix the duplicate nav `order`. Do not remove the Import nav item here, since D2 owns that.
- **R10-03 Editor CSS consolidation (behavior-preserving).** Merge the layered editor override sheets (`editor-*.css`, `dfinal-system.css`, `dghl-polish.css`) into one tokenized stylesheet. No visual change except where a screenshot diff shows an existing bug. Capture before and after screenshots as evidence. This must land before any editor visual fix.

**Wave 2 (after Wave 1 PRs are open; respect dependencies)**
- **R10-04 Entries list, Add and Import (D2).** Includes removing the Import nav item.
- **R10-05 About module (D1) and Home nav move.**
- **R10-06 Entry Settings and public alignment.** Hide empty `Claims` and `Evidence` on public pages. Make claims and evidence editable and deletable. Add the `Featured entry` switch wired to the Home featured limit, with a toast on overflow. Make Work/Writing/Build sections route entries to their public pages, and verify it with a test. Verify `Pinned entry slugs` on `/`. Replace the L0–L3 progress meter with one plain-language status line, because the levels drive what Ask may do and the confusion is presentation. Record that decision.
- **R10-07 Structure, Categories and Tags (D3).** Depends on R10-06's data access to Entry Settings.
- **R10-08 Govern clarity.** Add a plain-language JTBD intro to Audit, Calibration, Structure and Status. Wire `Pending proposals` to real data, or replace the hardcoded empty box with an honest explanation. `Settings > Answering` is the single owner of the answering kill-switch. `Status` becomes read-only health plus Rebuild, with a link (and an optional pause using the same API and exact same label). Use the one label "Automated answering" everywhere.
- **R10-09 Editor client split.** Split `apps/web/src/client/admin/editor-page.ts` (save, history, slash, settings, media) with no behavior change. Do this before R10-10.
- **R10-10 Editor fixes.** History icon on new entries (empty state). The History panel updates immediately after Save. Fix the `/` menu not re-opening after text. Fix the media dialog overlay clipping the Close button and the Cancel hover contrast. Make heading levels clearly distinct. Check the Save vs Save Draft vs Save Changes label logic against the intended state machine and document it.
- **R10-11 Row model and floating toolbar** (WP-18.15a/b). Row concept, Cmd+A selects the row and a second Cmd+A selects all, drag to reorder, easy row delete. `Text` and `Button` blocks in `/` and the format bar, and heading split into H1/H2/H3. The floating selection toolbar for Bold, Italic and Link. `/table`, and paste of tables as tables. Quote and Code as row styles. Columns with no background. Split this into 2–3 PRs. It is the largest item.
- **R10-12 Public frame and timeline** (WP-19.2). Center the reading column, make the footer full width like the top nav, and restore drag, wheel and click on the timeline (reference: `decouple example/portfolio-spacetime.html`). Split `public-panels.ts` afterward, as a separate behavior-preserving PR. Check that public styling respects `admin/settings/appearance`.

**Wave 3**
- **R10-13 GFE readiness.** Seed sample Inbox and Booking records when sample content loads. Write the owner walkthrough checklist for a fresh clone. Do not mark GATE-GFE closed. That is the owner's call.

**Out of scope for execution (plan only, record in `backlog.yml` with proposed owners and priority):** WP-20.x, passkeys, GitHub/YouTube connectors, §18.2 evaluation harness, §7 stack verification (queue, OCR, ASR), the RFC process and issue templates, Helm and Neo4j, and the v0.1.0 vs v0.2.0 release-target question. Write a short note flagging that the release target conflict needs the owner's decision.

**Remaining cleanup (separate PRs, no behavior change, after the dependent feature PRs):** move reusable inline `<script>` behavior in admin pages into `apps/web/src/client/admin/` helpers with a shared toast and API bootstrap, and check whether `dual-write-repository.ts` is still needed. Leave `dual-write-repository.ts` alone unless it is provably dead. Never mix cleanup and feature changes in one PR.

## 5. Worker contract

Give each Worker a self-contained brief with: the work-package ID, goal, owned files (and files it must not touch), the relevant owner decisions copied verbatim, acceptance criteria, the commands to run, and these rules:
- Branch `round10/<id>-<slug>` from the latest `main` (or the stated base). Small, reviewable commits.
- Do not edit files outside the lane. If you need a change elsewhere, record it as a follow-up in the PR instead.
- Add or update tests for every behavior change. For UI, add Playwright coverage or a screenshot. No user-facing string changes without updating the string module and its tests.
- Run lint, typecheck and targeted tests. Request the heavy-test lock for `pnpm verify` and e2e before opening the PR.
- Never use `--no-verify`, never skip or delete failing tests to get green, never force-push shared branches, never push to `main`.
- Open the PR as ready-for-review with the template in §7. The PR must stand on its own, because the Verifier sees only the PR and the repo, not your reasoning.

## 6. Verifier contract

After a Worker opens a PR, spawn a fresh Verifier. Give it only: the PR number and diff, the acceptance criteria and the owner decisions relevant to that package, and the verification commands. Do **not** give it the Worker's reasoning or summary. The Verifier must:
1. Check out the PR in its own worktree and run the commands itself (with the heavy-test lock). "The Worker says it passes" is not evidence.
2. Check each acceptance criterion individually and report pass or fail with evidence.
3. Look for regressions outside the lane, scope creep, weakened or deleted tests, hardcoded values, missing empty and error states, and spec contradictions (including breaking profile schema contracts).
4. Post its verdict as a PR comment: `VERIFIED`, or `CHANGES REQUESTED` with a concrete list.

On `CHANGES REQUESTED`, send the list back to a Worker. Allow at most **2 fix rounds** per PR. After that, label the PR `needs-owner`, describe the unresolved issue in the PR, and move on.

## 7. PR template

Title: `[R10-xx] <short outcome>`. Body sections: **Problem** (with audit reference), **What changed**, **Owner decisions applied**, **Acceptance criteria** (checklist), **How to verify** (exact commands and manual steps), **Evidence** (test output summary and screenshots), **Out of scope / follow-ups**, **Risk and rollback**. Keep each PR small enough that an owner can review it in about 15 minutes.

## 8. Honesty rules

- Report only what you ran. Say "not run" where a test was not run. Never infer a pass from a grep.
- Do not mark register or backlog items fixed unless the verified PR fixes them. Update `backlog.yml` and `register.yml` in the repo's format when a PR is verified.
- Record anything surprising, such as bugs found outside scope and audit claims that turned out wrong, in `decisions.md` and not in chat.

## 9. When you may stop and ask the owner

Only for:
- A change that is irreversible or destructive to user data (for example a migration that drops data).
- A true conflict between a binding owner decision and the spec that has no safe default.
- A red baseline that you cannot restore within the scope above.

Otherwise decide, document in `decisions.md`, and continue.

## 10. Finish

When every in-scope PR is `VERIFIED` or `needs-owner`, write `docs/audits/2026-12-20-ux-specification-audit/round10-summary.md` listing PRs in the recommended merge order (with dependencies), each PR's verification status, open `needs-owner` items, the decisions you made, and the deferred plan items. Then stop. Do not merge anything.
