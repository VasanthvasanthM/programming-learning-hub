/**
 * Enforce the page contract on the BUILT pages.
 *
 * `content.js` validates the front matter; this validates what the body
 * actually produced. The two are not the same thing: front matter saying a
 * page is a lesson does not make the body contain a worked example, an
 * explanation of the mechanism, or a list of the mistakes.
 *
 * This file is the project's main insurance policy. "Inconsistent quality" is
 * the loudest complaint about the incumbent sites, and the only way not to
 * repeat it at several hundred pages is to make it unbuildable.
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { loadPages, pagesOfKind } from './content.js';

let checks = 0;
const failures = [];
const warnings = [];

function ok(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

function warn(condition, message) {
  checks += 1;
  if (!condition) warnings.push(message);
}

const pages = loadPages();

/** `/python/dictionaries/` → `python/dictionaries/index.html` */
function fileFor(url) {
  const clean = url.replace(/^\/+|\/+$/g, '');
  return clean === '' ? 'index.html' : join(clean, 'index.html');
}

const REVIEW_LIMIT_MONTHS = 18;

for (const page of pages) {
  const file = fileFor(page.url);
  ok(existsSync(file), `${page.file}: built page ${file} is missing`);
  if (!existsSync(file)) continue;

  const html = readFileSync(file, 'utf8');
  const where = page.url;

  // --- freshness -----------------------------------------------------------
  const reviewed = new Date(`${page.reviewed}T00:00:00Z`);
  const ageMonths = (Date.now() - reviewed.getTime()) / (1000 * 60 * 60 * 24 * 30.44);
  warn(
    ageMonths <= REVIEW_LIMIT_MONTHS,
    `${where}: last reviewed ${Math.round(ageMonths)} months ago (limit ${REVIEW_LIMIT_MONTHS})`,
  );
  if (page.kind !== 'home') {
    ok(
      /<time datetime="\d{4}-\d{2}-\d{2}">/.test(html),
      `${where}: review date is not a <time>`,
    );
  }

  // --- the answer-first promise --------------------------------------------
  if (['lesson', 'error', 'concept'].includes(page.kind)) {
    ok(/class="answer"/.test(html), `${where}: has no short-answer box`);
    const answerAt = html.indexOf('class="answer"');
    const proseAt = html.indexOf('class="prose"');
    ok(
      answerAt !== -1 && answerAt < proseAt,
      `${where}: the short answer must come before the body`,
    );
  }

  // --- a worked example ----------------------------------------------------
  if (['lesson', 'error', 'concept'].includes(page.kind)) {
    const blocks = (html.match(/class="code"/g) || []).length;
    ok(blocks >= 1, `${where}: has no code example`);
    const outputs = (html.match(/class="code-output"/g) || []).length;
    warn(
      outputs >= 1,
      `${where}: has ${blocks} code block(s) and no captured output — every example should show what it printed`,
    );
  }

  // --- the mechanism, and the mistakes -------------------------------------
  if (page.kind === 'lesson') {
    // Prefix, not exact: "Why it works — and why a copy is not enough" is a
    // legitimate heading. The section must exist and must be named
    // consistently; it need not be named identically.
    ok(
      /id="why-it-works/.test(html),
      `${where}: a lesson must have a "Why it works" section — that is the gap this site exists to fill`,
    );
    ok(
      /id="common-mistakes"/.test(html),
      `${where}: a lesson must have a "Common mistakes" section`,
    );
  }

  // --- the FAQ the structured data also describes ---------------------------
  if (['lesson', 'error', 'concept'].includes(page.kind)) {
    const items = (html.match(/class="faq__item"/g) || []).length;
    ok(items >= 3, `${where}: renders ${items} FAQ entries, want at least 3`);
    const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    if (ld) {
      const graph = JSON.parse(ld[1])['@graph'];
      const faq = graph.find((node) => node['@type'] === 'FAQPage');
      ok(Boolean(faq), `${where}: has visible FAQ markup but no FAQPage node`);
      if (faq) {
        ok(
          faq.mainEntity.length === items,
          `${where}: ${items} visible FAQ entries but ${faq.mainEntity.length} in the structured data`,
        );
      }
    }
  }

  // --- trust ---------------------------------------------------------------
  // The home page is a signpost, not a document: it carries no claim of its
  // own that a review date or a correction link would apply to.
  if (page.kind !== 'home') {
    ok(/class="trust"/.test(html), `${where}: has no author/review footer`);
    ok(/trust__report/.test(html), `${where}: has no "report an error" link`);
  }

  // --- heading order -------------------------------------------------------
  const levels = [...html.matchAll(/<h([1-6])[\s>]/g)].map((match) => Number(match[1]));
  let previous = 0;
  for (const level of levels) {
    if (previous !== 0) {
      ok(level <= previous + 1, `${where}: heading jumps from h${previous} to h${level}`);
    }
    previous = level;
  }

  // --- nothing unfinished, nothing region-locked ---------------------------
  // Case-sensitive for the markers: "todo" is a real word, TODO is a marker.
  ok(
    !/\b(TODO|FIXME)\b/.test(html) && !/\b(lorem ipsum|coming soon)\b/i.test(html),
    `${where}: contains a placeholder`,
  );
  // Only real links, not every occurrence of the text. A lesson that shows a
  // local server prints http://localhost in its output, which is content
  // rather than a link and must not fail the build.
  ok(
    !/href="http:\/\/(?!www\.w3\.org|schema\.org)/.test(html),
    `${where}: has a bare http:// link`,
  );

  // Raw HTML in a body is allowed (markdown-it runs with html: true, so that
  // <details> blocks work). An inline script or an on* handler is not: the
  // site's CSP is script-src 'self' with no hashes, so either would be
  // silently blocked in the browser and nowhere in this build.
  // Fenced blocks and inline code are CONTENT: the JavaScript track teaches
  // <script> tags and the HTML track teaches onclick, and neither is markup
  // this page executes. Strip them before looking.
  const prose = page.body
    .replace(/^```[\s\S]*?^```/gm, '')
    .replace(/`[^`]*`/g, '');
  ok(
    !/<script[\s>]/i.test(prose),
    `${where}: body contains an inline <script> outside a code block, which script-src 'self' blocks`,
  );
  ok(
    !/<[a-z][^>]*\son[a-z]+\s*=\s*["']/i.test(prose),
    `${where}: body has an inline event handler (on...=) outside a code block, which CSP blocks`,
  );

  // Writing for a worldwide readership (BUILD-PLAN §3.4): a date written
  // numerically is read two different ways in two different halves of the
  // world, so the visible ones must be spelled out.
  //
  // Code blocks are exempt, for the same reason http://localhost is exempt
  // above: a date inside an example is verbatim data the reader is meant to
  // type or to see printed back, not a date being presented to them. The SQL
  // data-types lesson teaches this exact ambiguity by SHOWING '09/03/2026'
  // sorting wrongly, which it cannot do if the checker forbids the string.
  const text = html.replace(/<pre[\s\S]*?<\/pre>/g, ' ').replace(/<[^>]+>/g, ' ');
  ok(
    !/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/.test(text),
    `${where}: contains a numeric date (write "18 December 2026" instead)`,
  );
  for (const term of ['CTC', 'fresher', 'placement season', 'crore', 'lakh']) {
    ok(
      !new RegExp(`\\b${term}\\b`, 'i').test(text),
      `${where}: uses the region-specific term "${term}"`,
    );
  }

  // --- outbound links ------------------------------------------------------
  for (const match of html.matchAll(/<a [^>]*href="https?:\/\/[^"]*"[^>]*>/g)) {
    ok(/rel="/.test(match[0]), `${where}: an outbound link has no rel attribute`);
  }

  // --- internal links resolve ----------------------------------------------
  for (const match of html.matchAll(/href="(\/[^"#?]*)"/g)) {
    const target = match[1];
    if (target.startsWith('/assets/')) continue;
    const targetFile = fileFor(target);
    ok(existsSync(targetFile), `${where}: links to ${target}, which is not built`);
  }
}

// --- track integrity -------------------------------------------------------

for (const track of pagesOfKind(pages, 'track')) {
  const lessons = pagesOfKind(pages, 'lesson').filter((page) => page.track === track.slug);
  ok(lessons.length > 0, `${track.url}: a track with no lessons`);

  const orders = lessons.map((lesson) => Number(lesson.order));
  ok(
    new Set(orders).size === orders.length,
    `${track.url}: two lessons share an order value (${orders.join(', ')})`,
  );

  const html = readFileSync(fileFor(track.url), 'utf8');
  for (const lesson of lessons) {
    ok(
      html.includes(`href="${lesson.url}"`),
      `${track.url}: does not link to ${lesson.url} — an orphan page`,
    );
  }

  // Concept and error pages are not part of the numbered path, but the track
  // index is still their only parent: unlinked, they are two clicks from
  // nowhere and the reachability check below is the only thing that would
  // notice.
  for (const kind of ['concept', 'error']) {
    for (const extra of pagesOfKind(pages, kind).filter((p) => p.track === track.slug)) {
      ok(
        html.includes(`href="${extra.url}"`),
        `${track.url}: does not link to ${extra.url} — an orphan ${kind} page`,
      );
    }
  }
}

// Every content page must be reachable from the home page in at most two clicks.
const home = readFileSync('index.html', 'utf8');
const firstHop = new Set([...home.matchAll(/href="(\/[^"#?]*)"/g)].map((match) => match[1]));
const secondHop = new Set(firstHop);
for (const hop of firstHop) {
  const file = fileFor(hop);
  if (!existsSync(file)) continue;
  for (const match of readFileSync(file, 'utf8').matchAll(/href="(\/[^"#?]*)"/g)) {
    secondHop.add(match[1]);
  }
}
for (const page of pages) {
  if (page.url === '/') continue;
  ok(secondHop.has(page.url), `${page.url}: not reachable from the home page in two clicks`);
}

// --- report ----------------------------------------------------------------

if (warnings.length) {
  console.warn(`check:content — ${warnings.length} warning(s):`);
  for (const warning of warnings) console.warn(`  ! ${warning}`);
}

if (failures.length) {
  console.error(`\ncheck:content — ${failures.length} failure(s) of ${checks} checks:\n`);
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  process.exit(1);
}

console.log(`check:content — ${checks} checks passed across ${pages.length} content pages`);
