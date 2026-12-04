from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class CmSubject(Base):
    """Teacher-owned subject with student group, optional semester, and 6-char join code."""

    __tablename__ = "cm_subjects"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    teacher_id: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    teacher_name: Mapped[str] = mapped_column(String(120), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    student_group: Mapped[str] = mapped_column(
        String(32), default="Engineering", nullable=False
    )
    engineering_branch: Mapped[str | None] = mapped_column(String(120), nullable=True)
    semester: Mapped[str | None] = mapped_column(String(32), nullable=True)
    join_code: Mapped[str] = mapped_column(
        String(6), unique=True, index=True, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    lessons: Mapped[list["CmLesson"]] = relationship(
        back_populates="subject", cascade="all, delete-orphan"
    )
    enrollments: Mapped[list["CmEnrollment"]] = relationship(
        back_populates="subject", cascade="all, delete-orphan"
    )


class CmLesson(Base):
    """Single-topic lesson belonging to a teacher's subject with 3 difficulty levels."""

    __tablename__ = "cm_lessons"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    subject_id: Mapped[str] = mapped_column(
        ForeignKey("cm_subjects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    teacher_id: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    student_group: Mapped[str] = mapped_column(
        String(32), default="Engineering", nullable=False
    )
    semester: Mapped[str | None] = mapped_column(String(32), nullable=True)
    topic_name: Mapped[str] = mapped_column(String(200), nullable=False)
    difficulty: Mapped[str] = mapped_column(
        String(32), default="Beginner", nullable=False
    )
    explanation: Mapped[str] = mapped_column(Text, default="", nullable=False)
    is_published: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    subject: Mapped[CmSubject] = relationship(back_populates="lessons")
    levels: Mapped[list["CmLessonLevel"]] = relationship(
        back_populates="lesson", cascade="all, delete-orphan"
    )
    questions: Mapped[list["CmQuestion"]] = relationship(
        back_populates="lesson",
        cascade="all, delete-orphan",
        order_by="CmQuestion.order_index",
    )


class CmLessonLevel(Base):
    """Stores Beginner, Intermediate, or Advanced explanation & MCQs for a lesson."""

    __tablename__ = "cm_lesson_levels"
    __table_args__ = (
        UniqueConstraint("lesson_id", "level", name="uq_cm_lesson_level"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    lesson_id: Mapped[str] = mapped_column(
        ForeignKey("cm_lessons.id", ondelete="CASCADE"), index=True, nullable=False
    )
    level: Mapped[str] = mapped_column(String(32), nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)

    lesson: Mapped[CmLesson] = relationship(back_populates="levels")
    questions: Mapped[list["CmQuestion"]] = relationship(
        back_populates="lesson_level",
        cascade="all, delete-orphan",
        order_by="CmQuestion.order_index",
    )


class CmQuestion(Base):
    """MCQ with 4 options (A-D), correct answer rationale, and per-wrong-option reasons."""

    __tablename__ = "cm_questions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    lesson_id: Mapped[str] = mapped_column(
        ForeignKey("cm_lessons.id", ondelete="CASCADE"), index=True, nullable=False
    )
    lesson_level_id: Mapped[str | None] = mapped_column(
        ForeignKey("cm_lesson_levels.id", ondelete="CASCADE"),
        index=True,
        nullable=True,
    )
    order_index: Mapped[int] = mapped_column(Integer, nullable=False)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    options: Mapped[dict] = mapped_column(JSON, nullable=False)
    correct_option: Mapped[str] = mapped_column(String(4), nullable=False)
    correct_explanation: Mapped[str] = mapped_column(Text, nullable=False)
    wrong_reasons: Mapped[dict] = mapped_column(JSON, nullable=False)

    lesson: Mapped[CmLesson] = relationship(back_populates="questions")
    lesson_level: Mapped[CmLessonLevel | None] = relationship(
        back_populates="questions"
    )


class CmStudent(Base):
    """Student accessing lessons via Name + 6-char subject code (or existing student account)."""

    __tablename__ = "cm_students"

    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str | None] = mapped_column(String(160), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )


class CmEnrollment(Base):
    """Tracks joined subjects and chosen learning level per student."""

    __tablename__ = "cm_enrollments"
    __table_args__ = (
        UniqueConstraint("student_id", "subject_id", name="uq_cm_student_subject"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    student_id: Mapped[str] = mapped_column(
        ForeignKey("cm_students.id", ondelete="CASCADE"), index=True, nullable=False
    )
    subject_id: Mapped[str] = mapped_column(
        ForeignKey("cm_subjects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    selected_level: Mapped[str | None] = mapped_column(String(32), nullable=True)
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    subject: Mapped[CmSubject] = relationship(back_populates="enrollments")


class CmLessonProgress(Base):
    """Tracks read status per student, lesson, and level."""

    __tablename__ = "cm_lesson_progress"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    student_id: Mapped[str] = mapped_column(
        ForeignKey("cm_students.id", ondelete="CASCADE"), index=True, nullable=False
    )
    lesson_id: Mapped[str] = mapped_column(
        ForeignKey("cm_lessons.id", ondelete="CASCADE"), index=True, nullable=False
    )
    level: Mapped[str] = mapped_column(String(32), default="Beginner", nullable=False)
    has_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    read_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class CmAttempt(Base):
    """Stores student quiz attempts, chosen level, scores, ability level, and answers."""

    __tablename__ = "cm_attempts"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    subject_id: Mapped[str] = mapped_column(
        ForeignKey("cm_subjects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    lesson_id: Mapped[str] = mapped_column(
        ForeignKey("cm_lessons.id", ondelete="CASCADE"), index=True, nullable=False
    )
    teacher_id: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    student_id: Mapped[str] = mapped_column(
        ForeignKey("cm_students.id", ondelete="CASCADE"), index=True, nullable=False
    )
    student_name: Mapped[str] = mapped_column(String(120), nullable=False)
    level: Mapped[str] = mapped_column(String(32), default="Beginner", nullable=False)
    score: Mapped[int] = mapped_column(Integer, nullable=False)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False)
    percentage: Mapped[int] = mapped_column(Integer, nullable=False)
    ability_level: Mapped[str] = mapped_column(String(32), nullable=False)
    answers: Mapped[list[dict]] = mapped_column(JSON, nullable=False)
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
