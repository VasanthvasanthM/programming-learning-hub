/**
 * Fill the ```output blocks of a k6 page from real runs.
 *
 * Same contract as sql-fill.js: write the page with `...` placeholders, run
 * this, and every output block is replaced by what k6 actually printed —
 * already normalised by k6-run.js, so it is byte-stable and will verify.
 *
 * Never write a k6 output block by hand. The summary has a precise layout,
 * and a hand-written one is both wrong and indistinguishable from a real one
 * once it is in the file.
 *
 *   node scripts/k6-fill.js content/k6/thresholds.md
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const RUNNER = resolve('scripts/k6-run.js');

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

function main() {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: node scripts/k6-fill.js <page.md>');
    process.exit(2);
  }

  const original = readFileSync(file, 'utf8');
  const found = blocks(original);
  const dir = mkdtempSync(join(tmpdir(), 'k6fill-'));

  const edits = [];
  const errors = [];
  let filled = 0;

  for (let i = 0; i < found.length; i += 1) {
    const code = found[i];
    const next = found[i + 1];
    if (code.lang !== 'k6' || !next || next.lang !== 'output') continue;

    const scriptPath = join(dir, `example-${i}.js`);
    writeFileSync(scriptPath, code.code, 'utf8');

    const run = spawnSync(process.execPath, [RUNNER, scriptPath], {
      encoding: 'utf8',
      timeout: 180_000,
      maxBuffer: 16 * 1024 * 1024,
    });

    const actual = `${run.stdout || ''}${run.stderr || ''}`.replace(/\s+$/, '');

    // The runner prints "Error: ..." for its own failures — a missing binary,
    // a target that would not start. That is never a page's expected output,
    // so it is reported rather than written.
    if (/^Error: /m.test(actual) || actual === '') {
      const line = original.slice(0, code.blockStart).split('\n').length;
      errors.push(`${file}:${line} -> ${actual.split('\n')[0] || '(no output)'}`);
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

  console.log(`${file}: filled ${filled} result block${filled === 1 ? '' : 's'}`);

  if (errors.length) {
    console.log(`\nk6-fill — ${errors.length} block(s) could not be run:`);
    for (const error of errors) console.log(`  ! ${error}`);
    process.exitCode = 1;
  }
}

main();
