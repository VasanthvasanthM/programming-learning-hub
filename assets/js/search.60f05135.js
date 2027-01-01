(function () {
var MIN_QUERY = 2;
var MAX_RESULTS = 8;
var box = document.querySelector('[data-search]');
var input = document.querySelector('[data-search-input]');
var panel = document.querySelector('[data-search-panel]');
if (!box || !input || !panel) return;
if (!window.fetch || !window.Promise) {
box.hidden = true;
return;
}
var rows = null;
var lowerTitles = null;
var lowerDescriptions = null;
var titleWords = null;
var kinds = [];
var tracks = [];
var hasDescriptions = false;
var loading = null;
var failed = false;
var results = [];
var active = -1;
var open = false;
function loadIndex() {
if (loading) return loading;
var url = input.getAttribute('data-search-index');
if (!url) {
failed = true;
return null;
}
loading = fetch(url, { credentials: 'omit' })
.then(function (response) {
if (!response.ok) throw new Error('search index ' + response.status);
return response.json();
})
.then(function (data) {
kinds = data.kinds || [];
tracks = data.tracks || [];
hasDescriptions = data.d === 1;
rows = data.rows || [];
lowerTitles = new Array(rows.length);
lowerDescriptions = new Array(rows.length);
titleWords = new Array(rows.length);
for (var i = 0; i < rows.length; i += 1) {
lowerTitles[i] = String(rows[i][0]).toLowerCase();
lowerDescriptions[i] = hasDescriptions ? String(rows[i][1]).toLowerCase() : '';
titleWords[i] = tokenise(lowerTitles[i]).filter(function (word) {
return word.length >= DISTINCTIVE;
});
}
})
.catch(function () {
failed = true;
rows = null;
})
.then(function () {
search();
});
return loading;
}
function trackOf(row) {
return tracks[row[hasDescriptions ? 2 : 1]] || '';
}
function kindOf(row) {
return kinds[row[hasDescriptions ? 3 : 2]] || '';
}
function urlOf(row) {
return row[hasDescriptions ? 4 : 3];
}
var WORD_BREAK = /[^a-z0-9#+.]+/;
function tokenise(text) {
return text.split(WORD_BREAK).reduce(function (out, token) {
var word = token.replace(/^\.+/, '').replace(/\.+$/, '');
if (word.length >= 2) out.push(word);
return out;
}, []);
}
var ERROR_WORDS = /error|exception|cannot|undefined/;
var ERROR_CODE = /\b[a-z]{1,4}[0-9]{3,5}\b/;
function looksLikeError(query) {
return ERROR_WORDS.test(query) || ERROR_CODE.test(query);
}
var EXACT_TITLE = 1000;
var TITLE_PREFIX = 800;
var QUERY_PREFIX = 700;
var TITLE_CONTAINS = 600;
var QUERY_CONTAINS = 500;
var DESCRIPTION_CONTAINS = 300;
var ALL_TOKENS = 150;
var ERROR_BONUS = 90;
var TITLE_WORD_IN_PASTE = 450;
var PASTE_LENGTH = 25;
var DISTINCTIVE = 6;
var MIN_REVERSE_TITLE = 12;
function scoreRow(i, query, tokens, isPaste, boostErrors) {
var title = lowerTitles[i];
var reversible = title.length >= MIN_REVERSE_TITLE;
var score = 0;
if (title === query) score = EXACT_TITLE;
else if (title.indexOf(query) === 0) score = TITLE_PREFIX;
else if (reversible && query.indexOf(title) === 0) score = QUERY_PREFIX;
else if (title.indexOf(query) > 0) score = TITLE_CONTAINS;
else if (reversible && query.indexOf(title) > 0) score = QUERY_CONTAINS;
else if (isPaste && hasTitleWordIn(i, query)) score = TITLE_WORD_IN_PASTE;
else if (hasDescriptions && lowerDescriptions[i].indexOf(query) >= 0) {
score = DESCRIPTION_CONTAINS;
} else if (tokens.length > 1) {
var all = true;
for (var t = 0; t < tokens.length; t += 1) {
if (title.indexOf(tokens[t]) < 0 && lowerDescriptions[i].indexOf(tokens[t]) < 0) {
all = false;
break;
}
}
if (all) score = ALL_TOKENS;
}
if (score === 0) return 0;
if (boostErrors && kindOf(rows[i]) === 'error') score += ERROR_BONUS;
return score;
}
function hasTitleWordIn(i, query) {
var words = titleWords[i];
for (var w = 0; w < words.length; w += 1) {
if (query.indexOf(words[w]) >= 0) return true;
}
return false;
}
function rank(query) {
var tokens = tokenise(query);
var isPaste = query.length >= PASTE_LENGTH;
var boostErrors = looksLikeError(query);
var hits = [];
for (var i = 0; i < rows.length; i += 1) {
var score = scoreRow(i, query, tokens, isPaste, boostErrors);
if (score > 0) hits.push({ i: i, score: score });
}
hits.sort(function (a, b) {
if (b.score !== a.score) return b.score - a.score;
if (lowerTitles[a.i].length !== lowerTitles[b.i].length) {
return lowerTitles[a.i].length - lowerTitles[b.i].length;
}
return urlOf(rows[a.i]) < urlOf(rows[b.i]) ? -1 : 1;
});
return hits.slice(0, MAX_RESULTS);
}
function clear(node) {
while (node.firstChild) node.removeChild(node.firstChild);
}
function note(text) {
var element = document.createElement('p');
element.className = 'search__note';
element.textContent = text;
return element;
}
function resultNode(hit, position) {
var row = rows[hit.i];
var link = document.createElement('a');
link.className = 'search__item';
link.id = 'search-result-' + position;
link.setAttribute('role', 'option');
link.setAttribute('aria-selected', 'false');
link.href = urlOf(row);
var title = document.createElement('span');
title.className = 'search__item-title';
title.textContent = row[0];
link.appendChild(title);
var meta = document.createElement('span');
meta.className = 'search__item-meta';
var track = trackOf(row);
var kind = kindOf(row);
meta.textContent = track ? track + ' · ' + kind : kind;
link.appendChild(meta);
return link;
}
function closePanel() {
open = false;
active = -1;
panel.hidden = true;
input.setAttribute('aria-expanded', 'false');
input.removeAttribute('aria-activedescendant');
}
function openPanel() {
open = true;
panel.hidden = false;
input.setAttribute('aria-expanded', 'true');
}
function paintActive() {
var items = panel.querySelectorAll('.search__item');
for (var i = 0; i < items.length; i += 1) {
var on = i === active;
items[i].classList.toggle('is-active', on);
items[i].setAttribute('aria-selected', on ? 'true' : 'false');
if (on) {
input.setAttribute('aria-activedescendant', items[i].id);
if (items[i].scrollIntoView) items[i].scrollIntoView({ block: 'nearest' });
}
}
if (active < 0) input.removeAttribute('aria-activedescendant');
}
function search() {
var query = input.value.trim().toLowerCase();
if (query.length < MIN_QUERY) {
results = [];
closePanel();
clear(panel);
return;
}
clear(panel);
if (failed) {
results = [];
panel.appendChild(note('Search is unavailable right now.'));
openPanel();
return;
}
if (!rows) {
results = [];
panel.appendChild(note('Loading the index…'));
openPanel();
return;
}
results = rank(query);
if (results.length === 0) {
panel.appendChild(note('Nothing matches "' + input.value.trim() + '".'));
openPanel();
return;
}
var list = document.createElement('div');
list.className = 'search__list';
for (var i = 0; i < results.length; i += 1) {
list.appendChild(resultNode(results[i], i));
}
panel.appendChild(list);
var count = document.createElement('p');
count.className = 'search__note';
count.textContent =
results.length === MAX_RESULTS
? 'Top ' + MAX_RESULTS + ' matches'
: results.length + (results.length === 1 ? ' match' : ' matches');
panel.appendChild(count);
active = -1;
openPanel();
paintActive();
}
function move(delta) {
if (!open || results.length === 0) return;
if (active < 0) active = delta > 0 ? 0 : results.length - 1;
else active = (active + delta + results.length) % results.length;
paintActive();
}
function openActive() {
var items = panel.querySelectorAll('.search__item');
var target = items[active >= 0 ? active : 0];
if (target) window.location.assign(target.href);
}
input.addEventListener('focus', loadIndex);
input.addEventListener('keydown', function (event) {
loadIndex();
if (event.key === 'ArrowDown') {
event.preventDefault();
move(1);
} else if (event.key === 'ArrowUp') {
event.preventDefault();
move(-1);
} else if (event.key === 'Enter') {
if (open && results.length > 0) {
event.preventDefault();
openActive();
}
} else if (event.key === 'Escape') {
if (open) {
event.preventDefault();
closePanel();
} else {
input.value = '';
input.blur();
}
}
});
input.addEventListener('input', function () {
loadIndex();
search();
});
document.addEventListener('keydown', function (event) {
if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
var target = event.target;
var tag = target && target.tagName ? target.tagName.toLowerCase() : '';
if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
if (target && target.isContentEditable) return;
event.preventDefault();
input.focus();
input.select();
});
document.addEventListener('pointerdown', function (event) {
if (!open) return;
if (event.target === input || panel.contains(event.target)) return;
closePanel();
});
if (input.value.trim().length >= MIN_QUERY) {
loadIndex();
search();
}
})();