/**
 * Run one Helm example in a throwaway directory and print the session it
 * produced.
 *
 * Called by scripts/verify-examples.js, so a ```helm block followed by an
 * ```output block is a CLAIM, checked on every build exactly like Python, Go
 * and Git examples.
 *
 * ## Why the DevOps track needed this
 *
 * Every page on this track used to carry a Python program that *simulated* the
 * tool it was teaching: what-helm-is.md modelled template rendering with
 * `str.replace`. A reader on a Helm page wants Helm's own rendered YAML, so the
 * simulations are gone and the real tool produces the output.
 *
 * Helm is the best case on the whole track. `helm template` renders a chart
 * locally and prints the manifests it would send, and `helm lint` checks one,
 * and NEITHER needs a cluster, a network or a daemon. The single most useful
 * Helm command is therefore also the easiest one to verify.
 *
 * ## What is NOT verifiable here, and is left alone
 *
 * `install`, `upgrade`, `rollback`, `status`, `history` and `--atomic` all talk
 * to a Kubernetes API server. There is no cluster on this machine, so those
 * stay in ```bash blocks with no output fence: the warning that a page has no
 * captured output is then telling the truth, which is the point.
 *
 * `helm dependency update` reaches a chart repository, so the subchart examples
 * use `file://` dependencies, which resolve offline and are a real Helm
 * feature rather than a workaround for this script.
 *
 * ## Why the output is byte-stable
 *
 * Rendering is a pure function of the chart plus the values, with four
 * exceptions, all pinned here:
 *
 *   HELM_* directories  Helm otherwise reads the author's own repositories,
 *       registry logins and plugins from ~/.config/helm. A plugin that injects
 *       a template function would change the output on one machine and nowhere
 *       else -- the same class of defect as a CSP hash that depends on the
 *       checkout's line endings.
 *   --kube-version      without a cluster Helm fills .Capabilities.KubeVersion
 *       from a built-in default that moves with the Helm release. Pages that
 *       branch on the Kubernetes version pass it explicitly instead.
 *   The temporary directory  appears in `helm lint` paths and in any error, so
 *       it is rewritten to the path the transcript claims.
 *   Line endings        a template written on Windows renders with CRLF inside
 *       the YAML, which no reader of the page would ever see.
 *
 * `helm version` is deliberately NOT pinned or masked. The version IS the
 * subject on any page that mentions one, and masking it is how a page comes to
 * attest to a Helm nobody has installed. It is recorded in the page's front
 * matter instead, so a Helm upgrade fails the check rather than passing
 * quietly.
 *
 * ## The interpreter, and why it is not a shell
 *
 * Charts are directories of small YAML files, so the examples need to write
 * files. Handing that to a shell would mean `bash` on Windows and `sh`
 * elsewhere, whose quoting and `printf` are not the same program. So this file
 * implements the commands the track actually uses and refuses everything else,
 * which also means a page can never quietly grow a dependency on the host.
 *
 *   cd <dir>          mkdir [-p] <dir>     ls [dir]        tree
 *   cat <file>        rm [-r] [-f] <file>  printf '<fmt>' [>|>>] <file>
 *   cat > <file> <<'EOF' ... EOF           helm <args>...
 *
 * The heredoc is the one piece of real shell syntax implemented in full,
 * because a 20-line template written as `printf` escapes is unreadable in a
 * transcript, and the transcript is the page. `<<'EOF'` is quoted-heredoc
 * spelling: nothing inside is expanded, which is what a chart template needs,
 * since `{{ .Values.x }}` must reach the file untouched.
 *
 * ## Errors are output, not harness failures
 *
 * A template that does not compile is the most useful thing Helm prints, and
 * `helm lint` failing is the entire point of a linting example. So a non-zero
 * exit from helm is part of the transcript and exits 0 here; the mismatch
 * check, not the exit code, decides whether the page is right.
 *
 * Anything that is genuinely this script's own fault prints a single-line
 * `Error: ...` to stderr. It must never print a stack trace: a Node trace
 * captured into a page's ```output block verifies green forever afterwards,
 * because the checker sees a code block and not a crash.
 *
 * ## Registration -- two shared files still need an entry
 *
 * Neither is edited from here: both are shared with other sessions working in
 * the same tree. Until they land, the ```helm examples are correct and
 * unverified by the harness, and they render without highlighting.
 *
 * 1. scripts/verify-examples.js, in RUNNERS:
 *
 *      helm: {
 *        file: 'session.sh',
 *        command: process.execPath,
 *        args: (path) => [resolve('scripts/helm-run.js'), path],
 *        env: {},
 *      },
 *
 *    No raised timeout: the slowest session on the Helm block renders a chart
 *    with two subcharts and finishes in about 1.5s, well inside the harness
 *    default of 15s. This is unlike git-run.js, whose pull-request examples
 *    clone and push.
 *
 * 2. scripts/render.js. highlight.js has no `helm` grammar, so renderFence
 *    falls through to escapeHtml and the block ships as plain text. A ```helm
 *    block IS a shell session, which is the case GRAMMAR_ALIAS already exists
 *    for:
 *
 *      const GRAMMAR_ALIAS = { k6: 'javascript', 'ts-errors': 'typescript',
 *                              git: 'bash', helm: 'bash' };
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
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve } from 'node:path';

/**
 * Where Helm lives. The PATH entry is tried first because that is the one the
 * reader has; the explicit paths are for a non-login shell on Windows, which is
 * the same trap go-run.js and k6-run.js document.
 */
