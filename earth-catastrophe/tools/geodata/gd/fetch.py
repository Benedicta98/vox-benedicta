"""Cached, polite HTTP downloader.

Every raw download lives under ``tools/geodata/.cache/<group>/<name>`` and is never
fetched twice: if the file exists and is non-empty it is re-used as is.  A manifest
(``.cache/manifest.json``) records URL, size, SHA-256 and retrieval date of every file;
the pack's ``generatedAt`` and the ``sources`` of world.meta.json are derived from it (only
files that the current run really used are listed), so a
re-run on the same cache is byte-identical no matter on which day it happens.
"""
from __future__ import annotations

import datetime as _dt
import hashlib
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(HERE, ".cache")
MANIFEST = os.path.join(CACHE, "manifest.json")

# Generic, descriptive client name. No personal data on purpose.
USER_AGENT = "earth-catastrophe-geodata/0.1 (open-source game data build; python-urllib)"

OFFLINE = False  # set by --offline: never touch the network, fail if a file is not cached

_lock = threading.Lock()
_manifest: dict | None = None
_used: set[str] = set()   # cache paths requested in this run


class FetchError(RuntimeError):
    pass


def _load_manifest() -> dict:
    global _manifest
    if _manifest is None:
        if os.path.exists(MANIFEST):
            with open(MANIFEST, "r", encoding="utf-8") as f:
                _manifest = json.load(f)
        else:
            _manifest = {}
    return _manifest


def _save_manifest() -> None:
    os.makedirs(CACHE, exist_ok=True)
    tmp = MANIFEST + ".part"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(_manifest, f, indent=1, sort_keys=True)
    os.replace(tmp, MANIFEST)


def manifest() -> dict:
    """Copy of the download manifest: {relative cache path: {url, bytes, sha256, retrieved}}."""
    with _lock:
        return dict(_load_manifest())


def used() -> dict:
    """The manifest entries of the files requested in this run."""
    m = manifest()
    return {rel: m[rel] for rel in sorted(_used) if rel in m}


def cache_path(group: str, name: str) -> str:
    return os.path.join(CACHE, group, name)


def _sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _record(rel: str, url: str, path: str, note: str = "") -> None:
    with _lock:
        m = _load_manifest()
        m[rel] = {
            "url": url,
            "bytes": os.path.getsize(path),
            "sha256": _sha256(path),
            "retrieved": _dt.date.today().isoformat(),
        }
        if note:
            m[rel]["note"] = note
        _save_manifest()


def fetch(group: str, name: str, url: str, *, data: bytes | None = None,
          headers: dict | None = None, retries: int = 5, timeout: int = 120,
          min_bytes: int = 1, quiet: bool = False, note: str = "") -> str:
    """Return the local path of ``url``, downloading it only if it is not cached."""
    path = cache_path(group, name)
    rel = f"{group}/{name}"
    with _lock:
        _used.add(rel)
    if os.path.exists(path) and os.path.getsize(path) >= min_bytes:
        with _lock:
            known = rel in _load_manifest()
        if not known:  # cached by an older run without manifest entry
            _record(rel, url, path, note)
        return path
    if OFFLINE:
        raise FetchError(f"offline and not cached: {rel}")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    hdr = {"User-Agent": USER_AGENT, "Accept": "*/*"}
    if headers:
        hdr.update(headers)
    delay = 2.0
    last: Exception | None = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, data=data, headers=hdr)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                tmp = f"{path}.part{threading.get_ident()}"
                with open(tmp, "wb") as out:
                    while True:
                        chunk = resp.read(1 << 16)
                        if not chunk:
                            break
                        out.write(chunk)
            if os.path.getsize(tmp) < min_bytes:
                os.remove(tmp)
                raise FetchError(f"empty response for {url}")
            os.replace(tmp, path)
            _record(rel, url, path, note)
            if not quiet:
                print(f"  fetched {rel} ({os.path.getsize(path):,} bytes)", flush=True)
            return path
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (403, 404, 407, 410):
                break  # policy denial or missing file: retrying will not help
            wait = delay
            ra = e.headers.get("Retry-After") if e.headers else None
            if ra and ra.isdigit():
                wait = max(wait, min(float(ra), 120.0))
            if not quiet:
                print(f"  HTTP {e.code} for {url}; retry in {wait:.0f}s", flush=True)
            time.sleep(wait)
            delay = min(delay * 2.5, 90.0)
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            last = e
            time.sleep(delay)
            delay = min(delay * 2.5, 90.0)
    raise FetchError(f"could not fetch {url}: {last}")


def fetch_many(jobs: list[tuple[str, str, str]], workers: int = 6, label: str = "") -> list[str]:
    """Fetch ``(group, name, url)`` jobs with a small thread pool; returns paths in order."""
    todo = [j for j in jobs if not os.path.exists(cache_path(j[0], j[1]))]
    if todo and label:
        print(f"  downloading {len(todo)} {label} ({len(jobs) - len(todo)} cached)", flush=True)
    done = 0

    def one(job):
        nonlocal done
        p = fetch(job[0], job[1], job[2], quiet=True)
        if todo:
            with _lock:
                done += 1
                if label and done % 512 == 0:
                    print(f"    {done}/{len(jobs)}", flush=True)
        return p

    if not todo:
        return [one(j) for j in jobs]
    with ThreadPoolExecutor(max_workers=workers) as ex:
        return list(ex.map(one, jobs))


def read_json(path: str):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def quote(s: str) -> str:
    return urllib.parse.quote(s, safe="")


if __name__ == "__main__":  # tiny manual probe: python -I fetch.py group name url
    print(fetch(sys.argv[1], sys.argv[2], sys.argv[3]))
