import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { parseHeadersFile } from '../../src/lib/headers';
import { collectProblems, test } from './site-headers';

// X-Robots-Tag only keeps the site out of search results until launch, so the
// page leaves it out. Any other header must be on the page, with a sentence.
const { 'X-Robots-Tag': _, ...securityHeaders } = parseHeadersFile(readFileSync('public/_headers', 'utf8'))['/*'];

test('lists every security header with its real value and what it does', async ({ page }) => {
  await page.goto('/security');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How this site is secured');
  const listed = await page.locator('dl > div').evaluateAll((rows) =>
    rows.map((row) => ({
      name: row.querySelector('dt')!.textContent,
      value: row.querySelector('code')!.textContent,
      sentence: row.querySelector('dd')!.textContent!.trim(),
    })),
  );
  expect(Object.fromEntries(listed.map(({ name, value }) => [name, value]))).toEqual(securityHeaders);
  expect(listed).toHaveLength(7);
  for (const { name, sentence } of listed) expect(sentence, name!).toMatch(/^[A-Z].+\.$/);
});

// Astro drops a line break before a link, and the two words end up joined.
test('has a space on both sides of every link in the text', async ({ page }) => {
  await page.goto('/security');
  const texts = await page.locator('main p:has(a)').allTextContents();
  expect(texts.map((text) => text.trim())).toEqual([
    'You can check everything on this page yourself: in the response headers, in DNS, or in the code on GitHub.',
    'The contact for security reports is in security.txt.',
  ]);
});

test('leads to security.txt, which exists', async ({ page }) => {
  await page.goto('/security');
  const link = page.locator('main a[href="/.well-known/security.txt"]');
  await expect(link).toBeVisible();
  expect((await page.request.get('/.well-known/security.txt')).status()).toBe(200);
});

test('the home page footer leads to the security page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('contentinfo').getByRole('link', { name: 'How this site is secured' }).click();
  await expect(page).toHaveURL('/security');
});

test('an address that does not exist gets the 404 page with a way home', async ({ page }) => {
  const response = await page.goto('/does-not-exist');
  expect(response!.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
  await page.locator('main').getByRole('link', { name: 'Go to the home page' }).click();
  await expect(page).toHaveURL('/');
});

test('the security page causes no console errors or CSP violations', async ({ page }) => {
  const problems = await collectProblems(page);
  await page.goto('/security', { waitUntil: 'networkidle' });
  expect(problems).toEqual([]);
});

test('the 404 page causes no console errors or CSP violations', async ({ page }) => {
  const problems = await collectProblems(page);
  await page.goto('/does-not-exist', { waitUntil: 'networkidle' });
  // The browser itself always reports that the page was a 404. Nothing else may show up.
  expect(problems).toEqual([expect.stringContaining('status of 404')]);
});

for (const width of [320, 375, 1280, 2560]) {
  test(`nothing sticks out at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/security', '/does-not-exist']) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(width);
    }
  });
}
