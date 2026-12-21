// Turns the flat list of headings Astro finds in a post into the two-level
// list that Toc.astro shows.
export type Heading = { depth: number; slug: string; text: string };
type TocLink = { slug: string; text: string };
export type TocEntry = TocLink & { children: TocLink[] };

export function buildToc(headings: Heading[]): TocEntry[] {
  const entries: TocEntry[] = [];
  for (const { depth, slug, text } of headings) {
    if (depth === 2) entries.push({ slug, text, children: [] });
    // An h3 belongs to the last h2 seen; before the first h2 there is none.
    if (depth === 3) entries.at(-1)?.children.push({ slug, text });
  }
  return entries;
}
