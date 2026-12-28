/**
 * Fill the ```output blocks of a Rust page by running the examples.
 *
 *   node scripts/rust-fill.js content/rust/lessons/borrowing.md [...more pages]
 *
 * Write the page with EMPTY output fences and let this put the real bytes in.
 * Hand-transcribing a diagnostic has already put two wrong pages in this repo:
 * rustc prints a bare "4 |" line for a blank source line and the eye skips it.
 *
 * GUARDS, because a fill tool that writes the wrong thing is worse than no
 * tool. This repo has shipped a helper that wrote a compiler timeout into a
 * lesson as its expected output.
 *
 *   - a `rust-run:` line is the RUNNER failing, never a result. Refused.
 *   - empty output is refused.
 *   - a ```rust-errors block that produced no compile error is refused.
 *     (A ```rust block needs no matching guard: rust-run.js already refuses
 *     one that does not compile, and a program may legitimately PRINT a line
 *     beginning `error:` — the enums page does.)
 *   - nothing is written if ANY block on the page fails, so a page is never
 *     left half filled.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const RUNNERS = {
  rust: [],
  'rust-errors': ['--errors'],
  'rust-explain': ['--explain'],
};

const FENCE = /^```([^\n]*)\n([\s\S]*?)^```$/gm;

function run(code, lang, dir) {
  const path = join(dir, 'main.rs');
  writeFileSync(path, code, 'utf8');
  const result = spawnSync(
    process.execPath,
    [resolve('scripts/rust-run.js'), ...RUNNERS[lang], path],
    { encoding: 'utf8', timeout: 90_000 },
  );
  return `${result.stdout || ''}${result.stderr || ''}`
    .split('\n')
    .map((line) => line.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n+$/, '');
}

let failed = false;

for (const page of process.argv.slice(2)) {
  const source = readFileSync(page, 'utf8');
  const found = [];
  let match;
  FENCE.lastIndex = 0;
  while ((match = FENCE.exec(source)) !== null) {
    const [lang = ''] = match[1].trim().split(/\s+/);
    found.push({ lang, code: match[2], start: match.index, end: FENCE.lastIndex, raw: match[0] });
  }

  const dir = mkdtempSync(join(tmpdir(), 'fill-rust-'));
  const edits = [];
  const problems = [];
  let filled = 0;

  try {
    for (let i = 0; i < found.length; i += 1) {
      const block = found[i];
      const next = found[i + 1];
      if (!RUNNERS[block.lang] || !next || next.lang !== 'output') continue;

      const output = run(block.code, block.lang, dir);
      const where = `${page} block ${i + 1} (${block.lang})`;

      if (/^rust-run:/m.test(output)) {
        problems.push(`${where}: the RUNNER failed, that is not output:\n${output}`);
        continue;
      }
      if (output.trim() === '') {
        problems.push(`${where}: produced no output at all`);
        continue;
      }
      // `error:` with no code, NOT just `error[Ennnn]:`. Several real borrowck
      // and region errors carry no number at all — "lifetime may not live long
      // enough" is the one this track meets first — and refusing those would
      // push the author towards an example that happens to have a code rather
      // than the one that teaches the point.
      if (block.lang === 'rust-errors' && !/^error(\[E\d{4}\])?:/m.test(output)) {
        problems.push(`${where}: a rust-errors block must produce a compile error:\n${output}`);
        continue;
      }
      // There is deliberately NO "a rust block must not contain error:" guard.
      //
      // It was tried and it was wrong twice over. rust-run.js already refuses
      // a ```rust example that does not compile, and says so with its
      // `rust-run:` prefix, which the check above catches — so the guard was
      // redundant. It was also a false positive waiting to happen: a program
      // is perfectly entitled to PRINT a line beginning with `error:`, and the
      // enums page does exactly that when it matches on a Result and prints
      // `error: not a number`. Guarding on the text of output, rather than on
      // who produced it, cannot tell those apart.

      if (next.code.replace(/\s+$/, '') !== output) filled += 1;
      edits.push({ start: next.start, end: next.end, text: `${'```'}output\n${output}\n${'```'}` });
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  if (problems.length) {
    failed = true;
    for (const problem of problems) console.error(`\n${problem}`);
    console.error(`\n${page}: NOT written (${problems.length} problem(s))`);
    continue;
  }

  let out = source;
  for (const edit of edits.sort((a, b) => b.start - a.start)) {
    out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
  }
  writeFileSync(page, out, 'utf8');
  console.log(`${page}: ${edits.length} claim(s), ${filled} updated`);
}

process.exit(failed ? 1 : 0);
