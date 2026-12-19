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

/** This project's own placeholder. Never the previous project's. */
const PLACEHOLDER_URL = 'https://programming-learning-hub.pages.dev';

const raw = (process.env.SITE_URL || '').trim();

export const USING_PLACEHOLDER_URL = raw === '';

/** No trailing slash: every consumer appends its own. */
export const SITE_URL = (raw || PLACEHOLDER_URL).replace(/\/+$/, '');

/**
 * Site identity. One place, because the entity graph, the page titles, the
 * footer and the legal prose must not be able to disagree.
 *
 * SITE_NAME is deliberately not a brand yet — the domain is undecided
 * (BUILD-PLAN.md §10.3). Changing it here changes it everywhere.
 */
export const SITE_NAME = 'Learn Hub';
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
export const GA4_ID = (process.env.GA4_ID || '').trim();

/**
 * AdSense publisher id, e.g. `ca-pub-1234567890123456`.
 *
 * Unset is the default and means the built site carries no ad markup, no
 * third-party ad script and no widened CSP. Set it and the content pages gain
 * their slots. Playground pages, legal pages and the author page never do.
 */
export const ADSENSE_ID = (process.env.ADSENSE_ID || '').trim();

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

if (ADSENSE_ID && namedSlots.length !== Object.keys(ADSENSE_SLOTS).length) {
  const missing = Object.entries(ADSENSE_SLOTS)
    .filter(([, id]) => id === '')
    .map(([name]) => `ADSENSE_SLOT_${name.toUpperCase()}`)
    .join(', ');
  throw new Error(
    `ADSENSE_ID is set but ${missing} is not. An <ins> with a client id and no unit id is accepted by AdSense and then never filled, which is indistinguishable from an approved account with nothing sold.`,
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
export const HOUSE_ADS = Object.freeze([]);

/** Where generated pages are written, relative to the repo root. */
export const OUT_DIR = '.';
