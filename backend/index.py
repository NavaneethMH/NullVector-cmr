# Entry point for hosting on Vercel: its Python runtime serves the ASGI `app` it finds here.
# Locally, keep using: uvicorn app.main:app --reload
from app.main import app  # noqa: F401
