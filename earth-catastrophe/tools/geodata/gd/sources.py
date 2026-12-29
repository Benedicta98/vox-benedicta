"""Catalogue of every remote dataset used by the pipeline (URLs live here and only here)."""
from __future__ import annotations

from . import fetch

# GitHub sources are pinned to a commit so that a rebuild fetches exactly the same bytes.
NE_COMMIT = "ca96624a56bd078437bca8184e78163e5039ad19"      # master on 2026-12-28, VERSION 5.2.0-pre
PLATES_COMMIT = "339b0c56563c118307b1f4542703047f5f698fae"  # master on 2026-12-28
WRI_COMMIT = "7a91cfbb2a4e272597acbc00506d61fc1ec73b3d"     # master on 2026-12-28, database v1.3.0

NE_BASE = f"https://raw.githubusercontent.com/nvkelso/natural-earth-vector/{NE_COMMIT}/"
NE_FILES = [
    "ne_50m_admin_0_countries",
    "ne_110m_admin_0_countries",
    "ne_10m_populated_places",
    "ne_110m_coastline",
    "ne_50m_coastline",
    "ne_10m_coastline",
    "ne_50m_land",
    "ne_50m_lakes",
    "ne_50m_antarctic_ice_shelves_polys",
    "ne_50m_rivers_lake_centerlines",
    "ne_10m_airports",
    "ne_10m_ports",
    "ne_10m_admin_1_states_provinces_lines",
    "ne_50m_admin_0_boundary_lines_land",
    "ne_110m_admin_0_boundary_lines_land",
]

PLATES_BASE = f"https://raw.githubusercontent.com/fraxen/tectonicplates/{PLATES_COMMIT}/"
PLATES_FILES = ["GeoJSON/PB2002_plates.json", "GeoJSON/PB2002_boundaries.json",
                "GeoJSON/PB2002_steps.json", "README.md", "LICENSE.md"]

TERRARIUM_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
TERRARIUM_ZOOM = 6      # 64x64 tiles of 256 px -> 16384 px wide Web-Mercator mosaic
# Zooms >= 5 carry *bedrock* under the Greenland/Antarctic ice sheets, zooms <= 4 carry the
# ice surface; the low zoom is used to put the ice sheets back (see relief.py).
TERRARIUM_ICE_ZOOM = 4  # 16x16 tiles -> 4096 px wide mosaic

WB_BASE = "https://api.worldbank.org/v2/"
WB_INDICATORS = {
    # contract field           indicator code
    "bedsPer1000": "SH.MED.BEDS.ZS",
    "physiciansPer1000": "SH.MED.PHYS.ZS",
    "urbanPct": "SP.URB.TOTL.IN.ZS",
    "electricityAccessPct": "EG.ELC.ACCS.ZS",
    "internetPct": "IT.NET.USER.ZS",
    "airPassengers": "IS.AIR.PSGR",
    "agriGdpPct": "NV.AGR.TOTL.ZS",
    "tradeGdpPct": "NE.TRD.GNFS.ZS",
    "lifeExpectancy": "SP.DYN.LE00.IN",
    "pop": "SP.POP.TOTL",
    "gdpUsd": "NY.GDP.MKTP.CD",
}

WRI_BASE = f"https://raw.githubusercontent.com/wri/global-power-plant-database/{WRI_COMMIT}/"
WRI_URL = WRI_BASE + "output_database/global_power_plant_database.csv"
WRI_README = WRI_BASE + "README.md"

FACTBOOK_COMMIT = "144d6977b2b01ac1cbd220de754c0a005616760b"  # last content, February 2026
FACTBOOK_BASE = f"https://raw.githubusercontent.com/factbook/factbook.json/{FACTBOOK_COMMIT}/"

WIKIDATA_SPARQL = "https://query.wikidata.org/sparql"
COMMONS_API = "https://commons.wikimedia.org/w/api.php"


def ne(name: str) -> str:
    return fetch.fetch("naturalearth", f"{name}.geojson", f"{NE_BASE}geojson/{name}.geojson")


def ne_version() -> str:
    p = fetch.fetch("naturalearth", "VERSION", NE_BASE + "VERSION")
    with open(p, "r", encoding="utf-8") as f:
        return f.read().strip()


def plates(name: str) -> str:
    return fetch.fetch("plates", name.split("/")[-1], PLATES_BASE + name)


def worldbank(code: str) -> str:
    url = f"{WB_BASE}country/all/indicator/{code}?format=json&mrnev=1&per_page=400"
    return fetch.fetch("worldbank", f"{code}.json", url)


