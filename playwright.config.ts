import { defineConfig } from '@playwright/test';

// The E2E tests run against `astro dev` on their own port, with their own
// copy of the local D1 and R2 state (.wrangler/e2e), so they never touch the
// data you use in development. `npm run test:e2e` resets that state first.
const port = 4322;
export const persistPath = '.wrangler/e2e';

export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  reporter: 'list',
  use: { baseURL: `http://localhost:${port}` },
  webServer: {
    // --ignore-lock allows this server to run next to a normal `npm run dev`.
    command: `npx astro dev --port ${port} --ignore-lock`,
    url: `http://localhost:${port}`,
    env: { PERSIST_PATH: persistPath },
    reuseExistingServer: false,
  },
  // Order matters: the empty-state tests run on a fresh database, then the
  // sample content is loaded, then everything else runs.
  projects: [
    { name: 'empty', testMatch: 'empty.spec.ts' },
    { name: 'seed', testMatch: 'seed.setup.ts', dependencies: ['empty'] },
    { name: 'seeded', testMatch: /(public|admin)\.spec\.ts/, dependencies: ['seed'] },
  ],
});
