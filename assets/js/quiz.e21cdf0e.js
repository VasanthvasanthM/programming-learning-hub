(function () {
var quizzes = document.querySelectorAll('[data-quiz]');
if (!quizzes.length) return;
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
if (input === chosen) options[i].classList.add(right ? 'is-right' : 'is-wrong');
}
result.textContent = right
? 'Correct.'
: 'Not quite — try another, or open Why below.';
result.classList.remove('is-right', 'is-wrong');
result.classList.add(right ? 'is-right' : 'is-wrong');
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
quiz.addEventListener('change', function (event) {
if (event.target.classList.contains('quiz__radio')) settle(quiz, index);
});
})(quizzes[q], q);
}
})();