"""Spectral index computation for geospatial rasters.

Pure NumPy functions work everywhere; raster I/O requires rasterio and is
only imported inside the file-based helpers.
"""

from typing import Tuple

import numpy as np


def ndvi_array(nir: np.ndarray, red: np.ndarray) -> np.ndarray:
    """Normalised Difference Vegetation Index: (NIR - RED) / (NIR + RED)."""
    nir = nir.astype("float32")
    red = red.astype("float32")
    denom = nir + red
    safe = np.where(np.abs(denom) < 1e-6, 1.0, denom)
    return np.where(np.abs(denom) < 1e-6, 0.0, (nir - red) / safe).clip(-1, 1)


def ndwi_array(green: np.ndarray, nir: np.ndarray) -> np.ndarray:
    """Normalised Difference Water Index: (GREEN - NIR) / (GREEN + NIR)."""
    green = green.astype("float32")
    nir = nir.astype("float32")
    denom = green + nir
    safe = np.where(np.abs(denom) < 1e-6, 1.0, denom)
    return np.where(np.abs(denom) < 1e-6, 0.0, (green - nir) / safe).clip(-1, 1)


def nbr_array(nir: np.ndarray, swir: np.ndarray) -> np.ndarray:
    """Normalised Burn Ratio - useful for bare-soil / disturbance contrast."""
    nir = nir.astype("float32")
    swir = swir.astype("float32")
    denom = nir + swir
    safe = np.where(np.abs(denom) < 1e-6, 1.0, denom)
    return np.where(np.abs(denom) < 1e-6, 0.0, (nir - swir) / safe).clip(-1, 1)


def compute_ndvi_from_geotiff(red_path: str, nir_path: str, out_path: str) -> Tuple[bool, str]:
    """Compute NDVI from two single-band GeoTIFFs. Requires rasterio."""
    try:
        import rasterio
    except Exception:
        return False, "rasterio is not installed - install it in the optional geospatial environment."
    with rasterio.open(red_path) as red_src, rasterio.open(nir_path) as nir_src:
        red = red_src.read(1)
        nir = nir_src.read(1)
        profile = red_src.profile
        ndvi = ndvi_array(nir, red)
        profile.update(dtype="float32", count=1)
        with rasterio.open(out_path, "w", **profile) as dst:
            dst.write(ndvi.astype("float32"), 1)
    return True, f"NDVI written to {out_path}"