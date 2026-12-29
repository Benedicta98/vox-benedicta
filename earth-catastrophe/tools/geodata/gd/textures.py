"""earth_day.jpg / earth_night.jpg.

Preferred: NASA imagery from Wikimedia Commons (licence verified through the Commons API
before use). Fallback when the imagery cannot be fetched: textures generated from the
relief model, latitude and a crude moisture model (day) and from populated places (night).
"""
from __future__ import annotations

import os
import urllib.parse

import numpy as np
from PIL import Image
from scipy import ndimage

from . import fetch, relief, sources
from .util import ASSETS, R_EARTH_KM, SphereIndex, atomic_path

OUT_W, OUT_H = 4096, 2048
JPEG_QUALITY = 88
THUMB_WIDTH = 3840  # largest of Wikimedia's standard thumbnail widths

IMAGERY = {
    "day": {
        "title": "File:Whole world - land and oceans.jpg",
        "what": "NASA Blue Marble (2002): land surface, ocean colour and sea ice, cloud-free",
    },
    "night": {
        "title": "File:The earth at night.jpg",
        "what": "NASA Earth Observatory / NOAA NGDC Black Marble 2012 (Suomi NPP VIIRS night lights)",
    },
}
ALLOWED_LICENCES = ("public domain", "pd", "cc0")


def _safe(title: str) -> str:
    return title.split(":", 1)[1].replace(" ", "_")


def _imageinfo() -> dict:
    """One Commons API call for all titles -> {title: imageinfo dict}. Cached."""
    params = {"action": "query", "titles": "|".join(v["title"] for v in IMAGERY.values()),
              "prop": "imageinfo", "iiprop": "url|size|mime|sha1|extmetadata",
              "iiurlwidth": str(THUMB_WIDTH),
              "iiextmetadatafilter": "LicenseShortName|LicenseUrl|Artist|Credit|UsageTerms",
              "format": "json"}
    path = fetch.fetch("commons", "imageinfo.json",
                       sources.COMMONS_API + "?" + urllib.parse.urlencode(params), retries=6)
    out = {}
    for page in fetch.read_json(path)["query"]["pages"].values():
        if page.get("imageinfo"):
            out[page["title"]] = page["imageinfo"][0]
    return out


def _real(kind: str, want_original: bool) -> tuple[Image.Image, dict]:
    """Fetch the NASA image for ``kind``; raises FetchError if unavailable or not free."""
    spec = IMAGERY[kind]
    info = _imageinfo().get(spec["title"])
    if not info:
        raise fetch.FetchError(f"no imageinfo for {spec['title']}")
    em = info.get("extmetadata", {})
    licence = (em.get("LicenseShortName", {}).get("value") or "").strip()
    if not licence.lower().startswith(ALLOWED_LICENCES):
        raise fetch.FetchError(f"licence of {spec['title']} is '{licence}', not public domain")
    base = _safe(spec["title"])
    orig_name, thumb_name = base, f"{THUMB_WIDTH}px-{base}"
    path, rendition = None, ""
    if os.path.exists(fetch.cache_path("commons", orig_name)):
        path, rendition = fetch.cache_path("commons", orig_name), "original"
    elif want_original:
        try:  # one polite attempt only: Wikimedia rate-limits original files heavily
            path = fetch.fetch("commons", orig_name, info["url"], retries=1, timeout=600)
            rendition = "original"
        except fetch.FetchError as e:
            print(f"  original of {spec['title']} not available ({e}); using {THUMB_WIDTH}px rendition")
    if path is None:
        if "thumburl" not in info:
            raise fetch.FetchError("no thumbnail url")
        path = fetch.fetch("commons", thumb_name, info["thumburl"], retries=4, timeout=300)
        rendition = f"{THUMB_WIDTH}px rendition"
    Image.MAX_IMAGE_PIXELS = 1_200_000_000
    img = Image.open(path).convert("RGB")
    if abs(img.width / img.height - 2.0) > 0.01:
        raise fetch.FetchError(f"{spec['title']} is not 2:1 equirectangular")
    meta = {"kind": "real imagery", "what": spec["what"], "commonsTitle": spec["title"],
            "licence": licence, "licenceUrl": em.get("LicenseUrl", {}).get("value", ""),
            "rendition": rendition, "sourceSize": [img.width, img.height],
            "originalSize": [info.get("width"), info.get("height")],
            "descriptionUrl": info.get("descriptionurl", "")}
    return img, meta


def _save(img: Image.Image, name: str) -> int:
    os.makedirs(ASSETS, exist_ok=True)
    path = os.path.join(ASSETS, name)
    with atomic_path(path) as tmp:
        img.save(tmp, format="JPEG", quality=JPEG_QUALITY, optimize=True, progressive=False)
    return os.path.getsize(path)


