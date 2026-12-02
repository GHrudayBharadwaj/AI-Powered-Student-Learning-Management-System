import { getMyProfile, requireAuth } from './api.js';
import { getPageContent, renderLayout } from './layout.js';

async function init() {
  const user = await requireAuth();
  if (!user) return;
  const profile = await getMyProfile();
  renderLayout('profile', 'Profile', { name: profile.full_name || user.email, role: profile.role });
  const content = getPageContent();
  const initials = (profile.full_name || profile.email).split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
  content.innerHTML = `
    <div class="page-header"><h1>Your Profile</h1><p>Account information for your SmartLearn account.</p></div>
    <section class="card profile-card">
      <div class="avatar profile-avatar">${escapeHtml(initials)}</div>
      <div>
        <h2>${escapeHtml(profile.full_name)}</h2>
        <p class="text-soft">${escapeHtml(profile.email)}</p>
        <span class="badge ${profile.role === 'admin' ? 'badge-purple' : 'badge-blue'}">${escapeHtml(profile.role)}</span>
      </div>
    </section>
    <section class="card mt-2">
      <h3>Account details</h3>
      <dl class="profile-details"><div><dt>Full name</dt><dd>${escapeHtml(profile.full_name)}</dd></div><div><dt>Email address</dt><dd>${escapeHtml(profile.email)}</dd></div><div><dt>Account type</dt><dd>${escapeHtml(profile.role)}</dd></div></dl>
    </section>`;
}

function escapeHtml(value) {
  const element = document.createElement('div');
  element.textContent = String(value ?? '');
  return element.innerHTML;
}

init();
