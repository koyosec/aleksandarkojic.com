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

**Only for retired machines.** Hack The Box forbids writeups of active ones, and
git history is public forever, so an active machine must never be committed, not
even as a draft. Keep those notes outside this repo until the machine retires.

Create `src/content/writeups/machine-name.md`. The file name becomes the address:
`/writeups/machine-name`.

```yaml
---
title: Machine Name
difficulty: Easy         # Easy, Medium, Hard or Insane
os: Linux                # Linux, Windows or Other
retired: 2026-01-10      # the day it retired; a future date stops the build
techniques:              # 1 to 8
  - SQL injection
summary: One or two sentences, at most 200 characters.
draft: true              # hidden from the site; remove it to publish
---
```

Write the text below that, starting with `##` headings. A wrong or misspelled
field stops the build with a message that says which one.

It then has its own page and a place in the list on `/writeups`. The home page shows
the three that retired most recently.

## Add a homelab post

Create `src/content/homelab/post-name.md` with these fields, then the text:

```yaml
---
title: What the post is about
date: 2026-01-10
summary: One or two sentences, at most 200 characters.
draft: true              # hidden from the site; remove it to publish
---
```

## Add the CV

Put it in `public/cv/Aleksandar-Kojic-CV.pdf`. The home page links to it only when
the file is there. Check it first for a phone number, a home address and metadata.

## Edit the diagram

Everything the diagram shows is in `src/data/homelab.ts`. Every item has an
`id` that the others use to refer to it.

- **Add a device:** add it to `devices` with a `label`, a position (`x`, `y`) and `why` it exists. `broke` (what went wrong) and `change` (what I would do differently) are optional.
- **Add a service:** add it to `services` with the same fields, plus `parent`, the device it runs on, and `group`, the area it is drawn in. For a new area, add it to `groups` first.
- **Add a link:** add it to `links` with `from`, `to`, a `label` and a `kind`: `physical` for cables, fiber and Wi-Fi (a solid line), `logical` for what travels over them (a dashed line).
- **Add a step:** add it to `steps` with a `title`, the text in `paragraphs`, the `nodes` and `links` it highlights, and `featured`, the one of those nodes whose texts wide screens show next to the step.

The page has two drawings. Screens from 1280px get the large one with everything, and
smaller ones get a small one with the devices only, where the services are a list
under each step. In the data:

- `x` and `y` are the centre of a shape in the large drawing, and `small` is the same for the small one. The server's box and the areas in it grow around their services.
- A link is a straight line when its two shapes face each other. Otherwise give it `via`, the points where it turns (`smallVia` in the small drawing).
- The legend sits in a corner that the shapes leave free. Its place is in `src/lib/diagram-layout.ts`.
- The home page has a third, mini drawing with the devices in `miniNodeIds`, which light up in that order. It uses the `small` positions; `mini` replaces them for a device that needs another place there.
- A link's label sits by its longest part. `labelAt` moves it when that spot is taken.

Every device and service must be in at least one step besides `overview`, which
always shows everything. Services in the `ops`, `remote` and `security` groups
join the steps about those groups by themselves.

Then run `npm test`. It names every broken reference, repeated id, empty label
and forgotten node, and every shape or line that runs into another one. Run `npm run opsec` too, because this file is public.

## Security

- `public/_headers` holds the security headers Cloudflare sends with every page. The `/security` page shows their values from that file. A new header needs a sentence in `src/pages/security.astro`, or a test fails.
- `npm run audit` checks the finished build for inline scripts and styles, HTML comments, third-party addresses and stray Markdown files.
- `npm run opsec` looks for private IP addresses, ports and similar details in the content, and for Hack The Box flags. Ports are allowed in writeups, where they belong to the Hack The Box machine. Your own hostnames and usernames go in `opsec.local.txt`, one per line; git ignores that file.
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
- The site is served only on `aleksandarkojic.com`; the `workers.dev` and preview addresses are off.
- Until launch, `X-Robots-Tag: noindex` in `public/_headers` keeps the site out of search results. Do not also block it in `robots.txt`: search engines must open a page to see `noindex`.

## Dependencies and why

The site itself needs only `astro`. The rest is used during development:

- `typescript` and `@astrojs/check`: type-check `.astro` and `.ts` files. TypeScript stays on 6 because `@astrojs/check` does not support 7 yet.
- `@types/node`: types for Node.js, used by the tests and scripts.
- `vitest`: unit tests.
- `wrangler`: Cloudflare's deploy tool. Listed here so every deploy uses the version in the lockfile, not whatever is newest that day.
- `@playwright/test`: browser tests, run under the real security headers.
