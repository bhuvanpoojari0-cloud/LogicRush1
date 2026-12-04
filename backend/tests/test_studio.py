import json

from fastapi.testclient import TestClient

from app.services.ai_service import StudioLessonAIOutput
from tests.conftest import register_student, register_teacher


def _sample_studio_quiz() -> list[dict]:
    return [
        {
            "id": f"q{i}",
            "question": f"Sample question {i}?",
            "options": [
                f"Option A{i}",
                f"Option B{i}",
                f"Option C{i}",
                f"Option D{i}",
            ],
            "correct_answer": f"Option B{i}",
        }
        for i in range(1, 6)
    ]


def test_studio_lesson_generation_code_student_join_and_single_submission(
    db_client: TestClient,
    monkeypatch,
) -> None:
    teacher_headers = register_teacher(
        db_client, email="studio.teacher@school.edu", name="Prof. Kavita"
    )
    student_headers = register_student(
        db_client, email="studio.student@student.edu", name="Aarav Verma"
    )

    firestore_lessons: dict[str, dict] = {}
    firestore_results: dict[str, dict] = {}

    monkeypatch.setattr(
        "app.api.v1.studio.save_studio_lesson",
        lambda lesson_doc, settings=None, id_token=None: firestore_lessons.__setitem__(
            lesson_doc["id"], lesson_doc
        )
        or lesson_doc,
    )
    monkeypatch.setattr(
        "app.api.v1.studio.list_studio_lessons_for_teacher",
        lambda tid, settings=None, id_token=None: [
            v for v in firestore_lessons.values() if v["teacherId"] == tid
        ],
    )
    monkeypatch.setattr(
        "app.api.v1.studio.get_studio_lesson_by_code",
        lambda code, settings=None, id_token=None: next(
            (v for v in firestore_lessons.values() if v["code"] == code), None
        ),
    )
    monkeypatch.setattr(
        "app.api.v1.studio.save_studio_result",
        lambda result_doc, settings=None, id_token=None: firestore_results.__setitem__(
            result_doc["id"], result_doc
        )
        or result_doc,
    )
    monkeypatch.setattr(
        "app.api.v1.studio.list_studio_results_for_teacher",
        lambda tid, lesson_id=None, settings=None, id_token=None: [
            v
            for v in firestore_results.values()
            if v["teacherId"] == tid
            and (lesson_id is None or v["lessonId"] == lesson_id)
        ],
    )
    monkeypatch.setattr(
        "app.api.v1.studio.generate_studio_lesson_with_gemini",
        lambda **kwargs: (
            StudioLessonAIOutput(
                explanation="Clear single-version explanation of cell division.",
                quiz=_sample_studio_quiz(),
            ),
            "gemini-3.5-flash-lite",
        ),
    )

    # 1. Student cannot generate lessons
    forbidden_gen = db_client.post(
        "/api/v1/studio/generate",
        headers=student_headers,
        json={"topic": "Cell Division"},
    )
    assert forbidden_gen.status_code == 403

    # 2. Teacher generates single-version explanation + 4-option MCQs
    gen_res = db_client.post(
        "/api/v1/studio/generate",
        headers=teacher_headers,
        json={"topic": "Cell Division"},
    )
    assert gen_res.status_code == 200, gen_res.text
    gen_body = gen_res.json()
    assert gen_body["topic"] == "Cell Division"
    assert "Clear single-version" in gen_body["explanation"]
    assert len(gen_body["quiz"]) == 5
    assert gen_body["quiz"][0]["correct_answer"] == "Option B1"

    # 3. Teacher saves lesson and receives a unique 6-char code
    save_res = db_client.post(
        "/api/v1/studio/lessons",
        headers=teacher_headers,
        json={
            "topic": gen_body["topic"],
            "explanation": gen_body["explanation"],
            "quiz": gen_body["quiz"],
        },
    )
    assert save_res.status_code == 201, save_res.text
    saved = save_res.json()
    assert len(saved["code"]) == 6
    assert saved["code"].isalnum()
    assert saved["id"] in firestore_lessons

    # 4. Invalid lesson code gives clear 404
    bad_join = db_client.post(
        "/api/v1/studio/lessons/join",
        headers=student_headers,
        json={"code": "ZZZZZZ"},
    )
    assert bad_join.status_code == 404

    # 5. Valid lesson code opens lesson WITHOUT correct answers
    good_join = db_client.post(
        "/api/v1/studio/lessons/join",
        headers=student_headers,
        json={"code": saved["code"]},
    )
    assert good_join.status_code == 200, good_join.text
    assert "correct_answer" not in good_join.text
    student_view = good_join.json()
    assert len(student_view["quiz"]) == 5
    assert len(student_view["quiz"][0]["options"]) == 4

    # 6. Submit quiz answers: score computed on backend (3/5 correct)
    answers = {
        "q1": "Option B1",
        "q2": "Option B2",
        "q3": "Option B3",
        "q4": "Option A4",
        "q5": "Option C5",
    }
    submit_res = db_client.post(
        f"/api/v1/studio/lessons/{saved['id']}/submit",
        headers=student_headers,
        json={"answers": answers},
    )
    assert submit_res.status_code == 201, submit_res.text
    result_body = submit_res.json()
    assert result_body["score"] == 3
    assert result_body["total"] == 5
    assert result_body["percentage"] == 60
    assert result_body["studentName"] == "Aarav Verma"
    assert len(firestore_results) == 1

    # 7. Duplicate submission rejected (one submission per student per lesson)
    dup_submit = db_client.post(
        f"/api/v1/studio/lessons/{saved['id']}/submit",
        headers=student_headers,
        json={"answers": answers},
    )
    assert dup_submit.status_code == 409

    # 8. Teacher Student Performance view shows class average and lesson filter
    perf_res = db_client.get(
        f"/api/v1/studio/results?lesson_id={saved['id']}",
        headers=teacher_headers,
    )
    assert perf_res.status_code == 200, perf_res.text
    perf = perf_res.json()
    assert perf["classAverage"] == 60.0
    assert perf["totalSubmissions"] == 1
    assert perf["results"][0]["studentName"] == "Aarav Verma"
    assert json.loads(json.dumps(perf["results"][0]))["percentage"] == 60
