from datetime import datetime, timezone

from sqlalchemy import DateTime, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class StudioLessonRecord(Base):
    """Local relational store/mirror for Firestore `lessons` documents."""

    __tablename__ = "studio_lessons"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    code: Mapped[str] = mapped_column(String(6), unique=True, index=True, nullable=False)
    teacher_id: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    teacher_name: Mapped[str] = mapped_column(String(120), nullable=False)
    topic: Mapped[str] = mapped_column(String(200), nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    quiz: Mapped[list[dict]] = mapped_column(JSON, nullable=False)
    created_at: Mapped[str] = mapped_column(String(64), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )


class StudioResultRecord(Base):
    """Local relational store/mirror for Firestore `results` documents (one per student per lesson)."""

    __tablename__ = "studio_results"
    __table_args__ = (
        UniqueConstraint("lesson_id", "student_id", name="uq_studio_result_lesson_student"),
    )

    id: Mapped[str] = mapped_column(String(192), primary_key=True)
    lesson_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    teacher_id: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    lesson_topic: Mapped[str] = mapped_column(String(200), nullable=False)
    code: Mapped[str] = mapped_column(String(6), nullable=False)
    student_id: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    student_name: Mapped[str] = mapped_column(String(120), nullable=False)
    score: Mapped[int] = mapped_column(Integer, nullable=False)
    total: Mapped[int] = mapped_column(Integer, nullable=False)
    percentage: Mapped[int] = mapped_column(Integer, nullable=False)
    submitted_at: Mapped[str] = mapped_column(String(64), nullable=False)
