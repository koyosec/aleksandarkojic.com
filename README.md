# aleksandarkojic.com

My portfolio: Hack The Box writeups and a tour of my homelab. It is a static
site built with [Astro](https://astro.build): no backend, no tracking, and no
third-party code in the browser.

## Run locally

Needs Node.js 22.23.4 or newer.

```bash
npm ci
npm run dev      # local site with live reload
npm run check    # everything CI checks: types, tests, build
```

## Add a writeup

Filled in when the writeup pages exist.

## Add a homelab post

Filled in when the homelab pages exist.

## Edit the diagram

Filled in when the diagram exists.

## Dependencies and why

The site itself needs only `astro`. The rest is used during development:

- `typescript` and `@astrojs/check`: type-check `.astro` and `.ts` files. TypeScript stays on 6 because `@astrojs/check` does not support 7 yet.
- `@types/node`: types for Node.js, used by the tests and scripts.
- `vitest`: unit tests.
