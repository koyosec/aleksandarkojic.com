// @ts-check
import { defineConfig } from 'astro/config';

// `npm run build:e2e` sets INCLUDE_DRAFTS so tests can see draft content. It
// goes to its own folder so a build with drafts can never be deployed by mistake.
const includeDrafts = process.env.INCLUDE_DRAFTS === 'true';

export default defineConfig({
  site: 'https://aleksandarkojic.com',
  // Same rule as html_handling in wrangler.jsonc.
  trailingSlash: 'never',
  outDir: includeDrafts ? './dist-e2e' : './dist',
  // Our CSP blocks inline styles and scripts, so everything must be a real file:
  // Prism colors code with classes (the default highlighter uses style="…").
  markdown: { syntaxHighlight: 'prism' },
  build: { inlineStylesheets: 'never' },
  // Vite normally pastes small scripts straight into the HTML; 0 turns that off.
  vite: { build: { assetsInlineLimit: 0 } },
});
