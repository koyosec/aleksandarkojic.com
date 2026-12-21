import { describe, expect, test } from 'vitest';
import { homelabPostSchema, writeupSchema } from '../../src/lib/schemas';

const DAY = 86_400_000;
const writeup = {
  title: 'Example',
  difficulty: 'Easy',
  os: 'Linux',
  retired: new Date('2026-01-10'),
  techniques: ['SQL injection'],
  summary: 'A short summary.',
};
const post = { title: 'Example', date: new Date('2026-01-10'), summary: 'A short summary.' };

describe('writeupSchema', () => {
  test('accepts a complete writeup, which is not a draft by default', () => {
    expect(writeupSchema.parse(writeup)).toEqual({ ...writeup, draft: false });
  });

  test('accepts a machine retired today', () => {
    expect(writeupSchema.safeParse({ ...writeup, retired: new Date() }).success).toBe(true);
  });

  test.each([
    ['no retired date', { retired: undefined }],
    ['a machine that retires tomorrow', { retired: new Date(Date.now() + DAY) }],
    ['an unknown difficulty', { difficulty: 'Expert' }],
    ['an unknown OS', { os: 'TempleOS' }],
    ['a summary of 201 characters', { summary: 'x'.repeat(201) }],
    ['no techniques', { techniques: [] }],
    ['nine techniques', { techniques: Array(9).fill('x') }],
    // Silently ignoring "drafts" would publish a post meant to stay hidden.
    ['a misspelled field', { drafts: true }],
  ])('rejects %s', (_name, change) => {
    expect(writeupSchema.safeParse({ ...writeup, ...change }).success).toBe(false);
  });

  test('accepts a summary of 200 characters and eight techniques', () => {
    const longest = { ...writeup, summary: 'x'.repeat(200), techniques: Array(8).fill('x') };
    expect(writeupSchema.safeParse(longest).success).toBe(true);
  });
});

describe('homelabPostSchema', () => {
  test('accepts a complete post, which is not a draft by default', () => {
    expect(homelabPostSchema.parse(post)).toEqual({ ...post, draft: false });
  });

  test.each([
    ['no date', { date: undefined }],
    ['a summary of 201 characters', { summary: 'x'.repeat(201) }],
    ['a misspelled field', { drafts: true }],
  ])('rejects %s', (_name, change) => {
    expect(homelabPostSchema.safeParse({ ...post, ...change }).success).toBe(false);
  });
});
