import json
from types import SimpleNamespace

from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import app
from app.services import gemini_key_manager
from tests.conftest import (
    register_teacher,
    sample_generated_content_json,
    sample_lesson_request,
)


def test_generate_lesson_requires_gemini_key(db_client: TestClient) -> None:
    teacher_headers = register_teacher(db_client)
    app.dependency_overrides[get_settings] = lambda: Settings(
        GEMINI_API_KEY_1=None,
        GEMINI_API_KEY_2=None,
        GEMINI_API_KEY_3=None,
    )
    try:
        response = db_client.post(
            "/api/v1/lessons/generate",
            headers=teacher_headers,
            json=sample_lesson_request(),
        )
        assert response.status_code == 503
        assert "GEMINI_API_KEY_1" in response.json()["detail"]
    finally:
        app.dependency_overrides.pop(get_settings, None)


def test_generate_lesson_validates_request_inputs(
    db_client: TestClient,
) -> None:
    teacher_headers = register_teacher(db_client)
    response = db_client.post(
        "/api/v1/lessons/generate",
        headers=teacher_headers,
        json={
            "grade_or_semester": "   ",
            "subject": "Physics",
            "topic_name": "Motion",
            "subtopics": [],
            "learning_objectives": [],
        },
    )
    assert response.status_code == 422


def test_generate_lesson_returns_validated_structured_json(
    db_client: TestClient,
    monkeypatch,
) -> None:
    teacher_headers = register_teacher(db_client)

    class FakeModels:
        def generate_content(self, **kwargs):
            return SimpleNamespace(text=sample_generated_content_json())

    class FakeClient:
        def __init__(self, api_key: str):
            self.api_key = api_key
            self.models = FakeModels()

    monkeypatch.setattr(gemini_key_manager.genai, "Client", FakeClient)
    app.dependency_overrides[get_settings] = lambda: Settings(
        GEMINI_API_KEY_1="test-key-1",
        GEMINI_MODEL="gemini-2.5-flash",
    )

    try:
        response = db_client.post(
            "/api/v1/lessons/generate",
            headers=teacher_headers,
            json=sample_lesson_request(),
        )
        assert response.status_code == 200
        body = response.json()
        assert body["model"] == "gemini-2.5-flash"
        assert len(body["content"]["easy"]["mcqs"]) == 5
        assert len(body["content"]["intermediate"]["mcqs"]) == 5
        assert len(body["content"]["hard"]["mcqs"]) == 5
        assert len(body["content"]["easy"]["mcqs"][0]["options"]) == 4
    finally:
        app.dependency_overrides.pop(get_settings, None)


def test_generate_lesson_rejects_invalid_mcq_count(
    db_client: TestClient,
    monkeypatch,
) -> None:
    teacher_headers = register_teacher(db_client)
    bad_payload = json.loads(sample_generated_content_json())
    bad_payload["hard"]["mcqs"] = bad_payload["hard"]["mcqs"][:3]

    class FakeModels:
        def generate_content(self, **kwargs):
            return SimpleNamespace(text=json.dumps(bad_payload))

    class FakeClient:
        def __init__(self, api_key: str):
            self.api_key = api_key
            self.models = FakeModels()

    monkeypatch.setattr(gemini_key_manager.genai, "Client", FakeClient)
    app.dependency_overrides[get_settings] = lambda: Settings(
        GEMINI_API_KEY_1="test-key-1"
    )

    try:
        response = db_client.post(
            "/api/v1/lessons/generate",
            headers=teacher_headers,
            json=sample_lesson_request(),
        )
        assert response.status_code == 502
        assert "schema validation" in response.json()["detail"].lower()
    finally:
        app.dependency_overrides.pop(get_settings, None)


def test_generate_lesson_rejects_mismatched_correct_answer(
    db_client: TestClient,
    monkeypatch,
) -> None:
    teacher_headers = register_teacher(db_client)
    bad_payload = json.loads(sample_generated_content_json())
    bad_payload["easy"]["mcqs"][0]["correct_answer"] = "Option Z Not In List"

    class FakeModels:
        def generate_content(self, **kwargs):
            return SimpleNamespace(text=json.dumps(bad_payload))

    class FakeClient:
        def __init__(self, api_key: str):
            self.api_key = api_key
            self.models = FakeModels()

    monkeypatch.setattr(gemini_key_manager.genai, "Client", FakeClient)
    app.dependency_overrides[get_settings] = lambda: Settings(
        GEMINI_API_KEY_1="test-key-1"
    )

    try:
        response = db_client.post(
            "/api/v1/lessons/generate",
            headers=teacher_headers,
            json=sample_lesson_request(),
        )
        assert response.status_code == 502
        assert "schema validation" in response.json()["detail"].lower()
    finally:
        app.dependency_overrides.pop(get_settings, None)


