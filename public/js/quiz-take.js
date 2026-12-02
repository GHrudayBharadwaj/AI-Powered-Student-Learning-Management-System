// =============================================================
// quiz-take.js — take a quiz, see instant results
// =============================================================
// URL: quiz-take.html?id=<quiz-id>
// Flow:
// 1. Load the quiz questions from the database.
// 2. The student picks one option per question.
// 3. On "Submit", the score is calculated IN THE BROWSER (comparing
// The backend scores answers privately and saves the attempt to MongoDB.

import { requireAuth, getMyProfile, getQuizById, submitQuizAnswers } from './api.js';
import { renderLayout, getPageContent, showLoading } from './layout.js';

const quizId = new URLSearchParams(window.location.search).get('id');
const LETTERS = ['A', 'B', 'C', 'D'];

let quiz = null;
let answers = []; // index chosen for each question, null when unanswered

async function init() {
  const user = await requireAuth();
  if (!user) return;

  const profile = await getMyProfile();
  renderLayout('quizzes', 'Take Quiz', {
    name: profile?.full_name || user.email,
    role: profile?.role,
  });

  const content = getPageContent();
  showLoading(content);

  try {
    quiz = await getQuizById(quizId);
    if (!quiz || !Array.isArray(quiz.questions) || quiz.questions.length === 0) {
      content.innerHTML = quizNotFoundHtml();
      return;
    }
    answers = new Array(quiz.questions.length).fill(null);
    render(content);
  } catch (err) {
    console.error('Quiz load failed:', err);
    content.innerHTML =
      '<div class="alert alert-error visible">Could not load this quiz. Please refresh the page.</div>';
  }
}

function quizNotFoundHtml() {
  return `
    <div class="card"><div class="empty-state">
      <div class="icon">🤔</div>
      <h3>Quiz not found</h3>
      <p class="text-soft mt-1">It may have been removed.</p>
      <a href="quizzes.html" class="btn btn-primary btn-sm mt-2">Back to Quizzes</a>
    </div></div>`;
}

// ---------- render the questions ----------
function render(el) {
  el.innerHTML = `
    <a href="quizzes.html" class="text-small">← Back to quizzes</a>
    <div class="page-header mt-1">
      <h1>${escapeHtml(quiz.title)}</h1>
      <p>${escapeHtml(quiz.courses?.title || 'General')} · ${quiz.questions.length} questions · choose one answer per question</p>
    </div>
    <div id="quiz-questions">
      ${quiz.questions.map((q, qi) => questionHtml(q, qi)).join('')}
    </div>
    <div class="card mt-2 flex-between">
      <span class="text-soft text-small" id="answered-count">0 of ${quiz.questions.length} answered</span>
      <button id="submit-quiz" class="btn btn-primary btn-lg">Submit Answers</button>
    </div>
    <div id="result-area"></div>
  `;

  attachHandlers();
}

function questionHtml(question, qi) {
  return `
    <div class="card mb-2 question-block" data-question-index="${qi}">
      <h3 style="font-size:1rem; margin-bottom:14px">${qi + 1}. ${escapeHtml(question.question)}</h3>
      ${question.options
        .map(
          (opt, oi) => `
        <button type="button" class="quiz-option" data-question="${qi}" data-option="${oi}">
          <span class="option-key">${LETTERS[oi] || oi + 1}</span>
          <span>${escapeHtml(opt)}</span>
        </button>`
        )
        .join('')}
      <div class="feedback text-small mt-1"></div>
    </div>`;
}

// ---------- interactions ----------
function attachHandlers() {
  const questionsEl = document.getElementById('quiz-questions');

  // Option clicks: select one option per question (radio-style)
  questionsEl.addEventListener('click', (event) => {
    const btn = event.target.closest('.quiz-option');
    if (!btn || btn.disabled) return;

    const qi = Number(btn.dataset.question);
    const oi = Number(btn.dataset.option);
    answers[qi] = oi;

    // Clear the highlight on this question's other options
    questionsEl
      .querySelectorAll(`.quiz-option[data-question="${qi}"]`)
      .forEach((b) => b.classList.remove('selected'));
    btn.classList.add('selected');

    updateAnsweredCount();
  });

  document.getElementById('submit-quiz').addEventListener('click', submitQuiz);
}

function updateAnsweredCount() {
  const answered = answers.filter((a) => a !== null).length;
  document.getElementById('answered-count').textContent =
    `${answered} of ${answers.length} answered`;
}

// ---------- scoring and saving ----------
async function submitQuiz() {
  const unanswered = answers.filter((a) => a === null).length;
  if (unanswered > 0) {
    const proceed = confirm(`You have ${unanswered} unanswered question(s). Submit anyway?`);
    if (!proceed) return;
  }

  const submitBtn = document.getElementById('submit-quiz');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Scoring...';

  let result;
  try {
    result = await submitQuizAnswers(quizId, answers);
  } catch (err) {
    console.error('Could not submit quiz:', err);
    document.getElementById('result-area').innerHTML =
      `<div class="alert alert-error visible">${escapeHtml(err.message)} Please try again.</div>`;
    submitBtn.disabled = false;
    submitBtn.textContent = 'Submit Answers';
    return;
  }

  const { score, total, percentage: pct } = result;
  quiz.questions.forEach((question, qi) => {
    const block = document.querySelector(`.question-block[data-question-index="${qi}"]`);
    const correctIndex = result.feedback[qi].correct_answer;
    block.querySelectorAll('.quiz-option').forEach((optBtn) => {
      const oi = Number(optBtn.dataset.option);
      optBtn.disabled = true;
      if (oi === correctIndex) optBtn.classList.add('correct');
      else if (oi === answers[qi]) optBtn.classList.add('wrong');
    });
    const feedback = block.querySelector('.feedback');
    const correctText = escapeHtml(question.options[correctIndex]);
    feedback.innerHTML = result.feedback[qi].correct
      ? '<span class="badge badge-green">Correct</span>'
      : `<span class="badge badge-red">Incorrect</span>
        <span class="text-soft ml-1"> Correct answer: <strong>${LETTERS[correctIndex]}. ${correctText}</strong></span>`;
  });

  const message =
    pct >= 80
      ? 'Excellent work!'
      : pct >= 50
        ? 'Good job — keep practicing!'
        : 'Keep studying, you will get there!';

  document.getElementById('result-area').innerHTML = `
    <div class="card mt-3" style="text-align:center; background: linear-gradient(135deg, #1e3a8a, var(--secondary)); color:#fff; border:none">
      <h2>Quiz Complete!</h2>
      <div style="font-size:3rem; font-weight:800; margin:10px 0">${pct}%</div>
      <p style="opacity:0.9">You scored ${score} out of ${total}. ${message}</p>
      <div class="mt-3" style="display:flex; gap:12px; justify-content:center; flex-wrap:wrap">
        <a href="quizzes.html" class="btn" style="background:#fff; color:var(--primary)">Back to Quizzes</a>
        <a href="performance.html" class="btn" style="background:rgba(255,255,255,0.2); color:#fff">View My Performance</a>
      </div>
    </div>`;
  document.getElementById('result-area').scrollIntoView({ behavior: 'smooth' });

  submitBtn.textContent = 'Submitted';
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = String(text ?? '');
  return div.innerHTML;
}

init();
