import { apiFetch, extractApiError } from "./client";
import type {
  StudioGeneratedLesson,
  StudioLessonStudentView,
  StudioLessonTeacherView,
  StudioPerformanceResponse,
  StudioQuizItem,
  StudioResultItem,
} from "../types/studio";

export async function generateStudioLesson(
  topic: string,
  questionCount = 5,
  signal?: AbortSignal
): Promise<StudioGeneratedLesson> {
  const res = await apiFetch("/api/v1/studio/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic, question_count: questionCount }),
    signal,
  });
  if (!res.ok) {
    throw new Error(await extractApiError(res, "Lesson generation failed"));
  }
  return (await res.json()) as StudioGeneratedLesson;
}

export async function saveStudioLessonWithCode(payload: {
  topic: string;
  explanation: string;
  quiz: StudioQuizItem[];
}): Promise<StudioLessonTeacherView> {
  const res = await apiFetch("/api/v1/studio/lessons", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Failed to save lesson and generate code")
    );
  }
  return (await res.json()) as StudioLessonTeacherView;
}

export async function listTeacherStudioLessons(
  signal?: AbortSignal
): Promise<StudioLessonTeacherView[]> {
  const res = await apiFetch("/api/v1/studio/lessons", {
    method: "GET",
    signal,
  });
  if (!res.ok) {
    throw new Error(await extractApiError(res, "Unable to load lessons"));
  }
  return (await res.json()) as StudioLessonTeacherView[];
}

export async function getTeacherStudentPerformance(
  lessonId?: string,
  signal?: AbortSignal
): Promise<StudioPerformanceResponse> {
  const query = lessonId
    ? `?lesson_id=${encodeURIComponent(lessonId)}`
    : "";
  const res = await apiFetch(`/api/v1/studio/results${query}`, {
    method: "GET",
    signal,
  });
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Unable to load student performance")
    );
  }
  return (await res.json()) as StudioPerformanceResponse;
}

export async function joinStudioLessonByCode(
  code: string
): Promise<StudioLessonStudentView> {
  const res = await apiFetch("/api/v1/studio/lessons/join", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Could not open lesson with that code")
    );
  }
  return (await res.json()) as StudioLessonStudentView;
}

export async function submitStudioQuiz(
  lessonId: string,
  answers: Record<string, string>
): Promise<StudioResultItem> {
  const res = await apiFetch(`/api/v1/studio/lessons/${lessonId}/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ answers }),
  });
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Failed to submit assessment")
    );
  }
  return (await res.json()) as StudioResultItem;
}
