# 02 — API Contract

The frontend and backend teams agree on this file **in the first hour**. After that, nobody changes a field name without telling the others.

- Base URL (local): `http://localhost:8000`
- All responses are JSON.
- The frontend starts with mock JSON files that copy these examples exactly, then switches to the real backend.

---

## Common: the `evidence` object

Every result includes one.

```json
{
  "evidence": {
    "class": "OBSERVED",
    "source": "CGWB groundwater quality data",
    "date": "2023-05-01",
    "coverage": "Bengaluru Urban district, 42 wells",
    "limitations": "Point samples; not valid for an individual household's water"
  }
}
```

`class` is one of `OBSERVED`, `DERIVED`, `MODELLED`, `SYNTHETIC`.

---

## 1. Sites list

`GET /api/sites`

```json
[
  { "id": "aqua-1",    "module": "aquatrace",  "name": "Demo groundwater region", "lat": 13.00, "lon": 77.60 },
  { "id": "methane-1", "module": "methanemap", "name": "Demo landfill",           "lat": 13.10, "lon": 77.65 },
  { "id": "mine-1",    "module": "mineregen",  "name": "Demo mine",               "lat": 15.10, "lon": 76.40 }
]
```

> The coordinates are **placeholders**. Replace them with verified ones.

---

## 2. AquaTrace

`GET /api/aquatrace/wells?site=aqua-1`

```json
{
  "site": "aqua-1",
  "wells": [
    {
      "well_id": "W001",
      "lat": 12.98, "lon": 77.59,
      "sample_date": "2023-05-01",
      "values": { "ph": 7.4, "tds": 820, "nitrate": 52, "fluoride": 0.8, "arsenic": null },
      "flags": [
        { "parameter": "nitrate", "value": 52, "limit": 45, "status": "ABOVE_LIMIT" },
        { "parameter": "tds",     "value": 820, "limit": 500, "status": "ABOVE_ACCEPTABLE" }
      ],
      "summary_public": "Nitrate is above the safe drinking limit at this well."
    }
  ],
  "evidence": { "class": "OBSERVED", "source": "...", "date": "...", "coverage": "...", "limitations": "..." }
}
```

`null` means "not measured". It does **not** mean zero.

`GET /api/aquatrace/idw?site=aqua-1&parameter=nitrate`

```json
{
  "parameter": "nitrate",
  "unit": "mg/L",
  "grid": { "type": "FeatureCollection", "features": [] },
  "evidence": { "class": "MODELLED", "source": "IDW from observed wells", "limitations": "Unreliable far from wells" }
}
```

---

## 3. MethaneMap

`GET /api/methanemap/series?site=methane-1`

```json
{
  "site": "methane-1",
  "unit": "ppb (XCH4 column average)",
  "series": [
    { "date": "2024-01-03", "value": 1912.4, "anomaly": false },
    { "date": "2024-01-09", "value": 1951.0, "anomaly": true }
  ],
  "valid_days": 37,
  "total_days": 365,
  "summary_public": "A few days show higher methane than usual for this area. This is a signal to investigate, not proof of a leak.",
  "evidence": { "class": "DERIVED", "source": "Sentinel-5P TROPOMI", "limitations": "~5.5 x 7 km pixels; cannot isolate a single landfill" }
}
```

---

## 4. MineRegen

`GET /api/mineregen/change?site=mine-1`

```json
{
  "site": "mine-1",
  "date_before": "2019-02-15",
  "date_after": "2024-02-10",
  "ndvi_before_png": "/static/mine-1/ndvi_2019.png",
  "ndvi_after_png":  "/static/mine-1/ndvi_2024.png",
  "change_png":      "/static/mine-1/change.png",
  "bounds": [[15.05, 76.35], [15.15, 76.45]],
  "stats": { "loss_ha": 120.5, "gain_ha": 14.2, "no_change_ha": 830.1 },
  "summary_public": "About 120 hectares lost green cover between 2019 and 2024.",
  "evidence": { "class": "DERIVED", "source": "Sentinel-2 L2A", "limitations": "Greener does not mean the soil or water is safe" }
}
```

---

## 5. Optimisation

`GET /api/optimisation/interventions` returns the candidate list (see `04-data-formats.md`).

`POST /api/optimisation/allocate`

Request:

```json
{
  "budget": 5000000,
  "weights": { "urgency": 0.3, "impact": 0.3, "confidence": 0.2, "feasibility": 0.2 }
}
```

Response:

```json
{
  "selected": [
    { "id": "INT-03", "name": "Re-test nitrate at 5 wells", "module": "aquatrace", "cost": 50000, "score": 0.82,
      "reason": "High urgency, low cost" }
  ],
  "not_selected": [
    { "id": "INT-07", "name": "Landfill gas capture", "cost": 4000000, "score": 0.61,
      "reason": "Did not fit in the remaining budget" }
  ],
  "total_cost": 4950000,
  "total_score": 3.4,
  "evidence": { "class": "MODELLED", "limitations": "Costs and impacts are team estimates, not quotations" }
}
```

---

## 6. Overview

`GET /api/dashboard/overview`

```json
{
  "aquatrace":  { "wells_above_limit": 9, "wells_total": 42 },
  "methanemap": { "anomaly_days": 4, "valid_days": 37 },
  "mineregen":  { "loss_ha": 120.5, "gain_ha": 14.2 },
  "top_interventions": ["INT-03", "INT-01", "INT-05"]
}
```

The overview shows each module's numbers **side by side, in their own units**. It never adds them into one score.
