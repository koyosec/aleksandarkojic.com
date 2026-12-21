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
