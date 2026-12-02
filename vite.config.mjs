// Vite configuration for the AI-Powered Student LMS.
// The site is a multi-page app: every HTML page in the root is a
// separate entry point, so each can be opened directly by URL.
import { defineConfig } from 'vite';
import { resolve } from 'path';

const pages = [
  'index',
  'login',
  'register',
  'dashboard',
  'courses',
  'course-details',
  'ai-assistant',
  'quizzes',
  'quiz-take',
  'performance',
  'profile',
  'admin',
];

export default defineConfig({
  server: {
    port: 3001,
  },
  build: {
    rollupOptions: {
      input: Object.fromEntries(pages.map((p) => [p, resolve(__dirname, `${p}.html`)])),
    },
  },
});
