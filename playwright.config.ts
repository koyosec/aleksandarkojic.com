import { defineConfig, devices } from '@playwright/test';

// Two copies of the site are tested: "prod" is what visitors get, and "drafts"
// also contains the example posts. Tests run in both unless their title has a
// @prod or @drafts tag.
const DRAFTS = 'http://localhost:4331';
const PROD = 'http://localhost:4332';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  // A missing element fails after 5 seconds instead of the default 30.
  use: { actionTimeout: 5000 },
  projects: [
    { name: 'drafts', grepInvert: /@prod/, use: { ...devices['Desktop Chrome'], baseURL: DRAFTS } },
    { name: 'prod', grepInvert: /@drafts/, use: { ...devices['Desktop Chrome'], baseURL: PROD } },
  ],
  // --ignore-lock: Astro otherwise refuses to run two previews of one project.
  webServer: [
    { command: 'node scripts/with-drafts.mjs preview --port 4331 --ignore-lock', url: DRAFTS },
    { command: 'npm run preview -- --port 4332 --ignore-lock', url: PROD },
  ],
});
