"""Global elevation + bathymetry from Mapzen/Tilezen Terrarium tiles.

* Tiles are Web-Mercator. The z=6 mosaic (16384 px) is re-projected to a 1/24 degree
  equirectangular analysis grid by area-averaging (longitude is linear in both
  projections, so only the rows need a non-linear mapping).
* At zooms >= 5 the tile set shows the *bedrock* below the Greenland and Antarctic ice
  sheets (ETOPO1 "bedrock"), at zooms <= 4 it shows the ice surface. The z=4 mosaic is
  therefore blended in wherever it lies clearly above the z=6 data inside the two
  ice-sheet regions, so that the model describes the visible surface.
* Web-Mercator ends at +-85.0511 deg; the polar caps are filled procedurally.
"""
from __future__ import annotations

import math

import numpy as np
from PIL import Image
from scipy import ndimage

from . import fetch, sources

MERC_LAT = 85.0511287798066
SOUTH_POLE_ELEV_M = 2835.0  # surface elevation at the geographic South Pole (ice sheet)

HI_W, HI_H = 8640, 4320      # 1/24 deg analysis grid: 24 x 24 samples per 1-degree cell
TEX_W, TEX_H = 4096, 2048    # rendering relief

# (lat_min, lat_max, lon_min, lon_max) of the regions where the ice surface is restored
ICE_REGIONS = ((-90.0, -60.0, -180.0, 180.0), (59.0, 84.5, -75.0, -10.0))


def load_mercator(z: int) -> np.ndarray:
    """Decode all tiles of zoom ``z`` into one float32 mosaic of metres."""
    n = 1 << z
    paths = fetch.fetch_many(sources.terrarium_jobs(z), workers=6, label=f"terrain tiles z={z}")
    out = np.empty((n * 256, n * 256), dtype=np.float32)
    k = 0
    for y in range(n):
        for x in range(n):
            with Image.open(paths[k]) as im:
                a = np.asarray(im.convert("RGB"), dtype=np.float32)
            out[y * 256:(y + 1) * 256, x * 256:(x + 1) * 256] = (
                a[:, :, 0] * 256.0 + a[:, :, 1] + a[:, :, 2] / 256.0 - 32768.0)
            k += 1
    return out


def _merc_y(lat_deg: float, n: int) -> float:
    phi = math.radians(max(-MERC_LAT, min(MERC_LAT, lat_deg)))
    return n * (0.5 - math.log(math.tan(math.pi / 4 + phi / 2)) / (2 * math.pi))


def _rows_from_mercator(merc: np.ndarray, out_h: int) -> np.ndarray:
    """Area-average Mercator rows into ``out_h`` equirectangular rows (NaN beyond +-85.05)."""
    n = merc.shape[0]
    out = np.full((out_h, merc.shape[1]), np.nan, dtype=np.float32)
    step = 180.0 / out_h
    for i in range(out_h):
        lat_c = 90.0 - (i + 0.5) * step
        if abs(lat_c) > MERC_LAT:
            continue
        yt = _merc_y(lat_c + step / 2, n)
        yb = _merc_y(lat_c - step / 2, n)
        if yb - yt < 1.0:  # footprint narrower than a source pixel: 1-px box = linear interp
            yc = (yt + yb) / 2
            yt, yb = yc - 0.5, yc + 0.5
        yt, yb = max(0.0, yt), min(float(n), yb)
        k0, k1 = int(math.floor(yt)), int(math.ceil(yb))
        acc = np.zeros(merc.shape[1], dtype=np.float64)
        wsum = 0.0
        for k in range(k0, k1):
            w = min(yb, k + 1) - max(yt, k)
            if w > 0:
                acc += merc[k] * w
                wsum += w
        out[i] = acc / wsum
    return out


