"""Step 1: resolve composer categories and list their work pages (cached).

Writes $IMSLP_CACHE/members.json: {composer category: [work page titles]}.
Unknown category names are looked up by surname prefix and reported for manual fixing.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import imslp_client as api  # noqa: E402
from composers import ALL  # noqa: E402

resolved = api.resolve(["Category:" + c for c in ALL])
members = {}
for c in ALL:
    final = resolved.get("Category:" + c)
    if final is None:
        surname = c.split(",")[0]
        print(f"MISSING category: {c!r}; candidates: {api.category_prefix(surname)[:8]}", flush=True)
        continue
    name = final[len("Category:"):]
    if name != c:
        print(f"REDIRECT {c!r} -> {name!r}", flush=True)
    members[c] = api.category_members(name)
    print(f"{c}: {len(members[c])} works", flush=True)

out = os.path.join(api.CACHE, "members.json")
with open(out, "w", encoding="utf-8") as f:
    json.dump(members, f, ensure_ascii=False, indent=1)
print("wrote", out, "| requests:", api.stats)
