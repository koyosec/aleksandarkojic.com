import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { homelab } from '../../src/data/homelab';
import { collectProblems, test } from './site-headers';

const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 375, height: 800 };
const POST = '/homelab/example-post';

// The page has a large drawing and a small one; the screen width shows one.
const diagram = (page: Page) => page.locator('svg[data-diagram]').filter({ visible: true });
const node = (page: Page, id: string) => diagram(page).locator(`[data-node="${id}"]`);
const link = (page: Page, id: string) => diagram(page).locator(`[data-link~="${id}"]`);

async function scrollToStep(page: Page, id: string) {
  await page.locator(`#${id}`).evaluate((section) => section.scrollIntoView({ block: 'center' }));
}

async function expectRemoteAccess(page: Page) {
  await expect(diagram(page)).toHaveAttribute('data-step', 'remote-access');
  for (const id of ['phone', 'server']) await expect(node(page, id)).toHaveClass(/is-focus/);
  await expect(link(page, 'phone-tailscale')).toHaveClass(/is-focus/);
  await expect(node(page, 'storage')).toHaveClass(/is-dim/);
}

test.describe('on a desktop', () => {
  test.use({ viewport: DESKTOP });

  test('scrolling to a step highlights its part of the diagram', async ({ page }) => {
    await page.goto('/homelab');
    await expect(diagram(page)).toHaveAttribute('data-step', 'overview');
    await scrollToStep(page, 'remote-access');
    await expectRemoteAccess(page);
    await expect(node(page, 'tailscale')).toHaveClass(/is-focus/);
    await expect(node(page, 'jellyfin')).toHaveClass(/is-dim/);
  });

  test('every step can be reached by scrolling, the last one too', async ({ page }) => {
    await page.goto('/homelab');
    for (const { id } of homelab.steps) {
      await scrollToStep(page, id);
      await expect(diagram(page)).toHaveAttribute('data-step', id);
    }
  });

  // Dragging the scroll bar or reloading at the bottom skips every step on the way.
  test('jumping straight to the end and back shows the last and the first step', async ({ page }) => {
    await page.goto('/homelab');
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await expect(diagram(page)).toHaveAttribute('data-step', homelab.steps.at(-1)!.id);
    await page.evaluate(() => scrollTo(0, 0));
    await expect(diagram(page)).toHaveAttribute('data-step', 'overview');
  });

  test('a link to a step shows its highlight right away', async ({ page }) => {
    await page.goto('/homelab#remote-access');
    await expectRemoteAccess(page);
    await expect(page.locator('#remote-access h2')).toBeInViewport();
  });

  test('an unknown address part falls back to the overview', async ({ page }) => {
    const problems = await collectProblems(page);
    await page.goto('/homelab#main');
    await expect(diagram(page)).toHaveAttribute('data-step', 'overview');
    expect(problems).toEqual([]);
  });

  test('Tab reaches every node', async ({ page }) => {
    await page.goto('/homelab');
    await diagram(page).locator('.node').first().focus();
    const reached: (string | undefined)[] = [];
    for (let i = 0; i < homelab.nodes.length; i++) {
      reached.push(await page.evaluate(() => (document.activeElement as SVGElement).dataset.node));
      await page.keyboard.press('Tab');
    }
    expect(reached.toSorted()).toEqual(homelab.nodes.map(({ id }) => id).toSorted());
  });

  test('Enter opens the texts of a node, Escape closes them and goes back to it', async ({ page }) => {
    await page.goto('/homelab');
    // Together these two have all three texts: why, broke and change.
    for (const id of ['storage', 'backup']) {
      const { label, why, broke, change } = homelab.nodes.find((item) => item.id === id)!;
      await node(page, id).focus();
      await page.keyboard.press('Enter');
      const panel = page.getByRole('dialog', { name: label });
      await expect(panel).toBeVisible();
      await expect(panel).toBeFocused();
      for (const text of [why, broke, change]) {
        if (text) await expect(panel.getByText(text)).toBeVisible();
      }
      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();
      await expect(node(page, id)).toBeFocused();
    }
  });

  test('a click opens a node, another click switches, the button closes', async ({ page }) => {
    await page.goto('/homelab');
    await node(page, 'pihole').click();
    await expect(page.getByRole('dialog', { name: 'Pi-hole' })).toBeVisible();
    await node(page, 'unbound').click();
    await expect(page.getByRole('dialog', { name: 'Unbound' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(node(page, 'unbound')).toBeFocused();
  });

  test('the diagram stays beside the steps', async ({ page }) => {
    await page.goto('/homelab');
    await scrollToStep(page, 'jarvis');
    const drawing = (await diagram(page).boundingBox())!;
    const text = (await page.locator('#jarvis').boundingBox())!;
    expect(drawing.x).toBeGreaterThanOrEqual(text.x + text.width);
    expect(drawing.y).toBeGreaterThanOrEqual(0);
    expect(drawing.y + drawing.height).toBeLessThanOrEqual(DESKTOP.height);
  });

  test('link labels never cover a node, a title or each other', async ({ page }) => {
    await page.goto('/homelab');
    for (const { id } of homelab.steps.slice(1)) {
      await scrollToStep(page, id);
      await expect(diagram(page)).toHaveAttribute('data-step', id);
      const clashes = await diagram(page).evaluate((svg) => {
        const labels = [...svg.querySelectorAll('.link.is-focus text')];
        // The server and the groups are behind everything, so only their titles count.
        const shapes = [...svg.querySelectorAll('.node:not(.host), .host text, .group text')];
        const hit = (a: DOMRect, b: DOMRect) =>
          a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        return labels.flatMap((label, index) =>
          [...shapes, ...labels.slice(index + 1)]
            .filter((other) => hit(label.getBoundingClientRect(), other.getBoundingClientRect()))
            .map((other) => `${label.textContent} / ${other.textContent}`),
        );
      });
      expect(clashes, id).toEqual([]);
    }
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: PHONE });

  test('the diagram sits above the steps in the top half of the screen', async ({ page }) => {
    await page.goto('/homelab');
    await scrollToStep(page, 'remote-access');
    await expectRemoteAccess(page);
    const drawing = (await diagram(page).boundingBox())!;
    expect(drawing.y).toBeGreaterThanOrEqual(0);
    expect(drawing.y + drawing.height).toBeLessThanOrEqual(PHONE.height / 2);
  });

  test('a link to a step shows its title below the diagram', async ({ page }) => {
    await page.goto('/homelab#remote-access');
    await expectRemoteAccess(page);
    const drawing = (await diagram(page).boundingBox())!;
    const title = page.locator('#remote-access h2');
    await expect(title).toBeInViewport();
    expect((await title.boundingBox())!.y).toBeGreaterThanOrEqual(drawing.y + drawing.height);
  });

  test('only devices are drawn, and services are listed with their step', async ({ page }) => {
    await page.goto('/homelab');
    await expect(diagram(page).locator('.node')).toHaveCount(8);
    await scrollToStep(page, 'dns');
    const step = page.locator('#dns');
    await expect(step.getByText('Pi-hole', { exact: true })).toBeVisible();
    await step.getByRole('button', { name: 'Unbound' }).click();
    await expect(page.getByRole('dialog', { name: 'Unbound' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(step.getByRole('button', { name: 'Unbound' })).toBeFocused();
  });

  test('the page does not scroll sideways', async ({ page }) => {
    await page.goto('/homelab');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
  });
});

for (const [name, viewport] of [['desktop', DESKTOP], ['phone', PHONE]] as const) {
  test.describe(`${name} drawing`, () => {
    test.use({ viewport });

    test(`every ${name} label fits inside its shape`, async ({ page }) => {
      await page.goto('/homelab');
      await page.evaluate(() => document.fonts.ready);
      const tooWide = await diagram(page).evaluate((svg) =>
        [...svg.querySelectorAll('.node')]
          .filter((item) => {
            const shape = item.querySelector('rect')!.getBoundingClientRect();
            const text = item.querySelector('text')!.getBoundingClientRect();
            return text.left < shape.left + 4 || text.right > shape.right - 4;
          })
          .map((item) => item.getAttribute('aria-label')),
      );
      expect(tooWide).toEqual([]);
    });
  });

  test.describe(`${name} without JavaScript`, () => {
    test.use({ viewport, javaScriptEnabled: false });

    test(`the diagram and the whole story are there on a ${name}`, async ({ page }) => {
      await page.goto('/homelab');
      await expect(diagram(page)).toBeVisible();
      await expect(page.locator('.is-dim')).toHaveCount(0);
      for (const { id, title, paragraphs, nodes } of homelab.steps) {
        const step = page.locator(`#${id}`);
        await expect(step.getByRole('heading', { name: title })).toBeVisible();
        for (const text of paragraphs) await expect(step.getByText(text)).toBeVisible();
        for (const service of homelab.nodes.filter((item) => item.parent && nodes.includes(item.id))) {
          await expect(step.getByText(service.label, { exact: true })).toBeVisible();
        }
      }
    });
  });
}

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('nothing in the diagram moves', async ({ page }) => {
    await page.goto('/homelab');
    await scrollToStep(page, 'remote-access');
    await expectRemoteAccess(page);
    expect(await diagram(page).evaluate((svg) => svg.getAnimations({ subtree: true }).length)).toBe(0);
  });
});

test('the diagram is described in words, with every node and link', async ({ page }) => {
  await page.goto('/homelab');
  const id = await diagram(page).getAttribute('aria-describedby');
  const description = await page.locator(`[id="${id}"]`).textContent();
  for (const { label } of [...homelab.nodes, ...homelab.links]) expect(description).toContain(label);
});

test('homelab posts are cards below the diagram @drafts', async ({ page }) => {
  await page.goto('/homelab');
  const card = page.getByRole('article').filter({ hasText: 'Example post' });
  await expect(card.getByRole('link')).toHaveAttribute('href', POST);
  await expect(card).toContainText('10 January 2026');
  const lastStep = (await page.locator('#threat-model').boundingBox())!;
  expect((await card.boundingBox())!.y).toBeGreaterThanOrEqual(lastStep.y + lastStep.height);
});

test('homelab post uses the reading layout @drafts', async ({ page }) => {
  await page.goto(POST);
  await expect(page.locator('h1')).toHaveText('Example post');
  await expect(page.locator('.post-header')).toContainText('10 January 2026');
  await expect(page.getByRole('navigation', { name: 'On this page' })).toBeAttached();
});

test('draft homelab posts have no page and leave no empty heading @prod', async ({ page }) => {
  expect((await page.goto(POST))?.status()).toBe(404);
  await page.goto('/homelab');
  const cards = await page.getByRole('article').count();
  await expect(page.getByRole('heading', { name: 'Homelab posts' })).toHaveCount(cards > 0 ? 1 : 0);
});

for (const path of ['/homelab', POST]) {
  test(`${path} has no console errors or CSP violations @drafts`, async ({ page }) => {
    const problems = await collectProblems(page);
    const response = await page.goto(path, { waitUntil: 'networkidle' });
    expect(response?.status()).toBe(200);
    expect(problems).toEqual([]);
  });
}
