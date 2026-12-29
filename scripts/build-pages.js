/**
 * Turn `content/**.md` into the built site.
 *
 * Four layouts — lesson, error, track, home — all sharing one shell. A page's
 * `kind` picks the layout; nothing else about a page chooses its own markup,
 * which is what keeps several hundred pages consistent.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { loadPages, pagesOfKind } from './content.js';
import { SITE_NAME, SITE_TAGLINE, USING_PLACEHOLDER_URL, SITE_URL, ADS_ENABLED } from './site.config.js';
import {
  adSlot,
  escapeHtml,
  faqMarkup,
  humanDate,
  injectMidSlot,
  renderMarkdown,
  shell,
  tocMarkup,
  trustMarkup,
} from './render.js';

const OUT = '.';

/** `/python/dictionaries/` → `python/dictionaries/index.html` */
function outputPath(url) {
  const clean = url.replace(/^\/+|\/+$/g, '');
  return clean === '' ? join(OUT, 'index.html') : join(OUT, clean, 'index.html');
}

function write(url, html) {
  const path = outputPath(url);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, html, 'utf8');
  return path;
}

/** Breadcrumb trail from the URL, with readable names. */
function trailFor(page, pages) {
  const trail = [{ name: 'Home', path: '/' }];
  const segments = page.url.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);

  let path = '';
  segments.forEach((segment, index) => {
    path += `/${segment}`;
    const isLast = index === segments.length - 1;
    const match = pages.find((candidate) => candidate.url === `${path}/`);
    trail.push({
      name: isLast ? page.title : match?.title || titleCase(segment),
      path: `${path}/`,
    });
  });

  return trail;
}

