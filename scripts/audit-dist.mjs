// Checks the finished site for anything our CSP would block or that should not
// be public. Runs after every build: `npm run audit`, in CI too.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * @typedef {'inline-script' | 'inline-style-attr' | 'style-element' | 'html-comment'
 *   | 'external-origin' | 'markdown-file' | 'missing-headers'} Rule
 * @typedef {{ file: string, rule: Rule, detail: string }} Finding
 */

const SITE = 'https://aleksandarkojic.com';

// Quoted values are matched whole, because a ">" inside one does not end the tag.
const TAG = /<([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
const ATTRIBUTE = /([^\s=/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+)))?/g;
const COMMENT = /<!--[\s\S]*?-->/g;
const CSS_URL = /(?:url\(\s*|@import\s+)["']?([^"')\s;]+)/gi;

/** @param {string} url */
const isExternal = (url) => new URL(url, SITE).origin !== SITE && !url.startsWith('data:');

/**
 * @param {string} html
 * @param {string} file name shown in the findings
 * @returns {Finding[]}
 */
export function auditHtml(html, file) {
  /** @type {Finding[]} */
  const findings = [];
  /** @param {Rule} rule @param {string} detail */
  const add = (rule, detail) => findings.push({ file, rule, detail });

  for (const [comment] of html.matchAll(COMMENT)) add('html-comment', comment);

  for (const [tag, name, attributeText] of html.replace(COMMENT, '').matchAll(TAG)) {
    const element = name.toLowerCase();
    const attributes = new Map();
    for (const [, key, double, single, bare] of attributeText.matchAll(ATTRIBUTE)) {
      attributes.set(key.toLowerCase(), double ?? single ?? bare ?? '');
    }

    if (element === 'script' && !attributes.has('src')) add('inline-script', tag);
    if (element === 'style') add('style-element', tag);
    if (attributes.has('style')) add('inline-style-attr', tag);

    // A normal link only goes somewhere when clicked. Every other element
    // makes the browser fetch the address, which must stay on our own site.
    const loaded = [attributes.get('src'), attributes.get('poster')];
    if (element !== 'a') loaded.push(attributes.get('href'), attributes.get('xlink:href'));
    for (const candidate of (attributes.get('srcset') ?? '').split(',')) {
      loaded.push(candidate.trim().split(/\s/)[0]);
    }
    if (loaded.some((url) => url && isExternal(url))) add('external-origin', tag);
  }
  return findings;
}

/**
 * @param {string} css
 * @param {string} file
 * @returns {Finding[]}
 */
function auditCss(css, file) {
  return [...css.matchAll(CSS_URL)]
    .filter(([, url]) => isExternal(url))
    .map(([, url]) => ({ file, rule: 'external-origin', detail: url }));
}

/**
 * @param {string} dir the build output folder
 * @returns {Finding[]}
 */
export function auditDist(dir) {
  /** @type {Finding[]} */
  const findings = [];
  if (!existsSync(join(dir, '_headers'))) {
    findings.push({ file: '_headers', rule: 'missing-headers', detail: 'no _headers file in the build' });
  }
  for (const file of readdirSync(dir, { recursive: true, encoding: 'utf8' }).sort()) {
    if (file.endsWith('.md')) findings.push({ file, rule: 'markdown-file', detail: 'source file was published' });
    if (file.endsWith('.html')) findings.push(...auditHtml(readFileSync(join(dir, file), 'utf8'), file));
    if (file.endsWith('.css')) findings.push(...auditCss(readFileSync(join(dir, file), 'utf8'), file));
  }
  return findings;
}

// True only when run from the command line, not when a test imports this file.
if (import.meta.main) {
  const dir = process.argv[2] ?? 'dist';
  const findings = auditDist(dir);
  for (const { file, rule, detail } of findings) console.error(`${file}: ${rule}: ${detail}`);
  console.log(`audit: ${findings.length} problem(s) in ${dir}`);
  process.exitCode = findings.length > 0 ? 1 : 0;
}
