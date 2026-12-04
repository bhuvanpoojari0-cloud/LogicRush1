import re
import secrets

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.lesson import LessonAccessCode

CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
CODE_LENGTH = 8


def normalize_access_code(raw_code: str) -> str:
    """Normalize user-entered joining code by removing separators and uppercasing."""
    return re.sub(r"[\s-]+", "", raw_code.strip().upper())


def is_valid_code_format(normalized_code: str) -> bool:
    """Check that normalized code has expected length and allowed characters."""
    return len(normalized_code) == CODE_LENGTH and all(
        ch in CODE_ALPHABET for ch in normalized_code
    )


def generate_unique_access_code(db: Session, max_attempts: int = 16) -> str:
    """Generate a cryptographically random joining code not currently used by any lesson."""
    for _ in range(max_attempts):
        candidate = "".join(
            secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH)
        )
        exists = db.scalar(
            select(LessonAccessCode.id).where(
                LessonAccessCode.code == candidate
            )
        )
        if exists is None:
            return candidate
    raise RuntimeError("Failed to generate a unique lesson access code.")
