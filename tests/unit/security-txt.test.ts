import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const lines = readFileSync('public/.well-known/security.txt', 'utf8').split(/\r?\n/);

test.each([
  'Contact: mailto:contact@aleksandarkojic.com',
  'Canonical: https://aleksandarkojic.com/.well-known/security.txt',
  'Preferred-Languages: en, sr',
])('security.txt has "%s"', (line) => {
  expect(lines).toContain(line);
});

// This fails once the date has passed: that is the reminder to renew it.
test('Expires is in the future and less than 366 days away', () => {
  const expires = lines.find((line) => line.startsWith('Expires: '))?.slice('Expires: '.length);
  const daysLeft = (Date.parse(expires ?? '') - Date.now()) / 86_400_000;
  expect(daysLeft).toBeGreaterThan(0);
  expect(daysLeft).toBeLessThan(366);
});
