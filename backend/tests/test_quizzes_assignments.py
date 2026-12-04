import json
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from tests.conftest import (
    register_student,
    register_teacher,
    sample_generated_content_json,
    sample_lesson_request,
)


def _setup_lesson_and_student(
    client: TestClient,
) -> tuple[dict, dict[str, str], dict[str, str]]:
    t_headers = register_teacher(client)
    s_headers = register_student(
        client, email="neha@student.edu", name="Neha Verma"
    )
    lesson = client.post(
        "/api/v1/lessons",
        headers=t_headers,
        json={
            "metadata": sample_lesson_request(),
            "content": json.loads(sample_generated_content_json()),
        },
    ).json()

    join_res = client.post(
        "/api/v1/lessons/join",
        headers=s_headers,
        json={"access_code": lesson["access_code"]},
    )
    assert join_res.status_code == 200
    return lesson, t_headers, s_headers


def test_student_cannot_see_quiz_answers_before_submit(
    db_client: TestClient,
) -> None:
    lesson, _, s_headers = _setup_lesson_and_student(db_client)

    res = db_client.get(
        f"/api/v1/quizzes/lesson/{lesson['id']}",
        headers=s_headers,
        params={"difficulty": "intermediate"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["total_questions"] == 5
    for q in body["questions"]:
        assert len(q["options"]) == 4
        assert "correct_answer" not in q
        assert "explanation" not in q


def test_quiz_grading_computed_on_backend_and_ignores_client_score(
    db_client: TestClient,
) -> None:
    lesson, t_headers, s_headers = _setup_lesson_and_student(db_client)

    answers = []
    for idx in range(5):
        choice = (
            f"Easy Option B {idx + 1}" if idx < 3 else f"Easy Option A {idx + 1}"
        )
        answers.append({"question_index": idx, "selected_answer": choice})

    submit_res = db_client.post(
        "/api/v1/quizzes/submit",
        headers=s_headers,
        json={
            "lesson_id": lesson["id"],
            "difficulty": "easy",
            "score": 999,
            "answers": answers,
        },
    )
    assert submit_res.status_code == 201
    result = submit_res.json()
    assert result["score"] == 3
    assert result["total_questions"] == 5
    assert result["percentage"] == 60
    assert result["results"][0]["is_correct"] is True
    assert result["results"][3]["is_correct"] is False
    assert result["results"][3]["correct_answer"] == "Easy Option B 4"
    assert "Explanation for Easy" in result["results"][3]["explanation"]

    attempts = db_client.get(
        "/api/v1/quizzes/student/attempts",
        headers=s_headers,
        params={"lesson_id": lesson["id"]},
    ).json()
    assert len(attempts) == 1
    assert attempts[0]["score"] == 3

    teacher_quizzes = db_client.get(
        "/api/v1/quizzes/teacher", headers=t_headers
    ).json()
    assert teacher_quizzes[0]["attempts_count"] == 1


def test_unenrolled_student_cannot_access_quiz(db_client: TestClient) -> None:
    lesson, _, _ = _setup_lesson_and_student(db_client)
    stranger_headers = register_student(
        db_client, email="stranger@student.edu", name="Stranger"
    )
    res = db_client.get(
        f"/api/v1/quizzes/lesson/{lesson['id']}",
        headers=stranger_headers,
        params={"difficulty": "easy"},
    )
    assert res.status_code == 403


def test_teacher_assignments_student_submission_and_grading(
    db_client: TestClient,
) -> None:
    lesson, t_headers, s_headers = _setup_lesson_and_student(db_client)
    due_at = (datetime.now(timezone.utc) + timedelta(days=5)).isoformat()

    create_res = db_client.post(
        "/api/v1/assignments",
        headers=t_headers,
        json={
            "lesson_id": lesson["id"],
            "title": "Free-Body Diagram Lab",
            "instructions": "Explain all forces acting on a sliding block.",
            "max_marks": 25,
            "due_at": due_at,
        },
    )
    assert create_res.status_code == 201
    assignment = create_res.json()
    assert assignment["max_marks"] == 25

    student_list = db_client.get(
        "/api/v1/assignments/student", headers=s_headers
    ).json()
    assert len(student_list) == 1
    assert student_list[0]["submission"] is None

    sub_res = db_client.post(
        f"/api/v1/assignments/{assignment['id']}/submit",
        headers=s_headers,
        json={
            "submission_text": "Gravity pulls down, normal force pushes up, friction opposes motion."
        },
    )
    assert sub_res.status_code == 201
    submission = sub_res.json()
    assert submission["marks_awarded"] is None

    subs = db_client.get(
        f"/api/v1/assignments/{assignment['id']}/submissions",
        headers=t_headers,
    ).json()
    assert len(subs) == 1

    bad_grade = db_client.patch(
        f"/api/v1/assignments/submissions/{submission['id']}/grade",
        headers=t_headers,
        json={"marks_awarded": 30, "feedback": "Too high"},
    )
    assert bad_grade.status_code == 422

    grade_res = db_client.patch(
        f"/api/v1/assignments/submissions/{submission['id']}/grade",
        headers=t_headers,
        json={"marks_awarded": 23, "feedback": "Clear explanation of forces."},
    )
    assert grade_res.status_code == 200
    graded = grade_res.json()
    assert graded["marks_awarded"] == 23
    assert graded["feedback"] == "Clear explanation of forces."
