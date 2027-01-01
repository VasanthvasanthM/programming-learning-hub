/**
 * Markdown → HTML, and the page shell every layout shares.
 *
 * Two rules this file exists to keep:
 *
 * 1. **No inline scripts, ever.** The theme setter and the footer-year fix are
 *    separate `.js` files, so `script-src` stays a plain `'self'` and the CSP
 *    needs no hashes. A hash covers bytes, so a CRLF checkout would otherwise
 *    block the scripts of whichever machine did not build last.
 * 2. **Highlighting happens here, at build time, as classes.** No runtime
 *    highlighter (it is a measurable INP cost on a long lesson) and no inline
 *    `style=` attributes (they would force `style-src 'unsafe-inline'`).
 */

import MarkdownIt from 'markdown-it';
import hljs from 'highlight.js';

import {
  SITE_URL,
  SITE_NAME,
  SITE_DESCRIPTION,
  LOCALE,
  GA4_ID,
  SEARCH_CONSOLE_TOKEN,
  ADSENSE_ID,
  ADSENSE_SLOTS,
  ADS_ENABLED,
  HOUSE_ADS,
} from './site.config.js';
import {
  publisherNode,
  webSiteNode,
  webPageNode,
  breadcrumbNode,
  faqNode,
  imageNode,
  graph,
  preconnectTags,
} from './seo.js';
import { PUBLISHER } from './legal-content.js';
import { loadPages } from './content.js';
import { asset } from './asset-url.js';

/** The year stamped into the markup for crawlers and for no-JS readers. */
export const BUILD_YEAR = new Date().getUTCFullYear();

/**
 * The wordmark's tile, inline.
 *
 * The SAME geometry as the favicon in scripts/generate-assets.js — a terminal
 * prompt and an accent underline. It is repeated rather than imported because
 * that file emits a standalone 64px SVG document with its own palette baked
 * in, and the header needs a 1em glyph that follows the reader's theme.
 * Inline rather than an <img> so it costs no request and takes `currentColor`;
 * the underline keeps the accent so the mark is not flat at 26px.
 *
 * If the favicon's shape ever changes, change this with it. They are one mark.
 */
