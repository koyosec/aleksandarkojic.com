import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { homelab } from '../../src/data/homelab';
import { collectProblems, test } from './site-headers';

const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 375, height: 800 };
const WIDE = { width: 1920, height: 1080 };
const POST = '/homelab/example-post';

// The page has a large drawing and a small one; the screen width shows one.
const diagram = (page: Page) => page.locator('svg[data-diagram]').filter({ visible: true });
const node = (page: Page, id: string) => diagram(page).locator(`[data-node="${id}"]`);
const link = (page: Page, id: string) => diagram(page).locator(`[data-link~="${id}"]`);

const panel = (page: Page) => page.locator('.panel');
const featuredLabel = (stepId: string) => {
  const { featured } = homelab.steps.find(({ id }) => id === stepId)!;
  return homelab.nodes.find(({ id }) => id === featured)!.label;
};

async function scrollToStep(page: Page, id: string) {
  // Not scrollIntoView, which adds the scroll margin and so misses the middle.
  await page.locator(`#${id}`).evaluate((section) => {
    const { top, height } = section.getBoundingClientRect();
    scrollBy(0, top + height / 2 - innerHeight / 2);
  });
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
      const dialog = page.getByRole('dialog', { name: label });
      await expect(dialog).toBeVisible();
      await expect(dialog).toBeFocused();
      for (const text of [why, broke, change]) {
        if (text) await expect(dialog.getByText(text)).toBeVisible();
      }
      await page.keyboard.press('Escape');
      await expect(panel(page)).toBeHidden();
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

  test('the open panel takes the place of the story and covers nothing', async ({ page }) => {
    await page.goto('/homelab');
    const story = page.locator('.story > header, .steps');
    await node(page, 'cockpit').click();
    for (const part of await story.all()) await expect(part).toBeHidden();
    const box = (await panel(page).boundingBox())!;
    const drawing = (await diagram(page).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(drawing.x);
    await page.keyboard.press('Escape');
    for (const part of await story.all()) await expect(part).toBeVisible();
  });

  test('the panel is as tall as its text', async ({ page }) => {
    await page.goto('/homelab');
    await node(page, 'cockpit').click();
    const short = (await panel(page).boundingBox())!.height;
    await node(page, 'backup').click();
    const long = (await panel(page).boundingBox())!.height;
    expect(short).toBeLessThan(DESKTOP.height / 3);
    expect(long).toBeGreaterThan(short + 50);
  });

  test('scrolling on to another step brings the story back', async ({ page }) => {
    await page.goto('/homelab');
    await node(page, 'cockpit').click();
    await scrollToStep(page, 'storage');
    await expect(panel(page)).toBeHidden();
    await expect(page.locator('#storage h2')).toBeVisible();
    await expect(node(page, 'cockpit')).toBeFocused();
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

  test('no link label crosses the edge of a node', async ({ page }) => {
    await page.goto('/homelab');
    await page.evaluate(() => document.fonts.ready);
    // Every label has a place even while it is hidden, so one look covers all steps.
    const crossings = await diagram(page).evaluate((svg) => {
      const shapes = [...svg.querySelectorAll('.node')].map((item) => ({
        name: item.getAttribute('aria-label'),
        box: item.querySelector('rect')!.getBoundingClientRect(),
      }));
      return [...svg.querySelectorAll('.link')].flatMap((item) => {
        const label = item.querySelector('text')!.getBoundingClientRect();
        return shapes
          .filter(({ box }) => {
            const apart =
              label.right <= box.left || label.left >= box.right || label.bottom <= box.top || label.top >= box.bottom;
            const inside =
              label.left >= box.left && label.right <= box.right && label.top >= box.top && label.bottom <= box.bottom;
            return !apart && !inside;
          })
          .map(({ name }) => `${item.getAttribute('data-link')} / ${name}`);
      });
    });
    expect(crossings).toEqual([]);
  });
});

test.describe('on a wide screen', () => {
  test.use({ viewport: WIDE });

  test('story, diagram and panel stand side by side in the middle', async ({ page }) => {
    await page.goto('/homelab');
    const [story, drawing, side] = await Promise.all(
      [page.locator('.steps'), diagram(page), panel(page)].map(async (part) => (await part.boundingBox())!),
    );
    expect(story.x + story.width).toBeLessThanOrEqual(drawing.x);
    expect(drawing.x + drawing.width).toBeLessThanOrEqual(side.x);
    expect(Math.abs(story.x - (WIDE.width - side.x - side.width))).toBeLessThanOrEqual(2);
  });

  test('the panel follows the steps', async ({ page }) => {
    await page.goto('/homelab');
    for (const { id } of homelab.steps) {
      await scrollToStep(page, id);
      await expect(page.getByRole('region', { name: featuredLabel(id), exact: true })).toBeVisible();
    }
  });

  test('a clicked node stays in the panel until Escape', async ({ page }) => {
    await page.goto('/homelab');
    await node(page, 'cockpit').click();
    await expect(panel(page).getByRole('heading', { name: 'Cockpit' })).toBeVisible();
    // A ring is for the keyboard; a click already shows the node as open.
    expect(await node(page, 'cockpit').evaluate((item) => getComputedStyle(item).outlineStyle)).toBe('none');
    await page.mouse.wheel(0, 5);
    await expect(panel(page).getByRole('heading', { name: 'Cockpit' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel(page).getByRole('heading', { name: featuredLabel('overview') })).toBeVisible();
  });

  test('a clicked node stays in the panel until the step changes', async ({ page }) => {
    await page.goto('/homelab');
    await node(page, 'cockpit').click();
    await scrollToStep(page, 'media');
    await expect(panel(page).getByRole('heading', { name: featuredLabel('media') })).toBeVisible();
    await expect(panel(page).getByRole('heading', { name: 'Cockpit' })).toBeHidden();
  });

  test('following the steps moves no focus and announces nothing', async ({ page }) => {
    await page.goto('/homelab');
    await node(page, 'ssh').focus();
    await scrollToStep(page, 'media');
    await expect(panel(page).getByRole('heading', { name: 'Jellyfin' })).toBeVisible();
    await expect(node(page, 'ssh')).toBeFocused();
    // Only a live region is read out by itself, and the panel is not one.
    await expect(page.getByRole('status')).toBeEmpty();
    expect(await panel(page).evaluate((element) => element.closest('[aria-live], [role=status], [role=alert]'))).toBeNull();
  });

  test('choosing a node is announced and keeps the focus on it', async ({ page }) => {
    await page.goto('/homelab');
    await node(page, 'ssh').focus();
    await page.keyboard.press('Enter');
    await expect(node(page, 'ssh')).toBeFocused();
    await expect(page.getByRole('status')).toContainText('Root login is disabled');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('status')).toBeEmpty();
    await expect(node(page, 'ssh')).toBeFocused();
  });

  test('resizing an open panel to a wide window leaves the story visible', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto('/homelab');
    await node(page, 'cockpit').click();
    await page.setViewportSize(WIDE);
    await expect(page.locator('.steps')).toBeVisible();
    await expect(page.getByRole('region', { name: featuredLabel('overview'), exact: true })).toBeVisible();
  });
});

for (const [width, height] of [[375, 667], [375, 800], [820, 1180], [1280, 720], [1440, 900], [1920, 1080], [2560, 1440]]) {
  test(`exactly one step is current everywhere at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/homelab');
    await expect(diagram(page)).toHaveAttribute('data-step', 'overview');
    for (const { id } of homelab.steps) {
      await page.evaluate((hash) => (location.hash = hash), id);
      await expect(diagram(page)).toHaveAttribute('data-step', id);
      await expect(page.locator('section.is-current')).toHaveCount(1);
      await expect(page.locator(`#${id}`)).toHaveClass(/is-current/);
      await expect(page.locator(`#${id} h2`)).toBeInViewport();
    }
  });
}

