/**
 * Render an HTML example in headless Chrome and print what the browser
 * actually computed.
 *
 *   node scripts/html-run.js <file.html>
 *
 * WHY THIS EXISTS. Every other track on this site earns its "code tested"
 * badge by executing the example: Python and JavaScript run, SQL runs against
 * SQLite. HTML and CSS had no runner, so a page claiming "this div ends up
 * 300px wide" or "the green rule wins" was an author's belief, not a checked
 * fact. Those claims are exactly the ones a reader predicts wrongly, so they
 * are the ones worth publishing — and worth being unable to publish wrong.
 *
 * Called by scripts/verify-examples.js, which makes an ```html block followed
 * by an ```output block a CLAIM, re-checked on every build.
 *
 * HOW AN AUTHOR DECLARES A MEASUREMENT
 *
 *   <div class="box" data-measure="width,height,display">
 *
 * Every [data-measure] element is read in document order and one row is
 * printed per property. A property is either a CSS property (resolved through
 * getComputedStyle, so custom properties such as `--gap` work too) or one of
 * the layout facts getComputedStyle cannot tell you:
 *
 *   rect.width  rect.height  rect.top  rect.left  rect.right  rect.bottom
 *                              getBoundingClientRect, viewport-relative
 *   client.width client.height            the padding box, scrollbars excluded
 *   scroll.width scroll.height            how big the content actually is
 *   offset.width offset.height            the border box, rounded to integers
 *   overflowing                           does the content exceed the box
 *   topmost                               which element is painted at the
 *                                         centre of this one (elementFromPoint)
 *   tag  parent  children  childCount     what the PARSER built, which is not
 *   text  codepoints                      always what the author typed
 *
 * `data-label="..."` renames an element in the output; without it the label
 * is a CSS-ish `tag#id.class` description. `data-at="500"` pauses every
 * running animation at 500ms before this element is measured, which is what
 * makes a keyframe claim checkable rather than approximate.
 *
 * BYTE STABILITY IS THE WHOLE JOB
 *
 * A number that changes on another machine is a build that fails at random,
 * and a build that fails at random is one nobody reads. So:
 *
 *   - the viewport is pinned to VIEWPORT below, at device scale 1, with
 *     scrollbars hidden, so `vw`, `%` and `auto-fit` resolve identically;
 *   - a base stylesheet pins font-family, font-size and line-height BEFORE
 *     the author's styles, so anything derived from `em`, `rem` or line box
 *     height is fixed. Text ADVANCE WIDTH still comes from the installed
 *     font, so a measured width that depends on glyphs (shrink-to-fit boxes,
 *     `ch`, wrapped text) is only as stable as that font — measure explicit
 *     sizes, or declare the font in the example and say so on the page;
 *   - remote fonts are blocked outright, so a stray network request cannot
 *     move a number;
 *   - fractional pixels are reported to three decimals, which is how Chrome
 *     serialises computed values, and is exact: layout works in 1/64px.
 *
 * Nothing else is printed. No timings, no Chrome banner, no file paths.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Pinned, because `vw` and `auto-fit` are answers about the viewport. */
const VIEWPORT = { width: 1200, height: 800 };

/**
 * `--window-size` is the WINDOW, not the viewport, and headless Chrome still
 * subtracts the host platform's window decorations from it. On this build
 * (Chrome 159, Windows 11) that is 18px across and 96px down, measured rather
 * than assumed: `--window-size=1200,800` gives a 1182x704 viewport.
 *
 * Guessing wrong here would silently move every number on every page, so the
 * injected script ASSERTS the viewport it actually got and replaces the whole
 * output with a loud error if it is not exactly VIEWPORT. A build on a machine
 * that decorates windows differently then fails with the real figures in the
 * message instead of publishing a thousand wrong pixels.
 */
const WINDOW_CHROME = { width: 18, height: 96 };

const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

function chromePath() {
  for (const candidate of CHROME_CANDIDATES) {
    if (existsSync(candidate)) return candidate;
  }
  // Last resort: trust PATH. Fails loudly below if it is not there either.
  return 'chrome';
}

/**
 * The stylesheet that makes the numbers the same everywhere.
 *
 * It is deliberately thin. Resetting the body margin or the heading sizes
 * would hide the browser's own defaults, and "what the browser does before
 * you write any CSS" is one of the things this track has to teach. Only the
 * things that would otherwise differ per machine are pinned.
 */
const BASE_STYLE = [
  '<style id="verify-base">',
  'html{font-family:Arial,"Helvetica Neue",Helvetica,sans-serif;font-size:16px;line-height:1.5}',
  '</style>',
].join('');

/**
 * The measuring script, as ES5 so it cannot trip on an old Chrome, and with
 * no template literals so it can be embedded in this file without escaping.
 */
