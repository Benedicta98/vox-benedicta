"""CIA World Factbook country profiles (public domain), second source for World Bank gaps.

The Factbook was discontinued in February 2026; the factbook.json mirror is pinned to its last
state, the same commit that the Global Political Simulator uses."""
from __future__ import annotations

import re

from . import fetch, sources

# ISO3 -> profile (region folder / GEC code), for the entities with a gap in the World Bank data.
# The comment is the "Country name" of the profile, checked by hand.
PROFILE = {
    "ABW": "central-america-n-caribbean/aa",  # Aruba
    "AIA": "central-america-n-caribbean/av",  # Anguilla
    "AND": "europe/an",                       # Andorra
    "ASM": "australia-oceania/aq",            # American Samoa
    "BDI": "africa/by",                       # Burundi
    "BLM": "central-america-n-caribbean/tb",  # Saint Barthelemy
    "BMU": "north-america/bd",                # Bermuda
    "BRB": "central-america-n-caribbean/bb",  # Barbados
    "COK": "australia-oceania/cw",            # Cook Islands
    "CUW": "central-america-n-caribbean/uc",  # Curacao
    "CYM": "central-america-n-caribbean/cj",  # Cayman Islands
    "DMA": "central-america-n-caribbean/do",  # Dominica
    "ERI": "africa/er",                       # Eritrea
    "ESH": "africa/wi",                       # Western Sahara
    "FLK": "south-america/fk",                # Falkland Islands
    "FRO": "europe/fo",                       # Faroe Islands
    "GGY": "europe/gk",                       # Guernsey
    "GRD": "central-america-n-caribbean/gj",  # Grenada
    "GRL": "north-america/gl",                # Greenland
    "GUM": "australia-oceania/gq",            # Guam
    "HKG": "east-n-southeast-asia/hk",        # Hong Kong
    "IMN": "europe/im",                       # Isle of Man
    "JAM": "central-america-n-caribbean/jm",  # Jamaica
    "JEY": "europe/je",                       # Jersey
    "KNA": "central-america-n-caribbean/sc",  # Saint Kitts and Nevis
    "LBR": "africa/li",                       # Liberia
    "LCA": "central-america-n-caribbean/st",  # Saint Lucia
    "LIE": "europe/ls",                       # Liechtenstein
    "MAC": "east-n-southeast-asia/mc",        # Macau
    "MAF": "central-america-n-caribbean/rn",  # Saint Martin
    "MCO": "europe/mn",                       # Monaco
    "MMR": "east-n-southeast-asia/bm",        # Burma
    "MNP": "australia-oceania/cq",            # Northern Mariana Islands
    "MSR": "central-america-n-caribbean/mh",  # Montserrat
    "NCL": "australia-oceania/nc",            # New Caledonia
    "NFK": "australia-oceania/nf",            # Norfolk Island
    "NGA": "africa/ni",                       # Nigeria
    "NIU": "australia-oceania/ne",            # Niue
    "NRU": "australia-oceania/nr",            # Nauru
    "PCN": "australia-oceania/pc",            # Pitcairn Islands
    "PRI": "central-america-n-caribbean/rq",  # Puerto Rico
    "PRK": "east-n-southeast-asia/kn",        # North Korea
    "PYF": "australia-oceania/fp",            # French Polynesia
    "SHN": "africa/sh",                       # Saint Helena, Ascension, and Tristan da Cunha
    "SLB": "australia-oceania/bp",            # Solomon Islands
    "SOM": "africa/so",                       # Somalia
    "SPM": "north-america/sb",                # Saint Pierre and Miquelon
    "SSD": "africa/od",                       # South Sudan
    "SXM": "central-america-n-caribbean/nn",  # Sint Maarten
    "TCA": "central-america-n-caribbean/tk",  # Turks and Caicos Islands
    "TTO": "central-america-n-caribbean/td",  # Trinidad and Tobago
    "TUV": "australia-oceania/tv",            # Tuvalu
    "TWN": "east-n-southeast-asia/tw",        # Taiwan
    "VAT": "europe/vt",                       # Holy See (Vatican City)
    "VCT": "central-america-n-caribbean/vc",  # Saint Vincent and the Grenadines
    "VEN": "south-america/ve",                # Venezuela
    "VGB": "central-america-n-caribbean/vi",  # British Virgin Islands
    "VIR": "central-america-n-caribbean/vq",  # Virgin Islands
    "WLF": "australia-oceania/wf",            # Wallis and Futuna
    "XKX": "europe/kv",                       # Kosovo
    "YEM": "middle-east/ym",                  # Yemen
}

_PATHS = {   # contract field -> path in the profile; several paths = sum of absolute values
    "bedsPer1000": [("People and Society", "Hospital bed density")],
    "physiciansPer1000": [("People and Society", "Physician density")],
    "urbanPct": [("People and Society", "Urbanization", "urban population")],
    "lifeExpectancy": [("People and Society", "Life expectancy at birth", "total population")],
    "internetPct": [("Communications", "Internet users", "percent of population")],
    "electricityAccessPct": [("Energy", "Electricity access", "electrification - total population")],
    "agriGdpPct": [("Economy", "GDP - composition, by sector of origin", "agriculture")],
    "tradeGdpPct": [("Economy", "GDP - composition, by end use", "exports of goods and services"),
                    ("Economy", "GDP - composition, by end use", "imports of goods and services")],
}
# "8.2 beds/1,000 population (2021 est.)" / "-49.1% (2023 est.)"
_VALUE = re.compile(r"^\s*(-?\d[\d,]*(?:\.\d+)?)\s*(?:%|beds|physicians|years)[^()]*\((\d{4})(?: est\.)?\)")
# "$611.391 billion (2023 est.)"
_USD = re.compile(r"^\s*\$([\d,.]+) (million|billion|trillion) \((\d{4})(?: est\.)?\)")
_SCALE = {"million": 1e6, "billion": 1e9, "trillion": 1e12}


def gdp_usd(iso3: str) -> tuple[float, int] | None:
    """(current US dollars at the official exchange rate, year) or None."""
    if iso3 not in PROFILE:
        return None
    node = fetch.read_json(sources.factbook(PROFILE[iso3])).get("Economy", {}).get("GDP (official exchange rate)", {})
    if "entry includes" in node.get("note", ""):   # one figure for Jersey and Guernsey together
        return None
    m = _USD.match(node.get("text", ""))
    return (float(m.group(1).replace(",", "")) * _SCALE[m.group(2)], int(m.group(3))) if m else None


def values(iso3: str) -> dict[str, tuple[float, int]]:
    """{field: (value, year)} of everything the profile of ``iso3`` states with a year."""
    if iso3 not in PROFILE:
        return {}
    doc = fetch.read_json(sources.factbook(PROFILE[iso3]))
    out = {}
    for field, paths in _PATHS.items():
        total, years = 0.0, []
        for path in paths:
            node = doc
            for key in path:
                node = node.get(key, {}) if isinstance(node, dict) else {}
            m = _VALUE.match(node.get("text", "") if isinstance(node, dict) else "")
            if not m:
                break
            total += abs(float(m.group(1).replace(",", "")))
            years.append(int(m.group(2)))
        else:
            out[field] = (total, min(years))
    return out