function titleCase(slug) {
  return slug.replace(/-/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

function answerBox(page) {
  return [
    '<div class="answer">',
    '<h2 class="answer__label" id="short-answer">Short answer</h2>',
    `<p>${escapeHtml(page.answer)}</p>`,
    '</div>',
  ].join('');
}

function metaRow(page) {
  const bits = [];
  if (page.tested === 'yes') bits.push('<span class="badge badge--ok">✓ code tested</span>');
  if (page.version) bits.push(`<span class="badge badge--ver">${escapeHtml(page.version)}</span>`);
  bits.push(
    `<span class="meta__date">Last reviewed <time datetime="${page.reviewed}">${humanDate(
      page.reviewed,
    )}</time></span>`,
  );
  return `<p class="meta">${bits.join('')}</p>`;
}

/** Previous and next inside a track, by `order`. */
function prevNextMarkup(page, pages) {
  if (!page.track) return '';
  const siblings = pagesOfKind(pages, 'lesson').filter((p) => p.track === page.track);
  const index = siblings.findIndex((p) => p.url === page.url);
  if (index === -1) return '';

  const prev = siblings[index - 1];
  const next = siblings[index + 1];
  if (!prev && !next) return '';

  const cards = [];
  if (prev) {
    cards.push(
      `<a class="pn pn--prev" href="${prev.url}"><span>← Previous</span><strong>${escapeHtml(
        prev.title,
      )}</strong></a>`,
    );
  }
  if (next) {
    cards.push(
      `<a class="pn pn--next" href="${next.url}"><span>Next lesson →</span><strong>${escapeHtml(
        next.title,
      )}</strong></a>`,
    );
  }
  return `<nav class="pn-row" aria-label="Lesson navigation">${cards.join('')}</nav>`;
}

/** The track's lesson list, grouped by block, with progress marks. */
function trackSidebar(trackSlug, pages, currentUrl) {
  const lessons = pagesOfKind(pages, 'lesson').filter((p) => p.track === trackSlug);
  if (!lessons.length) return '';

  const blocks = new Map();
  for (const lesson of lessons) {
    const name = lesson.block || 'Lessons';
    if (!blocks.has(name)) blocks.set(name, []);
    blocks.get(name).push(lesson);
  }

  const track = pages.find((p) => p.kind === 'track' && p.slug === trackSlug);

  const groups = [...blocks.entries()]
    .map(([name, items]) => {
      const list = items
        .map(
          (item) =>
            `<li${item.url === currentUrl ? ' class="is-current"' : ''}><a href="${item.url}" data-lesson="${
              item.url
            }">${escapeHtml(item.title)}</a></li>`,
        )
        .join('');
      return `<h3 class="side__block">${escapeHtml(name)}</h3><ul class="side__list">${list}</ul>`;
    })
    .join('');

  return [
    `<a class="side__track" href="/${trackSlug}/">${escapeHtml(track?.title || titleCase(trackSlug))}</a>`,
    `<p class="side__count" data-progress-for="${trackSlug}">${lessons.length} lessons</p>`,
    `<div class="side__bar"><i data-progress-bar="${trackSlug}"></i></div>`,
    groups,
  ].join('');
}

/** `related:` slugs → chips the reader can follow. */
function relatedMarkup(page, pages, heading = 'Errors people hit right after this one') {
  if (!page.related || !page.related.length) return '';
  const chips = page.related
    .map((target) => {
      // Prefer a page in the SAME track. Slugs are only unique within a
      // track, and two tracks legitimately want the same one — both Python
      // and JavaScript have a "shallow vs deep copy" page. Without this,
      // whichever URL sorts first wins every lookup and Python's related
      // chip quietly points at the JavaScript page.
      const match =
        pages.find(
          (p) => p.track === page.track && (p.url === target || p.slug === target),
        ) || pages.find((p) => p.url === target || p.slug === target);
      const href = match ? match.url : target;
      const label = match ? match.title : titleCase(String(target));
      return `<a class="chip" href="${href}">${escapeHtml(label)}</a>`;
    })
    .join('');
  return `<section class="related"><h2 id="related">${escapeHtml(heading)}</h2><div class="chips">${chips}</div></section>`;
}

// ---------------------------------------------------------------------------
// Layouts
// ---------------------------------------------------------------------------

function lessonLayout(page, pages) {
  const { html, headings } = renderMarkdown(page.body);
  const ads = page.ads !== 'off';
  const body = injectMidSlot(html, { ads, seed: page.url });

  const main = [
    `<h1>${escapeHtml(page.title)}</h1>`,
    metaRow(page),
    answerBox(page),
    `<div class="prose">${body}</div>`,
    faqMarkup(page.faq),
    adSlot('end', { ads, seed: page.url }),
    trustMarkup(page),
    prevNextMarkup(page, pages),
  ].join('\n');

  const rail = [tocMarkup(headings), adSlot('rail', { ads, seed: page.url })].filter(Boolean).join('');

  return shell({
    page,
    trail: trailFor(page, pages),
    main,
    rail,
    sidebar: page.track ? trackSidebar(page.track, pages, page.url) : '',
    bodyClass: 'page--lesson',
  });
}

function errorLayout(page, pages) {
  const { html, headings } = renderMarkdown(page.body);
  const ads = page.ads !== 'off';
  const body = injectMidSlot(html, { ads, seed: page.url });

  const main = [
    `<h1 class="h1--mono">${escapeHtml(page.title)}</h1>`,
    metaRow(page),
    answerBox(page),
    `<div class="prose">${body}</div>`,
    faqMarkup(page.faq),
    relatedMarkup(page, pages),
    adSlot('end', { ads, seed: page.url }),
    trustMarkup(page),
  ].join('\n');

  const rail = [tocMarkup(headings), adSlot('rail', { ads, seed: page.url })].filter(Boolean).join('');

  return shell({
    page,
    trail: trailFor(page, pages),
    main,
    rail,
    sidebar: page.track ? trackSidebar(page.track, pages, page.url) : '',
    bodyClass: 'page--error',
  });
}

/**
 * A "why X" or "X vs Y" page.
 *
 * Same contract as an error page -- answer first, worked example, FAQ -- but
 * it sits outside the numbered path, so there is no prev/next and the related
 * chips point at sibling concepts rather than at errors.
 */
function conceptLayout(page, pages) {
  const { html, headings } = renderMarkdown(page.body);
  const ads = page.ads !== 'off';
  const body = injectMidSlot(html, { ads, seed: page.url });

  const main = [
    `<h1>${escapeHtml(page.title)}</h1>`,
    metaRow(page),
    answerBox(page),
    `<div class="prose">${body}</div>`,
    faqMarkup(page.faq),
    relatedMarkup(page, pages, 'Read next'),
    adSlot('end', { ads, seed: page.url }),
    trustMarkup(page),
  ].join('\n');

  const rail = [tocMarkup(headings), adSlot('rail', { ads, seed: page.url })].filter(Boolean).join('');

  return shell({
    page,
    trail: trailFor(page, pages),
    main,
    rail,
    sidebar: page.track ? trackSidebar(page.track, pages, page.url) : '',
    bodyClass: 'page--concept',
  });
}

function trackLayout(page, pages) {
  const { html } = renderMarkdown(page.body);
  const lessons = pagesOfKind(pages, 'lesson').filter((p) => p.track === page.slug);
  const errors = pagesOfKind(pages, 'error').filter((p) => p.track === page.slug);

  const blocks = new Map();
  for (const lesson of lessons) {
    const name = lesson.block || 'Lessons';
    if (!blocks.has(name)) blocks.set(name, []);
    blocks.get(name).push(lesson);
  }

  const cards = [...blocks.entries()]
    .map(([name, items], index) => {
      const list = items
        .map(
          (item) =>
            `<li><a href="${item.url}" data-lesson="${item.url}">${escapeHtml(item.title)}</a></li>`,
        )
        .join('');
      return [
        '<section class="blk">',
        `<h3 class="blk__head"><span class="blk__num">${String.fromCharCode(65 + index)}</span>${escapeHtml(
          name,
        )}<span class="blk__count">${items.length}</span></h3>`,
        `<ol class="blk__list">${list}</ol>`,
        '</section>',
      ].join('');
    })
    .join('');

  const references = pagesOfKind(pages, 'reference').filter((p) => p.track === page.slug);
  const referenceList = references.length
    ? [
        '<section class="errsec">',
        '<h2 id="reference">Keep this open while you work</h2>',
        `<div class="chips">${references
          .map((r) => `<a class="chip" href="${r.url}">${escapeHtml(r.title)}</a>`)
          .join('')}</div>`,
        '</section>',
      ].join('')
    : '';

  const concepts = pagesOfKind(pages, 'concept').filter((p) => p.track === page.slug);
  const conceptList = concepts.length
    ? [
        '<section class="errsec">',
        '<h2 id="explained">Why it works the way it does</h2>',
        `<p class="hint">${concepts.length} short pages answering the questions the lessons raise but do not stop for.</p>`,
        `<div class="chips">${concepts
          .map((c) => `<a class="chip" href="${c.url}">${escapeHtml(c.title)}</a>`)
          .join('')}</div>`,
        '</section>',
      ].join('')
    : '';

  const errorList = errors.length
    ? [
        '<section class="errsec">',
        '<h2 id="error-pages">When something breaks</h2>',
        `<p class="hint">${errors.length} error pages, each with the three causes in the order they actually happen.</p>`,
        `<div class="chips">${errors
          .map((e) => `<a class="chip chip--mono" href="${e.url}">${escapeHtml(e.title)}</a>`)
          .join('')}</div>`,
        '</section>',
      ].join('')
    : '';

  const first = lessons[0];

  const main = [
    `<h1>${escapeHtml(page.title)}</h1>`,
    `<p class="lede">${escapeHtml(page.description)}</p>`,
    '<div class="hero">',
    '<div class="hero__box">',
    `<p class="hero__label">Your progress</p>`,
    `<div class="side__bar side__bar--lg"><i data-progress-bar="${page.slug}"></i></div>`,
    `<p class="hero__meta"><span data-progress-for="${page.slug}">0 of ${lessons.length}</span> lessons finished · saved in this browser</p>`,
    first ? `<a class="btn" href="${first.url}" data-continue="${page.slug}">Start at lesson 1 →</a>` : '',
    '</div>',
    '</div>',
    `<div class="prose">${html}</div>`,
    adSlot('mid', { ads: page.ads !== 'off', seed: page.url }),
    '<h2 id="the-path">The path</h2>',
    '<p class="hint">Finish one block before the next — the lessons assume you did.</p>',
    `<div class="blocks">${cards}</div>`,
    conceptList,
    errorList,
    referenceList,
    trustMarkup(page),
  ]
    .filter(Boolean)
    .join('\n');

  return shell({
    page,
    trail: trailFor(page, pages),
    main,
    rail: adSlot('rail', { ads: page.ads !== 'off', seed: page.url }),
    bodyClass: 'page--track',
  });
}

/**
 * Seventeen equal cards is a wall, not a menu.
 *
 * Grouping them is the difference between "pick one of seventeen" and "I came
 * for a language, so I look at the first group". The groups are by what the
 * reader came to do, not by how the repo is laid out — which is why SQL sits
 * with NumPy under data rather than beside the languages.
 *
 * A track missing from this map still renders, under "More", so adding a
 * track never silently drops it from the home page.
 */
const TRACK_GROUPS = [
  ['Languages', ['python', 'javascript', 'typescript', 'java', 'cpp', 'csharp', 'go', 'rust']],
  ['The web', ['html', 'css', 'react', 'nextjs']],
  ['Data', ['sql', 'numpy']],
  ['Systems and practice', ['devops', 'lld', 'k6']],
];

function homeLayout(page, pages) {
  const { html } = renderMarkdown(page.body);
  const tracks = pagesOfKind(pages, 'track');
  const lessons = pagesOfKind(pages, 'lesson');
  const errors = pagesOfKind(pages, 'error');

  const card = (track) => {
    const lessonCount = lessons.filter((p) => p.track === track.slug).length;
    const errorCount = errors.filter((p) => p.track === track.slug).length;
    const counts = [
      lessonCount ? `${lessonCount} lessons` : '',
      errorCount ? `${errorCount} error pages` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    return [
      `<a class="tk" href="${track.url}">`,
      `<h3>${escapeHtml(track.title)}</h3>`,
      `<p>${escapeHtml(track.description)}</p>`,
      counts ? `<p class="tk__count">${counts}</p>` : '',
      '</a>',
    ].join('');
  };

  const placed = new Set(TRACK_GROUPS.flatMap(([, slugs]) => slugs));
  const groups = [
    ...TRACK_GROUPS.map(([name, slugs]) => [
      name,
      slugs.map((slug) => tracks.find((t) => t.slug === slug)).filter(Boolean),
    ]),
    ['More', tracks.filter((t) => !placed.has(t.slug))],
  ]
    .filter(([, list]) => list.length)
    .map(
      ([name, list]) =>
        `<section class="group"><h3 class="group__name">${escapeHtml(name)}</h3>` +
        `<div class="tracks">${list.map(card).join('')}</div></section>`,
    )
    .join('');

  // Counted from the content at build time, never typed. A number on a home
  // page that claims verification has to be verifiable itself.
  const executed = pages.reduce(
    (total, p) => total + (p.body.match(/^```output/gm) || []).length,
    0,
  );
  const stats = [
    [executed.toLocaleString('en-GB'), 'examples executed, every build'],
    [lessons.length, 'lessons'],
    [errors.length, 'error pages'],
    [tracks.length, 'tracks'],
  ]
    .map(
      ([value, label]) =>
        `<div class="stat"><b>${escapeHtml(String(value))}</b><span>${escapeHtml(label)}</span></div>`,
    )
    .join('');

  const main = [
    '<div class="hero hero--home">',
    `<h1>${escapeHtml(SITE_TAGLINE)}</h1>`,
    `<p class="lede">${escapeHtml(page.description)}</p>`,
    '<ul class="promises">',
    '<li>no sign-up</li><li>nothing to install</li><li>every example tested</li><li>works on a slow connection</li>',
    '</ul>',
    '</div>',
    `<div class="stats">${stats}</div>`,
    // The proof comes before the menu. A reader who scrolls past the hero has
    // seen a real captured output before being asked to choose anything.
    `<div class="prose prose--pitch">${html}</div>`,
    adSlot('mid', { ads: page.ads !== 'off', seed: page.url }),
    '<h2 id="pick-a-path">Pick a path</h2>',
    '<p class="hint">Each track is an ordered path. Start at lesson one, or jump to the error you are staring at.</p>',
    groups,
  ].join('\n');

  return shell({ page, trail: [{ name: 'Home', path: '/' }], main, bodyClass: 'page--home' });
}

// A reference page (a cheat sheet) is a lesson without a place in the
// ordered path: same shell, same trust footer, no prev/next, and
// prevNextMarkup already returns nothing for a page the track does not list.
const LAYOUTS = {
  lesson: lessonLayout,
  error: errorLayout,
  track: trackLayout,
  home: homeLayout,
  reference: lessonLayout,
  concept: conceptLayout,
};

// ---------------------------------------------------------------------------

function main() {
  const pages = loadPages();
  const written = [];

  for (const page of pages) {
    const layout = LAYOUTS[page.kind];
    if (!layout) throw new Error(`${page.file}: no layout for kind "${page.kind}"`);
    written.push(write(page.url, layout(page, pages)));
  }

  const counts = Object.fromEntries(
    ['home', 'track', 'lesson', 'error', 'reference'].map((kind) => [
      kind,
      pagesOfKind(pages, kind).length,
    ]),
  );

  console.log(
    `build:pages — ${written.length} pages written (home ${counts.home} · tracks ${counts.track} · lessons ${counts.lesson} · errors ${counts.error} · references ${counts.reference})`,
  );
  console.log(`  origin ${SITE_URL}${USING_PLACEHOLDER_URL ? '  (PLACEHOLDER — set SITE_URL)' : ''}`);
  console.log(`  ads ${ADS_ENABLED ? 'ON' : 'dormant (no ADSENSE_ID)'}`);
}

main();
