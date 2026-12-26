/**
 * Run a React example and print what React actually produced.
 *
 *   node scripts/react-run.js <file.tsx>             # server render, in Node
 *   node scripts/react-run.js --browser <file.tsx>   # real DOM, headless Chrome
 *   node scripts/react-run.js --errors <file.tsx>    # compile only, diagnostics
 *
 * This is a SEPARATE track from TypeScript with its own runner, its own fences
 * and its own content directory. It shares only the compiler: JSX is
 * transpiled with `tsc --jsx react-jsx` rather than by adding Babel, so one
 * toolchain serves both tracks and the JSX is typechecked as a side effect.
 *
 * THREE MODES, AND THE DEFAULT IS NOT A BROWSER
 *
 *   ```react         renderToStaticMarkup in Node. Deterministic HTML string,
 *                    no browser, fast. Covers props, composition, conditional
 *                    rendering, lists, keys and context — most of the track.
 *
 *   ```react-dom     headless Chrome, for the things a string cannot show:
 *                    hooks, events, effects and StrictMode.
 *
 *   ```react-errors  compile only. Output = the DIAGNOSTICS, verbatim, for a
 *                    component that is wrong in a way only the checker sees —
 *                    a missing prop, a prop of the wrong type, a readonly
 *                    array being pushed to. A clean compile is a FAILURE here,
 *                    exactly as in ts-run.js.
 *
 * Server rendering is the default because it is honest and cheap. A browser is
 * used only where the behaviour genuinely requires one.
 *
 * WHY THE BROWSER MODE IS BUILT THE WAY IT IS
 *
 * Two facts about React 19, both measured on this machine rather than assumed,
 * dictate the design:
 *
 * 1. **React 19 ships no UMD build.** Only CommonJS. A plain `<script src>`
 *    cannot load it and adding a bundler would break the one-toolchain rule.
 *    But react-dom-client has exactly three internal requires — react,
 *    react-dom and scheduler — so a ~10-line CJS shim in the page resolves
 *    them all. Verified: React 19.3.1 loads and renders this way.
 *
 * 2. **React never commits to the DOM under `--virtual-time-budget`.** The
 *    scheduler drives commits through MessageChannel, which Chrome's virtual
 *    time does not pump. Polling the DOM at 0, 10, 50, 200, 600 and 1500ms
 *    returns an empty container every single time. A runner written the
 *    obvious way reports a blank page forever and blames the example.
 *
 *    The fix is `flushSync`, which forces a synchronous commit. So the HARNESS
 *    owns mounting and interaction, and the example owns only the component.
 *    That is better for the reader anyway: pages show an idiomatic
 *    `export function Counter()` with no test scaffolding in view.
 *
 * WHAT AN EXAMPLE DECLARES
 *
 *   ```react       a complete program. It imports renderToStaticMarkup itself
 *                  and prints. What the reader sees is what ran.
 *
 *   ```react-dom   `export default` or `export function App()` — the component
 *                  to mount — and optionally `export const clicks = ['#id']`,
 *                  a list of selectors to click in order. The harness prints
 *                  the container's text after mounting and after each click.
 *
 * DETERMINISM
 *
 *   - Development builds of React are loaded in browser mode, because the
 *     warnings ARE the lesson on several pages. The version is stated on every
 *     page, and a page showing a warning and a page showing production
 *     behaviour are different claims.
 *   - console.error and console.warn are captured deliberately. React reports
 *     key warnings and hydration mismatches there rather than on stdout, so a
 *     page that does not capture them would silently drop the thing it is
 *     about.
 *   - Chrome is given a pinned profile directory and no network access to
 *     anything but the local file.
 *   - `useId` is avoided in asserted markup. Its output is stable for a given
 *     tree but arbitrary-looking, and a page asserting it would be fragile
 *     against any change above it in the tree.
 *
 * A RUNNER MUST NOT CRASH INTO ITS OWN OUTPUT CHANNEL
 *
 * A Node stack trace or a Chrome launch failure captured as a page's expected
 * output verifies green forever, because the checker sees a code block rather
 * than a crash. Every failure of the runner itself is reported with a
 * `react-run:` prefix, which neither React nor a running example produces.
 */

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TSC = join(ROOT, 'node_modules', 'typescript', 'lib', 'tsc.js');
const MODULES = join(ROOT, 'node_modules');

