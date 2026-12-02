"""Student document response helpers."""


def public_student(student: dict) -> dict:
    return {
        "id": str(student["_id"]),
        "email": student["email"],
        "full_name": student["full_name"],
        "role": student["role"],
    }
