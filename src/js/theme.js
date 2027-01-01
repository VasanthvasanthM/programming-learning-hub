/**
 * Theme: read the stored choice before first paint, and own the toggle.
 *
 * Loaded from <head> WITHOUT defer so the attribute is on <html> before the
 * first paint — a deferred theme setter is a white flash on every navigation
 * for a dark-theme reader.
 *
 * Reading and writing both live in this one file on purpose. Splitting them
 * across two files is how a project ends up reading a key nothing writes: the
 * value is simply absent, no catch is entered, nothing logs, and the stored
 * theme just never restores.
 */
(function () {
  var KEY = 'learnhub.theme.v1';
  var root = document.documentElement;

  function read() {
    try {
      return localStorage.getItem(KEY);
    } catch (error) {
      // Private window, or site data blocked. Not an error worth reporting.
      return null;
    }
  }

  function write(value) {
    try {
      if (value) localStorage.setItem(KEY, value);
      else localStorage.removeItem(KEY);
    } catch (error) {
      /* nothing to do: the page still works, it just will not remember */
    }
  }

  function apply(value) {
    if (value === 'dark' || value === 'light') root.setAttribute('data-theme', value);
    else root.removeAttribute('data-theme');
  }

  apply(read());

  /**
   * Mark the document as scripted, before first paint.
   *
   * The search box in the header is hidden in CSS and revealed only under
   * `html.js`, because with no backend there is no honest `/search/?q=` page
   * for it to submit to — a reader without JavaScript must see no box at all
   * rather than an input that can never answer.
   *
   * This line rides along in the one render-BLOCKING script on the site
   * instead of going in the deferred `search.js` for the same reason the theme
   * attribute does: set after first paint, it is a header that visibly
   * reflows on every navigation.
   */
  root.classList.add('js');

  function currentlyDark() {
    var explicit = root.getAttribute('data-theme');
    if (explicit) return explicit === 'dark';
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  document.addEventListener('DOMContentLoaded', function () {
    var buttons = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < buttons.length; i += 1) {
      buttons[i].addEventListener('click', function () {
        var next = currentlyDark() ? 'light' : 'dark';
        apply(next);
        write(next);
      });
    }
  });
})();
