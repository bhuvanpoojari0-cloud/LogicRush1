from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_student, get_current_teacher, get_db
from app.models.assessment import Assignment, AssignmentSubmission
from app.models.lesson import Lesson, LessonAccessCode, StudentEnrollment
from app.models.user import Student, Teacher
from app.schemas.assessment import (
    AssignmentCreateRequest,
    AssignmentResponse,
    AssignmentSubmissionResponse,
    GradeSubmissionRequest,
    StudentAssignmentItem,
    StudentAssignmentSubmissionRequest,
)

router = APIRouter(prefix="/assignments", tags=["Assignments"])


def _to_submission_response(
    sub: AssignmentSubmission,
    student: Student,
    max_marks: int,
) -> AssignmentSubmissionResponse:
    return AssignmentSubmissionResponse(
        id=sub.id,
        assignment_id=sub.assignment_id,
        student_id=student.id,
        student_name=student.full_name,
        student_identifier=student.email,
        submission_text=sub.submission_text,
        marks_awarded=sub.marks_awarded,
        max_marks=max_marks,
        feedback=sub.feedback,
        submitted_at=sub.submitted_at,
        graded_at=sub.graded_at,
    )


@router.post(
    "",
    response_model=AssignmentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a written assignment for one of the teacher's own lessons",
)
def create_assignment(
    payload: AssignmentCreateRequest,
    teacher: Teacher = Depends(get_current_teacher),
    db: Session = Depends(get_db),
) -> AssignmentResponse:
    """Create a teacher assignment attached to a lesson owned by the teacher."""
    lesson = db.scalar(
        select(Lesson)
        .options(selectinload(Lesson.subject))
        .where(Lesson.id == payload.lesson_id)
    )
    if lesson is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lesson #{payload.lesson_id} not found.",
        )
    if lesson.teacher_id != teacher.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only create assignments for your own lessons.",
        )

    assignment = Assignment(
        lesson_id=lesson.id,
        teacher_id=teacher.id,
        title=payload.title,
        instructions=payload.instructions,
        max_marks=payload.max_marks,
        due_at=payload.due_at,
    )
    try:
        db.add(assignment)
        db.commit()
        db.refresh(assignment)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not create assignment: {exc}",
        ) from exc

    return AssignmentResponse(
        id=assignment.id,
        lesson_id=lesson.id,
        lesson_topic=lesson.topic_name,
        subject=lesson.subject.name,
        title=assignment.title,
        instructions=assignment.instructions,
        max_marks=assignment.max_marks,
        due_at=assignment.due_at,
        submissions_count=0,
        graded_count=0,
        created_at=assignment.created_at,
    )


@router.get(
    "",
    response_model=list[AssignmentResponse],
    summary="Teacher list of assignments owned by the authenticated teacher",
)
def list_teacher_assignments(
    teacher: Teacher = Depends(get_current_teacher),
    db: Session = Depends(get_db),
) -> list[AssignmentResponse]:
    """Return assignments created by the authenticated teacher."""
    rows = db.execute(
        select(Assignment, Lesson)
        .join(Lesson, Lesson.id == Assignment.lesson_id)
        .options(
            selectinload(Lesson.subject),
            selectinload(Assignment.submissions),
        )
        .where(Assignment.teacher_id == teacher.id)
        .order_by(Assignment.created_at.desc())
    ).all()

    results: list[AssignmentResponse] = []
    for assignment, lesson in rows:
        submissions = assignment.submissions
        graded = sum(1 for s in submissions if s.marks_awarded is not None)
        results.append(
            AssignmentResponse(
                id=assignment.id,
                lesson_id=lesson.id,
                lesson_topic=lesson.topic_name,
                subject=lesson.subject.name,
                title=assignment.title,
                instructions=assignment.instructions,
                max_marks=assignment.max_marks,
                due_at=assignment.due_at,
                submissions_count=len(submissions),
                graded_count=graded,
                created_at=assignment.created_at,
            )
        )
    return results


@router.get(
    "/{assignment_id}/submissions",
    response_model=list[AssignmentSubmissionResponse],
    summary="View student submissions for an owned assignment",
)
def list_assignment_submissions(
    assignment_id: int,
    teacher: Teacher = Depends(get_current_teacher),
    db: Session = Depends(get_db),
) -> list[AssignmentSubmissionResponse]:
    """Return all student submissions for an assignment owned by the teacher."""
    assignment = db.get(Assignment, assignment_id)
    if assignment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Assignment #{assignment_id} not found.",
        )
    if assignment.teacher_id != teacher.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only view submissions for your own assignments.",
        )

    submissions = db.scalars(
        select(AssignmentSubmission)
        .options(selectinload(AssignmentSubmission.student))
        .where(AssignmentSubmission.assignment_id == assignment.id)
        .order_by(AssignmentSubmission.submitted_at.desc())
    ).all()
    return [
        _to_submission_response(item, item.student, assignment.max_marks)
        for item in submissions
    ]


