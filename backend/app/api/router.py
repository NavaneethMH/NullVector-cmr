"""API router aggregator."""

from fastapi import APIRouter

from app.api.routes import (
    aqua,
    command_center,
    data_sources,
    health,
    methane,
    mine,
    models,
    optimizer,
    reports,
    sentinel_ai,
    sites,
)

api_router = APIRouter()
api_router.include_router(health.router, prefix="/health", tags=["health"])
api_router.include_router(sites.router, prefix="/sites", tags=["sites"])
api_router.include_router(command_center.router, prefix="/command-center", tags=["command-center"])
api_router.include_router(methane.router, prefix="/methane", tags=["methane"])
api_router.include_router(aqua.router, prefix="/aqua", tags=["aqua"])
api_router.include_router(mine.router, prefix="/mine", tags=["mine"])
api_router.include_router(models.router, prefix="/models", tags=["models"])
api_router.include_router(sentinel_ai.router, prefix="/sentinel-ai", tags=["sentinel-ai"])
api_router.include_router(optimizer.router, prefix="/optimizer", tags=["optimizer"])
api_router.include_router(reports.router, prefix="/reports", tags=["reports"])
api_router.include_router(data_sources.router, prefix="/data-sources", tags=["data-sources"])