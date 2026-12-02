"""Registration, login, and student account endpoints."""

import os

from fastapi import APIRouter, Depends, HTTPException, status

from app.database import get_database
from app.middleware.auth import get_current_student, require_admin
from app.models.student import public_student
from app.schemas.student import LoginRequest, RegisterRequest
from app.services.auth_service import (
    create_access_token,
    hash_password,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest):
    database = get_database()
    email = str(payload.email).lower()
    if await database.students.find_one({"email": email}):
        raise HTTPException(status_code=409, detail="That email is already registered.")
    student = {
        "email": email,
        "full_name": payload.full_name.strip(),
        "password_hash": hash_password(payload.password),
        "role": "student",
    }
    result = await database.students.insert_one(student)
    student["_id"] = result.inserted_id
    return {
        "access_token": create_access_token(str(result.inserted_id), student["role"]),
        "token_type": "bearer",
        "user": public_student(student),
    }


@router.post("/login")
async def login(payload: LoginRequest):
    student = await get_database().students.find_one({"email": str(payload.email).lower()})
    if not student or not verify_password(payload.password, student["password_hash"]):
        raise HTTPException(status_code=401, detail="Incorrect email or password.")
    return {
        "access_token": create_access_token(str(student["_id"]), student["role"]),
        "token_type": "bearer",
        "user": public_student(student),
    }


@router.get("/me")
async def me(student: dict = Depends(get_current_student)):
    return student


@router.get("/students", dependencies=[Depends(require_admin)])
async def list_students():
    students = await get_database().students.find({}, {"password_hash": 0}).to_list(length=500)
    return [public_student(student) for student in students]


async def ensure_admin_account() -> None:
    email = os.getenv("ADMIN_EMAIL", "").strip().lower()
    password = os.getenv("ADMIN_PASSWORD", "")
    if not email or not password:
        return
    database = get_database()
    await database.students.update_one(
        {"email": email},
        {
            "$set": {
                "email": email,
                "full_name": os.getenv("ADMIN_NAME", "SmartLearn Admin"),
                "role": "admin",
            },
            "$setOnInsert": {"password_hash": hash_password(password)},
        },
        upsert=True,
    )
