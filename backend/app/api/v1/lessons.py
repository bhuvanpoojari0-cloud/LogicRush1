import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, selectinload

from app.api.deps import (
    Settings,
    get_current_student,
    get_current_teacher,
    get_db,
    get_settings,
)
from app.models.lesson import (
    DifficultyLevel,
    Lesson,
    LessonAccessCode,
    StudentEnrollment,
)
from app.models.user import Student, Teacher
from app.schemas.lesson import (
    JoinedStudentResponse,
    LessonAccessStatusResponse,
    LessonAccessToggleRequest,
    LessonCompletionProgress,
    LessonGenerateRequest,
    LessonGenerateResponse,
    LessonSavedResponse,
    LessonSaveRequest,
    LessonStudentsResponse,
    StudentDashboardResponse,
    StudentDoubtRequest,
    StudentDoubtResponse,
    StudentJoinedLessonResponse,
    StudentJoinLessonRequest,
    StudentLessonItem,
    StudentProgressUpdateRequest,
)
from app.services.access_code import (
    generate_unique_access_code,
    is_valid_code_format,
    normalize_access_code,
)
from app.services.ai_service import (
    GeminiConfigError,
    GeminiGenerationError,
    GeminiQuotaOrPolicyError,
    GeminiServiceError,
    answer_student_doubt_with_gemini,
    generate_lesson_with_gemini,
)
from app.services.lesson_mapper import (
    lesson_to_generated_content,
    lesson_to_student_content,
    persist_lesson_graph,
)

router = APIRouter(prefix="/lessons", tags=["Lessons"])


def _lesson_load_options():
    return (
        selectinload(Lesson.subject),
        selectinload(Lesson.generated_content),
        selectinload(Lesson.difficulty_levels).selectinload(
            DifficultyLevel.quiz_questions
        ),
        selectinload(Lesson.access_code_record),
    )


def _get_owned_lesson_or_403(
    db: Session,
    lesson_id: int,
    teacher: Teacher,
) -> Lesson:
    lesson = db.scalar(
        select(Lesson)
        .options(*_lesson_load_options())
        .where(Lesson.id == lesson_id)
    )
    if lesson is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lesson #{lesson_id} not found.",
        )
    if lesson.teacher_id != teacher.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only manage lessons that belong to your account.",
        )
    return lesson


def _to_saved_response(
    record: Lesson,
    joined_students_count: int = 0,
) -> LessonSavedResponse:
    access_rec = record.access_code_record
    return LessonSavedResponse(
        id=record.id,
        subject_id=record.subject_id,
        grade_or_semester=record.grade_or_semester,
        subject=record.subject.name,
        topic_name=record.topic_name,
        subtopics=record.subtopics,
        learning_objectives=record.learning_objectives,
        content=lesson_to_generated_content(record),
        access_code=access_rec.code if access_rec else "",
        is_access_enabled=access_rec.is_active if access_rec else False,
        joined_students_count=joined_students_count,
        created_at=record.created_at,
        updated_at=record.updated_at,
    )


def _build_progress(enrollment: StudentEnrollment) -> LessonCompletionProgress:
    flags = [
        enrollment.summary_completed,
        enrollment.explanation_completed,
        enrollment.easy_completed,
        enrollment.intermediate_completed,
        enrollment.hard_completed,
    ]
    completed_sections = sum(1 for done in flags if done)
    percent = 100 if enrollment.is_completed else completed_sections * 20
    return LessonCompletionProgress(
        summary_completed=enrollment.summary_completed,
        explanation_completed=enrollment.explanation_completed,
        easy_completed=enrollment.easy_completed,
        intermediate_completed=enrollment.intermediate_completed,
        hard_completed=enrollment.hard_completed,
        is_completed=enrollment.is_completed,
        progress_percent=percent,
        completed_at=enrollment.completed_at,
    )


