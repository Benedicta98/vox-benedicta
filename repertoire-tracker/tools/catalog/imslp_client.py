"""Polite, cached access to the IMSLP MediaWiki API (api.php) for the offline catalog build.

Rules (see docs/IMSLP_NOTES.md): only api.php queries; never Special: pages, files or score
downloads; one request at a time with >= 2.2 s between requests; every response is cached on
disk (IMSLP_CACHE, default tools/catalog/.cache) so re-runs do not hit the site again;
an identifying User-Agent without personal data.
"""
import hashlib
import json
import os
import time
import urllib.parse
import urllib.request

API = "https://imslp.org/api.php"
UA = "RepertoireTrackerCatalogBuilder/3.0 (offline catalog build; non-commercial)"
MIN_INTERVAL = 2.2
CACHE = os.environ.get("IMSLP_CACHE", os.path.join(os.path.dirname(os.path.abspath(__file__)), ".cache"))
_last = [0.0]
stats = {"network": 0, "cached": 0}


def query(params):
    params = {k: str(v) for k, v in params.items()}
    params.setdefault("format", "json")
    key = hashlib.sha1(json.dumps(sorted(params.items()), ensure_ascii=False).encode("utf-8")).hexdigest()
    path = os.path.join(CACHE, key[:2], key + ".json")
    if os.path.exists(path):
        stats["cached"] += 1
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    url = API + "?" + urllib.parse.urlencode(params)
    err = None
    for attempt in range(4):
        wait = MIN_INTERVAL - (time.time() - _last[0])
        if wait > 0:
            time.sleep(wait)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "identity"})
            with urllib.request.urlopen(req, timeout=90) as r:
                data = json.loads(r.read().decode("utf-8"))
            _last[0] = time.time()
            break
        except Exception as e:  # network hiccup: back off, then retry
            _last[0] = time.time() + MIN_INTERVAL * (attempt + 1)
            err = e
    else:
        raise err
    stats["network"] += 1
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    return data


def _chunks(xs, n):
    for i in range(0, len(xs), n):
        yield xs[i:i + n]


def resolve(titles):
    """title -> final page title (normalized, redirects followed) or None when missing."""
    out = {}
    for batch in _chunks(list(dict.fromkeys(titles)), 50):
        q = query({"action": "query", "titles": "|".join(batch), "redirects": "1"})["query"]
        norm = {n["from"]: n["to"] for n in q.get("normalized", [])}
        red = {n["from"]: n["to"] for n in q.get("redirects", [])}
        pages = {p["title"]: p for p in q.get("pages", {}).values()}
        for t in batch:
            n = norm.get(t, t)
            r = red.get(n, n)
            r = red.get(norm.get(r, r), r)
            p = pages.get(r)
            out[t] = None if (p is None or "missing" in p or "invalid" in p) else r
    return out


def category_members(category, namespace=0):
    """All page titles in Category:<category> (namespace 0 = work pages)."""
    titles, cont = [], None
    while True:
        p = {"action": "query", "list": "categorymembers", "cmtitle": "Category:" + category,
             "cmlimit": "500", "cmnamespace": str(namespace)}
        if cont:
            p["cmcontinue"] = cont
        d = query(p)
        titles += [m["title"] for m in d.get("query", {}).get("categorymembers", [])]
        cont = d.get("query-continue", {}).get("categorymembers", {}).get("cmcontinue") \
            or d.get("continue", {}).get("cmcontinue")
        if not cont:
            return titles


def category_prefix(prefix):
    """Category names starting with [prefix] (to find a composer's exact category)."""
    d = query({"action": "query", "list": "allpages", "apnamespace": "14", "apprefix": prefix, "aplimit": "50"})
    return [p["title"][len("Category:"):] for p in d.get("query", {}).get("allpages", [])]


def contents(titles, batch=10):
    """title -> wikitext of the current revision."""
    out = {}
    for b in _chunks(list(dict.fromkeys(titles)), batch):
        q = query({"action": "query", "prop": "revisions", "rvprop": "content", "titles": "|".join(b)})["query"]
        for p in q.get("pages", {}).values():
            revs = p.get("revisions")
            if revs:
                out[p["title"]] = revs[0].get("*", "")
    return out


def categories(titles, batch=20):
    """title -> list of category names (without the 'Category:' prefix)."""
    out = {t: [] for t in titles}
    for b in _chunks(list(dict.fromkeys(titles)), batch):
        cont = None
        while True:
            p = {"action": "query", "prop": "categories", "cllimit": "500", "titles": "|".join(b)}
            if cont:
                p["clcontinue"] = cont
            d = query(p)
            for pg in d.get("query", {}).get("pages", {}).values():
                out.setdefault(pg["title"], [])
                out[pg["title"]] += [c["title"][len("Category:"):] for c in pg.get("categories", [])]
            cont = d.get("query-continue", {}).get("categories", {}).get("clcontinue") \
                or d.get("continue", {}).get("clcontinue")
            if not cont:
                break
    return out
