/**
 * Fill the ```output blocks of a TypeScript page from real runs.
 *
 *   node scripts/ts-fill.js content/typescript/lessons/unions.md
 *
 * Same contract as sql-fill.js and k6-fill.js: write the page with `...`
 * placeholders under each example, run this, and every output block is
 * replaced by what the toolchain actually printed.
 *
 * NEVER WRITE A ts-errors BLOCK BY HAND. A tsc diagnostic has an exact shape —
 * `example.ts(1,7): error TS2322: Type 'string' is not assignable to type
 * 'number'.` — and the error code, the line, the column and the wording are
 * all part of it. A hand-written one is wrong in some detail and, once it is
 * in the file, indistinguishable from a real one. The whole point of the
 * ts-errors mode is that the reader sees the diagnostic they will actually
 * get, so a plausible invention is worse here than on any other track.
 *
 * Blocks whose run produced a `ts-run:` line are REPORTED, not written. That
 * prefix means either the runner broke or the example proves nothing (a ```ts
 * that does not compile, a ```ts-errors that does), and neither is a page's
 * expected output.
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const RUNNER = resolve('scripts/ts-run.js');

/** The fences this script fills, and how each is run. */
const MODES = {
  ts: [],
  'ts-errors': ['--errors'],
};

/** Every fenced block, with its language, tags and byte offsets. */
function blocks(markdown) {
  const found = [];
  const fence = /^```([^\n]*)\n([\s\S]*?)^```$/gm;
  let match = fence.exec(markdown);
  while (match) {
    const [lang = '', ...tags] = match[1].trim().split(/\s+/);
    found.push({
      lang,
      tags,
      code: match[2],
      start: match.index + match[0].indexOf('\n') + 1,
      end: match.index + match[0].lastIndexOf('```'),
      blockStart: match.index,
    });
    match = fence.exec(markdown);
  }
  return found;
}

/**
 * The same normalisation verify-examples.js applies to every language.
 *
 * Without it, a filled block carries Node's own frames and version footer and
 * then fails the very check it was filled for — the fill and the verify must
 * agree on what counts as output.
 */
function stripNodeNoise(text) {
  return text
    .split('\n')
    .filter((line) => !/^\s+at (node:|async )/.test(line) && !/^\s+at .*\(node:/.test(line))
    .filter((line) => !/^Node\.js v\d/.test(line))
    .map((line) => line.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n+$/, '');
}

function main() {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: node scripts/ts-fill.js <page.md>');
    process.exit(2);
  }

  const original = readFileSync(file, 'utf8');
  const found = blocks(original);
  const dir = mkdtempSync(join(tmpdir(), 'tsfill-'));

  const edits = [];
  const errors = [];
  let filled = 0;

  for (let i = 0; i < found.length; i += 1) {
    const code = found[i];
    const next = found[i + 1];
    if (!(code.lang in MODES) || !next || next.lang !== 'output') continue;

    const scriptPath = join(dir, `example-${i}.ts`);
    writeFileSync(scriptPath, code.code, 'utf8');

    const run = spawnSync(
      process.execPath,
      [RUNNER, ...MODES[code.lang], scriptPath],
      { encoding: 'utf8', timeout: 60_000, maxBuffer: 16 * 1024 * 1024 },
    );

    const actual = stripNodeNoise(`${run.stdout || ''}${run.stderr || ''}`);
    const line = original.slice(0, code.blockStart).split('\n').length;

    // `ts-run:` is the runner's own channel — a broken harness, or an example
    // that demonstrates nothing. Never a page's expected output.
    if (/^ts-run: /m.test(actual)) {
      errors.push(`${file}:${line} [${code.lang}] -> ${actual.split('\n').slice(0, 4).join('\n      ')}`);
      continue;
    }
    // A ```ts example that prints nothing is legitimate (a page can be about
    // the types alone), but then it should carry no output block at all.
    if (actual === '') {
      errors.push(`${file}:${line} [${code.lang}] -> printed nothing; remove the output block`);
      continue;
    }

    edits.push({ start: next.start, end: next.end, text: `${actual}\n` });
    filled += 1;
  }

  if (edits.length) {
    let updated = original;
    // Back to front, so earlier offsets stay valid.
    for (const edit of edits.sort((a, b) => b.start - a.start)) {
      updated = updated.slice(0, edit.start) + edit.text + updated.slice(edit.end);
    }
    writeFileSync(file, updated, 'utf8');
  }

  console.log(`${file}: filled ${filled} output block${filled === 1 ? '' : 's'}`);

  if (errors.length) {
    console.log(`\nts-fill — ${errors.length} block(s) could not be filled:`);
    for (const error of errors) console.log(`  ! ${error}`);
    process.exitCode = 1;
  }
}

main();
