import { describe, expect, test } from 'vitest';
import { filterPublished, formatDate, latest, sortNewestFirst } from '../../src/lib/content';

const published = { id: 'published', data: { draft: false } };
const draft = { id: 'draft', data: { draft: true } };

describe('filterPublished', () => {
  test('drops drafts on the real site', () => {
    expect(filterPublished([published, draft], false)).toEqual([published]);
  });

  test('keeps drafts when asked to', () => {
    expect(filterPublished([published, draft], true)).toEqual([published, draft]);
  });
});

test('sortNewestFirst sorts by date and leaves the original list alone', () => {
  const entries = ['2025-12-31', '2026-03-01', '2026-01-10'];
  expect(sortNewestFirst(entries, (day) => new Date(day))).toEqual(['2026-03-01', '2026-01-10', '2025-12-31']);
  expect(entries).toEqual(['2025-12-31', '2026-03-01', '2026-01-10']);
});

describe('latest', () => {
  test('returns the first n', () => {
    expect(latest(['a', 'b', 'c', 'd'], 3)).toEqual(['a', 'b', 'c']);
  });

  test('returns an empty list when there is nothing yet', () => {
    expect(latest([], 3)).toEqual([]);
  });
});

test('formatDate shows the day from the file, whatever the time zone', () => {
  expect(formatDate(new Date('2026-01-10'))).toBe('10 January 2026');
});
