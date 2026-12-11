import os
from typing import Optional
import jwt
from fastapi import Depends, HTTPException, Header

ALLOWED_ROLES = {"citizen", "researcher", "agency", "admin"}


def verify_supabase_token(authorization: Optional[str] = Header(default=None)) -> dict:
    secret = os.getenv("SUPABASE_JWT_SECRET")
    if not secret:
        # Local development fallback when Supabase secret is not configured
        return {"sub": "demo-user", "role": "researcher", "auth_mode": "local_demo"}

    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header.")

    token = authorization.split(" ", 1)[1].strip()
    try:
        payload = jwt.decode(token, secret, algorithms=["HS256"], options={"verify_aud": False})
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=401, detail=f"Invalid token: {exc}")

    user_role = payload.get("user_metadata", {}).get("role") or payload.get("role", "citizen")
    if user_role not in ALLOWED_ROLES:
        user_role = "citizen"
    return {"sub": payload.get("sub"), "role": user_role, "auth_mode": "supabase"}


def require_role(*roles: str):
    def _guard(user: dict = Depends(verify_supabase_token)) -> dict:
        if user["role"] not in roles:
            raise HTTPException(status_code=403, detail=f"Role '{user['role']}' lacks permission.")
        return user

    return _guard
