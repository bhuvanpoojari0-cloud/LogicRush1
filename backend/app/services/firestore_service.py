"""Cloud Firestore data access helpers for users, lessons, and assessment results."""

from __future__ import annotations

from datetime import datetime, timezone
import threading
import time
from typing import Any

import requests as http_requests
from requests.adapters import HTTPAdapter

from app.core.config import Settings, get_settings
from app.core.firebase_admin import get_firestore_client

_FIRESTORE_SESSION = http_requests.Session()
_FIRESTORE_ADAPTER = HTTPAdapter(pool_connections=16, pool_maxsize=32)
_FIRESTORE_SESSION.mount("https://", _FIRESTORE_ADAPTER)
_FIRESTORE_SESSION.mount("http://", _FIRESTORE_ADAPTER)

_PROFILE_CACHE_TTL_SECONDS = 180.0
_PROFILE_CACHE_MAX_ENTRIES = 512
_PROFILE_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_PROFILE_CACHE_LOCK = threading.Lock()
_PROFILE_INFLIGHT_LOCK = threading.Lock()
_PROFILE_INFLIGHT: dict[str, threading.Event] = {}


def _get_cached_profile(cache_key: str) -> dict[str, Any] | None:
    now = time.time()
    with _PROFILE_CACHE_LOCK:
        entry = _PROFILE_CACHE.get(cache_key)
        if entry is None:
            return None
        expires_at, data = entry
        if expires_at <= now:
            _PROFILE_CACHE.pop(cache_key, None)
            return None
        return dict(data)


def _set_cached_profile(cache_key: str, data: dict[str, Any]) -> None:
    now = time.time()
    with _PROFILE_CACHE_LOCK:
        if len(_PROFILE_CACHE) >= _PROFILE_CACHE_MAX_ENTRIES:
            _PROFILE_CACHE.clear()
        _PROFILE_CACHE[cache_key] = (now + _PROFILE_CACHE_TTL_SECONDS, dict(data))


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _decode_firestore_value(raw: dict[str, Any]) -> Any:
    if "stringValue" in raw:
        return raw["stringValue"]
    if "booleanValue" in raw:
        return raw["booleanValue"]
    if "integerValue" in raw:
        return int(raw["integerValue"])
    if "doubleValue" in raw:
        return float(raw["doubleValue"])
    if "timestampValue" in raw:
        return raw["timestampValue"]
    if "nullValue" in raw:
        return None
    if "mapValue" in raw:
        fields = raw["mapValue"].get("fields") or {}
        return {k: _decode_firestore_value(v) for k, v in fields.items()}
    if "arrayValue" in raw:
        values = raw["arrayValue"].get("values") or []
        return [_decode_firestore_value(v) for v in values]
    return None


def _encode_firestore_value(val: Any) -> dict[str, Any]:
    if val is None:
        return {"nullValue": None}
    if isinstance(val, bool):
        return {"booleanValue": val}
    if isinstance(val, int):
        return {"integerValue": str(val)}
    if isinstance(val, float):
        return {"doubleValue": val}
    if isinstance(val, list):
        return {"arrayValue": {"values": [_encode_firestore_value(v) for v in val]}}
    if isinstance(val, dict):
        return {
            "mapValue": {
                "fields": {k: _encode_firestore_value(v) for k, v in val.items()}
            }
        }
    return {"stringValue": str(val)}


def _firestore_doc_url(project_id: str, collection: str, doc_id: str) -> str:
    return (
        f"https://firestore.googleapis.com/v1/projects/{project_id}"
        f"/databases/(default)/documents/{collection}/{doc_id}"
    )


def _firestore_query_url(project_id: str) -> str:
    return (
        f"https://firestore.googleapis.com/v1/projects/{project_id}"
        "/databases/(default)/documents:runQuery"
    )


def _parse_rest_document(doc_json: dict[str, Any]) -> dict[str, Any]:
    fields = doc_json.get("fields") or {}
    parsed = {k: _decode_firestore_value(v) for k, v in fields.items()}
    name = str(doc_json.get("name") or "")
    if name and "id" not in parsed:
        parsed["id"] = name.rsplit("/", 1)[-1]
    return parsed


