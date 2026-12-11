# TerraSentinel — Phase 3 Pilot Plan

## 1. Candidate Pilot Region & Partner
- **Candidate Region**: Bengaluru Urban & North Bengaluru (covering `aqua-1` groundwater cluster and `methane-1` Mittaganahalli–Bellahalli landfill area).
- **Candidate Partner Organisations**: Bruhat Bengaluru Mahanagara Palike (BBMP) Solid Waste Management / Karnataka State Pollution Control Board (KSPCB) / local university environmental science department.
- **Status**: **Pending external outreach.** No partnership or approval is claimed or fabricated.

## 2. Database Migration (PostgreSQL + PostGIS)
- Implemented SQLAlchemy + GeoAlchemy2 ORM models in `backend/app/db/models.py` and PostGIS DDL migration in `backend/app/db/migrations/001_initial_postgis.sql` matching `docs/07-Database-Design.md` Part B.
- **Blocker**: No live PostgreSQL/PostGIS server is provisioned in this local environment; the API continues to serve from `backend/data/` until `DATABASE_URL` is configured.

## 3. Automated Data Ingestion & Field Validation
- Implemented STAC query builder and credential checks in `backend/app/ingestion/stac_ingest.py`.
- **Blockers**: Copernicus Data Space / GEE credentials, live CGWB/KSPCB lab measurements, and real partner intervention cost schedules are not available in this environment.
