import { renderAdminShell, renderPageTemplate } from '../../layouts/admin-shell.js';
import { renderFormSection, renderIconButton, renderItem, renderList, renderText } from '../../primitives/index.js';
import { adaptDataSource, type WebDataClient } from '../../lib/data-source.js';
import { ADMIN_API_CLIENT_SCRIPT } from '../../lib/admin-api-client.js';
import { DASHBOARD_STRINGS } from '../../strings/admin/dashboard.js';

export interface DashboardOptions {
  nonce?: string;
  siteName?: string;
  answeringEnabled?: boolean;
  checklistDismissed?: boolean;
  hasEntries?: boolean;
  answeringReviewed?: boolean;
  backupConfigured?: boolean;
  settings?: Record<string, unknown>;
  pendingInboxCount?: number;
  draftCount?: number;
  pendingRulesCount?: number;
  buildFailed?: boolean;
  backupOverdue?: boolean;
  legacyRecoveryUsed?: boolean;
  storageUsagePct?: number;
  publicAddress?: string;
}

export interface DashboardChecklistState {
  entryDone: boolean;
  routingDone: boolean;
  backupDone: boolean;
  allComplete: boolean;
}

const DEFAULT_TIER1_FLOOR = 0.82;
const DEFAULT_TIER2_FLOOR = 0.55;
const DEFAULT_FACET_THRESHOLD = 0.9;
const DEFAULT_REPLY_TIME = 'Within 24 hours';

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' ? (val as Record<string, unknown>) : {};
}

function numField(a: Record<string, unknown>, b: Record<string, unknown>, key: string): number | undefined {
  return typeof a[key] === 'number' ? (a[key] as number) : typeof b[key] === 'number' ? (b[key] as number) : undefined;
}

export function deriveDashboardChecklistState(
  entryCount: number,
  options: DashboardOptions = {}
): DashboardChecklistState {
  const settings = asRecord(options.settings);
  const runtime = asRecord(settings.runtime);
  const routing = asRecord(settings.routing);
  const calibration = asRecord(settings.calibration);
  const backups = asRecord(settings.backups);

  const entryDone = options.hasEntries ?? entryCount > 0;
  const tier1 = numField(routing, settings, 'tier1_floor');
  const tier2 = numField(routing, settings, 'tier2_floor');
  const facet = numField(routing, settings, 'facet_known_threshold');
  const replyTime = String(routing.replyTimeEstimate ?? settings.replyTimeEstimate ?? '').trim();
  const publicDisclosure =
    typeof routing.publicConfidenceDisclosure === 'boolean'
      ? routing.publicConfidenceDisclosure
      : typeof settings.publicConfidenceDisclosure === 'boolean'
        ? settings.publicConfidenceDisclosure
        : undefined;
  const answeringFlag =
    typeof options.answeringEnabled === 'boolean'
      ? options.answeringEnabled
      : typeof runtime.automatedAnsweringEnabled === 'boolean'
        ? runtime.automatedAnsweringEnabled
        : typeof settings.automatedAnsweringEnabled === 'boolean'
          ? settings.automatedAnsweringEnabled
          : undefined;
  const calibrationChanged =
    calibration.suggestion_thresholds === true ||
    calibration.routing_calibration === true ||
    calibration.topology_audit === false ||
    calibration.scoped_constraint_mining === false;

  const routingDone =
    options.answeringReviewed ??
    Boolean(
      settings.answeringReviewed === true ||
        runtime.answeringReviewed === true ||
        routing.reviewed === true ||
        (tier1 !== undefined && Math.abs(tier1 - DEFAULT_TIER1_FLOOR) > 0.001) ||
        (tier2 !== undefined && Math.abs(tier2 - DEFAULT_TIER2_FLOOR) > 0.001) ||
        (facet !== undefined && Math.abs(facet - DEFAULT_FACET_THRESHOLD) > 0.001) ||
        (replyTime.length > 0 && replyTime !== DEFAULT_REPLY_TIME) ||
        publicDisclosure === false ||
        answeringFlag === false ||
        calibrationChanged
    );

  const backupDest = String(backups.destination ?? settings.backupDestination ?? '').trim();
  const backupDestinations = Array.isArray(backups.destinations)
    ? backups.destinations.filter((d) => typeof d === 'string' && d.trim().length > 0)
    : [];
  const backupAgeKey = String(backups.agePublicKey ?? settings.backupAgePublicKey ?? '').trim();
  const restoreDrillPassed = backups.lastRestoreTest === 'passed' || Boolean(backups.lastBackupAt);
  const backupDone =
    options.backupConfigured ??
    Boolean(backupDest || backupDestinations.length > 0 || backupAgeKey || restoreDrillPassed);

  return { entryDone, routingDone, backupDone, allComplete: entryDone && routingDone && backupDone };
}