def _rest_get_doc(
    collection: str,
    doc_id: str,
    id_token: str,
    settings: Settings,
) -> dict[str, Any] | None:
    project_id = (settings.FIREBASE_PROJECT_ID or "").strip()
    if not project_id or not id_token:
        return None
    try:
        res = _FIRESTORE_SESSION.get(
            _firestore_doc_url(project_id, collection, doc_id),
            headers={"Authorization": f"Bearer {id_token}"},
            timeout=3,
        )
    except http_requests.RequestException:
        return None
    if res.status_code != 200:
        return None
    return _parse_rest_document(res.json() or {})


def _rest_upsert_doc(
    collection: str,
    doc_id: str,
    payload: dict[str, Any],
    id_token: str,
    settings: Settings,
) -> dict[str, Any] | None:
    project_id = (settings.FIREBASE_PROJECT_ID or "").strip()
    if not project_id or not id_token:
        return None
    url = _firestore_doc_url(project_id, collection, doc_id)
    params = [("updateMask.fieldPaths", key) for key in payload.keys()]
    body = {"fields": {k: _encode_firestore_value(v) for k, v in payload.items()}}
    try:
        res = _FIRESTORE_SESSION.patch(
            url,
            params=params,
            json=body,
            headers={"Authorization": f"Bearer {id_token}"},
            timeout=3,
        )
    except http_requests.RequestException:
        return None
    if res.status_code != 200:
        return None
    return _parse_rest_document(res.json() or {})


def _rest_query_collection(
    collection: str,
    filters: list[tuple[str, Any]],
    id_token: str,
    settings: Settings,
    limit: int | None = None,
) -> list[dict[str, Any]]:
    project_id = (settings.FIREBASE_PROJECT_ID or "").strip()
    if not project_id or not id_token:
        return []

    field_filters = [
        {
            "fieldFilter": {
                "field": {"fieldPath": field_path},
                "op": "EQUAL",
                "value": _encode_firestore_value(value),
            }
        }
        for field_path, value in filters
    ]

    structured_query: dict[str, Any] = {
        "from": [{"collectionId": collection}],
    }
    if len(field_filters) == 1:
        structured_query["where"] = field_filters[0]
    elif len(field_filters) > 1:
        structured_query["where"] = {
            "compositeFilter": {"op": "AND", "filters": field_filters}
        }
    if limit is not None:
        structured_query["limit"] = limit

    try:
        res = _FIRESTORE_SESSION.post(
            _firestore_query_url(project_id),
            json={"structuredQuery": structured_query},
            headers={"Authorization": f"Bearer {id_token}"},
            timeout=6,
        )
    except http_requests.RequestException:
        return []
    if res.status_code != 200:
        return []

    items: list[dict[str, Any]] = []
    for row in res.json() or []:
        if "document" in row:
            items.append(_parse_rest_document(row["document"]))
    return items


# ---------------------------------------------------------------------------
# User Profiles (`users/{uid}`)
# ---------------------------------------------------------------------------


def get_user_profile(
    uid: str,
    settings: Settings | None = None,
    id_token: str | None = None,
) -> dict[str, Any] | None:
    """Read a user profile document from Firestore `users/{uid}`."""
    active_settings = settings or get_settings()
    project_id = (active_settings.FIREBASE_PROJECT_ID or "").strip()
    cache_key = f"{project_id}:{uid}"
    cached = _get_cached_profile(cache_key)
    if cached is not None:
        return cached

    is_leader = False
    with _PROFILE_INFLIGHT_LOCK:
        event = _PROFILE_INFLIGHT.get(cache_key)
        if event is None:
            event = threading.Event()
            _PROFILE_INFLIGHT[cache_key] = event
            is_leader = True

    if not is_leader:
        event.wait(timeout=3.5)
        cached = _get_cached_profile(cache_key)
        if cached is not None:
            return cached

    try:
        db = get_firestore_client(active_settings)
        if db is not None:
            snap = db.collection("users").document(uid).get()
            if not snap.exists:
                return None
            data = snap.to_dict() or {}
            data.setdefault("uid", uid)
            _set_cached_profile(cache_key, data)
            return dict(data)

        if id_token:
            parsed = _rest_get_doc("users", uid, id_token, active_settings)
            if parsed is not None:
                parsed.setdefault("uid", uid)
                _set_cached_profile(cache_key, parsed)
                return dict(parsed)
        return None
    finally:
        if is_leader:
            with _PROFILE_INFLIGHT_LOCK:
                finished = _PROFILE_INFLIGHT.pop(cache_key, None)
                if finished is not None:
                    finished.set()


