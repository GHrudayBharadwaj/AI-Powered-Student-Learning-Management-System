// =============================================================
// dashboard.js — the student dashboard page
// =============================================================
// Shows: welcome message, stat cards (enrollments, quizzes taken,
// average score, overall progress), a progress bar, a visual chart,
// recently accessed courses, and a shortcut to the AI assistant.
// Data comes from MongoDB through the FastAPI helpers in api.js.

import {
  requireAuth,
  getMyProfile,
  getMyEnrollments,
  getMyQuizResults,
  getDashboardStats,
} from './api.js';
import { renderLayout, getPageContent, showLoading, safeImageUrl } from './layout.js';

// ---------- load everything, then render ----------
async function init() {
  const user = await requireAuth();
  if (!user) return;

  const profile = await getMyProfile();
  renderLayout('dashboard', 'Dashboard', {
    name: profile?.full_name || user.email,
    role: profile?.role,
  });

  const content = getPageContent();
  showLoading(content);

  try {
    // Fetch all dashboard data in parallel (faster than one by one)
    const [enrollments, results, stats] = await Promise.all([
      getMyEnrollments(),
      getMyQuizResults(),
      getDashboardStats(),
    ]);

    render(content, {
      name: profile?.full_name || 'Student',
      enrollments,
      results,
      overallProgress: stats.course_completion_percent ?? 0,
      stats,
    });
  } catch (err) {
    console.error('Dashboard load failed:', err);
    content.innerHTML = `
      <div class="alert alert-error visible">
        Could not load your dashboard. Please refresh the page.
      </div>`;
  }
}

// ---------- rendering ----------
function render(el, data) {
  const recent = data.enrollments.slice(0, 3);
  const recentResults = data.results.slice(0, 5);

  el.innerHTML = `
    <div class="page-header">
      <h1>Welcome back, ${escapeHtml(data.name.split(' ')[0])} 👋</h1>
      <p>Here is a snapshot of your learning today.</p>
    </div>

    <!-- Stat cards -->
    <div class="stats-grid">
      <div class="card stat-card">
        <div class="stat-icon blue">🎓</div>
        <div><div class="stat-value">${data.stats.total_courses}</div><div class="stat-label">Enrolled Courses</div></div>
      </div>
      <div class="card stat-card">
        <div class="stat-icon purple">📝</div>
        <div><div class="stat-value">${data.stats.quizzes_attempted}</div><div class="stat-label">Completed Quizzes</div></div>
      </div>
      <div class="card stat-card">
        <div class="stat-icon green">🎯</div>
        <div><div class="stat-value">${data.stats.average_score}%</div><div class="stat-label">Average Quiz Score</div></div>
      </div>
      <div class="card stat-card">
        <div class="stat-icon amber">✅</div>
        <div><div class="stat-value">${data.overallProgress}%</div><div class="stat-label">Learning Progress</div></div>
      </div>
    </div>

    <div class="grid-2">
      <!-- Learning progress -->
      <div class="card">
        <div class="flex-between mb-2">
          <h3>Learning Progress</h3>
          <span class="badge badge-blue">${data.overallProgress}%</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${data.overallProgress}%"></div></div>
        <p class="text-soft text-small mt-2">
          You have completed ${data.stats.completed_courses} of ${data.stats.total_courses} enrolled course(s) (${data.overallProgress}% overall progress).
          ${data.enrollments.length === 0 ? 'Enroll in a course to start tracking progress!' : 'Keep it up!'}
        </p>
        <a href="courses.html" class="btn btn-primary btn-sm mt-2">Explore Courses</a>
      </div>

      <!-- Quick access to the AI assistant -->
      <div class="card" style="background: linear-gradient(135deg, #1e3a8a, var(--secondary)); color: #fff; border: none;">
        <h3>Need help studying?</h3>
        <p class="mt-1" style="opacity: 0.9; font-size: 0.93rem;">
          Ask your AI learning assistant anything — from "What is Python?"
          to "Explain SQL normalization." It is available 24/7.
        </p>
        <a href="ai-assistant.html" class="btn btn-lg mt-2" style="background:#fff; color: var(--primary)">Open AI Assistant</a>
      </div>
    </div>

    <!-- Simple visual chart -->
    <div class="card mt-3">
      <div class="flex-between mb-2">
        <h3>Quiz Score Trend</h3>
        <a href="performance.html" class="text-small">Full performance →</a>
      </div>
      ${recentResults.length === 0
        ? '<p class="text-soft text-small">Take a quiz to see your score chart appear here.</p>'
        : `<div class="bar-chart" aria-label="Recent quiz scores chart">
            ${recentResults
              .slice()
              .reverse()
              .map(
                (r) => `
              <div class="bar-col" title="${escapeHtml(r.quizzes?.title || 'Quiz')}: ${r.percentage}%">
                <span class="bar-value">${r.percentage}%</span>
                <div class="bar" style="height:${Math.max(4, Number(r.percentage))}%"></div>
                <span class="bar-label">${escapeHtml((r.quizzes?.title || 'Quiz').replace(' Quiz', '').slice(0, 14))}</span>
              </div>`
              )
              .join('')}
          </div>`}
    </div>

    <!-- Recently accessed courses -->
    <h3 class="mt-3 mb-2">Recently Accessed Courses</h3>
    ${data.enrollments.length === 0
      ? `<div class="card">${emptyCoursesHtml()}</div>`
      : `<div class="courses-grid">${recent.map(courseCardHtml).join('')}</div>`}

    <!-- Recent quiz results -->
    <h3 class="mt-3 mb-2">Recent Quiz Results</h3>
    <div class="card">
      ${data.results.length === 0
        ? '<div class="empty-state"><div class="icon">📝</div><h3>No quizzes yet</h3><p class="text-soft mt-1">Take your first quiz to see results here.</p><a href="quizzes.html" class="btn btn-primary btn-sm mt-2">Browse Quizzes</a></div>'
        : recentResultsTable(recentResults)}
    </div>
  `;
}

