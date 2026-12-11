import time
import jwt
import pytest
from fastapi import HTTPException
from app.auth.supabase_auth import require_role, verify_supabase_token


def test_verify_supabase_token_with_secret(monkeypatch):
    secret = "test-secret-key-for-jwt-verification"
    monkeypatch.setenv("SUPABASE_JWT_SECRET", secret)

    token = jwt.encode(
        {"sub": "user-123", "user_metadata": {"role": "agency"}, "exp": int(time.time()) + 300},
        secret,
        algorithm="HS256",
    )
    user = verify_supabase_token(f"Bearer {token}")
    assert user["sub"] == "user-123"
    assert user["role"] == "agency"
    assert user["auth_mode"] == "supabase"

    with pytest.raises(HTTPException) as exc:
        verify_supabase_token(None)
    assert exc.value.status_code == 401

    expired = jwt.encode({"sub": "user-123", "exp": int(time.time()) - 10}, secret, algorithm="HS256")
    with pytest.raises(HTTPException) as exc2:
        verify_supabase_token(f"Bearer {expired}")
    assert exc2.value.status_code == 401


def test_require_role_enforces_permissions():
    guard = require_role("admin", "agency")
    allowed = guard({"sub": "u1", "role": "agency"})
    assert allowed["role"] == "agency"

    with pytest.raises(HTTPException) as exc:
        guard({"sub": "u2", "role": "citizen"})
    assert exc.value.status_code == 403