const HELM_CANDIDATES = [
  process.env.HELM_BIN,
  'helm',
  'C:/Program Files/helm/helm.exe',
  'C:/ProgramData/chocolatey/bin/helm.exe',
  join(process.env.LOCALAPPDATA || '', 'Microsoft/WinGet/Links/helm.exe'),
  '/usr/local/bin/helm',
  '/usr/bin/helm',
];

function helmPath() {
  for (const candidate of HELM_CANDIDATES) {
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

/** The path the transcript claims to be running in, whatever the real one is. */
const HOME_LABEL = '/home/ada';

/**
 * Split one command line into words, honouring single and double quotes.
 *
 * Quoting matters here: `helm template web ./chart --set image.tag="1.2"` must
 * keep the value as one word, and a chart path containing no spaces is not
 * something to rely on.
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
 * runner that writes wherever a string says is one typo away from deleting part
 * of the checkout, and this one does run `rm`.
 */
function inside(root, cwd, name) {
  const target = resolve(cwd, name);
  const rel = relative(root, target);
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`path escapes the sandbox: ${name}`);
  }
  return target;
}

/** `chart/templates/deployment.yaml`, one per line, directories marked. */
function tree(dir, prefix = '') {
  const lines = [];
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      lines.push(`${prefix}${entry}/`);
      lines.push(...tree(full, `${prefix}${entry}/`));
    } else {
      lines.push(`${prefix}${entry}`);
    }
  }
  return lines;
}

