import { pluralize } from '@limn/ui-core/plural';
import { fetchWithCsrf } from './api-request.js';

interface UploadedImportFile {
  id: string;
  title: string;
  slug: string;
  body_md: string;
  sourceFilename: string;
}

type ImportStep = 'add' | 'settings' | 'done';

function mapImportError(status: number, data: Record<string, unknown>, fallback: string): string {
  if (status === 401) {
    return 'Your session has expired. Sign in again.';
  }
  if (status === 403) {
    const code = String(data.code || '');
    const errText = String(data.error || data.message || '').toLowerCase();
    if (code === 'STAGING_IMPORT_DISABLED' || errText.includes('staging')) {
      return 'Import is disabled on staging.';
    }
    return 'Reload and try again.';
  }
  if (data && data.message) return String(data.message);
  if (data && data.error) return String(data.error);
  return fallback;
}

function escapeHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeDisplayText(s: string): string {
  return String(s || '').replace(/[\u00A0\u2007\u202F]+/g, ' ').trim();
}

function renderListItem(opts: {
  id?: string;
  title: string;
  subtitle?: string;
  actionsHtml?: string;
  attributes?: string;
}): string {
  const fn = (window as unknown as { lpRenderItem?: (o: Record<string, unknown>) => string }).lpRenderItem;
  if (typeof fn === 'function') {
    return fn(opts);
  }
  const attrs = opts.attributes ? ` ${opts.attributes}` : '';
  const idAttr = opts.id ? ` id="${escapeHtml(opts.id)}"` : '';
  return `<div${idAttr} data-c="Item" class="lp-item"${attrs}>
    <div class="lp-item-body">
      <div class="lp-item-title">${escapeHtml(opts.title)}</div>
      ${opts.subtitle ? `<div class="lp-item-subtitle">${escapeHtml(opts.subtitle)}</div>` : ''}
    </div>
    ${opts.actionsHtml ? `<div class="lp-item-actions">${opts.actionsHtml}</div>` : ''}
  </div>`;
}

function isJobConsumed(jobId: string): boolean {
  if (!jobId) return false;
  try {
    return sessionStorage.getItem('lp_import_consumed_' + jobId) === '1';
  } catch {
    return false;
  }
}

function markJobConsumed(jobId: string): void {
  if (!jobId) return;
  try {
    sessionStorage.setItem('lp_import_consumed_' + jobId, '1');
  } catch {
    // Ignore storage errors
  }
}