def upsert_user_profile(
    uid: str,
    payload: dict[str, Any],
    settings: Settings | None = None,
    id_token: str | None = None,
) -> dict[str, Any] | None:
    """Create or update a user profile in Firestore `users/{uid}`."""
    active_settings = settings or get_settings()
    project_id = (active_settings.FIREBASE_PROJECT_ID or "").strip()
    cache_key = f"{project_id}:{uid}"
    db = get_firestore_client(active_settings)
    now = _utc_now_iso()

    if db is not None:
        doc_ref = db.collection("users").document(uid)
        existing = doc_ref.get()
        record: dict[str, Any] = {
            **payload,
            "uid": uid,
            "updated_at": now,
        }
        if not existing.exists:
            record.setdefault("created_at", now)
            record.setdefault("is_active", True)

        doc_ref.set(record, merge=True)
        saved = doc_ref.get().to_dict() or record
        saved.setdefault("uid", uid)
        _set_cached_profile(cache_key, saved)
        return dict(saved)

    if id_token:
        existing = _get_cached_profile(cache_key) or _rest_get_doc(
            "users", uid, id_token, active_settings
        )
        record = {
            **payload,
            "uid": uid,
            "updated_at": now,
        }
        if existing is None:
            record.setdefault("created_at", now)
            record.setdefault("is_active", True)
        saved = _rest_upsert_doc("users", uid, record, id_token, active_settings)
        if saved is not None:
            saved.setdefault("uid", uid)
            _set_cached_profile(cache_key, saved)
            return dict(saved)
    return None


# ---------------------------------------------------------------------------
# Studio Lessons (`lessons/{lessonId}`)
# ---------------------------------------------------------------------------


def save_studio_lesson(
    lesson_dict: dict[str, Any],
    settings: Settings | None = None,
    id_token: str | None = None,
) -> dict[str, Any] | None:
    """Persist a lesson document into Firestore `lessons/{lessonId}`."""
    active_settings = settings or get_settings()
    lesson_id = str(lesson_dict["id"])
    db = get_firestore_client(active_settings)
    if db is not None:
        doc_ref = db.collection("lessons").document(lesson_id)
        doc_ref.set(lesson_dict, merge=True)
        return doc_ref.get().to_dict() or lesson_dict

    if id_token:
        return _rest_upsert_doc(
            "lessons", lesson_id, lesson_dict, id_token, active_settings
        )
    return None


def get_studio_lesson_by_id(
    lesson_id: str,
    settings: Settings | None = None,
    id_token: str | None = None,
) -> dict[str, Any] | None:
    """Read a lesson document by ID from Firestore `lessons/{lessonId}`."""
    active_settings = settings or get_settings()
    db = get_firestore_client(active_settings)
    if db is not None:
        snap = db.collection("lessons").document(lesson_id).get()
        if not snap.exists:
            return None
        data = snap.to_dict() or {}
        data.setdefault("id", lesson_id)
        return data

    if id_token:
        return _rest_get_doc("lessons", lesson_id, id_token, active_settings)
    return None


def get_studio_lesson_by_code(
    code: str,
    settings: Settings | None = None,
    id_token: str | None = None,
) -> dict[str, Any] | None:
    """Look up a single lesson in Firestore `lessons` by its 6-character code."""
    active_settings = settings or get_settings()
    db = get_firestore_client(active_settings)
    if db is not None:
        snaps = list(
            db.collection("lessons").where("code", "==", code).limit(1).stream()
        )
        if not snaps:
            return None
        data = snaps[0].to_dict() or {}
        data.setdefault("id", snaps[0].id)
        return data

    if id_token:
        matches = _rest_query_collection(
            "lessons", [("code", code)], id_token, active_settings, limit=1
        )
        return matches[0] if matches else None
    return None


