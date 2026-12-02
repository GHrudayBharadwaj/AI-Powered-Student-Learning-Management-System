"""Course request schemas."""

from pydantic import BaseModel, Field


class Material(BaseModel):
    title: str = Field(min_length=1, max_length=150)
    content: str = Field(min_length=1, max_length=10000)


class CourseInput(BaseModel):
    title: str = Field(min_length=2, max_length=150)
    description: str = Field(min_length=5, max_length=2000)
    instructor: str = Field(min_length=2, max_length=100)
    image_url: str = Field(default="", max_length=1000)
    duration_hours: int = Field(ge=1, le=1000)
    level: str = Field(default="Beginner", pattern="^(Beginner|Intermediate|Advanced)$")
    materials: list[Material] = Field(default_factory=list)


class EnrollmentRequest(BaseModel):
    course_id: str = Field(min_length=24, max_length=24)


class ProgressInput(BaseModel):
    percent_complete: int = Field(ge=0, le=100)
    materials_read: bool = False
