/**
 * Page behaviour: copy buttons, and progress that needs no account.
 *
 * Progress is the only state this site keeps, and it is deliberately
 * per-browser: no sign-up is one of the four promises on the home page, so
 * there is nothing to sync and nothing to lose.
 *
 * Every localStorage access is wrapped: in a private window the accessor can
 * throw, and a thrown read must not take the copy buttons down with it.
 */
(function () {
  var KEY = 'learnhub.progress.v1';

  function readProgress() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (error) {
      return {};
    }
  }

  function writeProgress(value) {
    try {
      localStorage.setItem(KEY, JSON.stringify(value));
    } catch (error) {
      /* full, blocked, or private: the page works, it just will not remember */
    }
  }

  // ------------------------------------------------------------- copy

  function wireCopyButtons() {
    var buttons = document.querySelectorAll('[data-copy]');
    for (var i = 0; i < buttons.length; i += 1) {
      buttons[i].addEventListener('click', function (event) {
        var button = event.currentTarget;
        var figure = button.closest('.code');
        var code = figure && figure.querySelector('code');
        if (!code || !navigator.clipboard) return;

        navigator.clipboard.writeText(code.textContent).then(
          function () {
            var original = button.textContent;
            button.textContent = 'Copied';
            setTimeout(function () {
              button.textContent = original;
            }, 1400);
          },
          function () {
            button.textContent = 'Press Ctrl+C';
          },
        );
      });
    }
  }

  // --------------------------------------------------------- progress

  /** Mark the page being read as finished, once, after it has been read. */
  function recordThisPage() {
    var body = document.body;
    if (!body.classList.contains('page--lesson')) return;

    var current = window.location.pathname;
    if (!current) return;

    var progress = readProgress();
    if (progress[current]) return;

    // "Finished" means scrolled past the FAQ or spent a minute on it — not
    // merely opened. A tick for a page nobody read makes the bar a lie.
    var done = false;
    function mark() {
      if (done) return;
      done = true;
      progress[current] = new Date().toISOString().slice(0, 10);
      writeProgress(progress);
      paint();
    }

    var faq = document.querySelector('.faq');
    if (faq && 'IntersectionObserver' in window) {
      var observer = new IntersectionObserver(
        function (entries) {
          for (var i = 0; i < entries.length; i += 1) {
            if (entries[i].isIntersecting) {
              observer.disconnect();
              mark();
            }
          }
        },
        { threshold: 0.2 },
      );
      observer.observe(faq);
    }

    setTimeout(mark, 60000);
  }

  /** Tick the finished lessons and fill the bars. */
  function paint() {
    var progress = readProgress();

    var links = document.querySelectorAll('[data-lesson]');
    var totals = {};
    var dones = {};

    for (var i = 0; i < links.length; i += 1) {
      var link = links[i];
      var url = link.getAttribute('data-lesson');
      var track = url.split('/')[1] || '';
      totals[track] = (totals[track] || 0) + 1;
      if (progress[url]) {
        dones[track] = (dones[track] || 0) + 1;
        link.classList.add('is-done');
      } else {
        link.classList.remove('is-done');
      }
    }

    var bars = document.querySelectorAll('[data-progress-bar]');
    for (var b = 0; b < bars.length; b += 1) {
      var barTrack = bars[b].getAttribute('data-progress-bar');
      var total = totals[barTrack] || 0;
      var done = dones[barTrack] || 0;
      bars[b].style.width = total ? Math.round((done / total) * 100) + '%' : '0%';
    }

    var labels = document.querySelectorAll('[data-progress-for]');
    for (var l = 0; l < labels.length; l += 1) {
      var labelTrack = labels[l].getAttribute('data-progress-for');
      var labelTotal = totals[labelTrack] || 0;
      var labelDone = dones[labelTrack] || 0;
      if (labelTotal) labels[l].textContent = labelDone + ' of ' + labelTotal;
    }

    // "Start at lesson 1" becomes "Continue" once there is something to resume.
    var continues = document.querySelectorAll('[data-continue]');
    for (var c = 0; c < continues.length; c += 1) {
      var button = continues[c];
      var track = button.getAttribute('data-continue');
      var next = null;
      for (var k = 0; k < links.length; k += 1) {
        var candidate = links[k].getAttribute('data-lesson');
        if ((candidate.split('/')[1] || '') !== track) continue;
        if (!progress[candidate]) {
          next = links[k];
          break;
        }
      }
      if (next && (dones[track] || 0) > 0) {
        button.setAttribute('href', next.getAttribute('data-lesson'));
        button.textContent = 'Continue — ' + next.textContent + ' →';
      }
    }
  }

  wireCopyButtons();
  paint();
  recordThisPage();
})();
