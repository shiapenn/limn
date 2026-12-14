import { z } from '@limn/core';
import {
  renderActionBar,
  renderChoiceGroup,
  renderField,
  renderFormSection,
  renderList,
} from '../../primitives/index.js';
import { renderStatusLine } from '../../components/index.js';
import type { SettingsModuleManifest } from '../registry.js';

export const VisibilityConfigSchema = z.object({
  allowSearchIndexing: z.boolean().default(true),
  blockAiCrawlers: z.boolean().default(false),
  federationEnabled: z.boolean().default(false),
});

export type VisibilityConfig = z.infer<typeof VisibilityConfigSchema>;

export const visibilityModule: SettingsModuleManifest<VisibilityConfig> = {
  id: 'visibility',
  title: 'Visibility',
  summary: 'Search indexing and crawler rules',
  icon: 'external-link',
  order: 6,
  route: '/admin/settings/visibility',
  version: 1,
  defaults: {
    allowSearchIndexing: true,
    blockAiCrawlers: false,
    federationEnabled: false,
  },
  schema: VisibilityConfigSchema,
  status: (cfg, ctx) => {
    const raw = ctx?.settings || {};
    const vis = (raw.visibility && typeof raw.visibility === 'object' ? raw.visibility : raw) as Record<string, unknown>;
    const allow = typeof vis.allowSearchIndexing === 'boolean' ? vis.allowSearchIndexing : cfg.allowSearchIndexing;
    return allow ? 'Public' : 'Hidden';
  },
  render: (cfg, ctx) => {
    const raw = (ctx.settings || {}) as Record<string, any>;
    const vis = (raw.visibility && typeof raw.visibility === 'object' ? raw.visibility : raw) as Record<string, unknown>;
    const allowSearch = typeof vis.allowSearchIndexing === 'boolean' ? vis.allowSearchIndexing : cfg.allowSearchIndexing;
    const blockAi = typeof vis.blockAiCrawlers === 'boolean' ? vis.blockAiCrawlers : cfg.blockAiCrawlers;
    const federation = typeof vis.federationEnabled === 'boolean' ? vis.federationEnabled : cfg.federationEnabled;

    const exclusions = Array.isArray(raw.redactionExclusions)
      ? (raw.redactionExclusions as string[])
      : Array.isArray(raw.redaction?.exclusions)
        ? (raw.redaction.exclusions as string[])
        : [];

    const feedsListHtml = renderList({
      id: 'visibility-feeds-list',
      variant: 'definition',
      definitionRows: [
        { label: 'RSS feed', value: 'Published entries syndication feed' },
        { label: 'Sitemap', value: 'Public search index' },
        {
          label: 'Crawler policy',
          value: allowSearch
            ? 'Public pages indexed; admin and private routes blocked'
            : 'Search indexing paused; admin and private routes blocked',
        },
      ],
    });

    return `
      <div class="lp-stack lp-gap-section">
        <form id="settings-module-form" data-settings-module="visibility" class="lp-stack lp-gap-section">
          ${renderFormSection({
            title: 'Search and crawlers',
            description: 'Changes apply to crawler rules as soon as you save.',
            fieldsHtml: renderChoiceGroup({
              name: 'visibility-crawler-options',
              mode: 'multiple',
              variant: 'card',
              options: [
                {
                  id: 'setting-vis-search',
                  value: 'allowSearchIndexing',
                  label: 'Allow search engines to index public pages',
                  description: 'Allows search engines to crawl and list public pages.',
                  checked: allowSearch,
                },
                {
                  id: 'setting-vis-ai-crawlers',
                  value: 'blockAiCrawlers',
                  label: 'Block AI training crawlers',
                  description: 'Blocks known AI training crawlers from scraping public pages.',
                  checked: blockAi,
                },
                {
                  id: 'setting-vis-federation',
                  value: 'federationEnabled',
                  label: 'Advertise federation manifest',
                  description: 'Publishes discovery headers so external readers can subscribe.',
                  checked: federation,
                },
              ],
            }),
            actionBarHtml: renderActionBar({
              level: 'page',
              primary: { id: 'btn-save-settings-module', label: 'Save', variant: 'primary', type: 'button' },
            }),
            feedbackHtml: '<div id="settings-status-banner" class="lp-is-hidden" aria-live="polite" tabindex="-1"></div>',
          })}

          ${renderFormSection({
            title: 'Discovery feeds',
            fieldsHtml: feedsListHtml,
          })}
        </form>

        <form id="visibility-exclusions-form" class="lp-stack lp-gap-section">
          ${renderFormSection({
            id: 'visibility-exclusions-section',
            title: 'Private details',
            description: 'Terms listed here trigger a confirmation check before an entry can be published.',
            fieldsHtml: renderField({
              kind: 'textarea',
              id: 'structure-redaction-exclusions',
              name: 'exclusions',
              label: 'Excluded terms',
              value: exclusions.join('\n'),
              rows: 5,
              help: 'One per line. Matched terms require confirmation before publishing.',
            }),
            actionBarHtml: renderActionBar({
              level: 'page',
              primary: { id: 'btn-save-visibility-exclusions', label: 'Save', variant: 'primary', type: 'button' },
            }),
            feedbackHtml: renderStatusLine({ id: 'visibility-exclusions-status', message: '', className: 'lp-is-hidden' }),
          })}
        </form>
      </div>
      <script>
        (function () {
          var btn = document.getElementById('btn-save-visibility-exclusions');
          var statusEl = document.getElementById('visibility-exclusions-status');
          var area = document.getElementById('structure-redaction-exclusions');
          if (btn && area) {
            btn.addEventListener('click', async function () {
              btn.setAttribute('aria-busy', 'true');
              try {
                var list = area.value.split(/\\r?\\n/).map(function (s) { return s.trim(); }).filter(Boolean);
                var res = await window.apiClient('/api/settings/redaction', {
                  method: 'PATCH',
                  body: JSON.stringify({ exclusions: list }),
                });
                if (statusEl) {
                  statusEl.textContent = res && res.ok ? 'Saved.' : 'Could not save exclusions.';
                  statusEl.classList.remove('lp-is-hidden');
                  statusEl.hidden = false;
                }
              } finally {
                btn.removeAttribute('aria-busy');
              }
            });
          }
        })();
      </script>
    `;
  },
};
