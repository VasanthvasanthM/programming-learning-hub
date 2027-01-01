/**
 * Measure the critical path, so docs/PERFORMANCE.md can be kept honest.
 *
 * Brotli is the number that matters: Cloudflare Pages compresses every text
 * response, so raw bytes are only a proxy for what a reader actually waits
 * for. Raw is still printed, because it is what the browser must parse once
 * decompressed.
 *
 * Run after `npm run build`.
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';

import { MANIFEST_PATH } from './assets.js';

const brotli = (text) => brotliCompressSync(Buffer.from(text)).length;
const gzip = (text) => gzipSync(Buffer.from(text), { level: 9 }).length;

function allPages(dir = '.', found = []) {
  for (const entry of readdirSync(dir)) {
    if (['node_modules', '.git', 'assets', 'content', 'scripts', 'docs', 'src'].includes(entry)) {
      continue;
    }
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) allPages(path, found);
    else if (entry.endsWith('.html')) found.push(path);
  }
  return found;
}

function main() {
  if (!existsSync(MANIFEST_PATH)) {
    console.error('No asset manifest. Run "npm run build" first.');
    process.exit(1);
  }

  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  const read = (url) => readFileSync(url.replace(/^\//, ''), 'utf8');

  const css = read(manifest['css/app.css']);
  const theme = read(manifest['js/theme.js']);

  // A representative long page rather than the smallest or the largest.
  const sample = 'javascript/errors/nan/index.html';
  const html = existsSync(sample) ? readFileSync(sample, 'utf8') : '';

  console.log('critical path');
  const row = (name, text) =>
    console.log(
      `  ${name.padEnd(22)} raw ${String(text.length).padStart(6)}` +
        `  gzip ${String(gzip(text)).padStart(5)}` +
        `  brotli ${String(brotli(text)).padStart(5)}`,
    );

  if (html) row(sample.split('/').slice(-2)[0], html);
  row('app.css', css);
  row('theme.js (blocking)', theme);

  if (html) {
    const payload = brotli(html) + brotli(css) + brotli(theme);
    const beforeBody = html.slice(0, html.indexOf('<body'));
    console.log(`\n  first-paint payload   ${payload} bytes brotli`);
    console.log(`  bytes before <body>   ${beforeBody.length}`);
    console.log(
      `  JSON-LD in head       ${/ld\+json/.test(beforeBody) ? 'YES — move it to the end of <body>' : 'no'}`,
    );
  }

  // Assets that only ONE page opts into (front matter `scripts:`/`styles:`)
  // must not be counted as what every page defers. The SQL playground's
  // vendored SQLite is 734 KB — folding that into the site-wide figure would
  // make this table report a payload no ordinary page has ever downloaded.
  // The search index is the same kind of exclusion, and a louder one: it is
  // 186 KB of JSON that NO page fetches on load. Counting it as "deferred JS"
  // would report a download no reader has ever made on a page view, which is
  // the exact number this table exists to keep honest.
  const perPage = (key) =>
    key.startsWith('vendor/') ||
    key.startsWith('search/') ||
    key.includes('playground') ||
    key.includes('sql-worker');

  const entries = Object.entries(manifest);
  const deferred = entries.filter(
    ([key]) => key !== 'css/app.css' && key !== 'js/theme.js' && !perPage(key),
  );
  const deferredBytes = deferred.reduce((total, [, url]) => total + brotli(read(url)), 0);
  console.log(`  deferred JS           ${deferredBytes} bytes brotli across ${deferred.length} files`);

  const optional = entries.filter(([key]) => perPage(key));
  if (optional.length) {
    const optionalBytes = optional.reduce((total, [, url]) => total + brotli(read(url)), 0);
    console.log(
      `  per-page, on demand   ${optionalBytes} bytes brotli across ${optional.length} files ` +
        '(SQL playground, and the search index on first focus)',
    );
    // Broken out, because it is the one on-demand asset EVERY page can ask for
    // and the one whose size decides whether search was worth shipping.
    const index = entries.find(([key]) => key.startsWith('search/'));
    if (index) {
      const json = read(index[1]);
      console.log(
        `  search index          ${brotli(json)} bytes brotli (${json.length} raw) ` +
          '— fetched on first focus or keypress, never on load',
      );
    }
  }

  const pages = allPages();
  const total = pages.reduce((sum, page) => sum + statSync(page).size, 0);
  console.log(
    `\nsite  ${pages.length} pages · ${(total / 1024 / 1024).toFixed(2)} MB raw · ` +
      `${(total / pages.length / 1024).toFixed(1)} KB average`,
  );

  console.log('\nupdate the table in docs/PERFORMANCE.md §2 when these move.');
}

main();
