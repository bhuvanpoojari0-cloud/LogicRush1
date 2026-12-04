from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.schemas.lesson import DifficultyLevelContent, StudentMCQPrompt

DifficultyLiteral = Literal["easy", "intermediate", "hard"]


def _require_text(value: str, field_name: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{field_name} must not be empty.")
    return cleaned


class QuizQuestionPayload(BaseModel):
    """Single sanitized quiz question returned to a student before submission."""

    question_index: int
    question: str
    options: list[str]


class StudentQuizLoadResponse(BaseModel):
    """Sanitized quiz payload returned to an enrolled student."""

    lesson_id: int
    topic_name: str
    subject: str
    difficulty: DifficultyLiteral
    total_questions: int
    questions: list[QuizQuestionPayload]


class QuizAnswerSubmission(BaseModel):
    """Single answer submitted by a student."""

    question_index: int = Field(..., ge=0)
    selected_answer: str = Field(..., min_length=1)

    @field_validator("selected_answer")
    @classmethod
    def validate_selected_answer(cls, value: str) -> str:
        return _require_text(value, "selected_answer")


class QuizSubmitRequest(BaseModel):
    """Authenticated student quiz submission payload (backend computes score independently)."""

    lesson_id: int = Field(..., gt=0)
    difficulty: DifficultyLiteral
    answers: list[QuizAnswerSubmission] = Field(..., min_length=1)


class QuizQuestionResult(BaseModel):
    """Graded feedback for one quiz question returned only after submission."""

    question_index: int
    question: str
    options: list[str]
    selected_answer: str | None
    correct_answer: str
    is_correct: bool
    explanation: str


class QuizAttemptResponse(BaseModel):
    """Persisted, backend-graded quiz attempt."""

    id: int
    lesson_id: int
    topic_name: str
    subject: str
    difficulty: DifficultyLiteral
    student_id: int
    student_name: str
    student_identifier: str
    score: int
    total_questions: int
    percentage: int
    results: list[QuizQuestionResult]
    submitted_at: datetime


class TeacherQuizSummary(BaseModel):
    """Teacher view of all generated difficulty quizzes for a saved lesson."""

    lesson_id: int
    topic_name: str
    subject: str
    grade_or_semester: str
    easy: DifficultyLevelContent
    intermediate: DifficultyLevelContent
    hard: DifficultyLevelContent
    attempts_count: int


class AssignmentCreateRequest(BaseModel):
    """Teacher request to create a written assignment for a saved lesson."""

    lesson_id: int = Field(..., gt=0)
    title: str = Field(..., min_length=1, max_length=200)
    instructions: str = Field(..., min_length=1)
    max_marks: int = Field(..., gt=0, le=1000)
    due_at: datetime

    @field_validator("title", "instructions")
    @classmethod
    def validate_text_fields(cls, value: str, info) -> str:
        return _require_text(value, info.field_name)


class AssignmentResponse(BaseModel):
    """Teacher-facing assignment summary."""

    id: int
    lesson_id: int
    lesson_topic: str
    subject: str
    title: str
    instructions: str
    max_marks: int
    due_at: datetime
    submissions_count: int
    graded_count: int
    created_at: datetime


class StudentAssignmentSubmissionRequest(BaseModel):
    """Authenticated student submission payload for a written assignment."""

    submission_text: str = Field(..., min_length=1)

    @field_validator("submission_text")
    @classmethod
    def validate_fields(cls, value: str, info) -> str:
        return _require_text(value, info.field_name)


class AssignmentSubmissionResponse(BaseModel):
    """Written assignment submission record with optional teacher grade."""

    id: int
    assignment_id: int
    student_id: int
    student_name: str
    student_identifier: str
    submission_text: str
    marks_awarded: int | None
    max_marks: int
    feedback: str | None
    submitted_at: datetime
    graded_at: datetime | None


class GradeSubmissionRequest(BaseModel):
    """Teacher grading request for a student's written assignment."""

    marks_awarded: int = Field(..., ge=0)
    feedback: str | None = Field(default=None, max_length=2000)


class StudentAssignmentItem(BaseModel):
    """Assignment visible to an enrolled student with their submission status."""

    id: int
    lesson_id: int
    lesson_topic: str
    subject: str
    title: str
    instructions: str
    max_marks: int
    due_at: datetime
    submission: AssignmentSubmissionResponse | None


__all__ = [
    "AssignmentCreateRequest",
    "AssignmentResponse",
    "AssignmentSubmissionResponse",
    "DifficultyLiteral",
    "GradeSubmissionRequest",
    "QuizAnswerSubmission",
    "QuizAttemptResponse",
    "QuizQuestionPayload",
    "QuizQuestionResult",
    "QuizSubmitRequest",
    "StudentAssignmentItem",
    "StudentAssignmentSubmissionRequest",
    "StudentMCQPrompt",
    "StudentQuizLoadResponse",
    "TeacherQuizSummary",
]
