/**
 * V65 / V88 Unified Toast Notification Module (`showToast`)
 *
 * Single client implementation matching `renderToast()` in `apps/web/src/components/feedback.ts`:
 * - Region offset S4, width min(360px, 100vw - 2*S3), bottom-right >= 1024px, top-centre below
 * - Max 3 visible toasts, de-duplicated by (tone, message) or explicit id
 * - 6000ms auto-dismiss for neutral/success, paused on hover/focus; danger is persistent
 * - role="status" (aria-live="polite") for neutral/success, role="alert" (aria-live="assertive") for danger
 * - 160ms enter / 80ms exit / 0ms under prefers-reduced-motion: reduce
 */

export type ToastTone = 'neutral' | 'success' | 'danger';

export interface ShowToastOptions {
  id?: string;
  message: string;
  tone?: ToastTone;
  actionLabel?: string;
  actionId?: string;
  onAction?: () => void | Promise<void>;
  durationMs?: number;
  persistAcrossReload?: boolean;
}

interface ActiveToast {
  key: string;
  el: HTMLElement;
  timer: number | null;
  remainingMs: number;
  startedAt: number;
  persistent: boolean;
  dismiss: () => void;
}

const MAX_TOASTS = 3;
const DEFAULT_DURATION_MS = 6000;
const EXIT_MS = 80;
const PENDING_TOAST_KEY = 'lp_pending_toast';
const activeToasts: ActiveToast[] = [];

function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function ensureToastRegion(): HTMLElement {
  let region = document.getElementById('lp-toast-region');
  if (!region) {
    region = document.createElement('div');
    region.id = 'lp-toast-region';
    region.className = 'lp-toast-region';
    region.setAttribute('role', 'region');
    region.setAttribute('aria-label', 'Notifications');
    document.body.appendChild(region);
  }
  return region;
}

function removeToastImmediate(entry: ActiveToast): void {
  if (entry.timer !== null) {
    window.clearTimeout(entry.timer);
    entry.timer = null;
  }
  const idx = activeToasts.indexOf(entry);
  if (idx !== -1) activeToasts.splice(idx, 1);
  entry.el.remove();
}

function dismissToast(entry: ActiveToast): void {
  if (entry.timer !== null) {
    window.clearTimeout(entry.timer);
    entry.timer = null;
  }
  const idx = activeToasts.indexOf(entry);
  if (idx !== -1) activeToasts.splice(idx, 1);
  if (prefersReducedMotion()) {
    entry.el.remove();
    return;
  }
  entry.el.setAttribute('data-exiting', 'true');
  window.setTimeout(() => {
    entry.el.remove();
  }, EXIT_MS);
}

export function clearAllToasts(): void {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(PENDING_TOAST_KEY);
  } catch {
    // ignore storage errors
  }
  while (activeToasts.length > 0) {
    const t = activeToasts[0];
    removeToastImmediate(t);
  }
}

