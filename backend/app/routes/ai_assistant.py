"""AI learning assistant endpoint."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.middleware.auth import get_current_student
from app.services.ai_service import answer_question

router = APIRouter(prefix="/ai", tags=["AI Assistant"])


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    history: list[dict] = Field(default_factory=list, max_length=20)


@router.post("/chat")
async def chat(payload: ChatRequest, _: dict = Depends(get_current_student)):
    reply = await answer_question(payload.question.strip(), payload.history)
    return {"reply": reply}
