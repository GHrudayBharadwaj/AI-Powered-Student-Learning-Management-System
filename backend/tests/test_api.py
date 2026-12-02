"""End-to-end API route tests using the shared in-memory async store."""

import os
import unittest
from unittest.mock import patch

from bson import ObjectId
from fastapi.testclient import TestClient

from app import database as db_module
from app.in_memory_db import InMemoryDatabase
from app.main import app


class ApiFlowTests(unittest.TestCase):
    def setUp(self):
        self.fake_db = InMemoryDatabase()
        self.env_patch = patch.dict(
            os.environ,
            {
                "JWT_SECRET": "integration-test-secret-with-more-than-32-chars",
                "ADMIN_EMAIL": "admin@test.edu",
                "ADMIN_PASSWORD": "admin-password-123",
                "OPENAI_API_KEY": "",
            },
        )
        self.env_patch.start()
        self.db_patch = patch.object(db_module, "database", self.fake_db)
        self.db_patch.start()

        course_id = ObjectId()
        self.fake_db.courses.docs.append(
            {
                "_id": course_id,
                "title": "Python Programming Fundamentals",
                "description": "Learn Python from scratch.",
                "instructor": "Dr. Sarah Mitchell",
                "image_url": "",
                "duration_hours": 12,
                "level": "Beginner",
                "materials": [{"title": "Intro", "content": "Python basics"}],
            }
        )
        self.fake_db.quizzes.docs.append(
            {
                "_id": ObjectId(),
                "course_id": course_id,
                "title": "Python Basics Quiz",
                "questions": [
                    {
                        "question": "What is Python?",
                        "options": ["A language", "A DB", "A browser", "An OS"],
                        "correct": 0,
                    },
                    {
                        "question": "Which defines a function?",
                        "options": ["func", "def", "fn", "lambda"],
                        "correct": 1,
                    },
                ],
            }
        )
        self.client = TestClient(app)

    def tearDown(self):
        self.db_patch.stop()
        self.env_patch.stop()

    def test_student_and_admin_end_to_end_flows(self):
        # 1. Student registration & login
        reg = self.client.post(
            "/auth/register",
            json={
                "full_name": "Alice Student",
                "email": "alice@example.com",
                "password": "password123",
            },
        )
        self.assertEqual(reg.status_code, 201)
        student_token = reg.json()["access_token"]
        student_headers = {"Authorization": f"Bearer {student_token}"}

        me = self.client.get("/auth/me", headers=student_headers)
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["role"], "student")
        self.assertNotIn("password_hash", me.json())

        # Student cannot access admin endpoints
        self.assertEqual(self.client.get("/auth/students", headers=student_headers).status_code, 403)

        # 2. Browse courses and enroll
        courses = self.client.get("/courses")
        self.assertEqual(courses.status_code, 200)
        course_id = courses.json()[0]["id"]

        enroll = self.client.post("/enrollments", json={"course_id": course_id}, headers=student_headers)
        self.assertEqual(enroll.status_code, 201)
        self.assertTrue(enroll.json()["enrolled"])

        # Save progress & complete course
        prog = self.client.put(
            f"/progress/{course_id}",
            json={"percent_complete": 100, "materials_read": True},
            headers=student_headers,
        )
        self.assertEqual(prog.status_code, 200)

        done = self.client.put(f"/enrollments/{course_id}/complete", headers=student_headers)
        self.assertEqual(done.status_code, 200)

        check = self.client.get(f"/enrollments/check/{course_id}", headers=student_headers)
        self.assertEqual(check.json(), {"enrolled": True, "completed": True})

        # 3. Browse quizzes (answer keys hidden, course_id serialized cleanly) & submit quiz
        quizzes = self.client.get("/quizzes")
        self.assertEqual(quizzes.status_code, 200)
        quiz = quizzes.json()[0]
        self.assertIsInstance(quiz["course_id"], str)
        self.assertNotIn("correct", quiz["questions"][0])

        quiz_detail = self.client.get(f"/quizzes/{quiz['id']}")
        self.assertEqual(quiz_detail.status_code, 200)

        submit = self.client.post(
            "/quizzes/submit",
            json={"quiz_id": quiz["id"], "answers": [0, 2]},
            headers=student_headers,
        )
        self.assertEqual(submit.status_code, 200)
        self.assertEqual(submit.json()["score"], 1)
        self.assertEqual(submit.json()["total"], 2)
        self.assertEqual(submit.json()["percentage"], 50)

        # 4. Dashboard stats & AI assistant
        stats = self.client.get("/dashboard/stats", headers=student_headers)
        self.assertEqual(stats.status_code, 200)
        self.assertEqual(stats.json()["total_courses"], 1)
        self.assertEqual(stats.json()["completed_courses"], 1)
        self.assertEqual(stats.json()["quizzes_attempted"], 1)
        self.assertEqual(stats.json()["average_score"], 50)

        ai = self.client.post(
            "/ai/chat",
            json={"question": "What is Python?", "history": []},
            headers=student_headers,
        )
        self.assertEqual(ai.status_code, 200)
        self.assertIn("demo mode", ai.json()["reply"])

        # 5. Admin creates a course and a multi-question quiz
        from app.services.auth_service import create_access_token, hash_password

        self.fake_db.students.docs.append(
            {
                "_id": ObjectId(),
                "email": "admin@test.edu",
                "full_name": "Admin",
                "password_hash": hash_password("admin-password-123"),
                "role": "admin",
            }
        )
        admin_doc = self.fake_db.students.docs[-1]
        admin_token = create_access_token(str(admin_doc["_id"]), "admin")
        admin_headers = {"Authorization": f"Bearer {admin_token}"}

        new_course = self.client.post(
            "/courses",
            json={
                "title": "FastAPI Mastery",
                "description": "Build REST APIs quickly with Python and FastAPI.",
                "instructor": "Prof. Ada",
                "duration_hours": 6,
                "level": "Intermediate",
                "materials": [{"title": "Routes", "content": "Use @router.get"}],
            },
            headers=admin_headers,
        )
        self.assertEqual(new_course.status_code, 201)
        new_course_id = new_course.json()["id"]

        new_quiz = self.client.post(
            "/quizzes",
            json={
                "course_id": new_course_id,
                "title": "FastAPI Quiz",
                "questions": [
                    {
                        "question": "Which library validates FastAPI bodies?",
                        "options": ["Pydantic", "NumPy", "Flask", "Pillow"],
                        "correct": 0,
                    },
                    {
                        "question": "Where are Swagger docs served by default?",
                        "options": ["/swagger", "/docs", "/api", "/help"],
                        "correct": 1,
                    },
                ],
            },
            headers=admin_headers,
        )
        self.assertEqual(new_quiz.status_code, 201)
        self.assertEqual(len(new_quiz.json()["questions"]), 2)

        students_list = self.client.get("/auth/students", headers=admin_headers)
        self.assertEqual(students_list.status_code, 200)
        self.assertEqual(len(students_list.json()), 2)


if __name__ == "__main__":
    unittest.main()
