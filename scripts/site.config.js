/**
 * Build-wide configuration.
 *
 * SITE_URL drives canonical tags, Open Graph and the sitemap, so it has to be
 * the real production origin. It is read from the environment to keep the
 * domain out of version control, with a loud placeholder fallback so a
 * misconfigured build is obvious rather than silently shipping bad canonicals.
 *
 *   SITE_URL=https://yourdomain.pages.dev npm run build
 */

/**
 * The production origin.
 *
 * It used to default to a `.pages.dev` placeholder and warn loudly, because
 * the domain was undecided. It is decided: `thebytebench.com` was bought on
 * 2027-01-01 and its nameservers point at Cloudflare. So the real origin is
 * the default, and a build with no environment set now produces correct
 * canonicals instead of a warning.
 *
 * SITE_URL still overrides it, which is what a preview deploy wants — a
 * Cloudflare Pages preview should name its own `.pages.dev` host rather than
 * claim to be production, or every preview page would emit a canonical
 * pointing at the live site.
 */
const DEFAULT_URL = 'https://thebytebench.com';

const raw = (process.env.SITE_URL || '').trim();

/**
 * Kept so `generate-sitemap.js` can still warn, but it now means "this build
 * is not naming the production origin" rather than "the domain is unknown".
 */
export const USING_PLACEHOLDER_URL = raw !== '' && raw !== DEFAULT_URL;

/** No trailing slash: every consumer appends its own. */
export const SITE_URL = (raw || DEFAULT_URL).replace(/\/+$/, '');

if (!/^https:\/\/[a-z0-9.-]+$/i.test(SITE_URL)) {
  throw new Error(
    `SITE_URL must be an https origin with no path, got "${SITE_URL}". ` +
      'A malformed origin silently poisons every canonical tag and every sitemap entry.',
  );
}

/**
 * Site identity. One place, because the entity graph, the page titles, the
 * footer and the legal prose must not be able to disagree.
 *
 * SITE_NAME became a real brand on 2027-01-01, when thebytebench.com was
 * bought and went live. It was 'Learn Hub' while the domain was undecided.
 * Changing it here changes it everywhere: titles, footer, entity graph.
 */
export const SITE_NAME = 'The Byte Bench';
export const SITE_TAGLINE = 'Learn it properly, and run it right here';
export const SITE_DESCRIPTION =
  'Programming, SQL, system design, DevOps and interview practice. Every page explains why it works, runs in your browser, and shows when it was last checked.';

/**
 * The only language this site ships. English-only is a deliberate exception to
 * the seven-locale convention the tool sites follow: the readership is
 * worldwide English, not one market (BUILD-PLAN.md §3.4).
 *
 * Because there is exactly one locale there must be NO hreflang alternates
 * emitted anywhere — a self-referencing alternate set of one is noise, and the
 * copied harness is where a stale seven-locale loop would come from.
 */
export const LOCALE = 'en';

/**
 * Google Analytics 4 measurement ID. Empty means no analytics is shipped at
 * all — no script tag, and no analytics origins in the generated CSP.
 *
 *   GA4_ID=G-XXXXXXXXXX npm run build
 */
/**
 * The GA4 measurement id for thebytebench.com, created 2027-01-01.
 *
 * Baked in for the same reason as the publisher id and the Search Console
 * token: it is public by construction — it ships in the <head> of every page
 * as a data attribute — so a Cloudflare variable buys no secrecy while
 * silently reverting on any deploy that runs without it.
 *
 * Google's own setup screen hands out a Tag Manager container (GTM-...) and
 * marks pasting it "recommended". That snippet is half inline script, which
 * this site's policy refuses, so it would sit in the markup collecting
 * nothing. `src/js/analytics.js` does the same work from a file instead.
 */
const DEFAULT_GA4_ID = 'G-Q447HJXT6M';

export const GA4_ID = (process.env.GA4_ID || DEFAULT_GA4_ID).trim();

