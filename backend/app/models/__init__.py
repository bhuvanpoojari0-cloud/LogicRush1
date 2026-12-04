"""SQLAlchemy ORM models for EduMate AI (all 12 domain entities)."""

from app.models.assessment import Assignment, AssignmentSubmission, QuizAttempt
from app.models.lesson import (
    DifficultyLevel,
    GeneratedLessonContentRecord,
    Lesson,
    LessonAccessCode,
    QuizQuestion,
    StudentEnrollment,
    Subject,
)
from app.models.user import Student, Teacher

__all__ = [
    "Assignment",
    "AssignmentSubmission",
    "DifficultyLevel",
    "GeneratedLessonContentRecord",
    "Lesson",
    "LessonAccessCode",
    "QuizAttempt",
    "QuizQuestion",
    "Student",
    "StudentEnrollment",
    "Subject",
    "Teacher",
]
