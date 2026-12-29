"""Volcanoes from Wikidata (CC0)."""
from __future__ import annotations

import numpy as np

from . import relief, wikidata
from .util import haversine_km, r3, wrap_lon

MIN_SITELINKS = 8      # notability threshold for volcanoes without a GVP number
MAX_COUNT = 1500

# Wikidata classes that disqualify an item (not a subaerial magmatic volcano)
DROP = {"submarine volcano", "seamount", "mud volcano", "sand volcano", "undersea landform",
        "ocean bank", "guyot", "reef", "knoll", "large igneous province",
        "Wikimedia duplicated page", "fracture zone", "asphalt volcano", "cryovolcano"}

# class label -> kind, first match in this order wins
KINDS = [
    ("supervolcano", "supervolcano"),
    ("stratovolcano", "stratovolcano"),
    ("shield volcano", "shield volcano"),
    ("complex volcano", "complex volcano"),
    ("somma volcano", "stratovolcano"),
    ("caldera", "caldera"),
    ("subglacial volcano", "subglacial volcano"),
    ("tuya", "subglacial volcano"),
    ("lava dome", "lava dome"),
    ("plug dome volcano", "lava dome"),
    ("volcanic field", "volcanic field"),
    ("fissure vent", "fissure vent"),
    ("cinder cone", "cinder cone"),
    ("pyroclastic cone", "cinder cone"),
    ("spatter cone", "cinder cone"),
    ("maar", "maar"),
    ("tuff ring", "maar"),
    ("volcanic crater", "crater"),
    ("volcanic crater lake", "crater"),
    ("volcanic cone", "volcanic cone"),
    ("parasitic cone", "volcanic cone"),
    ("lateral volcano", "volcanic cone"),
    ("volcanic island", "volcanic island"),
]


def _num(row: dict, key: str):
    try:
        return float(row[key]["value"])
    except (KeyError, ValueError):
        return None


def build(countries: list[dict], owner: np.ndarray, hi: np.ndarray, extended: bool = False) -> dict:
    iso_id = {c["iso3"]: c["id"] for c in countries}
    items: dict[str, dict] = {}
    for row in wikidata.volcano_rows(extended):
        qid = row["v"]["value"].rsplit("/", 1)[1]
        it = items.setdefault(qid, {"qid": qid, "classes": set(), "elevs": [], "iso3": set(),
                                    "gvp": False, "en": "", "hu": "", "links": 0,
                                    "mul": "", "lat": None, "lon": None})
        lat, lon = _num(row, "lat"), _num(row, "lon")
        if it["lat"] is None and lat is not None and lon is not None:
            it["lat"], it["lon"] = lat, lon
        it["links"] = max(it["links"], int(_num(row, "links") or 0))
        it["gvp"] = it["gvp"] or "gvp" in row
        if "clsEn" in row:
            it["classes"].add(row["clsEn"]["value"])
        e = _num(row, "elev")
        if e is not None:
            it["elevs"].append(e)
        if "iso3" in row:
            it["iso3"].add(row["iso3"]["value"])
        it["en"] = it["en"] or row.get("en", {}).get("value", "")
        it["hu"] = it["hu"] or row.get("hu", {}).get("value", "")
        it["mul"] = it["mul"] or row.get("mul", {}).get("value", "")

    oh, ow = owner.shape
    stats = {"wikidataItems": len(items), "droppedClass": 0, "droppedExtinct": 0,
             "droppedNotable": 0, "droppedSubmarine": 0, "droppedNoName": 0, "droppedDuplicate": 0,
             "elevFromRelief": 0}
    cand = []
    for it in sorted(items.values(), key=lambda x: x["qid"]):
        if it["lat"] is None or abs(it["lat"]) > 90:
            continue
        name = it["en"] or it["mul"] or it["hu"]
        if not name or name.startswith("Q") and name[1:].isdigit():
            stats["droppedNoName"] += 1
            continue
        if it["classes"] & DROP:
            stats["droppedClass"] += 1
            continue
        if "extinct volcano" in it["classes"] and not it["gvp"]:
            stats["droppedExtinct"] += 1
            continue
        if not it["gvp"] and it["links"] < MIN_SITELINKS:
            stats["droppedNotable"] += 1
            continue
        lat, lon = it["lat"], wrap_lon(it["lon"])
        wd_elev = [e for e in it["elevs"] if -500 < e < 7000]
        terrain = relief.local_max(hi, lat, lon, 2)
        if (wd_elev and max(wd_elev) <= 0) or (not wd_elev and terrain <= 0):
            stats["droppedSubmarine"] += 1
            continue
        if wd_elev:
            elev = max(wd_elev)
        else:
            elev = terrain
            stats["elevFromRelief"] += 1
        # country: owner raster (search a small neighbourhood for islets), then Wikidata P17
        py = min(oh - 1, max(0, int((90.0 - lat) * oh / 180.0)))
        px = int((lon + 180.0) * ow / 360.0) % ow
        country = int(owner[py, px])
        if country < 0:
            for rad in (1, 2, 4, 8):
                win = owner[max(0, py - rad):py + rad + 1, [(px + d) % ow for d in range(-rad, rad + 1)]]
                vals = win[win >= 0]
                if len(vals):
                    country = int(np.bincount(vals).argmax())
                    break
        if country < 0:
            for iso in sorted(it["iso3"]):
                if iso in iso_id:
                    country = iso_id[iso]
                    break
        kind = "volcano"
        for label, k in KINDS:
            if label in it["classes"]:
                kind = k
                break
        cand.append({"name": name, "nameHu": it["hu"] or name, "lat": r3(lat), "lon": r3(lon),
                     "elev": int(round(elev)), "country": country, "kind": kind,
                     "_links": it["links"], "_gvp": it["gvp"], "_qid": it["qid"]})

    # most notable first; drop near-duplicates (same summit entered twice)
    cand.sort(key=lambda v: (-v["_links"], v["name"], v["_qid"]))
    kept: list[dict] = []
    buckets: dict[tuple[int, int], list[dict]] = {}
    for v in cand:
        key = (int(v["lat"] // 1), int(v["lon"] // 1))
        dup = False
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                for o in buckets.get((key[0] + dy, key[1] + dx), []):
                    d = haversine_km(v["lat"], v["lon"], o["lat"], o["lon"])
                    if d < 1.5 or (d < 25 and o["name"] == v["name"]):
                        dup = True
        if dup:
            stats["droppedDuplicate"] += 1
            continue
        buckets.setdefault(key, []).append(v)
        kept.append(v)
    stats["droppedOverLimit"] = max(0, len(kept) - MAX_COUNT)
    kept = kept[:MAX_COUNT]
    stats["withGvpNumber"] = sum(1 for v in kept if v["_gvp"])
    out = []
    for i, v in enumerate(kept):
        out.append({"id": i, "name": v["name"], "nameHu": v["nameHu"], "lat": v["lat"],
                    "lon": v["lon"], "elev": v["elev"], "country": v["country"], "kind": v["kind"]})
    return {"volcanoes": out, "stats": stats}
