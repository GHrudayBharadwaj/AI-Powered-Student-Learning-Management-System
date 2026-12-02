"""Aggregated student dashboard statistics."""

from fastapi import APIRouter, Depends
from bson import ObjectId

from app.database import get_database
from app.middleware.auth import get_current_student

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/stats")
async def dashboard_stats(student: dict = Depends(get_current_student)):
    database = get_database()
    enrollments = await database.enrollments.find(
        {"student_id": ObjectId(student["id"])}
    ).to_list(length=500)
    results = await database.quiz_results.find(
        {"student_id": ObjectId(student["id"])}
    ).to_list(length=500)
    scores = [item["percentage"] for item in results]
    return {
        "total_courses": len(enrollments),
        "completed_courses": sum(1 for item in enrollments if item["completed"]),
        "quizzes_attempted": len(results),
        "average_score": round(sum(scores) / len(scores)) if scores else 0,
        "highest_score": max(scores, default=0),
        "course_completion_percent": round(
            sum(item["progress_percent"] for item in enrollments) / len(enrollments)
        ) if enrollments else 0,
    }
