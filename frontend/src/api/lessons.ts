import { apiFetch, extractApiError } from "./client";
import {
  validateGeneratedLessonResponse,
  validateStudentLessonContent,
} from "../lib/validateLesson";
import type {
  LessonAccessStatusResponse,
  LessonCompletionProgress,
  LessonGenerateRequest,
  LessonGenerateResponse,
  LessonSavedResponse,
  LessonSaveRequest,
  LessonStudentsResponse,
  StudentDashboardResponse,
  StudentDoubtRequest,
  StudentDoubtResponse,
  StudentJoinedLessonResponse,
  StudentJoinLessonRequest,
  StudentProgressUpdateRequest,
  SubjectCreateRequest,
  SubjectResponse,
} from "../types/lesson";

export function formatAccessCode(code: string): string {
  const cleaned = code.replace(/[\s-]+/g, "").toUpperCase();
  if (cleaned.length === 8) {
    return `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`;
  }
  return cleaned;
}

export async function listTeacherSubjects(
  signal?: AbortSignal
): Promise<SubjectResponse[]> {
  const response = await apiFetch("/api/v1/subjects", {
    method: "GET",
    signal,
  });
  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to load subjects")
    );
  }
  return (await response.json()) as SubjectResponse[];
}

export async function createTeacherSubject(
  payload: SubjectCreateRequest
): Promise<SubjectResponse> {
  const response = await apiFetch("/api/v1/subjects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to create subject")
    );
  }
  return (await response.json()) as SubjectResponse;
}

export async function generateLesson(
  payload: LessonGenerateRequest,
  signal?: AbortSignal
): Promise<LessonGenerateResponse> {
  const response = await apiFetch("/api/v1/lessons/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    throw new Error(
      await extractApiError(
        response,
        "Failed to generate lesson with Gemini AI"
      )
    );
  }

  const raw: unknown = await response.json();
  return validateGeneratedLessonResponse(raw);
}

export async function saveLesson(
  payload: LessonSaveRequest
): Promise<LessonSavedResponse> {
  const response = await apiFetch("/api/v1/lessons", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to save lesson")
    );
  }

  return (await response.json()) as LessonSavedResponse;
}

export async function listLessons(
  signal?: AbortSignal
): Promise<LessonSavedResponse[]> {
  const response = await apiFetch("/api/v1/lessons", {
    method: "GET",
    signal,
  });

  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to load saved lessons")
    );
  }

  return (await response.json()) as LessonSavedResponse[];
}

export async function regenerateLessonCode(
  lessonId: number
): Promise<LessonAccessStatusResponse> {
  const response = await apiFetch(
    `/api/v1/lessons/${lessonId}/access-code/regenerate`,
    { method: "POST" }
  );

  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to regenerate access code")
    );
  }

  return (await response.json()) as LessonAccessStatusResponse;
}

export async function toggleLessonAccess(
  lessonId: number,
  isAccessEnabled: boolean
): Promise<LessonAccessStatusResponse> {
  const response = await apiFetch(`/api/v1/lessons/${lessonId}/access`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ is_access_enabled: isAccessEnabled }),
  });

  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to update lesson access")
    );
  }

  return (await response.json()) as LessonAccessStatusResponse;
}

export async function getLessonStudents(
  lessonId: number,
  signal?: AbortSignal
): Promise<LessonStudentsResponse> {
  const response = await apiFetch(`/api/v1/lessons/${lessonId}/students`, {
    method: "GET",
    signal,
  });

  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to load joined students")
    );
  }

  return (await response.json()) as LessonStudentsResponse;
}

export async function joinLessonByCode(
  payload: StudentJoinLessonRequest
): Promise<StudentJoinedLessonResponse> {
  const response = await apiFetch("/api/v1/lessons/join", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Could not join lesson")
    );
  }

  const raw = (await response.json()) as StudentJoinedLessonResponse;
  return {
    ...raw,
    content: validateStudentLessonContent(raw.content),
  };
}

export async function getStudentDashboard(
  signal?: AbortSignal
): Promise<StudentDashboardResponse> {
  const response = await apiFetch("/api/v1/lessons/student/dashboard", {
    method: "GET",
    signal,
  });

  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to load student dashboard")
    );
  }

  const raw = (await response.json()) as StudentDashboardResponse;
  return {
    ...raw,
    lessons: raw.lessons.map((item) => ({
      ...item,
      content:
        item.is_access_enabled && item.content
          ? validateStudentLessonContent(item.content)
          : null,
    })),
  };
}

export async function updateStudentProgress(
  lessonId: number,
  payload: StudentProgressUpdateRequest
): Promise<LessonCompletionProgress> {
  const response = await apiFetch(
    `/api/v1/lessons/${lessonId}/student-progress`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );

  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to update lesson progress")
    );
  }

  return (await response.json()) as LessonCompletionProgress;
}

export async function askStudentDoubt(
  lessonId: number,
  payload: StudentDoubtRequest
): Promise<StudentDoubtResponse> {
  const response = await apiFetch(`/api/v1/lessons/${lessonId}/doubt-assistant`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Doubt Assistant could not answer right now")
    );
  }

  return (await response.json()) as StudentDoubtResponse;
}
