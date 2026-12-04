from datetime import datetime, timezone
import secrets
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import (
    Settings,
    get_optional_db,
    get_settings,
    get_student_claims,
    get_teacher_claims,
)
from app.models.studio import StudioLessonRecord, StudioResultRecord
from app.schemas.studio import (
    StudioGeneratedLesson,
    StudioGenerateRequest,
    StudioJoinLessonRequest,
    StudioLessonStudentView,
    StudioLessonTeacherView,
    StudioPerformanceResponse,
    StudioQuizItem,
    StudioResultItem,
    StudioSaveLessonRequest,
    StudioStudentQuizQuestion,
    StudioSubmitQuizRequest,
)
from app.services.ai_service import (
    GeminiConfigError,
    GeminiGenerationError,
    GeminiQuotaOrPolicyError,
    GeminiServiceError,
    generate_studio_lesson_with_gemini,
)
from app.services.firestore_service import (
    build_result_doc_id,
    get_studio_lesson_by_code,
    get_studio_lesson_by_id,
    get_studio_result,
    list_studio_lessons_for_teacher,
    list_studio_results_for_teacher,
    save_studio_lesson,
    save_studio_result,
)

router = APIRouter(prefix="/studio", tags=["Studio"])

_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _generate_unique_6char_code(
    db: Session | None,
    settings: Settings,
    id_token: str | None,
) -> str:
    for _ in range(40):
        candidate = "".join(secrets.choice(_CODE_ALPHABET) for _ in range(6))
        if db is not None:
            exists_local = db.scalar(
                select(StudioLessonRecord.id).where(StudioLessonRecord.code == candidate)
            )
            if exists_local is not None:
                continue
        if get_studio_lesson_by_code(candidate, settings, id_token=id_token) is not None:
            continue
        return candidate
    raise RuntimeError("Could not allocate a unique 6-character lesson code.")


def _record_to_teacher_view(row: StudioLessonRecord) -> StudioLessonTeacherView:
    return StudioLessonTeacherView(
        id=row.id,
        code=row.code,
        teacherId=row.teacher_id,
        teacherName=row.teacher_name,
        topic=row.topic,
        explanation=row.explanation,
        quiz=[StudioQuizItem.model_validate(item) for item in row.quiz],
        createdAt=row.created_at,
    )


def _dict_to_teacher_view(data: dict) -> StudioLessonTeacherView:
    return StudioLessonTeacherView(
        id=str(data["id"]),
        code=str(data["code"]),
        teacherId=str(data["teacherId"]),
        teacherName=str(data.get("teacherName") or "Teacher"),
        topic=str(data["topic"]),
        explanation=str(data["explanation"]),
        quiz=[StudioQuizItem.model_validate(item) for item in (data.get("quiz") or [])],
        createdAt=str(data.get("createdAt") or _utc_now_iso()),
    )


def _result_row_to_item(row: StudioResultRecord) -> StudioResultItem:
    return StudioResultItem(
        id=row.id,
        lessonId=row.lesson_id,
        teacherId=row.teacher_id,
        lessonTopic=row.lesson_topic,
        code=row.code,
        studentId=row.student_id,
        studentName=row.student_name,
        score=row.score,
        total=row.total,
        percentage=row.percentage,
        submittedAt=row.submitted_at,
    )


def _result_dict_to_item(data: dict) -> StudioResultItem:
    return StudioResultItem(
        id=str(data["id"]),
        lessonId=str(data["lessonId"]),
        teacherId=str(data["teacherId"]),
        lessonTopic=str(data.get("lessonTopic") or ""),
        code=str(data.get("code") or ""),
        studentId=str(data["studentId"]),
        studentName=str(data.get("studentName") or "Student"),
        score=int(data["score"]),
        total=int(data["total"]),
        percentage=int(data["percentage"]),
        submittedAt=str(data.get("submittedAt") or _utc_now_iso()),
    )


