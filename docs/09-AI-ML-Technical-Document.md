# 09 — AI/ML Technical Document

> **What this document answers:** which analytical method each module uses, why, how it is checked, and what it **cannot** tell you.
>
> **Honesty note:** Most of TerraSentinel's MVP is **rules, statistics and optimisation, not machine learning.** The only ML model in the MVP is an optional Isolation Forest. Using ML where a rule is exact would make the system worse, not better. Present it as "AI-assisted decision support", not "deep AI".

## 1. Summary

| Module | Method | Type | Output evidence class |
|---|---|---|---|
| AquaTrace | BIS limit check | Rule | DERIVED |
| AquaTrace | IDW interpolation | Spatial statistics | MODELLED |
| MethaneMap | Rolling z-score (default) or Isolation Forest | Statistics / unsupervised ML | DERIVED |
| MineRegen | NDVI + threshold change detection | Remote-sensing index + rule | DERIVED |
| Optimisation | Weighted-sum MCDA + 0/1 knapsack | Decision analysis / optimisation | MODELLED |

---

## 2. AquaTrace

### 2.1 Limit check (rule-based)
For each parameter `p` with value `v`:
```
if v is missing:                 status = NOT_MEASURED
elif v > permissible_limit[p]:   status = ABOVE_PERMISSIBLE
elif v > acceptable_limit[p]:    status = ABOVE_ACCEPTABLE
else:                            status = WITHIN
```
For pH, "above" means outside 6.5–8.5. The limits come from BIS IS 10500:2012 (verify the values before use; see `hackathon/data-sources.md`).

**Why not Random Forest or XGBoost?** "Safe or unsafe" is *defined* by these limits. A classifier trained on labels made from the same limits can only copy the rule, and it can get it wrong. ML would become useful for a different task, predicting values where no well exists (see future work).

### 2.2 IDW interpolation
Estimate at an unsampled point `x`:

```
          Σ  w_i · v_i
v(x) = ---------------        where  w_i = 1 / d(x, x_i)^p
           Σ  w_i
```
- `d` = distance in metres (compute in a projected CRS, not degrees)
- `p` = power (default 2). A higher `p` gives nearby wells more influence.
- If `x` is exactly at a well, return that well's value.
- Skip grid cells more than 5 km from every well (the estimate would be meaningless there).

**Beginner code:**
```python
import numpy as np

def idw(x, y, wells_x, wells_y, values, power=2):
    d = np.sqrt((wells_x - x) ** 2 + (wells_y - y) ** 2)
    if np.any(d == 0):
        return float(values[d == 0][0])
    w = 1 / d ** power
    return float(np.sum(w * values) / np.sum(w))
```

**Validation (leave-one-out):** remove one well, predict it from the others, and record the error. Repeat for every well. Report the **mean absolute error (MAE)** in the API response. This tells the user how wrong the map typically is.

**Limitations:**
- IDW gives no uncertainty estimate (Kriging does; that is future work).
- It assumes nearer wells are more similar, which can fail across geological boundaries.
- Wells sampled on different dates are mixed together. Filter to one season if possible.

---

## 3. MethaneMap

### 3.1 Input
A daily series of XCH4 (ppb) for the pixel(s) covering the landfill, after removing low-quality retrievals (use the `qa_value` threshold recommended in the product's user guide).

### 3.2 Default method: rolling z-score
```
z(t) = (value(t) - mean of previous 60 days) / standard deviation of previous 60 days
anomaly if z(t) > 2.5
```
- Simple, explainable, and works with few points.
- It needs at least about 10 values in the window; otherwise, don't flag.

### 3.3 Optional: Isolation Forest
```python
from sklearn.ensemble import IsolationForest

features = df[["xch4_ppb", "xch4_minus_regional_median"]]
model = IsolationForest(contamination=0.05, random_state=42)
df["anomaly"] = model.fit_predict(features) == -1
```
- `xch4_minus_regional_median`: the site pixel minus the median of surrounding pixels on the same day. This removes region-wide seasonal changes, so only *local* excess stands out.
- `contamination=0.05` **forces** about 5% of points to be flagged, even if nothing is unusual. Say this in Technical mode.
- Use only if there are more than ~50 valid days. Otherwise use the z-score.

### 3.4 Validation
No ground truth (verified emission events) is available, so **accuracy cannot be measured**. What we can do:
- Check that flagged days are not just cloud-edge or low-quality retrievals.
- Check that flags are not all in one season, which would suggest a seasonal effect rather than a local one.

### 3.5 Limitations (show these in the UI)
- The pixels (~5.5 × 7 km) are much larger than most landfills.
- Wind can carry methane away from, or into, the pixel.
- Clouds remove many days.
- A flag means "unusual for this pixel", **not** "this landfill emitted".

---

## 4. MineRegen

### 4.1 NDVI
```
NDVI = (NIR - Red) / (NIR + Red)      Sentinel-2: NIR = B8, Red = B4 (both 10 m)
```
Typical meaning: below ~0.1 bare soil/rock/water, 0.2–0.5 sparse vegetation, above ~0.6 dense vegetation. These ranges are rough guides, not fixed rules.

### 4.2 Change detection
```
ΔNDVI = NDVI_after - NDVI_before
Loss       if ΔNDVI < -0.2
Gain       if ΔNDVI > +0.2
No change  otherwise
```
Area of a class = number of pixels × pixel area (100 m² for 10 m pixels) ÷ 10,000 → hectares. Only count pixels inside the mine boundary.

**Preprocessing checklist:**
1. Use the L2A (surface reflectance) product.
2. Choose the **same season** for both dates; otherwise monsoon greening looks like recovery.
3. Mask clouds and shadows using the Scene Classification (SCL) layer.
4. Clip to the mine boundary plus a small buffer.

**Validation:** compare the change map visually with high-resolution imagery (e.g. Google Earth historical imagery) at about 20 random points, and report how many agree.

**Limitations:** NDVI measures greenness only. Weeds and grass can raise it without real ecological recovery, and it says nothing about soil or water contamination.

### 4.3 Future: land-cover classification
Random Forest on Sentinel-2 bands, using hand-labelled training points (vegetation, bare soil, water, mine pit, built-up). Requires about 50–100 labelled points per class and a held-out test set; report the confusion matrix and overall accuracy.

---

## 5. Optimisation engine

Full explanation and beginner code: `hackathon/optimisation-engine.md`. In short:

1. **Score** each intervention: a weighted sum of the normalised 1–5 ratings (urgency, impact, confidence, feasibility).
2. **Select** with a 0/1 knapsack: maximise total score subject to total cost ≤ budget.
3. **Explain** each decision in one line.

Cost is deliberately **not** in the score, because the budget constraint already handles it.

**Sensitivity check (recommended):** run the allocation with each weight raised by +0.1 in turn. If the selected set changes a lot, tell the user the result is sensitive to their priorities.

**Limitations:** the output depends entirely on estimated ratings and costs. It is decision *support*, not a decision.

---

## 6. Future ML (after the hackathon)

| Idea | Needs |
|---|---|
| Kriging for groundwater with uncertainty maps | Enough wells, variogram fitting (PyKrige) |
| Predict water quality at unsampled places using geology, land use and depth as features | Those feature datasets, plus spatial cross-validation |
| Methane plume detection | Higher-resolution sensors |
| Land-cover classification (RF → CNN) | Labelled training data |

## 7. Reproducibility
- Fix `random_state=42` for any random model.
- Record every threshold and parameter in each site's `meta.json`.
- Keep the processing scripts in `backend/scripts/` under version control.
