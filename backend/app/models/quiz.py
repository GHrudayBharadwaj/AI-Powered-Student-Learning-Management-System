"""Quiz response helpers that keep correct answers private."""


def public_quiz(quiz: dict, course_title: str = "General") -> dict:
    """Convert a MongoDB quiz document into a JSON-safe response without answer keys."""
    result = dict(quiz)
    result["id"] = str(result.pop("_id"))
    if "course_id" in result:
        result["course_id"] = str(result["course_id"])
    result.pop("course_title", None)
    result["courses"] = {"title": course_title}
    result["questions"] = [
        {key: value for key, value in question.items() if key != "correct"}
        for question in result.get("questions", [])
    ]
    return result
