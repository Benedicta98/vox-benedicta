"""Small shared helpers: rounding, JSON output, spherical geometry, rasterisation."""
from __future__ import annotations

import base64
import contextlib
import json
import math
import os

import numpy as np
from PIL import Image, ImageDraw
from scipy.spatial import cKDTree

R_EARTH_KM = 6371.0088

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
_OUT = os.environ.get("EC_GEODATA_OUT", "")   # set by build_world.py --out
ASSETS = os.path.join(_OUT, "assets") if _OUT else os.path.join(ROOT, "app", "assets")
WORLD_JSON = (os.path.join(_OUT, "world", "world.json") if _OUT
              else os.path.join(ROOT, "data", "world", "world.json"))


# ---------------------------------------------------------------- numbers / json

def r3(x: float) -> float:
    """Round to 3 decimals, never returning -0.0."""
    return round(float(x), 3) + 0.0


def sig(x: float, digits: int = 4):
    """Round to ``digits`` significant digits; integers stay ints."""
    x = float(x)
    if x == 0 or not math.isfinite(x):
        return 0
    d = digits - int(math.floor(math.log10(abs(x)))) - 1
    v = round(x, d)
    if d <= 0 or v == int(v):
        return int(v)
    return v + 0.0


def wrap_lon(lon: float) -> float:
    """Longitude into [-180, 180)."""
    lon = (float(lon) + 180.0) % 360.0 - 180.0
    return lon


def flat_latlon(coords) -> list[float]:
    """[[lon,lat],...] -> [lat,lon,lat,lon,...] rounded to 3 decimals, lon in [-180,180)."""
    out: list[float] = []
    for lon, lat in coords:
        lo = r3(lon)
        if lo >= 180.0:
            lo = 179.999
        out.append(r3(lat))
        out.append(lo)
    return out


def pairs_latlon(coords) -> list[list[float]]:
    """[[lon,lat],...] -> [[lat,lon],...] rounded, consecutive duplicates removed."""
    out: list[list[float]] = []
    for lon, lat in coords:
        lo = r3(lon)
        if lo >= 180.0:
            lo = 179.999
        p = [r3(lat), lo]
        if not out or out[-1] != p:
            out.append(p)
    return out


