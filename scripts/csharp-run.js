/**
 * Compile and run one C# example without ever invoking MSBuild.
 *
 * Called by scripts/verify-examples.js, so a ```csharp block followed by an
 * ```output block is a CLAIM, checked on every build exactly like Python,
 * JavaScript, SQL, Go and k6 examples.
 *
 * ## Why this file is the complicated one
 *
 * .NET SDK 9 has no single-file execution: there is no `dotnet run Program.cs`.
 * The obvious route is `dotnet new console` per example, and it is unusable —
 * scaffolding plus restore plus an MSBuild evaluation is seconds each, and a
 * finished track carries roughly 500 claims (Python carries 511). That is a
 * verify run measured in tens of minutes, and a verify run nobody waits for is
 * a verify run nobody uses. At that point the site's one real promise becomes
 * theatre.
 *
 * So this bypasses the SDK's build system entirely and drives Roslyn directly:
 *
 *   1. `csc.dll` from the installed SDK compiles the example to a .dll.
 *   2. A hand-written `.runtimeconfig.json` makes that .dll executable.
 *   3. `dotnet exec` runs it.
 *
 * Three things keep that fast:
 *
 *   - **`/shared`** runs the compilation through Roslyn's compiler server,
 *     which stays resident across all ~500 invocations of a run. The first
 *     compile pays the server's startup; the rest do not.
 *   - **A response file** carries the ~160 reference assemblies. Passing them
 *     as arguments would approach the Windows command-line limit, and a
 *     truncated reference list fails as a baffling type-resolution error.
 *   - **A compile cache** keyed on the example's exact source bytes plus the
 *     compiler version. A cache hit skips compilation and executes the .dll
 *     those bytes produced.
 *
 * What is NOT cached is the OUTPUT. Every example is executed on every run and
 * compared byte-for-byte. Reusing a compiled artefact is what MSBuild's
 * incremental build already does one layer down; reusing an output would void
 * the only promise this site makes. The compiler version in the key means an
 * SDK upgrade invalidates every entry, rather than leaving the build quietly
 * attesting to a compiler that is no longer installed.
 *
 * ## Two deliberate differences from `dotnet run`, both documented on purpose
 *
 * 1. **Implicit usings are reproduced, not inherited.** `dotnet new console`
 *    enables `ImplicitUsings`, so a reader's fresh project already has
 *    `global using System;` and six more. Driving csc directly gets none of
 *    them, and without this every page would have to open with `using System;`
 *    — which is not what anyone writes in a .NET 9 console project. So the
 *    same global using directives the SDK injects are injected here, from the
 *    documented console set. The code on the page is therefore exactly what a
 *    reader can paste into `dotnet new console` and run.
 *
 * 2. **Diagnostics carry no project suffix.** MSBuild appends the .csproj path
 *    to every diagnostic: `Program.cs(4,13): error CS0103: ... [C:\x\x.csproj]`.
 *    Driving csc directly produces the same message without that bracket. The
 *    message, code and position — the parts a reader searches for and acts on —
 *    are identical; only a machine-specific path is absent. Pages quote the
 *    form printed here.
 *
 * Neither is hidden, because an undocumented divergence is how a runner starts
 * quietly lying about what it ran.
 *
 * ## One thing this runner cannot enforce
 *
 * .NET takes its number and date formatting from the ambient OS culture, and
 * there is no environment switch that pins it without entering globalization
 * invariant mode, which would break the lessons that are *about* culture. So
 * an example whose printed output depends on the ambient culture would pass
 * here and fail on a machine in another locale — the same class of defect as a
 * CSP hash that depended on the checkout's line endings.
 *
 * The rule, which review enforces and this runner cannot: any example that
 * formats or parses a number or a date passes `CultureInfo.InvariantCulture`
 * explicitly, in the visible code. That is also the correct practice to teach,
 * so the constraint costs the pages nothing.
 *
 * ## Errors are output, not harness failures
 *
 * A compiler diagnostic is the entire point of a C# error page: CS0103, CS1061
 * and CS0029 are among the most searched C# messages there are. So a failed
 * compilation prints the diagnostics as the example's output and exits 0 — the
 * mismatch check, not the exit code, decides whether the page is right. The
 * same goes for an unhandled exception.
 *
 * Anything that is genuinely this script's own fault prints a single-line
 * `Error: ...` to stderr. It must never print a stack trace: a Node trace
 * captured into a page's ```output block verifies green forever afterwards,
 * because the checker sees a code block and not a crash. That has happened in
 * this repo before (commit bf7a2f0).
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

/**
 * Where the dotnet host lives. winget installs it outside a non-login PATH.
 *
 * Absolute paths come BEFORE the bare command on purpose. Probing `dotnet
 * --version` to see whether it is on PATH costs ~0.27s, and that is paid on
 * every one of ~500 examples; an existsSync on the standard install location
 * costs nothing. The bare name stays as the fallback for unusual installs.
 */
