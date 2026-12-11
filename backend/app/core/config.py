"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings

# Repository root (C:\ts1) - stable regardless of the launch directory.
PROJECT_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = {"env_file": ".env", "env_file_encoding": "utf-8",
                    "case_sensitive": False, "protected_namespaces": ("settings_",)}

    # Application
    app_name: str = "TerraSentinel"
    app_env: str = "development"
    debug: bool = True
    api_v1_str: str = "/api/v1"

    # Server
    backend_host: str = "127.0.0.1"
    backend_port: int = 8000

    # Database (PostgreSQL + PostGIS)
    database_url: str = "postgresql+psycopg2://postgres:@localhost:5432/terrasentinel"

    # Security
    secret_key: str = "change-me-in-production-min-32-chars"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    # When set, all mutating requests (non-GET) must send X-API-Key.
    # Empty in demo mode so the local demo stays frictionless.
    api_key: str = ""

    # CORS
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Optional LLM for Sentinel AI
    openai_api_key: str = ""
    llm_provider: str = "local"  # local | openai

    # ML / Model storage
    mlflow_tracking_uri: str = "./ml/mlruns"
    model_registry_path: str = "./ml/saved_models"

    # Optional geospatial processing
    enable_geospatial_processing: bool = False
    eodag_user_email: str = ""

    # Demo mode (works offline with labelled synthetic data)
    demo_mode: bool = True

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()