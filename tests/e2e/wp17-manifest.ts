import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export type PageArchetype = 'form' | 'list' | 'detail' | 'review' | 'dashboard';

export type ManifestStateAction =
  | 'none'
  | 'account-recovery-codes'
  | 'account-totp-reenrol'
  | 'account-token-created'
  | 'contradictions-found'
  | 'entries-filtered-public'
  | 'entries-filter-build'
  | 'entries-paged-middle'
  | 'entries-paged-last'
  | 'editor-media-idle'
  | 'editor-media-uploading'
  | 'editor-media-error-oversize'
  | 'editor-media-error-quota'
  | 'editor-media-error-network'
  | 'editor-media-edit'
  | 'editor-media-inserted'
  | 'editor-columns-inserted'
  | 'public-embed-gate-loaded'
  | 'import-review'
  | 'import-done'
  | 'import-file-errors'
  | 'quick-log-saved'
  | 'quick-log-error'
  | 'today-storage-warning'
  | 'settings-storage'
  | 'storage-delete-confirm'
  | 'storage-error-in-use'
  | 'media-delete-confirm'
  | 'editor-media-decorative-checked'
  | 'setup-step-1'
  | 'setup-step-2'
  | 'setup-step-2-url-empty'
  | 'setup-step-3'
  | 'setup-step-3-provider-selected'
  | 'setup-step-3-key-error'
  | 'setup-step-3-connected'
  | 'setup-step-4'
  | 'setup-step-5'
  | 'setup-step-6'
  | 'setup-step-6-preview-editorial'
  | 'setup-step-6-preview-monospace'
  | 'setup-step-6-preview-sans'
  | 'calibration-toggled'
  | 'editor-settings'
  | 'editor-settings-build'
  | 'editor-drawer-launcher'
  | 'toast-undo'
  | 'toast-stack'
  | 'toast-draft-restored'
  | 'toast-failure'
  | 'entries-import-button'
  | 'entries-empty';

export interface ManifestPrecondition {
  selector: string;
  description: string;
  /** Optional selector that this element must stack above (z-index / paint order). */
  aboveSelector?: string;
}

export interface ManifestEntry {
  id: string;
  route: string;
  archetype: PageArchetype;
  stateLabel: string;
  assertion: string;
  checkIds: string[];
  action?: ManifestStateAction;
  /** Whether this entry requires seeded fixture IDs. */
  fixtureKey?:
    | 'bookingPendingId'
    | 'bookingConfirmedId'
    | 'bookingDeclinedId'
    | 'entryId'
    | 'mediaEntryId'
    | 'mediaEntrySlug'
    | 'embedEntrySlug'
    | 'columnsEntryId';
  /** Optional CSS selector marker proving the state renders what it claims. */
  markerSelector?: string;
  /** Optional additional DOM markers for merged states (e.g. public-entry-media). */
  extraMarkers?: string[];
  /** V91: State preconditions verified by navigateToManifestEntry before capture or audit. */
  preconditions?: ManifestPrecondition[];
  /** Whether this state captures an open modal dialog (viewport-sized full-scrim capture, V12/K52). */
  isDialog?: boolean;
}

export interface ManifestFixtures {
  bookingPendingId: string;
  bookingConfirmedId: string;
  bookingDeclinedId: string;
  entryId: string;
  mediaEntryId: string;
  mediaEntrySlug: string;
  embedEntrySlug: string;
  columnsEntryId: string;
  mediaImageId: string;
  mediaVideoId: string;
  unusedMediaId: string;
}

/**
 * Single authoritative route-and-state manifest (WP-17.14 D4).
 * Feeds:
 * - Closed-world adjacency, archetype, item, interaction, and coverage audits (K22–K27)
 * - Contact sheet harness (tests/e2e/wp17-contact-sheets.spec.ts)
 * - scripts/design-audit coverage checks
 */
