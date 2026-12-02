import { getDashboardStats, getMyProfile, getMyQuizResults, requireAuth } from './api.js';
import { getPageContent, renderLayout, showLoading } from './layout.js';

async function init() {
  const user = await requireAuth();
  if (!user) return;
  const profile = await getMyProfile();
  renderLayout('performance', 'My Performance', {
    name: profile.full_name || user.email,
    role: profile.role,
  });
  const content = getPageContent();
  showLoading(content);
  try {
    const [stats, results] = await Promise.all([getDashboardStats(), getMyQuizResults()]);
    render(content, stats, results);
  } catch (error) {
    content.innerHTML = `<div class="alert alert-error visible">${escapeHtml(error.message)}</div>`;
  }
}

function render(content, stats, results) {
  const recent = results.slice(0, 8);
  content.innerHTML = `
    <div class="page-header"><h1>My Performance</h1><p>Review your learning progress and recent quiz results.</p></div>
    <div class="stats-grid">
      ${statCard('📝', 'Quizzes attempted', stats.quizzes_attempted, 'blue')}
      ${statCard('🎯', 'Average score', `${stats.average_score}%`, 'purple')}
      ${statCard('🏆', 'Highest score', `${stats.highest_score}%`, 'green')}
      ${statCard('📚', 'Course completion', `${stats.course_completion_percent}%`, 'amber')}
    </div>
    <section class="card">
      <h2 class="section-title">Recent quiz results</h2>
      ${recent.length ? `<div class="bar-chart" aria-label="Scores from recent quizzes">${recent.slice().reverse().map((result) => `
        <div class="bar-col" title="${escapeHtml(result.quizzes?.title || 'Quiz')}: ${result.percentage}%">
          <span class="bar-value">${result.percentage}%</span>
          <div class="bar" style="height:${Math.max(4, result.percentage)}%"></div>
          <span class="bar-label">${escapeHtml((result.quizzes?.title || 'Quiz').replace(' Quiz', '').slice(0, 14))}</span>
        </div>`).join('')}</div>` : '<div class="empty-state"><div class="icon">📊</div><h3>No scores to chart yet</h3><p class="text-soft mt-1">Complete a quiz to start tracking your performance.</p><a class="btn btn-primary btn-sm mt-2" href="quizzes.html">Browse quizzes</a></div>'}
    </section>
    <section class="card mt-2">
      <h2 class="section-title">Attempt history</h2>
      ${recent.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Quiz</th><th>Score</th><th>Percentage</th><th>Date</th></tr></thead><tbody>${recent.map((result) => `<tr>
        <td>${escapeHtml(result.quizzes?.title || 'Quiz')}</td><td>${result.score}/${result.total}</td>
        <td><span class="badge ${result.percentage >= 80 ? 'badge-green' : result.percentage >= 50 ? 'badge-amber' : 'badge-red'}">${result.percentage}%</span></td>
        <td>${new Date(result.submitted_at).toLocaleDateString()}</td></tr>`).join('')}</tbody></table></div>` : '<p class="text-soft mt-1">Your quiz results will appear here.</p>'}
    </section>`;
}

function statCard(icon, label, value, color) {
  return `<div class="card stat-card"><div class="stat-icon ${color}">${icon}</div><div><div class="stat-value">${value}</div><div class="stat-label">${label}</div></div></div>`;
}

function escapeHtml(value) {
  const element = document.createElement('div');
  element.textContent = String(value ?? '');
  return element.innerHTML;
}

init();
