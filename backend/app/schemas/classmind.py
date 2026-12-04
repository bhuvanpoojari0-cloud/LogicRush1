from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

StudentGroupLiteral = Literal[
    "Class 1",
    "Class 2",
    "Class 3",
    "Class 4",
    "Class 5",
    "Class 6",
    "Class 7",
    "Class 8",
    "Class 9",
    "Class 10",
    "Class 11",
    "Class 12",
    "Engineering",
]
SemesterLiteral = Literal[
    "Sem 1",
    "Sem 2",
    "Sem 3",
    "Sem 4",
    "Sem 5",
    "Sem 6",
    "Sem 7",
    "Sem 8",
]
LevelLiteral = Literal["Beginner", "Intermediate", "Advanced"]
OptionLetter = Literal["A", "B", "C", "D"]
AbilityLiteral = Literal["Weak", "Average", "Strong"]


def _clean_text(value: str, field_name: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{field_name} must not be empty.")
    return cleaned


class CmSubjectCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    student_group: StudentGroupLiteral = "Engineering"
    engineering_branch: str | None = Field(default=None, max_length=120)
    semester: SemesterLiteral | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return _clean_text(value, "name")

    @model_validator(mode="after")
    def validate_engineering_fields(self) -> "CmSubjectCreateRequest":
        if self.student_group == "Engineering":
            if self.semester is None:
                self.semester = "Sem 1"
            if self.engineering_branch:
                self.engineering_branch = self.engineering_branch.strip()
        else:
            self.semester = None
            if self.engineering_branch:
                self.engineering_branch = self.engineering_branch.strip() or None
        return self


class CmSubjectResponse(BaseModel):
    id: str
    teacher_id: str
    teacher_name: str
    name: str
    student_group: StudentGroupLiteral
    engineering_branch: str | None = None
    semester: SemesterLiteral | None = None
    join_code: str
    lessons_count: int = 0
    students_joined_count: int = 0
    selected_level: LevelLiteral | None = None
    created_at: datetime


class CmOptionsMap(BaseModel):
    A: str = Field(..., min_length=1)
    B: str = Field(..., min_length=1)
    C: str = Field(..., min_length=1)
    D: str = Field(..., min_length=1)

    @field_validator("A", "B", "C", "D")
    @classmethod
    def validate_opt(cls, value: str, info) -> str:
        return _clean_text(value, info.field_name)


class CmWrongReasonsMap(BaseModel):
    A: str = ""
    B: str = ""
    C: str = ""
    D: str = ""


class CmQuestionDraft(BaseModel):
    id: str = Field(default="", max_length=64)
    question_text: str = Field(..., min_length=5)
    options: CmOptionsMap
    correct_option: OptionLetter
    correct_explanation: str = Field(..., min_length=5)
    wrong_reasons: CmWrongReasonsMap

    @field_validator("question_text", "correct_explanation")
    @classmethod
    def validate_text(cls, value: str, info) -> str:
        return _clean_text(value, info.field_name)

    @model_validator(mode="after")
    def ensure_wrong_reasons_present(self) -> "CmQuestionDraft":
        reasons = self.wrong_reasons.model_dump()
        for letter in ("A", "B", "C", "D"):
            if letter == self.correct_option:
                reasons[letter] = ""
            elif not (reasons.get(letter) or "").strip():
                raise ValueError(
                    f"Wrong option {letter} must include a short reason why it is incorrect."
                )
        self.wrong_reasons = CmWrongReasonsMap(**reasons)
        return self


class CmLessonLevelContent(BaseModel):
    """Explanation and MCQs for one difficulty level (Beginner / Intermediate / Advanced)."""

    level: LevelLiteral
    explanation: str = Field(..., min_length=20)
    questions: list[CmQuestionDraft] = Field(..., min_length=1, max_length=50)

    @field_validator("explanation")
    @classmethod
    def validate_expl(cls, value: str) -> str:
        return _clean_text(value, "explanation")


class CmGenerateLessonRequest(BaseModel):
    student_group: StudentGroupLiteral
    semester: SemesterLiteral | None = None
    subject_id: str = Field(..., min_length=1)
    topic_name: str = Field(..., min_length=2, max_length=200)
    question_count: int = Field(..., ge=1, le=50)

    @field_validator("topic_name")
    @classmethod
    def validate_topic(cls, value: str) -> str:
        return _clean_text(value, "topic_name")

    @model_validator(mode="after")
    def normalize_semester(self) -> "CmGenerateLessonRequest":
        if self.student_group == "Engineering":
            self.semester = self.semester or "Sem 1"
        else:
            self.semester = None
        return self


class CmGeneratedLessonThreeLevelsResponse(BaseModel):
    student_group: StudentGroupLiteral
    semester: SemesterLiteral | None = None
    subject_id: str
    subject_name: str
    topic_name: str
    question_count: int
    levels: dict[LevelLiteral, CmLessonLevelContent]
    model: str


class CmRegenerateExplanationRequest(BaseModel):
    student_group: StudentGroupLiteral
    semester: SemesterLiteral | None = None
    subject_name: str = Field(..., min_length=2)
    topic_name: str = Field(..., min_length=2, max_length=200)
    level: LevelLiteral


class CmRegenerateExplanationResponse(BaseModel):
    level: LevelLiteral
    explanation: str
    model: str


class CmRegenerateQuestionRequest(BaseModel):
    student_group: StudentGroupLiteral
    semester: SemesterLiteral | None = None
    subject_name: str = Field(..., min_length=2)
    topic_name: str = Field(..., min_length=2, max_length=200)
    level: LevelLiteral
    explanation: str = Field(..., min_length=10)
    existing_questions: list[str] = Field(default_factory=list)


class CmRegenerateQuestionResponse(BaseModel):
    level: LevelLiteral
    question: CmQuestionDraft
    model: str


class CmPublishLessonRequest(BaseModel):
    student_group: StudentGroupLiteral
    semester: SemesterLiteral | None = None
    subject_id: str = Field(..., min_length=1)
    topic_name: str = Field(..., min_length=2, max_length=200)
    levels: dict[LevelLiteral, CmLessonLevelContent]

    @model_validator(mode="after")
    def validate_all_three_levels(self) -> "CmPublishLessonRequest":
        for lvl in ("Beginner", "Intermediate", "Advanced"):
            if lvl not in self.levels:
                raise ValueError(f"Level '{lvl}' must be included before publishing.")
        return self


class CmLessonTeacherResponse(BaseModel):
    id: str
    subject_id: str
    subject_name: str
    student_group: StudentGroupLiteral
    semester: SemesterLiteral | None = None
    topic_name: str
    levels: dict[LevelLiteral, CmLessonLevelContent]
    is_published: bool
    created_at: datetime


class CmStudentCodeJoinRequest(BaseModel):
    student_name: str = Field(..., min_length=2, max_length=120)
    subject_code: str = Field(..., min_length=4, max_length=12)

    @field_validator("student_name")
    @classmethod
    def validate_student_name(cls, value: str) -> str:
        return _clean_text(value, "student_name")

    @field_validator("subject_code")
    @classmethod
    def normalize_code(cls, value: str) -> str:
        cleaned = value.strip().upper().replace("-", "").replace(" ", "")
        if len(cleaned) != 6 or not cleaned.isalnum():
            raise ValueError("Subject code must be 6 letters or digits.")
        return cleaned


class CmStudentJoinResponse(BaseModel):
    student_token: str
    student_id: str
    student_name: str
    subject: CmSubjectResponse


class CmStudentSelectLevelRequest(BaseModel):
    level: LevelLiteral


class CmStudentSubjectLessonItem(BaseModel):
    id: str
    subject_id: str
    topic_name: str
    student_group: StudentGroupLiteral
    semester: SemesterLiteral | None = None
    active_level: LevelLiteral
    question_count: int
    status: Literal["Not started", "Read", "Quiz done"]
    has_read: bool
    latest_score: int | None = None
    latest_total: int | None = None
    latest_percentage: int | None = None
    attempts_count: int = 0
    created_at: datetime


class CmStudentSubjectDetailResponse(BaseModel):
    subject: CmSubjectResponse
    selected_level: LevelLiteral
    lessons: list[CmStudentSubjectLessonItem]


class CmStudentQuestionView(BaseModel):
    """Question delivered to student BEFORE confirming an answer (answer key stripped)."""

    id: str
    order_index: int
    question_text: str
    options: CmOptionsMap


class CmStudentLessonDetailResponse(BaseModel):
    id: str
    subject_id: str
    subject_name: str
    topic_name: str
    student_group: StudentGroupLiteral
    semester: SemesterLiteral | None = None
    level: LevelLiteral
    explanation: str
    has_read: bool
    questions: list[CmStudentQuestionView]


class CmCheckAnswerRequest(BaseModel):
    level: LevelLiteral | None = None
    question_id: str = Field(..., min_length=1)
    selected_option: OptionLetter


class CmCheckAnswerResponse(BaseModel):
    question_id: str
    selected_option: OptionLetter
    is_correct: bool
    correct_option: OptionLetter
    correct_answer_text: str
    wrong_reason: str | None = None
    correct_explanation: str


class CmQuizAnswerInput(BaseModel):
    question_id: str = Field(..., min_length=1)
    selected_option: OptionLetter


class CmSubmitQuizRequest(BaseModel):
    level: LevelLiteral | None = None
    answers: list[CmQuizAnswerInput] = Field(..., min_length=1)


class CmAttemptQuestionReview(BaseModel):
    question_id: str
    question_text: str
    options: CmOptionsMap
    selected_option: OptionLetter
    correct_option: OptionLetter
    is_correct: bool
    wrong_reason: str | None = None
    correct_explanation: str


class CmAttemptResultResponse(BaseModel):
    id: str
    subject_id: str
    subject_name: str
    lesson_id: str
    lesson_topic: str
    level: LevelLiteral
    student_id: str
    student_name: str
    score: int
    total_questions: int
    percentage: int
    ability_level: AbilityLiteral
    answers: list[CmAttemptQuestionReview]
    submitted_at: datetime


class CmStudentPerformanceRow(BaseModel):
    attempt_id: str
    student_id: str
    student_name: str
    subject_id: str
    subject_name: str
    lesson_id: str
    lesson_topic: str
    level: LevelLiteral
    score: int
    total_questions: int
    percentage: int
    ability_level: AbilityLiteral
    attempts_for_lesson: int
    submitted_at: datetime
    wrong_questions: list[CmAttemptQuestionReview]


class CmMostMissedQuestion(BaseModel):
    question_id: str
    question_text: str
    level: LevelLiteral | None = None
    wrong_count: int
    total_attempts: int
    miss_rate: float


class CmLessonAnalyticsSummary(BaseModel):
    lesson_id: str
    lesson_topic: str
    subject_id: str
    subject_name: str
    students_joined: int
    attempts_count: int
    average_score: float
    average_score_by_level: dict[LevelLiteral, float | None]
    most_missed_questions: list[CmMostMissedQuestion]


class CmTeacherPerformanceResponse(BaseModel):
    subjects: list[CmSubjectResponse]
    lessons: list[CmLessonTeacherResponse]
    rows: list[CmStudentPerformanceRow]
    lesson_analytics: list[CmLessonAnalyticsSummary]
    overall_average: float
    total_attempts: int
