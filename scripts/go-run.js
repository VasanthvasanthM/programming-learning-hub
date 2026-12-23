/**
 * Compile and run one Go example, printing what `go run` would have printed.
 *
 * Called by scripts/verify-examples.js, so a ```go block followed by an
 * ```output block is a CLAIM, checked on every build exactly like Python,
 * JavaScript, SQL and k6 examples.
 *
 * ## Why this is not simply `go run`
 *
 * It very nearly is, and the difference is worth stating precisely because it
 * is the only place this runner is not literally the reader's command.
 *
 * `go run` compiles to a throwaway binary and executes it. Compiling is the
 * expensive half: with a warm build cache it is still ~200-300ms, and a
 * finished track carries roughly 500 claims (Python carries 511), so paying it
 * on every example costs minutes per verify run. A verify run nobody waits for
 * is a verify run nobody uses, and then the whole discipline is theatre.
 *
 * So the compile is CACHED, keyed on the example's exact source bytes plus the
 * Go version string. A cache hit skips compilation and executes the binary
 * that those bytes produced.
 *
 * What is NOT cached is the OUTPUT. Every example is executed on every run and
 * compared byte-for-byte, exactly as before. Reusing a compiled artefact is
 * what Go's own build cache already does one layer down; reusing an output
 * would void the only promise this site makes. The version component in the
 * key means a toolchain upgrade invalidates every entry rather than silently
 * attesting to a compiler that is no longer installed.
 *
 * ## The one synthesised line
 *
 * `go run` appends `exit status N` to stderr when the program exits non-zero.
 * Executing the cached binary directly does not produce that line, so this
 * runner adds it back on a non-zero exit. That line, and only that line, is
 * emulated rather than captured. It is documented here because an undocumented
 * emulation is how a runner starts quietly lying about what it ran.
 *
 * ## Errors are output, not harness failures
 *
 * A compile error is the entire point of a Go error page: `declared and not
 * used`, `imported and not used` and the nil-map panic are among the most
 * searched Go messages there are. So a failed build prints the compiler's
 * diagnostics as the example's output and exits 0 — the mismatch check, not
 * the exit code, decides whether the page is right.
 *
 * Anything that is genuinely this script's own fault prints a single-line
 * `Error: ...` to stderr. It must never print a stack trace: a Node trace
 * captured into a page's ```output block verifies green forever afterwards,
 * because the checker sees a code block and not a crash. That has happened in
 * this repo before (commit bf7a2f0).
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Where Go lives. winget installs it outside PATH for non-login shells, which
 * is the same trap k6 has, so the candidate list is the same shape.
 */
const GO_CANDIDATES = [
  process.env.GO_BIN,
  'go',
  'C:/Program Files/Go/bin/go.exe',
  'C:/Program Files (x86)/Go/bin/go.exe',
  join(process.env.LOCALAPPDATA || '', 'Programs/Go/bin/go.exe'),
  '/usr/local/go/bin/go',
  '/usr/bin/go',
  '/usr/local/bin/go',
];

function goPath() {
  for (const candidate of GO_CANDIDATES) {
    if (!candidate) continue;
    if (candidate.includes('/') || candidate.includes('\\')) {
      if (existsSync(candidate)) return candidate;
      continue;
    }
    const probe = spawnSync(candidate, ['version'], { encoding: 'utf8' });
    if (probe.status === 0) return candidate;
  }
  return null;
}

/**
 * A build cache that outlives the temporary directory verify-examples.js makes
 * for each run, so the second verify of an unchanged page compiles nothing.
 *
 * Under the OS temp directory rather than inside the repo: build output must
 * not become something a content commit could accidentally carry, and this
 * project's .gitignore deliberately does not ignore generated files.
 */
const CACHE_ROOT = join(tmpdir(), 'plh-go-cache');

/**
 * GOCACHE must also be stable across runs. Left unset inside a throwaway
 * working directory, Go rebuilds a large part of the standard library for the
 * first example of every single run — which looks exactly like a slow runner
 * and is actually a cold cache.
 */
const GOCACHE = join(CACHE_ROOT, 'gocache');

const EXE = process.platform === 'win32' ? '.exe' : '';

/**
 * Make the output independent of the machine that produced it.
 *
 * Go's panic dumps are deterministic in structure and not in detail, and the
 * details that vary are the ones a reader cannot act on anyway.
 */
