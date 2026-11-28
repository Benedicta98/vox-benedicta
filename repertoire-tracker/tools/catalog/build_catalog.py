"""Step 2: build app/src/main/assets/catalog/works.json from the curated list (works.py).

For every curated work it
  1. verifies the IMSLP page exists (redirects resolved; the final title becomes the key),
  2. reads the work page wikitext (WORK INFO: opus, year, style, instrumentation),
  3. reads the page categories (organ arrangements on IMSLP),
  4. reads the composer category (born/died, nationality, period),
and merges that with the curated, clearly marked estimates (difficulty unless the IMSLP
Difficulty Project has a level, popularity, length, bars, transcription assessment).

Usage: IMSLP_CACHE=<cache dir> python3 tools/catalog/build_catalog.py
"""
import datetime
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import imslp_client as api  # noqa: E402
from works import WORKS  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "app", "src", "main", "assets", "catalog", "works.json")
LEVELS = os.path.join(HERE, "organ_levels.json")

ATTRIBUTION = (
    "Work metadata from IMSLP (imslp.org), licensed CC BY-SA 4.0. Difficulty levels marked "
    "IMSLP_COMMUNITY come from the IMSLP Difficulty Project. All other difficulty, popularity, "
    "length and transcription values are curated estimates."
)

STYLE_TO_ERA = {
    "medieval": "MEDIEVAL", "renaissance": "RENAISSANCE", "baroque": "BAROQUE", "classical": "CLASSICAL",
    "romantic": "ROMANTIC", "early 20th century": "MODERN", "modern": "CONTEMPORARY",
    "contemporary": "CONTEMPORARY",
}


def clean(s):
    """Wiki markup -> plain text."""
    if not s:
        return ""
    s = re.sub(r"<ref[^>]*>.*?</ref>|<ref[^>]*/>", "", s, flags=re.S)
    s = re.sub(r"<!--.*?-->", "", s, flags=re.S)
    s = re.sub(r"<br\s*/?>", "; ", s)
    s = re.sub(r"<[^>]+>", "", s)
    for _ in range(3):
        s = re.sub(r"\{\{(?:K|key)\|([^{}|]*)\}\}", r"\1", s)
        s = re.sub(r"\{\{[^{}|]*\|([^{}]*)\}\}", lambda m: m.group(1).split("|")[0], s)
        s = re.sub(r"\{\{[^{}]*\}\}", "", s)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"\[https?://\S+\s+([^\]]*)\]", r"\1", s)
    s = s.replace("'''", "").replace("''", "").replace("&nbsp;", " ")
    s = re.sub(r"\s+", " ", s).strip(" ;,")
    return s


def work_info(wikitext):
    i = wikitext.find("*****WORK INFO*****")
    if i < 0:
        return {}
    sec = wikitext[i:]
    j = sec.find("*****COMMENTS*****")
    if j > 0:
        sec = sec[:j]
    fields = {}
    for m in re.finditer(r"^\|([^=\n|]+)=(.*?)(?=^\||\Z)", sec, flags=re.M | re.S):
        fields[m.group(1).strip()] = m.group(2).strip()
    return fields


def composer_info(wikitext):
    def f(name):
        m = re.search(r"\|" + re.escape(name) + r"=([^|\n}]*)", wikitext)
        return m.group(1).strip() if m else ""

    def year(name):
        m = re.match(r"\d{3,4}", f(name))
        return int(m.group(0)) if m else None

    return {"born": year("Born Year"), "died": year("Died Year"),
            "nationality": clean(f("Nationality")) or None, "period": clean(f("Time Period"))}


def first_year(text):
    text = clean(text)
    m = re.search(r"\b1[0-9]{3}(?:\s*[–-]\s*(?:1[0-9])?[0-9]{2})?(?:\?)?", text)
    if m:
        return m.group(0).replace(" ", "").replace("-", "–")
    m = re.search(r"\bc\.\s*1[0-9]{3}|\b1[0-9]{2}0s\b", text)
    return m.group(0) if m else None


