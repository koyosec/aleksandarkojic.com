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

// A date in a post has no time, so it is stored as midnight UTC. Showing it in
// the local time zone could turn it into the day before.
export function formatDate(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
