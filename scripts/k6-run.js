/**
 * Run one k6 script and print a summary that is byte-stable across runs.
 *
 * Called by scripts/verify-examples.js, so a ```k6 block followed by an
 * ```output block is a CLAIM, checked on every build like every other
 * language here.
 *
 * ## The problem this file exists to solve
 *
 * k6's summary is not reproducible. Running the SAME script against the SAME
 * server twice differs in exactly two places — measured by diffing two runs
 * rather than by guessing:
 *
 *   1. rate suffixes          "443.16812/s", "88 kB/s"
 *   2. trend statistics       avg= min= med= max= p(90)= p(95)=
 *
 * Everything else is identical: the counts, the check names, the pass/fail
 * lines, the threshold verdicts, and data_sent/data_received in bytes.
 *
 * So those two things are MASKED and the rest is compared exactly. That keeps
 * the site's promise — every example was really run — without pretending a
 * latency percentile is a fact about the code. The mask is visible on the
 * page, so a reader can see which numbers are theirs to measure rather than
 * being shown a number that looks authoritative and is not.
 *
 * What is NOT done: masking the counts. If an example claims 10 checks and
 * k6 performs 9, that must fail, because it is a claim about the script.
 */

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Relative to THIS FILE, not to the working directory. verify-examples.js
// runs each example with cwd set to a temporary directory, so a cwd-relative
// path here resolves into the temp dir, the target server never starts, and
// the only symptom is a ten-second timeout that names nothing.
const TARGET = join(dirname(fileURLToPath(import.meta.url)), 'k6-target.mjs');

/** Where k6 lives. winget installs it outside PATH for non-login shells. */
const K6_CANDIDATES = [
  process.env.K6_BIN,
  'k6',
  'C:/Program Files/k6/k6.exe',
  'C:/Program Files (x86)/k6/k6.exe',
  '/usr/bin/k6',
  '/usr/local/bin/k6',
];

function k6Path() {
  for (const candidate of K6_CANDIDATES) {
    if (!candidate) continue;
    if (candidate.includes('/') && existsSync(candidate)) return candidate;
    if (!candidate.includes('/')) {
      const probe = spawnSync(candidate, ['version'], { encoding: 'utf8' });
      if (probe.status === 0) return candidate;
    }
  }
  return null;
}

/**
 * Extra k6 flags an example may ask for, declared in the script itself:
 *
 *   // k6-flags: --summary-mode=full
 *
 * This exists for ONE reason: k6's default summary omits the whole HTTP
 * timing breakdown (http_req_waiting, http_req_blocked, and the rest), and a
 * lesson about reading the summary has to show those for real rather than
 * quote them from memory.
 *
 * Deliberately restricted to --summary-mode. A general "run with any flags"
 * hook would let a page quietly change how it is verified — turning
 * thresholds off, say — which is the one thing this pipeline must not permit.
 */
function declaredFlags(scriptPath) {
  const match = /^\/\/\s*k6-flags:\s*(.+)$/m.exec(readFileSync(scriptPath, 'utf8'));
  if (!match) return [];

  const flags = match[1].trim().split(/\s+/);
  for (const flag of flags) {
    if (!/^--summary-mode=(compact|full|legacy)$/.test(flag)) {
      throw new Error(
        `k6-flags only permits --summary-mode=compact|full|legacy, got "${flag}"`,
      );
    }
  }
  return flags;
}

/**
 * Start the target server and resolve with its port.
 *
 * Port 0 so two builds, or a build and a dev server, cannot collide.
 */
