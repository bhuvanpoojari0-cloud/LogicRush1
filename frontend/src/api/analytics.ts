import { apiFetch, extractApiError } from "./client";
import type {
  AnalyticsFilters,
  StudentDetailAnalyticsResponse,
  TeacherAnalyticsResponse,
} from "../types/analytics";

function buildFilterParams(filters: Partial<AnalyticsFilters>): string {
  const params = new URLSearchParams();
  if (filters.subject) params.set("subject", filters.subject);
  if (filters.lessonId) params.set("lesson_id", filters.lessonId);
  if (filters.studentIdentifier) {
    params.set("student_identifier", filters.studentIdentifier);
  }
  if (filters.dateFrom) params.set("date_from", filters.dateFrom);
  if (filters.dateTo) params.set("date_to", filters.dateTo);
  return params.toString();
}

export async function getTeacherAnalytics(
  filters: Partial<AnalyticsFilters>,
  signal?: AbortSignal
): Promise<TeacherAnalyticsResponse> {
  const qs = buildFilterParams(filters);
  const path = qs
    ? `/api/v1/analytics/teacher?${qs}`
    : "/api/v1/analytics/teacher";

  const response = await apiFetch(path, { method: "GET", signal });

  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to load teacher analytics")
    );
  }
  return (await response.json()) as TeacherAnalyticsResponse;
}

export async function getStudentDetailAnalytics(
  studentIdentifier: string,
  filters: Partial<AnalyticsFilters>,
  signal?: AbortSignal
): Promise<StudentDetailAnalyticsResponse> {
  const qs = buildFilterParams({
    subject: filters.subject,
    lessonId: filters.lessonId,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
  });
  const encodedId = encodeURIComponent(studentIdentifier);
  const path = qs
    ? `/api/v1/analytics/teacher/students/${encodedId}?${qs}`
    : `/api/v1/analytics/teacher/students/${encodedId}`;

  const response = await apiFetch(path, { method: "GET", signal });

  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to load student analytics")
    );
  }
  return (await response.json()) as StudentDetailAnalyticsResponse;
}
