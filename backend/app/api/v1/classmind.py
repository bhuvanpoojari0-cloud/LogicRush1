from collections import Counter, defaultdict
from datetime import datetime, timezone
import secrets
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import (
    Settings,
    _decode_bearer_claims,
    get_db,
    get_settings,
    get_student_claims,
    get_teacher_claims,
)
from app.core.security import create_access_token
from app.models.classmind import (
    CmAttempt,
    CmEnrollment,
    CmLesson,
    CmLessonLevel,
    CmLessonProgress,
    CmQuestion,
    CmStudent,
    CmSubject,
)
from app.schemas.classmind import (
    AbilityLiteral,
    CmAttemptQuestionReview,
    CmAttemptResultResponse,
    CmCheckAnswerRequest,
    CmCheckAnswerResponse,
    CmGeneratedLessonThreeLevelsResponse,
    CmGenerateLessonRequest,
    CmLessonAnalyticsSummary,
    CmLessonLevelContent,
    CmLessonTeacherResponse,
    CmMostMissedQuestion,
    CmOptionsMap,
    CmPublishLessonRequest,
    CmQuestionDraft,
    CmRegenerateExplanationRequest,
    CmRegenerateExplanationResponse,
    CmRegenerateQuestionRequest,
    CmRegenerateQuestionResponse,
    CmStudentCodeJoinRequest,
    CmStudentJoinResponse,
    CmStudentLessonDetailResponse,
    CmStudentPerformanceRow,
    CmStudentQuestionView,
    CmStudentSelectLevelRequest,
    CmStudentSubjectDetailResponse,
    CmStudentSubjectLessonItem,
    CmSubjectCreateRequest,
    CmSubjectResponse,
    CmSubmitQuizRequest,
    CmTeacherPerformanceResponse,
    CmWrongReasonsMap,
    LevelLiteral,
)
from app.services.ai_service import (
    GeminiConfigError,
    GeminiGenerationError,
    GeminiQuotaOrPolicyError,
    GeminiServiceError,
    generate_classmind_lesson_with_gemini,
    regenerate_classmind_explanation_with_gemini,
    regenerate_classmind_question_with_gemini,
)

router = APIRouter(prefix="/cm", tags=["Subjects, Lessons & Quizzes"])

_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
_LEVELS: tuple[LevelLiteral, ...] = ("Beginner", "Intermediate", "Advanced")
_optional_bearer = HTTPBearer(auto_error=False)


def _generate_unique_subject_code(db: Session) -> str:
    for _ in range(50):
        candidate = "".join(secrets.choice(_CODE_ALPHABET) for _ in range(6))
        existing = db.scalar(
            select(CmSubject.id).where(CmSubject.join_code == candidate)
        )
        if existing is None:
            return candidate
    raise RuntimeError("Failed to generate a unique 6-character subject code.")


def _ability_for_percentage(percentage: int) -> AbilityLiteral:
    if percentage >= 80:
        return "Strong"
    if percentage >= 50:
        return "Average"
    return "Weak"


def _subject_to_response(
    subj: CmSubject,
    *,
    lessons_count: int = 0,
    students_joined_count: int = 0,
    selected_level: str | None = None,
) -> CmSubjectResponse:
    return CmSubjectResponse(
        id=subj.id,
        teacher_id=subj.teacher_id,
        teacher_name=subj.teacher_name,
        name=subj.name,
        student_group=(subj.student_group or "Engineering"),  # type: ignore[arg-type]
        engineering_branch=subj.engineering_branch,
        semester=subj.semester,  # type: ignore[arg-type]
        join_code=subj.join_code,
        lessons_count=lessons_count,
        students_joined_count=students_joined_count,
        selected_level=selected_level,  # type: ignore[arg-type]
        created_at=subj.created_at,
    )


def _question_to_draft(q: CmQuestion) -> CmQuestionDraft:
    return CmQuestionDraft(
        id=q.id,
        question_text=q.question_text,
        options=CmOptionsMap(**q.options),
        correct_option=q.correct_option,  # type: ignore[arg-type]
        correct_explanation=q.correct_explanation,
        wrong_reasons=CmWrongReasonsMap(**q.wrong_reasons),
    )


def _extract_levels_map(lesson: CmLesson) -> dict[LevelLiteral, CmLessonLevelContent]:
    levels_map: dict[LevelLiteral, CmLessonLevelContent] = {}
    if lesson.levels:
        for lvl_row in lesson.levels:
            lvl_name: LevelLiteral = lvl_row.level  # type: ignore[assignment]
            qs = sorted(
                lvl_row.questions, key=lambda q: q.order_index
            )
            if qs:
                levels_map[lvl_name] = CmLessonLevelContent(
                    level=lvl_name,
                    explanation=lvl_row.explanation,
                    questions=[_question_to_draft(q) for q in qs],
                )

    # Graceful backward-compatibility if an existing single-level lesson row exists
    if not levels_map and lesson.questions:
        fallback_level: LevelLiteral = (
            lesson.difficulty
            if lesson.difficulty in _LEVELS
            else "Beginner"
        )  # type: ignore[assignment]
        drafts = [_question_to_draft(q) for q in lesson.questions]
        for lvl in _LEVELS:
            levels_map[lvl] = CmLessonLevelContent(
                level=lvl,
                explanation=lesson.explanation or "Lesson explanation.",
                questions=drafts,
            )
        # Keep fallback variable referenced cleanly
        _ = fallback_level

    return levels_map