def worldbank_countries() -> str:
    return fetch.fetch("worldbank", "countries.json", f"{WB_BASE}country?format=json&per_page=400")


def worldbank_updated(code: str) -> str:
    """Release date of the World Bank data in the cached response."""
    return fetch.read_json(worldbank(code))[0].get("lastupdated", "")


def factbook(profile: str) -> str:
    return fetch.fetch("factbook", profile.replace("/", "_") + ".json", f"{FACTBOOK_BASE}{profile}.json",
                       quiet=True)


def wri_csv() -> str:
    fetch.fetch("wri", "README.md", WRI_README)
    return fetch.fetch("wri", "global_power_plant_database.csv", WRI_URL)


def terrarium_jobs(z: int = TERRARIUM_ZOOM) -> list[tuple[str, str, str]]:
    n = 1 << z
    return [(f"terrarium/z{z}", f"{x}_{y}.png", TERRARIUM_URL.format(z=z, x=x, y=y))
            for y in range(n) for x in range(n)]


def download_vectors_and_tables() -> None:
    print("[fetch] Natural Earth", ne_version(), flush=True)
    for n in NE_FILES:
        ne(n)
    print("[fetch] PB2002 plates", flush=True)
    for n in PLATES_FILES:
        plates(n)
    print("[fetch] World Bank", flush=True)
    worldbank_countries()
    for code in WB_INDICATORS.values():
        worldbank(code)
    print("[fetch] WRI power plants", flush=True)
    wri_csv()


def download_terrain() -> None:
    for z in (TERRARIUM_ICE_ZOOM, TERRARIUM_ZOOM):
        print("[fetch] Terrarium tiles z=%d" % z, flush=True)
        fetch.fetch_many(terrarium_jobs(z), workers=6, label="terrain tiles z=%d" % z)


# ---------------------------------------------------------------- provenance

CC_BY = ("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/")
CC0 = ("CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/")

