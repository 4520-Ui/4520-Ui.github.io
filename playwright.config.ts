import { defineConfig } from '@playwright/test';
import { join } from 'node:path';

const reportDirectory = process.env.E2E_REPORT_DIR || 'playwright-report';

/** Run after starting Astro. Set PLAYWRIGHT_BROWSERS_PATH for a custom browser cache. */
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: reportDirectory, open: 'never' }],
    ['json', { outputFile: join(reportDirectory, 'results.json') }],
  ],
  outputDir: process.env.E2E_OUTPUT_DIR || 'test-results',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:4321',
    browserName: 'chromium',
    headless: true,
    viewport: { width: 1440, height: 900 },
    locale: 'zh-CN',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {},
  },
});
