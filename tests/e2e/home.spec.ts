import { existsSync } from 'node:fs';
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { homelab } from '../../src/data/homelab';
import { collectProblems, test } from './site-headers';

const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 375, height: 800 };
const TAGLINE =
  "I'm the kind of person who doesn't stop until it's right — which is exactly why I like finding where others stopped too early.";
const ROLE = 'Software engineering student focused on security';
const ABOUT =
  "I'm a fourth-year software engineering student in Belgrade, looking for a cybersecurity internship, preferably in penetration testing. I practise on Hack The Box and write up retired machines, and at home I run my own server and network, where I write down what broke and why.";
const EMAIL = 'contact@aleksandarkojic.com';
const CV = '/cv/Aleksandar-Kojic-CV.pdf';

const mini = (page: Page) => page.locator('a[href="/homelab"]').filter({ has: page.locator('svg') });
const navLink = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true });
const colorOf = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.createElement('i');
    document.body.append(probe);
    probe.style.setProperty('color', `var(${name})`);
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
  }, token);

test('says who this is', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Aleksandar Kojić');
  await expect(page.getByText(TAGLINE, { exact: true })).toBeVisible();
  await expect(page.locator('#about p')).toHaveText(ABOUT);
});

test('has a small muted line between the name and the tagline', async ({ page }) => {
  await page.goto('/');
  const role = page.locator('h1 + p');
  await expect(role).toHaveText(ROLE);
  await expect(role).toHaveCSS('color', await colorOf(page, '--color-text-muted'));
  const tagline = page.locator('h1 + p + p');
  await expect(tagline).toHaveText(TAGLINE);
  const size = (text: typeof role) => text.evaluate((p) => parseFloat(getComputedStyle(p).fontSize));
  expect(await size(role)).toBeLessThan(await size(tagline));
});

test('links to GitHub, LinkedIn and email', async ({ page }) => {
  await page.goto('/');
  for (const [name, href] of [
    ['GitHub', 'https://github.com/koyosec'],
    ['LinkedIn', 'https://www.linkedin.com/in/aleksandar-kojic-6062a5160/'],
  ]) {
    const link = page.getByRole('link', { name });
    await expect(link).toHaveAttribute('href', href);
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  }
  await expect(page.locator(`a[href="mailto:${EMAIL}"]`)).toHaveText(EMAIL);
});

test('a button next to the email copies the address and says so for a moment', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  const email = page.locator(`a[href="mailto:${EMAIL}"]`);
  const button = page.getByRole('button', { name: 'Copy' });
  await expect(button).toHaveAccessibleDescription(EMAIL);
  const [link, copy] = [(await email.boundingBox())!, (await button.boundingBox())!];
  expect(copy.x).toBeGreaterThanOrEqual(link.x + link.width);
  expect(copy.y).toBe(link.y);

  await button.click();
  const copied = page.getByRole('button', { name: 'Copied' });
  await expect(copied).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(EMAIL);
  // The longer word must not push anything around.
  expect(await copied.boundingBox()).toEqual(copy);
  await expect(copied).toHaveCount(0, { timeout: 4000 });
  await expect(button).toBeVisible();
});

test('the navigation leads to the three main pages and marks this one', async ({ page }) => {
  await page.goto('/');
  const accent = await colorOf(page, '--color-accent');
  const stops = await page
    .getByRole('navigation')
    .getByRole('link')
    .evaluateAll((links) =>
      links.map((link) => ({
        name: link.textContent,
        href: link.getAttribute('href'),
        current: link.getAttribute('aria-current'),
        square: getComputedStyle(link, '::before').backgroundColor,
      })),
    );
  const empty = await colorOf(page, '--color-bg');
  expect(stops).toEqual([
    { name: 'Home', href: '/', current: 'page', square: accent },
    { name: 'Homelab', href: '/homelab', current: null, square: empty },
    { name: 'Writeups', href: '/writeups', current: null, square: empty },
  ]);
});

test('links to the CV only when the file is there', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator(`a[href="${CV}"]`)).toHaveCount(existsSync(`public${CV}`) ? 1 : 0);
});

test('no link on the page leads nowhere', async ({ page }) => {
  await page.goto('/');
  const hrefs = await page.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href')!));
  for (const href of hrefs.filter((href) => href.startsWith('#'))) await expect(page.locator(href)).toHaveCount(1);
  for (const href of hrefs.filter((href) => href.startsWith('/'))) {
    expect((await page.request.get(href)).status(), href).toBe(200);
  }
});

test.describe('on a desktop', () => {
  test.use({ viewport: DESKTOP });

  test('the left column stays while the right one scrolls', async ({ page }) => {
    await page.goto('/');
    const heading = page.getByRole('heading', { level: 1 });
    const main = page.locator('main');
    const [before, mainBefore] = [(await heading.boundingBox())!, (await main.boundingBox())!];
    expect(mainBefore.x).toBeGreaterThan(before.x + before.width);
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    expect((await main.boundingBox())!.y).toBeLessThan(mainBefore.y);
    expect((await heading.boundingBox())!.y).toBe(before.y);
  });
});

