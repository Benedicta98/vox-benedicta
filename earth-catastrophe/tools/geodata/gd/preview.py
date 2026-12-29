"""Quick-look PNGs of the produced pack (tools/geodata/.cache/preview/), for eyeballing
orientation, half-cell shifts and antimeridian artefacts. Not part of the pack."""
from __future__ import annotations

import base64
import os

import numpy as np
from PIL import Image, ImageDraw

from . import fetch

OUT = os.path.join(fetch.CACHE, "preview")
S = 5  # pixels per 1-degree cell -> 1800 x 900


def _layer(world: dict, name: str) -> np.ndarray:
    l = world["grid"]["layers"][name]
    a = np.frombuffer(base64.b64decode(l["data"]), dtype=np.dtype(l["dtype"]).newbyteorder("<"))
    return a.reshape(world["grid"]["h"], world["grid"]["w"])


def _up(rgb: np.ndarray) -> Image.Image:
    return Image.fromarray(np.repeat(np.repeat(rgb, S, axis=0), S, axis=1), "RGB")


def _xy(lat: float, lon: float) -> tuple[float, float]:
    return (lon + 180.0) * S, (90.0 - lat) * S


def _palette(n: int) -> np.ndarray:
    i = np.arange(n, dtype=np.uint64)
    r = (i * 97 + 61) % 200 + 40
    g = (i * 57 + 137) % 200 + 40
    b = (i * 151 + 23) % 200 + 40
    return np.stack([r, g, b], axis=1).astype(np.uint8)


def _graticule(d: ImageDraw.ImageDraw, color=(255, 255, 255)) -> None:
    for lon in range(-180, 181, 30):
        d.line([_xy(90, lon), _xy(-90, lon)], fill=color, width=1)
    for lat in range(-90, 91, 30):
        d.line([_xy(lat, -180), _xy(lat, 180)], fill=color, width=1)


def _polyline(d: ImageDraw.ImageDraw, pts: list, color, width: int = 1) -> None:
    seg = [_xy(pts[0][0], pts[0][1])]
    for a, b in zip(pts, pts[1:]):
        if abs(a[1] - b[1]) > 180:  # antimeridian jump: break the line
            if len(seg) > 1:
                d.line(seg, fill=color, width=width)
            seg = []
        seg.append(_xy(b[0], b[1]))
    if len(seg) > 1:
        d.line(seg, fill=color, width=width)


