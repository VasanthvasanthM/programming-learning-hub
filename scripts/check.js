/**
 * Audit the BUILT SITE, not the sources.
 *
 * A green build proves the scripts ran, not that the artefact is right. This
 * reads the generated HTML off disk and asserts the invariants that have
 * actually broken in this estate before:
 *
 *   - a class the markup asks for that no stylesheet defines (24 of them
 *     shipped across 175 pages once)
 *   - a localStorage key one file reads and nothing writes
 *   - a footer year rendered "2,026" by locale formatting
 *   - an asset referenced by a path that is not on disk
 *   - an inline script, which would need a CSP hash and therefore make the
 *     output depend on the checkout's line endings
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

let checks = 0;
const failures = [];

function ok(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

/** Every built page on disk. */
function builtPages(dir = '.', found = []) {
  for (const entry of readdirSync(dir)) {
    if (['node_modules', 'scripts', 'content', 'docs', 'src', '.git'].includes(entry)) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) builtPages(path, found);
    else if (entry.endsWith('.html')) found.push(path);
  }
  return found;
}

const pages = builtPages();
// Read the SOURCE, not the emitted file: the class-usage audit below is
// about what the stylesheet defines, which minification must not change.
// Reading src/ also means this check cannot be fooled by a stale asset/.
// Every stylesheet, not only app.css: a page may opt into its own via the
// `styles:` front matter, and a class defined there is still defined.
const css = readdirSync('src/css')
  .filter((name) => name.endsWith('.css'))
  .sort()
  .map((name) => readFileSync(join('src/css', name), 'utf8'))
  .join(String.fromCharCode(10));

ok(pages.length > 0, 'no built pages found — run npm run build first');

// ---------------------------------------------------------------- per page

for (const path of pages) {
  const html = readFileSync(path, 'utf8');
  const is404 = path === '404.html';

  ok(/<!doctype html>/i.test(html), `${path}: missing doctype`);
  ok(/<html lang="en">/.test(html), `${path}: <html> has no lang="en"`);
  ok(/<meta charset="utf-8" \/>/.test(html), `${path}: missing charset`);
  ok(/name="viewport"/.test(html), `${path}: missing viewport meta`);

  const titles = html.match(/<title>/g) || [];
  ok(titles.length === 1, `${path}: expected 1 <title>, found ${titles.length}`);

  const h1s = html.match(/<h1[\s>]/g) || [];
  ok(h1s.length === 1, `${path}: expected exactly 1 <h1>, found ${h1s.length}`);

  if (!is404) {
    const desc = html.match(/<meta name="description" content="([^"]*)"/);
    ok(desc !== null, `${path}: missing meta description`);
    if (desc) {
      const length = desc[1].length;
      ok(
        length >= 110 && length <= 170,
        `${path}: meta description is ${length} characters (want 110-170)`,
      );
    }

    ok(/<link rel="canonical" href="https:\/\//.test(html), `${path}: missing canonical`);
    ok(/property="og:title"/.test(html), `${path}: missing og:title`);
    ok(/property="og:image"/.test(html), `${path}: missing og:image`);
    ok(/name="robots"/.test(html), `${path}: missing robots meta`);
    ok(
      /<script type="application\/ld\+json">/.test(html),
      `${path}: missing structured data`,
    );
  }

  // English-only: a single-locale site must emit no alternates at all.
  ok(!/hreflang/.test(html), `${path}: emits hreflang, but this site has one locale`);

  // Inline scripts. A JSON-LD block is data, not script: `type` is not a
  // JavaScript MIME type, so script-src does not apply to it.
  const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>/g)].filter(
    (match) => !/type="application\/(ld\+json|json)"/.test(match[1]),
  );
  ok(inline.length === 0, `${path}: has ${inline.length} inline <script> block(s)`);

  // Referenced local assets must exist.
  for (const match of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
    const asset = match[1].replace(/^\//, '');
    ok(existsSync(asset), `${path}: references ${match[1]} which is not on disk`);
  }

  // Every CSS and JS reference must carry a content hash.
  //
  // `_headers` serves /assets/* as immutable for a year. An unhashed name
  // under that header is a promise the build cannot keep: the next deploy
  // changes the bytes and returning readers keep the old file. A template that
  // was not converted to asset() would still resolve on disk — the source
  // files are gone, so it would not — but a future one that hard-codes a path
  // again must fail here rather than at the reader's cache.
  for (const match of html.matchAll(/(?:src|href)="(\/assets\/(?:css|js)\/[^"]+)"/g)) {
    ok(
      /\.[0-9a-f]{8}\.(?:css|js)$/.test(match[1]),
      `${path}: ${match[1]} has no content hash, but /assets/* is served immutable`,
    );
  }

  // Social images are absolute URLs, so the /assets/ loop above does not see
  // them. Resolve them against the files on disk: eight projects in this
  // estate pointed 224 legal pages at an og:image path that 404s, and nothing
  // revealed it — the markup is well formed and the build is green.
  for (const match of html.matchAll(/(?:property|name)="(?:og|twitter):image" content="([^"]+)"/g)) {
    const local = match[1].replace(/^https?:\/\/[^/]+\//, '');
    ok(existsSync(local), `${path}: ${match[1]} is not a file on disk`);
  }

  // The footer year, which must not be formatted as a quantity.
  const year = html.match(/data-year>([^<]*)</);
  if (year) {
    ok(/^\d{4}$/.test(year[1]), `${path}: footer year is "${year[1]}" (expected four digits)`);
  }

  // Structured data must parse and carry no nulls.
  const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if (ld) {
    let graph = null;
    try {
      graph = JSON.parse(ld[1]);
    } catch (error) {
      failures.push(`${path}: structured data is not valid JSON (${error.message})`);
    }
    checks += 1;
    if (graph) {
      ok(Array.isArray(graph['@graph']), `${path}: structured data is not a single @graph`);
      // Walk for an actual null VALUE. A substring search for "null" also
      // matches the word inside legitimate prose — the JavaScript pages
      // discuss `null` constantly — which made this a false positive on every
      // one of them. The estate's original bug was `[null, null]` in an
      // array, so look for the value rather than the characters.
      const hasNullValue = (node) => {
        if (node === null) return true;
        if (Array.isArray(node)) return node.some(hasNullValue);
        if (typeof node === 'object') return Object.values(node).some(hasNullValue);
        return false;
      };
      ok(
        !hasNullValue(graph),
        `${path}: structured data contains a null value (a missing key became null)`,
      );
      for (const node of graph['@graph'] || []) {
        ok(Boolean(node['@id']), `${path}: a ${node['@type']} node has no @id`);
        if (node['@type'] === 'FAQPage') {
          for (const q of node.mainEntity || []) {
            ok(Boolean(q.name), `${path}: an FAQ Question has no name`);
            ok(Boolean(q.acceptedAnswer?.text), `${path}: an FAQ Answer has no text`);
          }
        }
      }
    }
  }
}

