// Runs against a fresh database with no projects or testimonials.
import { expect, test } from '@playwright/test';

test('portfolio shows the empty state and points to contact', async ({ page }) => {
  await page.goto('/portfolio');
  await expect(page.getByText('The first projects are still on the bench.')).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Get in touch' }).click();
  await expect(page).toHaveURL('/contact');
});

test('home leaves out recent projects and testimonials', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Recent projects' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'What clients say' })).toHaveCount(0);
});
