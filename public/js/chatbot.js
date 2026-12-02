// =============================================================
// chatbot.js — AI Learning Assistant page
// =============================================================
// Sends questions to FastAPI (/ai/chat). FastAPI holds the LLM
// API key safely in environment variables and returns the reply.

import { askAI, getMyProfile, requireAuth } from './api.js';
import { getPageContent, renderLayout } from './layout.js';

const history = [];

const SAMPLE_PROMPTS = [
  'What is Python?',
  'Explain SQL JOINs with a simple example',
  'How does JWT authentication work?',
  'Difference between HTML, CSS, and JavaScript',
];

async function init() {
  const user = await requireAuth();
  if (!user) return;
  const profile = await getMyProfile();
  renderLayout('ai', 'AI Learning Assistant', {
    name: profile.full_name || user.email,
    role: profile.role,
  });

  const content = getPageContent();
  content.innerHTML = `
    <div class="page-header">
      <h1>Your AI study companion</h1>
      <p>Ask a question, explore a topic, or request a simple example.</p>
    </div>
    <section class="card chat-card">
      <div class="chat-toolbar">
        <div>
          <strong>Learning Assistant</strong>
          <div class="text-soft text-small">Replies are generated via FastAPI and never expose API keys</div>
        </div>
        <button class="btn btn-outline btn-sm" id="clear-chat" type="button">Clear conversation</button>
      </div>
      <div class="chat-window" id="chat-window" aria-live="polite" aria-label="Conversation">
        <div class="chat-bubble ai">Hi! I’m your learning assistant. What are you studying today?</div>
      </div>
      <div class="prompt-chips" id="prompt-chips" aria-label="Example questions">
        ${SAMPLE_PROMPTS.map(
          (prompt) => `<button type="button" class="prompt-chip" data-prompt="${escapeHtml(prompt)}">${escapeHtml(prompt)}</button>`
        ).join('')}
      </div>
      <form class="chat-form" id="chat-form">
        <label class="sr-only" for="chat-input">Your question</label>
        <textarea id="chat-input" rows="2" maxlength="2000" placeholder="Ask a learning question... (Press Enter to send)" required></textarea>
        <button class="btn btn-primary" id="send-button" type="submit">Send</button>
      </form>
      <p class="text-soft text-small">Your conversation stays in this browser session.</p>
    </section>`;

  const windowEl = document.getElementById('chat-window');
  const form = document.getElementById('chat-form');
  const input = document.getElementById('chat-input');
  const button = document.getElementById('send-button');

  async function sendQuestion(questionText) {
    const question = questionText.trim();
    if (!question || button.disabled) return;

    addBubble(windowEl, question, 'user');
    input.value = '';
    button.disabled = true;
    button.textContent = 'Thinking...';

    const loading = addTypingBubble(windowEl);
    try {
      const reply = await askAI(question, history);
      loading.textContent = reply;
      history.push({ role: 'user', content: question }, { role: 'assistant', content: reply });
    } catch (error) {
      loading.textContent = `${error.message} Please try again.`;
      loading.classList.add('error');
    } finally {
      button.disabled = false;
      button.textContent = 'Send';
      input.focus();
      windowEl.scrollTop = windowEl.scrollHeight;
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    sendQuestion(input.value);
  });

  // Press Enter to submit; Shift+Enter adds a newline
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendQuestion(input.value);
    }
  });

  document.getElementById('prompt-chips').addEventListener('click', (event) => {
    const chip = event.target.closest('.prompt-chip');
    if (!chip) return;
    sendQuestion(chip.dataset.prompt || '');
  });

  document.getElementById('clear-chat').addEventListener('click', () => {
    history.length = 0;
    windowEl.replaceChildren();
    addBubble(windowEl, 'Conversation cleared. What would you like to learn about?', 'ai');
  });
}

function addBubble(container, text, role) {
  const bubble = document.createElement('div');
  bubble.className = `chat-bubble ${role}`;
  bubble.textContent = text;
  container.append(bubble);
  container.scrollTop = container.scrollHeight;
  return bubble;
}

function addTypingBubble(container) {
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble ai';
  bubble.setAttribute('aria-label', 'AI assistant is typing');
  bubble.innerHTML = '<div class="typing-dots"><span></span><span></span><span></span></div>';
  container.append(bubble);
  container.scrollTop = container.scrollHeight;
  return bubble;
}

function escapeHtml(value) {
  const element = document.createElement('div');
  element.textContent = String(value ?? '');
  return element.innerHTML;
}

init();
