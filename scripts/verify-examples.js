/**
 * Execute every Python example and check the page's claimed output.
 *
 * The site's central promise is that every code block was run. That promise is
 * worthless if it is only an author's intention, so this makes it mechanical:
 * a ```python fence immediately followed by an ```output fence is a CLAIM, and
 * this script runs the code and fails if the real output differs.
 *
 *   node scripts/verify-examples.js            # all pages
 *   node scripts/verify-examples.js python     # one track
 *
 * Tracebacks are normalised on both sides for the script's own path, because
 * the file a reader would run is not the temporary file we run here. Line
 * numbers are NOT normalised: they are part of what makes a traceback useful,
 * so a page claiming the wrong line should fail.
 */

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PYTHON =
  process.env.PYTHON_BIN || 'C:/Users/vasan/AppData/Local/Programs/Python/Python313/python.exe';

const filter = process.argv[2] || '';

function walk(dir, found = []) {
  for (const entry of readdirSync(dir).sort()) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, found);
    else if (entry.endsWith('.md')) found.push(path);
  }
  return found;
}

/** Fenced blocks, in document order, with their info string. */
function blocks(markdown) {
  const found = [];
  const re = /^```([^\n]*)\n([\s\S]*?)^```$/gm;
  let match;
  while ((match = re.exec(markdown)) !== null) {
    const [lang = '', ...rest] = match[1].trim().split(/\s+/);
    found.push({
      lang,
      filename: rest.find((part) => part.includes('.')) || null,
      code: match[2],
      index: match.index,
      line: markdown.slice(0, match.index).split('\n').length,
    });
  }
  return found;
}

function normalise(text, scriptPath) {
  return text
    .replaceAll(scriptPath, 'SCRIPT')
    .replaceAll(scriptPath.replace(/\\/g, '/'), 'SCRIPT')
    // The page names a plausible filename; we ran a temporary one.
    .replace(/File "[^"]*", line/g, 'File "SCRIPT", line')
    // Object reprs carry a memory address that differs on every run, so a page
    // can only honestly write 0x... — normalise both sides to that.
    .replace(/0x[0-9a-fA-F]+/g, '0x...')
    .split('\n')
    .map((line) => line.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n+$/, '');
}

function run(code, dir) {
  const scriptPath = join(dir, 'example.py');
  writeFileSync(scriptPath, code, 'utf8');
  try {
    const stdout = execFileSync(PYTHON, [scriptPath], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 15000,
      cwd: dir,
      // Force UTF-8 on both sides. Without this, Windows hands Python the
      // console code page and an em dash in printed output comes back as a
      // replacement character — a mismatch that is the capture's fault, not
      // the page's, and would train you to ignore real failures.
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
    });
    return { text: stdout, scriptPath };
  } catch (error) {
    // A raising example is a legitimate example: stderr is its output.
    const text = `${error.stdout || ''}${error.stderr || ''}`;
    if (!text) throw error;
    return { text, scriptPath };
  }
}

const dir = mkdtempSync(join(tmpdir(), 'verify-'));
let claims = 0;
let pagesWithClaims = 0;
const failures = [];

try {
  for (const file of walk('content')) {
    if (filter && !file.includes(filter)) continue;
    const markdown = readFileSync(file, 'utf8');
    const found = blocks(markdown);
    let pageHadClaim = false;

    for (let i = 0; i < found.length; i += 1) {
      const code = found[i];
      const next = found[i + 1];
      if (code.lang !== 'python' || !next || next.lang !== 'output') continue;

      claims += 1;
      pageHadClaim = true;

      const { text, scriptPath } = run(code.code, dir);
      const actual = normalise(text, scriptPath);
      const claimed = normalise(next.code, scriptPath);

      if (actual !== claimed) {
        failures.push(
          [
            `${file}:${next.line} — claimed output does not match what Python printed`,
            '  claimed:',
            ...claimed.split('\n').map((line) => `    ${line}`),
            '  actual:',
            ...actual.split('\n').map((line) => `    ${line}`),
          ].join('\n'),
        );
      }
    }

    if (pageHadClaim) pagesWithClaims += 1;
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

if (failures.length) {
  console.error(`verify — ${failures.length} of ${claims} examples do not match:\n`);
  for (const failure of failures) console.error(`${failure}\n`);
  process.exit(1);
}

const version = execFileSync(PYTHON, ['--version'], { encoding: 'utf8' }).trim();
console.log(
  `verify — ${claims} examples executed and matched across ${pagesWithClaims} pages (${version})`,
);
