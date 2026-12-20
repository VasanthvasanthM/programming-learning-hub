/**
 * Correct the footer year at runtime.
 *
 * The build stamps the year into the markup so crawlers and no-JS readers see
 * one; this fixes it for a page that was built last year and is being read
 * this year.
 *
 * `String(year)`, never `toLocaleString()` or `toLocaleDateString()` on a bare
 * number: a year is not a quantity, and locale formatting renders it with a
 * thousands separator — "2,026" shipped in eleven projects in this estate
 * before anyone opened a browser and looked at the footer.
 */
(function () {
  var year = String(new Date().getFullYear());
  var slots = document.querySelectorAll('[data-year]');
  for (var i = 0; i < slots.length; i += 1) {
    if (slots[i].textContent !== year) slots[i].textContent = year;
  }
})();
