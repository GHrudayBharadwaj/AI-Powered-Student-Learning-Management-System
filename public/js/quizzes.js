// =============================================================
// quizzes.js — the Quizzes page (list of available quizzes)
// =============================================================
// Shows every quiz with its course name, number of questions, and
// the student's best result if they have taken it before.
// "Start Quiz" opens quiz-take.html?id=<quiz-id>.

import { requireAuth, getMyProfile, getQuizzes, getMyQuizResults } from './api.js';
import { renderLayout, getPageContent, showLoading, showEmpty } from './layout.js';

async function init() {
  const user = await requireAuth();
  if (!user) return;

  const profile = await getMyProfile();
  renderLayout('quizzes', 'Quizzes', {
    name: profile?.full_name || user.email,
    role: profile?.role,
  });

  const content = getPageContent();
  showLoading(content);

  try {
    const [quizzes, results] = await Promise.all([getQuizzes(), getMyQuizResults()]);

    // Best percentage per quiz, keyed by quiz id
    const bestByQuiz = {};
    for (const r of results) {
      const pct = Number(r.percentage);
      if (!bestByQuiz[r.quiz_id] || pct > bestByQuiz[r.quiz_id]) {
        bestByQuiz[r.quiz_id] = pct;
      }
    }

    render(content, quizzes, bestByQuiz);
  } catch (err) {
    console.error('Quizzes load failed:', err);
    content.innerHTML =
      '<div class="alert alert-error visible">Could not load quizzes. Please refresh the page.</div>';
  }
}

function render(el, quizzes, bestByQuiz) {
  el.innerHTML = `
    <div class="page-header">
      <h1>Quizzes</h1>
      <p>Test what you learned. Each quiz is scored instantly and saved to your results.</p>
    </div>
    ${
      quizzes.length === 0
        ? '<div class="card">' + emptyHtml() + '</div>'
        : `<div class="courses-grid" style="grid-template-columns: repeat(auto-fill, minmax(320px, 1fr))">
            ${quizzes.map((q) => quizCardHtml(q, bestByQuiz[q.id])).join('')}
          </div>`
    }`;
}

function emptyHtml() {
  return `
    <div class="empty-state">
      <div class="icon">📝</div>
      <h3>No quizzes available</h3>
      <p class="text-soft mt-1">Quizzes created by the admin will appear here.</p>
    </div>`;
}

function quizCardHtml(quiz, bestPct) {
  const questionCount = Array.isArray(quiz.questions) ? quiz.questions.length : 0;
  const bestBadge =
    bestPct === undefined
      ? '<span class="badge badge-blue">Not taken yet</span>'
      : `<span class="badge ${bestPct >= 80 ? 'badge-green' : bestPct >= 50 ? 'badge-amber' : 'badge-red'}">Best: ${bestPct}%</span>`;

  return `
    <div class="card card-hover course-card">
      <div class="course-body" style="padding:22px">
        <div class="flex-between">
          ${bestBadge}
          <span class="text-soft text-small">${questionCount} questions</span>
        </div>
        <h3>${escapeHtml(quiz.title)}</h3>
        <div class="meta">📚 ${escapeHtml(quiz.courses?.title || 'General')}</div>
        <div class="mt-2" style="margin-top:auto">
          <a href="quiz-take.html?id=${quiz.id}" class="btn btn-primary btn-sm ${
            questionCount === 0 ? 'disabled' : ''
          }" ${questionCount === 0 ? 'aria-disabled="true"' : ''}>Start Quiz</a>
        </div>
      </div>
    </div>`;
}

function emptyHtmlForList() {
  return emptyHtml();
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = String(text ?? '');
  return div.innerHTML;
}

init();
