/**
 * Run one Next.js example and print what Next actually produced.
 *
 *   node scripts/next-run.js <file.tsx>            # server render, in Node
 *   node scripts/next-run.js --build <file.tsx>    # real `next build`
 *   node scripts/next-run.js --errors <file.tsx>   # real build, must FAIL
 *
 * This is a SEPARATE track from React, with its own content directory and its
 * own runner, and it is built on the design of scripts/react-run.js one layer
 * down: three modes, server rendering as the default because it is honest and
 * cheap, and a browser never launched for something a string can show.
 *
 * AN EXAMPLE IS A PROJECT, NOT A FILE
 *
 * That is the whole difference from React. A Next example's PATHS are the
 * lesson — `app/blog/[slug]/page.tsx` is not a filename, it is the route — so
 * a block has to be able to declare several files. verify-examples.js writes
 * exactly one file per example, so the files are declared INSIDE that one
 * block with a marker line:
 *
 *   // file: app/page.tsx
 *   import { Counter } from './counter';
 *   export default function Page() { return <Counter />; }
 *
 *   // file: app/counter.tsx
 *   'use client';
 *   ...
 *
 * The marker is explicit (`// file:`) rather than a bare path comment, so an
 * ordinary comment that happens to look like a path cannot silently split an
 * example in two. Everything before the first marker is directives:
 *
 *   // route: /blog/hello     which route to render (default `/`)
 *   // query: q=socks&page=2   the searchParams to render with (default none)
 *   // env: KEY=value          an environment variable for the build
 *   // find: some-string       after a build, report whether that string
 *                              reached the CLIENT bundle (yes or no)
 *   // show: head             on a ```next-build example, report the
 *                             prerendered <head> instead of the route
 *                             table — the only place metadata is visible
 *
 * THREE MODES, AND THE DEFAULT RUNS NO BUILD
 *
 *   ```next          The route is rendered to an HTML string in Node, with
 *                    every layout above it composed exactly as Next composes
 *                    them. No build, no browser, ~2s. This is the initial
 *                    HTML the server sends, and it covers most of the track.
 *
 *                    The resolver handles the route files whose PATHS are the
 *                    lesson: static segments, [dynamic], [...catch-all],
 *                    [[...optional]], route groups, nested layout.tsx, and
 *                    loading.tsx — which becomes a real Suspense boundary at
 *                    its own level, inside that level's layout, exactly where
 *                    Next puts it.
 *
 *                    notFound() and redirect() work by THROWING a sentinel,
 *                    which Next catches. Both are caught here too: notFound()
 *                    renders the nearest not-found.tsx after a [404 Not Found]
 *                    line, and redirect() prints
 *                    [redirect to <url>, status <code>]. That redirect line is
 *                    the one thing in this runner that Next did not itself
 *                    print.
 *
 *   ```next-build    A real `next build`. The output is the ROUTE TABLE,
 *                    which is the only part of it that is a claim about the
 *                    example rather than about this machine.
 *
 *   ```next-errors   A real `next build` that is expected to FAIL. The
 *                    DIAGNOSTICS are the output, and a clean build is a
 *                    FAILURE — the same contract as ```react-errors and
 *                    ```ts-errors, for the same reason.
 *
 * WHAT MODE 1 DOES AND DOES NOT PROVE
 *
 * It proves the HTML. It does not enforce the server/client boundary, because
 * `'use client'` is an inert string literal to Node: the whole tree renders in
 * one process. That is not a gap being papered over — it is exactly what the
 * boundary pages are about, and it is why mode 3 exists. A page claiming that
 * an arrangement is REJECTED must show a real build rejecting it.
 *
 * WHY renderToReadableStream AND NOT renderToStaticMarkup
 *
 * Measured, not assumed. react-run.js uses renderToStaticMarkup, which cannot
 * render an async component: a server component that awaits anything throws
 * "A component suspended while responding to synchronous input". Async server
 * components are the normal case in this track, so the whole track would have
 * been limited to the synchronous half of the framework.
 *
 * renderToReadableStream renders async components, nested async components and
 * Suspense boundaries, and produces the same HTML shape Next produces —
 * including React's `<!-- -->` separators between adjacent text nodes, which
 * are really in Next's output and which hydration depends on.
 *
 * THE COST OF A BUILD, MEASURED BEFORE ANY OF THIS WAS DESIGNED
 *
 * On this machine, Next 16.5.3, a three-route app:
 *
 *   cold `next build`          42s
 *   warm `next build`          29s   (.next/cache kept)
 *   mode 1, server render       3s
 *
 * Forty seconds an example would make verify-examples.js unusable, so the
 * design follows from the measurement rather than the other way round:
 *
 *   - mode 1 is the default and is used wherever a string can show the point
 *   - the BUILD is cached, keyed on the example's bytes plus the pinned Next
 *     version, exactly as go-run.js and csharp-run.js cache compilation: the
 *     work directory for a given key keeps its `.next`, so an unchanged page
 *     rebuilds warm
 *   - the OUTPUT is never cached. Every build mode example is really built on
 *     every run and compared byte-for-byte. Reusing Next's incremental cache
 *     is what Next already does for the reader; reusing an output would void
 *     the only promise this site makes.
 *
 * WHY node_modules IS COPIED RATHER THAN LINKED
 *
 * Turbopack is the default bundler in Next 16 and it refuses to compile
 * anything outside the workspace root, where "outside" includes the real path
 * behind a junction. A junctioned node_modules — which is how react-run.js and
 * ts-run.js give a temporary directory its dependencies — fails with
 * "Could not find the Next.js package", whatever `turbopack.root` is set to.
 * Three layouts were tried before this one; the error is recorded here so the
 * fourth person does not try them again.
 *
 * So the build modes get a real node_modules, copied once per Next version
 * into a cache root under the OS temp directory (22s, measured) and reused by
 * every later run. Each example then builds in a subdirectory of that root,
 * which is where its `.next` lives too.
 *
 * `next build --webpack` does work through a junction, and was rejected: the
 * banner line and the failure line both name the bundler, so every error page
 * would show a reader output they cannot reproduce with the default command.
 *
 * VOLATILE OUTPUT
 *
 * Masked the way scripts/k6-run.js masks k6's summary, and for the same
 * reason: the numbers that differ between two identical runs are hidden, and
 * everything that is a claim about the example is compared exactly.
 *
 *   masked   build durations, TypeScript durations, static-generation
 *            durations, the WORKER COUNT (this machine's CPU count), the
 *            static-generation PROGRESS ticker (a race between those workers),
 *            and React's inline hydration runtime on a streamed page
 *   kept     every route path, every route-type marker, the static/dynamic
 *            legend, the page counts, every Suspense marker and placeholder,
 *            and every word of every diagnostic
 *
 * Next 16.5.3's route table carries no sizes at all — the First Load JS column
 * that older guides show was removed — so there is nothing to mask there. That
 * is version-specific, which is why the version is pinned and stated on every
 * page. If a future version brings the sizes back, they must be masked, and
 * the PADDING they determine must be collapsed with them: k6-run.js hit that
 * exact bug, where a masked number left behind column alignment whose width
 * came from the number that was no longer visible.
 *
 * A RUNNER MUST NOT CRASH INTO ITS OWN OUTPUT CHANNEL
 *
 * Every failure of this script itself is reported with a `next-run:` prefix,
 * which neither Next nor a running example produces. A Node stack trace
 * captured as a page's expected output verifies green forever, because the
 * checker sees a code block rather than a crash.
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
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
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MODULES = join(ROOT, 'node_modules');
const TSC = join(MODULES, 'typescript', 'lib', 'tsc.js');
const NEXT_BIN = join(MODULES, 'next', 'dist', 'bin', 'next');
const NEXT_PKG = join(MODULES, 'next', 'package.json');

// Generous on purpose, like react-run.js: four windows build this repo at
// once, and a build that normally takes thirty seconds can take far longer
// under contention. A timeout here surfaces as "next could not be started",
// which reads as a broken example rather than a busy machine.
const TSC_TIMEOUT = 90_000;
const RENDER_TIMEOUT = 60_000;
const BUILD_TIMEOUT = 300_000;
const COPY_TIMEOUT = 300_000;

function bail(message) {
  process.stdout.write(`next-run: Error: ${message}\n`);
  process.exit(1);
}

function nextVersion() {
  if (!existsSync(NEXT_PKG)) bail('next is not installed. Run npm install.');
  try {
    return JSON.parse(readFileSync(NEXT_PKG, 'utf8')).version;
  } catch (error) {
    bail(`could not read next/package.json: ${error.message}`);
    return '';
  }
}

// ---------------------------------------------------------------------------
// The example format
// ---------------------------------------------------------------------------

/** `// file: app/page.tsx` — the one marker that splits a block into files. */
const FILE_MARKER = /^\/\/\s*file:\s*(\S+)\s*$/;

