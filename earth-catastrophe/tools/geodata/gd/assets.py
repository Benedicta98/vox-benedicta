"""Rendering assets written to app/assets/ (relief PNG and vector overlays)."""
from __future__ import annotations

import os

import numpy as np
from PIL import Image
from shapely.geometry import LineString, Polygon

from . import fetch, grid, rivers, sources
from .util import ASSETS, atomic_path, dump_json, flat_latlon, lines_of, pairs_latlon, polygons_of, ring_area_km2

RELIEF_OFFSET = 11000


def relief_png(tex: np.ndarray, land4096: np.ndarray) -> int:
    """relief_4096x2048.png: R = high byte, G = low byte of (elev + 11000), B = land mask."""
    v = np.clip(np.rint(tex) + RELIEF_OFFSET, 0, 65535).astype(np.uint16)
    rgb = np.stack([(v >> 8).astype(np.uint8), (v & 255).astype(np.uint8), land4096], axis=-1)
    path = os.path.join(ASSETS, "relief_4096x2048.png")
    os.makedirs(ASSETS, exist_ok=True)
    with atomic_path(path) as tmp:
        Image.fromarray(rgb, "RGB").save(tmp, format="PNG", optimize=True)
    return os.path.getsize(path)


def land_mask_4096(country_polys: list[list], antarctica: int) -> np.ndarray:
    """Anti-aliased land coverage (0..255) at 4096x2048, from a 2x supersampled raster."""
    _, land, _ = grid.rasterize_land(8192, 4096, country_polys, antarctica)
    cov = land.reshape(2048, 2, 4096, 2).mean(axis=(1, 3))
    return np.rint(cov * 255.0).astype(np.uint8)


def _line_file(out_name: str, ne_name: str, tol: float = 0.0, keep=None, rank_key: str | None = None) -> tuple[int, int]:
    lines, ranks = [], []
    for f in fetch.read_json(sources.ne(ne_name))["features"]:
        p = f["properties"]
        if keep is not None and not keep(p):
            continue
        for line in lines_of(f["geometry"]):
            if len(line) < 2:
                continue
            if tol > 0:
                line = list(LineString(line).simplify(tol, preserve_topology=False).coords)
            pts = pairs_latlon(line)
            if len(pts) >= 2:
                lines.append([v for pt in pts for v in pt])
                if rank_key:
                    ranks.append(int(p.get(rank_key) or 0))
    obj = {"lines": lines}
    if rank_key:
        obj["scalerank"] = ranks
    return dump_json(os.path.join(ASSETS, out_name), obj), len(lines)


def keyhole(exterior: list, holes: list) -> list:
    """Join holes to the exterior ring with zero-width bridges -> one closed ring.

    Exterior is made counter-clockwise (in lon = x, lat = y), holes clockwise, so the result
    works with ray casting (even-odd / non-zero) and with ear-clipping triangulators alike.
    """
    def closed(r):
        r = [list(p[:2]) for p in r]
        if r[0] != r[-1]:
            r.append(r[0])
        return r

    ext = closed(exterior)
    if ring_area_km2(ext) < 0:
        ext.reverse()
    for hole in holes:
        h = closed(hole)
        if len(h) < 4:
            continue
        if ring_area_km2(h) > 0:
            h.reverse()
        ea = np.asarray(ext[:-1])
        ha = np.asarray(h[:-1])
        d = ((ea[:, None, :] - ha[None, :, :]) ** 2).sum(axis=2)
        i, j = np.unravel_index(int(d.argmin()), d.shape)
        hole_loop = h[j:-1] + h[:j + 1]          # starts and ends at hole vertex j
        ext = ext[:i + 1] + hole_loop + ext[i:]  # ... e_i, h_j ... h_j, e_i, e_i+1 ...
    return ext


def _simplified_rings(polys: list, tol: float) -> list[list]:
    """Polygons (GeoJSON rings) -> list of single closed rings as [[lat, lon], ...]."""
    out = []
    for poly in polys:
        g = Polygon(poly[0], poly[1:])
        s = g.simplify(tol, preserve_topology=True) if tol > 0 else g
        if s.is_empty or s.geom_type != "Polygon":
            s = g
        ring = pairs_latlon(keyhole(list(s.exterior.coords), [list(h.coords) for h in s.interiors]))
        if ring[0] != ring[-1]:
            ring.append(ring[0])
        if len(ring) < 4:
            ring = pairs_latlon(keyhole(poly[0], []))
            if ring[0] != ring[-1]:
                ring.append(ring[0])
        if len(ring) >= 4:
            out.append(ring)
    return out


def countries_json(country_polys: list[list]) -> int:
    countries = []
    for cid, polys in enumerate(country_polys):
        ordered = sorted(polys, key=lambda p: -abs(ring_area_km2(p[0])))  # largest part first
        countries.append({"id": cid, "polygons": _simplified_rings(ordered, 0.005)})
    return dump_json(os.path.join(ASSETS, "countries_50m.json"), {"countries": countries})


def lakes_json() -> tuple[int, int]:
    feats = fetch.read_json(sources.ne("ne_50m_lakes"))["features"]
    recs = []
    for f in feats:
        p = f["properties"]
        for ring in _simplified_rings(polygons_of(f["geometry"]), 0.005):
            recs.append((min(3, int(p.get("scalerank") or 0) + 1), p.get("name") or "",
                         p.get("name_hu") or p.get("name") or "", ring))
    recs.sort(key=lambda r: (r[0], r[1], r[3][0]))
    obj = {"polygons": [r[3] for r in recs],
           "props": [{"name": r[1], "nameHu": r[2], "rank": r[0]} for r in recs]}
    return dump_json(os.path.join(ASSETS, "lakes.json"), obj), len(recs)


def rivers_json() -> tuple[int, int]:
    lines, props = [], []
    for g in rivers.for_display():
        for line in g["lines"]:
            pts = pairs_latlon(line.coords)
            if len(pts) >= 2:
                lines.append([v for pt in pts for v in pt])
                props.append({"name": g["name"], "nameHu": g["nameHu"], "rank": g["rank"]})
    return dump_json(os.path.join(ASSETS, "rivers.json"), {"lines": lines, "props": props}), len(lines)


ADMIN1_KEEP = ("Admin-1 boundary", "Admin-1 region boundary", "Unrecognized Admin-1 boundary")


def write_vectors(country_polys: list[list]) -> dict:
    """Write every vector asset; returns {file: (bytes, feature count)}."""
    out = {}
    out["borders_110m.json"] = _line_file("borders_110m.json", "ne_110m_admin_0_boundary_lines_land")
    out["borders_50m.json"] = _line_file("borders_50m.json", "ne_50m_admin_0_boundary_lines_land")
    out["coast_110m.json"] = _line_file("coast_110m.json", "ne_110m_coastline")
    out["coast_50m.json"] = _line_file("coast_50m.json", "ne_50m_coastline")
    out["admin1_lines.json"] = _line_file(
        "admin1_lines.json", "ne_10m_admin_1_states_provinces_lines", tol=0.02,
        keep=lambda p: p.get("FEATURECLA") in ADMIN1_KEEP, rank_key="SCALERANK")
    out["lakes.json"] = lakes_json()
    out["rivers.json"] = rivers_json()
    out["countries_50m.json"] = (countries_json(country_polys), len(country_polys))
    return out
