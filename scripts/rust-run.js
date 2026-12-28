/**
 * Compile a Rust example with rustc and print what the toolchain actually said.
 *
 *   node scripts/rust-run.js <file.rs>             # compile, then run
 *   node scripts/rust-run.js --errors <file.rs>    # compile only, diagnostics are the output
 *   node scripts/rust-run.js --explain <file.rs>   # the output of `rustc --explain E0382`
 *
 * Built on the shape ts-run.js and react-run.js already established for this
 * repo: a compiler whose DIAGNOSTICS are the interesting output, where a clean
 * compile has to count as a FAILURE. That design is copied rather than
 * reinvented, including the `rust-run:` failure prefix and the per-mode guards
 * against an example that cannot prove anything.
 *
 * THREE MODES, BECAUSE THREE DIFFERENT THINGS ARE THE OUTPUT
 *
 *   ```rust           the example is meant to compile. Output = what it
 *                     PRINTED. A compile error is a FAILURE: the page claims
 *                     working code and does not have it.
 *
 *   ```rust-errors    the example is meant to be REJECTED. Output = the
 *                     DIAGNOSTICS, verbatim. A clean compile is a FAILURE,
 *                     exactly as in ts-run.js: the page claimed an error that
 *                     does not happen.
 *
 *   ```rust-explain   the output of `rustc --explain E0382` and friends. The
 *                     compiler ships a paragraphs-long explanation of every
 *                     numbered error, it is official, it is stable, and it is
 *                     genuinely good teaching text. The block contains the
 *                     command; the output block contains what it printed.
 *
 * The second mode is the reason this track exists. Every competitor either
 * omits Rust's error codes or paraphrases them — usually wrongly, and always
 * out of date. "The borrow checker is protecting you from X" is only
 * convincing when the reader sees the real
 * `error[E0382]: borrow of moved value: ` above it.
 *
 * rustc DIRECTLY, ON ONE FILE, NOT cargo
 *
 * Measured rather than assumed: a single-file `rustc` invocation here takes a
 * few hundred milliseconds, where `cargo run` pays for a manifest, a lockfile,
 * a target directory and a dependency resolution on every example. cargo also
 * prints progress lines ("Compiling", "Finished ... in 0.52s") whose wording
 * and timings are not stable, so every cargo-shaped page would need masking
 * before it could be asserted at all. Those masks are implemented below for
 * the handful of pages that are actually ABOUT cargo; everything else uses
 * rustc and has nothing to mask.
 *
 * THE PINNED COMPILER IS ASSERTED, NOT ASSUMED
 *
 * `rust-toolchain.toml` is the single source of truth for the version, and
 * this file is its only consumer. It is not read by rustup's own
 * directory-based resolution, because examples compile in a temporary
 * directory outside the repo where that file does not apply — the toolchain is
 * passed to rustup explicitly, and then the version that answered is CHECKED
 * against the pin. A mis-resolved or silently upgraded compiler therefore
 * fails the build in one obvious place rather than re-wording every error page
 * at once. See the header of rust-toolchain.toml for why that matters more on
 * this track than on any other here.
 *
 * DETERMINISM
 *
 *   - `--edition` is passed EXPLICITLY. Without it rustc defaults to the 2015
 *     edition AND prints a notice saying so, which would land in the captured
 *     output of every single example. Measured on 1.101.0: `--edition is
 *     unspecified, defaulting to 2015 while the latest is 2024`. The edition
 *     also changes which code is valid and which diagnostics exist, so an
 *     unstated edition is not a checkable claim.
 *   - `--color never` is passed EXPLICITLY, for the reason ts-run.js passes
 *     `--pretty false`: rustc's default depends on whether stderr is a TTY, so
 *     relying on it would put ANSI escapes into expected output the first time
 *     this ran somewhere with a terminal attached.
 *   - the source is compiled under a RELATIVE filename with cwd set to the work
 *     directory, so diagnostics read `main.rs:5:16` rather than carrying this
 *     machine's user directory.
 *   - **every ```rust example is run TWICE and the two runs must match.**
 *     Rust has three famous ways to print a different thing each time, and a
 *     single green run proves nothing about any of them:
 *       HashMap iteration order, which is randomised ON PURPOSE per process;
 *       thread interleaving, which no amount of care makes reproducible;
 *       anything reading the clock.
 *     A heuristic on the source could not tell a printed HashMap from a
 *     sorted one, so the check is empirical instead. Two runs is not proof —
 *     two orders can coincide — but it catches the ordinary case mechanically,
 *     and it costs one extra execution of an already-compiled binary.
 *   - `{:p}` and `{:?}` of a raw pointer are refused outright, before anything
 *     is compiled. An address differs on every run, and a page that captured
 *     one would verify green exactly once.
 *
 * A RUNNER MUST NOT CRASH INTO ITS OWN OUTPUT CHANNEL
 *
 * A Node stack trace captured as expected output verifies green forever,
 * because the checker sees a code block rather than a crash. Every failure of
 * the runner itself is therefore reported with a `rust-run:` prefix, which
 * neither rustc nor a running example ever produces.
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
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repo root, relative to THIS file — cwd is a temp directory when we run. */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The pin. The only place a version number is allowed to live. */
const TOOLCHAIN_FILE = join(ROOT, 'rust-toolchain.toml');

