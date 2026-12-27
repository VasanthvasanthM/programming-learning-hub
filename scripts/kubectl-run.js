/**
 * Run one Kubernetes example in a throwaway directory and print the session it
 * produced.
 *
 * Called by scripts/verify-examples.js, so a ```kubectl block followed by an
 * ```output block is a CLAIM, checked on every build exactly like Python, Go,
 * Git, Helm and Terraform examples.
 *
 * ## What is verifiable WITHOUT a cluster, and what is not
 *
 * There is no Kubernetes cluster on this machine, so most of this track cannot
 * be run. What CAN be is the part a reader does most often anyway: asking
 * kubectl to WRITE a manifest.
 *
 *   kubectl create deployment api --image=api:1.0 --dry-run=client -o yaml
 *   kubectl create configmap/secret/job/cronjob/namespace/quota ... -o yaml
 *   kubectl kustomize <dir>
 *   kubectl ... --local -f <file>
 *
 * These are entirely client-side, deterministic, and produce the canonical YAML
 * for a resource -- which is the honest answer to "what does a Deployment look
 * like", and is how most people scaffold one.
 *
 * What needs the API server, and therefore stays in ```bash blocks with no
 * output fence: get, describe, logs, exec, apply, delete, rollout, scale, top,
 * port-forward, and `explain` (its schema comes from the server). The
 * "no captured output" warning on those pages is then telling the truth.
 *
 * Two of these are NOT obvious and were found by probing all eleven generators
 * rather than assuming:
 *
 *   kubectl run ... --dry-run=client   contacts the server anyway
 *   kubectl create role ...            contacts it to resolve --resource=pods
 *                                      to an API group
 *
 * There is no `create pod` generator at all, so a Pod manifest on these pages
 * is either hand-written (and shown as ```yaml, claiming nothing) or taken from
 * the `template:` of a generated Deployment, which is a pod spec.
 *
 * A server-contacting command must never appear in a captured session, and not
 * only because it fails. Its failure carries a PID and a wall-clock timestamp:
 *
 *   E1227 20:01:44.217985   37108 memcache.go:265] "Unhandled Error" ...
 *
 * so it is not byte-stable even in failure.
 *
 * `kubectl apply --dry-run=client` is a trap worth naming: it sounds local and
 * is not. It downloads the cluster's OpenAPI schema to validate against, so
 * without a cluster it fails with `failed to download openapi`. Only
 * `--validate=false` makes it local, and then it is no longer validating
 * anything -- so it is not used here. The generators above are the honest
 * client-side commands.
 *
 * ## Why the output is byte-stable
 *
 * kubectl's generators are pure functions of their arguments. There is no
 * timestamp, no generated id and no parallelism, so nothing is masked and
 * nothing is reordered -- unlike terraform-run.js, which needs both. The one
 * thing pinned is the kubeconfig: see the note in main().
 *
 * `kubectl version --client` is deliberately NOT masked. The version IS the
 * subject on any page that mentions one, and masking it is how a page comes to
 * attest to a kubectl nobody has installed. It is recorded in the page's front
 * matter instead, so an upgrade fails the check rather than passing quietly.
 *
 * ## The interpreter, and why it is not a shell
 *
 * The examples need to write manifests. Handing that to a shell would mean
 * `bash` on Windows and `sh` elsewhere, whose quoting and `printf` are not the
 * same program. So this file implements the commands the track actually uses
 * and refuses everything else, which also means a page can never quietly grow a
 * dependency on the host.
 *
 *   cd <dir>          mkdir [-p] <dir>     ls [dir]        tree
 *   cat <file>        rm [-r] [-f] <file>  printf '<fmt>' [>|>>] <file>
 *   cat > <file> <<'EOF' ... EOF           kubectl <args>...
 *   NAME=value kubectl <args>...           (applies to that command only)
 *
 * The heredoc is the one piece of real shell syntax implemented in full,
 * because a 30-line manifest written as `printf` escapes is unreadable in a
 * transcript, and the transcript is the page.
 *
 * ## Errors are output, not harness failures
 *
 * A rejected manifest is the most useful thing kubectl prints. So a non-zero
 * exit from kubectl is part of the transcript and exits 0 here; the mismatch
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
 * the same tree. Until they land, the ```kubectl examples are correct and
 * unverified by the harness, and they render without highlighting.
 *
 * 1. scripts/verify-examples.js, in RUNNERS:
 *
 *      kubectl: {
 *        file: 'session.sh',
 *        command: process.execPath,
 *        args: (path) => [resolve('scripts/kubectl-run.js'), path],
 *        env: {},
 *      },
 *
 *    No raised timeout: the generators return in well under a second, so the
 *    harness default of 15s is ample. This is unlike git-run.js and
 *    terraform-run.js, which clone and init.
 *
 * 2. scripts/render.js. highlight.js has no `kubectl` grammar, so renderFence
 *    falls through to escapeHtml and the block ships as plain text. A ```kubectl
 *    block IS a shell session, which is the case GRAMMAR_ALIAS already exists
 *    for:
 *
 *      const GRAMMAR_ALIAS = { k6: 'javascript', 'ts-errors': 'typescript',
 *                              git: 'bash', helm: 'bash', terraform: 'bash',
 *                              kubectl: 'bash' };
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
const KUBECTL_CANDIDATES = [
  process.env.KUBECTL_BIN,
  'kubectl',
  'C:/Program Files/Docker/Docker/resources/bin/kubectl.exe',
  'C:/ProgramData/chocolatey/bin/kubectl.exe',
  join(process.env.LOCALAPPDATA || '', 'Microsoft/WinGet/Links/kubectl.exe'),
  '/usr/local/bin/kubectl',
  '/usr/bin/kubectl',
];

function kubectlPath() {
  for (const candidate of KUBECTL_CANDIDATES) {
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

/**
 * Remove ANSI colour escapes.
 *
 * Terraform colours its plan symbols and its "Success!" line, and it does so
 * even when stdout is a FILE rather than a terminal. NO_COLOR and a non-tty
 * are both insufficient here, measured. Captured verbatim, an output fence
 * would carry an escape sequence around every added value.
 *
 * Stripping them is not cosmetic, and not a lie about what ran: a terminal
 * renders these bytes as colour over exactly the characters this leaves
 * behind, and any log file of the command contains exactly this.  It is the
 * same reasoning git-run.js applies to carriage-return progress redraws.
 *
 * The alternative, passing `-no-color` on every command, was rejected: the
 * page would then show a flag the reader did not type, or this runner would
 * be executing a different command from the one in the transcript.
 */
