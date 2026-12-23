# Performance

How this site is kept fast, what was measured, and what was deliberately not
done. Update this file whenever the asset pipeline or the critical path
changes.

Measurements are taken with `node scripts/measure-performance.js`, which prints
raw and brotli sizes for the critical path. Brotli is the number that matters:
Cloudflare Pages compresses every text response, so raw bytes are only a proxy.

---

## 1 · The shape of the problem

This is a static content site. There is no framework, no hydration, no client
router and no data fetching on a page view. So the only things that can make it
slow are:

1. **Bytes before the browser can paint** — the HTML it must parse and the
   render-blocking resources it must fetch first.
2. **Round trips** — how many sequential fetches stand between the click and
   the first paint.
3. **Rendering work** — layout and paint of content nobody is looking at yet.
4. **Repeat visits** — whether the browser has to ask for anything at all.
5. **Ads**, once they are switched on. This will be the single heaviest thing
   on the page and is budgeted for separately in §6.

Everything below is one of those five.

---

## 2 · Measured: before and after

One representative lesson page, `/javascript/errors/nan/`, 38 KB of HTML with
eight code blocks.

| | Before | After | Change |
| --- | --- | --- | --- |
| **Bytes before `<body>`** | 5,883 | **1,772** | **−70%** |
| app.css (brotli) | 4,048 | **3,071** | −24% |
| theme.js (brotli) | 671 | **366** | −45% |
| app.js (brotli) | 1,507 | **1,070** | −29% |
| page HTML (brotli) | 6,306 | 6,383 | +1% |
| **First-paint payload** (html + css + theme, brotli) | 11,025 | **9,820** | **−11%** |
| Repeat visit, assets | revalidate or stale | **zero network** | — |

The page HTML grew very slightly: the JSON-LD did not leave the document, it
moved to the end of it, and two `theme-color` meta tags were added. What
changed is *where* those bytes sit relative to the content, which is the row
above it.

Raw asset bytes fell 34% (28,129 → 18,575) across the five files.

---

## 3 · What was changed, and why

### 3.1 Content-hashed asset filenames — *fixed a real bug, not just speed*

`_headers` has always served `/assets/*` with
`Cache-Control: public, max-age=31536000, immutable`. That header promises the
browser the bytes at that URL will never change.

With unhashed names — `/assets/css/app.css` — **that promise was false**. The
next deploy would change the file, and every returning reader would keep the
old stylesheet for up to a year with no way to invalidate it. A reader who
visited once during a broken deploy would be stuck with it.

Hand-written sources now live in `src/`. The build emits
`/assets/css/app.0289640f.css`, where the hash is the first 8 hex characters of
the sha256 of the minified bytes. A changed file is a new URL, so the immutable
header is now true and repeat visits fetch **nothing**.

- Pipeline: `scripts/assets.js` (hashing + minifiers), `scripts/asset-url.js`
  (manifest lookup), emitted by `scripts/generate-assets.js`.
- `assets/manifest.json` maps logical path → emitted URL. `asset('css/app.css')`
  **throws** on an unknown key rather than falling back to an unhashed path,
  because a silent fallback is a 404 in production and green at build time.
- That strictness immediately found a latent bug: `render.js` had always
  referenced `/assets/js/analytics.js`, a file no build step has ever produced.
  It was invisible because `GA4_ID` is unset. Enabling GA4 now fails the build
  instead of 404ing for readers.
- `scripts/check.js` enforces that **every** `/assets/(css|js)/` reference in
  built HTML carries an 8-hex-character hash, so a future template that
  hard-codes a path fails the build. This guard was tested by corrupting a hash
  by hand and confirming the audit caught it.

### 3.2 JSON-LD moved to the end of `<body>`

Structured data was 4,111 bytes — **10.7% of the page** — sitting entirely
before `<body>`. The parser had to get through all of it before reaching the
first byte of content.

Search crawlers parse the whole document and do not care where it sits.
Browsers do. Moving it cut bytes-before-`<body>` from 5,883 to 1,772.

This is the single largest win on the list and it cost nothing.

### 3.3 Minification — deliberately timid

`minifyCss` and `minifyJs` in `scripts/assets.js` are string-aware comment
strippers and whitespace collapsers, and nothing else. No renaming, no
reordering, no tightening around operators.

**This restraint is not laziness.** The stylesheet contains two constructs a
naive minifier destroys silently:

```css
calc(100vh - 58px)        /* the spaces around `-` are REQUIRED by CSS */
.prose :not(pre) > code   /* the space before `:` is a descendant combinator;
                             removing it gives `.prose:not(pre)`, which is a
                             completely different selector */
```

Both would still parse, raise no error, and quietly restyle the site — the
second one would break inline-code styling on all 134 pages. The gain from
aggressive minification is about 1 KB after brotli. The risk is a visually
broken site that every automated check passes. Bad trade.

Verified after writing the minifier: brace count and declaration count are
identical between source and output (172 and 566), every emitted JS file passes
`node --check`, and both hazard constructs survive byte-for-byte.

### 3.4 `content-visibility` on code blocks

A lesson carries 8–14 `<figure class="code">` elements, each a `<pre>` of
syntax-highlighted spans, and the browser laid out every one before first paint
even though the reader can see one.

```css
.code {
  content-visibility: auto;
  contain-intrinsic-size: auto 240px;
}
```

`contain-intrinsic-size` is what makes this safe: 240px is the placeholder
height before a block has ever rendered, and `auto` makes the browser remember
each block's real height afterwards, so scrolling back does not shift the page.
Without the size hint the scrollbar jumps as blocks render, which is worse than
the problem being solved. Browsers without support ignore both lines.

