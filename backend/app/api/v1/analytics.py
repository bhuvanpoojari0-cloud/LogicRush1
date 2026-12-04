from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_teacher, get_db
from app.models.user import Teacher
from app.schemas.analytics import (
    StudentDetailAnalyticsResponse,
    TeacherAnalyticsResponse,
)
from app.services.analytics_service import (
    get_student_detail_analytics,
    get_teacher_analytics,
)

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get(
    "/teacher",
    response_model=TeacherAnalyticsResponse,
    summary="Compute teacher class, subject, lesson, and student analytics",
)
def teacher_analytics(
    subject: str | None = Query(default=None),
    lesson_id: int | None = Query(default=None, gt=0),
    student_identifier: str | None = Query(default=None),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    teacher: Teacher = Depends(get_current_teacher),
    db: Session = Depends(get_db),
) -> TeacherAnalyticsResponse:
    """Return real-time teacher analytics scoped strictly to the authenticated teacher."""
    return get_teacher_analytics(
        db=db,
        teacher=teacher,
        subject=subject,
        lesson_id=lesson_id,
        student_identifier=student_identifier,
        date_from=date_from,
        date_to=date_to,
    )


@router.get(
    "/teacher/students/{student_identifier}",
    response_model=StudentDetailAnalyticsResponse,
    summary="Compute detailed analytics for an individual student",
)
def student_detail_analytics(
    student_identifier: str,
    subject: str | None = Query(default=None),
    lesson_id: int | None = Query(default=None, gt=0),
    date_from: date | None = Query(default=None),
    date_to: date | None = Query(default=None),
    teacher: Teacher = Depends(get_current_teacher),
    db: Session = Depends(get_db),
) -> StudentDetailAnalyticsResponse:
    """Return granular analytics for one student within the teacher's lessons."""
    detail = get_student_detail_analytics(
        db=db,
        teacher=teacher,
        student_identifier=student_identifier,
        subject=subject,
        lesson_id=lesson_id,
        date_from=date_from,
        date_to=date_to,
    )
    if detail is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No analytics records found for student '{student_identifier}'.",
        )
    return detail
