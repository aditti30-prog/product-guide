import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir: '.', testMatch: 'browser.spec.mjs', timeout: 45_000, workers: 1, use: { baseURL: 'http://127.0.0.1:5173', browserName: 'chromium', trace: 'retain-on-failure' }, webServer: [
  { command: 'npm run agent', url: 'http://127.0.0.1:8200/health', timeout: 60_000, reuseExistingServer: false, env: { GUIDE_DEMO_LIVE: '0' } },
  { command: 'npm run dev', url: 'http://127.0.0.1:5173', timeout: 60_000, reuseExistingServer: false }
], reporter: [['list'], ['html', { open: 'never' }]] });