# ------------------------------------------------------------------ procedural day

def _moisture(elev: np.ndarray, land: np.ndarray) -> np.ndarray:
    """Crude 0..1 moisture field at 1024x512: zonal winds carry ocean moisture inland and
    lose it with distance and over mountains; latitude belts (ITCZ, subtropical highs,
    westerlies) scale the result."""
    h, w = 512, 1024
    e = np.maximum(relief.area_resample(elev, h, w), 0.0)
    ld = relief.area_resample(land.astype(np.float32), h, w) > 127
    lat = 90.0 - (np.arange(h) + 0.5) * 180.0 / h
    alat = np.abs(lat)
    adv = np.zeros((h, w), dtype=np.float64)
    for r in range(h):
        if not ld[r].any():
            continue
        dx_km = 2 * np.pi * R_EARTH_KM * np.cos(np.radians(lat[r])) / w
        westerly = 30.0 <= alat[r] < 66.0
        cols = np.arange(w) if westerly else np.arange(w - 1, -1, -1)
        cols = np.concatenate([cols, cols])  # two laps so the wrap-around is settled
        m, prev = 1.0, e[r, cols[0]]
        decay = np.exp(-dx_km / (2600.0 if westerly else 2200.0))
        for c in cols:
            if ld[r, c]:
                m *= decay * np.exp(-max(0.0, e[r, c] - prev) / 1400.0)
            else:
                m = min(1.0, m + 0.25 * dx_km / 100.0)
            prev = e[r, c]
            adv[r, c] = m
    adv = ndimage.gaussian_filter(adv, sigma=(4.0, 2.0), mode=("nearest", "wrap"))
    # isotropic share: closeness to any sea
    sea = ~ld
    ys, xs = np.nonzero(sea)
    plat, plon = lat[ys], -180.0 + (xs + 0.5) * 360.0 / w
    ly, lx = np.nonzero(ld)
    d, _ = SphereIndex(plat, plon).nearest(lat[ly], -180.0 + (lx + 0.5) * 360.0 / w)
    near = np.zeros((h, w))
    near[ly, lx] = np.exp(-d / 700.0)
    belt = np.interp(alat, [0, 8, 16, 25, 33, 45, 60, 75, 90], [1.0, 1.0, 0.72, 0.42, 0.55, 0.85, 0.8, 0.5, 0.4])
    m = belt[:, None] * (0.62 * adv + 0.38 * near)
    return np.clip(m * 1.25, 0.0, 1.0)


def _lerp_colors(t: np.ndarray, stops: list[tuple[float, tuple[int, int, int]]]) -> np.ndarray:
    xs = [s[0] for s in stops]
    out = np.empty(t.shape + (3,), dtype=np.float32)
    for k in range(3):
        out[..., k] = np.interp(t, xs, [s[1][k] for s in stops])
    return out


