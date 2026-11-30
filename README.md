# Isaac & Sons Design website

The website for isaacandsonsdesign.com: a portfolio, an about page, and a
contact form, with a small admin for projects and testimonials.

It is an [Astro](https://astro.build) site, server-rendered on a Cloudflare
Worker. Data is in Cloudflare D1, images are in R2, the admin is protected by
Cloudflare Access, and the contact form uses Turnstile and Cloudflare's
`send_email` binding. Everything fits in Cloudflare's free tiers.

## Contents

- [Local development](#local-development)
- [Where to change things](#where-to-change-things)
- [Managing content](#managing-content)
- [Image requirements for project uploads](#image-requirements-for-project-uploads)
- [Static placeholder images](#static-placeholder-images)
- [Deployment and migrations](#deployment-and-migrations)
- [Cloudflare infrastructure](#cloudflare-infrastructure)
- [Rebuilding everything in a new account](#rebuilding-everything-in-a-new-account)

## Local development

Local development never touches the Cloudflare account. D1 and R2 are
simulated on disk in `.wrangler/`.

Needs Node 22.23 or newer.

```sh
npm install
cp .dev.vars.example .dev.vars   # turns on the local admin bypass
npm run migrate                  # create the local database tables
npm run seed                     # optional: load fake sample projects and testimonials
npm run dev                      # http://localhost:4321, admin at /admin
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Local server with live reload |
| `npm run migrate` | Apply new files in `migrations/` to the local database |
| `npm run seed` | Load (or reload) the fake sample content from `seed/` |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Browser smoke tests (Playwright). First time: `npx playwright install chromium` |
| `npm run check` | Type check |
| `npm run build` | Production build of the local environment into `dist/` |

Notes:

- To start over with an empty local database and bucket, delete
  `.wrangler/state` and run `npm run migrate` again.
- The E2E tests start their own server on port 4322 with their own data in
  `.wrangler/e2e`, so they do not disturb your development data.
- Locally the contact form uses Cloudflare's public Turnstile test keys, and
  email is not sent: the message is written to a file and its path is logged
  by the dev server.
- The admin bypass (`ADMIN_AUTH_BYPASS=true` in `.dev.vars`) only works under
  `npm run dev`. Staging and production builds do not contain the bypass code.

## Where to change things

| What | Where |
| --- | --- |
| Business name, owner, tagline, email, location, domain, social links | `src/site.config.ts` |
| Static page images (portrait, Minnesota photo, share image) | `staticImages` in `src/site.config.ts` |
| Home page copy | `src/pages/index.astro` |
| About page copy | `src/pages/about.astro` |
| Contact page copy | `src/pages/contact.astro` |
| Portfolio empty state | `src/pages/portfolio/index.astro` |
| Colors, fonts, spacing, radius | `src/styles/tokens.css` (the only place these values are defined) |
| Shared styles (buttons, forms, grids) | `src/styles/global.css` |
| Logo | `src/components/Logo.astro` |
| Image upload rules | `src/lib/image-rules.ts` |
| Database queries | `src/lib/db.ts` |
| Database schema | a new file in `migrations/` |

Copy that still needs a fact from you is marked on the page with a red dashed
`TODO` box. Search for `class="todo"` to find them all. The Instagram link is
hidden until you add its URL in `src/site.config.ts`.

## Managing content

The admin is at `/admin` (desktop only). On production and staging, Cloudflare
Access asks you to sign in with your email address first.

### Projects

- **Add:** Admin > Projects > type a title > **Create draft**. The slug (the
  page address) is generated from the title.
- **Edit:** click the project. Change the title, slug, or description
  (Markdown), then **Save**.
- **Images:** on the project page, choose files under **Add images**. Each
  file is checked and resized in your browser, then uploaded. Rejected files
  are listed with the reason. Then:
  - drag images to reorder them,
  - pick the **Cover** (the first image you upload is the cover until you
    choose another),
  - type optional alt text (without it, the site uses
    "Project title, image 3 of 7"),
  - **Delete** an image.

  Image changes save immediately; there is no Save button for them.
- **Publish:** set Status to **Published** and **Save**. A project needs at
  least one image and a cover to be published. Published projects appear on
  the Portfolio page, newest first by creation date, and the three newest
  appear on the home page.
- **Unpublish:** set Status back to **Draft**. Drafts are never visible on the
  public site. Deleting a published project's last image also returns it to
  draft.
- **Delete:** **Delete project** at the bottom of the project page. This also
  deletes the project's images from R2. It cannot be undone.

### Testimonials

Admin > Testimonials.

- **Add:** fill in the quote, name, and optional company, tick **Published**
  if it should show, and **Add testimonial**.
- **Edit / delete:** each existing testimonial has its own **Save** and
  **Delete** buttons.
- **Section switch:** the button at the top turns the whole home page section
  on or off. The section shows only when the switch is on **and** at least one
  testimonial is published. Production starts with it off.

### Contact submissions

Admin > Contact submissions is a read-only list of every message sent through
the contact form, with whether the notification email was sent. It is the
backup if an email goes missing.

## Image requirements for project uploads

Uploads are strict on purpose. Files that break a rule are rejected with a
message; nothing is cropped or fixed automatically.

| Rule | Requirement |
| --- | --- |
| Format | JPEG, PNG, or WebP |
| Shape | Landscape 4:3 (about 1% tolerance) |
| Minimum size | 1920 × 1440 pixels |
| Maximum file size | 25 MB per file |
| Images per project | 20 |

**iPhone:** set **Settings > Camera > Formats > Most Compatible** so the
camera saves JPEG instead of HEIC. HEIC files are rejected. The default iPhone
photo shape is already 4:3; hold the phone sideways (landscape).

What happens to an accepted file, in your browser, before upload:

- EXIF rotation is applied, then the image is resized to 480, 960, and 1920
  pixels wide.
- Each size is encoded as WebP (JPEG if the browser cannot encode WebP). The
  1920 version aims for under 500 KB.
- Re-encoding removes all metadata, including GPS coordinates. The original
  file never leaves your computer.

The server does not trust the browser. It re-checks each resized file's type
(by its bytes), dimensions, and aspect ratio, rejects anything over 1 MB, and
rejects any file that still contains EXIF or XMP metadata.

## Static placeholder images

These three images are part of the site itself, not admin uploads. Until you
replace them they load from placehold.co and show their own ratio and size.

| Image | Used on | Path after replacing | Aspect ratio | Minimum dimensions |
| --- | --- | --- | --- | --- |
| Portrait of Eric | About page | `public/photos/portrait.jpg` | 4:5 | 1200 × 1500 |
| Minnesota photo | Home page, "Minnesota" section | `public/photos/minnesota.jpg` | 16:9 | 1920 × 1080 |
| Default share image (Open Graph / Twitter) | Link previews for every page except project pages | `public/photos/social.jpg` | 1.91:1 | 1200 × 630 |

To replace one:

```sh
brew install imagemagick          # once
scripts/prepare-photo.sh portrait ~/Desktop/my-photo.jpg
```

The script resizes and center-crops the photo to the exact dimensions, strips
all metadata (including GPS), and writes `public/photos/<name>.jpg`. It
refuses photos that are too small. Use `portrait`, `minnesota`, or `social` as
the first argument.

Then, in `src/site.config.ts`, change that image's `src` to the new path, for
example `src: '/photos/portrait.jpg'`, update its `alt` text, and commit both
files.

## Deployment and migrations

There are three environments. Staging and production each have their own
Worker, database, and bucket.

| | Local | Staging | Production |
| --- | --- | --- | --- |
| URL | http://localhost:4321 | https://staging.isaacandsonsdesign.com | https://isaacandsonsdesign.com |
| Git branch | any | `staging` | `main` |
| Access | bypass in `.dev.vars` | whole site | `/admin` only |
| Search engines | blocked | blocked (`noindex`, robots.txt) | allowed |

`wrangler.jsonc` holds all three: the top level is local, and `env.staging`
and `env.production` are chosen at **build** time by the `CLOUDFLARE_ENV`
variable.

### Normal workflow

1. Work locally. Run `npm test` and `npm run test:e2e`.
2. Push to the `staging` branch. Cloudflare builds and deploys staging.
3. Check https://staging.isaacandsonsdesign.com.
4. Merge `staging` into `main` and push. Cloudflare builds and deploys
   production.

```sh
git checkout staging && git merge main && git push   # deploy staging
git checkout main && git merge staging && git push   # deploy production
```

Each deploy runs the unit tests and the type check first. If either fails,
nothing is deployed and no migration runs. Playwright tests are not part of
the deploy; run them locally.

### Git integration settings (Cloudflare Workers Builds)

Set once per Worker, in the Cloudflare dashboard: **Compute > Workers & Pages >
(the Worker) > Settings > Builds > Connect**.

| Setting | Staging Worker (`isaac-sons-site-staging`) | Production Worker (`isaac-sons-site-production`) |
| --- | --- | --- |
| Git repository | `eisaacson05/isaac-and-sons` | `eisaacson05/isaac-and-sons` |
| Git branch | `staging` | `main` |
| Build command | `npm run ci:build` | `npm run ci:build` |
| Deploy command | `npm run ci:deploy` | `npm run ci:deploy` |
| Builds for non-production branches | off | off |
| Root directory | `/` | `/` |
| Build variable `CLOUDFLARE_ENV` | `staging` | `production` |
| API token | `isaac-sons-builds` (see below) | `isaac-sons-builds` |

The API token Workers Builds creates by default cannot run D1 migrations.
Create your own instead (**My Profile > API Tokens > Create Token > Custom
token**), name it `isaac-sons-builds`, and give it:

- Account > **Workers Scripts** > Edit
- Account > **D1** > Edit
- Account > **Workers R2 Storage** > Edit
- Account > **Account Settings** > Read
- Zone > **Workers Routes** > Edit (zone: isaacandsonsdesign.com)
- User > **User Details** > Read
- User > **Memberships** > Read

What the two commands do:

- `npm run ci:build`: `npm test`, then `npm run check`, then `astro build`
  for the environment named by `CLOUDFLARE_ENV`.
- `npm run ci:deploy`: `wrangler d1 migrations apply DB --remote`, then
  `wrangler deploy`.

### Migrations

Schema changes are numbered SQL files in `migrations/`. Never edit a file
that has been applied; add a new one.

| Environment | How migrations are applied |
| --- | --- |
| Local | `npm run migrate` |
| Staging | Automatically, before each deploy from the `staging` branch |
| Production | Automatically, before each deploy from the `main` branch |

Wrangler records applied migrations in a `d1_migrations` table in each
database and only runs new files. Because migrations run before the new code
goes live, write them so the old code keeps working (add columns and tables;
do not rename or drop in the same deploy).

### Deploying by hand

With `wrangler login` done, this does the same as a git deploy:

```sh
npm run deploy:staging
npm run deploy:production
```

## Cloudflare infrastructure

Everything below lives in one Cloudflare account. Every named resource starts
with `isaac-sons-` and ends with its environment.

<!-- INFRASTRUCTURE:START -->
_Resource IDs are filled in after provisioning._
<!-- INFRASTRUCTURE:END -->

## Rebuilding everything in a new account

_Written once staging and production provisioning has been run and verified._