@router.post(
    "/generate",
    response_model=StudioGeneratedLesson,
    summary="Generate a single clear explanation and MCQ quiz for a topic",
)
def generate_studio_lesson(
    payload: StudioGenerateRequest,
    _claims: dict = Depends(get_teacher_claims),
    settings: Settings = Depends(get_settings),
) -> StudioGeneratedLesson:
    """Generate a single-version explanation and 4-option MCQs via Gemini."""
    try:
        generated, model_name = generate_studio_lesson_with_gemini(
            topic=payload.topic,
            question_count=payload.question_count,
            settings=settings,
        )
    except GeminiConfigError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except GeminiQuotaOrPolicyError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
        ) from exc
    except (GeminiGenerationError, GeminiServiceError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    return StudioGeneratedLesson(
        topic=payload.topic,
        explanation=generated.explanation,
        quiz=generated.quiz,
        model=model_name,
    )


@router.post(
    "/lessons",
    response_model=StudioLessonTeacherView,
    status_code=status.HTTP_201_CREATED,
    summary="Save lesson to Firestore `lessons` collection with a unique 6-char code",
)
def create_studio_lesson(
    payload: StudioSaveLessonRequest,
    claims: dict = Depends(get_teacher_claims),
    settings: Settings = Depends(get_settings),
    db: Session | None = Depends(get_optional_db),
) -> StudioLessonTeacherView:
    """Persist lesson with a unique 6-character code in Firestore and backend store."""
    teacher_id = str(claims.get("uid") or claims["sub"])
    teacher_name = str(claims.get("full_name") or claims.get("name") or "Teacher")
    fb_token = claims.get("firebase_token")

    lesson_id = uuid.uuid4().hex[:16]
    code = _generate_unique_6char_code(db, settings, fb_token)
    created_at = _utc_now_iso()
    quiz_dicts = [item.model_dump() for item in payload.quiz]

    lesson_doc = {
        "id": lesson_id,
        "code": code,
        "teacherId": teacher_id,
        "teacherName": teacher_name,
        "topic": payload.topic,
        "explanation": payload.explanation,
        "quiz": quiz_dicts,
        "createdAt": created_at,
    }

    save_studio_lesson(lesson_doc, settings, id_token=fb_token)

    if db is not None:
        row = StudioLessonRecord(
            id=lesson_id,
            code=code,
            teacher_id=teacher_id,
            teacher_name=teacher_name,
            topic=payload.topic,
            explanation=payload.explanation,
            quiz=quiz_dicts,
            created_at=created_at,
        )
        db.add(row)
        db.commit()

    return _dict_to_teacher_view(lesson_doc)


@router.get(
    "/lessons",
    response_model=list[StudioLessonTeacherView],
    summary="List lessons created by the authenticated teacher",
)
def list_teacher_studio_lessons(
    claims: dict = Depends(get_teacher_claims),
    settings: Settings = Depends(get_settings),
    db: Session | None = Depends(get_optional_db),
) -> list[StudioLessonTeacherView]:
    """Return lessons owned by the authenticated teacher."""
    teacher_id = str(claims.get("uid") or claims["sub"])
    fb_token = claims.get("firebase_token")

    merged: dict[str, StudioLessonTeacherView] = {}
    if db is not None:
        local_rows = db.scalars(
            select(StudioLessonRecord).where(StudioLessonRecord.teacher_id == teacher_id)
        ).all()
        for row in local_rows:
            merged[row.id] = _record_to_teacher_view(row)

    for fs_doc in list_studio_lessons_for_teacher(
        teacher_id, settings, id_token=fb_token
    ):
        if "id" in fs_doc and "code" in fs_doc:
            merged[str(fs_doc["id"])] = _dict_to_teacher_view(fs_doc)

    lessons = list(merged.values())
    lessons.sort(key=lambda item: item.createdAt, reverse=True)
    return lessons


@router.get(
    "/results",
    response_model=StudioPerformanceResponse,
    summary="Teacher Student Performance results and class average",
)
def get_teacher_student_performance(
    lesson_id: str | None = Query(default=None),
    claims: dict = Depends(get_teacher_claims),
    settings: Settings = Depends(get_settings),
    db: Session | None = Depends(get_optional_db),
) -> StudioPerformanceResponse:
    """Return student scores, class average, and lesson filter list for the teacher."""
    teacher_id = str(claims.get("uid") or claims["sub"])
    fb_token = claims.get("firebase_token")
    lessons = list_teacher_studio_lessons(claims=claims, settings=settings, db=db)

    merged_results: dict[str, StudioResultItem] = {}
    if db is not None:
        stmt = select(StudioResultRecord).where(
            StudioResultRecord.teacher_id == teacher_id
        )
        if lesson_id:
            stmt = stmt.where(StudioResultRecord.lesson_id == lesson_id)
        for row in db.scalars(stmt).all():
            merged_results[row.id] = _result_row_to_item(row)

    for fs_res in list_studio_results_for_teacher(
        teacher_id, lesson_id=lesson_id, settings=settings, id_token=fb_token
    ):
        if "id" in fs_res:
            merged_results[str(fs_res["id"])] = _result_dict_to_item(fs_res)

    results = list(merged_results.values())
    results.sort(key=lambda item: item.submittedAt, reverse=True)
    total_submissions = len(results)
    class_average = (
        round(sum(item.percentage for item in results) / total_submissions, 1)
        if total_submissions > 0
        else 0.0
    )

    return StudioPerformanceResponse(
        lessons=lessons,
        results=results,
        selectedLessonId=lesson_id,
        classAverage=class_average,
        totalSubmissions=total_submissions,
    )


def _find_lesson_by_code(
    code: str,
    db: Session | None,
    settings: Settings,
    id_token: str | None,
) -> StudioLessonTeacherView | None:
    if db is not None:
        row = db.scalar(
            select(StudioLessonRecord).where(StudioLessonRecord.code == code)
        )
        if row is not None:
            return _record_to_teacher_view(row)

    fs_doc = get_studio_lesson_by_code(code, settings, id_token=id_token)
    if fs_doc is not None and "id" in fs_doc:
        view = _dict_to_teacher_view(fs_doc)
        if db is not None:
            existing = db.get(StudioLessonRecord, view.id)
            if existing is None:
                db.add(
                    StudioLessonRecord(
                        id=view.id,
                        code=view.code,
                        teacher_id=view.teacherId,
                        teacher_name=view.teacherName,
                        topic=view.topic,
                        explanation=view.explanation,
                        quiz=[q.model_dump() for q in view.quiz],
                        created_at=view.createdAt,
                    )
                )
                db.commit()
        return view
    return None


def _find_lesson_by_id(
    lesson_id: str,
    db: Session | None,
    settings: Settings,
    id_token: str | None,
) -> StudioLessonTeacherView | None:
    if db is not None:
        row = db.get(StudioLessonRecord, lesson_id)
        if row is not None:
            return _record_to_teacher_view(row)

    fs_doc = get_studio_lesson_by_id(lesson_id, settings, id_token=id_token)
    if fs_doc is not None and "id" in fs_doc:
        return _dict_to_teacher_view(fs_doc)
    return None


def _find_existing_result(
    lesson_id: str,
    student_id: str,
    db: Session | None,
    settings: Settings,
    id_token: str | None,
) -> StudioResultItem | None:
    result_id = build_result_doc_id(lesson_id, student_id)
    if db is not None:
        row = db.get(StudioResultRecord, result_id)
        if row is not None:
            return _result_row_to_item(row)

    fs_res = get_studio_result(lesson_id, student_id, settings, id_token=id_token)
    if fs_res is not None and "id" in fs_res:
        return _result_dict_to_item(fs_res)
    return None


@router.post(
    "/lessons/join",
    response_model=StudioLessonStudentView,
    summary="Open a lesson by its 6-character code without exposing correct answers",
)
def join_studio_lesson(
    payload: StudioJoinLessonRequest,
    claims: dict = Depends(get_student_claims),
    settings: Settings = Depends(get_settings),
    db: Session | None = Depends(get_optional_db),
) -> StudioLessonStudentView:
    """Verify the 6-char code and return explanation + MCQs with answer keys stripped."""
    student_id = str(claims.get("uid") or claims["sub"])
    fb_token = claims.get("firebase_token")

    lesson = _find_lesson_by_code(payload.code, db, settings, fb_token)
    if lesson is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lesson code '{payload.code}' was not found. Please check with your teacher.",
        )

    existing_result = _find_existing_result(
        lesson.id, student_id, db, settings, fb_token
    )

    return StudioLessonStudentView(
        id=lesson.id,
        code=lesson.code,
        topic=lesson.topic,
        explanation=lesson.explanation,
        quiz=[
            StudioStudentQuizQuestion(
                id=q.id,
                question=q.question,
                options=q.options,
            )
            for q in lesson.quiz
        ],
        createdAt=lesson.createdAt,
        existingResult=existing_result,
    )