def _map_gemini_http_error(exc: Exception) -> HTTPException:
    if isinstance(exc, GeminiConfigError):
        return HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        )
    if isinstance(exc, GeminiQuotaOrPolicyError):
        msg_lower = str(exc).lower()
        code = (
            status.HTTP_429_TOO_MANY_REQUESTS
            if any(w in msg_lower for w in ("quota", "rate limit", "billing"))
            else status.HTTP_502_BAD_GATEWAY
        )
        return HTTPException(status_code=code, detail=str(exc))
    if isinstance(exc, (GeminiGenerationError, GeminiServiceError)):
        return HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        )
    return HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail=f"Gemini AI error: {exc}",
    )


@router.post(
    "/generate",
    response_model=LessonGenerateResponse,
    summary="Generate structured lesson content with Gemini AI (Teacher only)",
)
def generate_lesson(
    payload: LessonGenerateRequest,
    _teacher: Teacher = Depends(get_current_teacher),
    settings: Settings = Depends(get_settings),
) -> LessonGenerateResponse:
    """Generate and validate structured lesson content across 3 difficulty levels."""
    try:
        content, model_name = generate_lesson_with_gemini(payload, settings)
    except (
        GeminiConfigError,
        GeminiQuotaOrPolicyError,
        GeminiGenerationError,
        GeminiServiceError,
    ) as exc:
        raise _map_gemini_http_error(exc) from exc

    return LessonGenerateResponse(
        metadata=payload,
        content=content,
        model=model_name,
        generated_at=datetime.now(timezone.utc),
    )


@router.post(
    "",
    response_model=LessonSavedResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Save a teacher-reviewed lesson and generate a unique joining code",
)
def save_lesson(
    payload: LessonSaveRequest,
    teacher: Teacher = Depends(get_current_teacher),
    db: Session = Depends(get_db),
) -> LessonSavedResponse:
    """Persist lesson, subject, content, difficulty levels, quiz questions, and access code."""
    for _ in range(5):
        try:
            lesson = persist_lesson_graph(db, teacher=teacher, payload=payload)
            db.commit()
            loaded = db.scalar(
                select(Lesson)
                .options(*_lesson_load_options())
                .where(Lesson.id == lesson.id)
            )
            assert loaded is not None
            return _to_saved_response(loaded, joined_students_count=0)
        except IntegrityError:
            db.rollback()
            continue
        except SQLAlchemyError as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"Could not save lesson to PostgreSQL: {exc}",
            ) from exc

    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Could not allocate a unique access code. Please retry.",
    )


@router.get(
    "",
    response_model=list[LessonSavedResponse],
    summary="List saved lessons owned by the authenticated teacher",
)
def list_lessons(
    teacher: Teacher = Depends(get_current_teacher),
    db: Session = Depends(get_db),
) -> list[LessonSavedResponse]:
    """Return saved lessons owned by the authenticated teacher ordered newest first."""
    try:
        lessons = list(
            db.scalars(
                select(Lesson)
                .options(*_lesson_load_options())
                .where(Lesson.teacher_id == teacher.id)
                .order_by(Lesson.created_at.desc())
            ).all()
        )
        counts_rows = db.execute(
            select(
                StudentEnrollment.lesson_id,
                func.count(StudentEnrollment.id),
            )
            .join(Lesson, Lesson.id == StudentEnrollment.lesson_id)
            .where(Lesson.teacher_id == teacher.id)
            .group_by(StudentEnrollment.lesson_id)
        ).all()
        counts_map = {lesson_id: int(cnt) for lesson_id, cnt in counts_rows}
        return [
            _to_saved_response(lesson, counts_map.get(lesson.id, 0))
            for lesson in lessons
        ]
    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not load lessons from database: {exc}",
        ) from exc