def _area_x(arr: np.ndarray, out_w: int) -> np.ndarray:
    """Resample along x: exact box average when shrinking, linear (wrapping) when growing."""
    h, w = arr.shape
    if out_w == w:
        return arr
    if out_w > w:
        xs = (np.arange(out_w) + 0.5) * (w / out_w) - 0.5
        i0 = np.floor(xs).astype(np.int64)
        fr = (xs - i0).astype(np.float32)
        return (arr[:, i0 % w] * (1.0 - fr) + arr[:, (i0 + 1) % w] * fr).astype(np.float32)
    if w % out_w == 0:
        return arr.reshape(h, out_w, w // out_w).mean(axis=2, dtype=np.float64).astype(np.float32)
    edges = np.arange(out_w + 1) * (w / out_w)
    i0 = np.minimum(np.floor(edges).astype(np.int64), w)
    fr = edges - i0
    i1 = np.minimum(i0 + 1, w)
    out = np.empty((h, out_w), dtype=np.float32)
    for r0 in range(0, h, 256):
        blk = arr[r0:r0 + 256].astype(np.float64)
        c = np.concatenate([np.zeros((blk.shape[0], 1)), np.cumsum(blk, axis=1)], axis=1)
        ce = c[:, i0] + fr * (c[:, i1] - c[:, i0])
        out[r0:r0 + 256] = np.diff(ce, axis=1) / (w / out_w)
    return out


def area_resample(arr: np.ndarray, out_h: int, out_w: int) -> np.ndarray:
    """Box-average an equirectangular grid down to (out_h, out_w)."""
    return _area_x(_area_x(arr, out_w).T.copy(), out_h).T.copy()


def _circ_gauss(row: np.ndarray, sigma_px: float) -> np.ndarray:
    if sigma_px <= 0:
        return row
    f = np.fft.rfftfreq(len(row))
    return np.fft.irfft(np.fft.rfft(row) * np.exp(-2.0 * (math.pi * sigma_px * f) ** 2), n=len(row))


def _fill_poles(eq: np.ndarray) -> np.ndarray:
    """Fill the NaN polar caps.

    North (Arctic Ocean): the northernmost data row, increasingly smoothed along
    longitude, blended towards its own mean depth at the pole.
    South (Antarctic plateau): same, blended towards the South Pole elevation.
    """
    h, w = eq.shape
    valid = ~np.isnan(eq[:, 0])
    first, last = int(np.argmax(valid)), int(h - 1 - np.argmax(valid[::-1]))
    step = 180.0 / h
    for rows, edge_i, pole in ((range(first - 1, -1, -1), first, None),
                               (range(last + 1, h), last, SOUTH_POLE_ELEV_M)):
        edge = eq[edge_i].astype(np.float64)
        pole_v = float(edge.mean()) if pole is None else pole
        lat_edge = abs(90.0 - (edge_i + 0.5) * step)
        for i in rows:
            lat = abs(90.0 - (i + 0.5) * step)
            t = min(1.0, max(0.0, (lat - lat_edge) / (90.0 - lat_edge)))
            s = t * t * (3 - 2 * t)
            sm = _circ_gauss(edge, t * w * 45.0 / 360.0)
            eq[i] = ((1 - s) * sm + s * pole_v).astype(np.float32)
    return eq


def _restore_ice(bed: np.ndarray, ice: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Blend the low-zoom ice surface over the bedrock grid inside ICE_REGIONS.

    Returns (surface, weight) where weight (0..1) is the ice-sheet coverage.
    """
    h, w = bed.shape
    out = bed.copy()
    weight = np.zeros(bed.shape, dtype=np.float32)
    for lat0, lat1, lon0, lon1 in ICE_REGIONS:
        r0 = int(round((90.0 - lat1) * h / 180.0))
        r1 = int(round((90.0 - lat0) * h / 180.0))
        c0 = int(round((lon0 + 180.0) * w / 360.0))
        c1 = int(round((lon1 + 180.0) * w / 360.0))
        b = bed[r0:r1, c0:c1]
        i = ice[r0:r1, c0:c1]
        ok = ~np.isnan(b[:, 0])
        d = np.where(np.isnan(b) | np.isnan(i), 0.0, i - b)
        full = (c1 - c0) == w
        ds = ndimage.gaussian_filter(d, sigma=(2.5, 6.0), mode=("nearest", "wrap" if full else "nearest"))
        t = np.clip((ds - 60.0) / (250.0 - 60.0), 0.0, 1.0)
        wgt = (t * t * (3 - 2 * t)).astype(np.float32)
        wgt[~ok] = 0.0
        out[r0:r1, c0:c1] = np.where(ok[:, None], b + wgt * (i - b), b)
        weight[r0:r1, c0:c1] = wgt
    return out, weight


def _cell_max_from_mercator(merc: np.ndarray) -> np.ndarray:
    """Maximum source elevation inside every 1-degree cell (NaN outside Web-Mercator)."""
    n = merc.shape[0]
    out = np.full((180, 360), np.nan, dtype=np.float32)
    starts = np.floor(np.arange(360) * (n / 360.0)).astype(np.int64)
    for r in range(180):
        lat_t, lat_b = 90.0 - r, 89.0 - r
        if lat_b >= MERC_LAT or lat_t <= -MERC_LAT:
            continue
        k0 = min(n - 1, max(0, int(math.floor(_merc_y(lat_t, n)))))
        k1 = min(n, max(k0 + 1, int(math.ceil(_merc_y(lat_b, n)))))
        out[r] = np.maximum.reduceat(merc[k0:k1].max(axis=0), starts)
    return out


def build() -> dict:
    """-> hi: float32 (4320, 8640) surface elevation in metres, tex: (2048, 4096),
    ice: ice-sheet weight on the hi grid, cellmax: (180, 360) hi-res maxima."""
    merc = load_mercator(sources.TERRARIUM_ZOOM)
    bed = _area_x(_rows_from_mercator(merc, HI_H), HI_W)
    cellmax = _cell_max_from_mercator(merc)
    del merc
    low = load_mercator(sources.TERRARIUM_ICE_ZOOM)
    ice = _area_x(_rows_from_mercator(low, HI_H), HI_W)
    del low
    hi, weight = _restore_ice(bed, ice)
    hi = _fill_poles(hi)
    # the cap south of 85.05 S is ice sheet throughout
    south = int(round((90.0 + MERC_LAT) * HI_H / 180.0))
    weight[south:] = 1.0
    tex = area_resample(hi, TEX_H, TEX_W)
    return {"hi": hi, "tex": tex, "ice": weight, "cellmax": cellmax}


def cell_stats(hi: np.ndarray, cellmax: np.ndarray) -> dict:
    """1-degree statistics: mean, max, ruggedness (0..255 = std-dev 0..>=1500 m)."""
    f = HI_W // 360
    blocks = hi.reshape(180, f, 360, f).transpose(0, 2, 1, 3).reshape(180, 360, f * f)
    mean = blocks.mean(axis=2, dtype=np.float64)
    mx = blocks.max(axis=2)
    mx = np.where(np.isnan(cellmax), mx, np.maximum(mx, cellmax))
    std = blocks.std(axis=2, dtype=np.float64)
    return {
        "elevation": np.clip(np.rint(mean), -32768, 32767).astype(np.int16),
        "elevMax": np.clip(np.rint(mx), -32768, 32767).astype(np.int16),
        "ruggedness": np.clip(np.rint(std / 1500.0 * 255.0), 0, 255).astype(np.uint8),
    }


def sample(hi: np.ndarray, lat, lon) -> np.ndarray:
    """Bilinear sample of an equirectangular grid at lat/lon arrays."""
    h, w = hi.shape
    lat = np.asarray(lat, dtype=np.float64)
    lon = np.asarray(lon, dtype=np.float64)
    x = (lon + 180.0) * (w / 360.0) - 0.5
    y = np.clip((90.0 - lat) * (h / 180.0) - 0.5, 0, h - 1)
    x0 = np.floor(x).astype(np.int64)
    y0 = np.minimum(np.floor(y).astype(np.int64), h - 2)
    fx, fy = x - x0, y - y0
    a = hi[y0, x0 % w] * (1 - fx) + hi[y0, (x0 + 1) % w] * fx
    b = hi[y0 + 1, x0 % w] * (1 - fx) + hi[y0 + 1, (x0 + 1) % w] * fx
    return a * (1 - fy) + b * fy


def local_max(hi: np.ndarray, lat: float, lon: float, radius_px: int = 2) -> float:
    """Maximum of the hi-res grid in a small window (used for summit elevations)."""
    h, w = hi.shape
    x = int((lon + 180.0) * (w / 360.0))
    y = int(min(h - 1, max(0, (90.0 - lat) * (h / 180.0))))
    ys = slice(max(0, y - radius_px), min(h, y + radius_px + 1))
    xs = [(x + d) % w for d in range(-radius_px, radius_px + 1)]
    return float(hi[ys][:, xs].max())
