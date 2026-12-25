/**
 * Run one Git example in a throwaway repository and print the session it
 * produced.
 *
 * Called by scripts/verify-examples.js, so a ```git block followed by an
 * ```output block is a CLAIM, checked on every build exactly like Python, Go
 * and SQL examples.
 *
 * ## Why the DevOps track needed this
 *
 * Every page on this track used to carry a Python program that *simulated* the
 * tool it was teaching. A reader on a Git page wants Git's own output, so the
 * simulations are gone. That removed the only verified example on the track,
 * which is a real loss — the "code tested" badge is the one promise this site
 * makes — so the tools that can genuinely run offline now produce the output
 * themselves. Git is the easiest of them: a repository is a directory, and a
 * fresh one costs nothing.
 *
 * ## Why the output is byte-stable
 *
 * A commit's name is a hash of its contents, and "contents" includes the
 * author, the committer and both timestamps. Left to itself Git stamps the
 * current time, so the same commands would print a different commit name on
 * every run and no page could ever quote one.
 *
 * So the identity and both clocks are PINNED, and the hashes that come out are
 * then a property of the example rather than of the machine. That is not a
 * trick to make a check pass: it is the subject of the Git pages, and a reader
 * can reproduce it by exporting the same two variables.
 *
 * Pinned on top of that, and each for its own reason:
 *
 *   GIT_CONFIG_GLOBAL / _SYSTEM / NOSYSTEM  the author's own ~/.gitconfig must
 *       not reach the example. A local `init.defaultBranch=master`, an alias,
 *       or `core.autocrlf=true` would otherwise change the output on one
 *       machine and nowhere else — the same class of defect as a CSP hash that
 *       depends on the checkout's line endings.
 *   core.autocrlf=false  a CRLF checkout changes the blob, which changes the
 *       tree, which changes every commit name downstream.
 *   init.defaultBranch=main  the pages say `main`.
 *   color.ui=false, GIT_PAGER  Git already behaves when stdout is not a tty;
 *       saying so explicitly costs nothing and removes a dependency on that.
 *
 * Advice hints are deliberately NOT suppressed. "hint: If you are sure you
 * want to delete it" is exactly what the reader will see, and a page that hides
 * it is teaching a cleaner Git than the one that exists.
 *
 * ## The interpreter, and why it is not a shell
 *
 * The examples need a handful of non-Git commands to set a scene: make a
 * directory, write a file, list one. Handing those to a shell would mean
 * `bash` on Windows (Git ships one) and `sh` elsewhere, and their `ls`, their
 * quoting and their printf are not the same program. So this file implements
 * the six commands the track actually uses and refuses everything else, which
 * also means a page can never quietly grow a dependency on the host.
 *
 *   cd <dir>              mkdir [-p] <dir>      ls
 *   cat <file>            rm <file>             printf '<fmt>' [>|>>] <file>
 *   git <args>...
 *
 * `&&` chains are honoured because `mkdir shop-site && cd shop-site` is how
 * anyone would really type it. Nothing else of shell syntax is.
 *
 * ## Errors are output, not harness failures
 *
 * `git branch -d` refusing to delete unmerged work, and `git switch` refusing
 * to clobber a change, are the most useful things Git prints. A non-zero exit
 * from git is therefore part of the transcript and exits 0 here; the mismatch
 * check decides whether the page is right.
 *
 * Anything that is genuinely this script's own fault prints a single-line
 * `Error: ...` to stderr. It must never print a stack trace: a Node trace
 * captured into a page's ```output block verifies green forever afterwards,
 * because the checker sees a code block and not a crash.
 *
 * ## Registration — two shared files still need an entry
 *
 * Neither is edited from here: both are shared with other sessions working in
 * the same tree. Until they land, the ```git examples are correct and
 * unverified by the harness, and they render without highlighting.
 *
 * 1. scripts/verify-examples.js, in RUNNERS:
 *
 *      git: {
 *        file: 'session.sh',
 *        command: process.execPath,
 *        args: (path) => [resolve('scripts/git-run.js'), path],
 *        env: {},
 *        // The harness default of 15s is not enough for the pull-request
 *        // examples, and that is the WORK, not this runner's overhead:
 *        // thirteen trivial `git --version` calls through this script take
 *        // 2.5s total, while one `git clone` plus a `git push` to a local
 *        // bare repository costs seconds each on Windows. Measured on the
 *        // authoring machine: the four sessions on pull-request-flow.md take
 *        // 16.5s, 23.7s, 23.7s and 28.5s; every other Git page is under 3s.
 *        // 60s leaves headroom on a slower disk without hiding a hang.
 *        timeout: 60_000,
 *      },
 *
 * 2. scripts/render.js. highlight.js has no `git` grammar, so renderFence
 *    falls through to escapeHtml and the block ships as plain text. A ```git
 *    block IS a shell session, which is the case GRAMMAR_ALIAS already exists
 *    for:
 *
 *      const GRAMMAR_ALIAS = { k6: 'javascript', 'ts-errors': 'typescript',
 *                              git: 'bash' };
 *
 *    No LANG_LABEL entry is needed: the fallback is the fence name, and `git`
 *    in lower case is already the house spelling for a command, as `bash` is.
 */

