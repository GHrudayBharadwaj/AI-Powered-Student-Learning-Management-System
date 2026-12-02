"""Quiz catalog, admin creation, submissions, and student results."""

from datetime import datetime, timezone

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status

from app.database import get_database
from app.middleware.auth import get_current_student, require_admin
from app.models.quiz import public_quiz
from app.routes.courses import object_id
from app.schemas.quiz import QuizInput, QuizSubmission

router = APIRouter(prefix="/quizzes", tags=["Quizzes"])


async def quiz_with_course(quiz: dict) -> dict:
    course = await get_database().courses.find_one({"_id": quiz["course_id"]})
    return public_quiz(quiz, course["title"] if course else "General")


@router.get("")
async def list_quizzes():
    quizzes = await get_database().quizzes.find().sort("title", 1).to_list(length=500)
    return [await quiz_with_course(quiz) for quiz in quizzes]


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_quiz(payload: QuizInput, _: dict = Depends(require_admin)):
    course = await get_database().courses.find_one({"_id": object_id(payload.course_id)})
    if not course:
        raise HTTPException(status_code=404, detail="Course not found.")
    quiz = payload.model_dump()
    quiz["course_id"] = object_id(payload.course_id)
    result = await get_database().quizzes.insert_one(quiz)
    quiz["_id"] = result.inserted_id
    return await quiz_with_course(quiz)


@router.get("/my-results")
async def my_results(student: dict = Depends(get_current_student)):
    database = get_database()
    results = await database.quiz_results.find(
        {"student_id": ObjectId(student["id"])}
    ).sort("submitted_at", -1).to_list(length=500)
    response = []
    for result in results:
        quiz = await database.quizzes.find_one({"_id": result["quiz_id"]})
        response.append({
            "id": str(result["_id"]),
            "quiz_id": str(result["quiz_id"]),
            "score": result["score"],
            "total": result["total"],
            "percentage": result["percentage"],
            "submitted_at": result["submitted_at"],
            "quizzes": {"title": quiz["title"] if quiz else "Quiz"},
        })
    return response


@router.get("/{quiz_id}")
async def get_quiz(quiz_id: str):
    quiz = await get_database().quizzes.find_one({"_id": object_id(quiz_id)})
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    return await quiz_with_course(quiz)


@router.delete("/{quiz_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_quiz(quiz_id: str, _: dict = Depends(require_admin)):
    quiz_object_id = object_id(quiz_id)
    result = await get_database().quizzes.delete_one({"_id": quiz_object_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    await get_database().quiz_results.delete_many({"quiz_id": quiz_object_id})


@router.post("/submit")
async def submit_quiz(payload: QuizSubmission, student: dict = Depends(get_current_student)):
    database = get_database()
    quiz = await database.quizzes.find_one({"_id": object_id(payload.quiz_id)})
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    if len(payload.answers) != len(quiz["questions"]):
        raise HTTPException(status_code=422, detail="Submit one answer for every question.")

    feedback = []
    score = 0
    for question, answer in zip(quiz["questions"], payload.answers):
        correct = answer is not None and answer == question["correct"]
        score += int(correct)
        feedback.append({
            "correct": correct,
            "correct_answer": question["correct"],
        })

    total = len(quiz["questions"])
    result = {
        "student_id": ObjectId(student["id"]),
        "quiz_id": quiz["_id"],
        "score": score,
        "total": total,
        "percentage": round(score / total * 100) if total else 0,
        "submitted_at": datetime.now(timezone.utc),
    }
    saved = await database.quiz_results.insert_one(result)
    return {
        "id": str(saved.inserted_id),
        "quiz_id": str(result["quiz_id"]),
        "score": score,
        "total": total,
        "percentage": result["percentage"],
        "feedback": feedback,
    }
