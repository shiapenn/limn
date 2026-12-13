# Admin Navigation Contract (Generated)

> Auto-generated from `docs/design/contract/navigation.json` via `node scripts/generate-navigation`. Do not edit by hand.

## Flows

| Flow | Kind | Route | History Mode | Completion | Consumed Back Target |
| --- | --- | --- | --- | --- | --- |
| `setup` | `wizard` | `/admin/setup` | `push-per-step` | `replace` | `/admin/today` |
| `import` | `wizard` | `/admin/entries/import` | `push-per-step` | `replace` | `/admin/entries/import?result=<jobId>` |
| `contradictions` | `task` | `/admin/audit?status=contradictions` | `push-next-actions` | `push` | `/admin/audit?status=contradictions` |
| `editor-history` | `browse` | `/admin/entries/:id` | `push-next-actions` | `push` | `/admin/entries/:id` |

## Invariants

1. Each wizard step pushes a browser history entry; Previous behaves identically to Back.
2. Entered data survives Back within a wizard flow.
3. Wizard completion replaces the final step history entry (location.replace / history.replaceState).
4. A consumed one-shot or completed wizard state is never reachable by Back (server 302 + Cache-Control: no-store + bfcache pageshow re-check).
5. Leaving a dirty wizard asks once, only when unsaved data would be lost.
6. Next actions from a task or wizard result push forward so Back returns to the result screen.
7. Reloading the browser never loses the active wizard step.
