from fastapi.testclient import TestClient

from app.services.ai_service import GeminiConfigError, GeminiServiceError
from tests.conftest import register_student, register_teacher


def test_chat_requires_authentication(db_client: TestClient) -> None:
    assert db_client.get("/api/v1/chat/history").status_code == 401
    assert (
        db_client.post("/api/v1/chat/message", json={"message": "Hello"}).status_code
        == 401
    )
    assert db_client.delete("/api/v1/chat/history").status_code == 401


def test_chat_history_persistence_isolation_and_clear(
    db_client: TestClient,
    monkeypatch,
) -> None:
    teacher_headers = register_teacher(db_client, email="t.chat@edumate.edu")
    student_a_headers = register_student(db_client, email="sa.chat@edumate.edu")
    student_b_headers = register_student(db_client, email="sb.chat@edumate.edu")

    captured_calls: list[dict] = []

    def fake_chat_reply(**kwargs):
        captured_calls.append(kwargs)
        role = kwargs.get("user_role")
        subj = kwargs.get("subject") or "General"
        return (
            f"## {subj} Response ({role})\n\nHere is a clear explanation for: {kwargs['message']}",
            "gemini-3.1-flash-lite",
        )

    monkeypatch.setattr(
        "app.api.v1.chat.generate_chat_assistant_reply", fake_chat_reply
    )

    # 1. Student A sends two messages (verifying multi-turn context)
    r1 = db_client.post(
        "/api/v1/chat/message",
        headers=student_a_headers,
        json={"message": "Explain Newton's second law", "subject": "Physics"},
    )
    assert r1.status_code == 200, r1.text
    b1 = r1.json()
    assert b1["user_message"]["role"] == "user"
    assert b1["assistant_message"]["role"] == "assistant"
    assert "Physics Response (student)" in b1["assistant_message"]["message"]

    r2 = db_client.post(
        "/api/v1/chat/message",
        headers=student_a_headers,
        json={"message": "Give me 2 MCQs on it", "mode": "mcqs"},
    )
    assert r2.status_code == 200, r2.text
    assert len(captured_calls[1]["history"]) == 2
    assert captured_calls[1]["history"][0][1] == "Explain Newton's second law"

    # 2. Teacher sends a teaching prompt
    t1 = db_client.post(
        "/api/v1/chat/message",
        headers=teacher_headers,
        json={
            "message": "Prepare a classroom activity on Binary Trees",
            "subject": "Data Structures",
            "mode": "classroom_activities",
        },
    )
    assert t1.status_code == 200, t1.text
    assert "Data Structures Response (teacher)" in t1.json()["assistant_message"]["message"]

    # 3. Student A sees 4 messages; Student B sees 0; Teacher sees 2
    hist_a = db_client.get("/api/v1/chat/history", headers=student_a_headers)
    assert hist_a.status_code == 200
    assert hist_a.json()["total"] == 4

    hist_b = db_client.get("/api/v1/chat/history", headers=student_b_headers)
    assert hist_b.status_code == 200
    assert hist_b.json()["total"] == 0

    hist_t = db_client.get("/api/v1/chat/history", headers=teacher_headers)
    assert hist_t.status_code == 200
    assert hist_t.json()["total"] == 2

    # 4. Student B clearing chat does not affect Student A or Teacher
    clr_b = db_client.delete("/api/v1/chat/history", headers=student_b_headers)
    assert clr_b.status_code == 200
    assert clr_b.json()["deleted_count"] == 0
    assert db_client.get("/api/v1/chat/history", headers=student_a_headers).json()["total"] == 4

    # 5. Student A clears their own history without affecting Teacher
    clr_a = db_client.delete("/api/v1/chat/history", headers=student_a_headers)
    assert clr_a.status_code == 200
    assert clr_a.json()["deleted_count"] == 4
    assert db_client.get("/api/v1/chat/history", headers=student_a_headers).json()["total"] == 0
    assert db_client.get("/api/v1/chat/history", headers=teacher_headers).json()["total"] == 2


def test_chat_handles_ai_errors_gracefully_without_orphans(
    db_client: TestClient,
    monkeypatch,
) -> None:
    headers = register_student(db_client, email="err.chat@edumate.edu")

    def fail_config(**kwargs):
        raise GeminiConfigError("Missing Gemini API key")

    monkeypatch.setattr("app.api.v1.chat.generate_chat_assistant_reply", fail_config)
    res1 = db_client.post("/api/v1/chat/message", headers=headers, json={"message": "Hi"})
    assert res1.status_code == 503
    assert "detail" in res1.json()

    def fail_service(**kwargs):
        raise GeminiServiceError("Upstream timeout")

    monkeypatch.setattr("app.api.v1.chat.generate_chat_assistant_reply", fail_service)
    res2 = db_client.post("/api/v1/chat/message", headers=headers, json={"message": "Hi"})
    assert res2.status_code == 503

    # History stays clean when AI call fails
    hist = db_client.get("/api/v1/chat/history", headers=headers)
    assert hist.status_code == 200
    assert hist.json()["total"] == 0