const MEASURE_SCRIPT = `
(function () {
  var WANT_WIDTH = __VIEWPORT_WIDTH__;
  var WANT_HEIGHT = __VIEWPORT_HEIGHT__;

  function round(value) {
    return String(Math.round(value * 1000) / 1000);
  }

  function describe(el) {
    if (!el) return '(nothing)';
    if (el === document.documentElement) return 'html';
    if (el.getAttribute && el.getAttribute('data-label')) {
      return el.getAttribute('data-label');
    }
    var name = el.tagName.toLowerCase();
    if (el.id) name += '#' + el.id;
    var cls = (el.getAttribute && el.getAttribute('class')) || '';
    cls = cls.replace(/^\\s+|\\s+$/g, '');
    if (cls) name += '.' + cls.split(/\\s+/).join('.');
    return name;
  }

  // ASCII whitespace ONLY, spelled out. \\s in JavaScript also matches the
  // no-break space, so the obvious \\s+ collapse turns U+00A0 into U+0020 and
  // the entities lesson reports that &nbsp; produced an ordinary space. The
  // whole point of that page is that it did not.
  function collapse(text) {
    return String(text)
      .replace(/[ \\t\\n\\r\\f]+/g, ' ')
      .replace(/^ | $/g, '');
  }

  function codepoints(text) {
    var out = [];
    for (var i = 0; i < text.length; i += 1) {
      var code = text.codePointAt(i);
      if (code > 0xffff) i += 1;
      out.push('U+' + code.toString(16).toUpperCase());
    }
    return out.join(' ');
  }

  function childTags(el) {
    var tags = [];
    for (var i = 0; i < el.children.length; i += 1) {
      tags.push(el.children[i].tagName.toLowerCase());
    }
    return tags.length ? tags.join(' ') : '(none)';
  }

  function read(el, prop) {
    var rect = el.getBoundingClientRect();
    var style = getComputedStyle(el);

    switch (prop) {
      case 'rect.width': return round(rect.width) + 'px';
      case 'rect.height': return round(rect.height) + 'px';
      case 'rect.top': return round(rect.top) + 'px';
      case 'rect.left': return round(rect.left) + 'px';
      case 'rect.right': return round(rect.right) + 'px';
      case 'rect.bottom': return round(rect.bottom) + 'px';
      case 'client.width': return el.clientWidth + 'px';
      case 'client.height': return el.clientHeight + 'px';
      case 'scroll.width': return el.scrollWidth + 'px';
      case 'scroll.height': return el.scrollHeight + 'px';
      case 'offset.width': return el.offsetWidth + 'px';
      case 'offset.height': return el.offsetHeight + 'px';
      case 'overflowing':
        return el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight
          ? 'yes'
          : 'no';
      case 'topmost':
        return describe(
          document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2
          )
        );
      case 'tag': return el.tagName.toLowerCase();
      case 'parent': return describe(el.parentElement);
      case 'children': return childTags(el);
      case 'childCount': return String(el.children.length);
      case 'text': return collapse(el.textContent);
      case 'codepoints': return codepoints(collapse(el.textContent));
      default:
        break;
    }

    var value = style.getPropertyValue(prop);
    value = String(value).replace(/^\\s+|\\s+$/g, '');
    if (value !== '') return value;
    // An empty string means two different things, and a typo must not look
    // like a legitimate result.
    return prop.indexOf('--') === 0 ? '(not set)' : '(no such property)';
  }

  function pauseAnimationsAt(ms) {
    var animations = document.getAnimations ? document.getAnimations() : [];
    for (var i = 0; i < animations.length; i += 1) {
      try {
        animations[i].pause();
        animations[i].currentTime = ms;
      } catch (error) {
        /* an animation that cannot be seeked is not a measurement */
      }
    }
  }

  function pad(text, width) {
    var out = text;
    while (out.length < width) out += ' ';
    return out;
  }

  function table(rows) {
    var headers = ['element', 'property', 'value'];
    var widths = [headers[0].length, headers[1].length, headers[2].length];
    var i;
    var c;
    for (i = 0; i < rows.length; i += 1) {
      for (c = 0; c < 3; c += 1) {
        if (rows[i][c].length > widths[c]) widths[c] = rows[i][c].length;
      }
    }
    function line(cells) {
      var parts = [];
      for (var k = 0; k < 3; k += 1) parts.push(pad(cells[k], widths[k]));
      return parts.join(' | ').replace(/\\s+$/, '');
    }
    var lines = [line(headers)];
    var rule = [];
    for (c = 0; c < 3; c += 1) {
      rule.push(new Array(widths[c] + 1).join('-'));
    }
    lines.push(rule.join('-+-'));
    for (i = 0; i < rows.length; i += 1) lines.push(line(rows[i]));
    return lines.join('\\n');
  }

  function viewportFault() {
    var width = document.documentElement.clientWidth;
    var height = document.documentElement.clientHeight;
    if (width === WANT_WIDTH && height === WANT_HEIGHT) return null;
    return (
      'VIEWPORT MISMATCH: measured ' +
      width +
      'x' +
      height +
      ', expected ' +
      WANT_WIDTH +
      'x' +
      WANT_HEIGHT +
      '. Every length on this page depends on it. Adjust WINDOW_CHROME in ' +
      'scripts/html-run.js for this platform.'
    );
  }

  function measure() {
    var elements = document.querySelectorAll('[data-measure]');
    var rows = [];
    for (var i = 0; i < elements.length; i += 1) {
      var el = elements[i];
      var at = el.getAttribute('data-at');
      if (at !== null) pauseAnimationsAt(Number(at));
      var props = el.getAttribute('data-measure').split(',');
      for (var p = 0; p < props.length; p += 1) {
        var prop = props[p].replace(/^\\s+|\\s+$/g, '');
        if (!prop) continue;
        rows.push([describe(el), prop, read(el, prop)]);
      }
    }
    var fault = viewportFault();
    var text = fault
      ? fault
      : rows.length
        ? table(rows)
        : 'no [data-measure] element in this example - nothing was checked';

    var pre = document.getElementById('verify-output');
    if (!pre) {
      pre = document.createElement('pre');
      pre.id = 'verify-output';
      document.body.appendChild(pre);
    }
    pre.textContent = text;
  }

  // Measured three times on purpose. The synchronous pass guarantees there is
  // always something to extract even if a later event never fires; the load
  // and fonts passes correct it once every resource is in. The last one wins.
  measure();
  window.addEventListener('load', measure);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(measure);
  }
})();
`
  .replace('__VIEWPORT_WIDTH__', String(VIEWPORT.width))
  .replace('__VIEWPORT_HEIGHT__', String(VIEWPORT.height));

