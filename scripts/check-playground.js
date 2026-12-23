/**
 * Prove the SQL playground actually runs, in a real browser.
 *
 * Nothing else in this build can. `npm run check` validates markup and links,
 * `verify-examples` runs SQL in Python's sqlite3, and both pass while the
 * playground is completely broken — because every failure mode here is
 * runtime-only:
 *
 * - a CSP that blocks WebAssembly (the page loads, Run does nothing)
 * - a worker URL that 404s (same)
 * - locateFile pointing at the unhashed .wasm name (same)
 * - a cross-origin Worker, which throws and no header fixes
 *
 * So this serves the built site over HTTP, drives headless Chrome over the
 * DevTools protocol, presses Run, and asserts that real rows come back.
 *
 * HTTP rather than file:// on purpose: a worker needs a real origin, and the
 * playground's CSP is a header rather than a meta tag.
 */

import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  // The one that matters: a .wasm served as octet-stream fails
  // instantiateStreaming, which is a silent fallback at best.
  '.wasm': 'application/wasm',
};

const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];

function chromePath() {
  for (const candidate of CHROME_CANDIDATES) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  return 'chrome';
}

/**
 * Serve the built site, applying the playground's CSP.
 *
 * The real headers come from _headers, which only Cloudflare Pages reads. If
 * this server did not apply the same policy, the check would pass against a
 * permissive origin and tell us nothing about production.
 */
function serve(csp) {
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost');
    let path = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
    if (path === '' || path.endsWith('/')) path = join(path, 'index.html');
    if (!existsSync(path) || !statSync(path).isFile()) {
      const indexed = join(path, 'index.html');
      if (existsSync(indexed)) path = indexed;
      else {
        response.writeHead(404);
        response.end('not found');
        return;
      }
    }

    const headers = { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream' };
    if (url.pathname.startsWith('/sql/playground')) {
      headers['Content-Security-Policy'] = csp;
    }
    response.writeHead(200, headers);
    createReadStream(path).pipe(response);
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

/** The playground CSP exactly as generate-sitemap.js writes it to _headers. */
function playgroundCspFromHeaders() {
  const text = readFileSync('_headers', 'utf8');
  const block = text.split('\n\n').find((part) => part.startsWith('/sql/playground'));
  if (!block) throw new Error('_headers has no /sql/playground block — run the build first.');
  const line = block.split('\n').find((l) => l.includes('Content-Security-Policy'));
  return line.slice(line.indexOf(':') + 1).trim();
}

// --------------------------------------------------------------- DevTools

async function connect(port) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await response.json();
      const page = targets.find((t) => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {
      /* Chrome is still starting. */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Chrome never exposed a DevTools target.');
}

/** A minimal DevTools client: send a command, await the matching reply. */
function client(socketUrl) {
  const socket = new WebSocket(socketUrl);
  const pending = new Map();
  let nextId = 1;
  const consoleErrors = [];

  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
      return;
    }
    // CSP violations and worker failures surface here and nowhere else.
    if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
      consoleErrors.push(message.params.entry.text);
    }
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      consoleErrors.push(message.params.args.map((a) => a.value ?? a.description).join(' '));
    }
  });

  const ready = new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve);
    socket.addEventListener('error', () => reject(new Error('DevTools socket failed.')));
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId;
      nextId += 1;
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });

  return { ready, send, consoleErrors, close: () => socket.close() };
}

/** Evaluate an expression in the page and return its JSON value. */
async function evaluate(cdp, expression) {
  const result = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || 'evaluation threw');
  }
  return result.result.value;
}

// ------------------------------------------------------------------- main

