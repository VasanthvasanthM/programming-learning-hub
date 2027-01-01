(function () {
var KEY = 'learnhub.theme.v1';
var root = document.documentElement;
function read() {
try {
return localStorage.getItem(KEY);
} catch (error) {
return null;
}
}
function write(value) {
try {
if (value) localStorage.setItem(KEY, value);
else localStorage.removeItem(KEY);
} catch (error) {
}
}
function apply(value) {
if (value === 'dark' || value === 'light') root.setAttribute('data-theme', value);
else root.removeAttribute('data-theme');
}
apply(read());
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