@router.patch(
    "/submissions/{submission_id}/grade",
    response_model=AssignmentSubmissionResponse,
    summary="Enter marks and feedback for a student's written assignment",
)
def grade_assignment_submission(
    submission_id: int,
    payload: GradeSubmissionRequest,
    teacher: Teacher = Depends(get_current_teacher),
    db: Session = Depends(get_db),
) -> AssignmentSubmissionResponse:
    """Award marks (validated against max_marks) for a submission on an owned assignment."""
    submission = db.scalar(
        select(AssignmentSubmission)
        .options(
            selectinload(AssignmentSubmission.assignment),
            selectinload(AssignmentSubmission.student),
        )
        .where(AssignmentSubmission.id == submission_id)
    )
    if submission is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Submission #{submission_id} not found.",
        )

    assignment = submission.assignment
    if assignment.teacher_id != teacher.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only grade submissions for your own assignments.",
        )

    if payload.marks_awarded > assignment.max_marks:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"marks_awarded ({payload.marks_awarded}) cannot exceed max_marks ({assignment.max_marks}).",
        )

    submission.marks_awarded = payload.marks_awarded
    submission.feedback = payload.feedback.strip() if payload.feedback else None
    submission.graded_at = datetime.now(timezone.utc)

    try:
        db.commit()
        db.refresh(submission)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not save grade: {exc}",
        ) from exc

    return _to_submission_response(
        submission, submission.student, assignment.max_marks
    )


@router.get(
    "/student",
    response_model=list[StudentAssignmentItem],
    summary="List assignments for the authenticated student's active joined lessons",
)
def list_student_assignments(
    lesson_id: int | None = Query(default=None, gt=0),
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> list[StudentAssignmentItem]:
    """Return written assignments for active lessons the student has joined."""
    enroll_stmt = (
        select(StudentEnrollment.lesson_id)
        .join(
            LessonAccessCode,
            LessonAccessCode.lesson_id == StudentEnrollment.lesson_id,
        )
        .where(
            StudentEnrollment.student_id == student.id,
            LessonAccessCode.is_active.is_(True),
        )
    )
    if lesson_id is not None:
        enroll_stmt = enroll_stmt.where(StudentEnrollment.lesson_id == lesson_id)

    enrolled_lesson_ids = list(db.scalars(enroll_stmt).all())
    if not enrolled_lesson_ids:
        return []

    rows = db.execute(
        select(Assignment, Lesson)
        .join(Lesson, Lesson.id == Assignment.lesson_id)
        .options(selectinload(Lesson.subject))
        .where(Assignment.lesson_id.in_(enrolled_lesson_ids))
        .order_by(Assignment.due_at.asc())
    ).all()

    assignment_ids = [a.id for a, _ in rows]
    submissions_by_assignment: dict[int, AssignmentSubmission] = {}
    if assignment_ids:
        subs = db.scalars(
            select(AssignmentSubmission).where(
                AssignmentSubmission.assignment_id.in_(assignment_ids),
                AssignmentSubmission.student_id == student.id,
            )
        ).all()
        submissions_by_assignment = {s.assignment_id: s for s in subs}

    return [
        StudentAssignmentItem(
            id=assignment.id,
            lesson_id=lesson.id,
            lesson_topic=lesson.topic_name,
            subject=lesson.subject.name,
            title=assignment.title,
            instructions=assignment.instructions,
            max_marks=assignment.max_marks,
            due_at=assignment.due_at,
            submission=(
                _to_submission_response(
                    submissions_by_assignment[assignment.id],
                    student,
                    assignment.max_marks,
                )
                if assignment.id in submissions_by_assignment
                else None
            ),
        )
        for assignment, lesson in rows
    ]


@router.post(
    "/{assignment_id}/submit",
    response_model=AssignmentSubmissionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a written assignment as an authenticated enrolled student",
)
def submit_student_assignment(
    assignment_id: int,
    payload: StudentAssignmentSubmissionRequest,
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
) -> AssignmentSubmissionResponse:
    """Store a student's written assignment submission after verifying enrollment."""
    assignment = db.get(Assignment, assignment_id)
    if assignment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Assignment #{assignment_id} not found.",
        )

    access_rec = db.scalar(
        select(LessonAccessCode).where(
            LessonAccessCode.lesson_id == assignment.lesson_id
        )
    )
    if access_rec is None or not access_rec.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Lesson is unavailable or access is disabled.",
        )

    enrollment = db.scalar(
        select(StudentEnrollment).where(
            StudentEnrollment.lesson_id == assignment.lesson_id,
            StudentEnrollment.student_id == student.id,
        )
    )
    if enrollment is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You must join this lesson before submitting its assignment.",
        )

    existing = db.scalar(
        select(AssignmentSubmission).where(
            AssignmentSubmission.assignment_id == assignment.id,
            AssignmentSubmission.student_id == student.id,
        )
    )
    if existing is not None and existing.marks_awarded is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This submission has already been graded by your teacher.",
        )

    now = datetime.now(timezone.utc)
    if existing is None:
        submission = AssignmentSubmission(
            assignment_id=assignment.id,
            student_id=student.id,
            submission_text=payload.submission_text,
            submitted_at=now,
        )
        db.add(submission)
    else:
        existing.submission_text = payload.submission_text
        existing.submitted_at = now
        submission = existing

    try:
        db.commit()
        db.refresh(submission)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not save assignment submission: {exc}",
        ) from exc

    return _to_submission_response(submission, student, assignment.max_marks)