function stripAnsi(text) {
  return text.replace(/\u001b\[[0-9;]*m/g, '');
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
    if (entry === '.capture') continue;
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
    console.error('usage: node scripts/kubectl-run.js <session.sh>');
    process.exit(2);
  }

  const kubectl = kubectlPath();
  if (!kubectl) {
    // Loud, never skipped. A missing toolchain that quietly produced no output
    // would let an unverified example pass as verified, which is the single
    // failure this whole pipeline exists to prevent.
    console.error(
      'Error: kubectl is not installed, so Kubernetes examples cannot be verified.\n' +
        '  winget install --id Kubernetes.kubectl --exact\n' +
        '  or set KUBECTL_BIN to the binary.',
    );
    process.exit(3);
  }

  const script = readFileSync(source, 'utf8').replace(/\r\n/g, '\n');

  // A home of its own, so nothing the author configured can reach the example.
  /**
   * TWO directories, not one.
   *
   * `home` holds this runner's own bookkeeping; `root` is the session's working
   * directory, one level down, and is the only thing the sandbox allows a
   * command to reach. Keeping them apart means a `ls` or a `tree` in an example
   * can never print the runner's own files.
   */
  const home = mkdtempSync(join(tmpdir(), 'plh-kubectl-'));
  const root = join(home, 'work');
  mkdirSync(root, { recursive: true });

  /**
   * An EMPTY kubeconfig, pointed at deliberately.
   *
   * This is the load-bearing line. Every example on this track is client-side
   * (`--dry-run=client`, `kustomize`, `--local`), and must stay that way -- but
   * kubectl reads ~/.kube/config by default, and the author's own config here
   * points at a Docker Desktop cluster on 127.0.0.1:61701.
   *
   * Left alone, a command that quietly needs the API server would either
   * SUCCEED against whatever cluster happens to be running, or fail with an
   * error naming a random localhost port. Both are machine-dependent output of
   * exactly the kind this project treats as a defect, and the first is worse:
   * the page would verify green on this laptop and nowhere else.
   *
   * With KUBECONFIG set to an empty file, anything needing a cluster fails
   * loudly and identically everywhere, so it cannot be mistaken for an example
   * that works.
   */
  const kubeconfig = join(home, 'kubeconfig');
  writeFileSync(kubeconfig, '', 'utf8');

  const env = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    KUBECONFIG: kubeconfig,
    NO_COLOR: '1',
    TERM: 'dumb',
  };

  let cwd = root;
  const transcript = [];

  /**
   * Two normalisations, both of which a terminal or a log file would have
   * applied anyway. Neither is cosmetic.
   *
   * 1. CRLF becomes LF. A manifest written by this script on Windows is read
   *    back and re-emitted by kubectl, so the generated YAML would carry CRLF
   *    that no reader of the page would ever see.
   *
   * 2. TRAILING WHITESPACE is stripped per line. An output fence carrying
   *    trailing spaces is a claim every editor, formatter and reviewer will
   *    silently break. go-run.js strips them for the same reason.
   */
  const say = (text) => {
    const cleaned = stripAnsi(text)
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
    // Three spellings. Terraform quotes a path inside a diagnostic with its
    // separators DOUBLED, so a pass over the native spelling alone leaves
    // that one untouched.
    for (const spelling of [
      root,
      root.split(BACKSLASH).join('/'),
      root.split(BACKSLASH).join(BACKSLASH + BACKSLASH),
    ]) {
      out = out.split(spelling).join(HOME_LABEL);
    }
    // kubectl spells a path natively in an error, so the forward spelling
    // every Kubernetes document in the world uses is shown instead.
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

      /**
       * A leading `NAME=value` applies to THIS command only, as in any shell.
       *
       * The variables-and-outputs page needs it: TF_VAR_ precedence is the
       * subject, and `TF_VAR_environment=x terraform apply` is how a reader
       * would really write it. Exporting it for the whole session instead
       * would change every later command in the transcript and make the
       * precedence demonstration meaningless.
       */
      const extraEnv = {};
      while (words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0])) {
        const assignment = words.shift();
        const at = assignment.indexOf('=');
        extraEnv[assignment.slice(0, at)] = assignment.slice(at + 1);
      }

      const [name, ...args] = words;

      if (name === 'kubectl') {
        /**
         * Both streams go to ONE file descriptor, so the transcript carries the
         * order a terminal would show. kubectl writes generated YAML to stdout
         * and its warnings to stderr, and a deprecation warning belongs BEFORE
         * the manifest it is about. Handing the child the same fd for 1 and 2
         * lets the kernel interleave them as they are written; spawnSync cannot
         * merge two pipes after the fact, so the fd is a file.
         */
        const capture = join(root, '.capture');
        const fd = openSync(capture, 'w');
        let result;
        try {
          result = spawnSync(kubectl, args, {
            cwd,
            env: { ...env, ...extraEnv },
            stdio: ['ignore', fd, fd],
          });
        } finally {
          closeSync(fd);
        }
        if (result.error) throw new Error(`kubectl could not start: ${result.error.message}`);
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
          .filter((entry) => entry !== '.capture')
          .sort();
        say(names.join('  '));
        continue;
      }

      // Not GNU `tree`, and not pretending to be: one relative path per line,
      // directories with a trailing slash. A kustomization IS its directory
      // layout, so those pages need to show one, and the box-drawing characters
      // of the real tool would add non-ASCII bytes the page does not need.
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

      throw new Error(`unsupported command: ${name} (see the header of kubectl-run.js)`);
    }
  }

  rmSync(home, { recursive: true, force: true });
  process.stdout.write(`${transcript.join('\n')}\n`);
}

try {
  main();
} catch (error) {
  // One line, never a stack. See the header.
  console.error(`Error: ${error.message}`);
  process.exit(1);
}
