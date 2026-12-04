from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.lesson import (
    DifficultyLevel,
    GeneratedLessonContentRecord,
    Lesson,
    LessonAccessCode,
    QuizQuestion,
    Subject,
)
from app.models.user import Teacher
from app.schemas.lesson import (
    AssessmentQuestion,
    DefinitionItem,
    DifficultyLevelContent,
    GeneratedLessonContent,
    LessonSaveRequest,
    MCQItem,
    RealWorldExample,
    StudentDifficultyLevelContent,
    StudentLessonContent,
    StudentMCQPrompt,
)
from app.services.access_code import generate_unique_access_code


def _levels_by_name(lesson: Lesson) -> dict[str, DifficultyLevel]:
    return {lvl.level: lvl for lvl in lesson.difficulty_levels}


def lesson_to_generated_content(lesson: Lesson) -> GeneratedLessonContent:
    """Reconstruct full teacher-facing lesson content from relational tables."""
    gc = lesson.generated_content
    if gc is None:
        raise ValueError(f"Lesson #{lesson.id} is missing generated_lesson_contents.")

    levels = _levels_by_name(lesson)

    def build_level(name: str) -> DifficultyLevelContent:
        lvl = levels.get(name)
        if lvl is None:
            raise ValueError(f"Lesson #{lesson.id} is missing difficulty '{name}'.")
        mcqs = [
            MCQItem(
                question=q.question_text,
                options=list(q.options),
                correct_answer=q.correct_answer,
                explanation=q.explanation,
            )
            for q in sorted(lvl.quiz_questions, key=lambda item: item.question_order)
        ]
        return DifficultyLevelContent(
            explanation=lvl.explanation,
            questions=list(lvl.practice_questions),
            mcqs=mcqs,
        )

    return GeneratedLessonContent(
        simple_summary=gc.simple_summary,
        detailed_explanation=gc.detailed_explanation,
        important_definitions=[
            DefinitionItem.model_validate(d) for d in gc.important_definitions
        ],
        key_points=list(gc.key_points),
        real_world_examples=[
            RealWorldExample.model_validate(e) for e in gc.real_world_examples
        ],
        learning_objectives=list(gc.learning_objectives),
        assessment_questions=[
            AssessmentQuestion.model_validate(a) for a in gc.assessment_questions
        ],
        easy=build_level("easy"),
        intermediate=build_level("intermediate"),
        hard=build_level("hard"),
    )


def lesson_to_student_content(lesson: Lesson) -> StudentLessonContent:
    """Reconstruct sanitized student-facing content (quiz answers & explanations stripped)."""
    gc = lesson.generated_content
    if gc is None:
        raise ValueError(f"Lesson #{lesson.id} is missing generated_lesson_contents.")

    levels = _levels_by_name(lesson)

    def build_student_level(name: str) -> StudentDifficultyLevelContent:
        lvl = levels.get(name)
        if lvl is None:
            raise ValueError(f"Lesson #{lesson.id} is missing difficulty '{name}'.")
        mcqs = [
            StudentMCQPrompt(
                question=q.question_text,
                options=list(q.options),
            )
            for q in sorted(lvl.quiz_questions, key=lambda item: item.question_order)
        ]
        return StudentDifficultyLevelContent(
            explanation=lvl.explanation,
            questions=list(lvl.practice_questions),
            mcqs=mcqs,
        )

    return StudentLessonContent(
        simple_summary=gc.simple_summary,
        detailed_explanation=gc.detailed_explanation,
        important_definitions=[
            DefinitionItem.model_validate(d) for d in gc.important_definitions
        ],
        key_points=list(gc.key_points),
        real_world_examples=[
            RealWorldExample.model_validate(e) for e in gc.real_world_examples
        ],
        learning_objectives=list(gc.learning_objectives),
        assessment_questions=[
            AssessmentQuestion.model_validate(a) for a in gc.assessment_questions
        ],
        easy=build_student_level("easy"),
        intermediate=build_student_level("intermediate"),
        hard=build_student_level("hard"),
    )


def get_or_create_subject(
    db: Session,
    *,
    teacher_id: int,
    name: str,
    grade_or_semester: str,
) -> Subject:
    """Find or create a Subject owned by the given teacher."""
    existing = db.scalar(
        select(Subject).where(
            Subject.teacher_id == teacher_id,
            Subject.name == name.strip(),
            Subject.grade_or_semester == grade_or_semester.strip(),
        )
    )
    if existing is not None:
        return existing

    subject = Subject(
        teacher_id=teacher_id,
        name=name.strip(),
        grade_or_semester=grade_or_semester.strip(),
    )
    db.add(subject)
    db.flush()
    return subject


def persist_lesson_graph(
    db: Session,
    *,
    teacher: Teacher,
    payload: LessonSaveRequest,
) -> Lesson:
    """Persist Lesson, Subject, GeneratedContent, DifficultyLevels, QuizQuestions, and AccessCode."""
    subject = get_or_create_subject(
        db,
        teacher_id=teacher.id,
        name=payload.metadata.subject,
        grade_or_semester=payload.metadata.grade_or_semester,
    )

    lesson = Lesson(
        teacher_id=teacher.id,
        subject_id=subject.id,
        grade_or_semester=payload.metadata.grade_or_semester,
        topic_name=payload.metadata.topic_name,
        subtopics=payload.metadata.subtopics,
        learning_objectives=payload.metadata.learning_objectives,
    )
    db.add(lesson)
    db.flush()

    content = payload.content
    gc = GeneratedLessonContentRecord(
        lesson_id=lesson.id,
        simple_summary=content.simple_summary,
        detailed_explanation=content.detailed_explanation,
        important_definitions=[
            item.model_dump(mode="json")
            for item in content.important_definitions
        ],
        key_points=content.key_points,
        real_world_examples=[
            item.model_dump(mode="json")
            for item in content.real_world_examples
        ],
        learning_objectives=content.learning_objectives,
        assessment_questions=[
            item.model_dump(mode="json")
            for item in content.assessment_questions
        ],
    )
    db.add(gc)

    for level_name in ("easy", "intermediate", "hard"):
        level_data: DifficultyLevelContent = getattr(content, level_name)
        diff_row = DifficultyLevel(
            lesson_id=lesson.id,
            level=level_name,
            explanation=level_data.explanation,
            practice_questions=level_data.questions,
        )
        db.add(diff_row)
        db.flush()

        for order_idx, mcq in enumerate(level_data.mcqs):
            db.add(
                QuizQuestion(
                    difficulty_level_id=diff_row.id,
                    question_order=order_idx,
                    question_text=mcq.question,
                    options=list(mcq.options),
                    correct_answer=mcq.correct_answer,
                    explanation=mcq.explanation,
                )
            )

    access_code_value = generate_unique_access_code(db)
    db.add(
        LessonAccessCode(
            lesson_id=lesson.id,
            code=access_code_value,
            is_active=True,
        )
    )
    return lesson
