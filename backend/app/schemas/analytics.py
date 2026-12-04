from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from app.schemas.assessment import QuizAttemptResponse


class AnalyticsLessonOption(BaseModel):
    id: int
    topic_name: str
    subject: str


class AnalyticsStudentOption(BaseModel):
    student_identifier: str
    student_name: str


class AnalyticsFilterOptions(BaseModel):
    subjects: list[str]
    lessons: list[AnalyticsLessonOption]
    students: list[AnalyticsStudentOption]


class AnalyticsSummaryKPIs(BaseModel):
    total_enrolled_students: int
    total_quiz_attempts: int
    average_class_score: float | None
    highest_score: float | None
    lowest_score: float | None
    assignment_completion_percentage: float | None


class DifficultyPerformanceItem(BaseModel):
    difficulty: Literal["easy", "intermediate", "hard"]
    attempts_count: int
    average_score: float | None


class SubjectPerformanceItem(BaseModel):
    subject: str
    enrolled_students: int
    lessons_count: int
    attempts_count: int
    average_score: float | None
    completion_percentage: float | None


class LessonPerformanceItem(BaseModel):
    lesson_id: int
    topic_name: str
    subject: str
    enrolled_students: int
    completed_students: int
    completion_percentage: float | None
    attempts_count: int
    average_score: float | None
    assignment_completion_percentage: float | None


class StudentPerformanceRow(BaseModel):
    student_name: str
    student_identifier: str
    joined_subjects: list[str]
    joined_lessons_count: int
    completed_lessons_count: int
    easy_quiz_score: float | None
    intermediate_quiz_score: float | None
    hard_quiz_score: float | None
    assignment_marks_awarded: int
    assignment_marks_total: int
    assignment_score_percentage: float | None
    overall_performance: float | None


class MissedQuestionStat(BaseModel):
    question: str
    difficulty: str
    incorrect_count: int
    total_count: int


class WeakTopicItem(BaseModel):
    lesson_id: int
    topic_name: str
    subject: str
    subtopics: list[str]
    attempts_count: int
    total_questions_answered: int
    incorrect_answers: int
    accuracy_percentage: float
    recommendation: Literal[
        "Needs More Explanation", "Needs Additional Practice"
    ]
    weakest_difficulty: str | None
    most_missed_questions: list[MissedQuestionStat]


class TeacherAnalyticsResponse(BaseModel):
    kpis: AnalyticsSummaryKPIs
    difficulty_performance: list[DifficultyPerformanceItem]
    subject_performance: list[SubjectPerformanceItem]
    lesson_performance: list[LessonPerformanceItem]
    weak_topics: list[WeakTopicItem]
    students: list[StudentPerformanceRow]
    filter_options: AnalyticsFilterOptions


class StudentLessonProgressRecord(BaseModel):
    lesson_id: int
    topic_name: str
    subject: str
    grade_or_semester: str
    progress_percent: int
    is_completed: bool
    joined_at: datetime


class StudentAssignmentRecord(BaseModel):
    assignment_id: int
    lesson_id: int
    title: str
    subject: str
    lesson_topic: str
    max_marks: int
    due_at: datetime
    submitted_at: datetime | None
    marks_awarded: int | None
    feedback: str | None


class StudentDetailAnalyticsResponse(BaseModel):
    student: StudentPerformanceRow
    difficulty_performance: list[DifficultyPerformanceItem]
    lesson_progress: list[StudentLessonProgressRecord]
    quiz_attempts: list[QuizAttemptResponse]
    assignments: list[StudentAssignmentRecord]
    weak_topics: list[WeakTopicItem]
