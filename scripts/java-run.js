/**
 * Compile and run a Java example, and print exactly what the toolchain said.
 *
 *   node scripts/java-run.js <file.java>
 *
 * WHY THIS EXISTS. BUILD-PLAN.md §5.3 says Java cannot run in the reader's
 * browser, and that is true — but it says nothing about the author's machine.
 * The site's promise is that every code block was executed before it shipped,
 * so a Java page with an unexecuted output block would be the one track where
 * the promise is an intention. This runner makes `java` a first-class language
 * in verify-examples.js: a ```java fence followed by an ```output fence is a
 * CLAIM, re-checked on every build like Python, SQL and the rest.
 *
 * WHAT THE READER SEES IS WHAT WE RAN
 *
 * javac refuses a public class whose file is named something else, so the
 * filename is not an implementation detail here the way `example.py` is for
 * Python — it appears in every diagnostic and every stack frame. The name is
 * therefore taken from the source itself, in this order:
 *
 *   1. a `// file: App.java` directive on the first line
 *   2. the `public class` / `public interface` / `public record` declaration
 *   3. the first type declaring `public static void main`
 *   4. Main
 *
 * The directive exists for one page: "class X is public, should be declared in
 * a file named X.java" cannot be demonstrated at all if the runner always
 * names the file after the class. It is NOT stripped before compiling — a
 * removed line would shift every line number in the diagnostics below it, so
 * the page would claim `App.java:4` for an error on line 5.
 *
 * A second directive, `// flags: -Xlint:unchecked`, adds javac arguments for
 * one example; see flagsFor() below. Both are spelled the same way the C++
 * runner spells them, so an author moving between the two tracks does not have
 * to remember which is which.
 *
 * COMPILER ERRORS ARE OUTPUT, NOT FAILURES
 *
 * Most of the Java error pages are about things javac rejects, so a non-zero
 * exit from the compiler is the interesting result rather than a broken
 * harness. Diagnostics are printed verbatim and this process still exits 0;
 * only a problem with the runner ITSELF is an error (see below).
 *
 * BYTE STABILITY IS THE WHOLE JOB
 *
 *   - javac is invoked with a RELATIVE filename and cwd set to the work
 *     directory, so diagnostics read `Main.java:5: error: ...` and stack
 *     frames read `at Main.main(Main.java:5)`. An absolute path would put
 *     this machine's user directory into the page.
 *   - stdout.encoding and stderr.encoding are pinned to UTF-8. Without them
 *     Windows hands the JVM the console code page and an em dash printed by
 *     the example comes back as a replacement character — a mismatch that is
 *     the capture's fault, not the page's, and that trains you to ignore real
 *     failures. (This is the same trap PYTHONIOENCODING fixes for Python.)
 *   - the time zone is pinned to UTC and the locale to en-GB, so a date or a
 *     formatted number cannot move with the machine. Examples that are ABOUT
 *     locale still pass an explicit Locale, so their output does not depend on
 *     this pin either.
 *
 * What stays non-deterministic is the author's problem, not the runner's:
 * default toString and hashCode print an identity that changes every run, and
 * HashMap iteration order is unspecified even where it happens to be stable on
 * one JDK. Pages use records, LinkedHashMap, TreeMap or a sorted view instead;
 * an example that cannot be made deterministic gets no output block.
 *
 * A RUNNER MUST NOT CRASH INTO ITS OWN OUTPUT CHANNEL
 *
 * A Node stack trace captured as a page's expected output verifies green
 * forever, because the checker sees a code block rather than a crash. So every
 * failure of the runner itself is caught and reported on stderr with a
 * `java-run:` prefix, which nothing the compiler or the program prints ever
 * carries — a crash can never read as plausible program output.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Overridable for a machine with the JDK somewhere unusual. */
const JAVAC = process.env.JAVAC_BIN || 'javac';
const JAVA = process.env.JAVA_BIN || 'java';

/** Per step, well inside the 15s verify-examples allows for the whole run. */
const TIMEOUT_MS = 10_000;

/**
 * Only the runner's own failures. Printed to stderr with a prefix no
 * compiler and no example ever produces, so that pasting one into a page
 * cannot quietly become a verified claim.
 */
function bail(message) {
  process.stderr.write(`java-run: Error: ${message}\n`);
  process.exit(1);
}

/**
 * The name javac will insist on, derived from the source.
 *
 * Only the first `public` type counts: a file may hold several top-level
 * classes — which is exactly how the inheritance lessons show a base and a
 * subclass together — but at most one of them may be public.
 */
