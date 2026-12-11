"""TerraSentinel FastAPI application entrypoint.

Run locally on Windows:
    cd backend
    uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
"""

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import settings
from app.core.middleware import ApiKeyMiddleware, RequestContextMiddleware, SecurityHeadersMiddleware

logging.basicConfig(
    level=logging.DEBUG if settings.debug else logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("terrasentinel")


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        description=(
            "AI-powered environmental intelligence platform for landfill methane, "
            "groundwater security, and mine land restoration."
        ),
        version="0.1.0",
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    # Order matters: outermost added last. Tracing wraps everything.
    app.add_middleware(ApiKeyMiddleware)
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(RequestContextMiddleware)

    app.include_router(api_router, prefix=settings.api_v1_str)

    @app.get("/", tags=["root"])
    def root() -> dict:
        return {
            "name": settings.app_name,
            "tagline": "Detect. Predict. Protect. Restore.",
            "docs": "/docs",
            "health": f"{settings.api_v1_str}/health",
        }

    logger.info("TerraSentinel app created (env=%s)", settings.app_env)
    return app


app = create_app()