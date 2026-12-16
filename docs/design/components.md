# Admin Component & Variant Ledger

> Generated from `docs/design/components.json` and `docs/design/variant-ledger.json`.

<!-- VARIANT-LEDGER:START -->
## Variant Ledger (Generated from `components.json` + `variant-ledger.json`)

> Every variant must have at least 2 real production use sites or be removed. (19 variants across 38 registered components.)

### Button — text-danger (`button-text-danger`)
- **Purpose:** Signal irreversible destructive actions inline or at item/section level while preserving quiet visual weight at rest.
- **Anatomy:** `button[data-c='Button'].lp-btn.lp-btn-text.lp-btn-text-danger[data-destructive='true'][data-consequence='irreversible'] > span`
- **Tokens:** `--lp-color-role-danger-fg`, `--surface-l2`, `--lp-space-inset-item-x`, `--lp-size-control-height`, `--lp-font-weight-600`
- **Relations:** ink-edge = contentLeft +/- one-pixel tolerance via outward inline bleed; S4 above standalone section trigger
- **Do:** Use with data-consequence='irreversible' and an ADR-025 confirmation Overlay dialog.
- **Don't:** Never use for reversible actions (use Button[text] + Undo StatusLine) or as a primary fill button outside a confirm dialog.
- **Example state:** `media-unused`
- **Use sites (Rule of Two):** /admin/media (row Delete & Remove unused files) · /admin/settings/account (Revoke API token)

### Item — review | media (`item-review-media`)
- **Purpose:** Structured list rows for import triage (review: excerpt + collapsible details + actions) and uploaded assets (media: square avatar-slot thumbnail + size/date/usage meta).
- **Anatomy:** `div[data-c='Item'][data-variant='review|media'] > (.lp-item-media-row > .lp-item-thumb + .lp-item-content) + .lp-item-actions`
- **Tokens:** `--lp-size-icon-lg`, `--lp-radius-container`, `--lp-space-proximity-1`, `--lp-space-proximity-4`, `--lp-space-stack-field-to-field`
- **Relations:** title->excerpt S1 (S1); excerpt->fields/actions S3 (S3); thumb square avatar-slot radius S2 alt=''
- **Do:** Render exclusively through renderItem() or ITEM_CLIENT_SCRIPT.
- **Don't:** Never hand-assemble .lp-item-* classes in page scripts.
- **Example state:** `media-all`
- **Use sites (Rule of Two):** /admin/import (Step 3 Review items) · /admin/media (All / In use / Unused asset rows)

### Item — selected (current-item bar) (`current-item-bar`)
- **Purpose:** Indicate the currently keyboard-focused or active row in triage and navigation lists.
- **Anatomy:** `.lp-item.is-selected with ::before outward bleed surface and leading accent bar`
- **Tokens:** `--lp-space-inset-item-x`, `--lp-color-fill-accent-tint-1`, `--accent`, `--lp-radius-container`
- **Relations:** surface bleeds S2 outward while ink remains flush on contentLeft
- **Do:** Use for keyboard-navigable triage lists and active entry selection.
- **Don't:** Never shift text ink rightward when selected.
- **Example state:** `import-review`
- **Use sites (Rule of Two):** /admin/import (active triage card) · /admin/entries (active editor drawer entry)

### Choice — selected / trailing indicator (`choice-selected-indicator`)
- **Purpose:** Unified full-width radio/checkbox choice surface with label on the inner content edge and selection indicator trailing on the right.
- **Anatomy:** `label.lp-choice > input.lp-choice-input:checked + (.lp-choice-card-body | .lp-choice-btn-label) + (.lp-choice-check | .lp-choice-radio-dot)`
- **Tokens:** `--accent`, `--lp-color-fill-accent-tint-1`, `--lp-space-inset-item-y`, `--lp-space-inset-section`, `--lp-size-target-min`
- **Relations:** width = container width; label.left = choice.left + paddingLeft (0 leading slot); indicator trailing right
- **Do:** Use the same trailing-indicator layout across all single and multi-select Choices.
- **Don't:** Never reserve an empty leading icon slot before the label.
- **Example state:** `editor-media-decorative-checked`
- **Use sites (Rule of Two):** /admin/entries/:id (Decorative image & Video source Choices) · /admin/settings/visibility (Crawler policy Choices)

