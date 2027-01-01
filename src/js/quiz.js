/**
 * Check the self-check questions, in the reader's browser.
 *
 * THE ANSWER IS NOT HIDDEN, AND CANNOT BE.
 *
 * This is a static site: whatever the page needs to mark an answer right must
 * be in the page, so `data-right` is readable in View Source by anyone who
 * looks. Hashing it, encoding the index, or fetching a key would each make the
 * markup unreadable and the build more fragile while stopping nobody — the
 * hash ships in the same file as the thing it hashes. So the attribute is
 * plain, and the explanation next to it is a <details> the reader can simply
 * open. These are self-checks, not an exam; a reader who wants the answer has
 * already been handed one by every Practice block on the site.
 *
 * What that buys: with this script blocked or broken, the question, the
 * options and the explanation are all still readable. The checking is the
 * enhancement, not the content.
 *
 * Progress: a page whose questions are ALL answered correctly dispatches
 * `learnhub:lesson-complete`, which app.js turns into the existing
 * `learnhub.progress.v1` tick. Nothing is stored from here — a second key for
 * per-question state would have to be read somewhere to be worth writing, and
 * the sidebar tick is the only readout this needs.
 */
(function () {
  var quizzes = document.querySelectorAll('[data-quiz]');
  if (!quizzes.length) return;

  // Correct answers so far, by quiz, so the "all of them" test does not depend
  // on the reader leaving the right radio selected at the end.
  var solved = {};
  var announced = false;

  function settle(quiz, index) {
    var chosen = quiz.querySelector('.quiz__radio:checked');
    if (!chosen) return;

    var right = chosen.hasAttribute('data-right');
    var result = quiz.querySelector('[data-quiz-result]');

    var options = quiz.querySelectorAll('.quiz__opt');
    for (var i = 0; i < options.length; i += 1) {
      var input = options[i].querySelector('.quiz__radio');
      options[i].classList.remove('is-right', 'is-wrong');
      // Mark only what the reader picked. Lighting up the correct option after
      // a wrong guess answers the question for them, and they can still pick
      // again — there is nothing to reveal yet.
      if (input === chosen) options[i].classList.add(right ? 'is-right' : 'is-wrong');
    }

    result.textContent = right
      ? 'Correct.'
      : 'Not quite — try another, or open Why below.';
    result.classList.remove('is-right', 'is-wrong');
    result.classList.add(right ? 'is-right' : 'is-wrong');

    // The reasoning is worth reading either way, and most worth reading when
    // the answer was a guess that happened to land.
    if (right) {
      var why = quiz.querySelector('.quiz__why');
      if (why) why.open = true;
      solved[index] = true;
    }

    var done = 0;
    for (var key in solved) if (solved[key]) done += 1;
    if (done === quizzes.length && !announced) {
      announced = true;
      document.dispatchEvent(new CustomEvent('learnhub:lesson-complete'));
    }
  }

  for (var q = 0; q < quizzes.length; q += 1) {
    (function (quiz, index) {
      // One listener per box rather than per radio, and `change` rather than
      // `click`: change fires for the keyboard too, which click on a label
      // does not reliably do.
      quiz.addEventListener('change', function (event) {
        if (event.target.classList.contains('quiz__radio')) settle(quiz, index);
      });
    })(quizzes[q], q);
  }
})();
