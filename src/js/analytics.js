/**
 * Google Analytics 4, loaded without a single inline script.
 *
 * The obvious way to add GA4 is to paste Google's two-part snippet into
 * <head>: a loader <script src> and an inline block that calls gtag(). The
 * inline half is the problem. This site's policy is `script-src 'self'` plus
 * named origins and NO 'unsafe-inline' and no hashes, so a pasted inline
 * block is silently refused by the browser — no error on the page, no hit in
 * Google, and a build that looks perfectly healthy. Everything that snippet
 * does therefore happens here, in a file served from this origin.
 *
 * The measurement id arrives as `data-ga4-id` on this script's own tag rather
 * than being baked in, so the id lives in one place (site.config.js) and a
 * preview build can carry a different one, or none.
 *
 * Nothing here runs when the attribute is missing or malformed. A GA4 id is
 * `G-` followed by an alphanumeric code; anything else means a misconfigured
 * build, and loading the tag with a bad id would send hits into a property
 * nobody reads while looking exactly like success.
 */
(function () {
  var self = document.currentScript;
  if (!self) return;

  var id = (self.getAttribute('data-ga4-id') || '').trim();
  if (!/^G-[A-Z0-9]+$/i.test(id)) return;

  // The global name is fixed: gtag.js reads `window.dataLayer` by that exact
  // name, so this cannot be renamed to something tidier.
  window.dataLayer = window.dataLayer || [];

  function gtag() {
    // `arguments`, not a rest parameter. gtag.js inspects the raw arguments
    // object it is handed, and an array pushed in its place is not read the
    // same way.
    window.dataLayer.push(arguments);
  }

  gtag('js', new Date());

  // `anonymize_ip` is the GA4 default and not settable here; IP anonymisation
  // happens server side. What IS worth setting is the absence of ad
  // personalisation signals, which keeps this a plain page-view counter and
  // matches what the privacy page promises.
  gtag('config', id, { allow_google_signals: false, allow_ad_personalization_signals: false });

  var loader = document.createElement('script');
  loader.async = true;
  loader.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
  document.head.appendChild(loader);
})();