interface AttentionItem {
  id: string;
  tone: 'warn' | 'danger' | 'neutral';
  badge: string;
  summary: string;
  actionHref: string;
}

export async function renderAdminDashboardPage(
  client: WebDataClient,
  options: DashboardOptions = {}
): Promise<string> {
  const ds = adaptDataSource(client);
  const allEntries = await ds.listEntries({ includePrivate: true });
  const draftCount = options.draftCount ?? allEntries.filter((e) => e.visibility === 'private').length;
  const pendingInboxCount = options.pendingInboxCount ?? 0;
  const pendingRulesCount = options.pendingRulesCount ?? 0;
  const buildFailed = Boolean(options.buildFailed);
  const backupOverdue = options.backupOverdue ?? false;
  const answeringOn = options.answeringEnabled ?? true;
  const checklistState = deriveDashboardChecklistState(allEntries.length, options);
  const checklistDoneById: Record<string, boolean> = {
    'step-entry': checklistState.entryDone,
    'step-routing': checklistState.routingDone,
    'step-backup': checklistState.backupDone,
  };
  const hasServerChecklistSettings =
    options.settings !== undefined ||
    (options.answeringReviewed !== undefined && options.backupConfigured !== undefined);

  /**
   * Needs attention item sources (documented in docs/design/briefs/jtbd-admin-modules.md#today):
   * 1. att-public-address: blank publicAddress when passed -> /admin/settings/site
   * 2. att-answering-paused: automatedAnsweringEnabled === false -> /admin/status
   * 3. att-build-failed: last static site build failed -> /admin/settings/backups
   * 4. att-inbox: pending visitor questions in Inbox (pendingInboxCount > 0) -> /admin/inbox
   * 5. att-drafts: private/unpublished draft entries (draftCount > 0) -> /admin/entries
   * 6. att-rules: proposed answer rules awaiting confirmation (pendingRulesCount > 0) -> /admin/audit
   * 7. att-backup: overdue backup verification drill (backupOverdue === true) -> /admin/settings/backups
   * 8. att-storage-quota: media storage usage >= 80% of MEDIA_MAX_TOTAL_BYTES -> /admin/media?status=unused
   */
  const items: AttentionItem[] = [];
  if (options.publicAddress !== undefined && !options.publicAddress.trim()) {
    items.push({ id: 'att-public-address', tone: 'neutral', badge: 'Site', summary: 'Public web address not set · Set in Site settings', actionHref: '/admin/settings/site' });
  }
  if (!answeringOn) {
    items.push({ id: 'att-answering-paused', tone: 'warn', badge: 'Paused', summary: 'Automated answering is paused · Resume', actionHref: '/admin/status' });
  }
  if (buildFailed) {
    items.push({ id: 'att-build-failed', tone: 'danger', badge: 'Build', summary: DASHBOARD_STRINGS.attention.buildFailureLabel, actionHref: '/admin/settings/backups' });
  }
  if (pendingInboxCount > 0) {
    items.push({ id: 'att-inbox', tone: 'warn', badge: 'Inbox', summary: DASHBOARD_STRINGS.attention.questionsDueLabel(pendingInboxCount), actionHref: '/admin/inbox' });
  }
  if (draftCount > 0) {
    items.push({ id: 'att-drafts', tone: 'neutral', badge: 'Drafts', summary: DASHBOARD_STRINGS.attention.draftsLabel(draftCount), actionHref: '/admin/entries' });
  }
  if (pendingRulesCount > 0) {
    items.push({ id: 'att-rules', tone: 'warn', badge: 'Rules', summary: `${pendingRulesCount} answer rule${pendingRulesCount === 1 ? '' : 's'} waiting for confirmation`, actionHref: '/admin/audit' });
  }
  if (backupOverdue) {
    items.push({ id: 'att-backup', tone: 'warn', badge: 'Backup', summary: DASHBOARD_STRINGS.attention.backupOverdueLabel, actionHref: '/admin/settings/backups' });
  }
  let storageUsagePct = options.storageUsagePct;
  if (storageUsagePct === undefined && typeof (client as any).getTotalMediaBytes === 'function') {
    try {
      const used = await (client as any).getTotalMediaBytes();
      const quota = Number(process.env.MEDIA_MAX_TOTAL_BYTES || 5 * 1024 * 1024 * 1024);
      if (quota > 0) storageUsagePct = Math.round((used / quota) * 100);
    } catch {
      // Ignore optional media usage probe
    }
  }
  if (typeof storageUsagePct === 'number' && storageUsagePct >= 80) {
    items.push({ id: 'att-storage-quota', tone: storageUsagePct >= 95 ? 'danger' : 'warn', badge: 'Storage', summary: `Storage is ${storageUsagePct}% full · Manage storage`, actionHref: '/admin/media?status=unused' });
  }

  const attentionHtml = items.length
    ? renderList({
        id: 'today-attention-list',
        variant: 'interactive',
        itemsHtml: items
          .map((item) => renderItem({ id: item.id, href: item.actionHref, title: item.summary, showChevron: true }))
          .join('\n'),
      })
    : renderText({ id: 'today-attention-list', variant: 'description', className: 'lp-page-description', text: 'Nothing needs your attention.' });

  const hydratedAttr = hasServerChecklistSettings ? ' data-checklist-hydrated="true"' : '';
  const attentionSectionHtml = renderFormSection({
    id: 'today-attention-section',
    headerId: 'today-attention-heading',
    title: DASHBOARD_STRINGS.attention.heading,
    attributes: `aria-labelledby="today-attention-heading"${hydratedAttr}`,
    fieldsHtml: attentionHtml,
  });

  const hideChecklist = Boolean(options.checklistDismissed) || checklistState.allComplete;
  const checklistHtml = hideChecklist
    ? ''
    : renderFormSection({
        id: 'today-checklist-card',
        headerId: 'today-checklist-heading',
        title: DASHBOARD_STRINGS.checklist.heading,
        attributes: `aria-labelledby="today-checklist-heading"${hydratedAttr}`,
        headerActionHtml: renderIconButton({
          id: 'btn-dismiss-today-checklist',
          ariaLabel: DASHBOARD_STRINGS.checklist.dismissLabel,
          title: DASHBOARD_STRINGS.checklist.dismissLabel,
          icon: 'close',
          iconSize: 16,
          variant: 'quiet',
        }),
        fieldsHtml: renderList({
          id: 'today-checklist-list',
          variant: 'interactive',
          itemsHtml: DASHBOARD_STRINGS.checklist.steps
            .map((step) => {
              const isDone = Boolean(checklistDoneById[step.id]);
              return renderItem({
                id: step.id,
                href: step.href,
                title: step.label,
                statusLabel: isDone ? DASHBOARD_STRINGS.checklist.completedStatus : undefined,
                statusTone: isDone ? 'ok' : undefined,
                showChevron: true,
                attributes: `data-checklist-done="${isDone ? 'true' : 'false'}"`,
              });
            })
            .join(''),
        }),
      });

  const bodyHtml = `
  ${attentionSectionHtml}

  ${checklistHtml}
<script>
(function() {
  ${ADMIN_API_CLIENT_SCRIPT}
  const dismissBtn = document.getElementById('btn-dismiss-today-checklist');
  const card = document.getElementById('today-checklist-card');
  const attentionSection = document.getElementById('today-attention-section');
  if (dismissBtn && card) {
    dismissBtn.addEventListener('click', async function() {
      dismissBtn.disabled = true;
      try {
        await apiClient('/api/settings/dashboard', {
          method: 'PATCH',
          body: JSON.stringify({ checklistDismissed: true }),
        });
        card.setAttribute('hidden', '');
      } catch (_err) {
        dismissBtn.disabled = false;
      }
    });
  }
  if (card && !card.hasAttribute('data-checklist-hydrated')) {
    var markHydrated = function() {
      card.setAttribute('data-checklist-hydrated', 'true');
      if (attentionSection) attentionSection.setAttribute('data-checklist-hydrated', 'true');
    };
    apiClient('/api/settings', { method: 'GET' }).then(function(res) {
      return res && res.ok ? res.json() : null;
    }).then(function(data) {
      if (!data) { markHydrated(); return; }
      var rt = data.runtime && typeof data.runtime === 'object' ? data.runtime : {};
      var r = data.routing && typeof data.routing === 'object' ? data.routing : {};
      var cal = data.calibration && typeof data.calibration === 'object' ? data.calibration : {};
      var bk = data.backups && typeof data.backups === 'object' ? data.backups : {};
      var entryEl = document.getElementById('step-entry');
      var entryDone = entryEl ? entryEl.getAttribute('data-checklist-done') === 'true' : false;
      var routingDone = Boolean(
        data.answeringReviewed === true || rt.answeringReviewed === true || r.reviewed === true ||
        (typeof r.tier1_floor === 'number' && Math.abs(r.tier1_floor - 0.82) > 0.001) ||
        (typeof r.tier2_floor === 'number' && Math.abs(r.tier2_floor - 0.55) > 0.001) ||
        (typeof r.facet_known_threshold === 'number' && Math.abs(r.facet_known_threshold - 0.9) > 0.001) ||
        (typeof r.replyTimeEstimate === 'string' && r.replyTimeEstimate.trim() && r.replyTimeEstimate.trim() !== 'Within 24 hours') ||
        r.publicConfidenceDisclosure === false || rt.automatedAnsweringEnabled === false ||
        cal.suggestion_thresholds === true || cal.routing_calibration === true ||
        cal.topology_audit === false || cal.scoped_constraint_mining === false
      );
      var bkDest = String(bk.destination || data.backupDestination || '').trim();
      var bkDests = Array.isArray(bk.destinations) ? bk.destinations.filter(function(d) { return typeof d === 'string' && d.trim().length > 0; }) : [];
      var bkDone = Boolean(bkDest || bkDests.length > 0 || String(bk.agePublicKey || '').trim() || bk.lastRestoreTest === 'passed' || bk.lastBackupAt);
      [
        { id: 'step-routing', href: '/admin/settings/answering', title: 'Review automated answering thresholds', done: routingDone },
        { id: 'step-backup', href: '/admin/settings/backups', title: 'Verify encrypted backup destination', done: bkDone },
      ].forEach(function(step) {
        var el = document.getElementById(step.id);
        if (!el || !step.done || el.getAttribute('data-checklist-done') === 'true') return;
        el.outerHTML = lpRenderItem({
          id: step.id, href: step.href, title: step.title,
          statusLabel: '${DASHBOARD_STRINGS.checklist.completedStatus}', statusTone: 'ok',
          showChevron: true, attributes: 'data-checklist-done="true"',
        });
      });
      if (entryDone && routingDone && bkDone) {
        card.setAttribute('hidden', '');
        card.classList.add('lp-is-hidden');
      }
      markHydrated();
    }).catch(markHydrated);
  }
  if (!document.getElementById('att-storage-quota')) {
    apiClient('/api/media', { method: 'GET' }).then(function(res) {
      return res && res.ok ? res.json() : null;
    }).then(function(data) {
      if (!data) return;
      var used = Number(data.total_bytes || 0);
      var quota = Number(data.quota_bytes || 0);
      if (quota <= 0) return;
      var pct = Math.round((used / quota) * 100);
      if (pct < 80) return;
      var listEl = document.getElementById('today-attention-list');
      if (!listEl) return;
      var itemHtml = lpRenderItem({
        id: 'att-storage-quota', href: '/admin/media?status=unused',
        title: 'Storage is ' + pct + '% full · Manage storage', showChevron: true,
      });
      if (listEl.getAttribute('data-c') === 'List') {
        listEl.insertAdjacentHTML('beforeend', itemHtml);
      } else {
        var wrap = document.createElement('div');
        wrap.id = 'today-attention-list';
        wrap.setAttribute('data-c', 'List');
        wrap.setAttribute('data-variant', 'interactive');
        wrap.className = 'lp-list lp-list-interactive';
        wrap.innerHTML = itemHtml;
        listEl.replaceWith(wrap);
      }
    }).catch(function() {});
  }
})();
</script>`;

  const content = renderPageTemplate({
    title: DASHBOARD_STRINGS.heading,
    description: DASHBOARD_STRINGS.lead,
    archetype: 'dashboard',
    bodyHtml,
  });

  return renderAdminShell(DASHBOARD_STRINGS.pageTitle, '/admin/today', content, {
    nonce: options.nonce,
    siteName: options.siteName,
    answeringEnabled: options.answeringEnabled,
    legacyRecoveryUsed: options.legacyRecoveryUsed,
  });
}
