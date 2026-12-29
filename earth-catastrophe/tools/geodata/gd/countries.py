"""Countries: Natural Earth 1:50m entities joined with World Bank indicators."""
from __future__ import annotations

import statistics

import shapely
from shapely.geometry import shape
from shapely.strtree import STRtree

from . import factbook, fetch, sources
from .util import polygons_of, r3, ring_area_km2, sig

INCOME = {"1": 1, "2": 1, "3": 2, "4": 3, "5": 4}           # Natural Earth INCOME_GRP prefix
WB_INCOME = {"HIC": 1, "UMC": 2, "LMC": 3, "LIC": 4}        # World Bank income level id

MIN_YEAR = 2000        # an observation before this year is not used as a current value
STALE_MIN_YEAR = 1990  # ... but from this year on it may serve as the estimate of a slow-moving
STALE_FIELDS = ("bedsPer1000", "physiciansPer1000", "agriGdpPct")  # field (flagged "estimated")

GDP_MIN_YEAR = 2020    # an older GDP is replaced by a newer CIA World Factbook figure, if any

# Single source values that are not used, with the reason (copied to world.meta.json).
REJECTED = {
    ("worldBank", "agriGdpPct", "VEN"): "0 % for 2011; an exact zero is a data error for Venezuela",
    ("worldBank", "bedsPer1000", "VIR"): "18.7 for 1996, about six times the Caribbean median, not verifiable",
    ("factbook", "physiciansPer1000", "NCL"): "0.24 for 2018, against 1.98 in the World Bank data for 1999",
    ("factbook", "physiciansPer1000", "XKX"): "0.2 for 2015, a tenth of every neighbouring country",
    ("factbook", "gdpUsd", "YEM"): "8.3 bn USD for 2024 = 198 USD a head, less than half of the World Bank "
                                   "figure for 2018 and below every other country",
}

ISO3_OVERRIDE = {"KOS": "XKX"}                               # user-assigned code used by WB/EU
NAME_OVERRIDE = {"COG": "Republic of the Congo", "FLK": "Falkland Islands", "SWZ": "Eswatini"}
NAME_HU_OVERRIDE = {"TWN": "Tajvan"}

# indicator fields in contract order, with (min, max) clamps
INDICATORS = [
    ("bedsPer1000", 0.0, 50.0),
    ("physiciansPer1000", 0.0, 20.0),
    ("urbanPct", 0.0, 100.0),
    ("electricityAccessPct", 0.0, 100.0),
    ("internetPct", 0.0, 100.0),
    ("airPassengers", 0.0, 1e10),
    ("agriGdpPct", 0.0, 100.0),
    ("tradeGdpPct", 0.0, 1000.0),
    ("lifeExpectancy", 20.0, 100.0),
]


def _wb_table(field: str, code: str, valid: set[str], stale: dict) -> dict[str, tuple[float, int]]:
    """{iso3: (value, year)} of the most recent non-empty value, aggregates excluded.
    Observations before MIN_YEAR go to ``stale`` instead."""
    out = {}
    for r in fetch.read_json(sources.worldbank(code))[1] or []:
        iso = r.get("countryiso3code") or ""
        if iso not in valid or r.get("value") is None or ("worldBank", field, iso) in REJECTED:
            continue
        obs = (float(r["value"]), int(r["date"]))
        if obs[1] < MIN_YEAR:
            stale.setdefault(field, {})[iso] = obs
        else:
            out[iso] = obs
    return out


def _median_fill(countries: list[dict], values: dict[int, float]) -> dict[int, float]:
    """Impute missing ids: subregion median -> income-group median -> world median."""
    def med(keyfn):
        groups: dict = {}
        for c in countries:
            if c["id"] in values:
                groups.setdefault(keyfn(c), []).append(values[c["id"]])
        return {k: statistics.median(v) for k, v in groups.items() if len(v) >= 2}

    by_sub = med(lambda c: c["subregion"])
    by_inc = med(lambda c: c["incomeGroup"])
    world = statistics.median(values.values())
    out = {}
    for c in countries:
        if c["id"] in values:
            continue
        out[c["id"]] = by_sub.get(c["subregion"], by_inc.get(c["incomeGroup"], world))
    return out


