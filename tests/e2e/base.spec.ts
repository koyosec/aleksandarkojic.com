import { expect } from '@playwright/test';
import { collectProblems, test } from './site-headers';

// WCAG formula: https://www.w3.org/TR/WCAG21/#dfn-contrast-ratio
function contrast(a: string, b: string): number {
  const [light, dark] = [a, b]
    .map((hex) => {
      const [r, g, blue] = [1, 3, 5]
        .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * blue;
    })
    .sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

test('home page loads with no console errors or CSP violations', async ({ page }) => {
  const problems = await collectProblems(page);
  await page.goto('/', { waitUntil: 'networkidle' });
  expect(problems).toEqual([]);
});

// Without this, a broken harness would make every "no violations" test pass.
test('the test harness really enforces the CSP', async ({ page }) => {
  const problems = await collectProblems(page);
  await page.goto('/');
  await page.evaluate(() => {
    const script = document.createElement('script');
    script.textContent = 'document.title = "hacked"';
    document.body.append(script);
  });
  await expect.poll(() => problems.join('\n')).toContain('CSP violation: script-src');
  await expect(page).not.toHaveTitle('hacked');
});

test('page is marked as English', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('has a description and a canonical address', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /\S/);
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://aleksandarkojic.com/');
});

test('first Tab shows a skip link that moves focus to the content', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skipLink = page.getByRole('link', { name: 'Skip to content' });
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
});

test('text and accent colors are readable on both backgrounds', async ({ page }) => {
  await page.goto('/');
  const [bg, surface, ...foregrounds] = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    return ['--color-bg', '--color-surface', '--color-text', '--color-text-muted', '--color-accent'].map((name) =>
      root.getPropertyValue(name).trim(),
    );
  });
  for (const color of foregrounds) {
    expect(contrast(color, bg), `${color} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    expect(contrast(color, surface), `${color} on ${surface}`).toBeGreaterThanOrEqual(4.5);
  }
});

test('the site fonts load, including the letter ć', async ({ page }) => {
  await page.goto('/');
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((font) => font.status === 'loaded').length;
  });
  // One file has the basic letters, the other has ć.
  expect(loaded).toBeGreaterThanOrEqual(2);
});
