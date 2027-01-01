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
      // Read the clock HERE, not when the script loaded. A date captured at
      // boot serves yesterday to anyone who left the tab open overnight.
      progress[current] = new Date().toISOString().slice(0, 10);
      writeProgress(progress);
      paint();
    }

    // A lesson WITH self-check questions is finished when they are answered,
    // not when the reader reached the bottom. Arming the scroll and timer
    // signals as well would hand out the tick for scrolling past the questions,
    // which is the one thing the questions exist to stop — so on these pages
    // quiz.js owns the mark, and on every page without questions the original
    // two signals stand unchanged.
    if (document.querySelector('[data-quiz]')) {
      document.addEventListener('learnhub:lesson-complete', mark);
      return;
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

  /**
   * Size each example preview to the example inside it.
   *
   * The HTML and CSS tracks render every example in a sandboxed srcdoc frame
   * so a reader sees the result and not only the measurements. A frame has no
   * intrinsic height, and these examples range from a 24px box to a 979px
   * document — 189 of the 237 are taller than any sensible fixed height — so a
   * single number either clips most of them or leaves most of them in
   * whitespace.
   *
   * The frame carries `sandbox="allow-same-origin"` and NOT `allow-scripts`,
   * which is what lets this read the content height while still guaranteeing
   * that nothing inside the frame can execute. The `height` attribute in the
   * markup stays as the no-JavaScript fallback.
   */
  function sizePreviews() {
    var frames = document.querySelectorAll('[data-preview]');

    function fit(frame) {
      try {
        var doc = frame.contentDocument;
        if (!doc || !doc.documentElement) return;

        // Collapse the frame before measuring. documentElement.scrollHeight is
        // floored at the frame's own height, so measuring it at the current
        // height would just report the height being replaced; at zero the
        // floor is gone and it reports the content.
        //
        // The body's scrollHeight is NOT the answer, and this is the bug this
        // replaced: a margin that collapses out of the body is not inside the
        // body's scroll height, so an example whose only content is a <p> —
        // with its default 1em margin — measured 24px, and the text was laid
        // out below that and clipped.
        frame.style.height = '0px';
        var height = Math.ceil(doc.documentElement.scrollHeight);
        frame.style.height = (height > 0 ? height : 220) + 'px';
      } catch (error) {
        /* a frame that cannot be read keeps its fallback height */
      }
    }

    for (var i = 0; i < frames.length; i += 1) {
      var frame = frames[i];
      fit(frame);
      frame.addEventListener('load', function (event) {
        fit(event.currentTarget);
      });
    }

    // Content can rewrap when the column changes width, which changes the
    // height the frame needs.
    var pending;
    window.addEventListener('resize', function () {
      clearTimeout(pending);
      pending = setTimeout(function () {
        for (var k = 0; k < frames.length; k += 1) fit(frames[k]);
      }, 150);
    });
  }

  wireCopyButtons();
  paint();
  recordThisPage();
  sizePreviews();
})();
