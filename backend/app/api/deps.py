"""Shared FastAPI dependencies including Firebase ID token / JWT authentication and RBAC."""

import secrets

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import decode_access_token, hash_password
from app.db.session import get_db, get_optional_db
from app.models.user import Student, Teacher
from app.services.firestore_service import get_user_profile

bearer_scheme = HTTPBearer(auto_error=False)


def _decode_bearer_claims(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None,
    settings: Settings,
) -> dict:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    fb_error = getattr(request.state, "firebase_auth_error", None)
    if fb_error is not None:
        code, message = fb_error
        raise HTTPException(
            status_code=(
                status.HTTP_503_SERVICE_UNAVAILABLE
                if code == "503"
                else status.HTTP_401_UNAUTHORIZED
            ),
            detail=message,
            headers={"WWW-Authenticate": "Bearer"},
        )

    fb_user = getattr(request.state, "firebase_user", None)
    if isinstance(fb_user, dict):
        uid = str(fb_user.get("uid") or fb_user.get("sub") or "")
        if not uid:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid Firebase token subject.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        fb_token = getattr(request.state, "firebase_token", None) or credentials.credentials
        profile = get_user_profile(uid, settings, id_token=fb_token) or {}
        if profile.get("is_active") is False:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Account has been deactivated.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        email = str(profile.get("email") or fb_user.get("email") or "").strip().lower()
        role = profile.get("role") or fb_user.get("role")
        full_name = str(
            profile.get("full_name")
            or fb_user.get("name")
            or (email.split("@")[0] if email else "User")
        )
        return {
            "auth_provider": "firebase",
            "sub": uid,
            "uid": uid,
            "role": role,
            "email": email,
            "full_name": full_name,
            "department": profile.get("department"),
            "roll_number": profile.get("roll_number"),
            "profile_exists": bool(profile),
            "firebase_token": fb_token,
        }

    try:
        claims = decode_access_token(credentials.credentials, settings)
        claims.setdefault("auth_provider", "jwt")
        return claims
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
        request: Request,
        credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
        settings: Settings = Depends(get_settings),
    ) -> dict:
        claims = _decode_bearer_claims(request, credentials, settings)
        if claims.get("auth_provider") == "firebase" and not claims.get("profile_exists"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User profile not found in Firestore users collection.",
            )
        if claims.get("role") != expected_role:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"{expected_role.capitalize()} role required for this resource.",
            )
        return claims

    return _dependency


get_teacher_claims = _require_role_claims("teacher")
get_student_claims = _require_role_claims("student")


def _get_or_create_synced_teacher(claims: dict, db: Session) -> Teacher:
    email = str(claims.get("email") or "").strip().lower()
    if not email:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Firebase token is missing an email address.",
        )
    teacher = db.scalar(select(Teacher).where(Teacher.email == email))
    if teacher is None:
        teacher = Teacher(
            full_name=str(claims.get("full_name") or email.split("@")[0]),
            email=email,
            password_hash=hash_password(secrets.token_urlsafe(32)),
            department=claims.get("department"),
        )
        db.add(teacher)
        db.commit()
        db.refresh(teacher)
    elif not teacher.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Teacher account not found or inactive.",
        )
    return teacher


def _get_or_create_synced_student(claims: dict, db: Session) -> Student:
    email = str(claims.get("email") or "").strip().lower()
    if not email:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Firebase token is missing an email address.",
        )
    student = db.scalar(select(Student).where(Student.email == email))
    if student is None:
        student = Student(
            full_name=str(claims.get("full_name") or email.split("@")[0]),
            email=email,
            password_hash=hash_password(secrets.token_urlsafe(32)),
            roll_number=claims.get("roll_number"),
        )
        db.add(student)
        db.commit()
        db.refresh(student)
    elif not student.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Student account not found or inactive.",
        )
    return student


def get_current_teacher(
    claims: dict = Depends(_require_role_claims("teacher")),
    db: Session = Depends(get_db),
) -> Teacher:
    """Verify Firebase ID token or JWT and return the authenticated Teacher (RBAC: teacher only)."""
    if claims.get("auth_provider") == "firebase":
        return _get_or_create_synced_teacher(claims, db)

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
    """Verify Firebase ID token or JWT and return the authenticated Student (RBAC: student only)."""
    if claims.get("auth_provider") == "firebase":
        return _get_or_create_synced_student(claims, db)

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
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Verify Firebase ID token or JWT and return decoded claims for either role."""
    return _decode_bearer_claims(request, credentials, settings)


__all__ = [
    "Settings",
    "get_current_student",
    "get_current_teacher",
    "get_current_user_claims",
    "get_db",
    "get_optional_db",
    "get_settings",
    "get_student_claims",
    "get_teacher_claims",
]
