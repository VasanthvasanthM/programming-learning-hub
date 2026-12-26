/**
 * Compile and run a C++ example, and print exactly what the toolchain said.
 *
 *   node scripts/cpp-run.js <file.cpp>
 *
 * WHY THIS EXISTS. C++ cannot run in the reader's browser (BUILD-PLAN.md
 * §5.3), which is a statement about the playground, not about whether the
 * author ran the code. Every other track earns its "code tested" badge by
 * executing the example; without this runner the C++ track would be the one
 * place on the site where an output block is an author's belief. It makes a
 * ```cpp fence followed by an ```output fence a CLAIM, re-checked on every
 * build.
 *
 * COMPILER DIAGNOSTICS ARE OUTPUT, NOT FAILURES
 *
 * Half the C++ error pages are about things the compiler refuses, and a few
 * are about things it merely warns on. So a non-zero exit from g++ is the
 * interesting result rather than a broken harness: diagnostics are printed
 * verbatim and this process still exits 0. Only a problem with the runner
 * ITSELF is an error, and those are reported on stderr with a `cpp-run:`
 * prefix that nothing the compiler or the program prints ever carries — a
 * crash in here can never read as plausible program output and get pasted
 * into a page as its expected result.
 *
 * TWO DIRECTIVES, BOTH VISIBLE TO THE READER
 *
 *   // flags: -Wall -Wextra
 *       Extra compiler flags for this example. Warnings are not on by default
 *       because an unused parameter in a teaching example would spray noise
 *       across the output of every clean page; the pages that are ABOUT a
 *       warning ask for it. The directive is in the code block, so the reader
 *       sees the flags the output came from.
 *
 *   // === file: helper.h ===
 *       Splits the fence into several files, which is the only way to show
 *       what a header is for, how a declaration differs from a definition, or
 *       what "multiple definition of" means. Every .cpp part is compiled
 *       together; headers are written next to them so #include "helper.h"
 *       resolves. Text before the first marker is the main file.
 *
 * Neither directive is stripped before compiling. A removed line shifts every
 * line number below it, so the page would claim `main.cpp:7` for a diagnostic
 * that names line 8.
 *
 * BYTE STABILITY IS THE WHOLE JOB
 *
 *   - the compiler is invoked with RELATIVE filenames and cwd set to the work
 *     directory, so diagnostics read `main.cpp:7:12: error: ...` rather than
 *     carrying this machine's user directory into the page;
 *   - the standard is pinned (-std=c++20) rather than left to the compiler's
 *     default, which moves between releases;
 *   - the exit status of the PROGRAM is reported when it is not zero, because a
 *     C++ program that dies from a bad dereference prints NOTHING: without that
 *     line, the page for a null-pointer crash would be claiming empty output
 *     and could not tell a crash from a program that did nothing. A failed
 *     compile gets no such line — g++ has already said `error:` in the words
 *     the reader sees in their own terminal.
 *
 * ONE AUTHORING RULE THAT FOLLOWS FROM -static
 *
 * An example that prints and then ABORTS — an uncaught exception, a failed
 * assert, a bad dereference — loses whatever is still sitting in the stdout
 * buffer. So a page showing output before a crash must flush it explicitly:
 *
 *   std::cout << "before the crash\n" << std::flush;
 *
 * `std::endl` flushes too. Without one of them the line is simply absent from
 * the captured output, which looks like the program never reached it.
 *
 * What is NOT stable is the author's problem, not the runner's: addresses,
 * std::hash values, unordered_map iteration order, uninitialised reads and
 * anything whose evaluation order the standard leaves unspecified. Those get
 * no output block. Diagnostics and exception messages are libstdc++'s wording
 * and are labelled as such on the page.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** Overridable for a machine with the toolchain somewhere unusual. */
const CXX = process.env.CXX_BIN || 'g++';

/** The standard every page is written against, and names in its front matter. */
const STANDARD = '-std=c++20';

/**
 * Per step, inside the 15s verify-examples allows for the whole runner.
 *
 * 13s rather than 10s because a cold g++ on a loaded machine genuinely takes
 * longer than ten seconds — measured at 6.3s idle and over ten under
 * concurrent builds — and a timeout here is reported as a runner failure
 * rather than as the example's output, so it fails the build for the wrong
 * reason. The outer cap is the real ceiling; this one exists so the failure
 * says which step hung.
 */
const TIMEOUT_MS = 13_000;

/** Only the runner's own failures. See the header. */
function bail(message) {
  process.stderr.write(`cpp-run: Error: ${message}\n`);
  process.exit(1);
}

/** `// flags: -Wall -Wextra` → the extra arguments for this example. */
function flagsFor(source) {
  const directive = source.match(/^[ \t]*\/\/[ \t]*flags:[ \t]*(.+)$/m);
  if (!directive) return [];
  return directive[1]
    .trim()
    .split(/\s+/)
    .filter((flag) => /^[-\w.=+/]+$/.test(flag));
}

