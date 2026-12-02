// api.js — the browser's single connection to the FastAPI backend.
// The JWT is kept in localStorage and sent only to our API, never to the AI provider.
const API_BASE = import.meta.env?.VITE_API_URL || 'http://127.0.0.1:8001';
const TOKEN_KEY = 'smartlearn_token';

/**
 * Send an HTTP request to FastAPI with automatic JSON parsing and JWT header.
 * @param {string} path - API route such as '/courses'
 * @param {RequestInit} [options] - fetch options
 */
export async function apiRequest(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = Array.isArray(data.detail)
      ? data.detail.map((item) => item.msg).join(', ')
      : data.detail;
    const error = new Error(detail || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function getCurrentUser() {
  if (!localStorage.getItem(TOKEN_KEY)) return null;
  try {
    return await apiRequest('/auth/me');
  } catch (error) {
    if (error.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      return null;
    }
    throw error;
  }
}

export async function getMyProfile() {
  return getCurrentUser();
}

export async function requireAuth() {
  let user;
  try {
    user = await getCurrentUser();
  } catch (error) {
    const message = document.createElement('p');
    message.className = 'alert alert-error visible';
    message.textContent = `Could not connect to the learning service: ${error.message}`;
    document.body.prepend(message);
    return null;
  }
  if (!user) {
    window.location.href = 'login.html';
    return null;
  }
  return user;
}

export function saveSession(data) {
  localStorage.setItem(TOKEN_KEY, data.access_token);
}

export async function logout() {
  localStorage.removeItem(TOKEN_KEY);
  window.location.href = 'index.html';
}

export function getCourses() {
  return apiRequest('/courses');
}

export function getCourseById(courseId) {
  return apiRequest(`/courses/${encodeURIComponent(courseId)}`);
}

export function getMyEnrollments() {
  return apiRequest('/enrollments/my-courses');
}

export function enrollInCourse(courseId) {
  return apiRequest('/enrollments', {
    method: 'POST',
    body: JSON.stringify({ course_id: courseId }),
  });
}

export async function getEnrollmentStatus(courseId) {
  return apiRequest(`/enrollments/check/${encodeURIComponent(courseId)}`);
}

export async function isEnrolled(courseId) {
  const result = await getEnrollmentStatus(courseId);
  return result.enrolled;
}

export function markCourseCompleted(courseId) {
  return apiRequest(`/enrollments/${encodeURIComponent(courseId)}/complete`, { method: 'PUT' });
}

export function getQuizzes() {
  return apiRequest('/quizzes');
}

export function getQuizById(quizId) {
  return apiRequest(`/quizzes/${encodeURIComponent(quizId)}`);
}

export function submitQuizAnswers(quizId, answers) {
  return apiRequest('/quizzes/submit', {
    method: 'POST',
    body: JSON.stringify({ quiz_id: quizId, answers }),
  });
}

export function getMyQuizResults() {
  return apiRequest('/quizzes/my-results');
}

export function getMyProgress() {
  return apiRequest('/progress/my');
}

export function saveProgress(courseId, percentComplete, materialsRead) {
  return apiRequest(`/progress/${encodeURIComponent(courseId)}`, {
    method: 'PUT',
    body: JSON.stringify({
      percent_complete: percentComplete,
      materials_read: materialsRead,
    }),
  });
}

export function askAI(question, history) {
  return apiRequest('/ai/chat', {
    method: 'POST',
    body: JSON.stringify({ question, history }),
  }).then((data) => data.reply);
}

export function getDashboardStats() {
  return apiRequest('/dashboard/stats');
}