import { spawnSync } from 'node:child_process';
import {
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve } from 'node:path';

/**
 * Where Git lives. The PATH entry is tried first because that is the one the
 * reader has; the explicit paths are for a non-login shell on Windows, which
 * is the same trap go-run.js and k6-run.js document.
 */
const GIT_CANDIDATES = [
  process.env.GIT_BIN,
  'git',
  'C:/Program Files/Git/cmd/git.exe',
  'C:/Program Files (x86)/Git/cmd/git.exe',
  '/usr/bin/git',
  '/usr/local/bin/git',
];

function gitPath() {
  for (const candidate of GIT_CANDIDATES) {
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

/** The one timestamp every commit in every example is made at. */
const WHEN = '2026-03-01T09:00:00+0000';

/** The path the transcript claims to be running in, whatever the real one is. */
const HOME_LABEL = '/home/ada';

/** Config forced onto every git invocation. See the header. */
const CONFIG = [
  'user.name=Ada Lovelace',
  'user.email=ada@example.com',
  'init.defaultBranch=main',
  'core.autocrlf=false',
  'core.safecrlf=false',
  'color.ui=false',
  'advice.detachedHead=false',
];

/**
 * Split one command line into words, honouring single and double quotes.
 *
 * Quoting matters here: `git commit -m "Add the home page"` is four words, not
 * seven, and getting that wrong would commit with the message "Add" and still
 * exit 0.
 */
function tokenise(line) {
  const words = [];
  let word = '';
  let quote = null;
  let started = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
      else word += ch;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      started = true;
      continue;
    }
    if (ch === ' ' || ch === '\t') {
      if (started || word) words.push(word);
      word = '';
      started = false;
      continue;
    }
    word += ch;
  }
  if (started || word) words.push(word);
  if (quote) throw new Error(`unclosed ${quote} quote in: ${line}`);
  return words;
}

/** printf's escapes, and only the ones a page needs. */
function unescape(text) {
  const BACKSLASH = String.fromCharCode(92);
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] !== BACKSLASH) {
      out += text[i];
      continue;
    }
    const next = text[i + 1];
    i += 1;
    if (next === 'n') out += '\n';
    else if (next === 't') out += '\t';
    else if (next === BACKSLASH) out += BACKSLASH;
    else if (next === undefined) out += BACKSLASH;
    else out += next;
  }
  return out;
}

/**
 * Keep a path inside the sandbox.
 *
 * The examples are authored in this repository and are not hostile, but a
 * runner that writes wherever a string says is one typo away from deleting
 * part of the checkout, and this one does run `rm`.
 */
function inside(root, cwd, name) {
  const target = resolve(cwd, name);
  const rel = relative(root, target);
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`path escapes the sandbox: ${name}`);
  }
  return target;
}

