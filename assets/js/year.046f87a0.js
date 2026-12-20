(function () {
var year = String(new Date().getFullYear());
var slots = document.querySelectorAll('[data-year]');
for (var i = 0; i < slots.length; i += 1) {
if (slots[i].textContent !== year) slots[i].textContent = year;
}
})();