const DOTNET_CANDIDATES = [
  process.env.DOTNET_BIN,
  'C:/Program Files/dotnet/dotnet.exe',
  'C:/Program Files (x86)/dotnet/dotnet.exe',
  join(process.env.LOCALAPPDATA || '', 'Microsoft/dotnet/dotnet.exe'),
  join(process.env.USERPROFILE || '', '.dotnet/dotnet.exe'),
  join(process.env.HOME || '', '.dotnet/dotnet'),
  '/usr/share/dotnet/dotnet',
  '/usr/local/share/dotnet/dotnet',
  '/usr/bin/dotnet',
  // Last: this one costs a process spawn to test.
  'dotnet',
];

/**
 * The global using directives `dotnet new console` injects for net9.0.
 *
 * Source: the Microsoft.NET.Sdk targets, which add these when ImplicitUsings
 * is enabled — the default in every console template since .NET 6. Reproduced
 * literally rather than approximated, because a page that compiles here and
 * not in the reader's project is worse than no page.
 */
const IMPLICIT_USINGS = [
  'global using global::System;',
  'global using global::System.Collections.Generic;',
  'global using global::System.IO;',
  'global using global::System.Linq;',
  'global using global::System.Net.Http;',
  'global using global::System.Threading;',
  'global using global::System.Threading.Tasks;',
  '',
].join('\n');

/**
 * Force the captured output to UTF-8, before the example's first line runs.
 *
 * With stdout redirected to a pipe, .NET on Windows writes through the legacy
 * console code page. Measured here with no fix: `héllo` came back as
 * `h<U+FFFD>llo`, `日本` as `??`, and an em dash was silently replaced by a
 * plain hyphen — a corruption that looks exactly like a page claiming the wrong
 * characters, and is the capture's fault rather than the page's.
 *
 * verify-examples.js already does this for Python with PYTHONIOENCODING, for
 * the same reason and in the same words. .NET has no equivalent environment
 * variable, so the setting is applied by a module initializer, which the
 * runtime runs before Main.
 *
 * It lives in the generated file rather than in the example, so the code on the
 * page stays exactly what a reader pastes into `dotnet new console`. A reader
 * in any UTF-8 terminal — which is every modern one — sees what this captures.
 */
const OUTPUT_ENCODING = [
  '',
  'namespace PlhHarness',
  '{',
  '    internal static class ConsoleEncoding',
  '    {',
  '        [System.Runtime.CompilerServices.ModuleInitializer]',
  '        internal static void Init()',
  '        {',
  '            try',
  '            {',
  '                System.Console.OutputEncoding = new System.Text.UTF8Encoding(false);',
  '            }',
  '            catch (System.Exception)',
  '            {',
  '                // A console that refuses the change is not worth failing over.',
  '            }',
  '        }',
  '    }',
  '}',
  '',
].join('\n');

const CACHE_ROOT = join(tmpdir(), 'plh-csharp-cache');

/**
 * The path the PDB records, instead of the real build directory.
 *
 * C# bakes the source file's absolute path into the debug information, and a
 * stack trace prints it. Because the compile is cached and every verify run
 * gets a fresh temporary directory, a cache HIT replayed the path of the
 * directory that built it -- producing
 * `in C:\Users\...\verify-AwRK7dProgram.cs:line 3` on a page that says
 * `Program.cs`. This is exactly the defect `-trimpath` fixes for the Go runner.
 *
 * `/pathmap` rewrites recorded paths at compile time, so every build records
 * this constant whichever directory it ran in, and the captured output is the
 * same on any machine.
 */
const PATHMAP_ROOT = '/plh/';

function dotnetPath() {
  for (const candidate of DOTNET_CANDIDATES) {
    if (!candidate) continue;
    if (candidate.includes('/') || candidate.includes('\\')) {
      if (existsSync(candidate)) return candidate;
      continue;
    }
    const probe = spawnSync(candidate, ['--version'], { encoding: 'utf8' });
    if (probe.status === 0) return candidate;
  }
  return null;
}

