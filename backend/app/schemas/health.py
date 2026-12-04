from datetime import datetime

from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Response payload for the backend health-check endpoint."""

    status: str
    app: str
    version: str
    environment: str
    timestamp: datetime
    database_configured: bool
    gemini_configured: bool


class GeminiKeySlotStatus(BaseModel):
    """Non-secret configuration status for one Gemini API key slot."""

    slot: str
    configured: bool


class SystemConfigStatusResponse(BaseModel):
    """Safe configuration status response (never reveals secret values)."""

    app: str
    environment: str
    database_configured: bool
    gemini_model: str
    gemini_configured: bool
    configured_keys_count: int
    total_key_slots: int
    gemini_keys: list[GeminiKeySlotStatus]
    retry_attempts_per_key: int
    fallback_policy: str