def _lesson_to_teacher_response(
    lesson: CmLesson,
    subject_name: str,
) -> CmLessonTeacherResponse:
    return CmLessonTeacherResponse(
        id=lesson.id,
        subject_id=lesson.subject_id,
        subject_name=subject_name,
        student_group=(lesson.student_group or "Engineering"),  # type: ignore[arg-type]
        semester=lesson.semester,  # type: ignore[arg-type]
        topic_name=lesson.topic_name,
        levels=_extract_levels_map(lesson),
        is_published=lesson.is_published,
        created_at=lesson.created_at,
    )


def _handle_gemini_error(exc: Exception) -> HTTPException:
    if isinstance(exc, GeminiConfigError):
        return HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)
        )
    if isinstance(exc, GeminiQuotaOrPolicyError):
        return HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)
        )
    return HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc))


# ---------------------------------------------------------------------------
# Teacher Subjects
# ---------------------------------------------------------------------------


@router.get("/subjects", response_model=list[CmSubjectResponse])
def list_cm_subjects(
    claims: dict = Depends(get_teacher_claims),
    db: Session = Depends(get_db),
) -> list[CmSubjectResponse]:
    """List all subjects owned by the teacher with lesson/student counts."""
    teacher_id = str(claims.get("uid") or claims["sub"])
    subjects = list(
        db.scalars(
            select(CmSubject)
            .where(CmSubject.teacher_id == teacher_id)
            .order_by(CmSubject.created_at.desc())
        ).all()
    )
    if not subjects:
        return []

    subj_ids = [s.id for s in subjects]
    lesson_counts = dict(
        db.execute(
            select(CmLesson.subject_id, func.count(CmLesson.id))
            .where(CmLesson.subject_id.in_(subj_ids))
            .group_by(CmLesson.subject_id)
        ).all()
    )
    student_counts = dict(
        db.execute(
            select(CmEnrollment.subject_id, func.count(CmEnrollment.id))
            .where(CmEnrollment.subject_id.in_(subj_ids))
            .group_by(CmEnrollment.subject_id)
        ).all()
    )

    return [
        _subject_to_response(
            s,
            lessons_count=int(lesson_counts.get(s.id, 0)),
            students_joined_count=int(student_counts.get(s.id, 0)),
        )
        for s in subjects
    ]


