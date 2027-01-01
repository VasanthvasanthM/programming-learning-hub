/**
 * The icon and the social card.
 *
 * A dependency-free PNG encoder rather than sharp or resvg: the images are a
 * few flat shapes, the whole encoder is forty lines, and adding a native
 * dependency to draw a rectangle is a bad trade for a static site.
 *
 * The DESIGN here is this project's own. The asset generator is the one file
 * in this estate whose staleness no grep can catch, because the wrongness is
 * pictorial — a loan calculator's bar chart once shipped as a children's
 * game's icon. So this draws a terminal prompt mark and nothing borrowed.
 */

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';

import { contentHash, hashedName, MANIFEST_PATH, minifyCss, minifyJs } from './assets.js';
import { deflateSync } from 'node:zlib';

// ------------------------------------------------------------- PNG encoding

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let crc = -1;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

/** Encode an RGBA buffer as a PNG: colour type 6, 8 bits, no interlacing. */
function encodePng(width, height, rgba) {
  const stride = width * 4;
  // One filter byte (0 = none) in front of every scanline.
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // deflate
  ihdr[11] = 0; // adaptive filtering
  ihdr[12] = 0; // no interlace

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------------- canvas

function canvas(width, height, background) {
  const pixels = Buffer.alloc(width * height * 4);
  const fill = (x, y, [r, g, b, a = 255]) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (y * width + x) * 4;
    // Source-over, so a translucent shape over a filled background blends
    // rather than punching a hole in it.
    const alpha = a / 255;
    pixels[i] = Math.round(pixels[i] * (1 - alpha) + r * alpha);
    pixels[i + 1] = Math.round(pixels[i + 1] * (1 - alpha) + g * alpha);
    pixels[i + 2] = Math.round(pixels[i + 2] * (1 - alpha) + b * alpha);
    pixels[i + 3] = Math.max(pixels[i + 3], a);
  };

  const rect = (x, y, w, h, colour) => {
    for (let dy = 0; dy < h; dy += 1) for (let dx = 0; dx < w; dx += 1) fill(x + dx, y + dy, colour);
  };

  /** A line of given thickness, used for the chevron's two strokes. */
  const line = (x1, y1, x2, y2, thickness, colour) => {
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) * 2;
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const cx = Math.round(x1 + (x2 - x1) * t);
      const cy = Math.round(y1 + (y2 - y1) * t);
      const half = Math.floor(thickness / 2);
      rect(cx - half, cy - half, thickness, thickness, colour);
    }
  };

  rect(0, 0, width, height, background);

  return { pixels, rect, line, png: () => encodePng(width, height, pixels) };
}

// ------------------------------------------------------------------ palette

const INK = [15, 18, 22, 255];
const PAPER = [255, 255, 255, 255];
const ACCENT = [37, 99, 235, 255];
const MUTED = [91, 100, 114, 255];

/**
 * The mark: a terminal prompt — a chevron and an underscore.
 *
 * Chosen because it reads at 16px as well as at 512px, says "code" without a
 * language's logo, and contains no text to translate or to go stale.
 */
function drawMark(art, cx, cy, size, colour) {
  const thickness = Math.max(2, Math.round(size * 0.14));
  const arm = Math.round(size * 0.42);

  // ">"
  art.line(cx - arm, cy - arm, cx, cy, thickness, colour);
  art.line(cx, cy, cx - arm, cy + arm, thickness, colour);

  // "_"
  art.rect(
    cx + Math.round(size * 0.12),
    cy + arm - thickness,
    Math.round(size * 0.52),
    thickness,
    colour,
  );
}

function buildIcon(size) {
  const art = canvas(size, size, INK);
  drawMark(art, Math.round(size * 0.42), Math.round(size * 0.5), size, PAPER);
  // Accent underline, so the icon is not monochrome at a glance.
  art.rect(
    Math.round(size * 0.18),
    Math.round(size * 0.84),
    Math.round(size * 0.64),
    Math.max(2, Math.round(size * 0.05)),
    ACCENT,
  );
  return art.png();
}

/**
 * The social card, 1200x630.
 *
 * Deliberately text-free. Drawing a wordmark would mean carrying a bitmap font
 * table in this repo, and a card whose text is baked in goes stale the moment
 * the site is renamed — which it will be, since the brand is still undecided.
 * The share card therefore carries the mark and the palette, and the headline
 * comes from og:title where it is always current.
 */
function buildOgCard() {
  const width = 1200;
  const height = 630;
  const art = canvas(width, height, INK);

  // A band of accent down the left edge.
  art.rect(0, 0, 14, height, ACCENT);

  drawMark(art, 420, 300, 300, PAPER);

  // Three rules suggesting lines of text, which is what the card is about.
  art.rect(700, 250, 320, 16, PAPER);
  art.rect(700, 300, 240, 12, MUTED);
  art.rect(700, 338, 280, 12, MUTED);

  art.rect(700, 410, 120, 10, ACCENT);

  return art.png();
}

/** An SVG favicon: sharp at every size, and a text file rather than a blob. */
function buildFaviconSvg() {
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="The Byte Bench">',
    '<rect width="64" height="64" rx="12" fill="#0f1216"/>',
    '<path d="M16 20 L26 32 L16 44" fill="none" stroke="#ffffff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
    '<rect x="32" y="38" width="18" height="6" rx="3" fill="#ffffff"/>',
    '<rect x="12" y="52" width="40" height="4" rx="2" fill="#2563eb"/>',
    '</svg>',
    '',
  ].join('\n');
}

