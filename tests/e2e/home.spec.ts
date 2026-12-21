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
  "I'm a fourth-year software engineering student in Belgrade, looking for a cybersecurity internship, preferably in penetration testing. I practise on Hack The Box, and at home I run my own server and network, where I write down what broke and why.";
const CV = '/cv/Aleksandar-Kojic-CV.pdf';

const mini = (page: Page) => page.locator('a[href="/homelab"]').filter({ has: page.locator('svg') });
const navLink = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name });
const spot = (page: Page) =>
  page.evaluate(() => ['--spot-x', '--spot-y'].map((name) => document.body.style.getPropertyValue(name)));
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
  await expect(page.locator('a[href="mailto:contact@aleksandarkojic.com"]')).toBeVisible();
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

  test('the navigation marks the section on screen @drafts', async ({ page }) => {
    await page.goto('/');
    await expect(navLink(page, 'About')).toHaveAttribute('aria-current', 'true');
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await expect(navLink(page, 'Writeups')).toHaveAttribute('aria-current', 'true');
    await expect(page.locator('[aria-current]')).toHaveCount(1);
    await page.evaluate(() => scrollTo(0, 0));
    await expect(navLink(page, 'About')).toHaveAttribute('aria-current', 'true');
  });
});

// On a tall screen the page barely scrolls, so a section cannot reach the top.
for (const [width, height] of [[375, 800], [1280, 800], [1440, 900], [1920, 1080], [2560, 1440]]) {
  test(`a click in the navigation marks what was clicked at ${width}x${height} @drafts`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    for (const name of ['Homelab', 'Writeups', 'About']) {
      await navLink(page, name).click();
      // Two frames, so that the scrolling caused by the click has been handled.
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      await expect(navLink(page, name)).toHaveAttribute('aria-current', 'true');
      await expect(page.locator('[aria-current]')).toHaveCount(1);
    }
  });

  test(`nothing sticks out and every mini label fits at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const tooWide = await mini(page).locator('[data-node]').evaluateAll((nodes) =>
      nodes
        .filter((node) => {
          const [box, text] = ['rect', 'text'].map((name) => node.querySelector(name)!.getBoundingClientRect());
          return text.left < box.left + 3 || text.right > box.right - 3 || text.top < box.top || text.bottom > box.bottom;
        })
        .map((node) => node.getAttribute('data-node')),
    );
    expect(tooWide).toEqual([]);
  });
}

test.describe('the spotlight', () => {
  test('follows a mouse', async ({ page }) => {
    await page.goto('/');
    await page.mouse.move(200, 300);
    await expect.poll(() => spot(page)).toEqual(['200px', '300px']);
  });

  test('is off with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.mouse.move(200, 300);
    await page.mouse.move(400, 200);
    expect(await spot(page)).toEqual(['', '']);
  });

  test('goes away when reduced motion is turned on during a visit', async ({ page }) => {
    await page.goto('/');
    await page.mouse.move(200, 300);
    await expect.poll(() => spot(page)).toEqual(['200px', '300px']);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(() => spot(page)).toEqual(['', '']);
  });
});

test.describe('on a touch screen', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  test('the spotlight never runs', async ({ page }) => {
    await page.goto('/');
    await page.touchscreen.tap(100, 200);
    // Playwright has no drag for touch, so this one goes straight to Chromium.
    const chromium = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) =>
      chromium.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: 100, y }] });
    await touch('touchStart', 500);
    for (const y of [450, 400, 350]) await touch('touchMove', y);
    await touch('touchEnd');
    expect(await spot(page)).toEqual(['', '']);
  });

  test('the left column scrolls away with the page', async ({ page }) => {
    await page.goto('/');
    const heading = page.getByRole('heading', { level: 1 });
    const before = (await heading.boundingBox())!.y;
    await page.evaluate(() => scrollTo(0, 200));
    expect((await heading.boundingBox())!.y).toBe(before - 200);
  });

  test('links are large enough for a finger', async ({ page }) => {
    await page.goto('/');
    const heights = await page
      .locator('header a')
      .evaluateAll((links) => links.map((link) => [link.textContent, link.getBoundingClientRect().height] as const));
    expect(heights.filter(([, height]) => height < 44)).toEqual([]);
  });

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
  await context.close();
});

test('moving around the page causes no console errors or CSP violations', async ({ page }) => {
  const problems = await collectProblems(page);
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.mouse.move(300, 300);
  await navLink(page, 'Homelab').click();
  expect(problems).toEqual([]);
});