@router.post(
    "/subjects",
    response_model=CmSubjectResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_cm_subject(
    payload: CmSubjectCreateRequest,
    claims: dict = Depends(get_teacher_claims),
    db: Session = Depends(get_db),
) -> CmSubjectResponse:
    """Create a subject with student group, optional semester, and unique 6-char code."""
    teacher_id = str(claims.get("uid") or claims["sub"])
    teacher_name = str(claims.get("full_name") or claims.get("name") or "Teacher")
    subj = CmSubject(
        id=f"subj_{uuid.uuid4().hex[:12]}",
        teacher_id=teacher_id,
        teacher_name=teacher_name,
        name=payload.name,
        student_group=payload.student_group,
        engineering_branch=payload.engineering_branch,
        semester=payload.semester,
        join_code=_generate_unique_subject_code(db),
    )
    db.add(subj)
    db.commit()
    db.refresh(subj)
    return _subject_to_response(subj)


@router.post(
    "/subjects/{subject_id}/regenerate-code",
    response_model=CmSubjectResponse,
)
def regenerate_cm_subject_code(
    subject_id: str,
    claims: dict = Depends(get_teacher_claims),
    db: Session = Depends(get_db),
) -> CmSubjectResponse:
    """Regenerate a fresh unique 6-character join code for the teacher's subject."""
    teacher_id = str(claims.get("uid") or claims["sub"])
    subj = db.get(CmSubject, subject_id)
    if subj is None:
        raise HTTPException(status_code=404, detail="Subject not found.")
    if subj.teacher_id != teacher_id:
        raise HTTPException(
            status_code=403, detail="You can manage only your own subjects."
        )

    subj.join_code = _generate_unique_subject_code(db)
    db.commit()
    db.refresh(subj)

    lessons_count = int(
        db.scalar(
            select(func.count(CmLesson.id)).where(CmLesson.subject_id == subj.id)
        )
        or 0
    )
    students_count = int(
        db.scalar(
            select(func.count(CmEnrollment.id)).where(
                CmEnrollment.subject_id == subj.id
            )
        )
        or 0
    )
    return _subject_to_response(
        subj,
        lessons_count=lessons_count,
        students_joined_count=students_count,
    )


# ---------------------------------------------------------------------------
# Teacher Lesson + Quiz AI Generation (All 3 Levels) & Publishing
# ---------------------------------------------------------------------------


@router.post(
    "/lessons/generate", response_model=CmGeneratedLessonThreeLevelsResponse
)
def generate_cm_lesson(
    payload: CmGenerateLessonRequest,
    claims: dict = Depends(get_teacher_claims),
    settings: Settings = Depends(get_settings),
    db: Session = Depends(get_db),
) -> CmGeneratedLessonThreeLevelsResponse:
    """Generate Beginner, Intermediate, and Advanced explanations + exact N MCQs each."""
    teacher_id = str(claims.get("uid") or claims["sub"])
    subj = db.get(CmSubject, payload.subject_id)
    if subj is None:
        raise HTTPException(status_code=404, detail="Selected subject not found.")
    if subj.teacher_id != teacher_id:
        raise HTTPException(
            status_code=403,
            detail="You can generate lessons only in your own subjects.",
        )

    try:
        levels, model_name = generate_classmind_lesson_with_gemini(
            student_group=payload.student_group,
            semester=payload.semester,
            subject_name=subj.name,
            engineering_branch=subj.engineering_branch,
            topic_name=payload.topic_name,
            question_count=payload.question_count,
            settings=settings,
        )
    except (
        GeminiConfigError,
        GeminiQuotaOrPolicyError,
        GeminiGenerationError,
        GeminiServiceError,
    ) as exc:
        raise _handle_gemini_error(exc) from exc

    return CmGeneratedLessonThreeLevelsResponse(
        student_group=payload.student_group,
        semester=payload.semester,
        subject_id=subj.id,
        subject_name=subj.name,
        topic_name=payload.topic_name,
        question_count=payload.question_count,
        levels=levels,
        model=model_name,
    )


@router.post(
    "/lessons/regenerate-explanation",
    response_model=CmRegenerateExplanationResponse,
)
def regenerate_cm_explanation(
    payload: CmRegenerateExplanationRequest,
    _claims: dict = Depends(get_teacher_claims),
    settings: Settings = Depends(get_settings),
) -> CmRegenerateExplanationResponse:
    """Regenerate just the explanation for a single level before publishing."""
    try:
        explanation, model_name = regenerate_classmind_explanation_with_gemini(
            student_group=payload.student_group,
            semester=payload.semester,
            subject_name=payload.subject_name,
            topic_name=payload.topic_name,
            level=payload.level,
            settings=settings,
        )
    except (
        GeminiConfigError,
        GeminiQuotaOrPolicyError,
        GeminiGenerationError,
        GeminiServiceError,
    ) as exc:
        raise _handle_gemini_error(exc) from exc

    return CmRegenerateExplanationResponse(
        level=payload.level, explanation=explanation, model=model_name
    )


@router.post(
    "/lessons/regenerate-question",
    response_model=CmRegenerateQuestionResponse,
)
def regenerate_cm_question(
    payload: CmRegenerateQuestionRequest,
    _claims: dict = Depends(get_teacher_claims),
    settings: Settings = Depends(get_settings),
) -> CmRegenerateQuestionResponse:
    """Regenerate one MCQ question in a specific level tab."""
    try:
        q, model_name = regenerate_classmind_question_with_gemini(
            student_group=payload.student_group,
            semester=payload.semester,
            subject_name=payload.subject_name,
            topic_name=payload.topic_name,
            level=payload.level,
            explanation=payload.explanation,
            existing_questions=payload.existing_questions,
            settings=settings,
        )
    except (
        GeminiConfigError,
        GeminiQuotaOrPolicyError,
        GeminiGenerationError,
        GeminiServiceError,
    ) as exc:
        raise _handle_gemini_error(exc) from exc

    return CmRegenerateQuestionResponse(
        level=payload.level,
        question=q.model_copy(update={"id": f"q_{uuid.uuid4().hex[:8]}"}),
        model=model_name,
    )


@router.post(
    "/lessons",
    response_model=CmLessonTeacherResponse,
    status_code=status.HTTP_201_CREATED,
)
def publish_cm_lesson(
    payload: CmPublishLessonRequest,
    claims: dict = Depends(get_teacher_claims),
    db: Session = Depends(get_db),
) -> CmLessonTeacherResponse:
    """Validate and publish all three levels (Beginner, Intermediate, Advanced)."""
    teacher_id = str(claims.get("uid") or claims["sub"])
    subj = db.get(CmSubject, payload.subject_id)
    if subj is None:
        raise HTTPException(status_code=404, detail="Selected subject not found.")
    if subj.teacher_id != teacher_id:
        raise HTTPException(
            status_code=403,
            detail="You can publish lessons only to your own subjects.",
        )

    lesson_id = f"les_{uuid.uuid4().hex[:12]}"
    beginner_expl = payload.levels["Beginner"].explanation
    lesson = CmLesson(
        id=lesson_id,
        subject_id=subj.id,
        teacher_id=teacher_id,
        student_group=payload.student_group,
        semester=payload.semester,
        topic_name=payload.topic_name,
        difficulty="Beginner",
        explanation=beginner_expl,
        is_published=True,
    )
    db.add(lesson)

    for lvl_name in _LEVELS:
        lvl_data = payload.levels[lvl_name]
        lvl_id = f"{lesson_id}_{lvl_name.lower()[:3]}"
        db.add(
            CmLessonLevel(
                id=lvl_id,
                lesson_id=lesson_id,
                level=lvl_name,
                explanation=lvl_data.explanation,
            )
        )
        for idx, q in enumerate(lvl_data.questions, start=1):
            db.add(
                CmQuestion(
                    id=f"{lvl_id}_q{idx}",
                    lesson_id=lesson_id,
                    lesson_level_id=lvl_id,
                    order_index=idx,
                    question_text=q.question_text,
                    options=q.options.model_dump(),
                    correct_option=q.correct_option,
                    correct_explanation=q.correct_explanation,
                    wrong_reasons=q.wrong_reasons.model_dump(),
                )
            )
    db.commit()

    saved = db.scalar(
        select(CmLesson)
        .options(
            selectinload(CmLesson.levels).selectinload(CmLessonLevel.questions),
            selectinload(CmLesson.questions),
        )
        .where(CmLesson.id == lesson_id)
    )
    assert saved is not None
    return _lesson_to_teacher_response(saved, subj.name)


@router.get("/lessons", response_model=list[CmLessonTeacherResponse])
def list_teacher_cm_lessons(
    subject_id: str | None = Query(default=None),
    claims: dict = Depends(get_teacher_claims),
    db: Session = Depends(get_db),
) -> list[CmLessonTeacherResponse]:
    """List teacher's lessons (all 3 levels), optionally filtered by subject."""
    teacher_id = str(claims.get("uid") or claims["sub"])
    stmt = (
        select(CmLesson)
        .options(
            selectinload(CmLesson.levels).selectinload(CmLessonLevel.questions),
            selectinload(CmLesson.questions),
            selectinload(CmLesson.subject),
        )
        .where(CmLesson.teacher_id == teacher_id)
        .order_by(CmLesson.created_at.desc())
    )
    if subject_id:
        stmt = stmt.where(CmLesson.subject_id == subject_id)
    lessons = list(db.scalars(stmt).all())
    return [_lesson_to_teacher_response(les, les.subject.name) for les in lessons]


# ---------------------------------------------------------------------------
# Teacher Student Performance & Per-Lesson Analytics (Filter by Subject, Lesson, Level)
# ---------------------------------------------------------------------------


@router.get("/performance", response_model=CmTeacherPerformanceResponse)
def get_cm_teacher_performance(
    subject_id: str | None = Query(default=None),
    lesson_id: str | None = Query(default=None),
    level: LevelLiteral | None = Query(default=None),
    claims: dict = Depends(get_teacher_claims),
    db: Session = Depends(get_db),
) -> CmTeacherPerformanceResponse:
    """Return student attempts filtered by subject, lesson, and level + per-level analytics."""
    teacher_id = str(claims.get("uid") or claims["sub"])
    subjects = list_cm_subjects(claims=claims, db=db)
    subj_map = {s.id: s for s in subjects}

    lessons = list_teacher_cm_lessons(subject_id=subject_id, claims=claims, db=db)
    lesson_map = {les.id: les for les in lessons}

    stmt = (
        select(CmAttempt)
        .where(CmAttempt.teacher_id == teacher_id)
        .order_by(CmAttempt.submitted_at.desc())
    )
    if subject_id:
        stmt = stmt.where(CmAttempt.subject_id == subject_id)
    if lesson_id:
        stmt = stmt.where(CmAttempt.lesson_id == lesson_id)
    if level:
        stmt = stmt.where(CmAttempt.level == level)

    attempts = list(db.scalars(stmt).all())

    all_teacher_attempts = list(
        db.scalars(select(CmAttempt).where(CmAttempt.teacher_id == teacher_id)).all()
    )
    attempt_counts: Counter[tuple[str, str, str]] = Counter()
    all_by_lesson: dict[str, list[CmAttempt]] = defaultdict(list)
    for att in all_teacher_attempts:
        att_lvl = att.level if att.level in _LEVELS else "Beginner"
        attempt_counts[(att.student_id, att.lesson_id, att_lvl)] += 1
        if (not subject_id or att.subject_id == subject_id) and (
            not lesson_id or att.lesson_id == lesson_id
        ):
            all_by_lesson[att.lesson_id].append(att)

    rows: list[CmStudentPerformanceRow] = []
    for att in attempts:
        subj = subj_map.get(att.subject_id)
        les = lesson_map.get(att.lesson_id)
        att_lvl: LevelLiteral = (
            att.level if att.level in _LEVELS else "Beginner"
        )  # type: ignore[assignment]
        reviews = [CmAttemptQuestionReview.model_validate(item) for item in att.answers]
        wrong_qs = [r for r in reviews if not r.is_correct]
        rows.append(
            CmStudentPerformanceRow(
                attempt_id=att.id,
                student_id=att.student_id,
                student_name=att.student_name,
                subject_id=att.subject_id,
                subject_name=subj.name if subj else "Subject",
                lesson_id=att.lesson_id,
                lesson_topic=les.topic_name if les else "Lesson",
                level=att_lvl,
                score=att.score,
                total_questions=att.total_questions,
                percentage=att.percentage,
                ability_level=att.ability_level,  # type: ignore[arg-type]
                attempts_for_lesson=attempt_counts[
                    (att.student_id, att.lesson_id, att_lvl)
                ],
                submitted_at=att.submitted_at,
                wrong_questions=wrong_qs,
            )
        )

    target_lessons = (
        [lesson_map[lesson_id]]
        if (lesson_id and lesson_id in lesson_map)
        else lessons
    )
    lesson_analytics: list[CmLessonAnalyticsSummary] = []
    for les in target_lessons:
        raw_les_attempts = all_by_lesson.get(les.id, [])
        les_attempts = (
            [a for a in raw_les_attempts if a.level == level]
            if level
            else raw_les_attempts
        )
        subj = subj_map.get(les.subject_id)
        joined_count = subj.students_joined_count if subj else 0
        avg = (
            round(sum(a.percentage for a in les_attempts) / len(les_attempts), 1)
            if les_attempts
            else 0.0
        )

        by_lvl_avg: dict[LevelLiteral, float | None] = {}
        for lvl in _LEVELS:
            lvl_atts = [a for a in raw_les_attempts if a.level == lvl]
            by_lvl_avg[lvl] = (
                round(sum(a.percentage for a in lvl_atts) / len(lvl_atts), 1)
                if lvl_atts
                else None
            )

        miss_counter: Counter[str] = Counter()
        total_q_counter: Counter[str] = Counter()
        q_text_map: dict[str, str] = {}
        q_lvl_map: dict[str, LevelLiteral] = {}
        for att in les_attempts:
            att_lvl_val: LevelLiteral = (
                att.level if att.level in _LEVELS else "Beginner"
            )  # type: ignore[assignment]
            for ans in att.answers:
                qid = str(ans["question_id"])
                q_text_map[qid] = str(ans["question_text"])
                q_lvl_map[qid] = att_lvl_val
                total_q_counter[qid] += 1
                if not ans.get("is_correct"):
                    miss_counter[qid] += 1

        missed_list = [
            CmMostMissedQuestion(
                question_id=qid,
                question_text=q_text_map[qid],
                level=q_lvl_map.get(qid),
                wrong_count=count,
                total_attempts=total_q_counter[qid],
                miss_rate=round((count / total_q_counter[qid]) * 100, 1),
            )
            for qid, count in miss_counter.most_common(5)
        ]

        lesson_analytics.append(
            CmLessonAnalyticsSummary(
                lesson_id=les.id,
                lesson_topic=les.topic_name,
                subject_id=les.subject_id,
                subject_name=les.subject_name,
                students_joined=joined_count,
                attempts_count=len(les_attempts),
                average_score=avg,
                average_score_by_level=by_lvl_avg,
                most_missed_questions=missed_list,
            )
        )

    overall_avg = (
        round(sum(r.percentage for r in rows) / len(rows), 1) if rows else 0.0
    )

    return CmTeacherPerformanceResponse(
        subjects=subjects,
        lessons=lessons,
        rows=rows,
        lesson_analytics=lesson_analytics,
        overall_average=overall_avg,
        total_attempts=len(rows),
    )


# ---------------------------------------------------------------------------
# Student Join by Code + Level Selection + Learning Flow
# ---------------------------------------------------------------------------


@router.post("/student/join-by-code", response_model=CmStudentJoinResponse)
def student_join_subject_by_code(
    payload: CmStudentCodeJoinRequest,
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_optional_bearer),
    settings: Settings = Depends(get_settings),
    db: Session = Depends(get_db),
) -> CmStudentJoinResponse:
    """Validate 6-char subject code, remember student enrollment, and return subject + level status."""
    subj = db.scalar(
        select(CmSubject).where(CmSubject.join_code == payload.subject_code)
    )
    if subj is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Subject code '{payload.subject_code}' is invalid. Ask your teacher for the 6-character code.",
        )

    existing_claims: dict | None = None
    if credentials is not None:
        try:
            existing_claims = _decode_bearer_claims(request, credentials, settings)
        except HTTPException:
            existing_claims = None

    if existing_claims and existing_claims.get("role") == "student":
        student_id = str(existing_claims.get("uid") or existing_claims["sub"])
        student_name = payload.student_name or str(
            existing_claims.get("full_name") or existing_claims.get("name") or "Student"
        )
        token_to_return = credentials.credentials if credentials else ""
    else:
        student_id = f"cm_stu_{uuid.uuid4().hex[:12]}"
        student_name = payload.student_name
        token_to_return = create_access_token(
            subject_id=student_id,
            role="student",
            email=f"{student_id}@student.edumate.local",
            full_name=student_name,
            settings=settings,
        )

    student = db.get(CmStudent, student_id)
    if student is None:
        student = CmStudent(
            id=student_id,
            name=student_name,
            email=existing_claims.get("email") if existing_claims else None,
        )
        db.add(student)
        db.flush()
    else:
        student.name = student_name

    enrolled = db.scalar(
        select(CmEnrollment).where(
            CmEnrollment.student_id == student_id,
            CmEnrollment.subject_id == subj.id,
        )
    )
    if enrolled is None:
        enrolled = CmEnrollment(
            id=f"enr_{uuid.uuid4().hex[:12]}",
            student_id=student_id,
            subject_id=subj.id,
            selected_level=None,
        )
        db.add(enrolled)
    db.commit()

    lessons_count = int(
        db.scalar(
            select(func.count(CmLesson.id)).where(
                CmLesson.subject_id == subj.id, CmLesson.is_published.is_(True)
            )
        )
        or 0
    )
    students_count = int(
        db.scalar(
            select(func.count(CmEnrollment.id)).where(
                CmEnrollment.subject_id == subj.id
            )
        )
        or 0
    )

    return CmStudentJoinResponse(
        student_token=token_to_return,
        student_id=student_id,
        student_name=student_name,
        subject=_subject_to_response(
            subj,
            lessons_count=lessons_count,
            students_joined_count=students_count,
            selected_level=enrolled.selected_level,
        ),
    )


