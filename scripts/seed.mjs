// Loads the fake sample content from seed/ into D1 and R2.
//
//   node scripts/seed.mjs            local (default)
//   node scripts/seed.mjs staging    the staging Worker's D1 and R2
//
// Safe to re-run: it replaces the sample rows and leaves everything else.
// Production is refused on purpose; it starts empty.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { projects, seedKey, testimonials, variants } from '../seed/data.mjs';

const target = process.argv[2] ?? 'local';
if (!['local', 'staging'].includes(target)) {
  console.error('Usage: node scripts/seed.mjs [local|staging]');
  process.exit(1);
}

const bucket = `isaac-sons-images-${target}`;
// PERSIST_PATH lets the E2E tests seed their own copy of the local state.
const where =
  target === 'local'
    ? ['--local', ...(process.env.PERSIST_PATH ? ['--persist-to', process.env.PERSIST_PATH] : [])]
    : ['--remote', '--env', target];

const wrangler = (...args) => execFileSync('npx', ['wrangler', ...args], { stdio: 'inherit' });
const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;

// ---- Images to R2 ----
for (const project of projects) {
  for (const image of project.images) {
    for (const { width } of variants) {
      const file = `${seedKey(image.name)}-${width}.webp`;
      wrangler('r2', 'object', 'put', `${bucket}/${file}`, '--file', `seed/images/${file}`,
        '--content-type', 'image/webp', ...where);
    }
  }
}

// ---- Rows to D1 ----
const sql = [
  `DELETE FROM project_images WHERE key LIKE 'seed-%';`,
  `DELETE FROM projects WHERE slug LIKE 'sample-%';`,
  `DELETE FROM testimonials WHERE name LIKE 'Sample %';`,
];
for (const project of projects) {
  sql.push(
    `INSERT INTO projects (title, slug, description, status, created_at) VALUES (${quote(project.title)}, ${quote(project.slug)}, ${quote(project.description)}, ${quote(project.status)}, ${quote(project.created_at)});`,
  );
  project.images.forEach((image, position) => {
    sql.push(
      `INSERT INTO project_images (project_id, key, ext, alt, position, is_cover) VALUES ((SELECT id FROM projects WHERE slug = ${quote(project.slug)}), ${quote(seedKey(image.name))}, 'webp', ${quote(image.alt)}, ${position}, ${position === 0 ? 1 : 0});`,
    );
  });
}
for (const t of testimonials) {
  sql.push(
    `INSERT INTO testimonials (quote, name, company, published) VALUES (${quote(t.quote)}, ${quote(t.name)}, ${quote(t.company)}, ${t.published});`,
  );
}
sql.push(`INSERT OR REPLACE INTO settings (key, value) VALUES ('testimonials_enabled', '1');`);

const sqlFile = join(mkdtempSync(join(tmpdir(), 'seed-')), 'seed.sql');
writeFileSync(sqlFile, sql.join('\n'));
wrangler('d1', 'execute', 'DB', '--file', sqlFile, '--yes', ...where);

console.log(`Seeded ${target}.`);
