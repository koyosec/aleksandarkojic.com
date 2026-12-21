// Small helpers for lists of posts, shared by the home, writeup and homelab pages.

export function filterPublished<T extends { data: { draft: boolean } }>(entries: T[], includeDrafts: boolean): T[] {
  return entries.filter((entry) => includeDrafts || !entry.data.draft);
}

// dateOf says where the date is: writeups use "retired", homelab posts use "date".
export function sortNewestFirst<T>(entries: T[], dateOf: (entry: T) => Date): T[] {
  return entries.toSorted((a, b) => dateOf(b).getTime() - dateOf(a).getTime());
}

export function latest<T>(entries: T[], n: number): T[] {
  return entries.slice(0, n);
}