# Machine-readable source register: cache group -> facts. Goes into "sources" of world.meta.json
# together with file count, size, retrieval dates and checksum of the cached downloads.
# "vintage" = the time the data describe, which is not the retrieval date.
# The Hungarian documentation (docs/ADATFORRASOK.md) must list the same datasets.
DATASETS = {
    "naturalearth": {
        "name": "Natural Earth vector data 1:10m / 1:50m / 1:110m", "publisher": "Natural Earth (NACIS)",
        "version": "5.2.0-pre, commit " + NE_COMMIT, "url": "https://github.com/nvkelso/natural-earth-vector",
        "licence": "Public domain", "licenceUrl": "https://www.naturalearthdata.com/about/terms-of-use/",
        "attributionRequired": False, "attribution": "Made with Natural Earth.",
        "vintage": "borders and places: 2022 edition; city populations: about 2010 (UN estimate for 2010 "
                   "where the city has one); airports and ports: no per-record date in the source",
        "usedFor": ["countries (identity, shape, area, neighbours, population/GDP gaps)", "cities", "airports",
                    "ports", "rivers", "lakes", "coast", "grid.landFrac", "grid.country", "grid.coastDistKm",
                    "app/assets/*.json"]},
    "plates": {
        "name": "PB2002 plates and plate boundary steps, GeoJSON conversion",
        "publisher": "Peter Bird (2003); conversion Hugo Ahlenius / Nordpil",
        "version": "commit " + PLATES_COMMIT, "url": "https://github.com/fraxen/tectonicplates",
        "licence": "ODC-By 1.0", "licenceUrl": "https://opendatacommons.org/licenses/by/1-0/",
        "attributionRequired": True,
        "attribution": "Plate boundaries: Peter Bird (2003), An updated digital model of plate boundaries, "
                       "Geochemistry Geophysics Geosystems 4(3), 1027, doi:10.1029/2001GC000252; digital "
                       "conversion by Hugo Ahlenius, Nordpil. Made available under the Open Data Commons "
                       "Attribution License (ODC-By 1.0).",
        "vintage": "2003 model; conversion 2014",
        "usedFor": ["plates", "plateBoundaries", "grid.plate", "grid.boundaryDistKm", "grid.boundaryType"]},
    "terrarium": {
        "name": "Terrain Tiles (Terrarium), zoom 4 and 6: GMTED2010 land relief, ETOPO1 bathymetry and ice",
        "publisher": "Mapzen / Tilezen Joerd, AWS Open Data; data: USGS and NGA, NOAA NCEI",
        "version": "tile set v1.1 (tiles of November 2017)",
        "url": "https://registry.opendata.aws/terrain-tiles/",
        "licence": "Public domain (at the zooms used; checked tile by tile, check_terrain_sources.py)",
        "licenceUrl": "https://github.com/tilezen/joerd/blob/master/docs/attribution.md",
        "attributionRequired": False,
        "attribution": "GMTED2010 data courtesy of the U.S. Geological Survey. ETOPO1: DOC/NOAA/NESDIS/NCEI. "
                       "Terrain Tiles by Mapzen / Tilezen.",
        "vintage": "GMTED2010: 2010; ETOPO1: 2009",
        "usedFor": ["grid.elevation", "grid.elevMax", "grid.ruggedness", "cities[].elev",
                    "volcanoes[].elev (gaps)", "app/assets/relief_4096x2048.png"]},
    "worldbank": {
        "name": "World Development Indicators", "publisher": "World Bank",
        "version": "", "url": "https://data.worldbank.org/",   # version = release date, filled in
        "licence": CC_BY[0], "licenceUrl": CC_BY[1], "attributionRequired": True,
        "attribution": "The World Bank: World Development Indicators (CC BY 4.0); original data: WHO, OECD, "
                       "ITU, ICAO, UN Population Division, national statistical offices. Modified: most recent "
                       "value per country, rounded, gaps filled.",
        "vintage": "most recent value per country, see indicators and indicatorYears",
        "usedFor": ["countries[] pop, gdpUsd, incomeGroup and all indicators"]},
    "factbook": {
        "name": "The World Factbook, factbook.json mirror", "publisher": "CIA; mirror by the factbook.json project",
        "version": "last edition, February 2026, commit " + FACTBOOK_COMMIT,
        "url": "https://github.com/factbook/factbook.json",
        "licence": "Public domain (mirror: CC0 1.0)", "licenceUrl": "https://github.com/factbook/factbook.json/blob/master/LICENSE.md",
        "attributionRequired": False, "attribution": "CIA World Factbook.",
        "vintage": "year of each value, see indicatorYears (mostly 2021-2024)",
        "usedFor": ["gaps of the World Bank indicators and GDP, see indicatorGapFill.fromFactbook"]},
    "wri": {
        "name": "Global Power Plant Database", "publisher": "World Resources Institute and partners",
        "version": "1.3.0, commit " + WRI_COMMIT, "url": "https://datasets.wri.org/dataset/globalpowerplantdatabase",
        "licence": CC_BY[0], "licenceUrl": CC_BY[1], "attributionRequired": True,
        "attribution": "Global Energy Observatory, Google, KTH Royal Institute of Technology in Stockholm, "
                       "Enipedia, World Resources Institute: Global Power Plant Database v1.3.0 (CC BY 4.0). "
                       "Modified: selection, aggregation, corrected locations.",
        "vintage": "released 2021; capacities mostly 2017-2019; no longer maintained",
        "usedFor": ["powerPlants", "countryEnergyMix"]},
    "wikidata": {
        "name": "Wikidata: volcanoes and capitals", "publisher": "Wikidata contributors, Wikimedia Foundation",
        "version": "live query service on the retrieval date", "url": "https://www.wikidata.org/",
        "licence": CC0[0], "licenceUrl": CC0[1], "attributionRequired": False, "attribution": "Wikidata (CC0).",
        "vintage": "state on the retrieval date",
        "usedFor": ["volcanoes", "countries[].capitalPlace"]},
    "commons": {
        "name": "NASA Blue Marble and Black Marble, renditions on Wikimedia Commons",
        "publisher": "NASA Earth Observatory; NOAA NGDC (night lights)",
        "version": "3840 px renditions", "url": "https://earthobservatory.nasa.gov/",
        "licence": "Public domain", "licenceUrl": "https://www.nasa.gov/nasa-brand-center/images-and-media/",
        "attributionRequired": False,
        "attribution": "Imagery: NASA Earth Observatory. Night lights: Suomi NPP VIIRS data courtesy of "
                       "Chris Elvidge, NOAA National Geophysical Data Center.",
        "vintage": "day: Blue Marble 2002; night: April and October 2012",
        "usedFor": ["app/assets/earth_day.jpg", "app/assets/earth_night.jpg"]},
}


def dataset(group: str) -> dict:
    """Register entry of a cache group ("terrarium/z6" -> "terrarium"). KeyError = undocumented."""
    key = group.split("/")[0]
    entry = dict(DATASETS[key])
    if key == "worldbank":
        entry["version"] = "release " + max(worldbank_updated(c) for c in WB_INDICATORS.values())
    return entry
