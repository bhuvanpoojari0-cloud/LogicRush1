export type ChatMessageRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  user_id: string;
  role: ChatMessageRole;
  message: string;
  subject_context?: string | null;
  created_at: string;
}

export interface ChatHistoryResponse {
  messages: ChatMessage[];
  total: number;
}

export interface ChatSendPayload {
  message: string;
  subject?: string | null;
  mode?: string | null;
}

export interface ChatSendResponse {
  user_message: ChatMessage;
  assistant_message: ChatMessage;
  model_used: string;
}

export interface ChatClearResponse {
  deleted_count: number;
  status: string;
}
