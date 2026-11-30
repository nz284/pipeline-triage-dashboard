import json
from datetime import datetime, timezone
from functools import lru_cache

from django.conf import settings
from pymongo import ASCENDING, DESCENDING, TEXT, IndexModel, MongoClient, ReturnDocument
from pymongo.errors import PyMongoError


PAGE_SIZE = 10
ORDER = [("stored_at", DESCENDING), ("_id", DESCENDING)]
SEARCH_PROJECTION = {"search_text": 0, "analysis.evidence": 0}


class ArchiveUnavailable(Exception):
    pass


@lru_cache(maxsize=8)
def archive_collection(uri, database):
    client = MongoClient(uri, timeoutMS=2000, serverSelectionTimeoutMS=1200, tz_aware=True)
    collection = client[database]["analysis_reports"]
    try:
        collection.create_indexes([
            IndexModel(ORDER, name="latest_reports"),
            IndexModel([("analysis.mode", ASCENDING), *ORDER], name="source_latest"),
            IndexModel([("search_text", TEXT)], name="report_text", default_language="none"),
        ])
    except Exception:
        client.close()
        raise
    return collection


def collection():
    if not settings.TRIAGE_MONGO_URL:
        raise ArchiveUnavailable()
    return archive_collection(settings.TRIAGE_MONGO_URL, settings.TRIAGE_MONGO_DATABASE)


def report_key(build):
    return f"{build.pk}-{build.commit_sha}"


def snapshot(build):
    return view_of(collection().find_one({"_id": report_key(build)}, {"search_text": 0}))


def store_report(build, git_run, analysis):
    report = analysis["report"]
    searchable = [build.title, build.repository, build.branch, report["category"], report["summary"]]
    searchable.extend(report["recommendations"])
    searchable.extend(
        json.dumps(item.get("data"), ensure_ascii=False)
        for item in analysis.get("evidence", [])
        if item.get("id") in report["evidenceIds"]
    )
    record = {
        "build_id": build.pk,
        "build_title": build.title,
        "repository": build.repository,
        "branch": build.branch,
        "github_run_url": git_run.url if git_run else None,
        "stored_at": datetime.now(timezone.utc),
        "analysis": analysis,
        "feedback": None,
        "search_text": "\n".join(searchable),
    }
    saved = collection().find_one_and_update(
        {"_id": report_key(build)},
        {"$setOnInsert": record},
        upsert=True,
        projection={"search_text": 0},
        return_document=ReturnDocument.AFTER,
    )
    return view_of(saved)


def reports(keyword, mode, page):
    filters = {}
    if keyword:
        filters["$text"] = {"$search": keyword}
    if mode:
        filters["analysis.mode"] = mode
    source = collection()
    total = source.count_documents(filters)
    matches = (
        source.find(filters, SEARCH_PROJECTION)
        .sort(ORDER)
        .skip((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
    )
    return {
        "items": [view_of(item) for item in matches],
        "page": page,
        "page_size": PAGE_SIZE,
        "total": total,
    }


def report_by_id(report_id):
    return view_of(collection().find_one({"_id": report_id}, {"search_text": 0}))


def save_feedback(report_id, feedback):
    record = collection().find_one_and_update(
        {"_id": report_id},
        {"$set": {"feedback": {**feedback, "updated_at": datetime.now(timezone.utc)}}},
        projection={"search_text": 0},
        return_document=ReturnDocument.AFTER,
    )
    return view_of(record)


def view_of(record):
    if record is not None:
        return {"id": record.pop("_id"), **record}


ARCHIVE_ERRORS = (ArchiveUnavailable, PyMongoError, ValueError)
