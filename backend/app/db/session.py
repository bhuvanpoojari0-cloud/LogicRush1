from collections.abc import Generator
import os
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from fastapi import HTTPException, status
from sqlalchemy import Engine, create_engine, event, inspect, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

import app.models  # noqa: F401 - register ORM models on Base.metadata
from app.core.config import get_settings
from app.db.base import Base

_engine: Engine | None = None
_session_factory: sessionmaker[Session] | None = None
_schema_initialized = False


_UNSUPPORTED_PSYCOPG_QUERY_KEYS = {"supa", "pgbouncer", "connection_limit"}


def _normalize_database_url(database_url: str) -> str:
    """Ensure PostgreSQL URIs use psycopg v3 and strip pooler-only query params."""
    cleaned = database_url.strip()
    if cleaned.startswith("postgres://"):
        cleaned = "postgresql+psycopg://" + cleaned[len("postgres://") :]
    elif cleaned.startswith("postgresql://"):
        cleaned = "postgresql+psycopg://" + cleaned[len("postgresql://") :]

    if cleaned.startswith("postgresql+psycopg://"):
        parts = urlsplit(cleaned)
        if parts.query:
            filtered = [
                (k, v)
                for k, v in parse_qsl(parts.query, keep_blank_values=True)
                if k.lower() not in _UNSUPPORTED_PSYCOPG_QUERY_KEYS
            ]
            cleaned = urlunsplit(
                (parts.scheme, parts.netloc, parts.path, urlencode(filtered), parts.fragment)
            )
    return cleaned


def get_engine() -> Engine:
    """Create or return the cached SQLAlchemy engine."""
    global _engine
    if _engine is None:
        settings = get_settings()
        if not settings.DATABASE_URL:
            raise RuntimeError("DATABASE_URL is not configured.")
        normalized_url = _normalize_database_url(settings.DATABASE_URL)
        engine_kwargs: dict = {"pool_pre_ping": True}
        if normalized_url.startswith("sqlite"):
            engine_kwargs["connect_args"] = {"check_same_thread": False}
        _engine = create_engine(normalized_url, **engine_kwargs)
        if normalized_url.startswith("sqlite"):
            @event.listens_for(_engine, "connect")
            def _configure_sqlite_pragmas(dbapi_conn, _connection_record) -> None:
                cursor = dbapi_conn.cursor()
                cursor.execute("PRAGMA journal_mode=WAL")
                cursor.execute("PRAGMA synchronous=NORMAL")
                cursor.execute("PRAGMA busy_timeout=5000")
                cursor.close()
    return _engine


def _sqlite_has_notnull(conn, table_name: str, col_names: set[str]) -> bool:
    rows = conn.execute(text(f"PRAGMA table_info({table_name})")).fetchall()
    for row in rows:
        # row = (cid, name, type, notnull, dflt_value, pk)
        if row[1] in col_names and int(row[3]) == 1:
            return True
    return False


