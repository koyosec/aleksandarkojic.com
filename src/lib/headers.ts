// Reads Cloudflare's `_headers` format: a path on its own line, then its
// headers indented below it. The tests and the security page both use this, so
// they always talk about the headers that are really deployed.
export function parseHeadersFile(text: string): Record<string, Record<string, string>> {
  const paths: Record<string, Record<string, string>> = {};
  let current: Record<string, string> = {};

  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '' || line.startsWith('#')) continue;

    if (/^\s/.test(line)) {
      // Only the first colon separates name and value; a value may contain more.
      const colon = line.indexOf(':');
      current[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
    } else {
      current = paths[line.trim()] = {};
    }
  }
  return paths;
}
