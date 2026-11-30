// Loads the sample content into the E2E copy of the local state.
import { execFileSync } from 'node:child_process';
import { test as setup } from '@playwright/test';
import { persistPath } from '../../playwright.config';

setup('seed sample content', () => {
  setup.setTimeout(180_000);
  execFileSync('node', ['scripts/seed.mjs'], {
    env: { ...process.env, PERSIST_PATH: persistPath },
    stdio: 'ignore',
  });
});
