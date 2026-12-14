import { pluralize } from '@limn/ui-core/plural';
import { mountTiptapEditor } from './tiptap-editor.js';
import { fetchWithCsrf } from './api-request.js';

function mapUploadError(status: number, data: Record<string, unknown>): string {
  if (status === 401) {
    return 'Your session has expired. Sign in again.';
  }
  if (status === 403) {
    const code = String(data.code || '');
    const errText = String(data.error || data.message || '').toLowerCase();
    if (code === 'STAGING_IMPORT_DISABLED' || errText.includes('staging')) {
      return 'Import is disabled on staging.';
    }
    if (code === 'CSRF_INVALID' || errText.includes('csrf')) {
      return 'Reload and try again.';
    }
    return 'Reload and try again.';
  }
  return String(data.message || data.error || 'Could not parse uploaded files. Try again.');
}

function initImportFileUpload(): void {
  const fileInput = document.getElementById('import-files-input') as HTMLInputElement | null;
  const fileStatusEl = document.getElementById('import-files-status');
  const fileErrorsEl = document.getElementById('import-files-errors');
  const pasteArea = document.getElementById('import-paste-area') as HTMLTextAreaElement | null;
  const banner = document.getElementById('import-status-banner');
  if (!fileInput) return;
  fileInput.setAttribute('data-import-ready', 'true');

  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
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
      .map((e) => `<div data-file-error="true">${esc(e.filename)} - ${esc(e.error)}</div>`)
      .join('');
  };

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

  fileInput.addEventListener('change', async () => {
    const files = fileInput.files;
    if (!files || files.length === 0) return;
    setStatusLine(`Parsing ${pluralize(files.length, 'file')}...`);
    setBanner('');
    setFileErrors([]);
    try {
      const fd = new FormData();
      for (let i = 0; i < files.length; i++) fd.append('files', files[i]);
      const res = await fetchWithCsrf('/api/import/files', {
        method: 'POST',
        body: fd,
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        const mapped = mapUploadError(res.status, data);
        setBanner(mapped);
        setStatusLine(`0 documents parsed, 1 error`);
        setFileErrors([{ filename: files[0]?.name || 'Upload', error: mapped }]);
        return;
      }
      const parsedDocs: Array<{ body_md: string }> = Array.isArray(data.documents) ? data.documents : [];
      const errs: Array<{ filename: string; error: string }> = Array.isArray(data.errors) ? data.errors : [];
      if (parsedDocs.length > 0 && pasteArea) {
        const joined = parsedDocs.map((d) => d.body_md).join('\n\n---\n\n');
        pasteArea.value = pasteArea.value.trim() ? `${pasteArea.value.trim()}\n\n---\n\n${joined}` : joined;
      }
      setStatusLine(
        `${pluralize(parsedDocs.length, 'document')} parsed` + (errs.length ? `, ${pluralize(errs.length, 'error')}` : '')
      );
      setFileErrors(errs);
    } catch {
      const msg = 'Could not reach the server. Try again.';
      setBanner(msg);
      setStatusLine('0 documents parsed, 1 error');
      setFileErrors([{ filename: files[0]?.name || 'Upload', error: msg }]);
    }
  });
}

function initImportEditor(): void {
  initImportFileUpload();
  const mountEl = document.getElementById('import-tiptap-editor');
  const textareaEl = document.getElementById('import-paste-area') as HTMLTextAreaElement | null;
  const toggleBtn = document.getElementById('import-source-toggle');
  if (!mountEl || !textareaEl || !toggleBtn) return;

  const controller = mountTiptapEditor({
    mountEl,
    textareaEl,
    defaultSourceMode: true,
  });

  toggleBtn.addEventListener('click', () => {
    const nextSource = !controller.isSourceMode();
    controller.setSourceMode(nextSource);
    toggleBtn.setAttribute('aria-pressed', nextSource ? 'true' : 'false');
    if (nextSource) {
      textareaEl.classList.remove('lp-is-hidden');
      textareaEl.hidden = false;
      mountEl.classList.add('lp-is-hidden');
      mountEl.hidden = true;
    } else {
      textareaEl.classList.add('lp-is-hidden');
      textareaEl.hidden = true;
      mountEl.classList.remove('lp-is-hidden');
      mountEl.hidden = false;
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initImportEditor);
} else {
  initImportEditor();
}
