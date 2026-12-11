# 08 — Backend API Specification

> **What this document answers:** every endpoint, its inputs, its outputs and its errors. **Frontend and backend must agree on this file in hour 1.** Nobody renames a field without telling the team.

| Item | Value |
|---|---|
| Base URL (local) | `http://localhost:8000` |
| Base URL (deployed) | set in the frontend's `VITE_API_BASE_URL` |
| Format | JSON (UTF-8) |
| Auth | None (read-only public API) |
| Interactive docs | `GET /docs` (FastAPI auto-generates them) |
| Version | v0.1, prefix `/api` |

---

## 1. Common objects

### 1.1 `Evidence` (in every analytical response)

| Field | Type | Required | Notes |
|---|---|---|---|
| `class` | string | yes | `OBSERVED` \| `DERIVED` \| `MODELLED` \| `SYNTHETIC` |
| `source` | string | yes | e.g. `"Sentinel-2 L2A"` |
| `date` | string \| null | no | ISO date or date range |
| `coverage` | string \| null | no | e.g. `"42 wells, Bengaluru Urban"` |
| `limitations` | string | yes | Shown to users |

```json
{ "class": "OBSERVED", "source": "CGWB", "date": "2023-05-01",
  "coverage": "42 wells", "limitations": "Point samples; not valid for an individual household" }
```

### 1.2 `Error`

```json
{ "detail": "Site 'aqua-9' not found" }
```

| HTTP code | When |
|---|---|
| 200 | Success |
| 400 | Invalid parameter value (e.g. unknown water parameter) |
| 404 | Unknown site ID |
| 422 | Request body fails validation (FastAPI default) |
| 500 | Unexpected server error |

---

## 2. Endpoints summary

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Server is up |
| GET | `/api/sites` | List demo sites |
| GET | `/api/aquatrace/wells` | Wells with limit checks |
| GET | `/api/aquatrace/idw` | IDW estimate grid |
| GET | `/api/methanemap/series` | Methane time series with anomaly flags |
| GET | `/api/mineregen/change` | NDVI change products and statistics |
| GET | `/api/optimisation/interventions` | Candidate interventions |
| POST | `/api/optimisation/allocate` | Choose interventions under a budget |
| GET | `/api/dashboard/overview` | Summary of all modules |
| GET | `/static/{site}/{file}` | PNG overlays |

---

## 3. Endpoint details

### 3.1 `GET /api/health`
```json
{ "status": "ok", "version": "0.1" }
```

### 3.2 `GET /api/sites`
Query: `module` (optional): `aquatrace` | `methanemap` | `mineregen`

```json
[
  { "id": "aqua-1", "module": "aquatrace", "name": "Demo groundwater region",
    "lat": 13.00, "lon": 77.60, "synthetic": false }
]
```
> The coordinates shown in all examples are **placeholders**.

### 3.3 `GET /api/aquatrace/wells`
| Query | Type | Required | Example |
|---|---|---|---|
| `site` | string | yes | `aqua-1` |

```json
{
  "site": "aqua-1",
  "limits_source": "BIS IS 10500:2012",
  "wells": [
    {
      "well_id": "W001",
      "lat": 12.98, "lon": 77.59,
      "sample_date": "2023-05-01",
      "values": { "ph": 7.4, "tds": 820, "nitrate": 52, "fluoride": 0.8, "arsenic": null, "lead": null },
      "units": { "tds": "mg/L", "nitrate": "mg/L", "fluoride": "mg/L", "arsenic": "mg/L", "lead": "mg/L" },
      "flags": [
        { "parameter": "nitrate", "value": 52,  "acceptable": 45,  "permissible": 45,   "status": "ABOVE_PERMISSIBLE" },
        { "parameter": "tds",     "value": 820, "acceptable": 500, "permissible": 2000, "status": "ABOVE_ACCEPTABLE" }
      ],
      "worst_status": "ABOVE_PERMISSIBLE",
      "summary_public": "Nitrate at this well is above the safe drinking limit."
    }
  ],
  "evidence": { "class": "OBSERVED", "source": "CGWB", "date": "2023-05-01",
                "coverage": "42 wells", "limitations": "Not valid for an individual household" }
}
```

`status` is one of `WITHIN`, `ABOVE_ACCEPTABLE`, `ABOVE_PERMISSIBLE`, `NOT_MEASURED`. For pH, the status refers to the 6.5–8.5 range.

### 3.4 `GET /api/aquatrace/idw`
| Query | Type | Required | Default | Allowed |
|---|---|---|---|---|
| `site` | string | yes | | |
| `parameter` | string | yes | | `ph`, `tds`, `nitrate`, `fluoride` |
| `power` | number | no | 2 | 1–3 |
| `cell_size_m` | number | no | 500 | 100–2000 |

```json
{
  "parameter": "nitrate",
  "unit": "mg/L",
  "power": 2,
  "wells_used": 38,
  "grid": {
    "type": "FeatureCollection",
    "features": [
      { "type": "Feature",
        "geometry": { "type": "Polygon", "coordinates": [[[77.58,12.97],[77.585,12.97],[77.585,12.975],[77.58,12.975],[77.58,12.97]]] },
        "properties": { "value": 38.2, "nearest_well_km": 1.4 } }
    ]
  },
  "validation": { "method": "leave-one-out", "mae": 9.8 },
  "evidence": { "class": "MODELLED", "source": "IDW from observed wells",
                "limitations": "Unreliable far from wells; cells over 5 km from any well are omitted" }
}
```
Errors: `400` if the parameter is not allowed, or if fewer than 5 wells have it.

### 3.5 `GET /api/methanemap/series`
| Query | Type | Required |
|---|---|---|
| `site` | string | yes |

