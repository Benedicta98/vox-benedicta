"""Rivers from Natural Earth 1:50m river + lake centre lines."""
from __future__ import annotations

from shapely.geometry import LineString, MultiLineString
from shapely.ops import linemerge

from . import fetch, sources
from .util import lines_of, pairs_latlon

# Hungarian exonyms for the river names used by Natural Earth (name_en / name).
# Anything not listed keeps its Natural Earth name.
NAME_HU = {
    "Nile": "Nílus", "White Nile": "Fehér-Nílus", "Blue Nile": "Kék-Nílus",
    "Albert Nile": "Albert-Nílus", "Victoria Nile": "Viktória-Nílus",
    "Mountain Nile": "Hegyi-Nílus", "Damietta Branch": "Damietta-ág", "Rosetta Branch": "Rosetta-ág",
    "Yangtze": "Jangce", "Yellow": "Sárga-folyó", "Huang": "Sárga-folyó", "Xi": "Hszi-csiang",
    "Lena": "Léna", "Danube": "Duna", "Congo": "Kongó", "Irtysh": "Irtis", "Ertis": "Irtis",
    "Ayeyarwady": "Iravádi", "Irrawaddy Delta": "Iravádi-delta", "Salween": "Szalven",
    "St. Lawrence": "Szent Lőrinc-folyó", "Euphrates": "Eufrátesz", "Firat": "Eufrátesz",
    "Al Furat": "Eufrátesz", "Tigris": "Tigris", "Dicle": "Tigris", "Shatt al Arab": "Satt el-Arab",
    "Ganges": "Gangesz", "Zambezi": "Zambézi", "Dnieper": "Dnyeper", "Dnepre": "Dnyeper",
    "Dniester": "Dnyeszter", "Oder": "Odera", "Orange": "Oranje", "Rhine": "Rajna", "Rhein": "Rajna",
    "Seine": "Szajna", "Ural": "Urál", "Yenisey": "Jenyiszej", "Verkhniy Yenisey": "Nagy-Jenyiszej",
    "Malyy Yenisey": "Kis-Jenyiszej", "Sénégal": "Szenegál", "Kolyma": "Kolima",
    "Pechora": "Pecsora", "Severnaya Dvina": "Északi-Dvina", "Zapadnaya Dvina": "Nyugati-Dvina",
    "Selenge (Selenga)": "Szelenga", "Negro": "Rio Negro", "Elbe": "Elba", "Vistula": "Visztula",
    "Tagus": "Tajo", "Neva": "Néva", "Syr Darya": "Szir-darja", "Amu  Darya": "Amu-darja",
    "Drava": "Dráva", "Jordan": "Jordán", "Kama": "Káma", "Thames": "Temze", "Tisa": "Tisza",
    "Yamuna": "Jamuna", "Sungari": "Szungari", "Suez Canal": "Szuezi-csatorna",
    "Panama Canal": "Panama-csatorna", "Ferenc Csatorna": "Ferenc-csatorna",
    "Soroksari Duna": "Ráckevei-Duna", "Sutlej": "Szatledzs", "Uruguay": "Uruguay",
    "Vilyuy": "Viljuj", "Indigirka": "Ingyigirka", "Nizhnyaya Tunguska": "Alsó-Tunguszka",
    "Vychegda": "Vicsegda", "Sukhona": "Szuhona", "Tobol": "Tobol", "Anadyr’": "Anadir",
    "Olenëk": "Olenyok", "Khatanga": "Hatanga", "Kamchatka": "Kamcsatka", "Svir’": "Szvir",
    "Tom’": "Tom", "Don": "Don", "Volga": "Volga", "Amur": "Amur", "Ob": "Ob",
}


def _rank(scalerank) -> int:
    s = int(scalerank if scalerank is not None else 6)
    return 1 if s <= 2 else 2 if s <= 4 else 3


def _grouped() -> list[dict]:
    """One record per river name: merged contiguous polylines + rank (1 = largest)."""
    groups: dict[str, dict] = {}
    for f in fetch.read_json(sources.ne("ne_50m_rivers_lake_centerlines"))["features"]:
        p = f["properties"]
        name = (p.get("name_en") or p.get("name") or "").strip()
        g = groups.setdefault(name, {"name": name, "rank": 3, "lines": []})
        g["rank"] = min(g["rank"], _rank(p.get("scalerank")))
        g["lines"].extend(l for l in lines_of(f["geometry"]) if len(l) >= 2)
    out = []
    for name in sorted(groups):
        g = groups[name]
        if not name:
            parts = [LineString(l) for l in g["lines"]]
        else:
            merged = linemerge(MultiLineString(g["lines"]))
            parts = list(merged.geoms) if merged.geom_type == "MultiLineString" else [merged]
        parts.sort(key=lambda l: (-l.length, l.coords[0]))
        out.append({"name": name, "nameHu": NAME_HU.get(name, name), "rank": g["rank"], "parts": parts})
    out.sort(key=lambda g: (g["rank"], g["name"]))
    return out


def for_world() -> list[dict]:
    """Major rivers (Natural Earth scalerank <= 4) for the simulation, decimated to ~0.05 deg."""
    rivers = []
    for g in _grouped():
        if g["rank"] > 2 or not g["name"]:
            continue
        for part in g["parts"]:
            line = part.simplify(0.05, preserve_topology=False)
            if line.length < 0.3:
                continue
            pts = pairs_latlon(line.coords)
            if len(pts) >= 2:
                rivers.append({"name": g["name"], "nameHu": g["nameHu"], "rank": g["rank"], "points": pts})
    return rivers


def for_display() -> list[dict]:
    """All 1:50m rivers for rendering: [{name, nameHu, rank, lines: [LineString]}]."""
    out = []
    for g in _grouped():
        lines = [p.simplify(0.01, preserve_topology=False) for p in g["parts"]]
        out.append({"name": g["name"], "nameHu": g["nameHu"], "rank": g["rank"], "lines": lines})
    return out
