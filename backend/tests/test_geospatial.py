"""Tests for the geospatial pure-processing functions (no GDAL required)."""

import os
import sys

import numpy as np

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT_DIR, "geospatial", "processing"))

from spectral_indices import ndvi_array, ndwi_array, nbr_array  # noqa: E402


def test_ndvi_values():
    nir = np.array([[0.5, 0.3]])
    red = np.array([[0.1, 0.3]])
    result = ndvi_array(nir, red)
    assert result.shape == (1, 2)
    assert abs(result[0, 0] - 0.6667) < 0.001
    assert result[0, 1] == 0.0  # equal reflectance -> zero


def test_ndvi_clipped_and_zero_safe():
    nir = np.array([[1.0, 0.0]])
    red = np.array([[0.0, 0.0]])
    result = ndvi_array(nir, red)
    assert result[0, 0] == 1.0
    assert result[0, 1] == 0.0  # zero denominator handled
    assert result.min() >= -1 and result.max() <= 1


def test_ndwi_and_nbr():
    green = np.array([[0.3]])
    nir = np.array([[0.1]])
    assert abs(ndwi_array(green, nir)[0, 0] - 0.5) < 1e-6
    swir = np.array([[0.2]])
    assert abs(nbr_array(nir, swir)[0, 0] - (-0.3333)) < 0.001


def test_raster_helper_reports_missing_dependency_cleanly():
    from spectral_indices import compute_ndvi_from_geotiff

    ok, message = compute_ndvi_from_geotiff("red.tif", "nir.tif", "out.tif")
    if not ok:  # rasterio not installed in the core environment
        assert "rasterio" in message or "not found" in message.lower() or "No such file" in message