/**
 * Google Search Console ownership token — the `content` value of the
 * `google-site-verification` meta tag, NOT the whole tag.
 *
 * Empty means no tag is emitted. Once Search Console has verified the site
 * the tag may be removed, but removing it lets verification lapse silently
 * months later, so it stays.
 *
 * Stored here rather than pasted into a template because the tag has to sit
 * in the <head> of a page Google will fetch, and the only hand-written HTML
 * on this site is the 404 — which is noindex, and therefore the one page
 * that cannot prove anything.
 */
const DEFAULT_SEARCH_CONSOLE_TOKEN = 'zoMh-7VcU9LUZ7h-xQsIu5W2hUlZd3-MehC50qtCkQ8';

export const SEARCH_CONSOLE_TOKEN = (
  process.env.SEARCH_CONSOLE_TOKEN || DEFAULT_SEARCH_CONSOLE_TOKEN
).trim();

if (SEARCH_CONSOLE_TOKEN && !/^[A-Za-z0-9_-]{20,100}$/.test(SEARCH_CONSOLE_TOKEN)) {
  throw new Error(
    `SEARCH_CONSOLE_TOKEN should be the content value alone, e.g. "xKv9...", got "${SEARCH_CONSOLE_TOKEN}". ` +
      'Pasting the entire <meta> tag here emits nested markup that proves nothing and is invisible in a rendered page.',
  );
}

/**
 * AdSense publisher id, e.g. `ca-pub-1234567890123456`.
 *
 * Unset is the default and means the built site carries no ad markup, no
 * third-party ad script and no widened CSP. Set it and the content pages gain
 * their slots. Playground pages, legal pages and the author page never do.
 */
/**
 * The account, as AdSense reports it under Account > Settings.
 *
 * Baked in rather than read from a Cloudflare variable because the publisher
 * id is public by construction — it ships in every page's source and in
 * ads.txt, which exists precisely so anyone can read it. A dashboard variable
 * would buy no secrecy and would silently revert the day a deploy ran without
 * it, which is the failure the SITE_URL default was just changed to avoid.
 *
 * The environment still overrides, which a preview deploy wants.
 */
const DEFAULT_ADSENSE_ID = 'ca-pub-3557454567887291';

export const ADSENSE_ID = (process.env.ADSENSE_ID || DEFAULT_ADSENSE_ID).trim();

/**
 * One ad unit id per slot label the pages use.
 *
 * A manual AdSense unit needs two attributes, not one: `data-ad-client` names
 * the account and `data-ad-slot` names the unit inside it. Google fills an
 * `<ins>` only when both are present; with the client alone it leaves the box
 * empty, which looks identical to an approved account with nothing sold. So
 * the ids are required alongside ADSENSE_ID rather than optional, and the
 * build refuses a half-configured account in either direction.
 *
 * `mid` is the primary slot — in-content, directly after the first worked
 * example or the constraints block (BUILD-PLAN.md §7.2).
 */
export const ADSENSE_SLOTS = Object.freeze({
  mid: (process.env.ADSENSE_SLOT_MID || '').trim(),
  end: (process.env.ADSENSE_SLOT_END || '').trim(),
  rail: (process.env.ADSENSE_SLOT_RAIL || '').trim(),
});

const ADSENSE_ID_RE = /^ca-pub-\d{16}$/;
const SLOT_RE = /^\d{10}$/;

if (ADSENSE_ID && !ADSENSE_ID_RE.test(ADSENSE_ID)) {
  throw new Error(
    `ADSENSE_ID must look like ca-pub- followed by 16 digits, got "${ADSENSE_ID}".`,
  );
}

const namedSlots = Object.entries(ADSENSE_SLOTS).filter(([, id]) => id !== '');

