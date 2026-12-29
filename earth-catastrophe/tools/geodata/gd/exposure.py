"""How open the sea is in front of a coastal city (``cities[].seaOpen``)."""
from __future__ import annotations

import numpy as np
from scipy import ndimage

from .util import R_EARTH_KM, SphereIndex, unit_vectors

RAYS = 120            # one ray every 3 degrees
REACH_KM = 400.0      # a ray that meets no land up to here is open
SKIP_KM = 10.0        # land closer than this does not block (the city's own shoreline)
STEP_KM = 2.0         # sampling along the ray, below half a mask pixel


def sea_mask(solid: np.ndarray) -> np.ndarray:
    """Sea = not land in the 0.05 deg raster (about 5.5 km, Natural Earth 1:50m). Lakes count as
    land, the Caspian Sea as sea. Islands of a single pixel are treated as water."""
    lab, n = ndimage.label(solid, structure=np.ones((3, 3)))
    size = np.bincount(lab.ravel(), minlength=n + 1)
    return ~solid | ((size == 1) & (np.arange(n + 1) > 0))[lab]


def sea_open(sea: np.ndarray, lat, lon) -> np.ndarray:
    """Share (0..1) of the rays from the nearest sea pixel of each point that stay clear of
    land between SKIP_KM and REACH_KM."""
    h, w = sea.shape
    # shoreline water pixels are enough to find the nearest one
    land = ~sea
    touch = land | np.roll(land, 1, 1) | np.roll(land, -1, 1)
    touch[1:] |= land[:-1]
    touch[:-1] |= land[1:]
    ys, xs = np.nonzero(sea & touch)
    plat, plon = 90.0 - (ys + 0.5) * 180.0 / h, -180.0 + (xs + 0.5) * 360.0 / w
    _, near = SphereIndex(plat, plon).nearest(lat, lon)
    dist = np.arange(SKIP_KM, REACH_KM + STEP_KM / 2, STEP_KM) / R_EARTH_KM
    az = np.radians(np.arange(RAYS) * 360.0 / RAYS)
    out = np.empty(len(near))
    for i, k in enumerate(near):
        p = unit_vectors(plat[k], plon[k])
        la, lo = np.radians(plat[k]), np.radians(plon[k])
        north = np.array([-np.sin(la) * np.cos(lo), -np.sin(la) * np.sin(lo), np.cos(la)])
        east = np.array([-np.sin(lo), np.cos(lo), 0.0])
        direction = np.cos(az)[:, None] * north + np.sin(az)[:, None] * east
        q = np.cos(dist)[None, :, None] * p + np.sin(dist)[None, :, None] * direction[:, None, :]
        r = np.clip(((90.0 - np.degrees(np.arcsin(np.clip(q[..., 2], -1, 1)))) * h / 180.0).astype(int), 0, h - 1)
        c = ((np.degrees(np.arctan2(q[..., 1], q[..., 0])) + 180.0) * w / 360.0).astype(int) % w
        out[i] = sea[r, c].all(axis=1).mean()
    return out
