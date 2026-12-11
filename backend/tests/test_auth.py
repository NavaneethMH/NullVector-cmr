import time
import jwt
import pytest
from fastapi import HTTPException
from app.auth.supabase_auth import require_role, validate_auth_config, verify_supabase_token


def test_production_startup_requires_jwt_secret(monkeypatch):
    monkeypatch.setenv("ENV", "production")
    monkeypatch.delenv("SUPABASE_JWT_SECRET", raising=False)
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    with pytest.raises(RuntimeError, match="is mandatory when ENV=production"):
        validate_auth_config()

    monkeypatch.setenv("SUPABASE_JWT_SECRET", "prod-secret")
    validate_auth_config()


def test_production_rejects_local_demo(monkeypatch):
    monkeypatch.setenv("ENV", "production")
    monkeypatch.delenv("SUPABASE_JWT_SECRET", raising=False)
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    with pytest.raises(HTTPException) as exc:
        verify_supabase_token(None)
    assert exc.value.status_code == 500


def test_development_preserves_local_demo(monkeypatch):
    monkeypatch.setenv("ENV", "development")
    monkeypatch.delenv("SUPABASE_JWT_SECRET", raising=False)
    monkeypatch.delenv("SUPABASE_URL", raising=False)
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
    # Users pick user_metadata themselves, so a self-chosen "agency" is not trusted
    assert user["role"] == "citizen"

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


def test_roles_granted_by_owner_are_trusted():
    from app.auth.supabase_auth import role_from_claims
    assert role_from_claims({"app_metadata": {"role": "admin"}}) == "admin"
    assert role_from_claims({"user_metadata": {"role": "researcher"}}) == "researcher"
    assert role_from_claims({"user_metadata": {"role": "admin"}}) == "citizen"
    assert role_from_claims({}) == "citizen"


def test_new_style_supabase_tokens_are_verified(monkeypatch):
    """Newer Supabase projects sign with ES256 and publish the public key (JWKS)."""
    from cryptography.hazmat.primitives.asymmetric import ec
    from app.auth import supabase_auth

    private = ec.generate_private_key(ec.SECP256R1())
    public_jwk = jwt.algorithms.ECAlgorithm.to_jwk(private.public_key(), as_dict=True)
    public_jwk.update({"kid": "k1", "alg": "ES256", "use": "sig"})

    class FakeJwks:
        def get_signing_key_from_jwt(self, token):
            return jwt.PyJWK(public_jwk)

    monkeypatch.delenv("SUPABASE_JWT_SECRET", raising=False)
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(supabase_auth, "_jwks_client", lambda url: FakeJwks())

    claims = {"sub": "u-9", "exp": int(time.time()) + 300, "user_metadata": {"role": "researcher"}}
    good = jwt.encode(claims, private, algorithm="ES256", headers={"kid": "k1"})
    user = verify_supabase_token(f"Bearer {good}")
    assert user == {"sub": "u-9", "role": "researcher", "auth_mode": "supabase"}

    other = ec.generate_private_key(ec.SECP256R1())
    forged = jwt.encode(claims, other, algorithm="ES256", headers={"kid": "k1"})
    with pytest.raises(HTTPException) as exc:
        verify_supabase_token(f"Bearer {forged}")
    assert exc.value.status_code == 401
