/**
 * The publisher, and the prose for the four pages AdSense review looks for.
 *
 * `PUBLISHER` is imported by `scripts/seo.js`, which is byte-identical across
 * the estate — so the name here and the Person node in the entity graph cannot
 * disagree about who runs the site.
 *
 * This file is NOT the tool sites' copy. A content site funded by ads has to
 * say different things: there is no "your files never leave your browser"
 * claim to make about a tutorial, and the advertising section has to be
 * explicit because an AdSense application is checked against it.
 */

export const PUBLISHER = {
  name: 'Vasanth M',
  email: 'vasanthm996@gmail.com',
  location: 'Trichy, Tamil Nadu, India',
  country: 'India',
};

/** Slugs stay short, stable and unambiguous. */
export const LEGAL_PAGES = ['about', 'contact', 'privacy', 'terms'];

/**
 * Placeholders resolved at build time: {site}, {publisher}, {email},
 * {location}, {analytics}, {advertising}.
 */
export const LEGAL = {
  about: {
    title: 'About',
    description:
      'Who writes {site}, how every code example is checked before it ships, why each page carries a review date, and what this site refuses to publish.',
    sections: [
      [
        'Who writes this',
        'Every page on {site} is written by {publisher}, an individual publisher based in {location}. There is no content team and no outsourced writing: one person writes it, runs the code, and puts a review date on it.',
      ],
      [
        'How a page gets published',
        'Every code example is executed before it ships, against the version named on the page. Every lesson states what it assumes you already know and links to the page that teaches it. Nothing is published as a stub, and there are no "coming soon" pages.',
      ],
      [
        'Why the review date is there',
        'Programming documentation rots. A page that was right in 2024 can be wrong today, and most tutorial sites give you no way to tell. Each page here shows the day it was last checked, and the changelog records what was corrected.',
      ],
      [
        'What this site will not do',
        'No page is generated in bulk and published unread. No article is padded to rank. No code block appears that has not been run. If a page cannot meet that, it is not published.',
      ],
      [
        'Found a mistake?',
        'Every page has a link to report an error, and corrections are made quickly and recorded. Write to {email}.',
      ],
    ],
  },

  contact: {
    title: 'Contact',
    description:
      'How to reach {publisher} about anything on {site} — a correction to a page, an advertising enquiry, or a question about the lessons themselves.',
    sections: [
      [
        'Email',
        'Write to {email}. That address reaches {publisher} directly. Expect a reply within a few days.',
      ],
      [
        'Reporting an error on a page',
        'This is the most useful mail you can send. Include the page address and what is wrong — a wrong output, an outdated version, a broken example. Corrections are made quickly and recorded in the changelog.',
      ],
      [
        'Advertising and sponsorship',
        'Enquiries about sponsoring a section are welcome at the same address.',
      ],
      [
        'Who you are writing to',
        '{publisher}, an individual publisher based in {location}, {country}.',
      ],
    ],
  },

  privacy: {
    title: 'Privacy Policy',
    description:
      'What {site} collects, what it keeps in your browser, which third parties are involved, and how to change your advertising and cookie choices.',
    sections: [
      [
        'Who runs this site',
        'This site is operated by {publisher}, an individual publisher based in {location}. For anything on this page, write to {email}.',
      ],
      [
        'The short version',
        'There is no account to create and no server that holds your data: this is a static site, and the pages you are reading are files. The code you type into a lesson runs inside your own browser and is never uploaded.',
      ],
      [
        'What is stored on your device',
        'Your progress through a track, your theme choice and any code you left in an editor are kept in your browser’s local storage so the site remembers them next time. They never leave your device, and clearing your browser data removes them. No account is created and nothing is synced.',
      ],
      ['Analytics', '{analytics}'],
      ['Advertising and cookies', '{advertising}'],
      [
        'Your choices',
        'You can clear this site’s local storage at any time from your browser settings, which resets your progress. You can block cookies for this site, which disables personalised advertising; the pages themselves keep working. Where the law gives you the right to access or delete personal data, write to {email} — though in practice this site holds none about you, because there is nowhere for it to be held.',
      ],
      [
        'Children',
        'This site is not directed at children under 13 and knowingly collects nothing from them.',
      ],
      [
        'Changes to this policy',
        'Material changes are recorded in the changelog with a date, rather than replaced silently.',
      ],
    ],
  },

  terms: {
    title: 'Terms of Use',
    description:
      'The terms you accept by using {site}: what the lessons and the code may be used for, what may not be copied, and why the problems here are original.',
    sections: [
      [
        'Using this site',
        'The lessons, explanations and code examples on {site} are free to read and free to use in your own projects, including commercially. You do not need to ask.',
      ],
      [
        'What you may not do',
        'Republishing substantial parts of this site’s text as your own, or using it as the training or seed material for a site that does the same, is not permitted. Linking to it, quoting it with attribution, and using the code are all fine.',
      ],
      [
        'Problems and exercises are original',
        'The practice problems here are written from scratch, with original examples and original test data. Statements from commercial practice platforms are not reproduced, and where a well-known problem is discussed the site teaches the underlying pattern and links out to the platform rather than hosting its text.',
      ],
      [
        'No warranty',
        'Every example is run before publication, but software changes and mistakes survive review. The content is provided as is, with no warranty. Nothing here is professional advice, and you are responsible for what you run on your own systems — particularly commands that change or delete data.',
      ],
      [
        'External links',
        'Pages link to documentation, practice platforms and other resources that this site does not control and is not responsible for.',
      ],
      [
        'Contact',
        'Questions about these terms go to {email}.',
      ],
    ],
  },
};

/**
 * The two paragraphs whose wording depends on whether analytics and ads are
 * actually switched on in this build. A privacy policy that describes
 * advertising a site does not carry is as wrong as one that omits advertising
 * it does carry — and the AdSense reviewer reads this page.
 */
export function analyticsParagraph({ ga4 }) {
  return ga4
    ? 'This site uses Google Analytics 4 to count visits and see which pages are read. It records things like the page address, a rough location from your IP address, and the kind of device you are on. It does not record anything you type into a lesson. Google processes this data as described in its own privacy policy.'
    : 'This site runs no analytics at all. No visit counter, no tracking script, no third-party measurement.';
}

export function advertisingParagraph({ ads }) {
  return ads
    ? 'This site is paid for by advertising. Google AdSense serves the advertisements, and Google and its partners may use cookies or similar identifiers to show and measure them, including personalised advertisements based on your previous visits to this and other sites. Visitors in the European Economic Area, the United Kingdom and Switzerland are asked for consent before any personalised advertisement is served, and may refuse or withdraw it at any time through the consent dialog; advertisements are then limited to non-personalised ones. You can also review and change your choices at any time in your Google Ads settings. No advertisements are shown on the legal pages or inside the interactive playgrounds.'
    : 'This site currently shows no advertisements and loads no advertising scripts. If that changes, this section and the consent dialog will change with it, and the change will be dated in the changelog.';
}
