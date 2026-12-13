import type { Hono } from 'hono';
import { resolveSiteOrigin } from '@living-portfolio/core';
import { runWithPublicSettings } from '../lib/owner-name.js';
import { runWithPublicFrameContext } from '../lib/public-frame-context.js';
import { buildStrataTimelineData } from '../components/strata-timeline-rail.js';
import {
  renderHomePage,
  renderWorkOrWritingPage,
  renderEntryDetailPage,
  renderBuildPage,
  renderBuildVenturePage,
  renderStaticPage,
  renderNotFoundPage,
  renderBookPage,
  renderAskStatusPage,
  type WebDataClient,
} from '../renderer.js';

export interface PublicRoutesDeps {
  client: WebDataClient;
  siteName: string;
  getSettings?: () => Promise<Record<string, unknown>> | Record<string, unknown>;
}

export function registerPublicRoutes(app: Hono, { client, siteName, getSettings }: PublicRoutesDeps): void {
  const loadSettings = async (): Promise<Record<string, unknown>> => {
    try {
      if (getSettings) return (await getSettings()) || {};
    } catch {
      // Ignore settings fetch errors on public read paths
    }
    return {};
  };

  const resolveOriginForReq = async (reqUrl: string, reqOrigin?: string): Promise<string> => {
    const settings = await loadSettings();
    const hosting = (settings.hosting && typeof settings.hosting === 'object' ? settings.hosting : {}) as Record<string, unknown>;
    const settingOrigin = typeof hosting.publicAddress === 'string'
      ? hosting.publicAddress
      : (typeof settings.publicAddress === 'string' ? settings.publicAddress : undefined);
    return resolveSiteOrigin({
      settingOrigin,
      envOrigin: process.env.SITE_ORIGIN || undefined,
      requestOrigin: reqOrigin,
      requestUrl: reqUrl,
    });
  };

  const isPublicHtmlPath = (p: string): boolean => {
    if (
      p.startsWith('/admin') ||
      p.startsWith('/api') ||
      p.startsWith('/assets') ||
      p === '/healthz' ||
      p === '/robots.txt' ||
      p === '/rss.xml' ||
      p === '/sitemap.xml' ||
      p === '/manifest.webmanifest' ||
      p === '/ask' ||
      p === '/timeline'
    ) {
      return false;
    }
    return true;
  };

  // V86 + WP-19.1b: Populate request-scoped public settings & frame context (strata timeline + as_of)
  app.use('*', async (c, next) => {
    const settings = await loadSettings();
    const path = c.req.path;
    const asOfParam = c.req.query('as_of') || undefined;
    let strataTimelineData = undefined;
    if (isPublicHtmlPath(path)) {
      try {
        strataTimelineData = await buildStrataTimelineData(client, asOfParam);
      } catch {
        // Ignore timeline load failure so public pages always render
      }
    }
    const hasPublishedEntries = Boolean(strataTimelineData && strataTimelineData.entries.length > 0);
    return runWithPublicSettings(settings, () =>
      runWithPublicFrameContext(
        { asOfParam, currentPath: path, strataTimelineData, hasPublishedEntries },
        () => next()
      )
    );
  });

  // V61: Retired standalone /ask and /timeline routes redirect (301) to Home with panel open and query preserved
  app.get('/ask', (c) => {
    const q = c.req.query('q');
    const target = q ? `/?ask=1&q=${encodeURIComponent(q)}` : '/?ask=1';
    return c.redirect(target, 301);
  });
  app.get('/timeline', (c) => {
    const asOf = c.req.query('as_of');
    const target = asOf ? `/?timeline=1&as_of=${encodeURIComponent(asOf)}` : '/?timeline=1';
    return c.redirect(target, 301);
  });

  // Public visitor booking & escalation status routes (/ask/status/:token stays 200)
  app.get('/book', (c) => c.html(renderBookPage(c.req.query('q'), c.req.query('facets'))));
  app.get('/ask/status/:token', async (c) => c.html(await renderAskStatusPage(client, c.req.param('token'))));

  // Public Site & Content Routes
  app.get('/home', async (c) => c.html(await renderHomePage(client, await loadSettings())));
  app.get('/work', async (c) =>
    c.html(await renderWorkOrWritingPage(client, 'work', c.req.query('outcome'), c.req.query('as_of')))
  );
  app.get('/work/:slug', async (c) => {
    const res = await renderEntryDetailPage(
      client,
      c.req.param('slug'),
      c.req.query('view'),
      c.req.query('as_of'),
      '/work',
      c.req.query('lang')
    );
    return c.html(res.html, res.status as any);
  });
  app.get('/writing', async (c) =>
    c.html(await renderWorkOrWritingPage(client, 'writing', undefined, c.req.query('as_of')))
  );
  app.get('/writing/:slug', async (c) => {
    const slug = c.req.param('slug');
    const res = await renderEntryDetailPage(client, slug, 'article', c.req.query('as_of'), '/writing');
    if (res.status === 200 && res.entry && res.entry.profile && res.entry.profile !== 'freeform') {
      const asOf = c.req.query('as_of');
      const target = `/work/${slug}${asOf ? `?as_of=${encodeURIComponent(asOf)}` : ''}`;
      return c.redirect(target, 301);
    }
    return c.html(res.html, res.status as any);
  });
  app.get('/build', async (c) => c.html(await renderBuildPage(client)));
  app.get('/build/:slug', async (c) => {
    const res = await renderBuildVenturePage(client, c.req.param('slug'));
    return c.html(res.html, res.status as any);
  });
  app.get('/now', async (c) => c.html(renderStaticPage('now', undefined, await loadSettings())));
  app.get('/about', async (c) => c.html(renderStaticPage('about', undefined, await loadSettings())));
  app.get('/uses', async (c) => c.html(renderStaticPage('uses', undefined, await loadSettings())));

  // RSS Feed (§5.1, WP-18.13b V79 unified origin resolver)
  app.get('/rss.xml', async (c) => {
    const origin = await resolveOriginForReq(c.req.url, c.req.header('origin'));
    const res = await (typeof (client as any).entries?.list === 'function'
      ? (client as any).entries.list({ visibility: 'public' })
      : client.listEntries({ visibility: ['public'] }).then((entries) => ({ entries })));
    const entries = res.entries || [];
    const items = entries
      .map(
        (e: any) =>
          `    <item>\n      <title>${e.title}</title>\n      <link>${origin}/writing/${e.slug}</link>\n      <pubDate>${new Date(e.created_at).toUTCString()}</pubDate>\n    </item>`
      )
      .join('\n');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n  <channel>\n    <title>${siteName}</title>\n    <link>${origin}</link>\n    <description>Time-aware personal portfolio and engineering log</description>\n${items}\n  </channel>\n</rss>`;
    return c.text(xml, 200, { 'Content-Type': 'application/rss+xml; charset=utf-8' });
  });

  // Sitemap XML (§5.1, V61: excludes retired /timeline and /ask routes)
  app.get('/sitemap.xml', async (c) => {
    const origin = await resolveOriginForReq(c.req.url, c.req.header('origin'));
    const res = await (typeof (client as any).entries?.list === 'function'
      ? (client as any).entries.list({ visibility: 'public' })
      : client.listEntries({ visibility: ['public'] }).then((entries) => ({ entries })));
    const entries = res.entries || [];
    const urls = entries
      .map((e: any) => `  <url><loc>${origin}/work/${e.slug}</loc></url>`)
      .join('\n');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${origin}/</loc></url>\n  <url><loc>${origin}/work</loc></url>\n  <url><loc>${origin}/writing</loc></url>\n  <url><loc>${origin}/build</loc></url>\n${urls}\n</urlset>`;
    return c.text(xml, 200, { 'Content-Type': 'application/xml; charset=utf-8' });
  });

  // Root welcome with content negotiation support
  app.get('/', async (c, next) => {
    const accept = c.req.header('accept') || '';
    if (accept.includes('application/json')) {
      return next ? next() : c.json({ name: `${siteName} Web`, status: 'online' });
    }
    return c.html(await renderHomePage(client, await loadSettings()));
  });

  // 404 Not Found handler (V86: also runs inside public settings & frame scope)
  app.notFound(async (c) => {
    const settings = await loadSettings();
    let strataTimelineData = undefined;
    try {
      strataTimelineData = await buildStrataTimelineData(client, c.req.query('as_of'));
    } catch {}
    return runWithPublicSettings(settings, () =>
      runWithPublicFrameContext({ currentPath: c.req.path, strataTimelineData }, () =>
        c.html(renderNotFoundPage('Page not found', c.req.path), 404)
      )
    );
  });
}
