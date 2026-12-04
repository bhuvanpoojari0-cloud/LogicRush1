import json

from fastapi.testclient import TestClient

from tests.conftest import (
    register_student,
    register_teacher,
    sample_generated_content_json,
    sample_lesson_request,
)


def _save_lesson(
    client: TestClient,
    t_headers: dict[str, str],
    subject: str,
    topic: str,
) -> dict:
    return client.post(
        "/api/v1/lessons",
        headers=t_headers,
        json={
            "metadata": sample_lesson_request(subject=subject, topic_name=topic),
            "content": json.loads(sample_generated_content_json()),
        },
    ).json()


def test_student_dashboard_lists_only_joined_teacher_lessons_and_subjects(
    db_client: TestClient,
) -> None:
    t_headers = register_teacher(db_client)
    s_headers = register_student(
        db_client, email="riya@student.edu", name="Riya Patel"
    )

    physics = _save_lesson(db_client, t_headers, "Physics", "Newton's Laws")
    chemistry = _save_lesson(db_client, t_headers, "Chemistry", "Atomic Structure")
    _unjoined = _save_lesson(db_client, t_headers, "Biology", "Cell Division")

    empty_res = db_client.get(
        "/api/v1/lessons/student/dashboard", headers=s_headers
    )
    assert empty_res.status_code == 200
    assert empty_res.json()["total_lessons"] == 0
    assert empty_res.json()["subjects"] == []

    for lesson in (physics, chemistry):
        res = db_client.post(
            "/api/v1/lessons/join",
            headers=s_headers,
            json={"access_code": lesson["access_code"]},
        )
        assert res.status_code == 200

    dash_res = db_client.get(
        "/api/v1/lessons/student/dashboard", headers=s_headers
    )
    assert dash_res.status_code == 200
    dash = dash_res.json()
    assert dash["student_name"] == "Riya Patel"
    assert dash["total_lessons"] == 2
    assert dash["completed_lessons"] == 0
    assert dash["subjects"] == ["Chemistry", "Physics"]
    topic_names = {item["topic_name"] for item in dash["lessons"]}
    assert topic_names == {"Newton's Laws", "Atomic Structure"}
    assert "Cell Division" not in topic_names


def test_student_lesson_completion_tracking_persists(
    db_client: TestClient,
) -> None:
    t_headers = register_teacher(db_client)
    s_headers = register_student(
        db_client, email="kabir@student.edu", name="Kabir Rao"
    )

    lesson = _save_lesson(db_client, t_headers, "Physics", "Kinematics")
    db_client.post(
        "/api/v1/lessons/join",
        headers=s_headers,
        json={"access_code": lesson["access_code"]},
    )

    p1 = db_client.patch(
        f"/api/v1/lessons/{lesson['id']}/student-progress",
        headers=s_headers,
        json={"summary_completed": True, "easy_completed": True},
    )
    assert p1.status_code == 200
    assert p1.json()["progress_percent"] == 40
    assert p1.json()["is_completed"] is False

    p2 = db_client.patch(
        f"/api/v1/lessons/{lesson['id']}/student-progress",
        headers=s_headers,
        json={"mark_all_completed": True},
    )
    assert p2.status_code == 200
    assert p2.json()["progress_percent"] == 100
    assert p2.json()["is_completed"] is True
    assert p2.json()["completed_at"] is not None

    dash = db_client.get(
        "/api/v1/lessons/student/dashboard", headers=s_headers
    ).json()
    assert dash["completed_lessons"] == 1
    assert dash["lessons"][0]["progress"]["progress_percent"] == 100

    students = db_client.get(
        f"/api/v1/lessons/{lesson['id']}/students", headers=t_headers
    ).json()
    assert students["students"][0]["progress_percent"] == 100
    assert students["students"][0]["is_completed"] is True


def test_disabled_lesson_hides_content_on_student_dashboard(
    db_client: TestClient,
) -> None:
    t_headers = register_teacher(db_client)
    s_headers = register_student(db_client, email="samira@student.edu", name="Samira")

    lesson = _save_lesson(db_client, t_headers, "Math", "Integrals")
    db_client.post(
        "/api/v1/lessons/join",
        headers=s_headers,
        json={"access_code": lesson["access_code"]},
    )

    db_client.patch(
        f"/api/v1/lessons/{lesson['id']}/access",
        headers=t_headers,
        json={"is_access_enabled": False},
    )

    dash = db_client.get(
        "/api/v1/lessons/student/dashboard", headers=s_headers
    ).json()
    assert dash["lessons"][0]["is_access_enabled"] is False
    assert dash["lessons"][0]["content"] is None
