/**
 * Hand each ad unit on the page to Google's loader.
 *
 * A manual AdSense unit is not filled by the loader script alone: every `<ins>`
 * needs one `adsbygoogle.push({})`. Pushing fewer times than there are units
 * leaves the extras permanently empty, and pushing more throws
 * "All ins elements in the DOM with class=adsbygoogle already have ads in
 * them" — which stops the whole queue. So the count has to be exact, and it is
 * taken from the DOM rather than assumed.
 *
 * This file ships only when ADSENSE_ID is set at build time, so its presence in
 * a built page is itself the signal that the build was an ads-on build.
 */
(function () {
  var units = document.querySelectorAll('ins.adsbygoogle');
  if (!units.length) return;

  window.adsbygoogle = window.adsbygoogle || [];

  for (var i = 0; i < units.length; i += 1) {
    // Guard against a double-push if this script is ever included twice: a
    // filled unit carries Google's own status attribute.
    if (units[i].getAttribute('data-adsbygoogle-status')) continue;
    try {
      window.adsbygoogle.push({});
    } catch (error) {
      // A blocker removed the loader, or the frame is sandboxed. Nothing to do
      // and nothing worth logging: the reserved space stays empty and the page
      // is unaffected.
      return;
    }
  }
})();
