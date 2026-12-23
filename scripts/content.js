/**
 * Loading and validating the content tree.
 *
 * One Markdown file per page under `content/`, with YAML-ish front matter.
 * The parser is deliberately hand-written and dependency-free: the front
 * matter this project uses is flat scalars plus two list shapes, and a full
 * YAML parser would accept a great deal this build should reject.
 *
 * Everything that makes a page valid is enforced HERE, at load time, so a
 * malformed page fails the build instead of shipping. The page contract in
 * BUILD-PLAN.md §3.3 is the spec; `scripts/check-content.js` re-checks the
 * rendered output, because front matter being present is not the same as the
 * body actually containing the sections.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export const CONTENT_DIR = 'content';

/** Page kinds, and which layout renders each. */
export const KINDS = Object.freeze([
  'lesson',
  'error',
  'track',
  'home',
  'reference',
  // A short page answering one conceptual question -- "why is X like this" or
  // "X vs Y". Not part of the numbered path, so it carries no `order` and is
  // listed in its own section of the track index rather than a block.
  'concept',
]);

/** Front-matter keys every page must carry, whatever its kind. */
const REQUIRED = Object.freeze(['title', 'description', 'kind', 'reviewed']);

/**
 * Keys allowed on top of the required ones. An unknown key is an error rather
 * than ignored: a typo in a key name is otherwise a silently missing feature
 * (`revieved:` would leave the page undated and the build green).
 */
const OPTIONAL = Object.freeze([
  'slug',
  'track',
  'block',
  'order',
  'runtime',
  'version',
  'tested',
  'faq',
  'related',
  'prev',
  'next',
  'tags',
  'answer',
  'noindex',
  'ads',
  // Label for the top nav, when the slug does not capitalise correctly.
  // `javascript` -> "Javascript" is wrong; the language is "JavaScript".
  'nav',
  // Extra assets for one page only. The playground needs ~700 KB of WASM and
  // a worker that the other 400 pages must not pay for, so they are opted in
  // per page rather than emitted site-wide. Values are LOGICAL manifest keys
  // (`js/playground.js`), and asset() throws on an unknown one — so a typo
  // fails the build instead of 404ing in production.
  'scripts',
  'styles',
]);

const ALLOWED = new Set([...REQUIRED, ...OPTIONAL]);

/** `2026-12-18` — a real date, not a free-text month. */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Slugs are lower-case, hyphenated, no leading or trailing hyphen. */
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function fail(file, message) {
  throw new Error(`${file}: ${message}`);
}

/**
 * Split `---\n…\n---\n` off the top of a file.
 *
 * A file without front matter is an error, not a plain page: every page in
 * this project needs at least a title, a description and a review date.
 */
function splitFrontMatter(raw, file) {
  const normalised = raw.replace(/^﻿/, '').replace(/\r\n/g, '\n');
  if (!normalised.startsWith('---\n')) {
    fail(file, 'missing front matter (the file must start with ---)');
  }
  const end = normalised.indexOf('\n---\n', 3);
  if (end === -1) {
    fail(file, 'front matter is not closed with ---');
  }
  return {
    front: normalised.slice(4, end + 1),
    body: normalised.slice(end + 5).trim(),
  };
}

