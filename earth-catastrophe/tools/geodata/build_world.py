#!/usr/bin/env python3
"""Build the Earth: Catastrophe world data pack.

    python3 tools/geodata/build_world.py [--no-preview] [--offline] [--original-imagery]
                                          [--extended-volcanoes] [--out DIR]

Downloads the open source datasets (cached in tools/geodata/.cache/, never fetched twice),
then writes data/world/world.json, data/world/world.meta.json and the rendering assets in
app/assets/. With --out DIR everything goes to DIR/world and DIR/assets instead (dry run).
Every file is replaced atomically. See docs/WORLD_DATA.md (format) and docs/ADATFORRASOK.md
(sources, licences, vintage; Hungarian).
"""
from __future__ import annotations

import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
REQUIREMENTS = os.path.join(HERE, "requirements.txt")


def _venv_python() -> str:
    for rel in (("bin", "python"), ("Scripts", "python.exe")):
        p = os.path.join(ROOT, ".venv", *rel)
        if os.path.exists(p):
            return p
    return ""


def _bootstrap() -> None:
    """Re-run inside the project venv in isolated mode (-I), creating the venv if needed.

    Isolated mode keeps the interpreter from importing anything from the working directory
    or from user site-packages; only this directory is added to sys.path explicitly.
    """
    try:
        import numpy, PIL, scipy, shapely  # noqa: F401
        have = True
    except ImportError:
        have = False
    if have and sys.flags.isolated:
        return
    if os.environ.get("EC_GEODATA_BOOTSTRAPPED") == "1":
        if have:
            return
        sys.exit("geodata: dependencies are missing even inside .venv; "
                 f"run: {_venv_python() or 'python3'} -m pip install -r {REQUIREMENTS}")
    py = sys.executable if have else _venv_python()
    if not py:
        print("[geodata] creating .venv and installing requirements ...", flush=True)
        subprocess.check_call([sys.executable, "-m", "venv", os.path.join(ROOT, ".venv")])
        py = _venv_python()
        subprocess.check_call([py, "-m", "pip", "install", "-q", "-r", REQUIREMENTS])
    env = dict(os.environ, EC_GEODATA_BOOTSTRAPPED="1")
    sys.exit(subprocess.call([py, "-I", os.path.abspath(__file__), *sys.argv[1:]], env=env))


_bootstrap()
sys.path.insert(0, HERE)
if "--out" in sys.argv:  # must be known before gd.util is imported
    _i = sys.argv.index("--out")
    if _i + 1 >= len(sys.argv) or sys.argv[_i + 1].startswith("--"):
        sys.exit("geodata: --out needs a directory")
    os.environ["EC_GEODATA_OUT"] = os.path.abspath(sys.argv[_i + 1])

import hashlib  # noqa: E402
import statistics  # noqa: E402
import time  # noqa: E402

import numpy as np  # noqa: E402

from gd import (assets, cities, countries, fetch, grid, infra, plates, preview, relief,  # noqa: E402
                rivers, sources, textures, volcanoes)
from gd.util import ASSETS, ROOT as _ROOT, WORLD_JSON, b64, dump_json  # noqa: E402

LAYER_DTYPES = [("elevation", "int16"), ("elevMax", "int16"), ("ruggedness", "uint8"),
                ("landFrac", "uint8"), ("country", "int16"), ("plate", "uint8"),
                ("boundaryDistKm", "uint16"), ("boundaryType", "uint8"), ("coastDistKm", "uint16")]


def _generated_at() -> str:
    """Date of the newest cached download: stable for a given cache, whenever we run."""
    return max(e["retrieved"] for e in fetch.used().values())


def _source_summary() -> list[dict]:
    """Per cache group: the register entry (publisher, licence, vintage ...) plus file count,
    bytes, retrieval dates and a combined SHA-256 of the downloads. A group without a register
    entry stops the build: no undocumented source."""
    groups: dict[str, list] = {}
    for rel, e in sorted(fetch.used().items()):
        groups.setdefault(rel.rsplit("/", 1)[0], []).append((rel, e))
    out = []
    for g in sorted(groups):
        h = hashlib.sha256()
        for rel, e in groups[g]:
            h.update(f"{rel}:{e['sha256']}\n".encode())
        dates = sorted({e["retrieved"] for _, e in groups[g]})
        out.append({"group": g, **sources.dataset(g), "files": len(groups[g]), "bytes": sum(e["bytes"] for _, e in groups[g]),
                    "retrievedFirst": dates[0], "retrievedLast": dates[-1], "sha256": h.hexdigest()})
    return out


