/**
 * Fill the ```output blocks of a React page from real renders.
 *
 *   node scripts/react-fill.js content/react/lessons/keys.md
 *
 * Same contract as sql-fill.js, k6-fill.js and ts-fill.js: write the page with
 * `...` placeholders, run this, and every output block is replaced by what
 * React actually produced.
 *
 * NEVER WRITE A REACT WARNING BY HAND. React 19 changed the wording of several
 * warnings from React 18, and the two are not interchangeable — the key
 * warning alone differs between the server renderer and the browser, which is
 * a fact worth teaching and impossible to get right from memory. Anything
 * copied from a tutorial written against 18 will be wrong and will look
 * plausible.
 *
 * Blocks whose run produced a `react-run:` line are REPORTED, not written.
 * That prefix means the runner itself failed, or the example does not
 * typecheck, and neither is a page's expected output.
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const RUNNER = resolve('scripts/react-run.js');

/** The fences this script fills, and how each is run. */
const MODES = {
  react: [],
  'react-dom': ['--browser'],
  'react-errors': ['--errors'],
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

/** The same Node-noise filter verify-examples.js applies to every language. */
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
    console.error('usage: node scripts/react-fill.js <page.md>');
    process.exit(2);
  }

  const original = readFileSync(file, 'utf8');
  const found = blocks(original);
  const dir = mkdtempSync(join(tmpdir(), 'reactfill-'));

  const edits = [];
  const errors = [];
  let filled = 0;

  for (let i = 0; i < found.length; i += 1) {
    const code = found[i];
    const next = found[i + 1];
    if (!(code.lang in MODES) || !next || next.lang !== 'output') continue;

    const scriptPath = join(dir, `example-${i}.tsx`);
    writeFileSync(scriptPath, code.code, 'utf8');

    const run = spawnSync(process.execPath, [RUNNER, ...MODES[code.lang], scriptPath], {
      encoding: 'utf8',
      // A browser example launches Chrome, which is slower than any other
      // runner here.
      timeout: 120_000,
      maxBuffer: 64 * 1024 * 1024,
    });

    const actual = stripNodeNoise(`${run.stdout || ''}${run.stderr || ''}`);
    const line = original.slice(0, code.blockStart).split('\n').length;

    if (/^react-run: /m.test(actual)) {
      errors.push(
        `${file}:${line} [${code.lang}] -> ${actual.split('\n').slice(0, 5).join('\n      ')}`,
      );
      continue;
    }

    // A module-resolution failure is never a React example's real output: the
    // harness controls resolution entirely, so this can only mean the harness
    // is broken. It is called out separately because such a crash happens
    // inside the EXAMPLE's process, where the react-run: prefix cannot reach —
    // a refactor that passed `undefined` to node once wrote
    // "Cannot find module 'undefined'" into four pages as their expected
    // output, and every one of them would have verified green forever.
    if (/Cannot find module|MODULE_NOT_FOUND|ERR_MODULE_NOT_FOUND/.test(actual)) {
      errors.push(
        `${file}:${line} [${code.lang}] -> module resolution failed, which is a ` +
          `broken harness rather than a result:\n      ${actual.split('\n')[0]}`,
      );
      continue;
    }
    if (actual === '') {
      errors.push(`${file}:${line} [${code.lang}] -> produced nothing`);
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
    console.log(`\nreact-fill — ${errors.length} block(s) could not be filled:`);
    for (const error of errors) console.log(`  ! ${error}`);
    process.exitCode = 1;
  }
}

main();