def test_generate_lesson_retries_on_empty_response(
    db_client: TestClient,
    monkeypatch,
) -> None:
    teacher_headers = register_teacher(db_client)
    calls: list[str] = []

    class FakeModels:
        def generate_content(self, **kwargs):
            calls.append(kwargs["model"])
            if len(calls) == 1:
                return SimpleNamespace(text="", candidates=[], prompt_feedback=None)
            return SimpleNamespace(text=sample_generated_content_json())

    class FakeClient:
        def __init__(self, api_key: str):
            self.api_key = api_key
            self.models = FakeModels()

    monkeypatch.setattr(gemini_key_manager.genai, "Client", FakeClient)
    app.dependency_overrides[get_settings] = lambda: Settings(
        GEMINI_API_KEY_1="test-key-1",
        GEMINI_MODEL="gemini-3.5-flash-lite",
        GEMINI_BACKOFF_BASE_SECONDS=0.0,
    )

    try:
        response = db_client.post(
            "/api/v1/lessons/generate",
            headers=teacher_headers,
            json=sample_lesson_request(),
        )
        assert response.status_code == 200
        assert response.json()["model"] == "gemini-3.5-flash-lite"
        assert calls == ["gemini-3.5-flash-lite", "gemini-3.5-flash-lite"]
    finally:
        app.dependency_overrides.pop(get_settings, None)


def test_generate_lesson_falls_back_to_secondary_model_on_empty_responses(
    db_client: TestClient,
    monkeypatch,
) -> None:
    teacher_headers = register_teacher(db_client)
    calls: list[str] = []

    class FakeModels:
        def generate_content(self, **kwargs):
            model = kwargs["model"]
            calls.append(model)
            if model == "gemini-3.5-flash-lite":
                return SimpleNamespace(text=None, candidates=[], prompt_feedback=None)
            return SimpleNamespace(text=sample_generated_content_json())

    class FakeClient:
        def __init__(self, api_key: str):
            self.api_key = api_key
            self.models = FakeModels()

    monkeypatch.setattr(gemini_key_manager.genai, "Client", FakeClient)
    app.dependency_overrides[get_settings] = lambda: Settings(
        GEMINI_API_KEY_1="test-key-1",
        GEMINI_MODEL="gemini-3.5-flash-lite",
        GEMINI_BACKOFF_BASE_SECONDS=0.0,
    )

    try:
        response = db_client.post(
            "/api/v1/lessons/generate",
            headers=teacher_headers,
            json=sample_lesson_request(),
        )
        assert response.status_code == 200
        assert response.json()["model"] == "gemini-3.1-flash-lite"
        assert calls == [
            "gemini-3.5-flash-lite",
            "gemini-3.5-flash-lite",
            "gemini-3.1-flash-lite",
        ]
    finally:
        app.dependency_overrides.pop(get_settings, None)


def test_generate_lesson_extracts_non_thought_parts_when_text_is_none(
    db_client: TestClient,
    monkeypatch,
) -> None:
    teacher_headers = register_teacher(db_client)

    class FakeModels:
        def generate_content(self, **kwargs):
            parts = [
                SimpleNamespace(thought=True, text="internal reasoning"),
                SimpleNamespace(thought=False, text=sample_generated_content_json()),
            ]
            return SimpleNamespace(
                text=None,
                candidates=[SimpleNamespace(content=SimpleNamespace(parts=parts))],
            )

    class FakeClient:
        def __init__(self, api_key: str):
            self.api_key = api_key
            self.models = FakeModels()

    monkeypatch.setattr(gemini_key_manager.genai, "Client", FakeClient)
    app.dependency_overrides[get_settings] = lambda: Settings(
        GEMINI_API_KEY_1="test-key-1",
        GEMINI_MODEL="gemini-3.5-flash-lite",
        GEMINI_BACKOFF_BASE_SECONDS=0.0,
    )

    try:
        response = db_client.post(
            "/api/v1/lessons/generate",
            headers=teacher_headers,
            json=sample_lesson_request(),
        )
        assert response.status_code == 200
        assert len(response.json()["content"]["easy"]["mcqs"]) == 5
    finally:
        app.dependency_overrides.pop(get_settings, None)
