# SmartLearn — AI-Powered Student Learning Management System

SmartLearn is a beginner-friendly, full-stack multi-page web application for managing student courses, quizzes, progress analytics, and AI-assisted studying.

- **Frontend:** Plain HTML5, CSS3, and modular JavaScript (`Fetch API`) served with Vite
- **Backend:** Python, FastAPI, Pydantic, bcrypt, PyJWT, and Motor (async MongoDB driver)
- **Database:** MongoDB / MongoDB Atlas (`students`, `courses`, `enrollments`, `quizzes`, `quiz_results`, `learning_progress`)
- **AI Integration:** OpenAI-compatible LLM API through the FastAPI backend (with a safe demo fallback when no API key is configured)
- **API Docs:** Interactive Swagger UI at `/docs`

---

## Project Structure & Purpose of Major Files

```text
project/
├── index.html                  Landing page (redirects signed-in users to dashboard)
├── login.html                  Student & admin login page
├── register.html               Student registration page (Full Name, Email, Password, Confirm Password)
├── dashboard.html              Student dashboard (stats cards, progress bar, quiz trend chart, recent courses)
├── courses.html                Explore Courses & My Courses (search, level filters, enroll, progress bars)
├── course-details.html         Course info, accordion learning materials, material-read tracking, completion
├── ai-assistant.html           Interactive AI chatbot with quick-prompt chips and session history
├── quizzes.html                List of available quizzes with best scores
├── quiz-take.html              Multiple-choice quiz runner with instant server-scored feedback
├── performance.html            Performance summary cards, CSS bar chart, and attempt history table
├── profile.html                Signed-in user profile details
├── admin.html                  Admin workspace (courses, lesson materials, multi-question quizzes, student list)
├── vite.config.mjs             Multi-page Vite build configuration
├── package.json                Frontend scripts (`dev`, `build`, `preview`, `test`)
├── public/
│   ├── css/
│   │   ├── style.css           Global design tokens, sidebar/topbar layout, cards, charts, responsive rules
│   │   └── auth.css            Split-screen styling for login and registration pages
│   └── js/
│       ├── api.js              Central Fetch API client + JWT localStorage attachment
│       ├── auth.js             Client-side validation and login/register form submission
│       ├── layout.js           Shared responsive sidebar + topbar navigation builder
│       ├── dashboard.js        Dashboard stats, progress bar, chart, and recent activity
│       ├── courses.js          Course catalog, search/level filters, enrollment, My Courses view
│       ├── course-details.js   Accordion materials, enrollment status, completion & progress updates
│       ├── chatbot.js          AI assistant chat UI, loading dots, quick prompts, clear chat
│       ├── quizzes.js          Quiz catalog with best score badges
│       ├── quiz-take.js        Quiz answer selection, submission, and answer-key feedback
│       ├── performance.js      Performance stats, bar chart, and attempt history
│       ├── profile.js          User profile rendering
│       └── admin.js            Admin course/material/quiz builders and student list
└── backend/
    ├── requirements.txt        Python dependencies
    ├── .env.example            Environment variable template
    ├── tests/
    │   ├── test_services.py    Unit tests for password hashing, JWT, schemas, and AI fallback
    │   └── test_api.py         End-to-end FastAPI route tests with an in-memory async DB mock
    └── app/
        ├── main.py             FastAPI app setup, lifespan startup, CORS, and router registration
        ├── database.py         MongoDB connection, collection/index creation, and demo seed data
        ├── middleware/
        │   └── auth.py         `get_current_student` and `require_admin` FastAPI dependencies
        ├── models/
        │   ├── student.py      Safe student serializer (excludes `password_hash`)
        │   ├── course.py       Course serializer (converts ObjectId `_id` -> string `id`)
        │   └── quiz.py         Quiz serializer (strips `correct` answer index before sending to browser)
        ├── schemas/
        │   ├── student.py      Pydantic models for registration and login validation
        │   ├── course.py       Pydantic models for courses, materials, enrollments, and progress
        │   └── quiz.py         Pydantic models for quizzes, 4-option questions, and submissions
        ├── services/
        │   ├── auth_service.py Bcrypt password hashing and HS256 JWT creation/decoding
        │   └── ai_service.py   OpenAI API integration and graceful educational fallback
        └── routes/
            ├── auth.py         `/auth/register`, `/auth/login`, `/auth/me`, `/auth/students`
            ├── courses.py      `/courses`, `/enrollments`, `/progress`
            ├── quizzes.py      `/quizzes`, `/quizzes/submit`, `/quizzes/my-results`
            ├── ai_assistant.py `/ai/chat`
            └── dashboard.py    `/dashboard/stats`
```

