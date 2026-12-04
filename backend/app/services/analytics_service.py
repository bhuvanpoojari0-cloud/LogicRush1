from collections import defaultdict
from datetime import date, datetime, time, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.assessment import Assignment, AssignmentSubmission, QuizAttempt
from app.models.lesson import Lesson, StudentEnrollment
from app.models.user import Student, Teacher
from app.schemas.analytics import (
    AnalyticsFilterOptions,
    AnalyticsLessonOption,
    AnalyticsStudentOption,
    AnalyticsSummaryKPIs,
    DifficultyPerformanceItem,
    LessonPerformanceItem,
    MissedQuestionStat,
    StudentAssignmentRecord,
    StudentDetailAnalyticsResponse,
    StudentLessonProgressRecord,
    StudentPerformanceRow,
    SubjectPerformanceItem,
    TeacherAnalyticsResponse,
    WeakTopicItem,
)
from app.schemas.assessment import QuizAttemptResponse, QuizQuestionResult

DIFFICULTIES: tuple[str, ...] = ("easy", "intermediate", "hard")
WEAK_TOPIC_ACCURACY_THRESHOLD = 75.0
NEEDS_EXPLANATION_THRESHOLD = 60.0


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _in_date_range(
    dt: datetime,
    date_from: date | None,
    date_to: date | None,
) -> bool:
    utc_dt = _ensure_utc(dt)
    if date_from is not None:
        start = datetime.combine(date_from, time.min, tzinfo=timezone.utc)
        if utc_dt < start:
            return False
    if date_to is not None:
        end = datetime.combine(date_to, time.max, tzinfo=timezone.utc)
        if utc_dt > end:
            return False
    return True


def _attempt_pct(attempt: QuizAttempt) -> float:
    if attempt.total_questions <= 0:
        return 0.0
    return round((attempt.score / attempt.total_questions) * 100.0, 1)


def _avg(values: list[float]) -> float | None:
    if not values:
        return None
    return round(sum(values) / len(values), 1)


def _progress_percent(enrollment: StudentEnrollment) -> int:
    if enrollment.is_completed:
        return 100
    flags = [
        enrollment.summary_completed,
        enrollment.explanation_completed,
        enrollment.easy_completed,
        enrollment.intermediate_completed,
        enrollment.hard_completed,
    ]
    return sum(1 for done in flags if done) * 20


def _compute_weak_topics(
    attempts: list[QuizAttempt],
    lessons_by_id: dict[int, Lesson],
) -> list[WeakTopicItem]:
    attempts_by_lesson: dict[int, list[QuizAttempt]] = defaultdict(list)
    for attempt in attempts:
        attempts_by_lesson[attempt.lesson_id].append(attempt)

    weak_topics: list[WeakTopicItem] = []
    for lesson_id, lesson_attempts in attempts_by_lesson.items():
        lesson = lessons_by_id.get(lesson_id)
        if lesson is None:
            continue

        total_answered = 0
        incorrect_count = 0
        diff_totals: dict[str, list[int]] = defaultdict(lambda: [0, 0])
        question_stats: dict[tuple[str, str], list[int]] = defaultdict(
            lambda: [0, 0]
        )

        for attempt in lesson_attempts:
            for item in attempt.answers:
                is_correct = bool(item.get("is_correct"))
                q_text = str(item.get("question", "")).strip()
                total_answered += 1
                diff_totals[attempt.difficulty][1] += 1
                if not is_correct:
                    incorrect_count += 1
                    diff_totals[attempt.difficulty][0] += 1
                if q_text:
                    key = (attempt.difficulty, q_text)
                    question_stats[key][1] += 1
                    if not is_correct:
                        question_stats[key][0] += 1

        if total_answered == 0:
            continue

        accuracy = round(
            ((total_answered - incorrect_count) / total_answered) * 100.0, 1
        )
        if accuracy >= WEAK_TOPIC_ACCURACY_THRESHOLD:
            continue

        weakest_diff: str | None = None
        lowest_diff_acc = 101.0
        for diff, (wrong, total) in diff_totals.items():
            if total > 0:
                diff_acc = ((total - wrong) / total) * 100.0
                if diff_acc < lowest_diff_acc:
                    lowest_diff_acc = diff_acc
                    weakest_diff = diff

        missed_questions = [
            MissedQuestionStat(
                question=q_text,
                difficulty=diff,
                incorrect_count=wrong,
                total_count=total,
            )
            for (diff, q_text), (wrong, total) in question_stats.items()
            if wrong > 0
        ]
        missed_questions.sort(
            key=lambda m: (-m.incorrect_count, m.difficulty, m.question)
        )

        recommendation = (
            "Needs More Explanation"
            if accuracy < NEEDS_EXPLANATION_THRESHOLD
            else "Needs Additional Practice"
        )

        weak_topics.append(
            WeakTopicItem(
                lesson_id=lesson.id,
                topic_name=lesson.topic_name,
                subject=lesson.subject.name,
                subtopics=lesson.subtopics,
                attempts_count=len(lesson_attempts),
                total_questions_answered=total_answered,
                incorrect_answers=incorrect_count,
                accuracy_percentage=accuracy,
                recommendation=recommendation,
                weakest_difficulty=weakest_diff,
                most_missed_questions=missed_questions[:5],
            )
        )

    weak_topics.sort(key=lambda w: (w.accuracy_percentage, -w.incorrect_answers))
    return weak_topics


