# 12 — Deployment and Configuration Guide

> **What this document answers:** how to run TerraSentinel on your own laptop, and how to put it online.
>
> **Verify before relying on it:** free-tier limits and settings on Vercel and Render change over time. Check their current documentation before the hackathon.

## 1. Prerequisites

| Tool | Version | Check with |
|---|---|---|
| Git | any recent | `git --version` |
| Python | 3.11 or newer | `python --version` |
| Node.js | 18 LTS or newer | `node --version` |
| npm | comes with Node | `npm --version` |

Accounts needed: GitHub, Vercel and Render (free). For data preparation only: Copernicus Data Space (free registration), and optionally Google Earth Engine.

## 2. Run locally

### 2.1 Get the code
```bash
git clone https://github.com/NavaneethMH/NullVector-cmr.git
```
```bash
cd NullVector-cmr
```

### 2.2 Backend
```bash
cd backend
```
```bash
python -m venv .venv
```
Activate it. On Linux/macOS:
```bash
source .venv/bin/activate
```
On Windows (PowerShell):
```bash
.venv\Scripts\Activate.ps1
```
Then:
```bash
pip install -r requirements.txt
```
```bash
uvicorn app.main:app --reload --port 8000
```
Check: open `http://localhost:8000/api/health` → `{"status":"ok"}`, and `http://localhost:8000/docs` for the interactive API page.

### 2.3 Frontend (in a second terminal)
```bash
cd frontend
```
```bash
npm install
```
```bash
npm run dev
```
Open the address Vite prints (usually `http://localhost:5173`).

### 2.4 Offline data scripts (only the person preparing data)
These need the heavy geospatial libraries, so they have their own requirements file:
```bash
pip install -r requirements-scripts.txt
```
```bash
python scripts/prepare_ndvi.py
```
If Rasterio/GeoPandas fail to install on Windows, use conda or run the script in Google Colab, then copy the output files into `backend/data/`.

## 3. Configuration (environment variables)

### Backend (`backend/.env`; never commit it)
| Variable | Example | Purpose |
|---|---|---|
| `ALLOWED_ORIGINS` | `http://localhost:5173,https://terrasentinel.vercel.app` | Which frontends may call the API (CORS) |
| `DATA_DIR` | `data` | Where the site data files live |
| `DEFAULT_BUDGET_INR` | `5000000` | Budget used for the Overview's top interventions |

### Frontend (`frontend/.env`; never commit it)
| Variable | Example | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:8000` | Backend address |
| `VITE_USE_MOCKS` | `true` | `true` = use local mock JSON instead of the backend |

Commit a `.env.example` file with the variable names and **dummy** values so teammates know what to set.

### `.gitignore` must include
```
.env
.venv/
node_modules/
dist/
__pycache__/
backend/raw_data/
```

## 4. Deploy the backend (Render)

1. On Render: **New → Web Service** → connect the GitHub repo.
2. Settings:

| Setting | Value |
|---|---|
| Root directory | `backend` |
| Runtime | Python |
| Build command | `pip install -r requirements.txt` |
| Start command | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| Environment | `ALLOWED_ORIGINS` = your Vercel URL; `DATA_DIR` = `data` |

3. Deploy, then open `https://<your-service>.onrender.com/api/health`.

**Watch out for:**
- Free instances may **sleep when idle**, so the first request can be slow. Open the site 5 minutes before presenting.
- Keep `requirements.txt` free of Rasterio/GeoPandas/GDAL (TRD TR-04). They are the most common cause of failed builds.
- The data files in `backend/data/` must be committed, because the server reads them from the repo.

## 5. Deploy the frontend (Vercel)

1. On Vercel: **Add New → Project** → import the GitHub repo.
2. Settings:

| Setting | Value |
|---|---|
| Root directory | `frontend` |
| Framework preset | Vite |
| Build command | `npm run build` |
| Output directory | `dist` |
| Environment variable | `VITE_API_BASE_URL` = your Render URL |

3. **Single-page app routing:** add `frontend/vercel.json` so that refreshing `/aquatrace` doesn't give a 404:
```json
{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
```
4. After deploying, add the Vercel URL to the backend's `ALLOWED_ORIGINS` and redeploy the backend.

## 6. Pre-demo checklist
- [ ] `/api/health` on the deployed backend returns ok
- [ ] Deployed frontend loads every page without console errors
- [ ] No CORS errors in the browser console
- [ ] Mocks switched off (`VITE_USE_MOCKS` not `true` in production)
- [ ] Site opened 5 minutes early to wake up the backend
- [ ] Backup: local version running + recorded demo video

## 7. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Browser console says "blocked by CORS policy" | Frontend URL not in `ALLOWED_ORIGINS` | Add the exact URL (no trailing slash) and redeploy the backend |
| Frontend calls `localhost` after deployment | `VITE_API_BASE_URL` not set on Vercel | Set it, then **redeploy** (Vite bakes env variables in at build time) |
| Render build fails on GDAL | Geospatial packages in `requirements.txt` | Move them to `requirements-scripts.txt` |
| 404 when refreshing a page | Missing SPA rewrite | Add `vercel.json` (step 5.3) |
| Images don't show on the map | Wrong `/static` path or bounds | Open the image URL directly; check `bounds` order `[[south, west], [north, east]]` |
