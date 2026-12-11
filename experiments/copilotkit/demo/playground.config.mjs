import { defineConfig } from '@playwright/test';
import scripted from './playwright.config.mjs';
export default defineConfig({...scripted,testMatch:'playground.spec.mjs',webServer:[{...scripted.webServer[0],command:'node playground-fixture.mjs'},scripted.webServer[1]]});
