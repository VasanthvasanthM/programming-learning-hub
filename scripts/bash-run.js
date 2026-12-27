/**
 * Run one shell example with bash and print what it produced, including its
 * exit code.
 *
 * Called by scripts/verify-examples.js, so a ```shell block followed by an
 * ```output block is a CLAIM, checked on every build exactly like Python, Go,
 * Git, Helm, Terraform and kubectl examples.
 *
 * ## What this is for, and the line it must not cross
 *
 * The Linux block used to simulate shell behaviour in Python -- the
 * `set -e` lesson modelled a five-step backup with a list of booleans. Bash is
 * installed here, so that example can simply be RUN, and `set -e` is exactly
 * the kind of thing a reader disbelieves until they see the exit code.
 *
 * The bash on this machine is MSYS2's, on Windows. For the shell LANGUAGE --
 * variables, quoting, conditionals, loops, functions, arrays, parameter
 * expansion, exit codes, `set -euo pipefail`, traps, here-docs, pipelines --
 * it is the same bash and produces the same bytes as on Linux.
 *
 * It is NOT Linux for anything touching the system, and those examples must
 * stay in ```bash blocks with no output fence:
 *
 *   /proc and /sys            do not exist
 *   ps, top, free, uname      report Windows or MSYS, not Linux
 *   chmod and ls -l modes     Windows ACLs do not map onto rwx bits
 *   systemctl, journalctl     absent
 *   signals beyond TERM/INT   not delivered the same way
 *   anything needing network  there is none here
 *
 * A page that shows `ls -l` output captured from this runner would be claiming
 * Linux behaviour it has not got, so the fence is reserved for pure-shell
 * examples. When in doubt the test is: would this produce identical bytes on a
 * Linux box? If not, it does not get an output fence.
 *
 * ## Why the output is byte-stable
 *
 * A shell script is deterministic unless it asks for something that is not.
 * Nothing is masked here. What the examples must avoid is obvious and is the
 * author's responsibility: `date`, `$RANDOM`, `$$`, `hostname`, `whoami`,
 * `mktemp` names, and any command whose output includes a timestamp.
 *
 * Three things are pinned so the shell cannot inherit the author's own setup:
 *
 *   --noprofile --norc   no ~/.bashrc, no aliases, no PS1 surprises
 *   LC_ALL / LANG        sorting and number formatting are locale-dependent,
 *                        and `sort` in particular changes order between them
 *   TZ                   so a date, if one ever appears, is at least fixed
 *
 * ## The exit code is part of the output
 *
 * This is the whole point of the `set -e` example, so the runner ALWAYS appends
 *
 *   $ echo $?
 *   <code>
 *
 * including when the code is 0. A page claiming "the exit code is 0 even though
 * it failed" has to show that 0, and appending only on failure would hide
 * exactly the half that surprises people.
 *
 * Those two lines are SYNTHESISED rather than captured -- they are the only
 * thing here that bash did not print -- which is recorded in this header
 * because an undocumented emulation is how a runner starts quietly lying about
 * what it ran.
 *
 * ## Errors are output, not harness failures
 *
 * A script that fails is usually the subject. A non-zero exit is part of the
 * transcript and exits 0 here; the mismatch check, not the exit code, decides
 * whether the page is right.
 *
 * Anything that is genuinely this script's own fault prints a single-line
 * `Error: ...` to stderr. It must never print a stack trace: a Node trace
 * captured into a page's ```output block verifies green forever afterwards,
 * because the checker sees a code block and not a crash.
 *
 * ## Registration -- two shared files still need an entry
 *
 * Neither is edited from here: both are shared with other sessions working in
 * the same tree.
 *
 * 1. scripts/verify-examples.js, in RUNNERS:
 *
 *      shell: {
 *        file: 'example.sh',
 *        command: process.execPath,
 *        args: (path) => [resolve('scripts/bash-run.js'), path],
 *        env: {},
 *      },
 *
 *    The fence is `shell` and not `bash`, deliberately: this track already has
 *    hundreds of ```bash blocks that are transcripts and must NOT be executed.
 *    Giving the runnable ones their own name means registering this runner
 *    cannot retroactively turn a transcript into a claim.
 *
 * 2. scripts/render.js, so the block is highlighted as the shell it is:
 *
 *      const GRAMMAR_ALIAS = { ..., shell: 'bash' };
 */

import { spawnSync } from 'node:child_process';
import {
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASH_CANDIDATES = [
  process.env.BASH_BIN,
  'bash',
  'C:/Program Files/Git/bin/bash.exe',
  'C:/msys64/usr/bin/bash.exe',
  '/bin/bash',
  '/usr/bin/bash',
];

function bashPath() {
  for (const candidate of BASH_CANDIDATES) {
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

/** The path the transcript claims to be running in, whatever the real one is. */
const HOME_LABEL = '/home/ada';

function main() {
  const source = process.argv[2];
  if (!source) {
    console.error('usage: node scripts/bash-run.js <example.sh>');
    process.exit(2);
  }

  const bash = bashPath();
  if (!bash) {
    console.error(
      'Error: bash is not installed, so shell examples cannot be verified.\n' +
        '  Install Git for Windows or MSYS2, or set BASH_BIN to the binary.',
    );
    process.exit(3);
  }

  const home = mkdtempSync(join(tmpdir(), 'plh-bash-'));
  const root = join(home, 'work');
  mkdirSync(root, { recursive: true });

  const script = join(root, 'example.sh');
  writeFileSync(script, readFileSync(source, 'utf8').replace(/\r\n/g, '\n'), 'utf8');

  /**
   * Both streams go to ONE file descriptor, so the transcript carries the order
   * a terminal would show.
   *
   * Captured as separate pipes and concatenated, a shell error lands at the END
   * of the output instead of where it happened. The `set -e` example is exactly
   * where that shows: `cd: no such file` appeared after step 5 rather than
   * after step 1, which inverts the lesson. git-run.js hit the same thing with
   * `git pull`.
   */
  const capture = join(home, 'capture');
  const fd = openSync(capture, 'w');
  let result;
  try {
    result = spawnSync(bash, ['--noprofile', '--norc', 'example.sh'], {
      cwd: root,
      env: {
        ...process.env,
        HOME: home,
        LC_ALL: 'C',
        LANG: 'C',
        TZ: 'UTC',
        PS1: '',
      },
      stdio: ['ignore', fd, fd],
    });
  } finally {
    closeSync(fd);
  }

  if (result.error) {
    console.error(`Error: bash could not start: ${result.error.message}`);
    process.exit(1);
  }

  const BACKSLASH = String.fromCharCode(92);
  const label = (text) => {
    let out = text;
    for (const spelling of [root, root.split(BACKSLASH).join('/'), home]) {
      if (spelling) out = out.split(spelling).join(HOME_LABEL);
    }
    return out;
  };

  const clean = (text) =>
    label(text || '')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line) => line.replace(/\s+$/, ''))
      .join('\n');

  let out = clean(readFileSync(capture, 'utf8')).replace(/\n+$/, '');

  /**
   * ALWAYS append the exit code, not only when it is non-zero.
   *
   * The `set -e` lesson's claim is that a failed script reports SUCCESS, and
   * `0` is the number that proves it. Appending only on failure would show the
   * `1` and hide the `0`, which is the half that surprises people.
   *
   * See the header: these two lines are synthesised, not captured.
   */
  out += `\n$ echo $?\n${result.status}`;

  rmSync(home, { recursive: true, force: true });
  process.stdout.write(`${out}\n`);
}

try {
  main();
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exit(1);
}
