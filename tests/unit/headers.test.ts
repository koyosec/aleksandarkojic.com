import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { parseHeadersFile } from '../../src/lib/headers';

// Reads the real file, so a typo in a deployed header fails here.
const siteHeaders = parseHeadersFile(readFileSync('public/_headers', 'utf8'))['/*'];

test.each([
  [
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests",
  ],
  ['Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload'],
  ['X-Content-Type-Options', 'nosniff'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  ['Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'],
  ['Cross-Origin-Opener-Policy', 'same-origin'],
  ['X-Frame-Options', 'DENY'],
])('every page is sent %s', (name, value) => {
  expect(siteHeaders[name]).toBe(value);
});

test('keeps each path separate and skips comments and blank lines', () => {
  const text = '# comment\r\n/*\r\n  X-A: one: two\r\n\r\n/fonts/*\r\n  X-B: three\r\n';
  expect(parseHeadersFile(text)).toEqual({
    '/*': { 'X-A': 'one: two' },
    '/fonts/*': { 'X-B': 'three' },
  });
});

// A search engine sees "noindex" only if it may open the page. If robots.txt
// blocked it, the address could still be listed in search results.
test('robots.txt does not stop search engines from seeing noindex', () => {
  const robots = existsSync('public/robots.txt') ? readFileSync('public/robots.txt', 'utf8') : '';
  const hidden = /noindex/.test(siteHeaders['X-Robots-Tag'] ?? '');
  const blocked = /^Disallow: \/\s*$/m.test(robots);
  expect(hidden && blocked).toBe(false);
});