/**
 * Split a fence into the files it declares.
 *
 * Returns the main file first; its name is the first `// === file: x ===`
 * marker if the fence opens with one, otherwise `main.cpp`.
 */
function filesFor(source) {
  const marker = /^[ \t]*\/\/[ \t]*={2,}[ \t]*file:[ \t]*([\w./-]+)[ \t]*={2,}[ \t]*$/gm;
  const found = [];
  let match;
  while ((match = marker.exec(source)) !== null) {
    found.push({ name: match[1], at: match.index });
  }

  if (!found.length) return [{ name: 'main.cpp', text: source }];

  const files = [];
  // Anything above the first marker belongs to an unnamed main file. A fence
  // that opens with a marker has no such text and gets no extra file.
  const preamble = source.slice(0, found[0].at);
  if (preamble.trim()) files.push({ name: 'main.cpp', text: preamble });

  found.forEach((entry, index) => {
    const end = index + 1 < found.length ? found[index + 1].at : source.length;
    files.push({ name: entry.name, text: source.slice(entry.at, end) });
  });

  return files;
}

/**
 * Windows reports a crash as a status in the 0xC0000000 range, which is
 * unreadable in decimal (3221225477). Hexadecimal is how it is documented
 * and how a reader would search for it.
 */
function statusText(code) {
  if (typeof code !== 'number') return String(code);
  const unsigned = code < 0 ? code >>> 0 : code;
  return unsigned >= 0x8000_0000 ? `0x${unsigned.toString(16).toUpperCase()}` : String(unsigned);
}

/** Both streams, whatever the exit code. */
function runStep(command, args, cwd) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: TIMEOUT_MS,
    cwd,
  });

  if (result.error) {
    if (result.error.code === 'ENOENT') {
      bail(`${command} is not on PATH. Install a C++ toolchain, or set CXX_BIN.`);
    }
    // Windows reports a spawnSync timeout as an ETIMEDOUT error rather than as
    // a signal, and the first compile after installing a toolchain really can
    // take seconds while the virus scanner reads it. Say which it was, so this
    // is not mistaken for an example that loops for ever.
    if (result.error.code === 'ETIMEDOUT') {
      bail(`${command} did not finish within ${TIMEOUT_MS / 1000}s`);
    }
    bail(`${command} could not be started: ${result.error.message}`);
  }
  if (result.signal) {
    bail(`${command} was killed after ${TIMEOUT_MS / 1000}s (signal ${result.signal})`);
  }

  return { text: `${result.stdout || ''}${result.stderr || ''}`, code: result.status };
}

const target = process.argv[2];
if (!target) bail('usage: node scripts/cpp-run.js <file.cpp>');
if (!existsSync(target)) bail(`${target} does not exist`);

let source;
try {
  source = readFileSync(target, 'utf8');
} catch (error) {
  bail(`${target} could not be read: ${error.message}`);
}

const work = mkdtempSync(join(tmpdir(), 'cpp-run-'));

try {
  const files = filesFor(source);
  for (const file of files) {
    const path = join(work, file.name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, file.text, 'utf8');
  }

  const sources = files.filter((file) => /\.(cpp|cc|cxx)$/.test(file.name)).map((f) => f.name);
  if (!sources.length) bail('the example declares no .cpp file to compile');

  // -static links libstdc++, libgcc and libwinpthread into the binary, so the
  // program does not load any of them from PATH at run time.
  //
  // This is not a size optimisation, it is a correctness one. On the machine
  // this track was written on, PostgreSQL ships a libwinpthread-1.dll that sits
  // EARLIER on PATH than the compiler's own, and GCC 16's libstdc++ needs an
  // export it does not have — so every compiled example started and immediately
  // died with 0xC0000139 (entry point not found), having printed nothing. A
  // dynamically linked example therefore depends on what else is installed,
  // which is precisely what a verified-output harness must not do.
  const LINK_STATIC = '-static';

  const binary = 'example.exe';
  const compiled = runStep(
    CXX,
    [STANDARD, LINK_STATIC, ...flagsFor(source), '-o', binary, ...sources],
    work,
  );

  let out = compiled.text;

  if (compiled.code === 0) {
    const ran = runStep(join(work, binary), [], work);
    out += ran.text;
    if (ran.code !== 0) out += `[exit status ${statusText(ran.code)}]\n`;
  }
  // Note what does NOT get a status line: a failed COMPILE. g++ has already
  // said `error:` in the words the reader will see in their own terminal, so
  // a status line there would add something to every error page that their
  // terminal does not show them.

  process.stdout.write(out);
} catch (error) {
  bail(error && error.message ? error.message : String(error));
} finally {
  rmSync(work, { recursive: true, force: true });
}
