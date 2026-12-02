"""Quiz request schemas."""

from typing import Annotated

from pydantic import BaseModel, Field

Option = Annotated[str, Field(min_length=1, max_length=300)]
Answer = Annotated[int, Field(ge=0, le=3)] | None


class QuestionInput(BaseModel):
    question: str = Field(min_length=5, max_length=500)
    options: list[Option] = Field(min_length=4, max_length=4)
    correct: int = Field(ge=0, le=3)


class QuizInput(BaseModel):
    course_id: str
    title: str = Field(min_length=2, max_length=150)
    questions: list[QuestionInput] = Field(min_length=1, max_length=50)


class QuizSubmission(BaseModel):
    quiz_id: str
    answers: list[Answer]