/** Sort 9.0.321-style versions newest first, numerically per component. */
function newestFirst(names) {
  return names
    .map((name) => ({ name, parts: name.split(/[.-]/).map((p) => Number(p) || 0) }))
    .sort((a, b) => {
      for (let i = 0; i < Math.max(a.parts.length, b.parts.length); i += 1) {
        const diff = (b.parts[i] || 0) - (a.parts[i] || 0);
        if (diff) return diff;
      }
      return 0;
    })
    .map((entry) => entry.name);
}

function listDir(path) {
  try {
    return readdirSync(path);
  } catch {
    return [];
  }
}

/**
 * Locate csc.dll and the reference assemblies for the newest installed SDK.
 *
 * Both are found by walking the dotnet root rather than by hard-coding a
 * version: pinning 9.0.321 here would silently stop working on the next
 * servicing update, and the symptom would be a missing file rather than a
 * sentence explaining it.
 */
/**
 * The dotnet installation root.
 *
 * NOT dirname(dotnet): the host is frequently found as the bare command `dotnet`
 * on PATH, and dirname of that is ".", which sent the first run of this script
 * looking for `./sdk/*​/Roslyn/bincore`. Ask the CLI instead — `--list-sdks`
 * prints `9.0.321 [C:\Program Files\dotnet\sdk]`, and the bracketed path is
 * authoritative wherever the SDK was installed.
 */
function dotnetRoot(dotnet, env) {
  const listed = spawnSync(dotnet, ['--list-sdks'], { encoding: 'utf8', env });
  const match = /\[(.+)\]\s*$/m.exec(listed.stdout || '');
  if (match) return dirname(match[1].trim());

  // Fall back to the directory the binary sits in, which is right whenever the
  // candidate list matched an absolute path.
  const guess = dirname(dotnet);
  return guess === '.' ? '' : guess;
}

/**
 * Resolve csc, the reference pack and the runtime, and REMEMBER the answer.
 *
 * Walking the SDK layout means a `--list-sdks` spawn plus several directory
 * reads, measured at ~0.3s. Paid once that is nothing; paid on each of ~500
 * examples it is two and a half minutes of pure path-finding.
 *
 * So the result is cached in the compile cache directory, keyed on the dotnet
 * binary's path and modification time — which changes when the SDK is updated
 * or replaced, so an upgrade re-resolves rather than reusing stale paths.
 */
function resolveToolchain(dotnet, env) {
  let stamp = '';
  try {
    stamp = String(statSync(dotnet).mtimeMs);
  } catch {
    stamp = 'unknown';
  }
  const key = createHash('sha256').update(`${dotnet}|${stamp}`).digest('hex').slice(0, 16);
  const memo = join(CACHE_ROOT, `toolchain-${key}.json`);

  if (existsSync(memo)) {
    try {
      const cached = JSON.parse(readFileSync(memo, 'utf8'));
      // Confirm the files are still there; an SDK removed by hand must not
      // leave this script pointing at paths that no longer exist.
      if (cached.csc && existsSync(cached.csc.path) && existsSync(cached.refs.dir)) return cached;
    } catch {
      // A corrupt memo is a cache miss, not a failure.
    }
  }

  const resolved = toolchain(dotnet, env);
  if (resolved.csc && resolved.refs && resolved.runtime) {
    mkdirSync(CACHE_ROOT, { recursive: true });
    writeFileSync(memo, JSON.stringify(resolved), 'utf8');
  }
  return resolved;
}

function toolchain(dotnet, env) {
  const root = dotnetRoot(dotnet, env);

  let csc = null;
  for (const sdk of newestFirst(listDir(join(root, 'sdk')))) {
    const candidate = join(root, 'sdk', sdk, 'Roslyn/bincore/csc.dll');
    if (existsSync(candidate)) {
      csc = { path: candidate, sdk };
      break;
    }
  }

  let refs = null;
  const refPack = join(root, 'packs/Microsoft.NETCore.App.Ref');
  for (const version of newestFirst(listDir(refPack))) {
    for (const tfm of newestFirst(listDir(join(refPack, version, 'ref')))) {
      const dir = join(refPack, version, 'ref', tfm);
      const dlls = listDir(dir).filter((name) => name.endsWith('.dll'));
      if (dlls.length) {
        refs = { dir, dlls, version, tfm };
        break;
      }
    }
    if (refs) break;
  }

  // The runtime that will execute the compiled assembly, which is not
  // necessarily the same version as the reference pack.
  const runtimes = newestFirst(listDir(join(root, 'shared/Microsoft.NETCore.App')));

  return { csc, refs, runtime: runtimes[0] || null };
}