/** `// route: /blog/hello` — which route mode 1 renders. */
const ROUTE_MARKER = /^\/\/\s*route:\s*(\S+)\s*$/;

/**
 * `// show: head` — report the prerendered <head> instead of the route table.
 *
 * Only meaningful on a ```next-build example. Metadata is injected by Next
 * during the build and appears in no other output, so without this the whole
 * metadata block would be unverifiable prose.
 */
const SHOW_MARKER = /^\/\/\s*show:\s*(\S+)\s*$/;

/**
 * `// query: q=socks&page=2` — the search parameters mode 1 renders with.
 *
 * Without this a page reading `searchParams` could only ever show its
 * fallbacks, which is the one thing such a page must not do.
 */
const QUERY_MARKER = /^\/\/\s*query:\s*(\S+)\s*$/;

/**
 * `// find: SOME_STRING` — is this string in the CLIENT bundle?
 *
 * Repeatable. After a successful build, each string is searched for in the
 * JavaScript Next wrote for the browser, and the answer is reported yes or no.
 * That makes two otherwise unverifiable topics real: whether a secret stayed
 * on the server, and what a given import actually shipped.
 *
 * The report is SYNTHESISED — Next prints nothing like it — so it is
 * documented here, and the output names it as a measurement rather than
 * dressing it up as framework output.
 */
const FIND_MARKER = /^\/\/\s*find:\s*(.+?)\s*$/;

/**
 * `// env: PAYMENT_KEY=sk-live-7f3a9` — an environment variable for the BUILD.
 *
 * Repeatable. Declared in the example rather than exported by whoever runs the
 * verifier, so the example is self-contained: an env-var lesson whose values
 * came from the harness would prove nothing about the code on the page, and
 * would pass or fail depending on the shell.
 */
/**
 * `// flag: cacheComponents` — turn on a Next feature flag for the build.
 *
 * Repeatable. Some directives do not compile at all without one: 'use cache'
 * fails with "please enable the feature flag cacheComponents", so a lesson
 * about it cannot show a working example otherwise.
 *
 * Restricted to a NAMED LIST. A general "put anything in next.config" hook
 * would let a page quietly change how it is verified, which is the one thing
 * this pipeline must not allow.
 */
const FLAG_MARKER = /^\/\/\s*flag:\s*([A-Za-z][A-Za-z0-9]*)\s*$/;
const ALLOWED_FLAGS = new Set(['cacheComponents', 'partialPrefetching', 'ppr', 'typedRoutes']);

const ENV_MARKER = /^\/\/\s*env:\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$/;

/**
 * Split one block into the project it describes.
 *
 * Paths are validated rather than trusted: this writes files to disk, and a
 * `..` segment in a page's code block would write outside the work directory.
 */