function emptyCoursesHtml() {
  return `
    <div class="empty-state">
      <div class="icon">🚀</div>
      <h3>No courses yet</h3>
      <p class="text-soft mt-1">Enroll in your first course to start learning.</p>
      <a href="courses.html" class="btn btn-primary btn-sm mt-2">Explore Courses</a>
    </div>`;
}

function courseCardHtml(enrollment) {
  const course = enrollment.courses || {};
  return `
    <a class="card card-hover course-card" href="course-details.html?id=${enrollment.course_id}" style="text-decoration:none;color:inherit">
      <img src="${safeImageUrl(course.image_url)}" alt="${escapeHtml(course.title || 'Course')}" loading="lazy" />
      <div class="course-body">
        <span class="badge ${enrollment.completed ? 'badge-green' : 'badge-blue'}" style="align-self:flex-start">
          ${enrollment.completed ? 'Completed' : `${enrollment.progress_percent || 0}% complete`}
        </span>
        <h3>${escapeHtml(course.title || 'Untitled course')}</h3>
        <div class="meta">
          <span>👤 ${escapeHtml(course.instructor || 'Staff')}</span>
          <span>⏱ ${course.duration_hours ?? 0}h</span>
        </div>
        <div class="progress-track mt-1"><div class="progress-fill" style="width:${enrollment.progress_percent || 0}%"></div></div>
      </div>
    </a>`;
}

function recentResultsTable(results) {
  return `
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr><th>Quiz</th><th>Score</th><th>Percentage</th><th>When</th></tr></thead>
        <tbody>
          ${results
            .map((r) => {
              const pct = Number(r.percentage);
              const badge = pct >= 80 ? 'badge-green' : pct >= 50 ? 'badge-amber' : 'badge-red';
              return `<tr>
                <td>${escapeHtml(r.quizzes?.title || 'Quiz')}</td>
                <td>${r.score}/${r.total}</td>
                <td><span class="badge ${badge}">${pct}%</span></td>
                <td class="text-soft text-small">${new Date(r.submitted_at).toLocaleDateString()}</td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>
    </div>`;
}

// Escapes special characters so user text can never inject HTML (XSS safety)
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = String(text ?? '');
  return div.innerHTML;
}

init();