def _verify_student_enrolled_in_subject(
    db: Session,
    student_id: str,
    subject_id: str,
) -> tuple[CmSubject, CmEnrollment]:
    subj = db.get(CmSubject, subject_id)
    if subj is None:
        raise HTTPException(status_code=404, detail="Subject not found.")
    enrolled = db.scalar(
        select(CmEnrollment).where(
            CmEnrollment.student_id == student_id,
            CmEnrollment.subject_id == subject_id,
        )
    )
    if enrolled is None:
        raise HTTPException(
            status_code=403,
            detail="Join this subject with its 6-character code first.",
        )
    return subj, enrolled


@router.patch(
    "/student/subjects/{subject_id}/level",
    response_model=CmSubjectResponse,
)
def select_student_subject_level(
    subject_id: str,
    payload: CmStudentSelectLevelRequest,
    claims: dict = Depends(get_student_claims),
    db: Session = Depends(get_db),
) -> CmSubjectResponse:
    """Save or change the student's chosen level (Beginner/Intermediate/Advanced) for a subject."""
    student_id = str(claims.get("uid") or claims["sub"])
    subj, enrolled = _verify_student_enrolled_in_subject(db, student_id, subject_id)
    enrolled.selected_level = payload.level
    db.commit()

    lessons_count = int(
        db.scalar(
            select(func.count(CmLesson.id)).where(
                CmLesson.subject_id == subj.id, CmLesson.is_published.is_(True)
            )
        )
        or 0
    )
    return _subject_to_response(
        subj,
        lessons_count=lessons_count,
        selected_level=enrolled.selected_level,
    )


