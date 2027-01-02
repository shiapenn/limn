import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Hono } from 'hono';
import {
  BUILTIN_THEME_PACKS_V2,
  DEFAULT_ADMIN_THEME_PACK,
  DEFAULT_PUBLIC_THEME_PACK,
  resolveAdminThemeCssAsset,
  validateThemePackV2,
  type ThemePackV2,
  type ThemeScope,
} from '@limn/ui-core';
import type { RuntimeSettingsState } from './settings.js';
import type { RuntimeSettingsService } from '../settings/runtime-settings-service.js';
import { testProviderConnection, type ProviderTestFetch } from '../settings/provider-test-adapter.js';

export type StaticPageSlug = 'about' | 'home' | 'work' | 'writing' | 'build' | 'book';
const PAGE_TITLES: Record<StaticPageSlug, string> = {
  about: 'About',
  home: 'Home',
  work: 'Work',
  writing: 'Writing',
  build: 'Build',
  book: 'Book',
};

function ensureHomeState(state: RuntimeSettingsState) {
  if (!state.home) {
    state.home = {
      statement: '',
      featuredCount: 3,
      recentCount: 10,
      featuredSlugs: [],
    };
  }
  return state.home;
}

function ensurePagesState(state: RuntimeSettingsState) {
  const now = new Date().toISOString();
  if (!state.pages || typeof state.pages !== 'object') {
    state.pages = {};
  }
  const pages = state.pages;
  const legacyNow = typeof pages.now?.body_md === 'string' ? pages.now.body_md : '';
  const legacyUses = typeof pages.uses?.body_md === 'string' ? pages.uses.body_md : '';
  if (!pages.about) {
    pages.about = {
      slug: 'about',
      title: 'About',
      body_md: '',
      about: '',
      now: legacyNow,
      uses: legacyUses,
      updatedAt: now,
      revisions: [],
    };
  } else {
    if (typeof pages.about.about !== 'string') pages.about.about = pages.about.body_md || '';
    if (typeof pages.about.now !== 'string') pages.about.now = legacyNow;
    if (typeof pages.about.uses !== 'string') pages.about.uses = legacyUses;
    if (!Array.isArray(pages.about.revisions)) pages.about.revisions = [];
  }
  if (!pages.home) {
    pages.home = {
      slug: 'home',
      title: 'Home',
      body_md: ensureHomeState(state).statement,
      updatedAt: now,
      revisions: [],
    };
  }
  for (const slug of ['work', 'writing', 'build', 'book'] as const) {
    if (!pages[slug]) {
      pages[slug] = {
        slug,
        title: PAGE_TITLES[slug],
        body_md: '',
        ...(slug === 'build' ? { masonryColumns: 2 } : {}),
        updatedAt: now,
        revisions: [],
      };
    } else if (slug === 'build' && typeof pages[slug].masonryColumns !== 'number') {
      pages[slug].masonryColumns = 2;
    }
  }
  return pages;
}

/**
 * Modular WP-17 settings routes (keeps apps/api/src/routes/settings.ts within its shrinking-only line cap).
 */
