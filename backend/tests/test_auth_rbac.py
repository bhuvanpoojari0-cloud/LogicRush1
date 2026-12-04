import json

from fastapi.testclient import TestClient

from tests.conftest import (
    register_student,
    register_teacher,
    sample_generated_content_json,
    sample_lesson_request,
)


def test_teacher_and_student_registration_login_and_me(
    db_client: TestClient,
) -> None:
    t_headers = register_teacher(
        db_client, email="t1@school.edu", name="Prof. Anita"
    )
    me_t = db_client.get("/api/v1/auth/me", headers=t_headers)
    assert me_t.status_code == 200
    assert me_t.json()["role"] == "teacher"
    assert me_t.json()["full_name"] == "Prof. Anita"

    # Duplicate email blocked
    dup_t = db_client.post(
        "/api/v1/auth/teacher/register",
        json={
            "full_name": "Another",
            "email": "t1@school.edu",
            "password": "Password123!",
        },
    )
    assert dup_t.status_code == 409

    # Wrong password rejected
    bad_login = db_client.post(
        "/api/v1/auth/teacher/login",
        json={"email": "t1@school.edu", "password": "WrongPassword!"},
    )
    assert bad_login.status_code == 401

    # Valid login succeeds
    ok_login = db_client.post(
        "/api/v1/auth/teacher/login",
        json={"email": "t1@school.edu", "password": "StrongPass123!"},
    )
    assert ok_login.status_code == 200
    assert ok_login.json()["user"]["email"] == "t1@school.edu"

    # Student register & login
    s_headers = register_student(
        db_client, email="s1@student.edu", name="Rohan Das"
    )
    me_s = db_client.get("/api/v1/auth/me", headers=s_headers)
    assert me_s.status_code == 200
    assert me_s.json()["role"] == "student"


def test_unauthenticated_and_cross_role_rbac(db_client: TestClient) -> None:
    # Unauthenticated blocked
    assert db_client.get("/api/v1/lessons").status_code == 401
    assert db_client.get("/api/v1/lessons/student/dashboard").status_code == 401
    assert db_client.get("/api/v1/analytics/teacher").status_code == 401

    t_headers = register_teacher(db_client, email="t_rbac@school.edu")
    s_headers = register_student(db_client, email="s_rbac@student.edu")

    # Student cannot hit teacher endpoints
    assert db_client.get("/api/v1/lessons", headers=s_headers).status_code == 403
    assert db_client.get("/api/v1/subjects", headers=s_headers).status_code == 403
    assert (
        db_client.get("/api/v1/analytics/teacher", headers=s_headers).status_code
        == 403
    )

    # Teacher cannot hit student endpoints
    assert (
        db_client.get(
            "/api/v1/lessons/student/dashboard", headers=t_headers
        ).status_code
        == 403
    )
    assert (
        db_client.post(
            "/api/v1/lessons/join",
            headers=t_headers,
            json={"access_code": "ABCD1234"},
        ).status_code
        == 403
    )


def test_teacher_ownership_isolation_for_subjects_and_lessons(
    db_client: TestClient,
) -> None:
    teacher_a = register_teacher(db_client, email="ta@school.edu", name="Teacher A")
    teacher_b = register_teacher(db_client, email="tb@school.edu", name="Teacher B")

    lesson_a = db_client.post(
        "/api/v1/lessons",
        headers=teacher_a,
        json={
            "metadata": sample_lesson_request("Physics", "Wave Optics"),
            "content": json.loads(sample_generated_content_json()),
        },
    ).json()

    # Teacher B only sees their own lessons and subjects (empty)
    assert db_client.get("/api/v1/lessons", headers=teacher_b).json() == []
    assert db_client.get("/api/v1/subjects", headers=teacher_b).json() == []

    # Teacher B cannot regenerate code, toggle access, or inspect students of Teacher A
    assert (
        db_client.post(
            f"/api/v1/lessons/{lesson_a['id']}/access-code/regenerate",
            headers=teacher_b,
        ).status_code
        == 403
    )
    assert (
        db_client.patch(
            f"/api/v1/lessons/{lesson_a['id']}/access",
            headers=teacher_b,
            json={"is_access_enabled": False},
        ).status_code
        == 403
    )
    assert (
        db_client.get(
            f"/api/v1/lessons/{lesson_a['id']}/students",
            headers=teacher_b,
        ).status_code
        == 403
    )