async function main() {
  if (!existsSync('sql/playground/index.html')) {
    throw new Error('sql/playground/index.html is missing — run `npm run build` first.');
  }

  const csp = playgroundCspFromHeaders();
  if (!csp.includes("'wasm-unsafe-eval'")) {
    throw new Error(`The playground CSP does not allow WebAssembly:\n  ${csp}`);
  }

  const { server, port } = await serve(csp);
  const profile = mkdtempSync(join(tmpdir(), 'pgcheck-'));
  const debugPort = 9222 + Math.floor(Math.random() * 500);

  const chrome = spawn(
    chromePath(),
    [
      '--headless=new',
      '--disable-gpu',
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-sync',
      '--mute-audio',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  const failures = [];
  let cdp = null;

  try {
    cdp = client(await connect(debugPort));
    await cdp.ready;
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Page.enable');

    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/sql/playground/` });
    // Wait for the controller to enable the Run button, which it only does
    // after confirming WebAssembly exists.
    await evaluate(
      cdp,
      `new Promise((resolve, reject) => {
         const started = Date.now();
         const tick = () => {
           const run = document.querySelector('[data-run]');
           if (run && !run.disabled) return resolve(true);
           if (Date.now() - started > 15000) return reject(new Error('Run never became enabled'));
           setTimeout(tick, 100);
         };
         tick();
       })`,
    );

    /** Put SQL in the editor, press Run, and wait for the output to change. */
    const run = async (sql, timeoutMs = 40_000) =>
      evaluate(
        cdp,
        `(async () => {
           const root = document.querySelector('[data-playground]');
           const editor = root.querySelector('[data-sql-input]');
           const out = root.querySelector('[data-output]');
           const status = root.querySelector('[data-status]');
           editor.value = ${JSON.stringify(sql)};
           out.innerHTML = '';
           root.querySelector('[data-run]').click();
           const started = Date.now();
           while (Date.now() - started < ${timeoutMs}) {
             if (out.innerHTML !== '') {
               return { html: out.innerHTML, status: status.textContent, kind: status.dataset.kind };
             }
             await new Promise((r) => setTimeout(r, 100));
           }
           return { html: '', status: status.textContent, kind: status.dataset.kind };
         })()`,
      );

    // 1. The engine loads at all, and reports a real version.
    const version = await run('SELECT sqlite_version() AS version;');
    if (!/<table/.test(version.html)) {
      failures.push(`No result table for sqlite_version(). Status: "${version.status}"\n  ${version.html.slice(0, 300)}`);
    } else if (!/3\.\d+\.\d+/.test(version.html)) {
      failures.push(`sqlite_version() returned no version string:\n  ${version.html.slice(0, 300)}`);
    } else {
      console.log(`  engine loaded — ${version.html.match(/3\.\d+\.\d+/)[0]}`);
    }

    // 2. DDL, DML and a join all work against a real database.
    const schema = await run(
      "CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT NOT NULL) STRICT;" +
        " INSERT INTO t VALUES (1, 'Ada'), (2, 'Bruno');" +
        ' SELECT COUNT(*) AS rows FROM t;',
    );
    if (!/<table/.test(schema.html) || !/>2</.test(schema.html)) {
      failures.push(`CREATE + INSERT + SELECT did not return 2:\n  ${schema.html.slice(0, 300)}`);
    } else {
      console.log('  DDL and DML work');
    }

    // 3. A window function — the headline feature of this track.
    const window = await run(
      'SELECT name, ROW_NUMBER() OVER (ORDER BY id) AS rn FROM t ORDER BY id;',
    );
    if (!/Ada/.test(window.html) || !/Bruno/.test(window.html)) {
      failures.push(`Window function query lost rows:\n  ${window.html.slice(0, 300)}`);
    } else {
      console.log('  window functions work');
    }

    // 4. An error is reported as SQLite's own message, not swallowed.
    const broken = await run('SELECT * FROM no_such_table;');
    if (!/no such table/.test(broken.html)) {
      failures.push(`A bad query did not surface SQLite's message:\n  ${broken.html.slice(0, 300)}`);
    } else {
      console.log("  errors surface SQLite's own message");
    }

    // 5. Nothing was blocked. A CSP violation appears only here.
    const blocked = cdp.consoleErrors.filter(
      (text) => /Content Security Policy|Refused to|SecurityError/i.test(text),
    );
    if (blocked.length) {
      failures.push(`The browser blocked something:\n  ${blocked.join('\n  ')}`);
    } else {
      console.log('  no CSP violations');
    }
  } finally {
    if (cdp) cdp.close();
    chrome.kill();
    server.close();
    // Chrome can still hold the profile for a moment on Windows; a failure to
    // delete a temp directory must not fail the check.
    try {
      rmSync(profile, { recursive: true, force: true });
    } catch {
      /* left behind on purpose rather than crashing */
    }
  }

  if (failures.length) {
    console.error(`\ncheck:playground — ${failures.length} failure(s):\n`);
    for (const failure of failures) console.error(`  ✗ ${failure}\n`);
    process.exitCode = 1;
    return;
  }

  console.log('\ncheck:playground — SQLite runs in the browser, under the production CSP');
}

main().catch((error) => {
  console.error(`check:playground — ${error.message}`);
  process.exitCode = 1;
});
