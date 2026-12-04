import type { QuizAttemptResponse } from "./assessment";
import type { DifficultyKey } from "./lesson";

export interface AnalyticsLessonOption {
  id: number;
  topic_name: string;
  subject: string;
}

export interface AnalyticsStudentOption {
  student_identifier: string;
  student_name: string;
}

export interface AnalyticsFilterOptions {
  subjects: string[];
  lessons: AnalyticsLessonOption[];
  students: AnalyticsStudentOption[];
}

export interface AnalyticsSummaryKPIs {
  total_enrolled_students: number;
  total_quiz_attempts: number;
  average_class_score: number | null;
  highest_score: number | null;
  lowest_score: number | null;
  assignment_completion_percentage: number | null;
}

export interface DifficultyPerformanceItem {
  difficulty: DifficultyKey;
  attempts_count: number;
  average_score: number | null;
}

export interface SubjectPerformanceItem {
  subject: string;
  enrolled_students: number;
  lessons_count: number;
  attempts_count: number;
  average_score: number | null;
  completion_percentage: number | null;
}

export interface LessonPerformanceItem {
  lesson_id: number;
  topic_name: string;
  subject: string;
  enrolled_students: number;
  completed_students: number;
  completion_percentage: number | null;
  attempts_count: number;
  average_score: number | null;
  assignment_completion_percentage: number | null;
}

export interface StudentPerformanceRow {
  student_name: string;
  student_identifier: string;
  joined_subjects: string[];
  joined_lessons_count: number;
  completed_lessons_count: number;
  easy_quiz_score: number | null;
  intermediate_quiz_score: number | null;
  hard_quiz_score: number | null;
  assignment_marks_awarded: number;
  assignment_marks_total: number;
  assignment_score_percentage: number | null;
  overall_performance: number | null;
}

export interface MissedQuestionStat {
  question: string;
  difficulty: string;
  incorrect_count: number;
  total_count: number;
}

export interface WeakTopicItem {
  lesson_id: number;
  topic_name: string;
  subject: string;
  subtopics: string[];
  attempts_count: number;
  total_questions_answered: number;
  incorrect_answers: number;
  accuracy_percentage: number;
  recommendation: "Needs More Explanation" | "Needs Additional Practice";
  weakest_difficulty: string | null;
  most_missed_questions: MissedQuestionStat[];
}

export interface TeacherAnalyticsResponse {
  kpis: AnalyticsSummaryKPIs;
  difficulty_performance: DifficultyPerformanceItem[];
  subject_performance: SubjectPerformanceItem[];
  lesson_performance: LessonPerformanceItem[];
  weak_topics: WeakTopicItem[];
  students: StudentPerformanceRow[];
  filter_options: AnalyticsFilterOptions;
}

export interface StudentLessonProgressRecord {
  lesson_id: number;
  topic_name: string;
  subject: string;
  grade_or_semester: string;
  progress_percent: number;
  is_completed: boolean;
  joined_at: string;
}

export interface StudentAssignmentRecord {
  assignment_id: number;
  lesson_id: number;
  title: string;
  subject: string;
  lesson_topic: string;
  max_marks: number;
  due_at: string;
  submitted_at: string | null;
  marks_awarded: number | null;
  feedback: string | null;
}

export interface StudentDetailAnalyticsResponse {
  student: StudentPerformanceRow;
  difficulty_performance: DifficultyPerformanceItem[];
  lesson_progress: StudentLessonProgressRecord[];
  quiz_attempts: QuizAttemptResponse[];
  assignments: StudentAssignmentRecord[];
  weak_topics: WeakTopicItem[];
}

export interface AnalyticsFilters {
  subject: string;
  lessonId: string;
  studentIdentifier: string;
  dateFrom: string;
  dateTo: string;
}