function main() {
  const source = process.argv[2];
  if (!source) {
    console.error('usage: node scripts/helm-run.js <session.sh>');
    process.exit(2);
  }

  const helm = helmPath();
  if (!helm) {
    // Loud, never skipped. A missing toolchain that quietly produced no output
    // would let an unverified example pass as verified, which is the single
    // failure this whole pipeline exists to prevent.
    console.error(
      'Error: Helm is not installed, so Helm examples cannot be verified.\n' +
        '  winget install --id Helm.Helm --exact\n' +
        '  or set HELM_BIN to the binary.',
    );
    process.exit(3);
  }

  const script = readFileSync(source, 'utf8').replace(/\r\n/g, '\n');

  // A home of its own, so nothing the author configured can reach the example.
  const root = mkdtempSync(join(tmpdir(), 'plh-helm-'));
  for (const sub of ['helm-config', 'helm-cache', 'helm-data']) {
    mkdirSync(join(root, sub), { recursive: true });
  }

  const env = {
    ...process.env,
    HOME: root,
    USERPROFILE: root,
    HELM_CONFIG_HOME: join(root, 'helm-config'),
    HELM_CACHE_HOME: join(root, 'helm-cache'),
    HELM_DATA_HOME: join(root, 'helm-data'),
    // No colour, no spinner, no terminal width guessing.
    NO_COLOR: '1',
    TERM: 'dumb',
  };

  let cwd = root;
  const transcript = [];

  /**
   * Two normalisations, both of which a terminal or a log file would have
   * applied anyway. Neither is cosmetic.
   *
   * 1. CRLF becomes LF. A chart template written by this script on Windows is
   *    read back and re-emitted by Helm, so the rendered YAML carries CRLF that
   *    no reader of the page would ever see.
   *
   * 2. TRAILING WHITESPACE is stripped per line. Helm's rendered YAML contains
   *    lines that are indentation only, and an output fence carrying trailing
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
    // Helm spells paths natively, so a lint warning names
    // `chart\templates\x.yaml` on Windows and `chart/templates/x.yaml`
    // everywhere else. The page shows the forward spelling every Helm document
    // in the world uses.
    return out.replace(
      /[\w.-]+(?:\\[\w.-]+)+/g,
      (match) => match.split(BACKSLASH).join('/'),
    );
  };

  const lines = script.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) continue;

    /**
     * A quoted heredoc: `cat > path <<'EOF'` up to a lone `EOF`.
     *
     * Read before tokenising, because the body is data and must not be split
     * into words, unescaped, or have its `{{ .Values.x }}` touched in any way.
     */
    const heredoc = line.match(/^cat\s*(>>?)\s*(\S+)\s*<<\s*'?(\w+)'?$/);
    if (heredoc) {
      const [, mode, target, marker] = heredoc;
      const body = [];
      i += 1;
      while (i < lines.length && lines[i].trim() !== marker) {
        body.push(lines[i]);
        i += 1;
      }
      if (i >= lines.length) throw new Error(`heredoc not closed with ${marker}`);
      transcript.push(`$ ${line}`);
      for (const bodyLine of body) transcript.push(bodyLine);
      transcript.push(marker);
      const file = inside(root, cwd, target);
      const text = body.length ? `${body.join('\n')}\n` : '';
      const before = mode === '>>' && existsSync(file) ? readFileSync(file, 'utf8') : '';
      writeFileSync(file, before + text, 'utf8');
      continue;
    }

    transcript.push(`$ ${line}`);

    for (const piece of line.split('&&')) {
      const command = piece.trim();
      if (command === '') continue;
      const words = tokenise(command);
      const [name, ...args] = words;

      if (name === 'helm') {
        /**
         * Both streams go to ONE file descriptor, so the transcript carries the
         * order a terminal would show. Helm writes rendered manifests to stdout
         * and warnings to stderr, and a warning about a deprecated API belongs
         * BEFORE the manifest it is about, not after it. Handing the child the
         * same fd for 1 and 2 lets the kernel interleave them as they are
         * written; spawnSync cannot merge two pipes after the fact, so the fd
         * is a file.
         */
        const capture = join(root, '.capture');
        const fd = openSync(capture, 'w');
        let result;
        try {
          result = spawnSync(helm, args, { cwd, env, stdio: ['ignore', fd, fd] });
        } finally {
          closeSync(fd);
        }
        if (result.error) throw new Error(`helm could not start: ${result.error.message}`);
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
        const where = args.find((a) => !a.startsWith('-'));
        const dir = where ? inside(root, cwd, where) : cwd;
        const names = readdirSync(dir)
          .filter((entry) => !entry.startsWith('helm-') && entry !== '.capture')
          .sort();
        say(names.join('  '));
        continue;
      }

      // Not GNU `tree`, and not pretending to be: one relative path per line,
      // directories with a trailing slash. A chart IS its directory layout, so
      // every chart page needs to show one, and the box-drawing characters of
      // the real tool would be the only non-ASCII bytes on the track.
      if (name === 'tree') {
        const where = args.find((a) => !a.startsWith('-'));
        say(tree(where ? inside(root, cwd, where) : cwd).join('\n'));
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

      throw new Error(`unsupported command: ${name} (see the header of helm-run.js)`);
    }
  }

  rmSync(root, { recursive: true, force: true });
  process.stdout.write(`${transcript.join('\n')}\n`);
}

try {
  main();
} catch (error) {
  // One line, never a stack. See the header.
  console.error(`Error: ${error.message}`);
  process.exit(1);
}
