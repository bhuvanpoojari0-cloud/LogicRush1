from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.deps import get_current_teacher, get_db
from app.models.lesson import Lesson, Subject
from app.models.user import Teacher
from app.schemas.lesson import SubjectCreateRequest, SubjectResponse
from app.services.firestore_service import save_subject_record

router = APIRouter(prefix="/subjects", tags=["Subjects"])


@router.get(
    "",
    response_model=list[SubjectResponse],
    summary="List subjects owned by the authenticated teacher",
)
def list_teacher_subjects(
    teacher: Teacher = Depends(get_current_teacher),
    db: Session = Depends(get_db),
) -> list[SubjectResponse]:
    """Return subjects created/owned by the authenticated teacher."""
    rows = db.execute(
        select(Subject, func.count(Lesson.id).label("lessons_count"))
        .outerjoin(Lesson, Lesson.subject_id == Subject.id)
        .where(Subject.teacher_id == teacher.id)
        .group_by(Subject.id)
        .order_by(Subject.name.asc(), Subject.grade_or_semester.asc())
    ).all()

    return [
        SubjectResponse(
            id=subj.id,
            name=subj.name,
            grade_or_semester=subj.grade_or_semester,
            description=subj.description,
            lessons_count=int(count),
            created_at=subj.created_at,
        )
        for subj, count in rows
    ]


@router.post(
    "",
    response_model=SubjectResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new subject owned by the authenticated teacher",
)
def create_subject(
    payload: SubjectCreateRequest,
    request: Request,
    teacher: Teacher = Depends(get_current_teacher),
    db: Session = Depends(get_db),
) -> SubjectResponse:
    """Create a subject strictly scoped to the authenticated teacher."""
    subject = Subject(
        teacher_id=teacher.id,
        name=payload.name,
        grade_or_semester=payload.grade_or_semester,
        description=payload.description.strip() if payload.description else None,
    )
    try:
        db.add(subject)
        db.commit()
        db.refresh(subject)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have a subject with this name and grade/semester.",
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Could not create subject: {exc}",
        ) from exc

    fb_user = getattr(request.state, "firebase_user", None)
    if isinstance(fb_user, dict) and fb_user.get("uid"):
        try:
            save_subject_record(
                str(fb_user["uid"]),
                subject.id,
                {
                    "id": subject.id,
                    "name": subject.name,
                    "grade_or_semester": subject.grade_or_semester,
                    "description": subject.description,
                },
            )
        except Exception:
            pass

    return SubjectResponse(
        id=subject.id,
        name=subject.name,
        grade_or_semester=subject.grade_or_semester,
        description=subject.description,
        lessons_count=0,
        created_at=subject.created_at,
    )
