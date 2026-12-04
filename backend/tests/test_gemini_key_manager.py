import json
from types import SimpleNamespace

from fastapi.testclient import TestClient
from google.genai import errors as genai_errors
import pytest

from app.core.config import Settings, get_settings
from app.main import app
from app.services import gemini_key_manager
from app.services.gemini_key_manager import (
    GeminiKeyManager,
    GeminiQuotaOrPolicyError,
)
from tests.conftest import (
    register_student,
    register_teacher,
    sample_generated_content_json,
    sample_lesson_request,
)


def _api_error(code: int, message: str) -> genai_errors.APIError:
    err = genai_errors.APIError(
        code,
        {"error": {"message": message, "status": "ERROR"}},
        None,
    )
    return err


def test_config_status_reports_slots_without_revealing_secrets(
    db_client: TestClient,
) -> None:
    secret_1 = "AIzaSySecretKeyOneDoNotExpose123"
    secret_3 = "AIzaSySecretKeyThreeDoNotExpose789"
    app.dependency_overrides[get_settings] = lambda: Settings(
        GEMINI_API_KEY_1=secret_1,
        GEMINI_API_KEY_2="your_second_gemini_api_key",
        GEMINI_API_KEY_3=secret_3,
    )
    try:
        res = db_client.get("/api/v1/config/status")
        assert res.status_code == 200
        raw_text = res.text
        assert secret_1 not in raw_text
        assert secret_3 not in raw_text

        body = res.json()
        assert body["gemini_configured"] is True
        assert body["configured_keys_count"] == 2
        assert body["total_key_slots"] == 3
        slots = {item["slot"]: item["configured"] for item in body["gemini_keys"]}
        assert slots == {
            "GEMINI_API_KEY_1": True,
            "GEMINI_API_KEY_2": False,
            "GEMINI_API_KEY_3": True,
        }
    finally:
        app.dependency_overrides.pop(get_settings, None)


def test_key_manager_retries_with_exponential_backoff_and_falls_back_on_transient_errors() -> None:
    settings = Settings(
        GEMINI_API_KEY_1="key-slot-1",
        GEMINI_API_KEY_2="key-slot-2",
        GEMINI_API_KEY_3="key-slot-3",
        GEMINI_MAX_RETRIES_PER_KEY=2,
        GEMINI_BACKOFF_BASE_SECONDS=0.5,
    )
    sleep_delays: list[float] = []
    calls_by_key: list[str] = []

    class FakeClient:
        def __init__(self, api_key: str) -> None:
            self.api_key = api_key

    manager = GeminiKeyManager(
        settings,
        sleep_fn=sleep_delays.append,
        client_factory=lambda key: FakeClient(key),  # type: ignore[arg-type]
    )

    def op(client):
        calls_by_key.append(client.api_key)
        if client.api_key == "key-slot-1":
            raise _api_error(503, "Service temporarily unavailable")
        if client.api_key == "key-slot-2":
            return "ok-from-key-2"
        raise AssertionError("Should not reach key 3 once key 2 succeeded")

    result, used_slot = manager.execute_with_fallback(op)
    assert result == "ok-from-key-2"
    assert used_slot == "GEMINI_API_KEY_2"
    # Key 1 tried 1 initial + 2 retries = 3 calls, then fell back to key 2
    assert calls_by_key == [
        "key-slot-1",
        "key-slot-1",
        "key-slot-1",
        "key-slot-2",
    ]
    # Exponential backoff delays: 0.5s, 1.0s
    assert sleep_delays == [0.5, 1.0]


