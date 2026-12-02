// =============================================================
// auth.js — logic for the login and register pages
// =============================================================
// Forms are validated in the browser, then submitted to FastAPI.
// Password hashing and token creation happen on the server.

import { apiRequest, getCurrentUser, saveSession } from './api.js';

// ---------- small helpers ----------
function showAlert(message, isError = true) {
  const alertBox = document.getElementById('alert');
  alertBox.textContent = message;
  alertBox.className = `alert ${isError ? 'alert-error' : 'alert-success'} visible`;
}

function setFieldError(id, show) {
  document.getElementById(id)?.classList.toggle('visible', show);
}

function setLoading(isLoading, btn, label) {
  btn.disabled = isLoading;
  btn.textContent = isLoading ? 'Please wait...' : label;
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// If already signed in, skip straight to the dashboard.
getCurrentUser()
  .then((user) => {
    if (user) window.location.href = 'dashboard.html';
  })
  .catch(() => {});

// ---------- LOGIN ----------
const loginForm = document.getElementById('login-form');
if (loginForm) {
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const btn = document.getElementById('submit-btn');

    // Client-side validation first
    const emailOk = emailPattern.test(email);
    const passwordOk = password.length >= 1;
    setFieldError('email-error', !emailOk);
    setFieldError('password-error', !passwordOk);
    if (!emailOk || !passwordOk) return;

    try {
      setLoading(true, btn, 'Log In');
      const session = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      saveSession(session);
      window.location.href = 'dashboard.html'; // success: go to dashboard
    } catch (err) {
      showAlert(err.message || 'Could not log in. Check that the backend is running.');
      setLoading(false, btn, 'Log In');
    }
  });
}

// ---------- REGISTER ----------
const registerForm = document.getElementById('register-form');
if (registerForm) {
  registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const fullName = document.getElementById('full-name').value.trim();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const confirmPassword = document.getElementById('confirm-password').value;
    const btn = document.getElementById('submit-btn');

    // Validate every field before sending
    const nameOk = fullName.length >= 2;
    const emailOk = emailPattern.test(email);
    const passwordOk = password.length >= 8;
    const matchOk = password === confirmPassword;
    setFieldError('name-error', !nameOk);
    setFieldError('email-error', !emailOk);
    setFieldError('password-error', !passwordOk);
    setFieldError('confirm-error', !matchOk);
    if (!nameOk || !emailOk || !passwordOk || !matchOk) return;

    try {
      setLoading(true, btn, 'Create Account');
      const session = await apiRequest('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ full_name: fullName, email, password }),
      });
      saveSession(session);
      showAlert('Account created! Taking you to your dashboard...', false);
      setTimeout(() => (window.location.href = 'dashboard.html'), 1200);
    } catch (err) {
      showAlert(err.message || 'Could not create your account. Check that the backend is running.');
      setLoading(false, btn, 'Create Account');
    }
  });
}
