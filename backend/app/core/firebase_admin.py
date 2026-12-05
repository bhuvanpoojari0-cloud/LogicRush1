"""Firebase Admin SDK initialization, ID token verification, and Bearer middleware."""

from __future__ import annotations

import base64
import hashlib
import json
import os
from pathlib import Path
import re
import threading
import time
from typing import Any

import firebase_admin
from firebase_admin import auth as fb_auth
from firebase_admin import credentials, firestore
from fastapi import Request
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
import jwt as pyjwt
import requests as http_requests
from requests.adapters import HTTPAdapter
from starlette.concurrency import run_in_threadpool
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.config import BACKEND_DIR, Settings, get_settings

_FIREBASE_APP_NAME = "edumate-ai"
_FIREBASE_CERTS_URL = (
    "https://www.googleapis.com/robot/v1/metadata/x509/"
    "securetoken@system.gserviceaccount.com"
)
_HTTP_SESSION = http_requests.Session()
_HTTP_ADAPTER = HTTPAdapter(pool_connections=16, pool_maxsize=32)
_HTTP_SESSION.mount("https://", _HTTP_ADAPTER)
_HTTP_SESSION.mount("http://", _HTTP_ADAPTER)

_TOKEN_CACHE_TTL_SECONDS = 300.0
_TOKEN_CACHE_MAX_ENTRIES = 512
_TOKEN_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_TOKEN_CACHE_LOCK = threading.Lock()
_TOKEN_INFLIGHT_LOCK = threading.Lock()
_TOKEN_INFLIGHT: dict[str, threading.Event] = {}


class _CachedCertsGoogleRequest(google_requests.Request):
    """Caches Google public cert GET responses in memory per Cache-Control."""

    def __init__(self, session: http_requests.Session) -> None:
        super().__init__(session=session)
        self._certs_lock = threading.Lock()
        self._certs_cache: dict[str, tuple[float, Any]] = {}

    @staticmethod
    def _parse_max_age(headers: Any) -> float:
        raw = ""
        if headers is not None:
            raw = str(headers.get("cache-control") or headers.get("Cache-Control") or "")
        match = re.search(r"max-age=(\d+)", raw, flags=re.IGNORECASE)
        if not match:
            return 3600.0
        return float(max(60, min(int(match.group(1)), 21600)))

    def invalidate(self, url: str | None = None) -> None:
        with self._certs_lock:
            if url is None:
                self._certs_cache.clear()
            else:
                self._certs_cache.pop(url, None)

    def __call__(
        self,
        url,
        method="GET",
        body=None,
        headers=None,
        timeout=5,
        **kwargs,
    ):
        if method.upper() == "GET" and url == _FIREBASE_CERTS_URL:
            now = time.time()
            with self._certs_lock:
                entry = self._certs_cache.get(url)
                if entry is not None and entry[0] > now:
                    return entry[1]

            response = super().__call__(
                url,
                method=method,
                body=body,
                headers=headers,
                timeout=timeout,
                **kwargs,
            )
            if getattr(response, "status", None) == 200:
                ttl = self._parse_max_age(getattr(response, "headers", None))
                with self._certs_lock:
                    self._certs_cache[url] = (time.time() + ttl, response)
            return response

        return super().__call__(
            url,
            method=method,
            body=body,
            headers=headers,
            timeout=timeout,
            **kwargs,
        )


_GOOGLE_REQUEST = _CachedCertsGoogleRequest(session=_HTTP_SESSION)


def warm_firebase_auth_resources() -> None:
    """Pre-fetch Google Firebase public certs so the first login verifies immediately."""
    try:
        _GOOGLE_REQUEST(_FIREBASE_CERTS_URL, method="GET", timeout=5)
    except Exception:
        pass


def _resolve_service_account_path(settings: Settings) -> Path | None:
    """Locate a local Firebase service account JSON file from env or default path."""
    raw_path = (
        settings.FIREBASE_SERVICE_ACCOUNT_PATH
        or os.environ.get("GOOGLE_APPLICATION_CREDENTIALS")
        or ""
    ).strip()
    if raw_path:
        candidate = Path(raw_path)
        if not candidate.is_absolute():
            candidate = (BACKEND_DIR / candidate).resolve()
        return candidate if candidate.is_file() else None

    default_path = BACKEND_DIR / "serviceAccountKey.json"
    return default_path if default_path.is_file() else None


def _load_service_account_dict(raw_json: str) -> dict[str, Any] | None:
    """Parse raw JSON or base64-encoded JSON service account credentials."""
    cleaned = raw_json.strip()
    if not cleaned:
        return None
    if cleaned.startswith("{"):
        return json.loads(cleaned)
    try:
        decoded = base64.b64decode(cleaned).decode("utf-8")
        if decoded.strip().startswith("{"):
            return json.loads(decoded)
    except Exception:
        return None
    return None


def get_firebase_admin_app(
    settings: Settings | None = None,
) -> firebase_admin.App | None:
    """Initialize (once) and return the Firebase Admin App if credentials are configured."""
    active_settings = settings or get_settings()

    try:
        return firebase_admin.get_app(_FIREBASE_APP_NAME)
    except ValueError:
        pass

    cred: credentials.Base | None = None
    if active_settings.FIREBASE_SERVICE_ACCOUNT_JSON:
        info = _load_service_account_dict(active_settings.FIREBASE_SERVICE_ACCOUNT_JSON)
        if info:
            cred = credentials.Certificate(info)

    if cred is None:
        sa_path = _resolve_service_account_path(active_settings)
        if sa_path is not None:
            cred = credentials.Certificate(str(sa_path))

    if cred is None:
        return None

    options: dict[str, Any] = {}
    if active_settings.FIREBASE_PROJECT_ID:
        options["projectId"] = active_settings.FIREBASE_PROJECT_ID

    return firebase_admin.initialize_app(
        cred,
        options=options or None,
        name=_FIREBASE_APP_NAME,
    )