def _compute_student_rows(
    enrollments: list[StudentEnrollment],
    attempts: list[QuizAttempt],
    assignments_by_lesson: dict[int, list[Assignment]],
    submissions: list[AssignmentSubmission],
    lessons_by_id: dict[int, Lesson],
    students_by_id: dict[int, Student],
) -> list[StudentPerformanceRow]:
    student_enrollments: dict[int, list[StudentEnrollment]] = defaultdict(list)
    for enr in enrollments:
        student_enrollments[enr.student_id].append(enr)

    student_attempts: dict[int, list[QuizAttempt]] = defaultdict(list)
    for att in attempts:
        student_attempts[att.student_id].append(att)

    assignments_by_id: dict[int, Assignment] = {
        a.id: a
        for lesson_assigns in assignments_by_lesson.values()
        for a in lesson_assigns
    }
    student_submissions: dict[int, list[AssignmentSubmission]] = defaultdict(list)
    for sub in submissions:
        student_submissions[sub.student_id].append(sub)

    all_student_ids = sorted(
        set(student_enrollments.keys())
        | set(student_attempts.keys())
        | set(student_submissions.keys())
    )

    rows: list[StudentPerformanceRow] = []
    for sid in all_student_ids:
        student = students_by_id.get(sid)
        if student is None:
            continue

        enrs = student_enrollments.get(sid, [])
        atts = student_attempts.get(sid, [])
        subs = student_submissions.get(sid, [])

        subjects = sorted(
            {
                lessons_by_id[e.lesson_id].subject.name
                for e in enrs
                if e.lesson_id in lessons_by_id
            }
            | {
                lessons_by_id[a.lesson_id].subject.name
                for a in atts
                if a.lesson_id in lessons_by_id
            }
        )
        completed_lessons = sum(1 for e in enrs if e.is_completed)

        scores_by_diff: dict[str, list[float]] = defaultdict(list)
        all_quiz_scores: list[float] = []
        for att in atts:
            pct = _attempt_pct(att)
            scores_by_diff[att.difficulty].append(pct)
            all_quiz_scores.append(pct)

        marks_awarded = 0
        marks_total = 0
        for sub in subs:
            if sub.marks_awarded is not None:
                assignment = assignments_by_id.get(sub.assignment_id)
                if assignment is not None:
                    marks_awarded += sub.marks_awarded
                    marks_total += assignment.max_marks

        assignment_pct = (
            round((marks_awarded / marks_total) * 100.0, 1)
            if marks_total > 0
            else None
        )

        overall_components: list[float] = []
        quiz_avg = _avg(all_quiz_scores)
        if quiz_avg is not None:
            overall_components.append(quiz_avg)
        if assignment_pct is not None:
            overall_components.append(assignment_pct)

        rows.append(
            StudentPerformanceRow(
                student_name=student.full_name,
                student_identifier=student.email,
                joined_subjects=subjects,
                joined_lessons_count=len({e.lesson_id for e in enrs}),
                completed_lessons_count=completed_lessons,
                easy_quiz_score=_avg(scores_by_diff["easy"]),
                intermediate_quiz_score=_avg(scores_by_diff["intermediate"]),
                hard_quiz_score=_avg(scores_by_diff["hard"]),
                assignment_marks_awarded=marks_awarded,
                assignment_marks_total=marks_total,
                assignment_score_percentage=assignment_pct,
                overall_performance=_avg(overall_components),
            )
        )

    rows.sort(
        key=lambda r: (
            -(r.overall_performance if r.overall_performance is not None else -1.0),
            r.student_name.lower(),
        )
    )
    return rows


