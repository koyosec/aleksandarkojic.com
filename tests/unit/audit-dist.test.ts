import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { auditDist, auditHtml } from '../../scripts/audit-dist.mjs';

const rules = (html: string) => auditHtml(html, 'page.html').map((finding) => finding.rule);

describe('auditHtml', () => {
  test.each([
    ['inline script', '<script>alert(1)</script>', ['inline-script']],
    ['script file', '<script type="module" src="/_astro/a.js"></script>', []],
    ['data-src is not src', '<script data-src="/a.js">alert(1)</script>', ['inline-script']],
    ['style attribute', '<p style="color:red">', ['inline-style-attr']],
    ['style attribute after a > in a value', '<p title="a > b" style="color:red">', ['inline-style-attr']],
    ['style element', '<style>p{}</style>', ['style-element']],
    ['HTML comment', '<!-- note -->', ['html-comment']],
    ['external script', '<script src="https://cdn.example.com/x.js"></script>', ['external-origin']],
    ['protocol-relative script', '<script src="//cdn.example.com/x.js"></script>', ['external-origin']],
    ['external stylesheet', '<link rel="stylesheet" href="https://fonts.googleapis.com/css2">', ['external-origin']],
    ['external image', '<img src="https://img.example.com/a.png">', ['external-origin']],
    ['plain external link', '<a href="https://github.com/koyosec">GitHub</a>', []],
    ['canonical link to this site', '<link rel="canonical" href="https://aleksandarkojic.com/">', []],
    ['escaped code sample in a writeup', '<code>&lt;p style="x"&gt; &lt;script&gt;</code>', []],
  ])('%s', (_name, html, expected) => {
    expect(rules(html)).toEqual(expected);
  });

  test('a finding names the file and shows the offending text', () => {
    expect(auditHtml('<p style="color:red">', 'page.html')).toEqual([
      { file: 'page.html', rule: 'inline-style-attr', detail: '<p style="color:red">' },
    ]);
  });
});

describe('auditDist', () => {
  let dir: string;
  const write = (path: string, text: string) => {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const distRules = () => auditDist(dir).map((finding) => finding.rule);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'audit-'));
    write('_headers', '/*\n  X-Frame-Options: DENY\n');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  test('a clean folder has no findings', () => {
    write('index.html', '<p>Hi</p>');
    expect(auditDist(dir)).toEqual([]);
  });

  test('missing _headers', () => {
    rmSync(join(dir, '_headers'));
    expect(distRules()).toEqual(['missing-headers']);
  });

  test('a Markdown file in a subfolder', () => {
    write('notes/draft.md', '# Draft');
    expect(distRules()).toEqual(['markdown-file']);
  });

  test('HTML in a subfolder is audited', () => {
    write('writeups/box/index.html', '<script>alert(1)</script>');
    expect(distRules()).toEqual(['inline-script']);
  });

  test('CSS that loads from another origin', () => {
    write('a.css', '@font-face{src:url(https://fonts.example.com/a.woff2)}');
    write('b.css', '@import "//cdn.example.com/b.css";');
    write('c.css', '@font-face{src:url("/fonts/c.woff2")}');
    expect(distRules()).toEqual(['external-origin', 'external-origin']);
  });
});
