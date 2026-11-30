// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

// E2E tests set PERSIST_PATH so they use their own local D1/R2 state.
const persistPath = process.env.PERSIST_PATH;

export default defineConfig({
  output: 'server',
  session: false,
  adapter: cloudflare({
    // Images are served from R2 by our own route; Astro's image service is unused.
    imageService: 'passthrough',
    persistState: persistPath ? { path: persistPath } : true,
  }),
});