for (const [width, height] of [[320, 800], [375, 800], [1280, 800], [1440, 900], [1920, 1080], [2560, 1440]]) {
  test(`nothing sticks out and every mini label fits at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    // The whole drawing shrinks with the screen, and so does the room around a label.
    const room = width < 375 ? 2 : 3;
    const tooWide = await mini(page).locator('[data-node]').evaluateAll((nodes, room) =>
      nodes
        .filter((node) => {
          const [box, text] = ['rect', 'text'].map((name) => node.querySelector(name)!.getBoundingClientRect());
          return text.left < box.left + room || text.right > box.right - room || text.top < box.top || text.bottom > box.bottom;
        })
        .map((node) => node.getAttribute('data-node')),
      room,
    );
    expect(tooWide).toEqual([]);
  });
}

test.describe('on a touch screen', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  test('the left column scrolls away with the page', async ({ page }) => {
    await page.goto('/');
    const heading = page.getByRole('heading', { level: 1 });
    const before = (await heading.boundingBox())!.y;
    await page.evaluate(() => scrollTo(0, 200));
    expect((await heading.boundingBox())!.y).toBe(before - 200);
  });

  // At 320 the copy button is below the email, at 375 next to it.
  for (const width of [320, 375]) {
    test(`links are large enough for a finger at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      const heights = await page
        .locator('header :is(a, button)')
        .evaluateAll((links) => links.map((link) => [link.textContent, link.getBoundingClientRect().height] as const));
      expect(heights.filter(([, height]) => height < 44)).toEqual([]);
    });
  }

  test('the navigation comes before the text', async ({ page }) => {
    await page.goto('/');
    const nav = (await page.getByRole('navigation').boundingBox())!;
    const about = (await page.getByRole('heading', { name: 'About' }).boundingBox())!;
    expect(nav.y + nav.height).toBeLessThanOrEqual(about.y);
  });
});

test.describe('the mini diagram', () => {
  test('leads to the homelab page and has exactly the chosen nodes', async ({ page }) => {
    await page.goto('/');
    await expect(mini(page)).toHaveCount(1);
    const ids = await mini(page).locator('[data-node]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-node')));
    expect(ids).toEqual(homelab.miniNodeIds);
    await mini(page).click();
    await expect(page).toHaveURL('/homelab');
  });

  test('has the same solid and dashed lines as the homelab page', async ({ page }) => {
    const lines = (scope: string) =>
      page.locator(`${scope} [data-link]`).evaluateAll((links) =>
        links.map((link) => {
          const { stroke, strokeWidth, strokeDasharray } = getComputedStyle(link.querySelector('path')!);
          return { ids: link.getAttribute('data-link'), stroke, strokeWidth, strokeDasharray };
        }),
      );
    await page.setViewportSize(PHONE);
    await page.goto('/homelab');
    const all = await lines('svg[data-diagram="small"]');
    await page.goto('/');
    const shown = await lines('svg[data-diagram="mini"]');
    expect(new Set(shown.map(({ strokeDasharray }) => strokeDasharray)).size).toBe(2);
    for (const line of shown) expect(all).toContainEqual(line);
  });

  test('pulses, but not with reduced motion', async ({ page }) => {
    const moving = () => mini(page).evaluate((link) => link.getAnimations({ subtree: true }).length);
    await page.goto('/');
    expect(await moving()).toBe(homelab.miniNodeIds.length);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await moving()).toBe(0);
  });

  test('gets an accent border on hover and on keyboard focus', async ({ page }) => {
    await page.goto('/');
    const accent = await colorOf(page, '--color-accent');
    await expect(mini(page)).not.toHaveCSS('border-top-color', accent);
    await mini(page).hover();
    await expect(mini(page)).toHaveCSS('border-top-color', accent);
    await page.mouse.move(0, 0);
    await expect(mini(page)).not.toHaveCSS('border-top-color', accent);
    await page.keyboard.press('Tab');
    for (let i = 0; i < 20 && !(await mini(page).evaluate((link) => link === document.activeElement)); i++) {
      await page.keyboard.press('Tab');
    }
    await expect(mini(page)).toBeFocused();
    await expect(mini(page)).toHaveCSS('border-top-color', accent);
  });
});

test('lists the latest writeups @drafts', async ({ page }) => {
  await page.goto('/');
  const section = page.locator('#writeups');
  await expect(section.getByRole('heading', { name: 'Latest writeups' })).toBeVisible();
  await expect(section.getByRole('link', { name: 'Example Box' })).toHaveAttribute('href', '/writeups/example-box');
  await expect(section.getByRole('listitem').first()).toContainText('Retired 10 January 2026');
  await expect(section.getByRole('link', { name: 'All writeups' })).toHaveAttribute('href', '/writeups');
});

test('shows at most three writeups, and no heading without any @prod', async ({ page }) => {
  await page.goto('/writeups');
  const published = await page.locator('main li a').allTextContents();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Latest writeups' })).toHaveCount(published.length > 0 ? 1 : 0);
  // /writeups is sorted newest first, which has its own test.
  expect(await page.locator('main li a').allTextContents()).toEqual(published.slice(0, 3));
});

test('works without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'About' })).toBeVisible();
  await expect(mini(page)).toBeVisible();
  // A button that cannot copy must not be there.
  await expect(page.getByRole('button')).toHaveCount(0);
  await context.close();
});

test('moving around the page causes no console errors or CSP violations', async ({ page }) => {
  const problems = await collectProblems(page);
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Copy' }).click();
  for (const [name, path] of [['Homelab', '/homelab'], ['Writeups', '/writeups']]) {
    await page.goto('/');
    await navLink(page, name).click();
    await expect(page).toHaveURL(path);
    await page.waitForLoadState('networkidle');
  }
  expect(problems).toEqual([]);
});
