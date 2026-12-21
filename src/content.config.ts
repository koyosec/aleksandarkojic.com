// Tells Astro where the posts are and which fields each kind must have.
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { homelabPostSchema, writeupSchema } from './lib/schemas';

export const collections = {
  writeups: defineCollection({
    loader: glob({ pattern: '*.md', base: './src/content/writeups' }),
    schema: writeupSchema,
  }),
  homelab: defineCollection({
    loader: glob({ pattern: '*.md', base: './src/content/homelab' }),
    schema: homelabPostSchema,
  }),
};
