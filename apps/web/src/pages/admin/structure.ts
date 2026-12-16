import { loadConfig } from '@limn/config';
import { BUILTIN_PROFILES } from '@limn/core';
import { renderAdminShell, renderPageTemplate } from '../../layouts/admin-shell.js';
import { renderFormSection, renderItem, renderList } from '../../primitives/index.js';

export async function renderAdminStructurePage(
  _clientOrRepo: any,
  options: { siteName?: string; answeringEnabled?: boolean; initialSettings?: Record<string, unknown>; nonce?: string } = {}
): Promise<string> {
  const cfg = loadConfig();
  const profiles = Object.values(BUILTIN_PROFILES);

  const profilesListHtml = renderList({
    id: 'structure-profiles-list',
    variant: 'plain',
    itemsHtml: profiles
      .map((p) => {
        const roleLabels = Array.isArray(p.roles)
          ? p.roles
              .map((r) => (typeof r === 'string' ? r : String(r?.label || r?.id || '')))
              .filter(Boolean)
          : [];
        return renderItem({
          title: String(p.label || p.id),
          subtitle: roleLabels.length > 0 ? `Roles: ${roleLabels.join(', ')}` : undefined,
        });
      })
      .join(''),
  });

  const bodyHtml = `
    <div class="lp-stack lp-gap-section">
      ${renderFormSection({
        id: 'structure-profiles-section',
        title: 'Entry profiles',
        description: 'Built-in entry templates used when writing or importing entries. Private detail exclusions live in Settings > Visibility.',
        fieldsHtml: profilesListHtml,
      })}
    </div>`;

  const content = renderPageTemplate({
    title: 'Structure',
    description: 'Read-only reference of built-in entry profiles and their narrative roles.',
    archetype: 'list',
    bodyHtml,
  });

  return renderAdminShell('Structure', '/admin/structure', content, {
    siteName: options.siteName ?? cfg.PUBLIC_SITE_NAME,
    answeringEnabled: options.answeringEnabled,
    nonce: options.nonce,
  });
}
