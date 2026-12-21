import { expect, test } from 'vitest';
import { buildToc } from '../../src/lib/toc';

test('groups h3 under the h2 before it and drops other levels', () => {
  const headings = [
    { depth: 2, slug: 'a', text: 'A' },
    { depth: 3, slug: 'a1', text: 'A1' },
    { depth: 3, slug: 'a2', text: 'A2' },
    { depth: 2, slug: 'b', text: 'B' },
    { depth: 4, slug: 'x', text: 'X' },
  ];
  expect(buildToc(headings)).toEqual([
    {
      slug: 'a',
      text: 'A',
      children: [
        { slug: 'a1', text: 'A1' },
        { slug: 'a2', text: 'A2' },
      ],
    },
    { slug: 'b', text: 'B', children: [] },
  ]);
});

test('ignores an h3 that comes before any h2', () => {
  expect(buildToc([{ depth: 3, slug: 'a1', text: 'A1' }])).toEqual([]);
});
