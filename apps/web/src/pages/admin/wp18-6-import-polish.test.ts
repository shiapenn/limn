import { describe, it, expect, afterEach } from 'vitest';
import { renderAdminImportPage } from './import.js';
import { IMPORT_SCRIPT } from './import-script.js';

const stubRepo = {} as any;

describe('WP-18.6 Import stepper polish canaries', () => {
  const origOpenAi = process.env.OPENAI_API_KEY;
  const origGemini = process.env.GEMINI_API_KEY;

  afterEach(() => {
    if (origOpenAi === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = origOpenAi;
    if (origGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = origGemini;
  });

  it('[1-TWO-STEP-IMPORT] renders 2-step Add material -> Review flow with no plan step or synthetic load-sample', async () => {
    const html = await renderAdminImportPage(stubRepo);
    expect(html).toContain('Step 1 of 2 · Add material');
    expect(html).toContain('id="btn-import-review"');
    expect(html).toContain('id="import-files-hint"');
    expect(html).not.toContain('id="import-step-plan"');
    expect(html).not.toContain('id="plan-tier-paid"');
    expect(html).not.toContain('id="btn-load-sample"');
  });

  it('[2-REVIEW-COUNTER-AND-PER-ITEM-ACTIONS] renders review progress counter and per-item Include / Leave out / Change type / Set date controls', async () => {
    const html = await renderAdminImportPage(stubRepo);
    expect(html).toContain('id="import-review-counter"');
    expect(IMPORT_SCRIPT).toContain('data-item-action="include"');
    expect(IMPORT_SCRIPT).toContain('data-item-action="leave-out"');
    expect(IMPORT_SCRIPT).toContain('Leave out');
    expect(IMPORT_SCRIPT).toContain('reviewed');
  });

  it('[3-DONE-SCREEN-NEXT-STEPS] renders dedicated Done screen with StatusLine and two next actions (WP-18.14d V121)', async () => {
    const html = await renderAdminImportPage(stubRepo);
    expect(html).toContain('id="import-step-done"');
    expect(html).toContain('/admin/entries');
    expect(html).toContain('id="btn-import-another"');
    expect(html).not.toContain('Check for contradictions');
    expect(html).not.toContain('Back to Today');
    expect(IMPORT_SCRIPT).toContain("setStep('done')");
  });
});
