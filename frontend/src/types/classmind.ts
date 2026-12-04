export type StudentGroupOption =
  | "Class 1"
  | "Class 2"
  | "Class 3"
  | "Class 4"
  | "Class 5"
  | "Class 6"
  | "Class 7"
  | "Class 8"
  | "Class 9"
  | "Class 10"
  | "Class 11"
  | "Class 12"
  | "Engineering";

export type SemesterOption =
  | "Sem 1"
  | "Sem 2"
  | "Sem 3"
  | "Sem 4"
  | "Sem 5"
  | "Sem 6"
  | "Sem 7"
  | "Sem 8";

export type LevelOption = "Beginner" | "Intermediate" | "Advanced";
export type OptionLetter = "A" | "B" | "C" | "D";
export type AbilityLevel = "Weak" | "Average" | "Strong";

export const STUDENT_GROUP_OPTIONS: StudentGroupOption[] = [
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
];

export const SEMESTER_OPTIONS: SemesterOption[] = [
  "Sem 1",
  "Sem 2",
  "Sem 3",
  "Sem 4",
  "Sem 5",
  "Sem 6",
  "Sem 7",
  "Sem 8",
];

export const LEARNING_LEVEL_INFO: {
  level: LevelOption;
  description: string;
}[] = [
  {
    level: "Beginner",
    description:
      "Simple language, everyday examples, and foundational concepts.",
  },
  {
    level: "Intermediate",
    description:
      "Balanced conceptual depth, structured reasoning, and practical examples.",
  },
  {
    level: "Advanced",
    description:
      "In-depth theory, edge cases, and challenging synthesis questions.",
  },
];

export interface CmSubject {
  id: string;
  teacher_id: string;
  teacher_name: string;
  name: string;
  student_group: StudentGroupOption;
  engineering_branch: string | null;
  semester: SemesterOption | null;
  join_code: string;
  lessons_count: number;
  students_joined_count: number;
  selected_level: LevelOption | null;
  created_at: string;
}

export interface CmOptionsMap {
  A: string;
  B: string;
  C: string;
  D: string;
}

export interface CmWrongReasonsMap {
  A: string;
  B: string;
  C: string;
  D: string;
}

export interface CmQuestionDraft {
  id: string;
  question_text: string;
  options: CmOptionsMap;
  correct_option: OptionLetter;
  correct_explanation: string;
  wrong_reasons: CmWrongReasonsMap;
}

export interface CmLessonLevelContent {
  level: LevelOption;
  explanation: string;
  questions: CmQuestionDraft[];
}

export interface CmGeneratedLessonDraft {
  student_group: StudentGroupOption;
  semester: SemesterOption | null;
  subject_id: string;
  subject_name: string;
  topic_name: string;
  question_count: number;
  levels: Record<LevelOption, CmLessonLevelContent>;
  model: string;
}

export interface CmLessonTeacher {
  id: string;
  subject_id: string;
  subject_name: string;
  student_group: StudentGroupOption;
  semester: SemesterOption | null;
  topic_name: string;
  levels: Record<LevelOption, CmLessonLevelContent>;
  is_published: boolean;
  created_at: string;
}

export interface CmStudentJoinResponse {
  student_token: string;
  student_id: string;
  student_name: string;
  subject: CmSubject;
}

export interface CmStudentSubjectLessonItem {
  id: string;
  subject_id: string;
  topic_name: string;
  student_group: StudentGroupOption;
  semester: SemesterOption | null;
  active_level: LevelOption;
  question_count: number;
  status: "Not started" | "Read" | "Quiz done";
  has_read: boolean;
  latest_score: number | null;
  latest_total: number | null;
  latest_percentage: number | null;
  attempts_count: number;
  created_at: string;
}

export interface CmStudentSubjectDetail {
  subject: CmSubject;
  selected_level: LevelOption;
  lessons: CmStudentSubjectLessonItem[];
}

export interface CmStudentQuestionView {
  id: string;
  order_index: number;
  question_text: string;
  options: CmOptionsMap;
}

export interface CmStudentLessonDetail {
  id: string;
  subject_id: string;
  subject_name: string;
  topic_name: string;
  student_group: StudentGroupOption;
  semester: SemesterOption | null;
  level: LevelOption;
  explanation: string;
  has_read: boolean;
  questions: CmStudentQuestionView[];
}

export interface CmCheckAnswerResponse {
  question_id: string;
  selected_option: OptionLetter;
  is_correct: boolean;
  correct_option: OptionLetter;
  correct_answer_text: string;
  wrong_reason: string | null;
  correct_explanation: string;
}

export interface CmAttemptQuestionReview {
  question_id: string;
  question_text: string;
  options: CmOptionsMap;
  selected_option: OptionLetter;
  correct_option: OptionLetter;
  is_correct: boolean;
  wrong_reason: string | null;
  correct_explanation: string;
}

export interface CmAttemptResult {
  id: string;
  subject_id: string;
  subject_name: string;
  lesson_id: string;
  lesson_topic: string;
  level: LevelOption;
  student_id: string;
  student_name: string;
  score: number;
  total_questions: number;
  percentage: number;
  ability_level: AbilityLevel;
  answers: CmAttemptQuestionReview[];
  submitted_at: string;
}

export interface CmStudentPerformanceRow {
  attempt_id: string;
  student_id: string;
  student_name: string;
  subject_id: string;
  subject_name: string;
  lesson_id: string;
  lesson_topic: string;
  level: LevelOption;
  score: number;
  total_questions: number;
  percentage: number;
  ability_level: AbilityLevel;
  attempts_for_lesson: number;
  submitted_at: string;
  wrong_questions: CmAttemptQuestionReview[];
}

export interface CmMostMissedQuestion {
  question_id: string;
  question_text: string;
  level: LevelOption | null;
  wrong_count: number;
  total_attempts: number;
  miss_rate: number;
}

export interface CmLessonAnalyticsSummary {
  lesson_id: string;
  lesson_topic: string;
  subject_id: string;
  subject_name: string;
  students_joined: number;
  attempts_count: number;
  average_score: number;
  average_score_by_level: Record<LevelOption, number | null>;
  most_missed_questions: CmMostMissedQuestion[];
}

export interface CmTeacherPerformanceResponse {
  subjects: CmSubject[];
  lessons: CmLessonTeacher[];
  rows: CmStudentPerformanceRow[];
  lesson_analytics: CmLessonAnalyticsSummary[];
  overall_average: number;
  total_attempts: number;
}
