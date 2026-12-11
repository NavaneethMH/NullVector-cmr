import os
from fastapi import HTTPException


def is_read_only() -> bool:
    """True on a public copy where visitors may look but not save anything.

    Without sign-in every visitor would share one demo account: anyone could add refresh
    jobs or see everyone else's saved scenarios. Once Supabase sign-in is configured,
    saving needs a real account anyway, so the lock lifts by itself.
    """
    from app.auth.supabase_auth import auth_configured

    flag = os.getenv("PUBLIC_READ_ONLY", "").strip().lower() in ("1", "true", "yes")
    return flag and not auth_configured()


def require_writable() -> None:
    if is_read_only():
        raise HTTPException(status_code=403, detail="Saving is turned off on this public copy.")
