#!/usr/bin/env python3
"""Validate the world data pack against docs/WORLD_DATA.md.

    python3 tools/geodata/validate_world.py [--quiet] [--out DIR]

--out DIR checks a dry-run build (build_world.py --out DIR) instead of the published pack.

Standard library only (Pillow is used for two extra relief checks when it is installed).
Exit code 0 = no failed check, 1 = at least one FAIL.
"""
from __future__ import annotations

import array
import base64
import json
import math
import os
import re
import struct
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORLD = os.path.join(ROOT, "data", "world", "world.json")
ASSETS = os.path.join(ROOT, "app", "assets")
if "--out" in sys.argv[:-1]:
    _DIR = sys.argv[sys.argv.index("--out") + 1]
    WORLD, ASSETS = os.path.join(_DIR, "world", "world.json"), os.path.join(_DIR, "assets")
DOC = os.path.join(ROOT, "docs", "ADATFORRASOK.md")

LAYERS = {"elevation": "int16", "elevMax": "int16", "ruggedness": "uint8", "landFrac": "uint8",
          "country": "int16", "plate": "uint8", "boundaryDistKm": "uint16", "boundaryType": "uint8",
          "coastDistKm": "uint16"}
TYPECODE = {"int16": "h", "uint16": "H", "uint8": "B"}
INDICATORS = ["bedsPer1000", "physiciansPer1000", "urbanPct", "electricityAccessPct", "internetPct",
              "airPassengers", "agriGdpPct", "tradeGdpPct", "lifeExpectancy"]
PCT = ["urbanPct", "electricityAccessPct", "internetPct", "agriGdpPct"]
FUELS = {"coal", "gas", "oil", "hydro", "nuclear", "solar", "wind", "biomass", "waste", "geothermal", "other"}

results: list[tuple[str, str]] = []


def check(ok: bool, msg: str, warn_only: bool = False) -> bool:
    results.append(("PASS" if ok else ("WARN" if warn_only else "FAIL"), msg))
    return ok


def decode(layer: dict) -> array.array:
    a = array.array(TYPECODE[layer["dtype"]])
    a.frombytes(base64.b64decode(layer["data"]))
    if sys.byteorder == "big":
        a.byteswap()
    return a


def haversine(lat1, lon1, lat2, lon2) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * 6371.0088 * math.asin(min(1.0, math.sqrt(a)))


def in_ring(lat: float, lon: float, ring: list) -> bool:
    inside = False
    for (la1, lo1), (la2, lo2) in zip(ring, ring[1:]):
        if (la1 > lat) != (la2 > lat) and lon < lo1 + (lat - la1) * (lo2 - lo1) / (la2 - la1):
            inside = not inside
    return inside


def find_bad(obj, path="$"):
    """Yield paths of None / non-finite numbers anywhere in the document."""
    if obj is None:
        yield path
    elif isinstance(obj, float):
        if not math.isfinite(obj):
            yield path
    elif isinstance(obj, dict):
        for k, v in obj.items():
            yield from find_bad(v, f"{path}.{k}")
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            yield from find_bad(v, f"{path}[{i}]")


def latlon_ok(lat, lon) -> bool:
    return (isinstance(lat, (int, float)) and isinstance(lon, (int, float))
            and -90 <= lat <= 90 and -180 <= lon < 180)