### Button — busy (aria-busy='true') (`button-busy`)
- **Purpose:** Communicate in-flight async work without greying out the primary action or losing contrast.
- **Anatomy:** `button[data-c='Button'][aria-busy='true'] > span.lp-btn-spinner(ring + static '...') + span(label)`
- **Tokens:** `--lp-size-icon-sm`, `--lp-border-focus`, `--lp-radius-full`, `--lp-motion-duration-slow`
- **Relations:** no disabled attribute while busy; static '...' under prefers-reduced-motion: reduce
- **Do:** Keep fields read-only and allow Cancel to abort the request while busy.
- **Don't:** Never set disabled alongside aria-busy='true' on an active upload/save button.
- **Example state:** `editor-media-uploading`
- **Use sites (Rule of Two):** /admin/entries/:id (Media dialog Uploading... button) · /admin/quick-log & /admin/settings/storage (Save buttons)

### StatusLabel — In use | Unused | High | Medium | Low | Included | Left out (`status-label-wp18`)
- **Purpose:** Convey per-row state only when siblings differ or a decision outcome changed.
- **Anatomy:** `span[data-c='StatusLabel'].lp-status-indicator > span.lp-status-dot.lp-status-dot-{tone} + span.lp-status-label`
- **Tokens:** `--lp-color-role-ok-fg`, `--lp-color-role-warn-fg`, `--text-muted`, `--lp-font-size-12`
- **Relations:** trailing right edge in Item row >= regular container breakpoint; hidden when filtered to a single status
- **Do:** Use strictly values from STATUS_VOCABULARY and hide when all siblings share the same value.
- **Don't:** Never render static 'Active' badges on every row of a static reference list.
- **Example state:** `import-review`
- **Use sites (Rule of Two):** /admin/media (In use / Unused) · /admin/import (High / Medium / Low / Included / Left out)

### Text — --lp-line-clamp-2 (`line-clamp-2`)
- **Purpose:** Bound multi-line Choice titles and import review excerpts to 2 lines with ellipsis.
- **Anatomy:** `display: -webkit-box; -webkit-line-clamp: var(--lp-line-clamp-2); -webkit-box-orient: vertical; overflow: hidden;`
- **Tokens:** `--lp-line-clamp-2`
- **Relations:** excerpt sits S1 (S1) below title and S3 (S3) above actions/fields
- **Do:** Use for secondary excerpts and choice card titles where full content is accessible on open.
- **Don't:** Never clamp primary visitor questions, answer rules, or contradiction claims.
- **Example state:** `import-review`
- **Use sites (Rule of Two):** packages/ui-admin/src/components/choice/choice.css (.lp-choice-card-title) · packages/ui-admin/src/components/item/item.css (.lp-item-body-clamp-2)

### ActionBar — page | dialog | item (`action-bar-slot`)
- **Purpose:** Standardised action container enforcing primary -> secondary -> text order and responsive full-width vs compact row rules.
- **Anatomy:** `div[data-c='ActionBar'][data-level='page|dialog|item'][data-rel='page-actions|actions'] > Button*`
- **Tokens:** `--lp-space-inline-button-button`, `--lp-space-stack-sibling-to-action-group`, `--lp-space-stack-action-bar-to-feedback`
- **Relations:** S4 (2S1) above ActionBar; S3 (S3) below ActionBar to feedback; max 2 buttons at item level
- **Do:** Use level='dialog' for sticky modal footers, level='page' for form submit bars, level='item' for row actions.
- **Don't:** Never put destructive Remove buttons below Save/Cancel in media edit dialog ActionBars.
- **Example state:** `editor-media-idle`
- **Use sites (Rule of Two):** All admin forms & dialogs · All admin item rows (/admin/media, /admin/import, /admin/audit)

### Overlay — dialog (centred) (`centered-dialog`)
- **Purpose:** Centred modal dialog with viewport-clamped height, scrollable body, and sticky footer ActionBar.
- **Anatomy:** `div[data-c='Overlay'].lp-modal-backdrop > div.lp-dialog-panel > (.lp-stack > .lp-dialog-header + .lp-dialog-body) + .lp-dialog-footer`
- **Tokens:** `--lp-size-dialog-max-w`, `--lp-space-proximity-5`, `--lp-space-inset-section`, `--lp-radius-overlay`, `--lp-elevation-e2`
- **Relations:** centred within one-pixel tolerance vertically when content fits; max-height: calc(100dvh - 2 * S4); height delta idle->error <= 1 helper line
- **Do:** Keep file/field errors inline in the field helper slot so dialog height stays stable.
- **Don't:** Never top-anchor dialogs or inject tall Notices inside the media dialog.
- **Example state:** `editor-media-edit`
- **Use sites (Rule of Two):** /admin/entries/:id (Media insert/edit dialog) · /admin/media & /admin/settings/account (Confirmation dialogs)

