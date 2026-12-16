import { z } from '@limn/core';
import { ADMIN_FORMAT_BYTES_SCRIPT, formatBytes } from '@limn/ui-core';
import {
  renderActionBar,
  renderField,
  renderFormSection,
  renderList,
  renderText,
} from '../../primitives/index.js';
import { renderPageNotice, renderStatusLine } from '../../components/index.js';
import type { SettingsModuleManifest } from '../registry.js';

export const StorageConfigSchema = z.object({
  maxImageMb: z.number().int().min(1).max(100).default(10),
  maxVideoMb: z.number().int().min(1).max(1000).default(100),
  quotaGb: z.number().int().min(1).max(500).default(5),
});

export type StorageConfig = z.infer<typeof StorageConfigSchema>;

export const storageModule: SettingsModuleManifest<StorageConfig> = {
  id: 'storage',
  title: 'Storage',
  summary: 'Media usage, quota, and upload limits',
  icon: 'layers',
  order: 9,
  route: '/admin/settings/storage',
  version: 1,
  defaults: {
    maxImageMb: 10,
    maxVideoMb: 100,
    quotaGb: 5,
  },
  schema: StorageConfigSchema,
  status: (_cfg, ctx) => {
    const backend = String(ctx?.config?.MEDIA_STORAGE_BACKEND || 'local');
    return backend === 's3' ? 'S3-compatible' : 'Local volume';
  },
  render: (cfg, ctx) => {
    const raw = (ctx.settings || {}) as Record<string, any>;
    const st = (raw.storage && typeof raw.storage === 'object' ? raw.storage : {}) as Record<string, any>;
    const maxImageMb = Number(st.maxImageMb ?? cfg.maxImageMb ?? 10);
    const maxVideoMb = Number(st.maxVideoMb ?? cfg.maxVideoMb ?? 100);
    const quotaGb = Number(st.quotaGb ?? cfg.quotaGb ?? 5);
    const backendRaw = String(ctx.config?.MEDIA_STORAGE_BACKEND || 'local');
    const backendLabel = backendRaw === 's3' ? 'S3-compatible' : 'Local volume';
    const initialQuotaLabel = formatBytes(quotaGb * 1024 * 1024 * 1024);

    const usageListHtml = renderList({
      id: 'storage-summary-list',
      variant: 'definition',
      definitionRows: [
        { label: 'Stored on', valueHtml: `<span id="storage-backend-value">${backendLabel}</span>` },
        { label: 'Used', valueHtml: `<span id="storage-usage-summary">0 B of ${initialQuotaLabel} (0%)</span>` },
      ],
    });

    return `
      <form id="settings-storage-form" data-settings-module="storage" class="lp-stack lp-gap-section">
        ${renderFormSection({
          title: 'Storage usage',
          fieldsHtml: `
            ${usageListHtml}
            ${renderText({ id: 'storage-quota-note', variant: 'caption', text: 'A warning appears on Today when usage reaches 80% of quota.' })}
            <div>
              <a id="link-storage-manage-files" href="/admin/media" data-c="Button" class="lp-btn lp-btn-text lp-btn-sm"><span>Manage files</span></a>
            </div>
          `,
        })}

        ${renderFormSection({
          title: 'Upload limits',
          fieldsHtml: `
            ${renderField({
              kind: 'input',
              id: 'setting-storage-max-image-mb',
              name: 'maxImageMb',
              label: 'Max image size (MiB)',
              inputType: 'number',
              value: String(maxImageMb),
              help: 'Default 10 MiB per image.',
            })}
            ${renderField({
              kind: 'input',
              id: 'setting-storage-max-video-mb',
              name: 'maxVideoMb',
              label: 'Max video size (MiB)',
              inputType: 'number',
              value: String(maxVideoMb),
              help: 'Default 100 MiB per video.',
            })}
            ${renderField({
              kind: 'input',
              id: 'setting-storage-quota-gb',
              name: 'quotaGb',
              label: 'Total storage quota (GiB)',
              inputType: 'number',
              value: String(quotaGb),
              help: 'Default 5 GiB across all uploaded media.',
            })}
          `,
          actionBarHtml: renderActionBar({
            level: 'page',
            primary: { id: 'btn-save-storage-settings', label: 'Save', variant: 'primary', type: 'button' },
          }),
          feedbackHtml: `
            ${renderStatusLine({ id: 'storage-save-status', message: '', className: 'lp-is-hidden' })}
            ${renderPageNotice({ id: 'storage-save-error', tone: 'danger', message: '', role: 'none', hidden: true })}
          `,
        })}
      </form>
      <script>
        (function() {
          ${ADMIN_FORMAT_BYTES_SCRIPT}
          const usageEl = document.getElementById('storage-usage-summary');
          const backendEl = document.getElementById('storage-backend-value');
          const saveBtn = document.getElementById('btn-save-storage-settings');
          const saveStatus = document.getElementById('storage-save-status');
          const saveError = document.getElementById('storage-save-error');

          function setNotice(el, msg) {
            if (!el) return;
            const body = el.querySelector('.lp-notice-text') || el;
            body.textContent = msg || '';
            if (msg) {
              el.setAttribute('role', 'alert');
              el.removeAttribute('hidden');
              el.classList.remove('lp-is-hidden');
            } else {
              el.removeAttribute('role');
              el.setAttribute('hidden', '');
              el.classList.add('lp-is-hidden');
            }
          }

          async function loadUsage() {
            try {
              const res = await window.apiClient('/api/media', { method: 'GET' });
              if (!res.ok) return;
              const data = await res.json();
              const used = Number(data.total_bytes || 0);
              const quota = Number(data.quota_bytes || 5 * 1024 * 1024 * 1024);
              const pct = quota > 0 ? Math.min(100, Math.round((used / quota) * 100)) : 0;
              if (usageEl) {
                usageEl.textContent = lpFormatBytes(used) + ' of ' + lpFormatBytes(quota) + ' (' + pct + '%)';
                usageEl.setAttribute('data-storage-loaded', 'true');
              }
              if (backendEl && data.backend) {
                backendEl.textContent = data.backend === 's3' ? 'S3-compatible' : 'Local volume';
              }
            } catch {}
          }

          if (saveBtn) {
            saveBtn.addEventListener('click', async function() {
              setNotice(saveError, '');
              if (saveStatus) { saveStatus.textContent = ''; saveStatus.classList.add('lp-is-hidden'); }
              const maxImageMb = Number((document.getElementById('setting-storage-max-image-mb') || {}).value || 10);
              const maxVideoMb = Number((document.getElementById('setting-storage-max-video-mb') || {}).value || 100);
              const quotaGb = Number((document.getElementById('setting-storage-quota-gb') || {}).value || 5);
              saveBtn.setAttribute('aria-busy', 'true');
              try {
                const res = await window.apiClient('/api/settings/storage', {
                  method: 'PATCH',
                  body: JSON.stringify({ maxImageMb: maxImageMb, maxVideoMb: maxVideoMb, quotaGb: quotaGb }),
                });
                if (res.ok) {
                  if (saveStatus) { saveStatus.textContent = 'Storage limits saved.'; saveStatus.classList.remove('lp-is-hidden'); }
                } else {
                  const data = await res.json().catch(function() { return {}; });
                  setNotice(saveError, data.error || ('Save failed (HTTP ' + res.status + ').'));
                }
              } catch {
                setNotice(saveError, 'Network error saving storage limits.');
              } finally {
                saveBtn.removeAttribute('aria-busy');
              }
            });
          }

          if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', loadUsage);
          } else {
            setTimeout(loadUsage, 0);
          }
        })();
      </script>
    `;
  },
};
