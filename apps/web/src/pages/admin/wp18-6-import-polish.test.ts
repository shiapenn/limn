import { describe, it, expect, afterEach } from 'vitest';
import { renderAdminImportPage } from './import.js';

const stubRepo = {} as any;

describe('WP-18.6 / R10-04 Files-Only Batch Import canaries (D2)', () => {
  const origOpenAi = process.env.OPENAI_API_KEY;
  const origGemini = process.env.GEMINI_API_KEY;

  afterEach(() => {
    if (origOpenAi === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = origOpenAi;
    if (origGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = origGemini;
  });

  it('[1-FILES-ONLY-STEP-1] renders 2-step Upload files -> Settings flow with drag-and-drop & file picker and NO paste box or --- splitting', async () => {
    const html = await renderAdminImportPage(stubRepo);
    expect(html).toContain('Step 1 of 2 · Upload files');
    expect(html).toContain('id="import-dropzone"');
    expect(html).toContain('id="import-files-input"');
    expect(html).toContain('multiple');
    expect(html).toContain('id="import-files-hint"');
    expect(html).toContain('id="import-files-list"');
    expect(html).toContain('id="btn-import-settings"');
    expect(html).not.toContain('id="import-paste-area"');
    expect(html).not.toContain('Separate several entries with');
    expect(html).not.toContain('id="import-step-plan"');
    expect(html).not.toContain('id="plan-tier-paid"');
    expect(html).not.toContain('id="btn-load-sample"');
  });

  it('[2-STEP-2-BATCH-SETTINGS] renders Step 2 Settings with Entry Settings fields and drops items/Include/Leave out/Change type', async () => {
    const html = await renderAdminImportPage(stubRepo);
    expect(html).toContain('id="import-step-settings"');
    expect(html).toContain('id="import-vis-draft"');
    expect(html).toContain('id="import-vis-unlisted"');
    expect(html).toContain('id="import-vis-public"');
    expect(html).toContain('id="import-field-profile"');
    expect(html).toContain('id="import-field-date"');
    expect(html).toContain('id="import-field-temporal"');
    expect(html).toContain('id="import-field-tags"');
    expect(html).toContain('id="btn-commit-batch"');
    expect(html).not.toContain('id="import-step-triage"');
    expect(html).not.toContain('id="import-review-counter"');
    expect(html).not.toContain('id="btn-bulk-accept"');
    expect(html).not.toContain('Leave out');
    expect(html).not.toContain('Change type');
    expect(html).not.toContain('Include all');
    expect(html).not.toContain('Review items');
  });

  it('[3-DONE-SCREEN-NEXT-STEPS] renders dedicated Done screen with StatusLine and two next actions (WP-18.14d V121)', async () => {
    const html = await renderAdminImportPage(stubRepo);
    expect(html).toContain('id="import-step-done"');
    expect(html).toContain('/admin/entries');
    expect(html).toContain('id="btn-import-another"');
    expect(html).not.toContain('Check for contradictions');
    expect(html).not.toContain('Back to Today');
  });
});
