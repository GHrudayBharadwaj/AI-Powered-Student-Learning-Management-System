"""Course document response helper."""


def public_course(course: dict) -> dict:
    """Convert a MongoDB course document into a JSON-safe dictionary."""
    result = dict(course)
    result["id"] = str(result.pop("_id"))
    return result
