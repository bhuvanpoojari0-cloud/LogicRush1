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


class Subject(Base):
    """Subject owned by a specific teacher."""

    __tablename__ = "subjects"
    __table_args__ = (
        UniqueConstraint(
            "teacher_id",
            "name",
            "grade_or_semester",
            name="uq_teacher_subject_grade",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    teacher_id: Mapped[int] = mapped_column(
        ForeignKey("teachers.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    grade_or_semester: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    teacher: Mapped["Teacher"] = relationship(back_populates="subjects")  # type: ignore[name-defined]
    lessons: Mapped[list["Lesson"]] = relationship(
        back_populates="subject",
        cascade="all, delete-orphan",
    )


class Lesson(Base):
    """Core lesson record owned by a teacher and belonging to a subject."""

    __tablename__ = "lessons"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    teacher_id: Mapped[int] = mapped_column(
        ForeignKey("teachers.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    subject_id: Mapped[int] = mapped_column(
        ForeignKey("subjects.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    grade_or_semester: Mapped[str] = mapped_column(String(120), nullable=False)
    topic_name: Mapped[str] = mapped_column(String(200), nullable=False)
    subtopics: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    learning_objectives: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    teacher: Mapped["Teacher"] = relationship(back_populates="lessons")  # type: ignore[name-defined]
    subject: Mapped[Subject] = relationship(back_populates="lessons")
    generated_content: Mapped["GeneratedLessonContentRecord | None"] = relationship(
        back_populates="lesson",
        uselist=False,
        cascade="all, delete-orphan",
    )
    difficulty_levels: Mapped[list["DifficultyLevel"]] = relationship(
        back_populates="lesson",
        cascade="all, delete-orphan",
    )
    access_code_record: Mapped["LessonAccessCode | None"] = relationship(
        back_populates="lesson",
        uselist=False,
        cascade="all, delete-orphan",
    )
    enrollments: Mapped[list["StudentEnrollment"]] = relationship(
        back_populates="lesson",
        cascade="all, delete-orphan",
        order_by="StudentEnrollment.joined_at.desc()",
    )
    quiz_attempts: Mapped[list["QuizAttempt"]] = relationship(  # type: ignore[name-defined]
        back_populates="lesson",
        cascade="all, delete-orphan",
    )
    assignments: Mapped[list["Assignment"]] = relationship(  # type: ignore[name-defined]
        back_populates="lesson",
        cascade="all, delete-orphan",
    )


class GeneratedLessonContentRecord(Base):
    """Structured summary, explanation, definitions, key points, examples, and assessments."""

    __tablename__ = "generated_lesson_contents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    lesson_id: Mapped[int] = mapped_column(
        ForeignKey("lessons.id", ondelete="CASCADE"),
        unique=True,
        index=True,
        nullable=False,
    )
    simple_summary: Mapped[str] = mapped_column(Text, nullable=False)
    detailed_explanation: Mapped[str] = mapped_column(Text, nullable=False)
    important_definitions: Mapped[list[dict]] = mapped_column(JSON, nullable=False)
    key_points: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    real_world_examples: Mapped[list[dict]] = mapped_column(JSON, nullable=False)
    learning_objectives: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    assessment_questions: Mapped[list[dict]] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    lesson: Mapped[Lesson] = relationship(back_populates="generated_content")


class DifficultyLevel(Base):
    """Easy, Intermediate, or Hard tier content belonging to a lesson."""

    __tablename__ = "difficulty_levels"
    __table_args__ = (
        UniqueConstraint("lesson_id", "level", name="uq_lesson_difficulty_level"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    lesson_id: Mapped[int] = mapped_column(
        ForeignKey("lessons.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    level: Mapped[str] = mapped_column(String(20), nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    practice_questions: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    lesson: Mapped[Lesson] = relationship(back_populates="difficulty_levels")
    quiz_questions: Mapped[list["QuizQuestion"]] = relationship(
        back_populates="difficulty_level",
        cascade="all, delete-orphan",
        order_by="QuizQuestion.question_order.asc()",
    )


class QuizQuestion(Base):
    """Individual MCQ stored relationally under a lesson's difficulty level."""

    __tablename__ = "quiz_questions"
    __table_args__ = (
        UniqueConstraint(
            "difficulty_level_id",
            "question_order",
            name="uq_difficulty_question_order",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    difficulty_level_id: Mapped[int] = mapped_column(
        ForeignKey("difficulty_levels.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    question_order: Mapped[int] = mapped_column(Integer, nullable=False)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    options: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    correct_answer: Mapped[str] = mapped_column(Text, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)

    difficulty_level: Mapped[DifficultyLevel] = relationship(
        back_populates="quiz_questions"
    )


class LessonAccessCode(Base):
    """Unique joining code and activation toggle for a single lesson."""

    __tablename__ = "lesson_access_codes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    lesson_id: Mapped[int] = mapped_column(
        ForeignKey("lessons.id", ondelete="CASCADE"),
        unique=True,
        index=True,
        nullable=False,
    )
    code: Mapped[str] = mapped_column(
        String(16), unique=True, index=True, nullable=False
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    lesson: Mapped[Lesson] = relationship(back_populates="access_code_record")


class StudentEnrollment(Base):
    """Authenticated student's enrollment and progress within a joined lesson."""

    __tablename__ = "student_enrollments"
    __table_args__ = (
        UniqueConstraint(
            "lesson_id",
            "student_id",
            name="uq_enrollment_lesson_student",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    lesson_id: Mapped[int] = mapped_column(
        ForeignKey("lessons.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    student_id: Mapped[int] = mapped_column(
        ForeignKey("students.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    summary_completed: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False
    )
    explanation_completed: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False
    )
    easy_completed: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False
    )
    intermediate_completed: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False
    )
    hard_completed: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False
    )
    is_completed: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    joined_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    last_accessed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    lesson: Mapped[Lesson] = relationship(back_populates="enrollments")
    student: Mapped["Student"] = relationship(back_populates="enrollments")  # type: ignore[name-defined]
