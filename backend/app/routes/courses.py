"""Course catalog, admin management, enrollment, and learning progress."""

from datetime import datetime, timezone

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status

from app.database import get_database
from app.middleware.auth import get_current_student, require_admin
from app.models.course import public_course
from app.schemas.course import CourseInput, EnrollmentRequest, ProgressInput

router = APIRouter(tags=["Courses"])


def object_id(value: str) -> ObjectId:
    """Validate and convert a 24-character hex string to a MongoDB ObjectId."""
    if not ObjectId.is_valid(value):
        raise HTTPException(status_code=404, detail="Item not found.")
    return ObjectId(value)


@router.get("/courses")
async def list_courses():
    courses = await get_database().courses.find().sort("title", 1).to_list(length=500)
    return [public_course(course) for course in courses]


@router.post("/courses", status_code=status.HTTP_201_CREATED)
async def create_course(payload: CourseInput, _: dict = Depends(require_admin)):
    course = payload.model_dump()
    result = await get_database().courses.insert_one(course)
    course["_id"] = result.inserted_id
    return public_course(course)


@router.get("/courses/{course_id}")
async def get_course(course_id: str):
    course = await get_database().courses.find_one({"_id": object_id(course_id)})
    if not course:
        raise HTTPException(status_code=404, detail="Course not found.")
    return public_course(course)


@router.put("/courses/{course_id}")
async def update_course(course_id: str, payload: CourseInput, _: dict = Depends(require_admin)):
    result = await get_database().courses.update_one(
        {"_id": object_id(course_id)}, {"$set": payload.model_dump()}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Course not found.")
    course = await get_database().courses.find_one({"_id": object_id(course_id)})
    return public_course(course)


@router.delete("/courses/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_course(course_id: str, _: dict = Depends(require_admin)):
    database = get_database()
    course_object_id = object_id(course_id)
    result = await database.courses.delete_one({"_id": course_object_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Course not found.")
    quizzes = await database.quizzes.find(
        {"course_id": course_object_id}, {"_id": 1}
    ).to_list(length=500)
    if quizzes:
        await database.quiz_results.delete_many(
            {"quiz_id": {"$in": [quiz["_id"] for quiz in quizzes]}}
        )
    await database.quizzes.delete_many({"course_id": course_object_id})
    await database.enrollments.delete_many({"course_id": course_object_id})
    await database.learning_progress.delete_many({"course_id": course_object_id})


@router.post("/enrollments", status_code=status.HTTP_201_CREATED)
async def enroll(payload: EnrollmentRequest, student: dict = Depends(get_current_student)):
    course_id = object_id(payload.course_id)
    database = get_database()
    if not await database.courses.find_one({"_id": course_id}):
        raise HTTPException(status_code=404, detail="Course not found.")
    result = await database.enrollments.update_one(
        {"student_id": ObjectId(student["id"]), "course_id": course_id},
        {"$setOnInsert": {
            "student_id": ObjectId(student["id"]), "course_id": course_id,
            "completed": False, "progress_percent": 0,
            "enrolled_at": datetime.now(timezone.utc),
        }},
        upsert=True,
    )
    return {"enrolled": True, "created": result.upserted_id is not None}


@router.get("/enrollments/my-courses")
async def my_courses(student: dict = Depends(get_current_student)):
    database = get_database()
    enrollments = await database.enrollments.find(
        {"student_id": ObjectId(student["id"])}
    ).sort("enrolled_at", -1).to_list(length=500)
    progress_rows = await database.learning_progress.find(
        {"student_id": ObjectId(student["id"])}
    ).to_list(length=500)
    progress_by_course = {row["course_id"]: row for row in progress_rows}
    response = []
    for enrollment in enrollments:
        course = await database.courses.find_one({"_id": enrollment["course_id"]})
        if course:
            progress = progress_by_course.get(enrollment["course_id"], {})
            response.append({
                "id": str(enrollment["_id"]),
                "course_id": str(enrollment["course_id"]),
                "completed": enrollment["completed"],
                "progress_percent": 100 if enrollment["completed"] else progress.get("percent_complete", enrollment["progress_percent"]),
                "enrolled_at": enrollment["enrolled_at"],
                "last_accessed": progress.get("last_accessed", enrollment["enrolled_at"]),
                "courses": public_course(course),
            })
    return sorted(response, key=lambda item: item["last_accessed"], reverse=True)


@router.get("/enrollments/check/{course_id}")
async def check_enrollment(course_id: str, student: dict = Depends(get_current_student)):
    enrollment = await get_database().enrollments.find_one(
        {"student_id": ObjectId(student["id"]), "course_id": object_id(course_id)}
    )
    return {
        "enrolled": enrollment is not None,
        "completed": bool(enrollment and enrollment.get("completed")),
    }


@router.put("/enrollments/{course_id}/complete")
async def complete_course(course_id: str, student: dict = Depends(get_current_student)):
    result = await get_database().enrollments.update_one(
        {"student_id": ObjectId(student["id"]), "course_id": object_id(course_id)},
        {"$set": {"completed": True, "progress_percent": 100}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Enroll in this course first.")
    return {"completed": True}


@router.get("/progress/my")
async def my_progress(student: dict = Depends(get_current_student)):
    rows = await get_database().learning_progress.find(
        {"student_id": ObjectId(student["id"])}
    ).to_list(length=500)
    return [
        {
            "id": str(row["_id"]),
            "course_id": str(row["course_id"]),
            "materials_read": row["materials_read"],
            "percent_complete": row["percent_complete"],
            "last_accessed": row["last_accessed"],
        }
        for row in rows
    ]


@router.put("/progress/{course_id}")
async def save_progress(course_id: str, payload: ProgressInput, student: dict = Depends(get_current_student)):
    course_object_id = object_id(course_id)
    database = get_database()
    enrollment_filter = {
        "student_id": ObjectId(student["id"]),
        "course_id": course_object_id,
    }
    enrollment = await database.enrollments.find_one(enrollment_filter)
    if not enrollment:
        raise HTTPException(status_code=403, detail="Enroll in this course before saving progress.")
    # Keep completed courses at 100% even when re-opened later.
    effective_percent = 100 if enrollment.get("completed") else payload.percent_complete
    await database.learning_progress.update_one(
        enrollment_filter,
        {"$set": {
            "percent_complete": effective_percent,
            "materials_read": payload.materials_read or bool(enrollment.get("completed")),
            "last_accessed": datetime.now(timezone.utc),
        }},
        upsert=True,
    )
    await database.enrollments.update_one(
        enrollment_filter,
        {"$set": {"progress_percent": effective_percent}},
    )
    return {"saved": True}