// ---------------------------------------------------------------------------

/**
 * Minify and content-hash everything hand-written under `src/`.
 *
 * Returns the manifest: logical path → emitted path. `render.js` resolves
 * every asset URL through it, so a file that is not emitted here cannot be
 * referenced by a page — it fails the build instead of 404ing in production.
 */
function buildCodeAssets(written) {
  const manifest = {};
  let rawTotal = 0;
  let minTotal = 0;

  const sources = [
    ...readdirSync('src/css')
      .filter((name) => name.endsWith('.css'))
      .sort()
      .map((name) => [`css/${name}`, join('src/css', name), minifyCss]),
    ...readdirSync('src/js')
      .filter((name) => name.endsWith('.js'))
      .sort()
      .map((name) => [`js/${name}`, join('src/js', name), minifyJs]),
  ];

  mkdirSync('assets/css', { recursive: true });
  mkdirSync('assets/js', { recursive: true });

  for (const [logical, source, minify] of sources) {
    const raw = readFileSync(source, 'utf8');
    const minified = minify(raw);
    const emitted = hashedName(logical, contentHash(minified));

    writeFileSync(join('assets', emitted), minified, 'utf8');

    manifest[logical] = `/assets/${emitted.replace(/\\/g, '/')}`;
    written.push(`assets/${emitted}`);
    rawTotal += raw.length;
    minTotal += minified.length;
  }

  const saved = rawTotal - minTotal;
  console.log(
    `  minified ${sources.length} files: ${rawTotal} -> ${minTotal} bytes ` +
      `(${((saved / rawTotal) * 100).toFixed(1)}% smaller), content-hashed`,
  );

  return manifest;
}

/**
 * Copy sql.js out of node_modules and content-hash it.
 *
 * The SQL playground runs SQLite compiled to WASM. Three requirements shape
 * this, all of them learned the expensive way elsewhere in this estate:
 *
 * - SAME ORIGIN. `new Worker(crossOriginURL)` throws in every browser and no
 *   header fixes it, so a CDN-hosted sql.js cannot be driven from a worker.
 *   Vendoring keeps script-src, worker-src and connect-src at 'self'.
 * - PINNED. The version is checked against the string below, so an `npm
 *   update` cannot change the WASM under the playground unnoticed.
 * - HASHED. /assets/* is served `immutable` for a year, so an unhashed name
 *   would mean a year of stale bytes after an upgrade.
 *
 * sql-wasm.js looks for its .wasm next to itself BY NAME. Hashing breaks that,
 * which is why the worker passes an explicit locateFile.
 */
const SQLJS_VERSION = '1.17.0';

function buildVendorAssets(written) {
  const pkg = JSON.parse(readFileSync('node_modules/sql.js/package.json', 'utf8'));
  if (pkg.version !== SQLJS_VERSION) {
    throw new Error(
      `sql.js is ${pkg.version} but this build pins ${SQLJS_VERSION}. The ` +
        `vendored bytes and the version they were reviewed at must agree: ` +
        `bump SQLJS_VERSION deliberately, after checking the playground runs.`,
    );
  }

  const manifest = {};
  mkdirSync('assets/vendor', { recursive: true });

  const files = [
    ['vendor/sql-wasm.js', 'node_modules/sql.js/dist/sql-wasm.js'],
    ['vendor/sql-wasm.wasm', 'node_modules/sql.js/dist/sql-wasm.wasm'],
  ];

  let total = 0;
  for (const [logical, source] of files) {
    // Read as a Buffer: the .wasm is binary, and a string round trip would
    // corrupt it.
    const bytes = readFileSync(source);
    const emitted = hashedName(logical, contentHash(bytes));
    writeFileSync(join('assets', emitted), bytes);
    manifest[logical] = `/assets/${emitted.split(sep).join('/')}`;
    written.push(`assets/${emitted}`);
    total += bytes.length;
  }

  console.log(
    `  vendored sql.js ${SQLJS_VERSION}: ${files.length} files, ` +
      `${(total / 1024).toFixed(0)} KB, content-hashed`,
  );

  return manifest;
}

function main() {
  mkdirSync('assets/icon', { recursive: true });

  const written = [];

  writeFileSync('assets/og-image.png', buildOgCard());
  written.push('assets/og-image.png');

  for (const size of [192, 512]) {
    writeFileSync(`assets/icon/icon-${size}.png`, buildIcon(size));
    written.push(`assets/icon/icon-${size}.png`);
  }

  writeFileSync('assets/icon/apple-touch-icon.png', buildIcon(180));
  written.push('assets/icon/apple-touch-icon.png');

  writeFileSync('assets/favicon.svg', buildFaviconSvg(), 'utf8');
  written.push('assets/favicon.svg');

  const manifest = { ...buildCodeAssets(written), ...buildVendorAssets(written) };
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  written.push(MANIFEST_PATH);

  console.log(`build:assets — ${written.length} files`);
  for (const [logical, emitted] of Object.entries(manifest)) {
    console.log(`  ${logical.padEnd(14)} -> ${emitted}`);
  }
}

main();
