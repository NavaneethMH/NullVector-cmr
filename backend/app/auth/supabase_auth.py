import os
from functools import lru_cache
from typing import Optional
import jwt
from fastapi import Depends, HTTPException, Header

ALLOWED_ROLES = {"citizen", "researcher", "agency", "admin"}
# Roles a person may pick for themselves when signing up. Agency and admin must be
# granted by the project owner in Supabase (app_metadata), which users cannot edit.
SELF_SERVICE_ROLES = {"citizen", "researcher"}


def is_production_env() -> bool:
    return os.getenv("ENV", "development").strip().lower() == "production"


def _supabase_url() -> str:
    return os.getenv("SUPABASE_URL", "").strip().rstrip("/")


def _jwt_secret() -> str:
    return os.getenv("SUPABASE_JWT_SECRET", "").strip()


def auth_configured() -> bool:
    url = _supabase_url()
    return bool(_jwt_secret()) or (bool(url) and "your-project" not in url)


def validate_auth_config() -> None:
    if is_production_env() and not auth_configured():
        raise RuntimeError("SUPABASE_URL (or SUPABASE_JWT_SECRET) is mandatory when ENV=production.")


@lru_cache(maxsize=4)
def _jwks_client(url: str) -> jwt.PyJWKClient:
    # Newer Supabase projects sign tokens with a published public key (ES256/RS256)
    return jwt.PyJWKClient(f"{url}/auth/v1/.well-known/jwks.json", cache_keys=True, lifespan=3600)


def _decode(token: str) -> dict:
    options = {"require": ["exp", "sub"], "verify_aud": False}
    alg = jwt.get_unverified_header(token).get("alg", "")
    if alg == "HS256":
        # Older projects: a shared secret
        secret = _jwt_secret()
        if not secret:
            raise jwt.InvalidTokenError("HS256 token but no SUPABASE_JWT_SECRET is set")
        return jwt.decode(token, secret, algorithms=["HS256"], options=options)
    url = _supabase_url()
    if not url:
        raise jwt.InvalidTokenError("Asymmetric token but no SUPABASE_URL is set")
    key = _jwks_client(url).get_signing_key_from_jwt(token)
    return jwt.decode(token, key.key, algorithms=["ES256", "RS256"], options=options)


def role_from_claims(payload: dict) -> str:
    granted = (payload.get("app_metadata") or {}).get("role")
    if granted in ALLOWED_ROLES:
        return granted
    chosen = (payload.get("user_metadata") or {}).get("role")
    return chosen if chosen in SELF_SERVICE_ROLES else "citizen"


def verify_supabase_token(authorization: Optional[str] = Header(default=None)) -> dict:
    if not auth_configured():
        if is_production_env():
            raise HTTPException(status_code=500, detail="Authentication is misconfigured.")
        return {"sub": "demo-user", "role": "researcher", "auth_mode": "local_demo"}

    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header.")

    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Missing bearer token.")

    try:
        payload = _decode(token)
    except (jwt.PyJWTError, jwt.PyJWKClientError):
        raise HTTPException(status_code=401, detail="Invalid or expired authentication token.")

    sub = payload.get("sub")
    if not sub or not isinstance(sub, str):
        raise HTTPException(status_code=401, detail="Invalid token subject.")

    return {"sub": sub, "role": role_from_claims(payload), "auth_mode": "supabase"}


def optional_user(authorization: Optional[str] = Header(default=None)) -> Optional[dict]:
    """The signed-in user, or None for a visitor without a token (such as the demo).

    For features that work for everyone but keep things only for signed-in people.
    A token that is present but invalid is still refused.
    """
    if auth_configured() and not authorization:
        return None
    return verify_supabase_token(authorization)


def require_role(*roles: str):
    def _guard(user: dict = Depends(verify_supabase_token)) -> dict:
        if user["role"] not in roles:
            raise HTTPException(status_code=403, detail=f"Role '{user['role']}' lacks permission.")
        return user

    return _guard