### Field — file (`field-file`)
- **Purpose:** Accessible native file input styled as a Secondary button trigger with inline filename/helper and inline file-validation error slot.
- **Anatomy:** `div[data-c='Field'].lp-field.lp-field-file > label.lp-field-label + .lp-field-file-row(input.lp-sr-only + label.lp-btn-secondary + span.lp-field-file-name) + p.lp-field-error[data-scenario='file-validation']`
- **Tokens:** `--lp-space-stack-label-to-control`, `--lp-color-role-danger-fg`, `--lp-font-size-13`
- **Relations:** label->control S2 (S2); error replaces helper text in place (delta <= 1 helper line)
- **Do:** Render oversize, quota, type, and per-file parse errors inline inside the file Field.
- **Don't:** Never add a drop zone inside dialogs or route file errors to a page-top Notice.
- **Example state:** `editor-media-error-oversize`
- **Use sites (Rule of Two):** /admin/entries/:id (Media dialog File field) · /admin/import (Upload files field)

### Panel — timeline | ask (`public-panel`)
- **Purpose:** Full-height equal-width public side panel (Time rail on left, Conversation panel on right) collapsing to a full-height edge strip at desktop breakpoints and opening as an overlay sheet with scrim, focus trap, and Esc close on narrow viewports (V64, V96).
- **Anatomy:** `aside[data-c='Panel'][data-panel='timeline|ask'].pub-side-panel > .pub-side-panel-top(button.pub-panel-toggle + h2) + .pub-side-panel-body`
- **Tokens:** `--pub-size-rail-open`, `--pub-size-panel-open`, `--pub-size-rail-strip`, `--pub-size-story-min`, `--pub-motion-duration-panel`, `--pub-color-surface-paper`, `--pub-color-surface-elevated`, `--pub-color-border-rule`
- **Relations:** top=0 height=100dvh beside header; toggle icon stays inside closed edge strip and open panel top row (no internal close button); push transition uses --pub-motion-duration-panel (zero under reduced motion); Conversation panel z-index above Time rail in overlay mode
- **Do:** Toggle each panel via its own icon in the edge strip / panel top row; render vertical strata timeline in Time rail and chat thread + composer in Ask.
- **Don't:** Never add an internal close button or Open full timeline / Open full Ask page links, and never place panel icons in the desktop header.
- **Example state:** `pub-timeline-panel-open`
- **Use sites (Rule of Two):** Public shell — index pages (/, /work, /writing, /build) · Public shell — reading & detail pages (/work/:slug, /about)

### MenuSheet — default (`public-menu-sheet`)
- **Purpose:** Mobile bottom sheet sliding up from the bottom with three ordered sections: (1) Time rail entry, (2) vertical tab list (About, Work, Writing, Build, Book), (3) Ask entry, with focus trap, Esc dismissal, and focus return (V63).
- **Anatomy:** `div[data-c='MenuSheet'].pub-menu-sheet > .pub-menu-sheet-scrim + div.pub-menu-sheet-panel[role='dialog'] > (.pub-menu-sheet-section[data-section='timeline'] + nav.pub-menu-sheet-nav[data-section='tabs'] + .pub-menu-sheet-section[data-section='ask'])`
- **Tokens:** `--pub-color-surface-canvas`, `--pub-color-border-rule`, `--pub-space-page-margin-compact`, `--pub-size-icon-btn`, `--pub-radius-card`
- **Relations:** opens from mobile header menu icon button below desktop breakpoint; returns focus to menu trigger on Esc or backdrop close
- **Do:** Preserve the three-section order: Time rail entry, vertical tab list, Ask entry.
- **Don't:** Never show the menu button at desktop breakpoint or omit Time rail / Ask entries on mobile.
- **Example state:** `pub-menu-sheet-open`
- **Use sites (Rule of Two):** Public shell mobile index pages · Public shell mobile entry detail pages