export function showToast(options: ShowToastOptions): { dismiss: () => void; element: HTMLElement } {
  const tone: ToastTone = options.tone ?? 'neutral';
  if (options.persistAcrossReload) {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(
          PENDING_TOAST_KEY,
          JSON.stringify({
            id: options.id,
            message: options.message,
            tone,
            durationMs: options.durationMs,
          })
        );
      }
    } catch {
      // ignore storage errors
    }
  }
  const region = ensureToastRegion();
  const persistent = tone === 'danger';
  const durationMs = options.durationMs ?? DEFAULT_DURATION_MS;
  const key = options.id || `${tone}:${options.message}`;

  // De-duplicate: refresh existing toast in place if already visible
  const existing = activeToasts.find((t) => t.key === key);
  if (existing) {
    if (!existing.persistent) {
      if (existing.timer !== null) window.clearTimeout(existing.timer);
      existing.remainingMs = durationMs;
      existing.startedAt = Date.now();
      existing.timer = window.setTimeout(() => dismissToast(existing), durationMs);
    }
    return { dismiss: existing.dismiss, element: existing.el };
  }

  // Enforce max 3 visible toasts (evict oldest)
  while (activeToasts.length >= MAX_TOASTS) {
    removeToastImmediate(activeToasts[0]);
  }

  const role = tone === 'danger' ? 'alert' : 'status';
  const ariaLive = tone === 'danger' ? 'assertive' : 'polite';

  const el = document.createElement('div');
  el.setAttribute('data-c', 'toast');
  el.setAttribute('data-tone', tone);
  el.setAttribute('role', role);
  el.setAttribute('aria-live', ariaLive);
  el.setAttribute('aria-atomic', 'true');
  el.className = 'lp-toast';
  if (options.id) el.id = options.id;

  const msgEl = document.createElement('span');
  msgEl.className = 'lp-toast-message';
  msgEl.setAttribute('data-purpose', 'feedback');
  msgEl.textContent = options.message;
  el.appendChild(msgEl);

  const actionsEl = document.createElement('div');
  actionsEl.className = 'lp-toast-actions';

  const entry: ActiveToast = {
    key,
    el,
    timer: null,
    remainingMs: durationMs,
    startedAt: Date.now(),
    persistent,
    dismiss: () => dismissToast(entry),
  };

  const textBtnClass = tone === 'danger' ? 'lp-btn lp-btn-text lp-btn-text-danger' : 'lp-btn lp-btn-text';
  if (options.actionLabel) {
    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.setAttribute('data-c', 'Button');
    actionBtn.className = `${textBtnClass} lp-toast-action`;
    if (options.actionId) actionBtn.id = options.actionId;
    const span = document.createElement('span');
    span.textContent = options.actionLabel;
    actionBtn.appendChild(span);
    actionBtn.addEventListener('click', () => {
      try {
        void options.onAction?.();
      } finally {
        dismissToast(entry);
      }
    });
    actionsEl.appendChild(actionBtn);
  }

  if (persistent) {
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.setAttribute('data-c', 'Button');
    closeBtn.className = `${textBtnClass} lp-toast-dismiss`;
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    const closeSpan = document.createElement('span');
    closeSpan.textContent = 'Dismiss';
    closeBtn.appendChild(closeSpan);
    closeBtn.addEventListener('click', () => dismissToast(entry));
    actionsEl.appendChild(closeBtn);
  }

  if (actionsEl.childElementCount > 0) {
    el.appendChild(actionsEl);
  }
  region.appendChild(el);
  activeToasts.push(entry);

  if (!persistent) {
    const startTimer = () => {
      entry.startedAt = Date.now();
      entry.timer = window.setTimeout(() => dismissToast(entry), entry.remainingMs);
    };
    const pauseTimer = () => {
      if (entry.timer !== null) {
        window.clearTimeout(entry.timer);
        entry.timer = null;
        entry.remainingMs = Math.max(200, entry.remainingMs - (Date.now() - entry.startedAt));
      }
    };
    el.addEventListener('mouseenter', pauseTimer);
    el.addEventListener('focusin', pauseTimer);
    el.addEventListener('mouseleave', () => {
      if (entry.timer === null && activeToasts.includes(entry)) startTimer();
    });
    el.addEventListener('focusout', () => {
      if (entry.timer === null && activeToasts.includes(entry)) startTimer();
    });
    startTimer();
  }

  return { dismiss: entry.dismiss, element: el };
}

function flushPendingToast(): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    const raw = sessionStorage.getItem(PENDING_TOAST_KEY);
    if (!raw) return;
    sessionStorage.removeItem(PENDING_TOAST_KEY);
    const parsed = JSON.parse(raw) as Partial<ShowToastOptions> | null;
    if (parsed && typeof parsed.message === 'string' && parsed.message.trim()) {
      showToast({
        id: typeof parsed.id === 'string' ? parsed.id : undefined,
        message: parsed.message,
        tone: parsed.tone === 'success' || parsed.tone === 'danger' ? parsed.tone : 'neutral',
        durationMs: typeof parsed.durationMs === 'number' ? parsed.durationMs : undefined,
      });
    }
  } catch {
    // ignore malformed pending toast
  }
}

if (typeof window !== 'undefined') {
  (window as any).showToast = showToast;
  (window as any).clearAllToasts = clearAllToasts;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', flushPendingToast, { once: true });
    } else {
      flushPendingToast();
    }
  }
}
