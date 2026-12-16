import { Hono } from 'hono';
import { loadSampleContent, clearSampleContent, type IPortfolioRepository } from '@living-portfolio/db';
import type { AuthManager } from '../auth/security.js';
import type { RuntimeSettingsState } from './settings.js';
import type { RuntimeSettingsService } from '../settings/runtime-settings-service.js';

/**
 * WP-19.4a (V133): Reversible owner-authenticated sample content load & clear endpoints.
 */
export function createSampleRoutes(
  repo: IPortfolioRepository,
  auth: AuthManager,
  settingsState?: RuntimeSettingsState,
  settingsService?: RuntimeSettingsService
): Hono {
  const router = new Hono();
  router.use('*', auth.requireAdminMiddleware());

  router.post('/load', async (c) => {
    const res = await loadSampleContent(repo);
    return c.json({ ok: true, ...res }, 200);
  });

  router.post('/clear', async (c) => {
    const res = await clearSampleContent(repo);
    return c.json({ ok: true, ...res }, 200);
  });

  return router;
}
