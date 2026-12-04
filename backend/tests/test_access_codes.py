import json

from fastapi.testclient import TestClient

from tests.conftest import (
    register_student,
    register_teacher,
    sample_generated_content_json,
    sample_lesson_request,
)


def _save_payload(topic_suffix: str = "") -> dict:
    meta = sample_lesson_request()
    if topic_suffix:
        meta["topic_name"] = f"{meta['topic_name']} {topic_suffix}"
    return {
        "metadata": meta,
        "content": json.loads(sample_generated_content_json()),
    }


def test_save_lessons_generates_unique_access_codes(db_client: TestClient) -> None:
    t_headers = register_teacher(db_client)
    res1 = db_client.post(
        "/api/v1/lessons", headers=t_headers, json=_save_payload("Part 1")
    )
    res2 = db_client.post(
        "/api/v1/lessons", headers=t_headers, json=_save_payload("Part 2")
    )

    assert res1.status_code == 201
    assert res2.status_code == 201

    lesson1 = res1.json()
    lesson2 = res2.json()

    assert len(lesson1["access_code"]) == 8
    assert len(lesson2["access_code"]) == 8
    assert lesson1["access_code"] != lesson2["access_code"]
    assert lesson1["is_access_enabled"] is True
    assert lesson1["joined_students_count"] == 0


def test_student_join_and_teacher_student_list(db_client: TestClient) -> None:
    t_headers = register_teacher(db_client)
    s_headers = register_student(
        db_client, email="aarav.mehta@student.edu", name="Aarav Mehta"
    )

    saved = db_client.post(
        "/api/v1/lessons", headers=t_headers, json=_save_payload()
    ).json()
    code = saved["access_code"]
    formatted_code = f"{code[:4].lower()}-{code[4:].lower()}"

    join_res = db_client.post(
        "/api/v1/lessons/join",
        headers=s_headers,
        json={"access_code": formatted_code},
    )
    assert join_res.status_code == 200
    joined = join_res.json()
    assert joined["lesson_id"] == saved["id"]
    assert joined["topic_name"] == saved["topic_name"]
    assert len(joined["content"]["easy"]["mcqs"]) == 5
    assert "correct_answer" not in joined["content"]["easy"]["mcqs"][0]
    assert "explanation" not in joined["content"]["easy"]["mcqs"][0]

    # Re-joining does not duplicate enrollment
    join_again = db_client.post(
        "/api/v1/lessons/join",
        headers=s_headers,
        json={"access_code": code},
    )
    assert join_again.status_code == 200

    students_res = db_client.get(
        f"/api/v1/lessons/{saved['id']}/students", headers=t_headers
    )
    assert students_res.status_code == 200
    students_body = students_res.json()
    assert len(students_body["students"]) == 1
    assert students_body["students"][0]["student_name"] == "Aarav Mehta"
    assert (
        students_body["students"][0]["student_identifier"]
        == "aarav.mehta@student.edu"
    )

    list_res = db_client.get("/api/v1/lessons", headers=t_headers)
    assert list_res.status_code == 200
    assert list_res.json()[0]["joined_students_count"] == 1


def test_disable_enable_and_regenerate_access_code(
    db_client: TestClient,
) -> None:
    t_headers = register_teacher(db_client)
    s_headers = register_student(db_client, email="maya@student.edu", name="Maya Lin")

    saved = db_client.post(
        "/api/v1/lessons", headers=t_headers, json=_save_payload()
    ).json()
    lesson_id = saved["id"]
    original_code = saved["access_code"]

    disable_res = db_client.patch(
        f"/api/v1/lessons/{lesson_id}/access",
        headers=t_headers,
        json={"is_access_enabled": False},
    )
    assert disable_res.status_code == 200
    assert disable_res.json()["is_access_enabled"] is False

    blocked_res = db_client.post(
        "/api/v1/lessons/join",
        headers=s_headers,
        json={"access_code": original_code},
    )
    assert blocked_res.status_code == 403

    enable_res = db_client.patch(
        f"/api/v1/lessons/{lesson_id}/access",
        headers=t_headers,
        json={"is_access_enabled": True},
    )
    assert enable_res.status_code == 200
    assert enable_res.json()["is_access_enabled"] is True

    regen_res = db_client.post(
        f"/api/v1/lessons/{lesson_id}/access-code/regenerate",
        headers=t_headers,
    )
    assert regen_res.status_code == 200
    new_code = regen_res.json()["access_code"]
    assert new_code != original_code

    old_attempt = db_client.post(
        "/api/v1/lessons/join",
        headers=s_headers,
        json={"access_code": original_code},
    )
    assert old_attempt.status_code == 403

    new_attempt = db_client.post(
        "/api/v1/lessons/join",
        headers=s_headers,
        json={"access_code": new_code},
    )
    assert new_attempt.status_code == 200


def test_invalid_code_rejected(db_client: TestClient) -> None:
    s_headers = register_student(db_client)
    res = db_client.post(
        "/api/v1/lessons/join",
        headers=s_headers,
        json={"access_code": "ZZZZ9999"},
    )
    assert res.status_code == 403
