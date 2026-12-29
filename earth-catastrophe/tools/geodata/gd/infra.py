"""Airports, sea ports (Natural Earth 1:10m) and power plants (WRI GPPD)."""
from __future__ import annotations

import csv
import re
import unicodedata

import numpy as np

from . import fetch, sources
from .util import SphereIndex, chord_to_km, r3, sig, unit_vectors, wrap_lon

AIRPORT_CITY_KM = 60.0
PORT_CITY_KM = 40.0
PLANT_MIN_MW = 500.0

FUEL = {"Coal": "coal", "Gas": "gas", "Oil": "oil", "Hydro": "hydro", "Nuclear": "nuclear",
        "Solar": "solar", "Wind": "wind", "Biomass": "biomass", "Waste": "waste",
        "Geothermal": "geothermal"}  # everything else (storage, cogeneration, petcoke, tidal) -> "other"
_IATA = re.compile(r"[A-Z0-9]{3}")
WRI_ISO = {"KOS": "XKX", "GUF": "FRA"}  # Kosovo; French Guiana is part of France in Natural Earth
# WRI books the plants of these territories under the first country; the location decides.
WRI_TERRITORIES = {"USA": ("PRI", "VIR", "GUM", "ASM", "MNP"), "CHN": ("HKG", "MAC"), "SRB": ("XKX",)}
# Coordinates that are evidently wrong in the source: gppd_idnr -> (lat, lon)
WRI_COORDINATES = {
    "WRI1006467": (37.5732, -0.9392),   # Escombreras, Spain: "7.5732" in the source, a digit is missing
}


