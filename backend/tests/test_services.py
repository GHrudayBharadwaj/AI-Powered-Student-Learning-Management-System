"""Small dependency-free checks for the app's security and demo fallbacks."""

import os
import unittest
from unittest.mock import patch

from app.services import auth_service
from app.services.ai_service import answer_question
from app.schemas.quiz import QuizSubmission
from pydantic import ValidationError


class AuthenticationServiceTests(unittest.TestCase):
    def test_password_is_hashed_and_verified(self):
        password_hash = auth_service.hash_password("correct horse battery")
        self.assertNotEqual(password_hash, "correct horse battery")
        self.assertTrue(auth_service.verify_password("correct horse battery", password_hash))
        self.assertFalse(auth_service.verify_password("incorrect", password_hash))

    def test_jwt_round_trip_and_secret_requirement(self):
        with patch.dict(os.environ, {"JWT_SECRET": "test-secret-with-more-than-32-characters"}):
            token = auth_service.create_access_token("student-123", "student")
            claims = auth_service.decode_access_token(token)
            self.assertEqual(claims["sub"], "student-123")
            self.assertEqual(claims["role"], "student")
        with patch.dict(os.environ, {"JWT_SECRET": "short"}):
            with self.assertRaises(RuntimeError):
                auth_service.create_access_token("student-123", "student")


class AssistantFallbackTests(unittest.IsolatedAsyncioTestCase):
    async def test_no_api_key_returns_demo_guidance(self):
        with patch.dict(os.environ, {"OPENAI_API_KEY": ""}):
            answer = await answer_question("What is a Python loop?", [])
        self.assertIn("demo mode", answer)
        self.assertIn("Python loop", answer)


class RequestSchemaTests(unittest.TestCase):
    def test_quiz_answers_accept_unanswered_questions(self):
        submission = QuizSubmission(quiz_id="a" * 24, answers=[0, None, 3])
        self.assertEqual(submission.answers, [0, None, 3])

    def test_quiz_answer_indexes_are_limited_to_four_choices(self):
        with self.assertRaises(ValidationError):
            QuizSubmission(quiz_id="a" * 24, answers=[4])


if __name__ == "__main__":
    unittest.main()
