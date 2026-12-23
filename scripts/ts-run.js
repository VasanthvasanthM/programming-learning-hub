/**
 * Typecheck a TypeScript example with tsc, then run it, and print what the
 * toolchain actually said.
 *
 *   node scripts/ts-run.js <file.ts>            # check, then run
 *   node scripts/ts-run.js --errors <file.ts>   # check only, diagnostics are the output
 *
 * WHY THIS EXISTS, AND WHY IT DOES NOT USE `node file.ts`
 *
 * Node 24 runs a .ts file directly. It does NOT typecheck it — it strips the
 * types and executes whatever is left:
 *
 *     $ cat strip.ts
 *     const x: number = "nope";
 *     console.log("ran anyway");
 *     $ node strip.ts
 *     ran anyway                       <- exit 0
 *
 * Measured on Node 24.16.0, not assumed. A runner built on `node file.ts`
 * would therefore publish a page whose example does not compile, with real
 * captured output proving it "works". On a TypeScript track that is the worst
 * failure available, because the checking IS the subject.
 *
 * So `tsc` is invoked as a separate, ASSERTED step. Running happens only
 * after the typecheck has passed.
 *
 * TWO MODES, BECAUSE TWO DIFFERENT THINGS ARE THE OUTPUT
 *
 *   ```ts          the example is meant to compile. Output = what it PRINTED.
 *                  A diagnostic is a FAILURE: the example is broken.
 *
 *   ```ts-errors   the example is meant to be REJECTED. Output = the
 *                  DIAGNOSTICS, verbatim. A clean compile is a FAILURE: the
 *                  page claimed an error that does not happen.
 *
 * The second mode is most of the track's value. "This is why `any` defeats the
 * checker" is only convincing when the reader sees the real
 * `error TS2322: Type 'string' is not assignable to type 'number'.`
 *
 * AN EXAMPLE THAT CANNOT FAIL PROVES NOTHING
 *
 * This repo has already shipped "contrast" demos whose two halves produced
 * identical output, so they passed while demonstrating nothing. Both modes
 * here are guarded against their own version of that:
 *
 *   - a ```ts block that does not compile prints a ts-run: line and nothing
 *     else, so it cannot match any plausible expected output;
 *   - a ```ts-errors block that COMPILES prints a ts-run: line saying so.
 *     That is the whole point: the page claimed an error, and there is none.
 *
 * BYTE STABILITY
 *
 *   - `--pretty false` is passed EXPLICITLY. tsc's default depends on whether
 *     stdout is a TTY: piped it is plain, on a TTY it emits ANSI colour codes
 *     and a "Found 1 error" footer. Relying on the default would put escape
 *     sequences into a page's expected output the first time this ran
 *     somewhere else.
 *   - tsc is given a RELATIVE filename with cwd set to the work directory, so
 *     diagnostics read `example.ts(1,7): error TS2322: ...` rather than
 *     carrying this machine's user directory.
 *   - that is not sufficient on its own. Some diagnostics quote a RESOLVED
 *     MODULE PATH inside the message body, absolute:
 *       TS7016: Could not find a declaration file for module 'react-dom/server'.
 *       'C:/Users/.../node_modules/react-dom/server.node.js' implicitly has...
 *     so node_modules paths are normalised out of the message text too.
 *   - each example gets its own tsconfig.json written next to it, and is
 *     compiled with `tsc -p .`. TypeScript 7 refuses a tsconfig and file
 *     arguments together (TS5112), and a per-example config is better anyway:
 *     "the tsconfig this page assumes" becomes a real file rather than a
 *     claim in prose. A page selects one with a `// tsconfig: name` directive.
 *
 * A RUNNER MUST NOT CRASH INTO ITS OWN OUTPUT CHANNEL
 *
 * A Node stack trace captured as expected output verifies green forever,
 * because the checker sees a code block rather than a crash. Every failure of
 * the runner itself is therefore reported with a `ts-run:` prefix, which
 * neither tsc nor a running example ever produces.
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repo root, relative to THIS file — cwd is a temp directory when we run. */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** tsc's entry point, resolved from the repo's own pinned install. */
const TSC = join(ROOT, 'node_modules', 'typescript', 'lib', 'tsc.js');

/** Per step, inside the 15s verify-examples allows for the whole example. */
const TIMEOUT_MS = 20_000;

/**
 * What every config here shares.
 *
 * `types` is listed EXPLICITLY. tsc will not auto-discover @types through the
 * node_modules junction created below: it resolves the junction to its real
 * path, which is not an ancestor of the generated tsconfig, so the automatic
 * "include every @types package" rule finds nothing and every Node import
 * fails with TS2591. Naming the package is what TS7's own hint tells you to
 * do, and being explicit is better here anyway — an example's globals should
 * not depend on what happens to be installed.
 */