function main() {
  const source = process.argv[2];
  if (!source) {
    console.error('usage: node scripts/git-run.js <session.sh>');
    process.exit(2);
  }

  const git = gitPath();
  if (!git) {
    // Loud, never skipped. A missing toolchain that quietly produced no output
    // would let an unverified example pass as verified, which is the single
    // failure this whole pipeline exists to prevent.
    console.error(
      'Error: Git is not installed, so Git examples cannot be verified.\n' +
        '  winget install --id Git.Git --exact\n' +
        '  or set GIT_BIN to the binary.',
    );
    process.exit(3);
  }

  const script = readFileSync(source, 'utf8').replace(/\r\n/g, '\n');

  // A home of its own, so nothing the author configured can reach the example.
  const root = mkdtempSync(join(tmpdir(), 'plh-git-'));
  const emptyConfig = join(root, 'empty.gitconfig');
  writeFileSync(emptyConfig, '', 'utf8');

  const env = {
    ...process.env,
    HOME: root,
    USERPROFILE: root,
    GIT_AUTHOR_DATE: WHEN,
    GIT_COMMITTER_DATE: WHEN,
    GIT_CONFIG_GLOBAL: emptyConfig,
    GIT_CONFIG_SYSTEM: emptyConfig,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_PAGER: 'cat',
    GIT_TERMINAL_PROMPT: '0',
    TERM: 'dumb',
  };

  let cwd = root;
  const transcript = [];

  /**
   * Two normalisations, both of which a terminal or a log file would have
   * applied anyway. Neither is cosmetic.
   *
   * 1. A LONE CARRIAGE RETURN becomes a newline. Git draws progress with `\r`
   *    so each update overwrites the last: `git rebase` emits
   *    `Rebasing (1/1)\rSuccessfully rebased...`. Captured verbatim that is one
   *    run-on line, which is not what the reader sees and not what any log of
   *    the command would contain.
   *
   * 2. TRAILING WHITESPACE is stripped per line. `git log --graph` pads its
   *    drawing, so `|/` arrives as `|/  `. An output fence carrying trailing
   *    spaces is a claim every editor, formatter and reviewer will silently
   *    break. go-run.js strips them for the same reason.
   */
  const say = (text) => {
    const cleaned = text
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .map((line) => line.replace(/\s+$/, ''))
      .join('\n')
      .replace(/\n+$/, '');
    if (cleaned !== '') transcript.push(cleaned);
  };

  /** The temporary root never appears in the transcript. */
  const label = (text) => {
    const BACKSLASH = String.fromCharCode(92);
    let out = text;
    for (const spelling of [root, root.split(BACKSLASH).join('/')]) {
      out = out.split(spelling).join(HOME_LABEL);
    }
    return out;
  };

  for (const rawLine of script.split('\n')) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) continue;
    transcript.push(`$ ${line}`);

    for (const piece of line.split('&&')) {
      const command = piece.trim();
      if (command === '') continue;
      const words = tokenise(command);
      const [name, ...args] = words;

      if (name === 'git') {
        /**
         * Both streams go to ONE file descriptor, so the transcript carries the
         * order a terminal would show.
         *
         * Capturing stdout and stderr as separate pipes and printing one after
         * the other is wrong, and `git pull` is where it shows: the `From
         * /home/ada/origin` line is stderr while `Updating d88add6..d17f7fc`
         * and `Fast-forward` are stdout, so concatenating puts the fetch
         * AFTER the fast-forward it caused. A page quoting that would be
         * teaching an order Git never prints.
         *
         * Handing the child the same fd for 1 and 2 lets the kernel interleave
         * them as they are written, which is exactly what a terminal does.
         * spawnSync cannot merge two pipes after the fact, so the fd is a
         * file.
         */
        const capture = join(root, '.capture');
        const fd = openSync(capture, 'w');
        let result;
        try {
          result = spawnSync(git, [...CONFIG.flatMap((c) => ['-c', c]), '--no-pager', ...args], {
            cwd,
            env,
            stdio: ['ignore', fd, fd],
          });
        } finally {
          closeSync(fd);
        }
        if (result.error) throw new Error(`git could not start: ${result.error.message}`);
        say(label(readFileSync(capture, 'utf8')));
        rmSync(capture, { force: true });
        continue;
      }

      if (name === 'cd') {
        cwd = inside(root, cwd, args[0]);
        if (!existsSync(cwd)) throw new Error(`cd: no such directory: ${args[0]}`);
        continue;
      }

      if (name === 'mkdir') {
        for (const dir of args.filter((a) => a !== '-p')) {
          mkdirSync(inside(root, cwd, dir), { recursive: args.includes('-p') });
        }
        continue;
      }

      if (name === 'printf') {
        const redirect = args.findIndex((a) => a === '>' || a === '>>');
        if (redirect === -1) {
          say(unescape(args[0] ?? ''));
          continue;
        }
        const file = inside(root, cwd, args[redirect + 1]);
        const text = unescape(args.slice(0, redirect).join(' '));
        const before =
          args[redirect] === '>>' && existsSync(file) ? readFileSync(file, 'utf8') : '';
        writeFileSync(file, before + text, 'utf8');
        continue;
      }

      if (name === 'cat') {
        say(readFileSync(inside(root, cwd, args[0]), 'utf8'));
        continue;
      }

      if (name === 'ls') {
        const names = readdirSync(cwd)
          .filter((entry) => entry !== '.git')
          .sort();
        say(names.join('  '));
        continue;
      }

      if (name === 'rm') {
        for (const target of args.filter((a) => !a.startsWith('-'))) {
          rmSync(inside(root, cwd, target), {
            recursive: args.includes('-r'),
            force: args.includes('-f'),
          });
        }
        continue;
      }

      throw new Error(`unsupported command: ${name} (see the header of git-run.js)`);
    }
  }

  rmSync(root, { recursive: true, force: true });
  process.stdout.write(`${transcript.join('\n')}\n`);
}

try {
  main();
} catch (error) {
  // One line, never a trace. See the header.
  console.error(`Error: ${error.message}`);
  process.exit(1);
}