/** Wrap an author's fragment, or thread the injection into a full document. */
function assemble(source) {
  const script = `<script>${MEASURE_SCRIPT}</script>`;
  const isDocument = /<!doctype/i.test(source) || /<html[\s>]/i.test(source);

  if (isDocument) {
    let out = source;
    if (/<head[\s>]/i.test(out)) {
      out = out.replace(/<head([^>]*)>/i, (match) => `${match}${BASE_STYLE}`);
    } else if (/<html[\s>]/i.test(out)) {
      out = out.replace(/<html([^>]*)>/i, (match) => `${match}${BASE_STYLE}`);
    } else {
      out = BASE_STYLE + out;
    }
    if (/<\/body>/i.test(out)) {
      out = out.replace(/<\/body>/i, `${script}</body>`);
    } else {
      out += script;
    }
    return out;
  }

  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8" />',
    '<title>measurement</title>',
    BASE_STYLE,
    '</head>',
    '<body>',
    source,
    script,
    '</body>',
    '</html>',
  ].join('\n');
}

const ENTITIES = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': '\u00a0',
};

function unescapeHtml(text) {
  return text.replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39);/g, (match) => ENTITIES[match] ?? match);
}

/** Pull the text of <pre id="verify-output"> out of a dumped DOM. */
function extract(dom) {
  const match = dom.match(/<pre id="verify-output">([\s\S]*?)<\/pre>/);
  if (!match) return null;
  return unescapeHtml(match[1]).replace(/\r\n/g, '\n').replace(/\s+$/, '');
}

function main() {
  const input = process.argv[2];
  if (!input) {
    console.error('usage: node scripts/html-run.js <file.html>');
    process.exit(1);
  }

  const source = readFileSync(input, 'utf8');
  const dir = mkdtempSync(join(tmpdir(), 'htmlrun-'));

  try {
    const page = join(dir, 'page.html');
    writeFileSync(page, assemble(source), 'utf8');

    const result = spawnSync(
      chromePath(),
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        `--window-size=${VIEWPORT.width + WINDOW_CHROME.width},${
          VIEWPORT.height + WINDOW_CHROME.height
        }`,
        // A fresh profile every run: a shared one picks up the user's own
        // Chrome state, and two builds would not agree.
        `--user-data-dir=${join(dir, 'profile')}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-extensions',
        '--disable-remote-fonts',
        '--disable-lcd-text',
        '--virtual-time-budget=2000',
        '--dump-dom',
        pathToFileURL(page).href,
      ],
      { encoding: 'utf8', timeout: 30000, maxBuffer: 32 * 1024 * 1024 },
    );

    if (result.error) {
      console.error(`html-run: could not start Chrome — ${result.error.message}`);
      process.exit(1);
    }

    const output = extract(result.stdout || '');
    if (output === null) {
      console.error('html-run: Chrome produced no #verify-output.');
      const noise = (result.stderr || '').trim();
      if (noise) console.error(noise.split('\n').slice(0, 10).join('\n'));
      process.exit(1);
    }

    process.stdout.write(`${output}\n`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

main();