def dump_json(path: str, obj) -> int:
    """Write minified, deterministic JSON (UTF-8, no NaN). Returns the byte size."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    text = json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    data = text.encode("utf-8")
    with atomic_path(path) as tmp, open(tmp, "wb") as f:
        f.write(data)
    return len(data)


@contextlib.contextmanager
def atomic_path(path: str):
    """Yield a temporary name in the target directory; renamed over ``path`` on success, so
    that a reader never sees a half-written file."""
    root, ext = os.path.splitext(path)
    tmp = f"{root}.tmp{os.getpid()}{ext}"
    try:
        yield tmp
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)


def b64(arr: np.ndarray, dtype: str) -> dict:
    """Grid layer as {dtype, data}: little-endian raw bytes, base64."""
    a = np.ascontiguousarray(arr.astype("<" + np.dtype(dtype).str[1:]))
    return {"dtype": dtype, "data": base64.b64encode(a.tobytes()).decode("ascii")}


# ---------------------------------------------------------------- sphere

def unit_vectors(lat, lon) -> np.ndarray:
    lat = np.radians(np.asarray(lat, dtype=np.float64))
    lon = np.radians(np.asarray(lon, dtype=np.float64))
    c = np.cos(lat)
    return np.stack([c * np.cos(lon), c * np.sin(lon), np.sin(lat)], axis=-1)


def chord_to_km(chord) -> np.ndarray:
    """Chord length on the unit sphere -> great-circle distance in km."""
    return 2.0 * R_EARTH_KM * np.arcsin(np.clip(np.asarray(chord) / 2.0, 0.0, 1.0))


def km_to_chord(km: float) -> float:
    return 2.0 * math.sin(km / R_EARTH_KM / 2.0)


class SphereIndex:
    """Nearest-neighbour search on the sphere (KD-tree over unit vectors)."""

    def __init__(self, lat, lon):
        self.n = len(lat)
        self.tree = cKDTree(unit_vectors(lat, lon)) if self.n else None

    def nearest(self, lat, lon):
        """-> (distance_km, index) arrays for the query points."""
        d, i = self.tree.query(unit_vectors(lat, lon), k=1)
        return chord_to_km(d), i


def haversine_km(lat1, lon1, lat2, lon2) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R_EARTH_KM * math.asin(min(1.0, math.sqrt(a)))


def densify(coords, max_deg: float) -> np.ndarray:
    """Insert vertices so that no lon/lat step exceeds ``max_deg`` (planar interpolation,
    fine for the short segments used here). coords: (n,2) lon,lat."""
    c = np.asarray(coords, dtype=np.float64)
    if len(c) < 2:
        return c
    d = np.abs(np.diff(c, axis=0)).max(axis=1)
    n = np.maximum(1, np.ceil(d / max_deg).astype(int))
    out = []
    for i in range(len(c) - 1):
        k = n[i]
        if k == 1:
            out.append(c[i:i + 1])
        else:
            t = (np.arange(k) / k)[:, None]
            out.append(c[i] + (c[i + 1] - c[i]) * t)
    out.append(c[-1:])
    return np.concatenate(out, axis=0)


def ring_area_km2(ring) -> float:
    """Signed area of a lon/lat ring on the sphere (positive = counter-clockwise)."""
    c = np.radians(np.asarray(ring, dtype=np.float64))
    lon, lat = c[:, 0], c[:, 1]
    dl = np.diff(lon)
    s = np.sum(dl * (2.0 + np.sin(lat[:-1]) + np.sin(lat[1:])))
    return float(-s * R_EARTH_KM * R_EARTH_KM / 2.0)


def polygons_of(geom: dict) -> list:
    """GeoJSON (Multi)Polygon -> list of polygons (each a list of rings)."""
    if geom is None:
        return []
    if geom["type"] == "Polygon":
        return [geom["coordinates"]]
    if geom["type"] == "MultiPolygon":
        return list(geom["coordinates"])
    return []


def lines_of(geom: dict) -> list:
    """GeoJSON (Multi)LineString -> list of coordinate lists."""
    if geom is None:
        return []
    if geom["type"] == "LineString":
        return [geom["coordinates"]]
    if geom["type"] == "MultiLineString":
        return list(geom["coordinates"])
    return []


# ---------------------------------------------------------------- raster

class Raster:
    """Equirectangular raster covering the globe: row 0 = north, col 0 = lon -180."""

    def __init__(self, w: int, h: int):
        self.w, self.h = w, h
        self.sx = w / 360.0
        self.sy = h / 180.0

    def px(self, ring) -> np.ndarray:
        """lon/lat ring -> continuous pixel coordinates (pixel j spans [j, j+1))."""
        c = np.asarray(ring, dtype=np.float64)[:, :2]
        out = np.empty_like(c)
        out[:, 0] = (c[:, 0] + 180.0) * self.sx
        out[:, 1] = (90.0 - c[:, 1]) * self.sy
        if len(out) and (out[0] != out[-1]).any():
            out = np.vstack([out, out[:1]])
        return out

    def fill(self, polygon: list):
        """Exact scan-line fill of ONE polygon (exterior ring + holes, even-odd rule).

        A pixel is set when its centre lies inside. Returns (mask, x0, y0) for the
        polygon's bounding box, or None when it covers no pixel centre.
        """
        rings = [self.px(r) for r in polygon if len(r) >= 3]
        if not rings:
            return None
        allp = np.concatenate(rings, axis=0)
        x0 = max(0, int(math.floor(allp[:, 0].min())))
        x1 = min(self.w, int(math.ceil(allp[:, 0].max())))
        y0 = max(0, int(math.floor(allp[:, 1].min())))
        y1 = min(self.h, int(math.ceil(allp[:, 1].max())))
        if x1 <= x0 or y1 <= y0:
            return None
        rows, xcs = [], []
        for ring in rings:
            xa, ya = ring[:-1, 0], ring[:-1, 1]
            xb, yb = ring[1:, 0], ring[1:, 1]
            # rows r whose centre r+0.5 lies in [min(ya,yb), max(ya,yb))
            r0 = np.maximum(np.ceil(np.minimum(ya, yb) - 0.5).astype(np.int64), y0)
            r1 = np.minimum(np.ceil(np.maximum(ya, yb) - 0.5).astype(np.int64), y1)
            n = np.maximum(r1 - r0, 0)
            tot = int(n.sum())
            if tot == 0:
                continue
            idx = np.repeat(np.arange(len(n)), n)
            offs = np.arange(tot) - np.repeat(np.cumsum(n) - n, n)
            rr = r0[idx] + offs
            t = (rr + 0.5 - ya[idx]) / (yb[idx] - ya[idx])
            rows.append(rr)
            xcs.append(xa[idx] + t * (xb[idx] - xa[idx]))
        if not rows:
            return None
        rr = np.concatenate(rows)
        xc = np.concatenate(xcs)
        order = np.lexsort((xc, rr))
        rr, xc = rr[order], xc[order]
        cc = np.clip(np.ceil(xc - 0.5).astype(np.int64), x0, x1) - x0
        pos = np.arange(len(rr))
        first = np.r_[True, rr[1:] != rr[:-1]]
        rank = pos - np.maximum.accumulate(np.where(first, pos, 0))
        diff = np.zeros((y1 - y0, x1 - x0 + 1), dtype=np.int32)
        np.add.at(diff, (rr - y0, cc), np.where(rank % 2 == 0, 1, -1))
        return np.cumsum(diff, axis=1)[:, :-1] > 0, x0, y0

    def paint(self, target: np.ndarray, polygons: list, value) -> None:
        """target[pixels inside any of the polygons] = value."""
        for poly in polygons:
            res = self.fill(poly)
            if res is None:
                continue
            m, x0, y0 = res
            target[y0:y0 + m.shape[0], x0:x0 + m.shape[1]][m] = value

    def mask(self, polygons: list) -> np.ndarray:
        out = np.zeros((self.h, self.w), dtype=bool)
        self.paint(out, polygons, True)
        return out


def block_reduce(a: np.ndarray, f: int, fn) -> np.ndarray:
    h, w = a.shape
    return fn(fn(a.reshape(h // f, f, w // f, f), axis=3), axis=1)
