import { describe, it, expect, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '@limn/config';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../../../..');

describe('WP-21.0 Rename to Limn (V139; K179, K180, K181)', () => {
  it('K179: 0 residual living-portfolio occurrences outside docs/rename-exceptions.md and banner present', () => {
    const out = execFileSync('node', ['scripts/rename-limn.mjs', '--check'], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    expect(out).toContain('0 residual');

    const exceptions = readFileSync(resolve(ROOT, 'docs/rename-exceptions.md'), 'utf8');
    expect(exceptions).toContain('The project was named living-portfolio until WP-21.0');
  });

  it('K180: booting with only OLD LIVING_PORTFOLIO_* env var names still works and logs a deprecation warning', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const cfg = loadConfig({
        env: {
          NODE_ENV: 'test',
          LIVING_PORTFOLIO_PUBLIC_SITE_NAME: 'Legacy Env Site',
          LIVING_PORTFOLIO_PUBLIC_OWNER_NAME: 'Legacy Owner',
        },
      });
      expect(cfg.PUBLIC_SITE_NAME).toBe('Legacy Env Site');
      expect(cfg.PUBLIC_OWNER_NAME).toBe('Legacy Owner');
      expect(warnSpy).toHaveBeenCalled();
      const logged = warnSpy.mock.calls.map((c) => String(c[0])).join('\n');
      expect(logged).toContain('DEPRECATION');
      expect(logged).toContain('LIVING_PORTFOLIO_PUBLIC_SITE_NAME');
      expect(logged).toContain('LIMN_PUBLIC_SITE_NAME');
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('K181: workspace package scope resolves under @limn/* and root package.json metadata points to limn', () => {
    const rootPkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
    expect(rootPkg.name).toBe('limn-monorepo');
    const apiPkg = JSON.parse(readFileSync(resolve(ROOT, 'apps/api/package.json'), 'utf8'));
    expect(apiPkg.name).toBe('@limn/api');
    expect(Object.keys(apiPkg.dependencies || {}).some((d) => d.startsWith('@limn/'))).toBe(true);
    expect(Object.keys(apiPkg.dependencies || {}).some((d) => d.startsWith('@living-portfolio/'))).toBe(false);
  });
});
