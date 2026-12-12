import os
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.auth.supabase_auth import validate_auth_config
from app.db.migrate import run_migrations_if_enabled
from app.models import HealthResponse
from app.routes import aquatrace, dashboard, forecasts, labelling, live, place, methanemap, mineregen, optimisation, sites, terrascan

load_dotenv()

app = FastAPI(
    title="TerraSentinel API",
    version="0.1",
    description="AI-Powered Environmental Risk Intelligence and Intervention Optimisation Platform",
)

allowed_origins_raw = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173")
allowed_origins = [o.strip() for o in allowed_origins_raw.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

data_dir = Path(os.getenv("DATA_DIR", Path(__file__).resolve().parent.parent / "data"))
if data_dir.exists():
    app.mount("/static", StaticFiles(directory=str(data_dir)), name="static")

app.include_router(sites.router)
app.include_router(aquatrace.router)
app.include_router(methanemap.router)
app.include_router(mineregen.router)
app.include_router(optimisation.router)
app.include_router(dashboard.router)
app.include_router(terrascan.router)
app.include_router(live.router)
app.include_router(forecasts.router)
app.include_router(labelling.router)
app.include_router(place.router)


@app.on_event("startup")
def _on_startup():
    validate_auth_config()
    run_migrations_if_enabled()


@app.get("/api/health", response_model=HealthResponse, tags=["health"])
def health_check():
    return HealthResponse(status="ok", version="0.1")
