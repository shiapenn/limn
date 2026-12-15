/**
 * WP-18.13b Foundations Conformance Suite (K75–K82; V67, V68, V69, V79, V80)
 *
 * Verifies:
 * - K75: Setting written -> API restarted -> read back equal (all settings groups)
 * - K76: Setup-to-Settings round-trip equality for every setup field
 * - K77: Fresh browser context with session cookie & empty sessionStorage: mutating call succeeds
 * - K78: CSRF failure copy differs from permission copy; real permission 403 keeps its copy
 * - K79: API key never appears in any GET response or plaintext in DB dump (sentinel test)
 * - K80: Provider adapter 401 -> ok:false with reason; success -> ok:true; "any non-empty string" path gone
 * - K81: Origin resolver: sitemap, RSS, robots & CORS contain configured origin; empty falls back to request origin
 * - K82: Owner-name setting changes public header, About & Home h1 text; fallback to env when unset
 */
import { describe, it, expect } from 'vitest';
import { createApp } from '../app.js';
import { mountBundledWeb } from '../adapter/bundled-web.js';
import { InMemoryPortfolioRepository } from '@living-portfolio/db';
import { ADMIN_API_CLIENT_SCRIPT } from '../../../web/src/lib/admin-api-client.js';
import { formatActionableError } from '../../../web/src/strings/formatters.js';

const BOOTSTRAP_TOKEN = 'wp18-13b-test-admin-token-123456';
const AUTH_HEADERS = {
  Authorization: `Bearer ${BOOTSTRAP_TOKEN}`,
  'Content-Type': 'application/json',
};

function makeMockFetch(status: number, body: unknown = { data: [] }): typeof fetch {
  return (async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })) as unknown as typeof fetch;
}

