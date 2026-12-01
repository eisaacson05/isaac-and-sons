// Runs after the sample content from seed/ has been loaded.
import { expect, test } from '@playwright/test';

test.describe('public pages', () => {
  for (const [path, heading] of [
    ['/', 'Custom wood products, built to order for your business.'],
    ['/portfolio', 'Portfolio'],
    ['/about', 'There are no sons.'],
    ['/contact', 'Tell me what you want made.'],
  ]) {
    test(`${path} loads`, async ({ page }) => {
      // Do not wait for third-party resources (placeholder images, Turnstile).
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    });
  }

  test('home shows recent projects and published testimonials', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Recent projects' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sample Project One' })).toBeVisible();
    await expect(page.getByText('Sample Person')).toBeVisible();
    await expect(page.getByText('Sample Hidden')).toHaveCount(0);
  });

  test('unknown pages return 404', async ({ page }) => {
    const response = await page.goto('/no-such-page');
    expect(response?.status()).toBe(404);
  });
});

test.describe('drafts', () => {
  test('are not listed on the portfolio or the home page', async ({ page }) => {
    await page.goto('/portfolio');
    await expect(page.getByRole('link', { name: 'Sample Project One' })).toBeVisible();
    await expect(page.getByText('Sample Draft Project')).toHaveCount(0);
    await page.goto('/');
    await expect(page.getByText('Sample Draft Project')).toHaveCount(0);
  });

  test('have no public page and are not in the sitemap', async ({ page, request }) => {
    const response = await page.goto('/portfolio/sample-draft-project');
    expect(response?.status()).toBe(404);
    const sitemap = await (await request.get('/sitemap.xml')).text();
    expect(sitemap).toContain('/portfolio/sample-project-one');
    expect(sitemap).not.toContain('sample-draft-project');
  });
});

test.describe('project page', () => {
  test('renders the description and falls back to generated alt text', async ({ page }) => {
    await page.goto('/portfolio/sample-project-one');
    await expect(page.locator('.description strong')).toHaveText('fake sample content');
    await expect(page.getByAltText('Sample image with custom alt text')).toBeVisible();
    await expect(page.getByAltText('Sample Project One, image 3 of 4')).toBeVisible();
  });

  test('lightbox opens and responds to the keyboard', async ({ page }) => {
    await page.goto('/portfolio/sample-project-one');
    const dialog = page.locator('dialog.lightbox');
    const count = dialog.locator('.lightbox__count');
    const firstLink = page.locator('a[data-lightbox]').first();

    await expect(dialog).toBeHidden();
    await firstLink.click();
    await expect(dialog).toBeVisible();
    await expect(count).toHaveText('1 / 4');
    await expect(dialog.locator('img')).toHaveAttribute('src', /seed-one-1-1920\.webp$/);

    await page.keyboard.press('ArrowRight');
    await expect(count).toHaveText('2 / 4');
    await expect(dialog.locator('img')).toHaveAttribute('src', /seed-one-2-1920\.webp$/);

    // Left twice wraps around to the last image.
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(count).toHaveText('4 / 4');

    // Focus stays inside the dialog while it is open.
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.closest('dialog') !== null)).toBe(true);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(firstLink).toBeFocused();
  });
});

test.describe('contact form', () => {
  test('validates on the server and keeps what was typed', async ({ page }) => {
    await page.goto('/contact');
    await page.getByLabel('Name').fill('Test Person');
    // Passes the browser's own email check, but not the server's.
    await page.getByLabel('Email').fill('person@nowhere');
    await page.getByLabel('Message').fill('Hello');
    await page.getByRole('button', { name: 'Send message' }).click();

    await expect(page.getByText('Enter a valid email address.')).toBeVisible();
    await expect(page.getByLabel('Name')).toHaveValue('Test Person');
    await expect(page.getByLabel('Message')).toHaveValue('Hello');
  });

  test('rejects empty fields on the server', async ({ request }) => {
    const response = await request.post('/contact', {
      headers: { Origin: 'http://localhost:4322' },
      form: { name: '', email: '', message: '' },
    });
    const html = await response.text();
    expect(html).toContain('Enter your name.');
    expect(html).toContain('Enter a valid email address.');
    expect(html).toContain('Enter a message.');
  });
});