function parseExample(source) {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const files = [];
  let route = '/';
  let query = {};
  let show = null;
  const find = [];
  const env = {};
  const flags = [];
  let current = null;

  for (const line of lines) {
    const marker = FILE_MARKER.exec(line);
    if (marker) {
      const path = marker[1].replace(/\\/g, '/').replace(/^\.\//, '');
      if (path.startsWith('/') || path.split('/').includes('..') || /^[A-Za-z]:/.test(path)) {
        bail(`"${marker[1]}" is not a project-relative path`);
      }
      current = { path, lines: [] };
      files.push(current);
      continue;
    }

    if (current === null) {
      const declared = ROUTE_MARKER.exec(line);
      if (declared) {
        route = declared[1];
        continue;
      }
      const declaredShow = SHOW_MARKER.exec(line);
      if (declaredShow) {
        if (declaredShow[1] !== 'head') {
          bail(`\`// show: ${declaredShow[1]}\` is not a thing. Only \`head\` is.`);
        }
        show = declaredShow[1];
        continue;
      }
      const declaredFlag = FLAG_MARKER.exec(line);
      if (declaredFlag) {
        if (!ALLOWED_FLAGS.has(declaredFlag[1])) {
          bail(`flag "${declaredFlag[1]}" is not on the permitted list: ${[...ALLOWED_FLAGS].join(", ")}`);
        }
        flags.push(declaredFlag[1]);
        continue;
      }
      const declaredEnv = ENV_MARKER.exec(line);
      if (declaredEnv) {
        env[declaredEnv[1]] = declaredEnv[2];
        continue;
      }
      const declaredFind = FIND_MARKER.exec(line);
      if (declaredFind) {
        find.push(declaredFind[1]);
        continue;
      }
      const declaredQuery = QUERY_MARKER.exec(line);
      if (declaredQuery) {
        // Repeated keys become an array, exactly as Next hands them over.
        for (const [key, value] of new URLSearchParams(declaredQuery[1])) {
          const existing = query[key];
          if (existing === undefined) query[key] = value;
          else if (Array.isArray(existing)) existing.push(value);
          else query[key] = [existing, value];
        }
        continue;
      }
      // Anything else before the first marker is a comment or a blank line.
      // A block with CODE up there is a block whose author forgot the marker,
      // and silently discarding it would publish a page whose output came
      // from less code than it shows.
      if (line.trim() !== '' && !line.trim().startsWith('//')) {
        bail(
          'this example has code before its first `// file:` marker. A Next ' +
            'example is a project, so every line belongs to a named file.',
        );
      }
      continue;
    }

    current.lines.push(line);
  }

  if (files.length === 0) {
    bail(
      'this example declares no files. Mark each one with `// file: app/page.tsx`.',
    );
  }

  const seen = new Set();
  for (const file of files) {
    if (seen.has(file.path)) bail(`${file.path} is declared twice`);
    seen.add(file.path);
    file.code = `${file.lines.join('\n').replace(/^\n+/, '').replace(/\s+$/, '')}\n`;
  }

  return { files, route, query, show, find, env, flags };
}

/** Write the parsed project into a directory. */
function writeProject(dir, files) {
  for (const file of files) {
    const target = join(dir, file.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.code, 'utf8');
  }
}

// ---------------------------------------------------------------------------
// Route resolution — the part that makes the PATHS checkable
// ---------------------------------------------------------------------------

/**
 * Walk `app/` the way Next walks it, and report which files serve a route.
 *
 * This is the piece that lets most of the routing block be verified with no
 * build at all: a page claiming that `app/blog/[slug]/page.tsx` serves
 * `/blog/hello`, under two layouts, is a claim this resolves and renders.
 *
 * Supported, because each one is a lesson:
 *   app/about/page.tsx          a static segment
 *   app/blog/[slug]/page.tsx    a dynamic segment
 *   app/shop/[...rest]/page.tsx a catch-all
 *   app/(marketing)/page.tsx    a route group, which consumes NO segment
 *
 * Not supported, and loud about it rather than silently resolving to the
 * wrong file: parallel routes (@slot) and intercepting routes ((..)). Those
 * have their own pages and their own way of being shown.
 */
function resolveRoute(files, route) {
  const paths = new Set(files.map((file) => file.path));
  const wanted = route.split('/').filter(Boolean);

  for (const path of paths) {
    const segment = path.split('/').find((part) => part.startsWith('@') || /^\(\.\.?\.?\)/.test(part));
    if (segment) {
      bail(
        `${path} uses ${segment}, which this runner does not resolve. Parallel ` +
          'and intercepting routes need a ```next-build example instead.',
      );
    }
  }

  /** Directory names directly under `dir` in the declared project. */
  function childrenOf(dir) {
    const prefix = dir === '' ? '' : `${dir}/`;
    const names = new Set();
    for (const path of paths) {
      if (!path.startsWith(prefix)) continue;
      const rest = path.slice(prefix.length).split('/');
      if (rest.length > 1) names.add(rest[0]);
    }
    return [...names].sort();
  }

  const params = {};
  // Every directory on the path, outermost first. The LEVEL matters, not just
  // which layouts exist: `loading.tsx` sits inside its own level's layout and
  // outside everything below it, so the two cannot be collected as one flat
  // list without losing where each Suspense boundary goes.
  const visited = ['app'];
  let dir = 'app';
  let index = 0;

  // Route groups are transparent, so descending into one must not consume a
  // segment. Resolved depth-first with the groups tried last, so a real
  // segment always wins over a group that happens to contain the same name.
  function descend() {
    while (index < wanted.length || true) {
      const names = childrenOf(dir);
      const segment = wanted[index];

      let next = segment && names.includes(segment) ? segment : null;
      if (!next && segment) {
        next = names.find((name) => /^\[[^.\]]+\]$/.test(name)) || null;
        if (next) {
          params[next.slice(1, -1)] = segment;
          // A dynamic segment consumes exactly one.
        }
      }
      // `[...path]` takes every remaining segment, and `[[...path]]` takes
      // every remaining segment INCLUDING none — which is the whole
      // difference between the two and the reason this branch also runs when
      // there is no segment left to match.
      const catchAll = names.find((name) => /^\[{1,2}\.\.\..+\]{1,2}$/.test(name));
      // Not when an exact or dynamic folder already matched, and not when a
      // page sits right here: `app/files/page.tsx` beats
      // `app/files/[[...path]]/page.tsx` for `/files`.
      if (
        !next &&
        catchAll &&
        (segment || (catchAll.startsWith('[[') && !paths.has(`${dir}/page.tsx`)))
      ) {
        const optional = catchAll.startsWith('[[');
        const name = catchAll.replace(/^\[+\.\.\./, '').replace(/\]+$/, '');
        const rest = wanted.slice(index);
        // An optional catch-all matching nothing leaves the key ABSENT, not
        // an empty array. A page reading `path?.join()` on an empty array
        // would print nothing and look identical, so the two cases are only
        // distinguishable if this is right.
        if (rest.length > 0 || !optional) params[name] = rest;
        index = wanted.length;
        dir = `${dir}/${catchAll}`;
        visited.push(dir);
        return;
      }

      if (next) {
        index += 1;
        dir = `${dir}/${next}`;
        visited.push(dir);
        continue;
      }

      // No segment matched. A route group may still stand between here and
      // the page, and it consumes nothing.
      const group = childrenOf(dir).find(
        (name) => /^\(.+\)$/.test(name) && !/^\(\.\.?\.?\)/.test(name),
      );
      if (group) {
        dir = `${dir}/${group}`;
        visited.push(dir);
        continue;
      }

      return;
    }
  }

  descend();

  const page = `${dir}/page.tsx`;
  if (!paths.has(page)) {
    bail(
      `nothing serves ${route} in this example. Looked for ${page}. ` +
        'Declare the route with `// route: /some/path`, or add the page file.',
    );
  }

  if (index < wanted.length) {
    bail(`${route} has segments this example declares no directory for: /${wanted.slice(index).join('/')}`);
  }

  // One entry per segment, outermost first. `loading.tsx` becomes a Suspense
  // boundary at its own level, which is how Next wraps it.
  const levels = visited.map((at) => ({
    layout: paths.has(`${at}/layout.tsx`) ? `${at}/layout.tsx` : null,
    loading: paths.has(`${at}/loading.tsx`) ? `${at}/loading.tsx` : null,
  }));

  // The NEAREST not-found boundary, which is the one notFound() reaches.
  const notFound =
    [...visited].reverse().map((at) => `${at}/not-found.tsx`).find((at) => paths.has(at)) || null;

  return { page, levels, params, notFound };
}