describe('WP-18.13b Foundations Conformance (K75–K82)', () => {
  it('K75: setting written -> API restarted -> read back equal across all settings groups', async () => {
    const sharedRepo = new InMemoryPortfolioRepository();
    const okFetch = makeMockFetch(200);

    const { app: app1 } = createApp(sharedRepo, {
      bootstrapAdminToken: BOOTSTRAP_TOKEN,
      providerTestFetch: okFetch,
    } as any);

    // Write across all settings groups
    expect(
      (
        await app1.fetch(
          new Request('http://localhost/api/v1/settings/hosting', {
            method: 'PATCH',
            headers: AUTH_HEADERS,
            body: JSON.stringify({ preset: 'hobbyist-vps', publicAddress: 'https://persist.example.org' }),
          })
        )
      ).status
    ).toBe(200);

    expect(
      (
        await app1.fetch(
          new Request('http://localhost/api/v1/settings/notifications', {
            method: 'PATCH',
            headers: AUTH_HEADERS,
            body: JSON.stringify({ channel: 'ntfy', target: 'https://ntfy.sh/k75-topic' }),
          })
        )
      ).status
    ).toBe(200);

    expect(
      (
        await app1.fetch(
          new Request('http://localhost/api/v1/settings/backups', {
            method: 'PATCH',
            headers: AUTH_HEADERS,
            body: JSON.stringify({ destination: '/var/backups/k75', agePublicKey: 'age1k75testkey' }),
          })
        )
      ).status
    ).toBe(200);

    expect(
      (
        await app1.fetch(
          new Request('http://localhost/api/v1/settings/routing', {
            method: 'PATCH',
            headers: AUTH_HEADERS,
            body: JSON.stringify({
              automatedAnsweringEnabled: false,
              tier1_floor: 0.88,
              calibration: { suggestion_thresholds: true },
            }),
          })
        )
      ).status
    ).toBe(200);

    expect(
      (
        await app1.fetch(
          new Request('http://localhost/api/v1/settings/home', {
            method: 'PATCH',
            headers: AUTH_HEADERS,
            body: JSON.stringify({ statement: 'Persisted K75 statement', featuredCount: 5, recentCount: 12 }),
          })
        )
      ).status
    ).toBe(200);

    expect(
      (
        await app1.fetch(
          new Request('http://localhost/api/v1/settings/pages/about', {
            method: 'PUT',
            headers: AUTH_HEADERS,
            body: JSON.stringify({ body_md: 'Persisted K75 about body' }),
          })
        )
      ).status
    ).toBe(200);

    expect(
      (
        await app1.fetch(
          new Request('http://localhost/api/v1/settings/theme', {
            method: 'PATCH',
            headers: AUTH_HEADERS,
            body: JSON.stringify({ preset: 'studio-slate' }),
          })
        )
      ).status
    ).toBe(200);

    expect(
      (
        await app1.fetch(
          new Request('http://localhost/api/v1/settings', {
            method: 'PUT',
            headers: AUTH_HEADERS,
            body: JSON.stringify({ provider: 'openai', model: 'gpt-4o-mini', apiKey: 'sk-k75-valid-key' }),
          })
        )
      ).status
    ).toBe(200);

    // Simulate API restart: create brand-new app instance backed by same repository
    const { app: app2 } = createApp(sharedRepo, {
      bootstrapAdminToken: BOOTSTRAP_TOKEN,
      providerTestFetch: okFetch,
    } as any);

    const settingsRes = await app2.fetch(new Request('http://localhost/api/v1/settings', { headers: AUTH_HEADERS }));
    expect(settingsRes.status).toBe(200);
    const data = (await settingsRes.json()) as any;

    expect(data.hosting.preset).toBe('hobbyist-vps');
    expect(data.hosting.publicAddress).toBe('https://persist.example.org');
    expect(data.notifications.channel).toBe('ntfy');
    expect(data.notifications.target).toBe('https://ntfy.sh/k75-topic');
    expect(data.backups.destination).toBe('/var/backups/k75');
    expect(data.backups.agePublicKey).toBe('age1k75testkey');
    expect(data.runtime.automatedAnsweringEnabled).toBe(false);
    expect(data.routing.tier1_floor).toBe(0.88);
    expect(data.calibration.suggestion_thresholds).toBe(true);
    expect(data.themePreset).toBe('studio-slate');
    expect(data.activeProvider?.id).toBe('openai');
    expect(data.activeProvider?.hasKey).toBe(true);

    const homeRes = await app2.fetch(new Request('http://localhost/api/v1/settings/home', { headers: AUTH_HEADERS }));
    const homeData = (await homeRes.json()) as any;
    expect(homeData.home.statement).toBe('Persisted K75 statement');
    expect(homeData.home.featuredCount).toBe(5);
    expect(homeData.home.recentCount).toBe(12);

    const pagesRes = await app2.fetch(new Request('http://localhost/api/v1/settings/pages', { headers: AUTH_HEADERS }));
    const pagesData = (await pagesRes.json()) as any;
    expect(pagesData.pages.about.body_md).toBe('Persisted K75 about body');
  });

  it('K76: Setup-to-Settings round-trip equality for every setup field (notify_topic, backup folder, theme preset)', async () => {
    const repo = new InMemoryPortfolioRepository();
    const { app } = createApp(repo, {
      bootstrapAdminToken: BOOTSTRAP_TOKEN,
      providerTestFetch: makeMockFetch(200),
    } as any);

    // Settings > Notifications sends notify_topic; Setup reads notifications.target/topic
    const notifRes = await app.fetch(
      new Request('http://localhost/api/v1/settings/notifications', {
        method: 'PATCH',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ channel: 'ntfy', notify_topic: 'https://ntfy.sh/unified-topic' }),
      })
    );
    expect(notifRes.status).toBe(200);

    // Backups folder path / destination alias
    const backupRes = await app.fetch(
      new Request('http://localhost/api/v1/settings/backups', {
        method: 'PATCH',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ destination: './data/custom-backups', agePublicKey: 'age1unified' }),
      })
    );
    expect(backupRes.status).toBe(200);

    // Setup theme preset syncs with appearanceV2
    const themeRes = await app.fetch(
      new Request('http://localhost/api/v1/settings/theme', {
        method: 'PATCH',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ preset: 'warm-editorial' }),
      })
    );
    expect(themeRes.status).toBe(200);

    // Owner display name
    const siteRes = await app.fetch(
      new Request('http://localhost/api/v1/settings', {
        method: 'PATCH',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ ownerDisplayName: 'Grace Hopper' }),
      })
    );
    expect(siteRes.status).toBe(200);

    const getRes = await app.fetch(new Request('http://localhost/api/v1/settings', { headers: AUTH_HEADERS }));
    const s = (await getRes.json()) as any;

    expect(s.notifications.target).toBe('https://ntfy.sh/unified-topic');
    expect(s.notifications.topic).toBe('https://ntfy.sh/unified-topic');
    expect(s.notify_topic).toBe('https://ntfy.sh/unified-topic');
    expect(s.backups.destination).toBe('./data/custom-backups');
    expect(s.backupDestination).toBe('./data/custom-backups');
    expect(s.themePreset).toBe('warm-editorial');
    expect(s.appearanceV2?.admin?.id).toBe('warm-editorial');
    expect(s.site?.ownerDisplayName).toBe('Grace Hopper');
  });

  it('K77: fresh browser context with session cookie and empty sessionStorage completes mutating call via CSRF hydration', async () => {
    const repo = new InMemoryPortfolioRepository();
    const { app, auth } = createApp(repo);

    // Create a valid authenticated session cookie (as if browser already has HttpOnly lp_session cookie)
    const session = auth.createSession('owner');
    const cookieHeader = `lp_session=${session.id}`;

    // Fresh browser context: empty sessionStorage
    const store = new Map<string, string>();
    const fakeSessionStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    };
    const fakeWindow: Record<string, any> = {
      fetch: async (url: string, init?: RequestInit) => {
        const headers = new Headers(init?.headers || {});
        headers.set('cookie', cookieHeader);
        const fullUrl = url.startsWith('http') ? url : `http://localhost${url}`;
        return app.fetch(new Request(fullUrl, { ...init, headers }));
      },
    };

    const fn = new Function('window', 'sessionStorage', `${ADMIN_API_CLIENT_SCRIPT}; return window.apiClient;`);
    const apiClient = fn(fakeWindow, fakeSessionStorage) as (url: string, opts?: RequestInit) => Promise<Response>;

    expect(fakeSessionStorage.getItem('lp_csrf_token')).toBeNull();

    const res = await apiClient('/api/v1/settings/hosting', {
      method: 'PATCH',
      body: JSON.stringify({ preset: 'hobbyist-docker', publicAddress: 'https://k77.example.org' }),
    });

    expect(res.status).toBe(200);
    expect(fakeSessionStorage.getItem('lp_csrf_token')).toBe(session.csrfToken);
  });

  it('K78: CSRF failure copy differs from permission copy; real permission 403 keeps its copy', () => {
    const csrfCopy = formatActionableError({
      status: 403,
      code: 'CSRF_INVALID',
      message: 'CSRF validation failed',
    } as any);
    const permCopy = formatActionableError({
      status: 403,
      message: 'Forbidden',
    });

    expect(csrfCopy).not.toBe(permCopy);
    expect(csrfCopy.toLowerCase()).toMatch(/security|token|refresh/);
    expect(permCopy).toBe("You don't have permission to perform this action. Sign in as the site owner.");
  });

  it('K79: API key never appears in any GET response or plaintext in DB dump (sentinel test)', async () => {
    const sentinel = 'sk-sentinel-k79-never-leak-99887766';
    const repo = new InMemoryPortfolioRepository();
    const { app } = createApp(repo, {
      bootstrapAdminToken: BOOTSTRAP_TOKEN,
      providerTestFetch: makeMockFetch(200),
    } as any);

    const putRes = await app.fetch(
      new Request('http://localhost/api/v1/settings', {
        method: 'PUT',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ provider: 'openai', model: 'gpt-4o-mini', apiKey: sentinel }),
      })
    );
    expect(putRes.status).toBe(200);

    const settingsText = await (
      await app.fetch(new Request('http://localhost/api/v1/settings', { headers: AUTH_HEADERS }))
    ).text();
    expect(settingsText).not.toContain(sentinel);
    expect(JSON.parse(settingsText).activeProvider?.hasKey).toBe(true);

    const exportText = await (
      await app.fetch(new Request('http://localhost/api/v1/settings/export', { headers: AUTH_HEADERS }))
    ).text();
    expect(exportText).not.toContain(sentinel);

    // Verify raw persisted DB rows do NOT contain plaintext sentinel and DO store encrypted ciphertext
    const rawDump = await (repo as any).dumpRuntimeSettingsRows?.();
    expect(Array.isArray(rawDump)).toBe(true);
    const serializedDump = JSON.stringify(rawDump);
    expect(serializedDump).not.toContain(sentinel);
    expect(serializedDump).toContain('enc:v1:');
  });

  it('K80: provider adapter 401 -> ok:false with reason; success -> ok:true; any-non-empty-string path gone', async () => {
    const repo = new InMemoryPortfolioRepository();

    // 401 unauthorized
    const { app: appFail } = createApp(repo, {
      bootstrapAdminToken: BOOTSTRAP_TOKEN,
      providerTestFetch: makeMockFetch(401, { error: { message: 'Invalid API key' } }),
    } as any);

    const failRes = await appFail.fetch(
      new Request('http://localhost/api/v1/settings', {
        method: 'PUT',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ provider: 'openai', model: 'gpt-4o-mini', apiKey: 'sk-bad-key-401' }),
      })
    );
    expect(failRes.ok).toBe(false);
    const failData = (await failRes.json()) as any;
    expect(failData.ok).toBe(false);
    expect(failData.reason).toBe('unauthorized');
    expect(typeof failData.message).toBe('string');
    expect(failData.message.length).toBeGreaterThan(10);

    // 200 success
    const { app: appOk } = createApp(repo, {
      bootstrapAdminToken: BOOTSTRAP_TOKEN,
      providerTestFetch: makeMockFetch(200, { data: [{ id: 'gpt-4o-mini' }] }),
    } as any);

    const okRes = await appOk.fetch(
      new Request('http://localhost/api/v1/settings', {
        method: 'PUT',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ provider: 'openai', model: 'gpt-4o-mini', apiKey: 'sk-good-key-200' }),
      })
    );
    expect(okRes.ok).toBe(true);
    const okData = (await okRes.json()) as any;
    expect(okData.ok).toBe(true);
    expect(okData.activeProvider?.hasKey).toBe(true);
  });

  it('K81: origin resolver drives sitemap, RSS, robots and CORS; empty falls back to request origin', async () => {
    const prevSiteOrigin = process.env.SITE_ORIGIN;
    delete process.env.SITE_ORIGIN;
    try {
      const repo = new InMemoryPortfolioRepository();
      const { app } = createApp(repo, {
        bootstrapAdminToken: BOOTSTRAP_TOKEN,
        bundledWeb: true,
        bundledWebAdapter: mountBundledWeb,
      });

      // 1. Empty setting & empty env -> falls back to request origin
      const reqOrigin = 'https://fallback-req.example.net';
      const sm1 = await (await app.fetch(new Request(`${reqOrigin}/sitemap.xml`))).text();
      const rss1 = await (await app.fetch(new Request(`${reqOrigin}/rss.xml`))).text();
      const rob1 = await (await app.fetch(new Request(`${reqOrigin}/robots.txt`))).text();
      const cors1 = await app.fetch(
        new Request(`${reqOrigin}/api/v1/health`, {
          method: 'OPTIONS',
          headers: { Origin: reqOrigin },
        })
      );
      expect(sm1).toContain(`${reqOrigin}/`);
      expect(rss1).toContain(`<link>${reqOrigin}</link>`);
      expect(rob1).toContain(`Sitemap: ${reqOrigin}/sitemap.xml`);
      expect(cors1.headers.get('access-control-allow-origin')).toBe(reqOrigin);

      // 2. Configured origin in hosting.publicAddress -> overrides env & request origin
      const configured = 'https://configured-site.example.org';
      await app.fetch(
        new Request('http://localhost/api/v1/settings/hosting', {
          method: 'PATCH',
          headers: AUTH_HEADERS,
          body: JSON.stringify({ publicAddress: configured }),
        })
      );

      const sm2 = await (await app.fetch(new Request('http://localhost/sitemap.xml'))).text();
      const rss2 = await (await app.fetch(new Request('http://localhost/rss.xml'))).text();
      const rob2 = await (await app.fetch(new Request('http://localhost/robots.txt'))).text();
      const cors2 = await app.fetch(
        new Request('http://localhost/api/v1/health', {
          method: 'OPTIONS',
          headers: { Origin: configured },
        })
      );
      expect(sm2).toContain(`${configured}/`);
      expect(rss2).toContain(`<link>${configured}</link>`);
      expect(rob2).toContain(`Sitemap: ${configured}/sitemap.xml`);
      expect(cors2.headers.get('access-control-allow-origin')).toBe(configured);
    } finally {
      if (prevSiteOrigin !== undefined) process.env.SITE_ORIGIN = prevSiteOrigin;
    }
  });

  it('K82: owner-name setting changes public header, About and Home h1 text; fallback to env when unset', async () => {
    const repo = new InMemoryPortfolioRepository();
    const { app } = createApp(repo, {
      bootstrapAdminToken: BOOTSTRAP_TOKEN,
      bundledWeb: true,
      bundledWebAdapter: mountBundledWeb,
    });

    // Unset -> falls back to PUBLIC_OWNER_NAME ('Portfolio Owner')
    const homeDefault = await (await app.fetch(new Request('http://localhost/'))).text();
    const aboutDefault = await (await app.fetch(new Request('http://localhost/about'))).text();
    expect(homeDefault).toContain('Portfolio Owner');
    expect(aboutDefault).toContain('Portfolio Owner');

    // Set ownerDisplayName -> changes public header, About, and Home h1
    const patchRes = await app.fetch(
      new Request('http://localhost/api/v1/settings', {
        method: 'PATCH',
        headers: AUTH_HEADERS,
        body: JSON.stringify({ ownerDisplayName: 'Ada Lovelace' }),
      })
    );
    expect(patchRes.status).toBe(200);

    const homeCustom = await (await app.fetch(new Request('http://localhost/'))).text();
    const aboutCustom = await (await app.fetch(new Request('http://localhost/about'))).text();
    expect(homeCustom).toContain('Ada Lovelace');
    expect(aboutCustom).toContain('Ada Lovelace');
  });
});