def get_teacher_analytics(
    db: Session,
    teacher: Teacher,
    subject: str | None = None,
    lesson_id: int | None = None,
    student_identifier: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
) -> TeacherAnalyticsResponse:
    """Compute real-time analytics strictly scoped to lessons owned by the teacher."""
    all_lessons = list(
        db.scalars(
            select(Lesson)
            .options(selectinload(Lesson.subject))
            .where(Lesson.teacher_id == teacher.id)
            .order_by(Lesson.created_at.desc())
        ).all()
    )
    owned_lesson_ids = {lesson.id for lesson in all_lessons}
    lessons_by_id = {lesson.id: lesson for lesson in all_lessons}

    if not owned_lesson_ids:
        return TeacherAnalyticsResponse(
            kpis=AnalyticsSummaryKPIs(
                total_enrolled_students=0,
                total_quiz_attempts=0,
                average_class_score=None,
                highest_score=None,
                lowest_score=None,
                assignment_completion_percentage=None,
            ),
            difficulty_performance=[
                DifficultyPerformanceItem(
                    difficulty=d,  # type: ignore[arg-type]
                    attempts_count=0,
                    average_score=None,
                )
                for d in DIFFICULTIES
            ],
            subject_performance=[],
            lesson_performance=[],
            weak_topics=[],
            students=[],
            filter_options=AnalyticsFilterOptions(
                subjects=[], lessons=[], students=[]
            ),
        )

    all_enrollments = list(
        db.scalars(
            select(StudentEnrollment)
            .options(selectinload(StudentEnrollment.student))
            .where(StudentEnrollment.lesson_id.in_(owned_lesson_ids))
        ).all()
    )
    all_attempts = list(
        db.scalars(
            select(QuizAttempt)
            .options(selectinload(QuizAttempt.student))
            .where(QuizAttempt.lesson_id.in_(owned_lesson_ids))
        ).all()
    )
    all_assignments = list(
        db.scalars(
            select(Assignment).where(Assignment.lesson_id.in_(owned_lesson_ids))
        ).all()
    )
    owned_assignment_ids = {a.id for a in all_assignments}
    all_submissions = (
        list(
            db.scalars(
                select(AssignmentSubmission)
                .options(selectinload(AssignmentSubmission.student))
                .where(
                    AssignmentSubmission.assignment_id.in_(owned_assignment_ids)
                )
            ).all()
        )
        if owned_assignment_ids
        else []
    )

    students_by_id: dict[int, Student] = {}
    for enr in all_enrollments:
        students_by_id[enr.student_id] = enr.student
    for att in all_attempts:
        students_by_id[att.student_id] = att.student
    for sub in all_submissions:
        students_by_id[sub.student_id] = sub.student

    filter_options = AnalyticsFilterOptions(
        subjects=sorted({lesson.subject.name for lesson in all_lessons}),
        lessons=[
            AnalyticsLessonOption(
                id=lesson.id,
                topic_name=lesson.topic_name,
                subject=lesson.subject.name,
            )
            for lesson in all_lessons
        ],
        students=[
            AnalyticsStudentOption(
                student_identifier=st.email,
                student_name=st.full_name,
            )
            for st in sorted(
                students_by_id.values(), key=lambda x: x.full_name.lower()
            )
        ],
    )

    norm_subject = subject.strip().lower() if subject and subject.strip() else None
    norm_student = (
        student_identifier.strip().lower()
        if student_identifier and student_identifier.strip()
        else None
    )

    matching_lessons = [
        lesson
        for lesson in all_lessons
        if (norm_subject is None or lesson.subject.name.lower() == norm_subject)
        and (lesson_id is None or lesson.id == lesson_id)
    ]
    matching_lesson_ids = {lesson.id for lesson in matching_lessons}

    def _matches_student(student_id: int) -> bool:
        if norm_student is None:
            return True
        st = students_by_id.get(student_id)
        return st is not None and st.email.lower() == norm_student

    filtered_enrollments = [
        enr
        for enr in all_enrollments
        if enr.lesson_id in matching_lesson_ids
        and _matches_student(enr.student_id)
        and _in_date_range(enr.joined_at, date_from, date_to)
    ]

    filtered_attempts = [
        att
        for att in all_attempts
        if att.lesson_id in matching_lesson_ids
        and _matches_student(att.student_id)
        and _in_date_range(att.submitted_at, date_from, date_to)
    ]

    filtered_assignments = [
        a for a in all_assignments if a.lesson_id in matching_lesson_ids
    ]
    filtered_assignment_ids = {a.id for a in filtered_assignments}

    filtered_submissions = [
        sub
        for sub in all_submissions
        if sub.assignment_id in filtered_assignment_ids
        and _matches_student(sub.student_id)
        and _in_date_range(sub.submitted_at, date_from, date_to)
    ]

    enrolled_student_ids = {enr.student_id for enr in filtered_enrollments}
    attempt_percentages = [_attempt_pct(att) for att in filtered_attempts]

    assignments_by_lesson: dict[int, list[Assignment]] = defaultdict(list)
    for a in filtered_assignments:
        assignments_by_lesson[a.lesson_id].append(a)

    enrollments_by_lesson: dict[int, set[int]] = defaultdict(set)
    for enr in filtered_enrollments:
        enrollments_by_lesson[enr.lesson_id].add(enr.student_id)

    expected_submissions = sum(
        len(enrollments_by_lesson.get(a.lesson_id, set()))
        for a in filtered_assignments
    )

    assignment_completion_pct: float | None = None
    if expected_submissions > 0:
        assignment_completion_pct = round(
            min(100.0, (len(filtered_submissions) / expected_submissions) * 100.0),
            1,
        )

    kpis = AnalyticsSummaryKPIs(
        total_enrolled_students=len(enrolled_student_ids),
        total_quiz_attempts=len(filtered_attempts),
        average_class_score=_avg(attempt_percentages),
        highest_score=max(attempt_percentages) if attempt_percentages else None,
        lowest_score=min(attempt_percentages) if attempt_percentages else None,
        assignment_completion_percentage=assignment_completion_pct,
    )

    diff_buckets: dict[str, list[float]] = defaultdict(list)
    for att in filtered_attempts:
        diff_buckets[att.difficulty].append(_attempt_pct(att))

    difficulty_performance = [
        DifficultyPerformanceItem(
            difficulty=diff,  # type: ignore[arg-type]
            attempts_count=len(diff_buckets[diff]),
            average_score=_avg(diff_buckets[diff]),
        )
        for diff in DIFFICULTIES
    ]

    lessons_by_subject: dict[str, list[Lesson]] = defaultdict(list)
    for lesson in matching_lessons:
        lessons_by_subject[lesson.subject.name].append(lesson)

    subject_performance: list[SubjectPerformanceItem] = []
    for subj, subj_lessons in sorted(lessons_by_subject.items()):
        subj_lesson_ids = {l.id for l in subj_lessons}
        subj_enrs = [e for e in filtered_enrollments if e.lesson_id in subj_lesson_ids]
        subj_atts = [a for a in filtered_attempts if a.lesson_id in subj_lesson_ids]
        subj_pcts = [_attempt_pct(a) for a in subj_atts]
        comp_pct = (
            round(
                (sum(1 for e in subj_enrs if e.is_completed) / len(subj_enrs))
                * 100.0,
                1,
            )
            if subj_enrs
            else None
        )
        subject_performance.append(
            SubjectPerformanceItem(
                subject=subj,
                enrolled_students=len({e.student_id for e in subj_enrs}),
                lessons_count=len(subj_lessons),
                attempts_count=len(subj_atts),
                average_score=_avg(subj_pcts),
                completion_percentage=comp_pct,
            )
        )

    submissions_by_assignment: dict[int, list[AssignmentSubmission]] = defaultdict(
        list
    )
    for sub in filtered_submissions:
        submissions_by_assignment[sub.assignment_id].append(sub)

    lesson_performance: list[LessonPerformanceItem] = []
    for lesson in matching_lessons:
        l_enrs = [e for e in filtered_enrollments if e.lesson_id == lesson.id]
        l_atts = [a for a in filtered_attempts if a.lesson_id == lesson.id]
        l_assigns = assignments_by_lesson.get(lesson.id, [])
        l_expected = len(l_enrs) * len(l_assigns)
        l_submitted = sum(
            len(submissions_by_assignment[a.id]) for a in l_assigns
        )
        l_completed = sum(1 for e in l_enrs if e.is_completed)

        lesson_performance.append(
            LessonPerformanceItem(
                lesson_id=lesson.id,
                topic_name=lesson.topic_name,
                subject=lesson.subject.name,
                enrolled_students=len(l_enrs),
                completed_students=l_completed,
                completion_percentage=(
                    round((l_completed / len(l_enrs)) * 100.0, 1)
                    if l_enrs
                    else None
                ),
                attempts_count=len(l_atts),
                average_score=_avg([_attempt_pct(a) for a in l_atts]),
                assignment_completion_percentage=(
                    round(min(100.0, (l_submitted / l_expected) * 100.0), 1)
                    if l_expected > 0
                    else None
                ),
            )
        )

    weak_topics = _compute_weak_topics(filtered_attempts, lessons_by_id)
    student_rows = _compute_student_rows(
        filtered_enrollments,
        filtered_attempts,
        assignments_by_lesson,
        filtered_submissions,
        lessons_by_id,
        students_by_id,
    )

    return TeacherAnalyticsResponse(
        kpis=kpis,
        difficulty_performance=difficulty_performance,
        subject_performance=subject_performance,
        lesson_performance=lesson_performance,
        weak_topics=weak_topics,
        students=student_rows,
        filter_options=filter_options,
    )


