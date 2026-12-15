/**
 * V84 Playwright Global Teardown
 * Asserts that runtime settings equal the canonical environment seed at the end of every E2E run.
 */
import type { FullConfig } from '@playwright/test';

export default async function globalTeardown(config: FullConfig): Promise<void> {
  const baseURL = config.projects?.[0]?.use?.baseURL || 'http://127.0.0.1:3100';
  let res: Response;
  try {
    res = await fetch(`${baseURL}/api/v1/__test__/seed-diff`);
  } catch {
    // Server may not have been started (e.g. unit-only test files); skip cleanly
    return;
  }
  if (res.status === 404) {
    // External server without LP_TEST_ISOLATION=1
    return;
  }
  if (!res.ok) {
    throw new Error(`[V84 Global Teardown] Failed to query /api/v1/__test__/seed-diff (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as { matchesSeed: boolean; diffs: string[]; seedEntryDiffs?: string[] };
  if (!data.matchesSeed) {
    throw new Error(
      `[V84/WP-19.1g Global Teardown] Runtime settings or seeded entries leaked across E2E specs (${data.diffs.length} diff(s)):\n  - ${data.diffs.join('\n  - ')}`
    );
  }
  console.log('✓ [V84/WP-19.1g Global Teardown] Runtime settings & seeded entry checksums match seed (0 leaked diffs).');
}
