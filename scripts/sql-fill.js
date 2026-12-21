/**
 * Fill in the ```output block after every ```sql block, from a real run.
 *
 *   node scripts/sql-fill.js content/sql/lessons/select.md
 *   node scripts/sql-fill.js content/sql/lessons          # a whole directory
 *
 * WHY THIS IS NOT CHEATING. The site's promise is that a published result is
 * what the database actually returned. Copying a result out of a client by
 * hand and pasting it is the same operation with more opportunities to get a
 * column width wrong — and a wrong width is a failing build that teaches
 * nobody anything.
 *
 * What this tool does NOT do is check that the query demonstrates what the
 * prose says. That still has to be read. verify-examples.js then re-runs
 * everything on every build, so a later change to the dataset or the driver
 * fails loudly rather than silently publishing a stale table.
 *
 * An ```output block that does not follow a ```sql block is left alone, and
 * so are `dataset` and `setup` blocks.
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const PYTHON =
  process.env.PYTHON_BIN || 'C:/Users/vasan/AppData/Local/Programs/Python/Python313/python.exe';
const DRIVER = resolve('scripts/sql-run.py');
const DATASET_PAGE = join('content', 'sql', 'the-sample-database.md');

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

function dataset() {
  return blocks(readFileSync(DATASET_PAGE, 'utf8'))
    .filter((b) => b.lang === 'sql' && b.tags.includes('dataset'))
    .map((b) => b.code)
    .join('\n');
}

const DATA = dataset();
const dir = mkdtempSync(join(tmpdir(), 'sqlfill-'));

function runSql(code, setups) {
  const target = join(dir, 'q.sql');
  writeFileSync(target, code, 'utf8');
  const paths = setups.map((text, i) => {
    const p = join(dir, `s${i}.sql`);
    writeFileSync(p, text, 'utf8');
    return p;
  });
  const result = spawnSync(PYTHON, [DRIVER, target, ...paths], {
    encoding: 'utf8',
    timeout: 20000,
    env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
  });
  return `${result.stdout || ''}${result.stderr || ''}`.replace(/\s+$/, '');
}

const errors = [];

function fillFile(file) {
  const original = readFileSync(file, 'utf8');
  const found = blocks(original);

  // Rebuild from the end so earlier offsets stay valid.
  let text = original;
  let filled = 0;
  let setup = '';

  const setupBefore = [];
  for (const block of found) {
    setupBefore.push(setup);
    if (block.lang === 'sql' && block.tags.includes('setup')) setup += `${block.code}\n`;
  }

  for (let i = found.length - 1; i >= 0; i -= 1) {
    const block = found[i];
    const next = found[i + 1];
    if (block.lang !== 'sql') continue;
    if (block.tags.includes('setup') || block.tags.includes('dataset')) continue;
    if (!next || next.lang !== 'output') continue;

    const setups = block.tags.includes('standalone')
      ? [setupBefore[i]].filter(Boolean)
      : [DATA, setupBefore[i]].filter(Boolean);

    const actual = runSql(block.code, setups);

    // Shout about errors. This tool writes whatever the database returned, so
    // a BROKEN query gets its error recorded as the expected output — and
    // verify-examples.js then passes, because the error really is what
    // happens. That is how "Error: no such table: sizes" once became a
    // published result on the CROSS JOIN page: the tables were defined in a
    // setup block on a DIFFERENT page, and nothing noticed.
    //
    // Several pages show errors deliberately, so this cannot refuse. It is a
    // prompt to go and look.
    if (/^Error: /m.test(actual)) {
      const line = original.slice(0, block.start).split('\n').length;
      errors.push(`${file}:${line} -> ${actual.split('\n')[0]}`);
    }

    const replacement = `\`\`\`output\n${actual}\n\`\`\``;
    text = text.slice(0, next.start) + replacement + text.slice(next.end);
    filled += 1;
  }

  if (text !== original) writeFileSync(file, text, 'utf8');
  return filled;
}

function targets(path) {
  if (statSync(path).isDirectory()) {
    return readdirSync(path)
      .filter((n) => n.endsWith('.md'))
      .map((n) => join(path, n));
  }
  return [path];
}

const input = process.argv[2];
if (!input) {
  console.error('usage: node scripts/sql-fill.js <file.md | directory>');
  process.exit(1);
}

let total = 0;
for (const file of targets(input)) {
  const count = fillFile(file);
  if (count) console.log(`${file}: filled ${count} result${count === 1 ? '' : 's'}`);
  total += count;
}
console.log(`sql-fill — ${total} result block${total === 1 ? '' : 's'} written from real runs`);

if (errors.length) {
  console.warn('');
  console.warn(
    `sql-fill — ${errors.length} block(s) returned an ERROR. Intended, or a broken query?`,
  );
  for (const line of errors) console.warn(`  ! ${line}`);
}
