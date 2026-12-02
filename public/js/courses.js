// =============================================================
// courses.js — Explore Courses and My Courses pages
// =============================================================
// One page handles both views:
//   courses.html          -> Explore Courses (all courses, search/filter, enroll)
//   courses.html?view=my  -> My Courses (enrolled courses with progress bars)
// The sidebar links to each with the right query string.

import {
  requireAuth,
  getMyProfile,
  getCourses,
  getMyEnrollments,
  enrollInCourse,
} from './api.js';
import { renderLayout, getPageContent, showLoading, safeImageUrl } from './layout.js';

const isMyCoursesView = new URLSearchParams(window.location.search).get('view') === 'my';

let allCourses = [];
let enrollmentByCourse = new Map();
let searchTerm = '';
let levelFilter = 'All';

async function init() {
  const user = await requireAuth();
  if (!user) return;

  const profile = await getMyProfile();
  renderLayout(
    isMyCoursesView ? 'my-courses' : 'explore',
    isMyCoursesView ? 'My Courses' : 'Explore Courses',
    { name: profile?.full_name || user.email, role: profile?.role }
  );

  const content = getPageContent();
  showLoading(content);

  try {
    // Load the full catalog and the student's enrollments together,
    // then decide which cards to show and which are already enrolled.
    const [courses, enrollments] = await Promise.all([getCourses(), getMyEnrollments()]);
    allCourses = courses;
    enrollmentByCourse = new Map(enrollments.map((e) => [e.course_id, e]));

    renderShell(content);
    renderCourseGrid();
    attachHandlers(content);
  } catch (err) {
    console.error('Courses load failed:', err);
    content.innerHTML =
      '<div class="alert alert-error visible">Could not load courses. Please refresh the page.</div>';
  }
}

function renderShell(el) {
  const heading = isMyCoursesView ? 'My Courses' : 'Explore Courses';
  const sub = isMyCoursesView
    ? 'Courses you are enrolled in. Open one to continue learning.'
    : 'Browse the full catalog and enroll in any course that interests you.';

  el.innerHTML = `
    <div class="page-header">
      <h1>${heading}</h1>
      <p>${sub}</p>
    </div>
    <div id="course-banner" class="alert alert-success"></div>
    <div class="course-toolbar">
      <input
        type="search"
        id="course-search"
        class="search-input"
        placeholder="Search courses by title or instructor..."
        aria-label="Search courses"
      />
      <div class="filter-pills" id="level-filters">
        ${['All', 'Beginner', 'Intermediate', 'Advanced']
          .map(
            (lvl) =>
              `<button type="button" class="pill-btn ${lvl === levelFilter ? 'active' : ''}" data-level="${lvl}">${lvl}</button>`
          )
          .join('')}
      </div>
    </div>
    <div id="courses-container"></div>
  `;
}

function renderCourseGrid() {
  const container = document.getElementById('courses-container');
  if (!container) return;

  const query = searchTerm.trim().toLowerCase();
  const baseCourses = isMyCoursesView
    ? allCourses.filter((c) => enrollmentByCourse.has(c.id))
    : allCourses;

  const visibleCourses = baseCourses.filter((c) => {
    const matchesLevel = levelFilter === 'All' || c.level === levelFilter;
    const matchesSearch =
      !query ||
      c.title.toLowerCase().includes(query) ||
      c.instructor.toLowerCase().includes(query) ||
      c.description.toLowerCase().includes(query);
    return matchesLevel && matchesSearch;
  });

  if (visibleCourses.length === 0) {
    const noBaseCourses = baseCourses.length === 0;
    container.innerHTML = `
      <div class="card"><div class="empty-state">
        <div class="icon">${isMyCoursesView ? '🎓' : '🔍'}</div>
        <h3>${
          noBaseCourses
            ? isMyCoursesView
              ? 'You have not enrolled yet'
              : 'No courses available'
            : 'No matching courses'
        }</h3>
        <p class="text-soft mt-1">${
          noBaseCourses
            ? isMyCoursesView
              ? 'Visit Explore Courses and pick your first one.'
              : 'Check back soon — new courses are added by the admin.'
            : 'Try clearing your search or selecting a different level.'
        }</p>
        ${
          isMyCoursesView && noBaseCourses
            ? '<a href="courses.html" class="btn btn-primary btn-sm mt-2">Explore Courses</a>'
            : ''
        }
      </div></div>`;
    return;
  }

  container.innerHTML = `
    <div class="courses-grid" id="courses-grid">
      ${visibleCourses.map((c) => courseCardHtml(c, enrollmentByCourse.get(c.id))).join('')}
    </div>`;
}