@router.get("/student/subjects", response_model=list[CmSubjectResponse])
def list_student_joined_subjects(
    claims: dict = Depends(get_student_claims),
    db: Session = Depends(get_db),
) -> list[CmSubjectResponse]:
    """Return all remembered subjects the student has joined along with chosen level."""
    student_id = str(claims.get("uid") or claims["sub"])
    enrollments = list(
        db.scalars(
            select(CmEnrollment)
            .options(selectinload(CmEnrollment.subject))
            .where(CmEnrollment.student_id == student_id)
            .order_by(CmEnrollment.joined_at.desc())
        ).all()
    )
    if not enrollments:
        return []

    subj_ids = [e.subject_id for e in enrollments]
    lesson_counts = dict(
        db.execute(
            select(CmLesson.subject_id, func.count(CmLesson.id))
            .where(CmLesson.subject_id.in_(subj_ids), CmLesson.is_published.is_(True))
            .group_by(CmLesson.subject_id)
        ).all()
    )
    return [
        _subject_to_response(
            enr.subject,
            lessons_count=int(lesson_counts.get(enr.subject_id, 0)),
            selected_level=enr.selected_level,
        )
        for enr in enrollments
    ]


@router.get(
    "/student/subjects/{subject_id}/lessons",
    response_model=CmStudentSubjectDetailResponse,
)
def list_student_subject_lessons(
    subject_id: str,
    claims: dict = Depends(get_student_claims),
    db: Session = Depends(get_db),
) -> CmStudentSubjectDetailResponse:
    """List lessons inside a joined subject for the student's chosen level."""
    student_id = str(claims.get("uid") or claims["sub"])
    subj, enrolled = _verify_student_enrolled_in_subject(db, student_id, subject_id)
    active_level: LevelLiteral = (
        enrolled.selected_level
        if enrolled.selected_level in _LEVELS
        else "Beginner"
    )  # type: ignore[assignment]

    lessons = list(
        db.scalars(
            select(CmLesson)
            .options(
                selectinload(CmLesson.levels).selectinload(CmLessonLevel.questions),
                selectinload(CmLesson.questions),
            )
            .where(CmLesson.subject_id == subj.id, CmLesson.is_published.is_(True))
            .order_by(CmLesson.created_at.asc())
        ).all()
    )
    lesson_ids = [les.id for les in lessons]
    prog_map = {
        p.lesson_id: p
        for p in db.scalars(
            select(CmLessonProgress).where(
                CmLessonProgress.student_id == student_id,
                CmLessonProgress.lesson_id.in_(lesson_ids or [""]),
                CmLessonProgress.level == active_level,
            )
        ).all()
    }
    attempts = list(
        db.scalars(
            select(CmAttempt)
            .where(
                CmAttempt.student_id == student_id,
                CmAttempt.lesson_id.in_(lesson_ids or [""]),
                CmAttempt.level == active_level,
            )
            .order_by(CmAttempt.submitted_at.desc())
        ).all()
    )
    attempts_by_lesson: dict[str, list[CmAttempt]] = defaultdict(list)
    for att in attempts:
        attempts_by_lesson[att.lesson_id].append(att)

    items: list[CmStudentSubjectLessonItem] = []
    for les in lessons:
        levels_map = _extract_levels_map(les)
        lvl_content = levels_map.get(active_level) or next(
            iter(levels_map.values()), None
        )
        q_count = len(lvl_content.questions) if lvl_content else 0

        prog = prog_map.get(les.id)
        les_attempts = attempts_by_lesson.get(les.id, [])
        has_read = bool(prog and prog.has_read)
        if les_attempts:
            item_status = "Quiz done"
            latest = les_attempts[0]
        elif has_read:
            item_status = "Read"
            latest = None
        else:
            item_status = "Not started"
            latest = None

        items.append(
            CmStudentSubjectLessonItem(
                id=les.id,
                subject_id=les.subject_id,
                topic_name=les.topic_name,
                student_group=(les.student_group or "Engineering"),  # type: ignore[arg-type]
                semester=les.semester,  # type: ignore[arg-type]
                active_level=active_level,
                question_count=q_count,
                status=item_status,
                has_read=has_read,
                latest_score=latest.score if latest else None,
                latest_total=latest.total_questions if latest else None,
                latest_percentage=latest.percentage if latest else None,
                attempts_count=len(les_attempts),
                created_at=les.created_at,
            )
        )

    return CmStudentSubjectDetailResponse(
        subject=_subject_to_response(
            subj,
            lessons_count=len(lessons),
            selected_level=enrolled.selected_level,
        ),
        selected_level=active_level,
        lessons=items,
    )


