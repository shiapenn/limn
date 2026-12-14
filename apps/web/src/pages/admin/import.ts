import { loadConfig } from '@limn/config';
import { adaptDataSource, type WebDataClient } from '../../lib/data-source.js';
import { renderAdminShell, renderPageTemplate } from '../../layouts/admin-shell.js';
import {
  renderActionBar,
  renderButton,
  renderItem,
  renderList,
  renderSectionHeader,
  renderStepper,
} from '../../primitives/index.js';
import { renderPageNotice, renderStatusLine } from '../../components/index.js';
import { IMPORT_SCRIPT } from './import-script.js';

export async function renderAdminImportPage(repo: WebDataClient, options: { nonce?: string } = {}): Promise<string> {
  repo = adaptDataSource(repo);
  const cfg = loadConfig();

  const stagingNoticeHtml =
    cfg.DEPLOYMENT_CLASS === 'staging'
      ? `<div data-banner="staging-import-disabled">${renderPageNotice({
          tone: 'warn',
          message:
            'Import Disabled on Staging: Import is disabled in staging environments to keep synthetic data isolated.',
        })}</div>`
      : '';

  const stepperHtml = renderStepper({
    id: 'import-stepper',
    currentStep: 1,
    totalSteps: 2,
    stepTitle: 'Add material',
  });

  const doneNextStepsHtml = renderList({
    id: 'import-done-next-steps',
    variant: 'interactive',
    itemsHtml: [
      renderItem({
        href: '/admin/audit',
        title: 'Check for contradictions',
        subtitle: 'Scan newly imported claims against existing entries.',
        showChevron: true,
      }),
      renderItem({
        id: 'btn-import-another',
        href: '#import-again',
        title: 'Import more material',
        subtitle: 'Start a fresh import batch.',
        showChevron: true,
      }),
    ].join(''),
  });

  const bodyHtml = `
    ${stagingNoticeHtml}
    <div class="lp-stack lp-gap-related">
      ${stepperHtml}
      ${renderPageNotice({ id: 'import-status-banner', tone: 'danger', message: '', role: 'none', hidden: true })}

      <!-- Step 1: Add Material -->
      <div id="import-step-add" class="lp-stack lp-gap-group">
        <section class="lp-stack lp-gap-group">
          <div class="lp-stack lp-gap-related">
            <div data-c="Field" data-rel="field" class="lp-field lp-field-file">
              <label class="lp-field-label" for="import-files-input">Upload files</label>
              <div class="lp-stack lp-gap-tight">
                <div class="lp-field-file-row" data-rel="control">
                  <input id="import-files-input" type="file" multiple accept=".md,.markdown,.txt,.html,.htm,.docx,.pdf,.zip" class="lp-sr-only lp-field-file-input" />
                  <label data-c="Button" class="lp-btn lp-btn-secondary lp-field-file-trigger" for="import-files-input">Choose files</label>
                </div>
                <p id="import-files-hint" class="lp-help-text">Markdown, text, HTML, DOCX, PDF, or ZIP</p>
                <p id="import-files-status" class="lp-help-text lp-is-hidden" aria-live="polite" hidden></p>
                <div id="import-files-errors" data-purpose="feedback" data-scenario="file-validation" class="lp-field-error lp-stack lp-gap-tight lp-is-hidden" hidden></div>
              </div>
            </div>
            <div data-c="Field" data-rel="field" class="lp-field">
              <label class="lp-field-label" for="import-paste-area">Markdown or text</label>
              <textarea id="import-paste-area" rows="10" class="lp-input lp-textarea lp-editor-source-textarea" placeholder="# Migrating to Postgres Advisory Locks&#10;&#10;In 2024 we eliminated lock contention by migrating to PostgreSQL 15 advisory locks...&#10;&#10;---&#10;&#10;# Edge Microservice Architecture&#10;&#10;Designed multi-region edge gateways on Cloudflare Workers..."></textarea>
              <p class="lp-field-help">Separate several entries with <code>---</code>.</p>
            </div>
          </div>

          ${renderActionBar({
            level: 'page',
            primary: { id: 'btn-import-review', label: 'Continue to review', variant: 'primary' },
          })}
        </section>
      </div>

      <!-- Step 2: Review -->
      <div id="import-step-triage" class="lp-stack lp-gap-group lp-is-hidden">
        <section data-c="FormSection" data-rel="section" class="lp-form-section lp-stack lp-gap-group">
          <div class="lp-stack lp-gap-related">
            ${renderSectionHeader({ title: 'Review items' })}
            <div class="lp-stack lp-gap-group">
              <div class="lp-stack lp-gap-tight">
                <div id="import-review-counter" data-c="Text" data-purpose="meta" class="lp-type-meta">0 of 0 reviewed</div>
                <p class="triage-keys-legend" data-c="Text" data-purpose="helper" aria-label="Keyboard shortcuts">Keys: <kbd>J</kbd> / <kbd>K</kbd> next or previous · <kbd>A</kbd> include · <kbd>S</kbd> leave out · <kbd>R</kbd> change type · <kbd>D</kbd> set date</p>
              </div>
              <div data-c="ActionBar" data-level="item" data-rel="actions" class="lp-action-bar lp-action-bar-item">
                ${renderButton({ id: 'btn-bulk-accept', label: 'Include all', variant: 'secondary', size: 'sm' })}
              </div>
              <div id="triage-cards-container" data-c="List" data-variant="plain" class="lp-list lp-list-plain"></div>
            </div>
          </div>

          ${renderActionBar({
            level: 'page',
            primary: { id: 'btn-commit-batch', label: 'Import included', variant: 'primary' },
            secondary: { id: 'btn-back-add', label: 'Previous', variant: 'secondary' },
          })}
        </section>
      </div>

      <!-- Done Screen -->
      <div id="import-step-done" class="lp-stack lp-gap-group lp-is-hidden">
        ${renderStatusLine({ id: 'import-done-summary', message: 'Imported 1 entry as a private draft.', tone: 'ok' })}
        ${renderActionBar({
          level: 'page',
          primary: { id: 'btn-import-view-entries', href: '/admin/entries', label: 'View entries', variant: 'primary' },
        })}
        <section data-c="FormSection" data-rel="section" class="lp-form-section lp-stack lp-gap-group">
          <div class="lp-stack lp-gap-related">
            ${renderSectionHeader({ title: 'What next?' })}
            ${doneNextStepsHtml}
          </div>
        </section>
      </div>
    </div>

${IMPORT_SCRIPT}
${options.nonce ? `<script type="module" src="/assets/client/import-page.js" nonce="${options.nonce}"></script>` : '<script type="module" src="/assets/client/import-page.js"></script>'}
  `;
  const content = renderPageTemplate({
    title: 'Import',
    description: 'Upload or paste existing material, review each item, and choose which entries to import.',
    archetype: 'form',
    bodyHtml,
  });
  return renderAdminShell('Import', '/admin/import', content, { nonce: options.nonce });
}
