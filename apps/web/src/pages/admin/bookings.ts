import { loadConfig } from '@limn/config';
import { formatAdminDate, formatAdminDateTime } from '@limn/ui-core';
import { escapeHtml } from '../../lib/html.js';
import { ADMIN_API_CLIENT_SCRIPT } from '../../lib/admin-api-client.js';
import { renderAdminShell, renderPageTemplate } from '../../layouts/admin-shell.js';
import { renderActionBar, renderFormSection, renderIcon, renderItem, renderList, renderStatusDot, renderText } from '../../primitives/index.js';
import { renderEmptyState, renderStatusLine } from '../../components/index.js';

function formatBookingSlot(preferredTime?: string | null, fallbackIso?: string | null): string {
  const raw = (preferredTime || '').trim();
  const tzMatch = /\b(UTC(?:[+-]\d{1,2})?|GMT(?:[+-]\d{1,2})?|PST|PDT|EST|EDT|CET|CEST|IST|JST|SGT|AEST)\b/i;
  const dateMatch = /\b(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)|(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b|\d{4}-\d{2}-\d{2})/i;
  if (raw) {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed) && /\d{4}-\d{2}-\d{2}/.test(raw)) {
      const d = new Date(parsed);
      const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const pad = (n: number) => String(n).padStart(2, '0');
      const utcStr = `${days[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
      const localStr = `${pad(d.getHours())}:${pad(d.getMinutes())} your time`;
      return `${utcStr} · ${localStr}`;
    }
    if (tzMatch.test(raw) && dateMatch.test(raw)) return raw;
    if (tzMatch.test(raw)) {
      const refDate = fallbackIso ? formatAdminDate(fallbackIso) : 'Next available';
      return `${refDate}, ${raw}`;
    }
    return `${raw} (UTC · your local time)`;
  }
  const refDate = fallbackIso ? formatAdminDate(fallbackIso) : 'Date not specified';
  return `${refDate}, time flexible (UTC)`;
}

function humaniseText(raw: string): string {
  const cleaned = String(raw || '').trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function bookingStatusMeta(statusRaw: string): { label: string; tone: 'ok' | 'warn' | 'neutral' } {
  const status = String(statusRaw || 'pending');
  if (status === 'confirmed') return { label: 'Confirmed', tone: 'ok' };
  if (status === 'declined') return { label: 'Declined', tone: 'neutral' };
  if (status === 'cancelled') return { label: 'Cancelled', tone: 'neutral' };
  return { label: 'Pending', tone: 'warn' };
}

export async function renderAdminBookingsPage(
  clientOrRepo: any,
  options: { siteName?: string; answeringEnabled?: boolean; nonce?: string } = {}
): Promise<string> {
  const cfg = loadConfig();
  let bookings: any[] = [];
  try {
    if (clientOrRepo?.getBookings) {
      bookings = (await clientOrRepo.getBookings()) ?? [];
    }
  } catch { bookings = []; }

  const listHtml = bookings.length > 0
    ? renderList({
        id: 'bookings-list',
        variant: 'interactive',
        itemsHtml: bookings.slice().reverse().map((b) => {
          const id = String(b.id);
          const detailHref = `/admin/bookings/${encodeURIComponent(id)}`;
          const status = String(b.status || 'pending');
          const { label: statusLabel, tone: statusTone } = bookingStatusMeta(status);
          const rawCreated = b.created_at || b.at || new Date().toISOString();
          const slotText = formatBookingSlot(b.preferred_time, rawCreated);
          const requesterName = String(b.visitor_name || 'Anonymous requester');
          const receivedShort = formatAdminDate(rawCreated).replace(/\s+\d{4}$/, '');
          const receivedText = `Received ${receivedShort}`;
          const actions = status === 'pending'
            ? {
                level: 'item' as const,
                secondary: { label: 'Confirm', variant: 'secondary' as const, size: 'sm' as const, dataAttrs: { 'booking-id': id, 'booking-status': 'confirmed' } },
                textAction: { label: 'Decline', variant: 'text' as const, size: 'sm' as const, dataAttrs: { 'booking-id': id, 'booking-status': 'declined' } },
              }
            : status === 'confirmed'
              ? {
                  level: 'item' as const,
                  secondary: { label: 'Cancel', variant: 'secondary' as const, size: 'sm' as const, dataAttrs: { 'booking-id': id, 'booking-status': 'cancelled' } },
                }
              : undefined;
          const statusHtml = `<div class="lp-item-status">${renderStatusDot({ label: statusLabel, tone: statusTone })}<a data-c="Text" href="${escapeHtml(detailHref)}" class="lp-item-row-link" aria-label="View booking details"><span class="lp-item-chevron" aria-hidden="true">${renderIcon('chevron-right', 16)}</span></a></div>`;
          const actionsHtml = actions ? `<div data-rel="actions" class="lp-item-actions">${renderActionBar(actions)}</div>` : '';
          return `<div data-c="Item" data-rel="item" class="lp-item${actions ? ' lp-item-has-actions' : ''}" data-booking-row="${escapeHtml(id)}">
            <div class="lp-item-content">
              <div data-rel="title" data-purpose="title" class="lp-item-title"><span>${escapeHtml(String(b.topic || 'Consultation request'))}</span></div>
              ${statusHtml}
              <div data-purpose="meta" class="lp-item-meta"><span class="lp-item-meta-field lp-item-meta-strong" data-booking-slot="true">${escapeHtml(slotText)}</span></div>
              <div data-purpose="meta" class="lp-item-meta lp-item-meta-inline"><span class="lp-item-meta-field" data-booking-requester="true">${escapeHtml(requesterName)}</span><span aria-hidden="true">·</span><span class="lp-item-meta-field" data-booking-received="true">${escapeHtml(receivedText)}</span></div>
            </div>
            ${actionsHtml}
          </div>`;
        }).join(''),
      })
    : renderEmptyState({
        id: 'bookings-empty',
        body: 'No booking requests yet.',
      });

  const bodyHtml = `
    <div class="lp-stack lp-gap-section">
      ${renderStatusLine({ id: 'bookings-status-line' })}
      ${renderFormSection({
        id: 'bookings-requests-section',
        title: 'Requests',
        fieldsHtml: listHtml,
      })}
    </div>
    <script${options.nonce ? ` nonce="${escapeHtml(options.nonce)}"` : ''}>
      ${ADMIN_API_CLIENT_SCRIPT}
      (function () {
        var list = document.getElementById('bookings-list');
        var statusEl = document.getElementById('bookings-status-line');
        if (!list) return;
        list.addEventListener('click', async function (e) {
          var btn = e.target && e.target.closest ? e.target.closest('button[data-booking-status]') : null;
          if (!btn) return;
          var id = btn.getAttribute('data-booking-id');
          var nextStatus = btn.getAttribute('data-booking-status');
          btn.disabled = true;
          var res = await apiClient('/api/book/' + encodeURIComponent(id), {
            method: 'PATCH',
            body: JSON.stringify({ status: nextStatus }),
          });
          if (res && res.ok) {
            if (statusEl) { statusEl.textContent = 'Booking updated.'; statusEl.className = 'lp-status-line lp-status-line-ok'; }
            window.location.reload();
          } else {
            if (statusEl) statusEl.textContent = 'Could not update booking.';
            btn.disabled = false;
          }
        });
      })();
    </script>`;

  const content = renderPageTemplate({
    title: 'Bookings',
    description: 'Confirm or decline consultation requests.',
    archetype: 'list',
    bodyHtml,
  });

  return renderAdminShell('Bookings', '/admin/bookings', content, {
    siteName: options.siteName ?? cfg.PUBLIC_SITE_NAME,
    answeringEnabled: options.answeringEnabled,
    nonce: options.nonce,
  });
}

export async function renderAdminBookingDetailPage(
  clientOrRepo: any,
  bookingId: string,
  options: { siteName?: string; answeringEnabled?: boolean; nonce?: string } = {}
): Promise<string | null> {
  const cfg = loadConfig();
  let booking: any = null;
  try {
    if (clientOrRepo?.getBooking) {
      booking = await clientOrRepo.getBooking(bookingId);
    } else if (clientOrRepo?.getBookings) {
      const all = (await clientOrRepo.getBookings()) ?? [];
      booking = all.find((b: any) => String(b.id) === String(bookingId)) ?? null;
    }
  } catch { booking = null; }
  if (!booking) return null;

  const id = String(booking.id);
  const topic = String(booking.topic || 'Consultation request');
  const status = String(booking.status || 'pending');
  const { label: statusLabel, tone: statusTone } = bookingStatusMeta(status);
  const rawCreated = booking.created_at || booking.at || new Date().toISOString();
  const slotText = formatBookingSlot(booking.preferred_time, rawCreated);
  const requesterName = String(booking.visitor_name || 'Anonymous requester');
  const contact = String(booking.visitor_contact || '');
  const isEmail = contact.includes('@') && !contact.startsWith('@');
  const mailtoHref = isEmail
    ? `mailto:${encodeURIComponent(contact)}?subject=${encodeURIComponent(`Re: ${topic}`)}`
    : `mailto:?subject=${encodeURIComponent(`Re: ${topic}`)}`;
  const receivedText = formatAdminDateTime(rawCreated);
  const facetsObj = booking.facets && typeof booking.facets === 'object' ? booking.facets : {};
  const facetEntries = Object.entries(facetsObj).filter(([, v]) => String(v || '').trim().length > 0);
  const facetsText = facetEntries.length > 0
    ? facetEntries.map(([k, v]) => `${humaniseText(k)}: ${humaniseText(String(v))}`).join(' · ')
    : 'None provided';
  const notesText = booking.notes ? String(booking.notes) : 'None provided';
  const history: Array<{ status: string; at: string }> = Array.isArray(booking.status_history) && booking.status_history.length > 0
    ? booking.status_history
    : [{ status, at: String(booking.created_at || new Date().toISOString()) }];

  const detailListHtml = renderList({
    id: 'booking-detail-list',
    variant: 'definition',
    definitionRows: [
      { label: 'Requested slot', value: slotText },
      { label: 'Requester', value: requesterName },
      {
        label: 'Contact',
        valueHtml: isEmail
          ? `<a data-c="Text" href="${escapeHtml(mailtoHref)}" class="lp-item-link">${escapeHtml(contact)}</a>`
          : escapeHtml(contact || 'Not provided'),
      },
      { label: 'Context', value: facetsText },
      { label: 'Notes', value: notesText },
      { label: 'Received', value: receivedText },
    ],
  });

  const historyHtml = renderList({
    id: 'booking-status-history',
    variant: 'plain',
    itemsHtml: history.map((h) => {
      const hm = bookingStatusMeta(h.status);
      const when = h.at ? formatAdminDateTime(h.at) : '';
      const line = when ? `${hm.label} · ${when}` : hm.label;
      return `<div data-c="Item" data-rel="item" class="lp-item"><div data-purpose="meta" class="lp-item-meta">${escapeHtml(line)}</div></div>`;
    }).join(''),
  });

  const hasStatusActions = status === 'pending' || status === 'confirmed';
  const actionBar = status === 'pending'
    ? renderActionBar({
        level: 'item',
        secondary: { id: 'btn-booking-confirm', label: 'Confirm', variant: 'secondary', size: 'sm', type: 'button', dataAttrs: { 'booking-id': id, 'booking-status': 'confirmed' } },
        textAction: { id: 'btn-booking-decline', label: 'Decline', variant: 'text', size: 'sm', type: 'button', dataAttrs: { 'booking-id': id, 'booking-status': 'declined' } },
      })
    : status === 'confirmed'
      ? renderActionBar({
          level: 'item',
          secondary: { id: 'btn-booking-cancel', label: 'Cancel', variant: 'secondary', size: 'sm', type: 'button', dataAttrs: { 'booking-id': id, 'booking-status': 'cancelled' } },
        })
      : undefined;

  const decisionBarHtml = hasStatusActions && actionBar
    ? `<div id="booking-decision-bar" class="lp-stack lp-gap-related">
        <div class="lp-action-bar-group">
          <p data-c="Text" data-purpose="consequence" class="lp-description">Status changes here only. The visitor isn't notified.</p>
          ${actionBar}
        </div>
        <div id="booking-detail-feedback" class="lp-is-hidden" aria-live="polite" tabindex="-1"></div>
      </div>`
    : `<div id="booking-detail-feedback" class="lp-is-hidden" aria-live="polite" tabindex="-1"></div>`;

  const bodyHtml = `
    <div id="booking-detail-page" data-booking-detail-id="${escapeHtml(id)}" data-booking-status="${escapeHtml(status)}" class="lp-stack lp-gap-section">
      ${decisionBarHtml}
      ${detailListHtml}
      ${renderFormSection({
        id: 'booking-history-section',
        title: 'History',
        fieldsHtml: historyHtml,
      })}
    </div>
    <script${options.nonce ? ` nonce="${escapeHtml(options.nonce)}"` : ''}>
      ${ADMIN_API_CLIENT_SCRIPT}
      (function () {
        var root = document.getElementById('booking-detail-page');
        var fb = document.getElementById('booking-detail-feedback');
        if (!root) return;
        root.addEventListener('click', async function (e) {
          var btn = e.target && e.target.closest ? e.target.closest('button[data-booking-status]') : null;
          if (!btn) return;
          var id = btn.getAttribute('data-booking-id');
          var nextStatus = btn.getAttribute('data-booking-status');
          btn.disabled = true;
          var res = await apiClient('/api/book/' + encodeURIComponent(id), {
            method: 'PATCH',
            body: JSON.stringify({ status: nextStatus }),
          });
          if (res && res.ok) {
            if (fb) { fb.className = 'lp-status-line lp-status-line-ok'; fb.textContent = 'Status updated.'; }
            window.location.reload();
          } else {
            if (fb) { fb.className = 'lp-notice lp-notice-danger'; fb.textContent = 'Could not update booking status.'; }
            btn.disabled = false;
          }
        });
      })();
    </script>`;

  const content = renderPageTemplate({
    backHref: '/admin/bookings',
    title: topic,
    archetype: 'detail',
    actionsHtml: renderStatusDot({ label: statusLabel, tone: statusTone }),
    bodyHtml,
  });

  return renderAdminShell(topic, '/admin/bookings', content, {
    siteName: options.siteName ?? cfg.PUBLIC_SITE_NAME,
    answeringEnabled: options.answeringEnabled,
    nonce: options.nonce,
  });
}
