import json
from datetime import date, datetime, timedelta, timezone

from fastapi.testclient import TestClient

from tests.conftest import (
    register_student,
    register_teacher,
    sample_generated_content_json,
    sample_lesson_request,
)


def _create_lesson(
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


def _submit_quiz(
    client: TestClient,
    s_headers: dict[str, str],
    lesson_id: int,
    difficulty: str,
    correct_count: int,
) -> None:
    prefix = difficulty.capitalize()
    answers = []
    for idx in range(5):
        opt = (
            f"{prefix} Option B {idx + 1}"
            if idx < correct_count
            else f"{prefix} Option A {idx + 1}"
        )
        answers.append({"question_index": idx, "selected_answer": opt})

    res = client.post(
        "/api/v1/quizzes/submit",
        headers=s_headers,
        json={
            "lesson_id": lesson_id,
            "difficulty": difficulty,
            "answers": answers,
        },
    )
    assert res.status_code == 201


def test_empty_analytics_has_no_fake_numbers(db_client: TestClient) -> None:
    t_headers = register_teacher(db_client)
    res = db_client.get("/api/v1/analytics/teacher", headers=t_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["kpis"]["total_enrolled_students"] == 0
    assert body["kpis"]["total_quiz_attempts"] == 0
    assert body["kpis"]["average_class_score"] is None
    assert body["kpis"]["highest_score"] is None
    assert body["kpis"]["lowest_score"] is None
    assert body["kpis"]["assignment_completion_percentage"] is None
    assert body["students"] == []
    assert body["weak_topics"] == []


def test_analytics_computes_real_kpis_charts_students_and_weak_topics(
    db_client: TestClient,
) -> None:
    t_headers = register_teacher(db_client)
    aarav_headers = register_student(
        db_client, email="aarav@student.edu", name="Aarav"
    )
    diya_headers = register_student(
        db_client, email="diya@student.edu", name="Diya"
    )

    physics = _create_lesson(db_client, t_headers, "Physics", "Newton's Laws")
    biology = _create_lesson(db_client, t_headers, "Biology", "Cell Respiration")

    for headers, lesson in [
        (aarav_headers, physics),
        (diya_headers, physics),
        (aarav_headers, biology),
    ]:
        join = db_client.post(
            "/api/v1/lessons/join",
            headers=headers,
            json={"access_code": lesson["access_code"]},
        )
        assert join.status_code == 200

    db_client.patch(
        f"/api/v1/lessons/{physics['id']}/student-progress",
        headers=aarav_headers,
        json={"mark_all_completed": True},
    )

    _submit_quiz(db_client, aarav_headers, physics["id"], "easy", 5)
    _submit_quiz(db_client, aarav_headers, physics["id"], "hard", 4)
    _submit_quiz(db_client, diya_headers, physics["id"], "easy", 2)
    _submit_quiz(db_client, aarav_headers, biology["id"], "intermediate", 1)

    due = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()
    assignment = db_client.post(
        "/api/v1/assignments",
        headers=t_headers,
        json={
            "lesson_id": physics["id"],
            "title": "Force Essay",
            "instructions": "Explain inertia.",
            "max_marks": 20,
            "due_at": due,
        },
    ).json()

    sub = db_client.post(
        f"/api/v1/assignments/{assignment['id']}/submit",
        headers=aarav_headers,
        json={"submission_text": "Inertia is resistance to change in velocity."},
    ).json()
    db_client.patch(
        f"/api/v1/assignments/submissions/{sub['id']}/grade",
        headers=t_headers,
        json={"marks_awarded": 18, "feedback": "Well explained"},
    )

    res = db_client.get("/api/v1/analytics/teacher", headers=t_headers)
    assert res.status_code == 200
    data = res.json()

    kpis = data["kpis"]
    assert kpis["total_enrolled_students"] == 2
    assert kpis["total_quiz_attempts"] == 4
    assert kpis["average_class_score"] == 60.0
    assert kpis["highest_score"] == 100.0
    assert kpis["lowest_score"] == 20.0
    assert kpis["assignment_completion_percentage"] == 50.0

    diff_map = {d["difficulty"]: d for d in data["difficulty_performance"]}
    assert diff_map["easy"]["average_score"] == 70.0
    assert diff_map["intermediate"]["average_score"] == 20.0
    assert diff_map["hard"]["average_score"] == 80.0

    weak_topics = {w["topic_name"]: w for w in data["weak_topics"]}
    assert "Cell Respiration" in weak_topics
    assert (
        weak_topics["Cell Respiration"]["recommendation"]
        == "Needs More Explanation"
    )
    assert len(weak_topics["Cell Respiration"]["most_missed_questions"]) > 0
    assert "Newton's Laws" in weak_topics
    assert (
        weak_topics["Newton's Laws"]["recommendation"]
        == "Needs Additional Practice"
    )

    students = {s["student_identifier"]: s for s in data["students"]}
    aarav = students["aarav@student.edu"]
    assert aarav["joined_subjects"] == ["Biology", "Physics"]
    assert aarav["completed_lessons_count"] == 1
    assert aarav["easy_quiz_score"] == 100.0
    assert aarav["intermediate_quiz_score"] == 20.0
    assert aarav["hard_quiz_score"] == 80.0
    assert aarav["assignment_marks_awarded"] == 18
    assert aarav["assignment_marks_total"] == 20
    assert aarav["assignment_score_percentage"] == 90.0

    phys_only = db_client.get(
        "/api/v1/analytics/teacher",
        headers=t_headers,
        params={"subject": "Physics"},
    ).json()
    assert phys_only["kpis"]["total_quiz_attempts"] == 3
    assert phys_only["kpis"]["lowest_score"] == 40.0

    today = date.today().isoformat()
    today_res = db_client.get(
        "/api/v1/analytics/teacher",
        headers=t_headers,
        params={"date_from": today, "date_to": today},
    ).json()
    assert today_res["kpis"]["total_quiz_attempts"] == 4

    detail_res = db_client.get(
        "/api/v1/analytics/teacher/students/aarav@student.edu",
        headers=t_headers,
    )
    assert detail_res.status_code == 200
    detail = detail_res.json()
    assert detail["student"]["student_name"] == "Aarav"
    assert len(detail["quiz_attempts"]) == 3
    assert len(detail["lesson_progress"]) == 2
    assert len(detail["assignments"]) == 1

    missing_res = db_client.get(
        "/api/v1/analytics/teacher/students/unknown@student.edu",
        headers=t_headers,
    )
    assert missing_res.status_code == 404
