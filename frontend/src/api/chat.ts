import type {
  ChatClearResponse,
  ChatHistoryResponse,
  ChatSendPayload,
  ChatSendResponse,
} from "../types/chat";
import { apiFetch, extractApiError } from "./client";

export async function fetchChatHistory(
  signal?: AbortSignal
): Promise<ChatHistoryResponse> {
  const res = await apiFetch("/api/v1/chat/history", {
    method: "GET",
    signal,
  });
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Unable to load your conversation history.")
    );
  }
  return (await res.json()) as ChatHistoryResponse;
}

export async function sendChatMessage(
  payload: ChatSendPayload
): Promise<ChatSendResponse> {
  const res = await apiFetch("/api/v1/chat/message", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await extractApiError(
        res,
        "EduMate AI Assistant is temporarily unavailable. Please try again."
      )
    );
  }
  return (await res.json()) as ChatSendResponse;
}

export async function clearChatHistory(): Promise<ChatClearResponse> {
  const res = await apiFetch("/api/v1/chat/history", {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error(
      await extractApiError(res, "Unable to clear conversation history.")
    );
  }
  return (await res.json()) as ChatClearResponse;
}