function initImportWorkflow(): void {
  const fileInput = document.getElementById('import-files-input') as HTMLInputElement | null;
  const dropzone = document.getElementById('import-dropzone');
  const fileStatusEl = document.getElementById('import-files-status');
  const fileErrorsEl = document.getElementById('import-files-errors');
  const filesListEl = document.getElementById('import-files-list');
  const settingsSummaryEl = document.getElementById('import-settings-summary');
  const settingsFilesListEl = document.getElementById('import-settings-files-list');
  const banner = document.getElementById('import-status-banner');
  const continueBtn = document.getElementById('btn-import-settings') as HTMLButtonElement | null;
  const backBtn = document.getElementById('btn-back-add') as HTMLButtonElement | null;
  const commitBtn = document.getElementById('btn-commit-batch') as HTMLButtonElement | null;
  const importAnotherBtn = document.getElementById('btn-import-another') as HTMLButtonElement | null;

  if (!fileInput) return;
  fileInput.setAttribute('data-import-ready', 'true');

  let currentStep: ImportStep = 'add';
  let currentJobId = '';
  let nextFileId = 1;
  let uploadedFiles: UploadedImportFile[] = [];

  const setBanner = (text: string) => {
    if (!banner) return;
    const bodyEl = banner.querySelector('.lp-notice-text') || banner;
    bodyEl.textContent = text;
    if (text) {
      banner.setAttribute('role', 'alert');
      banner.removeAttribute('hidden');
      banner.classList.remove('lp-is-hidden');
    } else {
      banner.removeAttribute('role');
      banner.setAttribute('hidden', '');
      banner.classList.add('lp-is-hidden');
    }
  };

  const setStatusLine = (text: string) => {
    if (!fileStatusEl) return;
    fileStatusEl.textContent = text;
    if (text) {
      fileStatusEl.hidden = false;
      fileStatusEl.classList.remove('lp-is-hidden');
    } else {
      fileStatusEl.hidden = true;
      fileStatusEl.classList.add('lp-is-hidden');
    }
  };

  const setFileErrors = (errs: Array<{ filename: string; error: string }>) => {
    const field = fileInput.closest('[data-c="Field"]');
    if (!fileErrorsEl) return;
    if (errs.length === 0) {
      fileErrorsEl.innerHTML = '';
      fileErrorsEl.removeAttribute('role');
      fileErrorsEl.hidden = true;
      fileErrorsEl.classList.add('lp-is-hidden');
      field?.classList.remove('lp-field-has-error');
      fileInput.removeAttribute('aria-invalid');
      fileInput.removeAttribute('aria-describedby');
      return;
    }
    field?.classList.add('lp-field-has-error');
    fileInput.setAttribute('aria-invalid', 'true');
    fileInput.setAttribute('aria-describedby', 'import-files-errors');
    fileErrorsEl.setAttribute('role', 'alert');
    fileErrorsEl.hidden = false;
    fileErrorsEl.classList.remove('lp-is-hidden');
    fileErrorsEl.innerHTML = errs
      .map((e) => `<div data-file-error="true">${escapeHtml(e.filename)} - ${escapeHtml(e.error)}</div>`)
      .join('');
  };

  const updateCommitButtonLabel = () => {
    if (!commitBtn) return;
    const span = commitBtn.querySelector('span') || commitBtn;
    span.textContent =
      uploadedFiles.length > 0 ? `Import ${pluralize(uploadedFiles.length, 'file')}` : 'Import files';
  };

  const renderUploadedFilesList = () => {
    if (filesListEl) {
      if (uploadedFiles.length === 0) {
        filesListEl.innerHTML = '';
        filesListEl.hidden = true;
        filesListEl.classList.add('lp-is-hidden');
      } else {
        filesListEl.hidden = false;
        filesListEl.classList.remove('lp-is-hidden');
        filesListEl.innerHTML = uploadedFiles
          .map((file) =>
            renderListItem({
              id: `import-file-row-${file.id}`,
              title: normalizeDisplayText(file.title || file.sourceFilename),
              subtitle: normalizeDisplayText(file.sourceFilename),
              attributes: `data-import-file="${escapeHtml(file.id)}"`,
              actionsHtml: `<button type="button" data-c="Button" class="lp-btn lp-btn-text lp-btn-sm" data-remove-file="${escapeHtml(file.id)}" aria-label="Remove ${escapeHtml(file.sourceFilename)}"><span>Remove</span></button>`,
            })
          )
          .join('');
        filesListEl.querySelectorAll<HTMLButtonElement>('[data-remove-file]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-remove-file') || '';
            uploadedFiles = uploadedFiles.filter((f) => f.id !== targetId);
            renderUploadedFilesList();
            renderSettingsPreview();
            if (uploadedFiles.length === 0) {
              setStatusLine('');
            } else {
              setStatusLine(`${pluralize(uploadedFiles.length, 'file')} ready`);
            }
          });
        });
      }
    }
    updateCommitButtonLabel();
  };

  const renderSettingsPreview = () => {
    if (settingsSummaryEl) {
      settingsSummaryEl.textContent = `${pluralize(uploadedFiles.length, 'file')} selected`;
    }
    if (settingsFilesListEl) {
      settingsFilesListEl.innerHTML = uploadedFiles
        .map((file) =>
          renderListItem({
            id: `import-settings-file-${file.id}`,
            title: normalizeDisplayText(file.title || file.sourceFilename),
            subtitle: normalizeDisplayText(file.sourceFilename),
            attributes: `data-settings-file="${escapeHtml(file.id)}"`,
          })
        )
        .join('');
    }
    updateCommitButtonLabel();
  };

  const setStep = (step: ImportStep, opts?: { skipHistory?: boolean }) => {
    currentStep = step;
    const descEl = document.querySelector<HTMLElement>('.lp-page-description, .lp-page-lead');
    if (descEl) {
      if (!descEl.dataset.defaultDesc) descEl.dataset.defaultDesc = descEl.textContent || '';
      const doneText = (
        document.querySelector('#import-done-summary .lp-status-line-text') ||
        document.getElementById('import-done-summary')
      )?.textContent?.trim();
      descEl.textContent =
        step === 'done' ? doneText || 'Import complete.' : descEl.dataset.defaultDesc;
    }

    const stepperEl = document.getElementById('import-stepper');
    if (stepperEl) {
      if (step === 'done') {
        stepperEl.classList.add('lp-is-hidden');
        stepperEl.setAttribute('hidden', '');
      } else {
        stepperEl.classList.remove('lp-is-hidden');
        stepperEl.removeAttribute('hidden');
        const stepMeta =
          step === 'settings'
            ? { n: 2, title: 'Settings', pct: '100' }
            : { n: 1, title: 'Upload files', pct: '50' };
        const labelEl = stepperEl.querySelector('.lp-stepper-label');
        if (labelEl) {
          labelEl.textContent = `Step ${stepMeta.n} of 2 · ${stepMeta.title}`;
          labelEl.className = `lp-stepper-label lp-stepper-pct-${stepMeta.pct}`;
        }
      }
    }

    (['add', 'settings', 'done'] as const).forEach((s) => {
      const panel = document.getElementById(`import-step-${s}`);
      if (panel) panel.classList.toggle('lp-is-hidden', s !== step);
    });

    if (!(opts && opts.skipHistory) && window.history) {
      if (step === 'settings') {
        window.history.pushState(
          { step: 'settings', jobId: currentJobId },
          '',
          '/admin/entries/import?step=settings'
        );
      } else if (step === 'done') {
        window.history.replaceState(
          { step: 'done', jobId: currentJobId },
          '',
          '/admin/entries/import?result=' + encodeURIComponent(currentJobId)
        );
      } else if (step === 'add' && (window.location.pathname !== '/admin/entries/import' || window.location.search)) {
        window.history.pushState({ step: 'add' }, '', '/admin/entries/import');
      }
    }
  };

  window.addEventListener('popstate', (ev) => {
    const state = ev.state as { step?: ImportStep; jobId?: string } | null;
    const params = new URLSearchParams(window.location.search);
    const st: ImportStep =
      state?.step || (params.get('step') === 'settings' ? 'settings' : 'add');
    const jid = state?.jobId || currentJobId;
    if (st === 'settings' && isJobConsumed(jid)) {
      setStep('done', { skipHistory: true });
      return;
    }
    if (st === 'settings' && uploadedFiles.length === 0) {
      setStep('add', { skipHistory: true });
      return;
    }
    setStep(st, { skipHistory: true });
  });

  const handleFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;

    setStatusLine(`Parsing ${pluralize(list.length, 'file')}...`);
    setBanner('');
    setFileErrors([]);

    try {
      const fd = new FormData();
      for (const f of list) {
        fd.append('files', f);
      }
      const res = await fetchWithCsrf('/api/import/files', {
        method: 'POST',
        body: fd,
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        const mapped = mapImportError(res.status, data, 'Could not parse uploaded files. Try again.');
        setBanner(mapped);
        setStatusLine('0 files parsed, 1 error');
        setFileErrors([{ filename: list[0]?.name || 'Upload', error: mapped }]);
        return;
      }

      const parsedDocs: Array<{
        title?: string;
        slug?: string;
        body_md?: string;
        sourceFilename?: string;
      }> = Array.isArray(data.documents) ? data.documents : [];
      const errs: Array<{ filename: string; error: string }> = Array.isArray(data.errors)
        ? data.errors
        : [];

      // Owner Decision D2: 1 file = 1 entry, never split on Markdown ---
      for (const doc of parsedDocs) {
        const sourceFilename = String(doc.sourceFilename || 'upload.md');
        const bodyMd = String(doc.body_md || '');
        const rawTitle = String(doc.title || sourceFilename.replace(/\.[^.]+$/, '') || 'Imported entry');
        const cleanTitle = normalizeDisplayText(rawTitle) || 'Imported entry';
        const baseSlug =
          String(doc.slug || '')
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') ||
          cleanTitle
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') ||
          `imported-${nextFileId}`;

        uploadedFiles.push({
          id: `file-${nextFileId++}`,
          title: cleanTitle,
          slug: baseSlug,
          body_md: bodyMd,
          sourceFilename,
        });
      }

      setStatusLine(
        `${pluralize(parsedDocs.length, 'file')} parsed` +
          (errs.length ? `, ${pluralize(errs.length, 'error')}` : '')
      );
      setFileErrors(errs);
      renderUploadedFilesList();
      renderSettingsPreview();
    } catch {
      const msg = 'Could not reach the server. Try again.';
      setBanner(msg);
      setStatusLine('0 files parsed, 1 error');
      setFileErrors([{ filename: list[0]?.name || 'Upload', error: msg }]);
    }
  };

  fileInput.addEventListener('change', async () => {
    if (!fileInput.files || fileInput.files.length === 0) return;
    const picked = Array.from(fileInput.files);
    await handleFiles(picked);
    fileInput.value = '';
  });

  if (dropzone) {
    dropzone.addEventListener('dragenter', (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.setAttribute('data-drag-over', 'true');
    });
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      dropzone.setAttribute('data-drag-over', 'true');
    });
    dropzone.addEventListener('dragleave', (e) => {
      const related = e.relatedTarget as Node | null;
      if (!related || !dropzone.contains(related)) {
        dropzone.removeAttribute('data-drag-over');
      }
    });
    dropzone.addEventListener('drop', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.removeAttribute('data-drag-over');
      const dropped = e.dataTransfer?.files;
      if (dropped && dropped.length > 0) {
        await handleFiles(dropped);
      }
    });
  }

  continueBtn?.addEventListener('click', () => {
    if (uploadedFiles.length === 0) {
      setBanner('Upload at least one file first.');
      return;
    }
    if (!currentJobId || isJobConsumed(currentJobId)) {
      currentJobId =
        'imp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
    }
    setBanner('');
    renderSettingsPreview();
    setStep('settings');
  });

  backBtn?.addEventListener('click', () => {
    setBanner('');
    setStep('add');
  });

  importAnotherBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    uploadedFiles = [];
    currentJobId = '';
    setBanner('');
    setStatusLine('');
    setFileErrors([]);
    renderUploadedFilesList();
    renderSettingsPreview();
    const tagsEl = document.getElementById('import-field-tags') as HTMLInputElement | null;
    if (tagsEl) tagsEl.value = '';
    const dateEl = document.getElementById('import-field-date') as HTMLInputElement | null;
    if (dateEl) dateEl.value = '';
    setStep('add');
  });

  commitBtn?.addEventListener('click', async () => {
    if (uploadedFiles.length === 0) {
      setBanner('Upload at least one file first.');
      return;
    }
    if (isJobConsumed(currentJobId)) {
      setStep('done', { skipHistory: true });
      return;
    }

    const visInput = document.querySelector<HTMLInputElement>(
      'input[name="import-visibility-choice"]:checked'
    );
    const visChoice = visInput?.value || 'draft';
    const visibility: 'private' | 'unlisted' | 'public' =
      visChoice === 'public' ? 'public' : visChoice === 'unlisted' ? 'unlisted' : 'private';

    const profileEl = document.getElementById('import-field-profile') as HTMLSelectElement | null;
    const dateEl = document.getElementById('import-field-date') as HTMLInputElement | null;
    const temporalEl = document.getElementById('import-field-temporal') as HTMLSelectElement | null;
    const tagsEl = document.getElementById('import-field-tags') as HTMLInputElement | null;

    const profile = profileEl?.value || 'case-study';
    const rawDate = dateEl?.value?.trim() || new Date().toISOString().slice(0, 10);
    const validFrom = new Date(rawDate).toISOString();
    const temporalLevel = (temporalEl?.value || 'estimated') as 'exact' | 'estimated' | 'range';
    const tags = (tagsEl?.value || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const batchSuffix = Date.now().toString(36).slice(-5);
    const batchItems = uploadedFiles.map((file, idx) => ({
      slug: `${file.slug}-${batchSuffix}-${idx}`,
      title: file.title,
      body_md: file.body_md,
      profile,
      visibility,
      temporal_level: temporalLevel,
      valid_from: validFrom,
      tags,
      redactionPreviewToken: undefined as string | undefined,
    }));

    commitBtn.setAttribute('aria-busy', 'true');
    setBanner('');
    try {
      if (visibility === 'public') {
        for (const item of batchItems) {
          const previewRes = await fetchWithCsrf('/api/entries/redaction-preview', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ entryId: item.slug, text: item.body_md }),
          });
          const previewData = (await previewRes.json().catch(() => ({}))) as Record<string, unknown>;
          if (!previewRes.ok) {
            setBanner(
              mapImportError(
                previewRes.status,
                previewData,
                'Could not run private-details check. Try again.'
              )
            );
            return;
          }
          const warnings = Array.isArray(previewData.warnings) ? previewData.warnings : [];
          if (warnings.length > 0) {
            setBanner(
              'Possible private details were found in one or more files. Import as Draft and review before publishing as public.'
            );
            return;
          }
          item.redactionPreviewToken = String(previewData.redactionPreviewToken || '');
        }
      }

      const res = await fetchWithCsrf('/api/import/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId: currentJobId,
          items: batchItems,
          settings: {
            visibility,
            profile,
            temporal_level: temporalLevel,
            valid_from: validFrom,
            tags,
          },
          publishAsIs: visibility === 'public',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (res.ok) {
        markJobConsumed(currentJobId);
        const summaryEl = document.getElementById('import-done-summary');
        if (summaryEl) {
          const n = Number(data.importedCount || 0);
          const textEl = summaryEl.querySelector('.lp-status-line-text') || summaryEl;
          if (visibility === 'public') {
            textEl.textContent = `Imported ${pluralize(n, 'entry', 'entries')} as public.`;
          } else if (visibility === 'unlisted') {
            textEl.textContent = `Imported ${pluralize(n, 'entry', 'entries')} as unlisted.`;
          } else {
            textEl.textContent =
              `Imported ${pluralize(n, 'entry', 'entries')} as ` +
              (n === 1 ? 'a private draft.' : 'private drafts.');
          }
        }
        setBanner('');
        setStep('done');
      } else if (res.status === 409) {
        markJobConsumed(currentJobId);
        setStep('done');
      } else {
        setBanner(mapImportError(res.status, data, 'Could not import entries. Try again.'));
      }
    } catch {
      setBanner('Could not reach the server. Try again.');
    } finally {
      commitBtn.removeAttribute('aria-busy');
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initImportWorkflow);
} else {
  initImportWorkflow();
}
