// Runs an Astro command with INCLUDE_DRAFTS=true, so draft posts show up.
// Used by `npm run build:e2e`. It exists because Windows and Linux set
// environment variables differently, and npm scripts must work on both.
import { spawnSync } from 'node:child_process';

const astro = 'node_modules/astro/bin/astro.mjs';
const result = spawnSync(process.execPath, [astro, ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, INCLUDE_DRAFTS: 'true' },
});
process.exit(result.status ?? 1);
