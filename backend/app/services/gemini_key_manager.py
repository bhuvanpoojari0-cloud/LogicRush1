from collections.abc import Callable
import inspect
import logging
import threading
import time
from typing import TypeVar

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.core.config import Settings

logger = logging.getLogger(__name__)

T = TypeVar("T")

TRANSIENT_STATUS_CODES = {408, 500, 502, 503, 504}
NON_BYPASS_STATUS_CODES = {400, 401, 403, 404, 429}

NON_BYPASS_KEYWORDS = (
    "quota",
    "billing",
    "resource_exhausted",
    "rate limit",
    "rate_limit",
    "exceeded",
    "permission",
    "api key not valid",
    "api_key_invalid",
    "restricted",
    "disabled",
    "forbidden",
    "unauthorized",
)

TRANSIENT_KEYWORDS = (
    "temporarily unavailable",
    "service unavailable",
    "overloaded",
    "internal error",
    "deadline exceeded",
    "timed out",
    "timeout",
    "connection reset",
    "try again",
    "bad gateway",
    "gateway timeout",
)


class GeminiConfigError(RuntimeError):
    """Raised when no Gemini API keys are configured on the backend."""


class GeminiQuotaOrPolicyError(RuntimeError):
    """Raised on quota, billing, auth, or provider restriction errors (never triggers key fallback)."""


class GeminiServiceError(RuntimeError):
    """Raised when Gemini fails with temporary service errors or invalid output."""


def _is_non_bypass_error(status_code: int | None, message_lower: str) -> bool:
    if status_code in NON_BYPASS_STATUS_CODES:
        return True
    return any(keyword in message_lower for keyword in NON_BYPASS_KEYWORDS)


def _is_transient_failure(
    exc: Exception,
    status_code: int | None,
    message_lower: str,
) -> bool:
    if status_code in TRANSIENT_STATUS_CODES:
        return True
    if isinstance(exc, (TimeoutError, ConnectionError)):
        return True
    return any(keyword in message_lower for keyword in TRANSIENT_KEYWORDS)


def _format_non_bypass_message(
    slot_name: str,
    status_code: int | None,
    raw_message: str,
) -> str:
    lower = raw_message.lower()
    if status_code == 429 or any(
        w in lower for w in ("quota", "resource_exhausted", "rate limit", "billing")
    ):
        return (
            f"Gemini API quota, billing, or rate limit reached on {slot_name}. "
            "Controlled fallback does not switch keys to bypass quotas or billing limits."
        )
    if status_code in {401, 403} or any(
        w in lower for w in ("permission", "restricted", "unauthorized", "forbidden", "api key")
    ):
        return (
            f"Gemini API authorization or provider restriction error on {slot_name}. "
            "Check your backend API key permissions."
        )
    return f"Gemini API rejected request on {slot_name} ({status_code or 'error'}): {raw_message}"


def _build_default_client(api_key: str) -> genai.Client:
    """Create a genai.Client without redundant inner SDK retries (handled by GeminiKeyManager)."""
    client_cls = genai.Client
    try:
        sig = inspect.signature(client_cls)
        if "http_options" in sig.parameters or any(
            p.kind == inspect.Parameter.VAR_KEYWORD
            for p in sig.parameters.values()
        ):
            return client_cls(
                api_key=api_key,
                http_options=types.HttpOptions(
                    retry_options=types.HttpRetryOptions(attempts=1)
                ),
            )
    except (TypeError, ValueError):
        pass
    return client_cls(api_key=api_key)


