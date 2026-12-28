#!/usr/bin/env python3
"""Szárazföldi szomszédságok a világtérkép topológiájából.

A data/geo/world.json (Natural Earth 1:10m admin-1, közkincs) közös ívekből építi fel a területeket:
két ország akkor szárazföldi szomszéd, ha a területeik legalább egy közös ívet használnak.
Futtatás:  python3 -I tools/intl/mkborders.py data/geo/world.json data/intl/borders.json
"""
import json, sys

def arcs_of(a):
    if isinstance(a, int):
        yield a if a >= 0 else ~a
    else:
        for x in a:
            yield from arcs_of(x)

def main(src, out):
    w = json.load(open(src, encoding='utf-8'))
    use = {}
    for r in w['regions']:
        for i in arcs_of(r['a']):
            use.setdefault(i, set()).add(r['c'])
    nb = {}
    for cs in use.values():
        if len(cs) < 2:
            continue
        for a in cs:
            for b in cs:
                if a != b:
                    nb.setdefault(a, set()).add(b)
    res = {k: sorted(v) for k, v in sorted(nb.items())}
    json.dump({'source': 'A világtérkép (Natural Earth 1:10m admin-1, közkincs) közös határívei; számított adat.',
               'note': 'Csak a szárazföldi határ számít szomszédságnak; a tengeri szomszédság nincs benne.',
               'pairs': res}, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(len(res), 'ország,', sum(len(v) for v in res.values()) // 2, 'határpár')

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
