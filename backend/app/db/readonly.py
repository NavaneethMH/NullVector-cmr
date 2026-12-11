import os
from fastapi import HTTPException


def is_read_only() -> bool:
    """True on a public copy where visitors may look but not save anything.

    Sign-in is not set up there, so every visitor would share one demo account:
    anyone could add refresh jobs or see everyone else's saved scenarios.
    """
    return os.getenv("PUBLIC_READ_ONLY", "").strip().lower() in ("1", "true", "yes")


def require_writable() -> None:
    if is_read_only():
        raise HTTPException(status_code=403, detail="Saving is turned off on this public copy.")
