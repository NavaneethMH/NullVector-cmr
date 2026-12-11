import os
from typing import Optional
import jwt
from fastapi import Depends, HTTPException, Header

ALLOWED_ROLES = {"citizen", "researcher", "agency", "admin"}


def is_production_env() -> bool:
    return os.getenv("ENV", "development").strip().lower() == "production"


def validate_auth_config() -> None:
    if is_production_env() and not os.getenv("SUPABASE_JWT_SECRET", "").strip():
        raise RuntimeError("SUPABASE_JWT_SECRET is mandatory when ENV=production.")


def verify_supabase_token(authorization: Optional[str] = Header(default=None)) -> dict:
    secret = os.getenv("SUPABASE_JWT_SECRET", "").strip()
    if not secret:
        if is_production_env():
            raise HTTPException(status_code=500, detail="Authentication is misconfigured.")
        return {"sub": "demo-user", "role": "researcher", "auth_mode": "local_demo"}

    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header.")

    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Missing bearer token.")

    try:
        payload = jwt.decode(
            token,
            secret,
            algorithms=["HS256"],
            options={"require": ["exp", "sub"], "verify_aud": False},
        )
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired authentication token.")

    sub = payload.get("sub")
    if not sub or not isinstance(sub, str):
        raise HTTPException(status_code=401, detail="Invalid token subject.")

    user_role = payload.get("user_metadata", {}).get("role") or payload.get("role", "citizen")
    if user_role not in ALLOWED_ROLES:
        user_role = "citizen"
    return {"sub": sub, "role": user_role, "auth_mode": "supabase"}


def require_role(*roles: str):
    def _guard(user: dict = Depends(verify_supabase_token)) -> dict:
        if user["role"] not in roles:
            raise HTTPException(status_code=403, detail=f"Role '{user['role']}' lacks permission.")
        return user

    return _guard
