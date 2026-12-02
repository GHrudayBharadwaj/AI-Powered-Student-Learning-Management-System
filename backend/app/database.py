"""MongoDB connection and small demo-data initializer."""

import logging
import os

from motor.motor_asyncio import AsyncIOMotorClient

from app.in_memory_db import InMemoryDatabase

logger = logging.getLogger(__name__)

client: AsyncIOMotorClient | None = None
database = None


async def connect_database() -> None:
    """Connect to MongoDB, create collections, and add demo courses/quizzes."""
    global client, database
    mongo_url = os.getenv("MONGODB_URL", "mongodb://localhost:27017")
    db_name = os.getenv("MONGODB_DATABASE", "smartlearn")
    allow_fallback = os.getenv("ALLOW_DEMO_DB_FALLBACK", "").strip().lower() == "true"

    try:
        client = AsyncIOMotorClient(mongo_url, serverSelectionTimeoutMS=3000)
        database = client[db_name]
        await client.admin.command("ping")
    except Exception as exc:
        if not allow_fallback:
            raise
        logger.warning(
            "MongoDB unreachable (%s). Using temporary in-memory demo database. "
            "Set MONGODB_URL to connect a real MongoDB/Atlas instance.",
            exc,
        )
        if client:
            client.close()
            client = None
        database = InMemoryDatabase()

    for collection in (
        "students",
        "courses",
        "enrollments",
        "quizzes",
        "quiz_results",
        "learning_progress",
    ):
        if collection not in await database.list_collection_names():
            await database.create_collection(collection)

    await database.students.create_index("email", unique=True)
    await database.enrollments.create_index(
        [("student_id", 1), ("course_id", 1)], unique=True
    )
    await database.learning_progress.create_index(
        [("student_id", 1), ("course_id", 1)], unique=True
    )

    if await database.courses.count_documents({}) == 0:
        await database.courses.insert_many(DEMO_COURSES)
    if await database.quizzes.count_documents({}) == 0:
        courses = await database.courses.find().to_list(length=None)
        course_ids = {course["title"]: course["_id"] for course in courses}
        await database.quizzes.insert_many(
            [
                {
                    **{k: v for k, v in quiz.items() if k != "course_title"},
                    "course_id": course_ids[quiz["course_title"]],
                }
                for quiz in DEMO_QUIZZES
            ]
        )


async def close_database() -> None:
    if client:
        client.close()


def get_database():
    if database is None:
        raise RuntimeError("The database is not connected.")
    return database


DEMO_COURSES = [
    {
        "title": "Python Programming Fundamentals",
        "description": "Learn Python from scratch: variables, loops, functions, and file handling.",
        "instructor": "Dr. Sarah Mitchell",
        "image_url": "https://images.pexels.com/photos/1181671/pexels-photo-1181671.jpeg?auto=compress&cs=tinysrgb&w=800",
        "duration_hours": 12,
        "level": "Beginner",
        "materials": [
            {"title": "Introduction to Python", "content": "Python is a high-level, interpreted programming language used in web development, automation, AI, and data science."},
            {"title": "Variables and Data Types", "content": "Variables store values. Common types include int, float, str, and bool."},
            {"title": "Loops and Conditions", "content": "Use if/elif/else to branch, and for or while loops to repeat work."},
            {"title": "Functions", "content": "Functions group reusable code. Define them with def and return values with return."},
        ],
    },
    {
        "title": "Modern Web Development",
        "description": "Build responsive, interactive websites using HTML, CSS, and JavaScript.",
        "instructor": "James Carter",
        "image_url": "https://images.pexels.com/photos/270348/pexels-photo-270348.jpeg?auto=compress&cs=tinysrgb&w=800",
        "duration_hours": 15,
        "level": "Beginner",
        "materials": [
            {"title": "How the Web Works", "content": "Browsers request pages from servers. HTML gives structure, CSS gives style, and JavaScript adds behavior."},
            {"title": "Semantic HTML", "content": "Use meaningful tags like header, nav, main, and footer to improve accessibility."},
            {"title": "CSS Layout", "content": "Flexbox arranges elements in rows or columns using properties such as justify-content and align-items."},
            {"title": "JavaScript and the DOM", "content": "JavaScript can read and change page elements through the Document Object Model."},
        ],
    },
    {
        "title": "Database Design and SQL",
        "description": "Design well-structured databases and write SQL queries from simple selects to joins.",
        "instructor": "Michael Chen",
        "image_url": "https://images.pexels.com/photos/114907/pexels-photo-114907.jpeg?auto=compress&cs=tinysrgb&w=800",
        "duration_hours": 10,
        "level": "Intermediate",
        "materials": [
            {"title": "What is a Database?", "content": "A database stores organized data. Relational databases keep data in tables linked by keys."},
            {"title": "Basic SQL Queries", "content": "SELECT reads rows, WHERE filters them, ORDER BY sorts them, and LIMIT caps results."},
            {"title": "Joins", "content": "A JOIN combines rows from tables when related keys match."},
            {"title": "Normalization", "content": "Normalization reduces repeated data and keeps updates consistent."},
        ],
    },
]

DEMO_QUIZZES = [
    {
        "course_title": "Python Programming Fundamentals",
        "title": "Python Basics Quiz",
        "questions": [
            {"question": "What is Python?", "options": ["A high-level programming language", "A database", "A browser", "An operating system"], "correct": 0},
            {"question": "Which keyword defines a function?", "options": ["func", "define", "def", "lambda"], "correct": 2},
            {"question": "What is 2 ** 3?", "options": ["6", "8", "9", "5"], "correct": 1},
            {"question": "Which type stores True or False?", "options": ["int", "str", "bool", "list"], "correct": 2},
        ],
    },
    {
        "course_title": "Modern Web Development",
        "title": "Web Development Fundamentals Quiz",
        "questions": [
            {"question": "What does CSS control?", "options": ["Page structure", "Page styling", "Server logic", "Database queries"], "correct": 1},
            {"question": "Which language adds interactivity?", "options": ["HTML", "CSS", "JavaScript", "SQL"], "correct": 2},
            {"question": "What does API stand for?", "options": ["Applied Programming Interface", "Application Programming Interface", "Automated Page Import", "Advanced Program Installation"], "correct": 1},
        ],
    },
    {
        "course_title": "Database Design and SQL",
        "title": "SQL and Databases Quiz",
        "questions": [
            {"question": "Which SQL statement reads data?", "options": ["GET", "FETCH", "SELECT", "READ"], "correct": 2},
            {"question": "Which clause filters rows?", "options": ["WHERE", "GROUP", "JOIN", "LIMIT"], "correct": 0},
            {"question": "Why normalize a database?", "options": ["Faster internet", "Reduce duplicate data", "Encrypt tables", "Sort results"], "correct": 1},
        ],
    },
]
