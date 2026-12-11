# 03 — Data Sources

> **Every row below is "TO VERIFY".** Nobody has yet confirmed access, coverage or licence for this project. Fill in the "Verified?" column as you check each one.

| Module | Source | What we need from it | How to access (expected) | Fallback if it fails | Verified? |
|---|---|---|---|---|---|
| MineRegen | **Sentinel-2 L2A** (Copernicus) | Red (B4) and NIR (B8) bands, 10 m, two dates with low cloud | Copernicus Data Space Ecosystem browser (free account), **or** Google Earth Engine | Landsat 8/9 (30 m) from USGS EarthExplorer | ☐ |
| MethaneMap | **Sentinel-5P TROPOMI CH4** (L2 or L3) | Daily methane column values over the landfill area for ~1 year | Copernicus Data Space (L2 NetCDF files), **or** Google Earth Engine (`COPERNICUS/S5P/OFFL/L3_CH4`) | Clearly labelled SYNTHETIC series | ☐ |
| AquaTrace | **CGWB** groundwater quality data | Well location, pH, TDS, nitrate, fluoride, (arsenic), sample date | CGWB reports / India-WRIS portal (format may be PDF or Excel; check) | Clearly labelled SYNTHETIC wells | ☐ |
| AquaTrace | **BIS IS 10500:2012** | Drinking-water limits | The published standard | none needed | ☐ |
| Optimisation | Team estimates | Cost, impact, urgency, feasibility per intervention | We write them, with a short note on where each number came from | n/a (always labelled as an assumption) | n/a |

## Do these 3 checks in the first 2 hours

1. **Methane:** Download a few months of TROPOMI data for the landfill area. Count how many days have a valid (cloud-free) value. If fewer than about 20 in a year, switch to a larger landfill or say so honestly in the demo.
2. **Mine:** Find two Sentinel-2 images (e.g. 4–5 years apart, same season) with less than 10% cloud.
3. **Groundwater:** Find **one** region where you can get at least ~20 wells with coordinates. If you can't, use synthetic data and label it.

## Drinking-water limits (BIS IS 10500:2012)

Copy these from the standard and double-check them before use:

| Parameter | Acceptable limit | Permissible limit (no alternate source) |
|---|---|---|
| pH | 6.5 – 8.5 | no relaxation |
| TDS (mg/L) | 500 | 2000 |
| Nitrate (mg/L) | 45 | no relaxation |
| Fluoride (mg/L) | 1.0 | 1.5 |
| Arsenic (mg/L) | 0.01 | no relaxation |
| Lead (mg/L) | 0.01 | no relaxation |

## Demo site candidates

| Module | Candidate | Status |
|---|---|---|
| MethaneMap | Mittaganahalli–Bellahalli, North Bengaluru | Suggested only. Boundary, coordinates and satellite coverage **not verified**. |
| MineRegen | (to choose — e.g. a well-documented open-cast mine in Karnataka) | Not chosen |
| AquaTrace | (to choose — the region with the best well data you can get) | Not chosen |