// Generous on purpose. Four windows build this repo at once, and a tsc
// invocation that normally takes two seconds can take ten times that under
// contention. A timeout here surfaces as "node could not be started", which
// reads as a broken example rather than a busy machine.
const TIMEOUT_MS = 90_000;
const CHROME_TIMEOUT = 60_000;

/** Same search order as html-run.js, which already drives Chrome here. */
const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

function bail(message) {
  process.stdout.write(`react-run: Error: ${message}\n`);
  process.exit(1);
}

function chromePath() {
  for (const candidate of CHROME_CANDIDATES) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  return null;
}

/** Compiler options shared by both modes. */
function compilerOptions(module) {
  return {
    strict: true,
    target: 'es2022',
    module,
    // `bundler` pairs with both of the modules used here (esnext and
    // commonjs). NodeNext is deliberately NOT used: under it tsc decides
    // CommonJS or ESM from the nearest package.json, which it reads while
    // compiling, so the emitted format would depend on a file written later.
    moduleResolution: 'bundler',
    jsx: 'react-jsx',
    skipLibCheck: true,
    // es2023 for the non-mutating array methods (toSorted, toReversed,
    // with, findLast). Node 24 has them all at runtime, and the state pages
    // need them to show the alternative to sort() and reverse().
    lib: ['es2023', 'dom'],
    // react and react-dom ship no types of their own; these are the pinned
    // @types packages. Named explicitly for the same reason as the TypeScript
    // runner: tsc will not auto-discover @types through the junction below.
    types: ['node', 'react', 'react-dom'],
    outDir: 'out',
  };
}

function linkModules(work) {
  const link = join(work, 'node_modules');
  if (existsSync(link)) return;
  if (!existsSync(MODULES)) bail('node_modules is missing. Run npm install.');
  try {
    symlinkSync(MODULES, link, 'junction');
  } catch (error) {
    bail(`could not link node_modules: ${error.message}`);
  }
}

function step(command, args, cwd) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: TIMEOUT_MS,
    cwd,
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
  });
  if (result.error) bail(`${command} could not be started: ${result.error.message}`);
  if (result.signal) bail(`${command} was killed (signal ${result.signal})`);
  return { text: `${result.stdout || ''}${result.stderr || ''}`, code: result.status };
}

