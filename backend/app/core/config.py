from functools import lru_cache
from pathlib import Path
from typing import Annotated

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]

_PLACEHOLDER_KEYS = {
    "your_first_gemini_api_key",
    "your_second_gemini_api_key",
    "your_third_gemini_api_key",
    "your-google-gemini-api-key",
}


def is_configured_gemini_key(raw_value: str | None) -> bool:
    """Return True if a Gemini API key is set to a non-empty, non-placeholder value."""
    if not raw_value:
        return False
    cleaned = raw_value.strip()
    return bool(cleaned) and cleaned.lower() not in _PLACEHOLDER_KEYS


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env file."""

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "EduMate AI"
    APP_VERSION: str = "0.1.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    CORS_ORIGINS: Annotated[list[str], NoDecode] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
    ]

    DATABASE_URL: str | None = None
    JWT_SECRET_KEY: str = "edumate-dev-secret-key-change-in-production-min-32b"
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 720

    GEMINI_API_KEY_1: str | None = None
    GEMINI_API_KEY_2: str | None = None
    GEMINI_API_KEY_3: str | None = None
    GEMINI_MODEL: str = "gemini-3.1-flash-lite"
    GEMINI_MAX_RETRIES_PER_KEY: int = 1
    GEMINI_BACKOFF_BASE_SECONDS: float = 0.5

    # Firebase Admin SDK (backend only - never commit service account keys)
    FIREBASE_PROJECT_ID: str = "logicrush"
    FIREBASE_SERVICE_ACCOUNT_PATH: str | None = None
    FIREBASE_SERVICE_ACCOUNT_JSON: str | None = None

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    def configured_gemini_key_slots(self) -> list[tuple[str, str]]:
        """Return ordered (env_var_name, secret_value) pairs for configured keys."""
        slots = [
            ("GEMINI_API_KEY_1", self.GEMINI_API_KEY_1),
            ("GEMINI_API_KEY_2", self.GEMINI_API_KEY_2),
            ("GEMINI_API_KEY_3", self.GEMINI_API_KEY_3),
        ]
        return [
            (name, value.strip())
            for name, value in slots
            if is_configured_gemini_key(value) and value is not None
        ]


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()
