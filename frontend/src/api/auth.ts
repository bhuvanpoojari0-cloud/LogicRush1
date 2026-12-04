import { apiFetch, extractApiError } from "./client";
import type {
  AuthenticatedUser,
  AuthTokenResponse,
  LoginPayload,
  StudentRegisterPayload,
  TeacherRegisterPayload,
} from "../types/auth";

export async function registerTeacher(
  payload: TeacherRegisterPayload
): Promise<AuthTokenResponse> {
  const res = await apiFetch("/api/v1/auth/teacher/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Teacher registration failed")
    );
  }
  return (await res.json()) as AuthTokenResponse;
}

export async function loginTeacher(
  payload: LoginPayload
): Promise<AuthTokenResponse> {
  const res = await apiFetch("/api/v1/auth/teacher/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await extractApiError(res, "Teacher login failed"));
  }
  return (await res.json()) as AuthTokenResponse;
}

export async function registerStudent(
  payload: StudentRegisterPayload
): Promise<AuthTokenResponse> {
  const res = await apiFetch("/api/v1/auth/student/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Student registration failed")
    );
  }
  return (await res.json()) as AuthTokenResponse;
}

export async function loginStudent(
  payload: LoginPayload
): Promise<AuthTokenResponse> {
  const res = await apiFetch("/api/v1/auth/student/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await extractApiError(res, "Student login failed"));
  }
  return (await res.json()) as AuthTokenResponse;
}

export async function fetchCurrentUser(
  signal?: AbortSignal
): Promise<AuthenticatedUser> {
  const res = await apiFetch("/api/v1/auth/me", { method: "GET", signal });
  if (!res.ok) {
    throw new Error(await extractApiError(res, "Session verification failed"));
  }
  return (await res.json()) as AuthenticatedUser;
}
