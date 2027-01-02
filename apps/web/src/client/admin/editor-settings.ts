import { resolveEntrySection } from '@limn/core/sections';
import { EDITOR_STRINGS } from '../../strings/admin/editor.js';
import {
  setFieldError,
  type BuildMeta,
  type EditorContext,
  type Visibility,
} from './editor-context.js';
import { showToast } from './toast.js';

export interface EditorSettingsDeps {
  onOpenSettings: () => Promise<void>;
  openPublishPreFlight: (triggerEl?: HTMLElement | null) => Promise<void>;
  persistEntry: (vis: Visibility) => Promise<{ ok: boolean; error?: string }>;
}

export interface EditorSettingsController {
  setEditorView: (view: 'edit' | 'settings') => void;
  validateBuildFields: () => boolean;
  readBuildMeta: () => BuildMeta;
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function initEditorSettings(
  ctx: EditorContext,
  deps: EditorSettingsDeps
): EditorSettingsController {
  // View switcher: Edit vs Settings (D-EDITOR-4)
  const switchEditBtn = document.getElementById('ref-switch-edit');
  const switchSettingsBtn = document.getElementById('ref-switch-settings');
  const writingViewEl = document.getElementById('ref-writing-view');
  const settingsViewEl = document.getElementById('ref-settings-view');

  const setEditorView = (view: 'edit' | 'settings') => {
    const isEdit = view === 'edit';
    if (writingViewEl) writingViewEl.hidden = !isEdit;
    if (settingsViewEl) settingsViewEl.hidden = isEdit;
    switchEditBtn?.setAttribute('aria-checked', isEdit ? 'true' : 'false');
    switchEditBtn?.classList.toggle('is-selected', isEdit);
    switchSettingsBtn?.setAttribute('aria-checked', isEdit ? 'false' : 'true');
    switchSettingsBtn?.classList.toggle('is-selected', !isEdit);
    if (!isEdit) {
      void deps.onOpenSettings();
    }
  };

  switchEditBtn?.addEventListener('click', () => setEditorView('edit'));
  switchSettingsBtn?.addEventListener('click', () => setEditorView('settings'));
  document.getElementById('ref-details-line')?.addEventListener('click', (e) => {
    e.preventDefault();
    setEditorView('settings');
  });

  // Build section fields & validation
  const buildSectionEl = document.getElementById('ref-build-section');
  const buildCoverKindInput = document.getElementById('ref-build-cover-kind') as HTMLSelectElement | null;
  const buildCoverUriInput = document.getElementById('ref-build-cover-uri') as HTMLInputElement | null;
  const buildCoverAltInput = document.getElementById('ref-build-cover-alt') as HTMLInputElement | null;
  const buildPrimaryLabelInput = document.getElementById('ref-build-primary-cta-label') as HTMLInputElement | null;
  const buildPrimaryUrlInput = document.getElementById('ref-build-primary-cta-url') as HTMLInputElement | null;
  const buildSecondaryLabelInput = document.getElementById('ref-build-secondary-cta-label') as HTMLInputElement | null;
  const buildSecondaryUrlInput = document.getElementById('ref-build-secondary-cta-url') as HTMLInputElement | null;

  const syncBuildSectionVisibility = () => {
    if (!buildSectionEl || !ctx.profileInput) return;
    const isBuild = resolveEntrySection(ctx.profileInput.value).id === 'build';
    if (isBuild) {
      buildSectionEl.removeAttribute('hidden');
      buildSectionEl.classList.remove('lp-is-hidden');
    } else {
      buildSectionEl.setAttribute('hidden', '');
      buildSectionEl.classList.add('lp-is-hidden');
    }
  };
  syncBuildSectionVisibility();

  for (const el of [
    buildCoverKindInput,
    buildCoverUriInput,
    buildCoverAltInput,
    buildPrimaryLabelInput,
    buildPrimaryUrlInput,
    buildSecondaryLabelInput,
    buildSecondaryUrlInput,
  ]) {
    el?.addEventListener('input', ctx.markDirty);
    el?.addEventListener('change', ctx.markDirty);
  }

  const validateBuildFields = (): boolean => {
    if (!ctx.profileInput || resolveEntrySection(ctx.profileInput.value).id !== 'build') return true;
    let ok = true;
    const pUrl = buildPrimaryUrlInput?.value.trim() ?? '';
    if (pUrl && !isValidHttpUrl(pUrl)) {
      if (buildPrimaryUrlInput) setFieldError(buildPrimaryUrlInput, 'Enter a valid http:// or https:// URL.');
      ok = false;
    } else if (buildPrimaryUrlInput) {
      setFieldError(buildPrimaryUrlInput, null);
    }
    const sUrl = buildSecondaryUrlInput?.value.trim() ?? '';
    if (sUrl && !isValidHttpUrl(sUrl)) {
      if (buildSecondaryUrlInput) setFieldError(buildSecondaryUrlInput, 'Enter a valid http:// or https:// URL.');
      ok = false;
    } else if (buildSecondaryUrlInput) {
      setFieldError(buildSecondaryUrlInput, null);
    }
    return ok;
  };

  const readBuildMeta = (): BuildMeta => {
    const kind = buildCoverKindInput?.value ?? '';
    const uri = buildCoverUriInput?.value.trim() ?? '';
    const alt = buildCoverAltInput?.value.trim() ?? '';
    const pLabel = buildPrimaryLabelInput?.value.trim() ?? '';
    const pUrl = buildPrimaryUrlInput?.value.trim() ?? '';
    const sLabel = buildSecondaryLabelInput?.value.trim() ?? '';
    const sUrl = buildSecondaryUrlInput?.value.trim() ?? '';
    return {
      cover: (kind === 'image' || kind === 'video') && uri ? { kind, uri, alt } : null,
      primaryCta: pLabel && pUrl ? { label: pLabel, url: pUrl } : null,
      secondaryCta: sLabel && sUrl ? { label: sLabel, url: sUrl } : null,
    };
  };

  // Details summary meta live sync
  const updateDetailsSummary = () => {
    ctx.markDirty();
    syncBuildSectionVisibility();
    const metaEl = document.getElementById('ref-details-summary-meta');
    if (!metaEl || !ctx.dateInput || !ctx.temporalInput || !ctx.profileInput) return;
    const parsed = new Date(`${ctx.dateInput.value.slice(0, 10)}T00:00:00Z`);
    const dateStr = Number.isNaN(parsed.getTime())
      ? ctx.dateInput.value
      : parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    const resolved = resolveEntrySection(ctx.profileInput.value, { slug: ctx.slugInput?.value });
    const temporalStr = EDITOR_STRINGS.temporalShort[ctx.temporalInput.value] ?? 'Exact';
    const profileStr =
      EDITOR_STRINGS.profileShort[ctx.profileInput.value] ?? (ctx.profileInput.value === 'build' ? 'Build' : 'Freeform');
    metaEl.textContent = `${resolved.label} · ${profileStr} · ${dateStr} · ${temporalStr}`;
  };
  ctx.dateInput?.addEventListener('change', updateDetailsSummary);
  ctx.temporalInput?.addEventListener('change', updateDetailsSummary);
  ctx.profileInput?.addEventListener('change', updateDetailsSummary);

  // Visibility choice radios (D-EDITOR-4: Public, Unlisted, Private; Public opens Publish dialog)
  document.querySelectorAll<HTMLInputElement>('input[name="ref-visibility-choice"]').forEach((radio) => {
    radio.addEventListener('change', async () => {
      if (!radio.checked) return;
      const targetVis = radio.value as Visibility;
      const priorVis = (ctx.formEl?.getAttribute('data-visibility') as Visibility) ?? 'draft';
      if (targetVis === priorVis) return;
      if (targetVis === 'public') {
        ctx.applyVisibility(priorVis);
        await deps.openPublishPreFlight(radio);
        return;
      }
      if (!ctx.isFixtureMode && ctx.activeEntryId) {
        const ok = await deps.persistEntry(targetVis);
        if (!ok) {
          ctx.applyVisibility(priorVis);
          showToast({ message: EDITOR_STRINGS.feedback.saveFailed, tone: 'danger' });
          return;
        }
        ctx.isDirty = false;
      }
      ctx.applyVisibility(targetVis);
      showToast({
        message: targetVis === 'unlisted' ? EDITOR_STRINGS.feedback.unlisted : EDITOR_STRINGS.feedback.madePrivate,
        tone: 'neutral',
        actionLabel: EDITOR_STRINGS.actions.undo,
        onAction: async () => {
          if (!ctx.isFixtureMode && ctx.activeEntryId && priorVis !== 'public') {
            await deps.persistEntry(priorVis);
          }
          ctx.applyVisibility(priorVis);
          showToast({
            message: EDITOR_STRINGS.feedback.restored,
            tone: 'neutral',
          });
        },
      });
    });
  });

  return {
    setEditorView,
    validateBuildFields,
    readBuildMeta,
  };
}
