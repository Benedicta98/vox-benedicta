"""Tectonic plates and classified plate boundaries (Bird 2003, PB2002)."""
from __future__ import annotations

import re

import numpy as np
from shapely.geometry import LineString

from . import fetch, sources
from .util import densify, pairs_latlon, polygons_of

# PB2002 step class -> contract boundaryType
#   SUB subduction zone                                  -> 1 subduction
#   CCB continental / OCB oceanic convergent boundary    -> 2 collision (convergent)
#   OSR oceanic spreading ridge / CRB continental rift   -> 3 divergent
#   OTF oceanic / CTF continental transform fault        -> 4 transform
STEP_TYPE = {"SUB": 1, "CCB": 2, "OCB": 2, "OSR": 3, "CRB": 3, "OTF": 4, "CTF": 4}


def build() -> dict:
    feats = fetch.read_json(sources.plates("GeoJSON/PB2002_plates.json"))["features"]
    plates: list[dict] = []
    code_id: dict[str, int] = {}
    polys: list[list] = []
    for f in feats:
        code = f["properties"]["Code"]
        if code not in code_id:
            code_id[code] = len(plates)
            plates.append({"id": len(plates), "code": code, "name": f["properties"]["PlateName"]})
            polys.append([])
        polys[code_id[code]].extend(polygons_of(f["geometry"]))

    steps = fetch.read_json(sources.plates("GeoJSON/PB2002_steps.json"))["features"]
    steps.sort(key=lambda f: f["properties"]["SEQNUM"])
    pt_lat, pt_lon, pt_type = [], [], []
    chains: list[dict] = []
    cur = None
    type_km = {1: 0.0, 2: 0.0, 3: 0.0, 4: 0.0}
    for f in steps:
        p = f["properties"]
        t = STEP_TYPE.get(p["STEPCLASS"], 0)
        codes = [c for c in re.split(r"[-/\\]", p["PLATEBOUND"]) if c]
        pair = [code_id.get(c, -1) for c in codes[:2]]
        while len(pair) < 2:
            pair.append(-1)
        coords = f["geometry"]["coordinates"]
        if len(coords) < 2:
            continue
        type_km[t] = type_km.get(t, 0.0) + float(p.get("STEPLENGTH") or 0.0)
        d = densify(coords, 0.05)
        pt_lon.append(d[:, 0])
        pt_lat.append(d[:, 1])
        pt_type.append(np.full(len(d), t, dtype=np.uint8))
        joined = (cur is not None and cur["type"] == t and cur["plates"] == pair
                  and abs(cur["coords"][-1][0] - coords[0][0]) < 0.02
                  and abs(cur["coords"][-1][1] - coords[0][1]) < 0.02)
        if joined:
            cur["coords"].extend(coords[1:])
        else:
            cur = {"type": t, "plates": pair, "coords": list(coords)}
            chains.append(cur)

    boundaries = []
    for ch in chains:
        line = LineString(ch["coords"]).simplify(0.03, preserve_topology=False)
        pts = pairs_latlon(densify(np.asarray(line.coords), 0.5))
        if len(pts) >= 2:
            boundaries.append({"type": ch["type"], "plates": ch["plates"], "points": pts})

    return {
        "plates": plates,
        "polys": polys,
        "boundaries": boundaries,
        "points": (np.concatenate(pt_lat), np.concatenate(pt_lon), np.concatenate(pt_type)),
        "typeKm": {str(k): int(round(v)) for k, v in sorted(type_km.items())},
    }
