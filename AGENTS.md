# Isaac & Sons Design website

Portfolio and contact site for a one-person design and fabrication business.
The owner (Eric) maintains it himself: prefer readable code, few dependencies,
and the simplest thing that works. README.md is the maintainer's manual; keep
it accurate when behavior, commands, or infrastructure change.

## Architecture

- **Astro 7, server-rendered** (`output: 'server'`) on a **Cloudflare Worker
  with static assets** via `@astrojs/cloudflare`. Every page is rendered from
  D1 on request, so admin changes are live immediately with no rebuild.
- **D1** (`env.DB`) holds projects, image rows, testimonials, settings and
  contact submissions. Schema lives in `migrations/`.
- **R2** (`env.BUCKET`) holds project images, three size variants each, served
  by `src/pages/images/[file].ts` with immutable cache headers.
- **Cloudflare Access** protects `/admin`. The rest of staging is public but
  marked noindex.
  `src/middleware.ts` also validates the Access JWT (`src/lib/access.ts`) for
  every `/admin` page and `/admin/api` request.
- **Contact form**: Turnstile + honeypot, server validation, saved to D1, then
  emailed through the `send_email` binding (`env.EMAIL`). A failed email never
  fails the request.
- Bindings and vars are imported with `import { env } from 'cloudflare:workers'`.

## Layout

| Path | What |
| --- | --- |
| `src/site.config.ts` | Business facts, social links, static page images |
| `src/styles/tokens.css` | All design tokens (colors, type, spacing, radius) |
| `src/styles/global.css`, `admin.css` | Shared styles; component styles live in each `.astro` file |
| `src/pages/` | Public pages, `images/[file].ts`, `sitemap.xml.ts`, `robots.txt.ts` |
| `src/pages/admin/` | Admin pages (plain form posts handled in page frontmatter) |
| `src/pages/admin/api/` | JSON endpoints used by the image manager |
| `src/lib/db.ts` | Every SQL query |
| `src/lib/image-rules.ts` | Upload rules shared by browser and server (pure, unit tested) |
| `src/scripts/` | Browser scripts: `lightbox.ts`, `admin-images.ts` |
| `seed/`, `scripts/seed.mjs` | Fake sample content |
| `scripts/provision.mjs` | Creates Cloudflare resources (idempotent) |
| `tests/unit`, `tests/e2e` | Vitest and Playwright |

## Conventions

- Plain CSS only. Never hardcode a color, font, spacing value or radius in a
  component: add or reuse a token in `tokens.css`.
- No UI framework and no client JS on public pages beyond the lightbox and
  Turnstile.
- Copy is hardcoded in the page files. Use only facts Eric has given; where a
  fact is missing, add a visible `<p class="todo">TODO: ...</p>`.
- Image rules are strict by design: reject with a clear per-file message,
  never crop or fix automatically. Change the rules in `image-rules.ts` only,
  and keep its unit tests in step.
- Drafts must never be visible publicly: public queries go through
  `listPublishedProjects` / `getPublishedProject`.
- New tables or columns need a new numbered file in `migrations/`. Never edit
  an applied migration.
- No secrets, personal email addresses or API tokens in the repo. Secrets are
  Worker secrets; provisioning inputs live in untracked `.provision.env`.
- Every Cloudflare resource is named `isaac-sons-<thing>-<environment>`.
  Do not touch resources without that prefix.
- Plain git only (no GitHub CLI, no GitHub Actions). Deploys run in Cloudflare
  Workers Builds: `main` deploys production, `staging` deploys staging.

## Environments

The top level of `wrangler.jsonc` is **local**; `env.staging` and
`env.production` are selected at **build** time with `CLOUDFLARE_ENV`.
The local admin bypass needs `ADMIN_AUTH_BYPASS=true` in `.dev.vars` and only
works under `astro dev` (`import.meta.env.DEV`); builds do not contain it.

## Commands

```sh
npm run dev            # local server at http://localhost:4321 (workerd, local D1 + R2)
npm run migrate        # apply migrations to the local D1
npm run seed           # load fake sample content locally (seed staging: node scripts/seed.mjs staging)
npm test               # Vitest unit tests
npm run test:e2e       # Playwright smoke tests (own port and own local state)
npm run check          # type check
npm run deploy:staging # test, build for staging, migrate remote D1, deploy
```

Astro 7 runs `astro dev` in the background when it detects an AI agent: use
`npx astro dev stop`, `status` and `logs` to manage it.
