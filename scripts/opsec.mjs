// Looks for private details about my home network, and for Hack The Box flags,
// in everything that gets published. Run with `npm run opsec`, in CI too.
//
// The patterns below are generic because this file is public. My real hostname
// and usernames go in opsec.local.txt, which git ignores: listing them here
// would publish exactly what the scan is meant to protect.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** @typedef {{ pattern: string, index: number, excerpt: string }} Match */

const PATTERNS = [
  { name: 'private IP', regex: /\b(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/g },
  // Tailscale gives devices addresses from 100.64.0.0 to 100.127.255.255.
  { name: 'Tailscale IP', regex: /\b100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b/g },
  { name: 'tailnet name', regex: /\b[\w-]+(?:\.[\w-]+)*\.ts\.net\b/gi },
  // An ntfy topic works like a password: whoever knows it can read and send.
  { name: 'ntfy topic', regex: /\bntfy\.sh\/[\w-]+/gi },
  // Four or five digits, so that times such as 10:30 are not reported.
  { name: 'port', regex: /:\d{4,5}\b/g },
  // Hack The Box does not allow publishing flags. They are 32 hex digits, or HTB{...}.
  { name: 'HTB flag', regex: /\b[0-9a-f]{32}\b|\bHTB\{/gi },
  { name: 'GitHub noreply email', regex: /@users\.noreply\.github\.com/gi },
];

const FOLDERS = ['src/content', 'src/data', 'src/pages', 'public'];
const TEXT_FILE = /\.(?:md|mdx|astro|ts|js|json|ya?ml|txt|svg|html)$/;
const LOCAL_TERMS = 'opsec.local.txt';
// Ports in a writeup belong to the Hack The Box machine, not to my home network.
const PORTS_ALLOWED = 'src/content/writeups/';

/**
 * @param {string} text
 * @param {string[]} extraTerms plain words to look for, in any letter case
 * @returns {Match[]}
 */
export function findSensitive(text, extraTerms = []) {
  const terms = extraTerms
    .map((term) => term.trim())
    .filter((term) => term !== '')
    // Escaped, so that a "." in a term means a dot and not "any character".
    .map((term) => ({ name: 'local term', regex: new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi') }));

  return [...PATTERNS, ...terms].flatMap(({ name, regex }) =>
    [...text.matchAll(regex)].map((match) => ({
      pattern: name,
      index: match.index,
      excerpt: text.slice(Math.max(0, match.index - 20), match.index + match[0].length + 20),
    })),
  );
}

/**
 * Same as findSensitive, but allows ports in writeups. Nothing else is allowed there.
 * @param {string} path
 * @param {string} text
 * @param {string[]} extraTerms
 * @returns {Match[]}
 */
export function findInFile(path, text, extraTerms = []) {
  // Windows writes paths with backslashes.
  const portsAllowed = path.replaceAll('\\', '/').startsWith(PORTS_ALLOWED);
  return findSensitive(text, extraTerms).filter(({ pattern }) => !(portsAllowed && pattern === 'port'));
}

// True only when run from the command line, not when a test imports this file.
if (import.meta.main) {
  const extraTerms = existsSync(LOCAL_TERMS) ? readFileSync(LOCAL_TERMS, 'utf8').split(/\r?\n/) : [];
  let count = 0;

  for (const folder of FOLDERS.filter((path) => existsSync(path))) {
    for (const file of readdirSync(folder, { recursive: true, encoding: 'utf8' })) {
      if (!TEXT_FILE.test(file)) continue;
      const path = join(folder, file);
      for (const { pattern, excerpt } of findInFile(path, readFileSync(path, 'utf8'), extraTerms)) {
        console.error(`${path}: ${pattern}: ${JSON.stringify(excerpt)}`);
        count++;
      }
    }
  }
  console.log(`opsec: ${count} problem(s) found${extraTerms.length === 0 ? ` (no ${LOCAL_TERMS}, generic patterns only)` : ''}`);
  process.exitCode = count > 0 ? 1 : 0;
}
