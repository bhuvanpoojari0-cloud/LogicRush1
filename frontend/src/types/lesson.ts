export interface LessonGenerateRequest {
  grade_or_semester: string;
  subject: string;
  topic_name: string;
  subtopics: string[];
  learning_objectives: string[];
}

export interface DefinitionItem {
  term: string;
  definition: string;
}

export interface RealWorldExample {
  title: string;
  description: string;
}

export interface AssessmentQuestion {
  question: string;
  expected_answer: string;
}

export interface MCQItem {
  question: string;
  options: [string, string, string, string] | string[];
  correct_answer: string;
  explanation: string;
}

export interface DifficultyLevelContent {
  explanation: string;
  questions: string[];
  mcqs: MCQItem[];
}

export interface GeneratedLessonContent {
  simple_summary: string;
  detailed_explanation: string;
  important_definitions: DefinitionItem[];
  key_points: string[];
  real_world_examples: RealWorldExample[];
  learning_objectives: string[];
  assessment_questions: AssessmentQuestion[];
  easy: DifficultyLevelContent;
  intermediate: DifficultyLevelContent;
  hard: DifficultyLevelContent;
}

export interface LessonGenerateResponse {
  metadata: LessonGenerateRequest;
  content: GeneratedLessonContent;
  model: string;
  generated_at: string;
}

export interface LessonSaveRequest {
  metadata: LessonGenerateRequest;
  content: GeneratedLessonContent;
}

export interface SubjectCreateRequest {
  name: string;
  grade_or_semester: string;
  description?: string;
}

export interface SubjectResponse {
  id: number;
  name: string;
  grade_or_semester: string;
  description: string | null;
  lessons_count: number;
  created_at: string;
}

export interface LessonSavedResponse {
  id: number;
  subject_id: number;
  grade_or_semester: string;
  subject: string;
  topic_name: string;
  subtopics: string[];
  learning_objectives: string[];
  content: GeneratedLessonContent;
  access_code: string;
  is_access_enabled: boolean;
  joined_students_count: number;
  created_at: string;
  updated_at: string;
}

export interface LessonAccessStatusResponse {
  id: number;
  access_code: string;
  is_access_enabled: boolean;
  updated_at: string;
}

export interface JoinedStudent {
  id: number;
  student_id: number;
  student_name: string;
  student_identifier: string;
  progress_percent: number;
  is_completed: boolean;
  joined_at: string;
}

export interface LessonStudentsResponse {
  lesson_id: number;
  topic_name: string;
  access_code: string;
  is_access_enabled: boolean;
  students: JoinedStudent[];
}

export interface LessonCompletionProgress {
  summary_completed: boolean;
  explanation_completed: boolean;
  easy_completed: boolean;
  intermediate_completed: boolean;
  hard_completed: boolean;
  is_completed: boolean;
  progress_percent: number;
  completed_at: string | null;
}

export interface StudentJoinLessonRequest {
  access_code: string;
}

export interface StudentMCQPrompt {
  question: string;
  options: [string, string, string, string] | string[];
}

export interface StudentDifficultyLevelContent {
  explanation: string;
  questions: string[];
  mcqs: StudentMCQPrompt[];
}

export interface StudentLessonContent {
  simple_summary: string;
  detailed_explanation: string;
  important_definitions: DefinitionItem[];
  key_points: string[];
  real_world_examples: RealWorldExample[];
  learning_objectives: string[];
  assessment_questions: AssessmentQuestion[];
  easy: StudentDifficultyLevelContent;
  intermediate: StudentDifficultyLevelContent;
  hard: StudentDifficultyLevelContent;
}

export interface StudentJoinedLessonResponse {
  enrollment_id: number;
  lesson_id: number;
  grade_or_semester: string;
  subject: string;
  topic_name: string;
  subtopics: string[];
  learning_objectives: string[];
  is_access_enabled: boolean;
  content: StudentLessonContent;
  progress: LessonCompletionProgress;
  joined_at: string;
}

export interface StudentLessonItem {
  enrollment_id: number;
  lesson_id: number;
  grade_or_semester: string;
  subject: string;
  topic_name: string;
  subtopics: string[];
  learning_objectives: string[];
  is_access_enabled: boolean;
  content: StudentLessonContent | null;
  progress: LessonCompletionProgress;
  joined_at: string;
  last_accessed_at: string;
}

export interface StudentDashboardResponse {
  student_id: number;
  student_name: string;
  student_identifier: string;
  total_lessons: number;
  completed_lessons: number;
  subjects: string[];
  lessons: StudentLessonItem[];
}

export interface StudentProgressUpdateRequest {
  summary_completed?: boolean;
  explanation_completed?: boolean;
  easy_completed?: boolean;
  intermediate_completed?: boolean;
  hard_completed?: boolean;
  mark_all_completed?: boolean;
}

export interface StudentDoubtRequest {
  question: string;
  difficulty_context?: DifficultyKey;
}

export interface StudentDoubtResponse {
  lesson_id: number;
  topic_name: string;
  question: string;
  answer: string;
  key_takeaway: string;
  suggested_follow_up: string;
  model: string;
  answered_at: string;
}

export type DifficultyKey = "easy" | "intermediate" | "hard";
export type LessonTabKey =
  | "summary"
  | "explanation"
  | "easy"
  | "intermediate"
  | "hard";
