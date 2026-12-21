import { readdirSync, readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { collectProblems, test } from './site-headers';

const EXAMPLE = '/writeups/example-box';
const PHONE = { width: 375, height: 800 };
const FOLDER = 'src/content/writeups';
const PUBLISHED = readdirSync(FOLDER)
  .filter((file) => file.endsWith('.md'))
  .map((file) => ({ path: `/writeups/${file.slice(0, -3)}`, text: readFileSync(`${FOLDER}/${file}`, 'utf8') }))
  .filter(({ text }) => !/^draft:\s*true/m.test(text));
const EMPTY_MESSAGE = 'Writeups for retired Hack The Box machines will appear here.';

test('writeup shows its title and details @drafts', async ({ page }) => {
  await page.goto(EXAMPLE);
  await expect(page.locator('h1')).toHaveText('Example Box');
  const details = page.locator('header.post-header');
  for (const text of ['Easy', 'Linux', '10 January 2026', 'Example technique', 'Another technique']) {
    await expect(details.getByText(text, { exact: true })).toBeVisible();
  }
});

test('table of contents links to every h2 @drafts', async ({ page }) => {
  await page.goto(EXAMPLE);
  const toc = page.getByRole('navigation', { name: 'On this page' });
  for (const [slug, text] of [
    ['enumeration', 'Enumeration'],
    ['foothold', 'Foothold'],
    ['privilege-escalation', 'Privilege escalation'],
  ]) {
    await expect(toc.getByRole('link', { name: text, exact: true })).toHaveAttribute('href', `#${slug}`);
    await expect(page.locator(`h2#${slug}`)).toHaveCount(1);
  }
  await expect(toc.locator('.toc-list > li')).toHaveCount(3);
});

test('code is highlighted with classes, never style attributes @drafts', async ({ page }) => {
  await page.goto(EXAMPLE);
  expect(await page.locator('pre .token').count()).toBeGreaterThan(0);
  await expect(page.locator('[style]')).toHaveCount(0);
});

test('copy button copies the exact code and says so for a moment @drafts', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(EXAMPLE);
  const button = page.getByRole('button', { name: 'Copy' }).first();
  await button.click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  // Windows turns \n into \r\n on the clipboard.
  const copied = (await page.evaluate(() => navigator.clipboard.readText())).replaceAll('\r\n', '\n');
  expect(copied.trimEnd()).toBe('nmap -sC -sV -oN scan.txt TARGET_IP');
  await expect(page.getByRole('button', { name: 'Copied' })).toHaveCount(0, { timeout: 4000 });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the code is there and there is no dead copy button @drafts', async ({ page }) => {
    await page.goto(EXAMPLE);
    await expect(page.locator('.prose pre').first()).toBeVisible();
    await expect(page.getByRole('button')).toHaveCount(0);
  });
});

test('on a phone only the long code scrolls sideways, not the page @drafts', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto(EXAMPLE);
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(pageWidth).toBeLessThanOrEqual(PHONE.width);
  const longBlock = page.locator('pre', { hasText: 'ffuf' });
  expect(await longBlock.evaluate((pre) => pre.scrollWidth > pre.clientWidth)).toBe(true);
  expect(await longBlock.evaluate((pre) => getComputedStyle(pre).overflowX)).toBe('auto');
});

test('table of contents sits beside the text on a desktop @drafts', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(EXAMPLE);
  const toc = await page.getByRole('navigation', { name: 'On this page' }).boundingBox();
  const text = await page.locator('.prose').boundingBox();
  if (!toc || !text) throw new Error('the table of contents or the text is not visible');
  expect(toc.x).toBeGreaterThanOrEqual(text.x + text.width);
  expect(toc.y).toBeLessThan(800);
});

test('table of contents is not a side column on a phone @drafts', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto(EXAMPLE);
  await expect(page.locator('h1')).toHaveText('Example Box');
  await expect(page.getByRole('navigation', { name: 'On this page' })).toBeHidden();
});

test('lines of text are 65 to 75 characters long @drafts', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(EXAMPLE);
  // Measures real words, because the CSS unit "ch" is the width of a wide "0".
  const characters = await page
    .locator('.prose > p')
    .first()
    .evaluate((paragraph) => {
      const sample = 'Most of the time the way in is something small that nobody checked twice.';
      const ruler = document.createElement('span');
      ruler.style.whiteSpace = 'nowrap';
      ruler.textContent = sample;
      const lineWidth = paragraph.getBoundingClientRect().width;
      paragraph.append(ruler);
      return lineWidth / (ruler.getBoundingClientRect().width / sample.length);
    });
  expect(characters).toBeGreaterThanOrEqual(65);
  expect(characters).toBeLessThanOrEqual(75);
});

test('writeup list shows the example with its details @drafts', async ({ page }) => {
  await page.goto('/writeups');
  const item = page.getByRole('listitem').filter({ hasText: 'Example Box' });
  await expect(item.getByRole('link')).toHaveAttribute('href', EXAMPLE);
  for (const text of ['Easy', 'Linux', 'Retired 10 January 2026']) await expect(item).toContainText(text);
  await expect(page.getByText(EMPTY_MESSAGE)).toHaveCount(0);
});

test('the top bar has the same order as the home page', async ({ page }) => {
  await page.goto('/writeups');
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText(['Homelab', 'Writeups']);
});

test('writeup list shows every published writeup, or one plain sentence @prod', async ({ page }) => {
  await page.goto('/writeups');
  if (PUBLISHED.length === 0) {
    await expect(page.locator('main p')).toHaveText([EMPTY_MESSAGE]);
    await expect(page.locator('main li')).toHaveCount(0);
  } else {
    await expect(page.locator('main li')).toHaveCount(PUBLISHED.length);
    await expect(page.getByText(EMPTY_MESSAGE)).toHaveCount(0);
  }
});

test('drafts have no page on the real site @prod', async ({ page }) => {
  const response = await page.goto(EXAMPLE);
  expect(response?.status()).toBe(404);
});

for (const path of ['/writeups', EXAMPLE]) {
  test(`${path} has no console errors or CSP violations @drafts`, async ({ page }) => {
    const problems = await collectProblems(page);
    const response = await page.goto(path, { waitUntil: 'networkidle' });
    expect(response?.status()).toBe(200);
    expect(problems).toEqual([]);
  });
}

for (const { path, text } of PUBLISHED) {
  test(`${path} is linked from the list and works on a phone and a desktop @prod`, async ({ page }) => {
    const problems = await collectProblems(page);
    await page.goto('/writeups');
    await page.locator(`main li a[href="${path}"]`).click();
    await expect(page).toHaveURL(path);
    await expect(page.locator('h1')).toHaveText(text.match(/^title: (.+?)\r?$/m)![1]);
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      // Everything in the text starts at the same left edge.
      const edges = await page
        .locator('.prose > *')
        .evaluateAll((parts) => parts.map((part) => [part.tagName, part.getBoundingClientRect().left] as const));
      expect(edges.filter(([, left]) => left !== edges[0][1])).toEqual([]);
    }
    await page.waitForLoadState('networkidle');
    expect(problems).toEqual([]);
  });
}