/** Per step, inside the budget verify-examples allows for the whole example. */
const TIMEOUT_MS = 20_000;

/**
 * The edition every example compiles under unless it says otherwise.
 *
 * 2024 is the current one and what a reader starting today will get from
 * `cargo new`. A page that needs an older edition — and a few will, because
 * the edition boundaries are themselves worth a lesson — asks for it with
 * `// edition: 2021` in the block.
 */
const DEFAULT_EDITION = '2024';
const EDITIONS = new Set(['2015', '2018', '2021', '2024']);

/**
 * Only the runner's own failures, and the "this example proves nothing"
 * verdicts. The prefix is what keeps a crash from reading as program output.
 */
function bail(message) {
  process.stdout.write(`rust-run: Error: ${message}\n`);
  process.exit(1);
}

/**
 * Where rustup lives. winget installs it outside PATH for non-login shells,
 * which is the same problem k6-run.js documents for k6 — so the same shape of
 * fix, with the user's cargo home first because that is where rustup puts its
 * proxies.
 */
function rustupPath() {
  const home = process.env.CARGO_HOME || join(process.env.USERPROFILE || process.env.HOME || '', '.cargo');
  const candidates = [
    process.env.RUSTUP_BIN,
    join(home, 'bin', 'rustup.exe'),
    join(home, 'bin', 'rustup'),
    'rustup',
    '/usr/local/bin/rustup',
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    if (candidate.includes('/') || candidate.includes('\\')) {
      if (existsSync(candidate)) return candidate;
      continue;
    }
    const probe = spawnSync(candidate, ['--version'], { encoding: 'utf8', timeout: TIMEOUT_MS });
    if (probe.status === 0) return candidate;
  }
  return null;
}

/** `channel = "1.101.0"` out of rust-toolchain.toml. */
function pinnedChannel() {
  if (!existsSync(TOOLCHAIN_FILE)) {
    bail('rust-toolchain.toml is missing. The Rust track must not compile against an unpinned toolchain.');
  }
  const text = readFileSync(TOOLCHAIN_FILE, 'utf8');
  // Comment lines are stripped first: the header of that file explains the pin
  // at length and mentions `channel` in prose more than once.
  const body = text
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('#'))
    .join('\n');
  const match = body.match(/^\s*channel\s*=\s*"([^"]+)"/m);
  if (!match) bail('rust-toolchain.toml has no channel = "..." line');
  const channel = match[1];
  if (!/^\d+\.\d+\.\d+$/.test(channel)) {
    bail(
      `rust-toolchain.toml pins channel "${channel}", which is not an exact version. ` +
        'On this track the diagnostics ARE the content and their wording moves between ' +
        'releases, so the channel must be a version like "1.101.0", never "stable".',
    );
  }
  return channel;
}

/**
 * Resolve the pinned channel to a toolchain rustup can actually run, and prove
 * it is the pinned one.
 *
 * The bare version is what the pin file says, because that spelling means the
 * same thing everywhere. A host suffix is appended only where it is needed:
 * the machine this track is written on has no Visual Studio and no Windows
 * SDK, so the default MSVC host cannot link a binary at all — measured, not
 * assumed: `link.exe` resolves to coreutils `link` and the real linker is not
 * installed anywhere on the machine. The GNU host ships its own linker and
 * import libraries, so it is tried first on win32. Diagnostics are identical
 * across hosts; only linking differs.
 */
