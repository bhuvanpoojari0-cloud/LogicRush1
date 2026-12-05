from fastapi.testclient import TestClient

from app.core.config import Settings
from app.db.session import _normalize_database_url
from app.main import app

client = TestClient(app)


def test_root_health_check() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["app"] == "EduMate AI"
    assert "timestamp" in payload


def test_v1_health_check() -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert isinstance(payload["database_configured"], bool)
    assert isinstance(payload["gemini_configured"], bool)


def test_database_url_fallback_and_normalization(monkeypatch) -> None:
    monkeypatch.setenv(
        "POSTGRES_URL",
        "postgres://user:pass@db.supabase.co:6543/postgres?sslmode=require&supa=base-pooler.x&pgbouncer=true",
    )
    settings = Settings(DATABASE_URL=None, _env_file=None)
    assert settings.DATABASE_URL is not None
    normalized = _normalize_database_url(settings.DATABASE_URL)
    assert normalized == "postgresql+psycopg://user:pass@db.supabase.co:6543/postgres?sslmode=require"
