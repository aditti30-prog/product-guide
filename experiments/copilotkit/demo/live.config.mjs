import { defineConfig } from '@playwright/test';
import scripted from './playwright.config.mjs';
const { GUIDE_MODEL_KEY, ...publicEnv } = process.env;
if (!GUIDE_MODEL_KEY) throw new Error('GUIDE_MODEL_KEY required for explicit live test');
export default defineConfig({
  ...scripted, testMatch: 'live.spec.mjs', timeout: 60000, retries: 0,
  use: { ...scripted.use, trace: 'off' },
  webServer: [
    { ...scripted.webServer[0], stdout: 'pipe', stderr: 'pipe', env: { GUIDE_DEMO_LIVE: '1', GUIDE_MODEL_KEY, GUIDE_MODEL_NAME: 'claude-sonnet-5-5' } },
    { ...scripted.webServer[1], command: 'env -u GUIDE_MODEL_KEY ' + scripted.webServer[1].command, env: publicEnv }
  ], reporter: 'list'
});
