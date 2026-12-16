# Screen Brief — Public Ask Chat, Narrowing & Empty States (WP-19.1e)

- **Work Package:** WP-19.1e (Public: Ask as chat, empty states, spacetime audit; V126–V133)
- **Mode:** Expressive (public surface; new components permitted with brief + variant ledger entries, tokens only, L7 allowlist flat)
- **Status:** Superseded in part by ADR-029 & Round 10 (F4, F5, F6): Narrow popover and echo line replaced by ValueChips above composer; no suggested prompts (V129); composer caption left-aligned (V150). Kept for historical context.

## 1. Purpose

Upgrade the public Ask side panel (`320px` desktop, overlay sheet below `1024px`) from a single-shot form into a multi-turn grounded conversation (`ChatThread`, `ChatMessage`, `Composer`) with value-level facet narrowing, mid-thread context dividers, explicit message states, and tab-scoped `sessionStorage` persistence. Unify public empty states (`empty` vs `no-results`) and guarantee a truly empty fresh install.

## 2. New Public Components (Rule of Two + Variant Ledger)

| Component | `data-c` | Variants | Tokens used |
| --- | --- | --- | --- |
| `ChatThread` | `ChatThread` | `default`, `empty` | `--pub-space-thread-gap`, `--pub-space-stack-md` |
| `ChatMessage` | `ChatMessage` | `visitor`, `system` (`welcome`, `pending`, `answered`, `no-answer`, `error`, `rate-limited`, `resting`) | `--pub-color-surface-message-visitor`, `--pub-color-surface-message-system`, `--pub-radius-panel-card` (12px), `--pub-font-family-prose`, `--pub-font-size-body`, `--pub-font-size-caption` |
| `Composer` | `Composer` | `active`, `disabled` | `--pub-radius-panel-card` (12px), `--pub-size-composer-max-height` (144px), `--pub-size-icon-btn` (44px), `--pub-color-border-rule`, `--pub-color-accent-primary` |

### Critical Design Decisions

- **No pills for narrowing (V126):** Multi-value metadata rows (`stack: PostgreSQL 15, PgBouncer, TypeScript`) wrapped inside pills break the shape ladder and conflate display tags with filter controls. Narrowing splits comma-joined values into individual checkbox options grouped by key label inside a popover opened from a `"Narrow"` Text button (`"Narrow · N"` when active) in the composer toolbar. Active selections echo as one secondary line above the composer (`"Narrowed to ..." + Text "Clear"`).
- **Shape ladder (V127):** `Composer` uses container radius `12px` (`--pub-radius-panel-card`), not pill radius. Textarea auto-grows from 1 row up to 6 rows (`--pub-size-composer-max-height: 144px`) via `field-sizing: content` plus JS fallback, then scrolls inside; resize handle disabled.
- **No retroactive re-render (V128):** Changing scope or `as_of` mid-thread appends a quiet divider line (`.pub-chat-divider`). Every system answer displays its `as_of` when not today.
- **Message states (V129):** `pending` (`aria-busy="true"` + spinner), `answered` (serif prose + `"Sources"` links inside message), `no-answer` (+ secondary `"Book a conversation"`), `error` (+ Text `"Retry"`), `rate-limited` (uses `Retry-After`), `resting` (V134). No separate status line; no suggested prompts.
- **Tab persistence (V130):** In memory + `sessionStorage` per tab, cleared by Text `"New conversation"` and on tab close, capped at 10 turns.

## 3. Public Empty States & Fresh Install (V132–V133)

- **`empty` template:** Title `"Nothing published yet"`, description `"{Section} entries appear here once they are published."` derived from `strings.ts` + `docs/design/contract/vocabulary.json`. Zero filters, zero outcome tabs, zero cross-links, zero Ask buttons.
- **`no-results` template:** Title `"No {plural} match these filters"` + Text `"Clear filters"`.
- **Fresh install:** `PUBLIC_OWNER_BIO` and `PUBLIC_OWNER_STATEMENT` default to empty strings so About and Home ship empty until configured. When zero published entries exist, Ask shows an `EmptyState` and a disabled `Composer` with reason `"Questions open once entries are published."`.