### 3.5 `theme-color` for mobile browser chrome

Two meta tags matching `--paper` in each scheme, so the address bar does not
flash white above a dark page during load. Perceived speed rather than measured
speed.

---

## 4 · What was already right, and must stay that way

These were correct before this pass. Do not regress them.

- **No web fonts.** The stack is `ui-monospace, Consolas, monospace` and the
  system UI font. Zero font requests, zero FOIT, zero FOUT, zero layout shift
  from font swap. A single web font would cost more than everything saved here.
- **No images on content pages.** `og-image.png` is for social cards only and
  is never fetched by a reader. No `<img>` means no lazy-loading logic, no
  `width`/`height` discipline, no image CDN.
- **No framework and no client-side routing.** Nothing to hydrate.
- **All non-critical JS is `defer`red** and sits at the end of the body.
- **Ad slots reserve their height in CSS**, so switching ads on will not cause
  layout shift.
- **Committed build output.** The site deploys from the repo even if CI fails.

---

## 5 · The critical path, as it stands

```
HTML (6.4 KB brotli)
  └─ app.<hash>.css   (3.1 KB)  render-blocking, parallel
  └─ theme.<hash>.js  (0.4 KB)  render-blocking, parallel
       -> first paint
  └─ year.js, app.js  deferred, after parse
```

Two render-blocking resources, fetched in parallel over one HTTP/2 connection:
one round trip after the HTML. **Total first-paint payload: 9.8 KB brotli.**

`theme.js` is the only render-blocking script and is kept that way on purpose.
It reads one `localStorage` key and sets an attribute on `<html>`; if it were
deferred, every dark-theme reader would get a white flash on every navigation.
It is 366 bytes brotli.

It could be removed from the critical path entirely by inlining it — but
`script-src 'self'` forbids inline scripts, and the alternative, a CSP hash,
is a trap this estate has already been bitten by: a hash covers bytes, so a
CRLF checkout silently blocks the script on whichever machine did not build
last. 366 bytes in parallel is the better deal.

---

## 6 · The ad budget, for when ads go live

Ads are dormant until `ADSENSE_ID` is set. When they are switched on they will
be, by a wide margin, the heaviest thing on the page — the AdSense script alone
is larger than this entire site's critical path.

Already in place:

- `<link rel="preconnect">` to `pagead2.googlesyndication.com` and
  `dns-prefetch` to `googleads.g.doubleclick.net`, emitted **only** when ads
  are enabled, so the TLS handshake starts during head parsing instead of when
  the first `<ins>` is reached.
- The AdSense script is `async`; `ads.js` is `defer`red.
- Ad slots have reserved height, so no layout shift.

Not yet done, and must be before launch:

- Re-measure the critical path with ads on, and record it in §2.
- Confirm no ad slot is above the fold on mobile, so an ad never delays the
  first meaningful paint.
- Check Core Web Vitals (specifically INP and CLS) with ads live, not just
  without.

---

## 7 · Deliberately not done

| Idea | Why not |
| --- | --- |
| Inline critical CSS | `style-src 'self'` forbids it. A CSP hash breaks on CRLF checkouts — this estate has shipped that bug before. |
| HTML minification | Measured: only 198 bytes of indentation in a 38 KB page. The generator already emits tight HTML. Nothing to win. |
| Aggressive CSS/JS minification | ~1 KB brotli, against a real risk of silently breaking `calc()` and `.prose :not(pre)`. See §3.3. |
| A service worker | Adds a cache to debug and a staleness class of bug, to save a round trip on a site that already serves immutable assets. |
| Self-hosted web fonts | Would add the first font request to a site that currently has none. |
| Preloading the stylesheet | It is the first `<link>` in the head; the preload scanner finds it immediately. A `rel=preload` would add bytes and change nothing. |

---

## 7.5 · The SQL playground, and why it does not count

`/sql/playground/` runs SQLite compiled to WebAssembly: **734 KB raw, 291 KB
brotli**, which is roughly 30x the whole rest of the site's JavaScript.

It is excluded from the critical-path figures above, and that exclusion is
load-bearing rather than convenient:

| Decision | Effect |
| --- | --- |
| Opted in per page, via front-matter `scripts:` and `styles:` | The other 404 pages reference none of it. Ordinary pages defer 1,350 bytes brotli across 3 files. |
| Fetched on the first **Run**, not on page load | A reader who arrives for the lessons and never presses the button downloads nothing. Most will not press it. |
| Content-hashed, served `immutable` for a year | A second visit pays nothing, and an upgrade changes the filename so nobody is served a stale engine. |
| Runs in a Web Worker | SQLite is synchronous; a runaway query would otherwise freeze the tab. The worker is terminated at 10s. |

`measure-performance.js` reports it on its own line for exactly this reason.
Folding 291 KB into "deferred JS" would describe a payload no ordinary page
has ever downloaded — a measurement that flatters nothing and misleads
everything.

The claim that it works is not taken on trust either. `npm run
check:playground` serves the built site over HTTP **with the production CSP**,
drives headless Chrome over the DevTools protocol, presses Run and asserts
real rows come back. Every failure mode here — a CSP that blocks WASM, a
404 on the worker, `locateFile` pointing at the unhashed name — is invisible
to every other check in this repo.

---

## 8 · Re-measuring

```bash
npm run build
node scripts/measure-performance.js
npm run check:playground   # needs a browser; proves the WASM path still runs
```

Update the table in §2 whenever those numbers move.

*Last measured: 20 December 2026, after the asset-hashing and JSON-LD pass.*
