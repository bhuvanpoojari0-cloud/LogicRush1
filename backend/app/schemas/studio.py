from typing import Annotated

from pydantic import BaseModel, Field, field_validator, model_validator


def _clean_text(value: str, field_name: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{field_name} must not be empty.")
    return cleaned


class StudioGenerateRequest(BaseModel):
    """Minimal topic input for single-version lesson and quiz generation."""

    topic: str = Field(..., min_length=2, max_length=200)
    question_count: int = Field(default=5, ge=3, le=10)

    @field_validator("topic")
    @classmethod
    def validate_topic(cls, value: str) -> str:
        return _clean_text(value, "topic")


class StudioQuizItem(BaseModel):
    """Single multiple-choice question with 4 options and marked correct answer."""

    id: str = Field(..., min_length=1, max_length=64)
    question: str = Field(..., min_length=3)
    options: Annotated[list[str], Field(min_length=4, max_length=4)]
    correct_answer: str = Field(..., min_length=1)

    @field_validator("id", "question", "correct_answer")
    @classmethod
    def validate_strings(cls, value: str, info) -> str:
        return _clean_text(value, info.field_name)

    @field_validator("options")
    @classmethod
    def validate_options(cls, values: list[str]) -> list[str]:
        cleaned = [opt.strip() for opt in values if opt and opt.strip()]
        if len(cleaned) != 4:
            raise ValueError("Each MCQ must have exactly 4 non-empty options.")
        return cleaned

    @model_validator(mode="after")
    def validate_correct_answer_in_options(self) -> "StudioQuizItem":
        if self.correct_answer in self.options:
            return self
        lowered = {opt.lower(): opt for opt in self.options}
        matched = lowered.get(self.correct_answer.lower())
        if matched is not None:
            self.correct_answer = matched
            return self
        raise ValueError("correct_answer must match one of the 4 options.")


class StudioGeneratedLesson(BaseModel):
    """Single-version lesson explanation + MCQ quiz returned to the teacher."""

    topic: str
    explanation: str
    quiz: list[StudioQuizItem] = Field(..., min_length=1)
    model: str = ""


class StudioSaveLessonRequest(BaseModel):
    """Teacher payload to save a lesson and generate its unique 6-character code."""

    topic: str = Field(..., min_length=2, max_length=200)
    explanation: str = Field(..., min_length=10)
    quiz: list[StudioQuizItem] = Field(..., min_length=1)

    @field_validator("topic", "explanation")
    @classmethod
    def validate_fields(cls, value: str, info) -> str:
        return _clean_text(value, info.field_name)


class StudioLessonTeacherView(BaseModel):
    """Saved lesson in Firestore `lessons` collection with 6-char code and answer key."""

    id: str
    code: str
    teacherId: str
    teacherName: str
    topic: str
    explanation: str
    quiz: list[StudioQuizItem]
    createdAt: str


class StudioStudentQuizQuestion(BaseModel):
    """Quiz question sent to students (never includes correct_answer)."""

    id: str
    question: str
    options: list[str]


class StudioJoinLessonRequest(BaseModel):
    """Student payload to join and load a lesson using its 6-character code."""

    code: str = Field(..., min_length=4, max_length=16)

    @field_validator("code")
    @classmethod
    def normalize_code(cls, value: str) -> str:
        cleaned = value.strip().upper().replace("-", "").replace(" ", "")
        if len(cleaned) != 6 or not cleaned.isalnum():
            raise ValueError("Lesson code must be 6 letters or digits.")
        return cleaned


class StudioResultItem(BaseModel):
    """Graded assessment result saved in Firestore `results` collection."""

    id: str
    lessonId: str
    teacherId: str
    lessonTopic: str
    code: str
    studentId: str
    studentName: str
    score: int
    total: int
    percentage: int
    submittedAt: str


class StudioLessonStudentView(BaseModel):
    """Lesson view delivered to students with answer keys completely stripped."""

    id: str
    code: str
    topic: str
    explanation: str
    quiz: list[StudioStudentQuizQuestion]
    createdAt: str
    existingResult: StudioResultItem | None = None


class StudioSubmitQuizRequest(BaseModel):
    """Student quiz submission mapping question id -> chosen option text."""

    answers: dict[str, str] = Field(default_factory=dict)


class StudioPerformanceResponse(BaseModel):
    """Teacher Student Performance view with class average and filterable results."""

    lessons: list[StudioLessonTeacherView]
    results: list[StudioResultItem]
    selectedLessonId: str | None = None
    classAverage: float
    totalSubmissions: int
