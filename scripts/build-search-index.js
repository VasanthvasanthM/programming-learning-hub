/**
 * The on-site search index.
 *
 * 883 pages and no way to search them. The index is the whole problem: this
 * site competes on page weight, and an index inlined into every page — or even
 * merely preloaded by every page — would hand that advantage back.
 *
 * So the index is a SEPARATE, content-hashed asset that no page fetches until
 * the reader shows intent. `src/js/search.js` fetches it on first focus or
 * first keypress; there is no preload hint, no hover trigger, and nothing on
 * the load path. A lesson page's weight is unchanged until a search begins.
 *
 * WHAT IS INDEXED, AND WHAT IS NOT.
 *
 *   title        matched, and the ranking's first three tiers
 *   description  matched, as the last text tier
 *   track, kind  shown beside each result; not matched
 *   url          where the result goes
 *
 * NOT the body. Measured: the 883 bodies are 7.95 MB of Markdown. Even a
 * tenth of that would be a worse download than the page the reader is trying
 * to find, and these pages are findable by title — an error page's title IS
 * the error text ("KeyError: 'name'", "Rust error: borrow of moved value
 * (E0382)"), which is the highest-intent query this site gets.
 *
 * MEASURED SIZES (883 pages, `npm run build:search` prints these):
 *
 *   objects, every key spelled out        233.5 KB raw   52.4 KB brotli
 *   tuples + dictionaries, with desc      186.1 KB raw   50.6 KB brotli  <- shipped
 *   tuples + dictionaries, no desc         59.9 KB raw   14.1 KB brotli
 *
 * Descriptions are 72% of the compressed payload and serve the LAST ranking
 * tier. Dropping them is a one-line change here — see INCLUDE_DESCRIPTIONS —
 * and the build prints both numbers every time so the trade stays visible
 * rather than being rediscovered in six months.
 *
 * WHY HASHED, AND WHY IN THE MANIFEST. `_headers` serves /assets/* immutable
 * for a year, so the name must change when the bytes do. Going through the
 * manifest means `render.js` resolves the URL with the same `asset()` every
 * other reference uses, which throws on an unknown key — a typo fails the
 * build instead of 404ing at a reader who has already started typing.
 *
 * Nothing here reads the clock. A date stamped into the index would change its
 * hash daily and re-download it for every returning reader, for no new bytes.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

import { contentHash, hashedName, MANIFEST_PATH } from './assets.js';
import { loadPages } from './content.js';

/**
 * The logical manifest key, which `asset('search/index.json')` resolves.
 *
 * Deliberately not exported, and `render.js` spells the same string out rather
 * than importing it. Every script in this folder runs `main()` on load, so an
 * import purely for one constant would rebuild the index as a side effect of
 * rendering a page — and `asset()` already fails the build on a key no step
 * emitted, which is the protection the shared constant would have bought.
 */
const SEARCH_INDEX_KEY = 'search/index.json';

/**
 * Whether each row carries its description.
 *
 * `true`  — the "description contains" ranking tier works; ~51 KB brotli.
 * `false` — titles only; ~14 KB brotli, and a multi-word query that matches no
 *           title falls through to the token backstop over titles alone.
 */
const INCLUDE_DESCRIPTIONS = true;

/**
 * Track slug → the label the nav shows for it.
 *
 * The label, not the slug: a result reading "JavaScript · lesson" is worth the
 * same bytes as one reading "javascript · lesson", because `nav` exists
 * precisely for the slugs that do not capitalise ("csharp" is "C#").
 */
function trackLabels(pages) {
  const labels = new Map();
  for (const page of pages) {
    if (page.kind !== 'track') continue;
    labels.set(page.slug, page.nav || page.slug.replace(/^./, (c) => c.toUpperCase()));
  }
  return labels;
}

/**
 * Which track a page belongs to.
 *
 * Lessons, errors and concepts name it in front matter. A TRACK PAGE does not
 * — `track:` would be naming itself — so it is taken from its own slug, which
 * `loadPages()` has already rewritten from "index" to the URL segment. Without
 * this the 17 track pages index with a blank track and render as bare titles
 * in the results, which is green at build time and visible only in the panel.
 */
function trackOf(page) {
  if (page.track) return page.track;
  return page.kind === 'track' ? page.slug : '';
}

/**
 * Build the index object.
 *
 * Tuples rather than objects, and small dictionaries for `kind` and `track`:
 * spelling out five key names on 883 rows costs 47 KB raw for no information.
 * Both dictionaries are sorted rather than insertion-ordered, so the bytes —
 * and therefore the content hash — do not depend on the order the content tree
 * happened to be walked in.
 */
function buildIndex(pages, { withDescriptions = INCLUDE_DESCRIPTIONS } = {}) {
  const labels = trackLabels(pages);
  const labelOf = (page) => labels.get(trackOf(page)) || '';

  const kinds = [...new Set(pages.map((page) => page.kind))].sort();
  const tracks = [...new Set(pages.map(labelOf))].sort();

  const rows = pages.map((page) => {
    const row = [page.title];
    if (withDescriptions) row.push(page.description);
    row.push(tracks.indexOf(labelOf(page)), kinds.indexOf(page.kind), page.url);
    return row;
  });

  // `d` tells the client whether column 1 is a description or the track index,
  // so flipping INCLUDE_DESCRIPTIONS cannot silently misread every row.
  return { v: 1, d: withDescriptions ? 1 : 0, kinds, tracks, rows };
}

const brotli = (text) =>
  brotliCompressSync(Buffer.from(text, 'utf8'), {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
  }).length;

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

function main() {
  const pages = loadPages();
  const json = `${JSON.stringify(buildIndex(pages))}\n`;

  mkdirSync('assets/search', { recursive: true });
  const emitted = hashedName(SEARCH_INDEX_KEY, contentHash(json));
  writeFileSync(join('assets', emitted), json, 'utf8');

  // Merge rather than replace: build:assets wrote this manifest, and this step
  // adds one key to it. Running out of order would therefore drop the CSS and
  // JS entries, so say so rather than producing a manifest with one entry.
  if (!existsSync(MANIFEST_PATH)) {
    throw new Error(
      `${MANIFEST_PATH} is missing — build:search must run AFTER build:assets, ` +
        `which is the step that writes it.`,
    );
  }
  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  manifest[SEARCH_INDEX_KEY] = `/assets/${emitted.split(sep).join('/')}`;
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  const bytes = Buffer.byteLength(json, 'utf8');
  console.log(
    `build:search — ${pages.length} pages indexed (title, description, track, kind, url)`,
  );
  console.log(`  ${manifest[SEARCH_INDEX_KEY]}`);
  console.log(
    `  ${kb(bytes)} raw · ${kb(gzipSync(json, { level: 9 }).length)} gzip · ${kb(brotli(json))} brotli`,
  );

  // The cost of the description column, printed on every build so the trade is
  // never invisible. This is the one lever that halves the payload.
  const lean = `${JSON.stringify(buildIndex(pages, { withDescriptions: false }))}\n`;
  const leanBytes = Buffer.byteLength(lean, 'utf8');
  console.log(
    `  without descriptions it would be ${kb(leanBytes)} raw · ${kb(brotli(lean))} brotli ` +
      `(descriptions are ${(((brotli(json) - brotli(lean)) / brotli(json)) * 100).toFixed(0)}% of the download)`,
  );
  console.log('  fetched on first focus or first keypress — never on page load');
}

main();
