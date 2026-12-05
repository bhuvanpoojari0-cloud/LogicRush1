import type { HealthResponse, SystemConfigStatusResponse } from "../types/api";

const configuredBaseUrl = (import.meta.env.VITE_API_BASE_URL || "").trim();
const API_BASE_URL = (
  configuredBaseUrl || (import.meta.env.DEV ? "" : "http://127.0.0.1:8000")
).replace(/\/+$/, "");

const AUTH_TOKEN_KEY = "edumate_auth_token";
const AUTH_USER_KEY = "edumate_auth_user";

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthSession(token: string, userJson: string): void {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
  localStorage.setItem(AUTH_USER_KEY, userJson);
}

export function getStoredUserJson(): string | null {
  try {
    return localStorage.getItem(AUTH_USER_KEY);
  } catch {
    return null;
  }
}

export function clearAuthSession(): void {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
}

export async function extractApiError(
  response: Response,
  fallback: string
): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body?.detail === "string" && body.detail.trim()) {
      return body.detail;
    }
    if (Array.isArray(body?.detail) && body.detail.length > 0) {
      const first = body.detail[0] as { msg?: string };
      if (first?.msg) return first.msg;
    }
  } catch {
    // Ignore non-JSON error bodies
  }
  return `${fallback} (HTTP ${response.status})`;
}

export async function apiFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  const token = getAuthToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }

    const originHint =
      typeof window !== "undefined" ? window.location.origin : "the frontend";
    const backendTarget = API_BASE_URL || "http://127.0.0.1:8000";
    throw new Error(
      `Unable to reach the EduMate AI backend at ${backendTarget}. Confirm the FastAPI server is running on port 8000 and CORS permits requests from ${originHint}.`
    );
  }
}

export async function fetchHealth(
  signal?: AbortSignal
): Promise<HealthResponse> {
  const response = await apiFetch("/api/v1/health", {
    method: "GET",
    signal,
  });

  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Backend health request failed")
    );
  }

  return (await response.json()) as HealthResponse;
}

export async function fetchConfigStatus(
  signal?: AbortSignal
): Promise<SystemConfigStatusResponse> {
  const response = await apiFetch("/api/v1/config/status", {
    method: "GET",
    signal,
  });

  if (!response.ok) {
    throw new Error(
      await extractApiError(response, "Failed to load configuration status")
    );
  }

  return (await response.json()) as SystemConfigStatusResponse;
}

export { API_BASE_URL };
