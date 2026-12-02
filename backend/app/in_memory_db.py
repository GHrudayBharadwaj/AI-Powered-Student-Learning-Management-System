"""Lightweight in-memory MongoDB-compatible store for tests and optional local demo fallback."""

from copy import deepcopy
from bson import ObjectId


class InsertResult:
    def __init__(self, inserted_id):
        self.inserted_id = inserted_id


class UpdateResult:
    def __init__(self, matched_count, upserted_id=None):
        self.matched_count = matched_count
        self.upserted_id = upserted_id


class DeleteResult:
    def __init__(self, deleted_count):
        self.deleted_count = deleted_count


def _matches_filter(doc: dict, flt: dict) -> bool:
    for key, expected in flt.items():
        val = doc.get(key)
        if isinstance(expected, dict) and "$in" in expected:
            if val not in expected["$in"]:
                return False
        elif val != expected:
            return False
    return True


def _apply_projection(doc: dict, projection: dict | None) -> dict:
    if not projection:
        return deepcopy(doc)
    excluded = {k for k, v in projection.items() if v == 0}
    included = {k for k, v in projection.items() if v == 1}
    if included:
        out = {"_id": doc["_id"]}
        for k in included:
            if k in doc:
                out[k] = deepcopy(doc[k])
        return out
    return {k: deepcopy(v) for k, v in doc.items() if k not in excluded}


class InMemoryCursor:
    def __init__(self, docs: list[dict], projection: dict | None = None):
        self._docs = docs
        self._projection = projection

    def sort(self, field: str, direction: int):
        self._docs.sort(key=lambda d: d.get(field), reverse=(direction < 0))
        return self

    async def to_list(self, length: int | None = None) -> list[dict]:
        items = self._docs[:length] if length is not None else self._docs
        return [_apply_projection(doc, self._projection) for doc in items]


class InMemoryCollection:
    def __init__(self):
        self.docs: list[dict] = []

    async def create_index(self, *args, **kwargs):
        return None

    async def count_documents(self, flt: dict) -> int:
        return sum(1 for d in self.docs if _matches_filter(d, flt))

    async def find_one(self, flt: dict, projection: dict | None = None) -> dict | None:
        for doc in self.docs:
            if _matches_filter(doc, flt):
                return _apply_projection(doc, projection)
        return None

    def find(self, flt: dict | None = None, projection: dict | None = None) -> InMemoryCursor:
        flt = flt or {}
        matched = [deepcopy(d) for d in self.docs if _matches_filter(d, flt)]
        return InMemoryCursor(matched, projection)

    async def insert_one(self, doc: dict) -> InsertResult:
        copy = deepcopy(doc)
        copy.setdefault("_id", ObjectId())
        self.docs.append(copy)
        return InsertResult(copy["_id"])

    async def insert_many(self, docs: list[dict]) -> None:
        for doc in docs:
            await self.insert_one(doc)

    async def update_one(self, flt: dict, update: dict, upsert: bool = False) -> UpdateResult:
        for idx, doc in enumerate(self.docs):
            if _matches_filter(doc, flt):
                if "$set" in update:
                    doc.update(deepcopy(update["$set"]))
                self.docs[idx] = doc
                return UpdateResult(1, None)
        if upsert:
            new_doc = deepcopy(flt)
            if "$setOnInsert" in update:
                new_doc.update(deepcopy(update["$setOnInsert"]))
            if "$set" in update:
                new_doc.update(deepcopy(update["$set"]))
            new_doc.setdefault("_id", ObjectId())
            self.docs.append(new_doc)
            return UpdateResult(0, new_doc["_id"])
        return UpdateResult(0, None)

    async def delete_one(self, flt: dict) -> DeleteResult:
        for idx, doc in enumerate(self.docs):
            if _matches_filter(doc, flt):
                self.docs.pop(idx)
                return DeleteResult(1)
        return DeleteResult(0)

    async def delete_many(self, flt: dict) -> DeleteResult:
        before = len(self.docs)
        self.docs = [d for d in self.docs if not _matches_filter(d, flt)]
        return DeleteResult(before - len(self.docs))


class InMemoryDatabase:
    """Drop-in async collection container matching the Motor database interface used by routes."""

    def __init__(self):
        self.students = InMemoryCollection()
        self.courses = InMemoryCollection()
        self.enrollments = InMemoryCollection()
        self.quizzes = InMemoryCollection()
        self.quiz_results = InMemoryCollection()
        self.learning_progress = InMemoryCollection()

    async def list_collection_names(self) -> list[str]:
        return [
            "students",
            "courses",
            "enrollments",
            "quizzes",
            "quiz_results",
            "learning_progress",
        ]

    async def create_collection(self, name: str) -> None:
        return None
