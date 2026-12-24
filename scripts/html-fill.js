/**
 * Fill in the ```output block after every ```html block, from a real render.
 *
 *   node scripts/html-fill.js content/html/lessons/tables.md
 *   node scripts/html-fill.js content/css/lessons            # a whole directory
 *
 * WHY THIS IS NOT CHEATING. The site's promise is that a published number is
 * what the browser actually computed. Reading 333.328px off a DevTools panel
 * and typing it into a page is the same operation with more chances to drop a
 * digit — and a dropped digit is a failing build that teaches nobody anything.
 * Hand-copying measured pixel values is how wrong numbers ship.
 *
 * What this tool does NOT do is check that the example demonstrates what the
 * prose says. That still has to be read. verify-examples.js then re-renders
 * everything on every build, so a later change to a stylesheet, to the
 * runner, or to Chrome itself fails loudly rather than silently publishing a
 * stale measurement.
 *
 * An ```output block that does not follow an ```html block is left alone.
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const RUNNER = resolve('scripts/html-run.js');

const FENCE = /^```([^\n]*)\n([\s\S]*?)^```$/gm;

function blocks(markdown) {
  const found = [];
  let match;
  FENCE.lastIndex = 0;
  while ((match = FENCE.exec(markdown)) !== null) {
    const [lang = '', ...tags] = match[1].trim().split(/\s+/);
    found.push({
      lang,
      tags,
      info: match[1],
      code: match[2],
      start: match.index,
      end: match.index + match[0].length,
    });
  }
  return found;
}

const dir = mkdtempSync(join(tmpdir(), 'htmlfill-'));

/**
 * Run one example.
 *
 * The runner's FAILURES must never become a page's claimed output. A Chrome
 * timeout printed "html-run: Chrome did not finish" into an ```output block
 * once, and verify-examples then re-ran the same failure and called it a
 * match — a page that claimed a crash, verified forever. So a non-zero exit,
 * a spawn error, empty output, or anything the runner prefixed with
 * "html-run:" is reported as a failure and the block is LEFT ALONE.
 */
function runHtml(code) {
  const target = join(dir, 'example.html');
  writeFileSync(target, code, 'utf8');
  const result = spawnSync(process.execPath, [RUNNER, target], {
    encoding: 'utf8',
    timeout: 60000,
  });
  const text = `${result.stdout || ''}${result.stderr || ''}`.replace(/\s+$/, '');
  const failed =
    result.error != null || result.status !== 0 || text === '' || /^html-run:/m.test(text);
  return { text, failed };
}

/** Results that are almost certainly an authoring mistake, not a measurement. */
const SUSPECT = [
  ['no [data-measure]', 'the example measures nothing'],
  ['VIEWPORT MISMATCH', 'the viewport was not the pinned size'],
  ['(no such property)', 'a property name is misspelled'],
  ['could not start Chrome', 'Chrome did not launch'],
  ['no #verify-output', 'the page did not finish rendering'],
];

const suspicious = [];

function fillFile(file) {
  const original = readFileSync(file, 'utf8');
  const found = blocks(original);

  // Rebuild from the end, so the offsets of earlier blocks stay valid.
  let text = original;
  let filled = 0;

  for (let i = found.length - 1; i >= 0; i -= 1) {
    const block = found[i];
    const next = found[i + 1];
    if (block.lang !== 'html') continue;
    if (!next || next.lang !== 'output') continue;

    const { text: actual, failed } = runHtml(block.code);

    // A failed run is not a measurement. Leave whatever the page claims in
    // place, so the next verify-examples run compares against the real claim
    // rather than against the crash.
    if (failed) {
      const firstLine = actual.split(/\r?\n/)[0] || 'no output at all';
      suspicious.push(`${file}: the runner failed, block left unchanged — ${firstLine}`);
      continue;
    }

    for (const [needle, why] of SUSPECT) {
      if (actual.includes(needle)) suspicious.push(`${file}: ${why}`);
    }

    text = `${text.slice(0, next.start)}\`\`\`output\n${actual}\n\`\`\`${text.slice(next.end)}`;
    filled += 1;
  }

  if (text !== original) writeFileSync(file, text, 'utf8');
  return filled;
}

function targets(path) {
  if (statSync(path).isDirectory()) {
    return readdirSync(path)
      .filter((name) => name.endsWith('.md'))
      .sort()
      .map((name) => join(path, name));
  }
  return [path];
}

const input = process.argv[2];
if (!input) {
  console.error('usage: node scripts/html-fill.js <file.md | directory>');
  process.exit(1);
}

let total = 0;
for (const file of targets(input)) {
  const count = fillFile(file);
  if (count) console.log(`${file}: filled ${count} measurement${count === 1 ? '' : 's'}`);
  total += count;
}
console.log(
  `html-fill — ${total} measurement block${total === 1 ? '' : 's'} written from real renders`,
);

if (suspicious.length) {
  console.warn(`\nhtml-fill — ${suspicious.length} block(s) look wrong rather than surprising:`);
  for (const line of suspicious) console.warn(`  ! ${line}`);
  process.exit(1);
}
