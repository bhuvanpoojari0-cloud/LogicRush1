import { apiFetch, extractApiError } from "./client";
import type {
  AssignmentCreateRequest,
  AssignmentResponse,
  AssignmentSubmissionResponse,
  GradeSubmissionRequest,
  QuizAttemptResponse,
  QuizSubmitRequest,
  StudentAssignmentItem,
  StudentAssignmentSubmissionRequest,
  StudentQuizLoadResponse,
  TeacherQuizSummary,
} from "../types/assessment";
import type { DifficultyKey } from "../types/lesson";

export async function loadStudentQuiz(
  lessonId: number,
  difficulty: DifficultyKey,
  signal?: AbortSignal
): Promise<StudentQuizLoadResponse> {
  const params = new URLSearchParams({ difficulty });
  const response = await apiFetch(
    `/api/v1/quizzes/lesson/${lessonId}?${params.toString()}`,
    { method: "GET", signal }
  );
  if (!response.ok) {
    throw new Error(await extractApiError(response, "Failed to load quiz"));
  }
  return (await response.json()) as StudentQuizLoadResponse;
}

export async function submitQuizAttempt(
  payload: QuizSubmitRequest
): Promise<QuizAttemptResponse> {
  const response = await apiFetch("/api/v1/quizzes/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await extractApiError(response, "Failed to submit quiz"));
  }
  return (await response.json()) as QuizAttemptResponse;
}

export async function listStudentQuizAttempts(
  lessonId?: number,
  signal?: AbortSignal
): Promise<QuizAttemptResponse[]> {
  const query = new URLSearchParams();
  if (lessonId !== undefined) {
    query.set("lesson_id", String(lessonId));
  }
  const qs = query.toString();
  const response = await apiFetch(
    qs
      ? `/api/v1/quizzes/student/attempts?${qs}`
      : "/api/v1/quizzes/student/attempts",
    { method: "GET", signal }
  );
  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to load quiz attempts")
    );
  }
  return (await response.json()) as QuizAttemptResponse[];
}

export async function listTeacherQuizAttempts(
  params: { lessonId?: number; studentId?: number },
  signal?: AbortSignal
): Promise<QuizAttemptResponse[]> {
  const query = new URLSearchParams();
  if (params.lessonId !== undefined) {
    query.set("lesson_id", String(params.lessonId));
  }
  if (params.studentId !== undefined) {
    query.set("student_id", String(params.studentId));
  }
  const qs = query.toString();
  const response = await apiFetch(
    qs ? `/api/v1/quizzes/attempts?${qs}` : "/api/v1/quizzes/attempts",
    { method: "GET", signal }
  );
  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to load quiz attempts")
    );
  }
  return (await response.json()) as QuizAttemptResponse[];
}

export async function listTeacherQuizzes(
  signal?: AbortSignal
): Promise<TeacherQuizSummary[]> {
  const response = await apiFetch("/api/v1/quizzes/teacher", {
    method: "GET",
    signal,
  });
  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to load generated quizzes")
    );
  }
  return (await response.json()) as TeacherQuizSummary[];
}

export async function createAssignment(
  payload: AssignmentCreateRequest
): Promise<AssignmentResponse> {
  const response = await apiFetch("/api/v1/assignments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to create assignment")
    );
  }
  return (await response.json()) as AssignmentResponse;
}

export async function listTeacherAssignments(
  signal?: AbortSignal
): Promise<AssignmentResponse[]> {
  const response = await apiFetch("/api/v1/assignments", {
    method: "GET",
    signal,
  });
  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to load assignments")
    );
  }
  return (await response.json()) as AssignmentResponse[];
}

export async function listAssignmentSubmissions(
  assignmentId: number,
  signal?: AbortSignal
): Promise<AssignmentSubmissionResponse[]> {
  const response = await apiFetch(
    `/api/v1/assignments/${assignmentId}/submissions`,
    { method: "GET", signal }
  );
  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to load student submissions")
    );
  }
  return (await response.json()) as AssignmentSubmissionResponse[];
}

export async function gradeSubmission(
  submissionId: number,
  payload: GradeSubmissionRequest
): Promise<AssignmentSubmissionResponse> {
  const response = await apiFetch(
    `/api/v1/assignments/submissions/${submissionId}/grade`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  if (!response.ok) {
    throw new Error(await extractApiError(response, "Failed to save marks"));
  }
  return (await response.json()) as AssignmentSubmissionResponse;
}

export async function listStudentAssignments(
  lessonId?: number,
  signal?: AbortSignal
): Promise<StudentAssignmentItem[]> {
  const query = new URLSearchParams();
  if (lessonId !== undefined) {
    query.set("lesson_id", String(lessonId));
  }
  const qs = query.toString();
  const response = await apiFetch(
    qs ? `/api/v1/assignments/student?${qs}` : "/api/v1/assignments/student",
    { method: "GET", signal }
  );
  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to load assignments")
    );
  }
  return (await response.json()) as StudentAssignmentItem[];
}

export async function submitStudentAssignment(
  assignmentId: number,
  payload: StudentAssignmentSubmissionRequest
): Promise<AssignmentSubmissionResponse> {
  const response = await apiFetch(`/api/v1/assignments/${assignmentId}/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to submit assignment")
    );
  }
  return (await response.json()) as AssignmentSubmissionResponse;
}