// -------------------------------------------------- classes the CSS defines

/**
 * Assert every class the markup applies exists in the stylesheet.
 *
 * This is the check that would have caught 24 undefined component classes
 * across 175 pages in another project in this estate, and it is cheap.
 */
const defined = new Set([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((match) => match[1]));
const used = new Set();
for (const path of pages) {
  // Strip highlighted code before collecting classes. Inside a code block the
  // class names are highlight.js's own token scopes (`hljs-title`, but also
  // `function_` and `invoke__`), which are the highlighter's vocabulary rather
  // than this project's components — asserting the stylesheet names each one
  // individually would be asserting the library's internals.
  const html = readFileSync(path, 'utf8')
    .replace(/<pre class="code__body">[\s\S]*?<\/pre>/g, '')
    .replace(/<div class="code-output">[\s\S]*?<\/div>/g, '');
  for (const match of html.matchAll(/class="([^"]+)"/g)) {
    for (const name of match[1].split(/\s+/)) if (name) used.add(name);
  }
}
// Classes applied by JS rather than by the build.
for (const name of ['is-done', 'is-current']) used.add(name);

// The highlighter's output still has to be styled, so assert that directly.
ok(/\.hljs-keyword/.test(css), 'stylesheet defines no .hljs-* token rules');

for (const name of used) {
  ok(defined.has(name), `class "${name}" is used in the markup but defined in no stylesheet rule`);
}

// ------------------------------------------- storage keys: read vs written

/**
 * Extract the localStorage keys each script reads and writes, and assert the
 * two sets match. A key one file reads and no file writes is not an error at
 * runtime: the value is absent, no catch is entered, nothing logs, and the
 * feature silently never works.
 */
const jsFiles = readdirSync('src/js').filter((name) => name.endsWith('.js'));
const readKeys = new Set();
const writtenKeys = new Set();

for (const name of jsFiles) {
  const source = readFileSync(join('src/js', name), 'utf8');
  const constants = new Map(
    [...source.matchAll(/var\s+([A-Z_]+)\s*=\s*'([^']+)'/g)].map((m) => [m[1], m[2]]),
  );
  const resolve = (token) => constants.get(token) || token.replace(/^'|'$/g, '');

  for (const match of source.matchAll(/localStorage\.getItem\(\s*([^)]+?)\s*\)/g)) {
    readKeys.add(resolve(match[1].trim()));
  }
  for (const match of source.matchAll(/localStorage\.(?:setItem|removeItem)\(\s*([^,)]+)/g)) {
    writtenKeys.add(resolve(match[1].trim()));
  }
}

