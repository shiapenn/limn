import { describe, it, expect } from 'vitest';
import { renderReferenceEditorPage } from './editor.js';
import { EDITOR_STRINGS, formatCount } from '../../../strings/admin/editor.js';
import { createWebApp } from '../../../app.js';

describe('WP-15.7 Reference Editor Page', () => {
  it('renders without inline styles, text glyph icons, public nav/footer, or internal jargon', () => {
    const html = renderReferenceEditorPage({
      entries: [
        {
          id: 'entry-1',
          slug: 'architecture-notes',
          title: 'Architecture notes',
          body: 'Initial draft body.',
          visibility: 'draft',
          date: '2026-11-14',
          temporalConfidence: 'exact',
          profile: 'decision',
        },
      ],
      selectedId: 'entry-1',
      siteName: 'Limn',
      initialTheme: 'light',
    });

    // Zero inline styles
    expect(html).not.toMatch(/\sstyle="/i);

    // Self-hosted SVG sprite present, zero text-glyph icons
    expect(html).toContain('id="lp-icon-sprite"');
    expect(html).not.toContain('▾');
    expect(html).not.toContain('◐');

    // Target-mode theme toggle rule in light mode -> moon + "Switch to dark theme"
    expect(html).toContain('#lp-icon-moon');
    expect(html).toContain('aria-label="Switch to dark theme"');

    // No public nav or footer, no unofficial fork notice, no Publish Now, no directional copy
    expect(html).not.toContain('unofficial fork');
    expect(html).not.toContain('Publish Now');
    expect(html).not.toContain('Signed preview token');
    expect(html).not.toContain('Enrichment pipeline');
    expect(html).not.toMatch(/\bL[0-3]\b/);
    expect(html).not.toMatch(/\b(above|below)\b/i);

    // Details and Structure sections live in Settings view and do not repeat entry visibility state (UX-78)
    expect(html).toContain('id="ref-details-section"');
    expect(html).toContain('id="ref-structure-section"');

    // Only the 4 D-FEEDBACK places may carry role="status" or role="alert"
    const roleMatches = html.match(/role="(status|alert)"/g) ?? [];
    expect(roleMatches.length).toBeLessThanOrEqual(4);
  });

  it('uses sun icon and "Switch to light theme" in dark mode, and single-numbered first-run guide', () => {
    const darkFirstRun = renderReferenceEditorPage({
      entries: [],
      showWalkthrough: true,
      initialTheme: 'dark',
    });

    expect(darkFirstRun).toContain('#lp-icon-sun');
    expect(darkFirstRun).toContain('aria-label="Switch to light theme"');
    expect(darkFirstRun).toContain('<ol class="lp-empty-guide-steps">');
    expect(darkFirstRun).not.toContain('1. 1.');
  });

  it('provides single count/plural helper in strings catalogue', () => {
    expect(formatCount(0, 'entry', 'entries')).toBe('0 entries');
    expect(formatCount(1, 'entry', 'entries')).toBe('1 entry');
    expect(formatCount(3, 'entry', 'entries')).toBe('3 entries');
    expect(EDITOR_STRINGS.actions.saveDraft).toBe('Save draft');
    expect(EDITOR_STRINGS.feedback.errorTitleRequired).toBe('Enter a title to save this entry.');
  });

  it('renders History icon on both new and existing entries and consistent Save label across all visibilities (R10-10)', () => {
    const newHtml = renderReferenceEditorPage({
      entries: [
        {
          id: 'new',
          slug: '',
          title: '',
          body: '',
          visibility: 'draft',
          date: '2026-12-20',
          temporalConfidence: 'exact',
          profile: 'freeform',
        },
      ],
      selectedId: 'new',
      isNew: true,
    });
    expect(newHtml).toContain('id="ref-btn-history"');
    expect(newHtml).toMatch(/id="ref-btn-save"[^>]*><span>Save<\/span><\/button>/);

    for (const visibility of ['draft', 'unlisted', 'public'] as const) {
      const html = renderReferenceEditorPage({
        entries: [
          {
            id: `entry-${visibility}`,
            slug: `entry-${visibility}`,
            title: `Entry ${visibility}`,
            body: 'Body copy.',
            visibility,
            date: '2026-12-20',
            temporalConfidence: 'exact',
            profile: 'freeform',
          },
        ],
        selectedId: `entry-${visibility}`,
      });
      expect(html).toContain('id="ref-btn-history"');
      expect(html).toMatch(/id="ref-btn-save"[^>]*><span>Save<\/span><\/button>/);
    }
  });

  it('requires admin session and excludes reference editor routes and fixture/theme params in production', async () => {
    const routes = [
      '/admin/entries/editor',
      '/admin/entries/editor?fixture=draft&theme=dark',
      '/admin/entries/new?theme=light',
      '/admin/entries/entry-1?fixture=public&theme=dark',
    ];

    const unauthApp = createWebApp({
      checkSession: async () => ({ authenticated: false, setupRequired: false }),
    }).app;
    for (const route of routes) {
      const res = await unauthApp.request(route);
      expect(res.status, `unauth ${route}`).toBe(302);
      expect(res.headers.get('location')).toBe('/admin/login');
    }

    const mockEntry1 = {
      id: 'entry-1',
      slug: 'entry-1',
      title: 'Entry 1',
      body: 'Body 1',
      visibility: 'public',
    };
    const authApp = createWebApp({
      checkSession: async () => ({ authenticated: true, setupRequired: false }),
      client: {
        entries: {
          list: async () => ({ entries: [mockEntry1] }),
          get: async (id: string) => (id === 'entry-1' ? { entry: mockEntry1 } : null),
        },
        listEntries: async () => [mockEntry1],
      } as any,
    }).app;
    for (const route of routes) {
      const res = await authApp.request(route);
      expect(res.status, `auth non-prod ${route}`).toBe(200);
    }

    const prevEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      const prodApp = createWebApp({
        checkSession: async () => ({ authenticated: true, setupRequired: false }),
        client: {
          entries: {
            list: async () => ({ entries: [mockEntry1] }),
            get: async (id: string) => (id === 'entry-1' ? { entry: mockEntry1 } : null),
          },
          listEntries: async () => [mockEntry1],
        } as any,
      }).app;
      const editorRes = await prodApp.request('/admin/entries/editor?fixture=draft&theme=dark');
      expect(editorRes.status, 'prod /admin/entries/editor').toBe(404);

      for (const route of ['/admin/entries/new?theme=light', '/admin/entries/entry-1?fixture=public&theme=dark']) {
        const res = await prodApp.request(route);
        expect(res.status, `prod §6.4 route ${route}`).toBe(200);
        const body = await res.text();
        expect(body, `prod ${route} ignores ?theme=dark`).not.toContain('<html lang="en" data-theme="dark">');
        expect(body, `prod ${route} does not render reference editor fixture`).not.toContain('id="ed-save-draft"');
      }
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});