def build() -> dict:
    """-> {"countries": [...contract dicts...], "geoms": [shapely], "polys": [GeoJSON polygons],
    "adm0": {ADM0_A3: id}, "stats": {...}}"""
    feats = fetch.read_json(sources.ne("ne_50m_admin_0_countries"))["features"]
    feats = [f for f in feats if (f["properties"]["POP_EST"] or 0) > 0]

    # --- ISO codes -----------------------------------------------------------
    eh_count: dict[str, int] = {}
    for f in feats:
        eh = f["properties"]["ISO_A3_EH"]
        eh_count[eh] = eh_count.get(eh, 0) + 1
    recs = []
    for f in feats:
        p = f["properties"]
        adm = p["ADM0_A3"]
        eh = p["ISO_A3_EH"]
        if adm in ISO3_OVERRIDE:
            iso3 = ISO3_OVERRIDE[adm]
        elif eh != "-99" and (eh_count[eh] == 1 or eh == adm):
            iso3 = eh
        else:
            iso3 = adm
        iso2 = p["ISO_A2_EH"] if p["ISO_A2_EH"] != "-99" else ""
        if iso2 and eh != "-99" and eh_count[eh] > 1 and eh != adm:
            iso2 = ""  # territory that only inherits its sovereign's ISO code
        recs.append((iso3, iso2, f))
    recs.sort(key=lambda r: r[0])
    assert len({r[0] for r in recs}) == len(recs), "duplicate iso3"

    wb_meta = fetch.read_json(sources.worldbank_countries())[1]
    wb_valid = {r["id"] for r in wb_meta if r["region"]["value"] != "Aggregates"}
    wb_income = {r["id"]: WB_INCOME.get(r["incomeLevel"]["id"]) for r in wb_meta}
    stale: dict[str, dict[str, tuple[float, int]]] = {}
    wb = {field: _wb_table(field, code, wb_valid, stale) for field, code in sources.WB_INDICATORS.items()}

    countries, geoms, polys, adm0 = [], [], [], {}
    years: dict[str, dict[str, int]] = {f: {} for f in sources.WB_INDICATORS}
    src = {"pop": {"worldBank": 0, "naturalEarth": 0},
           "gdpUsd": {"worldBank": 0, "factbook": 0, "naturalEarth": 0, "imputed": 0}}
    from_factbook: dict[str, list[str]] = {}
    from_stale: dict[str, list[str]] = {}
    for i, (iso3, iso2, f) in enumerate(recs):
        p = f["properties"]
        adm = p["ADM0_A3"]
        adm0[adm] = i
        pl = polygons_of(f["geometry"])
        area = sum(abs(ring_area_km2(poly[0])) - sum(abs(ring_area_km2(h)) for h in poly[1:])
                   for poly in pl)
        name = NAME_OVERRIDE.get(adm) or (p["NAME"] if "." not in p["NAME"] else p["NAME_LONG"])
        est: list[str] = []
        if iso3 in wb["pop"]:
            pop, pop_year = wb["pop"][iso3]
            src["pop"]["worldBank"] += 1
        else:
            pop, pop_year = p["POP_EST"], p["POP_YEAR"]
            src["pop"]["naturalEarth"] += 1
        wb_gdp = wb["gdpUsd"].get(iso3)
        old = wb_gdp is None or wb_gdp[1] < GDP_MIN_YEAR
        fb_gdp = (factbook.gdp_usd(iso3) if old and ("factbook", "gdpUsd", iso3) not in REJECTED else None)
        if fb_gdp and (wb_gdp is None or fb_gdp[1] > wb_gdp[1]):
            gdp, gdp_year = fb_gdp
            src["gdpUsd"]["factbook"] += 1
            from_factbook.setdefault("gdpUsd", []).append(iso3)
        elif wb_gdp:
            gdp, gdp_year = wb_gdp
            src["gdpUsd"]["worldBank"] += 1
        elif (p["GDP_MD"] or 0) > 0:
            gdp, gdp_year = p["GDP_MD"] * 1e6, p["GDP_YEAR"]
            src["gdpUsd"]["naturalEarth"] += 1
        else:
            gdp, gdp_year = None, 0
            src["gdpUsd"]["imputed"] += 1
        years["pop"][iso3] = int(pop_year)
        if gdp is not None:
            years["gdpUsd"][iso3] = int(gdp_year)
        c = {
            "id": i,
            "iso3": iso3, "iso2": iso2,
            "name": name, "nameHu": NAME_HU_OVERRIDE.get(adm) or p["NAME_HU"] or name,
            "continent": p["CONTINENT"], "subregion": p["SUBREGION"],
            "lat": r3(p["LABEL_Y"]), "lon": r3(p["LABEL_X"]),
            "areaKm2": int(round(area)),
            "pop": int(round(pop)), "popYear": int(pop_year),
            "gdpUsd": None if gdp is None else int(sig(gdp, 6)), "gdpYear": int(gdp_year),
            "incomeGroup": wb_income.get(iso3) or INCOME[p["INCOME_GRP"][0]],
        }
        # value: World Bank -> CIA World Factbook -> old World Bank value (estimate) -> median
        fb = None
        for field, lo, hi in INDICATORS:
            obs = wb[field].get(iso3)
            if obs is None:
                if fb is None:
                    fb = factbook.values(iso3)
                obs = fb.get(field)
                if obs is not None and (obs[1] < MIN_YEAR or ("factbook", field, iso3) in REJECTED):
                    obs = None
                if obs is not None:
                    from_factbook.setdefault(field, []).append(iso3)
            if obs is None and field in STALE_FIELDS:
                obs = stale.get(field, {}).get(iso3)
                if obs is not None and obs[1] < STALE_MIN_YEAR:
                    obs = None
                if obs is not None:
                    from_stale.setdefault(field, []).append(iso3)
                    est.append(field)
            if obs is None:
                c[field] = None
            else:
                c[field] = min(hi, max(lo, obs[0]))
                years[field][iso3] = obs[1]
        c["estimated"] = est
        c["neighbors"] = []
        c["capitalCity"] = -1
        countries.append(c)
        geoms.append(shapely.make_valid(shape(f["geometry"])))
        polys.append(pl)

    # --- imputation ----------------------------------------------------------
    def impute(field: str, per_capita: bool) -> None:
        known = {c["id"]: (c[field] / c["pop"] if per_capita else c[field])
                 for c in countries if c[field] is not None and field not in c["estimated"]}
        for cid, v in _median_fill(countries, known).items():
            c = countries[cid]
            if c[field] is not None:   # an old national value, already flagged as estimated
                continue
            c[field] = v * c["pop"] if per_capita else v
            c["estimated"].append(field)

    impute("gdpUsd", per_capita=True)
    for field, lo, hi in INDICATORS:
        impute(field, per_capita=(field == "airPassengers"))
    for c in countries:
        c["gdpUsd"] = int(sig(c["gdpUsd"], 6))
        for field, lo, hi in INDICATORS:
            v = min(hi, max(lo, c[field]))
            c[field] = int(round(v)) if field == "airPassengers" else sig(v, 4)
        order = ["gdpUsd"] + [f for f, _, _ in INDICATORS]
        c["estimated"] = [f for f in order if f in c["estimated"]]

    # --- neighbours: polygons that share a land border -----------------------
    tree = STRtree(geoms)
    for i, g in enumerate(geoms):
        for j in tree.query(g, predicate="intersects"):
            j = int(j)
            if j <= i:
                continue
            # A shared border shows up as a line in the intersection of the boundaries
            # (polygons are topologically clean at 1:50m). The tolerance buffer catches
            # tiny digitising mismatches; point contacts stay below the length threshold.
            shared = g.boundary.intersection(geoms[j].boundary)
            length = shared.length
            if length <= 0:
                length = g.boundary.intersection(geoms[j].buffer(1e-4)).length
            if length > 2e-3:
                countries[i]["neighbors"].append(j)
                countries[j]["neighbors"].append(i)
    for c in countries:
        c["neighbors"] = sorted(set(c["neighbors"]))

    stats = {"indicatorYears": years,
             "valueSource": src,
             "fromFactbook": from_factbook,
             "fromStale": from_stale,
             "staleIgnored": {f: {i: y for i, (_, y) in sorted(t.items()) if i not in years[f]}
                              for f, t in stale.items()},
             "wbCountries": len(wb_valid),
             "dropped": sorted(f["properties"]["ADM0_A3"] for f in
                               fetch.read_json(sources.ne("ne_50m_admin_0_countries"))["features"]
                               if (f["properties"]["POP_EST"] or 0) <= 0)}
    return {"countries": countries, "geoms": geoms, "polys": polys, "adm0": adm0, "stats": stats}
