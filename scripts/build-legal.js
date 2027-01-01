/**
 * The four pages an AdSense application is checked against.
 *
 * About, Contact, Privacy and Terms are generated from `legal-content.js` so
 * the publisher's name, email and location appear in exactly one place. Their
 * absence is the most common reason a new site is rejected, and a privacy
 * policy that describes advertising the site does not carry — or omits
 * advertising it does — is the second.
 *
 * These pages never carry ads, which is both a courtesy and a signal: a
 * reviewer reading the privacy policy should not be reading it around an
 * advert.
 */

import { mkdirSync, writeFileSync } from 'node:fs';

import {
  LEGAL,
  LEGAL_PAGES,
  PUBLISHER,
  analyticsParagraph,
  advertisingParagraph,
} from './legal-content.js';
import { SITE_NAME, GA4_ID, ADS_ENABLED } from './site.config.js';
import { escapeHtml, humanDate, shell, trustMarkup } from './render.js';

/** The day the legal text itself last changed. Bump when the prose changes. */
const LEGAL_UPDATED = '2026-12-19';

function fill(text) {
  return text
    .replaceAll('{site}', SITE_NAME)
    .replaceAll('{publisher}', PUBLISHER.name)
    .replaceAll('{email}', PUBLISHER.email)
    .replaceAll('{location}', PUBLISHER.location)
    .replaceAll('{country}', PUBLISHER.country)
    .replaceAll('{analytics}', analyticsParagraph({ ga4: GA4_ID !== '' }))
    .replaceAll('{advertising}', advertisingParagraph({ ads: ADS_ENABLED }));
}

/**
 * Link an email address and nothing else.
 *
 * The prose is escaped first and the link built from the escaped text, so a
 * section can never inject markup — the content file is trusted, but a rule
 * that depends on the author remembering is not a rule.
 */
function paragraph(text) {
  const safe = escapeHtml(fill(text));
  return safe.replaceAll(
    escapeHtml(PUBLISHER.email),
    `<a href="mailto:${PUBLISHER.email}">${escapeHtml(PUBLISHER.email)}</a>`,
  );
}

function main() {
  let written = 0;

  for (const slug of LEGAL_PAGES) {
    const source = LEGAL[slug];
    if (!source) throw new Error(`legal-content.js has no entry for "${slug}"`);

    const sections = source.sections
      .map(
        ([heading, body]) =>
          `<h2 id="${heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}">${escapeHtml(
            heading,
          )}</h2><p>${paragraph(body)}</p>`,
      )
      .join('');

    const page = {
      title: source.title,
      description: fill(source.description),
      kind: 'legal',
      slug,
      url: `/${slug}/`,
      reviewed: LEGAL_UPDATED,
    };

    const main = [
      `<h1>${escapeHtml(source.title)}</h1>`,
      `<p class="meta"><span class="meta__date">Last updated <time datetime="${LEGAL_UPDATED}">${humanDate(
        LEGAL_UPDATED,
      )}</time></span></p>`,
      `<div class="prose">${sections}</div>`,
      trustMarkup(page),
    ].join('\n');

    const html = shell({
      page,
      trail: [
        { name: 'Home', path: '/' },
        { name: source.title, path: `/${slug}/` },
      ],
      main,
      bodyClass: 'page--legal',
      // No slots and no loader. check.js asserts the absence, and the privacy
      // page promising no third-party scripts while loading one is the exact
      // contradiction that assertion exists to catch.
      ads: false,
    });

    mkdirSync(slug, { recursive: true });
    writeFileSync(`${slug}/index.html`, html, 'utf8');
    written += 1;
  }

  console.log(`build:legal — ${written} pages (no ads on any of them, by design)`);
}

main();
