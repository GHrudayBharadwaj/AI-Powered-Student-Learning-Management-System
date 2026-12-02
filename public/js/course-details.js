// =============================================================
// course-details.js — the Course Details page
// =============================================================
// URL: course-details.html?id=<course-id>
// Shows the course info, the learning materials (accordion
// sections), an Enroll / Complete button, and marks the course as
// recently accessed by updating the learning progress document.

import {
  requireAuth,
  getMyProfile,
  getCourseById,
  getEnrollmentStatus,
  enrollInCourse,
  markCourseCompleted,
  saveProgress,
  getMyProgress,
} from './api.js';
import { renderLayout, getPageContent, showLoading, safeImageUrl } from './layout.js';

const courseId = new URLSearchParams(window.location.search).get('id');

let enrolled = false;
let completed = false;
let materialsRead = false;
let currentCourse = null;

async function init() {
  const user = await requireAuth();
  if (!user) return;

  const profile = await getMyProfile();
  renderLayout('explore', 'Course Details', {
    name: profile?.full_name || user.email,
    role: profile?.role,
  });

  const content = getPageContent();
  showLoading(content);

  if (!courseId) {
    content.innerHTML = noCourseHtml();
    return;
  }

  try {
    currentCourse = await getCourseById(courseId);
    if (!currentCourse) {
      content.innerHTML = noCourseHtml();
      return;
    }

    const status = await getEnrollmentStatus(courseId);
    enrolled = Boolean(status?.enrolled);
    completed = Boolean(status?.completed);

    // Load saved progress so "materials read" survives page reloads
    const progressRows = await getMyProgress();
    const saved = progressRows.find((row) => row.course_id === courseId);
    materialsRead = completed || Boolean(saved?.materials_read);

    // Opening an enrolled course counts as "recently accessed" without lowering existing progress
    if (enrolled) {
      const targetPercent = completed
        ? 100
        : materialsRead
          ? 100
          : Math.max(25, Number(saved?.percent_complete || 0));
      await saveProgress(courseId, targetPercent, materialsRead);
    }

    render(content);
  } catch (err) {
    console.error('Course details load failed:', err);
    content.innerHTML =
      '<div class="alert alert-error visible">Could not load this course. Please refresh the page.</div>';
  }
}

function noCourseHtml() {
  return `
    <div class="card"><div class="empty-state">
      <div class="icon">🤔</div>
      <h3>Course not found</h3>
      <p class="text-soft mt-1">It may have been removed.</p>
      <a href="courses.html" class="btn btn-primary btn-sm mt-2">Back to Courses</a>
    </div></div>`;
}

function render(el) {
  const materials = Array.isArray(currentCourse.materials) ? currentCourse.materials : [];

  el.innerHTML = `
    <a href="courses.html" class="text-small">← Back to courses</a>

    <div class="card mt-2" style="padding:0; overflow:hidden">
      <img src="${safeImageUrl(currentCourse.image_url)}" alt="${escapeHtml(currentCourse.title)}" style="height:260px; width:100%; object-fit:cover" />
      <div style="padding:28px">
        <div class="flex-between mb-1">
          <span class="badge badge-blue">${escapeHtml(currentCourse.level)}</span>
          <span class="text-soft text-small">⏱ ${currentCourse.duration_hours} hours &nbsp;·&nbsp; 👤 ${escapeHtml(currentCourse.instructor)}</span>
        </div>
        <h1 style="font-size:1.6rem; margin-bottom:10px">${escapeHtml(currentCourse.title)}</h1>
        <p class="text-soft">${escapeHtml(currentCourse.description)}</p>
        <div class="mt-3" id="action-area" style="display:flex; gap:10px; align-items:center; flex-wrap:wrap">
          ${
            enrolled
              ? completed
                ? '<span class="badge badge-green">Completed ✓</span>'
                : '<button id="complete-btn" class="btn btn-success">Mark course as completed</button>'
              : '<button id="enroll-btn" class="btn btn-primary btn-lg">Enroll in this course</button>'
          }
          ${enrolled ? '<a href="quizzes.html" class="btn btn-outline">Take the quiz</a>' : ''}
        </div>
        <div id="action-alert" class="alert alert-success mt-2"></div>
      </div>
    </div>

    <!-- Learning materials as an accordion -->
    <h3 class="mt-3 mb-2">Learning Materials</h3>
    <div class="card">
      ${
        materials.length === 0
          ? '<p class="text-soft">No materials have been added to this course yet.</p>'
          : `
        <label style="display:flex; align-items:center; gap:10px; font-weight:600; margin-bottom:14px; cursor:pointer">
          <input type="checkbox" id="materials-checkbox" ${materialsRead ? 'checked' : ''} ${enrolled ? '' : 'disabled'} style="width:18px;height:18px" />
          I have read all the materials
        </label>
        ${enrolled ? '' : '<p class="text-soft text-small mb-2">Enroll in this course to track your material progress.</p>'}
        ${materials
          .map(
            (m, i) => `
          <details ${i === 0 ? 'open' : ''} style="border:1px solid var(--border); border-radius:10px; margin-bottom:10px; padding:14px 18px">
            <summary style="font-weight:600; cursor:pointer">${escapeHtml(m.title)}</summary>
            <p class="text-soft mt-1" style="font-size:0.93rem; white-space:pre-wrap">${escapeHtml(m.content)}</p>
          </details>`
          )
          .join('')}`
      }
    </div>
  `;

  attachHandlers(el);
}

function attachHandlers(content) {
  const enrollBtn = document.getElementById('enroll-btn');
  if (enrollBtn) {
    enrollBtn.addEventListener('click', async () => {
      enrollBtn.disabled = true;
      enrollBtn.textContent = 'Enrolling...';
      try {
        await enrollInCourse(courseId);
        enrolled = true;
        await saveProgress(courseId, 25, false);
        render(content);
        showActionAlert(`You are enrolled in "${currentCourse.title}"!`);
      } catch (err) {
        console.error('Enroll failed:', err);
        enrollBtn.disabled = false;
        enrollBtn.textContent = 'Enroll in this course';
        showActionAlert('Could not enroll right now. Please try again.', true);
      }
    });
  }

  const completeBtn = document.getElementById('complete-btn');
  if (completeBtn) {
    completeBtn.addEventListener('click', async () => {
      completeBtn.disabled = true;
      completeBtn.textContent = 'Saving...';
      try {
        await markCourseCompleted(courseId);
        completed = true;
        materialsRead = true;
        await saveProgress(courseId, 100, true);
        render(content);
        showActionAlert('Congratulations! Course marked as completed. 🎉');
      } catch (err) {
        console.error('Complete failed:', err);
        completeBtn.disabled = false;
        completeBtn.textContent = 'Mark course as completed';
        showActionAlert('Could not save completion. Please try again.', true);
      }
    });
  }

  const checkbox = document.getElementById('materials-checkbox');
  if (checkbox) {
    checkbox.addEventListener('change', async () => {
      materialsRead = checkbox.checked;
      try {
        await saveProgress(courseId, completed || materialsRead ? 100 : 25, materialsRead);
      } catch (err) {
        console.error('Progress save failed:', err);
      }
    });
  }
}

function showActionAlert(message, isError = false) {
  const alertBox = document.getElementById('action-alert');
  if (!alertBox) return;
  alertBox.textContent = message;
  alertBox.className = `alert ${isError ? 'alert-error' : 'alert-success'} visible mt-2`;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = String(text ?? '');
  return div.innerHTML;
}

init();
