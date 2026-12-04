from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, field_validator, model_validator


def _require_non_empty_text(value: str, field_name: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{field_name} must not be empty.")
    return cleaned


def _clean_non_empty_list(values: list[str], field_name: str) -> list[str]:
    cleaned = [item.strip() for item in values if item and item.strip()]
    if not cleaned:
        raise ValueError(f"{field_name} must contain at least one non-empty item.")
    return cleaned


class LessonGenerateRequest(BaseModel):
    """Teacher inputs required to generate a structured AI lesson."""

    grade_or_semester: str = Field(..., min_length=1, max_length=120)
    subject: str = Field(..., min_length=1, max_length=120)
    topic_name: str = Field(..., min_length=1, max_length=200)
    subtopics: list[str] = Field(..., min_length=1)
    learning_objectives: list[str] = Field(..., min_length=1)

    @field_validator("grade_or_semester", "subject", "topic_name")
    @classmethod
    def validate_required_strings(cls, value: str, info) -> str:
        return _require_non_empty_text(value, info.field_name)

    @field_validator("subtopics", "learning_objectives")
    @classmethod
    def validate_required_lists(cls, values: list[str], info) -> list[str]:
        return _clean_non_empty_list(values, info.field_name)


class DefinitionItem(BaseModel):
    """Important terminology definition generated for the lesson."""

    term: str
    definition: str

    @field_validator("term", "definition")
    @classmethod
    def validate_fields(cls, value: str, info) -> str:
        return _require_non_empty_text(value, info.field_name)


class RealWorldExample(BaseModel):
    """Real-world application illustrating the lesson topic."""

    title: str
    description: str

    @field_validator("title", "description")
    @classmethod
    def validate_fields(cls, value: str, info) -> str:
        return _require_non_empty_text(value, info.field_name)


class AssessmentQuestion(BaseModel):
    """Important assessment question with expected answer guidance."""

    question: str
    expected_answer: str

    @field_validator("question", "expected_answer")
    @classmethod
    def validate_fields(cls, value: str, info) -> str:
        return _require_non_empty_text(value, info.field_name)


class MCQItem(BaseModel):
    """Multiple-choice question with exactly 4 options, 1 correct answer, and explanation."""

    question: str
    options: Annotated[list[str], Field(min_length=4, max_length=4)]
    correct_answer: str
    explanation: str

    @field_validator("question", "correct_answer", "explanation")
    @classmethod
    def validate_text_fields(cls, value: str, info) -> str:
        return _require_non_empty_text(value, info.field_name)

    @field_validator("options")
    @classmethod
    def validate_options(cls, values: list[str]) -> list[str]:
        cleaned = [opt.strip() for opt in values]
        if len(cleaned) != 4 or any(not opt for opt in cleaned):
            raise ValueError("Each MCQ must provide exactly 4 non-empty options.")
        if len(set(opt.lower() for opt in cleaned)) != 4:
            raise ValueError("Each MCQ must provide 4 distinct options.")
        return cleaned

    @model_validator(mode="after")
    def validate_correct_answer_matches_option(self) -> "MCQItem":
        if self.correct_answer in self.options:
            return self
        lowered = {opt.lower(): opt for opt in self.options}
        matched = lowered.get(self.correct_answer.lower())
        if matched is not None:
            self.correct_answer = matched
            return self
        raise ValueError("correct_answer must exactly match one of the 4 MCQ options.")


class DifficultyLevelContent(BaseModel):
    """Level-specific lesson content with explanation, questions, and 5 MCQs."""

    explanation: str
    questions: list[str] = Field(..., min_length=1)
    mcqs: Annotated[list[MCQItem], Field(min_length=5, max_length=5)]

    @field_validator("explanation")
    @classmethod
    def validate_explanation(cls, value: str) -> str:
        return _require_non_empty_text(value, "explanation")

    @field_validator("questions")
    @classmethod
    def validate_questions(cls, values: list[str]) -> list[str]:
        return _clean_non_empty_list(values, "questions")


class GeneratedLessonContent(BaseModel):
    """Complete structured lesson payload returned by Gemini AI and validated by Pydantic."""

    simple_summary: str
    detailed_explanation: str
    important_definitions: list[DefinitionItem] = Field(..., min_length=1)
    key_points: list[str] = Field(..., min_length=1)
    real_world_examples: list[RealWorldExample] = Field(..., min_length=1)
    learning_objectives: list[str] = Field(..., min_length=1)
    assessment_questions: list[AssessmentQuestion] = Field(..., min_length=1)
    easy: DifficultyLevelContent
    intermediate: DifficultyLevelContent
    hard: DifficultyLevelContent

    @field_validator("simple_summary", "detailed_explanation")
    @classmethod
    def validate_long_text(cls, value: str, info) -> str:
        return _require_non_empty_text(value, info.field_name)

    @field_validator("key_points", "learning_objectives")
    @classmethod
    def validate_string_lists(cls, values: list[str], info) -> list[str]:
        return _clean_non_empty_list(values, info.field_name)


class LessonGenerateResponse(BaseModel):
    """API response returned after successful Gemini generation and validation."""

    metadata: LessonGenerateRequest
    content: GeneratedLessonContent
    model: str
    generated_at: datetime


class LessonSaveRequest(BaseModel):
    """Payload for saving a teacher-reviewed and edited lesson."""

    metadata: LessonGenerateRequest
    content: GeneratedLessonContent


class SubjectCreateRequest(BaseModel):
    """Create a subject owned by the authenticated teacher."""

    name: str = Field(..., min_length=1, max_length=120)
    grade_or_semester: str = Field(..., min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=500)

    @field_validator("name", "grade_or_semester")
    @classmethod
    def validate_required(cls, value: str, info) -> str:
        return _require_non_empty_text(value, info.field_name)


class SubjectResponse(BaseModel):
    """Subject owned by a teacher with lesson count."""

    id: int
    name: str
    grade_or_semester: str
    description: str | None
    lessons_count: int
    created_at: datetime


class LessonSavedResponse(BaseModel):
    """Persisted lesson record returned by PostgreSQL."""

    id: int
    subject_id: int
    grade_or_semester: str
    subject: str
    topic_name: str
    subtopics: list[str]
    learning_objectives: list[str]
    content: GeneratedLessonContent
    access_code: str
    is_access_enabled: bool
    joined_students_count: int
    created_at: datetime
    updated_at: datetime


class LessonAccessToggleRequest(BaseModel):
    """Request to enable or disable joining access for a lesson."""

    is_access_enabled: bool


class LessonAccessStatusResponse(BaseModel):
    """Updated access code and status for a lesson."""

    id: int
    access_code: str
    is_access_enabled: bool
    updated_at: datetime


class JoinedStudentResponse(BaseModel):
    """Student record attached to a lesson."""

    id: int
    student_id: int
    student_name: str
    student_identifier: str
    progress_percent: int = 0
    is_completed: bool = False
    joined_at: datetime


class LessonStudentsResponse(BaseModel):
    """List of students who joined a given lesson."""

    lesson_id: int
    topic_name: str
    access_code: str
    is_access_enabled: bool
    students: list[JoinedStudentResponse]


class LessonCompletionProgress(BaseModel):
    """Granular completion progress for a student's lesson enrollment."""

    summary_completed: bool
    explanation_completed: bool
    easy_completed: bool
    intermediate_completed: bool
    hard_completed: bool
    is_completed: bool
    progress_percent: int
    completed_at: datetime | None = None


class StudentJoinLessonRequest(BaseModel):
    """Authenticated student request to join a lesson using an active joining code."""

    access_code: str = Field(..., min_length=1, max_length=32)

    @field_validator("access_code")
    @classmethod
    def validate_non_empty(cls, value: str, info) -> str:
        return _require_non_empty_text(value, info.field_name)


class StudentMCQPrompt(BaseModel):
    """Sanitized MCQ prompt for students (never exposes correct_answer or explanation)."""

    question: str
    options: list[str]


class StudentDifficultyLevelContent(BaseModel):
    """Sanitized difficulty content returned to students before quiz submission."""

    explanation: str
    questions: list[str]
    mcqs: list[StudentMCQPrompt]


class StudentLessonContent(BaseModel):
    """Sanitized lesson content returned to students (quiz answers stripped)."""

    simple_summary: str
    detailed_explanation: str
    important_definitions: list[DefinitionItem]
    key_points: list[str]
    real_world_examples: list[RealWorldExample]
    learning_objectives: list[str]
    assessment_questions: list[AssessmentQuestion]
    easy: StudentDifficultyLevelContent
    intermediate: StudentDifficultyLevelContent
    hard: StudentDifficultyLevelContent


class StudentJoinedLessonResponse(BaseModel):
    """Lesson content returned to an authenticated student after code validation."""

    enrollment_id: int
    lesson_id: int
    grade_or_semester: str
    subject: str
    topic_name: str
    subtopics: list[str]
    learning_objectives: list[str]
    is_access_enabled: bool
    content: StudentLessonContent
    progress: LessonCompletionProgress
    joined_at: datetime


class StudentLessonItem(BaseModel):
    """Enrolled lesson returned in the student dashboard."""

    enrollment_id: int
    lesson_id: int
    grade_or_semester: str
    subject: str
    topic_name: str
    subtopics: list[str]
    learning_objectives: list[str]
    is_access_enabled: bool
    content: StudentLessonContent | None
    progress: LessonCompletionProgress
    joined_at: datetime
    last_accessed_at: datetime


class StudentDashboardResponse(BaseModel):
    """Authenticated student profile, subjects, and enrolled lessons from PostgreSQL."""

    student_id: int
    student_name: str
    student_identifier: str
    total_lessons: int
    completed_lessons: int
    subjects: list[str]
    lessons: list[StudentLessonItem]


class StudentProgressUpdateRequest(BaseModel):
    """Update completion state for sections or difficulty modes of a joined lesson."""

    summary_completed: bool | None = None
    explanation_completed: bool | None = None
    easy_completed: bool | None = None
    intermediate_completed: bool | None = None
    hard_completed: bool | None = None
    mark_all_completed: bool | None = None


class StudentDoubtRequest(BaseModel):
    """Authenticated student question for the AI Doubt Assistant."""

    question: str = Field(..., min_length=3, max_length=1000)
    difficulty_context: Literal["easy", "intermediate", "hard"] | None = None

    @field_validator("question")
    @classmethod
    def validate_question(cls, value: str) -> str:
        return _require_non_empty_text(value, "question")


class StudentDoubtContent(BaseModel):
    """Structured JSON answer returned by Gemini for a student doubt."""

    answer: str
    key_takeaway: str
    suggested_follow_up: str

    @field_validator("answer", "key_takeaway", "suggested_follow_up")
    @classmethod
    def validate_fields(cls, value: str, info) -> str:
        return _require_non_empty_text(value, info.field_name)


class StudentDoubtResponse(BaseModel):
    """API response for the Student Doubt Assistant."""

    lesson_id: int
    topic_name: str
    question: str
    answer: str
    key_takeaway: str
    suggested_follow_up: str
    model: str
    answered_at: datetime
