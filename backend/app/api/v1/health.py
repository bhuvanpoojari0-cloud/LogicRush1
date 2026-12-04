from datetime import datetime, timezone

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings, is_configured_gemini_key
from app.schemas.health import (
    GeminiKeySlotStatus,
    HealthResponse,
    SystemConfigStatusResponse,
)

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse, summary="Health check")
def health_check(settings: Settings = Depends(get_settings)) -> HealthResponse:
    """Return service health and environment configuration readiness."""
    return HealthResponse(
        status="ok",
        app=settings.APP_NAME,
        version=settings.APP_VERSION,
        environment=settings.ENVIRONMENT,
        timestamp=datetime.now(timezone.utc),
        database_configured=bool(settings.DATABASE_URL),
        gemini_configured=len(settings.configured_gemini_key_slots()) > 0,
    )


@router.get(
    "/config/status",
    response_model=SystemConfigStatusResponse,
    summary="Configuration status without revealing any secret values",
)
def config_status(
    settings: Settings = Depends(get_settings),
) -> SystemConfigStatusResponse:
    """Report which Gemini API key slots are configured without exposing their values."""
    slots = [
        GeminiKeySlotStatus(
            slot="GEMINI_API_KEY_1",
            configured=is_configured_gemini_key(settings.GEMINI_API_KEY_1),
        ),
        GeminiKeySlotStatus(
            slot="GEMINI_API_KEY_2",
            configured=is_configured_gemini_key(settings.GEMINI_API_KEY_2),
        ),
        GeminiKeySlotStatus(
            slot="GEMINI_API_KEY_3",
            configured=is_configured_gemini_key(settings.GEMINI_API_KEY_3),
        ),
    ]
    configured_count = sum(1 for item in slots if item.configured)

    return SystemConfigStatusResponse(
        app=settings.APP_NAME,
        environment=settings.ENVIRONMENT,
        database_configured=bool(settings.DATABASE_URL),
        gemini_model=settings.GEMINI_MODEL,
        gemini_configured=configured_count > 0,
        configured_keys_count=configured_count,
        total_key_slots=len(slots),
        gemini_keys=slots,
        retry_attempts_per_key=settings.GEMINI_MAX_RETRIES_PER_KEY,
        fallback_policy=(
            "Controlled fallback on temporary service failures only (5xx / network timeouts). "
            "Quota, billing, and restriction errors halt immediately without switching keys."
        ),
    )