def main(argv: list[str]) -> int:
    t0 = time.time()
    want_preview = "--no-preview" not in argv
    fetch.OFFLINE = "--offline" in argv

    def step(msg: str) -> None:
        print(f"[{time.time() - t0:6.1f}s] {msg}", flush=True)

    step("downloading / checking cache")
    sources.download_vectors_and_tables()
    sources.download_terrain()

    step("relief (Terrarium z=%d + ice surface z=%d)" % (sources.TERRARIUM_ZOOM, sources.TERRARIUM_ICE_ZOOM))
    rel = relief.build()
    step("countries + World Bank indicators")
    cp = countries.build()
    cs = cp["countries"]
    antarctica = next((c["id"] for c in cs if c["iso3"] == "ATA"), -1)
    step("plates")
    pl = plates.build()
    step("1-degree grid")
    g = grid.build(cp["polys"], rel, pl, antarctica)
    step("cities")
    ct = cities.build(cs, cp["adm0"], rel["hi"], g["solid"])
    step("volcanoes (Wikidata)")
    vo = volcanoes.build(cs, g["owner"], rel["hi"], "--extended-volcanoes" in argv)
    step("airports, ports, power plants")
    ap = infra.airports(ct["cities"], g["owner"])
    po = infra.ports(ct["cities"], g["owner"])
    pw = infra.power(cs, g["owner"])
    step("rivers")
    rv = rivers.for_world()

    world = {
        "format": "earth-catastrophe-world",
        "version": 1,
        "generatedAt": _generated_at(),
        "grid": {"w": grid.W, "h": grid.H, "cellDeg": 1,
                 "layers": {name: b64(g["layers"][name], dt) for name, dt in LAYER_DTYPES}},
        "countries": cs,
        "cities": ct["cities"],
        "plates": pl["plates"],
        "plateBoundaries": pl["boundaries"],
        "volcanoes": vo["volcanoes"],
        "airports": ap,
        "ports": po,
        "powerPlants": pw["powerPlants"],
        "countryEnergyMix": pw["countryEnergyMix"],
        "rivers": rv,
    }
    world_bytes = dump_json(WORLD_JSON, world)

    step("rendering assets: relief")
    land4096 = assets.land_mask_4096(cp["polys"], antarctica)
    sizes = {"relief_4096x2048.png": (assets.relief_png(rel["tex"], land4096), 1)}
    step("rendering assets: vectors")
    sizes.update(assets.write_vectors(cp["polys"]))
    step("rendering assets: day / night textures")
    tex_info = textures.build(rel, land4096, want_original="--original-imagery" in argv)
    sizes.update(tex_info["files"])

    # ---- provenance / statistics (committed next to the pack) ----------------
    years = cp["stats"]["indicatorYears"]
    ind = {}
    for field, ys in years.items():
        vals = sorted(ys.values())
        ind[field] = {"code": sources.WB_INDICATORS[field], "countriesWithValue": len(vals),
                      "imputed": sum(1 for c in cs if field in c["estimated"]),
                      "yearMin": vals[0], "yearMedian": int(statistics.median_low(vals)),
                      "yearMax": vals[-1]}
        if field in cp["stats"]["valueSource"]:
            ind[field]["source"] = cp["stats"]["valueSource"][field]
    lay = g["layers"]
    meta = {
        "format": "earth-catastrophe-world-meta",
        "version": 1,
        "generatedAt": world["generatedAt"],
        "naturalEarthVersion": sources.ne_version(),
        "terrariumZoom": sources.TERRARIUM_ZOOM,
        "counts": {"countries": len(cs), "cities": len(ct["cities"]), "plates": len(pl["plates"]),
                   "plateBoundaries": len(pl["boundaries"]),
                   "plateBoundaryPoints": sum(len(b["points"]) for b in pl["boundaries"]),
                   "volcanoes": len(vo["volcanoes"]), "airports": len(ap), "ports": len(po),
                   "powerPlants": len(pw["powerPlants"]), "countryEnergyMix": len(pw["countryEnergyMix"]),
                   "rivers": len(rv), "riverPoints": sum(len(r["points"]) for r in rv),
                   "landCells": int((lay["landFrac"] > 0).sum()),
                   "countriesOwningCells": int(len(set(lay["country"].ravel().tolist()) - {-1})),
                   "countriesWithoutCapital": sum(1 for c in cs if c["capitalCity"] < 0)},
        "indicators": ind,
        "indicatorYears": {f: dict(sorted(ys.items())) for f, ys in years.items()},
        "indicatorGapFill": {
            "order": ["worldBank", "factbook", "staleWorldBank (estimated)", "median (estimated)"],
            "minYear": countries.MIN_YEAR, "staleMinYear": countries.STALE_MIN_YEAR,
            "gdpMinYear": countries.GDP_MIN_YEAR,
            "fromFactbook": cp["stats"]["fromFactbook"], "fromStale": cp["stats"]["fromStale"],
            "staleIgnored": cp["stats"]["staleIgnored"],
            "rejected": [{"source": k[0], "field": k[1], "iso3": k[2], "reason": v}
                         for k, v in countries.REJECTED.items()]},
        "plateBoundaryKmByType": pl["typeKm"],
        "droppedUninhabitedEntities": cp["stats"]["dropped"],
        "cityPopulationScaled": ct["scaled"],
        "placesSkippedUnknownCountry": ct["skipped"],
        "capitalPlaces": ct["capitalPlaces"],
        "volcanoSelection": vo["stats"],
        "powerPlantSource": pw["stats"],
        "textures": tex_info["info"],
        "sources": _source_summary(),
    }
    meta_path = os.path.join(os.path.dirname(WORLD_JSON), "world.meta.json")
    meta_bytes = dump_json(meta_path, meta)

    if want_preview:
        step("quick-look previews -> tools/geodata/.cache/preview/")
        preview.render(world, g, rel, land4096)

    step("done")
    print("\n== summary ==")
    for k, v in meta["counts"].items():
        print(f"  {k:26s} {v}")
    print(f"  {'world.json':26s} {world_bytes:,} bytes")
    print(f"  {'world.meta.json':26s} {meta_bytes:,} bytes")
    total = 0
    for name in sorted(sizes):
        b, n = sizes[name]
        total += b
        print(f"  app/assets/{name:24s} {b:>11,} bytes  ({n} features)" if n > 1 else
              f"  app/assets/{name:24s} {b:>11,} bytes")
    print(f"  {'app/assets total':26s} {total:,} bytes ({total / 1e6:.1f} MB)")
    print(f"  textures: day = {tex_info['info']['day']['kind']}, night = {tex_info['info']['night']['kind']}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