def short(text, limit):
    text = clean(text)
    if len(text) <= limit:
        return text
    cut = text[:limit]
    k = max(cut.rfind(";"), cut.rfind(","))
    return (cut[:k] if k > limit // 2 else cut).strip(" ;,") + "…"


def era_of(style, period):
    for src in (style, period):
        for part in re.split(r"[;,/]", (src or "").lower()):
            e = STYLE_TO_ERA.get(part.strip())
            if e:
                return e
    return None


def has_organ_arrangement(cats, wikitext):
    if any(c.lower().startswith("for organ (arr)") for c in cats):
        return True
    files = wikitext.split("*****WORK INFO*****")[0]
    # Only arrangements for organ alone ("For Organ (Arranger)"), not "For Voice and Organ" etc.
    return bool(re.search(r"^=+\s*For Organ\b(?!\s*(?:and|&|,))", files, flags=re.M | re.I))


def main():
    levels = json.load(open(LEVELS, encoding="utf-8"))
    keys = [w["key"] for w in WORKS]
    final = api.resolve(keys)
    dropped, seen, works = [], set(), []
    for w in WORKS:
        k = final.get(w["key"])
        if k is None:
            dropped.append((w["key"], "page not found on IMSLP"))
            continue
        if k in seen:
            dropped.append((w["key"], f"duplicate of {k}"))
            continue
        seen.add(k)
        works.append(dict(w, key=k, orig=w["key"]))

    titles = [w["key"] for w in works]
    texts = api.contents(titles)
    cats = api.categories(titles)
    composers = sorted({re.search(r"\(([^()]*)\)$", t).group(1) for t in titles})
    ctext = api.contents(["Category:" + c for c in composers], batch=20)
    cinfo = {c: composer_info(ctext.get("Category:" + c, "")) for c in composers}

    out = []
    for w in works:
        key = w["key"]
        m = re.match(r"^(.*) \(([^()]*)\)$", key)
        title, composer = m.group(1), m.group(2)
        text = texts.get(key, "")
        info = work_info(text)
        ci = cinfo.get(composer, {})
        era = w.get("era") or era_of(info.get("Piece Style"), ci.get("period"))
        lv = levels.get(key) or levels.get(w["orig"])
        if lv:
            difficulty = {"level": float(lv["median"]), "source": "IMSLP_COMMUNITY", "votes": len(lv["levels"])}
        else:
            difficulty = {"level": float(w["level"]), "source": "CURATED_ESTIMATE", "votes": 0}
        tx = w.get("tx")
        if tx is not None:
            arr = has_organ_arrangement(cats.get(key, []), text)
            reasons = list(tx["reasons"])
            if arr and "EXISTING_ORGAN_ARRANGEMENT" not in reasons:
                reasons.append("EXISTING_ORGAN_ARRANGEMENT")
            tx = {"feasibility": tx["feasibility"], "reasons": reasons, "approaches": list(tx["approaches"]),
                  "estimated": not arr, "existingOrganArrangement": arr}
        year = w.get("year") or first_year(info.get("Year/Date of Composition", "")) \
            or first_year(info.get("Year of First Publication", ""))
        out.append({
            "key": key,
            "title": title,
            "composer": composer,
            "born": ci.get("born"),
            "died": ci.get("died"),
            "nationality": ci.get("nationality"),
            "era": era,
            "year": year,
            "opus": w.get("opus") or (short(info.get("Opus/Catalogue Number", ""), 40) or None),
            "instrumentation": w["instrumentation"],
            "instrumentationText": w.get("instrumentationText") or short(info.get("Instrumentation", ""), 70)
            or w["instrumentation"].lower().replace("_", " "),
            "genres": w["genres"],
            "difficulty": difficulty,
            "durationMinutes": w.get("duration"),
            "barsEstimate": w.get("bars"),
            "popularity": w["popularity"],
            "transcription": tx,
            "tags": w.get("tags", []),
        })

    doc = {"version": 1, "generated": datetime.date.today().isoformat(), "attribution": ATTRIBUTION, "works": out}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"wrote {len(out)} works -> {os.path.relpath(OUT, ROOT)}; requests {api.stats}")
    for k, why in dropped:
        print("DROPPED:", k, "--", why)
    missing_info = [w["key"] for w in out if not w["year"] and not w["opus"]]
    for k in missing_info:
        print("NO WORK INFO:", k)


if __name__ == "__main__":
    main()