@router.post(
    "/{lesson_id}/access-code/regenerate",
    response_model=LessonAccessStatusResponse,
    summary="Regenerate a unique joining code for a teacher's own lesson",
)
def regenerate_access_code(
    lesson_id: int,
    teacher: Teacher = Depends(get_current_teacher),
    db: Session = Depends(get_db),
) -> LessonAccessStatusResponse:
    """Replace an owned lesson's joining code with a new unique CSPRNG code."""
    lesson = _get_owned_lesson_or_403(db, lesson_id, teacher)
    access_rec = lesson.access_code_record
    if access_rec is None:
        access_rec = LessonAccessCode(
            lesson_id=lesson.id,
            code=generate_unique_access_code(db),
            is_active=True,
        )
        db.add(access_rec)

    for _ in range(5):
        access_rec.code = generate_unique_access_code(db)
        access_rec.updated_at = datetime.now(timezone.utc)
        try:
            db.commit()
            db.refresh(access_rec)
            return LessonAccessStatusResponse(
                id=lesson.id,
                access_code=access_rec.code,
                is_access_enabled=access_rec.is_active,
                updated_at=access_rec.updated_at,
            )
        except IntegrityError:
            db.rollback()
            continue
        except SQLAlchemyError as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"Could not regenerate access code: {exc}",
            ) from exc

    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Could not allocate a unique access code. Please retry.",
    )


@router.patch(
    "/{lesson_id}/access",
    response_model=LessonAccessStatusResponse,
    summary="Enable or disable student joining access for a teacher's own lesson",
)
def toggle_lesson_access(
    lesson_id: int,
    payload: LessonAccessToggleRequest,
    teacher: Teacher = Depends(get_current_teacher),
    db: Session = Depends(get_db),
) -> LessonAccessStatusResponse:
    """Enable or disable access for an owned lesson's joining code."""
    lesson = _get_owned_lesson_or_403(db, lesson_id, teacher)
    access_rec = lesson.access_code_record
    if access_rec is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Access code record not found for lesson.",
        )

    access_rec.is_active = payload.is_access_enabled
    access_rec.updated_at = datetime.now(timezone.utc)
    try:
        db.commit()
        db.refresh(access_rec)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not update lesson access status: {exc}",
        ) from exc

    return LessonAccessStatusResponse(
        id=lesson.id,
        access_code=access_rec.code,
        is_access_enabled=access_rec.is_active,
        updated_at=access_rec.updated_at,
    )


@router.get(
    "/{lesson_id}/students",
    response_model=LessonStudentsResponse,
    summary="View students enrolled in a teacher's own lesson",
)
def list_lesson_students(
    lesson_id: int,
    teacher: Teacher = Depends(get_current_teacher),
    db: Session = Depends(get_db),
) -> LessonStudentsResponse:
    """Return enrolled students for an owned lesson."""
    lesson = _get_owned_lesson_or_403(db, lesson_id, teacher)
    enrollments = db.scalars(
        select(StudentEnrollment)
        .options(selectinload(StudentEnrollment.student))
        .where(StudentEnrollment.lesson_id == lesson.id)
        .order_by(StudentEnrollment.joined_at.desc())
    ).all()

    access_rec = lesson.access_code_record
    return LessonStudentsResponse(
        lesson_id=lesson.id,
        topic_name=lesson.topic_name,
        access_code=access_rec.code if access_rec else "",
        is_access_enabled=access_rec.is_active if access_rec else False,
        students=[
            JoinedStudentResponse(
                id=item.id,
                student_id=item.student_id,
                student_name=item.student.full_name,
                student_identifier=item.student.email,
                progress_percent=_build_progress(item).progress_percent,
                is_completed=item.is_completed,
                joined_at=item.joined_at,
            )
            for item in enrollments
        ],
    )