/** Strip this machine out of anything printed. */
function normalise(text) {
  const BACKSLASH = String.fromCharCode(92);
  return text
    .split(BACKSLASH)
    .join('/')
    // The scheme goes first. Stripping it here leaves an ordinary absolute
    // path for the rules below; doing it afterwards lets the two patterns
    // overlap and swallow the start of the filename.
    .replace(/file:\/\/+/g, '')
    .replace(/'[^']*\/node_modules\/([^']+)'/g, "'/node_modules/$1'")
    .replace(/[A-Za-z]:\/[^\s'"()]*\/node_modules\//g, '/node_modules/')
    .replace(/[A-Za-z]:\/[^\s'"()]*\/react-run-[A-Za-z0-9]+\//g, '')
    .split('\n')
    .filter((line) => !/^\s+at (node:|async )/.test(line) && !/^\s+at .*\(node:/.test(line))
    .filter((line) => !/^Node\.js v\d/.test(line))
    .map((line) => line.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n+$/, '');
}

/**
 * Compile the example, failing loudly rather than publishing a broken one.
 *
 * A React example that does not typecheck is as broken as a TypeScript one:
 * JSX is checked by the same compiler, and a page showing output for a
 * component with a type error is a page lying about its own code.
 */
function compile(work, source, filename, module, diagnosticsAreOutput = false) {
  writeFileSync(join(work, filename), source, 'utf8');
  writeFileSync(
    join(work, 'tsconfig.json'),
    JSON.stringify({ compilerOptions: compilerOptions(module), include: [filename] }, null, 2),
    'utf8',
  );
  linkModules(work);

  const checked = step(process.execPath, [TSC, '-p', '.', '--pretty', 'false'], work);

  if (diagnosticsAreOutput) {
    // ```react-errors: the page claims this component is REJECTED, so a clean
    // compile means the example demonstrates nothing — the same guard ts-run.js
    // applies, for the same reason.
    if (checked.code === 0) {
      bail(
        'this ```react-errors example compiled cleanly. It was supposed to be ' +
          'rejected, so it demonstrates nothing. Fix the example, or move it ' +
          'to a ```react block.',
      );
    }
    const diagnostics = normalise(checked.text);
    if (!diagnostics) bail(`tsc exited ${checked.code} but printed no diagnostics`);
    return { diagnostics };
  }

  if (checked.code !== 0) {
    bail(
      `this React example does not typecheck, so its output would be a lie. ` +
        `Diagnostics:\n${normalise(checked.text)}`,
    );
  }

  const built = join(work, 'out', filename.replace(/\.tsx$/, '.js'));
  // tsc emits nothing when the file has no top-level statements to emit, and a
  // missing artefact must never reach `node` as the string "undefined" — that
  // crashes INSIDE the example's own process, where the react-run: prefix
  // cannot reach, and the fill script captures the stack trace as the page's
  // expected output. This exact mistake put a MODULE_NOT_FOUND into four
  // output blocks before the guard existed.
  if (!existsSync(built)) {
    bail(`tsc reported success but emitted no ${filename.replace(/\.tsx$/, '.js')}`);
  }
  return { built };
}

// ---------------------------------------------------------------------------
// Mode 1 — server rendering, in Node
// ---------------------------------------------------------------------------

function renderOnServer(work, source) {
  // esnext, so the emitted file is ESM whatever any package.json says, and
  // the example's own `import` statements run as written.
  const { built } = compile(work, source, 'example.tsx', 'esnext');
  // Node decides module format from the extension plus the nearest
  // package.json, so the emitted .js must be declared a module.
  writeFileSync(join(work, 'out', 'package.json'), JSON.stringify({ type: 'module' }), 'utf8');

  const ran = step(process.execPath, ['--no-warnings', built], work);
  let out = normalise(ran.text);
  if (ran.code !== 0) out += `${out ? '\n' : ''}[exit status ${ran.code}]`;
  return out;
}

// ---------------------------------------------------------------------------
// Mode 2 — a real DOM, in headless Chrome
// ---------------------------------------------------------------------------

/**
 * The CJS shim, the React bundles, the example, and the driver, as one file.
 *
 * Everything is inlined because the page is loaded over file:// and must make
 * no network request at all.
 */
function buildPage(work, bundlePath) {
  const read = (...parts) => readFileSync(join(MODULES, ...parts), 'utf8');

  const modules = [
    ['react', read('react', 'cjs', 'react.development.js')],
    ['scheduler', read('scheduler', 'cjs', 'scheduler.development.js')],
    ['react-dom', read('react-dom', 'cjs', 'react-dom.development.js')],
    ['react-dom/client', read('react-dom', 'cjs', 'react-dom-client.development.js')],
    ['react/jsx-runtime', read('react', 'cjs', 'react-jsx-runtime.development.js')],
    ['example', readFileSync(bundlePath, 'utf8')],
  ];

  const head = `<!doctype html><meta charset="utf-8"><title>react</title>
<div id="app"></div><pre id="verify-output"></pre>
<script>
var __mods = {};
var process = { env: { NODE_ENV: 'development' } };
var __log = [];
function require(name) {
  if (!__mods[name]) throw new Error('shim: no module ' + name);
  return __mods[name].exports;
}
function __define(name, factory) {
  var module = { exports: {} };
  __mods[name] = module;
  factory(module, module.exports);
}
function __say(text) {
  document.getElementById('verify-output').textContent = text;
}
// React reports key warnings and hydration mismatches through console.error
// and console.warn, not stdout. Several pages are ABOUT those messages, so
// they are captured rather than discarded.
// React's warnings are printf-style: the message carries %s placeholders and
// the substitutions follow as separate arguments. A real console applies them,
// so a shim that joins the arguments instead prints a literal "%s%s" into the
// middle of the one sentence these pages exist to show. Substitute first, then
// append whatever is left over.
function __format(args) {
  var parts = Array.prototype.slice.call(args);
  if (typeof parts[0] !== 'string' || parts[0].indexOf('%') === -1) {
    return parts.map(String).join(' ');
  }
  var rest = parts.slice(1);
  var text = parts[0].replace(/%[sdifoOc]/g, function (token) {
    if (!rest.length) return token;
    var value = rest.shift();
    return token === '%c' ? '' : String(value);
  });
  return rest.length ? text + ' ' + rest.map(String).join(' ') : text;
}

['log', 'warn', 'error'].forEach(function (level) {
  var original = console[level];
  console[level] = function () {
    __log.push((level === 'log' ? '' : level + ': ') + __format(arguments));
    original.apply(console, arguments);
  };
});
window.addEventListener('error', function (event) {
  __say('react-run: Error: ' + event.message);
});
</script>
`;

  const defines = modules
    .map(
      ([name, code]) =>
        `<script>__define(${JSON.stringify(name)}, function (module, exports) {\n${code}\n});</script>\n`,
    )
    .join('');

  // The driver. flushSync is what makes any of this observable — see the
  // header for why virtual time alone never commits.
  const driver = `<script>
(async function () {
  try {
    var React = require('react');
    var client = require('react-dom/client');
    var flushSync = require('react-dom').flushSync;
    var example = require('example');

    var Component = example.default || example.App || example.Component;
    if (typeof Component !== 'function') {
      __say('react-run: Error: the example must export a component, as ' +
            '\`export default\` or \`export function App()\`.');
      return;
    }

    var host = document.getElementById('app');
    var root = client.createRoot(host);
    var wrapped = example.strictMode === false
      ? React.createElement(Component)
      : React.createElement(React.StrictMode, null, React.createElement(Component));

    // Optional: selectors whose VALUE should be reported as well as the
    // container's text. Form controls keep their text in the DOM node rather
    // than as child text, so a page about inputs would otherwise assert a
    // line that shows none of what it is discussing.
    var reads = example.reads || [];
    function describe(label) {
      var text = host.textContent.trim();
      if (!reads.length) return label + ': ' + text;
      var values = [];
      for (var r = 0; r < reads.length; r++) {
        var el = document.querySelector(reads[r]);
        values.push(reads[r] + '=' + (el ? JSON.stringify(el.value) : 'gone'));
      }
      return label + ': ' + text + ' | ' + values.join(' ');
    }

    var lines = [];
    flushSync(function () { root.render(wrapped); });
    lines.push(describe('mount'));

    // Two ways for an example to declare what the harness should do:
    //
    //   export const clicks = ['#inc', '#inc'];
    //   export const steps  = [{ click: '#inc' }, { type: ['#name', 'Ada'] }];
    //
    // clicks stays because most pages only click. steps exists because a form
    // page cannot be demonstrated without typing, and a controlled input needs
    // a real input EVENT rather than an assignment: React listens for the
    // event, so setting .value alone updates the DOM and never the state,
    // which is the exact bug those pages are about.
    var steps = example.steps || (example.clicks || []).map(function (selector) {
      return { click: selector };
    });

    for (var i = 0; i < steps.length; i++) {
      var step = steps[i];

      // A wait step lets asynchronous work land. Needed for anything built on
      // a promise: the harness is otherwise entirely synchronous and would
      // dump the DOM before a resolved fetch had set any state.
      //
      // The flushSync afterwards is what makes the result visible. Awaiting
      // alone lets the promise settle and React's own commit still rides the
      // scheduler, which Chrome's virtual time never pumps.
      if (step.wait !== undefined) {
        await new Promise(function (done) { setTimeout(done, step.wait); });
        flushSync(function () {});
        lines.push(describe('after waiting ' + step.wait + 'ms'));
        continue;
      }

      var selector = step.click || (step.type && step.type[0]);
      var target = document.querySelector(selector);
      if (!target) {
        __say('react-run: Error: no element matches ' + selector);
        return;
      }

      if (step.click) {
        (function (el) {
          flushSync(function () { el.click(); });
        })(target);
        lines.push(describe('click ' + selector));
      } else {
        // Set the value through the native setter, then dispatch the event
        // React is actually listening for. Assigning to .value on a React
        // controlled input is swallowed, because React overrides the property
        // on the element instance.
        (function (el, text) {
          var proto = el instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
          var setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
          flushSync(function () {
            setter.call(el, text);
            el.dispatchEvent(new Event('input', { bubbles: true }));
          });
        })(target, step.type[1]);
        lines.push(describe('type "' + step.type[1] + '" into ' + selector));
      }
    }

    if (__log.length) {
      lines.push('--- console ---');
      for (var j = 0; j < __log.length; j++) lines.push(__log[j]);
    }
    __say(lines.join('\\n'));
  } catch (error) {
    __say('react-run: Error: ' + (error && error.message ? error.message : String(error)));
  }
})();
</script>
`;

  const page = join(work, 'page.html');
  writeFileSync(page, head + defines + driver, 'utf8');
  return page;
}

const ENTITIES = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

function extract(dom) {
  const match = dom.match(/<pre id="verify-output">([\s\S]*?)<\/pre>/);
  if (!match) return null;
  return match[1]
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39);/g, (entity) => ENTITIES[entity] ?? entity)
    .replace(/\r\n/g, '\n')
    .replace(/\s+$/, '');
}

/** One profile per verify run, swept like html-run.js does. */
function profileDir() {
  return join(tmpdir(), `reactrun-p${process.ppid}`);
}

function sweepDeadProfiles() {
  let entries;
  try {
    entries = readdirSync(tmpdir());
  } catch {
    return;
  }
  for (const entry of entries) {
    const owner = /^reactrun-p(\d+)$/.exec(entry);
    if (!owner || Number(owner[1]) === process.ppid) continue;
    try {
      process.kill(Number(owner[1]), 0);
    } catch {
      try {
        rmSync(join(tmpdir(), entry), { recursive: true, force: true });
      } catch {
        // Somebody else's dead profile, still locked. Leaving a stale temp
        // directory behind is strictly better than crashing into the output.
      }
    }
  }
}

function renderInBrowser(work, source) {
  const chrome = chromePath();
  if (!chrome) {
    bail('Chrome was not found. Set CHROME_BIN, or install Google Chrome.');
  }

  // CommonJS, so the shim's require() resolves the example's imports.
  const { built: bundle } = compile(work, source, 'example.tsx', 'commonjs');
  const page = buildPage(work, bundle);

  sweepDeadProfiles();
  mkdirSync(profileDir(), { recursive: true });

  const run = spawnSync(
    chrome,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--user-data-dir=${profileDir()}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-remote-fonts',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-default-apps',
      '--disable-sync',
      '--disable-breakpad',
      '--metrics-recording-only',
      '--no-pings',
      '--mute-audio',
      '--disable-features=Translate,MediaRouter,OptimizationHints,AcceptCHFrame',
      '--virtual-time-budget=4000',
      '--dump-dom',
      pathToFileURL(page).href,
    ],
    { encoding: 'utf8', timeout: CHROME_TIMEOUT, maxBuffer: 64 * 1024 * 1024 },
  );

  if (run.error) bail(`Chrome could not be started: ${run.error.message}`);
  if (run.signal) bail(`Chrome was killed after ${CHROME_TIMEOUT / 1000}s`);

  const text = extract(run.stdout || '');
  if (text === null) bail('Chrome produced no #verify-output element.');
  if (text === '') bail('the example rendered nothing and reported no error.');
  return normalise(text);
}

/**
 * Mode 3 — compile only, and the DIAGNOSTICS are the output.
 *
 * A React component can be wrong in ways only the checker sees: a missing
 * prop, a prop of the wrong type, a readonly array being pushed to. Those
 * pages need the real diagnostic for the same reason the TypeScript track
 * does, and the component is never rendered.
 */
function typecheckOnly(work, source) {
  const { diagnostics } = compile(work, source, 'example.tsx', 'esnext', true);
  return diagnostics;
}

// ---------------------------------------------------------------------------

const args = process.argv.slice(2);
const browser = args[0] === '--browser';
const errorsMode = args[0] === '--errors';
const target = browser || errorsMode ? args[1] : args[0];

if (!target) bail('usage: node scripts/react-run.js [--browser|--errors] <file.tsx>');
if (!existsSync(target)) bail(`${target} does not exist`);
if (!existsSync(TSC)) bail('typescript is not installed. Run npm install.');

let source;
try {
  source = readFileSync(target, 'utf8');
} catch (error) {
  bail(`${target} could not be read: ${error.message}`);
}

const work = mkdtempSync(join(tmpdir(), 'react-run-'));
try {
  const out = errorsMode
    ? typecheckOnly(work, source)
    : browser
      ? renderInBrowser(work, source)
      : renderOnServer(work, source);
  process.stdout.write(`${out}\n`);
} catch (error) {
  bail(error && error.message ? error.message : String(error));
} finally {
  rmSync(work, { recursive: true, force: true });
}
