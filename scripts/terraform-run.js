/**
 * Run one Terraform example in a throwaway directory and print the session it
 * produced.
 *
 * Called by scripts/verify-examples.js, so a ```terraform block followed by an
 * ```output block is a CLAIM, checked on every build exactly like Python, Go,
 * Git and Helm examples.
 *
 * ## What is verifiable here, and the surprise
 *
 * The DevOps track used to simulate every tool in Python. A reader on a
 * Terraform page wants Terraform's own output, so the simulations are gone.
 *
 * The surprise is how much of Terraform runs with NO providers and NO network.
 * A configuration of variables, locals and outputs is a complete Terraform
 * configuration, and init, validate, plan, apply and output all work on it.
 * Measured on this machine, `terraform apply` on such a config really prints:
 *
 *   Apply complete! Resources: 0 added, 0 changed, 0 destroyed.
 *
 * That covers variables, type constraints, defaults, precedence, locals,
 * expressions, count, for_each, outputs and the state file -- most of what the
 * block teaches. `terraform fmt` is verifiable too, and it is the only one that
 * rewrites files, so a page can show the before and the after.
 *
 * ## What is NOT verifiable, and is left alone
 *
 * Anything needing a provider: aws_instance, local_file, even the null
 * provider, because every provider is a download. Remote backends, state
 * locking against DynamoDB, `import`, and destroying real infrastructure are
 * out for the same reason. Those stay in ```bash blocks with no output fence,
 * so the "no captured output" warning tells the truth.
 *
 * ## Why the output is byte-stable
 *
 * Terraform is deterministic given the same configuration, with three
 * exceptions, all pinned here:
 *
 *   CHECKPOINT_DISABLE  Terraform otherwise asks HashiCorp whether a newer
 *       release exists and appends a notice when one does. The same command
 *       would print different text depending on the network and the day.
 *   TF_CLI_CONFIG_FILE  the author's own ~/.terraformrc can pin a provider
 *       mirror or carry a dev_overrides block, changing behaviour on one
 *       machine and nowhere else.
 *   The temporary directory  appears in errors, so it is rewritten to the path
 *       the transcript claims.
 *
 * One value is MASKED rather than pinned: the UUID `terraform_data` generates
 * for its `id`. See maskGeneratedIds below for how that was established and
 * why nothing else is masked.
 *
 * One thing is REORDERED: the per-resource progress lines of a multi-resource
 * apply, whose order Terraform does not define. See canonicaliseProgress.
 *
 * Two more are NORMALISED: the elapsed time in a progress line, and the
 * lock-acquisition notice that appears only when the lock is slow. See
 * maskTimings, and the warning there about how long the first of those hid.
 *
 * `terraform version` is deliberately NOT masked. The version IS the subject on
 * any page that mentions one, and masking it is how a page comes to attest to a
 * Terraform nobody has installed. It is recorded in the page's front matter
 * instead, so an upgrade fails the check rather than passing quietly.
 *
 * TF_IN_AUTOMATION is deliberately NOT set either. It suppresses the "Try
 * running terraform plan" suggestions, and the reader will see them.
 *
 * ## The interpreter, and why it is not a shell
 *
 * A configuration is a directory of small .tf files, so the examples need to
 * write files. Handing that to a shell would mean `bash` on Windows and `sh`
 * elsewhere, whose quoting and `printf` are not the same program. So this file
 * implements the commands the track actually uses and refuses everything else,
 * which also means a page can never quietly grow a dependency on the host.
 *
 *   cd <dir>          mkdir [-p] <dir>     ls [dir]        tree
 *   cat <file>        rm [-r] [-f] <file>  printf '<fmt>' [>|>>] <file>
 *   cat > <file> <<'EOF' ... EOF           terraform <args>...
 *   NAME=value terraform <args>...         (applies to that command only)
 *
 * The heredoc is the one piece of real shell syntax implemented in full,
 * because a 20-line configuration written as `printf` escapes is unreadable in
 * a transcript, and the transcript is the page. The quoted spelling matters:
 * nothing inside is expanded, so HCL's own ${var.name} reaches the file
 * untouched.
 *
 * ## Errors are output, not harness failures
 *
 * A `validate` error is the most useful thing Terraform prints, and a value
 * rejected by a variable validation block is the entire point of such an
 * example. So a non-zero exit from terraform is part of the transcript and
 * exits 0 here; the mismatch check, not the exit code, decides whether the page
 * is right.
 *
 * Anything that is genuinely this script's own fault prints a single-line
 * `Error: ...` to stderr. It must never print a stack trace: a Node trace
 * captured into a page's ```output block verifies green forever afterwards,
 * because the checker sees a code block and not a crash.
 *
 * ## Registration -- two shared files still need an entry
 *
 * Neither is edited from here: both are shared with other sessions working in
 * the same tree. Until they land, the ```terraform examples are correct and
 * unverified by the harness, and they render without highlighting.
 *
 * 1. scripts/verify-examples.js, in RUNNERS:
 *
 *      terraform: {
 *        file: 'session.sh',
 *        command: process.execPath,
 *        args: (path) => [resolve('scripts/terraform-run.js'), path],
 *        env: {},
 *        // `terraform init` is the cost, not this runner: it is needed before
 *        // plan or apply and takes seconds even with no providers to fetch.
 *        timeout: 60_000,
 *      },
 *
 * 2. scripts/render.js. highlight.js has no grammar registered under
 *    `terraform`, so renderFence falls through to escapeHtml and the block
 *    ships as plain text. A ```terraform block IS a shell session, which is the
 *    case GRAMMAR_ALIAS already exists for:
 *
 *      const GRAMMAR_ALIAS = { k6: 'javascript', 'ts-errors': 'typescript',
 *                              git: 'bash', helm: 'bash', terraform: 'bash' };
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
const TERRAFORM_CANDIDATES = [
  process.env.TERRAFORM_BIN,
  'terraform',
  'C:/Program Files/Terraform/terraform.exe',
  'C:/ProgramData/chocolatey/bin/terraform.exe',
  join(process.env.LOCALAPPDATA || '', 'Microsoft/WinGet/Links/terraform.exe'),
  '/usr/local/bin/terraform',
  '/usr/bin/terraform',
];

function terraformPath() {
  for (const candidate of TERRAFORM_CANDIDATES) {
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

/**
 * Mask the one thing that genuinely varies between two identical runs.
 *
 * `terraform_data` -- the built-in resource these examples use, because it
 * needs no provider -- generates a fresh UUID for its `id` on every apply.
 * Two runs of the same configuration were diffed to establish this, rather
 * than guessed at, and the UUID was the ONLY difference: six lines across
 * apply, two refreshes and destroy. Everything else, including
 * `Creation complete after 0s`, is already byte-identical.
 *
 * So the id is replaced and nothing else is. That keeps the mask small
 * enough to state in one sentence on any page that shows it, which is the
 * test k6-run.js applies to its own two masked fields. A mask wide enough to
 * swallow a real difference would make the whole check decorative.
 *
 * The id is a real Terraform value and a reader WILL see one; what they will
 * not see is this one, so the page shows its shape and not a fiction.
 */
