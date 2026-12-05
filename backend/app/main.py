import threading

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.health import health_check
from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.firebase_admin import (
    FirebaseAuthMiddleware,
    warm_firebase_auth_resources,
)
from app.schemas.health import HealthResponse


def create_application() -> FastAPI:
    """Create and configure the FastAPI application instance."""
    settings = get_settings()

    application = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        debug=settings.DEBUG,
        docs_url="/docs",
        redoc_url="/redoc",
    )

    allow_origin_regex = (
        r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$"
        if settings.ENVIRONMENT.lower() in {"development", "dev", "local"}
        else None
    )

    # Register FirebaseAuthMiddleware before CORSMiddleware so CORSMiddleware stays outermost
    application.add_middleware(FirebaseAuthMiddleware)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_origin_regex=allow_origin_regex,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.exception_handler(Exception)
    async def unhandled_exception_handler(
        _request: Request, exc: Exception
    ) -> JSONResponse:
        detail = (
            f"Internal server error: {exc}"
            if settings.DEBUG
            else "Internal server error."
        )
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": detail},
        )

    application.include_router(api_router, prefix="/api/v1")

    @application.get("/health", response_model=HealthResponse, tags=["Health"])
    def root_health_check() -> HealthResponse:
        """Top-level health-check endpoint for load balancers and quick checks."""
        return health_check(settings=settings)

    threading.Thread(target=warm_firebase_auth_resources, daemon=True).start()

    return application


app = create_application()