@router.post(
    "/lessons/{lesson_id}/submit",
    response_model=StudioResultItem,
    status_code=status.HTTP_201_CREATED,
    summary="Grade student quiz submission on the backend and save once to Firestore `results`",
)
def submit_studio_quiz(
    lesson_id: str,
    payload: StudioSubmitQuizRequest,
    claims: dict = Depends(get_student_claims),
    settings: Settings = Depends(get_settings),
    db: Session | None = Depends(get_optional_db),
) -> StudioResultItem:
    """Compute score on backend and persist single submission per student per lesson."""
    student_id = str(claims.get("uid") or claims["sub"])
    student_name = str(claims.get("full_name") or claims.get("name") or "Student")
    fb_token = claims.get("firebase_token")

    existing = _find_existing_result(lesson_id, student_id, db, settings, fb_token)
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already submitted this assessment. Only one submission is allowed per lesson.",
        )

    lesson = _find_lesson_by_id(lesson_id, db, settings, fb_token)
    if lesson is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Lesson not found.",
        )

    score = 0
    total = len(lesson.quiz)
    for item in lesson.quiz:
        chosen = (payload.answers.get(item.id) or "").strip()
        if chosen and chosen == item.correct_answer:
            score += 1

    percentage = round((score / total) * 100) if total > 0 else 0
    submitted_at = _utc_now_iso()
    result_id = build_result_doc_id(lesson.id, student_id)

    result_doc = {
        "id": result_id,
        "lessonId": lesson.id,
        "teacherId": lesson.teacherId,
        "lessonTopic": lesson.topic,
        "code": lesson.code,
        "studentId": student_id,
        "studentName": student_name,
        "score": score,
        "total": total,
        "percentage": percentage,
        "submittedAt": submitted_at,
    }

    if db is not None:
        row = StudioResultRecord(
            id=result_id,
            lesson_id=lesson.id,
            teacher_id=lesson.teacherId,
            lesson_topic=lesson.topic,
            code=lesson.code,
            student_id=student_id,
            student_name=student_name,
            score=score,
            total=total,
            percentage=percentage,
            submitted_at=submitted_at,
        )
        try:
            db.add(row)
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You have already submitted this assessment.",
            ) from exc

    save_studio_result(result_doc, settings, id_token=fb_token)
    return _result_dict_to_item(result_doc)