@router.post(
    "/join",
    response_model=StudentJoinedLessonResponse,
    summary="Join a lesson using an active joining code (Student only)",
)
def join_lesson_by_code(
    payload: StudentJoinLessonRequest,
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> StudentJoinedLessonResponse:
    """Validate an active joining code, enroll the authenticated student, and return sanitized lesson."""
    normalized_code = normalize_access_code(payload.access_code)
    if not is_valid_code_format(normalized_code):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid or inactive lesson access code.",
        )

    access_rec = db.scalar(
        select(LessonAccessCode).where(LessonAccessCode.code == normalized_code)
    )
    if (
        access_rec is None
        or not secrets.compare_digest(access_rec.code, normalized_code)
        or not access_rec.is_active
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid or inactive lesson access code.",
        )

    lesson = db.scalar(
        select(Lesson)
        .options(*_lesson_load_options())
        .where(Lesson.id == access_rec.lesson_id)
    )
    if lesson is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid or inactive lesson access code.",
        )

    enrollment = db.scalar(
        select(StudentEnrollment).where(
            StudentEnrollment.lesson_id == lesson.id,
            StudentEnrollment.student_id == student.id,
        )
    )

    try:
        now = datetime.now(timezone.utc)
        if enrollment is None:
            enrollment = StudentEnrollment(
                lesson_id=lesson.id,
                student_id=student.id,
                last_accessed_at=now,
            )
            db.add(enrollment)
        else:
            enrollment.last_accessed_at = now
        db.commit()
        db.refresh(enrollment)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not record student enrollment: {exc}",
        ) from exc

    return StudentJoinedLessonResponse(
        enrollment_id=enrollment.id,
        lesson_id=lesson.id,
        grade_or_semester=lesson.grade_or_semester,
        subject=lesson.subject.name,
        topic_name=lesson.topic_name,
        subtopics=lesson.subtopics,
        learning_objectives=lesson.learning_objectives,
        is_access_enabled=access_rec.is_active,
        content=lesson_to_student_content(lesson),
        progress=_build_progress(enrollment),
        joined_at=enrollment.joined_at,
    )


@router.get(
    "/student/dashboard",
    response_model=StudentDashboardResponse,
    summary="Fetch the authenticated student's profile, subjects, and joined lessons",
)
def get_student_dashboard(
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> StudentDashboardResponse:
    """Return actual teacher-saved lessons joined by the authenticated student."""
    enrollments = db.scalars(
        select(StudentEnrollment)
        .options(
            selectinload(StudentEnrollment.lesson).options(*_lesson_load_options())
        )
        .where(StudentEnrollment.student_id == student.id)
        .order_by(StudentEnrollment.last_accessed_at.desc())
    ).all()

    items: list[StudentLessonItem] = []
    subjects_seen: dict[str, None] = {}
    completed_count = 0

    for enrollment in enrollments:
        lesson = enrollment.lesson
        if lesson is None:
            continue
        is_active = bool(
            lesson.access_code_record and lesson.access_code_record.is_active
        )
        subjects_seen.setdefault(lesson.subject.name, None)
        progress = _build_progress(enrollment)
        if progress.is_completed:
            completed_count += 1

        items.append(
            StudentLessonItem(
                enrollment_id=enrollment.id,
                lesson_id=lesson.id,
                grade_or_semester=lesson.grade_or_semester,
                subject=lesson.subject.name,
                topic_name=lesson.topic_name,
                subtopics=lesson.subtopics,
                learning_objectives=lesson.learning_objectives,
                is_access_enabled=is_active,
                content=lesson_to_student_content(lesson) if is_active else None,
                progress=progress,
                joined_at=enrollment.joined_at,
                last_accessed_at=enrollment.last_accessed_at,
            )
        )

    return StudentDashboardResponse(
        student_id=student.id,
        student_name=student.full_name,
        student_identifier=student.email,
        total_lessons=len(items),
        completed_lessons=completed_count,
        subjects=sorted(subjects_seen.keys()),
        lessons=items,
    )


@router.patch(
    "/{lesson_id}/student-progress",
    response_model=LessonCompletionProgress,
    summary="Update completion progress for the authenticated student's joined lesson",
)
def update_student_progress(
    lesson_id: int,
    payload: StudentProgressUpdateRequest,
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> LessonCompletionProgress:
    """Persist section and difficulty-mode completion tracking for the authenticated student."""
    enrollment = db.scalar(
        select(StudentEnrollment).where(
            StudentEnrollment.lesson_id == lesson_id,
            StudentEnrollment.student_id == student.id,
        )
    )
    if enrollment is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only track progress for lessons you have joined.",
        )

    access_rec = db.scalar(
        select(LessonAccessCode).where(LessonAccessCode.lesson_id == lesson_id)
    )
    if access_rec is None or not access_rec.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Lesson access is currently disabled by the teacher.",
        )

    if payload.mark_all_completed is not None:
        mark = payload.mark_all_completed
        enrollment.summary_completed = mark
        enrollment.explanation_completed = mark
        enrollment.easy_completed = mark
        enrollment.intermediate_completed = mark
        enrollment.hard_completed = mark
    else:
        if payload.summary_completed is not None:
            enrollment.summary_completed = payload.summary_completed
        if payload.explanation_completed is not None:
            enrollment.explanation_completed = payload.explanation_completed
        if payload.easy_completed is not None:
            enrollment.easy_completed = payload.easy_completed
        if payload.intermediate_completed is not None:
            enrollment.intermediate_completed = payload.intermediate_completed
        if payload.hard_completed is not None:
            enrollment.hard_completed = payload.hard_completed

    all_done = all(
        [
            enrollment.summary_completed,
            enrollment.explanation_completed,
            enrollment.easy_completed,
            enrollment.intermediate_completed,
            enrollment.hard_completed,
        ]
    )
    now = datetime.now(timezone.utc)
    enrollment.is_completed = all_done
    enrollment.completed_at = now if all_done else None
    enrollment.last_accessed_at = now

    try:
        db.commit()
        db.refresh(enrollment)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not update lesson completion progress: {exc}",
        ) from exc

    return _build_progress(enrollment)