```json
{
  "site": "methane-1",
  "unit": "ppb",
  "method": { "name": "rolling z-score", "window_days": 60, "threshold": 2.5 },
  "series": [
    { "date": "2024-01-03", "value": 1912.4, "anomaly": false },
    { "date": "2024-01-09", "value": 1951.0, "anomaly": true }
  ],
  "valid_days": 37,
  "period": { "start": "2024-01-01", "end": "2024-12-31" },
  "sufficient_data": true,
  "pixel_outline": { "type": "Polygon", "coordinates": [] },
  "summary_public": "4 days out of 37 measured were unusually high for this area. This is a signal to investigate, not proof of a leak.",
  "evidence": { "class": "DERIVED", "source": "Sentinel-5P TROPOMI",
                "limitations": "~5.5 x 7 km pixels; cannot isolate a single landfill" }
}
```
`sufficient_data` is `false` when `valid_days` < 20; the frontend then shows a warning.

### 3.6 `GET /api/mineregen/change`
| Query | Type | Required |
|---|---|---|
| `site` | string | yes |

```json
{
  "site": "mine-1",
  "date_before": "2019-02-15",
  "date_after": "2024-02-10",
  "cloud_pct": { "before": 2.1, "after": 4.8 },
  "threshold": 0.2,
  "images": {
    "ndvi_before": "/static/mine-1/ndvi_before.png",
    "ndvi_after":  "/static/mine-1/ndvi_after.png",
    "change":      "/static/mine-1/change.png"
  },
  "bounds": [[15.05, 76.35], [15.15, 76.45]],
  "boundary": { "type": "Polygon", "coordinates": [] },
  "stats": { "loss_ha": 120.5, "gain_ha": 14.2, "no_change_ha": 830.1 },
  "summary_public": "About 120 hectares lost green cover between 2019 and 2024.",
  "evidence": { "class": "DERIVED", "source": "Sentinel-2 L2A",
                "limitations": "Greener does not mean the soil or water is safe" }
}
```

### 3.7 `GET /api/optimisation/interventions`
```json
[
  { "id": "INT-01", "name": "Re-test nitrate at 5 high wells", "module": "aquatrace", "site": "aqua-1",
    "cost": 50000, "urgency": 5, "impact": 3, "confidence": 4, "feasibility": 5,
    "basis": "Lab cost estimate from team research" }
]
```

### 3.8 `POST /api/optimisation/allocate`
Request body:

| Field | Type | Required | Rule |
|---|---|---|---|
| `budget` | number | yes | > 0 |
| `weights.urgency` | number | yes | ≥ 0 |
| `weights.impact` | number | yes | ≥ 0 |
| `weights.confidence` | number | yes | ≥ 0 |
| `weights.feasibility` | number | yes | ≥ 0 |

The weights are normalised to sum to 1 on the server. If all four are 0, the server returns `400`.

```json
{ "budget": 5000000,
  "weights": { "urgency": 3, "impact": 3, "confidence": 2, "feasibility": 2 } }
```

Response:
```json
{
  "weights_used": { "urgency": 0.3, "impact": 0.3, "confidence": 0.2, "feasibility": 0.2 },
  "selected": [
    { "id": "INT-01", "name": "Re-test nitrate at 5 high wells", "module": "aquatrace",
      "cost": 50000, "score": 0.825, "reason": "High urgency and feasibility at low cost" }
  ],
  "not_selected": [
    { "id": "INT-07", "name": "Landfill gas capture", "module": "methanemap",
      "cost": 4000000, "score": 0.61, "reason": "Did not fit in the remaining budget" }
  ],
  "total_cost": 4950000,
  "budget_left": 50000,
  "total_score": 3.4,
  "evidence": { "class": "MODELLED", "source": "TerraSentinel optimiser",
                "limitations": "Costs and ratings are team estimates, not quotations" }
}
```

### 3.9 `GET /api/dashboard/overview`
```json
{
  "aquatrace":  { "site": "aqua-1", "wells_total": 42, "wells_above_permissible": 9, "evidence_class": "OBSERVED" },
  "methanemap": { "site": "methane-1", "valid_days": 37, "anomaly_days": 4, "evidence_class": "DERIVED" },
  "mineregen":  { "site": "mine-1", "loss_ha": 120.5, "gain_ha": 14.2, "evidence_class": "DERIVED" },
  "top_interventions": [
    { "id": "INT-01", "name": "Re-test nitrate at 5 high wells", "module": "aquatrace" }
  ],
  "top_interventions_basis": "Default weights and default budget (₹50,00,000)"
}
```

---

## 4. Pydantic models (starting point)

```python
from typing import Literal, Optional
from pydantic import BaseModel, Field

EvidenceClass = Literal["OBSERVED", "DERIVED", "MODELLED", "SYNTHETIC"]

class Evidence(BaseModel):
    # "class" is a Python keyword, so the attribute is called evidence_class
    evidence_class: EvidenceClass = Field(alias="class")
    source: str
    date: Optional[str] = None
    coverage: Optional[str] = None
    limitations: str

    model_config = {"populate_by_name": True}

class Weights(BaseModel):
    urgency: float = Field(ge=0)
    impact: float = Field(ge=0)
    confidence: float = Field(ge=0)
    feasibility: float = Field(ge=0)

class AllocateRequest(BaseModel):
    budget: float = Field(gt=0)
    weights: Weights
```

When returning an `Evidence` model, use `response_model_by_alias=True` (the FastAPI default), so the JSON key is `class`.

## 5. CORS
The backend allows only the origins listed in the environment variable `ALLOWED_ORIGINS` (comma-separated). See `12-Deployment-and-Configuration-Guide.md`.
