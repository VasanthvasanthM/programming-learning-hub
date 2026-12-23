/**
 * The target the k6 lessons load-test.
 *
 * Every k6 example on this site runs against THIS server, started by
 * scripts/k6-run.js on a loopback port. Three reasons it is not a public API:
 *
 * - REPRODUCIBLE. A public endpoint's latency, rate limits and uptime all
 *   vary, so the same example would produce different output on different
 *   days and the verifier could never pass.
 * - OFFLINE. The build must not need the internet to check its own examples.
 * - HONEST. Load-testing somebody else's service to illustrate a tutorial is
 *   rude at best. httpbin and the k6 demo site both exist for this, and both
 *   are somebody's bandwidth.
 *
 * The endpoints are documented for readers on /k6/the-practice-api/ — that
 * page and this file must agree, which is why the shapes here are boring and
 * fixed rather than generated.
 */

import { createServer } from 'node:http';

/** Fixed bodies, so data_received is byte-stable across runs. */
const USERS = [
  { id: 1, name: 'Ada Okoye', country: 'NG' },
  { id: 2, name: 'Bruno Sato', country: 'JP' },
  { id: 3, name: 'Chen Yu', country: 'CN' },
];

function json(response, status, body) {
  const text = JSON.stringify(body);
  response.writeHead(status, {
    'Content-Type': 'application/json',
    // A fixed length, so the summary's data_received does not move.
    'Content-Length': Buffer.byteLength(text),
  });
  response.end(text);
}

/**
 * A deliberate delay, for examples about latency and thresholds.
 *
 * Note what this does NOT promise: the measured duration. Even a fixed 50 ms
 * sleep arrives as 50-something milliseconds, and the scheduler decides the
 * something. That is why k6-run.js masks every trend statistic rather than
 * pretending a sleep makes timings reproducible.
 */
function delayed(response, ms, body) {
  setTimeout(() => json(response, 200, body), ms);
}

const server = createServer((request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1');
  const path = url.pathname;

  if (path === '/health') return json(response, 200, { status: 'ok' });
  if (path === '/users') return json(response, 200, { users: USERS });

  if (path.startsWith('/users/')) {
    const id = Number(path.slice('/users/'.length));
    const user = USERS.find((u) => u.id === id);
    return user ? json(response, 200, user) : json(response, 404, { error: 'not found' });
  }

  if (path === '/slow') return delayed(response, 120, { status: 'ok', slow: true });

  // Reports its own internal breakdown via Server-Timing, for the lesson on
  // correlating client-side latency with what the server says it was doing.
  // The durations are FIXED rather than measured: a real server would report
  // its actual timings, but an example that parses them has to produce the
  // same numbers twice or it cannot be verified.
  if (path === '/timed') {
    const text = JSON.stringify({ status: 'ok' });
    response.writeHead(200, {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(text),
      'Server-Timing': 'db;dur=53.2, cache;dur=1.8, app;dur=12.4',
    });
    return response.end(text);
  }

  if (path === '/flaky') {
    // Deterministic by request count, NOT random: a random failure rate makes
    // http_req_failed differ between runs and the example unverifiable.
    server.flakyCount = (server.flakyCount || 0) + 1;
    return server.flakyCount % 4 === 0
      ? json(response, 500, { error: 'server error' })
      : json(response, 200, { status: 'ok' });
  }
  if (path === '/error') return json(response, 500, { error: 'server error' });

  if (path === '/login' && request.method === 'POST') {
    let body = '';
    request.on('data', (chunk) => {
      body += chunk;
    });
    request.on('end', () => {
      let parsed = {};
      try {
        parsed = JSON.parse(body || '{}');
      } catch {
        return json(response, 400, { error: 'invalid json' });
      }
      return parsed.username === 'ada' && parsed.password === 'secret'
        ? json(response, 200, { token: 'test-token-abc123' })
        : json(response, 401, { error: 'invalid credentials' });
    });
    return undefined;
  }

  return json(response, 404, { error: 'not found' });
});

const port = Number(process.argv[2] || 0);
server.listen(port, '127.0.0.1', () => {
  // The runner reads this line to learn the port it was given.
  process.stdout.write(`k6-target ${server.address().port}\n`);
});
