from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_student, get_current_teacher, get_db
from app.models.assessment import QuizAttempt
from app.models.lesson import (
    DifficultyLevel,
    Lesson,
    StudentEnrollment,
)
from app.models.user import Student, Teacher
from app.schemas.assessment import (
    DifficultyLiteral,
    QuizAttemptResponse,
    QuizQuestionPayload,
    QuizQuestionResult,
    QuizSubmitRequest,
    StudentQuizLoadResponse,
    TeacherQuizSummary,
)
from app.services.lesson_mapper import lesson_to_generated_content

router = APIRouter(prefix="/quizzes", tags=["Quizzes"])


def _verify_active_enrollment(
    db: Session,
    lesson_id: int,
    student: Student,
) -> tuple[Lesson, StudentEnrollment]:
    lesson = db.scalar(
        select(Lesson)
        .options(
            selectinload(Lesson.subject),
            selectinload(Lesson.access_code_record),
            selectinload(Lesson.difficulty_levels).selectinload(
                DifficultyLevel.quiz_questions
            ),
        )
        .where(Lesson.id == lesson_id)
    )
    if (
        lesson is None
        or lesson.access_code_record is None
        or not lesson.access_code_record.is_active
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Lesson is unavailable or access is disabled.",
        )

    enrollment = db.scalar(
        select(StudentEnrollment).where(
            StudentEnrollment.lesson_id == lesson.id,
            StudentEnrollment.student_id == student.id,
        )
    )
    if enrollment is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must join this lesson with a valid access code first.",
        )

    return lesson, enrollment


def _to_attempt_response(
    attempt: QuizAttempt,
    lesson: Lesson,
    student: Student,
) -> QuizAttemptResponse:
    total = attempt.total_questions
    percentage = round((attempt.score / total) * 100) if total > 0 else 0
    return QuizAttemptResponse(
        id=attempt.id,
        lesson_id=attempt.lesson_id,
        topic_name=lesson.topic_name,
        subject=lesson.subject.name,
        difficulty=attempt.difficulty,  # type: ignore[arg-type]
        student_id=student.id,
        student_name=student.full_name,
        student_identifier=student.email,
        score=attempt.score,
        total_questions=total,
        percentage=percentage,
        results=[QuizQuestionResult.model_validate(item) for item in attempt.answers],
        submitted_at=attempt.submitted_at,
    )


@router.get(
    "/teacher",
    response_model=list[TeacherQuizSummary],
    summary="Teacher view of generated quizzes for their own lessons",
)
def list_teacher_quizzes(
    teacher: Teacher = Depends(get_current_teacher),
    db: Session = Depends(get_db),
) -> list[TeacherQuizSummary]:
    """Return generated Easy, Intermediate, and Hard quizzes owned by the teacher."""
    lessons = list(
        db.scalars(
            select(Lesson)
            .options(
                selectinload(Lesson.subject),
                selectinload(Lesson.generated_content),
                selectinload(Lesson.difficulty_levels).selectinload(
                    DifficultyLevel.quiz_questions
                ),
            )
            .where(Lesson.teacher_id == teacher.id)
            .order_by(Lesson.created_at.desc())
        ).all()
    )
    counts_rows = db.execute(
        select(QuizAttempt.lesson_id, func.count(QuizAttempt.id))
        .join(Lesson, Lesson.id == QuizAttempt.lesson_id)
        .where(Lesson.teacher_id == teacher.id)
        .group_by(QuizAttempt.lesson_id)
    ).all()
    counts_map = {lid: int(cnt) for lid, cnt in counts_rows}

    summaries: list[TeacherQuizSummary] = []
    for lesson in lessons:
        content = lesson_to_generated_content(lesson)
        summaries.append(
            TeacherQuizSummary(
                lesson_id=lesson.id,
                topic_name=lesson.topic_name,
                subject=lesson.subject.name,
                grade_or_semester=lesson.grade_or_semester,
                easy=content.easy,
                intermediate=content.intermediate,
                hard=content.hard,
                attempts_count=counts_map.get(lesson.id, 0),
            )
        )
    return summaries


@router.get(
    "/lesson/{lesson_id}",
    response_model=StudentQuizLoadResponse,
    summary="Load sanitized quiz questions for an enrolled student",
)
def load_student_quiz(
    lesson_id: int,
    difficulty: DifficultyLiteral = Query(...),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> StudentQuizLoadResponse:
    """Return quiz questions and 4 options without exposing correct answers or explanations."""
    lesson, _ = _verify_active_enrollment(db, lesson_id, student)
    level = next(
        (lvl for lvl in lesson.difficulty_levels if lvl.level == difficulty),
        None,
    )
    if level is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Difficulty '{difficulty}' not found for lesson #{lesson_id}.",
        )

    ordered_questions = sorted(
        level.quiz_questions, key=lambda q: q.question_order
    )
    return StudentQuizLoadResponse(
        lesson_id=lesson.id,
        topic_name=lesson.topic_name,
        subject=lesson.subject.name,
        difficulty=difficulty,
        total_questions=len(ordered_questions),
        questions=[
            QuizQuestionPayload(
                question_index=q.question_order,
                question=q.question_text,
                options=list(q.options),
            )
            for q in ordered_questions
        ],
    )


