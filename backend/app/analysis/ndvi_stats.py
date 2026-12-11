import numpy as np


def compute_ndvi(nir: np.ndarray, red: np.ndarray) -> np.ndarray:
    denom = nir + red
    with np.errstate(divide="ignore", invalid="ignore"):
        ndvi = np.where(denom == 0, np.nan, (nir - red) / denom)
    return ndvi


def classify_ndvi_change(delta: np.ndarray, threshold: float = 0.2, pixel_area_m2: float = 100.0) -> dict:
    valid = delta[~np.isnan(delta)]
    loss_px = int(np.sum(valid < -threshold))
    gain_px = int(np.sum(valid > threshold))
    no_change_px = int(np.sum((valid >= -threshold) & (valid <= threshold)))
    factor = pixel_area_m2 / 10000.0
    return {
        "loss_ha": round(loss_px * factor, 2),
        "gain_ha": round(gain_px * factor, 2),
        "no_change_ha": round(no_change_px * factor, 2),
    }