/** `"quoted"` or `'quoted'` → bare. Nothing else is unescaped. */
function unquote(value) {
  const trimmed = value.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

/**
 * Parse the flat subset of YAML this project uses:
 *
 *   key: value
 *   list:
 *     - item
 *     - item
 *   faq:
 *     - question: ...
 *       answer: ...
 *
 * Indentation is two spaces. Tabs are rejected outright, because a tab in
 * front matter is the kind of thing that parses differently in every tool.
 */
function parseFrontMatter(front, file) {
  if (front.includes('\t')) fail(file, 'front matter contains a tab; use two spaces');

  const out = {};
  const lines = front.split('\n');
  let key = null;
  let list = null;

  const flush = () => {
    if (key !== null && list !== null) out[key] = list;
    key = null;
    list = null;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue;

    const indent = line.length - line.trimStart().length;

    if (indent === 0) {
      flush();
      const colon = line.indexOf(':');
      if (colon === -1) fail(file, `front matter line ${i + 1} has no colon: "${line}"`);
      const name = line.slice(0, colon).trim();
      const value = line.slice(colon + 1).trim();
      if (!ALLOWED.has(name)) {
        fail(file, `unknown front-matter key "${name}" (allowed: ${[...ALLOWED].sort().join(', ')})`);
      }
      if (value === '') {
        key = name;
        list = [];
      } else {
        out[name] = unquote(value);
      }
      continue;
    }

    if (key === null) fail(file, `front matter line ${i + 1} is indented under nothing`);

    const trimmed = line.trim();

    if (trimmed.startsWith('- ')) {
      const item = trimmed.slice(2).trim();
      const colon = item.indexOf(':');
      // `- question: ...` opens an object entry; a bare `- item` is a scalar.
      if (colon > 0 && /^[a-z]+$/.test(item.slice(0, colon))) {
        list.push({ [item.slice(0, colon)]: unquote(item.slice(colon + 1)) });
      } else {
        list.push(unquote(item));
      }
      continue;
    }

    // A continuation key belonging to the object opened by the last `- `.
    const last = list[list.length - 1];
    if (!last || typeof last !== 'object') {
      fail(file, `front matter line ${i + 1} continues a list item that is not an object`);
    }
    const colon = trimmed.indexOf(':');
    if (colon === -1) fail(file, `front matter line ${i + 1} has no colon: "${trimmed}"`);
    last[trimmed.slice(0, colon).trim()] = unquote(trimmed.slice(colon + 1));
  }

  flush();
  return out;
}

/**
 * The checks that make a page publishable.
 *
 * Description length is bounded on both sides: too short and the snippet is
 * padded by Google, too long and it is cut mid-sentence. 110-165 is what
 * survives intact.
 */
function validate(page, file) {
  for (const name of REQUIRED) {
    if (!page[name]) fail(file, `front matter is missing "${name}"`);
  }

  if (!KINDS.includes(page.kind)) {
    fail(file, `kind must be one of ${KINDS.join(', ')}, got "${page.kind}"`);
  }

  if (!DATE_RE.test(page.reviewed)) {
    fail(file, `reviewed must be YYYY-MM-DD, got "${page.reviewed}"`);
  }
  const reviewed = new Date(`${page.reviewed}T00:00:00Z`);
  if (Number.isNaN(reviewed.getTime())) fail(file, `reviewed is not a real date: "${page.reviewed}"`);
  if (reviewed.getTime() > Date.now() + 86_400_000) {
    fail(file, `reviewed is in the future: "${page.reviewed}"`);
  }

  const desc = page.description.length;
  if (desc < 110 || desc > 165) {
    fail(file, `description must be 110-165 characters, got ${desc}`);
  }

  if (!SLUG_RE.test(page.slug)) fail(file, `slug "${page.slug}" is not lower-case-hyphenated`);

  if (page.title.length > 70) {
    fail(file, `title must be 70 characters or fewer, got ${page.title.length}`);
  }

  // Every content page answers the query before it explains it.
  if (page.kind !== 'home' && page.kind !== 'track') {
    if (!page.answer) fail(file, 'front matter is missing "answer" (the short answer box)');
    const answer = page.answer.length;
    if (answer < 80 || answer > 400) {
      fail(file, `answer must be 80-400 characters, got ${answer}`);
    }
  }

  // FAQ entries feed faqNode() in seo.js, which reads {question, answer} or
  // {q, a}. This project uses the long shape, enforced here so a page cannot
  // ship a Question with no name — which is green at build time and only shows
  // up in Search Console months later.
  if (page.faq) {
    if (!Array.isArray(page.faq)) fail(file, 'faq must be a list');
    if ((page.kind === 'lesson' || page.kind === 'concept') && page.faq.length < 3) {
      fail(file, `a ${page.kind} needs at least 3 faq entries, got ${page.faq.length}`);
    }
    page.faq.forEach((entry, i) => {
      if (typeof entry !== 'object') fail(file, `faq[${i}] must have question: and answer:`);
      if (!entry.question) fail(file, `faq[${i}] is missing "question"`);
      if (!entry.answer) fail(file, `faq[${i}] is missing "answer"`);
      if ('q' in entry || 'a' in entry) {
        fail(file, `faq[${i}] uses the {q, a} shape; this project uses {question, answer}`);
      }
    });
  } else if (page.kind === 'lesson' || page.kind === 'concept') {
    fail(file, `a ${page.kind} needs at least 3 faq entries`);
  }

  if (page.order !== undefined && !/^\d+$/.test(String(page.order))) {
    fail(file, `order must be a whole number, got "${page.order}"`);
  }

  if (page.ads !== undefined && !['on', 'off'].includes(page.ads)) {
    fail(file, `ads must be "on" or "off", got "${page.ads}"`);
  }

  for (const key of ['scripts', 'styles']) {
    if (page[key] === undefined) continue;
    if (!Array.isArray(page[key])) fail(file, `${key} must be a list of asset paths`);
    page[key].forEach((entry, i) => {
      if (typeof entry !== 'string' || !entry.trim()) {
        fail(file, `${key}[${i}] must be a non-empty asset path`);
      }
    });
  }

  if (page.body.length < 400 && page.kind !== 'home') {
    fail(file, `body is only ${page.body.length} characters; a page this thin is a stub`);
  }

  // TODO and FIXME are matched case-SENSITIVELY, because the uppercase form is
  // the marker convention while the lowercase word is ordinary vocabulary — a
  // task list with a "todo" status is not an unfinished page.
  if (/\b(TODO|FIXME)\b/.test(page.body) || /\b(lorem ipsum|coming soon)\b/i.test(page.body)) {
    fail(file, 'body contains a placeholder (TODO / FIXME / lorem ipsum / coming soon)');
  }
}

/** Every `.md` under `content/`, depth-first, in stable order. */
function walk(dir, found = []) {
  for (const entry of readdirSync(dir).sort()) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, found);
    else if (entry.endsWith('.md')) found.push(path);
  }
  return found;
}