def get_student_detail_analytics(
    db: Session,
    teacher: Teacher,
    student_identifier: str,
    subject: str | None = None,
    lesson_id: int | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
) -> StudentDetailAnalyticsResponse | None:
    """Return granular analytics for one student scoped strictly to teacher's lessons."""
    norm_student = student_identifier.strip().lower()
    student = db.scalar(select(Student).where(Student.email == norm_student))
    if student is None:
        return None

    all_lessons = list(
        db.scalars(
            select(Lesson)
            .options(selectinload(Lesson.subject))
            .where(Lesson.teacher_id == teacher.id)
        ).all()
    )
    lessons_by_id = {l.id: l for l in all_lessons}

    norm_subject = subject.strip().lower() if subject and subject.strip() else None
    matching_lesson_ids = {
        l.id
        for l in all_lessons
        if (norm_subject is None or l.subject.name.lower() == norm_subject)
        and (lesson_id is None or l.id == lesson_id)
    }
    if not matching_lesson_ids:
        return None

    enrollments = [
        enr
        for enr in db.scalars(
            select(StudentEnrollment).where(
                StudentEnrollment.student_id == student.id,
                StudentEnrollment.lesson_id.in_(matching_lesson_ids),
            )
        ).all()
        if _in_date_range(enr.joined_at, date_from, date_to)
    ]

    attempts = [
        att
        for att in db.scalars(
            select(QuizAttempt)
            .where(
                QuizAttempt.student_id == student.id,
                QuizAttempt.lesson_id.in_(matching_lesson_ids),
            )
            .order_by(QuizAttempt.submitted_at.desc())
        ).all()
        if _in_date_range(att.submitted_at, date_from, date_to)
    ]

    all_assignments = list(
        db.scalars(
            select(Assignment).where(
                Assignment.lesson_id.in_(matching_lesson_ids)
            )
        ).all()
    )
    assignments_by_lesson: dict[int, list[Assignment]] = defaultdict(list)
    for a in all_assignments:
        assignments_by_lesson[a.lesson_id].append(a)
    matching_assignment_ids = {a.id for a in all_assignments}

    submissions = (
        [
            sub
            for sub in db.scalars(
                select(AssignmentSubmission).where(
                    AssignmentSubmission.student_id == student.id,
                    AssignmentSubmission.assignment_id.in_(
                        matching_assignment_ids
                    ),
                )
            ).all()
            if _in_date_range(sub.submitted_at, date_from, date_to)
        ]
        if matching_assignment_ids
        else []
    )

    if not enrollments and not attempts and not submissions:
        return None

    student_rows = _compute_student_rows(
        enrollments,
        attempts,
        assignments_by_lesson,
        submissions,
        lessons_by_id,
        {student.id: student},
    )
    student_row = student_rows[0]

    diff_buckets: dict[str, list[float]] = defaultdict(list)
    for att in attempts:
        diff_buckets[att.difficulty].append(_attempt_pct(att))
    difficulty_performance = [
        DifficultyPerformanceItem(
            difficulty=diff,  # type: ignore[arg-type]
            attempts_count=len(diff_buckets[diff]),
            average_score=_avg(diff_buckets[diff]),
        )
        for diff in DIFFICULTIES
    ]

    lesson_progress = [
        StudentLessonProgressRecord(
            lesson_id=enr.lesson_id,
            topic_name=lessons_by_id[enr.lesson_id].topic_name,
            subject=lessons_by_id[enr.lesson_id].subject.name,
            grade_or_semester=lessons_by_id[enr.lesson_id].grade_or_semester,
            progress_percent=_progress_percent(enr),
            is_completed=enr.is_completed,
            joined_at=enr.joined_at,
        )
        for enr in enrollments
        if enr.lesson_id in lessons_by_id
    ]

    attempt_responses = [
        QuizAttemptResponse(
            id=att.id,
            lesson_id=att.lesson_id,
            topic_name=lessons_by_id[att.lesson_id].topic_name,
            subject=lessons_by_id[att.lesson_id].subject.name,
            difficulty=att.difficulty,  # type: ignore[arg-type]
            student_id=student.id,
            student_name=student.full_name,
            student_identifier=student.email,
            score=att.score,
            total_questions=att.total_questions,
            percentage=round(_attempt_pct(att)),
            results=[QuizQuestionResult.model_validate(item) for item in att.answers],
            submitted_at=att.submitted_at,
        )
        for att in attempts
        if att.lesson_id in lessons_by_id
    ]

    subs_by_assignment = {s.assignment_id: s for s in submissions}
    enrolled_lesson_ids = {e.lesson_id for e in enrollments}
    assignment_records = [
        StudentAssignmentRecord(
            assignment_id=a.id,
            lesson_id=a.lesson_id,
            title=a.title,
            subject=lessons_by_id[a.lesson_id].subject.name,
            lesson_topic=lessons_by_id[a.lesson_id].topic_name,
            max_marks=a.max_marks,
            due_at=a.due_at,
            submitted_at=(
                subs_by_assignment[a.id].submitted_at
                if a.id in subs_by_assignment
                else None
            ),
            marks_awarded=(
                subs_by_assignment[a.id].marks_awarded
                if a.id in subs_by_assignment
                else None
            ),
            feedback=(
                subs_by_assignment[a.id].feedback
                if a.id in subs_by_assignment
                else None
            ),
        )
        for a in all_assignments
        if (a.lesson_id in enrolled_lesson_ids or a.id in subs_by_assignment)
        and a.lesson_id in lessons_by_id
    ]

    weak_topics = _compute_weak_topics(attempts, lessons_by_id)

    return StudentDetailAnalyticsResponse(
        student=student_row,
        difficulty_performance=difficulty_performance,
        lesson_progress=lesson_progress,
        quiz_attempts=attempt_responses,
        assignments=assignment_records,
        weak_topics=weak_topics,
    )