/**
 * Zero slots alongside an account id is the REVIEW state, and is allowed.
 *
 * A new account cannot create ad units until the site is approved, but the
 * review itself requires the loader and ads.txt to be live — so the build has
 * to be able to emit an account with no units. It does: `adSlot()` renders an
 * <ins> only when a unit id exists and otherwise falls through to the house
 * ad, so this state produces no empty <ins> anywhere.
 *
 * A PARTIAL set is still refused. That is the real defect this guard was
 * written for: an <ins> carrying a client id and no unit id is accepted by
 * AdSense and then never filled, which looks identical to an approved account
 * with nothing sold.
 */
if (ADSENSE_ID && namedSlots.length > 0 && namedSlots.length !== Object.keys(ADSENSE_SLOTS).length) {
  const missing = Object.entries(ADSENSE_SLOTS)
    .filter(([, id]) => id === '')
    .map(([name]) => `ADSENSE_SLOT_${name.toUpperCase()}`)
    .join(', ');
  throw new Error(
    `Some ad unit ids are set but ${missing} is not. Set all three or none: an <ins> with a client id and no unit id is accepted by AdSense and then never filled, which is indistinguishable from an approved account with nothing sold.`,
  );
}

if (!ADSENSE_ID && namedSlots.length > 0) {
  throw new Error(
    'Ad unit ids are set but ADSENSE_ID is not. Set all of them or none of them.',
  );
}

for (const [name, id] of namedSlots) {
  if (!SLOT_RE.test(id)) {
    throw new Error(
      `ADSENSE_SLOT_${name.toUpperCase()} must be 10 digits, got "${id}".`,
    );
  }
}

/** True when the build should emit ad markup at all. */
export const ADS_ENABLED = ADSENSE_ID !== '';

/**
 * House-ad fallback: what fills a slot when AdSense is off or unfilled.
 *
 * This is the third render mode of the ad slot (BUILD-PLAN.md §7.6) and the
 * reason the slot is a component rather than a snippet. A first-party banner
 * is not blocked, because there is no third-party script to block.
 *
 * Empty list = render nothing rather than an empty grey box.
 */
/**
 * Where the tool sites live.
 *
 * Each one is a subdomain of one apex.
 *
 * It was `thetoolcove.com` until 2027-01-01, when a check found that domain
 * registered to someone else and serving a live, unrelated product — "The
 * Tool Cove", classroom timers and spinner wheels. The handbooks in
 * `toolcove-ops` still name it and still need updating; this repo does not.
 *
 * The tools and the tutorials now share one apex: tutorials at the root,
 * each tool on its own subdomain. One domain, one renewal, and a house ad
 * that sends a reader from a lesson to a tool never leaves the brand.
 */
export const TOOLS_BASE = (process.env.TOOLS_BASE || 'https://thebytebench.com').replace(
  /\/+$/,
  '',
);

/**
 * `https://thetoolcove.com` + `qr` -> `https://qr.thetoolcove.com/`
 *
 * Built with the URL parser rather than a string replace, so an http base, a
 * port, or a base that already carries a path cannot produce a silently
 * malformed link. Throws on a base that is not a URL at all, because a broken
 * link on 683 pages should stop the build rather than ship.
 */
function toolUrl(slug) {
  const base = new URL(TOOLS_BASE);
  base.hostname = `${slug}.${base.hostname}`;
  base.pathname = '/';
  return base.toString();
}