const BRAND_MARK = [
  '<svg class="brand__mark" viewBox="0 0 64 64" width="26" height="26" aria-hidden="true" focusable="false">',
  '<rect width="64" height="64" rx="12" fill="currentColor"/>',
  '<path d="M16 20 L26 32 L16 44" fill="none" stroke="var(--paper)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
  '<rect x="32" y="38" width="18" height="6" rx="3" fill="var(--paper)"/>',
  '<rect x="12" y="52" width="40" height="4" rx="2" fill="var(--accent)"/>',
  '</svg>',
].join('');

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** `2026-12-18` → `18 December 2026`, never `12/18/2026`. */
export function humanDate(iso) {
  const date = new Date(`${iso}T00:00:00Z`);
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------

const LANG_LABEL = {
  python: 'Python',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  sql: 'SQL',
  bash: 'bash',
  json: 'JSON',
  yaml: 'YAML',
  java: 'Java',
  cpp: 'C++',
  // A k6 script is JavaScript, but it runs in k6's own runtime rather than
  // Node — `import http from 'k6/http'` resolves nowhere else — so it is
  // labelled for what it is.
  k6: 'k6 script',
  text: 'text',
};

/**
 * A fence tagged `output` is not code the reader runs — it is what the code
 * above printed, captured by the author. Rendered as a result pane so the two
 * are never confused, which is the whole reason a fake Run button is refused
 * for the languages that cannot run in a browser.
 */
function renderFence(tokens, idx) {
  const token = tokens[idx];
  const info = (token.info || '').trim();
  const [lang = 'text', ...rest] = info.split(/\s+/);
  const filename = rest.find((part) => part.includes('.'));

  if (lang === 'output') {
    return `<div class="code-output"><span class="code-output__label">Output</span><pre>${escapeHtml(
      token.content.replace(/\n$/, ''),
    )}</pre></div>\n`;
  }

  const code = token.content.replace(/\n$/, '');
  // Fences whose NAME is a runner mode rather than a highlight.js grammar.
  // Falling through to escapeHtml would leave those tracks with unhighlighted
  // code: a k6 script IS JavaScript and a ts-errors block IS TypeScript, so
  // each is highlighted as such while keeping its own label and its own
  // runner. Without the ts-errors entry the same TypeScript source renders
  // highlighted in one block and plain in the next, on every page of that
  // track that contrasts working code with rejected code.
  const GRAMMAR_ALIAS = { k6: 'javascript', 'ts-errors': 'typescript' };
  const grammar = GRAMMAR_ALIAS[lang] || lang;
  let highlighted;
  try {
    highlighted = hljs.getLanguage(grammar)
      ? hljs.highlight(code, { language: grammar, ignoreIllegals: true }).value
      : escapeHtml(code);
  } catch {
    highlighted = escapeHtml(code);
  }

  const label = filename || LANG_LABEL[lang] || lang;

  return [
    '<figure class="code">',
    `<figcaption class="code__bar"><span class="code__name">${escapeHtml(label)}</span>`,
    '<button class="code__copy" type="button" data-copy>Copy</button></figcaption>',
    `<pre class="code__body"><code class="hljs language-${escapeHtml(lang)}">${highlighted}</code></pre>`,
    '</figure>\n',
    preview(lang, code),
  ].join('');
}

/**
 * Render an HTML example as well as printing it.
 *
 * The HTML and CSS tracks measure every example in a real browser and print a
 * table of computed values. That table is what earns the "code tested" badge
 * and it is not what a learner came for: a page about the box model showed
 * `width: 300px` and never showed the box.
 *
 * The preview is generated from the SAME fence as the code and the
 * measurements, so there is one source of truth and the picture cannot drift
 * from the numbers. It is sandboxed, which costs nothing because these
 * examples are pure markup and CSS.
 *
 * It is deliberately NOT presented as the measured result. The frame is as
 * wide as the column it sits in, while the measurements are taken at a pinned
 * 1200px viewport, so anything width-dependent will look different here. The
 * caption says so rather than letting the two quietly disagree.
 */
/**
 * The stylesheet the preview adds to an example before rendering it.
 *
 * Two jobs, and neither may change a single measured value.
 *
 * 1. **Match the measurement.** scripts/html-run.js pins font-family,
 *    font-size and line-height before the author's styles so the numbers are
 *    the same on every machine. Without the same pinning here the preview
 *    renders in the browser's default serif at a different size, so the
 *    picture and the table would disagree about text.
 *
 * 2. **Make empty boxes visible.** These examples were written to be
 *    measured, so most of them are bare `<div>`s with a width and a height and
 *    no paint at all: 126 of the 237 render as an entirely blank frame.
 *    `:empty` tints exactly the leaf boxes and leaves wrappers and anything
 *    carrying text alone, and `:where()` drops the specificity to zero so any
 *    rule the example writes wins. `background` and `outline` are the only two
 *    properties used, because neither takes part in layout — the geometry the
 *    table reports is untouched.
 */
const PREVIEW_TINTS = [
  ['rgba(0,110,220,.20)', 'rgba(0,85,190,.65)'],
  ['rgba(0,160,135,.24)', 'rgba(0,120,100,.65)'],
  ['rgba(235,145,0,.26)', 'rgba(185,115,0,.65)'],
  ['rgba(140,85,220,.22)', 'rgba(105,65,185,.65)'],
  ['rgba(220,65,140,.20)', 'rgba(185,45,115,.65)'],
];

const PREVIEW_STYLE = [
  '<style>',
  'html{font-family:Arial,"Helvetica Neue",Helvetica,sans-serif;font-size:16px;line-height:1.5}',
  // A different hue per sibling, cycling. Without this every box is the same
  // blue, and an example whose entire point is that three items came out at
  // different widths shows three identical rectangles.
  //
  // The hue is carried on a custom property set by position, so the tint rule
  // itself stays a single declaration. Custom properties inherit, and every
  // element matches exactly one of these, so a nested box takes its own hue
  // rather than its parent's.
  ...PREVIEW_TINTS.map(
    ([fill, line], i) =>
      `:where(:nth-child(${PREVIEW_TINTS.length}n+${i + 1})){--pv-bg:${fill};--pv-ln:${line}}`,
  ),
  ':where(div:empty,span:empty,section:empty,article:empty,aside:empty,p:empty,li:empty,td:empty,th:empty)',
  '{background:var(--pv-bg,rgba(0,110,220,.20));',
  'outline:1px solid var(--pv-ln,rgba(0,85,190,.65));outline-offset:-1px}',
  '</style>',
].join('');

/** Put the preview stylesheet in front of the example's own rules. */
function withPreviewStyle(code) {
  if (/<head[\s>]/i.test(code)) {
    return code.replace(/<head([^>]*)>/i, (match) => `${match}${PREVIEW_STYLE}`);
  }
  if (/<html[\s>]/i.test(code)) {
    return code.replace(/<html([^>]*)>/i, (match) => `${match}${PREVIEW_STYLE}`);
  }
  return PREVIEW_STYLE + code;
}

function preview(lang, code) {
  if (lang !== 'html') return '';
  return [
    '<figure class="preview">',
    `<iframe class="preview__frame" data-preview sandbox="allow-same-origin"`,
    ` srcdoc="${escapeHtml(withPreviewStyle(code))}"`,
    ' title="The example rendered in a frame" loading="lazy"',
    // 220px is only the no-JavaScript fallback: app.js measures the example
    // and sets the real height, because these range from 24px to 979px.
    ' height="220"></iframe>',
    '<figcaption class="preview__note">The example rendered here, at this',
    ' column&#39;s width. Boxes with no styling of their own are tinted so the',
    ' geometry is visible; the measurements below were taken at 1200px.',
    '</figcaption>',
    '</figure>\n',
  ].join('');
}

/**
 * `html: true` because the content uses raw HTML deliberately.
 *
 * Every Practice section is a `<details><summary>` block, and the SQL
 * playground is a widget. With `html: false` markdown-it ESCAPES those rather
 * than refusing them — so 170 pages shipped a visible literal
 * "<details><summary>Practice question</summary>" instead of a collapsible
 * block, and every check passed, because escaped text is valid HTML.
 *
 * All markdown here is first-party and reviewed, so there is no untrusted
 * input to sanitise. What `html: true` does newly permit is an inline script
 * or event handler, which `script-src 'self'` would block at runtime and
 * nowhere else — so check-content.js rejects those in a page body.
 */
const md = new MarkdownIt({ html: true, linkify: true, typographer: false });

md.renderer.rules.fence = renderFence;

/** Headings carry ids so the "on this page" rail can link to them. */
md.renderer.rules.heading_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  if (token.tag === 'h2' || token.tag === 'h3') {
    const text = tokens[idx + 1]?.content || '';
    const id = slugify(text);
    token.attrSet('id', id);
    env.headings ||= [];
    if (token.tag === 'h2') env.headings.push({ id, text });
  }
  return self.renderToken(tokens, idx, options);
};

