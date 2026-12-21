# aleksandarkojic.com

My portfolio: Hack The Box writeups and a tour of my homelab. It is a static
site built with [Astro](https://astro.build): no backend, no tracking, and no
third-party code in the browser.

## Run locally

Needs Node.js 22.23.4 or newer.

```bash
npm ci
npm run dev      # local site with live reload
npm run check    # everything CI checks: types, tests, build, audit, OPSEC scan

# Browser tests (the first line is needed once)
npx playwright install chromium
npm run build && npm run build:e2e && npm run e2e
```

## Add a writeup

Filled in when the writeup pages exist.

## Add a homelab post

Filled in when the homelab pages exist.

## Edit the diagram

Filled in when the diagram exists.

## Security

- `public/_headers` holds the security headers Cloudflare sends with every page.
- `npm run audit` checks the finished build for inline scripts and styles, HTML comments, third-party addresses and stray Markdown files.
- `npm run opsec` looks for private IP addresses, ports and similar details in the content. Your own hostnames and usernames go in `opsec.local.txt`, one per line; git ignores that file.
- `public/.well-known/security.txt` must be renewed once a year: move the `Expires` date forward. A test fails when it has passed.

## Design

- Fonts: Atkinson Hyperlegible Next and Mono, drawn so that 0/O and 1/l/I cannot be confused, which matters in commands and hashes. Self-hosted, SIL Open Font License.
- Colors: a blue-black background, cool grey text, and one violet-blue accent kept for links, focus and the active part of the diagram.
- The network diagram is the one loud element, so everything around it stays plain. All values are in `src/styles/tokens.css`.

## Deploy

The site runs on Cloudflare Workers static assets, connected to this repo:
every push to `main` is built and deployed. Cloudflare's docs send new Astro
sites there instead of to Pages, and it applies `public/_headers`.

- Worker name: `aleksandarkojic-com` (must match `wrangler.jsonc`)
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy` (uploads `dist/`, set in `wrangler.jsonc`)
- Node version: read from `.node-version`, the same file CI uses

## Dependencies and why

The site itself needs only `astro`. The rest is used during development:

- `typescript` and `@astrojs/check`: type-check `.astro` and `.ts` files. TypeScript stays on 6 because `@astrojs/check` does not support 7 yet.
- `@types/node`: types for Node.js, used by the tests and scripts.
- `vitest`: unit tests.
- `@playwright/test`: browser tests, run under the real security headers.
