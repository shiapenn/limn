/**
 * Owner Display Name Resolver (WP-18.13b V80, WP-18.13c V86)
 *
 * Single function used by public header (`renderLayout`), About page, and Home <h1>
 * to read the owner display name from request-scoped settings with PUBLIC_OWNER_NAME fallback.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { loadConfig } from '@limn/config';

const publicSettingsStore = new AsyncLocalStorage<Record<string, unknown>>();

export function runWithPublicSettings<T>(settings: Record<string, unknown>, fn: () => T): T {
  return publicSettingsStore.run(settings, fn);
}

export function getCurrentPublicSettings(): Record<string, unknown> | undefined {
  return publicSettingsStore.getStore();
}

export function resolveOwnerDisplayName(
  settings?: Record<string, unknown> | null,
  fallbackEnvName?: string
): string {
  const effectiveSettings = settings ?? publicSettingsStore.getStore() ?? null;
  const siteObj =
    effectiveSettings && typeof effectiveSettings.site === 'object' && effectiveSettings.site !== null
      ? (effectiveSettings.site as Record<string, unknown>)
      : null;
  const fromSite = typeof siteObj?.ownerDisplayName === 'string' ? siteObj.ownerDisplayName.trim() : '';
  if (fromSite) return fromSite;

  const fromRoot =
    typeof effectiveSettings?.ownerDisplayName === 'string' ? effectiveSettings.ownerDisplayName.trim() : '';
  if (fromRoot) return fromRoot;

  if (fallbackEnvName && fallbackEnvName.trim()) {
    return fallbackEnvName.trim();
  }
  return loadConfig().PUBLIC_OWNER_NAME;
}
