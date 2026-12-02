"""JWT authentication dependencies for protected API routes."""

from fastapi import Depends, HTTPException, status
from bson import ObjectId
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError

from app.database import get_database
from app.services.auth_service import decode_access_token

bearer = HTTPBearer(auto_error=False)


async def get_current_student(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> dict:
    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Please log in.")
    try:
        payload = decode_access_token(credentials.credentials)
        student_id = payload.get("sub", "")
        student = (
            await get_database().students.find_one({"_id": ObjectId(student_id)})
            if ObjectId.is_valid(student_id)
            else None
        )
    except (InvalidTokenError, ValueError):
        student = None
    if student is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Your session is invalid or has expired.")
    student["id"] = str(student.pop("_id"))
    student.pop("password_hash", None)
    return student


async def require_admin(student: dict = Depends(get_current_student)) -> dict:
    if student.get("role") != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access is required.")
    return student