function maskGeneratedIds(text) {
  return text.replace(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g,
    '...',
  );
}

/**
 * Two more things that vary between identical runs, both found the same way:
 * by running one session five times and diffing, not by reading the output
 * once and believing it.
 *
 * 1. THE ELAPSED TIME in a progress line. `Creation complete after 0s`
 *    becomes `after 2s` when the machine is busy. Single-resource examples
 *    happened to print `0s` every time, which is exactly how this hid: four
 *    pages were committed showing a literal `after 0s` before a two-resource
 *    session finally produced a `2s`. A page asserting `0s` is asserting the
 *    author's machine was idle.
 *
 * 2. `Acquiring state lock. This may take a few moments...`, which Terraform
 *    prints only when taking the lock is slow enough to be worth mentioning.
 *    It appeared in one run out of five. It is a progress notice about this
 *    machine's disk, not about the command, so it is dropped -- the same
 *    reasoning git-run.js applies to carriage-return progress redraws.
 *
 * The duration is replaced rather than removed, so the shape of the line a
 * reader will see is preserved and the elision is visible, matching the
 * `[id=...]` the same lines already carry.
 */
function maskTimings(text) {
  return text
    .split('\n')
    .filter((line) => !line.startsWith('Acquiring state lock.'))
    .join('\n')
    .replace(/ after (?:\d+m)?\d+s/g, ' after ...s');
}

