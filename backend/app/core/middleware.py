"""Cross-cutting HTTP middleware: request tracing, security headers, API key.

- RequestContextMiddleware: attaches an X-Request-ID and logs method, path,
  status and duration for every request.
- SecurityHeadersMiddleware: conservative browser hardening headers.
- ApiKeyMiddleware: protects mutating requests when API_KEY is configured.
  It stays disabled in demo mode (empty key) so the local demo works without
  friction; enable it in any shared deployment.
"""

import logging
import time
import uuid
from typing import Callable

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.config import settings

logger = logging.getLogger("terrasentinel.http")


class RequestContextMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:12]
        start = time.perf_counter()
        response = await call_next(request)
        duration_ms = (time.perf_counter() - start) * 1000
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Response-Time-ms"] = f"{duration_ms:.1f}"
        logger.info(
            "%s %s -> %s (%.1f ms) rid=%s",
            request.method, request.url.path, response.status_code, duration_ms, request_id,
        )
        return response


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        response.headers.setdefault("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
        return response


class ApiKeyMiddleware(BaseHTTPMiddleware):
    """Require X-API-Key for mutating requests when a key is configured."""

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        if settings.api_key and request.method not in ("GET", "HEAD", "OPTIONS"):
            if request.headers.get("X-API-Key") != settings.api_key:
                return JSONResponse(
                    status_code=401,
                    content={"detail": "Invalid or missing API key (send X-API-Key)."},
                )
        return await call_next(request)