const BASE = {
  target: 'es2022',
  module: 'nodenext',
  moduleResolution: 'nodenext',
  skipLibCheck: true,
  noEmit: true,
  types: ['node'],
};

/**
 * The tsconfigs a page may ask for, by name.
 *
 * Declaration order and the strict flags change WHICH ERRORS APPEAR AT ALL, so
 * a TypeScript page that does not state its compiler options is not making a
 * checkable claim. Rather than let each page invent its own, the configs live
 * here and a page names one:
 *
 *     // tsconfig: loose
 *
 * `strict` is the default because it is what a reader should be using, and
 * because almost every interesting diagnostic on this track only exists
 * under it.
 */
const TSCONFIGS = {
  // The default. What `tsc --init` gives you in 2026, minus the commentary.
  strict: { ...BASE, strict: true },
  // Every strict flag off. For the pages that show what the checker STOPS
  // catching — "this compiles, and that is the problem".
  loose: { ...BASE, strict: false },
  // strict, plus the flags that are NOT in strict. Block E needs these
  // separately: noUncheckedIndexedAccess in particular changes the type of
  // every array read, and is the one flag most people have never switched on.
  pedantic: {
    ...BASE,
    strict: true,
    noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true,
    noImplicitOverride: true,
    noPropertyAccessFromIndexSignature: true,
    noFallthroughCasesInSwitch: true,
  },
};

/**
 * Only the runner's own failures, and the two "this example proves nothing"
 * verdicts. The prefix is what keeps a crash from reading as program output.
 */
function bail(message) {
  process.stdout.write(`ts-run: Error: ${message}\n`);
  process.exit(1);
}

/**
 * Where the typecheck verdict is remembered between runs.
 *
 * WHY. tsc is the expensive half by a wide margin: roughly 1.5s per example,
 * against a few tens of milliseconds to run the program. A finished track of
 * 45 lessons carries several hundred claims, which is minutes of pure
 * compilation on every build — and the same cost again every time a single
 * page is refilled.
 *
 * WHAT IS CACHED is the compiler's VERDICT: its exit code and its normalised
 * diagnostics, keyed on everything that can change them — the tsc version, the
 * exact compiler options, and the example's source bytes. Any difference in
 * any of those is a different key.
 *
 * WHAT IS NOT CACHED is the program's OUTPUT. Every ```ts example is executed
 * on every run, every time. Reusing a typecheck is reusing what tsc's own
 * incremental build would reuse one layer down; reusing an output would void
 * the only promise this site makes. "Green CI can mean nothing ran" is the
 * failure this separation exists to prevent.
 */
const CACHE_ROOT = join(tmpdir(), 'plh-ts-cache');

/**
 * A verdict is only reusable for a byte-identical compile.
 *
 * The options are included because `// tsconfig: loose` and the
 * erasableSyntaxOnly flag added in run mode both change which diagnostics
 * exist — two modes of the same source are two different questions.
 */
function verdictKey(source, options, version) {
  return createHash('sha256')
    .update(version)
    .update(String.fromCharCode(0))
    .update(JSON.stringify(options))
    .update(String.fromCharCode(0))
    .update(source)
    .digest('hex')
    .slice(0, 32);
}

/** tsc's version, which is part of every cache key. */
function tscVersion() {
  const probe = spawnSync(process.execPath, [TSC, '--version'], {
    encoding: 'utf8',
    timeout: TIMEOUT_MS,
  });
  if (probe.status !== 0) bail('could not read the TypeScript version');
  return probe.stdout.trim();
}

/**
 * Make the repo's installed packages resolvable from the work directory.
 *
 * Failure is fatal rather than ignored: silently continuing would produce a
 * TS2591 "cannot find name" diagnostic that looks like a fact about the
 * example, and on a ```ts-errors page it would be captured as the expected
 * output and verify green forever. A missing junction is the harness's
 * problem and must be reported as one.
 */
function linkNodeModules(work) {
  const link = join(work, 'node_modules');
  // Idempotent: both the typecheck path and the run path need the link, and
  // on a cache hit the typecheck path is skipped entirely.
  if (existsSync(link)) return;
  const real = join(ROOT, 'node_modules');
  if (!existsSync(real)) bail('node_modules is missing. Run npm install.');
  try {
    symlinkSync(real, link, 'junction');
  } catch (error) {
    bail(`could not link node_modules into the work directory: ${error.message}`);
  }
}

