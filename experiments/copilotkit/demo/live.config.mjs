import { defineConfig } from '@playwright/test';
const { GUIDE_MODEL_KEY, ...publicEnv } = process.env;
if (!GUIDE_MODEL_KEY) throw new Error('GUIDE_MODEL_KEY required for explicit live test');
export default defineConfig({
  testDir: '.', testMatch: 'live.spec.mjs', timeout: 60000, retries: 0, workers: 1,
  use: { baseURL: 'http://127.0.0.1:5173', browserName: 'chromium', trace: 'off' },
  webServer: [
    { command: 'npm run agent', url: 'http://127.0.0.1:8200/health', timeout: 60000, reuseExistingServer: false,
      env: { GUIDE_DEMO_LIVE: '1', GUIDE_MODEL_KEY, GUIDE_MODEL_NAME: 'claude-sonnet-5-5' } },
    { command: 'env -u GUIDE_MODEL_KEY npm run dev', url: 'http://127.0.0.1:5173', timeout: 60000, reuseExistingServer: false, env: publicEnv }
  ], reporter: 'list'
});
