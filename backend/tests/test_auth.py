import time
import jwt
import pytest
from fastapi import HTTPException
from app.auth.supabase_auth import require_role, validate_auth_config, verify_supabase_token


def test_production_startup_requires_jwt_secret(monkeypatch):
    monkeypatch.setenv("ENV", "production")
    monkeypatch.delenv("SUPABASE_JWT_SECRET", raising=False)
    with pytest.raises(RuntimeError, match="SUPABASE_JWT_SECRET is mandatory"):
        validate_auth_config()

    monkeypatch.setenv("SUPABASE_JWT_SECRET", "prod-secret")
    validate_auth_config()


def test_production_rejects_local_demo(monkeypatch):
    monkeypatch.setenv("ENV", "production")
    monkeypatch.delenv("SUPABASE_JWT_SECRET", raising=False)
    with pytest.raises(HTTPException) as exc:
        verify_supabase_token(None)
    assert exc.value.status_code == 500


def test_development_preserves_local_demo(monkeypatch):
    monkeypatch.setenv("ENV", "development")
    monkeypatch.delenv("SUPABASE_JWT_SECRET", raising=False)
    user = verify_supabase_token(None)
    assert user["auth_mode"] == "local_demo"


def test_verify_supabase_token_strict_claims(monkeypatch):
    secret = "test-secret-key-for-jwt-verification"
    monkeypatch.setenv("SUPABASE_JWT_SECRET", secret)

    # Valid token
    token = jwt.encode(
        {"sub": "user-123", "user_metadata": {"role": "agency"}, "exp": int(time.time()) + 300},
        secret,
        algorithm="HS256",
    )
    user = verify_supabase_token(f"Bearer {token}")
    assert user["sub"] == "user-123"
    assert user["role"] == "agency"

    # Missing header -> 401
    with pytest.raises(HTTPException) as exc:
        verify_supabase_token(None)
    assert exc.value.status_code == 401

    # Expired token -> 401
    expired = jwt.encode({"sub": "user-123", "exp": int(time.time()) - 10}, secret, algorithm="HS256")
    with pytest.raises(HTTPException) as exc2:
        verify_supabase_token(f"Bearer {expired}")
    assert exc2.value.status_code == 401

    # Malformed token -> 401
    with pytest.raises(HTTPException) as exc3:
        verify_supabase_token("Bearer not-a-jwt")
    assert exc3.value.status_code == 401

    # Missing sub claim -> 401
    no_sub = jwt.encode({"exp": int(time.time()) + 300}, secret, algorithm="HS256")
    with pytest.raises(HTTPException) as exc4:
        verify_supabase_token(f"Bearer {no_sub}")
    assert exc4.value.status_code == 401

    # Invalid signature -> 401
    wrong_sig = jwt.encode({"sub": "user-123", "exp": int(time.time()) + 300}, "wrong-secret", algorithm="HS256")
    with pytest.raises(HTTPException) as exc5:
        verify_supabase_token(f"Bearer {wrong_sig}")
    assert exc5.value.status_code == 401


def test_require_role_enforces_permissions():
    guard = require_role("admin", "agency")
    allowed = guard({"sub": "u1", "role": "agency"})
    assert allowed["role"] == "agency"

    with pytest.raises(HTTPException) as exc:
        guard({"sub": "u2", "role": "citizen"})
    assert exc.value.status_code == 403