/**
 * The filename tsc will print in every diagnostic.
 *
 *   // file: broken.ts
 *
 * Same directive as java-run.js, and for the same reason: the filename is not
 * an implementation detail on a track whose output IS the diagnostics. A page
 * showing `example.ts(1,7): error TS2322` under a block labelled `broken.ts`
 * is telling the reader two different things about one file.
 *
 * It is NOT stripped before compiling. Removing the line would shift every
 * line number below it, so the page would claim an error on line 4 that tsc
 * reports on line 5 — and the line number is part of the claim.
 */
function filenameFor(source) {
  const directive = source.match(/^\s*\/\/\s*file:\s*([A-Za-z0-9_.-]+)\.ts\s*$/m);
  return directive ? `${directive[1]}.ts` : 'example.ts';
}

/** `// tsconfig: loose` on any line of the source. */
function configFor(source) {
  const named = source.match(/^\s*\/\/\s*tsconfig:\s*([a-z]+)\s*$/m);
  if (!named) return { name: 'strict', options: TSCONFIGS.strict };
  const name = named[1];
  if (!TSCONFIGS[name]) {
    bail(`unknown tsconfig "${name}" (have: ${Object.keys(TSCONFIGS).join(', ')})`);
  }
  return { name, options: TSCONFIGS[name] };
}

/**
 * Strip this machine out of the diagnostics, and nothing else.
 *
 * Error codes and messages are kept verbatim — they are the claim. Only the
 * paths that cannot be the same on two machines are replaced.
 */