function startTarget() {
  return new Promise((resolvePort, reject) => {
    const child = spawn(process.execPath, [TARGET, '0'], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    // Keep the child's stderr, so a failure to start reports its CAUSE rather
    // than only the timeout. A bare "did not start within 10s" sent me
    // looking at the server when the real fault was a path.
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });

    const timer = setTimeout(() => {
      child.kill();
      reject(
        new Error(
          `the k6 target server did not start within 10s${
            stderr ? `:\n${stderr.trim()}` : ' and printed nothing to stderr'
          }`,
        ),
      );
    }, 10_000);

    child.stdout.on('data', (chunk) => {
      const match = /k6-target (\d+)/.exec(String(chunk));
      if (match) {
        clearTimeout(timer);
        resolvePort({ child, port: Number(match[1]) });
      }
    });

    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

/**
 * Replace the two volatile things with fixed placeholders.
 *
 * Deliberately narrow. A broad "mask every number" would also hide the counts,
 * which are the part worth asserting.
 */
function normalise(text, scriptPath) {
  // k6 prints the script's own path inside stack traces, as a file:// URL.
  // The script we run is a TEMPORARY file, so that path is specific to one
  // run on one machine — and k6-fill.js would otherwise bake it into the page,
  // where it could never match again. Replaced here, at the source, rather
  // than relying on a downstream normaliser that was written for Python.
  const slashed = scriptPath.split(/[\\/]/).join('/');
  const stable = '/path/to/example.js';

  return (
    text
      .split(`file:///${slashed}`)
      .join(stable)
      .split(`file://${slashed}`)
      .join(stable)
      .split(slashed)
      .join(stable)
      .split(scriptPath)
      .join(stable)
      // Trend statistics: avg=946.16µs min=521.5µs med=1.09ms p(95)=1.32ms
      .replace(/\b(avg|min|med|max|p\(\d+(?:\.\d+)?\))=\s*[\d.]+(?:ns|µs|ms|s)\b/g, '$1=<t>')
      // Throughput suffixes: 443.16812/s
      .replace(/\b\d+(?:\.\d+)?\/s\b/g, '<rate>/s')
      // Byte-rate suffixes: 88 kB/s, 32 kB/s
      .replace(/\b\d+(?:\.\d+)?\s(?:B|kB|MB|GB)\/s\b/g, '<rate>')
      // The wall-clock line k6 prints for a timed run.
      .replace(/\brunning \([\dhms.]+\)/g, 'running (<elapsed>)')
      // The `vus` GAUGE — not `vus_max`, which is configuration and stable.
      // k6 samples this gauge periodically, so on a short test it may be
      // sampled once, or never, and the summary then reports the VU count at
      // whatever instant that was: two runs of one script gave
      // "vus: 0 min=0 max=0" and "vus: 1 min=1 max=1". Even min/max are
      // unstable, because they are the min/max of the SAMPLES, not of the
      // real VU count. `vus_max` is left exactly as printed: that one IS a
      // claim about the script and worth asserting.
      .replace(/^(\s*vus\.+:)\s*\d+\s+min=\d+\s+max=\d+\s*$/gm, '$1 <vus>')
      // When a threshold is crossed, k6 logs a TIMESTAMPED error line to
      // stderr. The message is the useful part and the clock is not — and
      // several lessons fail a threshold on purpose, so this line appears in
      // their expected output and would otherwise differ every single run.
      .replace(/^time="[^"]*"\s+/gm, '')
      // k6 pads each column to the width of the value it is printing, so a
      // masked line's alignment still depends on the number that was masked:
      // "max=1.35ms p(90)=..." and "max=10.53ms p(90)=..." pad differently,
      // and two runs of the same script then differ by whitespace alone.
      // Collapse runs of spaces on masked lines ONLY, leaving the alignment
      // of the count lines — which is stable — exactly as k6 printed it.
      .split('\n')
      .map((line) => {
        // Collapse padding on any METRIC ROW ("name.......: values"), not
        // only on masked ones. k6 sizes each stat column to the widest value
        // in the whole table, so a row whose own values are fixed — a custom
        // Trend with hand-chosen numbers, say — is still padded according to
        // the real timings on the iteration_duration row beside it. Masking
        // those timings afterwards leaves padding whose width came from a
        // number that is no longer visible, and two runs then differ by
        // whitespace alone. The padding is never semantic, so it goes.
        // Matches the dotted leader itself rather than the metric name, so
        // tagged sub-rows ("  { phase:expected }.........: ...") are covered
        // too — their names contain spaces and colons.
        const isMetricRow = /\.{3,}:/.test(line);
        if (!isMetricRow && !/<t>|<rate>/.test(line)) return line.replace(/\s+$/, '');
        // Keep the leading indent — it carries k6's section structure — and
        // collapse only the interior padding, which is the part whose width
        // came from a number that is no longer there.
        const indent = /^\s*/.exec(line)[0];
        return (indent + line.slice(indent.length).replace(/ {2,}/g, ' ')).replace(/\s+$/, '');
      })
      .join('\n')
      .trim()
  );
}

async function main() {
  const script = process.argv[2];
  if (!script) {
    console.error('usage: node scripts/k6-run.js <script.js>');
    process.exit(2);
  }

  const k6 = k6Path();
  if (!k6) {
    // Loud, not skipped. A missing binary that silently produced no output
    // would let an unverified example pass as verified, which is the one
    // failure this whole pipeline exists to prevent.
    console.error(
      'k6 is not installed, so k6 examples cannot be verified.\n' +
        '  winget install --id GrafanaLabs.k6 --exact\n' +
        '  or set K6_BIN to the binary.',
    );
    process.exit(3);
  }

  const { child, port } = await startTarget();

  try {
    const run = spawnSync(
      k6,
      [
        'run',
        '--quiet', // no progress bar
        '--no-color', // no ANSI escapes in captured output
        '--no-usage-report', // no network call on every example
        // The script reads this rather than hard-coding a port, so the
        // ephemeral port never leaks into a page's expected output.
        '-e',
        `BASE=http://127.0.0.1:${port}`,
        ...declaredFlags(script),
        script,
      ],
      { encoding: 'utf8', timeout: 120_000, maxBuffer: 16 * 1024 * 1024 },
    );

    if (run.error) throw run.error;

    // k6 exits non-zero when a THRESHOLD fails, which several lessons
    // demonstrate on purpose. So a non-zero exit is not an error here — the
    // summary it printed is the output, and the threshold verdict inside it
    // is what the page is claiming.
    const output = `${run.stdout || ''}${run.stderr || ''}`;
    process.stdout.write(`${normalise(output, script)}\n`);
  } finally {
    child.kill();
  }
}

main().catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exit(1);
});