def _load_enrolled_lesson(
    db: Session, student_id: str, lesson_id: str
) -> tuple[CmLesson, CmSubject, CmEnrollment]:
    lesson = db.scalar(
        select(CmLesson)
        .options(
            selectinload(CmLesson.levels).selectinload(CmLessonLevel.questions),
            selectinload(CmLesson.questions),
            selectinload(CmLesson.subject),
        )
        .where(CmLesson.id == lesson_id, CmLesson.is_published.is_(True))
    )
    if lesson is None:
        raise HTTPException(status_code=404, detail="Lesson not found.")
    subj, enrolled = _verify_student_enrolled_in_subject(
        db, student_id, lesson.subject_id
    )
    return lesson, subj, enrolled


def _resolve_level_for_student(
    requested_level: LevelLiteral | None,
    enrolled: CmEnrollment,
) -> LevelLiteral:
    if requested_level in _LEVELS:
        return requested_level
    if enrolled.selected_level in _LEVELS:
        return enrolled.selected_level  # type: ignore[return-value]
    return "Beginner"


@router.get(
    "/student/lessons/{lesson_id}",
    response_model=CmStudentLessonDetailResponse,
)
def get_student_lesson_detail(
    lesson_id: str,
    level: LevelLiteral | None = Query(default=None),
    claims: dict = Depends(get_student_claims),
    db: Session = Depends(get_db),
) -> CmStudentLessonDetailResponse:
    """Load explanation + quiz questions for chosen level WITHOUT correct answers."""
    student_id = str(claims.get("uid") or claims["sub"])
    lesson, subj, enrolled = _load_enrolled_lesson(db, student_id, lesson_id)
    active_level = _resolve_level_for_student(level, enrolled)
    levels_map = _extract_levels_map(lesson)
    lvl_content = levels_map.get(active_level) or next(iter(levels_map.values()))

    prog = db.scalar(
        select(CmLessonProgress).where(
            CmLessonProgress.student_id == student_id,
            CmLessonProgress.lesson_id == lesson.id,
            CmLessonProgress.level == active_level,
        )
    )
    return CmStudentLessonDetailResponse(
        id=lesson.id,
        subject_id=lesson.subject_id,
        subject_name=subj.name,
        topic_name=lesson.topic_name,
        student_group=(lesson.student_group or "Engineering"),  # type: ignore[arg-type]
        semester=lesson.semester,  # type: ignore[arg-type]
        level=active_level,
        explanation=lvl_content.explanation,
        has_read=bool(prog and prog.has_read),
        questions=[
            CmStudentQuestionView(
                id=q.id,
                order_index=idx,
                question_text=q.question_text,
                options=q.options,
            )
            for idx, q in enumerate(lvl_content.questions, start=1)
        ],
    )


