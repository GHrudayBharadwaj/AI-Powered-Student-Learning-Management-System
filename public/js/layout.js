// =============================================================
// layout.js — builds the sidebar, topbar, and page chrome
// =============================================================
// Every app page (dashboard, courses, ...) has an empty shell in
// its HTML. This file fills in the shared sidebar + topbar so the
// navigation lives in ONE place instead of being copied to every
// page. It also highlights the current page in the menu.

import { logout } from './api.js';

// The menu items use inline SVG icons so no icon library is needed.
const MENU = [
  { id: 'dashboard', label: 'Dashboard', href: 'dashboard.html', icon: 'M3 12l9-8 9 8M5 10v10a1 1 0 001 1h4v-6h4v6h4a1 1 0 001-1V10' },
  { id: 'my-courses', label: 'My Courses', href: 'courses.html?view=my', icon: 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253' },
  { id: 'explore', label: 'Explore Courses', href: 'courses.html', icon: 'M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z' },
  { id: 'ai', label: 'AI Learning Assistant', href: 'ai-assistant.html', icon: 'M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z' },
  { id: 'quizzes', label: 'Quizzes', href: 'quizzes.html', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4' },
  { id: 'performance', label: 'My Performance', href: 'performance.html', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
  { id: 'profile', label: 'Profile', href: 'profile.html', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
  { id: 'admin', label: 'Admin', href: 'admin.html', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z', adminOnly: true },
];

const LOGOUT_ICON = 'M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a2 2 0 01-2 2H6a2 2 0 01-2-2V7a2 2 0 012-2h5a2 2 0 012 2v1';

function iconSvg(path) {
  return `<svg fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
}

function escapeHtml(text) {
  const element = document.createElement('div');
  element.textContent = String(text ?? '');
  return element.innerHTML;
}

export function safeImageUrl(value) {
  const fallback = 'https://images.pexels.com/photos/4144923/pexels-photo-4144923.jpeg?auto=compress&cs=tinysrgb&w=800';
  try {
    const url = new URL(value || fallback, window.location.origin);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Builds the sidebar + topbar into the page's #app-root shell.
 * @param {string} activeId - which menu item is highlighted
 * @param {string} pageTitle - text shown in the top bar
 * @param {{name?: string, role?: string}} user - current user info
 */
export function renderLayout(activeId, pageTitle, user = {}) {
  const appRoot = document.getElementById('app-root');
  if (!appRoot) return;

  const initials = (user.name || 'S')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const roleBadge =
    user.role === 'admin'
      ? '<span class="badge badge-purple" style="margin-left:auto">Admin</span>'
      : '';

  appRoot.innerHTML = `
    <div class="app-layout">
      <aside class="sidebar" id="sidebar">
        <div class="brand">
          <span class="brand-logo">SL</span>
          <span>SmartLearn</span>
        </div>
        <nav>
          ${MENU.filter((item) => !item.adminOnly || user.role === 'admin').map(
            (item) => `
            <a href="${item.href}" class="${item.id === activeId ? 'active' : ''}">
              ${iconSvg(item.icon)}
              <span>${item.label}</span>
            </a>`
          ).join('')}
          <button type="button" class="sidebar-logout" id="logout-button">
            ${iconSvg(LOGOUT_ICON)}
            <span>Logout</span>
          </button>
        </nav>
      </aside>
      <div class="sidebar-backdrop" id="sidebar-backdrop"></div>
      <div class="app-main">
        <header class="topbar">
          <div style="display:flex;align-items:center;gap:12px">
            <button class="menu-toggle" id="menu-toggle" aria-label="Open menu">
              <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
            </button>
            <span class="topbar-title">${escapeHtml(pageTitle)}</span>
          </div>
          <div class="topbar-actions">
            ${roleBadge}
            <a href="ai-assistant.html" class="btn btn-outline btn-sm" title="Ask the AI assistant">AI Assistant</a>
            <div class="avatar" title="${escapeHtml(user.name || '')}">${escapeHtml(initials)}</div>
          </div>
        </header>
        <main class="app-content" id="page-content"></main>
      </div>
    </div>
  `;

  // Mobile hamburger menu
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  document.getElementById('menu-toggle')?.addEventListener('click', () => {
    sidebar.classList.add('open');
    backdrop.classList.add('show');
  });
  backdrop.addEventListener('click', () => {
    sidebar.classList.remove('open');
    backdrop.classList.remove('show');
  });
  document.getElementById('logout-button')?.addEventListener('click', logout);
}

/**
 * Gets the page content element inside the layout (after renderLayout).
 * @returns {HTMLElement|null}
 */
export function getPageContent() {
  return document.getElementById('page-content');
}

/**
 * Shows a friendly message block inside a container.
 * @param {HTMLElement} el
 * @param {string} icon - emoji or short symbol
 * @param {string} title
 * @param {string} [subtitle]
 */
export function showEmpty(el, icon, title, subtitle = '') {
  el.innerHTML = `
    <div class="empty-state">
      <div class="icon">${icon}</div>
      <h3>${title}</h3>
      ${subtitle ? `<p class="text-soft mt-1">${subtitle}</p>` : ''}
    </div>`;
}

/**
 * Shows a loading spinner inside a container.
 * @param {HTMLElement} el
 */
export function showLoading(el) {
  el.innerHTML = '<div class="spinner" role="status" aria-label="Loading"></div>';
}
