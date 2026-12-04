from collections.abc import Generator
import json

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # noqa: F401 - register all 12 ORM models
from app.api.deps import get_db, get_optional_db
from app.db.base import Base
from app.main import app


@pytest.fixture()
def db_client() -> Generator[TestClient, None, None]:
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=engine,
    )
    Base.metadata.create_all(bind=engine)

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_optional_db] = override_get_db
    try:
        with TestClient(app) as client:
            yield client
    finally:
        app.dependency_overrides.clear()
        Base.metadata.drop_all(bind=engine)


def register_teacher(
    client: TestClient,
    *,
    email: str = "teacher@edumate.edu",
    name: str = "Prof. Sharma",
    password: str = "StrongPass123!",
    department: str = "Science",
) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/teacher/register",
        json={
            "full_name": name,
            "email": email,
            "password": password,
            "department": department,
        },
    )
    assert res.status_code == 201, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def register_student(
    client: TestClient,
    *,
    email: str = "student@edumate.edu",
    name: str = "Aarav Mehta",
    password: str = "StudentPass123!",
    roll_number: str = "STU-101",
) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/student/register",
        json={
            "full_name": name,
            "email": email,
            "password": password,
            "roll_number": roll_number,
        },
    )
    assert res.status_code == 201, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def sample_lesson_request(
    subject: str = "Physics",
    topic_name: str = "Newton's Laws of Motion",
) -> dict:
    return {
        "grade_or_semester": "Grade 10",
        "subject": subject,
        "topic_name": topic_name,
        "subtopics": ["Inertia", "Force and Acceleration", "Action-Reaction"],
        "learning_objectives": [
            "State and apply all three laws of motion.",
            "Solve F = ma problems with free-body diagrams.",
        ],
    }


def _make_mcqs(prefix: str) -> list[dict]:
    return [
        {
            "question": f"{prefix} Question {idx + 1}?",
            "options": [
                f"{prefix} Option A {idx + 1}",
                f"{prefix} Option B {idx + 1}",
                f"{prefix} Option C {idx + 1}",
                f"{prefix} Option D {idx + 1}",
            ],
            "correct_answer": f"{prefix} Option B {idx + 1}",
            "explanation": f"Explanation for {prefix} question {idx + 1}.",
        }
        for idx in range(5)
    ]


def sample_generated_content_json() -> str:
    payload = {
        "simple_summary": "Newton's laws describe how forces affect motion.",
        "detailed_explanation": "Detailed explanation of inertia, F=ma, and action-reaction pairs.",
        "important_definitions": [
            {"term": "Inertia", "definition": "Resistance to changes in motion."}
        ],
        "key_points": ["Net force causes acceleration."],
        "real_world_examples": [
            {
                "title": "Seatbelts in a braking car",
                "description": "Passengers continue moving forward due to inertia.",
            }
        ],
        "learning_objectives": ["Apply Newton's second law quantitatively."],
        "assessment_questions": [
            {
                "question": "Why does a heavy truck take longer to stop?",
                "expected_answer": "Greater mass requires greater net force for the same deceleration.",
            }
        ],
        "easy": {
            "explanation": "Simple overview of push and pull forces.",
            "questions": ["What is inertia?"],
            "mcqs": _make_mcqs("Easy"),
        },
        "intermediate": {
            "explanation": "Connecting net force, mass, and acceleration.",
            "questions": ["Calculate acceleration for a 4 kg object under 12 N."],
            "mcqs": _make_mcqs("Intermediate"),
        },
        "hard": {
            "explanation": "Multi-body systems and tension analysis.",
            "questions": ["Analyze coupled blocks on an inclined plane."],
            "mcqs": _make_mcqs("Hard"),
        },
    }
    return json.dumps(payload)