---

## How the Architecture Works

### 1. How Frontend Communicates with FastAPI
1. Every HTML page loads its matching ES module from `public/js/`.
2. All network calls go through `apiRequest()` in `public/js/api.js`, which uses the browser's `fetch()` API against `VITE_API_URL` (default `http://127.0.0.1:8000`).
3. FastAPI enables CORS in `backend/app/main.py` for `FRONTEND_ORIGINS` (default `http://localhost:5173`) so the frontend and backend can run on separate ports cleanly.

### 2. How FastAPI Communicates with MongoDB
1. On startup (`lifespan` in `backend/app/main.py`), `connect_database()` in `backend/app/database.py` creates an `AsyncIOMotorClient` using `MONGODB_URL` and selects `MONGODB_DATABASE` (`smartlearn`).
2. It pings MongoDB, creates the 6 collections if missing, adds unique indexes on `students.email`, `enrollments(student_id, course_id)`, and `learning_progress(student_id, course_id)`, and inserts demo courses/quizzes only when empty.
3. Route handlers call `get_database()` and use `bson.ObjectId` to query/link related documents across collections, converting ObjectIds to strings when returning JSON.

### 3. How JWT Authentication Works
1. When a student registers (`POST /auth/register`) or logs in (`POST /auth/login`), FastAPI verifies/hashes the password with `bcrypt` (`auth_service.py`).
2. The server signs a JWT containing `sub` (student ID), `role` (`student` or `admin`), and `exp` (expiration) using `JWT_SECRET`.
3. The browser stores the token in `localStorage` (`smartlearn_token`) and sends `Authorization: Bearer <token>` on protected requests.
4. Protected routes depend on `get_current_student` (or `require_admin` for admin-only routes) in `backend/app/middleware/auth.py`.

### 4. How AI API Integration Works
1. The browser sends `{ question, history }` to `POST /ai/chat` (never directly to an LLM provider).
2. `backend/app/services/ai_service.py` reads `OPENAI_API_KEY` from environment variables on the server, keeping the key completely hidden from frontend JavaScript.
3. If `OPENAI_API_KEY` is blank or the provider call fails, `answer_question()` returns a clear fallback response so the application keeps working smoothly.

---

## MongoDB Collections & Sample Data

```json
// students
{
  "_id": { "$oid": "674f1a..." },
  "full_name": "Jane Doe",
  "email": "jane@example.com",
  "password_hash": "$2b$12$...",
  "role": "student"
}

// courses
{
  "_id": { "$oid": "674f1b..." },
  "title": "Python Programming Fundamentals",
  "description": "Learn Python from scratch: variables, loops, functions, and file handling.",
  "instructor": "Dr. Sarah Mitchell",
  "image_url": "https://images.pexels.com/photos/1181671/pexels-photo-1181671.jpeg?auto=compress&cs=tinysrgb&w=800",
  "duration_hours": 12,
  "level": "Beginner",
  "materials": [
    { "title": "Introduction to Python", "content": "Python is a high-level programming language..." }
  ]
}

// enrollments
{
  "_id": { "$oid": "674f1c..." },
  "student_id": { "$oid": "674f1a..." },
  "course_id": { "$oid": "674f1b..." },
  "completed": false,
  "progress_percent": 25,
  "enrolled_at": "2026-12-01T10:00:00Z"
}

// quizzes (note: `correct` is stripped from GET /quizzes responses)
{
  "_id": { "$oid": "674f1d..." },
  "course_id": { "$oid": "674f1b..." },
  "title": "Python Basics Quiz",
  "questions": [
    {
      "question": "What is Python?",
      "options": ["A high-level programming language", "A database", "A browser", "An operating system"],
      "correct": 0
    }
  ]
}

// quiz_results
{
  "_id": { "$oid": "674f1e..." },
  "student_id": { "$oid": "674f1a..." },
  "quiz_id": { "$oid": "674f1d..." },
  "score": 4,
  "total": 4,
  "percentage": 100,
  "submitted_at": "2026-12-01T10:15:00Z"
}

// learning_progress
{
  "_id": { "$oid": "674f1f..." },
  "student_id": { "$oid": "674f1a..." },
  "course_id": { "$oid": "674f1b..." },
  "materials_read": true,
  "percent_complete": 100,
  "last_accessed": "2026-12-01T10:10:00Z"
}
```

