/**
 * Remove generated pages, leaving sources alone.
 *
 * Generated HTML is committed to the repo (the estate's convention: Cloudflare
 * still runs the build, so committing the output means the site deploys even
 * if a CI build fails). So `clean` has to know precisely what it generated —
 * it deletes the page directories the content tree implies, never a blanket
 * sweep of the repo root.
 */

import { existsSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { loadPages } from './content.js';

/** Files written at the repo root by the build, not by hand. */
const ROOT_FILES = ['index.html', 'sitemap.xml', 'robots.txt', '_headers', 'ads.txt', '404.html'];

/** Never touched, whatever the content tree says. */
const PROTECTED = new Set([
  'content',
  'scripts',
  'src',
  'assets',
  'docs',
  'node_modules',
  '.git',
  '.github',
]);

function main() {
  let removed = 0;

  for (const file of ROOT_FILES) {
    if (existsSync(file)) {
      rmSync(file);
      removed += 1;
    }
  }

  // Top-level directories that exist only because a page lives under them.
  const owned = new Set();
  for (const page of loadPages()) {
    const first = page.url.replace(/^\/+/, '').split('/')[0];
    if (first) owned.add(first);
  }
  // The legal pages are generated too, and have no content/ source.
  for (const slug of ['about', 'contact', 'privacy', 'terms']) owned.add(slug);

  for (const entry of readdirSync('.')) {
    if (PROTECTED.has(entry) || entry.startsWith('.')) continue;
    if (!owned.has(entry)) continue;
    if (!statSync(entry).isDirectory()) continue;
    rmSync(entry, { recursive: true, force: true });
    removed += 1;
  }

  console.log(`clean — removed ${removed} generated ${removed === 1 ? 'path' : 'paths'}`);
}

main();
