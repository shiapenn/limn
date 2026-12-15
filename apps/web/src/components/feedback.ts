import { escapeHtml } from '../lib/html.js';
import { renderIcon, renderIconButton, type IconName } from '../primitives/index.js';

export type NoticeTone = 'info' | 'ok' | 'warn' | 'danger';
export type ToastTone = 'neutral' | 'success' | 'danger';

export interface ToastProps {
  id?: string;
  message: string;
  tone?: ToastTone;
  actionLabel?: string;
  actionId?: string;
}

/**
 * Renders a V65/V88 Toast notification matching `showToast()` in `apps/web/src/client/admin/toast.ts`.
 */
export function renderToast(props: ToastProps): string {
  const tone: ToastTone = props.tone ?? 'neutral';
  const role = tone === 'danger' ? 'alert' : 'status';
  const ariaLive = tone === 'danger' ? 'assertive' : 'polite';
  const idAttr = props.id ? ` id="${escapeHtml(props.id)}"` : '';
  const btnClass = tone === 'danger' ? 'lp-btn lp-btn-text lp-btn-text-danger' : 'lp-btn lp-btn-text';
  const actionBtn = props.actionLabel
    ? `<button type="button" data-c="Button"${props.actionId ? ` id="${escapeHtml(props.actionId)}"` : ''} class="${btnClass} lp-toast-action"><span>${escapeHtml(props.actionLabel)}</span></button>`
    : '';
  const dismissBtn = tone === 'danger'
    ? `<button type="button" data-c="Button" class="${btnClass} lp-toast-dismiss" aria-label="Dismiss notification"><span>Dismiss</span></button>`
    : '';
  const actionsHtml = actionBtn || dismissBtn ? `<div class="lp-toast-actions">${actionBtn}${dismissBtn}</div>` : '';
  return `<div${idAttr} data-c="toast" data-tone="${tone}" role="${role}" aria-live="${ariaLive}" aria-atomic="true" class="lp-toast"><span class="lp-toast-message" data-purpose="feedback">${escapeHtml(props.message)}</span>${actionsHtml}</div>`;
}

export function renderToastRegion(initialToastsHtml = ''): string {
  return `<div id="lp-toast-region" class="lp-toast-region" role="region" aria-label="Notifications">${initialToastsHtml}</div>`;
}

export interface PageNoticeProps {
  id?: string;
  tone?: NoticeTone;
  message: string;
  actionLabel?: string;
  actionId?: string;
  actionHtml?: string;
  dismissible?: boolean;
  role?: 'status' | 'alert' | 'none';
  hidden?: boolean;
  className?: string;
}

export interface StatusLineProps {
  id: string;
  message?: string;
  tone?: NoticeTone;
  undoLabel?: string;
  undoSeconds?: number;
  role?: 'status' | 'alert';
  className?: string;
}

const TONE_ICONS: Record<NoticeTone, IconName> = {
  info: 'info',
  ok: 'check-circle',
  warn: 'alert-triangle',
  danger: 'alert-circle',
};

/**
 * Renders a persistent, optionally dismissible page notice directly under the header.
 * Notice actions are link-style text, never a bordered button (D-FOUND-6).
 */
export function renderPageNotice(props: PageNoticeProps): string {
  const tone = props.tone ?? 'info';
  const role = props.role ?? (tone === 'danger' ? 'alert' : 'status');
  const roleAttrs = role === 'none' ? '' : ` role="${role}" aria-live="${role === 'alert' ? 'assertive' : 'polite'}"`;
  const classes = ['lp-notice', `lp-notice-${tone}`, props.className].filter(Boolean).join(' ');
  const idAttr = props.id ? ` id="${escapeHtml(props.id)}"` : '';
  const hiddenAttr = props.hidden ? ' hidden' : '';
  const toneIcon = renderIcon({ name: TONE_ICONS[tone], size: 16, className: 'lp-notice-icon' });

  const actionLink = props.actionLabel
    ? `<button type="button"${props.actionId ? ` id="${escapeHtml(props.actionId)}"` : ''} class="lp-notice-action-link">${escapeHtml(props.actionLabel)}</button>`
    : (props.actionHtml ?? '');

  const dismissBtn = props.dismissible
    ? renderIconButton({
        ariaLabel: 'Dismiss notice',
        icon: 'x',
        iconSize: 16,
        variant: 'quiet',
        size: 'sm',
        className: 'lp-notice-dismiss',
        dataAttrs: { 'lp-notice-dismiss': 'true' },
      })
    : '';

  return `<div data-c="Notice" class="${escapeHtml(classes)}"${roleAttrs}${idAttr}${hiddenAttr}>
  <div class="lp-notice-main">
    ${toneIcon}
    <div class="lp-notice-content">
      <span data-purpose="feedback" class="lp-notice-text">${escapeHtml(props.message)}</span>
      ${actionLink}
    </div>
  </div>
  ${dismissBtn}
</div>`;
}

/**
 * Renders the single action status line directly under the editor action bar,
 * with tone icon and optional real-countdown link-style Undo sitting directly after its message (D-FOUND-6).
 */
export function renderStatusLine(props: StatusLineProps): string {
  const tone = props.tone ?? 'info';
  const role = props.role ?? (tone === 'danger' ? 'alert' : 'status');
  const classes = ['lp-status-line', `lp-status-line-${tone}`, props.className].filter(Boolean).join(' ');
  const message = props.message ?? '';
  const toneIcon = message ? renderIcon({ name: TONE_ICONS[tone], size: 16, className: 'lp-status-icon' }) : '';

  let undoBtn = '';
  if (props.undoLabel && props.undoSeconds && props.undoSeconds > 0) {
    undoBtn = ` <button type="button" class="lp-status-undo lp-status-undo-link" data-lp-status-undo="true" data-undo-seconds="${props.undoSeconds}" data-undo-label="${escapeHtml(props.undoLabel)}">${escapeHtml(`${props.undoLabel} (${props.undoSeconds}s)`)}</button>`;
  }

  const emptyAttr = message ? '' : ' data-empty="true"';
  return `<div id="${escapeHtml(props.id)}" class="${escapeHtml(classes)}" role="${role}" aria-live="${role === 'alert' ? 'assertive' : 'polite'}" aria-atomic="true"${emptyAttr}>
  ${toneIcon}
  <span class="lp-status-line-body"><span data-purpose="feedback" class="lp-status-line-text">${escapeHtml(message)}</span>${undoBtn}</span>
</div>`;
}

export function renderPublicTimeBanner(
  dateLabel: string,
  returnHref: string,
  options?: { isPast?: boolean; note?: string }
): string {
  const isPast = options?.isPast !== false;
  const noteText = options?.note || '';
  return `<div id="pub-asof-bar" data-pub-component="AsOfBar" class="pub-asof"${isPast ? '' : ' inert'}>
    <div id="pub-time-banner" class="pub-asof-inner" role="status">
      <span class="pub-asof-orb" aria-hidden="true"></span>
      <div class="pub-asof-text">
        <b class="pub-asof-title">Viewing as it was in <span id="pub-asof-date">${escapeHtml(dateLabel)}</span></b>
        <small id="pub-asof-note" class="pub-asof-note">${escapeHtml(noteText)}</small>
      </div>
      <a id="pub-banner-return-now" href="${escapeHtml(returnHref)}" class="pub-asof-pill">Return to now</a>
    </div>
  </div>`;
}