/**
 * The URL a file is served at.
 *
 * `content/python/lessons/dictionaries.md` → `/python/dictionaries/`
 * `content/python/errors/keyerror.md`      → `/python/errors/keyerror/`
 * `content/python/index.md`                → `/python/`
 * `content/index.md`                       → `/`
 *
 * `lessons/` is a folder for the author's benefit and does not appear in the
 * URL: a lesson is the track's main content, so `/python/dictionaries/` reads
 * better and is shorter than `/python/lessons/dictionaries/`.
 */
function urlFor(file, slug) {
  const parts = relative(CONTENT_DIR, file).split(sep);
  parts.pop();
  const segments = parts.filter((part) => part !== 'lessons');
  if (slug === 'index') return segments.length ? `/${segments.join('/')}/` : '/';
  return `/${[...segments, slug].join('/')}/`;
}

/**
 * Load every page, validated, sorted by URL.
 *
 * Throws on the first invalid page. A content site's build should not be able
 * to succeed with a broken page in it — that is the whole point of the page
 * contract being machine-checked rather than remembered.
 */
export function loadPages() {
  const files = walk(CONTENT_DIR);
  const pages = [];
  const seen = new Map();

  for (const file of files) {
    const raw = readFileSync(file, 'utf8');
    const { front, body } = splitFrontMatter(raw, file);
    const page = parseFrontMatter(front, file);

    page.file = file;
    page.body = body;
    page.slug = page.slug || file.split(sep).pop().replace(/\.md$/, '');
    page.url = urlFor(file, page.slug);

    // A track's file is `content/<track>/index.md`, so its filename slug is
    // "index" — useless as an identity. Lessons name their track by its URL
    // segment (`track: python`), so the track takes the same name. Without
    // this the two never match: the track page renders an empty lesson list,
    // every lesson becomes an orphan, and nothing fails loudly.
    if (page.kind === 'track') {
      const segments = page.url.replace(/^\/+|\/+$/g, '').split('/');
      page.slug = segments[segments.length - 1] || 'index';
    }

    validate(page, file);

    if (seen.has(page.url)) {
      fail(file, `URL ${page.url} is already used by ${seen.get(page.url)}`);
    }
    seen.set(page.url, file);

    pages.push(page);
  }

  if (pages.length === 0) throw new Error('content/ has no pages');

  return pages.sort((a, b) => a.url.localeCompare(b.url));
}

/** Pages of one kind, in track order where they have one. */
export function pagesOfKind(pages, kind) {
  return pages
    .filter((page) => page.kind === kind)
    .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0) || a.url.localeCompare(b.url));
}
