import { describe, expect, it } from 'vitest';
import { renderAdminPagesEditorPage } from './pages.js';
import { renderAdminShell } from '../../layouts/admin-shell.js';
import { homeModule } from '../../settings/modules/home.js';
import { pagesConfigModule } from '../../settings/modules/pages-config.js';
import { renderStaticPage } from '../public/static.js';
import { STATUS_VOCABULARY } from '../../primitives/index.js';

describe('R10-05 D1: About module, Home nav move, public /about, and 6-tab Site pages config', () => {
  it('renders About module with title, description, two tabs, three fields with helper texts, and revision delete actions', async () => {
    const html = await renderAdminPagesEditorPage(null, {
      initialSettings: {
        pages: {
          about: {
            slug: 'about',
            title: 'About',
            about: 'Systems engineer.',
            now: 'Building Limn.',
            uses: 'TypeScript and PostgreSQL.',
            body_md: 'Systems engineer.',
            updatedAt: '2026-05-01T10:00:00.000Z',
            revisions: [
              { id: 'rev_1', about: 'Older bio.', now: '', uses: '', body_md: 'Older bio.', savedAt: '2026-04-01T10:00:00.000Z' },
              { id: 'rev_2', about: 'Systems engineer.', now: 'Building Limn.', uses: 'TypeScript and PostgreSQL.', body_md: 'Systems engineer.', savedAt: '2026-05-01T10:00:00.000Z' },
            ],
          },
        },
      },
    });

    expect(html).toContain('>About</h1>');
    expect(html).toContain('Edit the About page.');
    expect(html).toContain('id="about-tab-content"');
    expect(html).toContain('id="about-tab-history"');
    expect(html).toContain('Introduce yourself.');
    expect(html).toContain('What I am currently focused on.');
    expect(html).toContain('Tools, stack, and hardware I rely on.');
    expect(html).toContain('id="btn-save-page-section"');
    expect(STATUS_VOCABULARY).toContain('Current');
    expect(html).toContain('data-delete-revision-id="rev_1"');
    expect(html).not.toContain('data-delete-revision-id="rev_2"');
    expect(html).not.toMatch(/\bstyle\s*=/);
  });

  it('places Home directly above About in the Write launcher group and omits Home from Configure', () => {
    const html = renderAdminShell('Today', '/admin', '<p>Body</p>');
    const writeMatch = html.match(/<div class="lp-launcher-heading">Write<\/div>([\s\S]*?)<\/div>/);
    const configMatch = html.match(/<div class="lp-launcher-heading">Configure<\/div>([\s\S]*?)<\/div>/);
    expect(writeMatch).toBeTruthy();
    expect(configMatch).toBeTruthy();

    const writeBlock = writeMatch![1];
    const configBlock = configMatch![1];
    const homePos = writeBlock.indexOf('href="/admin/settings/home"');
    const aboutPos = writeBlock.indexOf('href="/admin/pages"');
    expect(homePos).toBeGreaterThan(-1);
    expect(aboutPos).toBeGreaterThan(homePos);
    expect(writeBlock).toContain('>Home<');
    expect(writeBlock).toContain('>About<');
    expect(writeBlock).not.toContain('>Pages<');

    expect(configBlock).not.toContain('href="/admin/settings/home"');
    expect(configBlock).toContain('href="/admin/settings/pages"');
    expect(configBlock).toContain('>Site pages<');
  });

  it('uses "Featured entries count" and "Recent entries count" in the Home settings module', () => {
    const html = homeModule.render(homeModule.defaults, { settings: {}, config: {} });
    expect(html).toContain('Featured entries count');
    expect(html).toContain('Recent entries count');
    expect(html).not.toContain('Featured items count');
  });

  it('renders 6-tab Site pages config with zero duplicate form inputs for Home and About', () => {
    const html = pagesConfigModule.render(pagesConfigModule.defaults, {
      settings: {
        home: { statement: 'Hello world', featuredCount: 4, recentCount: 8 },
        pages: {
          about: { about: 'Bio text', now: '', uses: 'Editor' },
          build: { body_md: 'Things shipped', masonryColumns: 3 },
        },
      },
      config: {},
    });

    for (const id of ['home', 'about', 'work', 'writing', 'build', 'book']) {
      expect(html).toContain(`id="pages-config-tab-${id}"`);
      expect(html).toContain(`id="pages-config-panel-${id}"`);
    }

    const homePanel = html.match(/id="pages-config-panel-home"[\s\S]*?(?=id="pages-config-panel-about")/)?.[0] ?? '';
    expect(homePanel).toContain('Edit Home settings');
    expect(homePanel).toContain('href="/admin/settings/home"');
    expect(homePanel).not.toMatch(/<(input|textarea|select)\b/i);

    const aboutPanel = html.match(/id="pages-config-panel-about"[\s\S]*?(?=id="pages-config-panel-work")/)?.[0] ?? '';
    expect(aboutPanel).toContain('Edit About page');
    expect(aboutPanel).toContain('href="/admin/pages"');
    expect(aboutPanel).not.toMatch(/<(input|textarea|select)\b/i);

    expect(html).toContain('id="setting-pages-work-intro"');
    expect(html).toContain('id="setting-pages-writing-intro"');
    expect(html).toContain('id="setting-pages-build-intro"');
    expect(html).toContain('id="setting-pages-build-masonry"');
    expect(html).toContain('id="setting-pages-book-intro"');
  });

  it('renders public /about from About, Now, and Uses as Markdown HTML and hides empty sections', () => {
    const emptyHtml = renderStaticPage('about', undefined, { pages: { about: { about: '', now: '', uses: '' } } });
    expect(emptyHtml).toContain('Nothing published yet');

    const partialHtml = renderStaticPage('about', undefined, {
      pages: {
        about: {
          about: 'I build **reliable** systems.',
          now: '   ',
          uses: '- Helix\n- PostgreSQL',
        },
      },
    });
    expect(partialHtml).toContain('data-about-section="about"');
    expect(partialHtml).toContain('<strong>reliable</strong>');
    expect(partialHtml).not.toContain('data-about-section="now"');
    expect(partialHtml).toContain('data-about-section="uses"');
    expect(partialHtml).toContain('<li>PostgreSQL</li>');
  });
});