---

## Setup & Step-by-Step Execution Guide

### Prerequisites
- Python 3.10+
- Node.js 18+ and npm
- MongoDB Community Server (local) **or** a MongoDB Atlas connection string
- Optional: OpenAI-compatible API key (`OPENAI_API_KEY`)

### 1. Configure and Run the Backend (Terminal 1)

**Windows PowerShell:**
```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

**macOS / Linux:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Edit `backend/.env`:
- Set `MONGODB_URL` to your local MongoDB URI (`mongodb://localhost:27017`) or MongoDB Atlas URI.
- Set `JWT_SECRET` to a random string of **at least 32 characters**.
- Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` for the initial admin user created on startup.
- Optionally set `OPENAI_API_KEY` (leave blank to use demo mode).

Start FastAPI:
```bash
uvicorn app.main:app --reload
```
- API root: `http://127.0.0.1:8000`
- Swagger UI docs: `http://127.0.0.1:8000/docs`

### 2. Run the Frontend (Terminal 2)

From the project root:
```bash
npm install
npm run dev
```
*(If PowerShell blocks `npm.ps1` due to execution policy on Windows, run `npm.cmd install` and `npm.cmd run dev`.)*

Open `http://localhost:5173`. If you host the backend elsewhere, create a root `.env` with `VITE_API_URL=http://127.0.0.1:8000` and add the matching origin to `FRONTEND_ORIGINS` in `backend/.env`.

---

## REST API Endpoints

All private endpoints require `Authorization: Bearer <token>`.

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public | Register a new student account |
| POST | `/auth/login` | Public | Authenticate and return a JWT |
| GET | `/auth/me` | Authenticated | Return current user profile |
| GET | `/auth/students` | Admin | List registered accounts |
| GET | `/courses` | Public | List all courses |
| POST | `/courses` | Admin | Create a course with learning materials |
| GET | `/courses/{course_id}` | Public | Get single course details |
| PUT | `/courses/{course_id}` | Admin | Update a course and its materials |
| DELETE | `/courses/{course_id}` | Admin | Delete a course and its related data |
| POST | `/enrollments` | Student/Admin | Enroll in a course |
| GET | `/enrollments/my-courses` | Student/Admin | List enrolled courses with progress |
| GET | `/enrollments/check/{course_id}` | Student/Admin | Check enrollment and completion status |
| PUT | `/enrollments/{course_id}/complete` | Student/Admin | Mark an enrolled course completed |
| GET | `/progress/my` | Student/Admin | List course learning progress |
| PUT | `/progress/{course_id}` | Student/Admin | Save course progress and last accessed |
| GET | `/quizzes` | Public | List quizzes (answer keys hidden) |
| POST | `/quizzes` | Admin | Create a quiz |
| GET | `/quizzes/{quiz_id}` | Public | Fetch quiz questions (answer keys hidden) |
| DELETE | `/quizzes/{quiz_id}` | Admin | Delete a quiz and its results |
| POST | `/quizzes/submit` | Student/Admin | Submit answers; server scores and saves result |
| GET | `/quizzes/my-results` | Student/Admin | List signed-in user's quiz results |
| POST | `/ai/chat` | Student/Admin | Ask the AI learning assistant |
| GET | `/dashboard/stats` | Student/Admin | Aggregated student dashboard statistics |

---

## Testing Instructions

### Automated Backend Tests (no running MongoDB required)
```bash
cd backend
py -m unittest discover -s tests -v
```
This runs:
- `tests/test_services.py`: password hashing, JWT round-trip & secret length enforcement, AI fallback behavior, Pydantic quiz schema validation.
- `tests/test_api.py`: end-to-end FastAPI route flow (registration, role guards, course enrollment, progress/completion, quiz submission & scoring, dashboard stats, AI chat, admin course/quiz creation).

### Frontend Production Build Check
From the project root:
```bash
npm run build
```

### Manual API Testing via Swagger UI
1. Start MongoDB and `uvicorn app.main:app --reload`.
2. Open `http://127.0.0.1:8000/docs`.
3. Test `POST /auth/register` -> copy `access_token` -> click **Authorize** -> enter `Bearer <access_token>`.
4. Test `GET /courses`, `POST /enrollments`, `GET /quizzes`, `POST /quizzes/submit`, `GET /dashboard/stats`, and `POST /ai/chat`.
5. Log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` via `POST /auth/login` to test admin `POST /courses` and `POST /quizzes`.