/**
 * Every table ships inside a scroll container.
 *
 * The lessons use reference tables heavily, and a four-column table does not
 * fit a 360px screen. Without a wrapper the table widens its own grid column,
 * so the WHOLE page scrolls sideways and the prose goes with it.
 */
md.renderer.rules.table_open = () => '<div class="table-wrap"><table>';
md.renderer.rules.table_close = () => '</table></div>';

/** Outbound links are marked; this site links out a great deal on purpose. */
md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const href = tokens[idx].attrGet('href') || '';
  if (/^https?:\/\//i.test(href) && !href.startsWith(SITE_URL)) {
    tokens[idx].attrSet('rel', 'noopener noreferrer');
    tokens[idx].attrSet('target', '_blank');
  }
  return self.renderToken(tokens, idx, options);
};

/**
 * Replace `{{asset:js/playground.js}}` with the content-hashed URL.
 *
 * Markdown cannot call asset(), and the playground's markup needs three
 * hashed URLs as data attributes. A token keeps the markup in the content file
 * where it belongs while still resolving through the manifest — so an asset
 * that is not emitted fails the build rather than 404ing in production.
 */
function substituteAssets(html) {
  return html.replace(/\{\{asset:([^}]+)\}\}/g, (_, logical) => asset(logical.trim()));
}

/**
 * `:::note` … `:::` → a labelled callout box.
 *
 * The reason this exists: a lesson written as continuous prose is correct and
 * unreadable. A learner scanning for "the thing that will bite me" needs the
 * warning to LOOK like a warning, and the aside that is safe to skip to look
 * skippable. Those are the two boxes doing almost all the work here.
 *
 * Expansion is to raw HTML rather than a markdown-it plugin because the div is
 * closed by a blank line (CommonMark html_block, type 6), which is exactly what
 * makes the contents parse as ordinary markdown — the same mechanism the
 * `<details>` blocks in every Practice section already rely on. So a callout
 * may contain bold, inline code, a list, a table or a fence, and needs no new
 * dependency to do it.
 *
 * `syntax` is the one that is not an aside: it is the shape of the construct,
 * stated once, before the first example that uses it.
 */
const CALLOUT_LABELS = {
  note: 'Note',
  tip: 'Tip',
  warning: 'Watch out',
  syntax: 'Syntax',
  keypoints: 'Key points',
};

function expandCallouts(body) {
  const expanded = body.replace(
    /^:::(\w+)[ \t]*\r?\n([\s\S]*?)^:::[ \t]*$/gm,
    (whole, kind, inner) => {
      const label = CALLOUT_LABELS[kind];
      // An unknown name is a typo, and silently leaving `:::waming` in the
      // page is how a lesson ships with a literal colon-colon-colon in it.
      if (!label) throw new Error(`unknown callout ":::${kind}" (have: ${Object.keys(CALLOUT_LABELS).join(', ')})`);
      return [
        `<div class="callout callout--${kind}">`,
        `<p class="callout__label">${label}</p>`,
        '',
        inner.trim(),
        '',
        '</div>',
      ].join('\n');
    },
  );

  // A stray `:::` left over means an unclosed block, which would otherwise
  // render as a paragraph of three colons.
  if (/^:::/m.test(expanded)) {
    throw new Error('an unclosed ::: callout block');
  }
  return expanded;
}

// ---------------------------------------------------------------------------
// `:::quiz` — one self-check question
// ---------------------------------------------------------------------------

/**
 * Why a `:::` container rather than front matter.
 *
 * A question belongs NEXT TO the mechanism it tests. In front matter it sits
 * two hundred lines from the paragraph it came from, so when the paragraph is
 * rewritten the question is not — the same drift that leaves an FAQ answering
 * something the body no longer says. Inline, an author editing the "mutable
 * default argument" section has its question in the same screenful and fixes
 * both or neither.
 *
 * That costs the one thing front matter gives free: a machine-readable list
 * without parsing the body. check-content.js counts the BUILT boxes instead,
 * which is the better check anyway — it sees what shipped.
 *
 * The grammar is GitHub's task list, because it is the one list syntax an
 * author already knows in which the marked item is visible at a glance:
 *
 *     :::quiz
 *     What does `print(a)` show?
 *     - [ ] `[1, 2, 3]`
 *     - [x] `[1, 2, 3, 4]`
 *     - [ ] `[[1, 2, 3], 4]`
 *     > `b = a` named one list twice, so the append shows through both names.
 *     :::
 *
 * Everything before the first option is the question and may contain a fence.
 * `[x]` marks the answer, of which there must be exactly one. The `>` lines are
 * the explanation, and are NOT optional: a reader who guessed right learns
 * nothing, and a reader who was wrong for an interesting reason learns less.
 */

