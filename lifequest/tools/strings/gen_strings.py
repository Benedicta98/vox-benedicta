"""Generates values/strings.xml (English) and values-hu/strings.xml (Hungarian) from strings_table.py.

Usage: python3 gen_strings.py <dir-with-strings_table.py> <res-dir> <file-with-used-keys>
The used-keys file lists every R.string key referenced in code; a key missing from the table fails the run,
and placeholders are checked to match between the two languages.
"""
import sys, re
sys.path.insert(0, sys.argv[1])
import strings_table as T
S = T.S
P = getattr(T, 'P', {})
A = getattr(T, 'A', {})
res = sys.argv[2]
used = set(open(sys.argv[3]).read().split())
missing = sorted(used - set(S))
if missing:
    print("MISSING:", missing); sys.exit(1)
unused = sorted(set(S) - used - {"app_name"})
if unused: print("unused (kept):", unused)
def esc(t):
    t = t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    t = t.replace("'", "\\'").replace('"', '\\"')
    if t.startswith("@") or t.startswith("?"): t = "\\" + t
    return t
for lang, idx, folder in (("en", 0, "values"), ("hu", 1, "values-hu")):
    lines = ['<?xml version="1.0" encoding="utf-8"?>', "<!-- Generated from strings_table.py; keep EN and HU in sync. -->", "<resources>"]
    for k, v in S.items():
        text = v[idx]
        fmt = bool(re.search(r"%(\d\$)?[dsf]", text))
        attr = '' if fmt or "%" not in text else ' formatted="false"'
        lines.append(f'    <string name="{k}"{attr}>{esc(text)}</string>')
    for k, v in A.items():
        lines.append(f'    <string-array name="{k}">')
        for text in v[idx]:
            lines.append(f'        <item>{esc(text)}</item>')
        lines.append('    </string-array>')
    for k, v in P.items():
        lines.append(f'    <plurals name="{k}">')
        for q, text in v[idx].items():
            lines.append(f'        <item quantity="{q}">{esc(text)}</item>')
        lines.append('    </plurals>')
    lines.append("</resources>")
    open(f"{res}/{folder}/strings.xml", "w").write("\n".join(lines) + "\n")
    # Consistency: same placeholders in both languages
for k, (en, hu) in S.items():
    pe = sorted(re.findall(r"%(?:\d\$)?[dsf]", en)); ph = sorted(re.findall(r"%(?:\d\$)?[dsf]", hu))
    if pe != ph: print("PLACEHOLDER MISMATCH", k, pe, ph)
print("ok", len(S))
