"""Wikidata SPARQL access (CC0). One cached request per distinct query text."""
from __future__ import annotations

import hashlib
import urllib.parse

from . import fetch, sources

# P2044 = elevation above sea level (psn: normalised to metres), P1886 = Smithsonian Global
# Volcanism Program volcano number, P17/P298 = country ISO3.
_VOLCANO_BODY = """
  ?v p:P625/psv:P625 ?cv .
  ?cv wikibase:geoLatitude ?lat ; wikibase:geoLongitude ?lon ; wikibase:geoGlobe wd:Q2 .
  ?v wikibase:sitelinks ?links .
  ?v wdt:P31 ?cls .
  OPTIONAL { ?cls rdfs:label ?clsEn FILTER(LANG(?clsEn)="en") }
  OPTIONAL { ?v wdt:P1886 ?gvp }
  OPTIONAL { ?v p:P2044/psn:P2044/wikibase:quantityAmount ?elev }
  OPTIONAL { ?v wdt:P17/wdt:P298 ?iso3 }
  OPTIONAL { ?v rdfs:label ?en FILTER(LANG(?en)="en") }
  OPTIONAL { ?v rdfs:label ?hu FILTER(LANG(?hu)="hu") }
"""

# Default: all Earth volcanoes with a coordinate, i.e. instances of any subclass of
# "volcano" (Q8072). This is what the published pack uses.
VOLCANO_QUERY = """
SELECT ?v ?lat ?lon ?links ?gvp ?elev ?cls ?clsEn ?iso3 ?en ?hu WHERE {
  ?v wdt:P31/wdt:P279* wd:Q8072 .""" + _VOLCANO_BODY + "}\n"

# --extended-volcanoes: adds the items that carry a GVP number but are typed only as island,
# caldera or mountain, and falls back to the multilingual ("mul") label, which is the only
# label of many proper names. Changes the number and the ids of the volcanoes.
VOLCANO_QUERY_EXTENDED = """
SELECT DISTINCT ?v ?lat ?lon ?links ?gvp ?elev ?cls ?clsEn ?iso3 ?en ?hu ?mul WHERE {
  { ?v wdt:P31/wdt:P279* wd:Q8072 . } UNION { ?v wdt:P1886 ?anyGvp . }""" + _VOLCANO_BODY + """\
  OPTIONAL { ?v rdfs:label ?mul FILTER(LANG(?mul)="mul") }
}
"""

# Seat of government (P36, best rank) of everything with an ISO 3166-1 alpha-3 code (P298).
# Used for the location of capitals that are too small for cities[] and, in the validator's
# cross-check, for the capitals taken from Natural Earth.
CAPITAL_QUERY = """
SELECT DISTINCT ?iso3 ?cap ?lat ?lon ?en ?hu ?mul WHERE {
  ?c wdt:P298 ?iso3 ; wdt:P36 ?cap .
  ?cap p:P625/psv:P625 ?cv .
  ?cv wikibase:geoLatitude ?lat ; wikibase:geoLongitude ?lon ; wikibase:geoGlobe wd:Q2 .
  OPTIONAL { ?cap rdfs:label ?en FILTER(LANG(?en)="en") }
  OPTIONAL { ?cap rdfs:label ?hu FILTER(LANG(?hu)="hu") }
  OPTIONAL { ?cap rdfs:label ?mul FILTER(LANG(?mul)="mul") }
}
"""


def sparql(name: str, query: str) -> list[dict]:
    """Run ``query`` (cached by its SHA-1) and return the result bindings."""
    query = " ".join(query.split())
    digest = hashlib.sha1(query.encode("utf-8")).hexdigest()[:12]
    url = sources.WIKIDATA_SPARQL + "?format=json&query=" + urllib.parse.quote(query)
    path = fetch.fetch("wikidata", f"{name}_{digest}.json", url,
                       headers={"Accept": "application/sparql-results+json"},
                       timeout=240, retries=4, note="SPARQL: " + query)
    return fetch.read_json(path)["results"]["bindings"]


def volcano_rows(extended: bool = False) -> list[dict]:
    return sparql("volcanoes", VOLCANO_QUERY_EXTENDED if extended else VOLCANO_QUERY)


def capital_rows() -> list[dict]:
    return sparql("capitals", CAPITAL_QUERY)