@router.post(
    "/{lesson_id}/doubt-assistant",
    response_model=StudentDoubtResponse,
    summary="Ask Gemini AI a doubt grounded in an enrolled lesson (Student only)",
)
def ask_student_doubt(
    lesson_id: int,
    payload: StudentDoubtRequest,
    student: Student = Depends(get_current_student),
    settings: Settings = Depends(get_settings),
    db: Session = Depends(get_db),
) -> StudentDoubtResponse:
    """Answer an authenticated enrolled student's question using GeminiKeyManager."""
    enrollment = db.scalar(
        select(StudentEnrollment).where(
            StudentEnrollment.lesson_id == lesson_id,
            StudentEnrollment.student_id == student.id,
        )
    )
    if enrollment is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must join this lesson before using its AI Doubt Assistant.",
        )

    lesson = db.scalar(
        select(Lesson)
        .options(*_lesson_load_options())
        .where(Lesson.id == lesson_id)
    )
    if (
        lesson is None
        or lesson.access_code_record is None
        or not lesson.access_code_record.is_active
        or lesson.generated_content is None
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Lesson is unavailable or access is disabled.",
        )

    try:
        doubt_answer, model_name = answer_student_doubt_with_gemini(
            subject=lesson.subject.name,
            grade_or_semester=lesson.grade_or_semester,
            topic_name=lesson.topic_name,
            simple_summary=lesson.generated_content.simple_summary,
            detailed_explanation=lesson.generated_content.detailed_explanation,
            definitions=lesson.generated_content.important_definitions,
            request=payload,
            settings=settings,
        )
    except (
        GeminiConfigError,
        GeminiQuotaOrPolicyError,
        GeminiGenerationError,
        GeminiServiceError,
    ) as exc:
        raise _map_gemini_http_error(exc) from exc

    return StudentDoubtResponse(
        lesson_id=lesson.id,
        topic_name=lesson.topic_name,
        question=payload.question,
        answer=doubt_answer.answer,
        key_takeaway=doubt_answer.key_takeaway,
        suggested_follow_up=doubt_answer.suggested_follow_up,
        model=model_name,
        answered_at=datetime.now(timezone.utc),
    )