for (const key of readKeys) {
  ok(writtenKeys.has(key), `localStorage key "${key}" is read but never written`);
}
for (const key of writtenKeys) {
  ok(readKeys.has(key), `localStorage key "${key}" is written but never read`);
}

// --------------------------------------------------------------- root files

for (const file of ['sitemap.xml', 'robots.txt', '_headers', '404.html', 'index.html']) {
  ok(existsSync(file), `${file} is missing — did build:sitemap run?`);
}

if (existsSync('_headers')) {
  const headers = readFileSync('_headers', 'utf8');
  ok(/Content-Security-Policy:/.test(headers), '_headers has no CSP');
  ok(!/unsafe-inline/.test(headers), '_headers allows unsafe-inline');

  // 'wasm-unsafe-eval' is NOT 'unsafe-eval'. It permits compiling WebAssembly
  // and nothing else — no eval, no new Function — so the SQL playground can
  // have it while the ban on real unsafe-eval stands. Stripping the narrow
  // token before testing keeps both facts checkable.
  ok(
    !/(^|[^-])unsafe-eval/.test(headers.replace(/'wasm-unsafe-eval'/g, '')),
    '_headers allows unsafe-eval',
  );

  // The duplicate-directive check must run PER POLICY. There are two blocks
  // now — /sql/playground/* and /* — and a directive appearing once in each
  // is correct, while a directive repeated inside one policy is silently
  // ignored by the browser rather than merged.
  for (const match of headers.matchAll(/Content-Security-Policy: (.*)/g)) {
    const names = match[1]
      .split(';')
      .map((part) => part.trim().split(/\s+/)[0])
      .filter(Boolean);
    const dupes = names.filter((name, i) => names.indexOf(name) !== i);
    ok(dupes.length === 0, `one _headers CSP repeats ${[...new Set(dupes)].join(', ')}`);
  }

  // The widened policy must be scoped. A site-wide 'wasm-unsafe-eval' would
  // hand 400 pages a permission one page needs.
  if (/wasm-unsafe-eval/.test(headers)) {
    const blocks = headers.split(/\n\n+/);
    const widened = blocks.filter((block) => block.includes('wasm-unsafe-eval'));
    ok(
      widened.every((block) => block.startsWith('/sql/playground')),
      "'wasm-unsafe-eval' is granted outside /sql/playground/",
    );
    ok(
      !blocks.some((block) => block.startsWith('/*') && block.includes('wasm-unsafe-eval')),
      "the site-wide CSP grants 'wasm-unsafe-eval'",
    );
  }
}

if (existsSync('sitemap.xml')) {
  const xml = readFileSync('sitemap.xml', 'utf8');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  ok(locs.length > 0, 'sitemap.xml has no <loc> entries');
  const seen = new Set();
  for (const loc of locs) {
    ok(!seen.has(loc), `sitemap.xml lists ${loc} twice`);
    seen.add(loc);
    ok(loc.endsWith('/'), `sitemap.xml entry ${loc} has no trailing slash`);
  }
  // Every indexable built page must be listed, and nothing else.
  for (const path of pages) {
    if (path === '404.html') continue;
    const html = readFileSync(path, 'utf8');
    if (/name="robots" content="noindex/.test(html)) continue;
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/);
    if (canonical) {
      ok(seen.has(canonical[1]), `sitemap.xml is missing ${canonical[1]}`);
    }
  }
}

// --------------------------------------------- ads: dormant means dormant

const adsOn = process.env.ADSENSE_ID ? true : false;
for (const path of pages) {
  const html = readFileSync(path, 'utf8');
  const hasAds = /adsbygoogle/.test(html);
  const isLegal = /^(about|contact|privacy|terms)[\\/]/.test(path);
  if (!adsOn) {
    ok(!hasAds, `${path}: carries ad markup but ADSENSE_ID is unset`);
  } else if (isLegal) {
    ok(!hasAds, `${path}: legal pages must never carry ads`);
  }
}
if (!adsOn) ok(!existsSync('ads.txt'), 'ads.txt exists but ADSENSE_ID is unset');

// ---------------------------------------------------------------- report

if (failures.length) {
  console.error(`check — ${failures.length} failure(s) of ${checks} checks:\n`);
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  process.exit(1);
}

console.log(`check — ${checks} checks passed across ${pages.length} built pages`);