/** Options that are answerable by elimination rather than by the mechanism. */
const QUIZ_BANNED = [/all of the above/i, /none of the above/i, /both of the above/i];

/**
 * Three options, minimum.
 *
 * Two is a coin toss, and the author only had to think of one wrong answer.
 * Three forces two distinct misconceptions onto the page, which is where most
 * of the teaching in one of these boxes actually happens.
 */
const QUIZ_MIN_OPTIONS = 3;

/** An explanation shorter than this is a restatement of the answer. */
const QUIZ_MIN_WHY = 40;

function parseQuiz(inner) {
  const lines = inner.replace(/\r\n/g, '\n').split('\n');
  const question = [];
  const options = [];
  const why = [];
  let fenced = false;
  let phase = 'question';

  for (const line of lines) {
    // A fence in the question can legitimately contain a line that looks like
    // an option — a bullet list inside an example — so the option scan has to
    // know where the code is.
    if (/^\s*```/.test(line)) fenced = !fenced;

    const option = !fenced && /^- \[([ xX])\][ \t]+(.+)$/.exec(line);
    const explain = !fenced && /^>[ \t]*(.*)$/.exec(line);

    if (option) {
      phase = 'options';
      options.push({ right: option[1].toLowerCase() === 'x', text: option[2].trim() });
      continue;
    }
    if (explain && phase !== 'question') {
      phase = 'why';
      why.push(explain[1]);
      continue;
    }
    if (phase === 'question') question.push(line);
    else if (phase === 'why' && line.trim()) why.push(line);
    else if (line.trim()) {
      throw new Error(`:::quiz has stray text after the options: "${line.trim()}"`);
    }
  }

  return { question: question.join('\n').trim(), options, why: why.join('\n').trim() };
}

function renderQuiz(inner, id) {
  const { question, options, why } = parseQuiz(inner);
  const where = question.split('\n')[0].slice(0, 60) || '(no question)';

  if (!question) throw new Error(':::quiz has no question');
  // A heading inside the box would join the page's heading sequence and can
  // make check-content.js's h-level run jump, on a page that looks fine.
  if (/^#{1,6} /m.test(question)) throw new Error(`:::quiz "${where}" contains a heading`);
  // An ```output fence is the site's verified-capture chrome. A quiz answer is
  // an author's claim that nothing has executed, so it must never borrow the
  // badge that means it has.
  if (/^```output/m.test(question)) {
    throw new Error(`:::quiz "${where}" contains an \`\`\`output fence, which means "this was run"`);
  }
  if (options.length < QUIZ_MIN_OPTIONS) {
    throw new Error(`:::quiz "${where}" has ${options.length} options, want at least ${QUIZ_MIN_OPTIONS}`);
  }
  const right = options.filter((option) => option.right);
  if (right.length !== 1) {
    throw new Error(`:::quiz "${where}" marks ${right.length} answers with [x], want exactly 1`);
  }
  if (why.length < QUIZ_MIN_WHY) {
    throw new Error(`:::quiz "${where}" explains the answer in ${why.length} characters, want ${QUIZ_MIN_WHY}`);
  }
  for (const option of options) {
    for (const banned of QUIZ_BANNED) {
      if (banned.test(option.text)) {
        throw new Error(`:::quiz "${where}" has an option answerable by elimination: "${option.text}"`);
      }
    }
  }
  const seen = new Set();
  for (const option of options) {
    if (seen.has(option.text)) throw new Error(`:::quiz "${where}" repeats the option "${option.text}"`);
    seen.add(option.text);
  }

  const choices = options
    .map(
      (option, index) =>
        [
          `<label class="quiz__opt" for="${id}-${index}">`,
          `<input class="quiz__radio" type="radio" id="${id}-${index}" name="${id}"`,
          ` value="${index}"${option.right ? ' data-right' : ''} />`,
          `<span class="quiz__text">${md.renderInline(option.text)}</span>`,
          '</label>',
        ].join(''),
    )
    .join('');

  return [
    // `role="group"` and not `radiogroup`: the question can contain a figure
    // and a <pre>, which are not permitted inside a radiogroup, and the native
    // inputs bring their own arrow-key behaviour either way.
    `<div class="quiz" data-quiz role="group" aria-labelledby="${id}-q">`,
    '<p class="quiz__kicker">Check yourself</p>',
    `<div class="quiz__q" id="${id}-q">${md.render(question)}</div>`,
    `<div class="quiz__opts">${choices}</div>`,
    // Present at load, never display:none — a live region inserted or revealed
    // in the same tick as its text is announced by roughly nothing.
    '<p class="quiz__result" data-quiz-result role="status" aria-live="polite"></p>',
    `<details class="quiz__why"><summary>Why</summary>${md.render(why)}</details>`,
    '</div>',
  ].join('');
}

/**
 * Lift every quiz out of the body, leaving a one-word placeholder.
 *
 * The box is rendered to final HTML here instead of being handed to markdown-it
 * as a raw block, because a fence inside the question contains blank lines and
 * a blank line ENDS an html_block: the `<pre>` would close early and the rest
 * of the box would be re-parsed as markdown. The callouts get away with the
 * raw-block trick precisely because their contents are meant to be parsed.
 * A quiz's are not.
 *
 * This runs BEFORE expandCallouts, which would otherwise reject `:::quiz` as an
 * unknown callout name.
 */
function extractQuizzes(body) {
  const boxes = [];
  const stripped = body.replace(
    /^:::quiz[ \t]*\r?\n([\s\S]*?)^:::[ \t]*$/gm,
    (whole, inner) => {
      boxes.push(renderQuiz(inner, `quiz-${boxes.length + 1}`));
      return `xquizslot${boxes.length - 1}x`;
    },
  );
  return { body: stripped, boxes };
}

/** Render a body, and report the h2s it contained. */
export function renderMarkdown(body) {
  const env = {};
  const { body: withSlots, boxes } = extractQuizzes(body);
  let html = md.render(expandCallouts(withSlots), env);
  // The placeholder is a bare word, so markdown-it hands it back as its own
  // paragraph. Replacing the paragraph and not just the word keeps the box
  // from being wrapped in a <p> it is not allowed to be inside.
  boxes.forEach((box, index) => {
    html = html.replace(`<p>xquizslot${index}x</p>`, box);
  });
  return { html: substituteAssets(html), headings: env.headings || [] };
}

// ---------------------------------------------------------------------------
// The ad slot — one component, three modes
// ---------------------------------------------------------------------------

/**
 * Modes, in the order they are tried:
 *
 *   1. AdSense     — when ADSENSE_ID is set and a unit id exists for the slot
 *   2. House ad    — a first-party banner for the publisher's own sites
 *   3. Nothing     — render no box at all rather than an empty grey one
 *
 * Mode 2 exists because roughly 72% of this audience blocks mode 1, and a
 * first-party image cannot be blocked: there is no third-party script in it.
 * Building the component with all three modes now is the point — retrofitting
 * a second mode across hundreds of pages later is the expensive version.
 *
 * The wrapper reserves its height in CSS so a filled, blocked or unfilled slot
 * all occupy the same space and the text never moves.
 */
export function adSlot(placement, { ads = true, seed = '' } = {}) {
  if (!ads) return '';

  const unit = ADSENSE_SLOTS[placement];

  if (ADS_ENABLED && unit) {
    return [
      `<aside class="ad ad--${placement}" data-ad-placement="${placement}" aria-label="Advertisement">`,
      // `display:block` comes from app.css, not a style attribute: Google's
      // copy-paste snippet puts it inline, which would force
      // `style-src 'unsafe-inline'` site-wide for one declaration.
      '<ins class="adsbygoogle"',
      ` data-ad-client="${ADSENSE_ID}"`,
      ` data-ad-slot="${unit}"`,
      ' data-ad-format="auto" data-full-width-responsive="true"></ins>',
      '</aside>',
    ].join('');
  }

  const house = pickHouseAd(`${seed}|${placement}`);
  if (house) {
    // Artwork when an entry has it, markup otherwise. Markup is the default
    // because it stays sharp at every pixel density, follows the reader's
    // theme, and needs no image pipeline for 18 sites x 2 sizes.
    const inner = house.image
      ? `<img src="${escapeHtml(house.image)}" alt="${escapeHtml(house.alt || house.title)}" width="728" height="90" loading="lazy" />`
      : [
          `<span class="ad__tile" aria-hidden="true">${escapeHtml(house.label)}</span>`,
          '<span class="ad__text">',
          `<span class="ad__title">${escapeHtml(house.title)}</span>`,
          `<span class="ad__blurb">${escapeHtml(house.blurb)}</span>`,
          '</span>',
          '<span class="ad__cta" aria-hidden="true">Open</span>',
        ].join('');

    return [
      `<aside class="ad ad--${placement} ad--house" data-ad-placement="${placement}">`,
      `<span class="ad__mark">From our tools</span>`,
      `<a class="ad__house" href="${escapeHtml(house.href)}" rel="noopener">`,
      inner,
      '</a></aside>',
    ].join('');
  }

  return '';
}

/**
 * Which house ad this slot shows.
 *
 * Deliberately NOT random. A random pick would make two builds of the same
 * commit differ, which breaks the reproducibility this repo checks for
 * everywhere else. Instead the choice is a hash of the page and placement, so
 * it is stable for a given page across every build, and different from one
 * page and slot to the next — which is the only property rotation actually
 * needs. Over 683 pages x 3 slots that spreads all 18 sites evenly enough.
 *
 * FNV-1a, because it is four lines and has no dependency.
 */
function pickHouseAd(key) {
  if (!HOUSE_ADS.length) return null;
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return HOUSE_ADS[hash % HOUSE_ADS.length];
}

/**
 * Where the first example ENDS, ignoring any example nested in a callout.
 *
 * A `:::syntax` box states the shape of the construct before the first real
 * example, and it contains a fence - so a plain indexOf would drop the banner
 * inside that box, between the label and the syntax it labels. Depth is
 * counted from the divs alone: a code block and a preview contain none, and
 * every div the renderer emits is balanced, so depth 0 means the figure sits
 * directly in the prose.
 */
function firstTopLevelExampleEnd(html) {
  const END = '</figure>';
  let depth = 0;
  for (let i = 0; i < html.length; i += 1) {
    if (html.startsWith('<div', i)) depth += 1;
    else if (html.startsWith('</div>', i)) depth -= 1;
    else if (html.startsWith(END, i) && depth === 0) return pastOutputPane(html, i + END.length);
  }
  return -1;
}

/**
 * An example and the output it produced are one unit, so the banner goes after
 * the pair. Dropping it between them puts an advertisement exactly where the
 * reader's eye is travelling from the code to the result it printed.
 */
function pastOutputPane(html, at) {
  const PANE = '<div class="code-output">';
  const next = at + (html.slice(at).match(/^\s*/) || [''])[0].length;
  if (!html.startsWith(PANE, next)) return at;
  const close = html.indexOf('</div>', next);
  return close === -1 ? at : close + '</div>'.length;
}

/**
 * Put the primary in-content slot where the plan says: directly after the
 * first worked example, before the explanation begins. Falls back to after the
 * second section when a page has no code block, and renders nothing when the
 * page is too short to have earned a slot.
 */
export function injectMidSlot(html, { ads, seed = '' }) {
  const slot = adSlot('mid', { ads, seed });
  if (!slot) return html;

  const afterFigure = firstTopLevelExampleEnd(html);
  if (afterFigure !== -1) {
    const at = afterFigure;
    return html.slice(0, at) + '\n' + slot + '\n' + html.slice(at);
  }

  const headings = [...html.matchAll(/<h2\b/g)];
  if (headings.length >= 2) {
    const at = headings[1].index;
    return html.slice(0, at) + slot + '\n' + html.slice(at);
  }

  return html;
}

// ---------------------------------------------------------------------------
// The shell
// ---------------------------------------------------------------------------

/**
 * The header nav is DERIVED from the tracks that exist, never a hard-coded
 * list.
 *
 * A hard-coded nav is how a site ships a header full of links to pages that
 * are not built yet — on every page, including the ones a reviewer reads. The
 * tracks arrive one phase at a time, so the nav grows on its own.
 */
let cachedPages = null;

function allPages() {
  if (!cachedPages) cachedPages = loadPages();
  return cachedPages;
}

/** Page URLs that actually exist, for linking decisions. */
function builtUrls() {
  const urls = new Set(allPages().map((page) => page.url));
  // The legal pages are generated by build-legal.js, not from content/.
  for (const slug of ['about', 'contact', 'privacy', 'terms']) urls.add(`/${slug}/`);
  return urls;
}

function navMarkup(currentUrl) {
  const tracks = allPages().filter((page) => page.kind === 'track');
  return tracks
    .map((track) => {
      const active = currentUrl.startsWith(track.url);
      const label = track.nav || track.slug.replace(/-/g, ' ');
      return `<a class="nav__link${active ? ' is-current' : ''}" href="${track.url}"${
        active ? ' aria-current="page"' : ''
      }>${escapeHtml(label.replace(/^./, (c) => c.toUpperCase()))}</a>`;
    })
    .join('');
}

/**
 * The header search box.
 *
 * NOT A FORM, and not a link to a results page. With no backend there is
 * nowhere for a submit to go: a static `/search/?q=` page could only answer by
 * running the same script that would have to have failed for the submit to
 * happen. So the box is hidden in CSS and revealed only under `html.js`, which
 * `theme.js` sets before first paint — a reader without JavaScript sees no box
 * instead of a dead input, and nobody sees the header reflow.
 *
 * THE INDEX URL IS AN ATTRIBUTE, NOT A FETCH. The whole point of this feature
 * is that the 883-page index does not load until the reader intends to search,
 * so there is deliberately no `<link rel="preload">` and no `rel="prefetch"`
 * here. Carrying the hashed URL in `data-search-index` costs ~50 bytes of
 * markup on a page that is served `max-age=0, must-revalidate`, so it is
 * always current — while the index itself sits under /assets/ and keeps the
 * immutable year-long cache its content hash earns.
 *
 * `asset()` resolves it, like every other reference on the site, which means a
 * build that forgot `build:search` fails here rather than 404ing at a reader
 * who has already started typing.
 */
function searchMarkup() {
  const count = allPages().length;
  return [
    '  <div class="search" role="search" data-search>',
    '    <label class="search__label" for="site-search">Search this site</label>',
    '    <input class="search__input" id="site-search" type="search"' +
      ` placeholder="Search ${count} pages"` +
      ' autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"' +
      ' role="combobox" aria-expanded="false" aria-controls="search-results"' +
      ' aria-autocomplete="list" aria-haspopup="listbox"' +
      ` data-search-input data-search-index="${asset('search/index.json')}" />`,
    '    <div class="search__panel" id="search-results" role="listbox"' +
      ' aria-label="Search results" data-search-panel hidden></div>',
    '  </div>',
  ].join('\n');
}

/**
 * A breadcrumb segment is a link only when the page behind it is built.
 *
 * `/python/errors/keyerror/` has a `/python/errors/` segment that is a folder
 * rather than a page until the error index exists, and a breadcrumb link to a
 * 404 is worse than plain text.
 */
function breadcrumbMarkup(trail) {
  const urls = builtUrls();
  const parts = trail.map((entry, i) => {
    const last = i === trail.length - 1;
    if (last) return `<span aria-current="page">${escapeHtml(entry.name)}</span>`;
    if (!urls.has(entry.path)) return `<span>${escapeHtml(entry.name)}</span>`;
    return `<a href="${entry.path}">${escapeHtml(entry.name)}</a>`;
  });
  return `<nav class="crumb" aria-label="Breadcrumb">${parts.join(
    '<span class="crumb__sep" aria-hidden="true">›</span>',
  )}</nav>`;
}

function jsonLd(page, trail) {
  const canonical = `${SITE_URL}${page.url}`;
  const nodes = [
    publisherNode({ description: `${PUBLISHER.name} writes and reviews every page on ${SITE_NAME}.` }),
    webSiteNode({ name: SITE_NAME, description: SITE_DESCRIPTION, inLanguage: LOCALE }),
    imageNode({ canonical, url: `${SITE_URL}/assets/og-image.png`, caption: page.title }),
    webPageNode({
      canonical,
      name: page.title,
      description: page.description,
      inLanguage: LOCALE,
      dateModified: page.reviewed,
      breadcrumbId: `${canonical}#breadcrumb`,
    }),
    breadcrumbNode({
      canonical,
      items: trail.map((entry) => ({ name: entry.name, url: `${SITE_URL}${entry.path}` })),
    }),
    faqNode({ canonical, inLanguage: LOCALE, faqs: page.faq }),
  ];
  return JSON.stringify(graph(nodes));
}

/**
 * One shell for every page type. The header, the rail and the footer are the
 * same markup everywhere; only the main column differs. That sameness is what
 * keeps several hundred pages buildable and consistent.
 */
export function shell({
  page,
  trail,
  main,
  rail = '',
  sidebar = '',
  bodyClass = '',
  // Legal pages pass false. They carry no ad slots by design, and the loader
  // is a third-party script: shipping it on the privacy policy itself would
  // have the page contradict what it says while the reader is reading it.
  ads = true,
}) {
  const canonical = `${SITE_URL}${page.url}`;
  const hints = preconnectTags({ ads });

  const head = [
    '<!doctype html>',
    `<html lang="${LOCALE}">`,
    '<head>',
    '    <meta charset="utf-8" />',
    '    <meta name="viewport" content="width=device-width, initial-scale=1" />',
    `    <title>${escapeHtml(page.title)} · ${escapeHtml(SITE_NAME)}</title>`,
    `    <meta name="description" content="${escapeHtml(page.description)}" />`,
    `    <link rel="canonical" href="${canonical}" />`,
    page.noindex
      ? '    <meta name="robots" content="noindex, follow" />'
      : '    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />',
    '    <meta property="og:type" content="article" />',
    `    <meta property="og:title" content="${escapeHtml(page.title)}" />`,
    `    <meta property="og:description" content="${escapeHtml(page.description)}" />`,
    `    <meta property="og:url" content="${canonical}" />`,
    `    <meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />`,
    `    <meta property="og:image" content="${SITE_URL}/assets/og-image.png" />`,
    '    <meta name="twitter:card" content="summary_large_image" />',
    `    <meta name="twitter:image" content="${SITE_URL}/assets/og-image.png" />`,
    hints,
    '    <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml" />',
    '    <link rel="apple-touch-icon" href="/assets/icon/apple-touch-icon.png" />',
    // Paint the mobile browser chrome the same colour as the page, so the
    // address bar does not flash white above a dark page on first load. These
    // must match --paper in app.css for each scheme.
    '    <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />',
    '    <meta name="theme-color" content="#0f1216" media="(prefers-color-scheme: dark)" />',
    `    <link rel="stylesheet" href="${asset('css/app.css')}" />`,
    // Per-page stylesheets (front matter `styles:`). The playground's layout
    // is ~2 KB that the other pages have no use for.
    ...(page.styles || []).map(
      (logical) => `    <link rel="stylesheet" href="${asset(logical)}" />`,
    ),
    // Not deferred: the theme attribute has to be on <html> before first paint,
    // or a dark-theme reader gets a white flash on every navigation. It is the
    // only render-blocking script on the site, which is why it is kept to a
    // few hundred bytes and does nothing but read one storage key.
    // Search Console ownership. Emitted on every page rather than the home
    // page alone: Google fetches whichever URL it already knows, and a token
    // that exists on exactly one page fails verification whenever that is not
    // the page it checks.
    SEARCH_CONSOLE_TOKEN
      ? `    <meta name="google-site-verification" content="${escapeHtml(SEARCH_CONSOLE_TOKEN)}" />`
      : '',
    `    <script src="${asset('js/theme.js')}"></script>`,
    GA4_ID ? `    <script src="${asset('js/analytics.js')}" data-ga4-id="${GA4_ID}" defer></script>` : '',
    // Open the ad server's connection during head parsing rather than when the
    // first <ins> is reached. AdSense is by far the heaviest thing on a page
    // once it is switched on, and the TLS handshake is the part that can be
    // moved off the critical path for free.
    // No preconnect or dns-prefetch here: preconnectTags() above already
    // emits them, and emitting them here too put both hints on every content
    // page twice. A duplicate preconnect is ignored by the browser, so
    // nothing looked wrong -- it was only visible by counting.
    ADS_ENABLED && ads
      ? `    <script src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_ID}" crossorigin="anonymous" async></script>`
      : '',
    ADS_ENABLED && ads ? `    <script src="${asset('js/ads.js')}" defer></script>` : '',
    '</head>',
    `<body${bodyClass ? ` class="${bodyClass}"` : ''}>`,
  ]
    .filter((line) => line !== '')
    .join('\n');

  const header = [
    '<a class="skip" href="#main">Skip to content</a>',
    '<header class="site-head">',
    `  <a class="brand" href="/">${BRAND_MARK}<span class="brand__word">byte<span>bench</span></span></a>`,
    `  <nav class="nav" aria-label="Sections">${navMarkup(page.url)}</nav>`,
    searchMarkup(),
    '  <button class="theme-toggle" type="button" data-theme-toggle aria-label="Switch theme">◐</button>',
    '</header>',
  ].join('\n');

  const footer = [
    '<footer class="site-foot">',
    '  <nav class="foot-links" aria-label="Site information">',
    '    <a href="/about/">About</a><a href="/contact/">Contact</a>',
    '    <a href="/privacy/">Privacy</a><a href="/terms/">Terms</a>',
    '  </nav>',
    `  <p class="foot-note">© <span data-year>${BUILD_YEAR}</span> ${escapeHtml(
      PUBLISHER.name,
    )} · English only, worldwide · every example run before publishing</p>`,
    '</footer>',
    `<script src="${asset('js/year.js')}" defer></script>`,
    `<script src="${asset('js/app.js')}" defer></script>`,
    // Deferred, like everything else down here. This file wires the header box
    // and nothing more — it does NOT fetch the index, which is why adding
    // search to the site costs a page its parse of ~2 KB and not a byte of
    // network until the reader focuses the box or types in it.
    `<script src="${asset('js/search.js')}" defer></script>`,
    // Only the pages that have a question pay for the checker. Detected from
    // the assembled body rather than from a front-matter flag, so a quiz can
    // never ship on a page whose script was not switched on — which is the
    // shape of "plumbed but never read" this estate keeps rediscovering.
    // app.js FIRST: it listens for the completion event this dispatches.
    /\bdata-quiz\b/.test(main) ? `<script src="${asset('js/quiz.js')}" defer></script>` : '',
    // Per-page scripts (front matter `scripts:`), as modules so they can
    // import and so they are deferred by default.
    ...(page.scripts || []).map(
      (logical) => `<script type="module" src="${asset(logical)}"></script>`,
    ),
    // Structured data lives at the END of the body, not in the head. A search
    // crawler parses the whole document either way, but a browser does not: 4 KB
    // of JSON-LD in the head is 4 KB the parser must get through before it
    // reaches the first byte of content. That is roughly 11% of a page here,
    // and moving it costs nothing.
    `<script type="application/ld+json">${jsonLd(page, trail)}</script>`,
    '</body>',
    '</html>',
  ]
    .filter((line) => line !== '')
    .join('\n');

  // The shell is a three-column grid. A page with no sidebar and no rail must
  // say so, or its <main> lands in the 250px first track and the whole page
  // renders in a narrow strip on a wide screen — valid markup, green build,
  // and obvious only in a browser.
  const shellClass = [
    'shell',
    sidebar ? '' : 'shell--no-side',
    rail ? '' : 'shell--no-rail',
  ]
    .filter(Boolean)
    .join(' ');

  const layout = [
    `<div class="${shellClass}">`,
    sidebar ? `<aside class="side" aria-label="In this track">${sidebar}</aside>` : '',
    `<main class="main" id="main">${breadcrumbMarkup(trail)}${main}</main>`,
    rail ? `<aside class="rail">${rail}</aside>` : '',
    '</div>',
  ]
    .filter((line) => line !== '')
    .join('\n');

  return `${head}\n${header}\n${layout}\n${footer}\n`;
}

/** The "on this page" box, built from the h2s the body actually contained. */
export function tocMarkup(headings) {
  if (headings.length < 3) return '';
  const items = headings
    .map((h) => `<a class="toc__link" href="#${h.id}">${escapeHtml(h.text)}</a>`)
    .join('');
  return `<div class="railbox"><h2 class="railbox__title">On this page</h2><nav class="toc">${items}</nav></div>`;
}

/** Author, review date, and the one-click way to report a mistake. */
export function trustMarkup(page) {
  const subject = encodeURIComponent(`Correction: ${page.title}`);
  return [
    '<div class="trust">',
    `<p class="trust__who">Written by <strong>${escapeHtml(PUBLISHER.name)}</strong>`,
    page.version ? ` · checked against ${escapeHtml(page.version)}` : '',
    '</p>',
    `<p class="trust__date">Last reviewed <time datetime="${page.reviewed}">${humanDate(
      page.reviewed,
    )}</time></p>`,
    `<a class="trust__report" href="mailto:${PUBLISHER.email}?subject=${subject}">Report an error on this page</a>`,
    '</div>',
  ].join('');
}

/** The FAQ the structured data also describes, as real readable markup. */
export function faqMarkup(faqs) {
  if (!faqs || !faqs.length) return '';
  const items = faqs
    .map(
      (entry) =>
        `<details class="faq__item"><summary>${escapeHtml(entry.question)}</summary><p>${escapeHtml(
          entry.answer,
        )}</p></details>`,
    )
    .join('');
  return `<section class="faq"><h2 id="questions-people-ask">Questions people ask</h2>${items}</section>`;
}