@router.post("/student/lessons/{lesson_id}/mark-read")
def mark_cm_lesson_read(
    lesson_id: str,
    level: LevelLiteral | None = Query(default=None),
    claims: dict = Depends(get_student_claims),
    db: Session = Depends(get_db),
) -> dict[str, bool | str]:
    """Unlock quiz once student confirms they finished reading the level's explanation."""
    student_id = str(claims.get("uid") or claims["sub"])
    lesson, _, enrolled = _load_enrolled_lesson(db, student_id, lesson_id)
    active_level = _resolve_level_for_student(level, enrolled)

    prog = db.scalar(
        select(CmLessonProgress).where(
            CmLessonProgress.student_id == student_id,
            CmLessonProgress.lesson_id == lesson.id,
            CmLessonProgress.level == active_level,
        )
    )
    now = datetime.now(timezone.utc)
    if prog is None:
        db.add(
            CmLessonProgress(
                id=f"prog_{uuid.uuid4().hex[:12]}",
                student_id=student_id,
                lesson_id=lesson.id,
                level=active_level,
                has_read=True,
                read_at=now,
            )
        )
    else:
        prog.has_read = True
        prog.read_at = prog.read_at or now
    db.commit()
    return {"has_read": True, "level": active_level}


def _require_lesson_read(
    db: Session, student_id: str, lesson_id: str, level: LevelLiteral
) -> None:
    prog = db.scalar(
        select(CmLessonProgress).where(
            CmLessonProgress.student_id == student_id,
            CmLessonProgress.lesson_id == lesson_id,
            CmLessonProgress.level == level,
        )
    )
    if prog is None or not prog.has_read:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Read the explanation for this level and tap 'I've finished reading, start quiz' first.",
        )


