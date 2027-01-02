import { describe, expect, it } from 'vitest';
import { deriveDashboardChecklistState, renderAdminDashboardPage } from './dashboard.js';
import { getAdminDestinations } from '../../layouts/admin-shell.js';
import { STATUS_VOCABULARY } from '../../primitives/index.js';
import { DASHBOARD_STRINGS } from '../../strings/admin/dashboard.js';

const emptyClient = {
  entries: { list: async () => ({ entries: [] }) },
  listEntries: async () => [],
} as any;

const oneEntryClient = {
  entries: { list: async () => ({ entries: [{ id: 'e-1', slug: 'e-1', title: 'Entry 1', visibility: 'public' }] }) },
  listEntries: async () => [{ id: 'e-1', slug: 'e-1', title: 'Entry 1', visibility: 'public' }],
} as any;

describe('WP-16.2 / WP-16.C / R10-02 Admin Today Dashboard', () => {
  it('renders needs-attention items from fixtures with zero inline styles', async () => {
    const html = await renderAdminDashboardPage(emptyClient, {
      pendingInboxCount: 2,
      draftCount: 3,
      pendingRulesCount: 1,
      buildFailed: true,
      backupOverdue: true,
      answeringEnabled: false,
      checklistDismissed: false,
    });

    expect(html).toContain('id="att-answering-paused"');
    expect(html).toContain('Automated answering is paused · Resume');
    expect(html).toContain('id="att-build-failed"');
    expect(html).toContain('id="att-inbox"');
    expect(html).toContain('2 visitor questions waiting for review');
    expect(html).toContain('id="att-drafts"');
    expect(html).toContain('3 unpublished drafts in workspace');
    expect(html).toContain('id="att-rules"');
    expect(html).toContain('id="att-backup"');
    expect(html).toContain('id="today-checklist-card"');
    expect(html).not.toContain('id="today-explanation"');
    expect(html).not.toMatch(/\bstyle\s*=/);
  });

  it('omits checklist card when checklistDismissed is true and shows empty line when nothing pending', async () => {
    const html = await renderAdminDashboardPage(emptyClient, {
      checklistDismissed: true,
    });
    expect(html).not.toContain('id="today-checklist-card"');
    expect(html).toContain('Nothing needs your attention.');
  });

  it('links Getting started checklist items to /admin/entries, /admin/settings/answering, and /admin/settings/backups', async () => {
    const html = await renderAdminDashboardPage(emptyClient, {
      checklistDismissed: false,
      settings: {},
    });

    expect(html).toContain('href="/admin/entries" id="step-entry"');
    expect(html).toContain('href="/admin/settings/answering" id="step-routing"');
    expect(html).toContain('href="/admin/settings/backups" id="step-backup"');
    expect(STATUS_VOCABULARY).toContain(DASHBOARD_STRINGS.checklist.completedStatus);
  });

  it('derives checklist completion from live workspace state and auto-hides when all 3 steps are done', async () => {
    const emptyState = deriveDashboardChecklistState(0, {
      settings: {
        routing: { tier1_floor: 0.82, tier2_floor: 0.55, facet_known_threshold: 0.9, replyTimeEstimate: 'Within 24 hours', publicConfidenceDisclosure: true },
        backups: { destination: null, destinations: [], agePublicKey: null, lastRestoreTest: 'not_configured', lastBackupAt: null },
      },
    });
    expect(emptyState).toEqual({ entryDone: false, routingDone: false, backupDone: false, allComplete: false });

    const partialHtml = await renderAdminDashboardPage(oneEntryClient, {
      settings: {
        routing: { tier1_floor: 0.82, tier2_floor: 0.55, facet_known_threshold: 0.9 },
        backups: { destination: null, destinations: [] },
      },
    });
    expect(partialHtml).toContain('id="today-checklist-card"');
    expect(partialHtml).toContain('id="step-entry"');
    expect(partialHtml).toContain('data-checklist-done="true"');
    expect(partialHtml).toContain('Confirmed');

    const fullHtml = await renderAdminDashboardPage(oneEntryClient, {
      settings: {
        routing: { tier1_floor: 0.88, tier2_floor: 0.55, facet_known_threshold: 0.9 },
        backups: { destination: './data/backups' },
      },
    });
    expect(fullHtml).not.toContain('id="today-checklist-card"');
  });

  it('keeps BUILTIN_DESTINATIONS order values strictly unique with Home directly above About in Write (R10-05 D1)', () => {
    const dests = getAdminDestinations();
    const orders = dests.map((d) => d.order);
    expect(new Set(orders).size).toBe(orders.length);
    expect(dests.some((d) => d.id === 'import')).toBe(false);
    expect(dests.some((d) => d.id === 'pages')).toBe(false);
    const writeIds = dests.filter((d) => d.group === 'Write').map((d) => d.id);
    const homeIdx = writeIds.indexOf('home');
    const aboutIdx = writeIds.indexOf('about');
    expect(homeIdx).toBeGreaterThanOrEqual(0);
    expect(aboutIdx).toBe(homeIdx + 1);
  });
});