def list_studio_lessons_for_teacher(
    teacher_id: str,
    settings: Settings | None = None,
    id_token: str | None = None,
) -> list[dict[str, Any]]:
    """List lessons created by a teacher in Firestore `lessons`."""
    active_settings = settings or get_settings()
    db = get_firestore_client(active_settings)
    if db is not None:
        docs = []
        for snap in (
            db.collection("lessons")
            .where("teacherId", "==", teacher_id)
            .stream()
        ):
            item = snap.to_dict() or {}
            item.setdefault("id", snap.id)
            docs.append(item)
        return docs

    if id_token:
        return _rest_query_collection(
            "lessons", [("teacherId", teacher_id)], id_token, active_settings
        )
    return []


# ---------------------------------------------------------------------------
# Assessment Results (`results/{lessonId}_{studentId}`)
# ---------------------------------------------------------------------------


def build_result_doc_id(lesson_id: str, student_id: str) -> str:
    return f"{lesson_id}_{student_id}"


def get_studio_result(
    lesson_id: str,
    student_id: str,
    settings: Settings | None = None,
    id_token: str | None = None,
) -> dict[str, Any] | None:
    """Read a single student's submission for a lesson from Firestore `results`."""
    active_settings = settings or get_settings()
    doc_id = build_result_doc_id(lesson_id, student_id)
    db = get_firestore_client(active_settings)
    if db is not None:
        snap = db.collection("results").document(doc_id).get()
        if not snap.exists:
            return None
        data = snap.to_dict() or {}
        data.setdefault("id", doc_id)
        return data

    if id_token:
        return _rest_get_doc("results", doc_id, id_token, active_settings)
    return None


def save_studio_result(
    result_dict: dict[str, Any],
    settings: Settings | None = None,
    id_token: str | None = None,
) -> dict[str, Any] | None:
    """Write a student assessment result into Firestore `results/{lessonId}_{studentId}`."""
    active_settings = settings or get_settings()
    doc_id = str(result_dict["id"])
    db = get_firestore_client(active_settings)
    if db is not None:
        doc_ref = db.collection("results").document(doc_id)
        doc_ref.set(result_dict)
        return doc_ref.get().to_dict() or result_dict

    if id_token:
        return _rest_upsert_doc(
            "results", doc_id, result_dict, id_token, active_settings
        )
    return None


def list_studio_results_for_teacher(
    teacher_id: str,
    lesson_id: str | None = None,
    settings: Settings | None = None,
    id_token: str | None = None,
) -> list[dict[str, Any]]:
    """List student results for lessons owned by a teacher from Firestore `results`."""
    active_settings = settings or get_settings()
    db = get_firestore_client(active_settings)
    if db is not None:
        query = db.collection("results").where("teacherId", "==", teacher_id)
        if lesson_id:
            query = query.where("lessonId", "==", lesson_id)
        docs = []
        for snap in query.stream():
            item = snap.to_dict() or {}
            item.setdefault("id", snap.id)
            docs.append(item)
        return docs

    if id_token:
        filters: list[tuple[str, Any]] = [("teacherId", teacher_id)]
        if lesson_id:
            filters.append(("lessonId", lesson_id))
        return _rest_query_collection("results", filters, id_token, active_settings)
    return []


# ---------------------------------------------------------------------------
# Legacy subject/lesson/attempt Firestore sync helpers
# ---------------------------------------------------------------------------


def save_subject_record(
    owner_uid: str,
    subject_id: int | str,
    payload: dict[str, Any],
    settings: Settings | None = None,
) -> None:
    """Mirror a teacher subject document into Firestore `users/{uid}/subjects/{id}`."""
    db = get_firestore_client(settings)
    if db is None:
        return
    (
        db.collection("users")
        .document(owner_uid)
        .collection("subjects")
        .document(str(subject_id))
        .set({**payload, "updated_at": _utc_now_iso()}, merge=True)
    )