/**
 * Put each run of per-resource PROGRESS lines into a canonical order.
 *
 * Terraform walks resources that do not depend on each other in an order it
 * does not define, and reports each one as it starts and finishes:
 *
 *   terraform_data.by_each["api"]: Creating...
 *   terraform_data.by_count[2]: Creating...
 *   terraform_data.by_each["api"]: Creation complete after 0s [id=...]
 *
 * Three runs of the same configuration were compared: the SET of lines is
 * identical every time and the ORDER is not. `-parallelism=1` does not fix
 * it either -- that serialises execution without fixing which independent
 * node the graph walk reaches first, measured.
 *
 * So one arbitrary draw cannot be published as "the" output: the next reader
 * to run it would see a different one and conclude the page was wrong. Each
 * contiguous block of these lines is therefore sorted.
 *
 * What this does and does not do. No line is invented, removed or edited --
 * only reordered, and only within an uninterrupted block of progress lines,
 * so nothing crosses a plan header, a blank line or a summary. What is lost
 * is the interleaving, which is exactly the part Terraform does not promise;
 * sorted output groups each resource's start and finish together and reads
 * as though the work were sequential. Any page showing a multi-resource
 * apply should say so.
 *
 * This is why single-resource examples are preferred where a page has the
 * choice: then there is one ordering and nothing to canonicalise.
 */
/**
 * `terraform init` lists the module CALLS in an unordered way too.
 *
 *   Initializing modules...
 *   - api in modules/service
 *   - worker in modules/service
 *
 * Eight runs of the modules example were compared: three printed `api` first and
 * two printed `worker` first. This was missed on the first pass because the
 * pattern below only matched per-resource progress lines, and the page verified
 * green three times before failing -- a reminder that one clean run proves
 * nothing about ordering.
 *
 * The pattern is deliberately narrow: `- <word> in <word>` and nothing else, so
 * it cannot catch init's provider line, which reads
 * `- terraform.io/builtin/terraform is built in to Terraform`.
 */
const MODULE_LINE = /^- \S+ in \S+$/;

const PROGRESS_LINE =
  /^\S.*: (Creating|Creation complete|Destroying|Destruction complete|Modifying|Modifications complete|Refreshing state|Reading|Read complete|Still creating|Still destroying)/;

