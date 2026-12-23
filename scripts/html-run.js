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
 *   focusable                             whether focus() actually lands on it
 *   tag  parent  children  childCount     what the PARSER built, which is not
 *                                         always what the author typed
 *   text  codepoints                      the RENDERED text, whitespace already
 *                                         collapsed by the browser
 *   dom.text  dom.codepoints              the text the parser stored, which is
 *                                         not collapsed at all. Tabs, newlines
 *                                         and invisible characters are shown as
 *                                         escapes so the two can be compared
 *   attr.<name>                           the attribute as the author typed it
 *   prop.<dotted.path>                     the IDL property the DOM made of it,
 *                                         so prop.type on a bare <input> is
 *                                         "text" and prop.validity.valueMissing
 *                                         is a real validation result
 *
 * `data-label="..."` renames an element in the output; without it the label
 * is a CSS-ish `tag#id.class` description. `data-at="500"` pauses every
 * running animation at 500ms before this element is measured, which is what
 * makes a keyframe claim checkable rather than approximate. `data-focus`
 * focuses the element for the duration of its own measurements, so that
 * :focus and :focus-visible resolve to something other than nothing.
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
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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

  // Invisible characters are the subject of a whole lesson, so they are shown
  // rather than swallowed: a raw tab would also break the one-line table, and
  // a raw U+00A0 written into a Markdown file is a trap for whoever edits it
  // next. fromCharCode(92) is a backslash, spelled that way so no layer of
  // quoting between here and the browser can mangle it.
  var BACKSLASH = String.fromCharCode(92);
  var ESCAPED = [9, 10, 12, 13, 92, 0xa0, 0xad, 0x200b, 0x200d, 0xfeff];

  function escapeChar(code) {
    if (code === 9) return BACKSLASH + 't';
    if (code === 10) return BACKSLASH + 'n';
    if (code === 12) return BACKSLASH + 'f';
    if (code === 13) return BACKSLASH + 'r';
    if (code === 92) return BACKSLASH + BACKSLASH;
    return BACKSLASH + 'u' + ('0000' + code.toString(16).toUpperCase()).slice(-4);
  }

  function show(text) {
    var out = '';
    for (var i = 0; i < text.length; i += 1) {
      var code = text.charCodeAt(i);
      out += ESCAPED.indexOf(code) === -1 ? text.charAt(i) : escapeChar(code);
    }
    return out;
  }

  // ASCII whitespace ONLY, spelled out, and used only where a value is known
  // to be one line already. \\s in JavaScript also matches the no-break space,
  // so the obvious \\s+ collapse turns U+00A0 into U+0020 and the entities
  // lesson would report that &nbsp; produced an ordinary space. It did not.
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

  // The runner injects a stylesheet into the head and a script into the body.
  // Reporting those as the author's children would be a measurement of this
  // file rather than of their document, so they are left out of every
  // structural answer.
  var INJECTED = { 'verify-base': 1, 'verify-script': 1, 'verify-output': 1 };

  function authorChildren(el) {
    var kept = [];
    for (var i = 0; i < el.children.length; i += 1) {
      if (!INJECTED[el.children[i].id]) kept.push(el.children[i]);
    }
    return kept;
  }

  function childTags(el) {
    var kept = authorChildren(el);
    var tags = [];
    for (var i = 0; i < kept.length; i += 1) tags.push(kept[i].tagName.toLowerCase());
    return tags.length ? tags.join(' ') : '(none)';
  }

  /** A dotted path through the element's IDL properties: validity.valid. */
  function resolve(el, path) {
    var parts = path.split('.');
    var value = el;
    for (var i = 0; i < parts.length; i += 1) {
      if (value === null || value === undefined) return undefined;
      value = value[parts[i]];
    }
    return value;
  }

  function format(value) {
    if (value === undefined) return '(no such property)';
    if (value === null) return '(null)';
    if (value.nodeType === 1) return describe(value);
    if (typeof value === 'string') {
      return value === '' ? '(empty string)' : collapse(show(value));
    }
    if (typeof value === 'boolean' || typeof value === 'number') return String(value);
    if (typeof value.length === 'number' && typeof value !== 'function') {
      var parts = [];
      for (var i = 0; i < value.length; i += 1) {
        parts.push(value[i] && value[i].nodeType === 1 ? describe(value[i]) : String(value[i]));
      }
      return parts.length ? parts.join(' ') : '(empty)';
    }
    return String(value);
  }

  function read(el, prop) {
    // Two readings that are not CSS at all. attr.x is what the author typed;
    // prop.x is what the DOM made of it, and the gap between them is the
    // lesson on half the pages in the forms block: an input with no type
    // attribute has a type of 'text', and a button with none submits.
    if (prop.indexOf('attr.') === 0) {
      var attribute = el.getAttribute(prop.slice(5));
      if (attribute === null) return '(absent)';
      return attribute === '' ? '(empty string)' : collapse(show(attribute));
    }
    if (prop.indexOf('prop.') === 0) {
      return format(resolve(el, prop.slice(5)));
    }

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
      // Asked by trying it, because the obvious answer lies: an <a> with no
      // href reports tabIndex 0 in Chrome and cannot be focused. The only
      // honest test is to focus it and look at where focus went.
      case 'focusable': {
        if (!el.focus) return 'no';
        // Restore the state found, rather than always blurring: under
        // data-focus the element is ALREADY focused, and blurring it here
        // silently turned every :focus-visible measurement listed after
        // "focusable" into "none". A probe must leave the thing it probed
        // exactly as it found it.
        var wasFocused = document.activeElement === el;
        el.focus();
        var landed = document.activeElement === el;
        if (!wasFocused && el.blur) el.blur();
        return landed ? 'yes' : 'no';
      }
      case 'tag': return el.tagName.toLowerCase();
      case 'parent': return describe(el.parentElement);
      case 'children': return childTags(el);
      case 'childCount': return String(authorChildren(el).length);
      // RENDERED text — what a reader sees, with whitespace already collapsed
      // by the browser according to the white-space property.
      case 'text': return show(el.innerText);
      // Not passed through show(): a code point list is already a visible
      // spelling, and escaping first would report U+5C U+74 for a tab.
      case 'codepoints': return codepoints(el.innerText);
      // What the PARSER stored, uncollapsed. textContent is not collapsed at
      // all; collapsing happens during layout. Reporting only one of the two
      // would make every claim about whitespace quietly untrue.
      case 'dom.text': return show(el.textContent);
      case 'dom.codepoints': return codepoints(el.textContent);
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
      // data-focus measures the element while it HAS focus, which is the only
      // way to report what :focus or :focus-visible actually resolves to. A
      // focus ring measured on an unfocused element is always "none", which
      // would make a page about focus rings quietly meaningless.
      var wantsFocus = el.hasAttribute('data-focus');
      if (wantsFocus && el.focus) el.focus();
      var props = el.getAttribute('data-measure').split(',');
      for (var p = 0; p < props.length; p += 1) {
        var prop = props[p].replace(/^\\s+|\\s+$/g, '');
        if (!prop) continue;
        rows.push([describe(el), prop, read(el, prop)]);
      }
      if (wantsFocus && el.blur) el.blur();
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
  const script = `<script id="verify-script">${MEASURE_SCRIPT}</script>`;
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

/**
 * How long to wait for Chrome, in milliseconds.
 *
 * This MUST stay below the timeout verify-examples.js allows each example
 * (15s). When the caller's timeout fires first it kills this script and NOT
 * the browser underneath it, so every slow example leaves a headless Chrome
 * running, each orphan makes the next launch slower, and a build that started
 * green degrades into timeouts. Finishing first is what lets the cleanup
 * below actually run.
 */
const CHROME_TIMEOUT = 7_000;

/**
 * Attempts allowed, and the total they must fit inside.
 *
 * A launch normally takes about two seconds. It takes much longer when several
 * builds of this repo run at once, and occasionally long enough that Chrome is
 * killed before it has written anything — a failure that says nothing about the
 * page being measured. One retry turns that blip into a pass while still
 * finishing inside the caller's budget: 7s, then whatever is left of 13s.
 */
const ATTEMPTS = 2;
const TOTAL_BUDGET = 13_000;

/**
 * One profile per verify RUN, not per example.
 *
 * Building a fresh Chrome profile is most of the cost of a launch, and a
 * verify of this track makes a hundred of them. Keying the directory to the
 * parent process means every example in one run reuses a profile while two
 * concurrent runs — four windows building this repo at once — still get their
 * own, so neither waits on the other's profile lock.
 */
function profileDir() {
  return join(tmpdir(), `htmlrun-p${process.ppid}`);
}

/**
 * Remove profiles belonging to runs that have finished.
 *
 * No single invocation knows it is the last of its run, so nothing can delete
 * the shared profile on the way out. Instead each run clears up after the dead:
 * if the owning process id is gone, so is the run.
 */
function sweepDeadProfiles() {
  let entries;
  try {
    entries = readdirSync(tmpdir());
  } catch {
    return;
  }
  for (const entry of entries) {
    const owner = /^htmlrun-p(\d+)$/.exec(entry);
    if (!owner || Number(owner[1]) === process.ppid) continue;
    try {
      // Signal 0 tests for existence without touching the process.
      process.kill(Number(owner[1]), 0);
    } catch {
      try {
        rmSync(join(tmpdir(), entry), { recursive: true, force: true });
      } catch {
        // Best-effort cleanup of somebody else's dead profile. On Windows
        // `force: true` does NOT suppress EPERM when the directory is still
        // locked (Chrome shutting down, or an antivirus scan), and an
        // uncaught throw here crashes the runner -- whose stack trace then
        // gets captured as a page's expected output and VERIFIES. Leaving a
        // stale temp directory behind is strictly better than that.
      }
    }
  }
}

/** Kill a Chrome that outlived its welcome, along with its child processes. */
function killTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/F', '/T', '/PID', String(pid)], {
        stdio: 'ignore',
      });
    } else {
      process.kill(-pid, 'SIGKILL');
    }
  } catch {
    /* already gone, which is the outcome we wanted */
  }
}

