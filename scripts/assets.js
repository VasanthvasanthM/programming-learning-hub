/**
 * The asset pipeline: minify, content-hash, and record what was emitted.
 *
 * Hand-written CSS and JS live in `src/`. The build emits them into `assets/`
 * under a content-addressed name — `app.4f2a9b1c.css` — and writes a manifest
 * so the page templates can reference the hashed name.
 *
 * WHY HASH AT ALL. `_headers` serves `/assets/*` with
 * `max-age=31536000, immutable`, which promises the browser the bytes at that
 * URL will never change. With an unhashed name that promise is a lie: the next
 * deploy changes app.css and every returning reader keeps the old stylesheet
 * for up to a year, with no way to invalidate it. Hashing makes the promise
 * true — a changed file is a new URL — and that is what lets the cache header
 * stay maximally aggressive.
 *
 * WHY THE MINIFIERS ARE DELIBERATELY TIMID. Both are string-aware comment
 * strippers and whitespace collapsers, and nothing more. They do not rename,
 * reorder, or tighten around operators, because this stylesheet contains two
 * constructs that a naive minifier silently destroys:
 *
 *   calc(100vh - 58px)        the spaces around `-` are REQUIRED by CSS
 *   .prose :not(pre) > code   the space before `:` is a descendant combinator;
 *                             removing it means `.prose:not(pre)`, a wholly
 *                             different selector
 *
 * Both would still parse, produce no error, and quietly restyle the site. The
 * win from aggressive minification is ~1 KB after brotli; the risk is a
 * visually broken site that every automated check passes. Not a good trade.
 */

import { createHash } from 'node:crypto';

/**
 * Strip CSS comments without being fooled by a comment sequence inside a
 * string, then collapse whitespace.
 *
 * Only whitespace that cannot be load-bearing is removed: runs collapse to a
 * single space, and the space is dropped after `{`, `;` and `,` and on both
 * sides of `}`. Spaces around `:`, `-`, `+`, `>` and `~` are left exactly as
 * written, for the reasons in the file header.
 */
export function minifyCss(source) {
  let out = '';
  let i = 0;

  while (i < source.length) {
    const char = source[i];

    // A string: copy it through verbatim, comment markers and all.
    if (char === '"' || char === "'") {
      let j = i + 1;
      while (j < source.length && !(source[j] === char && source[j - 1] !== '\\')) j += 1;
      out += source.slice(i, j + 1);
      i = j + 1;
      continue;
    }

    if (char === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end === -1 ? source.length : end + 2;
      // A comment between two tokens must not glue them together.
      out += ' ';
      continue;
    }

    out += char;
    i += 1;
  }

  return out
    .replace(/\s+/g, ' ')
    .replace(/([{;,])\s/g, '$1')
    .replace(/\s*}\s*/g, '}')
    .replace(/\s*{/g, '{')
    .replace(/;}/g, '}')
    .trim();
}

/**
 * Strip JS comments conservatively.
 *
 * Whole-line comments and leading indentation go; anything sharing a line with
 * code is left alone. A trailing `// …` is only removed from a line with no
 * quote or slash of its own, which is the one case where it cannot be inside a
 * string or a regular expression literal.
 *
 * No statement-level rewriting, no renaming. These four files total under 9 KB
 * and are served once per year per reader; cleverness here buys nothing and
 * can break the theme switch, which runs before first paint.
 */
export function minifyJs(source) {
  const lines = [];
  let inBlockComment = false;

  for (const raw of source.split('\n')) {
    const line = raw.trim();

    if (inBlockComment) {
      if (line.includes('*/')) {
        inBlockComment = false;
        const after = line.slice(line.indexOf('*/') + 2).trim();
        if (after !== '') lines.push(after);
      }
      continue;
    }

    if (line === '') continue;

    if (line.startsWith('/*')) {
      if (!line.includes('*/')) inBlockComment = true;
      continue;
    }

    if (line.startsWith('//')) continue;

    // Safe only when the line cannot contain a string or a regex literal.
    const safeToTrim = !/['"`/]/.test(line.replace(/\/\/.*$/, ''));
    lines.push(safeToTrim ? line.replace(/\s*\/\/.*$/, '').trim() : line);
  }

  return lines.join('\n');
}

/** First 8 hex characters of the sha256 — enough for cache busting. */
export function contentHash(contents) {
  return createHash('sha256').update(contents).digest('hex').slice(0, 8);
}

/**
 * `css/app.css` → `css/app.4f2a9b1c.css`
 *
 * The hash goes before the extension rather than after, so the file still has
 * a `.css` extension and every server, CDN and audit tool infers the right
 * media type without being told.
 */
export function hashedName(logicalPath, hash) {
  const dot = logicalPath.lastIndexOf('.');
  return `${logicalPath.slice(0, dot)}.${hash}${logicalPath.slice(dot)}`;
}

export const MANIFEST_PATH = 'assets/manifest.json';