def _ensure_cm_schema_columns(engine: Engine) -> None:
    """Safely add/relax columns on existing ClassMind tables without dropping user data."""
    insp = inspect(engine)
    additions = [
        ("cm_subjects", "student_group", "VARCHAR(32) NOT NULL DEFAULT 'Engineering'"),
        ("cm_lessons", "student_group", "VARCHAR(32) NOT NULL DEFAULT 'Engineering'"),
        ("cm_questions", "lesson_level_id", "VARCHAR(64)"),
        ("cm_enrollments", "selected_level", "VARCHAR(32)"),
        ("cm_lesson_progress", "level", "VARCHAR(32) NOT NULL DEFAULT 'Beginner'"),
        ("cm_attempts", "level", "VARCHAR(32) NOT NULL DEFAULT 'Beginner'"),
    ]
    with engine.begin() as conn:
        for table_name, col_name, col_def in additions:
            if insp.has_table(table_name):
                existing = {c["name"] for c in insp.get_columns(table_name)}
                if col_name not in existing:
                    conn.execute(
                        text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}")
                    )

        if engine.dialect.name == "sqlite":
            if insp.has_table("cm_subjects") and _sqlite_has_notnull(
                conn, "cm_subjects", {"engineering_branch", "semester"}
            ):
                conn.execute(text("PRAGMA foreign_keys=OFF"))
                conn.execute(
                    text(
                        """
                        CREATE TABLE cm_subjects__mig (
                            id VARCHAR(64) NOT NULL PRIMARY KEY,
                            teacher_id VARCHAR(128) NOT NULL,
                            teacher_name VARCHAR(120) NOT NULL,
                            name VARCHAR(160) NOT NULL,
                            student_group VARCHAR(32) NOT NULL DEFAULT 'Engineering',
                            engineering_branch VARCHAR(120),
                            semester VARCHAR(32),
                            join_code VARCHAR(6) NOT NULL UNIQUE,
                            created_at DATETIME NOT NULL
                        )
                        """
                    )
                )
                conn.execute(
                    text(
                        """
                        INSERT INTO cm_subjects__mig (
                            id, teacher_id, teacher_name, name, student_group,
                            engineering_branch, semester, join_code, created_at
                        )
                        SELECT
                            id, teacher_id, teacher_name, name,
                            COALESCE(student_group, 'Engineering'),
                            engineering_branch, semester, join_code, created_at
                        FROM cm_subjects
                        """
                    )
                )
                conn.execute(text("DROP TABLE cm_subjects"))
                conn.execute(text("ALTER TABLE cm_subjects__mig RENAME TO cm_subjects"))
                conn.execute(
                    text(
                        "CREATE INDEX IF NOT EXISTS ix_cm_subjects_teacher_id ON cm_subjects (teacher_id)"
                    )
                )
                conn.execute(
                    text(
                        "CREATE UNIQUE INDEX IF NOT EXISTS ix_cm_subjects_join_code ON cm_subjects (join_code)"
                    )
                )
                conn.execute(text("PRAGMA foreign_keys=ON"))

            if insp.has_table("cm_lessons") and _sqlite_has_notnull(
                conn, "cm_lessons", {"semester"}
            ):
                conn.execute(text("PRAGMA foreign_keys=OFF"))
                conn.execute(
                    text(
                        """
                        CREATE TABLE cm_lessons__mig (
                            id VARCHAR(64) NOT NULL PRIMARY KEY,
                            subject_id VARCHAR(64) NOT NULL REFERENCES cm_subjects(id) ON DELETE CASCADE,
                            teacher_id VARCHAR(128) NOT NULL,
                            student_group VARCHAR(32) NOT NULL DEFAULT 'Engineering',
                            semester VARCHAR(32),
                            topic_name VARCHAR(200) NOT NULL,
                            difficulty VARCHAR(32) NOT NULL DEFAULT 'Beginner',
                            explanation TEXT NOT NULL DEFAULT '',
                            is_published BOOLEAN NOT NULL DEFAULT 1,
                            created_at DATETIME NOT NULL
                        )
                        """
                    )
                )
                conn.execute(
                    text(
                        """
                        INSERT INTO cm_lessons__mig (
                            id, subject_id, teacher_id, student_group, semester,
                            topic_name, difficulty, explanation, is_published, created_at
                        )
                        SELECT
                            id, subject_id, teacher_id,
                            COALESCE(student_group, 'Engineering'), semester,
                            topic_name, COALESCE(difficulty, 'Beginner'),
                            COALESCE(explanation, ''), COALESCE(is_published, 1), created_at
                        FROM cm_lessons
                        """
                    )
                )
                conn.execute(text("DROP TABLE cm_lessons"))
                conn.execute(text("ALTER TABLE cm_lessons__mig RENAME TO cm_lessons"))
                conn.execute(
                    text(
                        "CREATE INDEX IF NOT EXISTS ix_cm_lessons_subject_id ON cm_lessons (subject_id)"
                    )
                )
                conn.execute(
                    text(
                        "CREATE INDEX IF NOT EXISTS ix_cm_lessons_teacher_id ON cm_lessons (teacher_id)"
                    )
                )
                conn.execute(text("PRAGMA foreign_keys=ON"))


def get_session_factory() -> sessionmaker[Session]:
    """Create or return the cached SQLAlchemy session factory."""
    global _session_factory, _schema_initialized
    engine = get_engine()
    if not _schema_initialized:
        Base.metadata.create_all(bind=engine)
        _ensure_cm_schema_columns(engine)
        _schema_initialized = True
    if _session_factory is None:
        _session_factory = sessionmaker(
            autocommit=False,
            autoflush=False,
            bind=engine,
        )
    return _session_factory


def get_db() -> Generator[Session, None, None]:
    """Yield a database session for FastAPI route dependencies."""
    try:
        session = get_session_factory()()
    except RuntimeError as exc:
        hint = (
            "Add DATABASE_URL (or connect Supabase / Postgres via POSTGRES_URL) in Vercel Project Settings -> Environment Variables and redeploy."
            if os.environ.get("VERCEL")
            else "Configure DATABASE_URL in backend/.env to use PostgreSQL."
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"{exc} {hint}",
        ) from exc
    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"PostgreSQL connection failed: {exc}",
        ) from exc

    try:
        yield session
    finally:
        session.close()


def get_optional_db() -> Generator[Session | None, None, None]:
    """Yield a SQLAlchemy session if DATABASE_URL is configured and reachable, else None."""
    settings = get_settings()
    if not settings.DATABASE_URL:
        yield None
        return

    session: Session | None = None
    try:
        session = get_session_factory()()
    except (RuntimeError, SQLAlchemyError):
        yield None
        return

    try:
        yield session
    finally:
        session.close()
