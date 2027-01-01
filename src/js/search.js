/**
 * On-site search over 883 pages, where the index is the whole problem.
 *
 * THE INDEX DOES NOT LOAD UNTIL THE READER INTENDS TO SEARCH. It is fetched on
 * the first focus of the box or the first key pressed in it, and nowhere else:
 *
 *   - nothing on the load path, and nothing in DOMContentLoaded
 *   - no <link rel="preload"> and no rel="prefetch" (see render.js)
 *   - NO hover trigger. Hover is not intent — a pointer crosses the header on
 *     its way to the nav, and a hover preload would hand back the page-weight
 *     advantage to every reader who never searches, which is most of them.
 *
 * So a lesson page weighs exactly what it weighed before this file existed,
 * plus this file. `npm run measure` prints both numbers.
 *
 * WHY THE BOX IS HIDDEN UNTIL JAVASCRIPT IS PRESENT. There is no backend, so
 * there is no honest `/search/?q=` to fall back to: a static results page would
 * need the very script that just failed to load in order to answer. Offering a
 * form that leads somewhere that also cannot answer is a worse lie than
 * offering no box. `theme.js` puts `js` on <html> before first paint and
 * `app.css` reveals `.search` only under it — so a reader without JavaScript
 * never sees a dead input, and a reader with it sees no layout shift.
 *
 * NO innerHTML ANYWHERE. Every result node is built with createElement and
 * textContent. The index is this project's own content and the query is the
 * reader's own typing, but a search panel is exactly where a project grows an
 * innerHTML highlighter six months later and ships an injection.
 */