def render(world: dict, g: dict, rel: dict, land4096: np.ndarray) -> list[str]:
    os.makedirs(OUT, exist_ok=True)
    written = []

    def save(img: Image.Image, name: str) -> None:
        p = os.path.join(OUT, name)
        img.save(p)
        written.append(p)

    country = _layer(world, "country")
    land = _layer(world, "landFrac")
    elev = _layer(world, "elevation").astype(np.float64)

    # 1. countries by index (+ capitals)
    pal = _palette(len(world["countries"]) + 1)
    rgb = np.where(country[..., None] >= 0, pal[np.maximum(country, 0)], np.array([12, 24, 48], np.uint8))
    rgb = (rgb * (0.35 + 0.65 * (land[..., None] / 255.0))).astype(np.uint8)
    rgb[country < 0] = (12, 24, 48)
    img = _up(rgb)
    d = ImageDraw.Draw(img)
    _graticule(d, (70, 80, 100))
    for c in world["cities"]:
        if c["capital"]:
            x, y = _xy(c["lat"], c["lon"])
            d.ellipse([x - 2, y - 2, x + 2, y + 2], fill=(255, 255, 255))
    for nm, la, lo in (("HUN 47.5N 19.5E", 47.5, 19.5), ("JPN 35.5N 139.5E", 35.5, 139.5),
                       ("AUS 33.5S 151.5E", -33.5, 151.5)):
        x, y = _xy(la, lo)
        d.rectangle([x - 6, y - 6, x + 6, y + 6], outline=(255, 0, 0))
        d.text((x + 8, y - 6), nm, fill=(255, 255, 0))
    save(img, "01_country_grid.png")

    # 2. elevation with hillshade (1-degree means)
    e = elev
    gy, gx = np.gradient(e)
    shade = np.clip(0.75 + (gx - gy) / 2500.0, 0.3, 1.4)
    rgb = np.zeros(e.shape + (3,), np.float64)
    is_land = land > 127
    v = np.clip(e / 5000.0, 0, 1)
    dd = np.clip(-e / 8000.0, 0, 1)
    rgb[..., 0] = np.where(is_land, 70 + 185 * v, 15 + 30 * (1 - dd))
    rgb[..., 1] = np.where(is_land, 130 + 90 * v, 50 + 110 * (1 - dd))
    rgb[..., 2] = np.where(is_land, 60 + 160 * v, 90 + 150 * (1 - dd))
    img = _up(np.clip(rgb * shade[..., None], 0, 255).astype(np.uint8))
    _graticule(ImageDraw.Draw(img), (60, 60, 60))
    save(img, "02_elevation.png")

    # 3. plates + classified boundaries + volcanoes
    plate = _layer(world, "plate")
    ppal = _palette(256)
    img = _up((ppal[plate] * 0.55).astype(np.uint8))
    d = ImageDraw.Draw(img)
    tcol = {0: (160, 160, 160), 1: (255, 40, 40), 2: (255, 160, 0), 3: (60, 220, 255), 4: (255, 255, 90)}
    for b in world["plateBoundaries"]:
        _polyline(d, b["points"], tcol[b["type"]], 2)
    for v in world["volcanoes"]:
        x, y = _xy(v["lat"], v["lon"])
        d.polygon([(x, y - 3), (x - 3, y + 2), (x + 3, y + 2)], fill=(255, 255, 255))
    d.text((6, 6), "red=subduction orange=collision cyan=divergent yellow=transform, white=volcano",
           fill=(255, 255, 255))
    save(img, "03_plates_boundaries_volcanoes.png")

    # 4. nearest boundary type + distance
    bt = _layer(world, "boundaryType")
    bd = _layer(world, "boundaryDistKm").astype(np.float64)
    base = np.array([tcol[i] for i in range(5)], np.float64)[bt]
    img = _up(np.clip(base * np.exp(-bd / 1200.0)[..., None], 0, 255).astype(np.uint8))
    save(img, "04_boundary_type_distance.png")

    # 5. land fraction + coast distance
    cd = _layer(world, "coastDistKm").astype(np.float64)
    rgb = np.zeros(land.shape + (3,), np.float64)
    rgb[..., 1] = land
    rgb[..., 0] = 255 * np.exp(-cd / 300.0)
    rgb[..., 2] = np.where(cd == 0, 255, 0)
    save(_up(rgb.astype(np.uint8)), "05_landfrac_coastdist.png")

    # 6. cities, airports, ports, power plants, rivers on the land mask
    lm = np.asarray(Image.fromarray(land4096).resize((360 * S, 180 * S), Image.BILINEAR), dtype=np.float64)
    rgb = np.stack([20 + lm * 0.12, 30 + lm * 0.16, 45 + lm * 0.08], axis=-1).astype(np.uint8)
    img = Image.fromarray(rgb, "RGB")
    d = ImageDraw.Draw(img)
    for r in world["rivers"]:
        _polyline(d, r["points"], (70, 130, 255), 1)
    for p in world["powerPlants"]:
        x, y = _xy(p["lat"], p["lon"])
        col = (190, 255, 60) if p["fuel"] == "nuclear" else (150, 150, 150)
        d.point([(x, y), (x + 1, y), (x, y + 1), (x + 1, y + 1)], fill=col)
    for p in world["ports"]:
        x, y = _xy(p["lat"], p["lon"])
        d.point([(x, y)], fill=(0, 255, 255))
    for a in world["airports"]:
        x, y = _xy(a["lat"], a["lon"])
        d.point([(x, y)], fill=(255, 0, 255))
    for c in reversed(world["cities"]):
        x, y = _xy(c["lat"], c["lon"])
        rad = max(1.0, (c["pop"] / 1e6) ** 0.5 * 1.6)
        col = (255, 90, 90) if c["coastal"] else (255, 220, 90)
        d.ellipse([x - rad, y - rad, x + rad, y + rad], outline=col)
    d.text((6, 6), "cities: red=coastal yellow=inland; magenta=airport cyan=port grey=plant green=nuclear",
           fill=(255, 255, 255))
    save(img, "06_cities_infrastructure.png")

    # 7. ruggedness + elevMax
    rug = _layer(world, "ruggedness")
    emax = np.clip(_layer(world, "elevMax").astype(np.float64) / 8000.0, 0, 1) * 255
    rgb = np.stack([rug, emax, np.where(land > 0, 60, 0)], axis=-1).astype(np.uint8)
    save(_up(rgb), "07_ruggedness_elevmax.png")
    return written
