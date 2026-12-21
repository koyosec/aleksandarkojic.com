// The fields every post must have at the top of its Markdown file. The build
// stops if one is missing or wrong, so a mistake never reaches the site.
import { z } from 'astro/zod';

const summary = z.string().min(1).max(200);
const draft = z.boolean().default(false);

// strictObject rejects unknown fields. Otherwise a typo such as "drafts: true"
// would be ignored and the post would go public.
export const writeupSchema = z.strictObject({
  title: z.string().min(1),
  difficulty: z.enum(['Easy', 'Medium', 'Hard', 'Insane']),
  os: z.enum(['Linux', 'Windows', 'Other']),
  // Hack The Box allows writeups only for retired machines.
  retired: z.date().refine((date) => date <= new Date(), 'the machine is not retired yet, so its writeup must stay private'),
  techniques: z.array(z.string().min(1)).min(1).max(8),
  summary,
  draft,
});

export const homelabPostSchema = z.strictObject({
  title: z.string().min(1),
  date: z.date(),
  summary,
  draft,
});