def procedural_day(rel: dict, land4096: np.ndarray) -> Image.Image:
    elev = rel["tex"].astype(np.float32)
    h, w = elev.shape
    land = land4096.astype(np.float32) / 255.0
    ice = relief.area_resample(rel["ice"], h, w)
    lat = (90.0 - (np.arange(h) + 0.5) * 180.0 / h)[:, None]
    alat = np.abs(lat)

    moist = np.asarray(Image.fromarray((_moisture(elev, land4096) * 255).astype(np.uint8))
                       .resize((w, h), Image.BICUBIC), dtype=np.float32) / 255.0
    temp = 28.0 - 50.0 * np.sin(np.radians(alat)) ** 2.1 - 6.2 * np.maximum(elev, 0) / 1000.0

    # vegetation / soil colour from moisture (hot and temperate), then cooled towards tundra
    warm = _lerp_colors(moist, [(0.0, (214, 187, 138)), (0.16, (201, 172, 120)), (0.30, (160, 150, 92)),
                                (0.45, (112, 132, 68)), (0.62, (62, 104, 48)), (0.80, (36, 82, 38)),
                                (1.0, (22, 66, 32))])
    boreal = _lerp_colors(moist, [(0.0, (150, 140, 110)), (0.35, (96, 106, 72)), (0.7, (48, 76, 50)),
                                  (1.0, (38, 66, 46))])
    tundra = np.array([128, 124, 104], dtype=np.float32)
    snow = np.array([244, 247, 250], dtype=np.float32)
    k_boreal = np.clip((9.0 - temp) / 7.0, 0, 1)[..., None]
    k_tundra = np.clip((1.0 - temp) / 7.0, 0, 1)[..., None]
    k_snow = np.clip((-9.0 - temp) / 6.0, 0, 1)[..., None]
    col = warm * (1 - k_boreal) + boreal * k_boreal
    col = col * (1 - k_tundra) + tundra * k_tundra
    # bare rock on high, dry mountains
    rock = np.clip((elev - 2600.0) / 2200.0, 0, 1)[..., None] * (1 - k_snow)
    col = col * (1 - 0.55 * rock) + np.array([150, 138, 122], dtype=np.float32) * 0.55 * rock
    col = col * (1 - k_snow) + snow * k_snow
    col = col * (1 - ice[..., None]) + snow * ice[..., None]

    # ocean: depth tint, lighter shelves, sea ice near the poles
    depth = np.clip(-elev, 0, 9000)
    sea = _lerp_colors(depth, [(0, (70, 136, 170)), (60, (44, 104, 150)), (250, (24, 72, 124)),
                               (2000, (13, 46, 92)), (5000, (8, 30, 68)), (9000, (5, 18, 46))])
    seaice = np.clip((alat - 74.0) / 6.0, 0, 1) * (lat > 0)  # permanent Arctic pack ice
    sea = sea * (1 - seaice[..., None] * 0.85) + np.array([232, 238, 244], dtype=np.float32) * seaice[..., None] * 0.85

    # hillshade: light from the north-west at 45 deg, vertical exaggeration 10
    px_m = 40075000.0 / w
    gy, gx = np.gradient(elev)
    dzdx = 10.0 * gx / (px_m * np.cos(np.radians(np.clip(alat, 0, 85))))
    dzdn = -10.0 * gy / px_m
    shade = (0.5 * dzdx - 0.5 * dzdn + 0.7071) / (0.7071 * np.sqrt(1.0 + dzdx * dzdx + dzdn * dzdn))
    shade = np.clip(shade, 0.5, 1.4)
    rgb = (sea * (1 - land[..., None]) * (0.92 + 0.08 * shade[..., None])
           + col * land[..., None] * shade[..., None])
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB")


# ------------------------------------------------------------------ procedural night

def procedural_night(land4096: np.ndarray) -> Image.Image:
    h, w = land4096.shape
    acc = np.zeros((h, w), dtype=np.float32)
    for f in fetch.read_json(sources.ne("ne_10m_populated_places"))["features"]:
        p = f["properties"]
        pop = float(p["POP_MAX"] or 0)
        if pop <= 0:
            continue
        lon, lat = f["geometry"]["coordinates"][:2]
        x = int((lon + 180.0) * w / 360.0) % w
        y = min(h - 1, max(0, int((90.0 - lat) * h / 180.0)))
        acc[y, x] += pop ** 0.72
    scale = np.cos(np.radians(np.clip(np.abs(90.0 - (np.arange(h) + 0.5) * 180.0 / h), 0, 80)))[:, None]
    core = ndimage.gaussian_filter(acc, sigma=1.1, mode=("nearest", "wrap"))
    glow = ndimage.gaussian_filter(acc, sigma=4.0, mode=("nearest", "wrap"))
    halo = ndimage.gaussian_filter(acc, sigma=12.0, mode=("nearest", "wrap"))
    light = (core * 1.0 + glow * 3.2 + halo * 5.0) / scale
    light = 1.0 - np.exp(-light / np.percentile(light[light > 0], 99.0) * 2.2)
    land = land4096.astype(np.float32) / 255.0
    base = np.stack([6 + 10 * land, 9 + 12 * land, 22 + 10 * land], axis=-1)
    lights = light[..., None] * np.array([255, 214, 150], dtype=np.float32)
    return Image.fromarray(np.clip(base + lights * (0.25 + 0.75 * land[..., None]), 0, 255).astype(np.uint8), "RGB")


# ------------------------------------------------------------------ entry point

def build(rel: dict, land4096: np.ndarray, want_original: bool = False) -> dict:
    files, info = {}, {}
    for kind, name in (("day", "earth_day.jpg"), ("night", "earth_night.jpg")):
        try:
            img, meta = _real(kind, want_original)
            if (img.width, img.height) != (OUT_W, OUT_H):
                img = img.resize((OUT_W, OUT_H), Image.LANCZOS)
        except fetch.FetchError as e:
            print(f"  {kind}: real imagery unavailable ({e}); generating procedurally")
            img = procedural_day(rel, land4096) if kind == "day" else procedural_night(land4096)
            meta = {"kind": "procedural", "what": "generated from the relief model, latitude and a crude "
                    "moisture model" if kind == "day" else "generated from Natural Earth populated places"}
        meta["outputSize"] = [OUT_W, OUT_H]
        files[name] = (_save(img, name), 1)
        info[kind] = meta
    return {"files": files, "info": info}
