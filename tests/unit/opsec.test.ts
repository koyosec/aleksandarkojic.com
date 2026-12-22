import { describe, expect, test } from 'vitest';
import { findInFile, findSensitive } from '../../scripts/opsec.mjs';

describe('findSensitive reports', () => {
  test.each([
    ['private address, 192.168 range', 'ssh koja@192.168.1.10', '192.168.1.10'],
    ['private address, 10 range', 'server at 10.0.0.5', '10.0.0.5'],
    ['private address, 172.16-31 range', 'docker on 172.20.1.1', '172.20.1.1'],
    ['Tailscale address', 'phone is 100.101.102.103', '100.101.102.103'],
    ['tailnet name', 'open myhost.tail1234.ts.net now', 'myhost.tail1234.ts.net'],
    ['ntfy topic', 'curl ntfy.sh/anything', 'ntfy.sh/anything'],
    ['port', 'Cockpit is on :9090', ':9090'],
    ['Hack The Box flag', 'user.txt: 0123456789abcdef0123456789abcdef', '0123456789abcdef0123456789abcdef'],
    ['Hack The Box flag in capitals', '0123456789ABCDEF0123456789ABCDEF', '0123456789ABCDEF0123456789ABCDEF'],
    ['Hack The Box flag with a prefix', 'flag: HTB{s0me_fl4g}', 'HTB{'],
    ['GitHub noreply email', 'mail 123+me@users.noreply.github.com', '@users.noreply.github.com'],
  ])('%s', (_name, text, found) => {
    const matches = findSensitive(text);
    expect(matches).toHaveLength(1);
    expect(matches[0].index).toBe(text.indexOf(found));
    expect(matches[0].excerpt).toContain(found);
  });

  test('an extra term, ignoring upper and lower case', () => {
    expect(findSensitive('I logged in to SecretBox.', ['secretbox'])).toHaveLength(1);
  });

  test('an extra term with special characters as plain text', () => {
    expect(findSensitive('my.host', ['my.host'])).toHaveLength(1);
    expect(findSensitive('myxhost', ['my.host'])).toEqual([]);
  });

  test('every match, not only the first', () => {
    expect(findSensitive('10.0.0.5 and 10.0.0.6')).toHaveLength(2);
  });
});

describe('findSensitive ignores', () => {
  test.each([
    'Unbound does not forward to 8.8.8.8',
    'or to 1.1.1.1',
    'version 1.2.3',
    'HTB',
    'public address 172.32.0.1',
    'public address 100.128.0.1',
    'the backup ran at 10:30',
    'https://aleksandarkojic.com/writeups',
    `sha256 ${'0123456789abcdef'.repeat(4)}`,
  ])('%s', (text) => {
    expect(findSensitive(text, ['secretbox'])).toEqual([]);
  });

  test('blank extra terms, such as an empty line in opsec.local.txt', () => {
    expect(findSensitive('hello', ['', '  '])).toEqual([]);
  });
});

describe('findInFile', () => {
  const text = 'ssh -L 5901:localhost:5901 user@TARGET_IP';

  test.each(['src/content/writeups/box.md', 'src\\content\\writeups\\box.md'])('allows ports in %s', (path) => {
    expect(findInFile(path, text)).toEqual([]);
  });

  test.each(['src/content/homelab/post.md', 'src/content/writeups-old/box.md', 'src/data/homelab.ts', 'src/pages/index.astro'])(
    'still reports ports in %s',
    (path) => {
      expect(findInFile(path, text).map(({ pattern }) => pattern)).toEqual(['port']);
    },
  );

  test('still reports everything else in a writeup', () => {
    const found = findInFile('src/content/writeups/box.md', 'http://192.168.1.10:9090 on SecretBox', ['secretbox']);
    expect(found.map(({ pattern }) => pattern)).toEqual(['private IP', 'local term']);
  });
});
