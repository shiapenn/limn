import { z } from '@limn/core';
import { renderActionBar, renderChoiceGroup, renderField, renderFormSection } from '../../primitives/index.js';
import { WIZARD_STRINGS } from '../../strings.js';
import type { SettingsModuleManifest } from '../registry.js';

export const SiteConfigSchema = z.object({
  ownerDisplayName: z.string().default(''),
  publicAddress: z.string().default(''),
  hostingPreset: z.string().default('hobbyist-docker'),
});

export type SiteConfig = z.infer<typeof SiteConfigSchema>;

export const siteModule: SettingsModuleManifest<SiteConfig> = {
  id: 'site',
  title: 'Site',
  summary: 'Owner name, address, and hosting',
  icon: 'sliders',
  order: 0,
  route: '/admin/settings/site',
  version: 1,
  defaults: {
    ownerDisplayName: '',
    publicAddress: '',
    hostingPreset: 'hobbyist-docker',
  },
  schema: SiteConfigSchema,
  status: (cfg, ctx) => {
    const raw = ctx?.settings || {};
    const hosting = (raw.hosting && typeof raw.hosting === 'object' ? raw.hosting : {}) as Record<string, unknown>;
    const addr = String(hosting.publicAddress || raw.publicAddress || cfg.publicAddress || '').trim();
    const name = String(raw.ownerDisplayName || (raw.site as any)?.ownerDisplayName || cfg.ownerDisplayName || '').trim();
    if (name && addr) return 'Configured';
    if (name || addr) return 'Partial';
    return 'Not set up';
  },
  render: (cfg, ctx) => {
    const raw = ctx.settings || {};
    const hosting = (raw.hosting && typeof raw.hosting === 'object' ? raw.hosting : {}) as Record<string, unknown>;
    const siteObj = (raw.site && typeof raw.site === 'object' ? raw.site : {}) as Record<string, unknown>;
    const ownerDisplayName = String(raw.ownerDisplayName ?? siteObj.ownerDisplayName ?? cfg.ownerDisplayName ?? '');
    const publicAddress = String(hosting.publicAddress ?? raw.publicAddress ?? cfg.publicAddress ?? '');
    const rawPreset = String(hosting.preset ?? raw.hostingPreset ?? cfg.hostingPreset ?? 'hobbyist-docker');
    const legacyPresetMap: Record<string, string> = {
      'free-cloud': 'hobbyist-docker',
      'hobbyist-vps': 'hobbyist-docker',
      'local-only': 'private-local',
    };
    const validPresets = new Set<string>(WIZARD_STRINGS.step2.hostingPresets.map((p) => p.value));
    const mappedPreset = legacyPresetMap[rawPreset] ?? rawPreset;
    const hostingPreset = validPresets.has(mappedPreset) ? mappedPreset : 'hobbyist-docker';

    return `
      <form id="settings-module-form" data-settings-module="site" class="lp-stack lp-gap-section">
        ${renderFormSection({
          title: 'Identity and address',
          fieldsHtml: `
            ${renderField({
              kind: 'input',
              id: 'setting-site-owner-name',
              name: 'ownerDisplayName',
              label: 'Your name',
              inputType: 'text',
              value: ownerDisplayName,
              placeholder: 'Your display name',
              help: 'Shown on your site.',
            })}
            ${renderField({
              kind: 'input',
              id: 'setting-site-public-address',
              name: 'publicAddress',
              label: 'Public web address',
              inputType: 'text',
              value: publicAddress,
              placeholder: 'https://portfolio.example.org',
              help: 'Leave empty to use the address you open this site from.',
            })}
          `,
        })}

        ${renderFormSection({
          title: 'Hosting option',
          fieldsHtml: renderChoiceGroup({
            id: 'setting-site-hosting-preset',
            name: 'hosting-preset',
            mode: 'single',
            variant: 'card',
            options: WIZARD_STRINGS.step2.hostingPresets.map((preset) => ({
              value: preset.value,
              label: preset.title,
              description: `${preset.sentence} (${preset.tradeoff})`,
              checked: preset.value === hostingPreset,
            })),
          }),
        })}

        <div class="lp-stack lp-gap-related">
          ${renderActionBar({
            pageLevel: true,
            primary: { id: 'btn-save-settings-module', label: 'Save', variant: 'primary', type: 'button' },
          })}
          <div id="settings-status-banner" class="lp-is-hidden" aria-live="polite" tabindex="-1"></div>
        </div>
      </form>
    `;
  },
};
