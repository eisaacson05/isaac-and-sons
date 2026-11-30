// Runs after the sample content from seed/ has been loaded.
// The admin is reachable because .dev.vars sets ADMIN_AUTH_BYPASS=true.
import { expect, test } from '@playwright/test';
import { hasMetadata, readImageSize } from '../../src/lib/image-rules';

const fixture = (name: string) => `tests/fixtures/${name}`;

test('admin shows a desktop-only message on a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 800 });
  await page.goto('/admin');
  await expect(page.getByText('The admin is desktop only.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Projects' })).toBeHidden();

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByText('The admin is desktop only.')).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();
});

test('create, upload, publish and delete a project', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  page.on('dialog', (dialog) => dialog.accept());

  // Create a draft.
  await page.goto('/admin');
  await page.getByLabel('New project title').fill('E2E Upload Test');
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page.getByLabel('Slug')).toHaveValue('e2e-upload-test');

  // A project without images cannot be published.
  await page.getByLabel('Status').selectOption('published');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Add at least one image and choose a cover before publishing.')).toBeVisible();

  // Upload one good file and four bad ones. Each gets its own message.
  await page.getByLabel('Add images').setInputFiles([
    fixture('rotated-with-gps.jpg'),
    fixture('too-small.png'),
    fixture('not-4x3.webp'),
    fixture('portrait.jpg'),
    fixture('not-an-image.jpg'),
  ]);
  const log = page.locator('#upload-log');
  await expect(log.getByText('rotated-with-gps.jpg: uploaded.')).toBeVisible();
  await expect(log.getByText('too-small.png: rejected. Image is 1600 × 1200. The minimum is 1920 × 1440.')).toBeVisible();
  await expect(log.getByText('not-4x3.webp: rejected. Image is 1920 × 1080, which is not 4:3.')).toBeVisible();
  await expect(log.getByText('portrait.jpg: rejected. Image is 1440 × 1920 (portrait).')).toBeVisible();
  await expect(log.getByText('not-an-image.jpg: rejected. Not a JPEG, PNG, or WebP file.')).toBeVisible();
  await expect(page.locator('#image-list li')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Images (1 of 20)' })).toBeVisible();

  // The stored file was rotated upright, resized, and has no EXIF (so no GPS).
  const thumbnail = await page.locator('#image-list img').getAttribute('src');
  const largeUrl = thumbnail!.replace('-480.', '-1920.');
  const stored = await request.get(largeUrl);
  expect(stored.headers()['cache-control']).toContain('immutable');
  const bytes = new Uint8Array(await stored.body());
  expect(readImageSize(bytes)).toEqual({ width: 1920, height: 1440 });
  expect(hasMetadata(bytes)).toBe(false);
  expect(Buffer.from(bytes).includes('Exif')).toBe(false);
  expect(bytes.length).toBeLessThan(500 * 1024);

  // Publish, and see it on the public site.
  await page.getByLabel('Status').selectOption('published');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await page.goto('/portfolio');
  await page.getByRole('link', { name: 'E2E Upload Test' }).click();
  await expect(page.getByAltText('E2E Upload Test, image 1 of 1')).toBeVisible();

  // Delete the project. Its page and its files go away.
  await page.goto('/admin');
  await page.getByRole('link', { name: 'E2E Upload Test' }).click();
  await page.getByRole('button', { name: 'Delete project' }).click();
  await expect(page).toHaveURL('/admin');
  expect((await request.get('/portfolio/e2e-upload-test')).status()).toBe(404);
  expect((await request.get(largeUrl)).status()).toBe(404);
});

test('the server rejects uploads the browser would never send', async ({ request }) => {
  const upload = (file: string) =>
    request.post('/admin/api/projects/1/images', {
      headers: { Origin: 'http://localhost:4322' },
      multipart: {
        v480: { name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(file) },
        v960: { name: 'b.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(file) },
        v1920: { name: 'c.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(file) },
      },
    });
  const response = await upload('not really an image');
  expect(response.status()).toBe(400);
  expect((await response.json()).error).toContain('not a WebP or JPEG');
});
