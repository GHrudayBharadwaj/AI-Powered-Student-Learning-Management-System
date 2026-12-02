"""Password hashing and JWT helpers."""

import os
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

ALGORITHM = "HS256"


def secret_key() -> str:
    value = os.getenv("JWT_SECRET", "").strip()
    if len(value) < 32:
        raise RuntimeError("Set JWT_SECRET to a random value of at least 32 characters.")
    return value


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))


def create_access_token(student_id: str, role: str) -> str:
    expires = datetime.now(timezone.utc) + timedelta(
        minutes=int(os.getenv("JWT_EXPIRE_MINUTES", "1440"))
    )
    return jwt.encode(
        {"sub": student_id, "role": role, "exp": expires},
        secret_key(),
        algorithm=ALGORITHM,
    )


def decode_access_token(token: str) -> dict:
    return jwt.decode(
        token,
        secret_key(),
        algorithms=[ALGORITHM],
    )
