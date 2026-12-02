// =============================================================
// admin.js — Admin workspace for managing courses, materials,
// quizzes, and viewing registered student accounts
// =============================================================

import { apiRequest, getCourses, getMyProfile, requireAuth } from './api.js';
import { getPageContent, renderLayout, showLoading } from './layout.js';

let courseCatalog = [];
let studentsList = [];
let quizzesList = [];
let draftMaterials = [];
let draftQuestions = [emptyQuestion()];

function emptyQuestion() {
  return { question: '', options: ['', '', '', ''], correct: 0 };
}

async function init() {
  const user = await requireAuth();
  if (!user) return;
  const profile = await getMyProfile();
  if (profile.role !== 'admin') {
    window.location.href = 'dashboard.html';
    return;
  }
  renderLayout('admin', 'Admin', { name: profile.full_name, role: profile.role });
  await refreshAdminWorkspace();
}

async function refreshAdminWorkspace(feedback = {}) {
  const content = getPageContent();
  if (!courseCatalog.length && !quizzesList.length && !studentsList.length) {
    showLoading(content);
  }
  try {
    const [courses, students, quizzes] = await Promise.all([
      getCourses(),
      apiRequest('/auth/students'),
      apiRequest('/quizzes'),
    ]);
    courseCatalog = courses;
    studentsList = students;
    quizzesList = quizzes;
    render(content, feedback);
    bindEvents();
  } catch (error) {
    content.innerHTML = `<div class="alert alert-error visible">${escapeHtml(error.message)}</div>`;
  }
}

