import { loadConfig } from '@limn/config';
import { BUILTIN_PROFILES, groupProfilesBySection } from '@limn/core';
import { adaptDataSource, type WebDataClient } from '../../lib/data-source.js';
import { renderAdminShell, renderPageTemplate } from '../../layouts/admin-shell.js';
import {
  renderActionBar,
  renderButton,
  renderChoiceGroup,
  renderField,
  renderFormSection,
  renderSectionHeader,
  renderStepper,
} from '../../primitives/index.js';
import { renderPageNotice, renderStatusLine } from '../../components/index.js';
import { EDITOR_STRINGS } from '../../strings/admin/editor.js';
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
    stepTitle: 'Upload files',
  });

  const profileGroups = groupProfilesBySection(Object.values(BUILTIN_PROFILES)).map((g) => ({
    label: g.sectionLabel,
    options: g.profiles.map((p) => ({ value: p.id, label: p.label })),
  }));

  const visibilitySectionHtml = renderFormSection({
    id: 'import-vis-section',
    title: EDITOR_STRINGS.actions.visibility,
    fieldsHtml: renderChoiceGroup({
      name: 'import-visibility-choice',
      mode: 'single',
      variant: 'card',
      options: [
        { id: 'import-vis-draft', value: 'draft', label: EDITOR_STRINGS.visibilityMenu.draft, checked: true },
        { id: 'import-vis-unlisted', value: 'unlisted', label: EDITOR_STRINGS.visibilityMenu.unlisted },
        { id: 'import-vis-public', value: 'public', label: EDITOR_STRINGS.visibilityMenu.public },
      ],
    }),
  });

  const detailsSectionHtml = renderFormSection({
    id: 'import-details-section',
    title: 'Details',
    fieldsHtml: `<div class="lp-stack lp-gap-related">
      ${renderField({
        kind: 'select',
        id: 'import-field-profile',
        name: 'profile',
        label: EDITOR_STRINGS.fields.profileLabel,
        value: 'case-study',
        optionGroups: profileGroups,
      })}
      ${renderField({
        kind: 'input',
        inputType: 'date',
        id: 'import-field-date',
        name: 'date',
        label: EDITOR_STRINGS.fields.dateLabel,
      })}
      ${renderField({
        kind: 'select',
        id: 'import-field-temporal',
        name: 'temporalConfidence',
        label: EDITOR_STRINGS.fields.temporalLabel,
        value: 'estimated',
        options: [...EDITOR_STRINGS.temporal],
      })}
      ${renderField({
        kind: 'input',
        id: 'import-field-tags',
        name: 'tags',
        label: 'Tags',
        placeholder: 'Comma-separated tags (optional)',
        help: 'Applied to every entry in this batch.',
      })}
    </div>`,
  });

  const bodyHtml = `
    ${stagingNoticeHtml}
    <div class="lp-stack lp-gap-related">
      ${stepperHtml}
      ${renderPageNotice({ id: 'import-status-banner', tone: 'danger', message: '', role: 'none', hidden: true })}

      <!-- Step 1: Upload files (Owner Decision D2: multi-file drag-and-drop & file picker; 1 file = 1 entry) -->
      <div id="import-step-add" class="lp-stack lp-gap-group">
        <section class="lp-stack lp-gap-group">
          <div class="lp-stack lp-gap-related">
            <div data-c="Field" data-rel="field" class="lp-field lp-field-file">
              <label class="lp-field-label" for="import-files-input">Upload files</label>
              <div class="lp-stack lp-gap-tight">
                <div id="import-dropzone" class="lp-dropzone lp-stack lp-gap-tight">
                  <p data-c="Text" data-variant="description" class="lp-description">Drag and drop files here, or choose files from your device. One file becomes one entry.</p>
                  <div class="lp-field-file-row" data-rel="control">
                    <input id="import-files-input" type="file" multiple accept=".md,.markdown,.txt,.html,.htm,.docx,.pdf,.zip" class="lp-sr-only lp-field-file-input" />
                    <label data-c="Button" class="lp-btn lp-btn-secondary lp-field-file-trigger" for="import-files-input">Choose files</label>
                  </div>
                </div>
                <p id="import-files-hint" class="lp-help-text">Markdown, text, HTML, DOCX, PDF, or ZIP · One file becomes one entry.</p>
                <p id="import-files-status" class="lp-help-text lp-is-hidden" aria-live="polite" hidden></p>
                <div id="import-files-errors" data-purpose="feedback" data-scenario="file-validation" class="lp-field-error lp-stack lp-gap-tight lp-is-hidden" hidden></div>
              </div>
            </div>
            <div id="import-files-list" data-c="List" data-variant="plain" class="lp-list lp-list-plain lp-is-hidden" hidden></div>
          </div>

          ${renderActionBar({
            level: 'page',
            primary: { id: 'btn-import-settings', label: 'Continue to settings', variant: 'primary' },
          })}
        </section>
      </div>

      <!-- Step 2: Settings (Owner Decision D2: batch Entry Settings applied to all uploaded files) -->
      <div id="import-step-settings" class="lp-stack lp-gap-group lp-is-hidden">
        <div class="lp-stack lp-gap-related">
          ${renderSectionHeader({ title: 'Settings' })}
          <div id="import-settings-summary" data-c="Text" data-purpose="meta" class="lp-type-meta">0 files selected</div>
          <div id="import-settings-files-list" data-c="List" data-variant="plain" class="lp-list lp-list-plain"></div>
        </div>

        ${visibilitySectionHtml}
        ${detailsSectionHtml}

        ${renderActionBar({
          level: 'page',
          primary: { id: 'btn-commit-batch', label: 'Import files', variant: 'primary' },
          secondary: { id: 'btn-back-add', label: 'Previous', variant: 'secondary' },
        })}
      </div>

      <!-- Done Screen (WP-18.14d V121: status + exactly two next actions) -->
      <div id="import-step-done" class="lp-stack lp-gap-group lp-is-hidden">
        ${renderStatusLine({ id: 'import-done-summary', message: 'Imported 1 entry as a private draft.', tone: 'ok' })}
        <div data-c="ActionBar" data-level="section" class="lp-action-bar lp-action-bar-section">
          ${renderButton({ id: 'btn-import-view-entries', href: '/admin/entries', label: 'View entries', variant: 'primary' })}
          ${renderButton({ id: 'btn-import-another', label: 'Import more', variant: 'secondary', type: 'button' })}
        </div>
      </div>
    </div>

${IMPORT_SCRIPT}
${options.nonce ? `<script type="module" src="/assets/client/import-page.js" nonce="${options.nonce}"></script>` : '<script type="module" src="/assets/client/import-page.js"></script>'}
  `;
  const content = renderPageTemplate({
    title: 'Import',
    description: 'Upload files and apply shared entry settings in batch. One file becomes one entry.',
    archetype: 'form',
    bodyHtml,
  });
  return renderAdminShell('Import', '/admin/entries/import', content, { nonce: options.nonce });
}
