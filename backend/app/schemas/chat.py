from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

ChatMessageRole = Literal["user", "assistant"]


class ChatSendRequest(BaseModel):
    """Payload to send a message to EduMate AI Assistant."""

    message: str = Field(..., min_length=1, max_length=6000)
    subject: str | None = Field(default=None, max_length=160)
    mode: str | None = Field(default=None, max_length=64)

    @field_validator("message")
    @classmethod
    def validate_message(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Please enter a message before sending.")
        return cleaned

    @field_validator("subject", "mode")
    @classmethod
    def normalize_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class ChatMessageResponse(BaseModel):
    """Serialized chat turn returned to the frontend."""

    id: str
    user_id: str
    role: ChatMessageRole
    message: str
    subject_context: str | None = None
    created_at: datetime


class ChatHistoryResponse(BaseModel):
    """Chronological conversation history for the authenticated user."""

    messages: list[ChatMessageResponse]
    total: int


class ChatSendResponse(BaseModel):
    """Saved user message and AI-generated reply."""

    user_message: ChatMessageResponse
    assistant_message: ChatMessageResponse
    model_used: str


class ChatClearResponse(BaseModel):
    """Result after clearing the user's conversation history."""

    deleted_count: int
    status: str = "cleared"
