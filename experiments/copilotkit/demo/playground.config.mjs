import { defineConfig } from '@playwright/test';
import scripted from './playwright.config.mjs';
export default defineConfig({ ...scripted, testMatch: 'playground.spec.mjs', webServer: [
  { ...scripted.webServer[0], env: { GUIDE_DEMO_LIVE: '0', GUIDE_PLAYGROUND_FIXTURE: '1' } },
  scripted.webServer[1]
] });