function resolveToolchain(rustup, channel) {
  const candidates = [
    process.env.RUST_TOOLCHAIN,
    ...(process.platform === 'win32' ? [`${channel}-x86_64-pc-windows-gnu`] : []),
    channel,
  ].filter(Boolean);

  const tried = [];
  for (const toolchain of candidates) {
    const probe = spawnSync(rustup, ['run', toolchain, 'rustc', '--version'], {
      encoding: 'utf8',
      timeout: TIMEOUT_MS,
    });
    if (probe.status !== 0) {
      tried.push(toolchain);
      continue;
    }
    const version = (probe.stdout || '').trim();
    // The pin is only a pin if the compiler that answered is the pinned one.
    // Without this check a mis-resolved toolchain would silently re-word every
    // error page on the track, and the diff would look like a content mistake.
    if (!version.startsWith(`rustc ${channel} `) && version !== `rustc ${channel}`) {
      bail(
        `rust-toolchain.toml pins ${channel}, but toolchain "${toolchain}" reports ` +
          `"${version}". Refusing to capture diagnostics from a compiler that is not the pinned one.`,
      );
    }
    return { toolchain, version };
  }

  bail(
    `no installed toolchain matches the pinned channel ${channel} (tried ${tried.join(', ')}). ` +
      `Install it with: rustup toolchain install ${channel}`,
  );
  return null;
}

/**
 * The filename rustc will print in every diagnostic.
 *
 *   // file: moved.rs
 *
 * Same directive as ts-run.js and java-run.js, for the same reason: on a track
 * whose output IS the diagnostics, the filename is content. A page showing
 * `main.rs:5:16` under a block labelled `moved.rs` is telling the reader two
 * different things about one file.
 *
 * It is NOT stripped before compiling. Removing the line would shift every
 * line number below it, and the line number is part of the claim.
 */
function filenameFor(source) {
  const directive = source.match(/^\s*\/\/\s*file:\s*([A-Za-z0-9_-]+)\.rs\s*$/m);
  return directive ? `${directive[1]}.rs` : 'main.rs';
}

/** `// edition: 2021` on any line of the source. */
function editionFor(source) {
  const directive = source.match(/^\s*\/\/\s*edition:\s*(\d{4})\s*$/m);
  if (!directive) return DEFAULT_EDITION;
  if (!EDITIONS.has(directive[1])) {
    bail(`unknown edition "${directive[1]}" (have: ${[...EDITIONS].join(', ')})`);
  }
  return directive[1];
}

/**
 * `// expect: E0382` on any line of a ```rust-errors source.
 *
 * Optional, and worth using on every error page. "A clean compile is a
 * failure" already stops a page claiming an error that does not happen; this
 * stops the subtler version, where the example drifts into triggering a
 * DIFFERENT error and the page keeps verifying green while teaching the wrong
 * code. This repo has shipped contrast demos whose two halves could not
 * differ, all green and all teaching nothing; the cheap guard is worth it.
 */
function expectedCodeFor(source) {
  const directive = source.match(/^\s*\/\/\s*expect:\s*(E\d{4})\s*$/m);
  return directive ? directive[1] : null;
}

/**
 * Refuse the things that cannot be captured honestly, before compiling.
 *
 * An address is different on every run, so a page that printed one would
 * verify green exactly once and then fail forever, with a diff that looks like
 * a real defect. The two runs below would also catch it, but failing here
 * names the actual problem.
 */
function refuseNonDeterminism(source) {
  // `{:p}` in a format string. Written as a character class so this line does
  // not match itself when the file is grepped.
  if (/\{:[^}]*p\}/.test(source)) {
    bail(
      'this example formats a pointer with {:p}. An address differs on every run, so ' +
        'its output cannot be asserted. Print what the pointer points AT, or compare ' +
        'two references with std::ptr::eq.',
    );
  }
  if (/as\s+\*const\s|as\s+\*mut\s/.test(source) && /\{:\?\}/.test(source)) {
    bail(
      'this example casts to a raw pointer and prints with {:?}, which prints an ' +
        'address. See the {:p} note above — the output would differ on every run.',
    );
  }
}