function normalise(text, dir) {
  const BACKSLASH = String.fromCharCode(92);
  const slashed = dir.split(BACKSLASH).join('/');

  let out = text;

  // The working directory is temporary and its name contains a random suffix.
  // A page can only honestly name the file the reader would have written, so
  // both spellings of the path collapse onto that.
  for (const spelling of [dir, slashed]) {
    if (spelling) out = out.split(spelling).join('');
  }

  return (
    out
      // What is left of a path is a leading separator before the filename.
      // `go build` reports diagnostics relative to the package directory, so
      // the reader sees `./main.go:5:2`; match that spelling exactly.
      .replace(/^[\\/]+main\.go:/gm, './main.go:')
      .replace(/[\\/]+main\.go:(\d+)/g, './main.go:$1')
      // A panic frame carries the program counter offset into the function:
      // `main.main()\n\t./main.go:7 +0x1d`. It changes with the compiler, the
      // optimiser and the surrounding code, and it tells a reader nothing.
      // Two hex digits is common, so the six-digit rule in verify-examples.js
      // does not reach it.
      .replace(/ \+0x[0-9a-f]+$/gm, '')
      // Goroutine ids are assigned in scheduling order, so even a
      // single-goroutine program can report a number other than 1 once the
      // runtime has started background goroutines. The state in brackets is
      // the useful part and is stable.
      .replace(/^goroutine \d+ \[/gm, 'goroutine N [')
      // Addresses in a dump (receiver pointers, argument words).
      .replace(/0x[0-9a-f]{6,}/g, '0x...')
      .split('\n')
      .map((line) => line.replace(/\s+$/, ''))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/\n+$/, '')
  );
}

function main() {
  const source = process.argv[2];
  if (!source) {
    console.error('usage: node scripts/go-run.js <file.go>');
    process.exit(2);
  }

  const go = goPath();
  if (!go) {
    // Loud, never skipped. A missing toolchain that quietly produced no output
    // would let an unverified example pass as verified, which is the single
    // failure this whole pipeline exists to prevent.
    console.error(
      'Error: Go is not installed, so Go examples cannot be verified.\n' +
        '  winget install --id GoLang.Go --exact\n' +
        '  or set GO_BIN to the binary.',
    );
    process.exit(3);
  }

  const version = spawnSync(go, ['version'], { encoding: 'utf8' });
  if (version.status !== 0) {
    console.error(`Error: ${go} version failed: ${(version.stderr || '').trim()}`);
    process.exit(3);
  }

  const code = readFileSync(source, 'utf8');
  const dir = join(source, '..');

  // The reader's file is main.go, and the diagnostics name whatever we compile,
  // so compile a file with that name rather than rewriting the name afterwards.
  const target = join(dir, 'main.go');
  if (target !== source) writeFileSync(target, code, 'utf8');

  mkdirSync(GOCACHE, { recursive: true });

  const key = createHash('sha256')
    .update(version.stdout.trim())
    .update(String.fromCharCode(0))
    .update(code)
    .digest('hex')
    .slice(0, 32);
  const binary = join(CACHE_ROOT, `${key}${EXE}`);

  const env = {
    ...process.env,
    GOCACHE,
    // Keep a verify run entirely offline. An example that names a package the
    // machine has not downloaded must fail as a compile error on the page, not
    // hang on a proxy fetch until the timeout kills it with no message.
    //
    // GOFLAGS is deliberately NOT set here: `-mod=mod` is rejected outside a
    // module, and these examples compile in single-file mode with no go.mod.
    GOPROXY: 'off',
    // Never let a go.mod's `toolchain` line trigger a download mid-verify. The
    // version named on the page is the version that must have run.
    GOTOOLCHAIN: 'local',
  };

  if (!existsSync(binary)) {
    const build = spawnSync(go, ['build', '-o', binary, 'main.go'], {
      encoding: 'utf8',
      cwd: dir,
      env,
      timeout: 60_000,
    });

    if (build.error) {
      console.error(`Error: go build could not start: ${build.error.message}`);
      process.exit(1);
    }

    // A compile error IS the output for an error page. Print the diagnostics
    // and exit 0; the comparison decides whether the page was right.
    if (build.status !== 0) {
      const diagnostics = `${build.stdout || ''}${build.stderr || ''}`;
      process.stdout.write(`${normalise(diagnostics, dir)}\n`);
      return;
    }
  }

  const run = spawnSync(binary, [], {
    encoding: 'utf8',
    cwd: dir,
    env,
    timeout: 15_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  if (run.error) {
    console.error(`Error: the compiled example could not run: ${run.error.message}`);
    process.exit(1);
  }

  let output = `${run.stdout || ''}${run.stderr || ''}`;

  // The one emulated line. See the header: `go run` appends this and a bare
  // binary does not, so a page would otherwise claim an exit status the
  // reader sees and the runner never produced.
  if (run.status) {
    if (output && !output.endsWith('\n')) output += '\n';
    output += `exit status ${run.status}\n`;
  }

  process.stdout.write(`${normalise(output, dir)}\n`);
}

try {
  main();
} catch (error) {
  // Single line, to stderr, never a stack trace. See the header.
  console.error(`Error: ${error.message}`);
  process.exit(1);
}
