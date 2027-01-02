import { createHash } from 'node:crypto';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { loadConfig, buildEmbedFrameSrc, type AppConfig } from '@limn/config';
import {
  InMemoryPortfolioRepository,
  PostgresPortfolioRepository,
  DualWritePortfolioRepository,
  InMemoryRuntimeSettingsStore,
  seedDemoPortfolio,
  type IPortfolioRepository,
  type IRuntimeSettingsStore,
} from '@limn/db';
import { BudgetGovernor, MockModelProvider, OpenAICompatibleProvider, resolveConfiguredProviders, AnswerCache, type ModelProvider } from '@limn/ai';
import { DEFAULT_STRATA_THEME, buildOpenApiDocument, resolveSiteOrigin, normalizeOrigin, type NotificationChannel } from '@limn/core';
import { RuntimeSettingsService } from './settings/runtime-settings-service.js';
import { assertSecretsMasterKeyInProduction, isProductionSecretsEnv } from './settings/secrets.js';
import type { ProviderTestFetch } from './settings/provider-test-adapter.js';
import { AuthManager, createAuthRoutes } from './auth/security.js';
import { MetricsCollector } from './observability/metrics.js';
import { createHealthRoutes } from './routes/health.js';
import { createEntriesRoutes } from './routes/entries.js';
import { createStructureRoutes } from './routes/structure.js';
import { createAskRoutes } from './routes/ask.js';
import { createAppearanceRoutes } from './routes/appearance.js';
import { createTimelineRoutes } from './routes/timeline.js';
import { createInboxRoutes } from './routes/inbox.js';
import { createCalibrationRoutes } from './routes/calibration.js';
import { createAuditRoutes } from './routes/audit.js';
import { createImportRoutes } from './routes/import.js';
import { createBookRoutes } from './routes/book.js';
import { createSettingsRoutes, type RuntimeSettingsState } from './routes/settings.js';
import { createSampleRoutes } from './routes/sample.js';
import { createPublishRoutes } from './routes/publish.js';
import { createMediaRoutes } from './routes/media.js';
import { createMediaStorageAdapter, type MediaStorageAdapter } from './media/storage.js';
import { AskHardeningService } from './ask/hardening.js';
import { PortfolioWorker, type WorkerQueueManager } from '@limn/worker';

