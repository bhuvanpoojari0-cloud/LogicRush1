from collections.abc import Generator

from fastapi import HTTPException, status
from sqlalchemy import Engine, create_engine
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

import app.models  # noqa: F401 - register ORM models on Base.metadata
from app.core.config import get_settings
from app.db.base import Base

_engine: Engine | None = None
_session_factory: sessionmaker[Session] | None = None
_schema_initialized = False


def _normalize_database_url(database_url: str) -> str:
    """Ensure PostgreSQL URIs use the installed psycopg v3 driver."""
    cleaned = database_url.strip()
    if cleaned.startswith("postgres://"):
        return "postgresql+psycopg://" + cleaned[len("postgres://") :]
    if cleaned.startswith("postgresql://"):
        return "postgresql+psycopg://" + cleaned[len("postgresql://") :]
    return cleaned


def get_engine() -> Engine:
    """Create or return the cached SQLAlchemy engine."""
    global _engine
    if _engine is None:
        settings = get_settings()
        if not settings.DATABASE_URL:
            raise RuntimeError("DATABASE_URL is not configured.")
        normalized_url = _normalize_database_url(settings.DATABASE_URL)
        _engine = create_engine(normalized_url, pool_pre_ping=True)
    return _engine


def get_session_factory() -> sessionmaker[Session]:
    """Create or return the cached SQLAlchemy session factory."""
    global _session_factory, _schema_initialized
    engine = get_engine()
    if not _schema_initialized:
        Base.metadata.create_all(bind=engine)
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
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                f"{exc} Configure DATABASE_URL in backend/.env to use PostgreSQL."
            ),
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
