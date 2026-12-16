/**
 * D-M4 / D-N3 / WP-19.1b STATES.public Manifest
 * Covers all public routes and frame states across viewports x 2 themes (light, dark).
 * Retired standalone /timeline, /timeline?as_of=..., and /ask states removed in WP-19.1b (V61).
 * Runs ONLY core + public-only checks (never admin-only checks).
 */
import { THEMES, VIEWPORTS, type ThemeMode, type ViewportSpec } from './states-manifest.js';

export { THEMES, VIEWPORTS, type ThemeMode, type ViewportSpec };

export interface PublicStateDefinition {
  id: string;
  route: string;
  markerSelector: string;
  checkReadingMeasure?: boolean;
  expectedStatus?: number;
  /** Optional interactive shell state setup (WP-19.1b). */
  shellAction?: 'open-menu' | 'open-timeline' | 'open-ask' | 'open-both';
  /** Optional viewport restriction (e.g. 320, 900, 1100, 1280, 1920). */
  viewportsOnly?: number[];
  /** Optional scroll target before capture (e.g. pub-footer). */
  scrollToSelector?: string;
}

export const PUBLIC_STATES: readonly PublicStateDefinition[] = [
  { id: 'pub-home', route: '/', markerSelector: 'main#main-content' },
  { id: 'pub-work', route: '/work', markerSelector: 'main#main-content' },
  { id: 'pub-work-entry', route: '/work/redis-distributed-locks-2021?view=article', markerSelector: 'article', checkReadingMeasure: true },
  { id: 'pub-work-entry-structured', route: '/work/redis-distributed-locks-2021?view=structured', markerSelector: 'article', checkReadingMeasure: true },
  { id: 'pub-work-entry-zh', route: '/work/redis-distributed-locks-2021?lang=zh', markerSelector: 'section[lang="zh"]', checkReadingMeasure: true },
  { id: 'pub-writing', route: '/writing', markerSelector: 'main#main-content' },
  { id: 'pub-build', route: '/build', markerSelector: 'main#main-content' },
  { id: 'pub-ask-status', route: '/ask/status/demo-status-check', markerSelector: 'main#main-content' },
  { id: 'pub-book', route: '/book', markerSelector: 'main#main-content' },
  { id: 'pub-about', route: '/about', markerSelector: 'main#main-content', checkReadingMeasure: true },
  { id: 'pub-now', route: '/now', markerSelector: 'main#main-content', checkReadingMeasure: true },
  { id: 'pub-uses', route: '/uses', markerSelector: 'main#main-content', checkReadingMeasure: true },
  { id: 'pub-404', route: '/nonexistent-public-page', markerSelector: 'main#main-content', expectedStatus: 404 },
  { id: 'pub-menu-sheet-open', route: '/', markerSelector: '#pub-nav-menu[data-open="true"]', shellAction: 'open-menu', viewportsOnly: [320] },
  { id: 'pub-timeline-panel-open', route: '/?timeline=1', markerSelector: '#pub-time-rail[data-open="true"]', shellAction: 'open-timeline', viewportsOnly: [1280, 1920] },
  { id: 'pub-timeline-panel-viewing', route: '/?timeline=1&as_of=2024-03-31T23:59:59Z', markerSelector: '#pub-time-rail[data-open="true"] [data-viewing="true"]', shellAction: 'open-timeline', viewportsOnly: [1280] },
  { id: 'pub-time-banner', route: '/?as_of=2024-03-31T23:59:59Z', markerSelector: '#pub-time-banner', viewportsOnly: [320, 1280] },
  { id: 'pub-ask-panel-open', route: '/work/redis-distributed-locks-2021?ask=1', markerSelector: '#pub-ask-panel[data-open="true"]', shellAction: 'open-ask', viewportsOnly: [1280, 1920] },
  { id: 'pub-ask-panel-everything', route: '/?ask=1', markerSelector: '#pub-ask-panel[data-open="true"]', shellAction: 'open-ask', viewportsOnly: [1280] },
  { id: 'pub-both-panels-open', route: '/work/redis-distributed-locks-2021?timeline=1&ask=1', markerSelector: '#pub-time-rail[data-open="true"]', shellAction: 'open-both', viewportsOnly: [1280, 1920] },
  { id: 'pub-one-panel-open', route: '/?timeline=1', markerSelector: '#pub-time-rail[data-open="true"]', shellAction: 'open-timeline', viewportsOnly: [1100] },
  { id: 'pub-overlay-panel', route: '/?ask=1', markerSelector: '#pub-ask-panel[data-open="true"]', shellAction: 'open-ask', viewportsOnly: [900, 320] },
  { id: 'pub-footer', route: '/', markerSelector: 'footer.pub-footer', scrollToSelector: 'footer.pub-footer', viewportsOnly: [320, 1280, 1920] },
];
