import type { DifficultyKey, DifficultyLevelContent } from "./lesson";

export interface QuizQuestionPayload {
  question_index: number;
  question: string;
  options: string[];
}

export interface StudentQuizLoadResponse {
  lesson_id: number;
  topic_name: string;
  subject: string;
  difficulty: DifficultyKey;
  total_questions: number;
  questions: QuizQuestionPayload[];
}

export interface QuizAnswerSubmission {
  question_index: number;
  selected_answer: string;
}

export interface QuizSubmitRequest {
  lesson_id: number;
  difficulty: DifficultyKey;
  answers: QuizAnswerSubmission[];
}

export interface QuizQuestionResult {
  question_index: number;
  question: string;
  options: string[];
  selected_answer: string | null;
  correct_answer: string;
  is_correct: boolean;
  explanation: string;
}

export interface QuizAttemptResponse {
  id: number;
  lesson_id: number;
  topic_name: string;
  subject: string;
  difficulty: DifficultyKey;
  student_id: number;
  student_name: string;
  student_identifier: string;
  score: number;
  total_questions: number;
  percentage: number;
  results: QuizQuestionResult[];
  submitted_at: string;
}

export interface TeacherQuizSummary {
  lesson_id: number;
  topic_name: string;
  subject: string;
  grade_or_semester: string;
  easy: DifficultyLevelContent;
  intermediate: DifficultyLevelContent;
  hard: DifficultyLevelContent;
  attempts_count: number;
}

export interface AssignmentCreateRequest {
  lesson_id: number;
  title: string;
  instructions: string;
  max_marks: number;
  due_at: string;
}

export interface AssignmentResponse {
  id: number;
  lesson_id: number;
  lesson_topic: string;
  subject: string;
  title: string;
  instructions: string;
  max_marks: number;
  due_at: string;
  submissions_count: number;
  graded_count: number;
  created_at: string;
}

export interface StudentAssignmentSubmissionRequest {
  submission_text: string;
}

export interface AssignmentSubmissionResponse {
  id: number;
  assignment_id: number;
  student_id: number;
  student_name: string;
  student_identifier: string;
  submission_text: string;
  marks_awarded: number | null;
  max_marks: number;
  feedback: string | null;
  submitted_at: string;
  graded_at: string | null;
}

export interface GradeSubmissionRequest {
  marks_awarded: number;
  feedback?: string | null;
}

export interface StudentAssignmentItem {
  id: number;
  lesson_id: number;
  lesson_topic: string;
  subject: string;
  title: string;
  instructions: string;
  max_marks: number;
  due_at: string;
  submission: AssignmentSubmissionResponse | null;
}
