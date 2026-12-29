"""Cities from Natural Earth 1:10m populated places."""
from __future__ import annotations

import numpy as np

from . import exposure, fetch, grid, relief, sources, wikidata
from .util import SphereIndex, r3, wrap_lon

MIN_POP = 300_000
COASTAL_KM = 25.0
CAPITAL_CLASSES = ("Admin-0 capital", "Admin-0 region capital", "Admin-0 capital alt")
# Seats of government of territories for which Natural Earth has no capital-class place
# (ADM0_A3 -> NAME of the populated place). Only a place that is in cities[] anyway becomes
# ``capitalCity``: the list of cities is a stable contract (saved games index into it), so no
# city is added for a capital. The location of the other capitals goes to ``capitalPlace``.
FALLBACK_CAPITAL = {"PRI": "San Juan", "FRO": "Tórshavn", "COK": "Avarua", "NIU": "Alofi",
                    "MNP": "Capitol Hill", "SGS": "Grytviken"}
# Countries for which Natural Earth marks several places as national capital: the constitutional
# or executive seat (ADM0_A3 -> NAME), cross-checked with Wikidata P36. Everywhere else the most
# populous capital-class place is the capital.
OFFICIAL_CAPITAL = {"BEN": "Porto-Novo", "CIV": "Yamoussoukro", "MMR": "Naypyidaw", "TZA": "Dodoma",
                    "ZAF": "Pretoria", "PSX": "Ramallah"}
# Renamed since the Natural Earth edition: source name -> (name, Hungarian name)
RENAMED = {"Nur-Sultan": ("Astana", "Asztana")}     # official name again since September 2022
# Capital moved, new one too small for cities[]: ``capitalCity`` stays the former capital (the
# largest city), ``capitalPlace`` names the present one from Wikidata.
MOVED_CAPITAL = ("BDI",)    # Bujumbura -> Gitega


