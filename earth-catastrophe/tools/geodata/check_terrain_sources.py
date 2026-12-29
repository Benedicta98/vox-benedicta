#!/usr/bin/env python3
"""Which elevation datasets are really inside the cached Terrarium tiles?

    python3 tools/geodata/check_terrain_sources.py

The tile set mixes datasets with different licences, depending on zoom and place. Every tile
object carries its own source list (x-amz-meta-x-imagery-sources); this asks for the header of
all tiles that the pack uses (4096 at zoom 6, 256 at zoom 4; HEAD requests, no tile data) and
prints the count per dataset. Needs network access to s3.amazonaws.com.
"""
from __future__ import annotations

import collections
import os
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gd import fetch, sources  # noqa: E402

PUBLIC_DOMAIN = {"etopo1", "gmted", "srtm", "ned", "ned13", "ned_topobathy"}


def tile_sources(url: str) -> set[str]:
    req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": fetch.USER_AGENT})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                text = resp.headers.get("x-amz-meta-x-imagery-sources") or ""
            return {part.strip().split("/")[0] for part in text.split(",") if part.strip()} or {"(no header)"}
        except OSError:
            if attempt == 3:
                return {"(request failed)"}
    return set()


def main() -> int:
    bad = 0
    for z in (sources.TERRARIUM_ICE_ZOOM, sources.TERRARIUM_ZOOM):
        urls = [job[2] for job in sources.terrarium_jobs(z)]
        with ThreadPoolExecutor(max_workers=12) as ex:
            count = collections.Counter(s for found in ex.map(tile_sources, urls) for s in found)
        print(f"zoom {z}: {len(urls)} tiles; tiles per dataset: {dict(count)}")
        bad += sum(n for s, n in count.items() if s not in PUBLIC_DOMAIN)
    print("only public-domain datasets" if not bad else f"{bad} tile entries need a licence check")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