function classNameFor(source) {
  const directive = source.match(/^\s*\/\/\s*file:\s*([A-Za-z_$][\w$]*)\.java\s*$/m);
  if (directive) return directive[1];

  const declared = source.match(
    /^[ \t]*public[ \t]+(?:final[ \t]+|abstract[ \t]+|sealed[ \t]+|non-sealed[ \t]+|static[ \t]+)*(?:class|interface|record|enum)[ \t]+([A-Za-z_$][\w$]*)/m,
  );
  if (declared) return declared[1];

  // No public type: javac accepts any filename, so name the file after
  // whatever holds main, which is what the reader would have called it.
  //
  // The LAST type declared before main, not the first in the file. A lesson
  // on inheritance declares Animal, then Dog, then the class holding main,
  // and a scan from the top of the file would name the file after Animal and
  // then launch it — "Main method not found in class Animal".
  const main = source.search(/public[ \t]+static[ \t]+void[ \t]+main[ \t]*\(/);
  if (main !== -1) {
    const declarations = [
      ...source.slice(0, main).matchAll(/(?:class|record|enum)[ \t]+([A-Za-z_$][\w$]*)/g),
    ];
    if (declarations.length) return declarations[declarations.length - 1][1];
  }
  return 'Main';
}

/** `package com.example;` → the prefix `java` needs to find the class. */
/**
 * `// flags: -Xlint:unchecked` → extra javac arguments for this example.
 *
 * Warnings are not enabled by default, because -Xlint on every example would
 * put notices about unrelated things into the output of pages that are not
 * about them. The pages that ARE about a warning ask for it, and because the
 * directive is a comment inside the code block, the reader sees the flags the
 * output came from rather than having to trust a claim about them.
 *
 * The pattern is filtered rather than passed through: a fence is first-party
 * content, but a spawn argument built from page text should still not be able
 * to contain a quote, a semicolon or a path separator.
 */
function flagsFor(source) {
  const directive = source.match(/^[ \t]*\/\/[ \t]*flags:[ \t]*(.+)$/m);
  if (!directive) return [];
  return directive[1]
    .trim()
    .split(/\s+/)
    .filter((flag) => /^-[\w:,-]+$/.test(flag));
}

function packageFor(source) {
  const declared = source.match(/^[ \t]*package[ \t]+([A-Za-z_$][\w$.]*)[ \t]*;/m);
  return declared ? declared[1] : '';
}

/**
 * Both streams, whatever the exit code.
 *
 * Compiler diagnostics go to stderr and program output usually to stdout, and
 * a page showing either is making a claim about it. verify-examples
 * concatenates the two in the same order.
 */
function runStep(command, args, cwd) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: TIMEOUT_MS,
    cwd,
  });

  if (result.error) {
    if (result.error.code === 'ENOENT') {
      bail(`${command} is not on PATH. Install a JDK, or set JAVAC_BIN and JAVA_BIN.`);
    }
    // Windows reports a spawnSync timeout as an ETIMEDOUT error rather than as
    // a signal. Say which it was, so a slow first compile is not mistaken for
    // an example that loops for ever.
    if (result.error.code === 'ETIMEDOUT') {
      bail(`${command} did not finish within ${TIMEOUT_MS / 1000}s`);
    }
    bail(`${command} could not be started: ${result.error.message}`);
  }
  if (result.signal) {
    bail(`${command} was killed after ${TIMEOUT_MS / 1000}s (signal ${result.signal})`);
  }

  return {
    text: `${result.stdout || ''}${result.stderr || ''}`,
    code: result.status,
  };
}

const target = process.argv[2];
if (!target) bail('usage: node scripts/java-run.js <file.java>');
if (!existsSync(target)) bail(`${target} does not exist`);

let source;
try {
  source = readFileSync(target, 'utf8');
} catch (error) {
  bail(`${target} could not be read: ${error.message}`);
}

// A directory of its own, because javac writes one .class file per type and
// the work directory verify-examples hands us is shared with other steps.
const work = mkdtempSync(join(tmpdir(), 'java-run-'));

try {
  const name = classNameFor(source);
  const pkg = packageFor(source);
  const filename = `${name}.java`;
  writeFileSync(join(work, filename), source, 'utf8');
  if (pkg) mkdirSync(join(work, ...pkg.split('.')), { recursive: true });

  // -encoding so a source file with an em dash in a string literal compiles
  // the same way on a machine whose default charset is not UTF-8.
  // Relative filename, cwd set: see "byte stability" above.
  // -proc:none skips annotation-processor discovery, which is a measurable
  // slice of javac's startup and does nothing for these examples: @Override and
  // @FunctionalInterface are checked by the compiler itself, not by a processor.
  // Worth having because this track spends a whole javac start per example, and
  // the harness kills a runner that takes longer than 15s.
  const compiled = runStep(
    JAVAC,
    ['-encoding', 'UTF-8', '-proc:none', '-d', '.', ...flagsFor(source), filename],
    work,
  );

  let out = compiled.text;

  if (compiled.code === 0) {
    const main = pkg ? `${pkg}.${name}` : name;
    const ran = runStep(
      JAVA,
      [
        '-cp',
        '.',
        '-Dstdout.encoding=UTF-8',
        '-Dstderr.encoding=UTF-8',
        '-Duser.timezone=UTC',
        '-Duser.language=en',
        '-Duser.country=GB',
        main,
      ],
      work,
    );
    out += ran.text;
    // The runner's own statement about how the process ended, bracketed so it
    // cannot be mistaken for something the program printed. It is what makes
    // "this is the exception that reaches the terminal" a checkable claim
    // rather than output that merely stops, and it is the only way a page
    // can show that a program which printed nothing nevertheless failed.
    if (ran.code !== 0) out += `[exit status ${ran.code}]\n`;
  }
  // Note what does NOT get a status line: a failed COMPILE. javac always ends
  // its diagnostics with `N errors`, so the outcome is already stated, by the
  // compiler, in the words the reader will see in their own terminal. Adding
  // a status line there would put something on ~25 error pages that the
  // reader's terminal does not show them, which is the opposite of this
  // runner's purpose.

  process.stdout.write(out);
} catch (error) {
  bail(error && error.message ? error.message : String(error));
} finally {
  rmSync(work, { recursive: true, force: true });
}