### Text — footer-monument (`public-footer-monument`)
- **Purpose:** Giant full-width editorial owner-name wordmark in the public footer between the top copyright/utility row and the horizontal divider + permanent Apache-2.0 attribution (V62).
- **Anatomy:** `footer.pub-footer > .pub-footer-top + p.pub-footer-monument + hr.pub-footer-divider + p.pub-footer-attribution`
- **Tokens:** `--pub-font-family-display`, `--pub-font-size-footer-monument`, `--pub-font-line-monument`, `--pub-font-weight-600`, `--pub-color-text-primary`, `--pub-color-border-rule`
- **Relations:** 2 lines max, zero horizontal overflow across 320/1280/1920 even with a 40-character owner name; owner name resolved from owner-name resolver and non-removable by configuration
- **Do:** Use --pub-font-size-footer-monument and --pub-font-line-monument strictly inside the public footer.
- **Don't:** Never add legacy About/Now/Uses/Book/RSS text links to the footer or allow config to strip the owner name or attribution.
- **Example state:** `pub-footer`
- **Use sites (Rule of Two):** Public shell — index pages (/, /work, /writing, /build) · Public shell — reading & detail pages (/work/:slug, /about)

### toast — neutral | success | danger (`toast-feedback`)
- **Purpose:** Transient action feedback (Inserted, No changes to save, Undo, Draft restored, and async action failures) in a stacked, de-duplicated viewport region without shifting page layout (V65, V88).
- **Anatomy:** `div.lp-toast-region > div[data-c='toast'][data-tone='neutral|success|danger'][role='status|alert'].lp-toast > .lp-toast-message + .lp-toast-actions(Button[text]?, close)`
- **Tokens:** `--lp-z-toast`, `--lp-size-toast-max-w`, `--lp-space-proximity-4`, `--lp-space-proximity-3`, `--lp-motion-duration-base`, `--lp-motion-duration-fast`
- **Relations:** region offset S4; width min(--lp-size-toast-max-w, 100vw - 2*S3); bottom-right at desktop breakpoint, top-centre below; max 3 stacked, de-duplicated, 6s auto-dismiss paused on hover/focus (danger persistent)
- **Do:** Route button-initiated confirmations, undoable removals, draft-restored notices, and async failures through showToast() / renderToast().
- **Don't:** Never inject raw HTML into #ref-status-line or route field validation errors to a Toast.
- **Example state:** `toast-stack`
- **Use sites (Rule of Two):** /admin/entries/:id (No changes to save, Entry unlisted Undo, Image removed Undo, Media Inserted, Draft restored Discard) · /admin/settings/* & /admin/media (Async action failures)

### Panel — strata-list (`public-strata-list`)
- **Purpose:** Vertical editorial strata <ol> inside the Time rail encoding time via proportional vertical spacing, serif year gutter (--pub-size-strata-year-gutter), section-shape markers, and viewing indicator (--pub-border-indicator) (V99, V107).
- **Anatomy:** `ol.pub-strata-list > li.pub-strata-node > a.pub-strata-link > span.pub-strata-year + span.pub-strata-spine(marker) + span.pub-strata-content(title + meta)`
- **Tokens:** `--pub-size-strata-year-gutter`, `--pub-border-indicator`, `--pub-space-stack-xs`, `--pub-space-stack-md`, `--pub-color-accent-primary`, `--pub-color-accent-tint`, `--pub-font-family-display`, `--pub-font-size-caption`
- **Relations:** proportional node spacing clamped to token range; >=6-month gaps show dashed spine + caption label; title -> meta S1; year gutter flush with panel content edge; semantic <ol> serves as the text-equivalent list (V107)
- **Do:** Encode section with both shape (circle/diamond/square) and meta text; keep links progressive-enhancement (?as_of=) on the current page.
- **Don't:** Never reintroduce date inputs, Apply buttons, bordered rows, or a separate list-view toggle.
- **Example state:** `pub-timeline-panel-open`
- **Use sites (Rule of Two):** Public shell Time rail — index & Home pages · Public shell Time rail — entry detail pages

### Notice — time-banner (`public-time-banner`)
- **Purpose:** Slim inline role=status notice at the top of Story when as_of != today, pairing active date text with a Return to now text button (V101).
- **Anatomy:** `div#pub-time-banner[role='status'].pub-time-banner > span.pub-time-banner-text + a#pub-banner-return-now.pub-text-btn`
- **Tokens:** `--pub-color-surface-paper`, `--pub-color-border-rule`, `--pub-color-accent-primary`, `--pub-space-stack-sm`, `--pub-space-stack-md`, `--pub-radius-card`, `--pub-font-size-caption`
- **Relations:** rendered iff as_of != today; paired with accent dot on closed Time rail strip icon
- **Do:** Keep the banner slim and inline at the top of Story; remove it completely at today.
- **Don't:** Never render the time banner when viewing today.
- **Example state:** `pub-time-banner`
- **Use sites (Rule of Two):** Public shell Story — Home and index pages with ?as_of= · Public shell Story — entry detail pages with ?as_of=

### ChatThread — ask-thread (`public-chat-thread`)
- **Purpose:** Scrollable conversation log inside the public Ask panel (role=log, aria-live=polite), anchored to the bottom when short, with quiet mid-thread context dividers (V127, V128).
- **Anatomy:** `div#pub-ask-thread[data-c='ChatThread'][role='log'][aria-live='polite'].pub-chat-thread > (ChatMessage | .pub-chat-divider)*`
- **Tokens:** `--pub-space-thread-gap`, `--pub-space-stack-md`, `--pub-font-size-caption`, `--pub-color-text-secondary`, `--pub-color-border-rule`
- **Relations:** scrolls independently inside Ask panel; context changes append divider without re-rendering prior answers
- **Do:** Keep newest messages at the bottom and anchor short threads to the bottom above the composer.
- **Don't:** Never retroactively re-render prior answers when scope or as-of changes.
- **Example state:** `pub-ask-chat-answered`
- **Use sites (Rule of Two):** Public shell Ask panel — entry detail pages · Public shell Ask panel — Home and index pages

### ChatMessage — visitor-and-system (`public-chat-message`)
- **Purpose:** Visitor (right-aligned, accent-tint, max-width 85%) and system (left-aligned, surface token, serif prose, Sources links + as-of inside) chat messages covering welcome, pending, answered, no-answer, error, rate-limited, and resting states (V127, V129).
- **Anatomy:** `article[data-c='ChatMessage'][data-role='visitor'|'system'].pub-chat-msg > (.pub-chat-msg-meta? + .pub-chat-msg-body + .pub-chat-sources? + .pub-chat-msg-actions?)`
- **Tokens:** `--pub-color-surface-message-visitor`, `--pub-color-surface-message-system`, `--pub-radius-panel-card`, `--pub-font-family-prose`, `--pub-font-size-body`, `--pub-font-size-caption`, `--pub-color-border-rule`
- **Relations:** uses panel-card container radius token; pending sets aria-busy=true; no-answer includes secondary Book a conversation; error includes Text Retry
- **Do:** Show distinct copy from strings for every state and keep Sources links inside the system message.
- **Don't:** Never render a separate status line or suggested prompts.
- **Example state:** `pub-ask-chat-answered`
- **Use sites (Rule of Two):** Public shell Ask panel — entry detail pages · Public shell Ask panel — Home and index pages

### Composer — ask-composer (`public-composer`)
- **Purpose:** Pinned bottom composer using panel-card container radius with auto-growing 1–6 row textarea, Enter/Shift+Enter/IME handling, trailing icon-button Send control, character counter at 80% of 500, and Narrowing checkbox popover toolbar (V126, V127).
- **Anatomy:** `div[data-c='Composer'].pub-composer-wrap > (.pub-narrow-echo? + .pub-composer-toolbar? + form.pub-composer(textarea + button.pub-send-btn))`
- **Tokens:** `--pub-radius-panel-card`, `--pub-size-composer-max-height`, `--pub-size-icon-btn`, `--pub-color-surface-canvas`, `--pub-color-border-rule`, `--pub-color-accent-primary`
- **Relations:** uses panel-card container radius (not pill); textarea grows 1..6 rows then scrolls; no resize handle; narrowing popover splits multi-value facets into individual checkboxes
- **Do:** Use aria-disabled with explicit reason when empty, busy, or zero published entries exist.
- **Don't:** Never render multi-value metadata inside pills or text below caption token floor.
- **Example state:** `pub-ask-chat-narrowing`
- **Use sites (Rule of Two):** Public shell Ask panel — entry detail pages · Public shell Ask panel — Home and index pages

<!-- VARIANT-LEDGER:END -->