(function () {
  var MIN_QUERY = 2;
  var MAX_RESULTS = 8;

  var box = document.querySelector('[data-search]');
  var input = document.querySelector('[data-search-input]');
  var panel = document.querySelector('[data-search-panel]');
  if (!box || !input || !panel) return;

  // No fetch, no search, so take the box away again.
  //
  // `html.js` is set by theme.js before first paint and is what reveals the
  // box; it proves only that scripts run at all. This is the second gate, and
  // the reason the reader cannot end up focusing an input that can never
  // answer. `.search[hidden]` in app.css beats the reveal rule.
  if (!window.fetch || !window.Promise) {
    box.hidden = true;
    return;
  }

  // --------------------------------------------------------------- state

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

  // ---------------------------------------------------------- the index

  /**
   * Fetch the index, once.
   *
   * Idempotent on purpose: focus and keydown both call it, and a reader who
   * clicks the box and then types must not start two downloads.
   */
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
        // The build says whether column 1 is a description; it is not inferred
        // from the row shape, so turning descriptions off cannot silently
        // reinterpret every track index as a description.
        hasDescriptions = data.d === 1;
        rows = data.rows || [];

        // Lower-cased once here rather than per keystroke. Matching 883 titles
        // and descriptions means touching ~150 KB of text, which is nothing
        // once but is an allocation per character typed if done in the loop.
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
        // Whatever happened, the reader has probably typed since.
        search();
      });

    return loading;
  }

  /** Column positions shift by one when the build omits descriptions. */
  function trackOf(row) {
    return tracks[row[hasDescriptions ? 2 : 1]] || '';
  }
  function kindOf(row) {
    return kinds[row[hasDescriptions ? 3 : 2]] || '';
  }
  function urlOf(row) {
    return row[hasDescriptions ? 4 : 3];
  }

  // --------------------------------------------------------------- rank

  /**
   * Does this query look like somebody pasting an error?
   *
   * That is the highest-intent search this site gets, so when it is true the
   * error pages are weighted up. The code shape covers the compilers that
   * number their diagnostics — E0382 (Rust), CS1002 (C#), TS2345
   * (TypeScript) — while Python and Java name theirs instead, which the word
   * list catches.
   */
  /**
   * Split text into words, on PUNCTUATION and not on whitespace.
   *
   * Splitting on whitespace alone is what made a pasted traceback match
   * nothing: every token came out wearing its punctuation — "(most", "last):",
   * "'name'" — and no title or description contains those. Error messages are
   * mostly punctuation, so this matters more here than it would anywhere else.
   *
   * `#`, `+` and `.` survive, because "C#", "C++", "Next.js" and "0.1" are
   * page subjects on this site and splitting them destroys the query. A
   * leading or trailing dot is then trimmed, so a sentence-ending "undefined."
   * still matches "undefined".
   */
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

  /**
   * The ranking tiers, highest first.
   *
   * The four the brief names are the spine — exact title, title prefix, title
   * contains, description contains. Two more sit between them, both earned by
   * what a pasted error actually looks like:
   *
   *   QUERY STARTS WITH TITLE. A reader pastes
   *   "TypeError: Cannot read properties of undefined (reading 'map')".
   *   The page is titled "TypeError: Cannot read properties of undefined" —
   *   the title is a prefix of the QUERY, so "title contains query" misses it
   *   entirely. This is the single most common real search here.
   *
   *   ALL TOKENS PRESENT, as the bottom tier. Without it "python list sort"
   *   returns nothing at all, because no page's title or description contains
   *   that exact run of characters. A substring-only search looks fine on
   *   one-word queries and is useless on the way people type.
   *
   * The gaps are 100 or more and the error bonus is 90, so the bonus reorders
   * WITHIN a tier and can never jump one: an exact title match is the first
   * result whatever kind of page it is.
   */
  var EXACT_TITLE = 1000;
  var TITLE_PREFIX = 800;
  var QUERY_PREFIX = 700;
  var TITLE_CONTAINS = 600;
  var QUERY_CONTAINS = 500;
  var DESCRIPTION_CONTAINS = 300;
  var ALL_TOKENS = 150;
  var ERROR_BONUS = 90;

  /**
   * A title word found inside a long pasted query. 450 sits between
   * QUERY_CONTAINS and DESCRIPTION_CONTAINS.
   */
  var TITLE_WORD_IN_PASTE = 450;

  /**
   * Below this many characters a query is being TYPED, above it it is being
   * PASTED, and the two want opposite matching.
   *
   * "Traceback (most recent call last): KeyError" matched nothing at all
   * before this existed. Every substring tier needs the query to sit inside a
   * title or the reverse, and the token tier needs EVERY token present — but a
   * pasted traceback carries five words of boilerplate ("traceback", "most",
   * "recent", "call", "last") that appear on no page here. The only thing in
   * that paste identifying the page is the word "KeyError".
   *
   * So for a long query the direction flips: a distinctive word from the TITLE
   * turning up in the paste is the match. It has to be gated on length,
   * because applied to a typed query it floods — "python lists" would score
   * every one of the 200-odd pages with "python" in the title at 450, burying
   * the description matches that are the better answer.
   */
  var PASTE_LENGTH = 25;

  /**
   * Six characters, so the word carries information on its own.
   *
   * "keyerror", "undefined", "borrow", "lifetime" qualify. "this", "list",
   * "name", "type", "call" do not, and every one of those appears in ordinary
   * English prose that happens to be in a stack trace.
   */
  var DISTINCTIVE = 6;

  /**
   * Reverse containment needs a title long enough to mean something.
   *
   * The shortest titles on this site are "JSON", "this", "useId" and "switch".
   * Without a floor, pasting "Cannot read properties of undefined (reading
   * 'this')" scores the lesson called "this" at QUERY_CONTAINS — above every
   * page whose DESCRIPTION actually discusses the error. Twelve characters is
   * past every one-word lesson title and well short of the error titles this
   * tier exists for, which run 30 to 50.
   */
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

  /** Does any distinctive word of this title appear in the query? */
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
      // A shorter title is the more specific page: for "keyerror", the page
      // called "KeyError: 'name'" beats one with the word buried in a longer
      // sentence. URL last, so the order is stable between keystrokes.
      if (lowerTitles[a.i].length !== lowerTitles[b.i].length) {
        return lowerTitles[a.i].length - lowerTitles[b.i].length;
      }
      return urlOf(rows[a.i]) < urlOf(rows[b.i]) ? -1 : 1;
    });

    return hits.slice(0, MAX_RESULTS);
  }

  // ------------------------------------------------------------- render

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

  /** Reflect `active` into the markup, and keep the row in view. */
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
      // Reached only in the window between the first keypress and the index
      // arriving, which is the one moment the reader is guaranteed to be
      // looking at this box.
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

  // ----------------------------------------------------------- keyboard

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
      // First Escape closes the panel; a second gives the page back, which is
      // what a reader who opened the box by mistake is reaching for.
      if (open) {
        event.preventDefault();
        closePanel();
      } else {
        input.value = '';
        input.blur();
      }
    }
  });

  /**
   * `input` also has to trigger the load, not only `keydown`.
   *
   * A keystroke is not the only way text gets into this box, and the ones it
   * misses are the ones that matter most here: PASTING WITH THE MOUSE — right
   * click, Paste — fires `input` and no `keydown` at all, and so do
   * drag-and-drop, autofill and dictation. Somebody pasting an error message
   * is the reader this whole feature is for, and wiring the fetch to keydown
   * alone left them typing into a box that had never started downloading.
   *
   * Found by driving the real browser; every build-time check was green, and
   * the markup is identical either way.
   */
  input.addEventListener('input', function () {
    loadIndex();
    search();
  });

  /**
   * `/` focuses the box — unless the reader is already typing somewhere.
   *
   * Without the target test this steals every slash typed into the SQL
   * playground's editor, and with a modifier it would shadow the browser's own
   * shortcuts.
   */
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

  // A click elsewhere closes the panel; focusout alone would fire before a
  // click on a result registers.
  document.addEventListener('pointerdown', function (event) {
    if (!open) return;
    if (event.target === input || panel.contains(event.target)) return;
    closePanel();
  });

  // The reader may already have typed: a deferred script runs after the HTML
  // is parsed, and a browser restores the previous value on a back-navigation.
  if (input.value.trim().length >= MIN_QUERY) {
    loadIndex();
    search();
  }
})();
