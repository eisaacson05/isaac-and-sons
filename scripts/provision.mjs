// Creates the Cloudflare resources for one environment. Safe to re-run:
// every step first checks whether its resource already exists.
//
//   node scripts/provision.mjs staging            create resources, print config values
//   node scripts/provision.mjs staging secrets    set the Worker's secrets (after the first deploy)
//   (same for production)
//
// Needs an untracked .provision.env file with an API token; see README,
// "Cloudflare infrastructure". Every call here uses that token (not your
// `wrangler login`). Nothing secret is ever printed.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DOMAIN = 'isaacandsonsdesign.com';
const HELLO_ADDRESS = `hello@${DOMAIN}`;

const [env, step] = process.argv.slice(2);
if (!['staging', 'production'].includes(env) || ![undefined, 'secrets'].includes(step)) {
  console.error('Usage: node scripts/provision.mjs <staging|production> [secrets]');
  process.exit(1);
}

// ---- Settings from .provision.env (untracked) ----
const settings = Object.fromEntries(
  readFileSync('.provision.env', 'utf8')
    .split('\n')
    .filter((line) => line.includes('=') && !line.startsWith('#'))
    .map((line) => [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1).trim()]),
);
const { CLOUDFLARE_ACCOUNT_ID: accountId, OWNER_EMAIL: ownerEmail, CLOUDFLARE_API_TOKEN: apiToken } = settings;
if (!accountId || !ownerEmail || !apiToken) {
  console.error('.provision.env must set CLOUDFLARE_ACCOUNT_ID, OWNER_EMAIL and CLOUDFLARE_API_TOKEN.');
  process.exit(1);
}

const names = {
  worker: `isaac-sons-site-${env}`,
  database: `isaac-sons-db-${env}`,
  bucket: `isaac-sons-images-${env}`,
  turnstile: `isaac-sons-turnstile-${env}`,
  accessApp: `isaac-sons-access-${env}`,
  accessPolicy: `isaac-sons-allow-owner-${env}`,
  emailRule: 'isaac-sons-hello-forward',
};
const hostname = env === 'production' ? DOMAIN : `staging.${DOMAIN}`;
// Staging: the whole site is behind Access. Production: only /admin.
const accessDomain = env === 'production' ? `${DOMAIN}/admin` : hostname;

/** Run wrangler with the token, pinned to the configured account, and return its output. */
function wrangler(...args) {
  return execFileSync('npx', ['wrangler', ...args], {
    encoding: 'utf8',
    env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: accountId, CLOUDFLARE_API_TOKEN: apiToken },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
}

/** Call the Cloudflare API directly, for Access, which wrangler cannot manage. */
async function api(method, path, body) {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}${path}`, {
    method,
    headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const data = await response.json();
  if (!data.success) throw new Error(`${method} ${path}: ${JSON.stringify(data.errors)}`);
  return data.result;
}

const log = (resource, state, detail = '') => console.log(`${state.padEnd(8)} ${resource} ${detail}`);

// ---- Steps ----

async function database() {
  const find = () => JSON.parse(wrangler('d1', 'list', '--json')).find((db) => db.name === names.database);
  let db = find();
  if (!db) {
    wrangler('d1', 'create', names.database);
    db = find();
    log(names.database, 'created', db.uuid);
  } else log(names.database, 'exists', db.uuid);
  return db.uuid;
}

async function bucket() {
  if (wrangler('r2', 'bucket', 'list').includes(names.bucket)) return log(names.bucket, 'exists');
  wrangler('r2', 'bucket', 'create', names.bucket);
  log(names.bucket, 'created');
}

async function turnstile() {
  const find = () =>
    JSON.parse(wrangler('turnstile', 'widget', 'list', '--json')).find((w) => w.name === names.turnstile);
  let widget = find();
  if (!widget) {
    wrangler('turnstile', 'widget', 'create', names.turnstile, '--domain', hostname, '--mode', 'managed', '--json');
    widget = find();
    log(names.turnstile, 'created', widget.sitekey);
  } else log(names.turnstile, 'exists', widget.sitekey);
  return widget.sitekey;
}

async function access() {
  const organization = await api('GET', '/access/organizations');
  const apps = await api('GET', '/access/apps');
  let app = apps.find((candidate) => candidate.name === names.accessApp);
  if (!app) {
    app = await api('POST', '/access/apps', {
      type: 'self_hosted',
      name: names.accessApp,
      domain: accessDomain,
      session_duration: '24h',
      policies: [
        { name: names.accessPolicy, decision: 'allow', include: [{ email: { email: ownerEmail } }] },
      ],
    });
    log(names.accessApp, 'created', `${app.id} protecting ${accessDomain}`);
  } else log(names.accessApp, 'exists', `${app.id} protecting ${app.domain}`);
  return { teamDomain: `https://${organization.auth_domain}`, aud: app.aud };
}