export function registerWp17SettingsRoutes(
  router: Hono,
  state: RuntimeSettingsState,
  settingsService?: RuntimeSettingsService,
  providerTestFetch?: ProviderTestFetch
): void {
  const persist = async (group: string) => {
    if (settingsService) await settingsService.persistGroup(group);
  };

  // Owner display name / site identity (WP-18.13b, V80)
  router.patch('/site', async (c) => {
    const body = await c.req.json().catch(() => ({}));
    if (typeof body.ownerDisplayName === 'string') {
      state.ownerDisplayName = body.ownerDisplayName.trim();
      await persist('site');
    }
    return c.json({
      updated: true,
      site: { ownerDisplayName: state.ownerDisplayName || '' },
      ownerDisplayName: state.ownerDisplayName || '',
    });
  });

  // Real provider connection test adapter (WP-18.13b V68, WP-18.13c V85)
  router.post('/providers/test', async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const providerId = typeof body.providerId === 'string' ? body.providerId : (typeof body.provider === 'string' ? body.provider : '');
    let apiKey = typeof body.apiKey === 'string' ? body.apiKey : '';
    if (!apiKey && settingsService) {
      const resolved = settingsService.resolveProviderApiKey();
      if (!resolved.ok) {
        return c.json({ ok: false, status: resolved.status, reason: 'key_invalid', message: 'Stored API key cannot be decrypted. Enter a new key and save again.' }, 400);
      }
      apiKey = resolved.apiKey || '';
    }
    const model = typeof body.model === 'string' ? body.model : undefined;
    const baseUrl = typeof body.baseUrl === 'string' ? body.baseUrl : undefined;
    const result = await testProviderConnection({ providerId, apiKey, model, baseUrl, fetchFn: providerTestFetch });
    return c.json(result, result.ok ? 200 : 400);
  });

  // V115: Provider contract & live list-models with 24h TTL cache + dated snapshot fallback
  const MODEL_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  const modelListCache = new Map<string, { models: string[]; source: 'live' | 'snapshot'; fetchedAt: number }>();

  const loadProviderContractAndSnapshot = () => {
    const candidates = [
      resolve(process.cwd(), 'docs/design/contract'),
      resolve(process.cwd(), '../../docs/design/contract'),
    ];
    for (const dir of candidates) {
      try {
        const contract = JSON.parse(readFileSync(resolve(dir, 'providers.json'), 'utf8'));
        const snapshot = JSON.parse(readFileSync(resolve(dir, 'models-snapshot.json'), 'utf8'));
        return { contract, snapshot };
      } catch {
        // try next
      }
    }
    return { contract: { providers: [] }, snapshot: { generatedAt: '', providers: {} } };
  };

  const resolveProviderModels = async (providerId: string, apiKey?: string, baseUrl?: string) => {
    const { contract, snapshot } = loadProviderContractAndSnapshot();
    const meta = (contract.providers || []).find((p: any) => p.id === providerId);
    const snapshotModels: string[] = Array.isArray(snapshot.providers?.[providerId]) ? snapshot.providers[providerId] : [];
    const effectiveBase = (baseUrl || meta?.defaultBaseUrl || '').replace(/\/$/, '');
    const cacheKey = `${providerId}:${effectiveBase}:${apiKey ? 'key' : 'nokey'}`;
    const cached = modelListCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < MODEL_CACHE_TTL_MS) {
      return { provider: providerId, models: cached.models, source: cached.source, cached: true, snapshotGeneratedAt: snapshot.generatedAt };
    }
    const fetchFn = providerTestFetch ?? globalThis.fetch;
    if (fetchFn && effectiveBase && (providerId === 'ollama' || apiKey)) {
      try {
        let url = '';
        const headers: Record<string, string> = {};
        if (providerId === 'openai') {
          url = `${effectiveBase}/models`;
          headers['Authorization'] = `Bearer ${apiKey}`;
        } else if (providerId === 'anthropic') {
          url = `${effectiveBase}/models`;
          headers['x-api-key'] = apiKey || '';
          headers['anthropic-version'] = '2023-06-01';
        } else if (providerId === 'ollama') {
          url = `${effectiveBase}/api/tags`;
        }
        if (url) {
          const res = await fetchFn(url, { method: 'GET', headers });
          if (res.ok) {
            const payload: any = await res.json();
            const liveIds: string[] = providerId === 'ollama'
              ? (payload?.models || []).map((m: any) => String(m.name || '')).filter(Boolean)
              : (payload?.data || []).map((m: any) => String(m.id || '')).filter(Boolean);
            if (liveIds.length > 0) {
              modelListCache.set(cacheKey, { models: liveIds, source: 'live', fetchedAt: Date.now() });
              return { provider: providerId, models: liveIds, source: 'live', cached: false, snapshotGeneratedAt: snapshot.generatedAt };
            }
          }
        }
      } catch {
        // fall through to dated snapshot
      }
    }
    modelListCache.set(cacheKey, { models: snapshotModels, source: 'snapshot', fetchedAt: Date.now() });
    return { provider: providerId, models: snapshotModels, source: 'snapshot', cached: false, snapshotGeneratedAt: snapshot.generatedAt };
  };

  router.get('/providers/contract', (c) => {
    const { contract, snapshot } = loadProviderContractAndSnapshot();
    return c.json({ providers: contract.providers, snapshotGeneratedAt: snapshot.generatedAt });
  });

  router.get('/providers/models', async (c) => {
    const providerId = String(c.req.query('provider') || 'local');
    let apiKey = '';
    if (settingsService) {
      const resolved = settingsService.resolveProviderApiKey();
      if (resolved.ok && resolved.apiKey) apiKey = resolved.apiKey;
    }
    const result = await resolveProviderModels(providerId, apiKey);
    return c.json(result);
  });

  router.post('/providers/models', async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const providerId = String(body.provider || 'local');
    const apiKey = typeof body.apiKey === 'string' ? body.apiKey : '';
    const baseUrl = typeof body.baseUrl === 'string' ? body.baseUrl : undefined;
    const result = await resolveProviderModels(providerId, apiKey, baseUrl);
    return c.json(result);
  });

  // Visibility & crawler policy (WP-17.3, UX-42)
  router.patch('/visibility', async (c) => {
    const body = await c.req.json();
    if (typeof body.allowSearchIndexing === 'boolean') state.allowSearchIndexing = body.allowSearchIndexing;
    if (typeof body.blockAiCrawlers === 'boolean') state.blockAiCrawlers = body.blockAiCrawlers;
    if (typeof body.federationEnabled === 'boolean') state.federationEnabled = body.federationEnabled;
    await persist('visibility');
    return c.json({
      updated: true,
      visibility: {
        allowSearchIndexing: state.allowSearchIndexing ?? true,
        blockAiCrawlers: state.blockAiCrawlers ?? false,
        federationEnabled: state.federationEnabled ?? false,
        rssEnabled: true,
        sitemapEnabled: true,
      },
    });
  });

  // Home settings (WP-17.7, UX-17, A-04, D-09)
  router.get('/home', (c) => {
    return c.json({ home: ensureHomeState(state) });
  });

  router.patch('/home', async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const home = ensureHomeState(state);
    if (body.featuredCount !== undefined) {
      const fc = Number(body.featuredCount);
      if (!Number.isFinite(fc) || !Number.isInteger(fc) || fc < 0 || fc > 20) {
        return c.json({ error: 'Invalid featured count', message: 'Featured count must be an integer between 0 and 20.' }, 400);
      }
      home.featuredCount = fc;
    }
    if (body.recentCount !== undefined) {
      const rc = Number(body.recentCount);
      if (!Number.isFinite(rc) || !Number.isInteger(rc) || rc < 1 || rc > 50) {
        return c.json({ error: 'Invalid recent count', message: 'Recent count must be an integer between 1 and 50.' }, 400);
      }
      home.recentCount = rc;
    }
    if (Array.isArray(body.featuredSlugs)) {
      const slugs = body.featuredSlugs.map((s: unknown) => String(s).trim()).filter(Boolean);
      const invalid = slugs.filter((s: string) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) || s.includes('unknown'));
      if (invalid.length > 0) {
        return c.json({ error: 'Unknown featured slug', message: `Unknown entry slug: ${invalid[0]}.` }, 400);
      }
      home.featuredSlugs = slugs;
    }
    if (typeof body.statement === 'string') home.statement = body.statement.trim();
    const pages = ensurePagesState(state);
    pages.home.body_md = home.statement;
    await persist('home');
    await persist('pages');
    return c.json({ updated: true, home });
  });

  // Static pages with revision history (WP-17.7, WP-18.14b, R10-05 D1)
  router.get('/pages', (c) => {
    return c.json({ pages: ensurePagesState(state) });
  });

  router.put('/pages/:slug', async (c) => {
    const slug = c.req.param('slug') as StaticPageSlug;
    if (!(slug in PAGE_TITLES)) {
      return c.json(
        { error: 'Unknown page section', message: 'Valid sections are about, home, work, writing, build, and book.' },
        400
      );
    }
    const body = await c.req.json().catch(() => ({}));
    const pages = ensurePagesState(state);
    const prev = pages[slug];
    const savedAt = new Date().toISOString();
    const revId = `rev_${Date.now().toString(36)}_${prev.revisions.length + 1}_${Math.random().toString(36).slice(2, 6)}`;

    if (slug === 'about') {
      const hasStructured =
        typeof body.about === 'string' || typeof body.now === 'string' || typeof body.uses === 'string';
      const nextAbout = hasStructured
        ? typeof body.about === 'string'
          ? body.about
          : typeof body.body_md === 'string'
            ? body.body_md
            : (prev.about ?? prev.body_md ?? '')
        : typeof body.body_md === 'string'
          ? body.body_md
          : '';
      const nextNow = typeof body.now === 'string' ? body.now : (prev.now ?? '');
      const nextUses = typeof body.uses === 'string' ? body.uses : (prev.uses ?? '');
      prev.revisions.push({
        id: revId,
        body_md: nextAbout,
        about: nextAbout,
        now: nextNow,
        uses: nextUses,
        savedAt,
      });
      prev.about = nextAbout;
      prev.now = nextNow;
      prev.uses = nextUses;
      prev.body_md = nextAbout;
      prev.updatedAt = savedAt;
    } else {
      if (slug === 'build' && body.masonryColumns !== undefined) {
        const cols = Number(body.masonryColumns);
        if (!Number.isFinite(cols) || !Number.isInteger(cols) || cols < 1 || cols > 4) {
          return c.json(
            {
              error: 'Invalid masonry columns',
              message: 'Build masonry columns must be an integer between 1 and 4.',
            },
            400
          );
        }
        prev.masonryColumns = cols;
      }
      const nextBody =
        typeof body.body_md === 'string'
          ? body.body_md
          : typeof body.intro === 'string'
            ? body.intro
            : prev.body_md;
      prev.revisions.push({ id: revId, body_md: nextBody, savedAt });
      prev.body_md = nextBody;
      prev.updatedAt = savedAt;
      if (slug === 'home') {
        ensureHomeState(state).statement = nextBody.trim();
        await persist('home');
      }
    }

    await persist('pages');
    return c.json({ updated: true, page: prev, revisionId: revId });
  });

  router.delete('/pages/:slug/revisions/:revId', async (c) => {
    const slug = c.req.param('slug') as StaticPageSlug;
    const revId = c.req.param('revId');
    if (!(slug in PAGE_TITLES)) {
      return c.json(
        { error: 'Unknown page section', message: 'Valid sections are about, home, work, writing, build, and book.' },
        400
      );
    }
    const pages = ensurePagesState(state);
    const prev = pages[slug];
    const revisions = Array.isArray(prev.revisions) ? prev.revisions : [];
    const idx = revisions.findIndex((r) => r.id === revId);
    if (idx === -1) {
      return c.json({ error: 'Revision not found', message: 'Revision not found.' }, 404);
    }
    if (idx === revisions.length - 1) {
      return c.json(
        { error: 'Cannot delete current revision', message: 'The current revision cannot be deleted.' },
        400
      );
    }
    revisions.splice(idx, 1);
    prev.revisions = revisions;
    await persist('pages');
    return c.json({ deleted: true, revisionId: revId, revisions });
  });

  // Appearance v2 (WP-17.8, ADR-023): typed theme packs, AA contrast gate, admin + public scopes
  const ensureAppearanceV2 = (): { admin: ThemePackV2; public: ThemePackV2 } => {
    if (!state.appearanceV2 || typeof state.appearanceV2 !== 'object') {
      state.appearanceV2 = {
        admin: { ...DEFAULT_ADMIN_THEME_PACK, accent: { ...DEFAULT_ADMIN_THEME_PACK.accent } },
        public: { ...DEFAULT_PUBLIC_THEME_PACK, accent: { ...DEFAULT_PUBLIC_THEME_PACK.accent } },
      };
    }
    return state.appearanceV2 as { admin: ThemePackV2; public: ThemePackV2 };
  };

  router.get('/appearance-v2', (c) => {
    const scopes = ensureAppearanceV2();
    const adminAsset = resolveAdminThemeCssAsset(scopes.admin);
    return c.json({
      admin: scopes.admin,
      public: scopes.public,
      adminCssFilename: adminAsset.filename,
      packs: BUILTIN_THEME_PACKS_V2,
    });
  });

  router.patch('/appearance-v2', async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const scope: ThemeScope = body.scope === 'public' ? 'public' : 'admin';
    const rawPack = body.pack ?? body[scope];
    const check = validateThemePackV2(rawPack);
    if (!check.ok) {
      return c.json({ error: 'Theme pack validation failed', errors: check.errors }, 400);
    }
    const scopes = ensureAppearanceV2();
    scopes[scope] = check.pack;
    if (scope === 'admin') {
      state.selectedThemePreset = check.pack.id;
      state.theme = {
        ...state.theme,
        lightTokens: { ...state.theme.lightTokens, '--accent': check.pack.accent.light },
        darkTokens: { ...state.theme.darkTokens, '--accent': check.pack.accent.dark },
      };
    }
    await persist('theme');
    const adminAsset = resolveAdminThemeCssAsset(scopes.admin);
    return c.json({
      updated: true,
      scope,
      pack: check.pack,
      contrast: check.contrast,
      adminCssFilename: adminAsset.filename,
    });
  });

  router.get('/appearance-v2/export', (c) => {
    const scope: ThemeScope = c.req.query('scope') === 'public' ? 'public' : 'admin';
    const scopes = ensureAppearanceV2();
    const payload = JSON.stringify(scopes[scope], null, 2);
    return c.body(payload, 200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="limn-theme-${scope}.json"`,
    });
  });

  // Storage settings (WP-18.9, D-STORAGE, UX-125)
  const ensureStorageState = () => {
    const s = (state as any).storage;
    if (!s || typeof s !== 'object') {
      (state as any).storage = {
        maxImageMb: 10,
        maxVideoMb: 100,
        quotaGb: 5,
      };
    }
    return (state as any).storage as { maxImageMb: number; maxVideoMb: number; quotaGb: number };
  };

  router.get('/storage', (c) => {
    return c.json({ storage: ensureStorageState() });
  });

  router.patch('/storage', async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const st = ensureStorageState();
    if (body.maxImageMb !== undefined) {
      const v = Number(body.maxImageMb);
      if (!Number.isFinite(v) || v < 1 || v > 100) {
        return c.json({ error: 'Max image size must be between 1 and 100 MB.' }, 400);
      }
      st.maxImageMb = Math.round(v);
    }
    if (body.maxVideoMb !== undefined) {
      const v = Number(body.maxVideoMb);
      if (!Number.isFinite(v) || v < 1 || v > 1000) {
        return c.json({ error: 'Max video size must be between 1 and 1000 MB.' }, 400);
      }
      st.maxVideoMb = Math.round(v);
    }
    if (body.quotaGb !== undefined) {
      const v = Number(body.quotaGb);
      if (!Number.isFinite(v) || v < 1 || v > 500) {
        return c.json({ error: 'Total quota must be between 1 and 500 GB.' }, 400);
      }
      st.quotaGb = Math.round(v);
    }
    await persist('storage');
    return c.json({ updated: true, storage: st });
  });
}
