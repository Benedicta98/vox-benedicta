"""The 1-degree simulation grid (360 x 180, row 0 = north, column 0 = west)."""
from __future__ import annotations

import numpy as np

from . import fetch, relief, sources
from .util import Raster, SphereIndex, densify, lines_of, polygons_of

W, H = 360, 180
SUB = 20          # 0.05 deg supersampling for land fraction / country ownership
SUB_PLATE = 10    # 0.1 deg supersampling for plate ownership


def cell_centres():
    lat = 90.0 - (np.arange(H) + 0.5)
    lon = -180.0 + (np.arange(W) + 0.5)
    return np.repeat(lat, W), np.tile(lon, H)


def land_polygons() -> tuple[list, list, list]:
    """(land, Antarctic ice-shelf, lake) polygons from Natural Earth 1:50m."""
    def polys(name):
        return [p for f in fetch.read_json(sources.ne(name))["features"]
                for p in polygons_of(f["geometry"])]
    return (polys("ne_50m_land"), polys("ne_50m_antarctic_ice_shelves_polys"),
            polys("ne_50m_lakes"))


def rasterize_land(w: int, h: int, country_polys: list[list], antarctica: int = -1):
    """-> (owner, land, solid) rasters at w x h.

    owner: int16 country id or -1.
    solid: everything that is not ocean = Natural Earth land + country polygons + the
           Antarctic ice shelves (permanent ice, visually and practically "land").
    land:  solid minus the 1:50m lakes (Great Lakes, Lake Victoria ... count as water;
           the Caspian Sea is already sea in Natural Earth).
    """
    ras = Raster(w, h)
    owner = np.full((h, w), -1, dtype=np.int16)
    for cid, polys in enumerate(country_polys):
        ras.paint(owner, polys, cid)
    lp, shelves, lakes = land_polygons()
    shelf = ras.mask(shelves)
    owner[shelf & (owner < 0)] = antarctica
    solid = (owner >= 0) | shelf
    ras.paint(solid, lp, True)
    land = solid.copy()
    ras.paint(land, lakes, False)
    return owner, land, solid


def shoreline(solid: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Lat/lon of the centres of solid pixels that touch the ocean (4-neighbourhood)."""
    h, w = solid.shape
    sea = ~solid
    touch = np.roll(sea, 1, axis=1) | np.roll(sea, -1, axis=1)
    touch[1:] |= sea[:-1]
    touch[:-1] |= sea[1:]
    ys, xs = np.nonzero(solid & touch)
    return 90.0 - (ys + 0.5) * (180.0 / h), -180.0 + (xs + 0.5) * (360.0 / w)


def _majority(blocks: np.ndarray, none: int) -> np.ndarray:
    """Most frequent value != none in every row of ``blocks`` (ties -> lowest value)."""
    out = np.full(blocks.shape[0], none, dtype=np.int64)
    mn = np.where(blocks == none, np.iinfo(np.int64).max, blocks).min(axis=1)
    mx = np.where(blocks == none, -1, blocks).max(axis=1)
    has = mx >= 0
    uniform = has & (mn == mx)
    out[uniform] = mx[uniform]
    for i in np.nonzero(has & ~uniform)[0]:
        v = blocks[i]
        out[i] = np.bincount(v[v != none]).argmax()
    return out


def build(country_polys: list[list], rel: dict, plates: dict, antarctica: int = -1) -> dict:
    layers = relief.cell_stats(rel["hi"], rel["cellmax"])

    # --- land fraction and owning country ------------------------------------
    owner, land, solid = rasterize_land(W * SUB, H * SUB, country_polys, antarctica)
    frac = land.reshape(H, SUB, W, SUB).mean(axis=(1, 3))
    land_frac = np.rint(frac * 255.0).astype(np.uint8)
    land_frac[(frac > 0) & (land_frac == 0)] = 1
    owned = np.where(land, owner, -1).astype(np.int64)
    blocks = owned.reshape(H, SUB, W, SUB).transpose(0, 2, 1, 3).reshape(H * W, SUB * SUB)
    country = _majority(blocks, -1).reshape(H, W).astype(np.int16)
    layers["landFrac"] = land_frac
    layers["country"] = country

    clat, clon = cell_centres()

    # --- plates ----------------------------------------------------------------
    ras = Raster(W * SUB_PLATE, H * SUB_PLATE)
    praster = np.full((H * SUB_PLATE, W * SUB_PLATE), 255, dtype=np.int64)
    for pid, polys in enumerate(plates["polys"]):
        ras.paint(praster, polys, pid)
    pb = praster.reshape(H, SUB_PLATE, W, SUB_PLATE).transpose(0, 2, 1, 3).reshape(H * W, -1)
    plate = _majority(pb, 255)
    missing = plate == 255
    if missing.any() and (~missing).any():
        idx = SphereIndex(clat[~missing], clon[~missing])
        _, j = idx.nearest(clat[missing], clon[missing])
        plate[missing] = plate[~missing][j]
    layers["plate"] = plate.reshape(H, W).astype(np.uint8)

    blat, blon, btype = plates["points"]
    d, j = SphereIndex(blat, blon).nearest(clat, clon)
    layers["boundaryDistKm"] = np.minimum(np.rint(d), 65535).reshape(H, W).astype(np.uint16)
    layers["boundaryType"] = btype[j].reshape(H, W).astype(np.uint8)

    # --- distance to coast -------------------------------------------------------
    # The shoreline is taken from the same 0.05 deg raster as landFrac, so both layers
    # agree by construction (precision ~3 km, far below the cell size).
    slat, slon = shoreline(solid)
    d, _ = SphereIndex(slat, slon).nearest(clat, clon)
    dist = np.minimum(np.rint(d), 65535).reshape(H, W).astype(np.uint16)
    rows = np.clip(np.floor(90.0 - slat).astype(np.int64), 0, H - 1)
    cols = np.clip(np.floor(slon + 180.0).astype(np.int64), 0, W - 1)
    dist[rows, cols] = 0  # the shoreline passes through these cells
    layers["coastDistKm"] = dist

    return {"layers": layers, "owner": owner, "land": land, "solid": solid}


def coast_points(name: str, step_deg: float) -> np.ndarray:
    """Densified coastline vertices as an (n, 2) lon/lat array."""
    parts = []
    for f in fetch.read_json(sources.ne(name))["features"]:
        if f["properties"].get("featurecla") == "Null island":
            continue
        for line in lines_of(f["geometry"]):
            if len(line) >= 2:
                parts.append(densify(line, step_deg))
    return np.concatenate(parts, axis=0)