class GeminiKeyManager:
    """
    Securely manages up to three configured Gemini API keys on the backend.

    - Never exposes raw key values in logs or errors.
    - Retries temporary service failures with exponential backoff.
    - Falls back to the next authorized key ONLY on temporary service failures.
    - Halts immediately on quota exhaustion, billing limits, or provider restrictions.
    """

    def __init__(
        self,
        settings: Settings,
        *,
        sleep_fn: Callable[[float], None] = time.sleep,
        client_factory: Callable[[str], genai.Client] | None = None,
    ) -> None:
        self._slots = settings.configured_gemini_key_slots()
        self._max_retries = max(0, settings.GEMINI_MAX_RETRIES_PER_KEY)
        self._backoff_base = max(0.0, settings.GEMINI_BACKOFF_BASE_SECONDS)
        self._sleep = sleep_fn
        self._client_factory = client_factory or _build_default_client
        self._clients: dict[str, genai.Client] = {}
        self._clients_lock = threading.Lock()

    def _get_client(self, slot_name: str, api_key: str) -> genai.Client:
        with self._clients_lock:
            client = self._clients.get(slot_name)
            if client is None:
                client = self._client_factory(api_key)
                self._clients[slot_name] = client
            return client

    @property
    def configured_slot_names(self) -> list[str]:
        return [slot_name for slot_name, _ in self._slots]

    def execute_with_fallback(
        self,
        operation: Callable[[genai.Client], T],
    ) -> tuple[T, str]:
        """Execute a Gemini SDK call with backoff retries and controlled transient fallback."""
        if not self._slots:
            raise GeminiConfigError(
                "No Gemini API keys are configured on the backend. "
                "Add GEMINI_API_KEY_1, GEMINI_API_KEY_2, or GEMINI_API_KEY_3 to backend/.env."
            )

        transient_failures: list[str] = []

        for slot_name, api_key in self._slots:
            client = self._get_client(slot_name, api_key)

            for attempt in range(self._max_retries + 1):
                try:
                    result = operation(client)
                    return result, slot_name
                except genai_errors.APIError as exc:
                    status_code = getattr(exc, "code", None)
                    raw_msg = getattr(exc, "message", None) or str(exc)
                    msg_lower = raw_msg.lower()

                    if _is_non_bypass_error(status_code, msg_lower):
                        logger.warning(
                            "Gemini policy/quota stop on %s (status=%s); fallback halted.",
                            slot_name,
                            status_code,
                        )
                        raise GeminiQuotaOrPolicyError(
                            _format_non_bypass_message(
                                slot_name, status_code, raw_msg
                            )
                        ) from exc

                    if _is_transient_failure(exc, status_code, msg_lower):
                        logger.warning(
                            "Transient Gemini error on %s (attempt %d/%d, status=%s).",
                            slot_name,
                            attempt + 1,
                            self._max_retries + 1,
                            status_code,
                        )
                        if attempt < self._max_retries:
                            delay = self._backoff_base * (2**attempt)
                            if delay > 0:
                                self._sleep(delay)
                            continue
                        transient_failures.append(
                            f"{slot_name} (status={status_code or 'transient'})"
                        )
                        break

                    raise GeminiServiceError(
                        f"Gemini API error on {slot_name}: {raw_msg}"
                    ) from exc

                except Exception as exc:
                    msg_lower = str(exc).lower()
                    if _is_non_bypass_error(None, msg_lower):
                        raise GeminiQuotaOrPolicyError(
                            _format_non_bypass_message(slot_name, None, str(exc))
                        ) from exc

                    if _is_transient_failure(exc, None, msg_lower):
                        logger.warning(
                            "Transient Gemini transport error on %s (attempt %d/%d).",
                            slot_name,
                            attempt + 1,
                            self._max_retries + 1,
                        )
                        if attempt < self._max_retries:
                            delay = self._backoff_base * (2**attempt)
                            if delay > 0:
                                self._sleep(delay)
                            continue
                        transient_failures.append(f"{slot_name} (network/timeout)")
                        break

                    raise GeminiServiceError(
                        f"Unexpected Gemini error on {slot_name}: {exc}"
                    ) from exc

        raise GeminiServiceError(
            "Gemini AI service is temporarily unavailable across all configured keys "
            f"({', '.join(transient_failures)}). Please try again shortly."
        )