def png_size(path: str):
    with open(path, "rb") as f:
        head = f.read(26)
    if head[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    w, h, depth, ctype = struct.unpack(">IIBB", head[16:26])
    return w, h, depth, ctype


def jpeg_size(path: str):
    with open(path, "rb") as f:
        data = f.read()
    i = 2
    while i + 9 < len(data):
        if data[i] != 0xFF:
            i += 1
            continue
        marker = data[i + 1]
        if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
            h, w = struct.unpack(">HH", data[i + 5:i + 9])
            return w, h
        if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7:
            i += 2
            continue
        i += 2 + struct.unpack(">H", data[i + 2:i + 4])[0]
    return None


def main() -> int:
    quiet = "--quiet" in sys.argv
    if not os.path.exists(WORLD):
        print("FAIL  data/world/world.json does not exist")
        return 1
    size = os.path.getsize(WORLD)
    with open(WORLD, "r", encoding="utf-8") as f:
        text = f.read()
    check(not re.search(r"\b(NaN|Infinity|undefined)\b", text), "no NaN / Infinity / undefined tokens in world.json")
    w = json.loads(text)
    check(size < 4_000_000, f"world.json size {size:,} bytes < 4 MB")
    bad = list(find_bad(w))
    check(not bad, f"no null / non-finite values ({len(bad)} found{': ' + ', '.join(bad[:5]) if bad else ''})")

    # ------------------------------------------------------------ header + grid
    check(w.get("format") == "earth-catastrophe-world" and w.get("version") == 1, "format / version header")
    check(bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(w.get("generatedAt")))), f"generatedAt is a date ({w.get('generatedAt')})")
    g = w["grid"]
    W, H = g["w"], g["h"]
    check((W, H, g["cellDeg"]) == (360, 180, 1), "grid is 360 x 180 at 1 degree")
    L = {}
    for name, dtype in LAYERS.items():
        lay = g["layers"].get(name)
        ok = lay is not None and lay.get("dtype") == dtype
        if ok:
            L[name] = decode(lay)
            ok = len(L[name]) == W * H
        check(ok, f"layer {name}: dtype {dtype}, {W * H} cells")
    check(set(g["layers"]) == set(LAYERS), "no unexpected / missing grid layers")
    if len(L) != len(LAYERS):
        return report(quiet)

    def cell(lat: float, lon: float) -> int:
        return int(math.floor(90.0 - lat)) * W + int(math.floor(lon + 180.0))

    countries, cities = w["countries"], w["cities"]
    nC = len(countries)
    iso = {c["iso3"]: c for c in countries}

    check(min(L["elevation"]) >= -11000 and max(L["elevation"]) <= 9000,
          f"elevation range [{min(L['elevation'])}, {max(L['elevation'])}] m plausible")
    check(all(mx >= mean for mx, mean in zip(L["elevMax"], L["elevation"])), "elevMax >= elevation in every cell")
    check(8000 <= max(L["elevMax"]) <= 8900, f"global elevMax {max(L['elevMax'])} m (Everest region, 8000..8900)")
    check(all(-1 <= v < nC for v in L["country"]), "country layer values index countries[] or are -1")
    nP = len(w["plates"])
    check(all(v < nP or v == 255 for v in L["plate"]), "plate layer values index plates[] or are 255")
    check(sum(1 for v in L["plate"] if v == 255) == 0, "every cell has a plate")
    check(all(0 <= v <= 4 for v in L["boundaryType"]), "boundaryType in 0..4")
    check(max(L["boundaryDistKm"]) < 6000, f"max boundaryDistKm {max(L['boundaryDistKm'])} < 6000")
    check(max(L["coastDistKm"]) < 3500, f"max coastDistKm {max(L['coastDistKm'])} < 3500")
    no_owner = sum(1 for lf, c in zip(L["landFrac"], L["country"]) if lf > 0 and c < 0)
    check(no_owner <= 30, f"land cells without owner: {no_owner} (<= 30, uninhabited islets)")
    owner_no_land = sum(1 for lf, c in zip(L["landFrac"], L["country"]) if lf == 0 and c >= 0)
    check(owner_no_land == 0, f"cells with an owner but no land: {owner_no_land}")
    wsum = lsum = 0.0
    for r in range(H):
        cw = math.cos(math.radians(89.5 - r))
        wsum += cw * W
        lsum += cw * sum(L["landFrac"][r * W:(r + 1) * W]) / 255.0
    frac = lsum / wsum
    check(0.27 <= frac <= 0.31, f"global land fraction {frac:.4f} (expected 0.27..0.31)")
    coastal_mixed = sum(1 for lf, cd in zip(L["landFrac"], L["coastDistKm"]) if 0 < lf < 255 and cd > 150)
    check(coastal_mixed < 1000, f"partly-water cells > 150 km from the sea coast: {coastal_mixed} (< 1000; inland lakes)")

    # ---- orientation / well-known places
    def owner(lat, lon):
        v = L["country"][cell(lat, lon)]
        return countries[v]["iso3"] if v >= 0 else None

    for lat, lon, want in ((47.5, 19.5, "HUN"), (35.5, 139.5, "JPN"), (-33.5, 151.5, "AUS"),
                           (40.5, -73.5, "USA"), (-22.5, -43.5, "BRA"), (30.5, 31.5, "EGY"),
                           (64.5, -21.5, "ISL"), (-41.5, 174.5, "NZL"), (55.5, 37.5, "RUS"),
                           (-80.5, 0.5, "ATA"), (72.5, -40.5, "GRL")):
        check(owner(lat, lon) == want, f"cell ({lat}, {lon}) belongs to {want} (got {owner(lat, lon)})")
    for lat, lon, what in ((0.5, -150.5, "mid Pacific"), (0.5, -25.5, "mid Atlantic"), (89.5, 0.5, "North Pole")):
        i = cell(lat, lon)
        check(L["country"][i] == -1 and L["landFrac"][i] == 0 and L["elevation"][i] < -1000,
              f"{what} cell is deep ocean (elev {L['elevation'][i]} m)")
    i = cell(-89.5, 0.5)
    check(L["landFrac"][i] == 255 and 2500 <= L["elevation"][i] <= 3100, f"South Pole cell is ice sheet at {L['elevation'][i]} m")
    i = cell(72.5, -38.5)
    check(L["elevation"][i] > 2800, f"Greenland summit cell shows the ice surface ({L['elevation'][i]} m > 2800)")
    i = cell(-78.5, 106.5)
    check(L["elevation"][i] > 3200, f"Vostok cell shows the ice surface ({L['elevation'][i]} m > 3200)")
    mariana = min(L["elevation"][cell(la + 0.5, lo + 0.5)] for la in range(10, 14) for lo in range(141, 146))
    check(mariana < -6000, f"Mariana trench region mean depth {mariana} m < -6000")
    hima = max(L["elevMax"][cell(la + 0.5, lo + 0.5)] for la in range(27, 29) for lo in range(86, 88))
    check(hima > 6000, f"Himalaya (Everest cells) elevMax {hima} m > 6000")
    check(L["ruggedness"][cell(27.5, 86.5)] > 150 and L["ruggedness"][cell(47.5, 19.5)] < 60,
          "ruggedness: Himalaya rough, Hungarian plain smooth")
    i = cell(-20.5, -70.5)
    check(L["boundaryType"][i] == 1 and L["boundaryDistKm"][i] < 300, "Chile coast: nearest boundary is a subduction zone < 300 km")
    i = cell(0.5, -24.5)
    check(L["boundaryType"][i] in (3, 4) and L["boundaryDistKm"][i] < 400, "equatorial Mid-Atlantic Ridge: divergent/transform boundary nearby")
    i = cell(28.5, 84.5)
    check(L["boundaryType"][i] == 2 and L["boundaryDistKm"][i] < 300, "Nepal: nearest boundary is a collision zone")
    check(L["coastDistKm"][cell(47.5, 19.5)] > 300 and L["coastDistKm"][cell(35.5, 139.5)] == 0,
          "coastDistKm: Hungary > 300 km, Tokyo cell coastal (0)")
    check(L["coastDistKm"][cell(45.5, 85.5)] > 2000, f"coastDistKm near the Eurasian pole of inaccessibility {L['coastDistKm'][cell(45.5, 85.5)]} km > 2000")

    # ------------------------------------------------------------ countries
    check(230 <= nC <= 250, f"{nC} countries (expected ~240)")
    check(all(c["id"] == i for i, c in enumerate(countries)), "country id == index")
    check(len(iso) == nC and all(re.fullmatch(r"[A-Z]{3}", c["iso3"]) for c in countries), "iso3 unique, 3 capital letters")
    check(all(c["iso2"] == "" or re.fullmatch(r"[A-Z]{2}", c["iso2"]) for c in countries), "iso2 is 2 letters or empty")
    iso2 = [c["iso2"] for c in countries if c["iso2"]]
    check(len(iso2) == len(set(iso2)), "iso2 unique")
    keys = ["id", "iso3", "iso2", "name", "nameHu", "continent", "subregion", "lat", "lon", "areaKm2", "pop",
            "popYear", "gdpUsd", "gdpYear", "incomeGroup"] + INDICATORS + ["estimated", "neighbors", "capitalCity"]
    check(all([k for k in c if k != "capitalPlace"] == keys for c in countries),
          "country records have exactly the contract fields, in order (capitalPlace is optional)")
    check(all(c["name"] and c["nameHu"] and c["continent"] and c["subregion"] for c in countries), "names / regions non-empty")
    check(all(latlon_ok(c["lat"], c["lon"]) for c in countries), "country label points in range")
    check(all(isinstance(c["pop"], int) and c["pop"] > 0 for c in countries), "pop is a positive integer everywhere")
    check(all(c["areaKm2"] >= 0 and c["gdpUsd"] > 0 for c in countries), "areaKm2 >= 0 and gdpUsd > 0")
    check(all(c["incomeGroup"] in (1, 2, 3, 4) for c in countries), "incomeGroup in 1..4")
    check(all(0 <= c[k] <= 100 for c in countries for k in PCT), "percentage indicators within 0..100")
    check(all(0 <= c["bedsPer1000"] <= 50 and 0 <= c["physiciansPer1000"] <= 20 and 20 <= c["lifeExpectancy"] <= 100
              and c["airPassengers"] >= 0 and 0 <= c["tradeGdpPct"] <= 1000 for c in countries), "other indicators in plausible ranges")
    check(all(set(c["estimated"]) <= set(INDICATORS + ["gdpUsd"]) for c in countries), "estimated[] only names indicator fields")
    wp = sum(c["pop"] for c in countries)
    check(7.5e9 <= wp <= 9.0e9, f"world population {wp:,} within 7.5..9.0 billion")
    sym = all(0 <= n < nC and n != c["id"] and c["id"] in countries[n]["neighbors"]
              for c in countries for n in c["neighbors"])
    check(sym, "neighbors are valid ids, symmetric, never self")
    check(all(c["neighbors"] == sorted(set(c["neighbors"])) for c in countries), "neighbors sorted and unique")
    hun = sorted(countries[n]["iso3"] for n in iso["HUN"]["neighbors"]) if "HUN" in iso else []
    check(hun == ["AUT", "HRV", "ROU", "SRB", "SVK", "SVN", "UKR"], f"Hungary's neighbours: {','.join(hun)}")
    for a, want in (("USA", {"CAN", "MEX"}), ("PRT", {"ESP"}), ("LSO", {"ZAF"}), ("KOR", {"PRK"}), ("GBR", {"IRL"})):
        got = {countries[n]["iso3"] for n in iso[a]["neighbors"]}
        check(got == want, f"{a} neighbours == {sorted(want)} (got {sorted(got)})")
    check(all(not iso[a]["neighbors"] for a in ("ISL", "AUS", "JPN", "MDG", "NZL")), "island states have no land neighbours")
    hu = iso.get("HUN", {})
    check(hu.get("nameHu") == "Magyarország" and 85000 < hu.get("areaKm2", 0) < 100000 and 9e6 < hu.get("pop", 0) < 10.5e6
          and hu.get("iso2") == "HU" and hu.get("continent") == "Europe" and hu.get("incomeGroup") == 1,
          "Hungary record plausible (name, area, population, income group)")
    est = sum(len(c["estimated"]) for c in countries)
    check(est < 0.25 * nC * 10, f"imputed indicator values: {est} of {nC * 10} ({100 * est / (nC * 10):.1f} %)")

    # ------------------------------------------------------------ cities
    nCi = len(cities)
    check(1200 <= nCi <= 2000, f"{nCi} cities (target 1200..2000)")
    check(all(c["id"] == i for i, c in enumerate(cities)), "city id == index")
    ckeys = ["id", "name", "nameHu", "country", "lat", "lon", "pop", "capital", "coastal", "elev", "admin1", "seaOpen"]
    check(all(list(c.keys()) == ckeys for c in cities), "city records have exactly the contract fields, in order")
    check(all(a["pop"] >= b["pop"] for a, b in zip(cities, cities[1:])), "cities sorted by descending population")
    check(all(latlon_ok(c["lat"], c["lon"]) and 0 <= c["country"] < nC and c["pop"] >= 1 and c["elev"] >= 0
              and isinstance(c["capital"], bool) and isinstance(c["coastal"], bool) and c["name"] and c["nameHu"]
              and isinstance(c["admin1"], str) for c in cities), "city fields valid (ranges, types, country index)")
    check(all(0 <= c["seaOpen"] <= 1 and (c["coastal"] or c["seaOpen"] == 0) and round(c["seaOpen"], 2) == c["seaOpen"] for c in cities),
          "seaOpen in 0..1 with two decimals, 0 for inland cities")
    names = {c["name"] for c in cities}
    check({"Tokyo", "Jakarta", "Lagos", "Budapest", "New York", "São Paulo", "Cairo", "Sydney"} <= names,
          "Tokyo, Jakarta, Lagos, Budapest, New York, São Paulo, Cairo, Sydney present")
    check(cities[0]["name"] == "Tokyo" and cities[0]["nameHu"] == "Tokió", "largest city is Tokyo / Tokió")
    tot: dict[int, int] = {}
    cnt: dict[int, int] = {}
    caps: dict[int, list] = {}
    for c in cities:
        tot[c["country"]] = tot.get(c["country"], 0) + c["pop"]
        cnt[c["country"]] = cnt.get(c["country"], 0) + 1
        if c["capital"]:
            caps.setdefault(c["country"], []).append(c["id"])
    over = [countries[k]["iso3"] for k, v in tot.items() if v > countries[k]["pop"]]
    check(not over, f"sum of city populations <= country population ({'violations: ' + ','.join(over) if over else 'all countries'})")
    check(all(len(v) == 1 for v in caps.values()), "at most one capital city per country")
    cap_ok = all((c["capitalCity"] == -1 and c["id"] not in caps) or
                 (0 <= c["capitalCity"] < nCi and cities[c["capitalCity"]]["country"] == c["id"]
                  and cities[c["capitalCity"]]["capital"]) for c in countries)
    check(cap_ok, "capitalCity <-> cities[].capital cross references consistent")
    nocap = [c["iso3"] for c in countries if c["capitalCity"] < 0]
    check(len(nocap) <= 26 and all(iso[a]["pop"] < 400000 for a in nocap),
          f"{len(nocap)} entities whose capital is not in cities[], all small: {','.join(nocap)}")
    noplace = [a for a in nocap if "capitalPlace" not in iso[a]]
    check(set(noplace) <= {"ATA", "CYN", "IOA", "KAS", "MSR"}, f"entities without any known capital: {','.join(noplace)}")
    check(all(set(c["capitalPlace"]) == {"name", "nameHu", "lat", "lon"} and c["capitalPlace"]["name"]
              and latlon_ok(c["capitalPlace"]["lat"], c["capitalPlace"]["lon"]) for c in countries if "capitalPlace" in c),
          "capitalPlace records valid")
    for a, want in (("MMR", "Naypyidaw"), ("TZA", "Dodoma"), ("ZAF", "Pretoria"), ("CIV", "Yamoussoukro"),
                    ("BEN", "Porto-Novo"), ("PSE", "Ramallah"), ("PRI", "San Juan"), ("NGA", "Abuja"), ("USA", "Washington,  D.C."),
                    ("AUS", "Canberra"), ("BRA", "Brasília"), ("PHL", "Manila"), ("IDN", "Jakarta"), ("ISL", "Reykjavík")):
        check(cities[iso[a]["capitalCity"]]["name"] == want, f"capital of {a} is {want} (got {cities[iso[a]['capitalCity']]['name']})")
    check(cities[iso["HUN"]["capitalCity"]]["name"] == "Budapest" and cities[iso["JPN"]["capitalCity"]]["name"] == "Tokyo",
          "capital of Hungary is Budapest, of Japan Tokyo")
    few = [c["iso3"] for c in countries if c["pop"] >= 1_000_000 and cnt.get(c["id"], 0) < 2]
    check(not [a for a in few if cnt.get(iso[a]["id"], 0) == 0], "every country with pop >= 1 M has at least one city")
    check(not few, f"countries with pop >= 1 M but fewer than 2 cities: {','.join(few) or 'none'} "
          "(city states: the source lists a single place)", warn_only=True)
    match = sum(1 for c in cities if L["country"][cell(c["lat"], c["lon"])] == c["country"])
    check(match / nCi > 0.93, f"{100 * match / nCi:.1f} % of cities lie in a grid cell owned by their country (> 93 %)")
    coastal_far = [c["name"] for c in cities if c["coastal"] and L["coastDistKm"][cell(c["lat"], c["lon"])] > 120]
    check(len(coastal_far) <= 3, f"coastal cities whose cell is > 120 km from the coast: {len(coastal_far)} {coastal_far[:5]}")
    by_name = {c["name"]: c for c in reversed(cities)}
    check(by_name["Tokyo"]["coastal"] and by_name["Lagos"]["coastal"] and not by_name["Budapest"]["coastal"]
          and not by_name["Mexico City"]["coastal"], "coastal flag: Tokyo & Lagos yes, Budapest & Mexico City no")
    check(2000 < by_name["Mexico City"]["elev"] < 2600 and by_name["Budapest"]["elev"] < 300 and by_name["La Paz"]["elev"] > 3300,
          f"city elevations plausible (Mexico City {by_name['Mexico City']['elev']} m, La Paz {by_name['La Paz']['elev']} m)")

    # ------------------------------------------------------------ plates
    plates = w["plates"]
    check(len(plates) >= 14 and all(p["id"] == i for i, p in enumerate(plates)), f"{len(plates)} plates, id == index")
    check(any(p["code"] == "PA" and p["name"] == "Pacific" for p in plates), "Pacific plate (PA) exists")
    pcode = {p["code"]: p["id"] for p in plates}
    check(len(pcode) == len(plates), "plate codes unique")
    for lat, lon, code in ((0.5, -150.5, "PA"), (47.5, 19.5, "EU"), (40.5, -100.5, "NA"), (-10.5, -55.5, "SA"),
                           (0.5, 20.5, "AF"), (-25.5, 135.5, "AU"), (-80.5, 0.5, "AN"), (20.5, 78.5, "IN"), (-20.5, -90.5, "NZ")):
        got = plates[L["plate"][cell(lat, lon)]]["code"]
        check(got == code, f"cell ({lat}, {lon}) is on plate {code} (got {got})")
    pb = w["plateBoundaries"]
    ok = all(b["type"] in (0, 1, 2, 3, 4) and len(b["plates"]) == 2 and all(-1 <= x < len(plates) for x in b["plates"])
             and len(b["points"]) >= 2 and all(latlon_ok(p[0], p[1]) for p in b["points"]) for b in pb)
    check(ok and len(pb) > 100, f"{len(pb)} plate boundary polylines valid")
    gap = max(max(abs(a[0] - b[0]), min(abs(a[1] - b[1]), 360 - abs(a[1] - b[1]))) for bd in pb
              for a, b in zip(bd["points"], bd["points"][1:]))
    check(gap <= 0.75, f"plate boundary vertex spacing <= ~0.5 deg (max {gap:.3f})")
    types = {t: sum(1 for b in pb if b["type"] == t) for t in range(5)}
    check(all(types[t] > 0 for t in (1, 2, 3, 4)), f"all four boundary classes present {types}")

    # ------------------------------------------------------------ volcanoes
    vol = w["volcanoes"]
    check(len(vol) > 400, f"{len(vol)} volcanoes (> 400)")
    ok = all(v["id"] == i and v["name"] and latlon_ok(v["lat"], v["lon"]) and -1 <= v["country"] < nC
             and isinstance(v["elev"], int) and -100 <= v["elev"] < 7000 and v["kind"] for i, v in enumerate(vol))
    check(ok, "volcano records valid (id, name, coordinates, elevation, country index, kind)")
    vn = " | ".join(v["name"] for v in vol)
    check(all(k in vn for k in ("Etna", "Fuji", "Vesuvius", "Kīlauea", "Pinatubo", "St. Helens")),
          "Etna, Fuji, Vesuvius, Kīlauea, Pinatubo, St. Helens present")
    etna = next((v for v in vol if "Etna" in v["name"]), None)
    check(etna is not None and countries[etna["country"]]["iso3"] == "ITA" and 3200 < etna["elev"] < 3450
          and haversine(etna["lat"], etna["lon"], 37.75, 15.0) < 10, "Etna: Italy, ~3300 m, at 37.75 N 15.0 E")
    near = sum(1 for v in vol if L["boundaryDistKm"][cell(v["lat"], v["lon"])] <= 600)
    check(near / len(vol) > 0.75, f"{100 * near / len(vol):.1f} % of volcanoes lie within 600 km of a plate boundary (> 75 %)")
    dup = len(vol) - len({(v["lat"], v["lon"]) for v in vol})
    check(dup == 0, f"no two volcanoes share coordinates ({dup} duplicates)")
    check(sum(1 for v in vol if v["country"] < 0) <= 0.03 * len(vol), "at most 3 % of volcanoes without country")

    # ------------------------------------------------------------ airports / ports / plants
    ap = w["airports"]
    ok = all(a["id"] == i and re.fullmatch(r"[A-Z0-9]{3}|", a["iata"]) is not None and a["name"] and latlon_ok(a["lat"], a["lon"])
             and -1 <= a["city"] < nCi and 1 <= a["rank"] <= 8 for i, a in enumerate(ap))
    check(ok and len(ap) > 500, f"{len(ap)} airports valid (IATA is 3 characters or empty)")
    codes = [a["iata"] for a in ap if a["iata"]]
    check(len(codes) == len(set(codes)), f"IATA codes unique ({len(ap) - len(codes)} airports without code)")
    bud = next((a for a in ap if a["iata"] == "BUD"), None)
    check(bud is not None and bud["city"] >= 0 and cities[bud["city"]]["name"] == "Budapest"
          and haversine(bud["lat"], bud["lon"], 47.43, 19.26) < 10, "BUD airport is at Budapest")
    hnd = next((a for a in ap if a["iata"] == "HND"), None)
    check(hnd is not None and cities[hnd["city"]]["name"] == "Tokyo", "HND airport serves Tokyo")
    far = sum(1 for a in ap if a["city"] >= 0 and haversine(a["lat"], a["lon"], cities[a["city"]]["lat"], cities[a["city"]]["lon"]) > 61)
    check(far == 0, f"airports are within 60 km of their city ({far} violations)")
    po = w["ports"]
    ok = all(p["id"] == i and p["name"] and latlon_ok(p["lat"], p["lon"]) and -1 <= p["city"] < nCi and 1 <= p["rank"] <= 6
             for i, p in enumerate(po))
    check(ok and len(po) > 500, f"{len(po)} ports valid")
    check(any(p["name"] == "Rotterdam" for p in po) and any(p["name"] == "Singapore" for p in po), "Rotterdam and Singapore ports present")
    inland = sum(1 for p in po if L["coastDistKm"][cell(p["lat"], p["lon"])] > 150)
    check(inland / len(po) < 0.12, f"{100 * inland / len(po):.1f} % of ports are in cells > 150 km from the sea (river / lake ports)")
    pp = w["powerPlants"]
    ok = all(p["id"] == i and isinstance(p["name"], str) and latlon_ok(p["lat"], p["lon"]) and -1 <= p["country"] < nC
             and p["fuel"] in FUELS and p["mw"] > 0 and (p["mw"] >= 500 or p["fuel"] == "nuclear") for i, p in enumerate(pp))
    check(ok and len(pp) > 1000, f"{len(pp)} power plants valid (>= 500 MW or nuclear)")
    check(all(a["mw"] >= b["mw"] for a, b in zip(pp, pp[1:])), "power plants sorted by descending capacity")
    paks = next((p for p in pp if "Paks" in p["name"]), None)
    check(paks is not None and paks["fuel"] == "nuclear" and countries[paks["country"]]["iso3"] == "HUN" and 1800 < paks["mw"] < 2100,
          "Paks nuclear power plant (HUN, ~2000 MW) present")
    nuc = sum(1 for p in pp if p["fuel"] == "nuclear")
    check(150 <= nuc <= 260, f"{nuc} nuclear plants (150..260)")
    mix = w["countryEnergyMix"]
    ok = all(k in iso and set(v) <= FUELS and abs(sum(v.values()) - 1.0) < 0.01 and all(0 < s <= 1 for s in v.values())
             for k, v in mix.items())
    check(ok and len(mix) > 150, f"countryEnergyMix: {len(mix)} countries, shares sum to 1, known fuels")
    check(mix.get("FRA", {}).get("nuclear", 0) > 0.4 and mix.get("NOR", {}).get("hydro", 0) > 0.8 and mix.get("POL", {}).get("coal", 0) > 0.5,
          "energy mix plausible (France nuclear, Norway hydro, Poland coal)")

    # ---- assignment to cities and countries
    for what, rows in (("airports", ap), ("ports", po)):
        check(all(-1 <= a["country"] < nC for a in rows), f"{what}: country index valid")
        lost = [a["name"] for a in rows if a["country"] < 0]
        check(len(lost) <= 1, f"{what} without country: {lost}")
        foreign = [a["name"] for a in rows if a["city"] >= 0 and cities[a["city"]]["country"] != a["country"]]
        check(not foreign, f"{what} assigned to a city of another country: {foreign[:5]}")
        off = 0
        for a in rows:   # the owner must appear in the 3 x 3 cells around the facility
            r0, c0 = divmod(cell(a["lat"], a["lon"]), W)
            around = {L["country"][min(H - 1, max(0, r0 + dr)) * W + (c0 + dc) % W] for dr in (-1, 0, 1) for dc in (-1, 0, 1)}
            off += a["country"] not in around
        check(off / len(rows) < 0.03, f"{what}: {off} of {len(rows)} not in or next to a cell of their country (< 3 %; micro-states)")
    air_city = {a["iata"]: cities[a["city"]]["name"] if a["city"] >= 0 else None for a in ap}
    for code, want in (("JFK", "New York"), ("LHR", "London"), ("CDG", "Paris"), ("NRT", "Tokyo"), ("MNL", "Manila"),
                       ("MSY", "New Orleans"), ("CGK", "Jakarta"), ("FCO", "Rome"), ("SFO", "San Francisco"),
                       ("JNB", "Johannesburg"), ("DEL", "Delhi"), ("BKK", "Bangkok"), ("LIM", "Lima"), ("MCT", "Muscat")):
        check(air_city.get(code) == want, f"airport {code} serves {want} (got {air_city.get(code)})")
    port_city = {p["name"]: cities[p["city"]]["name"] if p["city"] >= 0 else None for p in po}
    for name, want in (("Yokohama", "Yokohama"), ("Kobe", "Kōbe"), ("Manila", "Manila"), ("Detroit", "Detroit"), ("Houston", "Houston")):
        check(port_city.get(name) == want, f"port {name} belongs to {want} (got {port_city.get(name)})")
    pp_off = []
    for p in pp:
        r0, c0 = divmod(cell(p["lat"], p["lon"]), W)
        around = {L["country"][min(H - 1, max(0, r0 + dr)) * W + (c0 + dc) % W] for dr in (-1, 0, 1) for dc in (-1, 0, 1)}
        if p["country"] not in around:
            pp_off.append(p)
    check(countries[next(p for p in pp if p["name"] == "Aguirre")["country"]]["iso3"] == "PRI", "Aguirre plant is in Puerto Rico, not in the mainland USA")

    # ------------------------------------------------------------ rivers
    rv = w["rivers"]
    ok = all(r["name"] and r["nameHu"] and r["rank"] in (1, 2, 3) and len(r["points"]) >= 2
             and all(latlon_ok(p[0], p[1]) for p in r["points"]) for r in rv)
    check(ok and len(rv) >= 50, f"{len(rv)} river polylines valid")
    dan = [r for r in rv if r["name"] == "Danube"]
    check(bool(dan) and dan[0]["nameHu"] == "Duna" and any(haversine(p[0], p[1], 47.5, 19.05) < 40 for r in dan for p in r["points"]),
          "Danube / Duna present and passes Budapest")
    check(any(r["name"] == "Nile" and r["nameHu"] == "Nílus" for r in rv) and any(r["name"] == "Amazonas" for r in rv)
          and any(r["name"] == "Yangtze" for r in rv), "Nile, Amazonas, Yangtze present")

    # ------------------------------------------------------------ rounding
    def r3ok(v):
        return abs(v * 1000 - round(v * 1000)) < 1e-6
    sample = [(c["lat"], c["lon"]) for c in cities] + [(v["lat"], v["lon"]) for v in vol] + \
             [tuple(p) for b in pb for p in b["points"]] + [tuple(p) for r in rv for p in r["points"]]
    check(all(r3ok(a) and r3ok(b) for a, b in sample), "coordinates rounded to 3 decimals")

    # ------------------------------------------------------------ assets
    def asset(name):
        return os.path.join(ASSETS, name)

    expected = ["relief_4096x2048.png", "earth_day.jpg", "earth_night.jpg", "borders_110m.json", "borders_50m.json",
                "coast_50m.json", "admin1_lines.json", "lakes.json", "rivers.json", "countries_50m.json"]
    if not os.path.isdir(ASSETS):
        check(False, f"asset directory {ASSETS} exists")
        return report(quiet)
    missing = [n for n in expected if not os.path.exists(asset(n))]
    check(not missing, f"all contract assets exist{' (missing: ' + ', '.join(missing) + ')' if missing else ''}")
    if missing:
        return report(quiet)
    total = sum(os.path.getsize(os.path.join(ASSETS, n)) for n in os.listdir(ASSETS) if os.path.isfile(os.path.join(ASSETS, n)))
    check(total < 25_000_000, f"app/assets total {total / 1e6:.1f} MB < 25 MB")
    ps = png_size(asset("relief_4096x2048.png"))
    check(ps == (4096, 2048, 8, 2), f"relief PNG is 4096x2048 8-bit RGB (got {ps})")
    for n in ("earth_day.jpg", "earth_night.jpg"):
        js = jpeg_size(asset(n))
        check(js is not None and js[0] >= 4096 and js[1] >= 2048 and js[0] == 2 * js[1], f"{n} is equirectangular >= 4096x2048 (got {js})")
    for n in ("borders_110m.json", "borders_50m.json", "coast_50m.json", "admin1_lines.json", "rivers.json"):
        with open(asset(n), "r", encoding="utf-8") as f:
            d = json.load(f)
        lines = d.get("lines", [])
        ok = bool(lines) and all(len(l) >= 4 and len(l) % 2 == 0 for l in lines) and \
            all(-90 <= l[i] <= 90 and -180 <= l[i + 1] < 180 and r3ok(l[i]) and r3ok(l[i + 1]) for l in lines for i in range(0, len(l), 2))
        check(ok, f"{n}: {len(lines)} polylines, flat [lat,lon,...], 3 decimals, in range")
        if n == "rivers.json":
            check(len(d.get("props", [])) == len(lines), "rivers.json: props[] parallel to lines[]")
    with open(asset("lakes.json"), "r", encoding="utf-8") as f:
        lk = json.load(f)
    ok = bool(lk["polygons"]) and len(lk["props"]) == len(lk["polygons"]) and \
        all(len(r) >= 4 and r[0] == r[-1] and all(latlon_ok(p[0], p[1]) for p in r) for r in lk["polygons"])
    check(ok, f"lakes.json: {len(lk['polygons'])} closed rings with props")
    with open(asset("countries_50m.json"), "r", encoding="utf-8") as f:
        cp = json.load(f)["countries"]
    ok = len(cp) == nC and all(c["id"] == i and c["polygons"] for i, c in enumerate(cp)) and \
        all(len(r) >= 4 and r[0] == r[-1] and all(latlon_ok(p[0], p[1]) for p in r) for c in cp for r in c["polygons"])
    check(ok, f"countries_50m.json: {len(cp)} countries, ids match world.json, rings closed and in range")

    # plants of states too small to own a grid cell nearby: measure to the outline instead
    pp_far = [p["name"] for p in pp_off if min(haversine(p["lat"], p["lon"], q[0], q[1])
              for r in cp[p["country"]]["polygons"] for q in r) > 25]
    check(not pp_far, f"every power plant is in, or within 25 km of the outline of, its country (violations: {pp_far})")

    def pick(lat, lon):
        return sorted(countries[c["id"]]["iso3"] for c in cp if sum(in_ring(lat, lon, r) for r in c["polygons"]) % 2 == 1)
    for lat, lon, want in ((47.5, 19.05, "HUN"), (35.68, 139.75, "JPN"), (-29.3, 27.5, "LSO"), (43.94, 12.46, "SMR"),
                           (-26.2, 28.0, "ZAF"), (41.9, 12.6, "ITA"), (64.1, -21.9, "ISL"), (-75.0, 0.0, "ATA")):
        check(pick(lat, lon) == [want], f"polygon picking at ({lat}, {lon}) -> {want} (got {pick(lat, lon)})")
    check(pick(0.0, -150.0) == [], "polygon picking in the open Pacific -> nothing")

    try:
        from PIL import Image
        Image.MAX_IMAGE_PIXELS = None
        im = Image.open(asset("relief_4096x2048.png")).convert("RGB")

        def rel(lat, lon):
            r, g2, b = im.getpixel((int((lon + 180) / 360 * 4096) % 4096, min(2047, int((90 - lat) / 180 * 2048))))
            return r * 256 + g2 - 11000, b
        e, m = rel(27.99, 86.93)
        check(e > 6000 and m == 255, f"relief PNG: Everest pixel {e} m (~10 km pixel mean), land mask {m}")
        e, m = rel(11.35, 142.2)
        check(e < -8000 and m == 0, f"relief PNG: Mariana trench pixel {e} m, land mask {m}")
        e, m = rel(47.5, 19.05)
        check(50 < e < 400 and m == 255, f"relief PNG: Budapest pixel {e} m, land mask {m}")
        errs = []
        for lat, lon in ((47.5, 19.5), (28.5, 86.5), (-15.5, -70.5), (0.5, -150.5), (-75.5, 100.5), (60.5, 100.5)):
            box = im.crop((int((lon - 0.5 + 180) / 360 * 4096), int((90 - lat - 0.5) / 180 * 2048),
                           int((lon + 0.5 + 180) / 360 * 4096) + 1, int((90 - lat + 0.5) / 180 * 2048) + 1))
            raw = box.tobytes()
            mean = sum(raw[k] * 256 + raw[k + 1] - 11000 for k in range(0, len(raw), 3)) / (len(raw) // 3)
            errs.append(abs(mean - L["elevation"][cell(lat, lon)]))
        check(max(errs) < 120, f"relief PNG agrees with grid.elevation (max cell-mean difference {max(errs):.0f} m)")
    except ImportError:
        results.append(("SKIP", "relief pixel checks (Pillow not installed)"))

    # ------------------------------------------------------------ provenance
    meta = os.path.join(os.path.dirname(WORLD), "world.meta.json")
    if not check(os.path.exists(meta), "world.meta.json (provenance) exists"):
        return report(quiet)
    with open(meta, "r", encoding="utf-8") as f:
        mt = json.load(f)
    check(mt["generatedAt"] == w["generatedAt"], "world.meta.json belongs to the same build")
    for key in ("countries", "cities", "plates", "plateBoundaries", "volcanoes", "airports", "ports", "powerPlants", "rivers"):
        check(mt["counts"][key] == len(w[key]), f"meta count of {key} matches ({mt['counts'][key]})")
    need = ("name", "publisher", "version", "url", "licence", "licenceUrl", "attribution", "vintage", "usedFor", "retrievedLast", "sha256")
    bad = [x.get("group") for x in mt["sources"] if any(not x.get(k) for k in need)]
    check(len(mt["sources"]) >= 8 and not bad, f"{len(mt['sources'])} source groups, each with licence, vintage, attribution, checksum (incomplete: {bad})")
    free = ("Public domain", "CC0", "CC BY 4.0", "ODC-By")
    odd = [x["group"] for x in mt["sources"] if not x["licence"].startswith(free)]
    check(not odd, f"every licence allows redistribution of the derived pack (other: {odd})")
    # every indicator value has an observation year, or is flagged as estimated
    wrong = [f"{c['iso3']}.{k}" for c in countries for k in INDICATORS + ["gdpUsd"]
             if (c["iso3"] not in mt["indicatorYears"][k]) and k not in c["estimated"]]
    check(not wrong, f"values neither dated nor flagged as estimated: {len(wrong)} {wrong[:5]}")
    old = [f"{i}.{k}" for k, ys in mt["indicatorYears"].items() for i, y in ys.items()
           if y < 2000 and k not in iso[i]["estimated"]]
    check(not old, f"values observed before 2000 and not flagged as estimated: {old}")
    with open(DOC, "r", encoding="utf-8") as f:
        doc = f.read()
    undocumented = [x["group"] for x in mt["sources"] if x["url"].rstrip("/") not in doc or (x["attributionRequired"] and x["attribution"] not in doc)]
    check(not undocumented, f"docs/ADATFORRASOK.md has the URL of every source and every required attribution (missing: {undocumented})")
    return report(quiet)


def report(quiet: bool) -> int:
    n = {k: sum(1 for r in results if r[0] == k) for k in ("PASS", "WARN", "FAIL", "SKIP")}
    for status, msg in results:
        if not quiet or status != "PASS":
            print(f"{status}  {msg}")
    print(f"\n{n['PASS']} passed, {n['WARN']} warnings, {n['FAIL']} failed" + (f", {n['SKIP']} skipped" if n["SKIP"] else ""))
    return 1 if n["FAIL"] else 0


if __name__ == "__main__":
    sys.exit(main())