def build(countries: list[dict], adm0: dict[str, int], hi: np.ndarray, solid: np.ndarray) -> dict:
    by_code = dict(adm0)
    for c in countries:
        by_code.setdefault(c["iso3"], c["id"])

    places = []
    skipped: dict[str, int] = {}
    for f in fetch.read_json(sources.ne("ne_10m_populated_places"))["features"]:
        p = f["properties"]
        cid = by_code.get(p["ADM0_A3"])
        if cid is None:
            skipped[p["ADM0_A3"]] = skipped.get(p["ADM0_A3"], 0) + 1
            continue
        pop = int(p["POP_MAX"] or 0)
        if pop <= 0:
            continue
        lon, lat = f["geometry"]["coordinates"][:2]
        places.append({
            "name": p["NAME"] or p["NAMEASCII"] or "",
            "nameHu": p["NAME_HU"] or p["NAME"] or "",
            "country": cid,
            "lat": r3(lat), "lon": r3(wrap_lon(lon)),
            "pop": pop,
            "cls": p["FEATURECLA"],
            "admin1": p["ADM1NAME"] or "",
            "adm0": p["ADM0_A3"],
        })
    places.sort(key=lambda c: (-c["pop"], c["name"], c["lat"], c["lon"]))

    # --- national capital of every country -----------------------------------
    capital_of: dict[int, dict] = {}
    for pl in places:
        if OFFICIAL_CAPITAL.get(pl["adm0"]) == pl["name"] and pl["cls"] in CAPITAL_CLASSES:
            capital_of.setdefault(pl["country"], pl)
    missing = len(OFFICIAL_CAPITAL) - len(capital_of)
    assert not missing, f"{missing} of OFFICIAL_CAPITAL not found in Natural Earth"
    for rank, cls in enumerate(CAPITAL_CLASSES):
        for pl in places:  # already sorted by population
            if pl["cls"] == cls and pl["country"] not in capital_of:
                capital_of[pl["country"]] = pl
    for pl in places:
        if FALLBACK_CAPITAL.get(pl["adm0"]) == pl["name"] and pl["country"] not in capital_of:
            capital_of[pl["country"]] = pl

    # --- selection -----------------------------------------------------------
    chosen = [pl for pl in places
              if pl["pop"] >= MIN_POP or pl["cls"] in CAPITAL_CLASSES]
    chosen_ids = {id(pl) for pl in chosen}
    count: dict[int, int] = {}
    for pl in chosen:
        count[pl["country"]] = count.get(pl["country"], 0) + 1
    for c in countries:
        if c["pop"] < 1_000_000:
            continue
        for pl in places:
            if count.get(c["id"], 0) >= 2:
                break
            if pl["country"] == c["id"] and id(pl) not in chosen_ids:
                chosen.append(pl)
                chosen_ids.add(id(pl))
                count[c["id"]] = count.get(c["id"], 0) + 1

    # --- agglomeration figures must fit into the country total -----------------
    total: dict[int, int] = {}
    for pl in chosen:
        total[pl["country"]] = total.get(pl["country"], 0) + pl["pop"]
    scaled = {}
    for cid, tot in sorted(total.items()):
        cpop = countries[cid]["pop"]
        if tot > cpop:
            scaled[countries[cid]["iso3"]] = round(cpop / tot, 4)
            for pl in chosen:
                if pl["country"] == cid:
                    pl["pop"] = max(1, int(pl["pop"] * cpop / tot))

    chosen.sort(key=lambda c: (-c["pop"], c["name"], c["lat"], c["lon"]))

    lat = np.array([c["lat"] for c in chosen])
    lon = np.array([c["lon"] for c in chosen])
    coast = grid.coast_points("ne_10m_coastline", 0.01)
    dist, _ = SphereIndex(coast[:, 1], coast[:, 0]).nearest(lat, lon)
    elev = relief.sample(hi, lat, lon)

    coastal = dist <= COASTAL_KM
    sea_open = np.zeros(len(chosen))
    sea_open[coastal] = exposure.sea_open(exposure.sea_mask(solid), lat[coastal], lon[coastal])

    cities = []
    for i, pl in enumerate(chosen):
        is_cap = capital_of.get(pl["country"]) is pl
        cities.append({
            "id": i, "name": RENAMED.get(pl["name"], (pl["name"],))[0],
            "nameHu": RENAMED.get(pl["name"], (0, pl["nameHu"]))[1], "country": pl["country"],
            "lat": pl["lat"], "lon": pl["lon"], "pop": pl["pop"],
            "capital": bool(is_cap), "coastal": bool(coastal[i]),
            "elev": int(max(0, round(float(elev[i])))), "admin1": pl["admin1"],
            "seaOpen": round(float(sea_open[i]), 2),
        })
        if is_cap:
            countries[pl["country"]]["capitalCity"] = i
    places_from = _capital_places(countries, capital_of)
    return {"cities": cities, "scaled": scaled, "skipped": dict(sorted(skipped.items())),
            "capitalPlaces": places_from}


def _capital_places(countries: list[dict], capital_of: dict[int, dict]) -> dict[str, list[str]]:
    """Set the optional ``capitalPlace`` of countries whose capital is not in cities[]:
    Natural Earth place if it has one (FALLBACK_CAPITAL), else Wikidata P36 / P625."""
    wd: dict[str, dict] = {}
    for row in wikidata.capital_rows():
        def val(k):
            return row.get(k, {}).get("value", "")
        name = val("en") or val("mul")
        if name:
            wd.setdefault(val("iso3"), {})[val("cap")] = {
                "name": name, "nameHu": val("hu") or val("mul") or name,
                "lat": r3(val("lat")), "lon": r3(wrap_lon(val("lon")))}
    used: dict[str, list[str]] = {"naturalEarth": [], "wikidata": [], "none": []}
    for c in countries:
        moved = c["iso3"] in MOVED_CAPITAL
        if c["capitalCity"] >= 0 and not moved:
            continue
        pl = None if moved else capital_of.get(c["id"])
        cands = wd.get(c["iso3"], {})
        if pl is not None:
            c["capitalPlace"] = {k: pl[k] for k in ("name", "nameHu", "lat", "lon")}
            used["naturalEarth"].append(c["iso3"])
        elif len(cands) == 1:   # several "capitals" = ambiguous, leave it out
            c["capitalPlace"] = next(iter(cands.values()))
            used["wikidata"].append(c["iso3"])
        else:
            used["none"].append(c["iso3"])
    return used