def country_at(owner: np.ndarray, lat: float, lon: float, max_px: int = 20) -> int:
    """Country of the nearest owned pixel of the 0.05 deg raster within ``max_px`` rows
    (20 = about 110 km); -1 on the open sea."""
    h, w = owner.shape
    y = (90.0 - lat) * h / 180.0
    x = (lon + 180.0) * w / 360.0
    py, px = min(h - 1, max(0, int(y))), int(x) % w
    if owner[py, px] >= 0:
        return int(owner[py, px])
    shrink = max(0.05, float(np.cos(np.radians(lat))))
    rx = min(w // 2 - 1, int(max_px / shrink))
    ys = np.arange(max(0, py - max_px), min(h, py + max_px + 1))
    xs = np.arange(px - rx, px + rx + 1)
    win = owner[np.ix_(ys, xs % w)]
    d2 = (ys + 0.5 - y)[:, None] ** 2 + ((xs + 0.5 - x) * shrink)[None, :] ** 2
    d2 = np.where((win >= 0) & (d2 <= max_px ** 2), d2, np.inf)
    i = int(d2.argmin())
    return int(win.flat[i]) if np.isfinite(d2.flat[i]) else -1


# spelling of a word in the source -> in cities[]
ALIAS = {"vijaywada": "vijayawada", "calcutta": "kolkata"}
CITY_OF_AIRPORT = {"MCT": "Muscat", "JNB": "Johannesburg"}   # the source name does not tell
NAME_KM = 30.0       # a facility named after a city belongs to it within this distance
SAME_PLACE_KM = 10.0  # ... and within this one it also takes the country of that city


def _fold(name: str) -> list[str]:
    flat = "".join(ch for ch in unicodedata.normalize("NFD", name) if not unicodedata.combining(ch))
    return re.findall(r"[a-z]+", flat.lower())


def _named_after(facility: list[str], city: list[str]) -> bool:
    n = len(city)
    return n > 0 and any(facility[i:i + n] == city for i in range(len(facility) - n + 1))


def _assign(rows: list[dict], cities: list[dict], owner: np.ndarray, max_km: float) -> None:
    """Set ``country`` and ``city`` of airports / ports.

    country: owner raster (country_at).
    city, first rule that finds one within reach (-1 if none):
      1. a city whose full name occurs in the facility name, up to NAME_KM away (Yokohama's
         port is Yokohama's although Tokyo is close). Within SAME_PLACE_KM the city may be
         foreign, and then corrects ``country`` (Monaco is smaller than a raster pixel,
         Windsor lies on a border river);
      2. a city of the same country within ``max_km``. Never a foreign one: the city decides
         whose traffic the facility carries (Brownsville's port is not Mexican).
    Within a rule the largest pop / (distance + 5 km)^2 wins, so that Haneda serves Tokyo and
    not the nearer Kawasaki."""
    tree = SphereIndex([c["lat"] for c in cities], [c["lon"] for c in cities]).tree
    names = [_fold(c["name"]) for c in cities]
    d, j = tree.query(unit_vectors(np.array([a["lat"] for a in rows]), np.array([a["lon"] for a in rows])),
                      k=min(16, len(cities)))
    km = chord_to_km(d)
    for r, a in enumerate(rows):
        a["country"] = country_at(owner, a["lat"], a["lon"])
        words = [ALIAS.get(t, t) for t in _fold(a["name"])]
        best, best_key = -1, (0, 0.0)
        for dist, c in zip(km[r].tolist(), j[r].tolist()):
            if dist > max_km:
                break
            home = cities[c]["country"] == a["country"]
            named = (dist <= NAME_KM and _named_after(words, names[c])
                     or CITY_OF_AIRPORT.get(a.get("iata")) == cities[c]["name"])
            if not (home or (named and dist <= SAME_PLACE_KM)):
                continue
            key = (2 if named else 1, cities[c]["pop"] / (dist + 5.0) ** 2)
            if key > best_key:
                best, best_key = c, key
        a["city"] = best
        if best >= 0:
            a["country"] = cities[best]["country"]


def airports(cities: list[dict], owner: np.ndarray) -> list[dict]:
    feats = fetch.read_json(sources.ne("ne_10m_airports"))["features"]
    rows = []
    for f in feats:
        p = f["properties"]
        kind = p.get("type") or ""
        if kind.startswith("military") or kind == "spaceport":
            continue
        lon, lat = f["geometry"]["coordinates"][:2]
        rows.append({"code": p.get("iata_code") or "", "name": p.get("name") or "",
                     "lat": r3(lat), "lon": r3(wrap_lon(lon)),
                     "rank": int(min(8, max(1, (p.get("scalerank") or 9) - 1)))})
    rows.sort(key=lambda a: (a["rank"], a["name"], a["code"], a["lat"], a["lon"]))
    seen: set[str] = set()
    for a in rows:
        # Not every code in the source is an IATA code ("UIIR" is ICAO, "MUCf" a freight
        # terminal), and a code shared by two features stays with the better rank.
        ok = _IATA.fullmatch(a["code"]) and a["code"] not in seen
        a["iata"] = a["code"] if ok else ""
        seen.add(a["iata"])
    _assign(rows, cities, owner, AIRPORT_CITY_KM)
    return [{"id": i, "iata": a["iata"], "name": a["name"], "lat": a["lat"], "lon": a["lon"],
             "city": a["city"], "rank": a["rank"], "country": a["country"]} for i, a in enumerate(rows)]


def ports(cities: list[dict], owner: np.ndarray) -> list[dict]:
    rows = []
    for f in fetch.read_json(sources.ne("ne_10m_ports"))["features"]:
        p = f["properties"]
        lon, lat = f["geometry"]["coordinates"][:2]
        rows.append({"name": p.get("name") or "", "lat": r3(lat), "lon": r3(wrap_lon(lon)),
                     "rank": int(min(6, max(1, (p.get("scalerank") or 8) - 2)))})
    rows.sort(key=lambda a: (a["rank"], a["name"], a["lat"], a["lon"]))
    _assign(rows, cities, owner, PORT_CITY_KM)
    return [{"id": i, "name": a["name"], "lat": a["lat"], "lon": a["lon"],
             "city": a["city"], "rank": a["rank"], "country": a["country"]} for i, a in enumerate(rows)]


def power(countries: list[dict], owner: np.ndarray) -> dict:
    iso_id = {c["iso3"]: c["id"] for c in countries}
    oh, ow = owner.shape
    plants = []
    mix: dict[str, dict[str, float]] = {}
    total_rows = 0
    unknown: dict[str, int] = {}
    moved: dict[str, int] = {}
    with open(sources.wri_csv(), "r", encoding="utf-8", newline="") as fh:
        for row in csv.DictReader(fh):
            total_rows += 1
            try:
                mw = float(row["capacity_mw"])
                lat, lon = float(row["latitude"]), float(row["longitude"])
            except ValueError:
                continue
            if not (mw > 0):
                continue
            fuel = FUEL.get(row["primary_fuel"], "other")
            iso = WRI_ISO.get(row["country"], row["country"])
            cid = iso_id.get(iso, -1)
            if row["gppd_idnr"] in WRI_COORDINATES:
                lat, lon = WRI_COORDINATES[row["gppd_idnr"]]
            if iso in WRI_TERRITORIES:
                here = country_at(owner, lat, lon, 5)
                if here >= 0 and countries[here]["iso3"] in WRI_TERRITORIES[iso]:
                    cid = here
                    moved[countries[here]["iso3"]] = moved.get(countries[here]["iso3"], 0) + 1
            if cid < 0:
                unknown[row["country"]] = unknown.get(row["country"], 0) + 1
                py = min(oh - 1, max(0, int((90.0 - lat) * oh / 180.0)))
                px = int((lon + 180.0) * ow / 360.0) % ow
                cid = int(owner[py, px])
            if cid >= 0:
                m = mix.setdefault(countries[cid]["iso3"], {})
                m[fuel] = m.get(fuel, 0.0) + mw
            if mw >= PLANT_MIN_MW or fuel == "nuclear":
                plants.append({"name": row["name"].strip(), "lat": r3(lat), "lon": r3(wrap_lon(lon)),
                               "country": cid, "fuel": fuel, "mw": sig(mw, 4)})
    plants.sort(key=lambda p: (-p["mw"], p["name"], p["lat"], p["lon"]))
    out = [{"id": i, **p} for i, p in enumerate(plants)]
    energy = {}
    for iso in sorted(mix):
        tot = sum(mix[iso].values())
        shares = sorted(((f, mw / tot) for f, mw in mix[iso].items()), key=lambda kv: (-kv[1], kv[0]))
        energy[iso] = {f: sig(s, 4) for f, s in shares if sig(s, 4) > 0}
    return {"powerPlants": out, "countryEnergyMix": energy,
            "stats": {"wriRows": total_rows, "unknownCountryCodes": dict(sorted(unknown.items())),
                      "assignedToTerritory": dict(sorted(moved.items())),
                      "correctedCoordinates": sorted(WRI_COORDINATES)}}
