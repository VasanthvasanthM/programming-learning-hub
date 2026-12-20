/**
 * Resolve a logical asset path to the content-hashed URL the build emitted.
 *
 * `asset('css/app.css')` → `/assets/css/app.0289640f.css`
 *
 * The manifest is written by `build:assets`, which must therefore run before
 * `build:pages`. An unknown key throws rather than falling back to the
 * unhashed path: a silent fallback would emit a reference to a file that does
 * not exist, which is a 404 in production and green at build time. The GA4
 * script is the live example — `render.js` has always referenced
 * `analytics.js`, which no build step has ever produced, and nothing noticed
 * because GA4_ID is unset. Now enabling it fails the build instead.
 */

import { existsSync, readFileSync } from 'node:fs';

import { MANIFEST_PATH } from './assets.js';

let manifest = null;

function load() {
  if (manifest) return manifest;
  if (!existsSync(MANIFEST_PATH)) {
    throw new Error(
      `${MANIFEST_PATH} is missing — run "npm run build:assets" before building pages`,
    );
  }
  manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  return manifest;
}

export function asset(logicalPath) {
  const found = load()[logicalPath];
  if (!found) {
    const known = Object.keys(load()).join(', ');
    throw new Error(
      `no built asset for "${logicalPath}". The build emits: ${known}. ` +
        `Add the source file under src/ so build:assets hashes it.`,
    );
  }
  return found;
}

/** Every emitted asset URL, for the audits to cross-check against disk. */
export function assetUrls() {
  return Object.values(load());
}