function render(content, feedback = {}) {
  content.innerHTML = `
    <div class="page-header">
      <h1>Admin workspace</h1>
      <p>Manage the course catalog, upload learning materials, create quizzes, and view registered students.</p>
    </div>
    <div class="admin-columns">
      <form class="card" id="course-form">
        <h2 class="section-title" id="course-form-heading">Add a course</h2>
        <div class="form-group"><label for="course-title">Course title</label><input id="course-title" required minlength="2" /></div>
        <div class="form-group"><label for="course-description">Description</label><textarea id="course-description" rows="3" required minlength="5"></textarea></div>
        <div class="form-group"><label for="course-instructor">Instructor</label><input id="course-instructor" required minlength="2" /></div>
        <div class="form-group"><label for="course-duration">Duration (hours)</label><input id="course-duration" type="number" min="1" value="8" required /></div>
        <div class="form-group"><label for="course-level">Level</label><select id="course-level"><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></div>
        <div class="form-group"><label for="course-image">Image URL (optional)</label><input id="course-image" type="url" placeholder="https://..." /></div>

        <div class="builder-box">
          <div class="flex-between mb-1">
            <strong>Learning materials</strong>
            <div style="display:flex; gap:8px; flex-wrap:wrap">
              <label class="btn btn-outline btn-sm" style="margin:0; cursor:pointer">
                Upload .txt/.md
                <input type="file" id="material-file-input" accept=".txt,.md,text/plain,text/markdown" hidden />
              </label>
              <button type="button" class="btn btn-outline btn-sm" id="add-material-btn">+ Add lesson</button>
            </div>
          </div>
          <div id="materials-builder"></div>
        </div>

        <div style="display:flex; gap:10px; flex-wrap:wrap">
          <button class="btn btn-primary" id="course-submit" type="submit">Create course</button>
          <button class="btn btn-outline" id="course-cancel" type="button" hidden>Cancel edit</button>
        </div>
        <p class="form-feedback" id="course-feedback" role="status">${escapeHtml(feedback.course || '')}</p>
      </form>

      <form class="card" id="quiz-form">
        <h2 class="section-title">Create a quiz</h2>
        <div class="form-group"><label for="quiz-title">Quiz title</label><input id="quiz-title" required minlength="2" /></div>
        <div class="form-group">
          <label for="quiz-course">Course</label>
          <select id="quiz-course" required>
            ${courseCatalog.map((course) => `<option value="${course.id}">${escapeHtml(course.title)}</option>`).join('')}
          </select>
        </div>

        <div class="builder-box">
          <div class="flex-between mb-1">
            <strong>Questions</strong>
            <button type="button" class="btn btn-outline btn-sm" id="add-question-btn">+ Add question</button>
          </div>
          <div id="questions-builder"></div>
        </div>

        <button class="btn btn-primary" type="submit" ${courseCatalog.length ? '' : 'disabled'}>Create quiz</button>
        <p class="form-feedback" id="quiz-feedback" role="status">${escapeHtml(feedback.quiz || '')}</p>
      </form>
    </div>

    <section class="card mt-2">
      <h2 class="section-title">Courses (${courseCatalog.length})</h2>
      ${courseCatalog.length
        ? `<div class="admin-list">${courseCatalog.map((course) => `
            <div class="admin-list-row">
              <div>
                <strong>${escapeHtml(course.title)}</strong>
                <div class="text-soft text-small">
                  ${escapeHtml(course.instructor)} · ${course.duration_hours} hours · ${Array.isArray(course.materials) ? course.materials.length : 0} lesson(s)
                </div>
              </div>
              <div class="admin-row-actions">
                <button type="button" class="btn btn-outline btn-sm edit-course" data-course-id="${course.id}">Edit</button>
                <button type="button" class="btn btn-danger btn-sm delete-course" data-course-id="${course.id}">Delete</button>
              </div>
            </div>`).join('')}</div>`
        : '<p>No courses available.</p>'}
    </section>

    <section class="card mt-2">
      <h2 class="section-title">Quizzes (${quizzesList.length})</h2>
      ${quizzesList.length
        ? `<div class="admin-list">${quizzesList.map((quiz) => `
            <div class="admin-list-row">
              <div>
                <strong>${escapeHtml(quiz.title)}</strong>
                <div class="text-soft text-small">${quiz.questions.length} question(s) · ${escapeHtml(quiz.courses?.title || 'General')}</div>
              </div>
              <button type="button" class="btn btn-danger btn-sm delete-quiz" data-quiz-id="${quiz.id}">Delete</button>
            </div>`).join('')}</div>`
        : '<p>No quizzes available.</p>'}
    </section>

    <section class="card mt-2">
      <h2 class="section-title">Registered students (${studentsList.length})</h2>
      ${studentsList.length
        ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead><tbody>${studentsList.map((student) => `<tr><td>${escapeHtml(student.full_name)}</td><td>${escapeHtml(student.email)}</td><td><span class="badge ${student.role === 'admin' ? 'badge-purple' : 'badge-blue'}">${escapeHtml(student.role)}</span></td></tr>`).join('')}</tbody></table></div>`
        : '<p>No accounts registered yet.</p>'}
    </section>`;

  renderMaterialsBuilder();
  renderQuestionsBuilder();
}

function renderMaterialsBuilder() {
  const container = document.getElementById('materials-builder');
  if (!container) return;
  if (draftMaterials.length === 0) {
    container.innerHTML = '<p class="text-soft text-small">No lessons added yet. Click "+ Add lesson" or upload a .txt/.md file.</p>';
    return;
  }
  container.innerHTML = draftMaterials
    .map(
      (mat, idx) => `
      <div class="builder-item" data-material-index="${idx}">
        <div class="flex-between mb-1">
          <span class="text-small"><strong>Lesson ${idx + 1}</strong></span>
          <button type="button" class="btn btn-danger btn-sm remove-material" data-index="${idx}">Remove</button>
        </div>
        <div class="form-group">
          <label for="mat-title-${idx}">Title</label>
          <input id="mat-title-${idx}" class="mat-title" data-index="${idx}" value="${escapeHtml(mat.title)}" required />
        </div>
        <div class="form-group" style="margin-bottom:0">
          <label for="mat-content-${idx}">Content</label>
          <textarea id="mat-content-${idx}" class="mat-content" data-index="${idx}" rows="3" required>${escapeHtml(mat.content)}</textarea>
        </div>
      </div>`
    )
    .join('');
}

function renderQuestionsBuilder() {
  const container = document.getElementById('questions-builder');
  if (!container) return;
  container.innerHTML = draftQuestions
    .map(
      (q, qi) => `
      <div class="builder-item" data-question-index="${qi}">
        <div class="flex-between mb-1">
          <span class="text-small"><strong>Question ${qi + 1}</strong></span>
          ${draftQuestions.length > 1 ? `<button type="button" class="btn btn-danger btn-sm remove-question" data-index="${qi}">Remove</button>` : ''}
        </div>
        <div class="form-group">
          <label for="q-text-${qi}">Question prompt</label>
          <input id="q-text-${qi}" class="q-text" data-index="${qi}" value="${escapeHtml(q.question)}" required minlength="5" />
        </div>
        ${[0, 1, 2, 3]
          .map(
            (oi) => `
          <div class="form-group">
            <label for="q-opt-${qi}-${oi}">Option ${oi + 1}</label>
            <input id="q-opt-${qi}-${oi}" class="q-opt" data-q="${qi}" data-o="${oi}" value="${escapeHtml(q.options[oi] || '')}" required />
          </div>`
          )
          .join('')}
        <div class="form-group" style="margin-bottom:0">
          <label for="q-correct-${qi}">Correct option</label>
          <select id="q-correct-${qi}" class="q-correct" data-index="${qi}">
            ${[0, 1, 2, 3].map((oi) => `<option value="${oi}" ${q.correct === oi ? 'selected' : ''}>Option ${oi + 1}</option>`).join('')}
          </select>
        </div>
      </div>`
    )
    .join('');
}

function syncMaterialsFromDom() {
  document.querySelectorAll('#materials-builder .builder-item').forEach((item) => {
    const idx = Number(item.dataset.materialIndex);
    draftMaterials[idx] = {
      title: item.querySelector('.mat-title').value,
      content: item.querySelector('.mat-content').value,
    };
  });
}

function syncQuestionsFromDom() {
  document.querySelectorAll('#questions-builder .builder-item').forEach((item) => {
    const qi = Number(item.dataset.questionIndex);
    draftQuestions[qi] = {
      question: item.querySelector('.q-text').value,
      options: [0, 1, 2, 3].map((oi) => item.querySelector(`.q-opt[data-o="${oi}"]`).value),
      correct: Number(item.querySelector('.q-correct').value),
    };
  });
}

function bindEvents() {
  // Material builder controls
  document.getElementById('add-material-btn').addEventListener('click', () => {
    syncMaterialsFromDom();
    draftMaterials.push({ title: '', content: '' });
    renderMaterialsBuilder();
  });

  document.getElementById('material-file-input').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    syncMaterialsFromDom();
    const baseTitle = file.name.replace(/\.[^/.]+$/, '');
    draftMaterials.push({ title: baseTitle || 'Uploaded Lesson', content: text.slice(0, 10000) });
    renderMaterialsBuilder();
    event.target.value = '';
  });

  document.getElementById('materials-builder').addEventListener('click', (event) => {
    const btn = event.target.closest('.remove-material');
    if (!btn) return;
    syncMaterialsFromDom();
    draftMaterials.splice(Number(btn.dataset.index), 1);
    renderMaterialsBuilder();
  });

  // Question builder controls
  document.getElementById('add-question-btn').addEventListener('click', () => {
    syncQuestionsFromDom();
    draftQuestions.push(emptyQuestion());
    renderQuestionsBuilder();
  });

  document.getElementById('questions-builder').addEventListener('click', (event) => {
    const btn = event.target.closest('.remove-question');
    if (!btn) return;
    syncQuestionsFromDom();
    draftQuestions.splice(Number(btn.dataset.index), 1);
    renderQuestionsBuilder();
  });

  // Course submit
  document.getElementById('course-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const feedback = document.getElementById('course-feedback');
    syncMaterialsFromDom();

    const cleanedMaterials = draftMaterials
      .map((m) => ({ title: m.title.trim(), content: m.content.trim() }))
      .filter((m) => m.title || m.content);

    if (cleanedMaterials.some((m) => !m.title || !m.content)) {
      feedback.textContent = 'Every lesson needs both a title and content.';
      return;
    }

    const data = {
      title: form.querySelector('#course-title').value.trim(),
      description: form.querySelector('#course-description').value.trim(),
      instructor: form.querySelector('#course-instructor').value.trim(),
      duration_hours: Number(form.querySelector('#course-duration').value),
      level: form.querySelector('#course-level').value,
      image_url: form.querySelector('#course-image').value.trim(),
      materials: cleanedMaterials,
    };

    try {
      const courseId = form.dataset.courseId;
      await apiRequest(courseId ? `/courses/${courseId}` : '/courses', {
        method: courseId ? 'PUT' : 'POST',
        body: JSON.stringify(data),
      });
      draftMaterials = [];
      await refreshAdminWorkspace({
        course: courseId ? 'Course updated.' : 'Course created.',
      });
    } catch (error) {
      feedback.textContent = error.message;
    }
  });

  // Quiz submit
  document.getElementById('quiz-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const feedback = document.getElementById('quiz-feedback');
    syncQuestionsFromDom();

    const data = {
      course_id: form.querySelector('#quiz-course').value,
      title: form.querySelector('#quiz-title').value.trim(),
      questions: draftQuestions.map((q) => ({
        question: q.question.trim(),
        options: q.options.map((opt) => opt.trim()),
        correct: q.correct,
      })),
    };

    try {
      await apiRequest('/quizzes', { method: 'POST', body: JSON.stringify(data) });
      draftQuestions = [emptyQuestion()];
      await refreshAdminWorkspace({ quiz: 'Quiz created.' });
    } catch (error) {
      feedback.textContent = error.message;
    }
  });

  // Course edit/delete
  document.querySelectorAll('.delete-course').forEach((button) => {
    button.addEventListener('click', async () => {
      if (!confirm('Delete this course and its related quizzes and enrollments?')) return;
      try {
        await apiRequest(`/courses/${button.dataset.courseId}`, { method: 'DELETE' });
        await refreshAdminWorkspace({ course: 'Course deleted.' });
      } catch (error) {
        alert(error.message);
      }
    });
  });

  document.querySelectorAll('.edit-course').forEach((button) => {
    button.addEventListener('click', () => {
      const course = courseCatalog.find((item) => item.id === button.dataset.courseId);
      if (!course) return;
      const form = document.getElementById('course-form');
      form.dataset.courseId = course.id;
      document.getElementById('course-form-heading').textContent = 'Edit course';
      form.querySelector('#course-title').value = course.title;
      form.querySelector('#course-description').value = course.description;
      form.querySelector('#course-instructor').value = course.instructor;
      form.querySelector('#course-duration').value = course.duration_hours;
      form.querySelector('#course-level').value = course.level;
      form.querySelector('#course-image').value = course.image_url || '';
      draftMaterials = Array.isArray(course.materials)
        ? course.materials.map((m) => ({ title: m.title, content: m.content }))
        : [];
      renderMaterialsBuilder();
      document.getElementById('course-submit').textContent = 'Save changes';
      document.getElementById('course-cancel').hidden = false;
      form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  document.getElementById('course-cancel').addEventListener('click', () => {
    const form = document.getElementById('course-form');
    form.reset();
    delete form.dataset.courseId;
    document.getElementById('course-form-heading').textContent = 'Add a course';
    draftMaterials = [];
    renderMaterialsBuilder();
    document.getElementById('course-submit').textContent = 'Create course';
    document.getElementById('course-cancel').hidden = true;
  });

  // Quiz delete
  document.querySelectorAll('.delete-quiz').forEach((button) => {
    button.addEventListener('click', async () => {
      if (!confirm('Delete this quiz and its saved results?')) return;
      try {
        await apiRequest(`/quizzes/${button.dataset.quizId}`, { method: 'DELETE' });
        await refreshAdminWorkspace({ quiz: 'Quiz deleted.' });
      } catch (error) {
        alert(error.message);
      }
    });
  });
}

function escapeHtml(value) {
  const element = document.createElement('div');
  element.textContent = String(value ?? '');
  return element.innerHTML;
}

init();