def is_firebase_admin_configured(settings: Settings | None = None) -> bool:
    """Return True if Firebase Admin credentials are available and initialized."""
    return get_firebase_admin_app(settings) is not None


def get_firestore_client(
    settings: Settings | None = None,
) -> firestore.firestore.Client | None:
    """Return a Firestore client when Firebase Admin is configured, else None."""
    app = get_firebase_admin_app(settings)
    if app is None:
        return None
    return firestore.client(app=app)


def _get_cached_token_claims(cache_key: str) -> dict[str, Any] | None:
    now = time.time()
    with _TOKEN_CACHE_LOCK:
        entry = _TOKEN_CACHE.get(cache_key)
        if entry is None:
            return None
        expires_at, claims = entry
        if expires_at <= now:
            _TOKEN_CACHE.pop(cache_key, None)
            return None
        return dict(claims)


def _set_cached_token_claims(cache_key: str, claims: dict[str, Any]) -> None:
    exp = claims.get("exp")
    if not isinstance(exp, (int, float)):
        return
    now = time.time()
    expires_at = min(now + _TOKEN_CACHE_TTL_SECONDS, float(exp) - 5.0)
    if expires_at <= now:
        return
    with _TOKEN_CACHE_LOCK:
        if len(_TOKEN_CACHE) >= _TOKEN_CACHE_MAX_ENTRIES:
            _TOKEN_CACHE.clear()
        _TOKEN_CACHE[cache_key] = (expires_at, dict(claims))


def verify_firebase_id_token(
    id_token: str,
    settings: Settings | None = None,
) -> dict[str, Any]:
    """Verify a Firebase ID token via firebase-admin or Google public Firebase certs."""
    active_settings = settings or get_settings()
    project_id = (active_settings.FIREBASE_PROJECT_ID or "").strip()
    cache_key = (
        f"{project_id}:{hashlib.sha256(id_token.encode('utf-8')).hexdigest()}"
    )
    cached = _get_cached_token_claims(cache_key)
    if cached is not None:
        return cached

    # Deduplicate concurrent verifications of the exact same fresh token
    is_leader = False
    with _TOKEN_INFLIGHT_LOCK:
        event = _TOKEN_INFLIGHT.get(cache_key)
        if event is None:
            event = threading.Event()
            _TOKEN_INFLIGHT[cache_key] = event
            is_leader = True

    if not is_leader:
        event.wait(timeout=5.0)
        cached = _get_cached_token_claims(cache_key)
        if cached is not None:
            return cached

    try:
        app = get_firebase_admin_app(active_settings)
        if app is not None:
            claims = fb_auth.verify_id_token(id_token, app=app)
            claims.setdefault("uid", claims.get("user_id") or claims.get("sub"))
            _set_cached_token_claims(cache_key, claims)
            return claims

        if not project_id:
            raise RuntimeError(
                "FIREBASE_PROJECT_ID is not configured in backend/.env."
            )

        try:
            claims = google_id_token.verify_firebase_token(
                id_token,
                _GOOGLE_REQUEST,
                audience=project_id,
            )
        except Exception:
            # Retry once with fresh Google public certs in case keys rotated
            _GOOGLE_REQUEST.invalidate(_FIREBASE_CERTS_URL)
            claims = google_id_token.verify_firebase_token(
                id_token,
                _GOOGLE_REQUEST,
                audience=project_id,
            )
        claims.setdefault("uid", claims.get("user_id") or claims.get("sub"))
        _set_cached_token_claims(cache_key, claims)
        return claims
    finally:
        if is_leader:
            with _TOKEN_INFLIGHT_LOCK:
                finished = _TOKEN_INFLIGHT.pop(cache_key, None)
                if finished is not None:
                    finished.set()


def _is_likely_firebase_token(token: str, settings: Settings) -> bool:
    """Distinguish asymmetric Firebase ID tokens (RS256) from internal HS256 JWTs."""
    try:
        header = pyjwt.get_unverified_header(token)
    except pyjwt.PyJWTError:
        return False
    alg = str(header.get("alg") or "")
    return bool(alg and alg != settings.JWT_ALGORITHM)


class FirebaseAuthMiddleware(BaseHTTPMiddleware):
    """Middleware that verifies Firebase ID tokens from Authorization: Bearer headers."""

    async def dispatch(self, request: Request, call_next):
        request.state.firebase_user = None
        request.state.firebase_token = None
        request.state.firebase_auth_error = None

        auth_header = request.headers.get("Authorization") or ""
        if auth_header.lower().startswith("bearer "):
            token = auth_header[7:].strip()
            settings = get_settings()
            if token and _is_likely_firebase_token(token, settings):
                try:
                    decoded = await run_in_threadpool(
                        verify_firebase_id_token, token, settings
                    )
                    request.state.firebase_user = decoded
                    request.state.firebase_token = token
                except RuntimeError as exc:
                    request.state.firebase_auth_error = ("503", str(exc))
                except Exception as exc:
                    request.state.firebase_auth_error = (
                        "401",
                        f"Invalid or expired Firebase ID token: {exc}",
                    )

        return await call_next(request)