for (const [width, height] of [[1280, 800], [1440, 900], [1920, 1080], [2560, 1440]]) {
  test(`the diagram starts level with the title at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/homelab');
    const title = (await page.locator('h1').boundingBox())!;
    const top = (await node(page, 'internet').locator('rect').boundingBox())!.y;
    expect(top).toBeGreaterThanOrEqual(title.y);
    expect(top).toBeLessThanOrEqual(title.y + 20);
  });
}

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

  test('the panel is as tall as its text and leaves the diagram free', async ({ page }) => {
    await page.goto('/homelab');
    await scrollToStep(page, 'operations');
    const step = page.locator('#operations');
    await step.getByRole('button', { name: 'Cockpit' }).click();
    const short = (await panel(page).boundingBox())!;
    expect(short.height).toBeLessThan(PHONE.height / 4);
    expect(short.y + short.height).toBe(PHONE.height);
    await page.keyboard.press('Escape');
    await step.getByRole('button', { name: 'Disk watchdog' }).click();
    const long = (await panel(page).boundingBox())!;
    const drawing = (await diagram(page).boundingBox())!;
    expect(long.y).toBeGreaterThanOrEqual(drawing.y + drawing.height);
  });

  test('the page does not scroll sideways', async ({ page }) => {
    await page.goto('/homelab');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
  });
});

for (const [name, viewport] of [['desktop', DESKTOP], ['phone', PHONE]] as const) {
  test.describe(`${name} drawing`, () => {
    test.use({ viewport });

    test(`the ${name} legend explains solid and dashed lines`, async ({ page }) => {
      await page.goto('/homelab');
      const legend = diagram(page).locator('.legend');
      await expect(legend).toContainText('Physical link');
      await expect(legend).toContainText('Logical link');
      const dash = (id: string) =>
        link(page, id).locator('path').evaluate((path) => getComputedStyle(path).strokeDasharray);
      expect(await dash('server-storage')).toBe('none');
      expect(await dash('router-lan')).toBe('none');
      expect(await dash('phone-tailscale')).not.toBe('none');
      expect(await dash('jarvis-workstation')).not.toBe('none');
      const fits = await legend.evaluate((item) => {
        const [inner, outer] = [item.getBoundingClientRect(), item.closest('svg')!.getBoundingClientRect()];
        return inner.right <= outer.right && inner.bottom <= outer.bottom;
      });
      expect(fits).toBe(true);
    });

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
  // The link under the introduction leads to them.
  await page.getByRole('link', { name: 'Homelab posts' }).click();
  await expect(page.getByRole('heading', { name: 'Homelab posts' })).toBeInViewport();
  await expect(card).toBeInViewport();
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
  await expect(page.getByRole('link', { name: 'Homelab posts' })).toHaveCount(cards > 0 ? 1 : 0);
});

for (const path of ['/homelab', POST]) {
  test(`${path} has no console errors or CSP violations @drafts`, async ({ page }) => {
    const problems = await collectProblems(page);
    const response = await page.goto(path, { waitUntil: 'networkidle' });
    expect(response?.status()).toBe(200);
    expect(problems).toEqual([]);
  });
}