function courseCardHtml(course, enrollment) {
  const enrolled = Boolean(enrollment);
  const progressPct = enrollment?.progress_percent ?? 0;
  const completed = Boolean(enrollment?.completed);

  return `
    <div class="card card-hover course-card">
      <img src="${safeImageUrl(course.image_url)}" alt="${escapeHtml(course.title)}" loading="lazy" />
      <div class="course-body">
        <div class="flex-between">
          <span class="badge ${course.level === 'Beginner' ? 'badge-green' : course.level === 'Advanced' ? 'badge-red' : 'badge-amber'}">${escapeHtml(course.level)}</span>
          <span class="text-soft text-small">⏱ ${course.duration_hours}h</span>
        </div>
        <h3>${escapeHtml(course.title)}</h3>
        <p class="text-soft text-small">${escapeHtml(course.description)}</p>
        <div class="meta">👤 ${escapeHtml(course.instructor)}</div>
        ${
          isMyCoursesView && enrolled
            ? `<div class="mt-1">
                 <div class="flex-between text-small mb-1">
                   <span class="text-soft">${completed ? 'Completed' : 'Progress'}</span>
                   <strong>${progressPct}%</strong>
                 </div>
                 <div class="progress-track"><div class="progress-fill" style="width:${progressPct}%"></div></div>
               </div>`
            : ''
        }
        <div class="mt-1" style="display:flex; gap:8px; margin-top:auto; align-items:center">
          <a class="btn btn-outline btn-sm" href="course-details.html?id=${course.id}">
            ${isMyCoursesView ? 'Continue' : 'Details'}
          </a>
          ${
            enrolled
              ? `<span class="badge ${completed ? 'badge-green' : 'badge-blue'}">${completed ? 'Completed' : 'Enrolled'}</span>`
              : `<button class="btn btn-primary btn-sm enroll-btn" data-course-id="${course.id}">Enroll</button>`
          }
        </div>
      </div>
    </div>`;
}

function showBanner(message, isError = false) {
  const banner = document.getElementById('course-banner');
  if (!banner) return;
  banner.textContent = message;
  banner.className = `alert ${isError ? 'alert-error' : 'alert-success'} visible`;
}

function attachHandlers(content) {
  document.getElementById('course-search')?.addEventListener('input', (event) => {
    searchTerm = event.target.value;
    renderCourseGrid();
  });

  document.getElementById('level-filters')?.addEventListener('click', (event) => {
    const pill = event.target.closest('.pill-btn');
    if (!pill) return;
    levelFilter = pill.dataset.level;
    document.querySelectorAll('#level-filters .pill-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.level === levelFilter);
    });
    renderCourseGrid();
  });

  // Event delegation for Enroll buttons
  content.addEventListener('click', async (event) => {
    const btn = event.target.closest('.enroll-btn');
    if (!btn) return;

    const courseId = btn.dataset.courseId;
    const course = allCourses.find((c) => c.id === courseId);
    btn.disabled = true;
    btn.textContent = 'Enrolling...';

    try {
      await enrollInCourse(courseId);
      enrollmentByCourse.set(courseId, {
        course_id: courseId,
        completed: false,
        progress_percent: 0,
      });
      renderCourseGrid();
      showBanner(`You are enrolled in "${course?.title || 'this course'}". Open it to start learning!`);
    } catch (err) {
      console.error('Enroll failed:', err);
      showBanner(err.message || 'Could not enroll right now. Please try again.', true);
      btn.disabled = false;
      btn.textContent = 'Enroll';
    }
  });
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = String(text ?? '');
  return div.innerHTML;
}

init();
