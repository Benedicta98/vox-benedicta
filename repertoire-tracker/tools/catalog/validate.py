"""Validates app/src/main/assets/catalog/works.json against the CatalogWork contract.

Enum names are read from the Kotlin sources (DiscoveryModels.kt, EngageModels.kt), so the
check follows the app. Exit code 1 on any error.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CATALOG = os.path.join(ROOT, "app", "src", "main", "assets", "catalog", "works.json")
DOMAIN = os.path.join(ROOT, "core", "domain", "src", "main", "kotlin", "hu", "voxbenedicta", "repertoire", "domain")


def enum_names(path, name):
    src = open(path, encoding="utf-8").read()
    m = re.search(r"enum class " + name + r"\b[^{]*\{(.*?)(?:;|\})", src, flags=re.S)
    if not m:
        raise SystemExit(f"enum {name} not found in {path}")
    body = re.sub(r"/\*.*?\*/|//[^\n]*", "", m.group(1), flags=re.S)
    return {t.strip() for t in body.split(",") if re.fullmatch(r"[A-Z_]+", t.strip())}


models = os.path.join(DOMAIN, "discovery", "DiscoveryModels.kt")
ENUMS = {n: enum_names(models, n) for n in (
    "Instrumentation", "Genre", "Popularity", "DifficultySource", "Feasibility",
    "TranscriptionReason", "TranscriptionApproach")}
ENUMS["Era"] = enum_names(os.path.join(DOMAIN, "engage", "EngageModels.kt"), "Era")
ORGAN_READY = {"ORGAN", "PEDAL_PIANO", "MECHANICAL_ORGAN"}

FIELDS = {
    "key": str, "title": str, "composer": str, "born": (int, type(None)), "died": (int, type(None)),
    "nationality": (str, type(None)), "era": (str, type(None)), "year": (str, type(None)),
    "opus": (str, type(None)), "instrumentation": str, "instrumentationText": str, "genres": list,
    "difficulty": dict, "durationMinutes": (int, type(None)), "barsEstimate": (int, type(None)),
    "popularity": str, "transcription": (dict, type(None)), "tags": list,
}

errors = []


def err(key, msg):
    errors.append(f"{key}: {msg}")


doc = json.load(open(CATALOG, encoding="utf-8"))
for f in ("version", "generated", "attribution", "works"):
    if f not in doc:
        err("<root>", f"missing {f}")
if "IMSLP" not in doc.get("attribution", "") or "CC BY-SA" not in doc.get("attribution", ""):
    err("<root>", "attribution must credit IMSLP and CC BY-SA")

keys = set()
for w in doc["works"]:
    k = w.get("key", "<no key>")
    for f, t in FIELDS.items():
        if f not in w:
            err(k, f"missing field {f}")
        elif not isinstance(w[f], t):
            err(k, f"{f} has type {type(w[f]).__name__}")
    extra = set(w) - set(FIELDS)
    if extra:
        err(k, f"unknown fields {sorted(extra)}")
    if k in keys:
        err(k, "duplicate key")
    keys.add(k)
    m = re.match(r"^(.*) \(([^()]*)\)$", k)
    if not m or m.group(1) != w.get("title") or m.group(2) != w.get("composer"):
        err(k, "key must be 'title (composer)' exactly")
    if ", " not in w.get("composer", "") and w.get("composer") not in ("Davide da Bergamo",):
        err(k, "composer should be 'Surname, Given'")
    if w.get("era") is not None and w["era"] not in ENUMS["Era"]:
        err(k, f"bad era {w['era']}")
    if w.get("era") is None:
        err(k, "era missing")
    if w.get("instrumentation") not in ENUMS["Instrumentation"]:
        err(k, f"bad instrumentation {w.get('instrumentation')}")
    if not w.get("genres"):
        err(k, "no genres")
    for g in w.get("genres", []):
        if g not in ENUMS["Genre"]:
            err(k, f"bad genre {g}")
    if w.get("popularity") not in ENUMS["Popularity"]:
        err(k, f"bad popularity {w.get('popularity')}")
    d = w.get("difficulty", {})
    if set(d) != {"level", "source", "votes"}:
        err(k, f"difficulty fields {sorted(d)}")
    lv = d.get("level")
    if not isinstance(lv, (int, float)) or not 1 <= lv <= 15:
        err(k, f"difficulty level {lv} out of 1..15")
    if d.get("source") not in ENUMS["DifficultySource"]:
        err(k, f"bad difficulty source {d.get('source')}")
    if d.get("source") == "IMSLP_COMMUNITY" and not d.get("votes"):
        err(k, "IMSLP_COMMUNITY level needs votes")
    if d.get("source") != "IMSLP_COMMUNITY" and d.get("votes"):
        err(k, "estimates carry no votes")
    if w.get("durationMinutes") is not None and not 1 <= w["durationMinutes"] <= 240:
        err(k, "duration out of range")
    if w.get("barsEstimate") is not None and not 4 <= w["barsEstimate"] <= 5000:
        err(k, "barsEstimate out of range (app limit 5000)")
    tx = w.get("transcription")
    if w.get("instrumentation") == "ORGAN":
        if tx is not None:
            err(k, "organ originals must have transcription null")
    else:
        if tx is None:
            err(k, "non-organ works need a transcription assessment")
        else:
            if set(tx) - {"feasibility", "reasons", "approaches", "estimated", "existingOrganArrangement"}:
                err(k, f"transcription fields {sorted(tx)}")
            if tx.get("feasibility") not in ENUMS["Feasibility"]:
                err(k, f"bad feasibility {tx.get('feasibility')}")
            if not tx.get("reasons") or not tx.get("approaches"):
                err(k, "transcription needs reasons and approaches")
            for r in tx.get("reasons", []):
                if r not in ENUMS["TranscriptionReason"]:
                    err(k, f"bad reason {r}")
            for a in tx.get("approaches", []):
                if a not in ENUMS["TranscriptionApproach"]:
                    err(k, f"bad approach {a}")
            if tx.get("existingOrganArrangement") and tx.get("estimated"):
                err(k, "an existing organ arrangement is not an estimate")
            if w["instrumentation"] in ORGAN_READY and "AS_WRITTEN" not in tx.get("approaches", []):
                err(k, "organ-ready originals should list AS_WRITTEN")
    for t in w.get("tags", []):
        if t != t.lower():
            err(k, f"tag not lowercase: {t}")
    if w.get("born") and w.get("died") and not w["born"] < w["died"]:
        err(k, "born/died order")

if errors:
    print("\n".join(errors))
    print(f"{len(errors)} error(s) in {len(doc['works'])} works")
    sys.exit(1)
print(f"OK: {len(doc['works'])} works valid")
