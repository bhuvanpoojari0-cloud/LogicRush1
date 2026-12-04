from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.deps import (
    Settings,
    get_current_user_claims,
    get_db,
    get_optional_db,
    get_settings,
)
from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import Student, Teacher
from app.schemas.auth import (
    AuthenticatedUser,
    AuthTokenResponse,
    FirebaseSessionSyncRequest,
    LoginRequest,
    StudentRegisterRequest,
    TeacherRegisterRequest,
)
from app.services.firestore_service import get_user_profile, upsert_user_profile

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _teacher_to_user(teacher: Teacher) -> AuthenticatedUser:
    return AuthenticatedUser(
        id=teacher.id,
        role="teacher",
        full_name=teacher.full_name,
        email=teacher.email,
        department=teacher.department,
    )


def _student_to_user(student: Student) -> AuthenticatedUser:
    return AuthenticatedUser(
        id=student.id,
        role="student",
        full_name=student.full_name,
        email=student.email,
        roll_number=student.roll_number,
    )


@router.post(
    "/teacher/register",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new teacher account",
)
def register_teacher(
    payload: TeacherRegisterRequest,
    settings: Settings = Depends(get_settings),
    db: Session = Depends(get_db),
) -> AuthTokenResponse:
    """Create a teacher account with a bcrypt-hashed password and return a JWT."""
    existing = db.scalar(select(Teacher).where(Teacher.email == payload.email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A teacher account with this email already exists.",
        )

    teacher = Teacher(
        full_name=payload.full_name,
        email=payload.email,
        password_hash=hash_password(payload.password),
        department=payload.department.strip() if payload.department else None,
    )
    try:
        db.add(teacher)
        db.commit()
        db.refresh(teacher)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A teacher account with this email already exists.",
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not register teacher: {exc}",
        ) from exc

    token = create_access_token(
        subject_id=teacher.id,
        role="teacher",
        email=teacher.email,
        full_name=teacher.full_name,
        settings=settings,
    )
    return AuthTokenResponse(access_token=token, user=_teacher_to_user(teacher))


