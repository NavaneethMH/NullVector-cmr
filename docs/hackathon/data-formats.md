# 04 — Data File Formats

All data lives in `backend/data/<site-id>/`. Use these exact column names so everyone's code reads the same files.

## AquaTrace — `wells.csv`

```csv
well_id,lat,lon,sample_date,ph,tds,nitrate,fluoride,arsenic,lead,evidence_class,source
W001,12.98,77.59,2023-05-01,7.4,820,52,0.8,,,OBSERVED,CGWB
W002,12.95,77.61,2023-05-01,7.1,430,12,1.6,,,OBSERVED,CGWB
```

- Units: TDS, nitrate, fluoride, arsenic and lead are in **mg/L**. pH has no unit.
- An empty cell means "not measured". **Never fill it with 0.**

## MethaneMap — `methane_series.csv`

```csv
date,xch4_ppb,qa_value,evidence_class,source
2024-01-03,1912.4,0.8,DERIVED,Sentinel-5P TROPOMI
2024-01-09,1951.0,0.7,DERIVED,Sentinel-5P TROPOMI
```

- Keep only rows that pass the product's quality filter (check the product guide for the recommended `qa_value` threshold).
- Missing days are simply absent. Don't invent them.

## MineRegen — files per site

```
mine-1/
├── boundary.geojson        mine boundary polygon
├── ndvi_before.tif         NDVI raster, date 1
├── ndvi_after.tif          NDVI raster, date 2
├── ndvi_before.png         coloured image for the map
├── ndvi_after.png
├── change.png              brown = loss, teal-blue = gain, grey = no change (colour-blind safe; see doc 10)
└── meta.json               dates, bounds, stats
```

NDVI formula (Sentinel-2): `NDVI = (B8 - B4) / (B8 + B4)`

Suggested change classes (tune and document the choice):

| Change in NDVI (after − before) | Class |
|---|---|
| less than −0.2 | Loss |
| −0.2 to +0.2 | No change |
| more than +0.2 | Gain |

## Optimisation — `interventions.csv`

```csv
id,name,module,site,cost_inr,urgency,impact,confidence,feasibility,basis
INT-01,Re-test nitrate at 5 high wells,aquatrace,aqua-1,50000,5,3,4,5,Lab cost estimate from team research
INT-02,Ground survey of methane hotspot,methanemap,methane-1,200000,3,3,2,4,Estimate
INT-03,Native plantation on 10 ha,mineregen,mine-1,1500000,3,4,3,3,Estimate
```

- `urgency`, `impact`, `confidence`, `feasibility` are on a **1–5 scale** (5 = best/most).
- `basis` explains where the numbers came from. Judges will ask.
- Aim for about 8–12 rows, spread across all three modules.