/**
 * Make the output independent of the machine that produced it.
 *
 * .NET stack traces name the source file by the absolute path the compiler was
 * given. A page can only honestly name the file the reader would have written.
 */
function normalise(text, dir) {
  const BACKSLASH = String.fromCharCode(92);

  let out = text;

  // THREE spellings, not two. The directory arrives from verify-examples.js
  // with whatever separators the caller used, while the PDB records the path
  // the compiler canonicalised — on Windows, all backslashes. Stripping only
  // the given and all-forward spellings left `...Temp\cs-probeProgram.cs`,
  // because the separator matched and the directory name did not.
  const spellings = [
    dir,
    dir.split(BACKSLASH).join('/'),
    dir.split('/').join(BACKSLASH),
  ];
  for (const spelling of spellings) {
    if (spelling) out = out.split(spelling).join('');
  }

  return (
    out
      // /pathmap rewrote the build directory to PATHMAP_ROOT, and csc drops
      // its trailing separator — so the recorded path arrives as
      // `/plhProgram.cs` rather than `/plh/Program.cs`. Collapse both.
      .split(PATHMAP_ROOT.replace(/\/$/, '') + '/Program.cs')
      .join('Program.cs')
      .split(PATHMAP_ROOT.replace(/\/$/, '') + 'Program.cs')
      .join('Program.cs')
      // What is left of the stripped path is a leading separator. The second
      // rule is a backstop for any absolute prefix the three spellings above
      // did not match — a drive letter in different case, say. Captured output
      // only ever names Program.cs as the temporary file, so collapsing any
      // path in front of it is safe here.
      // ORDER MATTERS. The greedy rule must run FIRST. Collapsing the
      // separator before it leaves `...\run_probeProgram.cs`, which the greedy
      // rule can then no longer match, because the separator it anchors on is
      // gone. A cached assembly carries the build directory of whichever run
      // compiled it, so this is the rule that keeps a stack trace stable when
      // the same source is later built from somewhere else.
      .replace(/\S*[\\/]Program\.cs/g, 'Program.cs')
      .replace(/[\\/]+Program\.cs/g, 'Program.cs')
      // Addresses, should a dump ever carry one.
      .replace(/0x[0-9a-fA-F]{6,}/g, '0x...')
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
    console.error('usage: node scripts/csharp-run.js <file.cs>');
    process.exit(2);
  }

  const dotnet = dotnetPath();
  if (!dotnet) {
    // Loud, never skipped. A missing toolchain that quietly produced no output
    // would let an unverified example pass as verified, which is the single
    // failure this whole pipeline exists to prevent.
    console.error(
      'Error: the .NET SDK is not installed, so C# examples cannot be verified.\n' +
        '  winget install --id Microsoft.DotNet.SDK.9 --exact\n' +
        '  or set DOTNET_BIN to the dotnet host.',
    );
    process.exit(3);
  }

  const env = {
    ...process.env,
    // The SDK's first run prints a welcome banner and may generate a
    // development certificate. Either landing in the first example's captured
    // output is how a runner poisons a page for good.
    DOTNET_NOLOGO: '1',
    DOTNET_CLI_TELEMETRY_OPTOUT: '1',
    DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1',
    DOTNET_GENERATE_ASPNET_CERTIFICATE: 'false',
    // Compiler diagnostics are localised. On a German Windows, CS0103 is
    // emitted in German, and every C# error page would then fail on that
    // machine for a reason that is not the page's fault — build output must
    // not depend on the machine that produced it.
    DOTNET_CLI_UI_LANGUAGE: 'en',
  };

  const { csc, refs, runtime } = resolveToolchain(dotnet, env);
  if (!csc) {
    console.error(`Error: no Roslyn compiler found under the SDK at ${dotnet}.`);
    process.exit(3);
  }
  if (!refs) {
    console.error(
      `Error: no reference assemblies found under packs/Microsoft.NETCore.App.Ref.`,
    );
    process.exit(3);
  }
  if (!runtime) {
    console.error('Error: no shared runtime found under shared/Microsoft.NETCore.App.');
    process.exit(3);
  }

  const code = readFileSync(source, 'utf8');
  const dir = dirname(source);

  // The reader's file is Program.cs, and the PDB records whatever we compile,
  // so compile under that name rather than rewriting the name afterwards.
  const target = join(dir, 'Program.cs');
  if (basename(source) !== 'Program.cs') writeFileSync(target, code, 'utf8');

  const usings = join(dir, 'ImplicitUsings.g.cs');
  writeFileSync(usings, IMPLICIT_USINGS + OUTPUT_ENCODING, 'utf8');

  mkdirSync(CACHE_ROOT, { recursive: true });

  const key = createHash('sha256')
    .update(`${csc.sdk}|${refs.version}|${refs.tfm}|${runtime}|pathmap=${PATHMAP_ROOT}`)
    .update(String.fromCharCode(0))
    .update(IMPLICIT_USINGS + OUTPUT_ENCODING)
    .update(String.fromCharCode(0))
    .update(code)
    .digest('hex')
    .slice(0, 32);

  const assembly = join(CACHE_ROOT, `${key}.dll`);
  const config = join(CACHE_ROOT, `${key}.runtimeconfig.json`);

  if (!existsSync(assembly) || !existsSync(config)) {
    // `dotnet exec x.dll` needs a runtimeconfig naming the framework to load.
    // This is the file the SDK would have generated from the .csproj.
    writeFileSync(
      config,
      `${JSON.stringify(
        {
          runtimeOptions: {
            tfm: refs.tfm,
            framework: { name: 'Microsoft.NETCore.App', version: runtime },
          },
        },
        null,
        2,
      )}\n`,
      'utf8',
    );

    // A response file rather than arguments: ~160 references would approach
    // the Windows command-line limit, and a truncated list fails as a
    // type-resolution error that names nothing useful.
    const response = join(dir, 'csc.rsp');
    writeFileSync(
      response,
      [
        '/nologo',
        '/target:exe',
        `/out:"${assembly}"`,
        // A portable PDB is what puts `in Program.cs:line 7` into a stack
        // trace. Without it an exception page can show the exception and not
        // the line that threw, which is most of what makes those pages useful.
        '/debug:portable',
        // Match `dotnet new console` on .NET 9, so a page's code behaves the
        // same pasted into a fresh project. Nullable warnings in particular
        // are the subject of their own error page.
        '/nullable:enable',
        '/optimize-',
        '/warnaserror-',
        '/utf8output',
        // See PATHMAP_ROOT: makes the recorded source path independent of the
        // directory this compile happened to run in.
        `/pathmap:"${dir}=${PATHMAP_ROOT}"`,
        ...refs.dlls.map((name) => `/reference:"${join(refs.dir, name)}"`),
        `"${usings}"`,
        `"${target}"`,
      ].join('\n'),
      'utf8',
    );

    const build = spawnSync(
      dotnet,
      // /shared keeps Roslyn's compiler server resident across the whole
      // verify run. It is the single largest difference between a C# verify
      // that takes two minutes and one that takes twenty.
      ['exec', csc.path, '/shared', `@${response}`],
      { encoding: 'utf8', cwd: dir, env, timeout: 120_000 },
    );

    if (build.error) {
      console.error(`Error: the C# compiler could not start: ${build.error.message}`);
      process.exit(1);
    }

    // A diagnostic IS the output for an error page. Print it and exit 0; the
    // comparison decides whether the page was right.
    if (build.status !== 0) {
      const diagnostics = `${build.stdout || ''}${build.stderr || ''}`;
      process.stdout.write(`${normalise(diagnostics, dir)}\n`);
      return;
    }

    // Warnings on a successful compile are output too: CS8602 and CS4014 are
    // each their own page, and both compile.
    const warnings = normalise(`${build.stdout || ''}${build.stderr || ''}`, dir);
    if (warnings) writeFileSync(join(CACHE_ROOT, `${key}.warnings.txt`), warnings, 'utf8');
  }

  const warningsFile = join(CACHE_ROOT, `${key}.warnings.txt`);
  const warnings = existsSync(warningsFile) ? readFileSync(warningsFile, 'utf8') : '';

  const run = spawnSync(dotnet, ['exec', assembly], {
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

  const output = `${run.stdout || ''}${run.stderr || ''}`;
  const combined = [warnings, normalise(output, dir)].filter(Boolean).join('\n');
  process.stdout.write(`${combined}\n`);
}

try {
  main();
} catch (error) {
  // Single line, to stderr, never a stack trace. See the header.
  console.error(`Error: ${error.message}`);
  process.exit(1);
}