export function createApp(
  customRepo?: IPortfolioRepository,
  options?: {
    config?: AppConfig;
    signingKey?: string;
    bootstrapAdminToken?: string;
    authStoragePath?: string;
    allowedOrigins?: string[];
    providers?: ModelProvider[];
    governor?: BudgetGovernor;
    metricsCollector?: MetricsCollector;
    notificationChannel?: NotificationChannel;
    databaseKind?: 'in-memory' | 'postgres' | 'dual-write';
    bundledWeb?: boolean;
    bundledWebAdapter?: (app: Hono, repo: IPortfolioRepository, runtimeState?: any, auth?: AuthManager) => void;
    worker?: PortfolioWorker;
    queueManager?: WorkerQueueManager;
    mediaStorage?: MediaStorageAdapter;
    settingsStore?: IRuntimeSettingsStore;
    providerTestFetch?: ProviderTestFetch;
    askHardening?: AskHardeningService;
  }
) {
  const app = new Hono();
  const cfg = options?.config ?? loadConfig();
  // V85: Production boot fails fast without SECRETS_MASTER_KEY (ADR-026)
  assertSecretsMasterKeyInProduction(cfg.SECRETS_MASTER_KEY);
  const defaultDbKind =
    process.env.NODE_ENV === 'test'
      ? 'in-memory'
      : process.env.NODE_ENV === 'production' || process.env.DATABASE_URL
        ? 'postgres'
        : 'in-memory';
  const dbKind =
    options?.databaseKind ??
    (process.env.PORTFOLIO_DB_MODE as any) ??
    defaultDbKind;

  if (dbKind === 'in-memory' && process.env.NODE_ENV !== 'test') {
    console.warn(
      '[DEPRECATION] InMemoryPortfolioRepository is deprecated for production deployments (§13.10, Fix 7, P1). Configure DATABASE_URL to use PostgresPortfolioRepository or DualWritePortfolioRepository.'
    );
  }

  const repo =
    customRepo ??
    (dbKind === 'dual-write'
      ? new DualWritePortfolioRepository({
          primary: new InMemoryPortfolioRepository(),
          shadow: new PostgresPortfolioRepository(),
        })
      : dbKind === 'postgres'
      ? new PostgresPortfolioRepository()
      : new InMemoryPortfolioRepository());
  const governor = options?.governor ?? new BudgetGovernor({}, repo);
  const metricsCollector = options?.metricsCollector ?? new MetricsCollector();

  if (options?.notificationChannel) {
    const channel = options.notificationChannel;
    metricsCollector.setAlertListener((alert) => {
      channel.send({
        title: alert.code,
        message: alert.message,
        severity: alert.severity,
      }).catch(() => {});
    });
    governor.setAlertListener((alert) => {
      channel.send({
        title: alert.code,
        message: alert.message,
        severity: alert.severity,
      }).catch(() => {});
    });
  }

  const mockProvider = new MockModelProvider();

  // Resolve model providers strictly from configuration or explicit options (Spec §10.8, §13.5)
  // With none configured, providers is empty and Ask degrades to extractive excerpts with disclosure.
  let providers: ModelProvider[] = [];
  if (options?.providers) {
    providers = options.providers;
  } else {
    providers = resolveConfiguredProviders(cfg);
  }
  const adminToken = options?.bootstrapAdminToken || cfg.ADMIN_API_TOKEN || '';
  const auth = new AuthManager({
    signingKey: options?.signingKey || (cfg.SESSION_SECRET ? cfg.SESSION_SECRET : undefined),
    bootstrapAdminToken: adminToken || undefined,
    storagePath: options?.authStoragePath,
  });

  const envOriginRaw = process.env.SITE_ORIGIN || '';
  const configuredOrigins = [
    ...cfg.SITE_ORIGIN.split(',').map((s: string) => s.trim()),
    ...cfg.ADMIN_ORIGIN.split(',').map((s: string) => s.trim()),
  ].filter(Boolean);
  const explicitAllowedOrigins = options?.allowedOrigins ? new Set(options.allowedOrigins) : null;
  const envAllowedOrigins = new Set(configuredOrigins);

  const settingsStore: IRuntimeSettingsStore =
    options?.settingsStore ??
    (typeof (repo as any).getRuntimeSettingsStore === 'function'
      ? (repo as any).getRuntimeSettingsStore()
      : new InMemoryRuntimeSettingsStore());
  const settingsService = new RuntimeSettingsService(settingsStore, cfg, auth.isConfigured());
  const runtimeState: RuntimeSettingsState = settingsService.state;

  // Hydrate persisted runtime settings before any route or CORS check runs (WP-18.13b, V67)
  app.use('*', async (_c, next) => {
    await settingsService.ensureHydrated();
    await next();
  });

  // V84 + WP-19.1g: Test-only runtime settings reset, seed-diff & seeded-entry checksum guard (never active in production)
  if (process.env.LP_TEST_ISOLATION === '1' && !isProductionSecretsEnv() && cfg.DEPLOYMENT_CLASS !== 'production') {
    const computeSeedEntryChecksums = async (): Promise<Record<string, string>> => {
      const entries = await repo.listEntries({ visibility: ['public'] });
      const map: Record<string, string> = {};
      for (const e of entries) {
        const detail = await repo.getEntry(e.id);
        const payload = JSON.stringify({ slug: e.slug, title: e.title, profile: e.profile, visibility: e.visibility, view: e.view, body: detail?.currentRevision?.body_md ?? '' });
        map[e.slug] = createHash('sha256').update(payload).digest('hex').slice(0, 16);
      }
      return map;
    };
    const initialSeedChecksumsPromise = computeSeedEntryChecksums().catch(() => ({} as Record<string, string>));

    app.post('/api/v1/__test__/reset-runtime-settings', async (c) => {
      await settingsService.resetToSeed(auth.isConfigured());
      return c.json({ ok: true, reset: true });
    });
    app.post('/api/v1/__test__/seed-inbox', async (c) => {
      const pending = await repo.getEscalations('pending');
      if (pending.length > 0) {
        return c.json({ ok: true, seeded: false, pendingCount: pending.length });
      }
      const created = await repo.saveEscalation({
        question: 'Would you recommend splitting the billing worker into a separate service before reaching 50k daily jobs?',
        query_class: 'advisory',
        facets: { architecture: 'modular monolith', scale: '50k jobs/day' },
        draft: 'Keep the billing worker in the modular monolith behind a clean queue boundary until isolation actually bottlenecks.',
        status: 'pending',
        status_token: `test-esc-${crypto.randomUUID().slice(0, 8)}`,
        due_at: new Date(Date.now() + 22 * 3600 * 1000).toISOString(),
      });
      return c.json({ ok: true, seeded: true, pendingCount: 1, id: created.id });
    });
    app.get('/api/v1/__test__/seed-diff', async (c) => {
      await settingsService.ensureHydrated();
      const diffs = settingsService.diffFromSeed(auth.isConfigured());
      const initialChecksums = await initialSeedChecksumsPromise;
      const currentChecksums = await computeSeedEntryChecksums().catch(() => ({} as Record<string, string>));
      const seedEntryDiffs: string[] = [];
      for (const [slug, expectedHash] of Object.entries(initialChecksums)) {
        if (currentChecksums[slug] !== expectedHash) {
          seedEntryDiffs.push(`seeded entry '${slug}' mutated (${expectedHash} -> ${currentChecksums[slug] ?? 'MISSING'})`);
        }
      }
      return c.json({ matchesSeed: diffs.length === 0 && seedEntryDiffs.length === 0, diffs: [...diffs, ...seedEntryDiffs], seedEntryDiffs });
    });
  }

  // Global middleware: logging, security headers + CSP (S5), origin-restricted CORS (S5), and observability metrics (§13.5, §13.9, OSR-21)
  app.use('*', logger());
  app.use('*', async (c, next) => {
    const start = Date.now();
    await next();
    const duration = Date.now() - start;
    metricsCollector.recordRequest(c.res.status, duration);
  });
  const frameSrc = buildEmbedFrameSrc(cfg.MEDIA_EMBED_ALLOWED_HOSTS);
  app.use('*', async (c, next) => {
    c.header(
      'Content-Security-Policy',
      `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; media-src 'self'; frame-src ${frameSrc}; frame-ancestors 'none'; base-uri 'self'`
    );
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    await next();
  });
  app.use(
    '*',
    cors({
      origin: (requestOrigin, c) => {
        const settingOrigin = normalizeOrigin(runtimeState.publicAddress);
        const resolved = resolveSiteOrigin({
          settingOrigin,
          envOrigin: envOriginRaw || undefined,
          requestOrigin: requestOrigin || undefined,
          requestUrl: c?.req?.url,
        });
        if (!requestOrigin) return resolved;
        if (explicitAllowedOrigins) {
          return explicitAllowedOrigins.has(requestOrigin) ? requestOrigin : null;
        }
        if (settingOrigin) {
          return requestOrigin === settingOrigin || envAllowedOrigins.has(requestOrigin) ? requestOrigin : null;
        }
        if (envOriginRaw) {
          return envAllowedOrigins.has(requestOrigin) ? requestOrigin : null;
        }
        // Empty setting and empty SITE_ORIGIN env -> fall back to request origin (V79, K81)
        const normalizedReq = normalizeOrigin(requestOrigin);
        const reqUrlOrigin = normalizeOrigin(c?.req?.url);
        if (normalizedReq && (normalizedReq === reqUrlOrigin || envAllowedOrigins.has(normalizedReq))) {
          return normalizedReq;
        }
        return null;
      },
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
      credentials: true,
    })
  );

  // Search engine indexing prevention (§6.4 item 2, OSR-19)
  if (cfg.DEPLOYMENT_CLASS === 'staging') {
    app.use('*', async (c, next) => {
      await next();
      c.header('X-Robots-Tag', 'noindex, nofollow');
    });
  }

  // Public & Auth routes
  const providerNames = providers.map((p) => p.name);
  const healthRouter = createHealthRoutes(
    async () => {
      if (typeof (repo as any).checkHealth === 'function') {
        return await (repo as any).checkHealth();
      }
      return true;
    },
    {
      databaseKind: dbKind,
      configuredProviders: providerNames,
      governor,
      metricsCollector,
      providers,
    }
  );
  const answerCache = new AnswerCache();
  const openApiDoc = buildOpenApiDocument();

  const worker =
    options?.worker ??
    new PortfolioWorker({
      repo,
      providers,
      governor,
    });

  // Canonical Versioned API Router (/api/v1, OSR-12 §4.1)
  const apiV1 = new Hono();

  // Public system & diagnostic endpoints
  apiV1.route('/health', healthRouter);
  apiV1.get('/openapi.json', (c) => c.json(openApiDoc));

  // Public & Authenticated Core Routes
  apiV1.route('/auth', createAuthRoutes(auth));
  apiV1.route('/entries', createEntriesRoutes(repo, auth, runtimeState, answerCache, worker));
  apiV1.route(
    '/ask',
    createAskRoutes({
      repo,
      governor,
      providers,
      answerCache,
      auth,
      tier1Floor: 0.82,
      tier2Floor: 0.55,
      getRuntimeSettings: () => runtimeState,
      hardening: options?.askHardening,
    })
  );
  apiV1.route('/timeline', createTimelineRoutes(repo));
  apiV1.use('/publish/now', auth.requireAdminMiddleware());
  apiV1.use('/publish/enrich', auth.requireAdminMiddleware());
  apiV1.route('/publish', createPublishRoutes(worker, repo, options?.queueManager));

  // WP-19.3b: Appearance pack immutable asset serving + owner-authenticated validation
  app.use('/api/settings/appearance/*', auth.requireAdminMiddleware());
  app.route('/', createAppearanceRoutes());

  // Admin-only routes protected by default-deny auth middleware (Fix 1 / S1, S2)
  apiV1.use('/structure/*', auth.requireAdminMiddleware());
  apiV1.use('/structure', auth.requireAdminMiddleware());
  apiV1.use('/inbox', auth.requireAdminMiddleware());
  apiV1.use('/inbox/*', auth.requireAdminMiddleware());
  apiV1.use('/calibration/*', auth.requireAdminMiddleware());
  apiV1.use('/calibration', auth.requireAdminMiddleware());
  apiV1.use('/audit/*', auth.requireAdminMiddleware());
  apiV1.use('/audit', auth.requireAdminMiddleware());
  if (cfg.DEPLOYMENT_CLASS === 'staging') {
    const stagingImportDisabled = (c: any) =>
      c.json(
        {
          error: 'Import and connector features are disabled in staging environment (synthetic data only).',
          code: 'STAGING_IMPORT_DISABLED',
        },
        403
      );
    apiV1.all('/import', stagingImportDisabled);
    apiV1.all('/import/*', stagingImportDisabled);
  } else {
    apiV1.use('/import/*', auth.requireAdminMiddleware());
    apiV1.use('/import', auth.requireAdminMiddleware());
  }

  apiV1.route('/structure', createStructureRoutes(repo, answerCache));
  apiV1.route('/inbox', createInboxRoutes(repo));
  apiV1.route('/calibration', createCalibrationRoutes(repo, runtimeState));
  apiV1.route('/audit', createAuditRoutes(repo, answerCache));
  const mediaStorage = options?.mediaStorage ?? createMediaStorageAdapter(cfg);
  apiV1.route('/import', createImportRoutes(repo, auth, cfg.DEPLOYMENT_CLASS, mediaStorage, cfg));
  apiV1.use('/settings', auth.requireAdminMiddleware());
  apiV1.use('/settings/*', auth.requireAdminMiddleware());
  apiV1.route('/settings', createSettingsRoutes(repo, runtimeState, auth, governor, providers, settingsService, options?.providerTestFetch));
  apiV1.route('/admin/sample', createSampleRoutes(repo, auth, runtimeState, settingsService));

  // Consultation booking routes (§6.1, UX-11) - public POST, admin GET
  apiV1.use('/book', (c, next) => (c.req.method === 'GET' ? auth.requireAdminMiddleware()(c, next) : next()));
  apiV1.route('/book', createBookRoutes(repo));

  // Media API routes (WP-18.3, D-06, D-STORAGE) - POST/DELETE/GET-list admin+CSRF, GET /:id visibility-enforced
  // Mount media routes using the shared mediaStorage adapter
  apiV1.route('/media', createMediaRoutes(repo, auth, mediaStorage, cfg));

  // Shadow verification & metrics endpoints (WP-2.4, Fix 8, Fix 10, OSR-15)
  apiV1.get('/admin/metrics/shadow', auth.requireAdminMiddleware(), (c) => {
    if (repo instanceof DualWritePortfolioRepository) {
      return c.json({
        ok: true,
        mode: 'dual-write',
        metrics: repo.getShadowMetrics(),
      });
    }
    return c.json({
      ok: true,
      mode: dbKind,
      metrics: null,
      message: 'Dual-write verification harness is not active in this runtime mode.',
    });
  });

  apiV1.post('/admin/metrics/shadow/reset', auth.requireAdminMiddleware(), (c) => {
    if (repo instanceof DualWritePortfolioRepository) {
      repo.resetShadowMetrics();
      return c.json({ ok: true, reset: true });
    }
    return c.json({ ok: false, message: 'Dual-write repository is not active.' }, 400);
  });

  apiV1.get('/admin/metrics/shadow/parity', auth.requireAdminMiddleware(), async (c) => {
    if (repo instanceof DualWritePortfolioRepository) {
      const parity = await repo.verifyParity();
      return c.json({ ok: true, parity });
    }
    return c.json({ ok: false, message: 'Dual-write repository is not active.' }, 400);
  });

  // Seed demo portfolio on demand (Admin-only, S1; disabled in production per OSR-04)
  apiV1.post('/seed', auth.requireAdminMiddleware(), async (c) => {
    if (cfg.DEPLOYMENT_CLASS === 'production') {
      return c.json({ error: 'Demo seeding is disabled in production (OSR-04).' }, 403);
    }
    await seedDemoPortfolio(repo);
    const entries = await repo.listEntries({ visibility: ['public', 'unlisted', 'private'] });
    return c.json({ seeded: true, entriesCount: entries.length });
  });

  // Mount canonical versioned API at /api/v1 (OSR-12)
  app.route('/api/v1', apiV1);
  // Mount backward-compatible alias at /api during transition phase (OSR-12)
  app.route('/api', apiV1);

  // Root probes and OpenAPI specification endpoint
  app.route('/healthz', healthRouter);
  app.get('/openapi.json', (c) => c.json(openApiDoc));

  // Search engine crawler instructions (§6.4 item 2, OSR-19, WP-17.3 UX-42)
  app.get('/robots.txt', (c) => {
    if (cfg.DEPLOYMENT_CLASS === 'staging') {
      return c.text('User-agent: *\nDisallow: /\n', 200, {
        'Content-Type': 'text/plain; charset=utf-8',
      });
    }
    const allowSearch = runtimeState.allowSearchIndexing !== false;
    const blockAi = Boolean(runtimeState.blockAiCrawlers);
    const lines: string[] = ['User-agent: *'];
    if (!allowSearch) {
      lines.push('Disallow: /');
    } else {
      lines.push('Allow: /');
      lines.push('Disallow: /admin');
      lines.push('Disallow: /api/');
      lines.push('Disallow: /api');
      lines.push('Disallow: /ask/status');
    }
    if (blockAi) {
      for (const bot of ['GPTBot', 'ClaudeBot', 'CCBot']) {
        lines.push('', `User-agent: ${bot}`, 'Disallow: /');
      }
    }
    const siteOrigin = resolveSiteOrigin({
      settingOrigin: runtimeState.publicAddress,
      envOrigin: process.env.SITE_ORIGIN || undefined,
      requestOrigin: c.req.header('origin') || undefined,
      requestUrl: c.req.url,
    });
    lines.push('', `Sitemap: ${siteOrigin}/sitemap.xml`, '');
    return c.text(lines.join('\n'), 200, {
      'Content-Type': 'text/plain; charset=utf-8',
    });
  });

  // Federation manifest (§17)
  app.get('/.well-known/limn.json', async (c) => {
    // SIMULATED(M1): Cryptographic credential verification for federation manifest (§17) is not yet implemented.
    return c.json(
      {
        error: 'Not Implemented',
        code: 'SIMULATED',
        finding: 'M1',
        message: 'Federation manifest credential verification (§17) is not yet implemented.',
      },
      501
    );
  });

  // Optional single-process convenience adapter (Spec §4.3, OSR-13)
  if (options?.bundledWeb && options?.bundledWebAdapter) {
    options.bundledWebAdapter(app, repo, runtimeState, auth);
  }

  // Root welcome (pure API contract when decoupled or content-negotiated via next())
  app.get('/', async (c) => {
    return c.json({
      name: `${cfg.PUBLIC_SITE_NAME} API`,
      version: '0.1.0-alpha.0',
      status: 'online',
      schema_version: 'qrxp_v1.0.0',
      docs: '/healthz',
      api_version: '/api/v1',
    });
  });

  return { app, repo, governor, mockProvider, providers, runtimeState, auth, adminToken, answerCache, metricsCollector, worker };
}
