export interface StudioQuizItem {
  id: string;
  question: string;
  options: [string, string, string, string] | string[];
  correct_answer: string;
}

export interface StudioGeneratedLesson {
  topic: string;
  explanation: string;
  quiz: StudioQuizItem[];
  model: string;
}

export interface StudioLessonTeacherView {
  id: string;
  code: string;
  teacherId: string;
  teacherName: string;
  topic: string;
  explanation: string;
  quiz: StudioQuizItem[];
  createdAt: string;
}

export interface StudioStudentQuizQuestion {
  id: string;
  question: string;
  options: string[];
}

export interface StudioResultItem {
  id: string;
  lessonId: string;
  teacherId: string;
  lessonTopic: string;
  code: string;
  studentId: string;
  studentName: string;
  score: number;
  total: number;
  percentage: number;
  submittedAt: string;
}

export interface StudioLessonStudentView {
  id: string;
  code: string;
  topic: string;
  explanation: string;
  quiz: StudioStudentQuizQuestion[];
  createdAt: string;
  existingResult: StudioResultItem | null;
}

export interface StudioPerformanceResponse {
  lessons: StudioLessonTeacherView[];
  results: StudioResultItem[];
  selectedLessonId: string | null;
  classAverage: number;
  totalSubmissions: number;
}
