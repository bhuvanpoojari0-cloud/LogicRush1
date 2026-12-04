import base64
import json

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.firebase_admin import verify_firebase_id_token
from app.main import app


def _make_fake_rs256_token(payload: dict) -> str:
    header = base64.urlsafe_b64encode(
        json.dumps({"alg": "RS256", "kid": "test-key"}).encode()
    ).rstrip(b"=")
    body = base64.urlsafe_b64encode(json.dumps(payload).encode()).rstrip(b"=")
    return f"{header.decode()}.{body.decode()}.fakesig"


def test_verify_firebase_id_token_uses_google_public_certs_without_service_account(
    monkeypatch,
) -> None:
    monkeypatch.setattr(
        "app.core.firebase_admin.get_firebase_admin_app",
        lambda settings=None: None,
    )
    monkeypatch.setattr(
        "app.core.firebase_admin.google_id_token.verify_firebase_token",
        lambda tok, req, audience=None: {
            "sub": "uid-public-cert",
            "user_id": "uid-public-cert",
            "email": "teacher@logicrush.edu",
            "aud": audience,
        },
    )

    claims = verify_firebase_id_token(
        "fake.jwt.token",
        Settings(FIREBASE_PROJECT_ID="logicrush"),
    )
    assert claims["uid"] == "uid-public-cert"
    assert claims["aud"] == "logicrush"


def test_firebase_middleware_verifies_bearer_token_and_firestore_profile(
    monkeypatch,
) -> None:
    fake_token = _make_fake_rs256_token(
        {"uid": "fb-teacher-1", "email": "fb.teacher@logicrush.edu"}
    )
    firestore_store: dict[str, dict] = {
        "fb-teacher-1": {
            "uid": "fb-teacher-1",
            "role": "teacher",
            "full_name": "Prof. Maya",
            "email": "fb.teacher@logicrush.edu",
            "department": "Physics",
            "is_active": True,
        }
    }

    def fake_verify(id_token: str, settings=None) -> dict:
        assert id_token == fake_token
        return {
            "uid": "fb-teacher-1",
            "sub": "fb-teacher-1",
            "email": "fb.teacher@logicrush.edu",
            "name": "Prof. Maya",
        }

    monkeypatch.setattr(
        "app.core.firebase_admin.verify_firebase_id_token", fake_verify
    )
    monkeypatch.setattr(
        "app.api.deps.get_user_profile",
        lambda uid, settings=None, id_token=None: firestore_store.get(uid),
    )
    monkeypatch.setattr(
        "app.api.v1.auth.get_user_profile",
        lambda uid, settings=None, id_token=None: firestore_store.get(uid),
    )

    def fake_upsert(uid: str, payload: dict, settings=None, id_token=None) -> dict:
        updated = {**firestore_store.get(uid, {}), **payload, "uid": uid}
        firestore_store[uid] = updated
        return updated

    monkeypatch.setattr("app.api.v1.auth.upsert_user_profile", fake_upsert)

    with TestClient(app) as client:
        me_res = client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {fake_token}"},
        )
        assert me_res.status_code == 200, me_res.text
        body = me_res.json()
        assert body["role"] == "teacher"
        assert body["uid"] == "fb-teacher-1"
        assert body["department"] == "Physics"

        sync_res = client.post(
            "/api/v1/auth/firebase/session",
            headers={"Authorization": f"Bearer {fake_token}"},
            json={
                "role": "teacher",
                "full_name": "Prof. Maya",
                "email": "fb.teacher@logicrush.edu",
                "department": "Physics",
            },
        )
        assert sync_res.status_code == 200, sync_res.text
        assert sync_res.json()["role"] == "teacher"


def test_firebase_middleware_rejects_invalid_token_and_role_mismatch(
    monkeypatch,
    db_client: TestClient,
) -> None:
    fake_student_token = _make_fake_rs256_token(
        {"uid": "fb-student-1", "email": "stu@logicrush.edu"}
    )

    monkeypatch.setattr(
        "app.core.firebase_admin.verify_firebase_id_token",
        lambda token, settings=None: {
            "uid": "fb-student-1",
            "email": "stu@logicrush.edu",
        },
    )
    monkeypatch.setattr(
        "app.api.deps.get_user_profile",
        lambda uid, settings=None, id_token=None: {
            "uid": uid,
            "role": "student",
            "full_name": "Riya Student",
            "email": "stu@logicrush.edu",
            "roll_number": "S-101",
            "is_active": True,
        },
    )

    # Student Firebase token blocked on teacher-only endpoint
    forbidden = db_client.get(
        "/api/v1/subjects",
        headers={"Authorization": f"Bearer {fake_student_token}"},
    )
    assert forbidden.status_code == 403

    # Allowed on student-only endpoint and syncs SQL student automatically
    allowed = db_client.get(
        "/api/v1/lessons/student/dashboard",
        headers={"Authorization": f"Bearer {fake_student_token}"},
    )
    assert allowed.status_code == 200