@router.post(
    "/submit",
    response_model=QuizAttemptResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit student quiz answers and compute score on the backend",
)
def submit_quiz(
    payload: QuizSubmitRequest,
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> QuizAttemptResponse:
    """Grade student answers strictly against QuizQuestion rows and save the attempt."""
    lesson, enrollment = _verify_active_enrollment(db, payload.lesson_id, student)
    level = next(
        (lvl for lvl in lesson.difficulty_levels if lvl.level == payload.difficulty),
        None,
    )
    if level is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Difficulty '{payload.difficulty}' not found.",
        )

    ordered_questions = sorted(
        level.quiz_questions, key=lambda q: q.question_order
    )

    submitted_by_index: dict[int, str] = {}
    for item in payload.answers:
        if item.question_index >= len(ordered_questions):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=f"Invalid question_index: {item.question_index}.",
            )
        submitted_by_index[item.question_index] = item.selected_answer.strip()

    score = 0
    graded_results: list[QuizQuestionResult] = []
    for idx, q in enumerate(ordered_questions):
        selected = submitted_by_index.get(idx)
        is_correct = selected is not None and selected == q.correct_answer
        if is_correct:
            score += 1
        graded_results.append(
            QuizQuestionResult(
                question_index=idx,
                question=q.question_text,
                options=list(q.options),
                selected_answer=selected,
                correct_answer=q.correct_answer,
                is_correct=is_correct,
                explanation=q.explanation,
            )
        )

    attempt = QuizAttempt(
        lesson_id=lesson.id,
        student_id=student.id,
        difficulty=payload.difficulty,
        score=score,
        total_questions=len(ordered_questions),
        answers=[item.model_dump(mode="json") for item in graded_results],
    )

    now = datetime.now(timezone.utc)
    if payload.difficulty == "easy":
        enrollment.easy_completed = True
    elif payload.difficulty == "intermediate":
        enrollment.intermediate_completed = True
    elif payload.difficulty == "hard":
        enrollment.hard_completed = True

    if all(
        [
            enrollment.summary_completed,
            enrollment.explanation_completed,
            enrollment.easy_completed,
            enrollment.intermediate_completed,
            enrollment.hard_completed,
        ]
    ):
        enrollment.is_completed = True
        if enrollment.completed_at is None:
            enrollment.completed_at = now
    enrollment.last_accessed_at = now

    try:
        db.add(attempt)
        db.commit()
        db.refresh(attempt)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not save quiz attempt: {exc}",
        ) from exc

    return _to_attempt_response(attempt, lesson, student)


@router.get(
    "/student/attempts",
    response_model=list[QuizAttemptResponse],
    summary="List graded quiz attempts for the authenticated student",
)
def list_student_quiz_attempts(
    lesson_id: int | None = Query(default=None, gt=0),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> list[QuizAttemptResponse]:
    """Return previously submitted quiz attempts owned by the authenticated student."""
    stmt = (
        select(QuizAttempt, Lesson)
        .join(Lesson, Lesson.id == QuizAttempt.lesson_id)
        .options(selectinload(Lesson.subject))
        .where(QuizAttempt.student_id == student.id)
    )
    if lesson_id is not None:
        stmt = stmt.where(QuizAttempt.lesson_id == lesson_id)

    rows = db.execute(stmt.order_by(QuizAttempt.submitted_at.desc())).all()
    return [_to_attempt_response(attempt, lesson, student) for attempt, lesson in rows]


@router.get(
    "/attempts",
    response_model=list[QuizAttemptResponse],
    summary="Teacher view of graded quiz attempts for their own lessons",
)
def list_teacher_quiz_attempts(
    lesson_id: int | None = Query(default=None, gt=0),
    student_id: int | None = Query(default=None, gt=0),
    teacher: Teacher = Depends(get_current_teacher),
    db: Session = Depends(get_db),
) -> list[QuizAttemptResponse]:
    """Return submitted quiz attempts scoped to lessons owned by the teacher."""
    stmt = (
        select(QuizAttempt, Lesson, Student)
        .join(Lesson, Lesson.id == QuizAttempt.lesson_id)
        .join(Student, Student.id == QuizAttempt.student_id)
        .options(selectinload(Lesson.subject))
        .where(Lesson.teacher_id == teacher.id)
    )
    if lesson_id is not None:
        stmt = stmt.where(QuizAttempt.lesson_id == lesson_id)
    if student_id is not None:
        stmt = stmt.where(QuizAttempt.student_id == student_id)

    rows = db.execute(stmt.order_by(QuizAttempt.submitted_at.desc())).all()
    return [
        _to_attempt_response(attempt, lesson, student)
        for attempt, lesson, student in rows
    ]