export const WP17_MANIFEST: ManifestEntry[] = [
  {
    id: 'today',
    route: '/admin',
    archetype: 'dashboard',
    stateLabel: 'Today workspace',
    assertion: 'Dashboard sections of navigable Items with S3 padding and trailing chevron',
    checkIds: ['K22', 'K23', 'K24', 'K27'],
  },
  {
    id: 'today-storage-warning',
    route: '/admin',
    archetype: 'dashboard',
    stateLabel: 'Today workspace (Storage >= 80% warning)',
    assertion: 'Needs attention surfaces storage quota warning item linking to /admin/settings/storage',
    checkIds: ['K22', 'K23', 'K24', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40'],
    action: 'today-storage-warning',
    markerSelector: '#att-storage-quota[href="/admin/media?status=unused"]',
  },
  {
    id: 'entries',
    route: '/admin/entries',
    archetype: 'list',
    stateLabel: 'Entries list (Public filter)',
    assertion: 'List archetype with navigable Items, S1 internal rows, S3 padding, filtered to Published',
    checkIds: ['K22', 'K23', 'K24', 'K27'],
    action: 'entries-filtered-public',
  },
  {
    id: 'entries-filter-build',
    route: '/admin/entries?type=build',
    archetype: 'list',
    stateLabel: 'Entries list (Type = Build)',
    assertion: 'Unified Entries filtered to Build type via ?type=build (WP-18.14a K138/K141)',
    checkIds: ['K138', 'K141', 'K142'],
    action: 'entries-filter-build',
    markerSelector: '#entries-filter-type',
  },
  {
    id: 'entries-paged-first',
    route: '/admin/entries?page=1',
    archetype: 'list',
    stateLabel: 'Entries list (Paged: first page)',
    assertion: 'Pager on single row, prev disabled, next enabled, regular/compact tabular summary',
    checkIds: ['K36', 'K37', 'K38', 'K39', 'K40', 'K41'],
  },
  {
    id: 'entries-paged-middle',
    route: '/admin/entries?page=2',
    archetype: 'list',
    stateLabel: 'Entries list (Paged: middle page)',
    assertion: 'Pager on single row, prev enabled, next enabled, regular/compact tabular summary',
    checkIds: ['K36', 'K37', 'K38', 'K39', 'K40', 'K41'],
  },
  {
    id: 'entries-paged-last',
    route: '/admin/entries?page=3',
    archetype: 'list',
    stateLabel: 'Entries list (Paged: last page)',
    assertion: 'Pager on single row, prev enabled, next disabled, regular/compact tabular summary',
    checkIds: ['K36', 'K37', 'K38', 'K39', 'K40', 'K41'],
  },
  {
    id: 'inbox',
    route: '/admin/inbox',
    archetype: 'list',
    stateLabel: 'Inbox list',
    assertion: 'List archetype with tabs, unclamped content titles, trailing chevron',
    checkIds: ['K22', 'K23', 'K24', 'K27'],
  },
  {
    id: 'bookings-list',
    route: '/admin/bookings',
    archetype: 'list',
    stateLabel: 'Bookings list',
    assertion: 'Merged 2-line meta, trailing chevron + whole-row hit target, S3 to ActionBar',
    checkIds: ['K22', 'K23', 'K24', 'K26', 'K27'],
  },
  {
    id: 'booking-detail-pending',
    route: '/admin/bookings/:id',
    archetype: 'detail',
    stateLabel: 'Booking detail (Pending)',
    assertion: 'Decision bar directly under header, single 6-row definition list, humanised values, History',
    checkIds: ['K22', 'K23', 'K26', 'K27'],
    fixtureKey: 'bookingPendingId',
  },
  {
    id: 'booking-detail-confirmed',
    route: '/admin/bookings/:id',
    archetype: 'detail',
    stateLabel: 'Booking detail (Confirmed)',
    assertion: 'Decision bar with Cancel directly under header, single definition list, History',
    checkIds: ['K22', 'K23', 'K26', 'K27'],
    fixtureKey: 'bookingConfirmedId',
  },
  {
    id: 'booking-detail-declined',
    route: '/admin/bookings/:id',
    archetype: 'detail',
    stateLabel: 'Booking detail (Declined)',
    assertion: 'No action bar when terminal, single definition list, History',
    checkIds: ['K22', 'K23', 'K26', 'K27'],
    fixtureKey: 'bookingDeclinedId',
  },
  {
    id: 'audit-rules',
    route: '/admin/audit?status=proposed',
    archetype: 'review',
    stateLabel: 'Audit answer rules (Proposed)',
    assertion: 'Review archetype tabs + list of rule items with S3 to ActionBar',
    checkIds: ['K22', 'K23', 'K24', 'K27'],
  },
  {
    id: 'contradictions-found',
    route: '/admin/audit?status=contradictions',
    archetype: 'review',
    stateLabel: 'Contradictions (Found)',
    assertion: 'Item header "{N}% likely conflict", action-link eyebrow, equal-date "Same time" + disabled Keep newer',
    checkIds: ['K22', 'K23', 'K24', 'K26', 'K27'],
    action: 'contradictions-found',
  },
  {
    id: 'calibration',
    route: '/admin/calibration',
    archetype: 'form',
    stateLabel: 'Calibration settings',
    assertion: 'Form archetype with S3 heading->first and S4 sibling->action group',
    checkIds: ['K22', 'K23', 'K27'],
  },
  {
    id: 'structure',
    route: '/admin/structure',
    archetype: 'list',
    stateLabel: 'Structure overview (read-only reference)',
    assertion: 'Form archetype sections with S3 heading->first and S5 section->section',
    checkIds: ['K22', 'K23', 'K27'],
  },
  {
    id: 'status',
    route: '/admin/status',
    archetype: 'dashboard',
    stateLabel: 'System status',
    assertion: 'Dashboard sections of operational items with S3 padding',
    checkIds: ['K22', 'K23', 'K24', 'K27'],
  },
  {
    id: 'pages',
    route: '/admin/pages',
    archetype: 'list',
    stateLabel: 'Pages management',
    assertion: 'List archetype of public pages',
    checkIds: ['K22', 'K23', 'K24', 'K27'],
  },
  {
    id: 'import-add',
    route: '/admin/entries/import',
    archetype: 'form',
    stateLabel: 'Import entries (Step 1 of 2: Add material)',
    assertion: '2-step Import Add material with persistent supported-types hint above result and no Load sample button (V77/K112)',
    checkIds: ['K22', 'K23', 'K27', 'K112'],
    markerSelector: '#import-step-add:not(.lp-is-hidden) #import-files-hint',
    preconditions: [
      { selector: '#import-step-add:not(.lp-is-hidden)', description: 'Import Step 1 Add material panel must be visible' },
      { selector: '#import-files-hint', description: 'Supported-types hint must be visible' },
    ],
  },
  {
    id: 'import-review',
    route: '/admin/entries/import',
    archetype: 'form',
    stateLabel: 'Import entries (Step 2 of 2: Settings)',
    assertion: 'Settings step shows selected files summary, file list, batch entry settings, and Import CTA (D2/V77/K112)',
    checkIds: ['K22', 'K23', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40', 'K112', 'K113'],
    action: 'import-review',
    markerSelector: '#import-step-settings:not(.lp-is-hidden) #import-settings-summary',
    preconditions: [
      { selector: '#import-step-settings:not(.lp-is-hidden)', description: 'Import Step 2 Settings panel must be visible' },
      { selector: '#import-settings-files-list [data-c="Item"]', description: 'At least one uploaded file item must be rendered' },
    ],
  },
  {
    id: 'import-done',
    route: '/admin/entries/import',
    archetype: 'form',
    stateLabel: 'Import entries (Done screen)',
    assertion: 'Dedicated Done screen with View entries CTA and next steps (V77/K112)',
    checkIds: ['K22', 'K23', 'K24', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40', 'K112'],
    action: 'import-done',
    markerSelector: '#import-step-done:not(.lp-is-hidden) #btn-import-view-entries',
    preconditions: [
      { selector: '#import-step-done:not(.lp-is-hidden)', description: 'Import Done screen must be visible' },
      { selector: '#btn-import-view-entries', description: 'View entries CTA must be visible' },
    ],
  },
  {
    id: 'import-file-errors',
    route: '/admin/entries/import',
    archetype: 'form',
    stateLabel: 'Import entries (Per-file upload errors)',
    assertion: 'Supported-types hint stacked above N documents parsed, M errors and per-file errors (V77/K112)',
    checkIds: ['K22', 'K23', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40', 'K57', 'K112'],
    action: 'import-file-errors',
    markerSelector: '#import-files-errors[data-scenario="file-validation"]:not([hidden])',
    preconditions: [
      { selector: '#import-files-hint', description: 'Supported-types hint must remain visible after error' },
      { selector: '#import-files-status:not([hidden])', description: 'Parsed/errors status line must be visible' },
      { selector: '#import-files-errors:not([hidden])', description: 'Per-file errors list must be visible' },
    ],
  },
  {
    id: 'quick-log',
    route: '/admin/quick-log',
    archetype: 'form',
    stateLabel: 'Quick Log capture',
    assertion: 'Mobile-first 4-field form archetype with single primary Save button',
    checkIds: ['K22', 'K23', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40'],
    markerSelector: '#quick-log-form #btn-ql-save',
  },
  {
    id: 'quick-log-saved',
    route: '/admin/quick-log',
    archetype: 'form',
    stateLabel: 'Quick Log (Saved StatusLine)',
    assertion: 'Saving quick log resets fields and shows StatusLine below ActionBar',
    checkIds: ['K22', 'K23', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40'],
    action: 'quick-log-saved',
    markerSelector: '#ql-status:not(.lp-is-hidden)',
  },
  {
    id: 'quick-log-error',
    route: '/admin/quick-log',
    archetype: 'form',
    stateLabel: 'Quick Log (Validation error)',
    assertion: 'Submitting empty What happened marks aria-invalid and renders inline field error (no Notice)',
    checkIds: ['K22', 'K23', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40', 'K57'],
    action: 'quick-log-error',
    markerSelector: '#ql-happened-error[data-scenario="field-validation"]:not([hidden])',
  },
  {
    id: 'settings-index',
    route: '/admin/settings',
    archetype: 'list',
    stateLabel: 'Settings index',
    assertion: 'List archetype of navigable module items with trailing chevron',
    checkIds: ['K22', 'K23', 'K24', 'K27'],
  },
  {
    id: 'settings-account',
    route: '/admin/settings/account',
    archetype: 'form',
    stateLabel: 'Account (default + active tokens)',
    assertion: 'Security section with 3 Subsections, S3 heading->first everywhere, Active tokens List at S3',
    checkIds: ['K22', 'K23', 'K24', 'K27'],
  },
  {
    id: 'account-recovery-codes',
    route: '/admin/settings/account',
    archetype: 'form',
    stateLabel: 'Account (Recovery codes revealed)',
    assertion: 'Single-container Credential with internal warning header, borderless codes, nesting depth <= 2',
    checkIds: ['K22', 'K23', 'K26', 'K27'],
    action: 'account-recovery-codes',
  },
  {
    id: 'account-totp',
    route: '/admin/settings/account',
    archetype: 'form',
    stateLabel: 'Account (TOTP re-enrol)',
    assertion: 'Progressive reveal QR + single Credential manual key + 6-digit code field',
    checkIds: ['K22', 'K23', 'K26', 'K27'],
    action: 'account-totp-reenrol',
  },
  {
    id: 'account-token-created',
    route: '/admin/settings/account',
    archetype: 'form',
    stateLabel: 'Account (API token created)',
    assertion: 'Single-container Credential with internal warning header, Copy in footer, Active tokens S3',
    checkIds: ['K22', 'K23', 'K24', 'K26', 'K27'],
    action: 'account-token-created',
  },
  {
    id: 'settings-answering',
    route: '/admin/settings/answering',
    archetype: 'form',
    stateLabel: 'Answering settings',
    assertion: 'Form archetype with S3 heading->first and S4 sibling->ActionBar',
    checkIds: ['K22', 'K23', 'K27'],
  },
  {
    id: 'settings-appearance',
    route: '/admin/settings/appearance',
    archetype: 'form',
    stateLabel: 'Appearance settings',
    assertion: 'Form archetype with Choice cards and S3/S4 rhythm',
    checkIds: ['K22', 'K23', 'K27'],
  },
  {
    id: 'settings-storage',
    route: '/admin/settings/storage',
    archetype: 'form',
    stateLabel: 'Settings — Storage',
    assertion: 'Def rows Stored on and Used (IEC formatBytes), Manage files link, Upload limits form with Save last',
    checkIds: ['K22', 'K23', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40', 'K61'],
    action: 'settings-storage',
    markerSelector: '#storage-usage-summary[data-storage-loaded="true"]',
  },
  {
    id: 'media-all',
    route: '/admin/media',
    archetype: 'list',
    stateLabel: 'Media — All files',
    assertion: 'Item[media] with 48x48 thumbnails, size/date/usage meta, Delete only on Unused rows',
    checkIds: ['K22', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40', 'K61', 'K64', 'K65'],
    action: 'media-loaded',
    markerSelector: '#media-list-container[data-media-loaded="true"] [data-c="Item"][data-variant="media"]',
  },
  {
    id: 'media-in-use',
    route: '/admin/media?status=in-use',
    archetype: 'list',
    stateLabel: 'Media — In use filter',
    assertion: 'Single-status filter hides StatusLabel and offers no Delete on In-use rows',
    checkIds: ['K22', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40', 'K62', 'K64', 'K65'],
    action: 'media-loaded',
    markerSelector: '#media-list-container[data-media-loaded="true"] [data-media-in-use="true"]',
  },
  {
    id: 'media-unused',
    route: '/admin/media?status=unused',
    archetype: 'list',
    stateLabel: 'Media — Unused filter',
    assertion: 'Unused filter hides StatusLabel, shows Delete per row and Remove N unused files S4 below list',
    checkIds: ['K22', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40', 'K61', 'K63', 'K65'],
    action: 'media-loaded',
    markerSelector: '#media-list-container[data-media-loaded="true"] [data-media-unused="true"]',
  },
  {
    id: 'media-delete-confirm',
    route: '/admin/media?status=unused',
    archetype: 'list',
    stateLabel: 'Media — Delete confirmation dialog',
    assertion: 'Centred ADR-025 Overlay dialog confirming permanent deletion of an unused media file',
    checkIds: ['K22', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40', 'K55'],
    action: 'media-delete-confirm',
    markerSelector: '#media-delete-dialog:not([hidden]) #btn-media-delete-confirm',
    isDialog: true,
  },
  {
    id: 'settings-backups',
    route: '/admin/settings/backups',
    archetype: 'form',
    stateLabel: 'Backups settings',
    assertion: 'Form archetype with S3 heading->first',
    checkIds: ['K22', 'K23', 'K27'],
  },
  {
    id: 'settings-visibility',
    route: '/admin/settings/visibility',
    archetype: 'form',
    stateLabel: 'Visibility settings',
    assertion: 'Form archetype with S3 heading->first',
    checkIds: ['K22', 'K23', 'K27'],
  },
  {
    id: 'gallery',
    route: '/admin/_gallery',
    archetype: 'dashboard',
    stateLabel: 'Design system gallery + State Matrix',
    assertion: 'Tonal hover/active ladder, unified unclipped focus ring, distinct disabled Choice',
    checkIds: ['K25', 'K27'],
  },
  // WP-18.4 / WP-18.10 Editor Media Dialog, Columns & Public Media States
  {
    id: 'editor-media-idle',
    route: '/admin/entries/:id',
    archetype: 'form',
    stateLabel: 'Editor media dialog (Idle)',
    assertion: 'Centred Overlay dialog with Field[file], Alt text, unified Decorative Choice, Caption, Insert->Cancel ActionBar',
    checkIds: ['K22', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40', 'K55', 'K56'],
    action: 'editor-media-idle',
    fixtureKey: 'mediaEntryId',
    markerSelector: '#ref-media-dialog[data-media-state="idle"]:not([hidden])',
    isDialog: true,
  },
  {
    id: 'editor-media-decorative-checked',
    route: '/admin/entries/:id',
    archetype: 'form',
    stateLabel: 'Editor media dialog (Decorative checked)',
    assertion: 'Decorative Choice selected with trailing check; Alt disabled, cleared, and required star hidden',
    checkIds: ['K22', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40', 'K56'],
    action: 'editor-media-decorative-checked',
    fixtureKey: 'mediaEntryId',
    markerSelector: '#ref-media-decorative:checked',
    isDialog: true,
  },
  {
    id: 'editor-media-uploading',
    route: '/admin/entries/:id',
    archetype: 'form',
    stateLabel: 'Editor media dialog (Uploading > 1s)',
    assertion: 'aria-busy=true on primary button without disabled, 16px spinner, Uploading... label',
    checkIds: ['K22', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40', 'K60'],
    action: 'editor-media-uploading',
    fixtureKey: 'mediaEntryId',
    markerSelector: '#ref-media-dialog[data-media-state="uploading"] #ref-media-submit[aria-busy="true"]',
    isDialog: true,
  },
  {
    id: 'editor-media-error-oversize',
    route: '/admin/entries/:id',
    archetype: 'form',
    stateLabel: 'Editor media dialog (Error: oversize)',
    assertion: 'Inline danger helper error inside File field (no Notice, height delta <= 1 helper line)',
    checkIds: ['K22', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40', 'K55', 'K57'],
    action: 'editor-media-error-oversize',
    fixtureKey: 'mediaEntryId',
    markerSelector: '#ref-media-file-error[data-scenario="file-validation"]:not([hidden])',
    isDialog: true,
  },
  {
    id: 'editor-media-error-quota',
    route: '/admin/entries/:id',
    archetype: 'form',
    stateLabel: 'Editor media dialog (Error: quota)',
    assertion: 'Inline danger helper error inside File field explaining storage quota reached',
    checkIds: ['K22', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40', 'K57'],
    action: 'editor-media-error-quota',
    fixtureKey: 'mediaEntryId',
    markerSelector: '#ref-media-file-error[data-scenario="file-validation"]:not([hidden])',
    isDialog: true,
  },
  {
    id: 'editor-media-error-network',
    route: '/admin/entries/:id',
    archetype: 'form',
    stateLabel: 'Editor media dialog (Error: network)',
    assertion: 'Inline danger helper error inside File field explaining network upload failure',
    checkIds: ['K22', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40', 'K57'],
    action: 'editor-media-error-network',
    fixtureKey: 'mediaEntryId',
    markerSelector: '#ref-media-file-error[data-scenario="file-validation"]:not([hidden])',
    isDialog: true,
  },
  {
    id: 'editor-media-edit',
    route: '/admin/entries/:id',
    archetype: 'form',
    stateLabel: 'Editor media dialog (Edit mode)',
    assertion: 'Edit mode shows 16:9 preview, inline Replace and Remove from entry, Save/Cancel ActionBar',
    checkIds: ['K22', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40', 'K59'],
    action: 'editor-media-edit',
    fixtureKey: 'mediaEntryId',
    markerSelector: '#ref-media-dialog[data-media-mode="edit"] #ref-media-preview-img',
    isDialog: true,
  },
  {
    id: 'editor-media-inserted',
    route: '/admin/entries/:id',
    archetype: 'form',
    stateLabel: 'Editor with inserted media blocks',
    assertion: 'Inserted image and video blocks render cleanly with Edit button and no drag handles',
    checkIds: ['K22', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40'],
    action: 'editor-media-inserted',
    fixtureKey: 'mediaEntryId',
    markerSelector: '.lp-editor-media-block[data-media-node="image"]',
  },
  {
    id: 'editor-columns-inserted',
    route: '/admin/entries/:id',
    archetype: 'form',
    stateLabel: 'Editor with inserted columns directive',
    assertion: 'Inserted 2-column directive renders editable .lp-editor-columns grid in editor canvas',
    checkIds: ['K22', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40'],
    action: 'editor-columns-inserted',
    fixtureKey: 'columnsEntryId',
    markerSelector: '.ProseMirror .lp-editor-columns[data-cols="2"] > .lp-editor-column',
  },
  {
    id: 'public-entry-media',
    route: '/work/:slug',
    archetype: 'detail',
    stateLabel: 'Public entry with image, video & columns',
    assertion: 'Real synthetic image, playable MP4 video, and responsive .pub-columns grid render with distinct DOM markers',
    checkIds: ['K22', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40'],
    fixtureKey: 'mediaEntrySlug',
    markerSelector: '.pub-media[data-pub-media="image"] img[width][height][loading="lazy"]',
    extraMarkers: [
      '.pub-media[data-pub-media="video"] video[controls][preload="auto"][aria-label]',
      '[data-pub-columns="true"]',
    ],
  },
  {
    id: 'public-embed-gate-unloaded',
    route: '/work/:slug',
    archetype: 'detail',
    stateLabel: 'Public embed gate (Unloaded)',
    assertion: 'Static placeholder with zero iframe/third-party requests before click',
    checkIds: ['K22', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40'],
    fixtureKey: 'embedEntrySlug',
    markerSelector: '.pub-embed-gate[data-embed-state="unloaded"] .pub-embed-load-btn',
  },
  {
    id: 'public-embed-gate-loaded',
    route: '/work/:slug',
    archetype: 'detail',
    stateLabel: 'Public embed gate (Loaded on stub host)',
    assertion: 'Clicking Load video creates iframe pointed at configured stub host',
    checkIds: ['K22', 'K27', 'K36', 'K37', 'K38', 'K39', 'K40'],
    action: 'public-embed-gate-loaded',
    fixtureKey: 'embedEntrySlug',
    markerSelector: '.pub-embed-gate[data-embed-state="loaded"] iframe.pub-embed-frame',
  },
  // WP-18.13d manifest additions (13 states)
  {
    id: 'setup-step-2',
    route: '/admin/setup?step=2',
    archetype: 'form',
    stateLabel: 'Setup Step 2 (Hosting)',
    assertion: 'Hosting recommended option preselected via :has(:checked), no .is-selected',
    checkIds: ['K90', 'K91'],
    action: 'setup-step-2',
    markerSelector: '#wizard-step-2:not(.lp-is-hidden)',
  },
  {
    id: 'setup-step-3',
    route: '/admin/setup?step=3',
    archetype: 'form',
    stateLabel: 'Setup Step 3 (Providers)',
    assertion: 'Providers preselects nothing on initial load (V70/K91)',
    checkIds: ['K90', 'K91'],
    action: 'setup-step-3',
    markerSelector: '#wizard-step-3:not(.lp-is-hidden)',
  },
  {
    id: 'setup-step-4',
    route: '/admin/setup?step=4',
    archetype: 'form',
    stateLabel: 'Setup Step 4 (Notifications)',
    assertion: 'Notifications step rendered cleanly',
    checkIds: ['K90'],
    action: 'setup-step-4',
    markerSelector: '#wizard-step-4:not(.lp-is-hidden)',
  },
  {
    id: 'setup-step-5',
    route: '/admin/setup?step=5',
    archetype: 'form',
    stateLabel: 'Setup Step 5 (Backups)',
    assertion: 'Backups step rendered cleanly',
    checkIds: ['K90'],
    action: 'setup-step-5',
    markerSelector: '#wizard-step-5:not(.lp-is-hidden)',
  },
  {
    id: 'setup-step-6',
    route: '/admin/setup?step=6',
    archetype: 'form',
    stateLabel: 'Setup Step 6 (Theme)',
    assertion: 'Theme preselects nothing on initial load (V70/K91)',
    checkIds: ['K90', 'K91'],
    action: 'setup-step-6',
    markerSelector: '#wizard-step-6:not(.lp-is-hidden)',
  },
  {
    id: 'calibration-toggled',
    route: '/admin/calibration',
    archetype: 'form',
    stateLabel: 'Calibration (toggles changed)',
    assertion: 'Multi-select calibration switches toggle independently via :has(:checked)',
    checkIds: ['K90', 'K91'],
    action: 'calibration-toggled',
    markerSelector: '#calibration-mechanisms-section .lp-choice-input:checked',
  },
  {
    id: 'editor-new-empty',
    route: '/admin/entries/new',
    archetype: 'form',
    stateLabel: 'Editor (new empty entry)',
    assertion: 'New empty editor canvas with toolbar and format bar',
    checkIds: ['K95'],
    markerSelector: '#ref-editor-form',
  },
  {
    id: 'editor-settings',
    route: '/admin/entries/:id',
    archetype: 'form',
    stateLabel: 'Editor (Settings tab)',
    assertion: 'Editor Settings view open with visibility/metadata fields',
    checkIds: ['K90', 'K95'],
    action: 'editor-settings',
    fixtureKey: 'entryId',
    markerSelector: '#ref-settings-view:not([hidden])',
  },
  {
    id: 'editor-settings-build',
    route: '/admin/entries/:id',
    archetype: 'form',
    stateLabel: 'Editor (Settings tab — Build type)',
    assertion: 'Editor Settings tab with Type = Build showing #ref-build-section (Cover + Primary/Secondary CTAs, WP-18.14a K140/K143)',
    checkIds: ['K140', 'K143'],
    action: 'editor-settings-build',
    fixtureKey: 'entryId',
    markerSelector: '#ref-build-section:not([hidden])',
  },
  {
    id: 'editor-drawer-launcher',
    route: '/admin/entries/:id',
    archetype: 'form',
    stateLabel: 'Editor (drawer + launcher open)',
    assertion: 'Launcher panel sits above editor drawer on z-ladder (V72/K95/V91)',
    checkIds: ['K95', 'K104'],
    action: 'editor-drawer-launcher',
    fixtureKey: 'entryId',
    markerSelector: '#lp-launcher-panel:not([hidden])',
    preconditions: [
      { selector: '#ref-entries-drawer:not([hidden])', description: 'Editor entries drawer must be open and visible' },
      { selector: '#lp-launcher-panel:not([hidden])', description: 'Launcher panel must be open and above the editor drawer', aboveSelector: '#ref-entries-drawer' },
    ],
  },
  {
    id: 'toast-undo',
    route: '/admin/entries/:id',
    archetype: 'form',
    stateLabel: 'Toast (Undo action)',
    assertion: 'Neutral toast with Undo action button in toast region (V65/V88)',
    checkIds: ['K92', 'K93'],
    action: 'toast-undo',
    fixtureKey: 'entryId',
    markerSelector: '[data-c="toast"][data-tone="neutral"] .lp-toast-action',
  },
  {
    id: 'toast-stack',
    route: '/admin/entries/:id',
    archetype: 'form',
    stateLabel: 'Toast (stack of 3)',
    assertion: 'Three stacked toasts (neutral, success, danger) in toast region (V65/V88)',
    checkIds: ['K92'],
    action: 'toast-stack',
    fixtureKey: 'entryId',
    markerSelector: '[data-c="toast"][data-tone="danger"]',
  },
  {
    id: 'toast-draft-restored',
    route: '/admin/entries/:id',
    archetype: 'form',
    stateLabel: 'Toast (Draft restored)',
    assertion: 'Draft restored toast with Discard action (V65/V88)',
    checkIds: ['K92', 'K93'],
    action: 'toast-draft-restored',
    fixtureKey: 'entryId',
    markerSelector: '[data-c="toast"] .lp-toast-action',
  },
  {
    id: 'toast-failure',
    route: '/admin/entries/:id',
    archetype: 'form',
    stateLabel: 'Toast (Async failure)',
    assertion: 'Persistent danger toast with role="alert" (V65/V88)',
    checkIds: ['K92', 'K93'],
    action: 'toast-failure',
    fixtureKey: 'entryId',
    markerSelector: '[data-c="toast"][data-tone="danger"][role="alert"]',
  },
  // WP-18.13e Setup, Settings > Site, Import & Entries states (with V91 preconditions)
  {
    id: 'setup-step-1',
    route: '/admin/setup?step=1',
    archetype: 'form',
    stateLabel: 'Setup Step 1 (Account + optional Your name)',
    assertion: 'Step 1 includes optional Your name field above username/password (WP-18.13e/K106)',
    checkIds: ['K106', 'K107'],
    action: 'setup-step-1',
    markerSelector: '#wizard-step-1:not(.lp-is-hidden) #setup-owner-name',
    preconditions: [
      { selector: '#wizard-step-1:not(.lp-is-hidden)', description: 'Step 1 must be visible' },
      { selector: '#setup-owner-name', description: 'Optional Your name field must be visible' },
    ],
  },
  {
    id: 'setup-step-2-url-empty',
    route: '/admin/setup?step=2',
    archetype: 'form',
    stateLabel: 'Setup Step 2 (Hosting with empty Public Web Address)',
    assertion: 'Public Web Address is optional with helper and Continue enabled (K106)',
    checkIds: ['K106', 'K107'],
    action: 'setup-step-2-url-empty',
    markerSelector: '#wizard-step-2:not(.lp-is-hidden) #setup-origin-url',
    preconditions: [
      { selector: '#wizard-step-2:not(.lp-is-hidden)', description: 'Step 2 must be visible' },
      { selector: '#setup-origin-url', description: 'Optional Public Web Address field must be visible' },
    ],
  },
  {
    id: 'setup-step-3-provider-selected',
    route: '/admin/setup?step=3',
    archetype: 'form',
    stateLabel: 'Setup Step 3 (Provider selected — progressive reveal)',
    assertion: 'Choosing non-Local provider reveals Choice models, API key, Secondary Test and save, and not-connected warning (V93/K108/K109)',
    checkIds: ['K108', 'K109'],
    action: 'setup-step-3-provider-selected',
    markerSelector: '#setup-provider-details:not([hidden]) #lp-provider-test-save',
    preconditions: [
      { selector: '#setup-provider-details:not([hidden])', description: 'Progressive reveal details must be visible' },
      { selector: '#setup-provider-model-choice', description: 'Model Choice group must be visible' },
      { selector: '#setup-provider-warning:not([hidden])', description: 'Not-connected warning must be visible above Continue' },
    ],
  },
  {
    id: 'setup-step-3-key-error',
    route: '/admin/setup?step=3',
    archetype: 'form',
    stateLabel: 'Setup Step 3 (Provider key error inline)',
    assertion: 'Failed Test and save renders plain mapped error inline under API key field (V93/K108)',
    checkIds: ['K108'],
    action: 'setup-step-3-key-error',
    markerSelector: '#lp-provider-key-error:not([hidden])',
    preconditions: [
      { selector: '#lp-provider-key-error:not([hidden])', description: 'Inline key error must be visible under key field' },
      { selector: '#setup-provider-warning:not([hidden])', description: 'Not-connected warning must remain visible' },
    ],
  },
  {
    id: 'setup-step-3-connected',
    route: '/admin/setup?step=3',
    archetype: 'form',
    stateLabel: 'Setup Step 3 (Provider connected)',
    assertion: 'Successful Test and save displays Connected StatusLine and hides warning (V93/K108)',
    checkIds: ['K108'],
    action: 'setup-step-3-connected',
    markerSelector: '#setup-provider-status.lp-status-line-ok',
    preconditions: [
      { selector: '#setup-provider-status.lp-status-line-ok', description: 'Connected StatusLine must be visible' },
    ],
  },
  {
    id: 'setup-step-6-preview-editorial',
    route: '/admin/setup?step=6',
    archetype: 'form',
    stateLabel: 'Setup Step 6 (Theme preview: Editorial Classic)',
    assertion: 'Scoped preview renders Editorial Classic font tokens with single CTA (K110)',
    checkIds: ['K110'],
    action: 'setup-step-6-preview-editorial',
    markerSelector: '#setup-theme-preview[data-theme-preview="editorial-classic"]',
    preconditions: [
      { selector: '#setup-theme-preview[data-theme-preview="editorial-classic"]', description: 'Editorial Classic preview must be active' },
    ],
  },
  {
    id: 'setup-step-6-preview-monospace',
    route: '/admin/setup?step=6',
    archetype: 'form',
    stateLabel: 'Setup Step 6 (Theme preview: Modern Monospace)',
    assertion: 'Scoped preview renders Modern Monospace font tokens with single CTA (K110)',
    checkIds: ['K110'],
    action: 'setup-step-6-preview-monospace',
    markerSelector: '#setup-theme-preview[data-theme-preview="modern-monospace"]',
    preconditions: [
      { selector: '#setup-theme-preview[data-theme-preview="modern-monospace"]', description: 'Modern Monospace preview must be active' },
    ],
  },
  {
    id: 'setup-step-6-preview-sans',
    route: '/admin/setup?step=6',
    archetype: 'form',
    stateLabel: 'Setup Step 6 (Theme preview: Minimalist Sans)',
    assertion: 'Scoped preview renders Minimalist Sans font tokens with single CTA (K110)',
    checkIds: ['K110'],
    action: 'setup-step-6-preview-sans',
    markerSelector: '#setup-theme-preview[data-theme-preview="minimalist-sans"]',
    preconditions: [
      { selector: '#setup-theme-preview[data-theme-preview="minimalist-sans"]', description: 'Minimalist Sans preview must be active' },
    ],
  },
  {
    id: 'settings-site',
    route: '/admin/settings/site',
    archetype: 'form',
    stateLabel: 'Site settings',
    assertion: 'Settings > Site edits owner name, public web address, and hosting option using existing components (K107/K115)',
    checkIds: ['K22', 'K23', 'K27', 'K107', 'K115'],
    markerSelector: '#setting-site-owner-name',
    preconditions: [
      { selector: '#setting-site-owner-name', description: 'Owner name field must be visible' },
      { selector: '#setting-site-public-address', description: 'Public web address field must be visible' },
      { selector: '#setting-site-hosting-preset', description: 'Hosting option Choice group must be visible' },
    ],
  },
  {
    id: 'entries-import-button',
    route: '/admin/entries',
    archetype: 'list',
    stateLabel: 'Entries list (New entry menu with Import)',
    assertion: 'Entries header shows primary New entry menu button with Import inside popover (V120, K114)',
    checkIds: ['K114', 'K157'],
    action: 'entries-import-button',
    markerSelector: '#btn-entries-new',
    preconditions: [
      { selector: '#btn-entries-new', description: 'Primary New entry menu button must be visible in header' },
      { selector: '#entries-new-menu', description: 'New entry menu popover with Import action must be visible when opened' },
    ],
  },
  {
    id: 'entries-empty',
    route: '/admin/entries',
    archetype: 'list',
    stateLabel: 'Entries list (Empty state)',
    assertion: 'Empty state has no duplicate New entry button; only header New entry exists (K114)',
    checkIds: ['K114'],
    action: 'entries-empty',
    markerSelector: '#entries-empty-state:not([hidden])',
    preconditions: [
      { selector: '#entries-empty-state:not([hidden])', description: 'Entries empty state must be visible' },
    ],
  },
];

export const MANIFEST_UNIQUE_ROUTES = Array.from(new Set(WP17_MANIFEST.map((m) => m.route)));

export async function getCsrfHeaders(page: Page): Promise<Record<string, string>> {
  const csrf = await page.evaluate(() => {
    const m = document.cookie.match(/(?:^|;\s*)lp_csrf=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : (sessionStorage.getItem('lp_csrf_token') || '');
  });
  return { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf };
}

export async function seedManifestFixtures(page: Page): Promise<ManifestFixtures> {
  const headers = await getCsrfHeaders(page);

  // Ensure at least one active API token exists for Account Active tokens list
  const tokRes = await page.request.get('/api/auth/tokens');
  const tokData = await tokRes.json().catch(() => ({ tokens: [] }));
  const activeTokens = (tokData.tokens || []).filter((t: any) => !t.revokedAt);
  if (activeTokens.length === 0) {
    await page.request.post('/api/auth/tokens', { headers, data: { label: 'ci-deploy-token' } });
  }

  // Seed 3 bookings (pending with snake_case facets, confirmed, declined) idempotently
  const existingBookingsRes = await page.request.get('/api/book', { headers });
  const existingBookingsData = await existingBookingsRes.json().catch(() => ({ bookings: [] }));
  const existingBookings: Array<{ id: string; topic?: string; status?: string }> = existingBookingsData.bookings || [];
  let bPend = { booking: existingBookings.find((b) => b.topic === 'Distributed Locking Architecture Review') };
  if (!bPend.booking) {
    bPend = await (
      await page.request.post('/api/book', {
        data: {
          topic: 'Distributed Locking Architecture Review',
          visitor_name: 'Maya Chen',
          visitor_contact: 'maya@acme.dev',
          facets: { scale: 'high_volume', stack: 'postgres' },
          preferred_time: '2026-12-03T10:00:00Z',
          notes: 'Comparing Redis vs Postgres advisory locks.',
        },
      })
    ).json();
  }
  let bConf = { booking: existingBookings.find((b) => b.topic === 'API Gateway Migration Strategy') };
  if (!bConf.booking) {
    bConf = await (
      await page.request.post('/api/book', {
        data: {
          topic: 'API Gateway Migration Strategy',
          visitor_name: 'David Park',
          visitor_contact: 'david@northstar.io',
          facets: { cloud: 'aws' },
          preferred_time: '2026-12-05T14:00:00Z',
          notes: 'Planning phased rollout.',
        },
      })
    ).json();
    await page.request.patch(`/api/book/${bConf.booking!.id}`, { headers, data: { status: 'confirmed' } });
  }
  let bDecl = { booking: existingBookings.find((b) => b.topic === 'Frontend Framework Selection') };
  if (!bDecl.booking) {
    bDecl = await (
      await page.request.post('/api/book', {
        data: {
          topic: 'Frontend Framework Selection',
          visitor_name: 'Sam Patel',
          visitor_contact: 'sam@startup.co',
          preferred_time: '2026-12-06T09:00:00Z',
          notes: 'General advisory chat.',
        },
      })
    ).json();
    await page.request.patch(`/api/book/${bDecl.booking!.id}`, { headers, data: { status: 'declined' } });
  }

  // Ensure at least 25 entries exist so pagination has >= 3 pages (first, middle, last) for H5/K41
  const entriesRes = await page.request.get('/api/entries?visibility=all&limit=50', { headers });
  const entriesData = await entriesRes.json().catch(() => ({ entries: [] }));
  let list = entriesData.entries || [];
  if (list.length < 25) {
    const needed = 25 - list.length;
    for (let i = 0; i < needed; i++) {
      const idx = list.length + i + 1;
      await page.request.post('/api/entries', {
        headers,
        data: {
          title: `Architecture Note ${idx}`,
          slug: `architecture-note-${idx}-${Date.now()}-${i}`,
          profile: i % 3 === 0 ? 'case-study' : i % 3 === 1 ? 'freeform' : 'build',
          visibility: 'private',
          body_md: `# Architecture Note ${idx}\n\nSeeded entry for multi-page pagination verification.`,
        },
      });
    }
    const refreshed = await (await page.request.get('/api/entries?visibility=all&limit=50', { headers })).json().catch(() => ({ entries: [] }));
    list = refreshed.entries || list;
  }
  const entryId = String(list[0]?.id || '');

  const existingConflicts = await (await page.request.get('/api/audit/contradictions', { headers })).json().catch(() => ({ contradictions: [] }));
  const hasConflicts =
    (Array.isArray(existingConflicts.contradictions) && existingConflicts.contradictions.length > 0) ||
    (Array.isArray(existingConflicts.conflicts) && existingConflicts.conflicts.length > 0);
  if (!hasConflicts) {
    if (list.length >= 2) {
      const e1 = await (await page.request.get(`/api/entries/${encodeURIComponent(list[0].id)}`, { headers })).json();
      const e2 = await (await page.request.get(`/api/entries/${encodeURIComponent(list[1].id)}`, { headers })).json();
      const rev1Id = e1.revision?.id || e1.revisions?.[0]?.id;
      const rev2Id = e2.revision?.id || e2.revisions?.[0]?.id;
      if (rev1Id && rev2Id) {
        await page.request.post('/api/structure/claims', {
          headers,
          data: { revision_id: rev1Id, text: 'We recommend Redis locks for webhook coordination across workers.', kind: 'decision', scope: { domain: 'manifest-locks' }, status: 'accepted' },
        });
        await page.request.post('/api/structure/claims', {
          headers,
          data: { revision_id: rev2Id, text: 'We avoid Redis locks for webhook coordination due to failovers.', kind: 'decision', scope: { domain: 'manifest-locks' }, status: 'accepted' },
        });
        await page.request.post('/api/audit/topology-conflicts/detect', { headers, data: {} });
      }
    }
  }

  // WP-18.10/11 V14/V30: Seed real synthetic PNG (<=20 KB) and open-codec VP8 WebM video (<=20 KB)
  const syntheticPng = readFileSync(join(process.cwd(), 'tests', 'e2e', 'fixtures', 'synthetic-diagram.png'));
  const syntheticWebm = readFileSync(join(process.cwd(), 'tests', 'e2e', 'fixtures', 'synthetic-clip.webm'));
  const csrfOnly = { 'X-CSRF-Token': headers['X-CSRF-Token'] };

  const existingMediaRes = await page.request.get('/api/media', { headers });
  const existingMediaData = await existingMediaRes.json().catch(() => ({ items: [] }));
  const existingMediaItems: any[] = Array.isArray(existingMediaData.items) ? existingMediaData.items : [];

  const ensureMedia = async (name: string, mimeType: string, buffer: Buffer, altText: string): Promise<string> => {
    const found = existingMediaItems.find((m) => m.original_filename === name);
    if (found?.id) return String(found.id);
    const up = await (
      await page.request.post('/api/media', {
        headers: csrfOnly,
        multipart: { file: { name, mimeType, buffer }, alt_text: altText },
      })
    ).json();
    return String(up.id || up.asset?.id || '');
  };

  const mediaImageId = await ensureMedia('diagram.png', 'image/png', syntheticPng, 'Synthetic architecture diagram');
  const mediaVideoId = await ensureMedia('walkthrough.webm', 'video/webm', syntheticWebm, 'Synthetic deployment walkthrough');
  const unusedMediaId = await ensureMedia('unused-scratch-diagram.png', 'image/png', syntheticPng, 'Unused scratch diagram');

  const mediaEntrySlug = 'wp18-4-media-showcase';
  const mediaBodyMd = [
    'This entry demonstrates privacy-first images, uploaded video, and responsive columns.',
    '',
    `![Synthetic architecture diagram](/api/media/${mediaImageId} "Request routing topology")`,
    '',
    `:::video{src="/api/media/${mediaVideoId}" description="Synthetic deployment walkthrough" caption="Local clip"}\n:::`,
    '',
    ':::columns{cols=2}\n:::column\nColumn one summary.\n:::\n:::column\nColumn two summary.\n:::\n:::',
  ].join('\n');

  const embedEntrySlug = 'wp18-4-embed-showcase';
  const embedBodyMd = [
    'This entry demonstrates consent-gated external video embeds with zero third-party requests before click.',
    '',
    ':::video{embed="https://stub.invalid/embed/demo" description="Consent-gated stub talk" caption="Stub host demo"}\n:::',
  ].join('\n');

  const columnsEntrySlug = 'wp18-5-columns-showcase';
  const columnsBodyMd = [
    'Structured two-column layout in the authoring canvas.',
    '',
    ':::columns{cols=2}\n:::column\nLeft column narrative explaining architecture trade-offs.\n:::\n:::column\nRight column narrative comparing latency and throughput.\n:::\n:::',
  ].join('\n');

  const ensurePublicEntry = async (slug: string, title: string, bodyMd: string): Promise<string> => {
    const found = list.find((e: any) => e.slug === slug);
    if (found) return String(found.id);
    const previewRes = await (
      await page.request.post('/api/entries/redaction-preview', {
        headers,
        data: { entryId: 'draft', text: bodyMd },
      })
    ).json();
    const created = await (
      await page.request.post('/api/entries', {
        headers,
        data: {
          title,
          slug,
          profile: 'case-study',
          visibility: 'public',
          body_md: bodyMd,
          redactionPreviewToken: previewRes.redactionPreviewToken,
        },
      })
    ).json();
    return String(created.entry?.id || entryId);
  };

  const mediaEntryId = await ensurePublicEntry(mediaEntrySlug, 'Media & Columns Showcase', mediaBodyMd);
  await ensurePublicEntry(embedEntrySlug, 'Consent-Gated Embed Showcase', embedBodyMd);
  const columnsEntryId = await ensurePublicEntry(columnsEntrySlug, 'Columns Layout Showcase', columnsBodyMd);

  return {
    bookingPendingId: String(bPend.booking.id),
    bookingConfirmedId: String(bConf.booking.id),
    bookingDeclinedId: String(bDecl.booking.id),
    entryId,
    mediaEntryId,
    mediaEntrySlug,
    embedEntrySlug,
    columnsEntryId,
    mediaImageId,
    mediaVideoId,
    unusedMediaId,
  };
}

export function resolveManifestUrl(entry: ManifestEntry, fixtures: ManifestFixtures): string {
  if (!entry.fixtureKey) return entry.route;
  return entry.route
    .replace(':id', encodeURIComponent(fixtures[entry.fixtureKey]))
    .replace(':slug', encodeURIComponent(fixtures[entry.fixtureKey]));
}

const SYNTHETIC_PNG_BYTES = readFileSync(join(process.cwd(), 'tests', 'e2e', 'fixtures', 'synthetic-diagram.png'));

let releasePendingUpload: (() => void) | null = null;

export async function navigateToManifestEntry(
  page: Page,
  entry: ManifestEntry,
  fixtures: ManifestFixtures,
  theme?: 'light' | 'dark'
): Promise<void> {
  if (theme) {
    await page.emulateMedia({ colorScheme: theme });
  }
  if (releasePendingUpload) {
    releasePendingUpload();
    releasePendingUpload = null;
  }
  await page.unroute('**/api/media').catch(() => {});
  await page.unroute('**/api/media/**').catch(() => {});
  await page.unroute('**/api/import/batch').catch(() => {});
  await page.unroute('**/api/import/files').catch(() => {});
  await page.unroute('**/api/entries').catch(() => {});
  await page.unroute('https://stub.invalid/**').catch(() => {});

  // Pre-navigation routes for states that intercept initial GET calls
  if (entry.action === 'today-storage-warning') {
    await page.route('**/api/media', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            items: [],
            total_bytes: 4_500_000_000,
            quota_bytes: 5_000_000_000,
            backend: 'local',
          }),
        });
      } else {
        await route.continue();
      }
    });
  }

  const url = resolveManifestUrl(entry, fixtures);
  await page.goto(url, { waitUntil: 'networkidle' });
  if (theme) {
    await page.evaluate((t) => {
      document.documentElement.setAttribute('data-theme', t);
      try {
        localStorage.setItem('strata-theme', t);
      } catch {
        /* ignore */
      }
    }, theme);
  }
  if (entry.action === 'today-storage-warning') {
    await page.locator('#att-storage-quota').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'settings-storage') {
    await page.locator('#storage-usage-summary[data-storage-loaded="true"]').waitFor({ state: 'attached', timeout: 5000 });
  } else if (entry.action === 'media-loaded') {
    await page.locator('#media-list-container[data-media-loaded="true"]').waitFor({ state: 'attached', timeout: 5000 });
  } else if (entry.action === 'media-delete-confirm') {
    await page.locator('#media-list-container[data-media-loaded="true"]').waitFor({ state: 'attached', timeout: 5000 });
    await page.locator('[data-media-delete]').first().click();
    await page.locator('#media-delete-dialog:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'quick-log-saved') {
    await page.route('**/api/entries', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ entry: { id: 'ql-stub-1', title: 'Shipped media verification pass' } }),
        });
      } else {
        await route.continue();
      }
    });
    await page.fill('#ql-happened', 'Shipped media verification pass');
    await page.fill('#ql-decided', 'Standardised danger-text actions across storage and audit.');
    await page.click('#btn-ql-save');
    await page.locator('#ql-status:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'quick-log-error') {
    await page.fill('#ql-happened', '');
    await page.click('#btn-ql-save');
    await page.locator('#ql-happened-error:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'import-file-errors') {
    await page.route('**/api/import/files', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            documents: [],
            errors: [{ filename: 'broken.pdf', error: "Couldn't read this PDF." }],
          }),
        });
      } else {
        await route.continue();
      }
    });
    await page.setInputFiles('#import-files-input', {
      name: 'broken.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 broken'),
    });
    await page.locator('#import-files-errors:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'account-recovery-codes') {
    await page.click('#btn-regen-recovery');
    await page.locator('#account-recovery-output .lp-credential-cell').first().waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'account-totp-reenrol') {
    await page.click('#btn-reenrol-totp');
    await page.locator('#account-totp-manual-cred').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'account-token-created') {
    await page.fill('#account-token-label', 'manifest-deploy-token');
    await page.click('#btn-create-token');
    await page.locator('#account-token-created').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'contradictions-found') {
    const count = await page.locator('[data-conflict-row]').count();
    if (count === 0) {
      const btn = page.locator('#btn-detect-conflicts');
      if (await btn.isVisible()) {
        await btn.click();
        await page.waitForTimeout(800);
      }
    }
  } else if (entry.action === 'entries-filtered-public') {
    await page.selectOption('#entries-filter-state', 'public');
    await page.waitForTimeout(400);
  } else if (entry.action === 'entries-paged-middle') {
    const nextBtn = page.locator('#btn-entries-next');
    if ((await nextBtn.isVisible()) && !(await nextBtn.isDisabled())) {
      const summaryBefore = await page.locator('#entries-page-summary').textContent();
      if (summaryBefore && /Page 1 of/.test(summaryBefore)) {
        await nextBtn.click();
        await page.waitForTimeout(400);
      }
    }
  } else if (entry.action === 'entries-paged-last') {
    const nextBtn = page.locator('#btn-entries-next');
    for (let hop = 0; hop < 10; hop++) {
      if (!(await nextBtn.isVisible()) || (await nextBtn.isDisabled())) break;
      await nextBtn.click();
      await page.waitForTimeout(300);
    }
  } else if (entry.action === 'editor-media-idle') {
    await page.click('#ref-fmt-image');
    await page.locator('#ref-media-dialog[data-media-state="idle"]:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'editor-media-decorative-checked') {
    await page.click('#ref-fmt-image');
    await page.locator('#ref-media-dialog[data-media-state="idle"]:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('label[for="ref-media-decorative"]').click();
    await page.locator('#ref-media-decorative:checked').waitFor({ state: 'attached', timeout: 3000 });
  } else if (entry.action === 'editor-media-uploading') {
    await page.route('**/api/media', async (route) => {
      if (route.request().method() === 'POST') {
        await new Promise<void>((r) => {
          const timer = setTimeout(r, 8000);
          releasePendingUpload = () => {
            clearTimeout(timer);
            r();
          };
        });
        await route.abort().catch(() => {});
      } else {
        await route.continue();
      }
    });
    await page.click('#ref-fmt-image');
    await page.setInputFiles('#ref-media-file', { name: 'slow.png', mimeType: 'image/png', buffer: SYNTHETIC_PNG_BYTES });
    await page.fill('#ref-media-alt', 'Slow upload test');
    await page.click('#ref-media-submit');
    await page.locator('#ref-media-submit[aria-busy="true"]').waitFor({ state: 'visible', timeout: 3000 });
  } else if (entry.action === 'editor-media-error-oversize') {
    await page.route('**/api/media', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({ status: 413, contentType: 'application/json', body: JSON.stringify({ code: 'FILE_TOO_LARGE', error: 'File too large' }) });
      } else await route.continue();
    });
    await page.click('#ref-fmt-image');
    await page.setInputFiles('#ref-media-file', { name: 'huge.png', mimeType: 'image/png', buffer: SYNTHETIC_PNG_BYTES });
    await page.fill('#ref-media-alt', 'Oversize test');
    await page.click('#ref-media-submit');
    await page.locator('#ref-media-file-error:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'editor-media-error-quota') {
    await page.route('**/api/media', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({ status: 413, contentType: 'application/json', body: JSON.stringify({ code: 'STORAGE_QUOTA_EXCEEDED', error: 'Quota exceeded' }) });
      } else await route.continue();
    });
    await page.click('#ref-fmt-image');
    await page.setInputFiles('#ref-media-file', { name: 'quota.png', mimeType: 'image/png', buffer: SYNTHETIC_PNG_BYTES });
    await page.fill('#ref-media-alt', 'Quota test');
    await page.click('#ref-media-submit');
    await page.locator('#ref-media-file-error:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'editor-media-error-network') {
    await page.route('**/api/media', async (route) => {
      if (route.request().method() === 'POST') await route.abort('failed');
      else await route.continue();
    });
    await page.click('#ref-fmt-image');
    await page.setInputFiles('#ref-media-file', { name: 'net.png', mimeType: 'image/png', buffer: SYNTHETIC_PNG_BYTES });
    await page.fill('#ref-media-alt', 'Network error test');
    await page.click('#ref-media-submit');
    await page.locator('#ref-media-file-error:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'editor-media-edit') {
    await page.locator('.lp-editor-media-block[data-media-node="image"] [data-media-edit="true"]').first().click();
    await page.locator('#ref-media-dialog[data-media-mode="edit"]:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'editor-media-inserted') {
    await page.locator('.lp-editor-media-block[data-media-node="image"]').first().waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'editor-columns-inserted') {
    await page.locator('.ProseMirror .lp-editor-columns[data-cols="2"] > .lp-editor-column').first().waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'public-embed-gate-loaded') {
    await page.route('https://stub.invalid/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><html><body style="margin:0;background:#111;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh;font-family:sans-serif">Stub video player loaded</body></html>',
      });
    });
    await page.locator('.pub-embed-gate .pub-embed-load-btn').first().click();
    await page.locator('.pub-embed-gate[data-embed-state="loaded"] iframe.pub-embed-frame').first().waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'import-review') {
    await page.locator('#import-files-input[data-import-ready="true"]').waitFor({ state: 'attached', timeout: 5000 });
    await page.setInputFiles('#import-files-input', [
      {
        name: 'postgres-advisory-locks.md',
        mimeType: 'text/markdown',
        buffer: Buffer.from(
          '# Zero-Downtime Migration to Postgres Advisory Locks\n\nEliminated lock contention by migrating webhook workers to advisory locks.\n'
        ),
      },
      {
        name: 'edge-microservice-architecture.md',
        mimeType: 'text/markdown',
        buffer: Buffer.from(
          '# Edge Microservice Architecture\n\nDesigned multi-region edge gateways.\n'
        ),
      },
    ]);
    await page.locator('#import-files-list [data-c="Item"]').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.click('#btn-import-settings');
    await page.locator('#import-step-settings:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'import-done') {
    await page.route('**/api/import/batch', async (route) => {
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ importedCount: 1, entries: [] }),
      });
    });
    await page.locator('#import-files-input[data-import-ready="true"]').waitFor({ state: 'attached', timeout: 5000 });
    await page.setInputFiles('#import-files-input', {
      name: 'postgres-advisory-locks.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from(
        '# Zero-Downtime Migration to Postgres Advisory Locks\n\nEliminated lock contention by migrating webhook workers to advisory locks.\n'
      ),
    });
    await page.locator('#import-files-list [data-c="Item"]').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.click('#btn-import-settings');
    await page.locator('#import-step-settings:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await page.click('#btn-commit-batch');
    await page.locator('#import-step-done:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'setup-step-1') {
    await page.locator('#wizard-step-1:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'setup-step-2-url-empty') {
    await page.locator('#wizard-step-2:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await page.fill('#setup-origin-url', '');
  } else if (entry.action === 'setup-step-3-provider-selected') {
    await page.locator('#wizard-step-3:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('label[for="provider-opt-openai"]').click();
    await page.locator('#setup-provider-details:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'setup-step-3-key-error') {
    await page.route('**/api/settings', async (route) => {
      if (route.request().method() === 'PUT') {
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ ok: false, reason: 'invalid_key', message: 'API key was rejected.' }),
        });
      } else {
        await route.continue();
      }
    });
    await page.locator('#wizard-step-3:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('label[for="provider-opt-openai"]').click();
    await page.fill('#lp-provider-key', 'sk-invalid-test');
    await page.click('#lp-provider-test-save');
    await page.locator('#lp-provider-key-error:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'setup-step-3-connected') {
    await page.route('**/api/settings', async (route) => {
      if (route.request().method() === 'PUT') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true, updated: true, activeProvider: { id: 'openai', name: 'OpenAI Compatible', configured: true, hasKey: true } }),
        });
      } else {
        await route.continue();
      }
    });
    await page.locator('#wizard-step-3:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('label[for="provider-opt-openai"]').click();
    await page.fill('#lp-provider-key', 'sk-valid-test');
    await page.click('#lp-provider-test-save');
    await page.locator('#setup-provider-status.lp-status-line-ok').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'setup-step-6-preview-editorial') {
    await page.route('**/api/settings/theme', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    await page.locator('#wizard-step-6:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('#wizard-step-6 .lp-choice').nth(0).click();
  } else if (entry.action === 'setup-step-6-preview-monospace') {
    await page.route('**/api/settings/theme', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    await page.locator('#wizard-step-6:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('#wizard-step-6 .lp-choice').nth(1).click();
  } else if (entry.action === 'setup-step-6-preview-sans') {
    await page.route('**/api/settings/theme', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    await page.locator('#wizard-step-6:not(.lp-is-hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('#wizard-step-6 .lp-choice').nth(2).click();
  } else if (entry.action === 'entries-import-button') {
    await page.locator('#btn-entries-new').click();
    await page.locator('#entries-new-menu:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'entries-empty') {
    await page.fill('#entries-search', '__no_matching_entry_wp18_13e__');
    await page.locator('#entries-empty-state:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action && /^setup-step-[2-6]$/.test(entry.action)) {
    const stepNum = entry.action.slice(-1);
    await page.locator(`#wizard-step-${stepNum}:not(.lp-is-hidden)`).waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'calibration-toggled') {
    await page.locator('label[for="cal-mech-suggest"]').click();
    await page.locator('label[for="cal-mech-topology"]').click();
  } else if (entry.action === 'editor-settings') {
    const settingsBtn = page.locator('#ref-switch-settings, [data-editor-switch="settings"]').first();
    if (await settingsBtn.isVisible()) await settingsBtn.click();
    await page.locator('#ref-settings-view:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'editor-settings-build') {
    const settingsBtn = page.locator('#ref-switch-settings, [data-editor-switch="settings"]').first();
    if (await settingsBtn.isVisible()) await settingsBtn.click();
    await page.locator('#ref-settings-view:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
    await page.selectOption('#ref-field-profile', 'build');
    await page.locator('#ref-build-section:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'entries-filter-build') {
    await page.locator('#entries-filter-type').waitFor({ state: 'visible', timeout: 5000 });
    await page.selectOption('#entries-filter-type', 'build');
    await page.waitForTimeout(300);
  } else if (entry.action === 'editor-drawer-launcher') {
    const drawerBtn = page.locator('#ref-btn-history').first();
    await drawerBtn.waitFor({ state: 'visible', timeout: 5000 });
    await drawerBtn.click();
    await page.locator('#ref-entries-drawer:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
    const launcherBtn = page.locator('#lp-launcher-btn');
    await launcherBtn.waitFor({ state: 'visible', timeout: 5000 });
    await launcherBtn.click();
    await page.locator('#lp-launcher-panel:not([hidden])').waitFor({ state: 'visible', timeout: 5000 });
  } else if (entry.action === 'toast-undo') {
    await page.evaluate(() => {
      (window as any).clearAllToasts?.();
      (window as any).showToast?.({
        message: 'Entry is now unlisted.',
        tone: 'neutral',
        actionLabel: 'Undo',
      });
    });
  } else if (entry.action === 'toast-stack') {
    await page.evaluate(() => {
      (window as any).clearAllToasts?.();
      (window as any).showToast?.({ message: 'No changes to save.', tone: 'neutral' });
      (window as any).showToast?.({ message: 'Inserted.', tone: 'success' });
      (window as any).showToast?.({ message: 'Could not save entry. Try again.', tone: 'danger' });
    });
  } else if (entry.action === 'toast-draft-restored') {
    await page.evaluate(() => {
      (window as any).clearAllToasts?.();
      (window as any).showToast?.({
        message: 'Restored unsaved draft from local buffer.',
        tone: 'neutral',
        actionLabel: 'Discard',
      });
    });
  } else if (entry.action === 'toast-failure') {
    await page.evaluate(() => {
      (window as any).clearAllToasts?.();
      (window as any).showToast?.({
        message: 'Could not save entry. Try again.',
        tone: 'danger',
      });
    });
  }
  // V81: Wait for a paint frame after state setup
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  if (entry.markerSelector) {
    await page.locator(entry.markerSelector).first().waitFor({ state: 'attached', timeout: 5000 });
  }
  if (entry.extraMarkers) {
    for (const sel of entry.extraMarkers) {
      await page.locator(sel).first().waitFor({ state: 'attached', timeout: 5000 });
    }
  }
  // V91: Enforce manifest state preconditions
  if (entry.preconditions && entry.preconditions.length > 0) {
    for (const pre of entry.preconditions) {
      const check = await page.evaluate(
        ({ selector, aboveSelector }) => {
          const el = document.querySelector<HTMLElement>(selector);
          if (!el) return { ok: false, reason: `missing selector ${selector}` };
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          const vis = cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0 && r.width > 0 && r.height > 0;
          if (!vis) return { ok: false, reason: `selector ${selector} is not visible (rect=${Math.round(r.width)}x${Math.round(r.height)})` };
          if (aboveSelector) {
            const below = document.querySelector<HTMLElement>(aboveSelector);
            if (!below) return { ok: false, reason: `missing aboveSelector ${aboveSelector}` };
            const br = below.getBoundingClientRect();
            const bcs = getComputedStyle(below);
            if (br.width <= 0 || br.height <= 0 || bcs.display === 'none') {
              return { ok: false, reason: `belowSelector ${aboveSelector} is not visible` };
            }
            const zEl = Number(cs.zIndex) || 0;
            const zBelow = Number(bcs.zIndex) || 0;
            if (!(zEl > zBelow)) {
              return { ok: false, reason: `z-index(${selector})=${zEl} is not above z-index(${aboveSelector})=${zBelow}` };
            }
          }
          return { ok: true, reason: '' };
        },
        { selector: pre.selector, aboveSelector: pre.aboveSelector }
      );
      if (!check.ok) {
        throw new Error(`[V91 Precondition failed] ${entry.id}: ${pre.description} — ${check.reason}`);
      }
    }
  }
  // V30: Wait for any visible <video> with a real src to decode and paint its first frame
  const videoCount = await page.locator('video[src]:not([src=""])').count();
  if (videoCount > 0) {
    await page.evaluate(async () => {
      const videos = Array.from(document.querySelectorAll<HTMLVideoElement>('video[src]:not([src=""])')).filter(
        (v) => v.offsetParent !== null
      );
      await Promise.all(
        videos.map(
          (v) =>
            new Promise<void>((resolve) => {
              if (v.readyState >= 2) {
                requestAnimationFrame(() => resolve());
                return;
              }
              const done = () => requestAnimationFrame(() => resolve());
              v.addEventListener('loadeddata', done, { once: true });
              v.addEventListener('error', done, { once: true });
              setTimeout(done, 2000);
            })
        )
      );
    });
  }
}
