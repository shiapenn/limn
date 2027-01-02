import { z } from '@limn/core';
import { escapeHtml } from '../../lib/html.js';
import {
  renderActionBar,
  renderButton,
  renderField,
  renderFormSection,
  renderList,
  renderText,
} from '../../primitives/index.js';
import type { SettingsModuleManifest } from '../registry.js';

export const PagesConfigSchema = z.object({
  workIntro: z.string().default(''),
  writingIntro: z.string().default(''),
  buildIntro: z.string().default(''),
  buildMasonryColumns: z.number().int().min(1).max(4).default(2),
  bookIntro: z.string().default(''),
});

export type PagesConfig = z.infer<typeof PagesConfigSchema>;

const SITE_PAGE_TABS = [
  { id: 'home', label: 'Home' },
  { id: 'about', label: 'About' },
  { id: 'work', label: 'Work' },
  { id: 'writing', label: 'Writing' },
  { id: 'build', label: 'Build' },
  { id: 'book', label: 'Book' },
] as const;

function summarizeField(raw: unknown, emptyFallback: string): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return emptyFallback;
  return s.length > 100 ? `${s.slice(0, 97)}…` : s;
}

export const pagesConfigModule: SettingsModuleManifest<PagesConfig> = {
  id: 'pages',
  title: 'Site pages',
  summary: 'Configure Home, About, Work, Writing, Build, and Book pages.',
  icon: 'columns',
  order: 7,
  route: '/admin/settings/pages',
  version: 1,
  defaults: {
    workIntro: '',
    writingIntro: '',
    buildIntro: '',
    buildMasonryColumns: 2,
    bookIntro: '',
  },
  schema: PagesConfigSchema,
  status: (_cfg, ctx) => {
    const pages = ((ctx?.settings as any)?.pages || {}) as Record<string, any>;
    const cols = typeof pages.build?.masonryColumns === 'number' ? pages.build.masonryColumns : 2;
    return `6 pages · ${cols}-col Build`;
  },
  render: (cfg, ctx) => {
    const settings = (ctx.settings || {}) as Record<string, any>;
    const home = (settings.home && typeof settings.home === 'object' ? settings.home : {}) as Record<string, any>;
    const pages = (settings.pages && typeof settings.pages === 'object' ? settings.pages : {}) as Record<string, any>;
    const aboutRec = (pages.about && typeof pages.about === 'object' ? pages.about : {}) as Record<string, any>;

    const homeStatement = typeof home.statement === 'string' ? home.statement : '';
    const homeFeaturedCount = typeof home.featuredCount === 'number' ? home.featuredCount : 3;
    const homeRecentCount = typeof home.recentCount === 'number' ? home.recentCount : 10;

    const aboutText = typeof aboutRec.about === 'string' ? aboutRec.about : (typeof aboutRec.body_md === 'string' ? aboutRec.body_md : '');
    const nowText = typeof aboutRec.now === 'string' ? aboutRec.now : (typeof pages.now?.body_md === 'string' ? pages.now.body_md : '');
    const usesText = typeof aboutRec.uses === 'string' ? aboutRec.uses : (typeof pages.uses?.body_md === 'string' ? pages.uses.body_md : '');

    const workIntro = typeof pages.work?.body_md === 'string' ? pages.work.body_md : cfg.workIntro;
    const writingIntro = typeof pages.writing?.body_md === 'string' ? pages.writing.body_md : cfg.writingIntro;
    const buildIntro = typeof pages.build?.body_md === 'string' ? pages.build.body_md : cfg.buildIntro;
    const buildCols =
      typeof pages.build?.masonryColumns === 'number' &&
      pages.build.masonryColumns >= 1 &&
      pages.build.masonryColumns <= 4
        ? pages.build.masonryColumns
        : cfg.buildMasonryColumns;
    const bookIntro = typeof pages.book?.body_md === 'string' ? pages.book.body_md : cfg.bookIntro;

    const tabsHtml = `<div data-c="Tabs" data-rel="tabs" class="lp-tabs" role="tablist" aria-label="Site pages">
      ${SITE_PAGE_TABS.map(
        (t, idx) =>
          `<a id="pages-config-tab-${t.id}" href="/admin/settings/pages?tab=${t.id}" role="tab" aria-controls="pages-config-panel-${t.id}" aria-selected="${idx === 0 ? 'true' : 'false'}" data-pages-tab="${t.id}" class="lp-tab${idx === 0 ? ' lp-tab-active' : ''}">${escapeHtml(t.label)}</a>`
      ).join('')}
    </div>`;

    const homePanel = `<div id="pages-config-panel-home" role="tabpanel" aria-labelledby="pages-config-tab-home">
      ${renderFormSection({
        title: 'Home',
        description: 'Home is edited from the Write navigation group so statement and curated counts stay in one place.',
        fieldsHtml: `
          ${renderList({
            id: 'pages-config-home-summary',
            variant: 'definition',
            definitionRows: [
              { label: 'Home statement', value: summarizeField(homeStatement, 'Not set') },
              { label: 'Featured entries count', value: String(homeFeaturedCount) },
              { label: 'Recent entries count', value: String(homeRecentCount) },
            ],
          })}
          <div>
            ${renderButton({
              id: 'btn-edit-home-settings',
              label: 'Edit Home settings',
              href: '/admin/settings/home',
              variant: 'secondary',
            })}
          </div>
        `,
      })}
    </div>`;

    const aboutPanel = `<div id="pages-config-panel-about" role="tabpanel" aria-labelledby="pages-config-tab-about" hidden>
      ${renderFormSection({
        title: 'About',
        description: 'About, Now, Uses, and Revision history are edited in the About module.',
        fieldsHtml: `
          ${renderList({
            id: 'pages-config-about-summary',
            variant: 'definition',
            definitionRows: [
              { label: 'About', value: summarizeField(aboutText, 'Empty (hidden on public /about)') },
              { label: 'Now', value: summarizeField(nowText, 'Empty (hidden on public /about)') },
              { label: 'Uses', value: summarizeField(usesText, 'Empty (hidden on public /about)') },
            ],
          })}
          <div>
            ${renderButton({
              id: 'btn-edit-about-page',
              label: 'Edit About page',
              href: '/admin/pages',
              variant: 'secondary',
            })}
          </div>
        `,
      })}
    </div>`;

    const workPanel = `<div id="pages-config-panel-work" role="tabpanel" aria-labelledby="pages-config-tab-work" hidden>
      <div class="lp-stack lp-gap-section">
        ${renderFormSection({
          title: 'Work',
          fieldsHtml: renderField({
            kind: 'textarea',
            id: 'setting-pages-work-intro',
            name: 'workIntro',
            label: 'Work introduction',
            value: workIntro,
            rows: 6,
            placeholder: 'Short introduction shown at the top of Work.',
            help: 'Shown above your Work entries.',
          }),
        })}
        ${renderActionBar({
          pageLevel: true,
          primary: {
            id: 'btn-save-pages-work',
            label: 'Save',
            variant: 'primary',
            type: 'button',
            dataAttrs: { 'save-page-slug': 'work' },
          },
        })}
      </div>
    </div>`;

    const writingPanel = `<div id="pages-config-panel-writing" role="tabpanel" aria-labelledby="pages-config-tab-writing" hidden>
      <div class="lp-stack lp-gap-section">
        ${renderFormSection({
          title: 'Writing',
          fieldsHtml: renderField({
            kind: 'textarea',
            id: 'setting-pages-writing-intro',
            name: 'writingIntro',
            label: 'Writing introduction',
            value: writingIntro,
            rows: 6,
            placeholder: 'Short introduction shown at the top of Writing.',
            help: 'Shown above your Writing entries.',
          }),
        })}
        ${renderActionBar({
          pageLevel: true,
          primary: {
            id: 'btn-save-pages-writing',
            label: 'Save',
            variant: 'primary',
            type: 'button',
            dataAttrs: { 'save-page-slug': 'writing' },
          },
        })}
      </div>
    </div>`;

    const buildPanel = `<div id="pages-config-panel-build" role="tabpanel" aria-labelledby="pages-config-tab-build" hidden>
      <div class="lp-stack lp-gap-section">
        ${renderFormSection({
          title: 'Build',
          fieldsHtml: `
            ${renderField({
              kind: 'textarea',
              id: 'setting-pages-build-intro',
              name: 'buildIntro',
              label: 'Build introduction',
              value: buildIntro,
              rows: 6,
              placeholder: 'Short introduction shown at the top of Build.',
              help: 'Shown above your Build entries.',
            })}
            ${renderField({
              kind: 'select',
              id: 'setting-pages-build-masonry',
              name: 'masonryColumns',
              label: 'Masonry columns',
              value: String(buildCols),
              options: [
                { value: '1', label: '1 column' },
                { value: '2', label: '2 columns' },
                { value: '3', label: '3 columns' },
                { value: '4', label: '4 columns' },
              ],
              help: 'Number of columns on the Build page (1 to 4).',
            })}
          `,
        })}
        ${renderActionBar({
          pageLevel: true,
          primary: {
            id: 'btn-save-pages-build',
            label: 'Save',
            variant: 'primary',
            type: 'button',
            dataAttrs: { 'save-page-slug': 'build' },
          },
        })}
      </div>
    </div>`;

    const bookPanel = `<div id="pages-config-panel-book" role="tabpanel" aria-labelledby="pages-config-tab-book" hidden>
      <div class="lp-stack lp-gap-section">
        ${renderFormSection({
          title: 'Book',
          fieldsHtml: `
            ${renderField({
              kind: 'textarea',
              id: 'setting-pages-book-intro',
              name: 'bookIntro',
              label: 'Book introduction',
              value: bookIntro,
              rows: 6,
              placeholder: 'Short introduction shown above the booking request form.',
              help: 'Shown on the public Book page.',
            })}
            ${renderText({ variant: 'caption', text: 'Booking requests are managed in Respond > Bookings.' })}
          `,
        })}
        ${renderActionBar({
          pageLevel: true,
          primary: {
            id: 'btn-save-pages-book',
            label: 'Save',
            variant: 'primary',
            type: 'button',
            dataAttrs: { 'save-page-slug': 'book' },
          },
        })}
      </div>
    </div>`;

    return `
      <div id="settings-pages-config" data-settings-module="pages" class="lp-stack lp-gap-related">
        ${tabsHtml}
        <div class="lp-page-sections">
          ${homePanel}
          ${aboutPanel}
          ${workPanel}
          ${writingPanel}
          ${buildPanel}
          ${bookPanel}
        </div>
      </div>
      <script>
        (function () {
          var root = document.getElementById('settings-pages-config');
          if (!root) return;
          var validTabs = ['home', 'about', 'work', 'writing', 'build', 'book'];
          var tabs = Array.from(root.querySelectorAll('[data-pages-tab]'));
          var emitToast = function (msg, tone) {
            if (typeof window.showToast === 'function' && msg) {
              window.showToast({ message: String(msg), tone: tone || 'neutral' });
            }
          };

          var activateTab = function (key, pushUrl) {
            var active = validTabs.indexOf(key) !== -1 ? key : 'home';
            tabs.forEach(function (t) {
              var isMatch = t.getAttribute('data-pages-tab') === active;
              t.setAttribute('aria-selected', isMatch ? 'true' : 'false');
              t.classList.toggle('lp-tab-active', isMatch);
            });
            validTabs.forEach(function (id) {
              var panel = document.getElementById('pages-config-panel-' + id);
              if (panel) panel.hidden = id !== active;
            });
            if (pushUrl && window.history && typeof window.history.pushState === 'function') {
              window.history.pushState({ tab: active }, '', '/admin/settings/pages?tab=' + encodeURIComponent(active));
            }
          };

          var syncFromUrl = function () {
            var params = new URLSearchParams(window.location.search);
            var qTab = params.get('tab');
            if (qTab && validTabs.indexOf(qTab) !== -1) {
              activateTab(qTab, false);
            }
          };
          syncFromUrl();

          tabs.forEach(function (tab, idx) {
            tab.addEventListener('click', function (e) {
              e.preventDefault();
              activateTab(tab.getAttribute('data-pages-tab') || 'home', true);
            });
            tab.addEventListener('keydown', function (e) {
              if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
              e.preventDefault();
              var nextIdx = e.key === 'ArrowRight' ? (idx + 1) % tabs.length : (idx - 1 + tabs.length) % tabs.length;
              tabs[nextIdx].focus();
              activateTab(tabs[nextIdx].getAttribute('data-pages-tab') || 'home', true);
            });
          });
          window.addEventListener('popstate', syncFromUrl);

          root.addEventListener('click', async function (e) {
            var btn = e.target && e.target.closest ? e.target.closest('[data-save-page-slug]') : null;
            if (!btn) return;
            var slug = btn.getAttribute('data-save-page-slug');
            if (!slug) return;
            var introEl = document.getElementById('setting-pages-' + slug + '-intro');
            var payload = { body_md: introEl ? introEl.value : '' };
            if (slug === 'build') {
              var colsEl = document.getElementById('setting-pages-build-masonry');
              payload.masonryColumns = colsEl ? Number(colsEl.value) : 2;
            }
            btn.disabled = true;
            try {
              var res = await window.apiClient('/api/settings/pages/' + encodeURIComponent(slug), {
                method: 'PUT',
                body: JSON.stringify(payload),
              });
              var data = res ? await res.json().catch(function () { return {}; }) : {};
              if (res && res.ok) {
                emitToast('Saved.', 'success');
              } else {
                var pageErr = data && data.message ? String(data.message) : 'Could not save page settings.';
                emitToast(pageErr, 'danger');
              }
            } catch {
              emitToast('Could not save page settings.', 'danger');
            } finally {
              btn.disabled = false;
            }
          });
        })();
      </script>
    `;
  },
};