def test_key_manager_does_not_switch_keys_on_quota_or_billing_errors() -> None:
    settings = Settings(
        GEMINI_API_KEY_1="key-slot-1",
        GEMINI_API_KEY_2="key-slot-2",
        GEMINI_API_KEY_3="key-slot-3",
        GEMINI_MAX_RETRIES_PER_KEY=2,
        GEMINI_BACKOFF_BASE_SECONDS=0.5,
    )
    calls_by_key: list[str] = []
    sleep_delays: list[float] = []

    class FakeClient:
        def __init__(self, api_key: str) -> None:
            self.api_key = api_key

    manager = GeminiKeyManager(
        settings,
        sleep_fn=sleep_delays.append,
        client_factory=lambda key: FakeClient(key),  # type: ignore[arg-type]
    )

    def quota_op(client):
        calls_by_key.append(client.api_key)
        raise _api_error(429, "Quota exceeded for quota metric / resource_exhausted")

    with pytest.raises(GeminiQuotaOrPolicyError) as exc_info:
        manager.execute_with_fallback(quota_op)

    assert "GEMINI_API_KEY_1" in str(exc_info.value)
    assert "key-slot-1" not in str(exc_info.value)
    assert calls_by_key == ["key-slot-1"]
    assert sleep_delays == []


def test_key_manager_does_not_switch_keys_on_provider_restriction() -> None:
    settings = Settings(
        GEMINI_API_KEY_1="key-slot-1",
        GEMINI_API_KEY_2="key-slot-2",
        GEMINI_MAX_RETRIES_PER_KEY=2,
    )
    calls_by_key: list[str] = []

    class FakeClient:
        def __init__(self, api_key: str) -> None:
            self.api_key = api_key

    manager = GeminiKeyManager(
        settings,
        sleep_fn=lambda _: None,
        client_factory=lambda key: FakeClient(key),  # type: ignore[arg-type]
    )

    with pytest.raises(GeminiQuotaOrPolicyError):
        manager.execute_with_fallback(
            lambda c: (
                calls_by_key.append(c.api_key),
                (_ for _ in ()).throw(
                    _api_error(403, "API key restricted or billing disabled")
                ),
            )[1]
        )

    assert calls_by_key == ["key-slot-1"]


def test_student_doubt_assistant_with_transient_fallback(
    db_client: TestClient,
    monkeypatch,
) -> None:
    t_headers = register_teacher(db_client)
    s_headers = register_student(db_client, email="doubt@student.edu")

    lesson = db_client.post(
        "/api/v1/lessons",
        headers=t_headers,
        json={
            "metadata": sample_lesson_request(),
            "content": json.loads(sample_generated_content_json()),
        },
    ).json()

    # Unenrolled student blocked
    blocked = db_client.post(
        f"/api/v1/lessons/{lesson['id']}/doubt-assistant",
        headers=s_headers,
        json={"question": "Why does inertia depend on mass?"},
    )
    assert blocked.status_code == 403

    # Enroll student
    db_client.post(
        "/api/v1/lessons/join",
        headers=s_headers,
        json={"access_code": lesson["access_code"]},
    )

    class FakeModels:
        def __init__(self, api_key: str) -> None:
            self.api_key = api_key

        def generate_content(self, **kwargs):
            if self.api_key == "key-1":
                raise _api_error(503, "Temporary service overload")
            return SimpleNamespace(
                text=json.dumps(
                    {
                        "answer": "Mass measures an object's inertia; larger mass resists acceleration more.",
                        "key_takeaway": "Greater mass means greater inertia.",
                        "suggested_follow_up": "How does F = ma relate mass and acceleration?",
                    }
                )
            )

    class FakeClient:
        def __init__(self, api_key: str) -> None:
            self.models = FakeModels(api_key)

    monkeypatch.setattr(gemini_key_manager.genai, "Client", FakeClient)
    app.dependency_overrides[get_settings] = lambda: Settings(
        GEMINI_API_KEY_1="key-1",
        GEMINI_API_KEY_2="key-2",
        GEMINI_MAX_RETRIES_PER_KEY=0,
        GEMINI_BACKOFF_BASE_SECONDS=0.0,
    )
    try:
        res = db_client.post(
            f"/api/v1/lessons/{lesson['id']}/doubt-assistant",
            headers=s_headers,
            json={
                "question": "Why does inertia depend on mass?",
                "difficulty_context": "easy",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert "inertia" in body["answer"].lower()
        assert body["key_takeaway"] == "Greater mass means greater inertia."
    finally:
        app.dependency_overrides.pop(get_settings, None)
