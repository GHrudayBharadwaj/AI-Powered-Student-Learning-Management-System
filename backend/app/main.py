"""FastAPI application entry point.

Run from the backend directory with: uvicorn app.main:app --reload
"""

import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import close_database, connect_database
from app.routes import ai_assistant, auth, courses, dashboard, quizzes
from app.services.auth_service import secret_key

load_dotenv()


@asynccontextmanager
async def lifespan(_: FastAPI):
    secret_key()
    await connect_database()
    await auth.ensure_admin_account()
    yield
    await close_database()


app = FastAPI(
    title="SmartLearn LMS API",
    description="Beginner-friendly REST API for the AI-Powered Student Learning Management System.",
    version="1.0.0",
    lifespan=lifespan,
)

origins = [
    origin.strip()
    for origin in os.getenv("FRONTEND_ORIGINS", "http://localhost:5173").split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(courses.router)
app.include_router(quizzes.router)
app.include_router(ai_assistant.router)
app.include_router(dashboard.router)


@app.get("/", tags=["Health"])
async def health_check():
    return {"status": "ok", "docs": "/docs"}
