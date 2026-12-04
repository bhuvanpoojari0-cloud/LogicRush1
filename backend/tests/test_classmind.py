from fastapi.testclient import TestClient

from app.schemas.classmind import (
    CmLessonLevelContent,
    CmOptionsMap,
    CmQuestionDraft,
    CmWrongReasonsMap,
    LevelLiteral,
)
from tests.conftest import register_teacher


def _sample_questions(level: str, count: int = 3) -> list[CmQuestionDraft]:
    prefix = level.lower()[:3]
    return [
        CmQuestionDraft(
            id=f"{prefix}_q{i}",
            question_text=f"{level} question {i}?",
            options=CmOptionsMap(
                A=f"Wrong A{i}",
                B=f"Right B{i}",
                C=f"Wrong C{i}",
                D=f"Wrong D{i}",
            ),
            correct_option="B",
            correct_explanation=f"B{i} satisfies the core principle at {level} level.",
            wrong_reasons=CmWrongReasonsMap(
                A=f"A{i} ignores conservation.",
                B="",
                C=f"C{i} reverses the sign.",
                D=f"D{i} uses incorrect units.",
            ),
        )
        for i in range(1, count + 1)
    ]


def test_three_level_generation_student_level_flow_and_teacher_performance(
    db_client: TestClient,
    monkeypatch,
) -> None:
    teacher_headers = register_teacher(
        db_client, email="cm.teacher@eng.edu", name="Dr. Rao"
    )
    other_teacher_headers = register_teacher(
        db_client, email="other.teacher@eng.edu", name="Prof. Mehta"
    )

    def fake_three_levels(**kwargs):
        cnt = kwargs["question_count"]
        levels: dict[LevelLiteral, CmLessonLevelContent] = {
            lvl: CmLessonLevelContent(
                level=lvl,  # type: ignore[arg-type]
                explanation=f"## {lvl} Overview\n\n- Key point\n\nExample for {kwargs['student_group']}.",
                questions=_sample_questions(lvl, cnt),
            )
            for lvl in ("Beginner", "Intermediate", "Advanced")
        }
        return levels, "gemini-3.5-flash-lite"

    monkeypatch.setattr(
        "app.api.v1.classmind.generate_classmind_lesson_with_gemini",
        fake_three_levels,
    )

    # 1. Create Subject (Class 10 -> no semester; Engineering -> Sem 4)
    school_subj = db_client.post(
        "/api/v1/cm/subjects",
        headers=teacher_headers,
        json={"name": "Physics 10", "student_group": "Class 10"},
    )
    assert school_subj.status_code == 201, school_subj.text
    assert school_subj.json()["semester"] is None

    subj_res = db_client.post(
        "/api/v1/cm/subjects",
        headers=teacher_headers,
        json={
            "name": "Signals & Systems",
            "student_group": "Engineering",
            "engineering_branch": "ECE",
            "semester": "Sem 4",
        },
    )
    assert subj_res.status_code == 201, subj_res.text
    subj = subj_res.json()
    first_code = subj["join_code"]
    assert len(first_code) == 6 and first_code == first_code.upper()

    regen_res = db_client.post(
        f"/api/v1/cm/subjects/{subj['id']}/regenerate-code",
        headers=teacher_headers,
    )
    assert regen_res.status_code == 200
    subject_code = regen_res.json()["join_code"]
    assert subject_code != first_code

    # 2. Generate ALL THREE levels automatically (3 MCQs per level) & Publish
    gen_res = db_client.post(
        "/api/v1/cm/lessons/generate",
        headers=teacher_headers,
        json={
            "student_group": "Engineering",
            "semester": "Sem 4",
            "subject_id": subj["id"],
            "topic_name": "Fourier Transform",
            "question_count": 3,
        },
    )
    assert gen_res.status_code == 200, gen_res.text
    draft = gen_res.json()
    assert set(draft["levels"].keys()) == {"Beginner", "Intermediate", "Advanced"}
    assert len(draft["levels"]["Beginner"]["questions"]) == 3
    assert len(draft["levels"]["Advanced"]["questions"]) == 3

    pub_res = db_client.post(
        "/api/v1/cm/lessons",
        headers=teacher_headers,
        json={
            "student_group": draft["student_group"],
            "semester": draft["semester"],
            "subject_id": draft["subject_id"],
            "topic_name": draft["topic_name"],
            "levels": draft["levels"],
        },
    )
    assert pub_res.status_code == 201, pub_res.text
    lesson = pub_res.json()

    # 3. Student joins with Name + 6-char Code, then chooses Intermediate level
    bad_join = db_client.post(
        "/api/v1/cm/student/join-by-code",
        json={"student_name": "Kiran", "subject_code": "ZZZZZZ"},
    )
    assert bad_join.status_code == 404

    join_res = db_client.post(
        "/api/v1/cm/student/join-by-code",
        json={"student_name": "Kiran Patel", "subject_code": subject_code},
    )
    assert join_res.status_code == 200, join_res.text
    assert join_res.json()["subject"]["selected_level"] is None
    stu_headers = {"Authorization": f"Bearer {join_res.json()['student_token']}"}

    sel_res = db_client.patch(
        f"/api/v1/cm/student/subjects/{subj['id']}/level",
        headers=stu_headers,
        json={"level": "Intermediate"},
    )
    assert sel_res.status_code == 200
    assert sel_res.json()["selected_level"] == "Intermediate"

    # 4. Student opens lesson at Intermediate level (answer keys stripped, quiz locked before read)
    detail_res = db_client.get(
        f"/api/v1/cm/student/lessons/{lesson['id']}", headers=stu_headers
    )
    assert detail_res.status_code == 200
    assert detail_res.json()["level"] == "Intermediate"
    assert "correct_option" not in detail_res.text
    assert "correct_explanation" not in detail_res.text
    questions = detail_res.json()["questions"]

    assert (
        db_client.post(
            f"/api/v1/cm/student/lessons/{lesson['id']}/check-answer",
            headers=stu_headers,
            json={"question_id": questions[0]["id"], "selected_option": "A"},
        ).status_code
        == 403
    )

    assert (
        db_client.post(
            f"/api/v1/cm/student/lessons/{lesson['id']}/mark-read",
            headers=stu_headers,
        ).status_code
        == 200
    )

    fb = db_client.post(
        f"/api/v1/cm/student/lessons/{lesson['id']}/check-answer",
        headers=stu_headers,
        json={"question_id": questions[0]["id"], "selected_option": "A"},
    ).json()
    assert fb["is_correct"] is False
    assert fb["correct_option"] == "B"
    assert "conservation" in fb["wrong_reason"]

    # 5. Submit Intermediate attempt (1/3 = 33% -> Weak), then switch level to Advanced & pass (3/3 = 100% -> Strong)
    sub1 = db_client.post(
        f"/api/v1/cm/student/lessons/{lesson['id']}/submit",
        headers=stu_headers,
        json={
            "answers": [
                {"question_id": questions[0]["id"], "selected_option": "A"},
                {"question_id": questions[1]["id"], "selected_option": "C"},
                {"question_id": questions[2]["id"], "selected_option": "B"},
            ]
        },
    )
    assert sub1.status_code == 201, sub1.text
    assert sub1.json()["level"] == "Intermediate"
    assert sub1.json()["ability_level"] == "Weak"

    # Try another level (Advanced)
    assert (
        db_client.post(
            f"/api/v1/cm/student/lessons/{lesson['id']}/mark-read?level=Advanced",
            headers=stu_headers,
        ).status_code
        == 200
    )
    adv_qs = db_client.get(
        f"/api/v1/cm/student/lessons/{lesson['id']}?level=Advanced",
        headers=stu_headers,
    ).json()["questions"]
    sub2 = db_client.post(
        f"/api/v1/cm/student/lessons/{lesson['id']}/submit",
        headers=stu_headers,
        json={
            "level": "Advanced",
            "answers": [
                {"question_id": q["id"], "selected_option": "B"} for q in adv_qs
            ],
        },
    )
    assert sub2.status_code == 201, sub2.text
    assert sub2.json()["level"] == "Advanced"
    assert sub2.json()["percentage"] == 100
    assert sub2.json()["ability_level"] == "Strong"

    # 6. Teacher Student Performance filtered by subject, lesson, and level + per-level averages
    perf = db_client.get(
        f"/api/v1/cm/performance?subject_id={subj['id']}&lesson_id={lesson['id']}",
        headers=teacher_headers,
    ).json()
    assert perf["total_attempts"] == 2
    by_lvl = perf["lesson_analytics"][0]["average_score_by_level"]
    assert by_lvl["Intermediate"] == 33.0
    assert by_lvl["Advanced"] == 100.0
    assert by_lvl["Beginner"] is None

    adv_only = db_client.get(
        f"/api/v1/cm/performance?subject_id={subj['id']}&level=Advanced",
        headers=teacher_headers,
    ).json()
    assert adv_only["total_attempts"] == 1
    assert adv_only["rows"][0]["level"] == "Advanced"

    # Other teacher isolation
    assert (
        db_client.get(
            "/api/v1/cm/performance", headers=other_teacher_headers
        ).json()["total_attempts"]
        == 0
    )
