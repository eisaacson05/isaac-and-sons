# Isaac & Sons Design website

The website for isaacandsonsdesign.com: a portfolio, an about page, and a
contact form, with a small admin for projects and testimonials.

It is an [Astro](https://astro.build) site, server-rendered on a Cloudflare
Worker. Data is in Cloudflare D1, images are in R2, the admin is protected by
Cloudflare Access, and the contact form uses Turnstile and Cloudflare's
`send_email` binding. Everything fits in Cloudflare's free tiers. The
`hello@` mailbox is a Google Workspace account (paid, separate from Cloudflare).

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
| Access | bypass in `.dev.vars` | `/admin` only | `/admin` only |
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

### Resources per environment

| Resource | What it is for | Staging | Production | Created by |
| --- | --- | --- | --- | --- |
| Worker | Runs the site | `isaac-sons-site-staging` | `isaac-sons-site-production` | `wrangler deploy` (via `npm run deploy:<env>`) |
| Custom domain (and its DNS record) | Public address of the Worker | `staging.isaacandsonsdesign.com` | `isaacandsonsdesign.com`, `www.isaacandsonsdesign.com` | `wrangler deploy`, from `routes` in `wrangler.jsonc` |
| D1 database | Projects, image rows, testimonials, settings, contact submissions | `isaac-sons-db-staging` (ID `2f8b923e-c836-4548-bf27-f47365ac0c01`) | `isaac-sons-db-production` (not created yet) | `wrangler d1 create <name>` |
| R2 bucket | Project image files | `isaac-sons-images-staging` | `isaac-sons-images-production` (not created yet) | `wrangler r2 bucket create <name>` |
| Turnstile widget | Spam check on the contact form | `isaac-sons-turnstile-staging` (site key `0x4AAAAAAGaIBVc44Ras1FRm`) | `isaac-sons-turnstile-production` (not created yet) | `wrangler turnstile widget create <name> --domain <hostname> --mode managed` |
| Access application | Sign-in wall in front of `/admin` (the rest of the site is public) | `isaac-sons-access-staging` (ID `a45bf93b-4807-457a-8466-90129d5eaf29`, AUD `4f0b7f36…9512`, full value in `wrangler.jsonc`) | `isaac-sons-access-production` (not created yet) | API: `POST /accounts/{account_id}/access/apps` with `type: self_hosted`, `session_duration: 24h` |
| Access policy | Allows only the owner's email address | `isaac-sons-allow-owner-staging` (ID `85b38790-6321-4714-8c1a-3b6db56d907a`) | `isaac-sons-allow-owner-production` (not created yet) | Inline in the same API call: `decision: allow`, `include: [{ email }]` |
| Worker secret `TURNSTILE_SECRET_KEY` | Verifies Turnstile tokens on the server | set | not set yet | `wrangler secret bulk`, value read from the widget |
| Worker secret `CONTACT_TO_EMAIL` | Where contact form emails go (`hello@isaacandsonsdesign.com`) | set | not set yet | `wrangler secret bulk`, value fixed in the script |

All of the "Created by" commands except `wrangler deploy` are run by
`node scripts/provision.mjs <staging|production>`, which checks for each
resource by name first and is safe to re-run.

### Shared by both environments

| Resource | What it is for | Details | Created by |
| --- | --- | --- | --- |
| Google Workspace mailbox | The `hello@isaacandsonsdesign.com` inbox: receives mail for the domain and sends replies | One user, `hello@`. DNS: `MX` to `smtp.google.com`, SPF `TXT` including `_spf.google.com`, DKIM `TXT` at `google._domainkey` | Manual (Google Workspace sign-up and Admin console) |
| Email Sending on the zone | Lets the Worker send from the domain | Onboarded on `isaacandsonsdesign.com`. Cloudflare added `MX`, SPF and DKIM records on `cf-bounce`, and a `_dmarc` record (`p=reject`) | Manual: **Compute > Email Service > Email Sending > Onboard Domain** |
| Destination address | The verified address the Worker may send to | `hello@isaacandsonsdesign.com` | `wrangler email routing addresses create hello@isaacandsonsdesign.com`, then click the link in the verification email (it arrives in the `hello@` inbox) |
| `send_email` binding (`EMAIL`) | Sends contact form notifications from `website@isaacandsonsdesign.com` (a sender name only, not a mailbox) | Declared in `wrangler.jsonc`. On the free plan it can send only to verified destination addresses, which is all this site needs | `wrangler deploy` |
| Zero Trust organization | Hosts the Access sign-in page | Team domain `rough-queen-d464.cloudflareaccess.com`, login method "Cloudflare". Both existed before the project | Manual (Zero Trust onboarding) |

Cloudflare Email Routing is no longer used: mail for the domain goes to
Google. A leftover `cf2024-1._domainkey` record from it is harmless.

### Where the settings live

- **`wrangler.jsonc`**: everything that is not secret: Worker names, domains,
  database IDs, bucket names, Turnstile site keys, the Access team domain and
  AUD values.
- **Worker secrets**: `TURNSTILE_SECRET_KEY` and `CONTACT_TO_EMAIL`.
- **`.provision.env`** (untracked, only on your computer): the account ID,
  your personal email, and the provisioning API token.

### Manual steps that were done by hand

1. Registered `isaacandsonsdesign.com` at Cloudflare.
2. Enabled R2 on the account.
3. Completed Zero Trust onboarding.
4. Created the provisioning API token and filled in `.provision.env`.
5. Signed up for Google Workspace with the `hello@` user and added its DNS
   records (verification `TXT`, `MX`, SPF, DKIM).
6. Onboarded the domain for Cloudflare Email Sending.
7. Created the empty GitHub repository.
8. Connected the repository to each Worker (see
   [Git integration settings](#git-integration-settings-cloudflare-workers-builds)).


## Rebuilding everything in a new account

1. **Account prerequisites (dashboard, by hand):**
   - Add the domain to the Cloudflare account and wait for it to be active.
   - Enable R2 (**Storage & databases > R2**; the free tier is enough).
   - Set up the `hello@` mailbox in Google Workspace and onboard the domain
     under **Compute > Email Service > Email Sending**.
   - Complete Zero Trust onboarding (**Zero Trust**, choose a team name and
     the free plan) and make sure at least one login method exists under
     **Settings > Authentication**.
2. **Create the provisioning API token:** **My Profile > API Tokens > Create
   Token**, starting from scratch. The provisioning script needs:
   - Account: **D1** Edit, **Workers R2 Storage** Edit, **Turnstile** Edit,
     **Workers Scripts** Edit, **Email Routing Addresses** Edit,
     **Access: Apps and Policies** Edit,
     **Access: Organizations, Identity Providers, and Groups** Read
   - Zone (the site's domain): **Zone** Read, **DNS** Edit

   This list comes from Cloudflare's permission reference. Provisioning was
   actually run with a broader token, so the exact minimum is not tested.
3. **Settings file:** `cp .provision.env.example .provision.env` and fill in
   the account ID (`npx wrangler whoami`), your personal email, and the token.
4. **Log in for deploys:** `npx wrangler login`.
5. **Staging:**
   ```sh
   node scripts/provision.mjs staging           # creates resources, prints four values
   # paste the four values into the "staging" section of wrangler.jsonc
   npm run deploy:staging                       # tests, build, migrations, deploy
   node scripts/provision.mjs staging secrets   # sets the two Worker secrets
   node scripts/seed.mjs staging                # optional: fake sample content
   ```
   If the script reports that it created the destination address, click the
   link in the verification email Cloudflare sends to the `hello@` inbox.
6. **Production:** the same three commands with `production` (do not seed).
7. **Connect the repository** to both Workers, as described under
   [Git integration settings](#git-integration-settings-cloudflare-workers-builds).

If the domain changes, update it in `src/site.config.ts`, in the `routes` in
`wrangler.jsonc`, and in `DOMAIN` at the top of `scripts/provision.mjs`.
