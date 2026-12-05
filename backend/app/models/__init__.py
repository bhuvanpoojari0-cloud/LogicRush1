"""SQLAlchemy ORM models for EduMate AI (all 12 domain entities)."""

from app.models.assessment import Assignment, AssignmentSubmission, QuizAttempt
from app.models.chat import ChatHistoryRecord
from app.models.lesson import (
    DifficultyLevel,
    GeneratedLessonContentRecord,
    Lesson,
    LessonAccessCode,
    QuizQuestion,
    StudentEnrollment,
    Subject,
)
from app.models.classmind import (
    CmAttempt,
    CmEnrollment,
    CmLesson,
    CmLessonLevel,
    CmLessonProgress,
    CmQuestion,
    CmStudent,
    CmSubject,
)
from app.models.studio import StudioLessonRecord, StudioResultRecord
from app.models.user import Student, Teacher

__all__ = [
    "Assignment",
    "AssignmentSubmission",
    "ChatHistoryRecord",
    "CmAttempt",
    "CmEnrollment",
    "CmLesson",
    "CmLessonLevel",
    "CmLessonProgress",
    "CmQuestion",
    "CmStudent",
    "CmSubject",
    "DifficultyLevel",
    "GeneratedLessonContentRecord",
    "Lesson",
    "LessonAccessCode",
    "QuizAttempt",
    "QuizQuestion",
    "Student",
    "StudentEnrollment",
    "StudioLessonRecord",
    "StudioResultRecord",
    "Subject",
    "Teacher",
]