/**
 * Strip this machine out of the output, and mask the few things that genuinely
 * vary between identical runs.
 *
 * Deliberately narrow, for the reason k6-run.js gives: a broad "mask every
 * number" would also hide the counts, which are the part worth asserting. Error
 * codes, messages, line numbers and column numbers are kept verbatim — they
 * are the claim.
 */
function normalise(text) {
  const BACKSLASH = String.fromCharCode(92);
  return (
    text
      // Backslashes are turned into forward slashes ONLY inside something that
      // looks like a Windows path.
      //
      // This was a global conversion, and it corrupted real program output.
      // Rust's Debug formatting escapes a quote as \" , so a page shipped
      //
      //     Err("/"eighty/" is not a port: invalid digit found in string")
      //
      // where the program had actually printed \"eighty\" . A backslash is
      // ordinary data in program output and a separator only in a path, and
      // nothing but the surrounding shape can tell those apart — so the
      // rewrite is anchored to a drive letter.
      .replace(/[A-Za-z]:(?:[\\/]{1,2}[^\s'"()\\/]+)+[\\/]{0,2}/g, (path) =>
        path.split(BACKSLASH + BACKSLASH).join('/').split(BACKSLASH).join('/'),
      )
      // rustc's own VIRTUAL source paths, which appear in notes that point
      // into the standard library:
      //
      //   /rustc/<40-hex>/library/core\src\ops\arith.rs:98:8
      //
      // The `/rustc/<hash>/` prefix is baked into the compiler and is the same
      // everywhere for a given release, so it is reproducible under the pin and
      // is left alone. The separators after it are NOT: they come out as
      // backslashes on Windows and forward slashes elsewhere, so the same
      // example would capture differently on two machines. Only those are
      // rewritten.
      .replace(/\/rustc\/[0-9a-f]{40}\/[^\s'"()]*/g, (path) =>
        path.split(BACKSLASH).join('/'),
      )
      // The work directory, if a message ever quotes it whole.
      .replace(/[A-Za-z]:\/[^\s'"()]*\/rust-run-[A-Za-z0-9]+\/?/g, '')
      // The pinned toolchain's own sysroot, quoted in linker notes and in a
      // few `note:` lines. It carries both this machine's user directory and
      // the host triple, neither of which is a fact about the example.
      .replace(/[A-Za-z]:\/[^\s'"()]*\/\.rustup\/toolchains\/[^\s'"()]*/g, '<sysroot>')
      .replace(/\/[^\s'"()]*\/\.rustup\/toolchains\/[^\s'"()]*/g, '<sysroot>')
      // The OS thread id in a panic header. Measured, not assumed: two
      // consecutive runs of one binary printed
      //   thread 'main' (5824) panicked at main.rs:7:27:
      //   thread 'main' (19852) panicked at main.rs:7:27:
      // The id is the operating system's, so it differs on every run and on
      // every machine. It is masked rather than deleted, because a reader
      // running the example DOES see a number there and should know that the
      // one they get is theirs — the same reasoning k6-run.js applies to
      // throughput rates. The thread NAME is kept: it is a fact about the
      // program and the whole point on a page about spawning threads.
      .replace(/^thread '([^']*)' \(\d+\) panicked at /gm, "thread '$1' (<tid>) panicked at ")
      // cargo's progress lines, for the pages that are actually about cargo.
      // The wall-clock figure moves on every run and the dependency count
      // moves whenever the registry does.
      .replace(/^(\s*(?:Finished|Compiling|Building|Checking|Updating|Downloaded)\b.*?)\s+in\s+[\d.]+m?s\s*$/gm, '$1 in <t>')
      .replace(/^(\s*Finished\b.*)$/gm, (line) => line.replace(/\s+in\s+[\d.]+m?s/, ' in <t>'))
      .split('\n')
      .map((line) => line.replace(/\s+$/, ''))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/\n+$/, '')
  );
}

/** Both streams, whatever the exit code. */
function step(command, args, cwd) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: TIMEOUT_MS,
    cwd,
    // NO_COLOR as well as `--color never`: the flag covers rustc, the variable
    // covers cargo and anything a cargo page shells out to.
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0', RUST_BACKTRACE: '0', CLICOLOR: '0' },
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

/**
 * Where the compile verdict is remembered between runs.
 *
 * WHY. The compile is the expensive half by a wide margin. A finished track of
 * forty pages carries a few hundred claims, which is minutes of pure
 * compilation on every build — and the same cost again every time one page is
 * re-captured.
 *
 * WHAT IS CACHED is the compiler's VERDICT: its exit code and its normalised
 * diagnostics, keyed on everything that can change them — the exact rustc
 * version, the edition, the mode, and the example's source bytes.
 *
 * WHAT IS NOT CACHED is the program's OUTPUT. Every ```rust example is
 * executed on every run — twice, in fact. Reusing a compile is what cargo
 * already does one layer down; reusing an output would void the only promise
 * this site makes. "Green CI can mean nothing ran" is the failure this
 * separation exists to prevent.
 */
const CACHE_ROOT = join(tmpdir(), 'plh-rust-cache');

/**
 * Bumped whenever this runner changes HOW it compiles.
 *
 * A cached verdict is only reusable by a runner that would have asked the
 * compiler the same question. When the codegen escalation below was added,
 * every stored `code: 0` from a metadata-only build became wrong — and a
 * stale one is invisible, because a cache hit looks exactly like a fast
 * compile. The schema is part of the key so that a change here retires the
 * old entries instead of quietly trusting them.
 */
const VERDICT_SCHEMA = 2;

function verdictKey(parts) {
  const hash = createHash('sha256');
  for (const part of parts) hash.update(String(part)).update(String.fromCharCode(0));
  return hash.digest('hex').slice(0, 32);
}

function readVerdict(file) {
  if (!existsSync(file)) return null;
  try {
    const cached = JSON.parse(readFileSync(file, 'utf8'));
    if (typeof cached.code === 'number' && typeof cached.text === 'string') return cached;
  } catch {
    // A truncated or half-written entry is simply a miss. Falling through to a
    // real compile is always correct; trusting a damaged verdict never is.
  }
  return null;
}

function writeVerdict(file, verdict) {
  try {
    mkdirSync(CACHE_ROOT, { recursive: true });
    // Written to a unique temporary name and renamed, so a concurrent run —
    // several windows build this repo at once — can never read a file that is
    // half-written. rename is atomic on both platforms this runs on.
    const pending = `${file}.${process.pid}.tmp`;
    writeFileSync(pending, JSON.stringify(verdict), 'utf8');
    renameSync(pending, file);
  } catch {
    // Caching is an optimisation. Failing to write one is not a reason to fail
    // the example.
  }
}

// ---------------------------------------------------------------------------
// explain mode
// ---------------------------------------------------------------------------

/**
 * `rustc --explain` prints MARKDOWN, and markdown cannot be nested in a
 * markdown fence.
 *
 * The explanation for most codes contains fenced code samples, and a bare
 * ``` at the start of a line inside an ```output block would close that block
 * early — the page would then ship half an explanation, with the rest leaking
 * into the prose as broken markup. The repo has already been bitten by markup
 * that is in the file and not in the DOM, so this is handled at the source.
 *
 * The transform is the smallest one that works and is stated on the page: a
 * fence line is removed and the code it wrapped is indented by four spaces,
 * which is the same thing written as an indented code block. Every character
 * of the compiler's PROSE is untouched.
 */
function flattenExplain(text) {
  const out = [];
  let inCode = false;
  for (const line of text.split('\n')) {
    if (/^```/.test(line)) {
      inCode = !inCode;
      continue;
    }
    out.push(inCode && line.trim() !== '' ? `    ${line}` : line);
  }
  return out.join('\n');
}

function explainMode(rustup, toolchain, source) {
  const lines = source
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));

  if (lines.length !== 1) {
    bail(
      'a ```rust-explain block must contain exactly one command, for example: ' +
        'rustc --explain E0382',
    );
  }
  const match = lines[0].match(/^rustc\s+--explain\s+(E\d{4})$/);
  if (!match) {
    bail(`"${lines[0]}" is not a rustc --explain command (expected: rustc --explain E0382)`);
  }

  const result = step(rustup, ['run', toolchain, 'rustc', '--explain', match[1]], ROOT);
  if (result.code !== 0) {
    bail(`rustc --explain ${match[1]} exited ${result.code}: ${result.text.trim()}`);
  }
  const explained = normalise(flattenExplain(result.text));
  if (!explained) bail(`rustc --explain ${match[1]} printed nothing`);
  process.stdout.write(`${explained}\n`);
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

const args = process.argv.slice(2);
const mode = args[0] === '--errors' ? 'errors' : args[0] === '--explain' ? 'explain' : 'run';
const target = mode === 'run' ? args[0] : args[1];

if (!target) bail('usage: node scripts/rust-run.js [--errors|--explain] <file.rs>');
if (!existsSync(target)) bail(`${target} does not exist`);

const rustup = rustupPath();
if (!rustup) {
  bail(
    'rustup could not be found. Install the pinned toolchain with: ' +
      'winget install --id Rustlang.Rustup --exact',
  );
}

const channel = pinnedChannel();
const { toolchain, version } = resolveToolchain(rustup, channel);

let source;
try {
  source = readFileSync(target, 'utf8');
} catch (error) {
  bail(`${target} could not be read: ${error.message}`);
}

if (mode === 'explain') {
  explainMode(rustup, toolchain, source);
  process.exit(0);
}

refuseNonDeterminism(source);

const filename = filenameFor(source);
const edition = editionFor(source);
const expected = expectedCodeFor(source);

if (expected && mode !== 'errors') {
  bail('// expect: only applies to a ```rust-errors block, where a diagnostic is the output');
}

// A directory of its own: rustc writes artefacts next to the source, and the
// directory verify-examples hands us is shared with other steps.
const work = mkdtempSync(join(tmpdir(), 'rust-run-'));

try {
  writeFileSync(join(work, filename), source, 'utf8');

  const binary = 'example.exe';
  // `--emit=metadata` in errors mode: every diagnostic this track teaches —
  // the borrow checker, the type checker, lifetimes — is produced before code
  // generation, so there is no reason to pay for codegen or to need a linker
  // just to be told the program is rejected. An error that only appears at
  // codegen time would show up here as a clean compile, which this mode
  // already refuses, so the author is told rather than misled.
  const compileArgs =
    mode === 'errors'
      ? ['--edition', edition, '--color', 'never', '--emit=metadata', filename]
      : ['--edition', edition, '--color', 'never', '-o', binary, filename];

  const cacheFile = join(CACHE_ROOT, `${verdictKey([VERDICT_SCHEMA, version, edition, mode, source])}.json`);
  let compiled = readVerdict(cacheFile);

  if (compiled === null) {
    const fresh = step(rustup, ['run', toolchain, 'rustc', ...compileArgs], work);
    compiled = { code: fresh.code, text: normalise(fresh.text) };

    // ESCALATE: some real compile errors only exist after code generation, and
    // `--emit=metadata` stops before it. The measured case is
    // `arithmetic_overflow`, a deny-by-default MIR lint:
    //
    //     let small: u8 = 250;
    //     let bigger = small + 10;   // error: this arithmetic operation will overflow
    //
    // which a metadata-only build accepts silently. Without this, such an
    // example reaches the "compiled cleanly, so it proves nothing" bail and
    // the author is told to move a genuinely-rejected example into a ```rust
    // block, where it would then fail for the opposite reason. Const-eval
    // panics behave the same way.
    //
    // So a clean metadata build in errors mode is not yet a verdict: redo it
    // with codegen and let THAT decide. Only paid when the fast path says the
    // example compiles, which on this track is the uncommon case.
    if (mode === 'errors' && compiled.code === 0) {
      const full = step(
        rustup,
        ['run', toolchain, 'rustc', '--edition', edition, '--color', 'never', '-o', binary, filename],
        work,
      );
      compiled = { code: full.code, text: normalise(full.text) };
    }

    writeVerdict(cacheFile, compiled);
  }

  if (mode === 'errors') {
    // The page claims this example is REJECTED. If rustc accepted it, the page
    // demonstrates nothing and must fail — loudly, and in a form that cannot
    // match a plausible expected-output block.
    if (compiled.code === 0) {
      bail(
        'this ```rust-errors example compiled cleanly. It was supposed to be rejected, ' +
          'so it demonstrates nothing. Fix the example, or move it to a ```rust block.',
      );
    }
    if (!compiled.text) bail(`rustc exited ${compiled.code} but printed no diagnostics`);
    if (expected && !compiled.text.includes(`error[${expected}]`)) {
      const got = compiled.text.match(/error\[(E\d{4})\]/g);
      bail(
        `this example was supposed to trigger ${expected} and triggered ` +
          `${got ? got.join(', ') : 'no numbered error at all'}. A page that teaches one ` +
          'error code while printing another is worse than no page.',
      );
    }
    process.stdout.write(`${compiled.text}\n`);
    process.exit(0);
  }

  // Run mode. The page claims this example WORKS; a compile error means it
  // does not, and no output it happens to print afterwards is worth capturing.
  if (compiled.code !== 0) {
    bail(
      'this ```rust example does not compile. Diagnostics:\n' +
        `${compiled.text}\n` +
        'Fix the example, or move it to a ```rust-errors block, where the diagnostic ' +
        'IS the output.',
    );
  }

  // Warnings are KEPT. rustc warns by default about unused variables, unused
  // results and dead code, and a warning on a page claiming working code is
  // either a defect in the example or the point of the lesson — both of which
  // the reader should see, in the compiler's own words. Suppressing them would
  // hide the first case completely.
  let out = compiled.text;

  // On a cached verdict the compile never happened, so the binary is not there.
  if (!existsSync(join(work, binary))) {
    const again = step(rustup, ['run', toolchain, 'rustc', ...compileArgs], work);
    if (again.code !== 0) bail(`the cached compile succeeded but a fresh one failed:\n${normalise(again.text)}`);
  }

  const first = step(join(work, binary), [], work);
  // Run it a second time and require the same answer. See DETERMINISM in the
  // header: HashMap order, thread interleaving and the clock all produce an
  // example that passes once and fails forever afterwards.
  const second = step(join(work, binary), [], work);

  // Compared AFTER normalising, not before. The masks above exist precisely
  // because some of what a program prints is not reproducible and is not a
  // claim either — the OS thread id in a panic header being the measured case.
  // Comparing raw text would reject every panicking example on the track for
  // differing in the one field that has already been masked out of the page.
  if (normalise(first.text) !== normalise(second.text) || first.code !== second.code) {
    bail(
      'this example printed something different on two consecutive runs, so its output ' +
        'cannot be asserted. The usual causes, in order: iterating a HashMap or HashSet ' +
        '(the order is randomised per process on purpose — use BTreeMap, or collect and ' +
        'sort), threads whose interleaving is not forced with a channel or a join, and ' +
        'anything reading the clock.\n' +
        `first run:\n${normalise(first.text)}\n` +
        `second run:\n${normalise(second.text)}`,
    );
  }

  // The runner's own statement about how the process ended, bracketed so it
  // cannot read as something the example printed. This is what makes "the
  // panic reaches the terminal" a checkable claim rather than output that
  // merely stops. A failed COMPILE gets no such line: rustc has already said
  // `error:` in the words the reader will see in their own terminal.
  let ran = first.text;
  if (first.code !== 0) {
    ran += `${ran.endsWith('\n') || ran === '' ? '' : '\n'}[exit status ${first.code}]\n`;
  }

  // A BLANK LINE between the compiler's words and the program's.
  //
  // They are two different voices and a page shows them in one block, so
  // without a separator the reader cannot tell where one ends. Concatenating
  // them directly produced, verbatim:
  //
  //     warning: 2 warnings emitted1
  //
  // — rustc's closing line with the program's printed `1` welded onto it,
  // because the warnings have been through normalise(), which strips the
  // trailing newline rustc wrote. Joining explicitly rather than relying on
  // whatever newline survived is the fix.
  const parts = [out, ran].filter((part) => part !== '');
  process.stdout.write(`${normalise(parts.join('\n\n'))}\n`);
} catch (error) {
  bail(error && error.message ? error.message : String(error));
} finally {
  rmSync(work, { recursive: true, force: true });
}
