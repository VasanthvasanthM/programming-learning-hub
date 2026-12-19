/**
 * A static server for looking at the built site locally.
 *
 *   npm run dev     # build, then serve
 *   npm run serve   # serve what is already built
 *
 * Port 4180 is this project's own. Several of these sites get left running at
 * once, and a shared default is worse than a crash: the port answers and
 * silently serves the PREVIOUS project's site, which has cost real debugging
 * time in this estate more than once. On EADDRINUSE it scans upward rather
 * than dying.
 *
 * The success handler is registered ONCE, with `server.on('listening')`, and
 * reads `server.address().port`. Passing a callback to each `listen()` attempt
 * instead makes a retry announce every port it tried, because a failed attempt
 * never consumes its own callback.
 */

import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const DEFAULT_PORT = 4180;
const MAX_ATTEMPTS = 20;
const ROOT = resolve('.');

/** Only the types this site actually serves. */
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function resolvePath(urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0]);
  // normalize() first, then confirm the result is still inside ROOT: a path
  // containing ../ must not be able to read the rest of the disk.
  const candidate = resolve(join(ROOT, normalize(decoded)));
  if (!candidate.startsWith(ROOT)) return null;

  if (existsSync(candidate) && statSync(candidate).isDirectory()) {
    const index = join(candidate, 'index.html');
    return existsSync(index) ? index : null;
  }
  if (existsSync(candidate)) return candidate;

  // `/python/variables` with no trailing slash.
  const asDir = join(candidate, 'index.html');
  if (existsSync(asDir)) return asDir;

  return null;
}

const server = createServer((request, response) => {
  const path = resolvePath(request.url || '/');

  if (!path) {
    const notFound = join(ROOT, '404.html');
    response.writeHead(404, { 'Content-Type': TYPES['.html'] });
    if (existsSync(notFound)) {
      createReadStream(notFound).pipe(response);
    } else {
      response.end('<h1>404</h1>');
    }
    return;
  }

  response.writeHead(200, {
    'Content-Type': TYPES[extname(path).toLowerCase()] || 'application/octet-stream',
    // No caching locally: a stale asset while iterating on CSS is the whole
    // reason this server exists.
    'Cache-Control': 'no-store',
  });
  createReadStream(path).pipe(response);
});

let attempt = 0;

server.on('listening', () => {
  const { port } = server.address();
  console.log(`serving ${ROOT}`);
  console.log(`  http://localhost:${port}/`);
  if (port !== DEFAULT_PORT) {
    console.log(`  (${DEFAULT_PORT} was busy — another site in this estate is probably running)`);
  }
});

server.on('error', (error) => {
  if (error.code !== 'EADDRINUSE') throw error;
  attempt += 1;
  if (attempt >= MAX_ATTEMPTS) {
    console.error(`no free port between ${DEFAULT_PORT} and ${DEFAULT_PORT + MAX_ATTEMPTS - 1}`);
    process.exit(1);
  }
  server.listen(DEFAULT_PORT + attempt);
});

server.listen(DEFAULT_PORT);