// ---------------------------------------------------------------------------
// Shared plumbing
// ---------------------------------------------------------------------------

function step(command, args, cwd, timeout, env = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout,
    cwd,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0', ...env },
  });
  if (result.error) bail(`${command} could not be started: ${result.error.message}`);
  if (result.signal) bail(`${command} was killed (signal ${result.signal})`);
  return { text: `${result.stdout || ''}${result.stderr || ''}`, code: result.status };
}

/** Strip this machine, and this run, out of anything printed. */
function normalise(text, dirs = []) {
  const BACKSLASH = String.fromCharCode(92);
  let out = text
    .split(BACKSLASH)
    .join('/')
    // Chalk and Turbopack both colour their output; NO_COLOR covers most of
    // it and not all, and a stray escape sequence in a page's output block is
    // invisible in a diff and impossible to type.
    // eslint-disable-next-line no-control-regex
    .replace(/\[[0-9;]*m/g, '')
    .replace(/file:\/\/+/g, '');

  // The work directory first, and as a plain string: whatever is left is a
  // path the example really named, and reducing those to /path/to keeps one
  // machine's folders out of 35 pages.
  for (const dir of dirs) {
    const slashed = dir.split(BACKSLASH).join('/');
    out = out.split(slashed).join('').split(`${slashed}/`).join('');
  }

  return out
    .replace(/'[^']*\/node_modules\/([^']+)'/g, "'/node_modules/$1'")
    .replace(/[A-Za-z]:\/[^\s'"()]*\/node_modules\//g, '/node_modules/')
    .replace(/[A-Za-z]:\/[^\s'"()]*\/next-run-[A-Za-z0-9]+\//g, '')
    .split('\n')
    .filter((line) => !/^\s+at (node:|async )/.test(line) && !/^\s+at .*\(node:/.test(line))
    .filter((line) => !/^\s+at /.test(line))
    .filter((line) => !/^Node\.js v\d/.test(line))
    // A libuv teardown abort inside Next's OWN process, on Windows, after a
    // failed Turbopack build:
    //
    //   Assertion failed: !(handle->flags & UV_HANDLE_CLOSING), file
    //   src/win/async.c, line 94
    //
    // It is printed by the C runtime while the process is exiting, after the
    // diagnostic the page is about, and it appears on SOME runs and not
    // others — three identical runs of one example gave it twice. So a page
    // that captured it would verify green on the run that captured it and
    // fail intermittently forever after, which is the worst failure mode
    // available: it looks like a flaky example rather than a flaky teardown.
    // It carries nothing about the example, and the exit status is non-zero
    // with or without it.
    .filter((line) => !/^Assertion failed: .*, file src\/win\/[a-z]+\.c, line \d+$/.test(line))
    .map((line) => line.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n+$/, '');
}

/**
 * Compile the example, failing loudly rather than publishing a broken one.
 *
 * A Next example that does not typecheck is as broken as a TypeScript one, and
 * `next build` typechecks too — so a page showing rendered HTML for code Next
 * would reject is a page lying about its own code.
 */
function compile(work, entry) {
  const tsconfig = {
    compilerOptions: {
      strict: true,
      target: 'es2022',
      // CommonJS, deliberately. The examples import the way a Next project
      // imports — `from './counter'`, with no extension — and Node's ESM
      // loader requires the extension, so an ESM emit fails with
      // ERR_MODULE_NOT_FOUND on code that is correct for the reader.
      module: 'commonjs',
      moduleResolution: 'bundler',
      jsx: 'react-jsx',
      skipLibCheck: true,
      lib: ['es2023', 'dom'],
      // react and react-dom ship no types of their own; these are the pinned
      // @types packages, named explicitly because tsc will not auto-discover
      // @types through the junction below.
      types: ['node', 'react', 'react-dom'],
      outDir: 'out',
    },
    include: [entry, 'app/**/*.tsx', 'app/**/*.ts'],
  };
  writeFileSync(join(work, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2), 'utf8');

  const link = join(work, 'node_modules');
  if (!existsSync(link)) {
    if (!existsSync(MODULES)) bail('node_modules is missing. Run npm install.');
    try {
      symlinkSync(MODULES, link, 'junction');
    } catch (error) {
      bail(`could not link node_modules: ${error.message}`);
    }
  }

  const checked = step(process.execPath, [TSC, '-p', '.', '--pretty', 'false'], work, TSC_TIMEOUT);
  if (checked.code !== 0) {
    bail(
      'this Next example does not typecheck, so its output would be a lie. ' +
        `Diagnostics:\n${normalise(checked.text, [work])}`,
    );
  }

  const built = join(work, 'out', entry.replace(/\.tsx$/, '.js'));
  // tsc emits nothing when there is nothing to emit, and a missing artefact
  // must never reach `node` as the string "undefined": that crashes inside the
  // example's own process, where the next-run: prefix cannot reach, and the
  // crash gets captured as the page's expected output.
  if (!existsSync(built)) bail(`tsc reported success but emitted no out/${entry}`);
  return built;
}

// ---------------------------------------------------------------------------
// Mode 1 — render the route to a string, in Node
// ---------------------------------------------------------------------------

/**
 * The harness that composes the route exactly as Next composes it.
 *
 * Generated rather than written by the author, for the same reason react-run.js
 * owns mounting: the page should show an idiomatic `export default function
 * Page()` with no test scaffolding in view.
 *
 * `params` and `searchParams` are PROMISES, because they are promises in Next
 * 15 and later. An example that awaits them is correct, and one that reads
 * them synchronously should fail here exactly as it fails in a real project.
 */
function harnessSource({ page, levels, params, notFound, query = {} }) {
  const strip = (path) => path.replace(/\.tsx$/, '');
  const imports = [
    "import { createElement, Suspense } from 'react';",
    "import { renderToReadableStream } from 'react-dom/server';",
    `import Page from './${strip(page)}';`,
  ];

  levels.forEach((level, i) => {
    if (level.layout) imports.push(`import Layout${i} from './${strip(level.layout)}';`);
    if (level.loading) imports.push(`import Loading${i} from './${strip(level.loading)}';`);
  });
  if (notFound) imports.push(`import NotFound from './${strip(notFound)}';`);

  // Built outside the template rather than looped inside it, so the generated
  // file names the real components instead of indexing an array of unknowns.
  // That keeps the harness typecheckable under `strict`, which matters because
  // a diagnostic from generated code is printed above the author's own.
  const wrap = [];
  for (let i = levels.length - 1; i >= 0; i -= 1) {
    if (levels[i].loading) {
      wrap.push(
        `  tree = createElement(Suspense, { fallback: createElement(Loading${i} as never) } as never, tree as never);`,
      );
    }
    if (levels[i].layout) {
      wrap.push(
        `  tree = createElement(Layout${i} as never, { ...shared, children: tree } as never);`,
      );
    }
  }

  return `${imports.join('\n')}

const params = ${JSON.stringify(params)};
const query = ${JSON.stringify(query)};

async function main() {
  const shared = { params: Promise.resolve(params) };
  // Annotated, not inferred: inference pins the variable to the element type
  // of the first createElement call, and wrapping it below is then a type
  // error in the HARNESS rather than in the example.
  let tree: unknown = createElement(Page as never, {
    ...shared,
    searchParams: Promise.resolve(query),
  } as never);
${wrap.join('\n')}

  const stream = await renderToReadableStream(tree as never, {
    onError(error: unknown) {
      // Rethrown below by the stream itself; printing here as well would
      // double every message a page is about.
      void error;
    },
  });
  const html = await new Response(stream as never).text();
  process.stdout.write(html + '\\n');
}

/**
 * notFound() and redirect() work by THROWING, and Next catches the throw.
 * Reproducing that is the only way these two can appear on a page at all, so
 * the sentinel each one throws is recognised here and reported the way Next
 * reports it:
 *
 *   notFound()  -> renders the nearest not-found.tsx, or prints [404 Not Found]
 *   redirect()  -> prints [redirect to <url>, status <code>]
 *
 * The redirect line is SYNTHESISED. It is the one thing in this runner that
 * Next did not print, and it is written down here because an undocumented
 * emulation is how a runner starts quietly lying.
 */
async function rescue(error: unknown) {
  const digest = String((error as { digest?: string }).digest || '');
  const message = error instanceof Error ? error.message : String(error);

  if (digest.startsWith('NEXT_REDIRECT') || message.startsWith('NEXT_REDIRECT')) {
    const parts = digest.split(';');
    process.stdout.write('[redirect to ' + (parts[2] || '?') + ', status ' + (parts[3] || '?') + ']\\n');
    return;
  }

  if (digest.includes('NEXT_HTTP_ERROR_FALLBACK') || message.includes('NEXT_HTTP_ERROR_FALLBACK')) {
${
  notFound
    ? `    const stream = await renderToReadableStream(createElement(NotFound as never));
    const html = await new Response(stream as never).text();
    process.stdout.write('[404 Not Found]\\n' + html + '\\n');`
    : `    process.stdout.write('[404 Not Found]\\n');`
}
    return;
  }

  process.stdout.write('render failed: ' + message + '\\n');
  process.exitCode = 1;
}

main().catch(rescue);
`;
}

/**
 * Collapse React's inline hydration runtime.
 *
 * A page with a Suspense boundary streams in two parts, and React injects a
 * ~1.5 KB minified script to stitch the second part into the first. That
 * script is React's, not the example's: it changes with every React patch
 * release, and no reader has ever needed to read it.
 *
 * What is NOT collapsed is everything around it — the `<!--$?-->` marker, the
 * `<template id="B:0">` placeholder and the `<div hidden id="S:0">` payload.
 * Those are the mechanism a streaming lesson is about, so they stay exactly as
 * React wrote them.
 *
 * Matched on the runtime's own globals ($RB, $RC, $RT, $RV, plus
 * $$reactFormReplay for the <form action={fn}> shim) rather than on
 * "any script", so a script an example writes itself is left alone.
 */
function maskHydrationRuntime(html) {
  return html.replace(/<script(?: id="_R_")?>((?:(?!<\/script>)[\s\S])*)<\/script>/g, (whole, body) =>
    /\$R[BCTV]|\$RC\(|requestAnimationFrame\(function\(\)\{\$RT|\$\$reactFormReplay/.test(body)
      ? '<script>[react hydration runtime]</script>'
      : whole,
  );
}

function renderOnServer(work, source) {
  const { files, route, query } = parseExample(source);
  writeProject(work, files);

  const resolved = resolveRoute(files, route);
  writeFileSync(join(work, 'harness.tsx'), harnessSource({ ...resolved, query }), 'utf8');

  const built = compile(work, 'harness.tsx');
  // Node decides module format from the extension plus the nearest
  // package.json, and the repo's own package.json says `"type": "module"`.
  // Without this file the emitted CommonJS is loaded as ESM and every example
  // fails on `exports is not defined`.
  writeFileSync(join(work, 'out', 'package.json'), JSON.stringify({ type: 'commonjs' }), 'utf8');

  const ran = step(process.execPath, ['--no-warnings', built], work, RENDER_TIMEOUT);
  let out = maskHydrationRuntime(normalise(ran.text, [work]));
  if (ran.code !== 0 && !out.startsWith('render failed:')) {
    out += `${out ? '\n' : ''}[exit status ${ran.code}]`;
  }
  if (!out) bail('the example rendered nothing and reported no error.');
  return out;
}

// ---------------------------------------------------------------------------
// Modes 2 and 3 — a real `next build`
// ---------------------------------------------------------------------------

/**
 * One cache root per Next version, holding a REAL node_modules.
 *
 * Under the OS temp directory rather than inside the repo: build output must
 * not become something a content commit could accidentally carry, and this
 * project's .gitignore deliberately does not ignore generated files. It is
 * also several hundred megabytes, which has no business inside OneDrive.
 */
function cacheRoot(version) {
  return join(tmpdir(), `plh-next-${version}`);
}

/**
 * Copy node_modules into the cache root, once.
 *
 * The marker file is written AFTER the copy finishes, so a copy interrupted by
 * a timeout is retried rather than leaving a half-populated node_modules that
 * every later run treats as ready. go-run.js learned the same lesson with a
 * truncated binary that poisoned its cache permanently.
 */
function provision(root, version) {
  const ready = join(root, `.ready-${version}`);
  if (existsSync(ready)) return;

  mkdirSync(root, { recursive: true });

  // robocopy, because it is multithreaded and this is 320 MB: 22s measured,
  // against minutes for a naive recursive copy of ~40 packages. Exit codes
  // below 8 are success (1 = files copied, 2 = extra files, 3 = both).
  const copied = spawnSync(
    'robocopy',
    [MODULES, join(root, 'node_modules'), '/E', '/NFL', '/NDL', '/NJH', '/NJS', '/MT:16', '/R:1', '/W:1'],
    { encoding: 'utf8', timeout: COPY_TIMEOUT, windowsHide: true },
  );
  if (copied.error && copied.error.code === 'ENOENT') {
    // Not Windows. cpSync is slower but correct, and the build modes are a
    // minority of the track.
    bail(
      'robocopy was not found, so the build cache cannot be provisioned. ' +
        'This runner currently supports Windows for the ```next-build and ' +
        '```next-errors modes; ```next examples work anywhere.',
    );
  }
  if (copied.error) bail(`node_modules could not be copied: ${copied.error.message}`);
  if ((copied.status ?? 16) >= 8) {
    bail(`robocopy failed with status ${copied.status}: ${(copied.stdout || '').trim()}`);
  }
  if (!existsSync(join(root, 'node_modules', 'next', 'package.json'))) {
    bail('node_modules was copied but next is not in it.');
  }

  // A lockfile at the root is what pins Turbopack's workspace-root detection
  // here rather than somewhere up the tree. Without it Next walks up to the
  // home directory, finds a stray package-lock.json, warns about it by full
  // path, and that path lands in a page's output block.
  writeFileSync(join(root, 'package-lock.json'), '{}\n', 'utf8');
  writeFileSync(
    join(root, 'package.json'),
    `${JSON.stringify({ name: 'plh-next-cache', private: true, version: '0.0.0' }, null, 2)}\n`,
    'utf8',
  );
  writeFileSync(ready, `${version}\n`, 'utf8');
}

/**
 * Where this example builds, and whether we own that directory exclusively.
 *
 * Keyed on the source bytes plus the Next version, so an unchanged page finds
 * its own `.next` and rebuilds warm (29s against 42s, measured). A second
 * process building the SAME example at the same time would corrupt that cache,
 * so the directory is claimed with a lock whose owner is checked for life —
 * four windows build this repo at once, and a stale lock from a killed run
 * must not wedge the next one forever.
 */
function claimWorkDir(root, key) {
  const shared = join(root, `w-${key}`);
  const lock = join(shared, '.owner');

  mkdirSync(shared, { recursive: true });

  if (existsSync(lock)) {
    const owner = Number(readFileSync(lock, 'utf8').trim());
    let alive = false;
    try {
      process.kill(owner, 0);
      alive = owner !== process.pid;
    } catch {
      alive = false;
    }
    if (alive) {
      const private_ = join(root, `w-${key}-p${process.pid}`);
      mkdirSync(private_, { recursive: true });
      return { dir: private_, temporary: true };
    }
  }

  writeFileSync(lock, `${process.pid}\n`, 'utf8');
  return { dir: shared, temporary: false };
}

/** Clear the example's source files without touching `.next`. */
function clearProject(dir) {
  for (const entry of readdirSync(dir)) {
    if (entry === '.next' || entry === '.owner') continue;
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

/**
 * The `tsconfig.json` and `next.config.mjs` the work directory needs.
 *
 * Both are written by the harness, and both exist for determinism rather than
 * for the example:
 *
 *   tsconfig.json    Next GENERATES one when a project has TypeScript and no
 *                    tsconfig, and prints "We detected TypeScript in your
 *                    project and created a tsconfig.json file for you" while
 *                    doing it. That line appears on a cold build and not on a
 *                    warm one, so without this file the same example has two
 *                    different outputs. The contents are what create-next-app
 *                    writes, so the example is checked the way a reader's
 *                    project checks it.
 *
 *   next.config.mjs  Pins the workspace root. See provision() for what Next
 *                    prints without it.
 *
 * Next prints `✓ Running next.config.mjs took 220ms` when a config exists, and
 * that line is DROPPED from the captured output. It is the only emulation this
 * runner performs and it is recorded here because an undocumented one is how a
 * runner starts quietly lying: the config is the harness's, not the example's,
 * so attributing it to the example would be the bigger lie of the two.
 */
function writeProjectConfig(dir, root, flags = []) {
  writeFileSync(
    join(dir, 'package.json'),
    `${JSON.stringify({ name: 'example', private: true, version: '0.0.0' }, null, 2)}\n`,
    'utf8',
  );

  const slashed = root.split(String.fromCharCode(92)).join('/');
  writeFileSync(
    join(dir, 'next.config.mjs'),
    `const nextConfig = {\n` +
      `  turbopack: { root: ${JSON.stringify(slashed)} },\n` +
      `  outputFileTracingRoot: ${JSON.stringify(slashed)},\n` +
      flags.map((flag) => `  ${flag}: true,\n`).join('') +
      `};\n\nexport default nextConfig;\n`,
    'utf8',
  );

  writeFileSync(
    join(dir, 'tsconfig.json'),
    `${JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2017',
          lib: ['dom', 'dom.iterable', 'esnext'],
          allowJs: true,
          skipLibCheck: true,
          strict: true,
          noEmit: true,
          incremental: true,
          module: 'esnext',
          esModuleInterop: true,
          moduleResolution: 'bundler',
          resolveJsonModule: true,
          isolatedModules: true,
          jsx: 'react-jsx',
          plugins: [{ name: 'next' }],
        },
        include: [
          'next-env.d.ts',
          '.next/types/**/*.ts',
          '.next/dev/types/**/*.ts',
          '**/*.ts',
          '**/*.tsx',
        ],
        exclude: ['node_modules'],
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
}

/**
 * Mask what differs between two identical builds, and nothing else.
 *
 * Narrow on purpose. A broad "mask every number" would also hide the page
 * counts and the route list, which are the part worth asserting.
 */
function maskBuild(text, work) {
  const BACKSLASH = String.fromCharCode(92);
  const slashed = work.split(BACKSLASH).join('/');
  const segment = slashed.split('/').pop();

  return (
    normalise(text, [work])
      // The work directory is a sibling of node_modules inside the cache root,
      // so Turbopack prints paths relative to the ROOT and every one of them
      // carries the work directory's name. The reader's project has that
      // directory as its root, so the segment goes and `./app/page.tsx` is
      // left — which is what they would see.
      .split(`./${segment}/`)
      .join('./')
      .split(`${segment}/`)
      .join('')
      // The static-generation PROGRESS ticker, which is not the same line as
      // the result. Next prints "Generating static pages (1/5)" as workers
      // finish, so WHICH intermediate counts appear is a race between five
      // worker processes. Three identical runs on this machine printed
      // 0, 1, 2, 3, 5 every time, and that proves nothing: the next machine,
      // or this one under four concurrent builds, finishes them in another
      // order. Only the final line survives, and its count is kept because
      // the number of pages IS a claim about the example.
      //
      // The harness's own config line goes in the same pass. See
      // writeProjectConfig().
      .split('\n')
      .filter(
        (line) =>
          !/^\s+Generating static pages .*\(\d+\/\d+\)\s*(\.\.\.)?$/.test(line) &&
          !/Running next\.config\.mjs took/.test(line),
      )
      .join('\n')
      // Build, typecheck and prerender durations.
      .replace(/\bin \d+(?:\.\d+)?m?s\b/g, 'in <time>')
      .replace(/\btook \d+(?:\.\d+)?m?s\b/g, 'took <time>')
      // The worker count is this machine's CPU count. The (3/3) beside it is
      // the page count, which IS a claim about the example and stays.
      .replace(/\busing \d+ workers\b/g, 'using <workers> workers')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
}

/**
 * The <head> Next really wrote for a prerendered route.
 *
 * Metadata is injected during the build and appears in no other output, so
 * this reads the prerendered HTML out of .next/server/app and reports the head
 * from it. Only a route that was PRERENDERED has one: a dynamic route has no
 * file, and this says so rather than printing nothing.
 *
 * TWO THINGS ARE REMOVED, both build artefacts rather than metadata:
 *
 *   - script and preload tags pointing at /_next/static/chunks/. Those
 *     filenames are content hashes, so they differ between builds and between
 *     machines, and no lesson is about them.
 *   - Nothing else. Every meta, title, canonical link and openGraph tag Next
 *     produced is kept exactly as written.
 *
 * The remaining tags are printed ONE PER LINE. That is a presentation choice,
 * recorded here because it changes the captured bytes: a head is a list of
 * independent tags with no meaningful whitespace between them, and a single
 * 400-character line teaches nobody anything.
 */
function prerenderedHead(work, route) {
  const clean = route.replace(/^\/+|\/+$/g, '');
  const file = join(work, '.next', 'server', 'app', clean === '' ? 'index.html' : `${clean}.html`);

  if (!existsSync(file)) {
    bail(
      `${route} was not prerendered, so it has no HTML to read. A dynamic ` +
        'route is rendered per request; `// show: head` needs a static one.',
    );
  }

  const html = readFileSync(file, 'utf8');
  const head = /<head>([\s\S]*?)<\/head>/.exec(html);
  if (!head) bail(`the prerendered HTML for ${route} has no <head>`);

  const tags = head[1]
    // Whole elements first. Splitting on >< would otherwise cut a script
    // tag into an opening tag that matches the filter and a closing tag
    // that does not, leaving a page full of stray </script> lines.
    .replace(/<script[^>]*\/_next\/static\/[\s\S]*?<\/script>/g, '')
    .replace(/<link[^>]*\/_next\/static\/[^>]*>/g, '')
    .replace(/></g, '>\n<')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((tag) => !/\/_next\/static\//.test(tag));

  if (tags.length === 0) {
    bail(`the prerendered <head> for ${route} held nothing but build artefacts`);
  }
  return tags.join('\n');
}

/**
 * Which of these strings reached the browser?
 *
 * Searches every .js file Next wrote under .next/static, which is exactly the
 * set of files a browser downloads. That answers two questions no other output
 * can:
 *
 *   - did a server-only secret stay on the server?
 *   - did this import really ship, or did tree-shaking drop it?
 *
 * The report is this runner's own sentence, not Next's. It is labelled
 * "client bundle" in the output so a reader cannot mistake it for framework
 * output, and it is listed in the header beside the redirect line as the
 * second thing here that Next did not print.
 *
 * Searched case-sensitively and literally, and that limits what it can answer.
 * A minifier renames IDENTIFIERS and keeps STRING LITERALS, so:
 *
 *   works      a config value, an env value, a distinctive message string
 *   does NOT   a function or component name — searching for one reports
 *              "no" even when that function is in the bundle, because its
 *              name was minified away. Measured: two helper functions, one
 *              of which really shipped, both reported "no" by name and
 *              correctly by the strings they return.
 */
function searchClientBundle(work, needles) {
  const root = join(work, '.next', 'static');
  if (!existsSync(root)) bail('the build produced no .next/static directory');

  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.js')) files.push(path);
    }
  };
  walk(root);
  if (files.length === 0) bail('the build wrote no client JavaScript at all');

  const haystack = files.map((file) => readFileSync(file, 'utf8')).join(String.fromCharCode(10));

  return needles
    .map((needle) => `client bundle contains "${needle}": ${haystack.includes(needle) ? 'yes' : 'no'}`)
    .join(String.fromCharCode(10));
}

function build(source, { diagnosticsAreOutput }) {
  const version = nextVersion();
  const root = cacheRoot(version);
  provision(root, version);

  const { files, route, show, find, env, flags } = parseExample(source);
  const key = createHash('sha256')
    .update(version)
    .update(String.fromCharCode(0))
    .update(files.map((file) => `${file.path}\n${file.code}`).join(String.fromCharCode(0)))
    // The DIRECTIVES belong in the key as well, not just the files. `// env:`
    // changes what the build inlines, so two examples with identical files and
    // different env would otherwise share a work directory and one of them
    // would be served the other's `.next`.
    .update(String.fromCharCode(0))
    .update(JSON.stringify({ env, show, find, route, flags }))
    .digest('hex')
    .slice(0, 24);

  const claim = claimWorkDir(root, key);
  const work = claim.dir;

  try {
    clearProject(work);
    writeProjectConfig(work, root, flags);
    writeProject(work, files);

    const built = step(
      process.execPath,
      [join(root, 'node_modules', 'next', 'dist', 'bin', 'next'), 'build'],
      work,
      BUILD_TIMEOUT,
      env,
    );

    const out = maskBuild(built.text, work);

    if (diagnosticsAreOutput) {
      // ```next-errors: the page claims this project is REJECTED, so a clean
      // build means the example demonstrates nothing — the same guard
      // ts-run.js and react-run.js apply, for the same reason.
      if (built.code === 0) {
        bail(
          'this ```next-errors example built cleanly. It was supposed to be ' +
            'rejected, so it demonstrates nothing. Fix the example, or move ' +
            'it to a ```next-build block.',
        );
      }
      if (!out) bail(`next build exited ${built.code} but printed nothing`);
      return out;
    }

    if (built.code !== 0) {
      bail(
        'this ```next-build example does not build, so its route table would ' +
          `be a lie. Next said:\n${out}`,
      );
    }

    if (show === 'head') return prerenderedHead(work, route);
    if (find.length > 0) return searchClientBundle(work, find);
    return out;
  } finally {
    if (claim.temporary) rmSync(work, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------

const args = process.argv.slice(2);
const mode = args[0] === '--build' ? 'build' : args[0] === '--errors' ? 'errors' : 'render';
const target = mode === 'render' ? args[0] : args[1];

if (!target) bail('usage: node scripts/next-run.js [--build|--errors] <file.tsx>');
if (!existsSync(target)) bail(`${target} does not exist`);
if (!existsSync(TSC)) bail('typescript is not installed. Run npm install.');
if (!existsSync(NEXT_BIN)) bail('next is not installed. Run npm install.');

let source;
try {
  source = readFileSync(target, 'utf8');
} catch (error) {
  bail(`${target} could not be read: ${error.message}`);
}

if (mode === 'render') {
  const work = mkdtempSync(join(tmpdir(), 'next-run-'));
  try {
    process.stdout.write(`${renderOnServer(work, source)}\n`);
  } catch (error) {
    bail(error && error.message ? error.message : String(error));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
} else {
  try {
    process.stdout.write(`${build(source, { diagnosticsAreOutput: mode === 'errors' })}\n`);
  } catch (error) {
    bail(error && error.message ? error.message : String(error));
  }
}