@router.post(
    "/teacher/login",
    response_model=AuthTokenResponse,
    summary="Sign in as a teacher",
)
def login_teacher(
    payload: LoginRequest,
    settings: Settings = Depends(get_settings),
    db: Session = Depends(get_db),
) -> AuthTokenResponse:
    """Authenticate a teacher and return a signed JWT."""
    teacher = db.scalar(select(Teacher).where(Teacher.email == payload.email))
    if (
        teacher is None
        or not teacher.is_active
        or not verify_password(payload.password, teacher.password_hash)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    token = create_access_token(
        subject_id=teacher.id,
        role="teacher",
        email=teacher.email,
        full_name=teacher.full_name,
        settings=settings,
    )
    return AuthTokenResponse(access_token=token, user=_teacher_to_user(teacher))


@router.post(
    "/student/register",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new student account",
)
def register_student(
    payload: StudentRegisterRequest,
    settings: Settings = Depends(get_settings),
    db: Session = Depends(get_db),
) -> AuthTokenResponse:
    """Create a student account with a bcrypt-hashed password and return a JWT."""
    existing = db.scalar(select(Student).where(Student.email == payload.email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A student account with this email already exists.",
        )

    student = Student(
        full_name=payload.full_name,
        email=payload.email,
        password_hash=hash_password(payload.password),
        roll_number=payload.roll_number.strip() if payload.roll_number else None,
    )
    try:
        db.add(student)
        db.commit()
        db.refresh(student)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A student account with this email already exists.",
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not register student: {exc}",
        ) from exc

    token = create_access_token(
        subject_id=student.id,
        role="student",
        email=student.email,
        full_name=student.full_name,
        settings=settings,
    )
    return AuthTokenResponse(access_token=token, user=_student_to_user(student))


@router.post(
    "/student/login",
    response_model=AuthTokenResponse,
    summary="Sign in as a student",
)
def login_student(
    payload: LoginRequest,
    settings: Settings = Depends(get_settings),
    db: Session = Depends(get_db),
) -> AuthTokenResponse:
    """Authenticate a student and return a signed JWT."""
    student = db.scalar(select(Student).where(Student.email == payload.email))
    if (
        student is None
        or not student.is_active
        or not verify_password(payload.password, student.password_hash)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    token = create_access_token(
        subject_id=student.id,
        role="student",
        email=student.email,
        full_name=student.full_name,
        settings=settings,
    )
    return AuthTokenResponse(access_token=token, user=_student_to_user(student))


@router.post(
    "/firebase/session",
    response_model=AuthenticatedUser,
    summary="Verify Firebase ID token and sync user profile in Firestore",
)
def sync_firebase_session(
    payload: FirebaseSessionSyncRequest,
    claims: dict = Depends(get_current_user_claims),
    settings: Settings = Depends(get_settings),
    db: Session | None = Depends(get_optional_db),
) -> AuthenticatedUser:
    """Verify the Bearer Firebase ID token and ensure the user's Firestore profile exists."""
    if claims.get("auth_provider") != "firebase":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This endpoint requires a Firebase ID token.",
        )

    uid = str(claims["uid"])
    fb_token = claims.get("firebase_token")
    if claims.get("profile_exists"):
        existing_profile = {
            "role": claims.get("role"),
            "full_name": claims.get("full_name"),
            "email": claims.get("email"),
            "department": claims.get("department"),
            "roll_number": claims.get("roll_number"),
        }
    else:
        existing_profile = get_user_profile(uid, settings, id_token=fb_token) or {}

    role = existing_profile.get("role") or payload.role
    if existing_profile.get("role") and existing_profile.get("role") != payload.role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Account is already registered as {existing_profile['role']}.",
        )

    email = str(claims.get("email") or payload.email).strip().lower()
    desired_full_name = existing_profile.get("full_name") or payload.full_name.strip()
    desired_department = (
        existing_profile.get("department")
        if existing_profile.get("department") is not None
        else (payload.department.strip() if payload.department else None)
    )
    desired_roll_number = (
        existing_profile.get("roll_number")
        if existing_profile.get("roll_number") is not None
        else (payload.roll_number.strip() if payload.roll_number else None)
    )

    needs_upsert = (
        not claims.get("profile_exists")
        or not existing_profile.get("role")
        or not existing_profile.get("full_name")
        or (existing_profile.get("email") or "").strip().lower() != email
        or (existing_profile.get("department") is None and desired_department is not None)
        or (existing_profile.get("roll_number") is None and desired_roll_number is not None)
    )

    if needs_upsert:
        saved = upsert_user_profile(
            uid,
            {
                "role": role,
                "full_name": desired_full_name,
                "email": email,
                "department": desired_department,
                "roll_number": desired_roll_number,
            },
            settings,
            id_token=fb_token,
        ) or {}
    else:
        saved = existing_profile

    resolved_id: int | str = uid
    if db is not None:
        if role == "teacher":
            from app.api.deps import _get_or_create_synced_teacher

            teacher = _get_or_create_synced_teacher(
                {**saved, "email": email}, db
            )
            resolved_id = teacher.id
        elif role == "student":
            from app.api.deps import _get_or_create_synced_student

            student = _get_or_create_synced_student(
                {**saved, "email": email}, db
            )
            resolved_id = student.id

    return AuthenticatedUser(
        id=resolved_id,
        uid=uid,
        role=role,
        full_name=str(saved.get("full_name") or payload.full_name),
        email=email,
        department=saved.get("department"),
        roll_number=saved.get("roll_number"),
    )


@router.get(
    "/me",
    response_model=AuthenticatedUser,
    summary="Get the currently authenticated teacher or student profile",
)
def get_current_profile(
    claims: dict = Depends(get_current_user_claims),
    db: Session | None = Depends(get_optional_db),
) -> AuthenticatedUser:
    """Return the active user profile verified from Firestore (Firebase) or SQL DB (JWT)."""
    if claims.get("auth_provider") == "firebase":
        uid = str(claims["uid"])
        if not claims.get("profile_exists"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User profile not found in Firestore users collection.",
            )
        role = claims.get("role")
        if role not in ("teacher", "student"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Unsupported user role.",
            )
        return AuthenticatedUser(
            id=uid,
            uid=uid,
            role=role,
            full_name=str(claims.get("full_name") or "User"),
            email=str(claims.get("email") or ""),
            department=claims.get("department"),
            roll_number=claims.get("roll_number"),
        )

    if db is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="DATABASE_URL is not configured.",
        )

    role = claims.get("role")
    sub = str(claims.get("sub") or "")
    if role == "student" and sub.startswith("cm_stu_"):
        return AuthenticatedUser(
            id=sub,
            role="student",
            full_name=str(claims.get("name") or "Student"),
            email=str(claims.get("email") or f"{sub}@student.edumate.local"),
        )

    try:
        user_id = int(claims["sub"])
    except (KeyError, ValueError, TypeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        ) from exc

    if role == "teacher":
        teacher = db.get(Teacher, user_id)
        if teacher is None or not teacher.is_active:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Teacher account not found.",
            )
        return _teacher_to_user(teacher)

    if role == "student":
        student = db.get(Student, user_id)
        if student is None or not student.is_active:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Student account not found.",
            )
        return _student_to_user(student)

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Unsupported user role.",
    )
