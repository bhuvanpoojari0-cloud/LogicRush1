"""Shared FastAPI dependencies including JWT authentication and RBAC."""

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import decode_access_token
from app.db.session import get_db
from app.models.user import Student, Teacher

bearer_scheme = HTTPBearer(auto_error=False)


def _decode_bearer_claims(
    credentials: HTTPAuthorizationCredentials | None,
    settings: Settings,
) -> dict:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        return decode_access_token(credentials.credentials, settings)
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def _require_role_claims(expected_role: str):
    def _dependency(
        credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
        settings: Settings = Depends(get_settings),
    ) -> dict:
        claims = _decode_bearer_claims(credentials, settings)
        if claims.get("role") != expected_role:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"{expected_role.capitalize()} role required for this resource.",
            )
        return claims

    return _dependency


def get_current_teacher(
    claims: dict = Depends(_require_role_claims("teacher")),
    db: Session = Depends(get_db),
) -> Teacher:
    """Verify JWT and return the authenticated Teacher (RBAC: teacher only)."""
    try:
        teacher_id = int(claims["sub"])
    except (KeyError, ValueError, TypeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token subject.",
        ) from exc

    teacher = db.get(Teacher, teacher_id)
    if teacher is None or not teacher.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Teacher account not found or inactive.",
        )
    return teacher


def get_current_student(
    claims: dict = Depends(_require_role_claims("student")),
    db: Session = Depends(get_db),
) -> Student:
    """Verify JWT and return the authenticated Student (RBAC: student only)."""
    try:
        student_id = int(claims["sub"])
    except (KeyError, ValueError, TypeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token subject.",
        ) from exc

    student = db.get(Student, student_id)
    if student is None or not student.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Student account not found or inactive.",
        )
    return student


def get_current_user_claims(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Verify JWT and return decoded claims for either role."""
    return _decode_bearer_claims(credentials, settings)


__all__ = [
    "Settings",
    "get_current_student",
    "get_current_teacher",
    "get_current_user_claims",
    "get_db",
    "get_settings",
]
