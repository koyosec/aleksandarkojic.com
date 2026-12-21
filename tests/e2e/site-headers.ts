import { readFileSync } from 'node:fs';
import { test as base, type Page } from '@playwright/test';
import { parseHeadersFile } from '../../src/lib/headers';

const headers = parseHeadersFile(readFileSync('public/_headers', 'utf8'))['/*'];

// Cloudflare adds our security headers, but the local preview server does not.
// This adds them to every response, so tests run under the real CSP.
export async function applySiteHeaders(page: Page): Promise<void> {
  await page.route('**/*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), ...headers } });
  });
}

// Every spec file imports this `test`, so no test can forget the headers.
export const test = base.extend({
  page: async ({ page }, use) => {
    await applySiteHeaders(page);
    await use(page);
    // A test can end while a font is still loading. Closing the page then
    // would break that request, so let it finish first.
    await page.unrouteAll({ behavior: 'wait' });
  },
});

// Collects everything the browser complains about. Call it before page.goto().
export async function collectProblems(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(String(error)));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(`CSP violation: ${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  return problems;
}