function normalise(text) {
  const BACKSLASH = String.fromCharCode(92);
  return text
    .split(BACKSLASH)
    .join('/')
    // Any absolute path that reaches into the repo's dependencies. Quoted in
    // the BODY of several diagnostics (TS7016, TS2307), where the relative
    // filename fix above does not reach.
    .replace(/'[^']*\/node_modules\/([^']+)'/g, "'/node_modules/$1'")
    .replace(/[A-Za-z]:\/[^\s'"()]*\/node_modules\//g, '/node_modules/')
    // The work directory itself, in case a message quotes it whole.
    .replace(/[A-Za-z]:\/[^\s'"()]*\/ts-run-[A-Za-z0-9]+\//g, '')
    .split('\n')
    .map((line) => line.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n+$/, '');
}

/** Both streams, whatever the exit code. */
function step(command, args, cwd) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: TIMEOUT_MS,
    cwd,
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
  });

  if (result.error) {
    if (result.error.code === 'ENOENT') bail(`${command} could not be started (not found)`);
    bail(`${command} could not be started: ${result.error.message}`);
  }
  if (result.signal) {
    bail(`${command} was killed after ${TIMEOUT_MS / 1000}s (signal ${result.signal})`);
  }
  return { text: `${result.stdout || ''}${result.stderr || ''}`, code: result.status };
}

const args = process.argv.slice(2);
const errorsMode = args[0] === '--errors';
const target = errorsMode ? args[1] : args[0];

if (!target) bail('usage: node scripts/ts-run.js [--errors] <file.ts>');
if (!existsSync(target)) bail(`${target} does not exist`);
if (!existsSync(TSC)) bail('typescript is not installed. Run npm install.');

let source;
try {
  source = readFileSync(target, 'utf8');
} catch (error) {
  bail(`${target} could not be read: ${error.message}`);
}

// A directory of its own: tsc writes a tsconfig and may emit, and the
// directory verify-examples hands us is shared with other steps.
const work = mkdtempSync(join(tmpdir(), 'ts-run-'));

try {
  const { options: named } = configFor(source);

  // A ```ts example is RUN, and it is run by Node, which only STRIPS types.
  // Syntax that TypeScript compiles into real code — parameter properties,
  // enums, namespaces, decorators — cannot be stripped, so Node refuses the
  // file outright with ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX. That refusal is a
  // genuine runtime error, which means the fill script captures it as the
  // example's output and the page ships a crash under prose describing a
  // result. `erasableSyntaxOnly` moves the failure to the typecheck step,
  // where it is TS1294 and the author sees it immediately.
  //
  // Only in run mode. A ```ts-errors example is never executed, so the
  // non-erasable features are still teachable — and several of them deserve
  // a page of their own.
  const options = errorsMode ? named : { ...named, erasableSyntaxOnly: true };
  // The filename appears in every diagnostic, so it must be stable, must not
  // be the temporary name verify-examples chose, and should be whatever the
  // page calls the file. See filenameFor.
  const filename = filenameFor(source);
  writeFileSync(join(work, filename), source, 'utf8');
  writeFileSync(
    join(work, 'tsconfig.json'),
    JSON.stringify({ compilerOptions: options, include: [filename] }, null, 2),
    'utf8',
  );

  // Point the work directory at the repo's installed packages, so an example
  // resolves `node:fs` and any dependency against the versions this build
  // pinned — and resolves them the way a real project does, by finding
  // node_modules next to the tsconfig, rather than through a path mapping
  // that only tsc understands and Node does not.
  //
  // A junction rather than a symlink: on Windows a directory symlink needs
  // either developer mode or elevation, while a junction needs neither. On
  // Linux and macOS the type argument is ignored.
  //
  // Without this, `import { spawnSync } from 'node:child_process'` fails with
  // TS2591 "Cannot find name ... Try `npm i --save-dev @types/node`", because
  // tsc looks for node_modules/@types by walking UP from the tsconfig and the
  // work directory is in the system temp folder, not under the repo.
  // The verdict may already be known. See CACHE_ROOT for what is and is not
  // reused — the typecheck is, the program's output never is.
  const cacheFile = join(CACHE_ROOT, `${verdictKey(source, options, tscVersion())}.json`);
  let checked = null;
  if (existsSync(cacheFile)) {
    try {
      const cached = JSON.parse(readFileSync(cacheFile, 'utf8'));
      if (typeof cached.code === 'number' && typeof cached.text === 'string') {
        checked = cached;
      }
    } catch {
      // A truncated or half-written cache entry is simply a miss. Falling
      // through to a real compile is always correct; trusting a damaged
      // verdict never is.
    }
  }

  if (checked === null) {
    linkNodeModules(work);
    const fresh = step(process.execPath, [TSC, '-p', '.', '--pretty', 'false'], work);
    checked = { code: fresh.code, text: normalise(fresh.text) };
    try {
      mkdirSync(CACHE_ROOT, { recursive: true });
      // Written to a unique temporary name and renamed, so a concurrent run —
      // four windows build this repo at once — can never read a file that is
      // half-written. rename is atomic on both platforms this runs on.
      const pending = `${cacheFile}.${process.pid}.tmp`;
      writeFileSync(pending, JSON.stringify(checked), 'utf8');
      renameSync(pending, cacheFile);
    } catch {
      // Caching is an optimisation. Failing to write one is not a reason to
      // fail the example.
    }
  }

  const diagnostics = checked.text;

  if (errorsMode) {
    // The page claims this example is REJECTED. If tsc accepted it, the page
    // is demonstrating nothing and must fail — loudly, and in a form that
    // cannot match a plausible expected-output block.
    if (checked.code === 0) {
      bail(
        'this ```ts-errors example compiled cleanly. It was supposed to be ' +
          'rejected, so it demonstrates nothing. Fix the example, or move it ' +
          'to a ```ts block.',
      );
    }
    if (!diagnostics) {
      bail(`tsc exited ${checked.code} but printed no diagnostics`);
    }
    process.stdout.write(`${diagnostics}\n`);
  } else {
    // The page claims this example WORKS. A diagnostic means it does not, and
    // no output it happens to print is worth capturing.
    if (checked.code !== 0) {
      bail(
        'this ```ts example does not typecheck. Node would still run it — it ' +
          'strips types rather than checking them — so the output would look ' +
          `fine and be a lie. Diagnostics:\n${diagnostics}`,
      );
    }

    // Only now is it safe to run. Node strips the types; tsc has already
    // done the checking that Node will not do.
    //
    // The link is established here as well as before the typecheck: on a
    // cached verdict the compile never happened, and an example that imports
    // a dependency still has to resolve it at run time.
    linkNodeModules(work);
    const ran = step(process.execPath, ['--no-warnings', filename], work);

    // Belt and braces for the erasableSyntaxOnly guard above. If a config ever
    // omits that flag, Node's refusal to strip non-erasable syntax arrives
    // here as an ordinary SyntaxError — real output, exit 1 — and would be
    // captured as the example's expected result. It is not a result; it means
    // the example never ran at all.
    if (ran.text.includes('ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX')) {
      bail(
        'Node refused this example: it uses TypeScript syntax that compiles to ' +
          'real code (a parameter property, enum, namespace or decorator) and ' +
          'therefore cannot be type-stripped. Rewrite it with erasable syntax — ' +
          'an explicit constructor body, a union of literals, a plain object — ' +
          'or move it to a ```ts-errors block, which is never executed.',
      );
    }

    let out = normalise(ran.text);
    // The runner's own statement about how the process ended, bracketed so it
    // cannot read as something the example printed. This is what makes "the
    // exception reaches the terminal" a checkable claim rather than output
    // that merely stops.
    if (ran.code !== 0) out += `${out ? '\n' : ''}[exit status ${ran.code}]`;
    process.stdout.write(`${out}\n`);
  }
} catch (error) {
  bail(error && error.message ? error.message : String(error));
} finally {
  rmSync(work, { recursive: true, force: true });
}