/**
 * House ads — the publisher's own tool sites.
 *
 * The third render mode of the ad slot (BUILD-PLAN.md §7.6), and the one that
 * earns on the ~72% of this audience running a blocker: a first-party link
 * cannot be blocked, because there is no third-party script in it.
 *
 * Drawn from the canonical 18 in `toolcove-ops/scripts/pdfkit.py` SITES, with
 * each one's subdomain slug. Four of the twenty are absent, for two reasons:
 *
 *   face-blur-redaction-studio, pdf-editor   no repo and no reserved
 *                                            subdomain, so nowhere to point
 *   price-guessr, higher-or-lower            removed 2027-01-01. A reader
 *                                            debugging a borrow-checker error
 *                                            does not click a guessing game,
 *                                            and each slot one took was a slot
 *                                            a useful tool did not get.
 *
 * `endless-runner-jump-game` stays for now, pending a decision on placing it
 * as a deliberate break rather than as an ad.
 *
 * `label` is the square tile, kept to four characters or fewer so it does not
 * wrap. `title` is the promise and `blurb` is the detail — both are read by a
 * programmer taking a break, so they say what the tool does rather than
 * selling it.
 *
 * No `image` key: the banner is rendered as markup rather than artwork, so it
 * stays sharp at every density, follows the reader's theme, and needs no
 * image pipeline. An entry MAY carry `image` instead, and the slot will use
 * it — that path is kept for when real artwork exists.
 */
/**
 * Are the tool sites actually reachable?
 *
 * They are, as of 2027-01-01: all sixteen subdomains below were pointed at
 * their Pages projects and every one answers 200. This switch defaulted off
 * for a few hours before that, when the banners pointed at hosts that did
 * not resolve — a dead banner on 888 pages is worse than no banner, and
 * costs exactly the trust this site competes on.
 *
 * Kept as a switch rather than deleted, because it is the thing to turn off
 * if a tool is ever retired or a subdomain is released. Set TOOLS_LIVE=0 to
 * empty the list again; the slot renders nothing rather than an empty box.
 */
export const TOOLS_LIVE = (process.env.TOOLS_LIVE || '').trim() !== '0';

const ALL_TOOLS = Object.freeze(
  [
    ['qr', 'QR', 'QR and barcode generator', 'Links, Wi-Fi and contact cards. PNG or SVG out.'],
    ['pdf', 'PDF', 'Compress and merge PDFs', 'Runs in your browser. Nothing is uploaded.'],
    ['image', 'IMG', 'Convert HEIC, WebP and PNG', 'Drag a photo in, pick a format, download it.'],
    ['media', 'AV', 'Audio and video studio', 'Trim, convert and compress without an upload.'],
    ['bgremover', 'CUT', 'Remove a background', 'Runs on your machine, so the photo never leaves.'],
    ['text', 'TXT', 'Text and copywriting toolkit', 'Case, counts, slugs and cleanup in one place.'],
    ['time', 'TIME', 'Time, date and age tools', 'Differences, timezones and working days.'],
    ['emi', 'EMI', 'Loan and EMI planner', 'See what an extra payment actually saves.'],
    ['gst', 'GST', 'GST and sales-tax calculator', 'Add it, strip it, or work back to the margin.'],
    ['fba', 'FBA', 'Marketplace margin calculator', 'Fees, shipping and the number you keep.'],
    ['rental', 'ROI', 'Rental yield calculator', 'Gross and net yield, and the break-even rent.'],
    ['legal', 'DOC', 'Privacy policy generator', 'Answer the questions, get the page.'],
    ['social', 'CROP', 'Aspect ratio and crop sizes', 'Every platform, current sizes, one table.'],
    ['waves', 'SVG', 'CSS wave and blob generator', 'Copy the SVG or the CSS. No account.'],
    ['walink', 'CHAT', 'WhatsApp link builder', 'A click-to-chat link with the message ready.'],
    ['runner', 'RUN', 'Endless runner', 'One button. Ten seconds. Back to work.'],
  ].map(([slug, label, title, blurb]) =>
    Object.freeze({ slug, label, title, blurb, href: toolUrl(slug) }),
  ),
);

/**
 * What the ad slot actually offers. Empty until the tools are live, and the
 * slot already renders nothing rather than an empty grey box for an empty
 * list, so no other file needs to know about this.
 */
export const HOUSE_ADS = TOOLS_LIVE ? ALL_TOOLS : Object.freeze([]);

/** Where generated pages are written, relative to the repo root. */
export const OUT_DIR = '.';