@router.post(
    "/student/lessons/{lesson_id}/check-answer",
    response_model=CmCheckAnswerResponse,
)
def check_cm_single_answer(
    lesson_id: str,
    payload: CmCheckAnswerRequest,
    claims: dict = Depends(get_student_claims),
    db: Session = Depends(get_db),
) -> CmCheckAnswerResponse:
    """Confirm one MCQ answer for the active level and return immediate feedback."""
    student_id = str(claims.get("uid") or claims["sub"])
    lesson, _, enrolled = _load_enrolled_lesson(db, student_id, lesson_id)
    active_level = _resolve_level_for_student(payload.level, enrolled)
    _require_lesson_read(db, student_id, lesson.id, active_level)

    levels_map = _extract_levels_map(lesson)
    lvl_content = levels_map.get(active_level) or next(iter(levels_map.values()))
    question = next(
        (q for q in lvl_content.questions if q.id == payload.question_id), None
    )
    if question is None:
        raise HTTPException(
            status_code=404, detail="Question not found in this lesson level."
        )

    is_correct = payload.selected_option == question.correct_option
    opt_dict = question.options.model_dump()
    wrong_dict = question.wrong_reasons.model_dump()
    correct_text = str(opt_dict.get(question.correct_option) or "")
    wrong_reason = (
        None if is_correct else str(wrong_dict.get(payload.selected_option) or "")
    )
    return CmCheckAnswerResponse(
        question_id=question.id,
        selected_option=payload.selected_option,
        is_correct=is_correct,
        correct_option=question.correct_option,
        correct_answer_text=correct_text,
        wrong_reason=wrong_reason,
        correct_explanation=question.correct_explanation,
    )


@router.post(
    "/student/lessons/{lesson_id}/submit",
    response_model=CmAttemptResultResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_cm_quiz(
    lesson_id: str,
    payload: CmSubmitQuizRequest,
    claims: dict = Depends(get_student_claims),
    db: Session = Depends(get_db),
) -> CmAttemptResultResponse:
    """Grade submitted answers on backend, compute ability level, and save attempt."""
    student_id = str(claims.get("uid") or claims["sub"])
    lesson, subj, enrolled = _load_enrolled_lesson(db, student_id, lesson_id)
    active_level = _resolve_level_for_student(payload.level, enrolled)
    _require_lesson_read(db, student_id, lesson.id, active_level)

    student = db.get(CmStudent, student_id)
    student_name = (
        student.name
        if student
        else str(claims.get("full_name") or claims.get("name") or "Student")
    )

    levels_map = _extract_levels_map(lesson)
    lvl_content = levels_map.get(active_level) or next(iter(levels_map.values()))

    answer_map = {a.question_id: a.selected_option for a in payload.answers}
    score = 0
    total = len(lvl_content.questions)
    review_items: list[CmAttemptQuestionReview] = []

    for q in lvl_content.questions:
        chosen = answer_map.get(q.id)
        if chosen is None:
            raise HTTPException(
                status_code=400,
                detail="Please answer every question before finishing the quiz.",
            )
        is_correct = chosen == q.correct_option
        if is_correct:
            score += 1
        wrong_dict = q.wrong_reasons.model_dump()
        review_items.append(
            CmAttemptQuestionReview(
                question_id=q.id,
                question_text=q.question_text,
                options=q.options,
                selected_option=chosen,
                correct_option=q.correct_option,
                is_correct=is_correct,
                wrong_reason=(None if is_correct else str(wrong_dict.get(chosen) or "")),
                correct_explanation=q.correct_explanation,
            )
        )

    percentage = round((score / total) * 100) if total > 0 else 0
    ability = _ability_for_percentage(percentage)

    attempt = CmAttempt(
        id=f"att_{uuid.uuid4().hex[:12]}",
        subject_id=subj.id,
        lesson_id=lesson.id,
        teacher_id=subj.teacher_id,
        student_id=student_id,
        student_name=student_name,
        level=active_level,
        score=score,
        total_questions=total,
        percentage=percentage,
        ability_level=ability,
        answers=[r.model_dump() for r in review_items],
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)

    return CmAttemptResultResponse(
        id=attempt.id,
        subject_id=subj.id,
        subject_name=subj.name,
        lesson_id=lesson.id,
        lesson_topic=lesson.topic_name,
        level=active_level,
        student_id=student_id,
        student_name=student_name,
        score=score,
        total_questions=total,
        percentage=percentage,
        ability_level=ability,
        answers=review_items,
        submitted_at=attempt.submitted_at,
    )
