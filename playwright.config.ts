import { defineConfig, devices } from '@playwright/test';

process.env.NO_PROXY = '127.0.0.1,localhost';
process.env.no_proxy = '127.0.0.1,localhost';

export default defineConfig({
  testDir: './tests/e2e',
  snapshotPathTemplate: '{testDir}/baselines/{platform}/{arg}{ext}',
  globalTeardown: './tests/e2e/global-teardown.ts',
  timeout: 30000,
  expect: {
    timeout: 5000,
  },
  fullyParallel: true,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['list'],
    ['json', { outputFile: process.env.PW_JSON_OUTPUT || 'test-results/playwright-report.json' }],
  ],
  use: {
    baseURL: 'http://127.0.0.1:3100',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'PORT=3100 LP_TEST_ISOLATION=1 ENABLE_BUNDLED_WEB=true SEED_DEMO=true SITE_ORIGIN=http://127.0.0.1:3100 ADMIN_ORIGIN=http://127.0.0.1:3100 MEDIA_EMBED_ALLOWED_HOSTS=youtube-nocookie.com,player.vimeo.com,stub.invalid pnpm --filter @living-portfolio/api exec tsx src/server.ts',
    url: 'http://127.0.0.1:3100/healthz',
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
    env: {
      PORT: '3100',
      LP_TEST_ISOLATION: '1',
      ENABLE_BUNDLED_WEB: 'true',
      SEED_DEMO: 'true',
      SITE_ORIGIN: 'http://127.0.0.1:3100',
      ADMIN_ORIGIN: 'http://127.0.0.1:3100',
      MEDIA_EMBED_ALLOWED_HOSTS: 'youtube-nocookie.com,player.vimeo.com,stub.invalid',
      NO_PROXY: '127.0.0.1,localhost',
      no_proxy: '127.0.0.1,localhost',
    },
  },
});