function canonicaliseProgress(text) {
  const lines = text.split('\n');
  const out = [];
  let run = [];
  const flush = () => {
    if (run.length) out.push(...run.sort());
    run = [];
  };
  for (const line of lines) {
    if (PROGRESS_LINE.test(line) || MODULE_LINE.test(line)) run.push(line);
    else {
      flush();
      out.push(line);
    }
  }
  flush();
  return out.join('\n');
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
    console.error('usage: node scripts/terraform-run.js <session.sh>');
    process.exit(2);
  }

  const terraform = terraformPath();
  if (!terraform) {
    // Loud, never skipped. A missing toolchain that quietly produced no output
    // would let an unverified example pass as verified, which is the single
    // failure this whole pipeline exists to prevent.
    console.error(
      'Error: Terraform is not installed, so Terraform examples cannot be verified.\n' +
        '  winget install --id Hashicorp.Terraform --exact\n' +
        '  or set TERRAFORM_BIN to the binary.',
    );
    process.exit(3);
  }

  const script = readFileSync(source, 'utf8').replace(/\r\n/g, '\n');

  // A home of its own, so nothing the author configured can reach the example.
  /**
   * TWO directories, not one.
   *
   * `home` holds this runner's own bookkeeping -- the empty terraformrc and
   * the plugin cache. `root` is the session's working directory, one level
   * down, and is the only thing the sandbox allows a command to reach.
   *
   * They were the same directory until `tree .` on the modules page printed
   * `plugin-cache/` and `terraformrc` alongside the chart's own files. An
   * `ls` filter had been hiding them, which only concealed the leak until a
   * second listing command existed. Putting them outside the sandbox means
   * no present or future listing can see them, and no filter is needed.
   */
  const home = mkdtempSync(join(tmpdir(), 'plh-tf-'));
  mkdirSync(join(home, 'plugin-cache'), { recursive: true });
  const root = join(home, 'work');
  mkdirSync(root, { recursive: true });
  // The file must EXIST, not merely be named. Pointed at a missing path,
  // Terraform prints a two-paragraph "Unable to open CLI configuration file"
  // warning before EVERY command, and that warning quotes the path. The
  // transcript then carries a warning no reader will ever see, naming a
  // directory that does not outlive the run.
  writeFileSync(join(home, 'terraformrc'), '', 'utf8');

  const env = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    // Terraform otherwise reads the author's own ~/.terraformrc, which can pin
    // a provider mirror or carry a dev_overrides block. That changes behaviour
    // on one machine and nowhere else -- the same class of defect as a CSP hash
    // that depends on the checkout's line endings.
    TF_CLI_CONFIG_FILE: join(home, 'terraformrc'),
    TF_PLUGIN_CACHE_DIR: join(home, 'plugin-cache'),
    // Stop the version check. Left on, Terraform contacts HashiCorp and appends
    // a notice when a newer release exists, so the same command prints
    // different text depending on the network and the day.
    CHECKPOINT_DISABLE: '1',
    // Deliberately NOT set: TF_IN_AUTOMATION. It suppresses the "Try running
    // terraform plan" suggestions, and the reader running these commands will
    // see them. The page should show what they will see.
    NO_COLOR: '1',
    TERM: 'dumb',
  };

  let cwd = root;
  const transcript = [];

  /**
   * Two normalisations, both of which a terminal or a log file would have
   * applied anyway. Neither is cosmetic.
   *
   * 1. CRLF becomes LF. A .tf file written by this script on Windows is read
   *    back and re-emitted by `terraform fmt`, so the formatted result would
   *    carry CRLF that no reader of the page would ever see.
   *
   * 2. TRAILING WHITESPACE is stripped per line. Terraform pads its plan output,
   *    and an output fence carrying trailing spaces is a claim every editor,
   *    formatter and reviewer will silently break. go-run.js strips them for
   *    the same reason.
   */
  const say = (text) => {
    const cleaned = canonicaliseProgress(maskTimings(maskGeneratedIds(stripAnsi(text))))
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
    // Terraform spells paths natively, so an error names `modules\web\main.tf`
    // on Windows and `modules/web/main.tf` everywhere else. The page shows the
    // forward spelling every Terraform document in the world uses.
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

      if (name === 'terraform') {
        /**
         * Both streams go to ONE file descriptor, so the transcript carries the
         * order a terminal would show. Terraform writes the plan to stdout and
         * its warnings and errors to stderr, and a warning about a deprecated
         * argument belongs BEFORE the plan it is about. Handing the child the
         * same fd for 1 and 2 lets the kernel interleave them as they are
         * written; spawnSync cannot merge two pipes after the fact, so the fd
         * is a file.
         */
        const capture = join(root, '.capture');
        const fd = openSync(capture, 'w');
        let result;
        try {
          result = spawnSync(terraform, args, {
            cwd,
            env: { ...env, ...extraEnv },
            stdio: ['ignore', fd, fd],
          });
        } finally {
          closeSync(fd);
        }
        if (result.error) throw new Error(`terraform could not start: ${result.error.message}`);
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
      // directories with a trailing slash. A module IS its directory layout, so
      // the modules page needs to show one, and the box-drawing characters of
      // the real tool would add non-ASCII bytes the page does not need.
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

      throw new Error(`unsupported command: ${name} (see the header of terraform-run.js)`);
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
