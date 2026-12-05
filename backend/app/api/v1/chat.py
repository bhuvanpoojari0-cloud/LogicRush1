from datetime import datetime, timezone
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.deps import Settings, get_current_user_claims, get_db, get_settings
from app.models.chat import ChatHistoryRecord
from app.schemas.chat import (
    ChatClearResponse,
    ChatHistoryResponse,
    ChatMessageResponse,
    ChatSendRequest,
    ChatSendResponse,
)
from app.services.ai_service import (
    GeminiConfigError,
    GeminiGenerationError,
    GeminiQuotaOrPolicyError,
    GeminiServiceError,
    generate_chat_assistant_reply,
)

router = APIRouter(prefix="/chat", tags=["EduMate AI Assistant"])


def _resolve_chat_user_id(claims: dict) -> str:
    role = str(claims.get("role") or "").strip().lower()
    if role not in ("teacher", "student"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="A valid teacher or student session is required to use the AI Assistant.",
        )

    if claims.get("auth_provider") == "firebase":
        uid = str(claims.get("uid") or claims.get("sub") or "").strip()
        if not uid:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid Firebase user identifier.",
            )
        return uid

    sub = str(claims.get("sub") or "").strip()
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user session.",
        )
    return f"{role}:{sub}"


def _serialize_message(row: ChatHistoryRecord) -> ChatMessageResponse:
    role_val = "assistant" if row.role == "assistant" else "user"
    return ChatMessageResponse(
        id=row.id,
        user_id=row.user_id,
        role=role_val,
        message=row.message,
        subject_context=row.subject_context,
        created_at=row.created_at,
    )


@router.get("/history", response_model=ChatHistoryResponse)
def get_chat_history(
    claims: dict = Depends(get_current_user_claims),
    db: Session = Depends(get_db),
) -> ChatHistoryResponse:
    """Load saved conversation history strictly for the authenticated user."""
    user_id = _resolve_chat_user_id(claims)
    rows = list(
        db.scalars(
            select(ChatHistoryRecord)
            .where(ChatHistoryRecord.user_id == user_id)
            .order_by(ChatHistoryRecord.created_at.asc(), ChatHistoryRecord.id.asc())
            .limit(200)
        )
    )
    items = [_serialize_message(row) for row in rows]
    return ChatHistoryResponse(messages=items, total=len(items))


@router.post("/message", response_model=ChatSendResponse)
def send_chat_message(
    payload: ChatSendRequest,
    claims: dict = Depends(get_current_user_claims),
    settings: Settings = Depends(get_settings),
    db: Session = Depends(get_db),
) -> ChatSendResponse:
    """Send a user message to Gemini AI, persist both turns, and return the response."""
    user_id = _resolve_chat_user_id(claims)
    user_role = str(claims.get("role") or "student")
    user_name = str(
        claims.get("full_name") or claims.get("name") or claims.get("email") or "User"
    )

    recent_rows = list(
        db.scalars(
            select(ChatHistoryRecord)
            .where(ChatHistoryRecord.user_id == user_id)
            .order_by(ChatHistoryRecord.created_at.desc(), ChatHistoryRecord.id.desc())
            .limit(10)
        )
    )
    recent_rows.reverse()
    history_turns = [(r.role, r.message) for r in recent_rows]

    try:
        ai_reply, model_used = generate_chat_assistant_reply(
            user_role=user_role,
            user_name=user_name,
            message=payload.message,
            subject=payload.subject,
            mode=payload.mode,
            history=history_turns,
            settings=settings,
        )
    except GeminiConfigError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="EduMate AI Assistant is temporarily unavailable because backend Gemini API keys are not configured.",
        ) from exc
    except GeminiQuotaOrPolicyError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"AI service quota or access limit reached: {exc}",
        ) from exc
    except GeminiServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="EduMate AI Assistant is temporarily unreachable. Please try again shortly.",
        ) from exc
    except GeminiGenerationError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    now = datetime.now(timezone.utc)
    user_row = ChatHistoryRecord(
        id=f"msg_{uuid.uuid4().hex[:16]}_u",
        user_id=user_id,
        role="user",
        message=payload.message,
        subject_context=payload.subject,
        created_at=now,
    )
    assistant_row = ChatHistoryRecord(
        id=f"msg_{uuid.uuid4().hex[:16]}_a",
        user_id=user_id,
        role="assistant",
        message=ai_reply,
        subject_context=payload.subject,
        created_at=datetime.fromtimestamp(now.timestamp() + 0.001, tz=timezone.utc),
    )
    db.add(user_row)
    db.add(assistant_row)
    db.commit()
    db.refresh(user_row)
    db.refresh(assistant_row)

    return ChatSendResponse(
        user_message=_serialize_message(user_row),
        assistant_message=_serialize_message(assistant_row),
        model_used=model_used,
    )


@router.delete("/history", response_model=ChatClearResponse)
def clear_chat_history(
    claims: dict = Depends(get_current_user_claims),
    db: Session = Depends(get_db),
) -> ChatClearResponse:
    """Delete all saved chat history belonging to the authenticated user."""
    user_id = _resolve_chat_user_id(claims)
    result = db.execute(
        delete(ChatHistoryRecord).where(ChatHistoryRecord.user_id == user_id)
    )
    db.commit()
    return ChatClearResponse(deleted_count=int(result.rowcount or 0))