function main() {
  const input = process.argv[2];
  if (!input) {
    console.error('usage: node scripts/html-run.js <file.html>');
    process.exit(1);
  }

  const source = readFileSync(input, 'utf8');
  sweepDeadProfiles();
  const dir = mkdtempSync(join(tmpdir(), 'htmlrun-page-'));

  try {
    const page = join(dir, 'page.html');
    writeFileSync(page, assemble(source), 'utf8');

    const started = Date.now();
    let output = null;
    let lastNoise = '';
    let lastError = null;

    for (let attempt = 1; attempt <= ATTEMPTS && output === null; attempt += 1) {
      const left = TOTAL_BUDGET - (Date.now() - started);
      if (attempt > 1 && left < 1_500) break;
      const budget = Math.min(CHROME_TIMEOUT, Math.max(left, 1_500));

      const result = runChrome(page, budget);

      // spawnSync's timeout kills the process it started and not the processes
      // that one started, so the renderer and the GPU helper survive it.
      if (result.error || result.signal) killTree(result.pid);

      if (result.error) {
        lastError = result.error;
        continue;
      }
      output = extract(result.stdout || '');
      if (output === null) lastNoise = (result.stderr || '').trim();
    }

    if (output === null) {
      if (lastError) {
        console.error(`html-run: Chrome did not finish — ${lastError.message}`);
      } else {
        console.error('html-run: Chrome produced no #verify-output.');
        if (lastNoise) console.error(lastNoise.split('\n').slice(0, 10).join('\n'));
      }
      process.exit(1);
    }

    process.stdout.write(`${output}\n`);
  } finally {
    // Cleanup must never become the answer. On Windows a page file can still
    // be held open for a moment after Chrome exits, and an unguarded rmSync
    // then throws — which printed a Node stack trace where the measurements
    // should have been, and html-fill wrote that trace into the page.
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    } catch {
      /* a temp directory left behind is litter; a failed build is a defect */
    }
  }
}

/** One Chrome launch against an already-assembled page. */
function runChrome(page, budget) {
  return spawnSync(
    chromePath(),
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--window-size=${VIEWPORT.width + WINDOW_CHROME.width},${
        VIEWPORT.height + WINDOW_CHROME.height
      }`,
      // Never the reader's own profile: it would pick up their extensions,
      // their zoom level and their fonts, and two machines would not agree.
      `--user-data-dir=${profileDir()}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-remote-fonts',
      '--disable-lcd-text',
      // Everything a browser does that a measurement does not need. These
      // are startup cost, and startup cost is the whole cost here.
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-default-apps',
      '--disable-sync',
      '--disable-breakpad',
      '--metrics-recording-only',
      '--no-pings',
      '--mute-audio',
      '--disable-features=Translate,MediaRouter,OptimizationHints,AcceptCHFrame',
      '--virtual-time-budget=2000',
      '--dump-dom',
      pathToFileURL(page).href,
    ],
    { encoding: 'utf8', timeout: budget, maxBuffer: 32 * 1024 * 1024 },
  );
}

main();