/** Email Routing is shared by both environments: hello@ forwards to the owner. */
async function email() {
  if (!wrangler('email', 'routing', 'settings', DOMAIN).match(/enabled:?\s+true/i)) {
    wrangler('email', 'routing', 'enable', DOMAIN);
    log(`Email Routing on ${DOMAIN}`, 'created');
  } else log(`Email Routing on ${DOMAIN}`, 'exists');

  if (!wrangler('email', 'routing', 'addresses', 'list').includes(ownerEmail)) {
    wrangler('email', 'routing', 'addresses', 'create', ownerEmail);
    log('Destination address (owner email)', 'created', '- CHECK YOUR INBOX and click the verification link');
  } else log('Destination address (owner email)', 'exists');

  if (!wrangler('email', 'routing', 'rules', 'list', DOMAIN).includes(HELLO_ADDRESS)) {
    wrangler('email', 'routing', 'rules', 'create', DOMAIN, '--name', names.emailRule,
      '--match-type', 'literal', '--match-field', 'to', '--match-value', HELLO_ADDRESS,
      '--action-type', 'forward', '--action-value', ownerEmail);
    log(`${names.emailRule} (${HELLO_ADDRESS})`, 'created');
  } else log(`${names.emailRule} (${HELLO_ADDRESS})`, 'exists');
}

/** Set the Worker's secrets. The Worker must have been deployed once. */
async function secrets() {
  const widgets = JSON.parse(wrangler('turnstile', 'widget', 'list', '--json'));
  const sitekey = widgets.find((w) => w.name === names.turnstile).sitekey;
  const widget = JSON.parse(wrangler('turnstile', 'widget', 'get', sitekey, '--json'));

  const dir = mkdtempSync(join(tmpdir(), 'provision-'));
  const file = join(dir, 'secrets.json');
  writeFileSync(file, JSON.stringify({ TURNSTILE_SECRET_KEY: widget.secret, CONTACT_TO_EMAIL: ownerEmail }));
  try {
    wrangler('secret', 'bulk', file, '--env', env);
  } finally {
    rmSync(dir, { recursive: true });
  }
  log(`${names.worker} secrets`, 'set', 'TURNSTILE_SECRET_KEY, CONTACT_TO_EMAIL');
}

// ---- Run ----

if (step === 'secrets') {
  await secrets();
} else {
  const databaseId = await database();
  await bucket();
  const sitekey = await turnstile();
  const { teamDomain, aud } = await access();
  await email();

  console.log(`
Put these values in the "${env}" section of wrangler.jsonc:
  d1_databases[0].database_id   ${databaseId}
  vars.TURNSTILE_SITE_KEY       ${sitekey}
  vars.ACCESS_TEAM_DOMAIN       ${teamDomain}
  vars.ACCESS_AUD               ${aud}

Then: npm run deploy:${env} && node scripts/provision.mjs ${env} secrets`);
}
